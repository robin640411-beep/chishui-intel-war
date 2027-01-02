// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》跨機點對點開房對戰與遠端觀戰引擎 (online_room.js)
 * 架構特色：
 *  - 免帳號、免自架後端，直接運行於靜態網頁空間（內建官方點對點連線函式庫）
 *  - 房主擔任唯一權威裁判：客端與雙盲觀戰者僅能收到經嚴格過濾之公開快照，零作弊外洩風險
 *  - 支援「不同機雙人對戰房」（紅藍各看己方迷霧，可同時容納多位遠端觀戰者）
 *  - 支援「電腦對決遠端直播房」（房主運行電腦對弈，多台手機／電腦即時同步觀戰）
 *  - 支援 6 碼數字房號、一鍵複製參戰／觀戰連結、自動斷線重連與房主即時切換觀戰上帝視角權限
 */
(function (root) {
  "use strict";

  const PEER_PREFIX = "chishui-intel-v6-";
  const ICE_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  function getOrCreateClientId() {
    try {
      const k = "chishui_intel_client_id";
      let cid = sessionStorage.getItem(k);
      if (!cid) {
        cid = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem(k, cid);
      }
      return cid;
    } catch (_e) {
      return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }
  }

  function genRoomCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  function sanitizeRoomCode(raw) {
    return String(raw || "").replace(/[^0-9]/g, "").slice(0, 6);
  }

  class IntelOnlineManager {
    constructor() {
      this.peer = null;
      this.role = "none"; // "none" | "host_pvp" | "host_broadcast" | "guest_pvp" | "spectator"
      this.roomKind = null; // "pvp" | "broadcast"
      this.roomCode = "";
      this.hostSide = "red";
      this.mySide = null;
      this.allowSpectatorGodView = false;
      this.status = "idle"; // "idle" | "connecting" | "waiting" | "connected" | "reconnecting" | "error"
      this.statusText = "";
      this.clientId = getOrCreateClientId();

      // Host-only connection tables
      this.guestConn = null;
      this.guestClientId = null;
      this.spectatorConns = new Map(); // connId -> conn

      // Guest / Spectator connection to Host
      this.hostConn = null;
      this.roomMeta = null;
      this.connectTimeout = null;
      this.heartbeatTimer = null;
      this.listeners = new Set();
      this.onNotice = null;
      this.engineHookBound = false;
      this.mockTransport = null; // Optional test harness transport
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emitStatus() {
      for (const fn of this.listeners) {
        try {
          fn(this.getSummary());
        } catch (err) {
          console.error(err);
        }
      }
    }

    notify(msg, isErr = false) {
      if (typeof this.onNotice === "function") this.onNotice(msg, isErr);
    }

    isActive() {
      return this.role !== "none";
    }

    isHost() {
      return this.role === "host_pvp" || this.role === "host_broadcast";
    }

    isGuest() {
      return this.role === "guest_pvp";
    }

    isRemoteSpectator() {
      return this.role === "spectator";
    }

    getGuestSide() {
      return this.hostSide === "red" ? "kmt" : "red";
    }

    getSummary() {
      const meta = this.roomMeta || this.buildRoomMeta();
      return {
        role: this.role,
        roomKind: this.roomKind,
        roomCode: this.roomCode,
        hostSide: this.hostSide,
        mySide: this.mySide,
        allowSpectatorGodView: meta ? Boolean(meta.allowSpectatorGodView) : this.allowSpectatorGodView,
        status: this.status,
        statusText: this.statusText,
        guestConnected: meta ? Boolean(meta.guestConnected) : Boolean(this.guestConn && this.guestConn.open),
        spectatorCount: meta ? meta.spectatorCount || 0 : this.spectatorConns.size,
        roomMeta: meta,
      };
    }

    buildInviteUrl(joinRole = "play") {
      if (!this.roomCode) return "";
      const base =
        typeof window !== "undefined" && window.location
          ? `${window.location.origin}${window.location.pathname}`
          : "";
      return `${base}?room=${encodeURIComponent(this.roomCode)}&role=${joinRole === "watch" ? "watch" : "play"}`;
    }

    buildRoomMeta() {
      const ENG = root.IntelEngine;
      const st = ENG && ENG.state;
      if (!this.isHost()) return this.roomMeta;
      return {
        roomCode: this.roomCode,
        roomKind: this.roomKind,
        scenarioNum: st ? st.scenarioNum : 1,
        scenarioTitle: st && st.scenario ? `${st.scenario.code} ${st.scenario.title}` : "",
        hostSide: this.roomKind === "pvp" ? this.hostSide : null,
        guestSide: this.roomKind === "pvp" ? this.getGuestSide() : null,
        guestConnected: Boolean(this.guestConn && this.guestConn.open),
        spectatorCount: this.spectatorConns.size,
        allowSpectatorGodView: Boolean(this.allowSpectatorGodView),
      };
    }

    bindEngineBroadcastOnce() {
      if (this.engineHookBound) return;
      const ENG = root.IntelEngine;
      if (!ENG) return;
      this.engineHookBound = true;
      ENG.onChange(() => {
        if (this.isHost()) {
          this.broadcastSnapshots();
        }
      });
    }

    createPeerInstance(customId = null) {
      if (this.mockTransport) {
        return this.mockTransport.createPeer(customId);
      }
      if (typeof root.Peer !== "function") {
        throw new Error("點對點連線核心尚未載入，請重新整理網頁後再試。");
      }
      const opts = {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      };
      return customId ? new root.Peer(customId, opts) : new root.Peer(opts);
    }

    cleanupConnections(keepRole = false) {
      clearTimeout(this.connectTimeout);
      clearInterval(this.heartbeatTimer);
      this.connectTimeout = null;
      this.heartbeatTimer = null;
      if (this.guestConn) {
        try { this.guestConn.close(); } catch (_e) {}
        this.guestConn = null;
      }
      for (const conn of this.spectatorConns.values()) {
        try { conn.close(); } catch (_e) {}
      }
      this.spectatorConns.clear();
      if (this.hostConn) {
        try { this.hostConn.close(); } catch (_e) {}
        this.hostConn = null;
      }
      if (this.peer) {
        try { this.peer.destroy(); } catch (_e) {}
        this.peer = null;
      }
      if (!keepRole) {
        this.role = "none";
        this.roomKind = null;
        this.roomCode = "";
        this.mySide = null;
        this.guestClientId = null;
        this.roomMeta = null;
        this.status = "idle";
        this.statusText = "";
      }
    }

    leaveRoom() {
      this.cleanupConnections(false);
      this.emitStatus();
    }

    // ==================== 房主端：建立對戰房或電腦對決直播房 ====================

    createRoom({ roomKind = "pvp", hostSide = "red", allowSpectatorGodView = false, fixedCode = null } = {}) {
      this.cleanupConnections(false);
      this.bindEngineBroadcastOnce();

      this.role = roomKind === "broadcast" ? "host_broadcast" : "host_pvp";
      this.roomKind = roomKind === "broadcast" ? "broadcast" : "pvp";
      this.hostSide = hostSide === "kmt" ? "kmt" : "red";
      this.mySide = this.roomKind === "pvp" ? this.hostSide : null;
      this.allowSpectatorGodView = Boolean(allowSpectatorGodView);
      this.status = "connecting";
      this.statusText = "正在向點對點連線節點註冊房號…";
      this.emitStatus();

      let retries = 0;
      const tryOpen = (code) => {
        this.roomCode = code;
        let peer;
        try {
          peer = this.createPeerInstance(`${PEER_PREFIX}${code}`);
        } catch (err) {
          this.status = "error";
          this.statusText = err.message || "無法初始化跨機連線。";
          this.emitStatus();
          return;
        }
        this.peer = peer;

        peer.on("open", () => {
          this.status = this.roomKind === "pvp" ? "waiting" : "connected";
          this.statusText =
            this.roomKind === "pvp"
              ? `房間已建立（房號 ${this.roomCode}），等候對手加入…`
              : `電腦對決直播房已開啟（房號 ${this.roomCode}），可邀請親友輸入房號同步觀戰！`;
          this.roomMeta = this.buildRoomMeta();
          this.startHeartbeat();
          this.emitStatus();
        });

        peer.on("connection", (conn) => this.handleHostIncomingConn(conn));

        peer.on("disconnected", () => {
          if (!this.isHost()) return;
          this.status = "reconnecting";
          this.statusText = "信令連線暫斷，正在自動重連…";
          this.emitStatus();
          try {
            if (this.peer && !this.peer.destroyed) this.peer.reconnect();
          } catch (_e) {}
        });

        peer.on("error", (err) => {
          const et = err && err.type ? err.type : "";
          if (et === "unavailable-id" && !fixedCode && retries < 4) {
            retries++;
            try { peer.destroy(); } catch (_e) {}
            tryOpen(genRoomCode());
            return;
          }
          this.status = "error";
          this.statusText =
            et === "network" || et === "server-error" || et === "socket-error"
              ? "無法連線至點對點配對伺服器，請確認網路連線正常後重試。"
              : `跨機房間連線異常（${et || "網路錯誤"}），請點選重試。`;
          this.emitStatus();
        });
      };

      tryOpen(fixedCode ? sanitizeRoomCode(fixedCode) : genRoomCode());
    }

    handleHostIncomingConn(conn) {
      if (!conn) return;
      const meta = conn.metadata || {};
      const reqRole = meta.joinRole === "watch" ? "watch" : "play";
      const cid = meta.clientId || conn.peer;

      let opened = false;
      const onOpen = () => {
        if (opened) return;
        opened = true;
        const ENG = root.IntelEngine;
        let assignedRole = reqRole;
        let noticeForPeer = "";

        if (this.roomKind === "broadcast") {
          assignedRole = "watch";
          if (reqRole === "play") noticeForPeer = "此為電腦對決直播房，已自動為您安排至遠端觀戰席！";
        } else if (reqRole === "play") {
          const hasActiveOtherGuest =
            this.guestConn && this.guestConn.open && this.guestClientId && this.guestClientId !== cid;
          if (hasActiveOtherGuest) {
            assignedRole = "watch";
            noticeForPeer = "本房對戰席位已滿，已自動為您轉入遠端觀戰席！";
          } else {
            if (this.guestConn && this.guestConn !== conn) {
              try { this.guestConn.close(); } catch (_e) {}
            }
            this.guestConn = conn;
            this.guestClientId = cid;
            this.status = "connected";
            this.statusText = `對手已連線（${this.getGuestSide() === "red" ? "紅軍" : "國軍"}），戰局同步中！`;
            this.notify(`🌐 對手已加入房間 ${this.roomCode}（執${this.getGuestSide() === "red" ? "紅軍" : "國軍"}）！`);
          }
        }

        if (assignedRole === "watch") {
          this.spectatorConns.set(conn.peer, conn);
          this.notify(`📡 新增 1 位遠端觀戰者加入房間（目前共 ${this.spectatorConns.size} 人觀戰）`);
        }

        const roomMeta = this.buildRoomMeta();
        this.roomMeta = roomMeta;
        const viewerRole =
          assignedRole === "play"
            ? this.getGuestSide()
            : this.allowSpectatorGodView
              ? "god"
              : "blind";
        const snapshot = ENG && ENG.state ? ENG.serializeStateForViewer(viewerRole) : null;

        this.safeSend(conn, {
          type: "welcome",
          assignedRole,
          side: assignedRole === "play" ? this.getGuestSide() : null,
          notice: noticeForPeer,
          roomMeta,
          snapshot,
        });

        // 通知房內其他連線更新人數與對戰連線狀態
        this.broadcastMetaOnly();
        this.emitStatus();
      };

      conn.on("open", onOpen);
      if (conn.open) onOpen();

      conn.on("data", (msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "ping") {
          this.safeSend(conn, { type: "pong", ts: msg.ts });
          return;
        }
        if (msg.type === "cmd") {
          if (conn !== this.guestConn || this.roomKind !== "pvp") {
            this.safeSend(conn, { type: "cmd_error", msg: "觀戰席僅供旁觀，無法操作棋子。" });
            return;
          }
          const ENG = root.IntelEngine;
          const res = ENG.executeAuthorizedCommand(this.getGuestSide(), msg);
          if (!res || !res.ok) {
            this.safeSend(conn, { type: "cmd_error", msg: (res && res.msg) || "指令未獲允許。" });
          } else {
            // 若某些指令未自動 emit，仍確保立即推送最新狀態
            this.broadcastSnapshots();
          }
        }
      });

      const onClose = () => {
        if (this.guestConn === conn) {
          this.guestConn = null;
          this.status = "waiting";
          this.statusText = `對手暫時斷線，等候以原房號 ${this.roomCode} 重新連線…`;
          this.notify("🟡 對手暫時離線，對方重新開啟原房號即可無縫接續戰局。", true);
        } else if (this.spectatorConns.has(conn.peer)) {
          this.spectatorConns.delete(conn.peer);
        }
        this.roomMeta = this.buildRoomMeta();
        this.broadcastMetaOnly();
        this.emitStatus();
      };
      conn.on("close", onClose);
      conn.on("error", onClose);
    }

    setAllowSpectatorGodView(allow) {
      if (!this.isHost()) return;
      this.allowSpectatorGodView = Boolean(allow);
      this.roomMeta = this.buildRoomMeta();
      this.broadcastSnapshots();
      this.emitStatus();
    }

    safeSend(conn, payload) {
      if (!conn || !conn.open) return;
      try {
        conn.send(payload);
      } catch (err) {
        console.warn("跨機傳輸失敗：", err);
      }
    }

    broadcastMetaOnly() {
      if (!this.isHost()) return;
      const roomMeta = this.buildRoomMeta();
      this.roomMeta = roomMeta;
      if (this.guestConn && this.guestConn.open) {
        this.safeSend(this.guestConn, { type: "meta", roomMeta });
      }
      for (const sc of this.spectatorConns.values()) {
        this.safeSend(sc, { type: "meta", roomMeta });
      }
    }

    broadcastSnapshots() {
      if (!this.isHost()) return;
      const ENG = root.IntelEngine;
      if (!ENG || !ENG.state) return;
      const roomMeta = this.buildRoomMeta();
      this.roomMeta = roomMeta;

      if (this.guestConn && this.guestConn.open && this.roomKind === "pvp") {
        const guestSnap = ENG.serializeStateForViewer(this.getGuestSide());
        this.safeSend(this.guestConn, { type: "state", roomMeta, snapshot: guestSnap });
      }

      if (this.spectatorConns.size > 0) {
        const specRole = this.allowSpectatorGodView ? "god" : "blind";
        const specSnap = ENG.serializeStateForViewer(specRole);
        for (const sc of this.spectatorConns.values()) {
          this.safeSend(sc, { type: "state", roomMeta, snapshot: specSnap });
        }
      }
    }

    // ==================== 客端玩家／遠端觀戰者：輸入 6 碼房號加入 ====================

    joinRoom({ roomCode, joinRole = "play" } = {}) {
      const cleanCode = sanitizeRoomCode(roomCode);
      if (cleanCode.length !== 6) {
        this.status = "error";
        this.statusText = "請輸入正確的 6 位數字房號。";
        this.emitStatus();
        return false;
      }

      this.cleanupConnections(false);
      this.roomCode = cleanCode;
      this.role = joinRole === "watch" ? "spectator" : "guest_pvp";
      this.status = "connecting";
      this.statusText = `正在連線至房間 ${cleanCode}…`;
      this.emitStatus();

      let peer;
      try {
        peer = this.createPeerInstance(null);
      } catch (err) {
        this.status = "error";
        this.statusText = err.message || "無法初始化跨機連線。";
        this.emitStatus();
        return false;
      }
      this.peer = peer;

      clearTimeout(this.connectTimeout);
      this.connectTimeout = setTimeout(() => {
        if (this.status === "connecting") {
          this.status = "error";
          this.statusText = `連線房間 ${cleanCode} 逾時，請確認房號正確、房主分頁保持開啟且雙方網路暢通。`;
          this.emitStatus();
        }
      }, 13000);

      peer.on("open", () => {
        const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
          reliable: true,
          metadata: { joinRole: joinRole === "watch" ? "watch" : "play", clientId: this.clientId },
        });
        this.hostConn = conn;

        conn.on("data", (msg) => this.handleClientMessage(msg));

        conn.on("close", () => {
          clearTimeout(this.connectTimeout);
          if (!this.isActive()) return;
          this.status = "error";
          this.statusText = "與房主連線中斷，可點選「重新連線」嘗試接回原房間。";
          this.notify("🔴 與房主連線中斷，請點選頂端房號按鈕重新連線。", true);
          this.emitStatus();
        });

        conn.on("error", () => {
          clearTimeout(this.connectTimeout);
          if (!this.isActive()) return;
          this.status = "error";
          this.statusText = "連線至房主失敗，請確認房號是否正確或稍後重試。";
          this.emitStatus();
        });
      });

      peer.on("error", (err) => {
        clearTimeout(this.connectTimeout);
        const et = err && err.type ? err.type : "";
        this.status = "error";
        this.statusText =
          et === "peer-unavailable"
            ? `查無房號 ${cleanCode}，請確認房主已建立房間並核對 6 碼房號。`
            : `跨機連線發生錯誤（${et || "網路異常"}），請稍後重試。`;
        this.emitStatus();
      });

      return true;
    }

    handleClientMessage(msg) {
      if (!msg || typeof msg !== "object") return;
      const ENG = root.IntelEngine;

      if (msg.type === "pong") return;

      if (msg.type === "cmd_error") {
        this.notify(msg.msg || "該操作未獲房主裁判核准。", true);
        return;
      }

      if (msg.type === "welcome") {
        clearTimeout(this.connectTimeout);
        this.roomMeta = msg.roomMeta || null;
        this.roomKind = (msg.roomMeta && msg.roomMeta.roomKind) || "pvp";
        this.allowSpectatorGodView = Boolean(msg.roomMeta && msg.roomMeta.allowSpectatorGodView);
        if (msg.assignedRole === "play") {
          this.role = "guest_pvp";
          this.mySide = msg.side;
          this.status = "connected";
          this.statusText = `已成功加入房間 ${this.roomCode}（您執${this.mySide === "red" ? "紅軍" : "國軍"}）！`;
        } else {
          this.role = "spectator";
          this.mySide = null;
          this.status = "connected";
          this.statusText = `已進入遠端觀戰房間 ${this.roomCode}！`;
        }
        if (msg.notice) this.notify(msg.notice);
        this.startHeartbeat();
        if (msg.snapshot && ENG) {
          ENG.applyRemoteState(msg.snapshot, {
            mode: this.role === "guest_pvp" ? "online" : "remote_spectator",
            playerSide: this.mySide,
          });
        }
        this.emitStatus();
        return;
      }

      if (msg.type === "meta") {
        this.roomMeta = msg.roomMeta || this.roomMeta;
        if (this.roomMeta) this.allowSpectatorGodView = Boolean(this.roomMeta.allowSpectatorGodView);
        this.emitStatus();
        return;
      }

      if (msg.type === "state") {
        if (msg.roomMeta) {
          this.roomMeta = msg.roomMeta;
          this.allowSpectatorGodView = Boolean(msg.roomMeta.allowSpectatorGodView);
        }
        if (msg.snapshot && ENG) {
          ENG.applyRemoteState(msg.snapshot, {
            mode: this.role === "guest_pvp" ? "online" : "remote_spectator",
            playerSide: this.mySide,
          });
        }
        this.emitStatus();
      }
    }

    sendCommand(action, args = []) {
      if (!this.isGuest() || !this.hostConn || !this.hostConn.open) {
        this.notify("尚未連線至房主，請先重新連線。", true);
        return { ok: false, msg: "尚未連線至房主。" };
      }
      this.safeSend(this.hostConn, { type: "cmd", action, args });
      return { ok: true, pendingRemote: true };
    }

    reconnectClient() {
      if (!this.roomCode || this.isHost()) return;
      const targetRole = this.role === "spectator" ? "watch" : "play";
      this.joinRoom({ roomCode: this.roomCode, joinRole: targetRole });
    }

    startHeartbeat() {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        if (this.isGuest() || this.isRemoteSpectator()) {
          if (this.hostConn && this.hostConn.open) {
            this.safeSend(this.hostConn, { type: "ping", ts: Date.now() });
          }
        }
      }, 12000);
    }
  }

  root.IntelOnline = new IntelOnlineManager();
  root.IntelOnlineClass = IntelOnlineManager;
})(typeof window !== "undefined" ? window : globalThis);
