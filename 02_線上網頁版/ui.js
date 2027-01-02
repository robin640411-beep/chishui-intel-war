// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》桌機與手機雙端響應式互動介面 (ui.js v1.0)
 * 功能亮點：
 *  - 全圖與頭像預載進度幕、全螢幕首頁劇本與模式大廳（底部集中模式鈕＋開始按鈕）
 *  - 四色雙面問號算子（紅／黑／藍／白），背面純淨無編號問號，己方半透明透視角標，敵方完全保密
 *  - 同格多枚算子智慧扇形展開排列、一鍵「整疊集體移動」與逐枚分路移動草稿預覽
 *  - 單格偵查修正即時試算預覽（單格敵問號 +3 至 -3 ＋ 同格己方算子 +1 ＋ 情報 +2 ＋ 偵察兵 +1）
 *  - 觀戰解說即時三視角切換（上帝透視／紅方迷霧／藍方迷霧）、同機雙人換手遮牌、三區梯隊野戰彈窗與百局平衡實驗室
 */
(function () {
  "use strict";

  const DATA = window.INTEL_GAME_DATA;
  const HEXES = DATA.hexes;
  const ENG = window.IntelEngine;
  const AI = window.IntelAI;
  const NET = window.IntelOnline;
  const TUT = window.IntelTutorial;
  const H = window.INTEL_HELPERS;

  function dispatchPlayerCmd(action, args = []) {
    const st = ENG && ENG.state;
    if (st && st.mode === "online" && NET && NET.isGuest()) {
      return NET.sendCommand(action, args);
    }
    if (ENG && typeof ENG[action] === "function") {
      return ENG[action](...args);
    }
    return { ok: false, msg: "找不到對應指令。" };
  }

  function copyTextToClipboard(text, okMsg = "已複製至剪貼簿！") {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showBanner(okMsg, false, 3000))
        .catch(() => {
          window.prompt("請手動複製下方文字：", text);
        });
    } else {
      window.prompt("請手動複製下方文字：", text);
    }
  }

  const COUNTER_STYLES = {
    red: {
      side: "red",
      fill: "#be241c",
      hi: "#ff867a",
      edge: "#590c08",
      inner: "rgba(255, 224, 152, 0.72)",
      bar: "#7d140e",
      barInk: "#fff8ee",
      ink: "#fff8ee",
      badgeBg: "#d62920",
      badgeBorder: "#ffe09a",
      badgeInk: "#fff9ee",
      emblem: "★",
      shortTag: "紅軍",
      mapTag: "紅軍",
      label: "紅軍正規",
      tintStops: [
        { offset: "0%", color: "#fff0ec" },
        { offset: "56%", color: "#f6b7ad" },
        { offset: "100%", color: "#d64d42" },
      ],
    },
    black: {
      side: "red",
      fill: "#221f1c",
      hi: "#eb5042",
      edge: "#d4382c",
      inner: "rgba(244, 210, 139, 0.65)",
      bar: "#161412",
      barInk: "#ffe29e",
      ink: "#ffe29e",
      badgeBg: "#26211d",
      badgeBorder: "#ff6b5e",
      badgeInk: "#ffe4a0",
      emblem: "⚔",
      shortTag: "黑游・紅",
      mapTag: "黑游",
      label: "黑游擊隊",
      tintStops: [
        { offset: "0%", color: "#f1ebe2" },
        { offset: "56%", color: "#c9bfb0" },
        { offset: "100%", color: "#786e60" },
      ],
    },
    blue: {
      side: "kmt",
      fill: "#1752a3",
      hi: "#7ac0ff",
      edge: "#08244d",
      inner: "rgba(182, 220, 255, 0.72)",
      bar: "#0d3269",
      barInk: "#f0f7ff",
      ink: "#f2f8ff",
      badgeBg: "#1a62bf",
      badgeBorder: "#c4e2ff",
      badgeInk: "#f5faff",
      emblem: "☀",
      shortTag: "藍軍",
      mapTag: "藍軍",
      label: "藍中央軍",
      tintStops: [
        { offset: "0%", color: "#e8f3ff" },
        { offset: "56%", color: "#a8cff8" },
        { offset: "100%", color: "#3d82d9" },
      ],
    },
    white: {
      side: "kmt",
      fill: "#f5f9ff",
      hi: "#2b6ec7",
      edge: "#1f58a6",
      inner: "rgba(38, 102, 189, 0.55)",
      bar: "#dce9f8",
      barInk: "#0e2d59",
      ink: "#153d75",
      badgeBg: "#eef5ff",
      badgeBorder: "#1f5db0",
      badgeInk: "#10376e",
      emblem: "🛡",
      shortTag: "白軍・藍",
      mapTag: "白軍",
      label: "白軍閥保安",
      tintStops: [
        { offset: "0%", color: "#ffffff" },
        { offset: "62%", color: "#ebf3fc" },
        { offset: "100%", color: "#b3cdea" },
      ],
    },
  };

  const FACTION_UNIT_ART = {
    red: { file: "unit_red.webp", alt: "紅色正規軍分隊", role: "紅色正規軍" },
    black: { file: "unit_black.webp", alt: "黑色游擊隊", role: "黑色游擊隊" },
    blue: { file: "unit_blue.webp", alt: "藍色正規軍分隊", role: "藍色正規軍" },
    white: { file: "unit_white.webp", alt: "白色保安團分隊", role: "白色保安團" },
  };

  function getUnitPortraitInfo(u) {
    if (!u) return null;
    if (u.isGarrison) {
      return { src: "assets/markers/garrison.png?v=4.8", alt: u.name || "機場警備團", isFactionUnit: true, isGarrison: true };
    }
    const ld = u.leaders && u.leaders[0] ? DATA.leaders[u.leaders[0]] : null;
    if (ld && ld.img) {
      return { src: `assets/portraits/${encodeURIComponent(ld.img)}?v=1.0`, alt: ld.name, isFactionUnit: false, isGarrison: false };
    }
    const f = FACTION_UNIT_ART[u.color] || FACTION_UNIT_ART.red;
    return { src: `assets/portraits/${f.file}?v=5.1`, alt: f.alt, isFactionUnit: true, isGarrison: false };
  }

  function renderPortraitHtml(portInfo, color, extraWrapCls = "", imgCls = "unit-portrait") {
    if (!portInfo || !portInfo.src) return "";
    const cKey = COUNTER_STYLES[color] ? color : "red";
    const garrCls = portInfo.isGarrison ? " is-garrison" : "";
    return `<span class="unit-portrait-wrap pw-${cKey}${garrCls}${extraWrapCls ? " " + extraWrapCls : ""}"><img class="${imgCls}" src="${portInfo.src}" alt="${portInfo.alt || ""}" /></span>`;
  }

  function getUnitRoleFallbackLabel(u) {
    if (!u) return "分隊指揮";
    const f = FACTION_UNIT_ART[u.color] || FACTION_UNIT_ART.red;
    if (u.isSecurityCorps) return "白色保安團";
    if (u.isSplitDetachment) return `${f.role}（拆出分隊）`;
    return f.role;
  }

  const UI = {
    selectedUnitId: null,
    selectedHexId: "1708",
    actionMode: null, // null | 'recon' | 'air_recon' | 'air_strike' | 'scout' | 'infiltrate'
    relocateScoutFrom: null,
    lobbyOpen: true,
    lobbyScenario: 1,
    lobbyMode: "solitaire_red", // solitaire_red | solitaire_kmt | online_pvp | online_watch | spectator | fast
    spectatorView: "god", // 'god' | 'red' | 'kmt' | 'blind'
    onlineHostSide: "red",
    onlineAllowSpecGod: false,
    onlineBroadcastSpecGod: true,
    onlineModalKind: null, // null | 'pvp' | 'watch' | 'manage'
    specCollapsed: false,
    specPlaying: false,
    specTimer: null,
    specSpeedMs: 1300,
    aiTimer: null,
    advisorEnabled: false,
    advisorCollapsed: false,
    advisorSelected: { base: true, tom: true, tom2: true, psych: true, foresight: true },
    advisorCacheKey: "",
    advisorCacheResult: null,
    rosterColorFilter: null,
    mobileTab: "map",
    seenLogSeq: 0,
    lastShownAnimSeq: 0,
    lastMoveAnimSeq: 0,
    lastCombatAnimSeq: 0,
    lastInitAnimSeq: 0,
    activeTrailKind: null,
    activeTrailSeq: 0,
    activeTrailExpireTs: 0,
    trailClearTimer: null,
    mapMoveFx: null,
    mapCombatFx: null,
    mapFxRaf: null,
    battleModalKey: "",
    battleLastPlayedFireSeq: 0,
    battleLastPlayedManSeq: 0,
    battleFinishedSummarySeq: 0,
    battleClosingSummary: null,
    battleAnimTimers: [],
    initModalDelayTimer: null,
    initModalHoldUntil: 0,
    camAnimRaf: null,
    cam: { scale: 0.28, x: 40, y: 20, dragging: false, pinching: false, startX: 0, startY: 0, moved: false },
  };

  const $ = (id) => document.getElementById(id);

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function hexVerticesStr(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i);
      pts.push(`${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`);
    }
    return pts.join(" ");
  }

  function isMobile() {
    return window.innerWidth <= 1024;
  }

  // Determine whose fog-of-war perspective is currently rendered on screen!
  function getCurrentViewer(st) {
    if (!st) return "red";
    if (st.mode === "remote_spectator") {
      if (st.remoteViewerRole !== "god") return "blind";
      return UI.spectatorView || "god";
    }
    if (st.mode === "spectator" || st.mode === "fast") {
      return UI.spectatorView; // 'god' | 'red' | 'kmt' | 'blind'
    }
    return st.playerSide || "red";
  }

  function canSeeCounterTruth(st, counter) {
    if (!st || !counter) return false;
    const viewer = getCurrentViewer(st);
    if (viewer === "blind") return false;
    if (viewer === "god") return true;
    return counter.side === viewer;
  }

  function canSeeUnitTruth(st, unit) {
    if (!st || !unit) return false;
    if (unit.revealed) return true;
    const viewer = getCurrentViewer(st);
    if (viewer === "blind") return false;
    if (viewer === "god") return true;
    return unit.side === viewer;
  }

  function isHumanTurn(st) {
    if (!st || st.ended) return false;
    if (st.mode === "spectator" || st.mode === "fast" || st.mode === "remote_spectator") return false;
    if (st.mode === "online") {
      // 房主建房後須待對手連線成功方可開戰
      if (NET && NET.isHost() && NET.roomKind === "pvp" && !NET.getSummary().guestConnected) return false;
      if (NET && NET.isGuest() && NET.status !== "connected") return false;
      if (st.pendingBlankReturn) return st.pendingBlankReturn.ownerSide === st.playerSide;
      if (st.pendingInitiative) {
        const p = st.pendingInitiative;
        const decider = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
        return decider === st.playerSide;
      }
      if (st.battle) return true;
      return st.initiative === st.playerSide;
    }
    // solitaire
    if (st.pendingBlankReturn) {
      return st.pendingBlankReturn.ownerSide === st.playerSide;
    }
    if (st.pendingInitiative) {
      return st.pendingInitiative.deciderSide === st.playerSide || st.pendingInitiative.kind === "VforI";
    }
    if (st.battle) return true;
    return st.initiative === st.playerSide;
  }

  // ==================== ASSET PRELOADER ====================

  function preloadAllAssets(onDone) {
    const urls = [
      "assets/map_board.webp?v=1.0",
      "assets/icon-192.png?v=1.0",
      "assets/markers/rv.png?v=4.8",
      "assets/markers/militia.png?v=4.8",
      "assets/markers/fort.png?v=4.8",
      "assets/markers/boats.png?v=4.8",
      "assets/markers/broken_bridge.png?v=4.8",
      "assets/markers/pontoon.png?v=4.8",
      "assets/markers/garrison.png?v=4.8",
      "assets/markers/airbase_paralyzed.png?v=4.8",
      "assets/markers/recruited_town.png?v=4.8",
      "assets/markers/weather_fog.png?v=4.8",
      "assets/markers/weather_flood.png?v=4.8",
      "assets/markers/zhaxi.png?v=4.8",
      "assets/markers/scout_red.png?v=4.8",
      "assets/markers/scout_kmt.png?v=4.8",
      "assets/markers/battle_round.png?v=4.8",
      "assets/markers/crit_damage.png?v=4.8",
      "assets/markers/target_lock.png?v=4.8",
      "assets/markers/grenade_used.png?v=4.8",
      "assets/markers/cover.png?v=4.8",
      "assets/rulebook/battle_board_terrain.png?v=4.8",
      "assets/portraits/unit_red.webp?v=5.1",
      "assets/portraits/unit_black.webp?v=5.1",
      "assets/portraits/unit_blue.webp?v=5.1",
      "assets/portraits/unit_white.webp?v=5.1",
    ];
    const seen = new Set(urls);
    for (const ld of Object.values(DATA.leaders || {})) {
      if (ld && ld.img) {
        const u = `assets/portraits/${encodeURIComponent(ld.img)}?v=1.0`;
        if (!seen.has(u)) {
          seen.add(u);
          urls.push(u);
        }
      }
    }
    let loaded = 0;
    const total = urls.length;
    const bar = $("preloadBar");
    const status = $("preloadStatus");

    const tick = () => {
      loaded++;
      const pct = Math.min(100, Math.round((loaded / total) * 100));
      if (bar) bar.style.width = `${pct}%`;
      if (status) status.textContent = `已預載戦場資源 ${loaded} / ${total}（${pct}%）…`.replace("戦", "戰");
      if (loaded >= total) {
        setTimeout(() => {
          const cur = $("preloadCurtain");
          if (cur) cur.classList.add("hidden");
          onDone();
        }, 180);
      }
    };

    for (const u of urls) {
      const img = new Image();
      img.onload = tick;
      img.onerror = tick;
      img.src = u;
    }
  }

  // ==================== CAMERA & PAN / PINCH-ZOOM ====================

  function cancelCamPan() {
    if (UI.camAnimRaf) {
      cancelAnimationFrame(UI.camAnimRaf);
      UI.camAnimRaf = null;
    }
  }

  function applyCamera() {
    const stage = $("mapStage");
    if (!stage) return;
    stage.style.transform = `translate(${UI.cam.x}px, ${UI.cam.y}px) scale(${UI.cam.scale})`;
  }

  function focusHex(hexId, targetScale = null) {
    cancelCamPan();
    const h = HEXES[hexId];
    const vp = $("mapViewport");
    if (!h || !vp) return;
    const rect = vp.getBoundingClientRect();
    const sc = targetScale || (isMobile() ? 0.27 : 0.42);
    UI.cam.scale = Math.max(0.1, Math.min(1.1, sc));
    UI.cam.x = rect.width / 2 - h.x * UI.cam.scale;
    UI.cam.y = rect.height / 2 - h.y * UI.cam.scale;
    applyCamera();
  }

  function panToHexIfOffscreen(hexId) {
    const h = HEXES[hexId];
    const vp = $("mapViewport");
    if (!h || !vp || UI.cam.dragging || UI.cam.pinching) return;
    const rect = vp.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const vx = h.x * UI.cam.scale + UI.cam.x;
    const vy = h.y * UI.cam.scale + UI.cam.y;
    const padX = rect.width * 0.16;
    const padY = rect.height * 0.18;
    if (vx >= padX && vx <= rect.width - padX && vy >= padY && vy <= rect.height - padY) return;
    cancelCamPan();
    const tx = rect.width / 2 - h.x * UI.cam.scale;
    const ty = rect.height / 2 - h.y * UI.cam.scale;
    const sx = UI.cam.x;
    const sy = UI.cam.y;
    let startTs = null;
    const dur = 340;
    const step = (now) => {
      if (UI.cam.dragging || UI.cam.pinching) {
        UI.camAnimRaf = null;
        return;
      }
      if (startTs === null) startTs = now;
      const p = Math.max(0, Math.min(1, (now - startTs) / dur));
      const ease = 1 - Math.pow(1 - p, 3);
      UI.cam.x = sx + (tx - sx) * ease;
      UI.cam.y = sy + (ty - sy) * ease;
      applyCamera();
      if (p < 1) {
        UI.camAnimRaf = requestAnimationFrame(step);
      } else {
        UI.camAnimRaf = null;
      }
    };
    UI.camAnimRaf = requestAnimationFrame(step);
  }

  function zoomFullMap() {
    cancelCamPan();
    const vp = $("mapViewport");
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const sc = Math.min(rect.width / 9933, rect.height / 7016) * 0.96;
    UI.cam.scale = Math.max(0.08, sc);
    UI.cam.x = (rect.width - 9933 * UI.cam.scale) / 2;
    UI.cam.y = (rect.height - 7016 * UI.cam.scale) / 2;
    applyCamera();
  }

  function initViewportInteractions() {
    const vp = $("mapViewport");
    if (!vp) return;
    let pinchDist0 = 0;
    let pinchScale0 = 0.3;

    vp.addEventListener("wheel", (e) => {
      e.preventDefault();
      cancelCamPan();
      const rect = vp.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const oldS = UI.cam.scale;
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      const newS = Math.max(0.09, Math.min(1.15, oldS * factor));
      UI.cam.x = mx - ((mx - UI.cam.x) / oldS) * newS;
      UI.cam.y = my - ((my - UI.cam.y) / oldS) * newS;
      UI.cam.scale = newS;
      applyCamera();
    }, { passive: false });

    vp.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      cancelCamPan();
      UI.cam.dragging = true;
      UI.cam.moved = false;
      UI.cam.startX = e.clientX - UI.cam.x;
      UI.cam.startY = e.clientY - UI.cam.y;
    });

    window.addEventListener("pointermove", (e) => {
      if (!UI.cam.dragging) return;
      const nx = e.clientX - UI.cam.startX;
      const ny = e.clientY - UI.cam.startY;
      if (Math.hypot(nx - UI.cam.x, ny - UI.cam.y) > 4) UI.cam.moved = true;
      UI.cam.x = nx;
      UI.cam.y = ny;
      applyCamera();
    });

    window.addEventListener("pointerup", () => {
      UI.cam.dragging = false;
    });

    // Touch pinch-to-zoom for mobile
    vp.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        UI.cam.pinching = true;
        UI.cam.dragging = false;
        pinchDist0 = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchScale0 = UI.cam.scale;
      }
    }, { passive: true });

    vp.addEventListener("touchmove", (e) => {
      if (UI.cam.pinching && e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (pinchDist0 > 10) {
          UI.cam.scale = Math.max(0.09, Math.min(1.15, pinchScale0 * (d / pinchDist0)));
          applyCamera();
        }
      }
    }, { passive: true });

    vp.addEventListener("touchend", () => {
      UI.cam.pinching = false;
    });
  }

  // ==================== BANNERS & MODALS ====================

  let bannerTimer = null;
  function showBanner(msg, isErr = false, durationMs = 4200) {
    const b = $("contextBanner");
    if (!b) return;
    b.innerHTML = msg;
    b.classList.toggle("err", Boolean(isErr));
    b.classList.remove("hidden");
    clearTimeout(bannerTimer);
    if (durationMs > 0) {
      bannerTimer = setTimeout(() => b.classList.add("hidden"), durationMs);
    }
  }

  function hideBanner() {
    clearTimeout(bannerTimer);
    const b = $("contextBanner");
    if (b) b.classList.add("hidden");
  }

  function clearBattleAnimTimers() {
    for (const t of UI.battleAnimTimers || []) clearTimeout(t);
    UI.battleAnimTimers = [];
  }

  function openModal(html, cardClass = "") {
    const card = $("modalCard");
    card.className = cardClass ? `modal-card ${cardClass}` : "modal-card";
    card.innerHTML = html;
    $("modalBackdrop").classList.remove("hidden");
  }

  function closeModal() {
    clearBattleAnimTimers();
    UI.battleModalKey = "";
    UI.onlineModalKind = null;
    const card = $("modalCard");
    if (card) {
      card.className = "modal-card";
      card.innerHTML = "";
    }
    $("modalBackdrop").classList.add("hidden");
  }

  // ==================== HOME LOBBY ====================

  function renderHomeLobby() {
    const el = $("homeLobby");
    if (!el) return;
    if (!UI.lobbyOpen) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");

    const modeOptions = [
      { id: "solitaire_red", label: "🔴 扮演紅軍（對電腦）", mobileLabel: "🔴 扮演紅軍" },
      { id: "solitaire_kmt", label: "🔵 扮演國軍（對電腦）", mobileLabel: "🔵 扮演國軍" },
      { id: "online_pvp", label: "🌐 不同機連線對戰", mobileLabel: "🌐 連線對戰" },
      { id: "online_watch", label: "📡 不同機遠端觀戰", mobileLabel: "📡 遠端觀戰" },
      { id: "spectator", label: "👁 本機電腦觀戰", mobileLabel: "👁 本機觀戰" },
      { id: "fast", label: "⚡ 快速模擬（1／30／50／100 局）", mobileLabel: "⚡ 快速模擬" },
    ];

    const scCardsHtml = DATA.scenarios
      .map((sc) => {
        const sel = sc.num === UI.lobbyScenario ? " selected" : "";
        return `
          <div class="sc-card${sel}" data-sc="${sc.num}">
            <div class="sc-card-top">
              <span class="sc-code">${sc.code}</span>
              <span class="sc-scale">${sc.scaleTag}</span>
            </div>
            <div class="sc-title">${sc.title}</div>
            <div class="sc-desc">${sc.date}｜${sc.theaterFocus}</div>
          </div>
        `;
      })
      .join("");

    const mob = isMobile();
    const modesHtml = modeOptions
      .map(
        (m) =>
          `<button class="mode-pill${m.id === UI.lobbyMode ? " active" : ""}" data-mode="${m.id}">${
            mob ? m.mobileLabel : m.label
          }</button>`
      )
      .join("");

    el.innerHTML = `
      <div class="lobby-header">
        <div class="lobby-brand-row">
          <div class="lobby-brand">
            <img src="assets/icon-192.png?v=1.0" alt="赤水情報戰" />
            <div>
              <h1>赤水情報戰</h1>
              <p>1935 川黔滇湘四色雙面問號算子情報戰棋｜零時間軸・主動權博弈・單格偵查掃雷</p>
            </div>
          </div>
          ${ENG.state && mob ? `<button class="btn-brass lobby-resume-mob" id="lobbyResumeBtn">↩ 回戰局</button>` : ""}
        </div>
        <div class="lobby-hdr-tools">
          <button class="btn-tutorial" id="lobbyTutorialBtn">${mob ? "🎓 教學" : "🎓 十步教學"}</button>
          <button class="btn-brass" id="lobbyDocsBtn">${mob ? "📚 四冊手冊" : "📚 手冊與下載（四冊）"}</button>
          <button class="btn-outline" id="lobbyRulesBtn">${mob ? "🔎 速查" : "🔎 規則速查"}</button>
          <button class="btn-outline" id="lobbyChangelogBtn">${mob ? "📋 更新" : "📋 更新說明"}</button>
          ${ENG.state && !mob ? `<button class="btn-brass" id="lobbyResumeBtn">↩ 回到戰局</button>` : ""}
        </div>
      </div>

      <div class="lobby-body">
        <div class="lobby-grid">${scCardsHtml}</div>
      </div>

      <div class="lobby-footer">
        <div class="mode-pills">${modesHtml}</div>
        <button class="btn-start-big" id="lobbyStartBtn">⚔ 開始戰役</button>
      </div>
    `;

    el.querySelectorAll(".sc-card").forEach((card) => {
      card.onclick = () => {
        UI.lobbyScenario = Number(card.getAttribute("data-sc"));
        renderHomeLobby();
      };
    });
    el.querySelectorAll(".mode-pill").forEach((btn) => {
      btn.onclick = () => {
        UI.lobbyMode = btn.getAttribute("data-mode");
        renderHomeLobby();
      };
    });
    $("lobbyTutorialBtn").onclick = () => launchMatch(0, "solitaire_red", true);
    $("lobbyDocsBtn").onclick = () => openDocsLibraryModal();
    $("lobbyRulesBtn").onclick = () => openRulesModal();
    $("lobbyChangelogBtn").onclick = () => openChangelogModal();
    if ($("lobbyResumeBtn")) {
      $("lobbyResumeBtn").onclick = () => {
        UI.lobbyOpen = false;
        renderHomeLobby();
      };
    }
    $("lobbyStartBtn").onclick = () => {
      if (UI.lobbyMode === "online_pvp") {
        openOnlinePvpModal(UI.lobbyScenario);
      } else if (UI.lobbyMode === "online_watch") {
        openOnlineWatchModal(UI.lobbyScenario);
      } else {
        launchMatch(UI.lobbyScenario, UI.lobbyMode, UI.lobbyScenario === 0);
      }
    };
  }

  // ==================== ONLINE ROOM & REMOTE SPECTATOR MODALS ====================

  function resetUiStateForMatch() {
    stopAllTimers();
    UI.actionMode = null;
    UI.relocateScoutFrom = null;
    UI.lobbyOpen = false;
    UI.advisorCacheKey = "";
    UI.advisorCacheResult = null;
    UI.rosterColorFilter = null;
    UI.lastMoveAnimSeq = 0;
    UI.lastCombatAnimSeq = 0;
    UI.lastInitAnimSeq = 0;
    UI.activeTrailKind = null;
    UI.activeTrailSeq = 0;
    UI.activeTrailExpireTs = 0;
    clearTimeout(UI.trailClearTimer);
    UI.mapMoveFx = null;
    UI.mapCombatFx = null;
    UI.battleModalKey = "";
    UI.battleLastPlayedFireSeq = 0;
    UI.battleLastPlayedManSeq = 0;
    UI.battleFinishedSummarySeq = 0;
    UI.battleClosingSummary = null;
  }

  function launchHostRoomMatch(scNum, roomKind, hostSide, allowSpecGod) {
    resetUiStateForMatch();
    UI.advisorEnabled = false;
    syncAdvisorToggleButtons();
    TUT.stop();

    const mode = roomKind === "broadcast" ? "spectator" : "online";
    const playerSide = roomKind === "broadcast" ? "red" : hostSide;
    if (roomKind === "broadcast") UI.spectatorView = "god";
    ENG.loadScenario(scNum, { mode, playerSide });
    const st = ENG.state;
    const myFirst = st.units.find((u) => u.side === st.initiative && !u.eliminated);
    UI.selectedUnitId = myFirst ? myFirst.id : null;
    UI.selectedHexId = st.scenario.structured.focusHex || (myFirst ? myFirst.hex : "1708");
    renderHomeLobby();
    setTimeout(() => focusHex(UI.selectedHexId), 40);

    NET.createRoom({
      roomKind,
      hostSide,
      allowSpectatorGodView: Boolean(allowSpecGod),
    });
    openRoomManageModal();
  }

  function openOnlinePvpModal(scNum = UI.lobbyScenario, prefillCode = "") {
    const sc = DATA.scenarios.find((s) => s.num === Number(scNum)) || DATA.scenarios[1];
    const netSum = NET ? NET.getSummary() : null;
    const statusBox =
      netSum && netSum.statusText && netSum.role !== "none"
        ? `<div class="room-status-box${netSum.status === "error" ? " is-error" : netSum.status !== "connected" ? " is-waiting" : ""}">${netSum.statusText}</div>`
        : "";

    UI.onlineModalKind = "pvp";
    openModal(`
      <div class="modal-hdr">
        <h2>🌐 不同機開房對戰（跨裝置雙人連線）</h2>
        <button class="btn-outline" id="mClose">關閉</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
        <p style="margin:0;color:var(--muted);font-size:13.5px;">免帳號免伺服器，雙方各持手機或電腦即時對弈！由房主端擔任權威裁判，傳輸資料嚴格過濾敵方問號底牌，真正實現零洩密情報迷霧戰。</p>
        ${statusBox}
        <div class="room-section">
          <h3>🏠 方式一：建立對戰房間（擔任房主）</h3>
          <div style="font-size:13px;color:var(--ink);">已選劇本：<b>${sc.code} ${sc.title}</b>（${sc.scaleTag}）</div>
          <div class="room-side-row">
            <button type="button" class="room-side-btn${UI.onlineHostSide === "red" ? " active-red" : ""}" id="btnPickHostRed">🔴 房主執紅軍</button>
            <button type="button" class="room-side-btn${UI.onlineHostSide === "kmt" ? " active-kmt" : ""}" id="btnPickHostKmt">🔵 房主執國軍</button>
          </div>
          <label class="room-check-row">
            <input type="checkbox" id="chkAllowSpecGod" ${UI.onlineAllowSpecGod ? "checked" : ""} />
            <span><b>允許不同機觀戰者開啟上帝視角</b><br/><span style="font-size:12px;color:var(--muted);">未勾選（預設）：遠端觀戰採「雙盲迷霧」，看不到雙方隱藏底牌以防旁觀通風報信。</span></span>
          </label>
          <button class="btn-crimson" id="btnCreatePvpRoom" style="padding:11px 16px;font-size:15px;">🌐 建立房間並產生 6 碼房號</button>
        </div>

        <div class="room-section">
          <h3>⚔ 方式二：輸入 6 碼房號加入對手房間</h3>
          <div class="room-input-row">
            <input id="inpJoinPvpCode" class="room-code-input" type="text" inputmode="numeric" maxlength="6" placeholder="輸入 6 位數字房號" value="${prefillCode}" />
            <button class="btn-brass" id="btnJoinPvpRoom" style="padding:10px 18px;font-size:15px;">⚔ 加入開戰</button>
          </div>
        </div>
      </div>
    `);
    $("mClose").onclick = closeModal;
    $("btnPickHostRed").onclick = () => {
      UI.onlineHostSide = "red";
      openOnlinePvpModal(scNum, $("inpJoinPvpCode") ? $("inpJoinPvpCode").value : prefillCode);
    };
    $("btnPickHostKmt").onclick = () => {
      UI.onlineHostSide = "kmt";
      openOnlinePvpModal(scNum, $("inpJoinPvpCode") ? $("inpJoinPvpCode").value : prefillCode);
    };
    $("chkAllowSpecGod").onchange = (e) => {
      UI.onlineAllowSpecGod = Boolean(e.target.checked);
    };
    $("btnCreatePvpRoom").onclick = () => {
      launchHostRoomMatch(sc.num, "pvp", UI.onlineHostSide, UI.onlineAllowSpecGod);
    };
    $("btnJoinPvpRoom").onclick = () => {
      const code = ($("inpJoinPvpCode") && $("inpJoinPvpCode").value) || "";
      UI.advisorEnabled = false;
      syncAdvisorToggleButtons();
      TUT.stop();
      NET.joinRoom({ roomCode: code, joinRole: "play" });
    };
  }

  function openOnlineWatchModal(scNum = UI.lobbyScenario, prefillCode = "") {
    const sc = DATA.scenarios.find((s) => s.num === Number(scNum)) || DATA.scenarios[1];
    const netSum = NET ? NET.getSummary() : null;
    const statusBox =
      netSum && netSum.statusText && netSum.role !== "none"
        ? `<div class="room-status-box${netSum.status === "error" ? " is-error" : netSum.status !== "connected" ? " is-waiting" : ""}">${netSum.statusText}</div>`
        : "";

    UI.onlineModalKind = "watch";
    openModal(`
      <div class="modal-hdr">
        <h2>📡 不同機遠端觀戰與電腦對決直播房</h2>
        <button class="btn-outline" id="mClose">關閉</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
        <p style="margin:0;color:var(--muted);font-size:13.5px;">可用第三台（或多台）手機／電腦輸入 6 碼房號即時同步觀看雙人對戰或電腦對決實況！</p>
        ${statusBox}
        <div class="room-section">
          <h3>👁 方式一：輸入 6 碼房號加入遠端觀戰</h3>
          <div class="room-input-row">
            <input id="inpJoinWatchCode" class="room-code-input" type="text" inputmode="numeric" maxlength="6" placeholder="輸入 6 位數字房號" value="${prefillCode}" />
            <button class="btn-brass" id="btnJoinWatchRoom" style="padding:10px 18px;font-size:15px;">📡 進入觀戰</button>
          </div>
        </div>

        <div class="room-section">
          <h3>📺 方式二：開設「電腦對決遠端直播房」（由您操控節奏，親友跨機同步觀戰）</h3>
          <div style="font-size:13px;color:var(--ink);">已選劇本：<b>${sc.code} ${sc.title}</b>（${sc.scaleTag}）</div>
          <label class="room-check-row">
            <input type="checkbox" id="chkBroadcastSpecGod" ${UI.onlineBroadcastSpecGod ? "checked" : ""} />
            <span><b>開放遠端觀戰切換「上帝透視／紅霧／藍霧／雙盲」視角</b><br/><span style="font-size:12px;color:var(--muted);">預設開啟，適合多人一起研究五代白箱電腦的心理戰走法。</span></span>
          </label>
          <button class="btn-crimson" id="btnCreateBroadcastRoom" style="padding:11px 16px;font-size:15px;">📺 建立電腦對決直播房</button>
        </div>
      </div>
    `);
    $("mClose").onclick = closeModal;
    $("chkBroadcastSpecGod").onchange = (e) => {
      UI.onlineBroadcastSpecGod = Boolean(e.target.checked);
    };
    $("btnJoinWatchRoom").onclick = () => {
      const code = ($("inpJoinWatchCode") && $("inpJoinWatchCode").value) || "";
      UI.advisorEnabled = false;
      syncAdvisorToggleButtons();
      TUT.stop();
      NET.joinRoom({ roomCode: code, joinRole: "watch" });
    };
    $("btnCreateBroadcastRoom").onclick = () => {
      launchHostRoomMatch(sc.num, "broadcast", "red", UI.onlineBroadcastSpecGod);
    };
  }

  function openRoomManageModal() {
    if (!NET || !NET.isActive()) return;
    const s = NET.getSummary();
    const isHost = NET.isHost();
    const isPvp = s.roomKind === "pvp";
    const playUrl = NET.buildInviteUrl("play");
    const watchUrl = NET.buildInviteUrl("watch");
    const roleLabel =
      s.role === "host_pvp"
        ? `房主（執${s.hostSide === "red" ? "🔴 紅軍" : "🔵 國軍"}）`
        : s.role === "host_broadcast"
        ? "主播（電腦對決直播房）"
        : s.role === "guest_pvp"
        ? `客端參戰（執${s.mySide === "red" ? "🔴 紅軍" : "🔵 國軍"}）`
        : "遠端觀戰席";

    const stCls = s.status === "error" ? " is-error" : s.status !== "connected" ? " is-waiting" : "";
    UI.onlineModalKind = "manage";
    openModal(`
      <div class="modal-hdr">
        <h2>🌐 跨機房間管理（${isPvp ? "不同機雙人對戰" : "電腦對決直播房"}）</h2>
        <button class="btn-outline" id="mClose">回到戰場</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
        <div class="room-code-box">
          <div>
            <div style="font-size:12px;color:var(--muted);">六位數連線房號</div>
            <div class="room-code-digits">${s.roomCode || "------"}</div>
          </div>
          <button class="btn-brass" id="btnCopyRoomCode" style="padding:9px 14px;">📋 複製房號</button>
        </div>

        <div class="room-status-box${stCls}">
          <div>${s.statusText || "連線就緒"}</div>
          <div style="font-size:12px;opacity:0.9;margin-top:4px;">
            您的身分：<b>${roleLabel}</b> ｜ ${
              isPvp ? `對手狀態：<b>${s.guestConnected ? "🟢 已連線" : "🟡 等候加入中"}</b> ｜ ` : ""
            }遠端觀戰：<b>${s.spectatorCount} 人</b> ｜ 觀戰視角：<b>${s.allowSpectatorGodView ? "開放上帝與雙霧切換" : "雙盲迷霧防報牌"}</b>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${isPvp && isHost ? `<button class="btn-crimson" id="btnCopyPlayLink" style="flex:1 1 180px;padding:10px 12px;">⚔ 複製「對手參戰」連結</button>` : ""}
          <button class="btn-blue" id="btnCopyWatchLink" style="flex:1 1 180px;padding:10px 12px;">📡 複製「遠端觀戰」連結</button>
        </div>

        ${
          isHost
            ? `<label class="room-check-row">
                <input type="checkbox" id="chkLiveAllowSpecGod" ${s.allowSpectatorGodView ? "checked" : ""} />
                <span><b>即時開放遠端觀戰者上帝與雙霧視角切換</b><br/><span style="font-size:12px;color:var(--muted);">隨時可開關；關閉時所有遠端觀戰者即時切回「雙盲迷霧」，從傳輸層不傳送隱藏底牌。</span></span>
              </label>`
            : ""
        }

        <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:4px;">
          ${!isHost ? `<button class="btn-brass" id="btnRoomReconnect">🔄 重新連線原房間</button>` : `<span style="font-size:12px;color:var(--muted);align-self:center;">💡 房主請保持本分頁開啟，對手斷線重開同房號即可自動續盤。</span>`}
          <button class="btn-outline" id="btnRoomLeave" style="border-color:#e06358;color:#ffb8b0;">🚪 離開房間</button>
        </div>
      </div>
    `);
    $("mClose").onclick = closeModal;
    $("btnCopyRoomCode").onclick = () => copyTextToClipboard(s.roomCode, `已複製房號 ${s.roomCode}！`);
    if ($("btnCopyPlayLink")) {
      $("btnCopyPlayLink").onclick = () => copyTextToClipboard(playUrl, "已複製「對手參戰連結」，傳給對手點開即可直接入房！");
    }
    $("btnCopyWatchLink").onclick = () => copyTextToClipboard(watchUrl, "已複製「遠端觀戰連結」，傳給親友即可多機同步觀戰！");
    if ($("chkLiveAllowSpecGod")) {
      $("chkLiveAllowSpecGod").onchange = (e) => {
        NET.setAllowSpectatorGodView(Boolean(e.target.checked));
      };
    }
    if ($("btnRoomReconnect")) {
      $("btnRoomReconnect").onclick = () => NET.reconnectClient();
    }
    $("btnRoomLeave").onclick = () => {
      NET.leaveRoom();
      closeModal();
      UI.lobbyOpen = true;
      renderHomeLobby();
      renderRoomPill();
    };
  }

  function renderRoomPill() {
    const btn = $("btnRoomPill");
    if (!btn) return;
    if (!NET || !NET.isActive()) {
      btn.classList.add("hidden");
      return;
    }
    const s = NET.getSummary();
    btn.classList.remove("hidden");
    btn.classList.remove("room-waiting", "room-error");
    let dot = "🟢";
    if (s.status === "error") {
      dot = "🔴";
      btn.classList.add("room-error");
    } else if (s.status !== "connected") {
      dot = "🟡";
      btn.classList.add("room-waiting");
    }
    const roleTag = s.role === "spectator" ? "觀戰" : s.role === "host_broadcast" ? "直播" : "房號";
    const specTxt = s.spectatorCount > 0 ? `｜👁${s.spectatorCount}` : "";
    btn.textContent = `${dot} ${roleTag} ${s.roomCode}${specTxt}`;
  }

  function openDocsLibraryModal() {
    openModal(`
      <div class="modal-hdr">
        <h2>📚 《赤水情報戰》四冊典藏手冊與下載中心</h2>
        <button class="btn-outline" id="mClose">關閉</button>
      </div>
      <div class="modal-body">
        <p style="margin:0 0 12px;color:var(--muted);font-size:13.5px;">全套四冊均採護眼大字排版與全彩真實版圖圖例，點選即可線上閱讀或直接下載離線列印保存：</p>
        <div class="docs-lib-grid">
          <div class="docs-lib-card">
            <div class="docs-lib-title">🎯 新手實戰教學與白箱攻略手冊</div>
            <div class="docs-lib-desc">二十一頁九張全彩圖例，彙整四千八百局白箱心理博弈、空白誘餌心理學、反反心理與以真亂假四大招。</div>
            <div class="docs-lib-actions">
              <a class="btn-brass" href="beginner_guide.html?v=4.8" target="_blank" rel="noopener">📖 線上閱讀</a>
              <a class="btn-outline" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%96%B0%E6%89%8B%E6%95%99%E5%AD%B8%E8%88%87%E7%99%BD%E7%AE%B1%E6%94%BB%E7%95%A5%E6%89%8B%E5%86%8A.pdf?v=4.8" download="赤水情報戰_新手教學與白箱攻略手冊.pdf">⬇ 下載手冊</a>
            </div>
          </div>
          <div class="docs-lib-card">
            <div class="docs-lib-title">📚 正式規則書與圖解手冊</div>
            <div class="docs-lib-desc">完整收錄九大行動、四種主動權結尾、單格偵查表、二十八款插畫標記圖鑑與十六張全彩實戰圖例。</div>
            <div class="docs-lib-actions">
              <a class="btn-brass" href="rulebook.html?v=4.8" target="_blank" rel="noopener">📖 線上閱讀</a>
              <a class="btn-outline" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E8%A6%8F%E5%89%87%E6%9B%B8%E8%88%87%E5%9C%96%E8%A7%A3%E6%89%8B%E5%86%8A.pdf?v=4.8" download="赤水情報戰_正式規則書與圖解手冊.pdf">⬇ 下載規則書</a>
            </div>
          </div>
          <div class="docs-lib-card">
            <div class="docs-lib-title">📜 正式劇本書與二十二位將領圖鑑</div>
            <div class="docs-lib-desc">收錄教學局與十二場正式戰役開局佈防實景圖、專屬勝利條件，以及紅藍二十二位史實將領肖像與特技詳解。</div>
            <div class="docs-lib-actions">
              <a class="btn-brass" href="scenario_book.html?v=4.8" target="_blank" rel="noopener">📖 線上閱讀</a>
              <a class="btn-outline" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E5%8A%87%E6%9C%AC%E6%9B%B8%E8%88%87%E5%B0%87%E9%A0%98%E5%9C%96%E9%91%91.pdf?v=4.8" download="赤水情報戰_正式劇本書與將領圖鑑.pdf">⬇ 下載劇本書</a>
            </div>
          </div>
          <div class="docs-lib-card">
            <div class="docs-lib-title">🃏 四頁橫式玩家幫助卡與實體戰鬥圖</div>
            <div class="docs-lib-desc">桌邊速查全套行動表、偵查修正階梯、實體三區山地野戰戰鬥圖與完整火力／穿插／脫離檢定表。</div>
            <div class="docs-lib-actions">
              <a class="btn-brass" href="player_aid.html?v=4.8" target="_blank" rel="noopener">📖 線上檢視</a>
              <a class="btn-outline" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E7%8E%A9%E5%AE%B6%E5%B9%AB%E5%8A%A9%E5%8D%A1%E8%88%87%E6%88%B0%E9%AC%A5%E5%9C%96.pdf?v=4.8" download="赤水情報戰_玩家幫助卡與戰鬥圖.pdf">⬇ 下載幫助卡</a>
            </div>
          </div>
        </div>
      </div>
    `);
    $("mClose").onclick = closeModal;
  }

  function launchMatch(scNum, modeKey, startTutorial = false) {
    if (NET && NET.isActive()) NET.leaveRoom();
    resetUiStateForMatch();
    closeModal();

    let mode = "solitaire";
    let playerSide = "red";
    if (modeKey === "solitaire_kmt") {
      mode = "solitaire";
      playerSide = "kmt";
    } else if (modeKey === "spectator") {
      mode = "spectator";
      playerSide = "red";
      UI.spectatorView = "god";
    } else if (modeKey === "fast") {
      mode = "fast";
      playerSide = "red";
      UI.spectatorView = "god";
    }

    if (startTutorial) TUT.start();
    else TUT.stop();

    ENG.loadScenario(scNum, { mode, playerSide });
    const st = ENG.state;
    const myFirst = st.units.find((u) => u.side === st.initiative && !u.eliminated);
    UI.selectedUnitId = myFirst ? myFirst.id : null;
    UI.selectedHexId = st.scenario.structured.focusHex || (myFirst ? myFirst.hex : "1708");
    renderHomeLobby();
    renderRoomPill();
    setTimeout(() => focusHex(UI.selectedHexId), 40);
    if (mode === "fast") {
      // 選擇「快速模擬」後直接開啟 1／30／50／100 局批次快速模擬控制台，絕不空停在靜止地圖！
      setTimeout(() => openBalanceLabModal(scNum), 60);
    }
  }

  function stopAllTimers() {
    clearTimeout(UI.aiTimer);
    clearTimeout(UI.specTimer);
    clearTimeout(UI.initModalDelayTimer);
    clearTimeout(UI.trailClearTimer);
    UI.initModalHoldUntil = 0;
    clearBattleAnimTimers();
    if (UI.mapFxRaf) {
      cancelAnimationFrame(UI.mapFxRaf);
      UI.mapFxRaf = null;
    }
    UI.specPlaying = false;
  }

  // ==================== SVG BOARD RENDERING (4-COLOR DOUBLE-SIDED COUNTERS) ====================

  function renderBoardSvg(st) {
    const svg = $("boardSvg");
    if (!svg || !st) return;
    svg.innerHTML = "";

    // Shared 4-color watercolor radial tint backdrops for ink-and-wash portraits on counters & move ghosts
    const sharedDefs = svgEl("defs", { id: "sharedCounterDefs" });
    for (const [colKey, stc] of Object.entries(COUNTER_STYLES)) {
      const rg = svgEl("radialGradient", {
        id: `portTint-${colKey}`,
        cx: "50%",
        cy: "42%",
        r: "68%",
      });
      for (const stop of stc.tintStops || []) {
        rg.appendChild(svgEl("stop", { offset: stop.offset, "stop-color": stop.color }));
      }
      sharedDefs.appendChild(rg);
    }
    svg.appendChild(sharedDefs);

    const draft = st.moveDraft;
    const scSt = st.scenario.structured;
    const side = st.initiative;

    // Layer 1: Strategic objective hex rings (Breakout / RV / Goal cities / Directives)
    const gObj = svgEl("g", { id: "layerObjectives" });
    const markHex = (hid, stroke, label, dash = "") => {
      const h = HEXES[hid];
      if (!h) return;
      gObj.appendChild(
        svgEl("polygon", {
          points: hexVerticesStr(h.x, h.y, 214),
          fill: "none",
          stroke,
          "stroke-width": 12,
          "stroke-dasharray": dash,
          opacity: 0.85,
        })
      );
      if (label) {
        const bg = svgEl("rect", {
          x: h.x - 86,
          y: h.y - 208,
          width: 172,
          height: 44,
          rx: 10,
          fill: stroke,
          opacity: 0.92,
        });
        const tx = svgEl("text", {
          x: h.x,
          y: h.y - 178,
          "text-anchor": "middle",
          fill: "#fff9ec",
          "font-size": 24,
          "font-weight": 800,
        });
        tx.textContent = label;
        gObj.appendChild(bg);
        gObj.appendChild(tx);
      }
    };

    const vRules = scSt.victory || null;
    if (vRules) {
      const markRules = (rules, strokeColor) => {
        for (const r of rules || []) {
          if (r.type === "allOf") markRules(r.clauses, strokeColor);
          else if (r.type === "unitReach") for (const h of r.hexes || []) markHex(h, strokeColor, "目標抵達", "18 10");
          else if (r.type === "hexCubes") for (const h of r.hexes || []) markHex(h, strokeColor, `集結${r.minCubes}塊`, "12 8");
          else if (r.type === "multiHexControl") for (const h of r.hexes || []) markHex(h, strokeColor, "控制要點");
          else if (r.type === "paralyzeAirbases") for (const h of r.hexes || []) markHex(h, strokeColor, "癱瘓機場", "14 8");
        }
      };
      markRules(vRules.red, "#c43026");
      markRules(vRules.kmt, "#2c64b8");
    }

    // Layer 1B: Original Illustrated Board Markers (會合點 rv.png、民團封鎖 militia.png、國軍碉堡 fort.png、扎西整編 zhaxi.png、已奪渡船 boats.png、工兵浮橋、斷渡紅叉！)
    const drawMarkerTile = (parent, x, y, imgName, size = 104, clickHex = null) => {
      const mg = svgEl("g", { style: clickHex ? "cursor:pointer;" : "" });
      mg.appendChild(
        svgEl("rect", {
          x: x - size / 2 + 5,
          y: y - size / 2 + 6,
          width: size,
          height: size,
          rx: 14,
          fill: "rgba(0,0,0,0.42)",
        })
      );
      mg.appendChild(
        svgEl("image", {
          href: `assets/markers/${imgName}?v=4.8`,
          x: x - size / 2,
          y: y - size / 2,
          width: size,
          height: size,
        })
      );
      if (clickHex) {
        mg.addEventListener("click", (e) => {
          e.stopPropagation();
          onHexClicked(clickHex);
        });
      }
      parent.appendChild(mg);
    };

    // Unclaimed RV icons
    for (const hid of scSt.rvHexes || []) {
      if (!st.markers.rvClaimed.has(hid) && HEXES[hid]) {
        drawMarkerTile(gObj, HEXES[hid].x - 122, HEXES[hid].y - 110, "rv.png", 98, hid);
      }
    }
    // Active Militia Blockade icons (民團封鎖)
    for (const hid of st.markers.militia || []) {
      if (HEXES[hid]) {
        drawMarkerTile(gObj, HEXES[hid].x - 122, HEXES[hid].y + 105, "militia.png", 98, hid);
      }
    }
    // KMT Permanent Pillboxes (國軍永久碉堡群)
    for (const hid of st.markers.pillboxes || []) {
      if (HEXES[hid]) {
        drawMarkerTile(gObj, HEXES[hid].x + 122, HEXES[hid].y - 108, "fort.png", 98, hid);
      }
    }
    // Zhaxi Reorg marker (1206 扎西整編)
    if (!st.zhaxiDone && HEXES["1206"] && st.units.some((u) => u.side === "red" && u.hasBaggage)) {
      drawMarkerTile(gObj, HEXES["1206"].x + 122, HEXES["1206"].y - 108, "zhaxi.png", 98, "1206");
    }
    // Recruited / Replenished Towns (本鎮已擴紅／整補，每局限一次)
    for (const hid of st.markers.recruitedTowns || []) {
      if (HEXES[hid]) {
        drawMarkerTile(gObj, HEXES[hid].x + 122, HEXES[hid].y + 108, "recruited_town.png", 84, hid);
      }
    }
    // Seized Boats (已奪渡船), Burned Ferries (專屬「斷橋斷渡」插畫標記), & Red Pontoon Bridges (專屬「工兵浮橋」插畫標記) along river edges!
    const edgeMidpoint = (ek) => {
      const f = DATA.ferries && DATA.ferries[ek];
      const [a, b] = String(ek).split("-");
      if (f && Array.isArray(f.mid) && f.mid.length === 2) {
        return { x: f.mid[0], y: f.mid[1], a };
      }
      if (!HEXES[a] || !HEXES[b]) return null;
      return { x: (HEXES[a].x + HEXES[b].x) / 2, y: (HEXES[a].y + HEXES[b].y) / 2, a };
    };
    for (const ek of st.markers.boats || []) {
      const m = edgeMidpoint(ek);
      if (m) drawMarkerTile(gObj, m.x, m.y, "boats.png", 92, m.a);
    }
    for (const ek of st.markers.burnedFerries || []) {
      const m = edgeMidpoint(ek);
      if (m) drawMarkerTile(gObj, m.x, m.y, "broken_bridge.png", 104, m.a);
    }
    for (const ek of st.markers.pontoonBridges || []) {
      const m = edgeMidpoint(ek);
      if (m) drawMarkerTile(gObj, m.x, m.y, "pontoon.png", 104, m.a);
    }

    // Selected hex highlight ring
    if (UI.selectedHexId && HEXES[UI.selectedHexId]) {
      const sh = HEXES[UI.selectedHexId];
      gObj.appendChild(
        svgEl("polygon", {
          points: hexVerticesStr(sh.x, sh.y, 224),
          fill: "rgba(244, 210, 139, 0.14)",
          stroke: "#f4d28b",
          "stroke-width": 14,
        })
      );
    }
    svg.appendChild(gObj);

    // Layer 2: Action Target / Move Draft Reachable Highlights
    const gHi = svgEl("g", { id: "layerHighlights" });
    if (draft) {
      // Draw planned paths for moved groups / stacks
      for (const grp of Object.values(draft.groups || {})) {
        if (grp.path.length >= 2) {
          const pts = grp.path.map((hid) => `${HEXES[hid].x},${HEXES[hid].y}`).join(" ");
          gHi.appendChild(
            svgEl("polyline", {
              points: pts,
              fill: "none",
              stroke: grp.id === draft.selectedGroupId ? "#ffe082" : "#f5a742",
              "stroke-width": grp.id === draft.selectedGroupId ? 16 : 10,
              "stroke-dasharray": "24 14",
              "stroke-linecap": "round",
              opacity: 0.92,
            })
          );
        }
      }
      // Highlight reachable next hexes for selected group / stack
      const nexts = ENG.getReachableNextHexes(draft.selectedGroupId);
      for (const nx of nexts) {
        const nh = HEXES[nx.hex];
        if (!nh) continue;
        const poly = svgEl("polygon", {
          points: hexVerticesStr(nh.x, nh.y, 218),
          fill: nx.unbridgedRiver ? "rgba(245, 166, 35, 0.32)" : "rgba(64, 196, 118, 0.28)",
          stroke: nx.unbridgedRiver ? "#ffb74d" : "#66e89b",
          "stroke-width": 12,
          style: "cursor:pointer;",
        });
        poly.addEventListener("click", (e) => {
          e.stopPropagation();
          onHexClicked(nx.hex);
        });
        gHi.appendChild(poly);
      }
    } else if (UI.actionMode) {
      let targetHexSet = new Set();
      let strokeCol = "#ff6e5e";
      if (UI.actionMode === "recon") {
        targetHexSet = new Set(ENG.getLegalGroundReconTargets(side).map((c) => c.hex));
      } else if (UI.actionMode === "air_recon") {
        targetHexSet = new Set(ENG.getLegalAirReconTargets().map((c) => c.hex));
        strokeCol = "#6bb5ff";
      } else if (UI.actionMode === "air_strike") {
        targetHexSet = new Set(ENG.getLegalAirStrikeTargets().map((u) => u.hex));
        strokeCol = "#ff5252";
      } else if (UI.actionMode === "infiltrate") {
        targetHexSet = new Set(ENG.getLegalInfiltrateTargets(side).map((c) => c.hex));
        strokeCol = "#ffd54f";
      } else if (UI.actionMode === "scout") {
        targetHexSet = new Set(ENG.getLegalScoutDeployHexes(side));
        strokeCol = "#5ee39a";
      }
      for (const hid of targetHexSet) {
        const th = HEXES[hid];
        if (!th) continue;
        const poly = svgEl("polygon", {
          points: hexVerticesStr(th.x, th.y, 218),
          fill: "rgba(255, 110, 94, 0.22)",
          stroke: strokeCol,
          "stroke-width": 14,
          style: "cursor:pointer;",
        });
        poly.addEventListener("click", (e) => {
          e.stopPropagation();
          onHexClicked(hid);
        });
        gHi.appendChild(poly);
      }
    }
    svg.appendChild(gHi);

    // Layer 3: Interactive click-catcher polygons for all 375 hexes
    const gClick = svgEl("g", { id: "layerHexClicks" });
    for (const h of Object.values(HEXES)) {
      const poly = svgEl("polygon", {
        points: hexVerticesStr(h.x, h.y, 212),
        fill: "transparent",
        style: "cursor:pointer;",
      });
      poly.addEventListener("click", () => {
        if (UI.cam.moved) return;
        onHexClicked(h.id);
      });
      gClick.appendChild(poly);
    }
    svg.appendChild(gClick);

    // Layer 4: Scouts (原版插畫偵察兵算子 scout_red.png / scout_kmt.png!)
    const gScouts = svgEl("g", { id: "layerScouts" });
    for (const sSide of ["red", "kmt"]) {
      for (const sc of st.scouts[sSide] || []) {
        const sh = HEXES[sc.hex];
        if (!sh) continue;
        const sx = sh.x + (sSide === "red" ? -128 : 128);
        const sy = sh.y + 112;
        const szSc = 92;
        const g = svgEl("g", { style: "cursor:pointer;" });
        g.appendChild(
          svgEl("rect", {
            x: sx - szSc / 2 + 4,
            y: sy - szSc / 2 + 5,
            width: szSc,
            height: szSc,
            rx: 12,
            fill: "rgba(0,0,0,0.45)",
          })
        );
        g.appendChild(
          svgEl("image", {
            href: `assets/markers/${sSide === "red" ? "scout_red.png" : "scout_kmt.png"}?v=4.8`,
            x: sx - szSc / 2,
            y: sy - szSc / 2,
            width: szSc,
            height: szSc,
          })
        );
        g.addEventListener("click", (e) => {
          e.stopPropagation();
          onHexClicked(sc.hex);
        });
        gScouts.appendChild(g);
      }
    }
    svg.appendChild(gScouts);

    // Layer 5: Four-color Double-Sided Counters & Revealed Units grouped per hex with fan-out offsets!
    const gPieces = svgEl("g", { id: "layerPieces" });
    const byHex = new Map();
    const pushItem = (hid, item) => {
      if (!byHex.has(hid)) byHex.set(hid, []);
      byHex.get(hid).push(item);
    };

    // Place hidden `?` counters (using draft position if currently moving!)
    for (const c of st.counters) {
      const draftTok = draft && draft.tokens[c.id];
      const hid = draftTok ? draftTok.curHex : c.hex;
      pushItem(hid, { kind: "counter", data: c, draftTok });
    }
    // Place revealed real units
    for (const u of st.units) {
      if (!u.revealed || u.eliminated || u.completed) continue;
      const draftTok = draft && draft.tokens[`U:${u.id}`];
      const hid = draftTok ? draftTok.curHex : u.hex;
      pushItem(hid, { kind: "revealed", data: u, draftTok });
    }

    // Fan-out offsets inside a 413px hex so stacked counters remain clean and distinct!
    const getOffsets = (count) => {
      if (count === 1) return [[0, 0]];
      if (count === 2) return [[-68, -12], [68, 12]];
      if (count === 3) return [[-76, -54], [76, -54], [0, 66]];
      if (count === 4) return [[-74, -64], [74, -64], [-74, 64], [74, 64]];
      const out = [];
      const rad = 88;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count - Math.PI / 2;
        out.push([Math.round(Math.cos(ang) * rad), Math.round(Math.sin(ang) * rad)]);
      }
      return out;
    };

    for (const [hid, items] of byHex.entries()) {
      const h = HEXES[hid];
      if (!h) continue;
      const offs = getOffsets(items.length);
      const sz = items.length >= 4 ? 116 : items.length >= 2 ? 130 : 146;

      items.forEach((it, idx) => {
        const [ox, oy] = offs[idx];
        const cx = h.x + ox;
        const cy = h.y + oy;

        if (it.kind === "counter") {
          const c = it.data;
          const stc = COUNTER_STYLES[c.color] || COUNTER_STYLES.red;
          const grpIdOfC = draft && draft.tokenToGroup ? draft.tokenToGroup[c.id] : null;
          const isSelectedDraft = Boolean(draft && grpIdOfC && grpIdOfC === draft.selectedGroupId);
          const isActivatedOther = Boolean(draft && grpIdOfC && grpIdOfC !== draft.selectedGroupId);
          const showTruth = canSeeCounterTruth(st, c);
          const realU = showTruth && c.isReal ? ENG.getUnit(c.realUnitId) : null;

          const g = svgEl("g", { style: "cursor:pointer;" });
          // Drop shadow
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2 + 8,
              y: cy - sz / 2 + 10,
              width: sz,
              height: sz,
              rx: 16,
              fill: "rgba(0,0,0,0.42)",
            })
          );
          // Main square counter tile
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2,
              y: cy - sz / 2,
              width: sz,
              height: sz,
              rx: 16,
              fill: stc.fill,
              stroke: isSelectedDraft ? "#ffe082" : isActivatedOther ? "#7ae5a8" : c.intel ? "#ffb74d" : stc.edge,
              "stroke-width": isSelectedDraft ? 13 : isActivatedOther || c.intel ? 10 : c.color === "black" || c.color === "white" ? 9 : 7,
            })
          );
          // Inner faction frame
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2 + 10,
              y: cy - sz / 2 + 10,
              width: sz - 20,
              height: sz - 20,
              rx: 10,
              fill: "none",
              stroke: stc.inner,
              "stroke-width": 3.5,
            })
          );
          // Corner emblem
          const emb = svgEl("text", {
            x: cx - sz / 2 + 23,
            y: cy - sz / 2 + 35,
            fill: c.color === "black" ? "#ff776b" : stc.ink,
            "font-size": 24,
            opacity: 0.92,
          });
          emb.textContent = stc.emblem;
          g.appendChild(emb);

          // Big crisp "?"
          const qTxt = svgEl("text", {
            x: cx,
            y: cy + (showTruth ? 12 : 24),
            "text-anchor": "middle",
            fill: stc.ink,
            "font-size": showTruth ? sz * 0.52 : sz * 0.62,
            "font-weight": 900,
            "font-family": "Songti TC, serif",
          });
          qTxt.textContent = "？";
          g.appendChild(qTxt);

          // Owner translucent peek strip & cameo portrait (leader or faction unit art — NEVER visible to enemy!)
          if (showTruth) {
            const realPort = realU ? getUnitPortraitInfo(realU) : null;
            if (realPort && realPort.src) {
              const pClip = `pclip-${c.id}`;
              const defs = svgEl("defs");
              const cp = svgEl("clipPath", { id: pClip });
              cp.appendChild(svgEl("circle", { cx: cx + sz / 2 - 30, cy: cy - sz / 2 + 30, r: 24 }));
              defs.appendChild(cp);
              g.appendChild(defs);
              const cameoG = svgEl("g", { style: "isolation:isolate;" });
              cameoG.appendChild(
                svgEl("circle", {
                  cx: cx + sz / 2 - 30,
                  cy: cy - sz / 2 + 30,
                  r: 25,
                  fill: realPort.isGarrison ? "#142642" : `url(#portTint-${c.color})`,
                  stroke: stc.hi,
                  "stroke-width": 4.5,
                })
              );
              cameoG.appendChild(
                svgEl("image", {
                  href: realPort.src,
                  x: cx + sz / 2 - 54,
                  y: cy - sz / 2 + 6,
                  width: 48,
                  height: 48,
                  preserveAspectRatio: "xMidYMin slice",
                  "clip-path": `url(#${pClip})`,
                  style: realPort.isGarrison ? "" : "mix-blend-mode:multiply;",
                })
              );
              g.appendChild(cameoG);
            }
            const isWhiteBlank = !realU && c.color === "white";
            g.appendChild(
              svgEl("rect", {
                x: cx - sz / 2 + 8,
                y: cy + sz / 2 - 34,
                width: sz - 16,
                height: 28,
                rx: 6,
                fill: realU
                  ? "rgba(235, 178, 52, 0.96)"
                  : isWhiteBlank
                  ? "rgba(26, 72, 138, 0.16)"
                  : "rgba(20, 16, 12, 0.72)",
                stroke: realU ? "#5c3906" : isWhiteBlank ? "rgba(31, 88, 166, 0.35)" : "none",
                "stroke-width": realU ? 1.5 : 1,
              })
            );
            const pt = svgEl("text", {
              x: cx,
              y: cy + sz / 2 - 13,
              "text-anchor": "middle",
              fill: realU ? "#1a1207" : isWhiteBlank ? "#12396e" : "#dcd0bc",
              "font-size": 19,
              "font-weight": 800,
            });
            pt.textContent = realU ? `真・${(realU.leaders && realU.leaders[0]) || realU.name.slice(0, 3)}` : "空白";
            g.appendChild(pt);
          }

          // Intel ribbon at top-right if spotted
          if (c.intel) {
            g.appendChild(
              svgEl("rect", {
                x: cx + sz / 2 - 58,
                y: cy - sz / 2 - 14,
                width: 68,
                height: 34,
                rx: 8,
                fill: "#f5a623",
                stroke: "#361f04",
                "stroke-width": 4,
              })
            );
            const itx = svgEl("text", {
              x: cx + sz / 2 - 24,
              y: cy - sz / 2 + 11,
              "text-anchor": "middle",
              fill: "#1c1002",
              "font-size": 21,
              "font-weight": 900,
            });
            itx.textContent = "情報";
            g.appendChild(itx);
          }

          g.addEventListener("click", (e) => {
            e.stopPropagation();
            if (UI.cam.moved) return;
            onCounterClicked(c);
          });
          gPieces.appendChild(g);
        } else {
          // REVEALED REAL UNIT COUNTER (4-Color Chassis + Watercolor Tinted Portrait + Faction Badge & Bar)
          const u = it.data;
          const stc = COUNTER_STYLES[u.color] || COUNTER_STYLES.red;
          const isSel = UI.selectedUnitId === u.id || Boolean(draft && draft.selectedTokenId === `U:${u.id}`);
          const uPort = getUnitPortraitInfo(u);
          const clipId = `clip-${u.id}`;

          const g = svgEl("g", { style: "cursor:pointer;" });
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2 + 8,
              y: cy - sz / 2 + 10,
              width: sz,
              height: sz,
              rx: 20,
              fill: "rgba(0,0,0,0.48)",
            })
          );
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2,
              y: cy - sz / 2,
              width: sz,
              height: sz,
              rx: 20,
              fill: stc.fill,
              stroke: isSel ? "#ffe082" : stc.hi,
              "stroke-width": isSel ? 13 : 9,
            })
          );

          if (uPort && uPort.src) {
            const pPadX = 13;
            const pPadTop = 12;
            const pW = sz - pPadX * 2;
            const pH = sz - 56;
            const defs = svgEl("defs");
            const cp = svgEl("clipPath", { id: clipId });
            cp.appendChild(svgEl("rect", { x: cx - sz / 2 + pPadX, y: cy - sz / 2 + pPadTop, width: pW, height: pH, rx: 11 }));
            defs.appendChild(cp);
            g.appendChild(defs);

            const portG = svgEl("g", { style: "isolation:isolate;" });
            portG.appendChild(
              svgEl("rect", {
                x: cx - sz / 2 + pPadX,
                y: cy - sz / 2 + pPadTop,
                width: pW,
                height: pH,
                rx: 11,
                fill: uPort.isGarrison ? "#142642" : `url(#portTint-${u.color})`,
              })
            );
            portG.appendChild(
              svgEl("image", {
                href: uPort.src,
                x: cx - sz / 2 + pPadX,
                y: cy - sz / 2 + pPadTop,
                width: pW,
                height: pH,
                preserveAspectRatio: "xMidYMin slice",
                "clip-path": `url(#${clipId})`,
                style: uPort.isGarrison ? "" : "mix-blend-mode:multiply;",
              })
            );
            g.appendChild(portG);

            g.appendChild(
              svgEl("rect", {
                x: cx - sz / 2 + pPadX,
                y: cy - sz / 2 + pPadTop,
                width: pW,
                height: pH,
                rx: 11,
                fill: "none",
                stroke: stc.inner,
                "stroke-width": 2.5,
              })
            );
          }

          // Faction-colored bottom high-contrast label bar (name + blocks)
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2 + 8,
              y: cy + sz / 2 - 42,
              width: sz - 16,
              height: 34,
              rx: 8,
              fill: stc.bar,
              stroke: stc.hi,
              "stroke-width": 2,
            })
          );
          const nt = svgEl("text", {
            x: cx,
            y: cy + sz / 2 - 17,
            "text-anchor": "middle",
            fill: stc.barInk,
            "font-size": 20,
            "font-weight": 900,
          });
          nt.textContent = `${u.name.slice(0, 4)} ${u.cubes}塊`;
          g.appendChild(nt);

          // Faction-colored corner badge (★紅軍 / ⚔黑游 / ☀藍軍 / 🛡白軍)
          g.appendChild(
            svgEl("rect", {
              x: cx - sz / 2 - 12,
              y: cy - sz / 2 - 16,
              width: 92,
              height: 34,
              rx: 9,
              fill: stc.badgeBg,
              stroke: stc.badgeBorder,
              "stroke-width": 4,
            })
          );
          const rt = svgEl("text", {
            x: cx - sz / 2 + 34,
            y: cy - sz / 2 + 8,
            "text-anchor": "middle",
            fill: stc.badgeInk,
            "font-size": 19,
            "font-weight": 900,
          });
          rt.textContent = `${stc.emblem} ${stc.mapTag}`;
          g.appendChild(rt);

          g.addEventListener("click", (e) => {
            e.stopPropagation();
            if (UI.cam.moved) return;
            onUnitClicked(u);
          });
          gPieces.appendChild(g);
        }
      });
    }
    svg.appendChild(gPieces);

    // Layer 6: Five Historical Airbase Garrisons (大城重慶/貴陽/昆明 🟦🟦🟦 3塊藍木塊、小城瀘州/宜賓 🟦🟦 2塊藍木塊印於格底清晰可見，永不遭疊牌遮擋！)
    const gAirGarr = svgEl("g", { id: "layerAirbaseGarrisons" });
    for (const abHex of DATA.meta.airbases || []) {
      const ah = HEXES[abHex];
      if (!ah) continue;
      const g = ENG.getAirbaseGarrison(abHex);
      const redCtrl = ENG.isAirbaseControlledByRed(abHex);
      const abG = svgEl("g", { style: "cursor:pointer;" });
      abG.addEventListener("click", (e) => {
        e.stopPropagation();
        if (UI.cam.moved) return;
        onHexClicked(abHex);
      });
      if (g && !g.eliminated && g.cubes > 0) {
        const blockW = 32;
        const gap = 8;
        const totalW = g.cubes * blockW + (g.cubes - 1) * gap;
        const padX = 12;
        const pillW = totalW + padX * 2;
        const bx = ah.x - pillW / 2;
        const by = ah.y + 136;
        abG.appendChild(
          svgEl("rect", {
            x: bx,
            y: by,
            width: pillW,
            height: 46,
            rx: 10,
            fill: "rgba(14, 24, 42, 0.92)",
            stroke: "#7cb8ff",
            "stroke-width": 4,
          })
        );
        for (let i = 0; i < g.cubes; i++) {
          const cx = ah.x - totalW / 2 + i * (blockW + gap);
          const cy = by + 7;
          abG.appendChild(
            svgEl("rect", {
              x: cx,
              y: cy,
              width: blockW,
              height: blockW,
              rx: 5,
              fill: "#1f6ad9",
              stroke: "#cfe5ff",
              "stroke-width": 2.5,
            })
          );
          abG.appendChild(
            svgEl("rect", {
              x: cx + 4,
              y: cy + 3,
              width: blockW - 8,
              height: 8,
              rx: 2.5,
              fill: "rgba(180, 224, 255, 0.48)",
            })
          );
        }
        const tip = svgEl("title");
        tip.textContent = `${g.name}（預設藍軍警備守軍 ${g.cubes}/${g.maxCubes} 塊藍木塊・城防掩護 −1・須擊潰方能控制癱瘓機場）`;
        abG.appendChild(tip);
      } else if (redCtrl) {
        const pSz = 92;
        const px = ah.x;
        const py = ah.y + 132;
        abG.appendChild(
          svgEl("rect", {
            x: px - pSz / 2 + 4,
            y: py - pSz / 2 + 5,
            width: pSz,
            height: pSz,
            rx: 12,
            fill: "rgba(0,0,0,0.45)",
          })
        );
        abG.appendChild(
          svgEl("image", {
            href: "assets/markers/airbase_paralyzed.png?v=4.8",
            x: px - pSz / 2,
            y: py - pSz / 2,
            width: pSz,
            height: pSz,
          })
        );
        const tip = svgEl("title");
        tip.textContent = `${HEXES[abHex].name || abHex}機場目前由紅軍明牌真身留駐癱瘓停飛（撤離或蓋牌即復飛）`;
        abG.appendChild(tip);
      }
      gAirGarr.appendChild(abG);
    }
    svg.appendChild(gAirGarr);

    // Layer 7: Movement & Combat Trajectories (持續顯示最新移動路徑、空襲／偵照航線、伏擊與開戰脈衝！)
    const gTrails = svgEl("g", { id: "layerAnimTrails", style: "pointer-events:none;" });
    if (st.mode !== "fast") {
      renderMapTrajectoriesLayer(gTrails, st);
    }
    svg.appendChild(gTrails);

    // Layer 8: Active 60fps Map Glide / Flight / Explosion FX Layer
    const gFx = svgEl("g", { id: "layerAnimFx", style: "pointer-events:none;" });
    svg.appendChild(gFx);
  }

  // ==================== MAP MOVEMENT & COMBAT TRAJECTORY ANIMATIONS ====================

  const TRAIL_COLORS = {
    red: { main: "#ff6958", glow: "#ffbfb5", textBg: "#8c1d16" },
    black: { main: "#ffd875", glow: "#fff3c2", textBg: "#2e2820" },
    blue: { main: "#66b6ff", glow: "#cbe6ff", textBg: "#164482" },
    white: { main: "#fff2cc", glow: "#ffffff", textBg: "#574a38" },
  };

  function getPolylinePointAt(pts, frac) {
    if (!pts || pts.length === 0) return { x: 0, y: 0, ang: 0 };
    if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, ang: 0 };
    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      segLens.push(len);
      totalLen += len;
    }
    if (totalLen < 1) return { x: pts[0].x, y: pts[0].y, ang: 0 };
    let target = Math.max(0, Math.min(1, frac)) * totalLen;
    for (let i = 0; i < segLens.length; i++) {
      if (target <= segLens[i] || i === segLens.length - 1) {
        const localT = segLens[i] > 0.01 ? Math.min(1, Math.max(0, target / segLens[i])) : 0;
        const a = pts[i];
        const b = pts[i + 1];
        return {
          x: a.x + (b.x - a.x) * localT,
          y: a.y + (b.y - a.y) * localT,
          ang: Math.atan2(b.y - a.y, b.x - a.x),
        };
      }
      target -= segLens[i];
    }
    const last = pts[pts.length - 1];
    return { x: last.x, y: last.y, ang: 0 };
  }

  function getQuadBezierPoint(p0, pc, p1, t) {
    const u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x;
    const y = u * u * p0.y + 2 * u * t * pc.y + t * t * p1.y;
    const dx = 2 * u * (pc.x - p0.x) + 2 * t * (p1.x - pc.x);
    const dy = 2 * u * (pc.y - p0.y) + 2 * t * (p1.y - pc.y);
    return { x, y, ang: Math.atan2(dy, dx) };
  }

  function computeAirCurveControl(p0, p1) {
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy) || 1;
    const lift = Math.min(460, Math.max(190, dist * 0.28));
    return { x: mx - (dy / dist) * (lift * 0.32), y: my - lift };
  }

  function buildArrowHeadPoly(tipX, tipY, ang, size = 44) {
    const backX = tipX - Math.cos(ang) * size;
    const backY = tipY - Math.sin(ang) * size;
    const perpX = -Math.sin(ang) * (size * 0.56);
    const perpY = Math.cos(ang) * (size * 0.56);
    return `${tipX.toFixed(1)},${tipY.toFixed(1)} ${(backX + perpX).toFixed(1)},${(backY + perpY).toFixed(1)} ${(backX - perpX).toFixed(1)},${(backY - perpY).toFixed(1)}`;
  }

  function scheduleTrailAutoClear(holdMs) {
    clearTimeout(UI.trailClearTimer);
    const fadeLead = 360;
    const waitFade = Math.max(200, holdMs - fadeLead);
    UI.trailClearTimer = setTimeout(() => {
      const gT = document.getElementById("layerAnimTrails");
      if (gT) gT.style.opacity = "0";
      UI.trailClearTimer = setTimeout(() => {
        if (performance.now() + 30 >= UI.activeTrailExpireTs) {
          UI.activeTrailKind = null;
          UI.activeTrailSeq = 0;
          UI.activeTrailExpireTs = 0;
          const gT2 = document.getElementById("layerAnimTrails");
          if (gT2) {
            // Preserve active battle beacon if battle is still open; otherwise clear completely!
            const st = ENG.state;
            gT2.innerHTML = "";
            gT2.style.opacity = "1";
            if (st && (st.battle || UI.battleClosingSummary)) {
              renderMapTrajectoriesLayer(gT2, st);
            }
          }
        }
      }, fadeLead + 40);
    }, waitFade);
  }

  function syncActiveTrailWindow(st) {
    if (!st || st.mode === "fast" || UI.lobbyOpen) return;
    const now = performance.now();
    const mvSeq = st.lastMoveAnim ? st.lastMoveAnim.seq : 0;
    const caSeq = st.lastCombatAnim ? st.lastCombatAnim.seq : 0;
    const hasNewMv = mvSeq > UI.lastMoveAnimSeq;
    const hasNewCa = caSeq > UI.lastCombatAnimSeq;
    if (!hasNewMv && !hasNewCa) {
      if (UI.activeTrailExpireTs > 0 && now >= UI.activeTrailExpireTs) {
        UI.activeTrailKind = null;
        UI.activeTrailSeq = 0;
        UI.activeTrailExpireTs = 0;
      }
      return;
    }
    if (hasNewMv && (!hasNewCa || mvSeq >= caSeq)) {
      const holdMs = 2250; // 760ms glide + ~1.5s hold then smooth fade-out
      UI.activeTrailKind = "move";
      UI.activeTrailSeq = mvSeq;
      UI.activeTrailExpireTs = now + holdMs;
      scheduleTrailAutoClear(holdMs);
    } else if (hasNewCa) {
      const k = st.lastCombatAnim.kind;
      const isAir = k === "air_strike" || k === "air_recon";
      const holdMs = isAir ? 2750 : 2100;
      UI.activeTrailKind = "combat";
      UI.activeTrailSeq = caSeq;
      UI.activeTrailExpireTs = now + holdMs;
      scheduleTrailAutoClear(holdMs);
    }
  }

  function renderMapTrajectoriesLayer(gTrails, st) {
    const now = performance.now();
    const trailFresh = UI.activeTrailExpireTs > 0 && now < UI.activeTrailExpireTs;

    // 1. Latest Movement Trajectory Trails (ONLY while fresh & superseded immediately by next action!)
    const mv = st.lastMoveAnim;
    if (
      trailFresh &&
      UI.activeTrailKind === "move" &&
      mv &&
      mv.seq === UI.activeTrailSeq &&
      Array.isArray(mv.groups) &&
      mv.groups.length > 0
    ) {
      const pal = TRAIL_COLORS[mv.color] || TRAIL_COLORS.red;
      const offsetList = [0, -26, 26, -52, 52];
      mv.groups.forEach((grp, gIdx) => {
        if (!grp.path || grp.path.length < 2) return;
        const rawPts = grp.path.map((hid) => HEXES[hid]).filter(Boolean);
        if (rawPts.length < 2) return;
        const offMag = offsetList[gIdx % offsetList.length];
        const pts = rawPts.map((pt, i) => {
          if (offMag === 0 || i === 0 || i === rawPts.length - 1) return { x: pt.x, y: pt.y };
          const prev = rawPts[i - 1];
          const next = rawPts[i + 1];
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          return { x: pt.x - (dy / len) * offMag, y: pt.y + (dx / len) * offMag };
        });

        const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
        // Dark contrast halo
        gTrails.appendChild(
          svgEl("path", {
            d: pathD,
            fill: "none",
            stroke: "rgba(14, 10, 7, 0.72)",
            "stroke-width": 30,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          })
        );
        // Glowing marching dashed trajectory
        gTrails.appendChild(
          svgEl("path", {
            d: pathD,
            fill: "none",
            stroke: pal.main,
            "stroke-width": 15,
            "stroke-dasharray": "26 12",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            class: "map-trail-march",
            opacity: 0.94,
          })
        );

        // Origin ring & intermediate waypoint pips
        const pStart = pts[0];
        gTrails.appendChild(
          svgEl("circle", {
            cx: pStart.x,
            cy: pStart.y,
            r: 34,
            fill: "rgba(16, 12, 8, 0.58)",
            stroke: pal.main,
            "stroke-width": 8,
          })
        );
        gTrails.appendChild(svgEl("circle", { cx: pStart.x, cy: pStart.y, r: 12, fill: pal.glow }));
        for (let i = 1; i < pts.length - 1; i++) {
          gTrails.appendChild(
            svgEl("circle", {
              cx: pts[i].x,
              cy: pts[i].y,
              r: 15,
              fill: pal.glow,
              stroke: "#18120c",
              "stroke-width": 5,
            })
          );
        }

        // Destination arrowhead pulled slightly back so it points clearly at the arrived piece
        const pPrev = pts[pts.length - 2];
        const pEnd = pts[pts.length - 1];
        const endAng = Math.atan2(pEnd.y - pPrev.y, pEnd.x - pPrev.x);
        const pullBack = Math.min(82, Math.hypot(pEnd.x - pPrev.x, pEnd.y - pPrev.y) * 0.35);
        const tipX = pEnd.x - Math.cos(endAng) * pullBack;
        const tipY = pEnd.y - Math.sin(endAng) * pullBack;
        gTrails.appendChild(
          svgEl("polygon", {
            points: buildArrowHeadPoly(tipX, tipY, endAng, 54),
            fill: pal.glow,
            stroke: "#18120c",
            "stroke-width": 6,
            "stroke-linejoin": "round",
          })
        );

        // Compact step pill near trajectory midpoint
        const mid = getPolylinePointAt(pts, 0.5);
        const steps = pts.length - 1;
        const lbl =
          grp.kind === "unit"
            ? `${(grp.unitName || "").slice(0, 4)}・${steps}格`
            : grp.count > 1
            ? `×${grp.count}疊・${steps}格`
            : `移動 ${steps} 格`;
        const pw = Math.max(138, lbl.length * 24 + 28);
        gTrails.appendChild(
          svgEl("rect", {
            x: mid.x - pw / 2,
            y: mid.y - 52,
            width: pw,
            height: 38,
            rx: 12,
            fill: pal.textBg,
            stroke: pal.glow,
            "stroke-width": 4,
            opacity: 0.94,
          })
        );
        const txt = svgEl("text", {
          x: mid.x,
          y: mid.y - 25,
          "text-anchor": "middle",
          fill: "#fff9ec",
          "font-size": 22,
          "font-weight": 900,
        });
        txt.textContent = lbl;
        gTrails.appendChild(txt);
      });
    }

    // 2. Combat / Strike / Recon / Scout Map Trajectory Overlay (ONLY while fresh!)
    const ca = st.lastCombatAnim;
    if (trailFresh && UI.activeTrailKind === "combat" && ca && ca.seq === UI.activeTrailSeq && ca.toHex && HEXES[ca.toHex]) {
      const pTo = HEXES[ca.toHex];
      const pFrom = ca.fromHex && HEXES[ca.fromHex] ? HEXES[ca.fromHex] : pTo;

      if ((ca.kind === "air_strike" || ca.kind === "air_recon") && ca.fromHex !== ca.toHex) {
        const pc = computeAirCurveControl(pFrom, pTo);
        const arcD = `M ${pFrom.x.toFixed(1)} ${pFrom.y.toFixed(1)} Q ${pc.x.toFixed(1)} ${pc.y.toFixed(1)} ${pTo.x.toFixed(1)} ${pTo.y.toFixed(1)}`;
        const isStrike = ca.kind === "air_strike";
        const col = isStrike ? "#ff5a47" : "#5ce1ff";
        gTrails.appendChild(
          svgEl("path", {
            d: arcD,
            fill: "none",
            stroke: "rgba(12, 10, 8, 0.72)",
            "stroke-width": 26,
            "stroke-linecap": "round",
          })
        );
        gTrails.appendChild(
          svgEl("path", {
            d: arcD,
            fill: "none",
            stroke: col,
            "stroke-width": 12,
            "stroke-dasharray": "22 10",
            "stroke-linecap": "round",
            class: "map-arc-flow",
          })
        );
        gTrails.appendChild(
          svgEl("circle", { cx: pFrom.x, cy: pFrom.y, r: 42, fill: "none", stroke: col, "stroke-width": 8, opacity: 0.85 })
        );
        // Target reticle at target hex
        gTrails.appendChild(
          svgEl("circle", {
            cx: pTo.x,
            cy: pTo.y,
            r: 138,
            fill: isStrike ? "rgba(255, 76, 56, 0.14)" : "rgba(92, 225, 255, 0.14)",
            stroke: col,
            "stroke-width": 10,
            "stroke-dasharray": "20 14",
          })
        );
        const apex = getQuadBezierPoint(pFrom, pc, pTo, 0.5);
        const tagText = isStrike ? "✈ 國軍空襲航線" : "✈ 高空偵照航線";
        gTrails.appendChild(
          svgEl("rect", {
            x: apex.x - 108,
            y: apex.y - 44,
            width: 216,
            height: 40,
            rx: 12,
            fill: isStrike ? "#8f1912" : "#124c70",
            stroke: "#fff3cf",
            "stroke-width": 4,
          })
        );
        const tEl = svgEl("text", {
          x: apex.x,
          y: apex.y - 16,
          "text-anchor": "middle",
          fill: "#fff9ec",
          "font-size": 22,
          "font-weight": 900,
        });
        tEl.textContent = tagText;
        gTrails.appendChild(tEl);
      } else if (ca.kind === "deploy_scout" && ca.fromHex && ca.toHex && ca.fromHex !== ca.toHex) {
        const sCol = ca.side === "red" ? "#ff927a" : "#7ad4ff";
        gTrails.appendChild(
          svgEl("line", {
            x1: pFrom.x,
            y1: pFrom.y,
            x2: pTo.x,
            y2: pTo.y,
            stroke: "rgba(12,10,8,0.62)",
            "stroke-width": 18,
            "stroke-linecap": "round",
          })
        );
        gTrails.appendChild(
          svgEl("line", {
            x1: pFrom.x,
            y1: pFrom.y,
            x2: pTo.x,
            y2: pTo.y,
            stroke: sCol,
            "stroke-width": 9,
            "stroke-dasharray": "16 12",
            class: "map-arc-flow",
          })
        );
      } else if ((ca.kind === "recon" || ca.kind === "infiltrate") && ca.fromHex !== ca.toHex) {
        const lineCol = ca.kind === "infiltrate" ? "#ffd54f" : ca.side === "red" ? "#ff8a7a" : "#7ec4ff";
        gTrails.appendChild(
          svgEl("line", {
            x1: pFrom.x,
            y1: pFrom.y,
            x2: pTo.x,
            y2: pTo.y,
            stroke: "rgba(12,10,8,0.65)",
            "stroke-width": 20,
            "stroke-linecap": "round",
          })
        );
        gTrails.appendChild(
          svgEl("line", {
            x1: pFrom.x,
            y1: pFrom.y,
            x2: pTo.x,
            y2: pTo.y,
            stroke: lineCol,
            "stroke-width": 10,
            "stroke-dasharray": "18 12",
            class: "map-arc-flow",
          })
        );
        gTrails.appendChild(
          svgEl("circle", { cx: pTo.x, cy: pTo.y, r: 125, fill: "none", stroke: lineCol, "stroke-width": 9, "stroke-dasharray": "18 10" })
        );
      }
    }

    // 3. Active Field Battle Pulsing Beacon on Map Hex
    const bHexId = st.battle ? st.battle.hexId : UI.battleClosingSummary ? UI.battleClosingSummary.hexId : null;
    if (bHexId && HEXES[bHexId]) {
      const bh = HEXES[bHexId];
      const bg = svgEl("g", { class: "map-battle-beacon" });
      bg.appendChild(
        svgEl("circle", {
          cx: bh.x,
          cy: bh.y,
          r: 196,
          fill: "rgba(220, 46, 32, 0.22)",
          stroke: "#ffe082",
          "stroke-width": 14,
          "stroke-dasharray": "28 14",
        })
      );
      bg.appendChild(
        svgEl("circle", {
          cx: bh.x,
          cy: bh.y,
          r: 152,
          fill: "none",
          stroke: "#ff5a45",
          "stroke-width": 10,
        })
      );
      gTrails.appendChild(bg);
      gTrails.appendChild(
        svgEl("rect", {
          x: bh.x - 118,
          y: bh.y - 238,
          width: 236,
          height: 52,
          rx: 14,
          fill: "#a11c14",
          stroke: "#ffe28a",
          "stroke-width": 5,
        })
      );
      const bt = svgEl("text", {
        x: bh.x,
        y: bh.y - 203,
        "text-anchor": "middle",
        fill: "#fff9e6",
        "font-size": 28,
        "font-weight": 900,
      });
      bt.textContent = "⚔ 圍殲激戰中";
      gTrails.appendChild(bt);
    }
  }

  function getAnimEdgePoint(ek, fallbackHexId) {
    if (ek) {
      const f = DATA.ferries && DATA.ferries[ek];
      if (f && Array.isArray(f.mid) && f.mid.length === 2) return { x: f.mid[0], y: f.mid[1] };
      const [a, b] = String(ek).split("-");
      if (HEXES[a] && HEXES[b]) return { x: (HEXES[a].x + HEXES[b].x) / 2, y: (HEXES[a].y + HEXES[b].y) / 2 };
    }
    return fallbackHexId && HEXES[fallbackHexId] ? HEXES[fallbackHexId] : null;
  }

  function showLeaderSkillCutIn(anim) {
    const area = document.querySelector(".board-area");
    if (!area || !anim) return;
    const old = area.querySelector(".skill-cutin-toast");
    if (old) old.remove();
    const div = document.createElement("div");
    div.className = `skill-cutin-toast side-${anim.side || "red"}`;
    const imgHtml = anim.leaderImg
      ? `<img src="assets/portraits/${encodeURIComponent(anim.leaderImg)}?v=1.0" alt="${anim.leaderName || "將領"}" />`
      : "";
    div.innerHTML = `${imgHtml}<span>${anim.badgeText || `★ ${anim.leaderName}【${anim.skillName}】！`}</span>`;
    area.appendChild(div);
    setTimeout(() => {
      if (div.isConnected) div.remove();
    }, 2300);
  }

  function triggerMapAnimations(st) {
    if (!st || st.mode === "fast" || UI.lobbyOpen) return;
    const now = performance.now();
    let started = false;

    // 0. Initiative shift / SI / VforI HUD pulse
    if (st.lastInitiativeAnim && st.lastInitiativeAnim.seq > UI.lastInitAnimSeq) {
      UI.lastInitAnimSeq = st.lastInitiativeAnim.seq;
      const pill = $("pillInitiative");
      if (pill) {
        pill.classList.remove("pill-init-pulse");
        void pill.offsetWidth;
        pill.classList.add("pill-init-pulse");
      }
      if (st.lastInitiativeAnim.kind !== "handover" && st.lastInitiativeAnim.label) {
        showBanner(st.lastInitiativeAnim.label, false, 2800);
      }
    }

    if (st.lastMoveAnim && st.lastMoveAnim.seq > UI.lastMoveAnimSeq) {
      UI.lastMoveAnimSeq = st.lastMoveAnim.seq;
      UI.mapMoveFx = { anim: st.lastMoveAnim, startTs: null, durationMs: 760 };
      started = true;
      const g0 = st.lastMoveAnim.groups && st.lastMoveAnim.groups[0];
      if (g0 && g0.path && g0.path.length) {
        panToHexIfOffscreen(g0.path[g0.path.length - 1]);
      }
    }

    if (st.lastCombatAnim && st.lastCombatAnim.seq > UI.lastCombatAnimSeq) {
      UI.lastCombatAnimSeq = st.lastCombatAnim.seq;
      const k = st.lastCombatAnim.kind;
      const isAir = k === "air_strike" || k === "air_recon";
      const isBuild = k === "build_pillbox" || k === "build_pontoon" || k === "repair_bridge";
      const isSearch = k === "recon" || k === "infiltrate";
      const dur = isAir ? 1650 : isBuild || isSearch ? 1480 : 1320;
      UI.mapCombatFx = { anim: st.lastCombatAnim, startTs: null, durationMs: dur };
      started = true;

      const viewer = getCurrentViewer(st);
      const canSeeSkillHex =
        k !== "leader_skill" ||
        Boolean(st.lastCombatAnim.hexPublic || viewer === "god" || viewer === st.lastCombatAnim.side);
      if (k === "leader_skill") {
        showLeaderSkillCutIn(st.lastCombatAnim);
      }
      if (st.lastCombatAnim.toHex && canSeeSkillHex) {
        panToHexIfOffscreen(st.lastCombatAnim.toHex);
      }

      // Give the player a brief unobstructed window to enjoy map action FX before SI/VforI modal dims the map!
      const holdKinds = new Set([
        "air_strike",
        "air_recon",
        "recon",
        "infiltrate",
        "ambush",
        "build_pillbox",
        "build_pontoon",
        "repair_bridge",
        "burn_bridge",
        "burn_baggage",
        "seize_boats",
        "zhaxi_reorg",
        "town_recruit",
        "reinforce",
        "split_unit",
        "merge_units",
        "deploy_scout",
        "declare_objective",
      ]);
      if (st.pendingInitiative && !st.battle && !UI.battleClosingSummary && holdKinds.has(k)) {
        const holdMs = isAir ? 1120 : isBuild || isSearch ? 960 : 840;
        UI.initModalHoldUntil = now + holdMs;
        clearTimeout(UI.initModalDelayTimer);
        UI.initModalDelayTimer = setTimeout(() => {
          UI.initModalHoldUntil = 0;
          if (ENG.state) syncBlockingModals(ENG.state);
        }, holdMs + 30);
      }
    }

    if (started || UI.mapMoveFx || UI.mapCombatFx) {
      drawMapFxFrame(now);
      ensureMapFxLoop();
    }
  }

  function ensureMapFxLoop() {
    if (UI.mapFxRaf) return;
    const tick = (now) => {
      const active = drawMapFxFrame(now);
      if (active) {
        UI.mapFxRaf = requestAnimationFrame(tick);
      } else {
        UI.mapFxRaf = null;
      }
    };
    UI.mapFxRaf = requestAnimationFrame(tick);
  }

  function drawMapFxFrame(now) {
    const gFx = document.getElementById("layerAnimFx");
    if (!gFx) return false;
    gFx.innerHTML = "";
    let anyActive = false;

    // 1. Gliding Counter Ghosts along Movement Paths
    if (UI.mapMoveFx) {
      if (UI.mapMoveFx.startTs === null) UI.mapMoveFx.startTs = now;
      const { anim, startTs, durationMs } = UI.mapMoveFx;
      const rawT = Math.max(0, (now - startTs) / durationMs);
      if (rawT >= 1.25) {
        UI.mapMoveFx = null;
      } else {
        anyActive = true;
        const moveT = Math.min(1, Math.max(0, rawT));
        const easeT = moveT < 0.5 ? 2 * moveT * moveT : 1 - Math.pow(-2 * moveT + 2, 2) / 2;
        const fadeOut = rawT > 0.92 ? Math.max(0, 1 - (rawT - 0.92) / 0.33) : 1;
        const stc = COUNTER_STYLES[anim.color] || COUNTER_STYLES.red;

        for (const grp of anim.groups || []) {
          const pts = (grp.path || []).map((hid) => HEXES[hid]).filter(Boolean);
          if (pts.length < 2) continue;
          const pos = getPolylinePointAt(pts, easeT);
          const sz = 132;
          const gg = svgEl("g", { opacity: fadeOut.toFixed(2) });

          // Glowing aura under moving piece
          gg.appendChild(
            svgEl("circle", {
              cx: pos.x,
              cy: pos.y,
              r: 92,
              fill: "rgba(255, 224, 130, 0.24)",
              stroke: "#ffe082",
              "stroke-width": 7,
            })
          );
          gg.appendChild(
            svgEl("rect", {
              x: pos.x - sz / 2,
              y: pos.y - sz / 2,
              width: sz,
              height: sz,
              rx: 18,
              fill: stc.fill,
              stroke: "#ffe694",
              "stroke-width": 10,
            })
          );
          if (grp.kind === "unit" && grp.leaderImg) {
            const pVer = String(grp.leaderImg).startsWith("unit_") ? "5.1" : "1.0";
            const gCol = COUNTER_STYLES[anim.color] ? anim.color : "red";
            const pg = svgEl("g", { style: "isolation:isolate;" });
            pg.appendChild(
              svgEl("rect", {
                x: pos.x - sz / 2 + 12,
                y: pos.y - sz / 2 + 10,
                width: sz - 24,
                height: sz - 48,
                rx: 10,
                fill: `url(#portTint-${gCol})`,
              })
            );
            pg.appendChild(
              svgEl("image", {
                href: `assets/portraits/${encodeURIComponent(grp.leaderImg)}?v=${pVer}`,
                x: pos.x - sz / 2 + 12,
                y: pos.y - sz / 2 + 10,
                width: sz - 24,
                height: sz - 48,
                preserveAspectRatio: "xMidYMin slice",
                style: "mix-blend-mode:multiply;",
              })
            );
            gg.appendChild(pg);
            gg.appendChild(
              svgEl("rect", {
                x: pos.x - sz / 2 + 8,
                y: pos.y + sz / 2 - 36,
                width: sz - 16,
                height: 28,
                rx: 7,
                fill: stc.bar,
                stroke: stc.hi,
                "stroke-width": 2,
              })
            );
            const ut = svgEl("text", {
              x: pos.x,
              y: pos.y + sz / 2 - 15,
              "text-anchor": "middle",
              fill: stc.barInk,
              "font-size": 20,
              "font-weight": 900,
            });
            ut.textContent = (grp.unitName || "").slice(0, 4);
            gg.appendChild(ut);
          } else {
            const qt = svgEl("text", {
              x: pos.x,
              y: pos.y + 22,
              "text-anchor": "middle",
              fill: stc.ink,
              "font-size": 74,
              "font-weight": 900,
              "font-family": "Songti TC, serif",
            });
            qt.textContent = "？";
            gg.appendChild(qt);
            if (grp.count > 1) {
              gg.appendChild(
                svgEl("rect", {
                  x: pos.x + sz / 2 - 52,
                  y: pos.y - sz / 2 - 12,
                  width: 64,
                  height: 36,
                  rx: 10,
                  fill: "#f5a623",
                  stroke: "#261404",
                  "stroke-width": 4,
                })
              );
              const ct = svgEl("text", {
                x: pos.x + sz / 2 - 20,
                y: pos.y - sz / 2 + 15,
                "text-anchor": "middle",
                fill: "#1a0e02",
                "font-size": 24,
                "font-weight": 900,
              });
              ct.textContent = `×${grp.count}`;
              gg.appendChild(ct);
            }
          }
          gFx.appendChild(gg);

          // Arrival ripple at destination hex
          if (rawT > 0.72) {
            const rp = Math.min(1, (rawT - 0.72) / 0.5);
            const dest = pts[pts.length - 1];
            gFx.appendChild(
              svgEl("circle", {
                cx: dest.x,
                cy: dest.y,
                r: (70 + rp * 155).toFixed(1),
                fill: "none",
                stroke: "#ffe082",
                "stroke-width": Math.max(2, 16 * (1 - rp)).toFixed(1),
                opacity: (1 - rp).toFixed(2),
              })
            );
          }
        }
      }
    }

    // 2. All Action / Combat / Search / Construction / Engineering / Leader FX on Map
    if (UI.mapCombatFx) {
      if (UI.mapCombatFx.startTs === null) UI.mapCombatFx.startTs = now;
      const { anim, startTs, durationMs } = UI.mapCombatFx;
      const t = Math.max(0, (now - startTs) / durationMs);
      if (t >= 1) {
        UI.mapCombatFx = null;
      } else {
        anyActive = true;
        const viewer = ENG.state ? getCurrentViewer(ENG.state) : "god";
        const pTo = anim.edgeKey ? getAnimEdgePoint(anim.edgeKey, anim.toHex) : anim.toHex && HEXES[anim.toHex];
        const pFrom = (anim.fromHex && HEXES[anim.fromHex]) || pTo;

        // Reusable bespoke vector props (Magnifying Glass, Construction Hammer, Rising Flames, Ferry Boat, Float Badge)
        const drawFloatBadge = (cx, cy, text, bgFill, strokeCol, prog) => {
          const rise = prog * 128;
          const alpha = prog < 0.14 ? prog / 0.14 : prog > 0.76 ? (1 - prog) / 0.24 : 1;
          const bw = Math.max(220, text.length * 30 + 48);
          const bg = svgEl("g", { opacity: Math.max(0, Math.min(1, alpha)).toFixed(2) });
          bg.appendChild(
            svgEl("rect", {
              x: cx - bw / 2,
              y: cy - 122 - rise,
              width: bw,
              height: 54,
              rx: 16,
              fill: bgFill,
              stroke: strokeCol,
              "stroke-width": 5,
            })
          );
          const tx = svgEl("text", {
            x: cx,
            y: cy - 86 - rise,
            "text-anchor": "middle",
            fill: "#fff9ec",
            "font-size": 28,
            "font-weight": 900,
          });
          tx.textContent = text;
          bg.appendChild(tx);
          gFx.appendChild(bg);
        };

        const drawMagnifyingGlass = (cx, cy, prog, accentCol = "#ffe082") => {
          const scanPhase = Math.min(1, prog / 0.72);
          const damp = Math.max(0, 1 - Math.max(0, prog - 0.56) / 0.28);
          const ox = Math.sin(scanPhase * Math.PI * 2.5) * 86 * damp;
          const oy = Math.sin(scanPhase * Math.PI * 5.0) * 44 * damp - 16;
          const mx = cx + ox;
          const my = cy + oy;
          const alpha = prog > 0.82 ? Math.max(0, (1 - prog) / 0.18) : 1;
          const mg = svgEl("g", {
            transform: `translate(${mx.toFixed(1)},${my.toFixed(1)})`,
            opacity: alpha.toFixed(2),
          });
          // Soft scanning light cone under lens
          mg.appendChild(
            svgEl("circle", {
              cx: 0,
              cy: 0,
              r: 92,
              fill: "rgba(130, 224, 255, 0.20)",
              stroke: accentCol,
              "stroke-width": 6,
              "stroke-dasharray": "16 10",
            })
          );
          // Drop shadow
          mg.appendChild(svgEl("circle", { cx: 8, cy: 10, r: 68, fill: "rgba(0,0,0,0.36)" }));
          // Angled wooden handle with brass collar
          mg.appendChild(
            svgEl("line", {
              x1: 48,
              y1: 48,
              x2: 128,
              y2: 128,
              stroke: "#261408",
              "stroke-width": 32,
              "stroke-linecap": "round",
            })
          );
          mg.appendChild(
            svgEl("line", {
              x1: 48,
              y1: 48,
              x2: 124,
              y2: 124,
              stroke: "#8c4f22",
              "stroke-width": 20,
              "stroke-linecap": "round",
            })
          );
          mg.appendChild(
            svgEl("line", {
              x1: 45,
              y1: 45,
              x2: 64,
              y2: 64,
              stroke: "#f4d28b",
              "stroke-width": 24,
              "stroke-linecap": "round",
            })
          );
          // Lens glass + thick brass rim + specular reflection arc
          mg.appendChild(
            svgEl("circle", {
              cx: 0,
              cy: 0,
              r: 68,
              fill: "rgba(166, 232, 255, 0.36)",
              stroke: "#2b1c0c",
              "stroke-width": 22,
            })
          );
          mg.appendChild(
            svgEl("circle", {
              cx: 0,
              cy: 0,
              r: 68,
              fill: "none",
              stroke: "#f4d28b",
              "stroke-width": 14,
            })
          );
          mg.appendChild(
            svgEl("path", {
              d: "M -36 -28 A 46 46 0 0 1 24 -38",
              fill: "none",
              stroke: "rgba(255,255,255,0.88)",
              "stroke-width": 10,
              "stroke-linecap": "round",
            })
          );
          // Crosshair dot inside glass
          mg.appendChild(svgEl("circle", { cx: 0, cy: 0, r: 9, fill: accentCol, opacity: 0.9 }));
          gFx.appendChild(mg);
        };

        const drawHammerBuild = (cx, cy, prog, accentCol = "#ffd54f") => {
          const alpha = prog > 0.84 ? Math.max(0, (1 - prog) / 0.16) : 1;
          // 3 crisp rhythmic hammer strikes across [0, 0.86]
          const cycle = (prog * 3.4) % 1;
          // Pull back smoothly -> slam down sharply -> brief bounce
          const deg =
            cycle < 0.45
              ? -12 - (cycle / 0.45) * 44
              : cycle < 0.65
              ? -56 + ((cycle - 0.45) / 0.20) * 78
              : 22 - ((cycle - 0.65) / 0.35) * 34;

          // Impact sparks right after slam down!
          if (cycle >= 0.58 && cycle < 0.95) {
            const sp = (cycle - 0.58) / 0.37;
            gFx.appendChild(
              svgEl("circle", {
                cx: cx - 34,
                cy: cy + 20,
                r: (26 + sp * 130).toFixed(1),
                fill: "none",
                stroke: accentCol,
                "stroke-width": Math.max(3, 15 * (1 - sp)).toFixed(1),
                opacity: ((1 - sp) * alpha).toFixed(2),
              })
            );
            for (let i = 0; i < 6; i++) {
              const ang = -Math.PI * 0.95 + (Math.PI * 0.9 * i) / 5;
              const r1 = 24 + sp * 55;
              const r2 = 52 + sp * 125;
              gFx.appendChild(
                svgEl("line", {
                  x1: (cx - 34 + Math.cos(ang) * r1).toFixed(1),
                  y1: (cy + 20 + Math.sin(ang) * r1).toFixed(1),
                  x2: (cx - 34 + Math.cos(ang) * r2).toFixed(1),
                  y2: (cy + 20 + Math.sin(ang) * r2).toFixed(1),
                  stroke: i % 2 === 0 ? "#fff3a6" : "#ffae42",
                  "stroke-width": 10,
                  "stroke-linecap": "round",
                  opacity: ((1 - sp) * alpha).toFixed(2),
                })
              );
            }
          }

          // Swinging hammer pivoted near handle grip
          const hg = svgEl("g", {
            transform: `translate(${(cx + 66).toFixed(1)},${(cy + 46).toFixed(1)}) rotate(${deg.toFixed(1)})`,
            opacity: alpha.toFixed(2),
          });
          // Wooden shaft
          hg.appendChild(
            svgEl("rect", {
              x: -16,
              y: -154,
              width: 32,
              height: 162,
              rx: 10,
              fill: "#9c622e",
              stroke: "#261608",
              "stroke-width": 7,
            })
          );
          // Forged steel hammer head (flat poll left + curved peen right)
          hg.appendChild(
            svgEl("path", {
              d: "M -92 -176 L 56 -176 L 82 -148 L 56 -120 L -92 -120 Z",
              fill: "#cfd9e6",
              stroke: "#1b2430",
              "stroke-width": 8,
              "stroke-linejoin": "round",
            })
          );
          // Steel metallic highlight & striking face accent
          hg.appendChild(
            svgEl("rect", {
              x: -88,
              y: -170,
              width: 24,
              height: 44,
              rx: 4,
              fill: "#f0f6ff",
            })
          );
          hg.appendChild(
            svgEl("line", {
              x1: -54,
              y1: -162,
              x2: 46,
              y2: -162,
              stroke: "#ffffff",
              "stroke-width": 6,
              opacity: 0.78,
            })
          );
          gFx.appendChild(hg);
        };

        const drawFlamesBurst = (cx, cy, prog) => {
          const alpha = prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1;
          const flick = Math.sin(prog * Math.PI * 10) * 14;
          const fg = svgEl("g", { opacity: alpha.toFixed(2) });
          fg.appendChild(
            svgEl("circle", {
              cx,
              cy,
              r: (42 + prog * 190).toFixed(1),
              fill: `rgba(255, 82, 24, ${(0.28 * (1 - prog)).toFixed(2)})`,
              stroke: "#ff6b2b",
              "stroke-width": Math.max(3, 18 * (1 - prog)).toFixed(1),
            })
          );
          // Outer crimson flame
          fg.appendChild(
            svgEl("path", {
              d: `M ${cx} ${cy - 145 - flick} C ${cx + 76} ${cy - 65}, ${cx + 88} ${cy + 36}, ${cx} ${cy + 72} C ${cx - 88} ${cy + 36}, ${cx - 76} ${cy - 65}, ${cx} ${cy - 145 - flick} Z`,
              fill: "#e6361c",
              stroke: "#4a0c06",
              "stroke-width": 7,
            })
          );
          // Mid amber flame
          fg.appendChild(
            svgEl("path", {
              d: `M ${cx + 8} ${cy - 98 + flick * 0.6} C ${cx + 52} ${cy - 34}, ${cx + 54} ${cy + 28}, ${cx} ${cy + 58} C ${cx - 54} ${cy + 28}, ${cx - 52} ${cy - 34}, ${cx + 8} ${cy - 98 + flick * 0.6} Z`,
              fill: "#ff9b26",
            })
          );
          // Inner bright yellow core
          fg.appendChild(
            svgEl("path", {
              d: `M ${cx} ${cy - 48} C ${cx + 28} ${cy - 6}, ${cx + 26} ${cy + 24}, ${cx} ${cy + 44} C ${cx - 26} ${cy + 24}, ${cx - 28} ${cy - 6}, ${cx} ${cy - 48} Z`,
              fill: "#fff394",
            })
          );
          gFx.appendChild(fg);
        };

        const drawBoatRipple = (cx, cy, prog, success) => {
          const alpha = prog > 0.8 ? Math.max(0, (1 - prog) / 0.2) : 1;
          for (let k = 0; k < 2; k++) {
            const rp = Math.max(0, Math.min(1, prog * 1.25 - k * 0.22));
            gFx.appendChild(
              svgEl("circle", {
                cx,
                cy,
                r: (34 + rp * 180).toFixed(1),
                fill: "none",
                stroke: success ? "#5ce1ff" : "#ff7e6b",
                "stroke-width": Math.max(3, 14 * (1 - rp)).toFixed(1),
                opacity: (1 - rp).toFixed(2),
              })
            );
          }
          const bx = cx - 72 + prog * 144;
          const bob = Math.sin(prog * Math.PI * 5) * 10;
          const bg = svgEl("g", { transform: `translate(${bx.toFixed(1)},${(cy + bob).toFixed(1)})`, opacity: alpha.toFixed(2) });
          // Wooden ferry hull + sail
          bg.appendChild(
            svgEl("path", {
              d: "M -74 10 L 74 10 L 52 46 L -52 46 Z",
              fill: "#8f5624",
              stroke: "#241306",
              "stroke-width": 7,
              "stroke-linejoin": "round",
            })
          );
          bg.appendChild(svgEl("line", { x1: 0, y1: 10, x2: 0, y2: -76, stroke: "#f4d28b", "stroke-width": 8 }));
          bg.appendChild(
            svgEl("path", {
              d: "M 4 -72 L 58 -12 L 4 -4 Z",
              fill: success ? "#fff4d2" : "#ffb5a8",
              stroke: "#4a3214",
              "stroke-width": 5,
            })
          );
          gFx.appendChild(bg);
        };

        if (pTo) {
          if (anim.kind === "air_strike" || anim.kind === "air_recon") {
            const isStrike = anim.kind === "air_strike";
            const pc = computeAirCurveControl(pFrom, pTo);
            // Warplane flying along curved arc (t: 0 -> 0.56)
            if (t < 0.6 && anim.fromHex !== anim.toHex) {
              const ft = Math.min(1, t / 0.52);
              const pos = getQuadBezierPoint(pFrom, pc, pTo, ft);
              const deg = (pos.ang * 180) / Math.PI;
              const pg = svgEl("g", { transform: `translate(${pos.x.toFixed(1)},${pos.y.toFixed(1)}) rotate(${deg.toFixed(1)})` });
              pg.appendChild(
                svgEl("line", { x1: -140, y1: 0, x2: -24, y2: 0, stroke: isStrike ? "#ff9852" : "#80e8ff", "stroke-width": 14, opacity: 0.72, "stroke-linecap": "round" })
              );
              pg.appendChild(
                svgEl("path", {
                  d: "M 54 0 L 12 -12 L -16 -56 L -30 -52 L -14 -10 L -48 -8 L -62 -24 L -72 -20 L -60 0 L -72 20 L -62 24 L -48 8 L -14 10 L -30 52 L -16 56 L 12 12 Z",
                  fill: isStrike ? "#ffe4b5" : "#d9f6ff",
                  stroke: isStrike ? "#9c1e14" : "#0e4d78",
                  "stroke-width": 6,
                  "stroke-linejoin": "round",
                })
              );
              gFx.appendChild(pg);
            }
            // Impact explosion / aerial magnifying-glass radar sweep (t >= 0.4)
            if (t >= 0.4) {
              const imp = Math.min(1, (t - 0.4) / 0.6);
              if (isStrike) {
                const colRing = anim.dmg > 0 ? "#ff6b2b" : "#ffd54f";
                gFx.appendChild(
                  svgEl("circle", {
                    cx: pTo.x,
                    cy: pTo.y,
                    r: (42 + imp * 230).toFixed(1),
                    fill: anim.dmg > 0 ? `rgba(255, 92, 36, ${(0.38 * (1 - imp)).toFixed(2)})` : "none",
                    stroke: colRing,
                    "stroke-width": Math.max(3, 22 * (1 - imp)).toFixed(1),
                    opacity: (1 - imp).toFixed(2),
                  })
                );
                if (anim.dmg > 0 && imp < 0.65) {
                  const blastR = 65 + imp * 160;
                  const pts = [];
                  for (let i = 0; i < 16; i++) {
                    const ang = (Math.PI * 2 * i) / 16;
                    const rr = i % 2 === 0 ? blastR : blastR * 0.46;
                    pts.push(`${(pTo.x + Math.cos(ang) * rr).toFixed(1)},${(pTo.y + Math.sin(ang) * rr).toFixed(1)}`);
                  }
                  gFx.appendChild(
                    svgEl("polygon", {
                      points: pts.join(" "),
                      fill: "#ffca3a",
                      stroke: "#d92b1e",
                      "stroke-width": 8,
                      opacity: (1 - imp / 0.65).toFixed(2),
                    })
                  );
                }
                drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "✈ 空襲轟炸", anim.dmg > 0 ? "#a61c14" : "#3a3228", "#ffe082", imp);
              } else {
                for (let k = 0; k < 2; k++) {
                  const rp = Math.max(0, Math.min(1, imp * 1.2 - k * 0.2));
                  gFx.appendChild(
                    svgEl("circle", {
                      cx: pTo.x,
                      cy: pTo.y,
                      r: (38 + rp * 210).toFixed(1),
                      fill: "none",
                      stroke: "#6be8ff",
                      "stroke-width": Math.max(3, 18 * (1 - rp)).toFixed(1),
                      opacity: (1 - rp).toFixed(2),
                    })
                  );
                }
                drawMagnifyingGlass(pTo.x, pTo.y, imp, "#8ef0ff");
                drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "✈ 高空偵照", "#134d73", "#8ef0ff", imp);
              }
            }
          } else if (anim.kind === "recon" || anim.kind === "infiltrate") {
            const p = Math.min(1, t);
            const ringCol =
              anim.outcome === "fail" ? "#c2b49a" : anim.outcome === "intel" ? "#ffb74d" : "#66f2a6";
            if (anim.fromHex !== anim.toHex && p < 0.4) {
              const bp = p / 0.4;
              const bx = pFrom.x + (pTo.x - pFrom.x) * bp;
              const by = pFrom.y + (pTo.y - pFrom.y) * bp;
              gFx.appendChild(svgEl("circle", { cx: bx, cy: by, r: 28, fill: "#ffe680", stroke: "#18120c", "stroke-width": 6 }));
            }
            gFx.appendChild(
              svgEl("circle", {
                cx: pTo.x,
                cy: pTo.y,
                r: (42 + p * 220).toFixed(1),
                fill: "none",
                stroke: ringCol,
                "stroke-width": Math.max(3, 18 * (1 - p)).toFixed(1),
                opacity: (1 - p).toFixed(2),
              })
            );
            // Bespoke scanning magnifying glass animation!
            drawMagnifyingGlass(pTo.x, pTo.y, p, ringCol);
            drawFloatBadge(
              pTo.x,
              pTo.y,
              anim.badgeText || "🔎 偵查掃雷",
              anim.outcome === "fail" ? "#453a2e" : anim.outcome === "intel" ? "#7a4e10" : "#1c633b",
              ringCol,
              p
            );
          } else if (anim.kind === "build_pillbox" || anim.kind === "build_pontoon" || anim.kind === "repair_bridge") {
            const p = Math.min(1, t);
            const ok = anim.kind !== "repair_bridge" || anim.success !== false;
            const ringCol = ok ? "#ffd86b" : "#b8aa96";
            gFx.appendChild(
              svgEl("circle", {
                cx: pTo.x,
                cy: pTo.y,
                r: (45 + p * 185).toFixed(1),
                fill: ok ? `rgba(244, 198, 92, ${(0.22 * (1 - p)).toFixed(2)})` : "none",
                stroke: ringCol,
                "stroke-width": Math.max(3, 16 * (1 - p)).toFixed(1),
                opacity: (1 - p).toFixed(2),
              })
            );
            // Bespoke swinging construction hammer + golden sparks!
            drawHammerBuild(pTo.x, pTo.y, p, ringCol);
            drawFloatBadge(
              pTo.x,
              pTo.y,
              anim.badgeText || "🔨 構築工程",
              ok ? "#694612" : "#453a2e",
              ringCol,
              p
            );
          } else if (anim.kind === "burn_bridge" || anim.kind === "burn_baggage") {
            const p = Math.min(1, t);
            drawFlamesBurst(pTo.x, pTo.y, p);
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "🔥 焚毀破壞", "#8f1912", "#ffbe5c", p);
          } else if (anim.kind === "hide_fog") {
            const p = Math.min(1, t);
            const alpha = p > 0.75 ? (1 - p) / 0.25 : 1;
            const fg = svgEl("g", { opacity: Math.max(0, alpha).toFixed(2) });
            // Expanding billowing fog clouds around hex
            const cloudOffs = [
              [-90, -35, 66],
              [92, -30, 62],
              [-55, 58, 70],
              [64, 54, 68],
              [0, -76, 60],
            ];
            for (const [dx, dy, rr] of cloudOffs) {
              const distMult = 0.45 + p * 0.95;
              fg.appendChild(
                svgEl("circle", {
                  cx: (pTo.x + dx * distMult).toFixed(1),
                  cy: (pTo.y + dy * distMult).toFixed(1),
                  r: (rr * (0.85 + p * 0.45)).toFixed(1),
                  fill: "rgba(232, 224, 208, 0.52)",
                  stroke: "rgba(255, 248, 232, 0.72)",
                  "stroke-width": 4,
                })
              );
            }
            // Flipping "?" emblem in center
            const flipScaleX = Math.max(0.12, Math.abs(Math.cos(p * Math.PI * 2)));
            const stc = COUNTER_STYLES[anim.color] || COUNTER_STYLES.red;
            const cg = svgEl("g", {
              transform: `translate(${pTo.x.toFixed(1)},${pTo.y.toFixed(1)}) scale(${flipScaleX.toFixed(2)},1)`,
            });
            cg.appendChild(
              svgEl("rect", { x: -56, y: -56, width: 112, height: 112, rx: 16, fill: stc.fill, stroke: "#ffe082", "stroke-width": 8 })
            );
            const qt = svgEl("text", { x: 0, y: 22, "text-anchor": "middle", fill: stc.ink, "font-size": 66, "font-weight": 900, "font-family": "Songti TC, serif" });
            qt.textContent = "？";
            cg.appendChild(qt);
            fg.appendChild(cg);
            gFx.appendChild(fg);
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "🌫 隱匿佈霧", "#3b342b", "#f4d28b", p);
          } else if (anim.kind === "flip_real" || anim.kind === "flip_blank") {
            const p = Math.min(1, t);
            const isReal = anim.kind === "flip_real";
            const stc = COUNTER_STYLES[anim.color] || COUNTER_STYLES.red;
            const flipX = Math.max(0.1, Math.abs(Math.cos(Math.min(1, p * 1.4) * Math.PI)));
            const rise = isReal ? 0 : p * 90;
            const alpha = p > 0.78 ? (1 - p) / 0.22 : 1;
            gFx.appendChild(
              svgEl("circle", {
                cx: pTo.x,
                cy: pTo.y,
                r: (42 + p * 205).toFixed(1),
                fill: "none",
                stroke: isReal ? "#ffe082" : "#cfd8e6",
                "stroke-width": Math.max(3, 18 * (1 - p)).toFixed(1),
                opacity: (1 - p).toFixed(2),
              })
            );
            const cg = svgEl("g", {
              transform: `translate(${pTo.x.toFixed(1)},${(pTo.y - rise).toFixed(1)}) scale(${flipX.toFixed(2)},1)`,
              opacity: Math.max(0, alpha).toFixed(2),
            });
            cg.appendChild(
              svgEl("rect", {
                x: -60,
                y: -60,
                width: 120,
                height: 120,
                rx: 18,
                fill: isReal ? stc.fill : "#efe8d8",
                stroke: isReal ? "#ffe27a" : "#7d6d54",
                "stroke-width": 8,
              })
            );
            const lbl = svgEl("text", {
              x: 0,
              y: 16,
              "text-anchor": "middle",
              fill: isReal ? "#fff9e6" : "#3a2e20",
              "font-size": 42,
              "font-weight": 900,
            });
            lbl.textContent = isReal ? "真身" : "空白";
            cg.appendChild(lbl);
            gFx.appendChild(cg);
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "🃏 主動翻牌", isReal ? "#8f2218" : "#423a2f", "#ffe082", p);
          } else if (anim.kind === "split_unit" || anim.kind === "merge_units") {
            const p = Math.min(1, t);
            const isSplit = anim.kind === "split_unit";
            const stc = COUNTER_STYLES[anim.color] || COUNTER_STYLES.red;
            const sep = isSplit ? p * 128 : (1 - p) * 128;
            const alpha = p > 0.8 ? (1 - p) / 0.2 : 1;
            gFx.appendChild(
              svgEl("circle", {
                cx: pTo.x,
                cy: pTo.y,
                r: (38 + p * 195).toFixed(1),
                fill: "none",
                stroke: "#ffe082",
                "stroke-width": Math.max(3, 16 * (1 - p)).toFixed(1),
                opacity: (1 - p).toFixed(2),
              })
            );
            for (const dir of [-1, 1]) {
              const sg = svgEl("g", { opacity: Math.max(0, alpha).toFixed(2) });
              sg.appendChild(
                svgEl("rect", {
                  x: (pTo.x + dir * sep - 44).toFixed(1),
                  y: (pTo.y - 44).toFixed(1),
                  width: 88,
                  height: 88,
                  rx: 14,
                  fill: stc.fill,
                  stroke: "#ffe082",
                  "stroke-width": 7,
                })
              );
              const sym = svgEl("text", {
                x: (pTo.x + dir * sep).toFixed(1),
                y: (pTo.y + 16).toFixed(1),
                "text-anchor": "middle",
                fill: stc.ink,
                "font-size": 44,
                "font-weight": 900,
              });
              sym.textContent = stc.emblem;
              sg.appendChild(sym);
              gFx.appendChild(sg);
            }
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || (isSplit ? "✂ 拆分縱隊" : "🤝 會合整編"), "#5c3d12", "#ffe082", p);
          } else if (anim.kind === "seize_boats") {
            const p = Math.min(1, t);
            drawBoatRipple(pTo.x, pTo.y, p, anim.success !== false);
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "⛵ 奪取渡船", anim.success !== false ? "#145773" : "#5e241d", "#80e8ff", p);
          } else if (anim.kind === "zhaxi_reorg" || anim.kind === "town_recruit" || anim.kind === "reinforce" || anim.kind === "declare_objective") {
            const p = Math.min(1, t);
            const ok = anim.kind !== "reinforce" || anim.arrived !== false;
            const ringCol =
              anim.kind === "declare_objective"
                ? "#ffe066"
                : anim.side === "red"
                ? "#ff7a66"
                : "#6bb8ff";
            for (let k = 0; k < 2; k++) {
              const rp = Math.max(0, Math.min(1, p * 1.25 - k * 0.22));
              gFx.appendChild(
                svgEl("circle", {
                  cx: pTo.x,
                  cy: pTo.y,
                  r: (42 + rp * 225).toFixed(1),
                  fill: "none",
                  stroke: ok ? ringCol : "#a89d8a",
                  "stroke-width": Math.max(3, 18 * (1 - rp)).toFixed(1),
                  opacity: (1 - rp).toFixed(2),
                })
              );
            }
            const alpha = p > 0.78 ? (1 - p) / 0.22 : 1;
            if (anim.kind === "town_recruit") {
              // Rising wooden troop cube (+1)
              const stc = COUNTER_STYLES[anim.color] || COUNTER_STYLES.red;
              const cy = pTo.y - p * 95;
              const cg = svgEl("g", { opacity: Math.max(0, alpha).toFixed(2) });
              cg.appendChild(svgEl("rect", { x: pTo.x - 42, y: cy - 42, width: 84, height: 84, rx: 14, fill: stc.fill, stroke: "#ffe082", "stroke-width": 8 }));
              const pt = svgEl("text", { x: pTo.x, y: cy + 16, "text-anchor": "middle", fill: stc.ink, "font-size": 44, "font-weight": 900 });
              pt.textContent = "＋1";
              cg.appendChild(pt);
              gFx.appendChild(cg);
            } else if (anim.kind === "zhaxi_reorg") {
              // Upward speed chevrons symbolizing shedding baggage
              for (let k = 0; k < 3; k++) {
                const cy = pTo.y + 40 - k * 42 - p * 90;
                gFx.appendChild(
                  svgEl("path", {
                    d: `M ${pTo.x - 58} ${cy + 28} L ${pTo.x} ${cy - 18} L ${pTo.x + 58} ${cy + 28}`,
                    fill: "none",
                    stroke: "#ffe082",
                    "stroke-width": 16,
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    opacity: Math.max(0, alpha).toFixed(2),
                  })
                );
              }
            } else if (anim.kind === "declare_objective") {
              // Golden vertical triumph pillar
              gFx.appendChild(
                svgEl("rect", {
                  x: pTo.x - 48 * (1 - p * 0.4),
                  y: pTo.y - 320,
                  width: 96 * (1 - p * 0.4),
                  height: 360,
                  rx: 40,
                  fill: "rgba(255, 224, 112, 0.32)",
                  opacity: Math.max(0, 1 - p).toFixed(2),
                })
              );
            }
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "🚩 戰場行動", ok ? "#7a2318" : "#423a2f", ok ? "#ffe082" : "#bfb29c", p);
          } else if (anim.kind === "deploy_scout") {
            const p = Math.min(1, t);
            const sCol = anim.side === "red" ? "#ff8a75" : "#6be0ff";
            if (anim.fromHex !== anim.toHex && p < 0.5) {
              const sp = p / 0.5;
              const bx = pFrom.x + (pTo.x - pFrom.x) * sp;
              const by = pFrom.y + (pTo.y - pFrom.y) * sp;
              gFx.appendChild(
                svgEl("image", {
                  href: `assets/markers/${anim.side === "red" ? "scout_red.png" : "scout_kmt.png"}?v=4.8`,
                  x: bx - 48,
                  y: by - 48,
                  width: 96,
                  height: 96,
                })
              );
            }
            for (let k = 0; k < 2; k++) {
              const rp = Math.max(0, Math.min(1, p * 1.3 - k * 0.25));
              gFx.appendChild(
                svgEl("circle", {
                  cx: pTo.x,
                  cy: pTo.y,
                  r: (38 + rp * 205).toFixed(1),
                  fill: "none",
                  stroke: anim.spotted > 0 ? "#ffd54f" : sCol,
                  "stroke-width": Math.max(3, 16 * (1 - rp)).toFixed(1),
                  opacity: (1 - rp).toFixed(2),
                })
              );
            }
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "🔭 偵察佈哨", anim.spotted > 0 ? "#7a4e10" : "#1d4a5c", "#ffe082", p);
          } else if (anim.kind === "leader_skill") {
            const canShowHex = Boolean(anim.hexPublic || viewer === "god" || viewer === anim.side);
            if (canShowHex) {
              const p = Math.min(1, t);
              const alpha = p > 0.8 ? (1 - p) / 0.2 : 1;
              // Radiant golden 8-pointed commander starburst
              const starR = 72 + Math.sin(Math.min(1, p * 1.4) * Math.PI) * 90;
              const pts = [];
              for (let i = 0; i < 16; i++) {
                const ang = (Math.PI * 2 * i) / 16 + p * 0.7;
                const rr = i % 2 === 0 ? starR : starR * 0.48;
                pts.push(`${(pTo.x + Math.cos(ang) * rr).toFixed(1)},${(pTo.y + Math.sin(ang) * rr).toFixed(1)}`);
              }
              gFx.appendChild(
                svgEl("polygon", {
                  points: pts.join(" "),
                  fill: "rgba(255, 224, 112, 0.34)",
                  stroke: "#ffe082",
                  "stroke-width": 7,
                  opacity: Math.max(0, alpha).toFixed(2),
                })
              );
              if (anim.subEffect === "search") drawMagnifyingGlass(pTo.x, pTo.y, p, "#ffe082");
              else if (anim.subEffect === "build") drawHammerBuild(pTo.x, pTo.y, p, "#ffe082");
              else if (anim.subEffect === "burn") drawFlamesBurst(pTo.x, pTo.y, p);
              else if (anim.subEffect === "boats") drawBoatRipple(pTo.x, pTo.y, p, true);
              else if (anim.leaderImg) {
                // Circular framed commander portrait medallion
                const clipId = `skclip-${anim.seq}`;
                const defs = svgEl("defs");
                const cp = svgEl("clipPath", { id: clipId });
                cp.appendChild(svgEl("circle", { cx: pTo.x, cy: pTo.y, r: 66 }));
                defs.appendChild(cp);
                gFx.appendChild(defs);
                const mg = svgEl("g", { opacity: Math.max(0, alpha).toFixed(2) });
                mg.appendChild(svgEl("circle", { cx: pTo.x, cy: pTo.y, r: 72, fill: "#1d140a", stroke: "#ffe27a", "stroke-width": 9 }));
                mg.appendChild(
                  svgEl("image", {
                    href: `assets/portraits/${encodeURIComponent(anim.leaderImg)}?v=1.0`,
                    x: pTo.x - 66,
                    y: pTo.y - 66,
                    width: 132,
                    height: 132,
                    preserveAspectRatio: "xMidYMin slice",
                    "clip-path": `url(#${clipId})`,
                  })
                );
                gFx.appendChild(mg);
              }
              drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "★ 將領特技發動", anim.side === "red" ? "#8c1e16" : "#184685", "#ffe082", p);
            }
          } else if (anim.kind === "ambush") {
            const p = Math.min(1, t);
            if (p < 0.7) {
              const sOp = (1 - p / 0.7).toFixed(2);
              const span = 140 * Math.min(1, p / 0.28);
              gFx.appendChild(
                svgEl("line", {
                  x1: pTo.x - span,
                  y1: pTo.y - span,
                  x2: pTo.x + span,
                  y2: pTo.y + span,
                  stroke: "#ff5c47",
                  "stroke-width": 22,
                  "stroke-linecap": "round",
                  opacity: sOp,
                })
              );
              gFx.appendChild(
                svgEl("line", {
                  x1: pTo.x + span,
                  y1: pTo.y - span,
                  x2: pTo.x - span,
                  y2: pTo.y + span,
                  stroke: "#ffd54f",
                  "stroke-width": 16,
                  "stroke-linecap": "round",
                  opacity: sOp,
                })
              );
            }
            gFx.appendChild(
              svgEl("circle", {
                cx: pTo.x,
                cy: pTo.y,
                r: (40 + p * 220).toFixed(1),
                fill: "none",
                stroke: "#ff725c",
                "stroke-width": Math.max(3, 18 * (1 - p)).toFixed(1),
                opacity: (1 - p).toFixed(2),
              })
            );
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "🌲 黑游擊伏擊", "#781e18", "#ffd875", p);
          } else {
            // battle_start / battle_clash shockwave
            const p = Math.min(1, t);
            for (let k = 0; k < 2; k++) {
              const rp = Math.max(0, Math.min(1, p * 1.25 - k * 0.22));
              gFx.appendChild(
                svgEl("circle", {
                  cx: pTo.x,
                  cy: pTo.y,
                  r: (48 + rp * 250).toFixed(1),
                  fill: "none",
                  stroke: k === 0 ? "#ff5240" : "#ffe082",
                  "stroke-width": Math.max(3, 22 * (1 - rp)).toFixed(1),
                  opacity: (1 - rp).toFixed(2),
                })
              );
            }
            drawFloatBadge(pTo.x, pTo.y, anim.badgeText || "⚔ 圍殲開戰！", "#9c1a12", "#ffe082", p);
          }
        }
      }
    }
    return anyActive;
  }

  // ==================== CLICK HANDLERS ====================

  function onHexClicked(hexId) {
    const st = ENG.state;
    if (!st) return;
    UI.selectedHexId = hexId;

    if (st.moveDraft) {
      const r = ENG.stepMoveToken(st.moveDraft.selectedGroupId, hexId);
      if (!r.ok && r.msg) showBanner(r.msg, true, 3000);
      else hideBanner();
      renderAll();
      return;
    }

    if (UI.actionMode === "scout") {
      const needReloc = st.scouts[st.initiative].length >= st.scoutCap;
      if (needReloc && !UI.relocateScoutFrom) {
        const hasOld = st.scouts[st.initiative].some((s) => s.hex === hexId);
        if (hasOld) {
          UI.relocateScoutFrom = hexId;
          showBanner(`已選定移防 ${H.hexLabel(hexId)} 的偵察兵，請再點擊新的目標格（距己軍 2 格內）！`, false, 0);
          renderAll();
          return;
        }
      }
      const r = dispatchPlayerCmd("actionDeployScout", [hexId, UI.relocateScoutFrom]);
      if (r.ok) {
        UI.actionMode = null;
        UI.relocateScoutFrom = null;
        hideBanner();
        TUT.onActionPerformed("scout");
      } else if (r.msg) {
        showBanner(r.msg, true);
      }
      renderAll();
      return;
    }

    if (UI.actionMode === "recon" || UI.actionMode === "air_recon" || UI.actionMode === "infiltrate") {
      const oppSide = st.initiative === "red" ? "kmt" : "red";
      const list = st.counters.filter((c) => c.side === oppSide && c.hex === hexId);
      if (list.length === 1) {
        runReconOnCounter(list[0].id, UI.actionMode === "air_recon" ? "air" : UI.actionMode === "infiltrate" ? "infiltrate" : "ground");
        return;
      } else if (list.length > 1) {
        openPickEnemyCounterModal(hexId, list, UI.actionMode === "air_recon" ? "air" : UI.actionMode === "infiltrate" ? "infiltrate" : "ground");
        return;
      }
    }

    if (UI.actionMode === "air_strike") {
      const tgt = ENG.getLegalAirStrikeTargets().find((u) => u.hex === hexId);
      if (tgt) {
        UI.actionMode = null;
        hideBanner();
        dispatchPlayerCmd("actionAirStrike", [tgt.id]);
        renderAll();
        return;
      }
    }

    renderAll();
  }

  function onCounterClicked(c) {
    const st = ENG.state;
    if (!st) return;
    UI.selectedHexId = c.hex;

    if (st.moveDraft) {
      if (st.moveDraft.tokens[c.id]) {
        ENG.selectMoveToken(c.id);
        renderAll();
        return;
      }
      onHexClicked(c.hex);
      return;
    }

    if (UI.actionMode === "recon" || UI.actionMode === "air_recon" || UI.actionMode === "infiltrate") {
      if (c.side !== st.initiative) {
        runReconOnCounter(c.id, UI.actionMode === "air_recon" ? "air" : UI.actionMode === "infiltrate" ? "infiltrate" : "ground");
        return;
      }
    }

    if (canSeeCounterTruth(st, c) && c.isReal && c.realUnitId) {
      UI.selectedUnitId = c.realUnitId;
    }
    renderAll();
  }

  function onUnitClicked(u) {
    const st = ENG.state;
    if (!st) return;
    UI.selectedHexId = u.hex;

    if (st.moveDraft) {
      if (st.moveDraft.tokens[`U:${u.id}`]) {
        ENG.selectMoveToken(`U:${u.id}`);
        renderAll();
        return;
      }
      onHexClicked(u.hex);
      return;
    }

    if (UI.actionMode === "air_strike" && u.side === "red" && u.revealed) {
      UI.actionMode = null;
      hideBanner();
      dispatchPlayerCmd("actionAirStrike", [u.id]);
      renderAll();
      return;
    }

    if (u.side === st.initiative) {
      UI.selectedUnitId = u.id;
    }
    renderAll();
  }

  function runReconOnCounter(counterId, tableKind) {
    UI.actionMode = null;
    hideBanner();
    const r = dispatchPlayerCmd("executeRecon", [counterId, tableKind]);
    if (!r.ok && r.msg) {
      showBanner(r.msg, true);
    } else if (r.ok) {
      TUT.onActionPerformed("recon");
    }
    renderAll();
  }

  // ==================== SIDEBARS, HEX INSPECTOR & COMMAND DOCK ====================

  function renderTopHud(st) {
    if (!st) return;
    $("btnScenarioPill").textContent = `${st.scenario.code} ${st.scenario.title}`;
    const pInit = $("pillInitiative");
    pInit.textContent = `主動權：${st.initiative === "red" ? "紅方" : "藍方"}`;
    pInit.className = `hud-pill pill-init side-${st.initiative}`;
    $("pillFailure").textContent = `失敗計數：${st.failureCount}`;
    const vInfo = st.scenario && st.scenario.structured && st.scenario.structured.victory;
    if (vInfo && vInfo.hasScore) {
      const rTgt = vInfo.scoreTarget && vInfo.scoreTarget.red ? `/${vInfo.scoreTarget.red}` : "";
      const kTgt = vInfo.scoreTarget && vInfo.scoreTarget.kmt ? `/${vInfo.scoreTarget.kmt}` : "";
      $("pillScore").textContent = `戰損 紅 ${st.vp.red}${rTgt} ｜ 藍 ${st.vp.kmt}${kTgt}`;
      $("pillScore").title = vInfo.summary || "移除對方縱隊表 1 塊木塊 ＋1 分、擊斃指揮將領 ＋2 分";
    } else if (vInfo) {
      $("pillScore").textContent = `🎯 ${vInfo.typeLabel}`;
      $("pillScore").title = vInfo.summary || "";
    } else {
      $("pillScore").textContent = `紅 ${st.vp.red} 分 ｜ 藍 ${st.vp.kmt} 分`;
    }

    const chip = $("mobileTopChip");
    if (chip) {
      const scorePart = vInfo && !vInfo.hasScore ? vInfo.typeLabel : `紅${st.vp.red}：藍${st.vp.kmt}`;
      chip.innerHTML = `${st.initiative === "red" ? "🔴 紅方主動權" : "🔵 藍方主動權"} ｜ 失敗 ${st.failureCount} ｜ ${scorePart}`;
    }
  }

  function renderLeftRoster(st) {
    const sumEl = $("colorPoolSummary");
    const listEl = $("unitRosterList");
    if (!sumEl || !listEl || !st) return;

    const colors = ["red", "black", "blue", "white"];
    const activeColors = colors.filter((col) => ENG.getColorLivingUnits(col).length > 0 || ENG.getColorActiveCounters(col).length > 0);
    if (UI.rosterColorFilter && !activeColors.includes(UI.rosterColorFilter)) {
      UI.rosterColorFilter = null;
    }

    sumEl.innerHTML = colors
      .map((col) => {
        const cap = ENG.getColorQuotaTotal(col);
        const curQs = ENG.getColorActiveCounters(col).length;
        const rev = ENG.getColorRevealedUnits(col).length;
        const liv = ENG.getColorLivingUnits(col).length;
        if (liv === 0 && curQs === 0) return "";
        const stc = COUNTER_STYLES[col];
        const isFilt = UI.rosterColorFilter === col;
        return `<button type="button" class="pool-chip pool-${col}${isFilt ? " active-filter" : ""}" data-filter-color="${col}" title="點擊篩選【${stc.label}】縱隊，再按一次顯示全部">
          <span class="pool-chip-title">${stc.emblem} ${stc.label}</span>
          <span class="pool-chip-stat">？${curQs} / 露${rev}（限${cap}）</span>
        </button>`;
      })
      .join("");

    sumEl.querySelectorAll("[data-filter-color]").forEach((btn) => {
      btn.onclick = () => {
        const col = btn.getAttribute("data-filter-color");
        UI.rosterColorFilter = UI.rosterColorFilter === col ? null : col;
        renderLeftRoster(st);
      };
    });

    const viewer = getCurrentViewer(st);
    const canActNow = isHumanTurn(st) && !st.moveDraft && !st.battle && !st.pendingInitiative && !st.ended;
    const hqSide = viewer === "god" || viewer === "blind" ? st.initiative : viewer;
    const hqNames = (st.hqLeaders && st.hqLeaders[hqSide]) || [];
    const activeBuffs = [];
    if (st.weather) {
      if (st.weather.airGrounded)
        activeBuffs.push(`<img class="buff-mk-ico" src="assets/markers/weather_fog.png?v=4.8" alt="黔北濃霧" />黔北濃霧：機場停飛`);
      if (st.weather.riverFlood)
        activeBuffs.push(`<img class="buff-mk-ico" src="assets/markers/weather_flood.png?v=4.8" alt="赤水山洪" />赤水山洪：涉水 −1`);
    }
    if (st.leaderBuffs) {
      if (st.leaderBuffs.reconPlus2.red) activeBuffs.push("🔴 紅方下次偵查 ＋2");
      if (st.leaderBuffs.reconPlus2.kmt) activeBuffs.push("🔵 藍方下次偵查 ＋2");
      if (st.leaderBuffs.enemyReconMinus2.red) activeBuffs.push("🔴 敵對紅偵查 −2");
      if (st.leaderBuffs.dieTo6.red) activeBuffs.push("🔴 朱德下骰改 6");
      if (st.leaderBuffs.dieTo6.kmt) activeBuffs.push("🔵 吳奇偉下骰改 6");
      if (st.leaderBuffs.attackPlus2.red) activeBuffs.push("🔴 紅野戰火力 ＋2");
      if (st.leaderBuffs.attackPlus2.kmt) activeBuffs.push("🔵 藍野戰火力 ＋2");
      if (st.leaderBuffs.mpBoostUnitId) {
        const bu = ENG.getUnit(st.leaderBuffs.mpBoostUnitId);
        if (bu) activeBuffs.push(`⚡ ${bu.name} 本輪移動力 ＋2`);
      }
      if (st.leaderBuffs.enemyMovePenalty.kmt > 0) activeBuffs.push("🔴 藍下次行軍 −1 移");
      if (st.leaderBuffs.fortReady.kmt) activeBuffs.push("🔵 藍首輪築碉 −2");
      if (st.leaderBuffs.shield2Ready) activeBuffs.push("🔴 董振堂鐵盾就緒");
    }

    let hqHtml = "";
    if (hqNames.length > 0 || activeBuffs.length > 0) {
      const hqBtns = hqNames
        .map((ln) => {
          const ld = DATA.leaders[ln];
          if (!ld) return "";
          const rem = (st.leaderUses && st.leaderUses[ln]) || 0;
          const usable = canActNow && st.initiative === ld.side && rem > 0;
          const ldColor = ld.side === "red" ? "red" : "blue";
          return `<button class="skill-btn skill-${ld.side}" data-use-skill="${ln}" ${usable ? "" : "disabled"} title="${ld.desc}">
            ${ld.img ? `<span class="skill-port-wrap pw-${ldColor}"><img src="assets/portraits/${encodeURIComponent(ld.img)}?v=1.0" alt="${ln}" /></span>` : ""}
            <span>★ ${ln}・${ld.skillName}(${rem})</span>
          </button>`;
        })
        .join("");
      hqHtml = `
        <div class="hq-strip hq-${hqSide}">
          ${hqNames.length ? `<div class="hq-strip-title"><span>★ ${hqSide === "red" ? "紅方" : "藍方"}總部督戰將領（保留主動權）</span></div><div class="hq-leader-list">${hqBtns}</div>` : ""}
          ${activeBuffs.length ? `<div class="buff-bar">${activeBuffs.map((b) => `<span class="buff-pill">${b}</span>`).join("")}</div>` : ""}
        </div>
      `;
    }

    const filterHintHtml = UI.rosterColorFilter
      ? `<div class="roster-filter-bar">
           <span>篩選顯示：<b>${COUNTER_STYLES[UI.rosterColorFilter].emblem} ${COUNTER_STYLES[UI.rosterColorFilter].label}</b></span>
           <button type="button" class="btn-outline" id="btnClearRosterFilter" style="padding:2px 8px;font-size:11.5px;">顯示全部</button>
         </div>`
      : "";

    const renderUnitCardHtml = (u) => {
      const visibleTruth = canSeeUnitTruth(st, u);
      const stc = COUNTER_STYLES[u.color] || COUNTER_STYLES.red;
      const ld = u.leaders && u.leaders[0] ? DATA.leaders[u.leaders[0]] : null;
      const tac = ENG.getTacticalVal(u);
      const selCls = UI.selectedUnitId === u.id ? " selected" : "";
      const elimCls = u.eliminated ? " eliminated" : "";
      const badge = u.eliminated
        ? `<span class="unit-badge badge-elim">☠ 已全殲</span>`
        : u.completed
        ? `<span class="unit-badge badge-done">🏆 已突圍</span>`
        : u.revealed
        ? `<span class="unit-badge badge-revealed">👁 真身暴露</span>`
        : `<span class="unit-badge badge-hidden">🌫 迷霧隱匿</span>`;

      const blankCap = ENG.getUnitBlankCap(u);
      const blankRes = u.blankReserve || 0;
      const locText = visibleTruth
        ? `${H.hexLabel(u.hex)}｜移 ${ENG.getUnitMP(u)}｜儲備空白 ${blankRes}/${blankCap}`
        : `位置保密（隱身於${stc.label}問號中）｜移 ${ENG.getUnitMP(u)}｜儲備空白 ${blankRes}/${blankCap}`;

      const pips = Array.from({ length: u.cubes }, () => `<span class="cube-pip pip-${u.color}"></span>`).join("");

      const leaderSkillBtns =
        !u.eliminated && !u.completed && u.leaders && u.leaders.length > 0
          ? u.leaders
              .map((ln) => {
                const lObj = DATA.leaders[ln];
                if (!lObj) return "";
                const rem = (st.leaderUses && st.leaderUses[ln]) || 0;
                const usable = canActNow && u.side === st.initiative && rem > 0;
                return `<button class="skill-btn skill-${u.side}" data-use-skill="${ln}" ${usable ? "" : "disabled"} title="${lObj.desc}">
                  ${lObj.img ? `<span class="skill-port-wrap pw-${u.color}"><img src="assets/portraits/${encodeURIComponent(lObj.img)}?v=1.0" alt="${ln}" /></span>` : ""}
                  <span>★ ${ln}：${lObj.skillName}(${rem})</span>
                </button>`;
              })
              .join("")
          : "";

      const selectedDescHtml =
        UI.selectedUnitId === u.id && ld
          ? `<div class="unit-skill-desc"><b>${ld.name}（${ld.role}｜戰術 ${tac >= 0 ? "+" : ""}${tac}）</b>：${ld.desc}</div>`
          : "";

      const uPort = getUnitPortraitInfo(u);
      return `
        <div class="unit-card uc-${u.color}${selCls}${elimCls}" data-uid="${u.id}">
          <div class="unit-card-top">
            ${renderPortraitHtml(uPort, u.color)}
            <div class="unit-meta">
              <div class="unit-name-row">
                <span class="unit-name">${u.name}${u.isSecurityCorps && !u.name.includes("保安團") ? "（保安團）" : ""}</span>
                <span class="color-pill cp-${u.color}">${stc.emblem} ${stc.shortTag}</span>
              </div>
              <div class="unit-status-row">
                ${badge}
                <span class="unit-cubes-inline">${u.cubes} 塊（約 ${ENG.getTroopHeadcount(u).toLocaleString()} 人）</span>
              </div>
              <div class="unit-sub">${u.leaders.join("、") || getUnitRoleFallbackLabel(u)}（戰術 ${tac >= 0 ? "+" : ""}${tac}）${u.evasive > 0 ? `｜迴避×${u.evasive}` : ""}</div>
            </div>
          </div>
          <div class="unit-sub unit-loc-line">${locText}</div>
          <div class="cube-pips">${pips}</div>
          ${leaderSkillBtns ? `<div class="unit-skills-row">${leaderSkillBtns}</div>` : ""}
          ${selectedDescHtml}
        </div>
      `;
    };

    const colorRank = { red: 0, black: 1, blue: 2, white: 3 };
    const filteredUnits = UI.rosterColorFilter
      ? st.units.filter((u) => u.color === UI.rosterColorFilter)
      : st.units.slice();

    const isOwnSideMode = st.mode === "solitaire" || st.mode === "online";
    const campOrder = isOwnSideMode && st.playerSide === "kmt" ? ["kmt", "red"] : ["red", "kmt"];
    const campsHtml = campOrder
      .map((campSide) => {
        const list = filteredUnits
          .filter((u) => u.side === campSide)
          .sort((a, b) => {
            if (Boolean(a.eliminated) !== Boolean(b.eliminated)) return a.eliminated ? 1 : -1;
            const cr = (colorRank[a.color] ?? 9) - (colorRank[b.color] ?? 9);
            return cr !== 0 ? cr : 0;
          });
        if (list.length === 0) return "";
        const living = list.filter((u) => !u.eliminated && !u.completed);
        const totalCubes = living.reduce((acc, u) => acc + (u.cubes || 0), 0);
        const isMyCamp = isOwnSideMode && st.playerSide === campSide;
        const isEnemyCamp = isOwnSideMode && st.playerSide !== campSide;
        const rolePrefix = isMyCamp ? "我方・" : isEnemyCamp ? "敵方・" : "";
        const title =
          campSide === "red"
            ? `🔴 ${rolePrefix}紅方陣營`
            : `🔵 ${rolePrefix}藍方陣營`;
        return `
          <div class="roster-camp-hdr camp-${campSide}">
            <span>${title}</span>
            <span class="roster-camp-stat">存 ${living.length} 支・${totalCubes} 塊</span>
          </div>
          ${list.map(renderUnitCardHtml).join("")}
        `;
      })
      .join("");

    listEl.innerHTML = hqHtml + filterHintHtml + campsHtml;

    const clrBtn = $("btnClearRosterFilter");
    if (clrBtn) {
      clrBtn.onclick = () => {
        UI.rosterColorFilter = null;
        renderLeftRoster(st);
      };
    }

    listEl.querySelectorAll("[data-use-skill]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        triggerLeaderSkillUI(btn.getAttribute("data-use-skill"));
      };
    });

    listEl.querySelectorAll(".unit-card").forEach((card) => {
      card.onclick = () => {
        const u = ENG.getUnit(card.getAttribute("data-uid"));
        if (!u) return;
        UI.selectedUnitId = u.id;
        if (canSeeUnitTruth(st, u) && u.hex) {
          UI.selectedHexId = u.hex;
          focusHex(u.hex);
        }
        renderAll();
      };
    });
  }

  function renderHexInspector(st) {
    const el = $("hexInspector");
    if (!el || !st) return;
    const h = HEXES[UI.selectedHexId];
    if (!h) {
      el.innerHTML = "<p>請點擊地圖上任一六角格檢視地形與算子。</p>";
      return;
    }

    const side = st.initiative;
    const countersHere = st.counters.filter((c) => c.hex === h.id);
    const realsHere = st.units.filter((u) => u.revealed && !u.eliminated && !u.completed && u.hex === h.id);
    const airOk = !h.fog && ENG.isWithinAirRange(h.id);
    const scoutsHere = [
      ...st.scouts.red.filter((s) => s.hex === h.id).map(() => "🔴 紅方偵察兵"),
      ...st.scouts.kmt.filter((s) => s.hex === h.id).map(() => "🔵 藍方偵察兵"),
    ];

    const terrainTags = [
      `${h.lv} 級高程（${h.elev} 公尺）`,
      h.prov || "",
      h.hw ? "公路通過（沿路減半）" : "無公路",
      h.peak || h.lv >= 4 ? "山峰難行（2 點）" : "丘陵平地（1 點）",
      h.fog ? "🌫 山霧格（偵查－1／禁空偵）" : "",
      h.pass ? "⛰ 險要關隘（守方首輪掩護）" : "",
      h.air
        ? ENG.isAirbaseControlledByRed(h.id)
          ? "🚩 國軍機場（紅軍留駐控制・已停飛）"
          : ENG.isAirbaseActive(h.id)
          ? "✈ 國軍機場（運作中）"
          : "🌧 國軍機場（濃霧暫時停飛）"
        : "",
      st.markers.militia && st.markers.militia.has(h.id) ? "🚧 民團封鎖（紅過境掛情報／奪船 −1）" : "",
      st.markers.pillboxes && st.markers.pillboxes.has(h.id) ? "🏰 國軍永久碉堡群（守方首輪 −1）" : "",
      st.markers.recruitedTowns && st.markers.recruitedTowns.has(h.id) ? "✔ 本鎮已完成擴紅／整補" : "",
      airOk ? "✈ 處於國軍機場 3 格半徑內" : "",
    ]
      .filter(Boolean)
      .join("｜");

    // Adjacent Bridges / Ferries / Pontoons status card
    const adjBridgeRows = [];
    for (const nb of h.nb || []) {
      const ek = H.edgeKey(h.id, nb);
      const ferry = DATA.ferries && DATA.ferries[ek];
      if (ferry) {
        const isBroken = st.markers.burnedFerries && st.markers.burnedFerries.has(ek);
        const hasBoats = st.markers.boats && st.markers.boats.has(ek);
        const statusHtml = isBroken
          ? `<span style="color:#ff8a7a;font-weight:800;">🔥 斷橋斷渡（禁止通行・可於【3. 整編】工兵搶修）</span>`
          : ferry.breakout
          ? hasBoats
            ? `<span style="color:#9ee39e;font-weight:700;">⛵ 已奪渡船（紅藍皆可 1 點通行）</span>`
            : `<span style="color:#ffd884;">🚧 封江無船（紅軍須先奪船方能渡江）</span>`
          : `<span style="color:#b6e3ff;">🌉 完好通車（跨河固定 1 點）</span>`;
        adjBridgeRows.push(
          `<div style="font-size:12.5px;margin-top:3px;">• <b>${ferry.name}</b>（${ferry.river}・通往 ${H.hexLabel(nb)}）：${statusHtml}</div>`
        );
      } else if (st.markers.pontoonBridges && st.markers.pontoonBridges.has(ek)) {
        adjBridgeRows.push(
          `<div style="font-size:12.5px;margin-top:3px;">• <b>紅軍工兵臨時浮橋</b>（通往 ${H.hexLabel(nb)}）：<span style="color:#ffd884;">🌉 跨河固定 1 點免擲單骰</span></div>`
        );
      }
    }
    const bridgesCardHtml =
      adjBridgeRows.length > 0
        ? `<div class="hex-card" style="border-color:rgba(228,180,87,0.5);">
             <div style="font-weight:800;color:var(--brass-bright);margin-bottom:2px;">🌉 鄰接橋樑與渡口狀態</div>
             ${adjBridgeRows.join("")}
           </div>`
        : "";

    // Airbase Garrison card (if this hex is one of the 5 historical KMT airbases)
    let airbaseCardHtml = "";
    if (h.air) {
      const g = ENG.getAirbaseGarrison(h.id);
      const redCtrl = ENG.isAirbaseControlledByRed(h.id);
      const canAssaultHere =
        isHumanTurn(st) &&
        side === "red" &&
        !st.moveDraft &&
        !st.battle &&
        !st.pendingInitiative &&
        g &&
        !g.eliminated &&
        g.cubes > 0
          ? ENG.getLegalEngagePairs("red").filter((p) => p.isAirbaseAssault && p.hexId === h.id)
          : [];
      airbaseCardHtml = `
        <div class="hex-card" style="border-color:${redCtrl ? "#ff6e5e" : "#7cb8ff"};">
          <div style="font-weight:800;color:${redCtrl ? "#ffb4a2" : "#9fd0ff"};margin-bottom:4px;">✈ ${h.name}國軍機場與警備守軍</div>
          <div style="font-size:12.5px;color:var(--ink);">
            ${
              g && !g.eliminated && g.cubes > 0
                ? `${"🟦".repeat(g.cubes)} <b>${g.name}</b>（現餘 <b>${g.cubes}/${g.maxCubes}</b> 塊藍木塊・城防掩護 −1・不可移動）<br/><span style="color:var(--muted);">紅軍須亮出真身發動【5. 圍殲交戰】擊潰守軍，且留駐真身方能控制並癱瘓機場。</span>`
                : redCtrl
                ? `🚩 <b>警備守軍已擊潰，紅軍真身留駐控制本城！</b>該機場目前完全停飛（若紅軍撤離或蓋回問號，機場將恢復起降）。`
                : `✈ 警備守軍已清，但城內無紅軍明牌真身留駐 ➔ <b>機場維持起降運作</b>！`
            }
          </div>
          ${
            canAssaultHere.length > 0
              ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${canAssaultHere
                  .map(
                    (p) =>
                      `<button class="btn-crimson btn-quick-assault-airbase" data-a="${p.attacker.id}" data-d="${p.defender.id}" style="padding:7px 10px;font-size:12.5px;">⚔ ${
                        p.willRevealAttacker ? "亮牌" : ""
                      }以【${p.attacker.name}（${p.attacker.cubes}塊）】強攻機場守軍</button>`
                  )
                  .join("")}</div>`
              : ""
          }
        </div>
      `;
    }

    // Live single-hex recon preview if there are enemy `?` counters here!
    const enemyQsHere = countersHere.filter((c) => c.side !== side);
    let reconPreviewHtml = "";
    if (enemyQsHere.length > 0) {
      const mGround = ENG.computeReconModifiers(side, enemyQsHere[0], "ground");
      reconPreviewHtml = `
        <div class="hex-card" style="border-color:var(--brass);">
          <div style="font-weight:800;color:var(--brass-bright);margin-bottom:4px;">🔎 單格偵查即時試算（目標 ≥ 9）</div>
          <div style="font-size:12.5px;color:var(--ink);">${mGround.summary} ＝ <b>${mGround.totalMod >= 0 ? "+" : ""}${mGround.totalMod}</b>（須擲出 <b>${Math.max(
            2,
            9 - mGround.totalMod
          )}</b> 以上，天然雙六必中）</div>
        </div>
      `;
    }

    const piecesHtml = [
      ...realsHere.map((u) => {
        const stc = COUNTER_STYLES[u.color] || COUNTER_STYLES.red;
        const uPort = getUnitPortraitInfo(u);
        return `
          <div class="hex-counter-row uc-${u.color}">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              ${renderPortraitHtml(uPort, u.color, "pw-sm")}
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <b>${u.name}</b>
                  <span class="color-pill cp-${u.color}">${stc.emblem} ${stc.shortTag}</span>
                </div>
                <span style="font-size:12px;color:var(--muted);">${u.leaders.join("、") || getUnitRoleFallbackLabel(u)}・${u.cubes} 塊・移動力 ${ENG.getUnitMP(u)}・戰術 ${ENG.getTacticalVal(u) >= 0 ? "+" : ""}${ENG.getTacticalVal(u)}</span>
              </div>
            </div>
            <span class="unit-badge badge-revealed" style="flex-shrink:0;">👁 真身</span>
          </div>
        `;
      }),
      ...countersHere.map((c) => {
        const isEnemy = c.side !== side;
        const stc = COUNTER_STYLES[c.color] || COUNTER_STYLES.red;
        const showTruth = canSeeCounterTruth(st, c);
        const realU = showTruth && c.isReal ? ENG.getUnit(c.realUnitId) : null;
        const realPort = realU ? getUnitPortraitInfo(realU) : null;
        const canReconThis =
          isHumanTurn(st) &&
          !st.moveDraft &&
          !st.battle &&
          !st.pendingInitiative &&
          isEnemy &&
          ENG.getLegalGroundReconTargets(side).some((x) => x.id === c.id);

        const hiddenHint = c.intel ? "已掛情報（下次偵查 ＋2 且可遠距掃雷）" : "未翻開敵方問號（虛實莫測）";
        const iconHtml =
          realPort && realPort.src
            ? renderPortraitHtml(realPort, c.color, "pw-sm pw-round")
            : `<span class="mini-q-tile mq-${c.color}" title="${stc.label}問號"><span>？</span></span>`;
        return `
          <div class="hex-counter-row uc-${c.color}${c.intel ? " intel" : ""}">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              ${iconHtml}
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <b>${stc.label} 問號</b>
                  <span class="color-pill cp-${c.color}">${stc.emblem} ${stc.shortTag}</span>
                  ${c.intel ? `<span class="unit-badge badge-revealed">🏷 情報</span>` : ""}
                </div>
                <span style="font-size:12px;color:var(--muted);">${
                  showTruth
                    ? realU
                      ? `己方透視：真實【${realU.name}（${realU.leaders.join("、") || "無"}・${realU.cubes}塊）】`
                      : "己方透視：空白疑兵"
                    : hiddenHint
                }</span>
              </div>
            </div>
            ${
              canReconThis
                ? `<button class="btn-brass btn-quick-recon" data-cid="${c.id}" style="flex-shrink:0;">掃雷偵查</button>`
                : `<span class="unit-badge badge-hidden" style="flex-shrink:0;">？</span>`
            }
          </div>
        `;
      }),
    ].join("");

    el.innerHTML = `
      <div class="hex-card">
        <div class="hex-title">${H.hexLabel(h.id)}</div>
        <div style="font-size:12.5px;color:var(--muted);">${terrainTags}</div>
        ${scoutsHere.length ? `<div style="margin-top:6px;font-size:12.5px;color:#ffd884;">哨站：${scoutsHere.join("、")}</div>` : ""}
      </div>
      ${bridgesCardHtml}
      ${airbaseCardHtml}
      ${reconPreviewHtml}
      <div class="hex-card">
        <div style="font-weight:800;color:var(--brass-bright);margin-bottom:4px;">格內算子（共 ${realsHere.length + countersHere.length} 枚）</div>
        ${piecesHtml || `<div style="color:var(--muted);font-size:12.5px;">此格目前無部隊或問號算子。</div>`}
      </div>
    `;

    el.querySelectorAll(".btn-quick-recon").forEach((btn) => {
      btn.onclick = () => runReconOnCounter(btn.getAttribute("data-cid"), "ground");
    });
    el.querySelectorAll(".btn-quick-assault-airbase").forEach((btn) => {
      btn.onclick = () => {
        dispatchPlayerCmd("actionEngage", [btn.getAttribute("data-a"), btn.getAttribute("data-d")]);
        renderAll();
      };
    });
  }

  function renderBattleLog(st) {
    const el = $("battleLog");
    if (!el || !st) return;
    el.innerHTML = st.logs
      .map(
        (l) => `
        <div class="log-item side-${l.side}">
          <div><span class="log-tag">[${l.tag}]</span>${l.html}</div>
          ${l.diceHtml ? `<div>${l.diceHtml}</div>` : ""}
        </div>
      `
      )
      .join("");

    const latestSeq = st.logs.length ? st.logs[0].seq : 0;
    const badge = $("mobileLogBadge");
    if (badge) {
      if (UI.mobileTab === "log") {
        UI.seenLogSeq = latestSeq;
        badge.classList.add("hidden");
      } else if (latestSeq > UI.seenLogSeq) {
        badge.textContent = String(Math.min(99, latestSeq - UI.seenLogSeq));
        badge.classList.remove("hidden");
      }
    }
  }

  function renderActionDock(st) {
    const dock = $("actionDock");
    if (!dock || !st) return;
    dock.innerHTML = "";
    dock.classList.remove("dock-strip-mode");

    // 1. Game Ended
    if (st.ended) {
      dock.classList.add("dock-strip-mode");
      dock.innerHTML = `
        <div class="dock-strip">
          <span style="color:var(--brass-bright);font-weight:800;">🏆 ${st.endReason}</span>
          <button class="btn-brass" id="btnDockDebrief">查閱戰後結算</button>
          <button class="btn-outline" id="btnDockLobby">返回劇本大廳</button>
        </div>
      `;
      $("btnDockDebrief").onclick = () => openDebriefModal();
      $("btnDockLobby").onclick = () => {
        UI.lobbyOpen = true;
        renderHomeLobby();
      };
      return;
    }

    // 2. Remote Spectator Mode Strip
    if (st.mode === "remote_spectator") {
      const s = NET ? NET.getSummary() : null;
      dock.classList.add("dock-strip-mode");
      dock.innerHTML = `
        <div class="dock-strip">
          <span style="color:var(--brass-bright);font-weight:800;">📡 跨機遠端觀戰中（房號 ${s ? s.roomCode : "------"}｜${
            s && s.allowSpectatorGodView ? "開放三視角切換" : "雙盲迷霧模式"
          }）</span>
          <button class="btn-brass" id="btnDockRoomMgr">🌐 房間與分享連結</button>
          <button class="btn-outline" id="btnDockLeaveRoom">🚪 離開觀戰</button>
        </div>
      `;
      $("btnDockRoomMgr").onclick = () => openRoomManageModal();
      $("btnDockLeaveRoom").onclick = () => {
        if (NET) NET.leaveRoom();
        UI.lobbyOpen = true;
        renderHomeLobby();
        renderRoomPill();
      };
      return;
    }

    // 2b. Spectator (Local or Broadcast Host) or Fast Mode Controls
    if (st.mode === "spectator" || st.mode === "fast") {
      const isBroadcast = NET && NET.role === "host_broadcast";
      dock.classList.add("dock-strip-mode");
      dock.innerHTML = `
        <div class="dock-strip">
          ${st.mode === "fast" ? `<button class="btn-crimson" id="btnSpecBatchLab">⚡ 開啟快速模擬面板（1／30／50／100 局）</button>` : ""}
          ${isBroadcast ? `<button class="btn-blue" id="btnBroadcastMgr">📡 直播房 ${NET.roomCode}（👁${NET.spectatorConns.size}）</button>` : ""}
          <button class="${UI.specPlaying ? "btn-outline" : "btn-crimson"}" id="btnSpecPlay">${UI.specPlaying ? "⏸ 暫停" : "▶ 自動推演"}</button>
          <button class="btn-brass" id="btnSpecStep">⏭ 單步推演</button>
          <button class="btn-outline" id="btnSpecInstant">⏩ 直達終局</button>
          <button class="btn-outline" id="btnSpecCore">🧠 雙腦核心</button>
        </div>
      `;
      if ($("btnSpecBatchLab")) $("btnSpecBatchLab").onclick = () => openBalanceLabModal(st.scenarioNum);
      if ($("btnBroadcastMgr")) $("btnBroadcastMgr").onclick = () => openRoomManageModal();
      $("btnSpecPlay").onclick = () => toggleSpecPlay();
      $("btnSpecStep").onclick = () => stepSpecOnce();
      $("btnSpecInstant").onclick = () => runInstantFinish();
      $("btnSpecCore").onclick = () => openAiConfigModal();
      return;
    }

    // 3. Move Draft Active Strip!
    if (st.moveDraft) {
      dock.classList.add("dock-strip-mode");
      const d = st.moveDraft;
      const curGrp = d.groups[d.selectedGroupId];
      const budget = ENG.getMoveTokenBudget(curGrp);
      const rem = H.roundHalf(budget - curGrp.spent);
      const grpButtons = Object.values(d.groups)
        .map((g, i) => {
          const isSel = g.id === d.selectedGroupId;
          const gRem = H.fmtMP(H.roundHalf(ENG.getMoveTokenBudget(g) - g.spent));
          let label = "";
          if (g.kind === "unit") {
            const u = ENG.getUnit(g.unitId);
            label = `🚩 明牌【${u ? u.name : d.declaredName}】`;
          } else {
            const reals = g.memberIds
              .map((cid) => ENG.getCounter(cid))
              .filter((c) => c && c.isReal)
              .map((c) => ENG.getUnit(c.realUnitId))
              .filter(Boolean);
            const blanksCnt = g.memberIds.length - reals.length;
            const peekParts = [];
            if (reals.length) peekParts.push(`真·${reals.map((r) => r.name.slice(0, 2)).join("/")}`);
            if (blanksCnt > 0) peekParts.push(`${blanksCnt}空`);
            label =
              g.memberIds.length >= 2
                ? `📦 堆疊${g.memberIds.length}枚［${peekParts.join("＋")}］`
                : `❓ 單枚${i + 1}［${peekParts.join("＋")}］`;
          }
          return `<button class="${isSel ? "btn-brass" : "btn-outline"} btn-tok-pick" data-tid="${g.id}" style="padding:5px 9px;font-size:12px;">${label} @${g.curHex}（餘${gRem}）</button>`;
        })
        .join("");

      const modeHint =
        d.activationKind === "revealed_unit"
          ? `🚩 單獨行軍【${d.declaredName}（移${d.declaredMP}）】餘 ${H.fmtMP(rem)} 點`
          : `🥾 宣告【${d.declaredName}（移${d.declaredMP}）】｜同格堆疊同走・異格分走（餘 ${H.fmtMP(rem)} 點）`;

      dock.innerHTML = `
        <div class="dock-strip">
          <span style="color:var(--brass-bright);font-weight:800;">${modeHint}</span>
          ${grpButtons}
          <button class="btn-crimson" id="btnCommitMove">✔ 確認完成行軍（移交主動權）</button>
          <button class="btn-outline" id="btnCancelMove">✕ 取消</button>
        </div>
      `;
      dock.querySelectorAll(".btn-tok-pick").forEach((b) => {
        b.onclick = () => {
          const gid = b.getAttribute("data-tid");
          ENG.selectMoveToken(gid);
          const ng = ENG.state.moveDraft.groups[gid];
          if (ng) {
            UI.selectedHexId = ng.curHex;
            focusHex(ng.curHex);
          }
          renderAll();
        };
      });
      $("btnCommitMove").onclick = () => {
        if (st.mode === "online" && NET && NET.isGuest()) {
          const draft = ENG.state && ENG.state.moveDraft;
          if (!draft) return;
          const movePlans = [];
          for (const g of Object.values(draft.groups || {})) {
            if (!g.path || g.path.length <= 1) continue;
            const steps = g.path.slice(1);
            if (g.kind === "unit") {
              movePlans.push({ tokenId: `U:${g.unitId}`, path: steps });
            } else {
              for (const cid of g.memberIds || []) {
                movePlans.push({ tokenId: cid, path: [...steps] });
              }
            }
          }
          if (movePlans.length === 0) {
            showBanner("尚未移動任何已啟動單位！請先點擊相鄰格移動，或按「取消」。", true);
            return;
          }
          const color = draft.color;
          const declId = draft.declaredUnitId;
          ENG.cancelMoveDraft();
          hideBanner();
          NET.sendCommand("executeMovePlan", [color, declId, movePlans]);
          renderAll();
          return;
        }
        const r = ENG.commitMoveDraft();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        else {
          hideBanner();
          TUT.onActionPerformed("move");
        }
        renderAll();
      };
      $("btnCancelMove").onclick = () => {
        ENG.cancelMoveDraft();
        hideBanner();
        renderAll();
      };
      return;
    }

    // 4. Waiting for Opponent (Online PvP) or AI (Solitaire)
    if (!isHumanTurn(st)) {
      dock.classList.add("dock-strip-mode");
      if (st.mode === "online" && NET) {
        const s = NET.getSummary();
        let waitMsg = "";
        if (NET.isHost() && !s.guestConnected) {
          waitMsg = `⏳ 房號 ${s.roomCode}｜等候對手加入房間即可開戰…`;
        } else if (NET.isGuest() && s.status !== "connected") {
          waitMsg = `🔴 與房主連線暫斷（房號 ${s.roomCode}），請點選重新連線`;
        } else if (st.pendingInitiative) {
          waitMsg = `⏳ 等候對手（${st.playerSide === "red" ? "藍方" : "紅方"}）決策主動權…`;
        } else if (st.pendingBlankReturn) {
          waitMsg = `⏳ 等候對手分配歸隊之空白算子…`;
        } else {
          waitMsg = `⏳ 主動權在對手（${st.initiative === "red" ? "🔴 紅方" : "🔵 藍方"}）思考行動中…`;
        }
        dock.innerHTML = `
          <div class="dock-strip">
            <span style="color:var(--brass-bright);font-weight:800;">${waitMsg}</span>
            ${NET.isHost() && !s.guestConnected ? `<button class="btn-crimson" id="btnDockCopyPlay">⚔ 複製對手參戰連結</button>` : ""}
            <button class="btn-brass" id="btnDockOnlineMgr">🌐 房間管理（${s.roomCode}）</button>
          </div>
        `;
        if ($("btnDockCopyPlay")) {
          $("btnDockCopyPlay").onclick = () =>
            copyTextToClipboard(NET.buildInviteUrl("play"), "已複製「對手參戰連結」，傳給對手即可入房對戰！");
        }
        $("btnDockOnlineMgr").onclick = () => openRoomManageModal();
        return;
      }
      dock.innerHTML = `
        <div class="dock-strip">
          <span style="color:var(--brass-bright);font-weight:800;">⏳ 等待${st.initiative === "red" ? "紅方" : "藍方"}電腦總參謀執行行動…</span>
        </div>
      `;
      return;
    }

    // 5. STANDARD 8-ACTION COMMAND DOCK!
    const side = st.initiative;
    let selU = ENG.getUnit(UI.selectedUnitId);
    if (!selU || selU.side !== side || selU.eliminated || selU.completed) {
      selU = st.units.find((u) => u.side === side && !u.eliminated && !u.completed) || null;
      if (selU) UI.selectedUnitId = selU.id;
    }

    const canHideAny = st.units.some((u) => ENG.canHideOrReplenish(u.id));
    const flipOwnOptions = ENG.getLegalFlipOwnCounterOptions(side);
    const groundReconTargets = ENG.getLegalGroundReconTargets(side);
    const engagePairs = ENG.getLegalEngagePairs(side);
    const airReconTargets = side === "kmt" ? ENG.getLegalAirReconTargets() : [];
    const airStrikeTargets = side === "kmt" ? ENG.getLegalAirStrikeTargets() : [];
    const scoutRem = st.scoutCap - st.scouts[side].length;
    const canScout = ENG.getLegalScoutDeployHexes(side).length > 0;
    const infilTargets = ENG.getLegalInfiltrateTargets(side);
    const ambushTargets = ENG.getLegalGuerrillaAmbushTargets(side);
    const objActions = ENG.getLegalObjectiveActions(side);

    const actions = [
      {
        id: "hide",
        name: "1. 隱匿佈霧",
        sub: canHideAny ? "蓋牌／投本隊儲備（保權）" : "皆已隱匿且無儲備",
        enabled: canHideAny,
        fn: () => {
          UI.actionMode = null;
          if (selU && ENG.canHideOrReplenish(selU.id)) {
            const r = dispatchPlayerCmd("actionHideAndFog", [selU.id]);
            if (r.ok) TUT.onActionPerformed("hide");
            renderAll();
          } else {
            openHidePickerModal(side);
          }
        },
      },
      {
        id: "move",
        name: "2. 行軍移動",
        sub: "選編隊➔選單位（交權）",
        enabled: true,
        fn: () => {
          UI.actionMode = null;
          openDeclareMoveModal(side);
        },
      },
      {
        id: "reorg",
        name: "3. 整編／會合",
        sub: "分合／浮橋碉堡／擴紅／增援",
        enabled: Boolean(selU),
        fn: () => {
          UI.actionMode = null;
          openReorgModal(side);
        },
      },
      {
        id: "recon",
        name: "4. 偵查掃雷",
        sub: groundReconTargets.length ? `可查 ${groundReconTargets.length} 枚敵問號` : "須同格或具情報",
        enabled: groundReconTargets.length > 0,
        fn: () => {
          UI.actionMode = UI.actionMode === "recon" ? null : "recon";
          if (UI.actionMode) {
            showBanner("請點擊地圖紅框處之敵方問號發動【4. 偵查掃雷】（目標 ≥ 9）！", false, 0);
            if (isMobile()) setMobileTab("map");
          } else hideBanner();
          renderAll();
        },
      },
      {
        id: "engage",
        name: "5. 圍殲交戰",
        sub: engagePairs.length ? `可開戰 ${engagePairs.length} 組` : "限雙方真身同格",
        enabled: engagePairs.length > 0,
        fn: () => {
          UI.actionMode = null;
          if (engagePairs.length === 1) {
            dispatchPlayerCmd("actionEngage", [engagePairs[0].attacker.id, engagePairs[0].defender.id]);
            renderAll();
          } else {
            openEngagePickerModal(engagePairs);
          }
        },
      },
      {
        id: "air",
        name: "6. 空偵／空襲",
        sub: side === "kmt" ? `空偵${airReconTargets.length}／空襲${airStrikeTargets.length}` : "國軍機場專屬",
        enabled: side === "kmt" && (airReconTargets.length > 0 || airStrikeTargets.length > 0),
        fn: () => openAirModal(airReconTargets, airStrikeTargets),
      },
      {
        id: "scout",
        name: "7. 偵察兵／滲透",
        sub:
          infilTargets.length || ambushTargets.length
            ? `斥候${scoutRem}/${st.scoutCap}・滲透${infilTargets.length}・伏擊${ambushTargets.length}`
            : `預備斥候 ${scoutRem}/${st.scoutCap}`,
        enabled: canScout || infilTargets.length > 0 || ambushTargets.length > 0,
        fn: () => openScoutOrInfiltrateModal(side, scoutRem, canScout, infilTargets, ambushTargets),
      },
      {
        id: "objective",
        name: "8. 亮牌宣告",
        sub: objActions.length ? `可宣告 ${objActions.length} 項勝利目標` : "抵要點／突圍格可用",
        enabled: objActions.length > 0,
        fn: () => openObjectiveModal(objActions),
      },
      {
        id: "flip_own",
        name: "9. 主動翻牌",
        sub: flipOwnOptions.length ? `可翻 ${flipOwnOptions.length} 枚算子（保權）` : "場上無己方未翻問號",
        enabled: flipOwnOptions.length > 0,
        fn: () => openFlipOwnCounterModal(side, flipOwnOptions),
      },
    ];

    for (const a of actions) {
      const btn = document.createElement("button");
      btn.className = `act-btn${UI.actionMode === a.id ? " active-mode" : ""}`;
      btn.disabled = !a.enabled;
      btn.innerHTML = `<span class="act-name">${a.name}</span><span class="act-sub">${a.sub}</span>`;
      btn.onclick = a.fn;
      dock.appendChild(btn);
    }
  }

  // ==================== ACTION SUB-MODALS ====================

  function openHidePickerModal(side) {
    const elig = ENG.state.units.filter((u) => ENG.canHideOrReplenish(u.id));
    openModal(`
      <div class="modal-hdr"><h2>🌫 選擇執行【1. 隱匿佈霧】之縱隊</h2><button class="btn-outline" id="mClose">關閉</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;">
        <p style="margin-top:0;">選中縱隊若已暴露將翻回問號面，並<strong>僅能將存在自己縱隊儲備欄內的空白問號</strong>補充到同格（絕不從地圖上或友軍儲備抽拿），執行後<strong>保留主動權</strong>！若本隊儲備為 0，可先執行【9. 主動翻牌】公開掀開空白收回儲備再蓋霧。</p>
        ${elig
          .map((u) => {
            const ownRes = u.blankReserve || 0;
            const cap = ENG.getUnitBlankCap(u);
            return `<button class="btn-brass btn-do-hide" data-uid="${u.id}" style="padding:11px;text-align:left;"><b>${u.name}</b>（${
              COUNTER_STYLES[u.color].label
            }｜${H.hexLabel(u.hex)}）➔ ${u.revealed ? "翻回問號面＋" : ""}投入本隊儲備 <b>${ownRes}/${cap}</b> 枚空白</button>`;
          })
          .join("")}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-do-hide").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionHideAndFog", [b.getAttribute("data-uid")]);
        closeModal();
        if (r.ok) TUT.onActionPerformed("hide");
        renderAll();
      };
    });
  }

  function openFlipOwnCounterModal(side, flipOptions) {
    const st = ENG.state;
    const oppSide = side === "red" ? "kmt" : "red";
    const realOpts = flipOptions.filter((o) => o.isReal && o.realUnit);
    const blankOpts = flipOptions.filter((o) => !o.isReal);

    const realRows = realOpts
      .map((opt) => {
        const c = opt.counter;
        const u = opt.realUnit;
        const oppRevHere = st.units.find(
          (e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === c.hex
        );
        const allyRevHere = st.units.find(
          (a) => a.side === side && a.id !== u.id && a.revealed && !a.eliminated && !a.completed && a.hex === c.hex
        );
        const clearedAir =
          side === "red" &&
          (DATA.meta.airbases || []).includes(c.hex) &&
          (!ENG.getAirbaseGarrison(c.hex) || ENG.getAirbaseGarrison(c.hex).cubes <= 0);
        const hints = [];
        if (oppRevHere) hints.push(`⚔ 同格有已暴露敵軍【${oppRevHere.name}】，翻開後可緊接發動【5. 圍殲交戰】`);
        if (clearedAir) hints.push(`🚩 此機場守軍已清，翻開留駐可立即癱瘓機場`);
        if (allyRevHere) hints.push(`★ 同格有明牌友軍【${allyRevHere.name}】，可於野戰第 2 輪馳援`);
        return `
          <div class="hex-card" style="border-color:rgba(244,210,139,0.55);">
            <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">
              📍 ${H.hexLabel(c.hex)}｜【${COUNTER_STYLES[c.color].label}・真實縱隊】<b>${u.name}</b>（${u.cubes} 塊・移動力 ${ENG.getUnitMP(u)}）
            </div>
            ${hints.length ? `<div style="font-size:12px;color:#ffd884;margin-bottom:6px;">${hints.join("｜")}</div>` : ""}
            <button class="btn-brass btn-do-flip-real" data-cid="${c.id}" style="padding:9px 14px;">🃏 主動翻開真身留駐 ${H.hexLabel(c.hex)}（保留主動權）</button>
          </div>
        `;
      })
      .join("");

    const blankRows = blankOpts
      .map((opt) => {
        const c = opt.counter;
        const hasRealFriendHere = st.units.some(
          (u) => u.side === side && !u.eliminated && !u.completed && u.hex === c.hex
        );
        const warn = hasRealFriendHere
          ? `<span style="color:#ffb4a2;font-size:12px;"> ⚠ 提醒：此格亦有己方真實縱隊，掀走空白將削弱該格護盾！</span>`
          : "";
        return `
          <div class="hex-card">
            <div style="font-weight:800;color:#cfe5ff;margin-bottom:6px;">
              📍 ${H.hexLabel(c.hex)}｜【${COUNTER_STYLES[c.color].label}・空白疑兵】${warn}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${
                opt.receivers.length > 0
                  ? opt.receivers
                      .map((u) => {
                        const res = u.blankReserve || 0;
                        const cap = ENG.getUnitBlankCap(u);
                        return `<button class="btn-outline btn-do-flip-blank" data-cid="${c.id}" data-uid="${u.id}">示牌收回 ➔ 歸入【<b>${u.name}</b>】儲備（${res}➔${res + 1}/${cap}${u.revealed ? "・目前暴露" : ""}）</button>`;
                      })
                      .join("")
                  : `<button class="btn-outline btn-do-flip-blank" data-cid="${c.id}" data-uid="">示牌撤除此枚額外疑兵（各隊儲備已滿）</button>`
              }
            </div>
          </div>
        `;
      })
      .join("");

    openModal(`
      <div class="modal-hdr"><h2>🃏 9. 主動翻牌（掀開己方算子・保留主動權）</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;">主動挑選地圖上任一枚己方問號公開翻面：<strong>若是真實縱隊</strong>即明牌留駐原格；<strong>若是空白疑兵</strong>則向對手公開確認為空白（防作弊）後，放入任一支尚有空位之同色存活編隊儲備內。本行動為獨立行動、<strong>不觸發任何主動權移交／奪權／爭權（保留主動權）</strong>！</p>
        ${realRows ? `<h3 style="color:var(--brass-bright);margin:4px 0 0;">🚩 己方真實縱隊問號（翻開後明牌留駐原格）</h3>${realRows}` : ""}
        ${blankRows ? `<h3 style="color:#9fd0ff;margin:6px 0 0;">📥 己方空白疑兵問號（公開示牌為空白後歸隊儲備）</h3>${blankRows}` : ""}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-do-flip-real").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionFlipOwnCounter", [b.getAttribute("data-cid")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        else if (!r.pendingRemote && r.unit) showBanner(`🃏 【${r.unit.name}】已於 ${H.hexLabel(r.hex)} 主動翻開真身留駐原格（保留主動權）！`);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-do-flip-blank").forEach((b) => {
      b.onclick = () => {
        const uid = b.getAttribute("data-uid") || null;
        const r = dispatchPlayerCmd("actionFlipOwnCounter", [b.getAttribute("data-cid"), uid]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        else if (!r.pendingRemote && r.targetUnit) showBanner(`📥 已公開展示為空白並歸入【${r.targetUnit.name}】本隊儲備（${r.reserveNow}/${r.cap}），保留主動權！`);
        else if (!r.pendingRemote) showBanner(`📥 已公開展示並撤除該枚額外空白疑兵（保留主動權）！`);
        renderAll();
      };
    });
  }

  function openDeclareMoveModal(side) {
    const formations = ENG.getMovableFormations(side);
    const myColors = [...new Set(formations.map((f) => f.unit.color))];
    const rows = myColors
      .map((col) => {
        const colForms = formations.filter((f) => f.unit.color === col);
        const hiddenForms = colForms.filter((f) => f.faceKind === "hidden");
        const revForms = colForms.filter((f) => f.faceKind === "revealed");
        const cnts = ENG.getColorActiveCounters(col).length;
        return `
          <div class="hex-card">
            <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">${COUNTER_STYLES[col].label}（場上問號 ${cnts} 枚・已翻開明牌真身 ${revForms.length} 支）</div>
            ${
              hiddenForms.length > 0 && cnts > 0
                ? `<div style="font-size:12px;color:#b6e3ff;margin-bottom:4px;">❓ 宣告尚未暴露之問號編隊（下一步自由勾選同色問號，不可帶真身）：</div>
                   <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                     ${hiddenForms
                       .map(
                         (f) =>
                           `<button class="btn-brass btn-pick-hidden-form" data-col="${col}" data-uid="${f.unit.id}">宣告「<b>${f.unit.name}</b>」（移動力 ${f.mp}）➔ 選擇欲啟動問號</button>`
                       )
                       .join("")}
                   </div>`
                : ""
            }
            ${
              revForms.length > 0
                ? `<div style="font-size:12px;color:#ffd884;margin-bottom:4px;">🚩 宣告已翻開之明牌真身（非問號面朝上，僅單獨移動本隊，不可與問號一起啟動）：</div>
                   <div style="display:flex;flex-wrap:wrap;gap:8px;">
                     ${revForms
                       .map(
                         (f) =>
                           `<button class="btn-outline btn-start-revealed-move" data-col="${col}" data-uid="${f.unit.id}">單獨啟動明牌「<b>${f.unit.name}</b> @${f.unit.hex}」（移動力 ${f.mp}）</button>`
                       )
                       .join("")}
                   </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    openModal(`
      <div class="modal-hdr"><h2>🥾 2. 行軍移動｜步驟 1/2：宣告本次移動的編隊</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body">
        <p style="margin-top:0;">請先選擇本次宣告移動的編隊：<br/>
        • 宣告<strong>問號面編隊</strong> ➔ 下一步可自由勾選場上任意數量的同色問號（不論真假、同格不必全選），但<strong>不可混帶已翻開的真身</strong>；<br/>
        • 宣告<strong>已翻開真身（非問號面）</strong> ➔ 僅單獨啟動該支真身，<strong>不可與問號算子一起移動</strong>；<br/>
        • 同格同時啟動的問號會綁成<strong>堆疊一起移動</strong>，不同格則分別移動，走完立即<strong>移交主動權</strong>。</p>
        ${rows}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-pick-hidden-form").forEach((b) => {
      b.onclick = () => {
        const col = b.getAttribute("data-col");
        const uid = b.getAttribute("data-uid");
        openActivateMoveCountersModal(side, col, uid);
      };
    });
    document.querySelectorAll(".btn-start-revealed-move").forEach((b) => {
      b.onclick = () => {
        const col = b.getAttribute("data-col");
        const uid = b.getAttribute("data-uid");
        closeModal();
        const r = ENG.beginMoveDraft(col, uid);
        if (r.ok) {
          const grp = r.draft.groups[r.draft.selectedGroupId];
          if (grp) {
            UI.selectedHexId = grp.curHex;
            focusHex(grp.curHex);
          }
          showBanner("請點擊綠色亮框相鄰格移動此已翻開真身；完成後按「確認完成行軍」！", false, 0);
          if (isMobile()) setMobileTab("map");
        } else if (r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
  }

  function openActivateMoveCountersModal(side, color, declaredUnitId) {
    const decl = ENG.getUnit(declaredUnitId);
    if (!decl) return;
    const declMP = ENG.getUnitMP(decl);
    const colCounters = ENG.state.counters.filter((c) => c.side === side && c.color === color);
    if (colCounters.length === 0) {
      closeModal();
      showBanner("場上目前沒有可啟動的同色問號算子！", true);
      return;
    }

    // Group by hex
    const byHex = new Map();
    for (const c of colCounters) {
      if (!byHex.has(c.hex)) byHex.set(c.hex, []);
      byHex.get(c.hex).push(c);
    }

    // Selected set (start empty so player consciously picks; provide one-tap 全選全部 & per-hex 全選本格!)
    const selectedIds = new Set();

    const renderPicker = () => {
      const hexGroupsSelected = new Set();
      for (const cid of selectedIds) {
        const c = colCounters.find((x) => x.id === cid);
        if (c) hexGroupsSelected.add(c.hex);
      }

      const hexCardsHtml = [...byHex.entries()]
        .map(([hx, list]) => {
          const pickedInHex = list.filter((c) => selectedIds.has(c.id)).length;
          const stackNote =
            pickedInHex >= 2
              ? `<span style="color:#ffd884;font-weight:800;">📦 已選 ${pickedInHex} 枚 ➔ 將綁成同格堆疊一起移動</span>`
              : pickedInHex === 1
              ? `<span style="color:#9ee39e;font-weight:700;">✔ 已選 1 枚（同格其餘 ${list.length - 1} 枚留原地不動）</span>`
              : `<span style="color:var(--muted);">尚未勾選（留原地）</span>`;

          const itemBtns = list
            .map((c, idx) => {
              const isOn = selectedIds.has(c.id);
              const ru = c.isReal ? ENG.getUnit(c.realUnitId) : null;
              const truthLbl = ru ? `🚩 真實・${ru.name}（${ru.cubes}塊）` : `❓ 空白疑兵 #${idx + 1}`;
              return `<button class="${isOn ? "btn-brass" : "btn-outline"} btn-toggle-cnt" data-cid="${c.id}" style="padding:8px 11px;font-size:13px;text-align:left;${
                isOn ? "box-shadow:0 0 0 2px #ffe082;" : ""
              }">${isOn ? "☑ " : "☐ "}${truthLbl}${c.intel ? " 🏷情報" : ""}</button>`;
            })
            .join("");

          return `
            <div class="hex-card" style="border-color:${pickedInHex > 0 ? "var(--brass)" : "var(--border)"};">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                <div><b>📍 ${H.hexLabel(hx)}</b>（同格共 ${list.length} 枚）<div style="font-size:12px;">${stackNote}</div></div>
                <div style="display:flex;gap:6px;">
                  <button class="btn-mini btn-hex-all" data-hx="${hx}">全選本格</button>
                  <button class="btn-mini btn-hex-clear" data-hx="${hx}">取消本格</button>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">${itemBtns}</div>
            </div>
          `;
        })
        .join("");

      openModal(`
        <div class="modal-hdr"><h2>🥾 2. 行軍移動｜步驟 2/2：勾選欲啟動之單位</h2><button class="btn-outline" id="mClose">取消</button></div>
        <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;">
          <div style="background:rgba(244,210,139,0.12);border:1px solid var(--brass);border-radius:8px;padding:8px 10px;font-size:13px;">
            已宣告編隊：<b>【${decl.name}】</b>（移動力 <b>${declMP}</b>・${COUNTER_STYLES[color].label}問號面）<br/>
            <span style="color:var(--muted);">同格不必全選（可只拉出部分算子拆堆）；同格內一起勾選的多枚問號將強制綁成堆疊同步移動，不同格則分別獨立移動。</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-outline" id="btnPickAllCounters">☑ 全選全部同色問號（${colCounters.length} 枚）</button>
            <button class="btn-outline" id="btnClearAllCounters">☐ 全部取消</button>
            <button class="btn-outline" id="btnBackDeclare">⬅ 返回重選編隊</button>
          </div>
          ${hexCardsHtml}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <button class="btn-crimson" id="btnConfirmActivate" style="flex:1;padding:11px;font-size:14.5px;" ${selectedIds.size === 0 ? "disabled" : ""}>
              ▶ 確認啟動所選（共 ${selectedIds.size} 枚問號 ➔ 組成 ${hexGroupsSelected.size} 組堆疊／單位），開始走格
            </button>
          </div>
        </div>
      `);

      $("mClose").onclick = closeModal;
      $("btnBackDeclare").onclick = () => openDeclareMoveModal(side);
      $("btnPickAllCounters").onclick = () => {
        for (const c of colCounters) selectedIds.add(c.id);
        renderPicker();
      };
      $("btnClearAllCounters").onclick = () => {
        selectedIds.clear();
        renderPicker();
      };
      document.querySelectorAll(".btn-hex-all").forEach((b) => {
        b.onclick = () => {
          for (const c of byHex.get(b.getAttribute("data-hx")) || []) selectedIds.add(c.id);
          renderPicker();
        };
      });
      document.querySelectorAll(".btn-hex-clear").forEach((b) => {
        b.onclick = () => {
          for (const c of byHex.get(b.getAttribute("data-hx")) || []) selectedIds.delete(c.id);
          renderPicker();
        };
      });
      document.querySelectorAll(".btn-toggle-cnt").forEach((b) => {
        b.onclick = () => {
          const cid = b.getAttribute("data-cid");
          if (selectedIds.has(cid)) selectedIds.delete(cid);
          else selectedIds.add(cid);
          renderPicker();
        };
      });
      $("btnConfirmActivate").onclick = () => {
        if (selectedIds.size === 0) return;
        const r = ENG.beginMoveDraft(color, declaredUnitId, [...selectedIds]);
        closeModal();
        if (r.ok) {
          const firstGrp = r.draft.groups[r.draft.selectedGroupId];
          if (firstGrp) {
            UI.selectedHexId = firstGrp.curHex;
            focusHex(firstGrp.curHex);
          }
          showBanner("請點擊綠色亮框相鄰格移動當前堆疊／單位（同格啟動者會自動整疊同走），切換下方鈕可分別走異格單位，完成後按「確認完成行軍」！", false, 0);
          if (isMobile()) setMobileTab("map");
        } else if (r.msg) showBanner(r.msg, true);
        renderAll();
      };
    };

    renderPicker();
  }

  function openReorgModal(side) {
    const myUnits = ENG.state.units.filter((u) => u.side === side && !u.eliminated && !u.completed);
    const splittable = myUnits.filter((u) => ENG.canSplitUnit(u.id).ok);
    const mergePairs = [];
    for (let i = 0; i < myUnits.length; i++) {
      for (let j = i + 1; j < myUnits.length; j++) {
        if (myUnits[i].color === myUnits[j].color && myUnits[i].hex === myUnits[j].hex) {
          mergePairs.push([myUnits[i], myUnits[j]]);
        }
      }
    }
    const zhaxiU = side === "red" && !ENG.state.zhaxiDone ? myUnits.find((u) => u.hex === "1206") : null;
    const boatCandidates = [];
    if (side === "red") {
      for (const u of myUnits) {
        const h = HEXES[u.hex];
        for (const nb of (h && h.nb) || []) {
          const ek = H.edgeKey(u.hex, nb);
          if (
            DATA.ferries[ek] &&
            DATA.ferries[ek].breakout &&
            !ENG.state.markers.boats.has(ek) &&
            !ENG.state.markers.burnedFerries.has(ek)
          ) {
            boatCandidates.push({ u, ek, name: DATA.ferries[ek].name });
          }
        }
      }
    }

    const pontoonBuildList = [];
    const pontoonBurnList = [];
    const destroyBridgeList = [];
    const repairBridgeList = [];
    const pillboxUnits = [];
    const recruitUnits = [];
    const burnBoatList = [];
    for (const u of myUnits) {
      if (side === "red" && ENG.state.markers.pontoonBridges.size < 3) {
        for (const adj of ENG.getAdjacentUnbridgedEdges(u.hex)) pontoonBuildList.push({ u, ...adj });
      }
      for (const adjP of ENG.getAdjacentPontoons(u.hex)) pontoonBurnList.push({ u, ...adjP });
      for (const adjB of ENG.getAdjacentIntactBridges(u.hex)) {
        if (ENG.canDestroyBridge(u.id, adjB.ek).ok) destroyBridgeList.push({ u, ...adjB });
      }
      for (const adjBrk of ENG.getAdjacentBrokenBridges(u.hex)) {
        const chkR = ENG.canRepairBridge(u.id, adjBrk.ek);
        if (chkR.ok) repairBridgeList.push({ u, ...adjBrk, target: chkR.target });
      }
      if (side === "kmt" && ENG.canBuildPillbox(u.id).ok) pillboxUnits.push(u);
      if (ENG.canRecruitAtTown(u.id).ok) recruitUnits.push(u);
      if (side === "kmt" && ENG.state.scenario.structured.canKmtBurnBoats) {
        const h = HEXES[u.hex];
        for (const nb of (h && h.nb) || []) {
          const ek = H.edgeKey(u.hex, nb);
          if (DATA.ferries[ek] && DATA.ferries[ek].breakout && ENG.state.markers.boats.has(ek)) {
            burnBoatList.push({ u, ek, name: DATA.ferries[ek].name });
          }
        }
      }
    }
    const myReinfs = (ENG.state.reinforcements || [])
      .map((r, idx) => ({ ...r, idx }))
      .filter((r) => r.side === side);
    const canBurnBaggage09 = side === "red" && ENG.state.scenario.structured.canBurnBaggage && !ENG.state.burnBaggageDone;

    openModal(`
      <div class="modal-hdr"><h2>✂ 3. 整編／會合（含斷橋搶修、浮橋、碉堡、擴紅、增援）</h2><button class="btn-outline" id="mClose">關閉</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;color:var(--muted);">拆分或合併縱隊、破壞／搶修橋渡、築碉、架橋、擴紅整補與奪取渡船，均須主動翻開該真實縱隊。</p>
        ${
          zhaxiU
            ? `<button class="btn-crimson" id="btnReorgZhaxi">🚩 【扎西整編】令 ${zhaxiU.name} 於 1206 卸除輜重（＋2分）</button>`
            : ""
        }
        ${
          canBurnBaggage09
            ? `<button class="btn-crimson" id="btnBurnBaggage09">🔥 【火燒輜重輕裝（−2分）】立刻卸除輜重恢復高速移動（保留主動權）</button>`
            : ""
        }
        ${boatCandidates
          .map((bc) => {
            const hasChen = bc.u.leaders && bc.u.leaders.includes("陳賡") && ENG.canUseLeaderSkill("red", "陳賡");
            return `<div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn-brass btn-do-boat" data-uid="${bc.u.id}" data-ek="${bc.ek}" style="flex:1;">⛵ 【奪取渡船（兩骰≥6）】令 ${bc.u.name} 奇襲 ★${bc.name}</button>
              ${hasChen ? `<button class="btn-crimson btn-chen-boat" data-ek="${bc.ek}" style="flex:1;">★ 陳賡【奇襲奪船】自動成功清民團且保權！</button>` : ""}
            </div>`;
          })
          .join("")}
        ${burnBoatList
          .map(
            (bb) =>
              `<button class="btn-blue btn-kmt-burn-boat" data-uid="${bb.u.id}" data-ek="${bb.ek}">🔥 【焚船斷渡】令 ${bb.u.name} 焚毀 ★${bb.name} 渡船（保留主動權）</button>`
          )
          .join("")}
        ${
          myReinfs.length > 0
            ? `<div class="hex-card">
                <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">📯 調用劇本增援（部隊檢定兩骰 ≥ 7 成功保權；≤ 6 未果交權）</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${myReinfs
                    .map(
                      (r) =>
                        `<button class="btn-brass btn-do-reinf" data-idx="${r.idx}">＋調用【${r.name}】${r.cubes ? `${r.cubes}塊 @${r.hex}` : ""}（−${
                          r.vpCost || 0
                        }分）</button>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
        ${
          destroyBridgeList.length > 0 || repairBridgeList.length > 0
            ? `<div class="hex-card" style="border-color:rgba(255,120,90,0.55);">
                <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">🔥 破壞橋渡與工兵搶修（全圖斷橋斷渡標記 ${ENG.state.markers.burnedFerries.size}/4）</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${destroyBridgeList
                    .map(
                      (db) =>
                        `<button class="btn-crimson btn-destroy-bridge" data-uid="${db.u.id}" data-ek="${db.ek}">🔥 【破壞橋渡】${db.u.name} 拆焚「${db.ferry.name}」（封斷通行・奪權）</button>`
                    )
                    .join("")}
                  ${repairBridgeList
                    .map(
                      (rb) =>
                        `<button class="btn-brass btn-repair-bridge" data-uid="${rb.u.id}" data-ek="${rb.ek}">🔧 【工兵搶修】${rb.u.name} 搶通「${rb.ferry.name}」（兩骰≥${rb.target}，成奪權／敗交權）</button>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
        ${
          pontoonBuildList.length > 0 || pontoonBurnList.length > 0 || pillboxUnits.length > 0 || recruitUnits.length > 0
            ? `<div class="hex-card">
                <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">🏗 野戰工事與城鎮整補（工兵浮橋 ${ENG.state.markers.pontoonBridges.size}/3・國軍碉堡 ${ENG.state.markers.pillboxes.size}/6）</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${pontoonBuildList
                    .map(
                      (pb) =>
                        `<button class="btn-crimson btn-build-pontoon" data-uid="${pb.u.id}" data-ek="${pb.ek}">🌉 【架浮橋】${pb.u.name} 於 ${pb.fromHex}↔${pb.toHex}（免涉水骰・奪權）</button>`
                    )
                    .join("")}
                  ${pontoonBurnList
                    .map(
                      (pb) =>
                        `<button class="btn-outline btn-burn-pontoon" data-uid="${pb.u.id}" data-ek="${pb.ek}">🔥 【拆浮橋】${pb.u.name} 拆毀 ${pb.ek}（保權）</button>`
                    )
                    .join("")}
                  ${pillboxUnits
                    .map(
                      (u) =>
                        `<button class="btn-blue btn-build-pillbox" data-uid="${u.id}">🏰 【築碉堡】${u.name} 於 ${H.hexLabel(u.hex)}（野戰守方 −1・奪權）</button>`
                    )
                    .join("")}
                  ${recruitUnits
                    .map(
                      (u) =>
                        `<button class="btn-brass btn-town-recruit" data-uid="${u.id}">🚩 【${
                          side === "red" ? "打土豪擴紅" : "保安團整補"
                        }】${u.name} 於 ${H.hexLabel(u.hex)} 補 ＋1 塊（每鎮限 1 次・奪權）</button>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
        <div class="hex-card">
          <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">拆分縱隊（受固定縱隊編制上限約束；拆出 1 塊即可大幅擴增問號，分兵後雙隊暴露並進入【爭奪主動權】！）</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${
              splittable
                .map((u) => {
                  const opts = [1];
                  if (u.cubes >= 4) opts.push(2);
                  const half = Math.floor(u.cubes / 2);
                  if (half >= 3 && !opts.includes(half)) opts.push(half);
                  return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="min-width:130px;font-weight:700;">${u.name}（${u.cubes}塊）</span>
                    ${opts
                      .map((amt) => {
                        const keep = u.cubes - amt;
                        const qBefore = ENG.getUnitQuota(u);
                        const qAfter =
                          ENG.getUnitQuota({ color: u.color, cubes: keep, isSecurityCorps: u.isSecurityCorps }) +
                          ENG.getUnitQuota({ color: u.color, cubes: amt, isSecurityCorps: u.isSecurityCorps });
                        return `<button class="btn-outline btn-do-split" data-uid="${u.id}" data-amt="${amt}">拆 ${amt} 塊（留${keep}｜問號 ${qBefore}➔${qAfter}）</button>`;
                      })
                      .join("")}
                  </div>`;
                })
                .join("") || `<span style="color:var(--muted);">目前無可拆分縱隊（或該色已達固定縱隊編制上限）</span>`
            }
          </div>
        </div>
        <div class="hex-card">
          <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">同格同色合併調撥</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${
              mergePairs
                .map(
                  ([a, b]) =>
                    `<button class="btn-outline btn-do-merge" data-a="${a.id}" data-b="${b.id}">於 ${H.hexLabel(a.hex)} 將 ${a.name}(${a.cubes}塊) 調撥 1 塊給 ${
                      b.name
                    }(${b.cubes}塊)</button>`
                )
                .join("") || `<span style="color:var(--muted);">目前沒有同格同色可合併縱隊</span>`
            }
          </div>
        </div>
      </div>
    `);
    $("mClose").onclick = closeModal;
    if ($("btnReorgZhaxi")) {
      $("btnReorgZhaxi").onclick = () => {
        dispatchPlayerCmd("actionSpecialReorg", [zhaxiU.id, "zhaxi"]);
        closeModal();
        renderAll();
      };
    }
    if ($("btnBurnBaggage09")) {
      $("btnBurnBaggage09").onclick = () => {
        dispatchPlayerCmd("actionBurnBaggageSc09", []);
        closeModal();
        renderAll();
      };
    }
    document.querySelectorAll(".btn-kmt-burn-boat").forEach((b) => {
      b.onclick = () => {
        dispatchPlayerCmd("actionKmtBurnBoatsSc11", [b.getAttribute("data-uid"), b.getAttribute("data-ek")]);
        closeModal();
        renderAll();
      };
    });
    document.querySelectorAll(".btn-do-reinf").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionDeployReinforcement", [Number(b.getAttribute("data-idx"))]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-destroy-bridge").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionDestroyBridge", [b.getAttribute("data-uid"), b.getAttribute("data-ek")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-repair-bridge").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionRepairBridge", [b.getAttribute("data-uid"), b.getAttribute("data-ek")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-build-pontoon").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionBuildPontoon", [b.getAttribute("data-uid"), b.getAttribute("data-ek")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-burn-pontoon").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionBurnPontoon", [b.getAttribute("data-uid"), b.getAttribute("data-ek")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-build-pillbox").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionBuildPillbox", [b.getAttribute("data-uid")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-town-recruit").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionTownRecruit", [b.getAttribute("data-uid")]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-do-boat").forEach((b) => {
      b.onclick = () => {
        dispatchPlayerCmd("actionSpecialReorg", [b.getAttribute("data-uid"), "boats", b.getAttribute("data-ek")]);
        closeModal();
        renderAll();
      };
    });
    document.querySelectorAll(".btn-chen-boat").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionUseLeaderSkill", ["陳賡", { edgeKey: b.getAttribute("data-ek") }]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-do-split").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionSplitUnit", [b.getAttribute("data-uid"), Number(b.getAttribute("data-amt"))]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
    document.querySelectorAll(".btn-do-merge").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionMergeUnits", [b.getAttribute("data-a"), b.getAttribute("data-b"), 1]);
        closeModal();
        if (!r.ok && r.msg) showBanner(r.msg, true);
        renderAll();
      };
    });
  }

  function openPickEnemyCounterModal(hexId, list, tableKind) {
    const side = ENG.state.initiative;
    openModal(`
      <div class="modal-hdr"><h2>🔎 選擇 ${H.hexLabel(hexId)} 欲掃雷之敵方問號</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;">
        ${list
          .map((c, idx) => {
            const mod = ENG.computeReconModifiers(side, c, tableKind);
            return `<button class="btn-brass btn-pick-recon" data-cid="${c.id}" style="padding:11px;text-align:left;">
              第 ${idx + 1} 枚【${COUNTER_STYLES[c.color].label} 問號】${c.intel ? " 🏷情報" : ""}｜修正 ${mod.totalMod >= 0 ? "+" : ""}${mod.totalMod}（${mod.summary}）
            </button>`;
          })
          .join("")}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-pick-recon").forEach((b) => {
      b.onclick = () => {
        const cid = b.getAttribute("data-cid");
        closeModal();
        runReconOnCounter(cid, tableKind);
      };
    });
  }

  function openEngagePickerModal(pairs) {
    openModal(`
      <div class="modal-hdr"><h2>⚔ 5. 選擇圍殲交戰對象（雙方真身同格／強攻機場）</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;">
        ${pairs
          .map(
            (p) =>
              `<button class="btn-crimson btn-pick-eng" data-a="${p.attacker.id}" data-d="${p.defender.id}" style="padding:12px;">
                於 ${H.hexLabel(p.hexId)}：<b>${p.attacker.name}（${p.attacker.cubes}塊${p.willRevealAttacker ? "・將自動亮牌" : ""}）</b> ${
                  p.isAirbaseAssault ? `✈ 強攻 <b>${p.defender.name}（${"🟦".repeat(p.defender.cubes)}・城防 −1）</b>` : `圍殲 <b>${p.defender.name}（${p.defender.cubes}塊）</b>`
                }
              </button>`
          )
          .join("")}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-pick-eng").forEach((b) => {
      b.onclick = () => {
        closeModal();
        dispatchPlayerCmd("actionEngage", [b.getAttribute("data-a"), b.getAttribute("data-d")]);
        renderAll();
      };
    });
  }

  function openAirModal(reconTargets, strikeTargets) {
    openModal(`
      <div class="modal-hdr"><h2>✈ 6. 國軍五城機場｜空偵與空襲</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <button class="btn-blue" id="btnPickAirRecon" ${reconTargets.length ? "" : "disabled"} style="padding:12px;">
          🔎 【空軍高空偵照（表二）】對機場 3 格內非山霧敵問號遠距掃雷（可選 ${reconTargets.length} 枚）
        </button>
        <button class="btn-crimson" id="btnPickAirStrike" ${strikeTargets.length ? "" : "disabled"} style="padding:12px;">
          💣 【空襲轟炸】轟炸機場 3 格內已翻開暴露之紅軍真身（可選 ${strikeTargets.length} 支）
        </button>
      </div>
    `);
    $("mClose").onclick = closeModal;
    $("btnPickAirRecon").onclick = () => {
      closeModal();
      UI.actionMode = "air_recon";
      showBanner("請點擊地圖藍框內之敵方問號執行【空軍高空偵照】！", false, 0);
      if (isMobile()) setMobileTab("map");
      renderAll();
    };
    $("btnPickAirStrike").onclick = () => {
      closeModal();
      UI.actionMode = "air_strike";
      showBanner("請點擊地圖紅框內已暴露之紅軍真身執行【空襲轟炸】！", false, 0);
      if (isMobile()) setMobileTab("map");
      renderAll();
    };
  }

  function openScoutOrInfiltrateModal(side, scoutRem, canScout, infilTargets, ambushTargets = []) {
    openModal(`
      <div class="modal-hdr"><h2>🔭 7. 偵察兵佈哨・滲透偵查・游擊伏擊</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <button class="btn-brass" id="btnDoScout" ${canScout ? "" : "disabled"} style="padding:12px;">
          🔭 【佈設／移防偵察兵】（剩餘預備 ${scoutRem}/${ENG.state.scoutCap} 枚，距己軍 ≤ 2 格；踩中敵問號立刻掛情報！）
        </button>
        <button class="btn-crimson" id="btnDoInfil" ${infilTargets.length ? "" : "disabled"} style="padding:12px;">
          🌲 【滲透偵查（表三）】黑游擊隊／白地方保安團同格偵查（地形馴染＋1、無視山霧！可查 ${infilTargets.length} 枚）
        </button>
        ${
          ambushTargets.length > 0
            ? `<div class="hex-card">
                <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">💥 【黑游擊隊隱密伏擊】（限同格暴露敵真身或已掛情報之敵問號，高山 ＋2・慢敵 ＋2・戰後爭權）</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${ambushTargets
                    .map(
                      (a, idx) =>
                        `<button class="btn-crimson btn-do-ambush" data-idx="${idx}" style="padding:9px;text-align:left;">🌲 於 ${H.hexLabel(a.hex)}：${
                          a.label
                        }</button>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-do-ambush").forEach((b) => {
      b.onclick = () => {
        const a = ambushTargets[Number(b.getAttribute("data-idx"))];
        closeModal();
        if (a) dispatchPlayerCmd("actionGuerrillaAmbush", [a.guerrillaId, a.targetKind, a.targetId]);
        renderAll();
      };
    });
    $("btnDoScout").onclick = () => {
      closeModal();
      UI.actionMode = "scout";
      UI.relocateScoutFrom = null;
      showBanner(
        scoutRem > 0
          ? "請點擊地圖綠框格（距己軍 2 格內）放置【偵察兵】！"
          : "場上偵察兵已滿，請先點選舊偵察兵所在格將其拔起移防！",
        false,
        0
      );
      if (isMobile()) setMobileTab("map");
      renderAll();
    };
    $("btnDoInfil").onclick = () => {
      closeModal();
      UI.actionMode = "infiltrate";
      showBanner("請點擊地圖黃框格敵方問號執行【游擊／保安團滲透偵查】！", false, 0);
      if (isMobile()) setMobileTab("map");
      renderAll();
    };
  }

  function openObjectiveModal(objActions) {
    openModal(`
      <div class="modal-hdr"><h2>🚩 8. 亮牌宣告勝利目標</h2><button class="btn-outline" id="mClose">取消</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;">
        <p style="margin:0;color:var(--muted);">執行以下宣告須主動翻開真實縱隊暴露行蹤：</p>
        ${objActions
          .map(
            (o) =>
              `<button class="btn-crimson btn-do-obj" data-uid="${o.unitId}" data-type="${o.type}" style="padding:12px;text-align:left;">
                <b>${ENG.getUnit(o.unitId).name}</b>：${o.label}
              </button>`
          )
          .join("")}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll(".btn-do-obj").forEach((b) => {
      b.onclick = () => {
        const r = dispatchPlayerCmd("actionDeclareObjective", [b.getAttribute("data-uid"), b.getAttribute("data-type")]);
        closeModal();
        if (r.ok) TUT.onActionPerformed("objective");
        renderAll();
      };
    });
  }

  // ==================== BATTLE & INITIATIVE MODALS ====================

  function syncBlockingModals(st) {
    if (!st || UI.lobbyOpen) return;
    if (UI.onlineModalKind) return;

    // Capture newly finished battle summary so closing fatal fire animation ALWAYS plays inside Battle Modal!
    if (
      st.mode !== "fast" &&
      !st.battle &&
      st.lastBattleSummary &&
      st.lastBattleSummary.seq > UI.battleFinishedSummarySeq
    ) {
      UI.battleFinishedSummarySeq = st.lastBattleSummary.seq;
      UI.battleClosingSummary = st.lastBattleSummary;
    }

    // Active Blank Return Allocation Modal (when enemy swept a human player's blank & 2+ same-color corps have space!)
    if (st.pendingBlankReturn && isHumanTurn(st) && !UI.battleClosingSummary) {
      renderBlankReturnModal(st);
      return;
    }

    // Active Battle Modal (opens automatically in Solitaire, Online PvP, Local Spectator, AND Remote Spectator modes!)
    if (st.battle && st.mode !== "fast" && (isHumanTurn(st) || st.mode === "spectator" || st.mode === "remote_spectator")) {
      renderBattleModal(st, null);
      return;
    }

    // Closing Battle Replay Modal (keeps Battle Board visible to show closing attack animation & final result!)
    if (UI.battleClosingSummary && st.mode !== "fast") {
      renderBattleModal(st, UI.battleClosingSummary);
      return;
    }

    // Active SI / VforI Modal (for human modes, respecting brief unobstructed map FX reveal window!)
    if (st.pendingInitiative && isHumanTurn(st)) {
      if (UI.initModalHoldUntil > performance.now()) return;
      renderInitiativeModal(st);
      return;
    }
  }

  // ==================== FIVE-GENERATION WAR ROOM ADVISOR UI ====================

  function getActiveAdvisorIds() {
    const order = ["base", "tom", "tom2", "psych", "foresight"];
    return order.filter((id) => UI.advisorSelected[id]);
  }

  function invalidateAdvisorCache() {
    UI.advisorCacheKey = "";
    UI.advisorCacheResult = null;
  }

  function syncAdvisorToggleButtons() {
    const btnDesk = $("btnToggleAdvisor");
    if (btnDesk) {
      btnDesk.textContent = UI.advisorEnabled ? "🎖 參謀團：開" : "🎖 參謀團：關";
      btnDesk.className = UI.advisorEnabled ? "btn-brass" : "btn-outline";
    }
    const btnMob = $("btnMobileAdvisor");
    if (btnMob) {
      btnMob.textContent = UI.advisorEnabled ? "🎖參謀開" : "🎖參謀";
    }
  }

  function getHumanAdvisorSide(st) {
    if (!st || st.ended || st.mode === "spectator" || st.mode === "fast" || st.mode === "online" || st.mode === "remote_spectator") {
      return null;
    }
    return st.playerSide || "red";
  }

  function getAdvisorConsultation(st, targetSide) {
    const ids = getActiveAdvisorIds();
    const key = [
      st.scenarioNum,
      st.actionCount,
      st.initiative,
      targetSide,
      st.moveDraft ? "draft" : "no",
      st.pendingBlankReturn ? `br:${st.pendingBlankReturn.color}` : "no",
      st.pendingInitiative ? `pi:${st.pendingInitiative.kind}:${st.pendingInitiative.deciderSide}` : "no",
      st.battle ? `bt:${st.battle.round}:${st.battle.phase}:${st.battle.redEchelons.map((e) => e.cubes).join(",")}` : "no",
      st.failureCount,
      ids.join(","),
    ].join("|");
    if (UI.advisorCacheKey === key && UI.advisorCacheResult) return UI.advisorCacheResult;
    const res = AI.consultAdvisors(ENG, targetSide, ids);
    UI.advisorCacheKey = key;
    UI.advisorCacheResult = res;
    return res;
  }

  function buildAdvisorInnerHtml(result, compact = false) {
    const catalog = AI.getAdvisorCatalog();
    const checksHtml = catalog
      .map((c) => {
        const chk = Boolean(UI.advisorSelected[c.id]);
        return `<label class="adv-chk${chk ? " checked" : ""}" style="border-left:3px solid ${c.color};">
          <input type="checkbox" data-adv-chk="${c.id}" ${chk ? "checked" : ""} />
          <span>${c.shortName}</span>
        </label>`;
      })
      .join("");

    const cons = result.consensus || { level: "none", text: "" };
    const cardsHtml =
      result.opinions && result.opinions.length > 0
        ? result.opinions
            .map((op, idx) => {
              const reasonsHtml =
                op.reasons && op.reasons.length > 0
                  ? `<div class="adv-meta"><b>白箱主因：</b>${op.reasons.join("、")}</div>`
                  : "";
              const foreHtml = op.foresightText
                ? `<div class="adv-meta" style="color:#ffd884;">🔭 ${op.foresightText}</div>`
                : "";
              const predHtml = op.predictionText ? `<div class="adv-pred">🔮 ${op.predictionText}</div>` : "";
              const runnerHtml =
                !compact && op.runnerUpText ? `<div class="adv-meta">次選備案：${op.runnerUpText}</div>` : "";
              const focusBtn = op.targetHex
                ? `<button class="btn-outline" data-adv-focus="${op.targetHex}">📍 聚焦 ${H.hexLabel(op.targetHex)}</button>`
                : "";
              const adoptBtn = op.canAdopt
                ? `<button class="btn-brass" data-adv-adopt="${idx}">▶ 直接採納執行</button>`
                : "";
              return `
                <div class="adv-card" style="border-left-color:${op.color};">
                  <div class="adv-card-top">
                    <div>
                      <span class="adv-name">${op.fullName}</span>
                      <span class="adv-badge">${op.badge}</span>
                    </div>
                    <span class="adv-conf">把握 ${op.confidencePct}%</span>
                  </div>
                  <div class="adv-choice"><b>【${op.actionName}】</b>${op.choiceText}</div>
                  ${foreHtml}
                  ${reasonsHtml}
                  ${predHtml}
                  ${runnerHtml}
                  ${focusBtn || adoptBtn ? `<div class="adv-card-btns">${focusBtn}${adoptBtn}</div>` : ""}
                </div>
              `;
            })
            .join("")
        : "";

    return `
      <div class="adv-checks">
        <span style="font-size:11.5px;color:var(--muted);font-weight:700;">勾選參謀：</span>
        ${checksHtml}
      </div>
      <div class="adv-consensus lvl-${cons.level}">${cons.text}</div>
      ${cardsHtml ? `<div class="adv-cards">${cardsHtml}</div>` : ""}
    `;
  }

  function bindAdvisorEvents(container, result, opts = {}) {
    if (!container) return;
    container.querySelectorAll("[data-adv-chk]").forEach((inp) => {
      inp.onchange = () => {
        const id = inp.getAttribute("data-adv-chk");
        UI.advisorSelected[id] = inp.checked;
        invalidateAdvisorCache();
        if (opts.onRefresh) opts.onRefresh();
        else renderAll();
      };
    });
    container.querySelectorAll("[data-adv-focus]").forEach((btn) => {
      btn.onclick = () => {
        const hx = btn.getAttribute("data-adv-focus");
        if (hx) {
          UI.selectedHexId = hx;
          focusHex(hx);
          renderHexInspector(ENG.state);
          renderBoardSvg(ENG.state);
        }
      };
    });
    container.querySelectorAll("[data-adv-adopt]").forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute("data-adv-adopt"));
        const op = result.opinions && result.opinions[idx];
        if (!op) return;
        invalidateAdvisorCache();
        if (opts.onAdoptBattle && op.phase === "battle" && op.battleAct) {
          opts.onAdoptBattle(op);
          return;
        }
        if (typeof op.exec === "function") {
          if (opts.closeModalFirst) closeModal();
          const r = op.exec();
          if (r && r.ok === false && r.msg) {
            showBanner(r.msg, true);
          } else {
            showBanner(`🎖 已採納【${op.fullName}】方案：${op.actionName}！`);
          }
          renderAll();
        }
      };
    });
  }

  function renderAdvisorHud(st) {
    syncAdvisorToggleButtons();
    const el = $("advisorHud");
    if (!el) return;
    const blockingModalOpen = Boolean(
      st && ((st.pendingBlankReturn && isHumanTurn(st)) || (st.battle && isHumanTurn(st)) || (st.pendingInitiative && isHumanTurn(st)))
    );
    if (!UI.advisorEnabled || !st || st.ended || st.mode === "spectator" || st.mode === "fast" || UI.lobbyOpen || blockingModalOpen) {
      el.classList.add("hidden");
      return;
    }
    const side = getHumanAdvisorSide(st);
    if (!side) {
      el.classList.add("hidden");
      return;
    }
    const result = getAdvisorConsultation(st, side);
    const sideZh = side === "red" ? "🔴 紅方作戰室" : "🔵 藍方作戰室";
    el.classList.remove("hidden");
    el.classList.toggle("adv-collapsed", UI.advisorCollapsed);
    el.innerHTML = `
      <div class="adv-hdr">
        <div class="adv-title">🎖 五代參謀團｜${sideZh}</div>
        <div class="adv-hdr-btns">
          <button class="btn-mini" id="btnAdvRefresh" title="重新彙整參謀意見">🔄 刷新</button>
          <button class="btn-mini" id="btnAdvCollapse">${UI.advisorCollapsed ? "展開獻策" : "收合"}</button>
          <button class="btn-mini" id="btnAdvClose" title="關閉參謀團功能">✕ 關閉</button>
        </div>
      </div>
      <div class="adv-body">
        ${buildAdvisorInnerHtml(result, false)}
        <div style="font-size:11px;color:var(--muted);text-align:right;">🔒 嚴格零作弊：僅依您方目前公開盤面獻策，絕不窺視敵底牌</div>
      </div>
    `;
    $("btnAdvRefresh").onclick = () => {
      invalidateAdvisorCache();
      renderAdvisorHud(ENG.state);
    };
    $("btnAdvCollapse").onclick = () => {
      UI.advisorCollapsed = !UI.advisorCollapsed;
      renderAdvisorHud(ENG.state);
    };
    $("btnAdvClose").onclick = () => {
      UI.advisorEnabled = false;
      renderAdvisorHud(ENG.state);
    };
    bindAdvisorEvents(el, result, { onRefresh: () => renderAdvisorHud(ENG.state) });
  }

  function mountModalAdvisor(st, targetSide, opts = {}) {
    const wrap = $("modalAdvisorWrap");
    if (!wrap) return;
    if (!UI.advisorEnabled) {
      wrap.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span style="font-size:12.5px;color:var(--muted);">🎖 需要五代參謀團分析此處決策嗎？（嚴格零作弊，僅讀我方公開視角）</span>
          <button class="btn-outline" id="btnModalAdvOpen" style="padding:5px 11px;font-size:12.5px;">🎖 開啟五代參謀團</button>
        </div>
      `;
      $("btnModalAdvOpen").onclick = () => {
        UI.advisorEnabled = true;
        syncAdvisorToggleButtons();
        invalidateAdvisorCache();
        mountModalAdvisor(ENG.state, targetSide, opts);
      };
      return;
    }
    const result = getAdvisorConsultation(st, targetSide);
    wrap.innerHTML = `
      <div class="adv-hdr" style="margin-bottom:6px;">
        <div class="adv-title">🎖 五代參謀團即時獻策（${targetSide === "red" ? "紅方視角" : "藍方視角"}）</div>
        <button class="btn-mini" id="btnModalAdvClose">✕ 關閉參謀團</button>
      </div>
      ${buildAdvisorInnerHtml(result, true)}
    `;
    $("btnModalAdvClose").onclick = () => {
      UI.advisorEnabled = false;
      syncAdvisorToggleButtons();
      mountModalAdvisor(ENG.state, targetSide, opts);
    };
    bindAdvisorEvents(wrap, result, {
      closeModalFirst: opts.closeModalFirst,
      onAdoptBattle: opts.onAdoptBattle,
      onRefresh: () => mountModalAdvisor(ENG.state, targetSide, opts),
    });
  }

  function renderBlankReturnModal(st) {
    const p = st.pendingBlankReturn;
    if (!p) return;
    const elig = ENG.getBlankReturnEligibleUnits(p.ownerSide, p.color);
    openModal(`
      <div class="modal-hdr"><h2>📥 選擇撤除之空白問號歸隊縱隊</h2></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;">${p.reason}</p>
        <p style="margin:0;font-size:12.5px;color:var(--muted);">日後某支縱隊執行【1. 隱匿佈霧】時，<strong>僅能動用存在自己縱隊儲備裡的空白問號</strong>，請慎選歸隊對象！</p>
        ${elig
          .map((u) => {
            const res = u.blankReserve || 0;
            const cap = ENG.getUnitBlankCap(u);
            return `<button class="btn-brass btn-pick-blank-ret" data-uid="${u.id}" style="padding:11px;text-align:left;">
              歸入 <b>【${u.name}】</b>（${H.hexLabel(u.hex)}｜${u.revealed ? "⚠ 目前真身暴露" : "迷霧隱匿中"}｜本隊儲備 ${res}➔<b>${res + 1}/${cap}</b>）
            </button>`;
          })
          .join("")}
        <div id="modalAdvisorWrap" class="modal-advisor-wrap"></div>
      </div>
    `);
    document.querySelectorAll(".btn-pick-blank-ret").forEach((b) => {
      b.onclick = () => {
        closeModal();
        dispatchPlayerCmd("resolveBlankReturn", [b.getAttribute("data-uid")]);
        renderAll();
      };
    });
    if (st.mode === "solitaire") {
      mountModalAdvisor(st, p.ownerSide, { closeModalFirst: true });
    } else {
      const w = $("modalAdvisorWrap");
      if (w) w.style.display = "none";
    }
  }

  function renderBattleModal(st, summaryOverride = null) {
    const isFinished = Boolean(summaryOverride);
    const b = summaryOverride || st.battle;
    if (!b) return;

    const redU = isFinished
      ? {
          id: b.redId,
          name: b.redName,
          color: b.redColor || "red",
          cubes: b.redCubes,
          maxCubes: b.redMaxCubes || 10,
          leaders: b.redLeaders || [],
          isGarrison: false,
          evasive: 0,
        }
      : ENG.getCombatant(b.redId);
    const kmtU = isFinished
      ? {
          id: b.kmtId,
          name: b.kmtName,
          color: b.kmtColor || "blue",
          cubes: b.kmtCubes,
          maxCubes: b.kmtMaxCubes || 10,
          leaders: b.kmtLeaders || [],
          isGarrison: Boolean(b.kmtIsGarrison),
          evasive: 0,
        }
      : ENG.getCombatant(b.kmtId);

    const fireAnim = b.lastFireAnim || null;
    const manAnim = !isFinished && b.lastManeuverAnim ? b.lastManeuverAnim : null;
    const isSpec = st.mode === "spectator";
    const isRemoteSpec = st.mode === "remote_spectator";
    const isOnlinePvp = st.mode === "online";
    const myHumanSide = st.playerSide || "red";
    const oppHumanSide = myHumanSide === "red" ? "kmt" : "red";

    // Extract live online readiness status (works identically on Host via onlineChoices & Guest via onlineStatus!)
    const getOnlinePhaseReady = (ph, sideKey) => {
      if (b.onlineChoices && b.onlineChoices[ph]) return Boolean(b.onlineChoices[ph][sideKey]);
      if (b.onlineStatus) {
        const key = ph === "fire" ? "fireReady" : ph === "maneuver" ? "maneuverReady" : "breakawayReady";
        return Boolean(b.onlineStatus[key] && b.onlineStatus[key][sideKey]);
      }
      return false;
    };
    const myOnlineReady = isOnlinePvp && !isFinished ? getOnlinePhaseReady(b.phase, myHumanSide) : false;
    const oppOnlineReady = isOnlinePvp && !isFinished ? getOnlinePhaseReady(b.phase, oppHumanSide) : false;

    const modalKey = [
      isFinished ? "FIN" : "LIVE",
      b.battleId || 0,
      b.round,
      b.phase || "done",
      fireAnim ? fireAnim.seq : 0,
      manAnim ? manAnim.seq : 0,
      b.redEchelons.map((e) => `${e.id}:${e.cubes}:${e.zone}:${e.targetId || ""}`).join(","),
      b.kmtEchelons.map((e) => `${e.id}:${e.cubes}:${e.zone}:${e.targetId || ""}`).join(","),
      isSpec ? (UI.specPlaying ? "sp1" : "sp0") : isRemoteSpec ? "rspec" : isOnlinePvp ? `ol:${myOnlineReady ? 1 : 0}:${oppOnlineReady ? 1 : 0}` : "hum",
      UI.advisorEnabled ? "adv1" : "adv0",
    ].join("|");

    // Guard against duplicate renderAll() wiping an in-flight attack animation!
    if (UI.battleModalKey === modalKey && !$("modalBackdrop").classList.contains("hidden")) {
      return;
    }
    UI.battleModalKey = modalKey;

    const redLd = redU.leaders && redU.leaders[0] ? DATA.leaders[redU.leaders[0]] : null;
    const kmtLd = kmtU.leaders && kmtU.leaders[0] ? DATA.leaders[kmtU.leaders[0]] : null;
    const redTac = isFinished ? b.redTac : ENG.getTacticalVal(redU);
    const kmtTac = isFinished ? b.kmtTac : ENG.getTacticalVal(kmtU);
    const redCritPen = (b.criticalBreakPen && b.criticalBreakPen.red) || 0;
    const kmtCritPen = (b.criticalBreakPen && b.criticalBreakPen.kmt) || 0;

    const canRetargetEnemy = !isFinished && !isSpec && !isRemoteSpec && b.phase === "fire" && !myOnlineReady;
    const enemySideForHuman = myHumanSide === "red" ? "kmt" : "red";
    const myEchsForHuman = myHumanSide === "red" ? b.redEchelons : b.kmtEchelons;
    const focusedEnemyIds = new Set(myEchsForHuman.filter((e) => e.cubes > 0 && e.targetId).map((e) => e.targetId));

    const showRoundFireLost = Boolean(
      fireAnim &&
        fireAnim.round === b.round &&
        (b.phase === "maneuver" || (isFinished && !String(b.reason || "").includes("脫離")))
    );

    const buildEchCardHtml = (e, sideEchelons, sideKey) => {
      const preC =
        showRoundFireLost && fireAnim && fireAnim.preCubes && fireAnim.preCubes[e.id] != null
          ? fireAnim.preCubes[e.id]
          : e.cubes;
      const showCard = e.cubes > 0 || (showRoundFireLost && preC > 0);
      if (!showCard) return "";

      const justKilled = e.cubes <= 0 && showRoundFireLost && preC > 0;
      const lostThisRound = showRoundFireLost ? Math.max(0, preC - e.cubes) : 0;
      const scr = !isFinished && e.cubes > 0 && ENG.isEchelonScreened(e, sideEchelons);
      const ownerU = isFinished ? (sideKey === "red" ? redU : kmtU) : ENG.getCombatant(e.ownerId) || (sideKey === "red" ? redU : kmtU);
      const echPort = e.hasLeader && ownerU ? getUnitPortraitInfo(ownerU) : null;
      const justMoved =
        Boolean(manAnim && manAnim.seq > UI.battleLastPlayedManSeq && manAnim.prevZones && manAnim.prevZones[e.id] !== undefined && manAnim.prevZones[e.id] !== e.zone);
      const isClickableEnemy = canRetargetEnemy && sideKey === enemySideForHuman && e.cubes > 0 && !scr;
      const isFocusedTarget = canRetargetEnemy && sideKey === enemySideForHuman && focusedEnemyIds.has(e.id);

      const cubePips = [];
      for (let i = 0; i < e.cubes; i++) cubePips.push(`<span class="ech-cube c-${e.color}"></span>`);
      for (let i = 0; i < lostThisRound; i++) cubePips.push(`<span class="ech-cube c-lost" title="本輪損耗"></span>`);

      const tags = [];
      if (e.hasLeader) tags.push(`<span class="ech-tag tag-flag">★旗艦</span>`);
      if (scr) tags.push(`<span class="ech-tag tag-screen">🛡前衛遮蔽</span>`);
      if (e.cover > 0)
        tags.push(`<span class="ech-tag"><img src="assets/markers/cover.png?v=4.8" alt="掩護" />掩護 −${e.cover}</span>`);
      if (!isFinished && b.round >= 2 && e.lastTargetId && !justKilled)
        tags.push(`<span class="ech-tag"><img src="assets/markers/target_lock.png?v=4.8" alt="標定" />標定射界</span>`);
      if (e.flankUsed)
        tags.push(`<span class="ech-tag"><img src="assets/markers/grenade_used.png?v=4.8" alt="穿插已用" />穿插已用</span>`);
      if (justKilled) tags.push(`<span class="ech-tag tag-killed">☠ 本輪擊潰</span>`);

      let aimHtml = "";
      if (!isFinished && b.phase === "fire" && e.cubes > 0 && e.targetId) {
        const oppList = sideKey === "red" ? b.kmtEchelons : b.redEchelons;
        const tgtObj = oppList.find((x) => x.id === e.targetId);
        if (tgtObj) aimHtml = `<div class="ech-aim-line">🎯 瞄準 ➔ ${tgtObj.name}</div>`;
      }

      const cls = [
        "ech-card",
        `ech-${e.color}`,
        justKilled ? "ech-just-killed" : "",
        justMoved ? "ech-moved" : "",
        isClickableEnemy ? "ech-clickable" : "",
        isFocusedTarget ? "ech-targeted" : "",
      ]
        .filter(Boolean)
        .join(" ");

      return `
        <div class="${cls}" data-ech-id="${e.id}" data-ech-side="${sideKey}" ${isClickableEnemy ? `data-retarget-ech="${e.id}" title="點擊集中火力射擊此敵方梯隊"` : ""}>
          <div class="ech-top">
            ${echPort && echPort.src ? renderPortraitHtml(echPort, e.color, "pw-ech", "ech-mini-port") : ""}
            <div class="ech-name">${e.name}</div>
          </div>
          <div class="ech-cubes-row">${cubePips.join("")}<span class="ech-cube-num">${justKilled ? `0 / ${preC} 塊` : `${e.cubes} 塊`}</span></div>
          ${tags.length ? `<div class="ech-badges">${tags.join("")}</div>` : ""}
          ${aimHtml}
        </div>
      `;
    };

    const zoneMeta = [
      { idx: 0, title: "遠區（0）", sub: "極遠 3 骰取低 2 ／ 遠距 2 骰", cls: "" },
      { idx: 1, title: "近區（1）", sub: "中堅交火 2 骰（藍遠距＋1失效）", cls: "" },
      { idx: 2, title: "貼近區（2）", sub: "白刃 3 骰取高 2 ／ 手榴彈穿插", cls: " zone-close" },
    ];

    const zonesHtml = zoneMeta
      .map((zm) => {
        const rCards = b.redEchelons
          .filter((e) => e.zone === zm.idx)
          .map((e) => buildEchCardHtml(e, b.redEchelons, "red"))
          .filter(Boolean)
          .join("");
        const kCards = b.kmtEchelons
          .filter((e) => e.zone === zm.idx)
          .map((e) => buildEchCardHtml(e, b.kmtEchelons, "kmt"))
          .filter(Boolean)
          .join("");
        return `
          <div class="b-zone${zm.cls}">
            <div class="b-zone-hdr">
              <div class="b-zone-title">${zm.title}</div>
              <div class="b-zone-sub">${zm.sub}</div>
            </div>
            <div class="b-side-slot slot-red">
              <div class="b-slot-tag tag-red"><span>🔴 紅方陣線</span></div>
              ${rCards || `<div style="color:rgba(255,210,200,0.35);text-align:center;font-size:12px;margin:auto 0;">無梯隊</div>`}
            </div>
            <div class="b-zone-midline">⚔ 交火射界 ⚔</div>
            <div class="b-side-slot slot-kmt">
              <div class="b-slot-tag tag-kmt"><span>🔵 藍方陣線</span></div>
              ${kCards || `<div style="color:rgba(190,220,255,0.35);text-align:center;font-size:12px;margin:auto 0;">無梯隊</div>`}
            </div>
          </div>
        `;
      })
      .join("");

    // Round progress pips
    const roundPipsHtml = Array.from({ length: b.maxRounds || 3 }, (_, idx) => {
      const rn = idx + 1;
      const cls = rn < b.round ? "done" : rn === b.round ? "active" : "";
      return `<span class="battle-round-pip ${cls}">${rn}</span>`;
    }).join("");

    const phaseLabel = isFinished
      ? "🏁 激戰結束・戰果確認"
      : b.phase === "fire"
      ? `🔥 第 ${b.round} 輪・齊射交火`
      : b.phase === "maneuver"
      ? `🧭 第 ${b.round} 輪・機動調位`
      : `💨 第 ${b.round} 輪・脫離檢定`;

    // Controls section (Finished Replay vs Remote Spectator vs Local Spectator vs Online PvP vs Human Solitaire)
    const onlineBannerHtml = isOnlinePvp
      ? myOnlineReady
        ? `<div class="battle-online-banner both-wait">✅ 您方（${myHumanSide === "red" ? "紅軍" : "國軍"}）已提交本階段指令，等候對手確認中…</div>`
        : oppOnlineReady
        ? `<div class="battle-online-banner">⚡ 對手（${oppHumanSide === "red" ? "紅軍" : "國軍"}）已就緒！請立即點選您方本階段指令。</div>`
        : `<div class="battle-online-banner">🌐 跨機同步野戰：雙方各自提交本階段指令後由房主即時同步結算！</div>`
      : "";

    let ctrlHtml = "";
    if (isFinished) {
      ctrlHtml = `
        <div class="battle-result-banner" style="width:100%;">
          🏁 <b>${H.hexLabel(b.hexId)} 圍殲野戰結束（${b.reason}）</b><br/>
          <span style="font-size:13.5px;color:#ffe6a8;">🔴 ${redU.name} 餘 <b>${redU.cubes} 塊</b> ｜ 🔵 ${kmtU.name} 餘 <b>${kmtU.cubes} 塊</b></span>
        </div>
        <button class="btn-brass" id="btnBattleCloseFinish" style="padding:12px 26px;font-size:15.5px;">🏁 確認戰果・${
          st.ended ? "查看終局結算" : st.pendingInitiative ? "進入雙方爭權" : "返回戰場地圖"
        }</button>
        ${fireAnim && fireAnim.events && fireAnim.events.length ? `<button class="btn-outline" id="btnBattleReplayAnim" style="padding:11px 16px;">🎬 重播致命一輪攻擊動畫</button>` : ""}
      `;
    } else if (isRemoteSpec) {
      ctrlHtml = `
        <span style="color:var(--brass-bright);font-weight:800;font-size:13.5px;">📡 跨機遠端實況觀戰中（${phaseLabel}・同步接收最新交火動畫）</span>
        ${fireAnim && fireAnim.events && fireAnim.events.length ? `<button class="btn-outline" id="btnBattleReplayAnim" style="padding:9px 14px;">🎬 重播上輪攻擊動畫</button>` : ""}
      `;
    } else if (isSpec) {
      ctrlHtml = `
        <span style="color:var(--brass-bright);font-weight:800;font-size:13.5px;">👁 觀戰電腦野戰推演中（${phaseLabel}）</span>
        <button class="btn-brass" id="btnSpecBattleStep" style="padding:9px 16px;">⏭ 單步執行本階段</button>
        <button class="btn-outline" id="btnSpecBattleToggle" style="padding:9px 16px;">${UI.specPlaying ? "⏸ 暫停自動推演" : "▶ 繼續自動推演"}</button>
        ${fireAnim && fireAnim.events && fireAnim.events.length ? `<button class="btn-outline" id="btnBattleReplayAnim" style="padding:9px 14px;">🎬 重播上輪攻擊動畫</button>` : ""}
      `;
    } else if (isOnlinePvp && myOnlineReady) {
      ctrlHtml = `
        ${onlineBannerHtml}
        ${fireAnim && fireAnim.events && fireAnim.events.length ? `<button class="btn-outline" id="btnBattleReplayAnim" style="padding:9px 14px;">🎬 重播上輪攻擊動畫</button>` : ""}
      `;
    } else if (b.phase === "fire") {
      const canCloseAssault = ENG.canRedCloseAssault(b) && (!isOnlinePvp || myHumanSide === "red");
      ctrlHtml = `
        ${onlineBannerHtml}
        <button class="btn-crimson" id="btnBattleFire" style="padding:12px 20px;font-size:15px;">🔥 ${isOnlinePvp ? `就緒：執行第 ${b.round} 輪齊射` : `執行第 ${b.round} 輪梯隊齊射交火`}</button>
        ${
          canCloseAssault
            ? `<button class="btn-brass" id="btnBattleFireAssault" style="padding:12px 18px;font-size:15px;">💣 ${isOnlinePvp ? "就緒：" : ""}齊射 ＋ 紅軍近戰穿插手榴彈突擊（無視掩護！）</button>`
            : ""
        }
        ${fireAnim && fireAnim.events && fireAnim.events.length ? `<button class="btn-outline" id="btnBattleReplayAnim" style="padding:10px 14px;">🎬 重播上輪攻擊動畫</button>` : ""}
      `;
    } else if (b.phase === "maneuver") {
      const myIsGarr = myHumanSide === "kmt" && kmtU.isGarrison;
      ctrlHtml =
        onlineBannerHtml +
        (myIsGarr
          ? `
        <div style="width:100%;text-align:center;font-size:12.5px;color:var(--brass-bright);margin-bottom:4px;">🛡 【${kmtU.name}】固守機場城防，不可前後機動</div>
        <button class="btn-brass" id="btnManHold" style="padding:10px 14px;">⏹ 固守城防（維持原區火力）</button>
        <button class="btn-outline" id="btnManHoldCover" style="padding:10px 14px;">🛡 強化城防掩護（敵火 −1）</button>
      `
          : `
        <div style="width:100%;text-align:center;font-size:12.5px;color:var(--brass-bright);margin-bottom:4px;">機動順序：慢速方（${
          b.slowerSide === "red" ? "紅軍" : "藍軍"
        }）先動・快速方後動｜換區可解除敵方「🎯標定射界 ＋1」</div>
        <button class="btn-crimson" id="btnManClose" style="padding:10px 14px;">⬆ 推進貼近肉搏</button>
        <button class="btn-brass" id="btnManHold" style="padding:10px 14px;">⏹ 維持原區對峙</button>
        <button class="btn-blue" id="btnManFar" style="padding:10px 14px;">⬇ 拉開遠區射擊</button>
        <button class="btn-outline" id="btnManHoldCover" style="padding:10px 14px;">🛡 原區施放山地掩護（敵火 −1）</button>
      `);
    } else {
      const myU = myHumanSide === "red" ? redU : kmtU;
      const critPen = (b.criticalBreakPen && b.criticalBreakPen[myHumanSide]) || 0;
      ctrlHtml =
        onlineBannerHtml +
        (myU.isGarrison
          ? `<button class="btn-crimson" id="btnBrkContinue" style="padding:10px 18px;">🛡 警備團死守機場・進入下一輪交火</button>`
          : `
        <button class="btn-crimson" id="btnBrkContinue" style="padding:10px 14px;">⚔ 繼續下一輪激戰</button>
        <button class="btn-outline" id="btnBrkRoll" style="padding:10px 14px;">💨 擲脫離骰（達 9 撤離${critPen ? `・重創 −${critPen}` : ""}）</button>
        ${myU.evasive > 0 ? `<button class="btn-brass" id="btnBrkEvade" style="padding:10px 14px;">🛡 消耗 1 迴避撤出遠區梯隊／脫戰</button>` : ""}
      `);
    }

    const defaultBannerMsg = fireAnim
      ? `🔥 第 ${fireAnim.round} 輪交火結果：紅方損 <b>${fireAnim.redLoss} 塊</b> ｜ 藍方損 <b>${fireAnim.kmtLoss} 塊</b>`
      : b.surprise && b.round === 1
      ? `⚡ 【快軍奇襲先攻】${b.attackerSide === "red" ? "紅軍" : "藍軍"}第 1 輪率先開火並立即移除敵損，殘存守軍方能還擊！`
      : canRetargetEnemy
      ? "🎯 提示：可點擊敵方無遮蔽梯隊切換集火目標，再按下方執行齊射交火！"
      : "⚔ 三區山地梯隊野戰板就緒・統一 9～11 打 1 塊、12 以上打 2 塊（雙六或 14 以上觸發致命重創）！";

    const redCubeStrip = `<div class="cube-pips">${Array.from({ length: Math.max(0, redU.cubes) }, () => `<span class="cube-pip pip-${redU.color || "red"}"></span>`).join("")}</div>`;
    const kmtCubeStrip = `<div class="cube-pips" style="justify-content:flex-end;">${Array.from({ length: Math.max(0, kmtU.cubes) }, () => `<span class="cube-pip pip-${kmtU.color || "blue"}"></span>`).join("")}</div>`;

    const redPort = getUnitPortraitInfo(redU);
    const kmtPort = getUnitPortraitInfo(kmtU);

    openModal(
      `
      <div class="modal-hdr">
        <h2>⚔ ${H.hexLabel(b.hexId)} 三區山地野戰戰鬥板</h2>
        <div class="battle-hdr-right">
          ${b.surprise ? `<span class="unit-badge badge-revealed">⚡ 奇襲先攻</span>` : ""}
          ${b.hasPillbox ? `<span class="unit-badge badge-hidden">🏰 碉堡 −1</span>` : ""}
          <div class="battle-round-track" title="交戰輪次進度">
            <img src="assets/markers/battle_round.png?v=4.8" alt="輪次" style="width:18px;height:18px;border-radius:4px;" />
            <span>輪次</span>${roundPipsHtml}
          </div>
          <span class="battle-phase-pill${isFinished ? " phase-finished" : ""}">${phaseLabel}</span>
        </div>
      </div>
      <div class="modal-body">
        <div class="battle-commanders">
          <div class="battle-cmd-box">
            ${renderPortraitHtml(redPort, redU.color || "red", "pw-battle")}
            <div>
              <div style="font-weight:800;color:#ffd0c8;font-size:15px;">🔴 ${redU.name}（${redU.cubes} 塊）</div>
              <div style="font-size:12px;color:var(--muted);">${(redU.leaders && redU.leaders.join("、")) || getUnitRoleFallbackLabel(redU)}｜戰術 ${redTac >= 0 ? "+" : ""}${redTac}</div>
              ${redCubeStrip}
              ${redCritPen > 0 ? `<div class="battle-crit-badge"><img src="assets/markers/crit_damage.png?v=4.8" alt="重創" />致命重創・脫離 −${redCritPen}</div>` : ""}
            </div>
          </div>
          <div style="font-weight:900;color:var(--brass-bright);font-size:18px;text-align:center;">對陣</div>
          <div class="battle-cmd-box kmt">
            <div>
              <div style="font-weight:800;color:#cfe5ff;font-size:15px;">🔵 ${kmtU.name}（${kmtU.cubes} 塊）</div>
              <div style="font-size:12px;color:var(--muted);">${kmtU.isGarrison ? "機場預設城防警備守軍（城防 −1・死守不退）" : `${(kmtU.leaders && kmtU.leaders.join("、")) || getUnitRoleFallbackLabel(kmtU)}｜戰術 ${kmtTac >= 0 ? "+" : ""}${kmtTac}`}</div>
              ${kmtCubeStrip}
              ${kmtCritPen > 0 ? `<div class="battle-crit-badge"><img src="assets/markers/crit_damage.png?v=4.8" alt="重創" />致命重創・脫離 −${kmtCritPen}</div>` : ""}
            </div>
            ${renderPortraitHtml(kmtPort, kmtU.color || "blue", "pw-battle")}
          </div>
        </div>

        <div id="battleDiceBanner" class="battle-dice-banner">
          <span>${defaultBannerMsg}</span>
        </div>

        <div id="battleBoardStage" class="battle-board-stage">
          <div class="battle-zones">${zonesHtml}</div>
          <svg id="battleFxSvg" class="battle-fx-svg"></svg>
          <div id="battleFloatLayer" class="battle-float-layer"></div>
          <div class="battle-range-legend">
            <span>🎯 <b>9～11</b> 打 1 塊</span>
            <span>💥 <b>12 以上</b> 打 2 塊</span>
            <span>🔥 <b>自然雙六或 ≥14</b> 致命重創多損 1 塊＋敵脫離 −2</span>
            <span>💣 <b>紅軍穿插手榴彈</b> 無視掩護（10 打 1／11+ 打 2）</span>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:12px 0;">${ctrlHtml}</div>

        <div class="hex-card" style="max-height:142px;overflow-y:auto;">
          ${(b.roundLog || []).map((l) => `<div style="margin-bottom:4px;">${l}</div>`).join("")}
        </div>
        <div id="modalAdvisorWrap" class="modal-advisor-wrap"></div>
      </div>
    `,
      "battle-modal-card"
    );

    if (manAnim && manAnim.seq > UI.battleLastPlayedManSeq) {
      UI.battleLastPlayedManSeq = manAnim.seq;
    }

    // Trigger attack projectile/explosion animations when a new fire salvo occurred!
    const stageEl = $("battleBoardStage");
    if (fireAnim && fireAnim.seq > UI.battleLastPlayedFireSeq && stageEl) {
      UI.battleLastPlayedFireSeq = fireAnim.seq;
      playBattleAttackAnimation(fireAnim, stageEl);
    }

    // Bind replay button
    if ($("btnBattleReplayAnim") && fireAnim && stageEl) {
      $("btnBattleReplayAnim").onclick = () => playBattleAttackAnimation(fireAnim, stageEl);
    }

    // Bind enemy echelon target click during fire phase
    if (canRetargetEnemy) {
      document.querySelectorAll("[data-retarget-ech]").forEach((cardEl) => {
        cardEl.onclick = () => {
          const tgtId = cardEl.getAttribute("data-retarget-ech");
          for (const me of myEchsForHuman) {
            if (me.cubes > 0) dispatchPlayerCmd("setBattleEchelonTarget", [me.id, tgtId]);
          }
          renderAll();
        };
      });
    }

    if (isFinished) {
      const advW = $("modalAdvisorWrap");
      if (advW) advW.style.display = "none";
      if ($("btnBattleCloseFinish")) {
        $("btnBattleCloseFinish").onclick = () => {
          UI.battleClosingSummary = null;
          closeModal();
          renderAll();
          if (ENG.state && ENG.state.ended) openDebriefModal();
        };
      }
      return;
    }

    if (isSpec || isRemoteSpec) {
      const advW = $("modalAdvisorWrap");
      if (advW) advW.style.display = "none";
      if ($("btnSpecBattleStep")) $("btnSpecBattleStep").onclick = () => stepSpecOnce();
      if ($("btnSpecBattleToggle")) $("btnSpecBattleToggle").onclick = () => toggleSpecPlay();
      return;
    }

    const sendOnlineBattle = (phase, payload) => {
      if (NET && NET.isGuest()) {
        NET.sendCommand("submitOnlineBattleChoice", [phase, payload]);
      } else {
        ENG.submitOnlineBattleChoice(myHumanSide, phase, payload);
      }
      renderAll();
    };

    if ($("btnBattleFire")) {
      $("btnBattleFire").onclick = () => {
        if (isOnlinePvp) sendOnlineBattle("fire", { closeAssault: false });
        else {
          ENG.resolveBattleFireRound(false);
          renderAll();
        }
      };
    }
    if ($("btnBattleFireAssault")) {
      $("btnBattleFireAssault").onclick = () => {
        if (isOnlinePvp) sendOnlineBattle("fire", { closeAssault: true });
        else {
          ENG.resolveBattleFireRound(true);
          renderAll();
        }
      };
    }
    if ($("btnManClose") || $("btnManHold")) {
      if ($("btnManClose")) {
        $("btnManClose").onclick = () => {
          if (isOnlinePvp) sendOnlineBattle("maneuver", { delta: 1, cover: false });
          else {
            ENG.resolveBattleManeuver(myHumanSide === "red" ? 1 : 0, myHumanSide === "kmt" ? 1 : -1);
            renderAll();
          }
        };
      }
      if ($("btnManHold")) {
        $("btnManHold").onclick = () => {
          if (isOnlinePvp) sendOnlineBattle("maneuver", { delta: 0, cover: false });
          else {
            ENG.resolveBattleManeuver(0, 0);
            renderAll();
          }
        };
      }
      if ($("btnManFar")) {
        $("btnManFar").onclick = () => {
          if (isOnlinePvp) sendOnlineBattle("maneuver", { delta: -1, cover: false });
          else {
            ENG.resolveBattleManeuver(myHumanSide === "red" ? -1 : 1, myHumanSide === "kmt" ? -1 : 0);
            renderAll();
          }
        };
      }
      if ($("btnManHoldCover")) {
        $("btnManHoldCover").onclick = () => {
          if (isOnlinePvp) sendOnlineBattle("maneuver", { delta: 0, cover: true });
          else {
            ENG.resolveBattleManeuver(0, 0, myHumanSide === "red" ? { redCover: true } : { kmtCover: true });
            renderAll();
          }
        };
      }
    }
    if ($("btnBrkContinue")) {
      $("btnBrkContinue").onclick = () => {
        if (isOnlinePvp) sendOnlineBattle("breakaway", { attempt: false, spendEvasive: false });
        else {
          ENG.resolveBattleBreakaway(null, false);
          renderAll();
        }
      };
      if ($("btnBrkRoll")) {
        $("btnBrkRoll").onclick = () => {
          if (isOnlinePvp) sendOnlineBattle("breakaway", { attempt: true, spendEvasive: false });
          else {
            ENG.resolveBattleBreakaway(myHumanSide, false);
            renderAll();
          }
        };
      }
      if ($("btnBrkEvade")) {
        $("btnBrkEvade").onclick = () => {
          if (isOnlinePvp) sendOnlineBattle("breakaway", { attempt: true, spendEvasive: true });
          else {
            ENG.resolveBattleBreakaway(myHumanSide, true);
            renderAll();
          }
        };
      }
    }
    if (isOnlinePvp) {
      const advW = $("modalAdvisorWrap");
      if (advW) advW.style.display = "none";
    } else {
      mountModalAdvisor(st, st.playerSide, {
        onAdoptBattle: (op) => {
          const btnMap = {
            fire_ca: "btnBattleFireAssault",
            fire_std: "btnBattleFire",
            man_close: "btnManClose",
            man_hold: "btnManHold",
            man_cover: "btnManHoldCover",
            man_far: "btnManFar",
            brk_cont: "btnBrkContinue",
            brk_roll: "btnBrkRoll",
            brk_evade: "btnBrkEvade",
          };
          const targetBtn = $(btnMap[op.battleAct]);
          if (targetBtn) {
            showBanner(`🎖 已採納【${op.fullName}】野戰建議：${op.groupLabel}！`);
            targetBtn.click();
          }
        },
      });
    }
  }

  // ==================== BATTLE BOARD ATTACK ANIMATION ENGINE ====================

  function playBattleAttackAnimation(fireAnim, stageEl) {
    clearBattleAnimTimers();
    const fxSvg = $("battleFxSvg");
    const floatLayer = $("battleFloatLayer");
    const diceBanner = $("battleDiceBanner");
    if (!fxSvg || !floatLayer || !stageEl || !fireAnim || !Array.isArray(fireAnim.events) || fireAnim.events.length === 0) {
      return;
    }
    fxSvg.innerHTML = "";
    floatLayer.innerHTML = "";

    const getCardCenter = (echId) => {
      const card = stageEl.querySelector(`[data-ech-id="${CSS.escape(String(echId))}"]`);
      if (!card) return null;
      const sr = stageEl.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      return {
        card,
        x: cr.left - sr.left + cr.width / 2,
        y: cr.top - sr.top + cr.height / 2,
      };
    };

    const spawnFloatPop = (x, y, text, cls) => {
      const pop = document.createElement("div");
      pop.className = `battle-float-pop ${cls}`;
      pop.style.left = `${x.toFixed(1)}px`;
      pop.style.top = `${y.toFixed(1)}px`;
      pop.textContent = text;
      floatLayer.appendChild(pop);
      const tClean = setTimeout(() => pop.remove(), 1450);
      UI.battleAnimTimers.push(tClean);
    };

    const triggerCardClass = (card, cls, durMs = 620) => {
      if (!card) return;
      card.classList.remove(cls);
      void card.offsetWidth;
      card.classList.add(cls);
      const tRem = setTimeout(() => card.classList.remove(cls), durMs);
      UI.battleAnimTimers.push(tRem);
    };

    const animateProjectileAndImpact = (ev, p1, p2) => {
      const isRed = ev.side === "red";
      const isGrenade = Boolean(ev.grenade);
      const mainCol = isGrenade ? "#ffb74d" : isRed ? "#ff624d" : "#5eb4ff";
      const coreCol = isGrenade ? "#fff3c2" : isRed ? "#ffe4b5" : "#e3f4ff";

      // Control point curves gracefully so simultaneous cross-fire never overlaps identically
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy) || 1;
      const curveSide = isRed ? 1 : -1;
      const pc = isGrenade
        ? { x: mx + curveSide * 24, y: Math.min(p1.y, p2.y) - Math.max(68, dist * 0.34) }
        : { x: mx - (dy / dist) * 32 * curveSide, y: my + (dx / dist) * 32 * curveSide };

      const gShot = svgEl("g");
      const fullArcD = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${pc.x.toFixed(1)} ${pc.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      // Persistent subtle firing trajectory arc so the player clearly sees who fired at whom!
      const gGuide = svgEl("g", { opacity: "0.72" });
      gGuide.appendChild(
        svgEl("path", {
          d: fullArcD,
          fill: "none",
          stroke: mainCol,
          "stroke-width": isGrenade ? 4 : 3.5,
          "stroke-dasharray": isGrenade ? "10 7" : "8 6",
          "stroke-linecap": "round",
          class: "map-arc-flow",
        })
      );
      const endPt = getQuadBezierPoint(p1, pc, p2, 0.94);
      gGuide.appendChild(
        svgEl("polygon", {
          points: buildArrowHeadPoly(endPt.x, endPt.y, endPt.ang, 15),
          fill: coreCol,
          stroke: mainCol,
          "stroke-width": 1.8,
        })
      );
      fxSvg.appendChild(gGuide);
      const tFadeGuide = setTimeout(() => {
        if (gGuide.isConnected) {
          gGuide.style.transition = "opacity 0.55s ease";
          gGuide.style.opacity = "0";
        }
      }, flyDur + 520);
      const tKillGuide = setTimeout(() => {
        if (gGuide.isConnected) gGuide.remove();
      }, flyDur + 1150);
      UI.battleAnimTimers.push(tFadeGuide, tKillGuide);

      const trailHalo = svgEl("path", {
        d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
        fill: "none",
        stroke: mainCol,
        "stroke-width": isGrenade ? 9 : 8,
        "stroke-linecap": "round",
        opacity: 0.5,
      });
      const trailCore = svgEl("path", {
        d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
        fill: "none",
        stroke: coreCol,
        "stroke-width": isGrenade ? 4 : 3.5,
        "stroke-linecap": "round",
        "stroke-dasharray": isGrenade ? "8 6" : "",
        opacity: 0.96,
      });
      const boltHead = isGrenade
        ? svgEl("text", { x: p1.x, y: p1.y, "text-anchor": "middle", "dominant-baseline": "central", "font-size": 22 })
        : svgEl("circle", { cx: p1.x, cy: p1.y, r: 7, fill: coreCol, stroke: mainCol, "stroke-width": 4 });
      if (isGrenade) boltHead.textContent = "💣";

      gShot.appendChild(trailHalo);
      gShot.appendChild(trailCore);
      gShot.appendChild(boltHead);
      fxSvg.appendChild(gShot);

      const flyDur = isGrenade ? 460 : 340;
      let startTs = null;

      const stepFlight = (now) => {
        if (!fxSvg.isConnected) return;
        if (startTs === null) startTs = now;
        const p = Math.max(0, Math.min(1, (now - startTs) / flyDur));
        const ease = 1 - Math.pow(1 - p, 2);
        const tailStart = Math.max(0, ease - (isGrenade ? 0.45 : 0.36));
        const samples = [];
        for (let i = 0; i <= 8; i++) {
          const stT = tailStart + ((ease - tailStart) * i) / 8;
          const pt = getQuadBezierPoint(p1, pc, p2, stT);
          samples.push(`${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
        }
        const dStr = samples.join(" ");
        trailHalo.setAttribute("d", dStr);
        trailCore.setAttribute("d", dStr);
        const headPt = getQuadBezierPoint(p1, pc, p2, ease);
        if (isGrenade) {
          boltHead.setAttribute("x", headPt.x.toFixed(1));
          boltHead.setAttribute("y", headPt.y.toFixed(1));
        } else {
          boltHead.setAttribute("cx", headPt.x.toFixed(1));
          boltHead.setAttribute("cy", headPt.y.toFixed(1));
        }

        if (p < 1) {
          requestAnimationFrame(stepFlight);
        } else {
          gShot.remove();
          renderImpactBurst(ev, p2);
        }
      };
      requestAnimationFrame(stepFlight);
    };

    const renderImpactBurst = (ev, p2) => {
      if (!fxSvg.isConnected) return;
      const hit = ev.actualLost > 0;
      const isBig = Boolean(ev.critical || (ev.grenade && hit));

      // Hit shake & floating combat text on target card
      if (hit) {
        triggerCardClass(p2.card, isBig ? "ech-crit-shake" : "ech-hit-shake", isBig ? 700 : 540);
        const popText = ev.grenade
          ? `💣 穿插爆破 −${ev.actualLost} 塊！`
          : ev.critical
          ? `💥 致命重創 −${ev.actualLost} 塊！`
          : `−${ev.actualLost} 塊`;
        const popCls = ev.grenade ? "pop-grenade" : ev.critical ? "pop-crit" : "pop-hit";
        spawnFloatPop(p2.x, p2.y - 16, popText, popCls);
        if (ev.targetRemaining === 0) {
          const tKill = setTimeout(() => spawnFloatPop(p2.x, p2.y - 42, "☠ 梯隊擊潰！", "pop-crit"), 240);
          UI.battleAnimTimers.push(tKill);
        }
      } else {
        spawnFloatPop(p2.x, p2.y - 12, `未命中（總和 ${ev.total}）`, "pop-miss");
      }

      // SVG explosion starburst + expanding shockwave ring
      const gImp = svgEl("g");
      const ring = svgEl("circle", {
        cx: p2.x,
        cy: p2.y,
        r: 10,
        fill: hit ? (isBig ? "rgba(255, 112, 36, 0.42)" : "rgba(255, 86, 56, 0.34)") : "none",
        stroke: hit ? (isBig ? "#ffe478" : "#ff7052") : "#c2b49a",
        "stroke-width": hit ? (isBig ? 7 : 5) : 3,
      });
      gImp.appendChild(ring);

      let star = null;
      if (hit) {
        star = svgEl("polygon", {
          points: "",
          fill: isBig ? "#ffe26a" : "#ff9b42",
          stroke: "#c91c12",
          "stroke-width": 2.5,
        });
        gImp.appendChild(star);
      }
      fxSvg.appendChild(gImp);

      const impDur = hit ? (isBig ? 580 : 440) : 300;
      let startTs = null;
      const stepImp = (now) => {
        if (!fxSvg.isConnected) return;
        if (startTs === null) startTs = now;
        const p = Math.max(0, Math.min(1, (now - startTs) / impDur));
        const maxR = hit ? (isBig ? 64 : 44) : 24;
        ring.setAttribute("r", (10 + p * maxR).toFixed(1));
        ring.setAttribute("opacity", (1 - p).toFixed(2));
        if (star) {
          const spikes = isBig ? 14 : 10;
          const outerR = (14 + Math.sin(p * Math.PI) * (isBig ? 42 : 28));
          const innerR = outerR * 0.45;
          const pts = [];
          for (let i = 0; i < spikes * 2; i++) {
            const ang = (Math.PI * i) / spikes;
            const r = i % 2 === 0 ? outerR : innerR;
            pts.push(`${(p2.x + Math.cos(ang) * r).toFixed(1)},${(p2.y + Math.sin(ang) * r).toFixed(1)}`);
          }
          star.setAttribute("points", pts.join(" "));
          star.setAttribute("opacity", Math.max(0, 1 - p * 1.15).toFixed(2));
        }
        if (p < 1) requestAnimationFrame(stepImp);
        else gImp.remove();
      };
      requestAnimationFrame(stepImp);
    };

    // Group events by ordered waves (0 = surprise attacker / simultaneous salvo, 1 = surprise defender return, 2 = grenades)
    const waves = [0, 1, 2]
      .map((w) => fireAnim.events.filter((ev) => (ev.wave || 0) === w))
      .filter((arr) => arr.length > 0);

    let waveStartMs = 130;
    waves.forEach((evList) => {
      evList.forEach((ev, idx) => {
        const tLaunch = setTimeout(() => {
          if (!stageEl.isConnected) return;
          const p1 = getCardCenter(ev.attackerId);
          const p2 = getCardCenter(ev.targetId);
          if (diceBanner) {
            diceBanner.className = `battle-dice-banner ${ev.grenade ? "active-grenade" : ev.side === "red" ? "active-red" : "active-kmt"}`;
            diceBanner.innerHTML = `
              <span><b>【${ev.stepTag}】</b>${ev.attackerName} ➔ ${ev.targetName}［${ev.rangeLabel}］</span>
              <span style="display:inline-flex;align-items:center;gap:6px;">${ev.diceHtml || ""} <b>總和 ${ev.total}</b></span>
            `;
          }
          if (!p1) return;
          if (ev.warlordShirk) {
            triggerCardClass(p1.card, "ech-shirk-shake", 650);
            spawnFloatPop(p1.x, p1.y - 16, "⚠ 雙 1 保存實力・後撤！", "pop-shirk");
            return;
          }
          triggerCardClass(p1.card, ev.side === "red" ? "ech-firing-red" : "ech-firing-kmt", 480);
          if (p2) animateProjectileAndImpact(ev, p1, p2);
        }, waveStartMs + idx * 130);
        UI.battleAnimTimers.push(tLaunch);
      });
      waveStartMs += Math.max(760, evList.length * 140 + 520);
    });

    // Restore clean summary banner after all waves finish
    const tDone = setTimeout(() => {
      if (diceBanner && diceBanner.isConnected) {
        diceBanner.className = "battle-dice-banner";
        diceBanner.innerHTML = `<span>🔥 第 <b>${fireAnim.round}</b> 輪交火結算完成：紅方共損 <b>${fireAnim.redLoss} 塊</b> ｜ 藍方共損 <b>${fireAnim.kmtLoss} 塊</b></span>`;
      }
    }, waveStartMs + 500);
    UI.battleAnimTimers.push(tDone);
  }

  function renderInitiativeModal(st) {
    const p = st.pendingInitiative;
    if (p.kind === "VforI") {
      const inactiveSide = p.activeSide === "red" ? "kmt" : "red";
      const hasInactEv = st.units.some((u) => u.side === inactiveSide && !u.eliminated && !u.completed && u.evasive > 0);
      openModal(`
        <div class="modal-hdr"><h2>⚔ 爭奪主動權（爭權）</h2></div>
        <div class="modal-body" style="text-align:center;">
          <p style="font-size:15px;">${p.reason}！<br/>紅藍雙方各擲一顆六面骰比大小（非主動方加計失敗計數 <b>＋${st.failureCount}</b>），<strong>平手由原主動權方（${
            p.activeSide === "red" ? "紅方" : "藍方"
          }）保留</strong>。</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px;">
            <button class="btn-crimson" id="btnDoVforI" style="padding:12px 24px;font-size:15px;">🎲 擲紅藍單骰決出主動權</button>
            ${
              hasInactEv
                ? `<button class="btn-brass" id="btnDoVforIEv" style="padding:12px 20px;font-size:15px;">🛡 非主動方消耗迴避（＋1／山霧＋2）爭權</button>`
                : ""
            }
          </div>
          <div id="modalAdvisorWrap" class="modal-advisor-wrap"></div>
        </div>
      `);
      $("btnDoVforI").onclick = () => {
        closeModal();
        dispatchPlayerCmd("resolveVforI", [{}]);
        renderAll();
      };
      if ($("btnDoVforIEv")) {
        $("btnDoVforIEv").onclick = () => {
          closeModal();
          dispatchPlayerCmd("resolveVforI", [{ spendEvasive: true }]);
          renderAll();
        };
      }
      if (st.mode === "solitaire" && inactiveSide === st.playerSide) {
        mountModalAdvisor(st, inactiveSide, { closeModalFirst: true });
      } else {
        const w = $("modalAdvisorWrap");
        if (w) w.style.display = "none";
      }
    } else {
      const decZh = p.deciderSide === "red" ? "紅方" : "藍方";
      const canLinSI = p.deciderSide === "red" && ENG.canUseLeaderSkill("red", "林彪");
      const canDie6SI =
        (p.deciderSide === "red" && ENG.canUseLeaderSkill("red", "朱德")) ||
        (p.deciderSide === "kmt" && ENG.canUseLeaderSkill("kmt", "吳奇偉"));
      const hasEvSI = st.units.some((u) => u.side === p.deciderSide && !u.eliminated && !u.completed && u.evasive > 0);
      const die6Leader = p.deciderSide === "red" ? "朱德" : "吳奇偉";
      const die6Skill = p.deciderSide === "red" ? "總座督戰" : "急進猛攻";
      openModal(`
        <div class="modal-hdr"><h2>⚡ 奪取主動權（奪權判定）</h2></div>
        <div class="modal-body" style="text-align:center;">
          <p style="font-size:15px;">${p.reason}。<br/>輪由 <strong>${decZh}</strong> 決定：擲兩顆六面骰加目前失敗計數（<b>＋${st.failureCount}</b>）達 <b>9</b> 以上立即奪回主動權；或放棄奪權換取 <b>＋1 迴避標記</b>！</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px;">
            <button class="btn-crimson" id="btnDoSIRoll" style="padding:12px 22px;font-size:15px;">⚡ 發動奪權擲骰（須擲出 ${Math.max(2, 9 - st.failureCount)}+）</button>
            ${
              hasEvSI
                ? `<button class="btn-brass" id="btnDoSIRollEv" style="padding:12px 20px;font-size:15px;">🛡 消耗迴避奪權（＋1／山霧＋2）</button>`
                : ""
            }
            <button class="btn-outline" id="btnDoSIDecline" style="padding:12px 22px;font-size:15px;">放棄奪權，改領 ＋1 迴避標記</button>
            ${canLinSI ? `<button class="btn-crimson" id="btnDoSILin" style="padding:12px 22px;font-size:15px;border-color:#ffe082;">★ 林彪【神速先鋒】自動奪權成功＋迴避！</button>` : ""}
            ${canDie6SI ? `<button class="btn-blue" id="btnDoSIDie6" style="padding:12px 22px;font-size:15px;">★ ${die6Leader}【${die6Skill}】奪權改一骰為 6！</button>` : ""}
          </div>
          <div id="modalAdvisorWrap" class="modal-advisor-wrap"></div>
        </div>
      `);
      $("btnDoSIRoll").onclick = () => {
        closeModal();
        dispatchPlayerCmd("resolveSI", [true]);
        renderAll();
      };
      if ($("btnDoSIRollEv")) {
        $("btnDoSIRollEv").onclick = () => {
          closeModal();
          dispatchPlayerCmd("resolveSI", [true, null, { spendEvasive: true }]);
          renderAll();
        };
      }
      $("btnDoSIDecline").onclick = () => {
        closeModal();
        dispatchPlayerCmd("resolveSI", [false]);
        renderAll();
      };
      if ($("btnDoSILin")) {
        $("btnDoSILin").onclick = () => {
          closeModal();
          dispatchPlayerCmd("resolveSI", [true, null, { useLinBiao: true }]);
          renderAll();
        };
      }
      if ($("btnDoSIDie6")) {
        $("btnDoSIDie6").onclick = () => {
          closeModal();
          dispatchPlayerCmd("resolveSI", [true, null, { useDieTo6: true }]);
          renderAll();
        };
      }
      if (st.mode === "solitaire") {
        mountModalAdvisor(st, p.deciderSide, { closeModalFirst: true });
      } else {
        const w = $("modalAdvisorWrap");
        if (w) w.style.display = "none";
      }
    }
  }

  function triggerLeaderSkillUI(leaderName) {
    const st = ENG.state;
    const ld = DATA.leaders[leaderName];
    if (!st || !ld) return;
    if (ld.skillType === "reveal_intel" || ld.skillType === "xue_net") {
      const oppSide = ld.side === "red" ? "kmt" : "red";
      const byHex = new Map();
      for (const c of st.counters) {
        if (c.side !== oppSide) continue;
        byHex.set(c.hex, (byHex.get(c.hex) || 0) + 1);
      }
      if (byHex.size === 0) {
        showBanner("目前場上沒有未翻開的敵方問號可供破密鎖定！", true);
        return;
      }
      const rows = [...byHex.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(
          ([hx, cnt]) =>
            `<button class="btn-brass btn-pick-intel-hex" data-hx="${hx}" style="padding:10px 14px;text-align:left;">
              🎯 <b>${H.hexLabel(hx)}</b>（格內有 ${cnt} 枚敵方問號）
            </button>`
        )
        .join("");
      openModal(`
        <div class="modal-hdr"><h2>★ ${ld.name}【${ld.skillName}】選擇目標六角格</h2><button class="btn-outline" id="mClose">取消</button></div>
        <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;">
          <p style="margin:0;color:var(--muted);">${ld.desc}</p>
          ${rows}
        </div>
      `);
      $("mClose").onclick = closeModal;
      document.querySelectorAll(".btn-pick-intel-hex").forEach((b) => {
        b.onclick = () => {
          const r = dispatchPlayerCmd("actionUseLeaderSkill", [leaderName, { targetHex: b.getAttribute("data-hx") }]);
          closeModal();
          if (!r.ok && r.msg) showBanner(r.msg, true);
          else if (!r.pendingRemote) showBanner(`★ ${ld.name}【${ld.skillName}】發動成功（保留主動權）！`);
          if (isMobile()) setMobileTab("map");
          renderAll();
        };
      });
      return;
    }

    const r = dispatchPlayerCmd("actionUseLeaderSkill", [leaderName]);
    if (!r.ok && r.msg) {
      showBanner(r.msg, true);
    } else if (!r.pendingRemote) {
      showBanner(`★ ${ld.name}【${ld.skillName}】發動成功！`);
      if (isMobile()) setMobileTab("map");
    }
    renderAll();
  }

  // ==================== INFO MODALS (RULES, AI CORE, BALANCE LAB, DEBRIEF) ====================

  function openRulesModal() {
    openModal(`
      <div class="modal-hdr"><h2>📖 《赤水情報戰》核心規則與三種偵查表</h2><button class="btn-outline" id="mClose">關閉</button></div>
      <div class="modal-body">
        <div class="hex-card" style="border-color:var(--brass);background:rgba(244,210,139,0.12);display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div style="font-size:13.5px;color:var(--ink);">
            <b>🎯 19 頁新手白箱攻略手冊（9 張實戰數據圖例）</b>＋<b>📚 34 頁正式規則書（16 張圖例）</b>＋<b>📜 33 頁劇本書與將領圖鑑（13 張開局佈防圖）</b>＋<b>🃏 四頁橫式幫助卡與實體戰鬥圖</b>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn-brass" href="beginner_guide.html?v=4.8" target="_blank" rel="noopener" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">🎯 線上閱讀新手白箱攻略</a>
            <a class="btn-brass" href="rulebook.html?v=4.8" target="_blank" rel="noopener" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">📖 線上閱讀完整規則書</a>
            <a class="btn-brass" href="scenario_book.html?v=4.8" target="_blank" rel="noopener" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">📜 線上閱讀劇本書＆將領</a>
            <a class="btn-brass" href="player_aid.html?v=4.8" target="_blank" rel="noopener" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">🃏 線上檢視幫助卡＆戰鬥圖</a>
            <a class="btn-crimson" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%96%B0%E6%89%8B%E6%95%99%E5%AD%B8%E8%88%87%E7%99%BD%E7%AE%B1%E6%94%BB%E7%95%A5%E6%89%8B%E5%86%8A.pdf?v=4.8" download="赤水情報戰_新手教學與白箱攻略手冊.pdf" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">⬇ 下載新手攻略</a>
            <a class="btn-crimson" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E8%A6%8F%E5%89%87%E6%9B%B8%E8%88%87%E5%9C%96%E8%A7%A3%E6%89%8B%E5%86%8A.pdf?v=4.8" download="赤水情報戰_正式規則書與圖解手冊.pdf" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">⬇ 下載規則書</a>
            <a class="btn-crimson" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E5%8A%87%E6%9C%AC%E6%9B%B8%E8%88%87%E5%B0%87%E9%A0%98%E5%9C%96%E9%91%91.pdf?v=4.8" download="赤水情報戰_正式劇本書與將領圖鑑.pdf" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">⬇ 下載劇本書</a>
            <a class="btn-crimson" href="docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E7%8E%A9%E5%AE%B6%E5%B9%AB%E5%8A%A9%E5%8D%A1%E8%88%87%E6%88%B0%E9%AC%A5%E5%9C%96.pdf?v=4.8" download="赤水情報戰_玩家幫助卡與戰鬥圖.pdf" style="text-decoration:none;padding:7px 13px;font-size:13.5px;">⬇ 下載幫助卡＆戰鬥圖</a>
          </div>
        </div>
        <h3 style="color:var(--brass-bright);margin-top:0;">一、四色雙面問號上限（含真身 1 枚，異色不互通）</h3>
        <table class="rules-table">
          <tr><th>顏色系</th><th>部隊類型（固定編制上限）</th><th>問號上限（含真身）</th></tr>
          <tr><td>🔴 紅色</td><td>紅軍正規縱隊（最多 5 支）</td><td>11 塊以上：<b>1</b>｜6～10 塊：<b>2</b>｜5 塊以下：<b>3</b></td></tr>
          <tr><td>⚫ 黑色</td><td>紅方游擊隊（最多 2 支，每隊上限 4 塊）</td><td>固定 <b>4 個問號</b>（不可假裝紅正規）</td></tr>
          <tr><td>🔵 藍色</td><td>中央軍正規縱隊（最多 3 支）</td><td>11 塊以上：<b>1</b>｜6～10 塊：<b>2</b>｜5 塊以下：<b>3</b></td></tr>
          <tr><td>⚪ 白色</td><td>地方軍閥 ＆ 地方保安團（合計 6 支，保安團限 1 支）</td><td>軍閥依塊數（1／2／3）；<b>地方保安團（上限 4 塊）固定 4 個問號</b></td></tr>
        </table>

        <h3 style="color:var(--brass-bright);">二、主動權四種結尾機制（分清：直接交權、奪權、爭權、保權）</h3>
        <p style="margin-top:0;">本作無時間軸與固定回合，握有【主動權】者可連續行動，直至觸發以下結尾機制：</p>
        <table class="rules-table">
          <tr><th>結尾機制</th><th>擲骰與判定規則</th><th>失敗計數與迴避</th><th>主要觸發時機</th></tr>
          <tr><td><strong>保留主動權（保權）</strong></td><td><b>不擲骰</b>，原方直接繼續行動（100% 保權）</td><td>皆不變</td><td>隱匿佈霧、<b>9. 主動翻牌（翻真身留格／示牌收空白）</b>、偵查 <b>11+ 翻出敵真身</b>、空地首派偵察兵、增援成功、拆浮橋、多數將領特技</td></tr>
          <tr><td><strong>移交主動權（直接交權）</strong></td><td><b>不擲骰、無條件換邊</b>（0% 保權）</td><td><b>失敗計數歸零</b>，不領迴避</td><td><b>行軍移動結束</b>、奪船檢定失敗、搶修斷橋失敗、增援檢定未果、主動讓權</td></tr>
          <tr><td><strong>奪取主動權（奪權）</strong></td><td><b>非主動方二選一</b>：<br/>① <b>放棄奪權</b>：不擲骰，改領 <b>＋1 迴避</b>，原方保權；<br/>② <b>發動奪權</b>：擲<b>兩顆六面骰＋失敗計數＋可耗迴避</b>，<b>≥ 9</b> 奪權成功，≤ 8 失敗（基礎保權率 <b>72.2%</b>）</td><td>成功歸零（阻截突圍再 <b>＋2 分</b>）；失敗 <b>計數 ＋1</b>；放棄不變且實拿 <b>＋1 迴避</b></td><td>偵查 <b>7～8（掛情報）</b>或 <b>≤ 6（撲空先＋1計數）</b>、偵察兵踩敵掛情報、空襲、亮牌宣告（要點／會合／任務／突圍）、奪船成功、扎西、<b>破壞橋渡／搶修成功</b>、架浮橋、築碉、城鎮擴紅整補</td></tr>
          <tr><td><strong>爭奪主動權（爭權）</strong></td><td><b>強制雙方對擲，不可改領迴避！</b><br/>各擲<b>一顆六面骰</b>（非主動方加<b>失敗計數＋可耗迴避</b>），須<b>嚴格大於</b>原方始搶權，<b>平手原方保權</b>（基礎保權率 <b>58.3%</b>）</td><td>易主歸零；原方保權則 <b>計數 ＋1</b>；<b>無放棄領迴避選項</b></td><td><b>拆分縱隊、合併調撥</b>、偵查 <b>9～10</b>、偵查 <b>11+ 卻翻出空白疑兵</b>、黑游擊伏擊、山地野戰結束</td></tr>
        </table>

        <h3 style="color:var(--brass-bright);">三、四大核心鐵律（無時間軸）</h3>
        <ul>
          <li><strong>分隊空白儲備與【1. 隱匿佈霧】／【9. 主動翻牌】</strong>：每支存活縱隊各自擁有獨立的「本隊空白儲備」（上限 ＝ 該隊問號額度 − 1：11 塊以上 0、6～10 塊 1、5 塊以下 2、黑游擊與白保安團 3）。單一真身翻開時<strong>絕不從場上自動收回空白</strong>；空白被敵方掃雷撤除時，持有方可自由指定放回<strong>任一支尚有儲備空位之同色存活縱隊</strong>。日後翻回隱蔽面（【1. 隱匿佈霧】）時<strong>只能把存在自己本隊儲備內的空白放到真身格</strong>，不可從場上抽拿！獨立行動<strong>【9. 主動翻牌】</strong>可主動挑選地圖上任一枚己方問號公開翻面：<strong>若是真身則明牌留駐原格</strong>，<strong>若是空白則向對手公開確認為空白（防作弊）後歸入任一支未滿額同色存活編隊儲備</strong>，皆<strong>不觸發任何主動權易手／奪權／爭權（保留主動權）</strong>！</li>
          <li><strong>三步驟行軍移動（宣告編隊 ➔ 勾選啟動 ➔ 同格堆疊同走／異格分走）</strong>：按【2. 行軍移動】先宣告本次移動的編隊，再勾選欲啟動的單位。<strong>正面已翻開真身（非問號面）與背面問號嚴禁混同啟動</strong>——宣告已翻開真身時僅單獨移動該支真身；宣告未暴露問號編隊時，可自由勾選場上任意數量之同色問號（不論底牌真假、同格不必全選，統一獲得宣告編隊移動力；若輕裝高速分隊已遭偵破暴露，則剩餘問號立刻失去其高速宣告資格）。<strong>同格同時啟動的多枚問號必須當成堆疊一起移動</strong>（想拆堆須只啟動部分、其餘留原地），不同格則分別移動；移動完畢立即<strong>移交主動權</strong>，走進敵格不自動翻牌！</li>
          <li><strong>主動暴露三大時機與分兵爭權</strong>：僅於 <b>① 滿足勝利條件時</b>、<b>② 戰鬥時（限雙方皆為真身）</b>、<b>③ 拆分或合併時</b> 主動暴露真身。拆分受各色固定縱隊上限約束（單方上限 8 支），不限對半、可自由拆出 <b>1 塊</b> 擴增問號；分兵／合併後雙隊暴露並進入<strong>【爭奪主動權（爭權）】</strong>——保權成功可立刻【隱匿佈霧】化霧分流，爭權失利則須承受敵軍乘虛圍殲風險！</li>
          <li><strong>同色全真身暴露清場</strong>：單一真身翻開不撤空白；唯有該色<strong>全部存活真身同時暴露</strong>，才一次清除地圖上全部該色空白問號（異色不受波及；在「全面破霧」類劇本更可直接獲勝！）。</li>
          <li><strong>極簡唯一戰損計分與三檔位移動力</strong>：砍除全部雜燴分數！積分型劇本僅計算<strong>移除對方縱隊表 1 顆木塊 ＋1 分</strong>（城市機場守軍不計分）與<strong>一骰兩用擊斃對方指揮將領 ＋2 分</strong>（最後一塊移除時直接比對紅藍原骰點數，攻方骰較大即斬將，否則逃走）。移動力與問號額度完全同步為 <b>1～5 塊／6～10 塊／11 塊以上</b>三檔（紅黑 6／4／3、白軍閥 5／3／2、藍中央 4／3／2）。</li>
          <li><strong>最高統帥斬首與逃跑終局鐵律</strong>：毛澤東獨鎮軍委縱隊、蔣中正於史實督戰劇本親臨地圖獨鎮行營縱隊藏身問號中！凡<strong>毛澤東或蔣中正所在縱隊全滅（無論戰死或逃走）</strong>，敵方當場直接獲勝！</li>
        </ul>

        <h3 style="color:var(--brass-bright);">四、單格問號修正與三種偵查表（兩顆六面骰修正後 ≥ 9 翻牌，雙六必中）</h3>
        <p><strong>單格敵問號修正</strong>：1 枚 <b>+3</b>、2 枚 <b>+2</b>、3 枚 <b>+1</b>、4 枚 <b>0</b>、5 枚 <b>−1</b>、6 枚 <b>−2</b>、7 枚以上封頂 <b>−3</b>。<br/>
        <strong>同格己方協同</strong>：目標格內每有 1 枚己方問號（或已翻開己方真身）即 <b>+1</b>！</p>
        <table class="rules-table">
          <tr><th>偵查表</th><th>條件與專屬修正</th><th>共通結果分級</th></tr>
          <tr><td>表一：實兵／情報偵查（行動 4）</td><td>同格敵問號或已掛情報；情報 +2、偵察兵 +1、國軍空援 +1、山霧 −1</td><td rowspan="3"><b>11+</b>：翻出<b>真身保留主動權</b>；翻出<b>空白疑兵改雙方爭權</b>（不可免費連打！）<br/><b>9～10</b>：翻牌並<b>爭權</b><br/><b>7～8</b>：掛「<b>情報</b>」標記＋對手<b>奪權</b><br/><b>≤6</b>：失敗計數 +1 ＋對手<b>奪權</b></td></tr>
          <tr><td>表二：空軍高空偵照（行動 6）</td><td>免進同格，五機場 ≤ 3 格非山霧；情報 +2、偵察兵 +1、高山(≥4級) −1</td></tr>
          <tr><td>表三：游擊／保安團滲透（行動 7）</td><td>黑游擊或白保安團同格；情報 +2、偵察兵 +1、地形馴染 <b>+1（無視山霧）</b></td></tr>
        </table>
        <h3 style="color:var(--brass-bright);">五、二十二位史實將領與原版第五版全套保留規則</h3>
        <ul>
          <li><strong>22 位史實將領與總部督戰</strong>：每個主力縱隊皆採一隊一將配置專屬將領頭像、戰術修正與特殊能力（游擊隊與保安團依劇本可無將領；蔣中正於貴陽、昆明、四省合圍劇本親臨地圖坐鎮行營！），己方可於真身問號角標見頭像（敵方僅見問號不洩密）。</li>
          <li><strong>五大機場預設藍軍守軍（🟦🟦🟦／🟦🟦）與留駐癱瘓規則</strong>：三大省會機場（重慶、貴陽、昆明）格內預設駐守 <b>3 塊藍木塊</b>，川南兩座小城機場（瀘州、宜賓）預設駐守 <b>2 塊藍木塊</b>（明牌不可移動、首輪城防掩護 −1、不佔 8 支編制上限，<strong>且不計入戰損積分</strong>）。紅軍問號走進機場格不自動翻牌（可演「佯攻貴陽」）；欲控制癱瘓機場須亮出真身發動【5. 圍殲交戰】擊潰全部藍木塊守軍（並清除同格國軍真身），<strong>須由紅軍明牌真身留駐該格</strong>，機場方持續停飛；一旦紅軍撤離或蓋回問號，機場即恢復起降。</li>
          <li><strong>史實「斷橋斷渡」專屬標記與破壞／搶修行動</strong>：還原 1935 年土城燒浮橋、吳奇偉砍烏江浮橋與金沙江焚船史實！雙方駐守完好橋樑／渡口之部隊可於【3. 整編／會合】亮出真身發動<strong>【破壞橋樑／焚毀渡口】</strong>（全圖「斷橋斷渡」標記上限 <b>4 處</b>，同步焚毀已奪渡船、禁止通行，結尾觸發對手<b>奪權</b>）；遭破壞之橋渡亦可由任一方相鄰部隊亮牌發動<strong>【工兵搶修斷橋／復渡】</strong>（擲兩顆六面骰：赤水河或陳賡指揮 <b>≥ 6</b>、其餘六大江 <b>≥ 8</b>；搶通成功撤除斷橋標記由對手<b>奪權</b>，失敗則<b>移交主動權</b>），絕不鎖死戰局！</li>
          <li><strong>五大戰略保留規則與插畫標記</strong>：版圖完整呈現會合點、民團封鎖、國軍永久碉堡群（上限 6 處）、紅軍工兵臨時浮橋（上限 3 座）、扎西整編、已奪渡船、<b>斷橋斷渡（專屬火焚斷橋插畫標記，精準對齊橋渡座標）</b>與插畫偵察兵；並完整保留城鎮擴紅／保安團整補、劇本增援（兩骰 ≥ 7）、黑游擊隊伏擊、二局每 3 輪重整、軍閥省外雙 1 保存實力、自然雙 1 濃霧停飛／雙 6 赤水山洪與奪權／爭權消耗迴避加值！</li>
          <li><strong>四大進階三區山地野戰與四段射程擲骰</strong>：四段射程決定擲骰方式（<b>極遠 3 骰取低 2 ／ 遠距 2 骰 ／ 近距 2 骰 ／ 貼近 3 骰取高 2</b>），加上木塊數（1~3）、藍中央遠距重火器（＋1）、黑游擊（−1）、旗艦戰術、慢速大靶、標定射界（＋1）與雙方掩護後，統一 <b>9～11 打 1 塊、12 以上打 2 塊</b>！並完整保留🛡前衛遮蔽線、💣紅軍近戰穿插手榴彈突擊（無視掩護 10 打 1／11+ 打 2）、💥致命重創（保留雙 6 或 ≥14 多損 1 塊且敵脫離 −2）、★第 2 輪同格已暴露友軍馳援、慢速先動機動、山地掩護與遠區梯隊迴避局部撤離！</li>
        </ul>
      </div>
    `);
    $("mClose").onclick = closeModal;
  }

  function openChangelogModal() {
    openModal(`
      <div class="modal-hdr"><h2>📋 《赤水情報戰》版本更新說明</h2><button class="btn-outline" id="mClose">關閉</button></div>
      <div class="modal-body">
        <h3 style="color:var(--brass-bright);margin-top:0;">第二版修訂十四（取消同機遮牌模式・全新上線「不同機開房對戰」與「不同機遠端觀戰」雙模跨機系統）</h3>
        <ul>
          <li><strong>全新「🌐 不同機開房對戰」（免帳號、點對點直連、嚴格零洩密）</strong>：移除原本需共用螢幕的同機換手遮牌模式；改由房主選定劇本與紅／藍陣營即時產生 <b>6 碼房號與一鍵邀請連結</b>，對手在自己的手機或電腦輸入房號或點擊連結即可入房開打！由房主端擔任唯一權威裁判，傳輸層徹底剝離敵方問號底牌與隱藏座標，並支援三區山地野戰雙方同步暗置提交與斷線原房重連。</li>
          <li><strong>全新「📡 不同機遠端觀戰」與「電腦對決直播房」</strong>：第三台（或多台）手機／電腦可輸入 6 碼房號或點觀戰連結同步旁觀雙人對戰或電腦對決！雙人對戰房預設採<b>「雙盲迷霧觀戰」</b>（從傳輸層不傳送雙方隱藏底牌，徹底杜絕旁觀報牌）；房主亦可隨時於房間管理面板一鍵開關「開放上帝／紅霧／藍霧三視角切換」。</li>
          <li><strong>首頁大廳模式列三乘二清爽重排</strong>：手機與桌機同步升級為六顆等寬模式鈕（扮演紅軍、扮演國軍、連線對戰、遠端觀戰、本機觀戰、快速模擬），維持一頁五張劇本卡之清晰閱覽視野。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂十三（全劇本零作弊「主動阻勝與終局警覺引擎」・全五代大腦與參謀團全面會防對手奪勝）</h3>
        <ul>
          <li><strong>嚴格零作弊全劇本阻勝偵測</strong>：全面解析全部十二場劇本的七大勝利條款（指定抵達、要點集結木塊、多點控制、癱瘓機場、全面破霧、斬殺指定縱隊、最高統帥存活與積分門檻），僅憑公開戰場情報即時判斷對手逼近勝利之危急程度。</li>
          <li><strong>五路實戰阻勝直覺（如同老練人類棋手）</strong>：修補五代電腦過去過濾掉「敵目標格翻牌」之盲區，當對手踏上我方未設防之勝利目標格時，電腦與參謀團將立即執行<b>主動翻牌卡點阻勝、明牌急行搶點、圍殲／空襲／伏擊盤踞目標格之敵軍、焚船斷渡與斷橋封路</b>，並嚴禁擅離唯一卡點守軍！</li>
          <li><strong>防破霧、護統帥、阻搶權與一擊決勝全線連動</strong>：面臨全面破霧危機時火速蓋牌或收空白救場；毛澤東、蔣中正與劇本指定核心縱隊血線危急時果斷入霧脫險或野戰脫離；對手逼近奪勝時在奪權與爭權階段絕不輕易讓權；己方具備合法一擊決勝時亦百分百鎖定絕殺。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂十二（四色雙陣營算子水彩染底・左側縱隊表與右側檢視器全線分色分群）</h3>
        <ul>
          <li><strong>告別白底混淆！全圖四色算子與將領頭像專屬水彩染底</strong>：地圖上所有明牌真身算子、己方問號圓形角標與行軍滑行殘影全面套用四色放射水彩底色（紅軍朱紅洗底、黑游擊炭墨配紅陣營外框、藍中央軍青天藍洗底、白保安團雪白冷調配厚寶藍陣營外框），並將頂部角標與底條全線改為對應兵種色，遠觀近看皆一眼分清四色與紅藍所屬陣營！</li>
          <li><strong>左側四色縱隊表全面分色分群與一鍵篩選</strong>：縱隊表自動區隔「🔴 紅方陣營」與「🔵 藍方陣營」橫幅（單人模式自動將我方置頂），每張縱隊卡具備粗色條、兵種漸層底色、水彩染底頭像框與高對比兵種色徽；點擊頂部四色統計格即可一鍵篩選單色縱隊！並將「👁 真身暴露」徽章改為暖琥珀金，徹底消除國軍暴露卻顯示紅底標籤之視覺誤導。</li>
          <li><strong>右側格內算子檢視器與三區戰鬥板全線同步</strong>：格內算子列同步換裝四色左條、四色微型問號算子圖與水彩染底頭像，三區山地戰鬥板亦同步升級白軍與黑游擊卡片辨識度。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂十一（軌跡動畫自動淡出清除・根治五代電腦無意義來回折返・優化手機大廳選劇本版面）</h3>
        <ul>
          <li><strong>地圖移動與戰鬥軌跡自動清除</strong>：行軍虛線、空襲航線、高空偵照與偵察兵軌跡現僅顯示當下最新一步，播畢停留約 1.5 秒即平順淡出清除；只要進行下一個任何行動亦立刻清掉前一步舊軌跡，觀戰全程版圖乾淨俐落！</li>
          <li><strong>根治五代白箱電腦無意義來回折返四大修正</strong>：修正「靠攏疊厚霧」改採單一錨點集結（徹底杜絕同回合對開互換位置）、修正「兩翼展開」改採就近貪婪目標配對（不再因算子洗牌左右折返）、修正「卡橋封喉」已佔渡口即就地死守不再跨岸對跳、新增短程足跡記憶過濾無戰術目的之兩格對跳回頭步，並以山霧高地側翼機動取代純隨機探索。</li>
          <li><strong>手機與桌機首頁大廳全面瘦身</strong>：整合八顆手冊閱讀與下載鈕進「📚 四冊手冊」典藏下載中心彈窗、手機底部模式改採三加二緊湊排布，手機一次清晰顯示五張完整劇本卡！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂十（全套行動動態特效補完・新增四色拆分／無將領縱隊復古軍旅算子）</h3>
        <ul>
          <li><strong>全新繪製四色無將領／拆分縱隊專屬復古軍旅算子</strong>：依與二十二位史實將領完全一致之 1935 年水墨線描肖像畫風，親繪<b>紅色正規軍、黑色游擊隊、藍色正規軍、白色保安團</b>四款專屬軍旅算子，全面套用於拆分分隊與無將領縱隊之<b>地圖真身牌、己方問號圓形角標、行軍滑行殘影、左側縱隊名冊、右側格內檢視器與三區山地戰鬥板</b>！</li>
          <li><strong>全套行動專屬地圖動畫全覆蓋（一動一景、嚴格零作弊）</strong>：偵查掃雷與滲透新增<b>🔍 動態放大鏡巡迴搜尋</b>（空軍偵照同步搭配戰機航線與雷達放大鏡）；構築碉堡、架設浮橋與工兵搶修斷橋新增<b>🔨 揮動鐵鎚敲擊與金光火花</b>；破壞橋渡／焚橋／焚船／火燒輜重顯示<b>🔥 烈焰焚毀</b>；並全面補齊<b>🌫 隱匿佈霧翻湧迷霧、🃏 主動翻牌與示牌歸隊、✂ 拆分分離、🤝 會合整編、⛵ 跨江奪船、🚩 扎西輕裝與城鎮擴紅整補、📯 劇本增援、🔭 偵察兵潛行佈哨、🏆 亮牌宣告光柱、★ 二十二位將領特技頭像橫幅與 ⚡ 主動權易主脈衝</b>！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂九（新增戰場移動與戰鬥軌跡動畫・升級彈出式三區山地戰鬥板與全套攻擊彈道動畫）</h3>
        <ul>
          <li><strong>戰場地圖移動軌跡與動態滑行特效</strong>：每次行軍移動後，地圖自動繪製各組行軍路線的流光虛線軌跡、起點環、方向箭頭與格數標籤，並播放算子沿路平順滑行與落點波紋動畫（敵方未翻開問號嚴格保密、絕不洩密）；遭遇鏡頭外動向時自動平順平移追蹤！</li>
          <li><strong>空襲、偵照、偵查掃雷與黑游擊伏擊戰鬥軌跡動畫</strong>：國軍空襲與高空偵照由最近可用機場劃出拋物線戰機航線飛赴目標格，搭配戰機航跡、轟炸衝擊爆破／雷達掃描波紋與即時浮動戰果標籤；黑游擊伏擊與圍殲開戰同步顯示雙弧斬擊、開戰脈衝與激戰信標！</li>
          <li><strong>全面升級彈出式「三區山地野戰戰鬥板」與逐輪攻擊動畫</strong>：不論單人對局、雙人同機或觀戰模式，開戰皆自動彈出真實川黔山岳底紋三區戰鬥板（含輪次軌、將領頭像、立體木塊、前衛遮蔽／掩護／標定射界徽章與點擊切換集火目標）；每次齊射交火即時於戰鬥板發射紅藍曳光彈道、紅軍近戰穿插拋物線手榴彈、命中震動爆裂星芒、浮動扣塊數字與致命重創特效，並於致命終輪保留結算畫面供完整觀賞與一鍵重播！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂八（全新升級【五代遠見佈局・兩階段分層前瞻】白箱雙腦與【🎖 五代參謀團作戰室】・破除四大盲點、跨代總對決勝率 66.7%）</h3>
        <ul>
          <li><strong>三大底層架構升級，徹底治癒單步反射與原地掃雷偏見</strong>：新增<b> 28 維白箱局面勝率評估器＋零作弊二至三步公開前瞻</b>（即時推演我方連招、對手最強反制與下拍跟進，並改採時序差分演員－評論家架構）、<b>最大值池化兩階段分層決策</b>（24 維五大平等戰略支柱 ➔ 90 維空間遠見戰術頭，消除候選數量淹沒），以及<b>圖論競速步數差、卡橋封喉、兩翼展開、三步佈霧脫身連招</b>！</li>
          <li><strong>凍結實測雙重創紀錄</strong>：五代遠見冠軍腦歷經千二局跨代對稱聯賽自主習得（開局全六頭嚴格全零），於 60 局全十二劇本凍結自弈達成 <b>紅 48.3% 對 藍 51.7%、上限和局 0.0%（100% 自然決勝）</b>；紅方蓋牌率暴增 <b>2.4 倍</b>（4.5% ➔ 11.0%）、藍方無腦掃雷率自 <b>25.1% 劇降至 0.3%</b>！於 192 局嚴格同種子跨四代對決中豪取 <b>128 勝 64 敗 0 和（總勝率 66.7%）</b>，正面以 <b>68.8%</b> 擊潰四代心理腦、<b>81.3%</b> 擊潰二代讀心腦！</li>
          <li><strong>預設換裝五代遠見雙腦・作戰室升級【🎖 五代參謀團】</strong>：紅藍總參謀預設啟用<b>【五代遠見佈局（90 維分層前瞻）】</b>（保留一至四代自由切換混搭）；觀戰解說與「🎖 五代參謀團」同步新增<b>戰略支柱、局面勝率評估、二至三步預想連招</b>與六頭白箱權重透視！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂七（四本正式手冊全面升級「直式護眼大字滿寬圖例」・38 張全彩圖例實印全面拉升至 8.6～15.8 點）</h3>
        <ul>
          <li><strong>徹底移除列印高度壓縮，全部 38 張圖例直式護眼大字翻新</strong>：《正式規則書》（16 張圖例・45 頁）、《新手教學與白箱攻略手冊》（9 張全彩圖例・21 頁對稱雙頁）全面改採寬鬆直式滿寬構圖，實印最小字級由原本 3～5 點拉升至 <b>8.6～15.8 點</b>，與正文同級清晰零瞇眼！</li>
          <li><strong>劇本書 13 張開局佈防圖與四頁玩家幫助卡同步大字強化</strong>：《正式劇本書與將領圖鑑》（33 頁）全套 13 張真實版圖開局圖的標題、地圖目標標籤、機場守軍徽章與四列底欄圖例全面放大至 <b>8.6～12.4 點</b>且零重疊；《玩家幫助卡與戰鬥圖》全表拉升至 <b>8.2～12.8 點</b>並精準維持 4 頁橫式零溢頁！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂六（全套戰場與野戰標記全面盤點・新增 12 款統一畫風專屬插畫標記並接入網頁版與正式規則書圖鑑）</h3>
        <ul>
          <li><strong>全新補齊 12 款缺失插畫標記（全套累計 28 款統一畫風）</strong>：全面盤點版圖工程、機場守軍、動態天象、三區山地野戰與將領狀態所需標記，依與斷橋斷渡、已奪渡船完全一致之銅金圓徽畫風，全新繪製<b>工兵浮橋、機場守軍、紅控停飛、城鎮已補、黔北濃霧、赤水山洪、交戰輪次、致命重創、標定射界、穿插已用、將領陣亡、特技已用</b>共 12 款專屬標記！</li>
          <li><strong>網頁版圖、6 枚舊標記統一刷新與規則書全線換裝</strong>：同步將沿用舊作之<b>永久碉堡、扎西整編、大搬家、情報、紅藍偵察兵</b>共 6 枚標記底牌文字刷新為《赤水情報戰》正式數值（保留原版徽章插畫）；版圖上的<b>紅軍工兵臨時浮橋</b>與<b>機場紅控停飛</b>全面改繪真實插畫標記，城鎮整補後亦自動印上<b>城鎮已補</b>標記，動態雙骰觸發濃霧與山洪時同步於狀態列顯示天象徽章；《正式規則書》（28 款全插畫圖鑑）與《玩家幫助卡＆戰鬥圖》全線同步更新！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂五（全新實戰功能【🎖 四代參謀團作戰室】・隨時開關、自由勾選四代參謀即時獻策與一鍵採納）</h3>
        <ul>
          <li><strong>隨時呼叫「🎖 四代參謀團」即時獻策</strong>：對局中點按頂欄（或手機地圖區）「🎖 參謀團」即可隨時開啟或關閉作戰室面板；涵蓋<b>主行動、奪權／爭權、空白歸隊與三區山地野戰</b>四大決策時刻，嚴格只讀您方公開盤面（零作弊、不洩敵底牌）！</li>
          <li><strong>預設四代全勾選・共識診斷＋聚焦＋一鍵採納</strong>：預設同時聽取<b>一代直覺、二代讀心、三代陽謀與四代以真亂假</b>四位參謀的獨立意見，玩家可隨時自由勾選或取消任一位參謀；頂部即時顯示參謀團高度共識或路線激辯分歧，每張獻策卡均提供白箱主因、讀心預判、<b>📍 地圖聚焦目標格</b>與<b>▶ 一鍵直接採納執行</b>！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂四（全面升級「四代四千八百局白箱總參謀」・解鎖三代反反陽謀與四代「以真亂假」心理戰・十九頁手冊同步擴充）</h3>
        <ul>
          <li><strong>「🧠 雙腦核心」擴充至四代獨立白箱大腦自由混搭</strong>：現可為紅藍兩側獨立切換<b>【一代直覺白箱（56 維）】</b>、<b>【二代一階讀心（64 維）】</b>、<b>【三代反反陽謀（70 維二階遞迴・跨代錦標賽雙稱王）】</b>與預設<b>【四代以真亂假（76 維認知心理欺敵・零和局銳利攻防）】</b>，觀戰解說同步即時播報二階反推與「逆向空城／真假聯動／金蟬脫殼」白箱主因！</li>
          <li><strong>《新手實戰教學與白箱攻略手冊》升級至十九頁九張全彩圖例</strong>：新增第九章與「圖例九」，完整收錄 4,800 局跨四代演化、960 局跨四代凍結總錦標賽勝率矩陣，以及人類「以真亂假」四大招實戰裁判與「以正合、以奇勝」終極口訣！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂三（全新編纂 17 頁《新手實戰教學與白箱心理博弈手冊》・收錄 2,400 局數據剖析、換邊讀心心理戰與 8 張全彩圖例）</h3>
        <ul>
          <li><strong>彙整兩千四百局白箱神經網路實戰紀錄</strong>：綜合一代直覺白箱 1,200 局與二代換邊心智預判 1,200 局（累計 93,277 次行動、4,376 場三區野戰、9,667 次偵查、641 位名將陣亡與 22,665 次即時預判檢驗），提煉出五大普世致勝金律、四大新手假聰明禁忌、65.8% 空白誘餌心理學、換邊讀心與反預判四步博弈、毛蔣雙統帥斬首護駕大翻盤、免骰連打節奏公式、山地野戰紅藍操盤法與十二關循序通關路線圖！</li>
          <li><strong>親繪八張高解析全彩數據與實景版圖圖例</strong>：全手冊採純繁體中文護眼大字排版，同步提供響應式線上圖文版、17 頁可列印手冊與純文字存檔，並全面串接至首頁大廳、戰場頂欄與規則速查視窗！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂二（網頁版全面換裝「千二局白箱心智預判雙腦」・保留跳脫思維變招與即時透明白箱解說）</h3>
        <ul>
          <li><strong>全面汰換舊手寫腳本，換裝零人工偏見之白箱神經網路雙腦</strong>：紅藍雙方電腦預設直接搭載由全零白紙歷經 1,200 局實戰演化的<strong>【心智預判白箱】</strong>（64 維主戰略＋19 維奪爭權＋6 維空白歸隊＋16 維山地野戰，紅腦掛載前世藍腦經驗預判藍方、藍腦掛載前世紅腦經驗預判紅方），並保有<strong>【直覺白箱】</strong>（56 維無預判基準）供雙邊自由切換混搭！</li>
          <li><strong>三檔思維彈性，拒絕死板背譜</strong>：預設採用<strong>【靈活奇謀】</strong>風格（凍結實戰橫跨十二劇本達 50% 紅勝對 47% 藍勝、九成七自然決勝），既具備千二局老練判斷又保留適度「跳脫思維變招」，另可隨時切換「沉穩精算」或「大膽變招」。</li>
          <li><strong>觀戰白箱透明解說與權重透視</strong>：觀戰解說列即時顯示本步最高貢獻的白箱具名理由、跳脫慣性變招標記與敵方下拍讀心預判熱點；點開「🧠 雙腦核心」更可直接檢視雙方大腦學到的核心正負權重鐵律！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版修訂一（千二局白箱壓力測試後・十二劇本精準平衡微調與劇本書開局圖全線同步）</h3>
        <ul>
          <li><strong>修補四大白箱實測破口</strong>：修正劇本 05《苟壩之爭》為等距藍方先手（雙方開局均未佔據 1508 打鼓新場，公平爭奪 11 塊對 12 塊重兵集結）；劇本 01 與 03 改藍方先手並將《川南星火》調校為三黑對三白對稱破霧戰。</li>
          <li><strong>強化雙統帥存活性與輜重分流</strong>：毛澤東軍委縱隊調升至 7 塊、蔣中正行營調升至 6 塊，劇本 07《血戰青槓坡》改由紅一、紅三輕裝開路而軍委與紅五攜帶輜重，大幅提升突圍史詩張力。</li>
          <li><strong>根除中後盤西逃拖和局</strong>：劇本 07～11 同步為藍方增設地圖集結封鎖壓力點、下修紅方過高之重兵集結與單座川南機場門檻，劇本 04 純積分調為 7 分、劇本 12 終極大戰役調為 12 分；十三張真實版圖開局圖與正式劇本書同步更新。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第二版大減法革新（極簡唯一戰損計分、一骰兩用將領戰死、毛澤東與蔣中正統帥進場終局、三檔移動力與十二劇本專屬勝利條件全線重構）</h3>
        <ul>
          <li><strong>砍除十三條雜燴分數，只留唯一純粹戰損計分</strong>：積分型劇本僅計算「移除對方縱隊表 1 顆木塊 ＋1 分」與「一骰兩用擊斃對方指揮將領 ＋2 分」（城市機場警備守軍不計入戰損分數），火燒輜重與增援亦免扣分，機場癱瘓、扎西整編、碉堡防禦全數回歸純戰術實力！</li>
          <li><strong>一骰兩用將領戰死與雙統帥終局鐵律</strong>：縱隊最後 1 顆木塊被移除時，直接比對當次紅藍原始雙骰（攻方骰較大則提供修正之單一指揮將領戰死 ＋2 分，餘將逃生；平手或守方骰大皆逃生）。凡<strong>毛澤東或蔣中正</strong>所在縱隊全滅（無論戰死或逃走），敵方當場直接獲勝！</li>
          <li><strong>蔣中正親臨地圖與極簡三檔位移動力</strong>：蔣中正於《貴陽空城》、《昆明戒嚴》、《四省合圍》獨鎮行營縱隊藏身問號上陣；全部縱隊移動力與問號額度對齊為 1～5 塊／6～10 塊／11 塊以上三檔（紅黑 6／4／3、白軍閥 5／3／2、藍中央 4／3／2），游擊隊與保安團支援無將領配置。</li>
          <li><strong>十二場正式劇本勝利條件與開局布陣全面重造</strong>：涵蓋純戰鬥積分（遵義一）、雙向全破霧與癱瘓機場（赤水一）、指定抵達對全破霧（烏江一）、重兵集結據點（遵義二、烏江三）、輜重血路整編（赤水二）、癱瘓雙機場（赤水三）與三大雙統帥終極決戰（烏江二、金沙三、遵義三）！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十九（全新製作 33 頁《赤水情報戰》正式劇本書、13 張真實版圖開局配置圖例與 22 位史實將領全彩圖鑑）</h3>
        <ul>
          <li><strong>全新 33 頁《赤水情報戰》專屬正式劇本書（零孤行雙頁精裝排版）</strong>：參考《赤水追擊戰》史實引言、戰役場景與按規模由小至大編排，全面改寫為 100% 符合四色雙面問號算子、暗牌洗混、五大機場預設藍守軍、斷橋斷渡與 10 張開放戰區動態任務之專屬戰役典藏本！</li>
          <li><strong>十三張高解析真實版圖開局配置圖例（教學局 00 ＋ 戰役 01 至 12）</strong>：直接取用 375 格真實地形版圖繪製每場劇本的四色開局問號佈放格（含疊放數量角標）、會合點、民團封鎖、斷橋斷渡中點、扎西整編、大搬家輜重、五大機場預設守軍、要點／突圍口／增援點標示與底部清點條；壓軸《劇本 12 四省合圍大戰役》更附右側中路核心區局部放大特寫框！</li>
          <li><strong>收錄二十二位史實將領全彩肖像與特技圖鑑（紅 11 位＋藍 11 位）</strong>：補齊配套規則書預留之將領詳解、省籍特性與組合技示範，並於首頁大廳、戰場頂欄、規則視窗、規則書與玩家幫助卡全線串接線上閱讀與印刷版下載連結。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十八（全新製作四頁橫式玩家幫助卡與實體三區山地野戰戰鬥圖・網站全面接入線上檢視與下載）</h3>
        <ul>
          <li><strong>全新四頁橫式《赤水情報戰》玩家幫助卡與實體戰鬥圖（可雙面列印護貝成兩張桌邊卡）</strong>：<b>第 1 頁（幫助卡正面）</b>收錄九大行動總表、非輪流主動權四結尾與失敗計數／迴避表、四色編制配額、基礎移動力與地形渡口耗費及迷霧鐵律；<b>第 2 頁（幫助卡背面）</b>收錄三種統一偵查表與單格問號修正階梯、空軍空襲／偵察兵／黑游擊伏擊表、整編 10 項與亮牌突圍門檻表、五大機場守軍、動態雙骰天象與完整勝利分計分總表！</li>
          <li><strong>實體三區山地梯隊野戰戰鬥圖（第 3 頁正面）＋ 全套戰鬥表甲至戊（第 4 頁背面）</strong>：戰鬥圖採真實川黔山岳底紋繪製，內建交戰輪次軌、致命重創脫離罰值軌、遠／近／貼近三區紅藍 1:1 實體木塊與將領擺放格、底邊射程速查帶及 30 毫米比例校準尺；背面收錄奇襲與前衛遮蔽規則、3×3 四段射程擲骰交叉速查矩陣、十項火力修正表、統一傷害與致命重創表、紅軍手榴彈穿插表，以及機動掩護與脫離檢定表！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十七（正式規則書擴充至 34 頁 16 張全彩實戰圖例・逐章真實版圖配圖與四連環新手演練）</h3>
        <ul>
          <li><strong>全新加繪 8 張高解析實戰圖例（全書累計 16 張，圖例一至圖例十六順序全配齊）</strong>：取用遊戲真實 375 格地形版圖、四色算子、18 款插畫標記與紅藍雙骰，針對所有核心規則補齊逐章圖解——含<b>四步驟進行循環（圖例二）</b>、<b>奪權放棄／山霧耗迴避衝 9／爭權平手實戰擲骰（圖例五）</b>、<b>真實版圖逐步耗點 0.5／1／2 與赤水河無橋涉水單骰（圖例七）</b>、<b>拆 1 塊高速傘／奪船／浮橋碉堡／突圍阻截（圖例十）</b>、<b>貴陽機場 3 格空襲／偵察兵 2 格佈哨／黑游擊伏擊（圖例十二）</b>、<b>遵義一輪三區野戰奇襲與致命重創全拆解（圖例十四）</b>、<b>五大機場攻堅留駐復飛與雙 1 濃霧／雙 6 山洪天象（圖例十五）</b>，以及<b>新手連續四動真實版圖四連環示範（圖例十六）</b>！</li>
          <li><strong>全載體 100% 同步嵌入圖例</strong>：線上閱讀版規則書、34 頁可列印手冊與純文字規則檔案皆同步嵌入全部 16 張全彩圖例並遞增快取版本至 <code>2.9</code>。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十六（全面重寫為完整實戰正式規則書・補齊怎麼玩、主動權詳解、18 款標記全圖鑑、全套行動修正與四張戰鬥表）</h3>
        <ul>
          <li><strong>全面重構為純規則完整實戰手冊（29 頁無壓縮護眼大字版）</strong>：將劇本配置與 22 位個別史實將領留待另冊《劇本書》，本規則書從「一分鐘看懂怎麼玩、怎麼進行」與「什麼是【主動權】」從零寫起，完整詳述<b>四種主動權結尾（保權／移交／奪權／爭權）</b>、<b>失敗計數與迴避標記</b>、<b>全套 18 款遊戲標記逐一插畫圖鑑</b>、<b>九大行動與 10 項整編子行動完整前置條件與擲骰修正</b>、<b>三種偵查表／空襲表／游擊伏擊表</b>、<b>完整勝利分計分總表</b>與<b>新手連續四動實戰示範</b>！</li>
          <li><strong>補齊並精校三區山地野戰四張核心戰鬥表與圖例八</strong>：徹底修正圖例與文字中舊版命中描述，精確呈現與核心引擎完全一致之<b>四段射程擲骰法（極遠 3 骰取低 2、遠距／近距 2 骰、貼近 3 骰取高 2）</b>、<b>十項火力修正算式</b>、<b>統一傷害與致命重創門檻（9～11 打 1 塊、12+ 打 2 塊）</b>、<b>紅軍手榴彈穿插表</b>、<b>脫離檢定表</b>與完整一輪野戰算例，同步更新網頁快取版本與封底單頁隨身速查表！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十五（正式編撰初版全彩圖解規則書與線上圖文閱讀版・網站全面接入閱讀與下載連結）</h3>
        <ul>
          <li><strong>全新 15 頁全彩精裝《赤水情報戰》正式規則書與圖解手冊</strong>：取用遊戲真實 375 格地形版圖、全套 16 款實體插畫標記與 22 位史實將領肖像，親繪 <b>8 張高解析戰術圖解</b>（四色雙面算子構造、實景地形與機場斷橋、三步驟行軍移動與抽兵拆堆、單格偵查修正階梯與實戰算例、同色清場與主動翻牌、非輪流主動權四種結尾、三區山地梯隊野戰板、全套標記圖鑑與斷橋搶修），並收錄全 22 位將領全彩肖像圖鑑、12 場戰役總覽與封底一頁隨身速查頁！</li>
          <li><strong>網站全面接入「線上閱讀」與「一鍵下載」入口</strong>：無論於首頁劇本大廳、戰場頂部工具列或手機／桌機規則視窗，皆可直接一鍵開啟線上圖文規則書細讀，或直接下載 15 頁全彩正式規則書手冊離線閱讀與列印保存。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十四（三步驟行軍移動新規則：真假面嚴格分流・同格堆疊同走・雙腦電腦大踏步機動升級）</h3>
        <ul>
          <li><strong>全面實裝全新三步驟【2. 行軍移動】規則與兩段式介面</strong>：① 先宣告本次移動的編隊；② 勾選欲啟動的單位（<strong>非問號面已翻開真身嚴禁與問號算子混同啟動</strong>：宣告明牌真身僅單獨移動該支真身；宣告問號編隊可自由勾選任意數量的同色問號，同格不必全選）；③ <strong>同格同時啟動的問號強制綁成堆疊一起移動</strong>（欲拆堆須只勾選部分走出去、其餘留原地），不同格則分別獨立移動，走完立即<strong>移交主動權</strong>！</li>
          <li><strong>徹底修正「電腦不愛移動」並全面升級雙腦機動戰術</strong>：改寫雙腦行軍決策與防原地僵持機制——嚴格遵守真假面分流與同格堆疊同走（實裝「抽兵拆堆金蟬脫殼」、「厚霧整疊推進」、「明牌突擊／撤離」與「佈霧後立即脫身機動」），大幅拉高目標推進、穿插包抄與反包圍機動權重，擺脫過去原地互掃互蓋的呆滯節奏，重現四渡赤水大踏步機動情報戰！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十三（專屬「斷橋斷渡」插畫標記・史實破壞橋樑與工兵搶修行動）</h3>
        <ul>
          <li><strong>專屬「斷橋斷渡」高解析插畫標記精準落位</strong>：取代原本簡易紅叉圓圈，全新繪製與渡船、碉堡同規格之火焚斷橋算子標記（<code>斷橋斷渡／禁止通行</code>），並直接對齊地圖上每座橋樑與渡口之精確座標；點擊任一濱河六角格時，右側「格內算子」同步列出所有鄰接橋渡之即時狀態（完好通車／斷橋斷渡／已奪渡船／封江無船／工兵浮橋）。</li>
          <li><strong>依四渡赤水史實新增【破壞橋渡】與【工兵搶修】一般行動</strong>：重現 1935 年土城燒浮橋、二三四渡反覆拆橋焚渡、吳奇偉砍斷烏江浮橋與金沙江焚船史實！雙方相鄰完好橋渡之縱隊皆可於【3. 整編／會合】主動亮牌<strong>破壞橋渡</strong>（全圖實體標記上限 <b>4 處</b>、同步焚毀已奪渡船、結尾觸發對手<b>奪權</b>）；遭破壞之橋渡亦可由雙方發動<strong>工兵搶修復渡</strong>（赤水河或陳賡指揮兩骰 <b>≥ 6</b>、六大江 <b>≥ 8</b>；成奪權、敗交權），兼顧斷橋戰術與防鎖死！雙腦電腦亦同步習得「過河斷橋阻追」、「焦土封渡」與「工兵搶修通道」戰術。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十二（第九行動統一升級為【9. 主動翻牌】・全面完善快速模擬 1／30／50／100 局與完整過程匯出）</h3>
        <ul>
          <li><strong>第九行動升級為統一的【9. 主動翻牌（掀開算子）】</strong>：主動挑選地圖上任一枚己方問號公開翻面——<b>若是真身即明牌留駐原格</b>（可緊接圍殲、接管已清守軍機場或提供第 2 輪馳援）；<b>若是空白則向對手公開確認為空白後放入任一支同色未滿額存活編隊儲備</b>，兩種結果皆完全不觸發主動權檢定（保留主動權）！雙腦電腦亦已實裝「主動亮牌伏擊／主動亮牌控場」。</li>
          <li><strong>修正並全面升級「⚡ 快速模擬」</strong>：於大廳選取「⚡ 快速模擬」進入後直接開啟批次模擬控制台（不再停滯於靜止畫面），提供 <b>1 局／30 局／50 局／100 局</b> 非同步分批推演與即時進度條，逐局全程記錄每一步決策、戰術意圖、骰點戰報與終局盤面，完成後呈現完整簡易統計、單局過程檢視器，並支援一鍵匯出含全部過程之完整紀錄檔供深度分析！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十一（分隊空白儲備欄・自由歸隊分配・新增第九行動【9. 回收空白】）</h3>
        <ul>
          <li><strong>空白問號改採「分隊獨立儲備欄（受各隊上限約束）」</strong>：真身暴露時絕不從場上回收空白；當空白問號遭敵掃雷撤除時，玩家可自由指定放進任一支尚有空位的同色存活縱隊儲備內。執行【1. 隱匿佈霧】時嚴格僅能投放「本隊儲備」內現有之空白（無儲備則僅孤身蓋牌），左側縱隊名冊即時顯示各隊 <code>儲備空白 現值/上限</code>！</li>
          <li><strong>新增獨立行動【9. 回收空白（示牌歸隊）】</strong>：隨時可將場上己方空白問號<strong>向對手公開翻面確認為空白（防作弊）</strong>後撤離地圖並歸入任一支同色未滿額縱隊儲備，<strong>完全不觸發任何主動權判定（保留主動權）</strong>；雙腦電腦亦已學會先回收遠方閒置空白充實暴露主力儲備，再緊接【1. 隱匿佈霧】帶霧脫身！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂十（五大機場預設藍軍警備守軍 🟦・圍殲奪城與留駐癱瘓機制）</h3>
        <ul>
          <li><strong>機場預設藍軍木塊守軍印繪於格內</strong>：三大省會機場（重慶、貴陽、昆明）開局常駐 <b>3 塊藍木塊（🟦🟦🟦）</b>、川南兩小城機場（瀘州、宜賓）常駐 <b>2 塊藍木塊（🟦🟦）</b>，享首輪城防掩護 −1、死守不退、不佔國軍編制上限。</li>
          <li><strong>沿用【5. 圍殲交戰】攻堅與留駐控制停飛</strong>：紅軍問號進格不自動翻牌（可佯攻誘敵），須主動亮出真身發動【5. 圍殲交戰】打贏全部警備守軍且格內無國軍真身，方正式控制城市（首占 ＋3 勝利分）並癱瘓機場起降；紅軍真身一旦撤離該城或蓋回問號，機場即自動恢復運作！</li>
          <li><strong>紅藍雙腦實裝機場攻防評估</strong>：紅軍電腦會精算機場空偵威脅與守軍 2／3 塊勝算，考量派游擊隊或分兵突襲並留駐看守機場，藍軍電腦亦會在機場失守時主動反撲重開跑道！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂九（未發現真身編隊宣告鐵律・雙腦實裝高速傘攻防與斷傘獵殺）</h3>
        <ul>
          <li><strong>介面與規則書明文化「限宣告尚未被發現真身之同色編隊」</strong>：行軍視窗同步列出已被發現真身而遭鎖定不可假冒的編隊清單，並明確記載「拆 1 塊輕裝分隊計畫若遭偵破，剩餘問號被迫退回慢速主力而拖慢節奏」之核心心理戰例。</li>
          <li><strong>零作弊雙腦全面理解高速宣告傘博弈</strong>：新增四大對應策略——<b>【獵殺高速傘】</b>（偵查優先鎖定暗藏輕裝高速編隊之敵方色系以拖慢對手節奏）、<b>【重張高速傘】</b>（高速編隊暴露時優先蓋回問號恢復全色高速）、<b>【厚霧護盾護傘】</b>（優先替唯一高速編隊疊厚霧），以及分兵前評估敵偵察兵風險以防分兵高速計畫翻車！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂八（宣告編隊統一獲得移動力・徹底移除電腦速度推理）</h3>
        <ul>
          <li><strong>行軍移動回歸實體暗棋原意</strong>：宣告場上任一支尚未暴露之同色編隊後，該色全部問號（無論底牌是空白或重裝真身）<strong>統一直接獲得所宣告編隊之移動力與山地特性</strong>，完全免去記憶問號歸屬的負擔，亦不使移動步距洩露真假；同時一旦對手掀開或殲滅您的輕裝高速分隊，該色問號便無法再借用其高速！</li>
          <li><strong>電腦總參謀同步移除所有移動力推理</strong>：全面刪除速度排除推斷與多餘的控速掩護邏輯，並自公開快照撤除移動消耗欄位；雙方電腦現專注於路線布局、問號密度、公開隱匿格與偵查結果展開純粹情報心理博弈！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂七（主動權三種易手結尾機制與保留機制全面分清）</h3>
        <ul>
          <li><strong>規則書與網頁規則速查表新增「主動權四種結尾機制總對照表」</strong>：將 <b>移交主動權（直接交權・不擲骰歸零）</b>、<b>奪取主動權（奪權・對手二選一領迴避或兩骰衝 9）</b>、<b>爭奪主動權（爭權・強制雙方單骰對拚平手原方保權）</b> 與 <b>保留主動權（保權）</b> 之擲骰公式、基礎保權率、失敗計數、迴避規則與全部觸發行動逐一分列清楚，一眼即明！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂六（拆分／合併改為「爭奪主動權」心理博弈）</h3>
        <ul>
          <li><strong>拆分與合併結尾由「直接交權」改為【爭奪主動權（爭權）】</strong>：分兵或合併雙隊暴露後，雙方擲紅藍單骰爭權（平手原方優先，非主動方加計失敗計數且可消耗迴避標記全力搶權）。保權成功可立即接續【隱匿佈霧】將雙隊與新增空白問號一次化霧鋪開；爭權落敗則面臨對手乘虛痛擊暴露小隊的刺激風險！</li>
          <li><strong>864 局三制對照實驗驗證</strong>：實證【爭奪主動權】兼具戰術張力與嚴謹平衡——既不會如直接交權般毫無連打化霧空間，亦不會如奪權般（96.6% 保權）淪為零風險洗問號漏洞，且小隊自帶首破＋1 分／全殲＋3 分的天然風險制衡！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂五（原版第五版全套規則、版圖插畫標記與進階野戰全面還原）</h3>
        <ul>
          <li><strong>版圖插畫標記全數回歸</strong>：還原原版全套插畫標記——會合點、民團封鎖（全 12 劇本史實配置）、國軍永久碉堡群、扎西整編、已奪渡船、焚毀斷渡紅叉、工兵臨時浮橋與紅藍插畫偵察兵算子！</li>
          <li><strong>補齊原版五大戰略規則與劇本機制</strong>：紅軍工兵架浮橋／拆浮橋、國軍築永久碉堡、城鎮擴紅籌糧／保安團整補、劇本增援調用（黔北游擊支隊、陳賡幹部團、苟壩馬燈新三人團）、民團封鎖觸發情報與奪船 −1、奪船兩骰檢定、黑游擊隊隱密伏擊、二局每 3 輪重整、軍閥省外雙 1 保存實力、自然雙 1 濃霧停飛與雙 6 山洪暴漲、攻佔機場癱瘓得分、偵察兵驅逐回收、奪權／爭權消耗迴避與失敗計數累積，以及劇本 9 火燒輜重、劇本 11 焚船斷渡與吳奇偉烏江砍橋事件。</li>
          <li><strong>三區山地野戰板升級為第五版完整版</strong>：補回前衛遮蔽線、紅軍近戰穿插手榴彈突擊、致命重創、標定射界（＋1）、第 2 輪同格友軍馳援、慢速先動機動與山地掩護、迴避局部撤離，並全面教會零作弊雙腦電腦運用。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂四（二十二位史實將領頭像與特殊能力全面回歸）</h3>
        <ul>
          <li><strong>完整恢復 22 位史實將領頭像顯示</strong>：補齊全部 22 位將領頭像路徑並修正網址編碼，現於版圖暴露真身算子、己方暗中真身問號圓形角標（對敵完全保密）、左側縱隊名冊、格內算子檢視器與山地野戰板皆清晰呈現歷史將領頭像與戰術值！</li>
          <li><strong>全面實裝 22 位將領主動與被動特殊能力</strong>：涵蓋毛澤東【四渡奇謀】、周恩來【全軍統籌】、朱德【總座督戰】、林彪【神速先鋒】自動奪權與跨河急行、彭德懷【橫刀立馬】、董振堂【殿後鐵盾】自動擋傷與脫離加值、羅炳輝【烏江空城計】、陳賡【奇襲奪船】、曾希聖【二局破密】、徐策【竹海伏擊】、黔北支隊【拆橋擾敵】、蔣介石【全軍督整】、薛岳【伯陵合圍】、周渾元【烏龜殼築碉】、吳奇偉【急進猛攻】、上官雲相【強行急進】、郭勛祺【川境悍將】、潘佐／廖澤【封江收船／沿江戒嚴】、王家烈【黔軍急退】、孫渡【輕騎脫困】與何鍵【湘西鐵壁】，並整合進零作弊雙腦電腦總參謀實戰推演！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂三（固定縱隊編制、自由分一塊交權與偵察兵強化）</h3>
        <ul>
          <li><strong>固定縱隊上限 ＆ 自由拆一塊即交權</strong>：實裝各色實體縱隊槽位上限（紅 5／黑 2／藍 3／白 6，地方保安團限 1 支，單方總數上限 8 支）；整編介面提供「拆 1 塊／拆 2 塊／對半」按鈕並即時顯示問號增幅；拆分或合併時雙隊暴露且<strong>立即交換主動權</strong>，重現敵前分兵的真實風險；奪回主動權後一次【隱匿佈霧】可將同格同色暴露部隊一併蓋回。</li>
          <li><strong>偵察兵智能移防與免費伏哨</strong>：優先移防遠離戰線之閒置偵察兵、敵問號尚在兩格外時自動善用空地首派免交主動權架設【免費伏哨截情】；經 288 局嚴格對稱盲測實證，偵察兵系統單獨貢獻 <b>＋8.0%</b> 勝率（53.1% 對 45.1%），電腦新版整體並以 <b>50.3% 對 47.6%</b> 優於前版，且懂得僅於後方安全時才謹慎分兵、避免靠敵送頭。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂二（空白疑兵實質代價 ＆ 盲測實證強化電腦大腦）</h3>
        <ul>
          <li><strong>翻出空白疑兵不再免費保權連打</strong>：偵查擲出 11 以上若翻出敵方真實縱隊照常保留主動權，但若翻出的是「空白疑兵」則撤除後強制改為雙方爭奪主動權（爭權），讓疑兵誘餌真正能打斷對手連攻節奏；另國軍發動奪權成功阻截紅軍戰略突圍獲得 ＋2 勝利分。</li>
          <li><strong>電腦主動心理干擾實戰調校</strong>：修正過度派孤單空白送頭與行軍搶佔抽樣權重的盲點，並導入期望值偵查評分；經 144 局同種子換邊盲測實證以 <b>55.6% 對 43.1%</b> 勝過初版電腦、偵查命中率升至 <b>84.4%</b> 且少踩 236 次空白陷阱！</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版修訂一（主動心理干擾雙腦大升級・手機介面優化）</h3>
        <ul>
          <li><strong>雙邊零作弊主動心理干擾大腦</strong>：實裝五大欺敵干擾戰術——<b>【空白拉網助搜】</b>（調派空白問號壓進敵格白賺同格己方算子 ＋1）、<b>【厚霧護盾】</b>（真身遇空偵或逼近時自動調集空白合流同格疊至 −3 護盾）、<b>【金蟬脫殼分頭跑】</b>、<b>【燈下黑空城計】</b>（空白狂奔釣魚、真身按兵不動）與<b>【控速掩護】</b>（刻意宣告慢速主力封鎖對手速度推理），觀戰模式即時標示心理戰術徽章與背後意圖！</li>
          <li><strong>手機動態可視區與觀戰介面優化</strong>：底部行動列緊貼頁籤上方絕不遭遮擋，觀戰解說面板新增「收合／展開」鈕。</li>
        </ul>
        <h3 style="color:var(--brass-bright);">第一版初版（全新算子暗棋情報系統首發）</h3>
        <ul>
          <li>獨立新建《赤水情報戰》專案（完全保留原木條版《赤水追擊戰》不動），重繪專屬版圖圖框與四色雙面問號算子圖例。</li>
          <li>實裝四色獨立雙面問號算子（紅正規、黑游擊 4 枚、藍中央、白軍閥與地方保安團 4 枚）、同格隱匿佈霧、宣告縱隊集體／分路行軍與三大主動暴露時機。</li>
          <li>取消接觸表，合併為統一目標九以上之三種偵查表，實裝「單格敵問號 ＋3 至 −3 ＋ 同格己方算子 ＋1」與「同色全真身暴露清場」。</li>
          <li>內建十二場戰役劇本、專屬十步互動教學、零作弊貝葉斯心理推理雙腦電腦對手、三視角觀戰解說、同機雙人遮牌與百局平衡實驗室。</li>
        </ul>
      </div>
    `);
    $("mClose").onclick = closeModal;
  }

  function openAiConfigModal() {
    const renderSideBox = (side, emoji, title) => {
      const curCore = AI.coreBySide[side];
      const curStyle = AI.styleBySide[side];
      const sum = AI.getWhiteBoxSummary(side);
      const fmtW = (it, pos) =>
        `<span style="display:inline-block;padding:2px 7px;margin:2px 4px 2px 0;border-radius:6px;font-size:12px;background:${
          pos ? "rgba(92,184,116,0.16);color:#9ee6b0;border:1px solid rgba(92,184,116,0.35)" : "rgba(217,83,79,0.16);color:#f5a3a1;border:1px solid rgba(217,83,79,0.35)"
        };">${it.name}（${it.w >= 0 ? "＋" : "－"}${Math.abs(it.w).toFixed(2)}）</span>`;
      const extraHeadsHtml =
        sum.macroTopPositive && sum.macroTopPositive.length > 0
          ? `<div style="margin-top:3px;"><b style="color:#ffd884;">支柱遠見鐵律（${sum.dimMacro} 維）：</b>${sum.macroTopPositive.map((it) => fmtW(it, true)).join("")}</div>` +
            (sum.valueTopPositive && sum.valueTopPositive.length > 0
              ? `<div style="margin-top:3px;"><b style="color:#8fd3ff;">局面勝率鐵律（${sum.dimValue} 維）：</b>${sum.valueTopPositive.map((it) => fmtW(it, true)).join("")}</div>`
              : "")
          : "";
      return `
        <div class="hex-card" style="display:flex;flex-direction:column;gap:8px;">
          <div style="font-weight:800;font-size:14.5px;color:var(--brass-bright);">${emoji} ${title}（目前：${AI.getCoreLabel(side)}）</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:12.5px;color:var(--muted);min-width:68px;">大腦世代：</span>
            <button class="${curCore === "foresight" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-core="foresight">五代遠見佈局（預設・90維分層前瞻）</button>
            <button class="${curCore === "psych" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-core="psych">四代以真亂假（76維心理戰）</button>
            <button class="${curCore === "tom2" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-core="tom2">三代反反陽謀（70維二階反推）</button>
            <button class="${curCore === "tom" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-core="tom">二代一階讀心（64維換邊讀心）</button>
            <button class="${curCore === "base" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-core="base">一代直覺白箱（56維無預判）</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:12.5px;color:var(--muted);min-width:68px;">思維彈性：</span>
            <button class="${curStyle === "steady" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-style="steady">沉穩精算</button>
            <button class="${curStyle === "creative" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-style="creative">靈活奇謀（預設・適度變招）</button>
            <button class="${curStyle === "bold" ? "btn-brass" : "btn-outline"}" data-ai-side="${side}" data-ai-style="bold">大膽變招（跳脫思維）</button>
          </div>
          <div style="font-size:12px;color:var(--muted);border-top:1px solid rgba(255,255,255,0.08);padding-top:6px;">
            <div style="margin-bottom:3px;color:var(--ink-dim);">🔍 白箱權重透視（${sum.coreDesc}・歷練 ${sum.gamesLearned} 局・${sum.dimMain} 維戰術頭）：</div>
            <div><b style="color:#9ee6b0;">偏好鐵律：</b>${sum.topPositive.map((it) => fmtW(it, true)).join("")}</div>
            <div style="margin-top:3px;"><b style="color:#f5a3a1;">迴避鐵律：</b>${sum.topNegative.map((it) => fmtW(it, false)).join("")}</div>
            ${extraHeadsHtml}
          </div>
        </div>
      `;
    };

    openModal(`
      <div class="modal-hdr"><h2>🧠 六千局五代白箱神經網路・雙腦總參謀核心</h2><button class="btn-outline" id="mClose">完成</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
        <p style="margin:0;color:var(--muted);line-height:1.6;">
          紅藍五代大腦皆由<strong>全零白紙起步、零人工評分偏見</strong>，歷經累計 <strong>6,000 局</strong>自主演化與跨代總對決檢驗定型，全程嚴格隔離敵方問號底牌！預設啟用具備<b>28 維勝率評估、五大戰略支柱與二至三步公開前瞻</b>的<b>【五代遠見佈局】</b>，亦可自由為紅藍兩側獨立混搭一至四代大腦！
        </p>
        ${renderSideBox("red", "🔴", "紅方白箱總參謀")}
        ${renderSideBox("kmt", "🔵", "藍方白箱總參謀")}
      </div>
    `);
    $("mClose").onclick = closeModal;
    document.querySelectorAll("[data-ai-core]").forEach((btn) => {
      btn.onclick = () => {
        AI.setCore(btn.getAttribute("data-ai-side"), btn.getAttribute("data-ai-core"));
        openAiConfigModal();
      };
    });
    document.querySelectorAll("[data-ai-style]").forEach((btn) => {
      btn.onclick = () => {
        AI.setStyle(btn.getAttribute("data-ai-side"), btn.getAttribute("data-ai-style"));
        openAiConfigModal();
      };
    });
  }

  function stripHtmlTags(str) {
    return String(str || "")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  let activeBatchCancel = null;

  function openBalanceLabModal(defaultScNum = null) {
    if (activeBatchCancel) {
      activeBatchCancel();
      activeBatchCancel = null;
    }
    const rawSc = defaultScNum != null ? Number(defaultScNum) : ENG.state ? ENG.state.scenarioNum || 1 : 1;
    const curSc = rawSc >= 1 && rawSc <= 12 ? rawSc : 1;
    const scOptions = DATA.scenarios
      .filter((s) => s.num >= 1)
      .map(
        (s) =>
          `<option value="${s.num}" ${s.num === curSc ? "selected" : ""}>#${String(s.num).padStart(2, "0")} ${s.code}｜${s.title}</option>`
      )
      .join("");

    openModal(`
      <div class="modal-hdr"><h2>⚡ 快速模擬控制台（1／30／50／100 局・全程記錄）</h2><button class="btn-outline" id="mClose">關閉</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;">選擇戰役劇本與模擬局數，以零作弊雙腦自動完成多局推演，<strong>完整記錄每一局每一步行動、戰術意圖、擲骰與戰報</strong>，完成後提供統計總表、單局過程回顧，並可一鍵匯出完整過程紀錄檔供分析。</p>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <label for="simScSelect" style="font-weight:800;color:var(--brass-bright);">模擬劇本：</label>
          <select id="simScSelect" style="flex:1;min-width:220px;padding:7px 10px;border-radius:8px;background:var(--bg-card);color:var(--ink);border:1.5px solid var(--border);font-size:13.5px;">
            ${scOptions}
          </select>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-outline btn-sim-run" data-n="1" style="padding:9px 14px;">⚡ 模擬 1 局</button>
          <button class="btn-brass btn-sim-run" data-n="30" style="padding:9px 14px;">⚡ 模擬 30 局</button>
          <button class="btn-brass btn-sim-run" data-n="50" style="padding:9px 14px;">⚡ 模擬 50 局</button>
          <button class="btn-crimson btn-sim-run" data-n="100" style="padding:9px 14px;">⚡ 模擬 100 局</button>
          <button class="btn-outline hidden" id="btnSimAbort" style="padding:9px 14px;border-color:#ff6e5e;color:#ffb4a2;">⏹ 中止模擬</button>
        </div>
        <div id="simResultBox" class="hex-card" style="min-height:130px;">請點選上方 <b>1 局／30 局／50 局／100 局</b> 開始快速模擬…</div>
      </div>
    `);
    $("mClose").onclick = () => {
      if (activeBatchCancel) {
        activeBatchCancel();
        activeBatchCancel = null;
      }
      closeModal();
    };
    document.querySelectorAll(".btn-sim-run").forEach((btn) => {
      btn.onclick = () => {
        const pickedSc = Number($("simScSelect").value) || curSc;
        runInBrowserBatchSim(pickedSc, Number(btn.getAttribute("data-n")));
      };
    });
  }

  function runInBrowserBatchSim(scNum, count) {
    if (activeBatchCancel) {
      activeBatchCancel();
      activeBatchCancel = null;
    }
    const box = $("simResultBox");
    const abortBtn = $("btnSimAbort");
    const runBtns = [...document.querySelectorAll(".btn-sim-run")];
    runBtns.forEach((b) => (b.disabled = true));
    if (abortBtn) abortBtn.classList.remove("hidden");

    let cancelled = false;
    activeBatchCancel = () => {
      cancelled = true;
    };
    if (abortBtn) {
      abortBtn.onclick = () => {
        cancelled = true;
        abortBtn.classList.add("hidden");
        runBtns.forEach((b) => (b.disabled = false));
        box.innerHTML = `<div style="color:#ffb4a2;font-weight:800;">⏹ 已中止快速模擬。您可以重新點選局數再次執行。</div>`;
      };
    }

    const scObj = DATA.scenarios.find((s) => s.num === scNum) || DATA.scenarios[1];
    const simEng = new window.IntelEngineClass();
    const games = [];
    const actionsTotal = {};
    const tacticsTotal = {};
    let redW = 0,
      kmtW = 0,
      draws = 0;
    let sumActions = 0,
      sumRedVp = 0,
      sumKmtVp = 0;
    let sumReconRed = 0,
      sumReconHitRed = 0,
      sumReconKmt = 0,
      sumReconHitKmt = 0;
    let totalWipes = 0,
      totalBattles = 0,
      totalAirAssaults = 0,
      totalAirCaps = 0,
      totalOwnReveals = 0,
      totalBlanksRecalled = 0;

    let done = 0;
    const chunkSize = count >= 50 ? 2 : 1;

    const renderProgress = () => {
      const pct = Math.round((done / count) * 100);
      box.innerHTML = `
        <div style="font-weight:800;color:var(--brass-bright);margin-bottom:6px;">
          <span class="hourglass-spin">⏳</span> 正在執行快速模擬：劇本 #${String(scNum).padStart(2, "0")}《${scObj.title}》｜進度 <b>${done} / ${count} 局</b>（${pct}%）
        </div>
        <div style="width:100%;height:12px;border-radius:6px;background:rgba(255,255,255,0.1);overflow:hidden;margin-bottom:6px;">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#c8382e,#e4b457);transition:width 0.12s;"></div>
        </div>
        <div style="font-size:12.5px;color:var(--muted);">目前累計：🔴 紅勝 ${redW} ｜ 🔵 藍勝 ${kmtW} ｜ 和局 ${draws}（全程步驟與戰報即時錄製中…）</div>
      `;
    };

    const runOneGame = (idx) => {
      const seed = 2000 + scNum * 1000 + idx;
      simEng.loadScenario(scNum, { mode: "fast", seed });
      const timeline = [];
      let lastCapturedLogSeq = simEng.state.logs.length ? simEng.state.logs[0].seq : 0;

      // Capture opening setup log
      const openingLogs = [...simEng.state.logs]
        .reverse()
        .map((l) => ({ seq: l.seq, tag: l.tag, side: l.side, text: stripHtmlTags(l.html) }));

      let guard = 0;
      while (!simEng.state.ended && guard < 220) {
        const stepNo = guard + 1;
        const actorBefore = simEng.state.initiative;
        const res = AI.step(simEng);
        const stNow = simEng.state;
        const c = stNow.lastCommentary || null;

        // Collect all new engine logs emitted during this step in chronological order
        const newLogs = stNow.logs
          .filter((l) => l.seq > lastCapturedLogSeq)
          .reverse()
          .map((l) => ({ seq: l.seq, tag: l.tag, side: l.side, text: stripHtmlTags(l.html) }));
        if (stNow.logs.length && stNow.logs[0].seq > lastCapturedLogSeq) {
          lastCapturedLogSeq = stNow.logs[0].seq;
        }

        const tTag = (res && res.tacticTag) || (c && c.tacticTag) || "";
        if (tTag) tacticsTotal[tTag] = (tacticsTotal[tTag] || 0) + 1;

        timeline.push({
          step: stepNo,
          actor: c ? c.side : actorBefore,
          actionCode: (res && res.action) || "",
          actionName: c ? c.actionName : "",
          tacticTag: tTag,
          choice: c ? c.choiceText : "",
          purpose: c ? c.purposeText : "",
          initiativeAfter: stNow.initiative,
          failureCountAfter: stNow.failureCount,
          vpAfter: { red: stNow.vp.red, kmt: stNow.vp.kmt },
          events: newLogs,
        });
        guard++;
      }

      const st = simEng.state;
      const winner = st.winner || (st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : "draw");
      if (winner === "red") redW++;
      else if (winner === "kmt") kmtW++;
      else draws++;

      sumActions += st.actionCount;
      sumRedVp += st.vp.red;
      sumKmtVp += st.vp.kmt;
      sumReconRed += st.stats.reconTotal.red;
      sumReconHitRed += st.stats.reconHits.red;
      sumReconKmt += st.stats.reconTotal.kmt;
      sumReconHitKmt += st.stats.reconHits.kmt;
      totalWipes += st.stats.fullColorWipes.red + st.stats.fullColorWipes.kmt;
      totalBattles += st.stats.battlesFought;
      totalAirAssaults += (st.stats.airbaseAssaults && st.stats.airbaseAssaults.total) || 0;
      totalAirCaps += (st.stats.airbasesCaptured && st.stats.airbasesCaptured.total) || 0;
      totalOwnReveals += (st.stats.ownReveals && (st.stats.ownReveals.red + st.stats.ownReveals.kmt)) || 0;
      totalBlanksRecalled += (st.stats.blanksRecalled && (st.stats.blanksRecalled.red + st.stats.blanksRecalled.kmt)) || 0;
      for (const [k, v] of Object.entries(st.stats.actionsByType || {})) {
        actionsTotal[k] = (actionsTotal[k] || 0) + v;
      }

      games.push({
        gameIndex: idx + 1,
        seed,
        winner,
        endReason: st.endReason || "達模擬上限結算",
        totalSteps: timeline.length,
        actionCount: st.actionCount,
        finalVp: { red: st.vp.red, kmt: st.vp.kmt },
        vpBreakdown: st.vpBreakdown,
        doctrines: { red: AI.doctrineBySide.red.name, kmt: AI.doctrineBySide.kmt.name },
        openingLogs,
        stats: st.stats,
        finalUnits: st.units.map((u) => ({
          id: u.id,
          name: u.name,
          side: u.side,
          color: u.color,
          hex: u.hex,
          cubes: u.cubes,
          revealed: u.revealed,
          eliminated: u.eliminated,
          completed: u.completed,
          blankReserve: u.blankReserve || 0,
        })),
        finalAirbaseGarrisons: Object.fromEntries(
          Object.entries(st.airbaseGarrisons || {}).map(([hx, g]) => [hx, { name: g.name, cubes: g.cubes, maxCubes: g.maxCubes }])
        ),
        timeline,
      });
    };

    const finishRender = () => {
      activeBatchCancel = null;
      if (abortBtn) abortBtn.classList.add("hidden");
      runBtns.forEach((b) => (b.disabled = false));

      const rPct = Math.round((redW / count) * 100);
      const kPct = Math.round((kmtW / count) * 100);
      const dPct = Math.round((draws / count) * 100);
      const hitRedPct = sumReconRed > 0 ? Math.round((sumReconHitRed / sumReconRed) * 100) : 0;
      const hitKmtPct = sumReconKmt > 0 ? Math.round((sumReconHitKmt / sumReconKmt) * 100) : 0;

      const exportPayload = {
        meta: {
          game: "赤水情報戰",
          version: "2.2",
          exportedAt: new Date().toISOString(),
          scenarioNum: scNum,
          scenarioCode: scObj.code,
          scenarioTitle: scObj.title,
          totalGames: count,
          redCore: AI.getCoreLabel("red"),
          kmtCore: AI.getCoreLabel("kmt"),
        },
        summary: {
          redWins: redW,
          kmtWins: kmtW,
          draws,
          redWinRatePct: rPct,
          kmtWinRatePct: kPct,
          avgActions: Number((sumActions / count).toFixed(2)),
          avgRedVp: Number((sumRedVp / count).toFixed(2)),
          avgKmtVp: Number((sumKmtVp / count).toFixed(2)),
          redReconHitPct: hitRedPct,
          kmtReconHitPct: hitKmtPct,
          totalWipes,
          totalBattles,
          totalAirbaseAssaults: totalAirAssaults,
          totalAirbasesCaptured: totalAirCaps,
          totalOwnReveals,
          totalBlanksRecalled,
          actionsByType: actionsTotal,
          tacticsByTag: tacticsTotal,
        },
        games,
      };

      const actNameZh = {
        hide: "隱匿佈霧",
        move: "行軍移動",
        recon: "實兵偵查",
        air_recon: "空軍偵照",
        infiltrate: "滲透偵查",
        engage: "圍殲野戰",
        scout: "偵察兵",
        objective: "亮牌目標",
        flip_own: "主動翻牌",
        reorg: "戰略整編",
        reorg_split: "分兵整編",
        reorg_merge: "合兵整編",
        reinforce: "調用增援",
        leader_skill: "將領特技",
        air_strike: "空襲轟炸",
        guerrilla_ambush: "游擊伏擊",
        recruit: "城鎮擴紅整補",
        pillbox: "構築碉堡",
        pontoon: "架設浮橋",
        destroy_bridge: "破壞橋渡",
        repair_bridge: "搶修斷橋",
      };
      const topActsHtml = Object.entries(actionsTotal)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([k, v]) => `<span class="buff-pill">${actNameZh[k] || k}：${v}</span>`)
        .join(" ");

      const gameOpts = games
        .map(
          (g) =>
            `<option value="${g.gameIndex - 1}">第 ${g.gameIndex} 局｜${g.winner === "red" ? "🔴 紅勝" : g.winner === "kmt" ? "🔵 藍勝" : "⚪ 和局"}（紅 ${g.finalVp.red}：藍 ${g.finalVp.kmt}・共 ${g.totalSteps} 步）</option>`
        )
        .join("");

      box.innerHTML = `
        <div style="font-weight:800;color:var(--brass-bright);font-size:15px;margin-bottom:8px;">
          ✅ 快速模擬完成：劇本 #${String(scNum).padStart(2, "0")}《${scObj.title}》（共 ${count} 局・全程已記錄）
        </div>
        <table class="rules-table" style="margin-bottom:8px;">
          <tr><th>統計指標</th><th>數值結果</th></tr>
          <tr><td>勝敗分布</td><td>🔴 紅方勝 <b>${redW}</b> 局（<b>${rPct}%</b>）｜🔵 藍方勝 <b>${kmtW}</b> 局（<b>${kPct}%</b>）｜和局 <b>${draws}</b>（${dPct}%）</td></tr>
          <tr><td>場均得分與節奏</td><td>平均紅 <b>${(sumRedVp / count).toFixed(1)}</b> 分對藍 <b>${(sumKmtVp / count).toFixed(1)}</b> 分｜場均行動 <b>${(sumActions / count).toFixed(1)}</b> 次</td></tr>
          <tr><td>偵查掃雷命中率</td><td>紅方 <b>${hitRedPct}%</b>（${sumReconHitRed}/${sumReconRed}）｜藍方 <b>${hitKmtPct}%</b>（${sumReconHitKmt}/${sumReconKmt}）</td></tr>
          <tr><td>關鍵戰況總計</td><td>全色清場 <b>${totalWipes}</b> 次｜山地野戰 <b>${totalBattles}</b> 次｜強攻機場 <b>${totalAirAssaults}</b> 次（癱瘓 <b>${totalAirCaps}</b> 次）</td></tr>
          <tr><td>主動翻牌統計</td><td>翻開真身 <b>${totalOwnReveals}</b> 次｜示牌收回空白 <b>${totalBlanksRecalled}</b> 次</td></tr>
        </table>
        <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">${topActsHtml}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
          <button class="btn-crimson" id="btnDlSim" style="padding:10px 16px;font-size:14px;">⬇ 匯出完整過程資料檔（共 ${count} 局逐步驟紀錄）</button>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:8px;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px;">
            <span style="font-weight:800;color:var(--brass-bright);font-size:13px;">📜 單局完整過程檢視：</span>
            <select id="simGamePreviewSel" style="flex:1;min-width:200px;padding:5px 8px;border-radius:6px;background:var(--bg-panel);color:var(--ink);border:1px solid var(--border);font-size:12.5px;">
              ${gameOpts}
            </select>
          </div>
          <div id="simGamePreviewLog" style="max-height:200px;overflow-y:auto;background:rgba(0,0,0,0.28);border-radius:8px;padding:8px;font-size:12px;line-height:1.55;"></div>
        </div>
      `;

      const renderGamePreview = (gIdx) => {
        const g = games[gIdx];
        const pre = $("simGamePreviewLog");
        if (!g || !pre) return;
        pre.innerHTML =
          `<div style="color:var(--brass-bright);font-weight:800;margin-bottom:4px;">第 ${g.gameIndex} 局（種子 ${g.seed}｜紅派別：${g.doctrines.red}・藍派別：${g.doctrines.kmt}｜結局：${g.endReason}）</div>` +
          g.timeline
            .map(
              (s) =>
                `<div style="margin-bottom:4px;border-bottom:1px dashed rgba(255,255,255,0.08);padding-bottom:3px;">
                  <b>第 ${s.step} 步［${s.actor === "red" ? "🔴紅" : "🔵藍"}・${s.actionName || s.actionCode}${s.tacticTag ? `｜${s.tacticTag}` : ""}］</b>
                  ${s.choice || ""} <span style="color:var(--muted);">（紅${s.vpAfter.red}:藍${s.vpAfter.kmt}）</span>
                  ${s.events && s.events.length ? `<div style="color:#d6cbb8;padding-left:10px;">${s.events.map((e) => `• [${e.tag}] ${e.text}`).join("<br/>")}</div>` : ""}
                </div>`
            )
            .join("");
      };
      renderGamePreview(0);
      $("simGamePreviewSel").onchange = (e) => renderGamePreview(Number(e.target.value) || 0);

      $("btnDlSim").onclick = () => {
        const jsonText = JSON.stringify(exportPayload, null, 2);
        const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `赤水情報戰_劇本${String(scNum).padStart(2, "0")}_${count}局完整過程紀錄.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      };
    };

    const stepChunk = () => {
      if (cancelled) return;
      const target = Math.min(count, done + chunkSize);
      while (done < target) {
        runOneGame(done);
        done++;
      }
      if (done < count) {
        renderProgress();
        setTimeout(stepChunk, 0);
      } else {
        finishRender();
      }
    };

    renderProgress();
    setTimeout(stepChunk, 10);
  }

  function openDebriefModal() {
    const st = ENG.state;
    if (!st) return;
    openModal(`
      <div class="modal-hdr"><h2>🏆 戰後情報結算簡報</h2><button class="btn-outline" id="mClose">關閉</button></div>
      <div class="modal-body">
        <div class="hex-card" style="text-align:center;">
          <div style="font-size:20px;font-weight:800;color:var(--brass-bright);">${st.ended ? st.endReason : "戰局進行中即時戰績"}</div>
          <div style="font-size:15px;margin-top:6px;color:var(--ink-dim);">${
            st.scenario && st.scenario.structured && st.scenario.structured.victory ? st.scenario.structured.victory.summary : ""
          }</div>
          <div style="font-size:17px;margin-top:8px;">🔴 紅方戰損積分 <b>${st.vp.red}</b> ｜ 🔵 藍方戰損積分 <b>${st.vp.kmt}</b>${
            st.deadLeaders && st.deadLeaders.size ? ` ｜ ☠ 陣亡將領：<b>${[...st.deadLeaders].join("、")}</b>` : ""
          }</div>
        </div>
        <table class="rules-table">
          <tr><th>統計項目</th><th>紅方</th><th>藍方</th></tr>
          <tr><td>偵查掃雷命中 ／ 總次</td><td>${st.stats.reconHits.red} / ${st.stats.reconTotal.red}</td><td>${st.stats.reconHits.kmt} / ${st.stats.reconTotal.kmt}</td></tr>
          <tr><td>掃掉敵空白問號</td><td>${st.stats.blanksSwept.red}</td><td>${st.stats.blanksSwept.kmt}</td></tr>
          <tr><td>揪出敵真實縱隊</td><td>${st.stats.realsRevealed.red}</td><td>${st.stats.realsRevealed.kmt}</td></tr>
          <tr><td>觸發同色全揭清場</td><td>${st.stats.fullColorWipes.red}</td><td>${st.stats.fullColorWipes.kmt}</td></tr>
          <tr><td>發動隱匿佈霧次數</td><td>${st.stats.hidesUsed.red}</td><td>${st.stats.hidesUsed.kmt}</td></tr>
        </table>
      </div>
    `);
    $("mClose").onclick = closeModal;
  }

  // ==================== SPECTATOR HUD, TUTORIAL COACH & AI LOOP ====================

  function renderSpectatorHud(st) {
    const el = $("spectatorHud");
    if (!el || !st) return;
    const isRemote = st.mode === "remote_spectator";
    if (st.mode !== "spectator" && st.mode !== "fast" && !isRemote) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    el.classList.toggle("spec-collapsed", Boolean(UI.specCollapsed));
    const c = st.lastCommentary;
    const lastDiceLog = st.logs.find((l) => l.diceHtml);
    const allowGod = !isRemote || st.remoteViewerRole === "god";
    const sNet = NET && NET.isActive() ? NET.getSummary() : null;
    const hdrTitle = isRemote
      ? `📡 遠端觀戰（房號 ${sNet ? sNet.roomCode : "------"}）`
      : sNet && sNet.role === "host_broadcast"
      ? `📺 電腦直播房 ${sNet.roomCode}（👁${sNet.spectatorCount}）`
      : "👁 觀戰視角";

    const viewBtnsHtml = allowGod
      ? `
          <button class="spec-view-btn${UI.spectatorView === "god" ? " active" : ""}" data-sv="god">上帝</button>
          <button class="spec-view-btn${UI.spectatorView === "red" ? " active" : ""}" data-sv="red">紅霧</button>
          <button class="spec-view-btn${UI.spectatorView === "kmt" ? " active" : ""}" data-sv="kmt">藍霧</button>
          <button class="spec-view-btn${UI.spectatorView === "blind" ? " active" : ""}" data-sv="blind">雙盲</button>
          <button class="spec-view-btn" id="btnSpecCollapse">${UI.specCollapsed ? "展開 ▼" : "收合 ▲"}</button>
        `
      : `
          <span class="unit-badge badge-hidden">🌫 雙盲迷霧</span>
          <button class="spec-view-btn" id="btnSpecCollapse">${UI.specCollapsed ? "展開 ▼" : "收合 ▲"}</button>
        `;

    const idleLine = isRemote
      ? sNet && sNet.roomKind === "broadcast"
        ? "已連線至電腦對決直播房，畫面將隨主播推演即時同步更新！"
        : allowGod
        ? "已連線至跨機對戰房（房主已開放上帝與雙霧視角切換），同步觀看雙方實況！"
        : "已連線至跨機對戰房（雙盲迷霧模式，雙方未翻開問號嚴格保密以防報牌）。"
      : "點擊下方「單步推演」或「自動推演」觀看零作弊雙腦心理情報戰！";

    el.innerHTML = `
      <div class="spec-hdr">
        <span style="font-weight:800;color:var(--brass-bright);">${hdrTitle}</span>
        <div class="spec-view-btns">${viewBtnsHtml}</div>
      </div>
      <div class="spec-body">
        ${
          c
            ? `<p>${
                c.tacticTag ? `<span class="unit-badge badge-hidden" style="margin-right:6px;">🎭 ${c.tacticTag}</span>` : ""
              }<b>【${c.side === "red" ? "🔴 紅方" : "🔵 藍方"}・${c.doctrine}｜${c.actionName}】</b>${c.choiceText}</p>
               <p style="color:var(--muted);"><b>戰術意圖：</b>${c.purposeText}</p>`
            : `<p>${idleLine}</p>`
        }
        ${lastDiceLog ? `<div style="margin-top:6px;">最近擲骰：${lastDiceLog.diceHtml}</div>` : ""}
      </div>
    `;
    el.querySelectorAll(".spec-view-btn[data-sv]").forEach((b) => {
      b.onclick = () => {
        UI.spectatorView = b.getAttribute("data-sv");
        renderAll();
      };
    });
    if ($("btnSpecCollapse")) {
      $("btnSpecCollapse").onclick = () => {
        UI.specCollapsed = !UI.specCollapsed;
        renderAll();
      };
    }
  }

  function renderTutorialCoach(st) {
    const el = $("tutorialCoach");
    if (!el) return;
    if (!TUT.active || !st || st.scenarioNum !== 0) {
      el.classList.add("hidden");
      return;
    }
    const step = TUT.getCurrentStep();
    if (!step) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    el.innerHTML = `
      <div class="tut-top">
        <span class="tut-step-pill">🎓 教學 ${TUT.stepIndex + 1} / ${TUT.getTotalSteps()}</span>
        <strong style="color:var(--brass-bright);flex:1;">${step.title}</strong>
        <button class="btn-mini" id="btnTutClose">結束指引</button>
      </div>
      <div class="tut-text">${step.body}</div>
      <div style="font-size:12.5px;color:#ffd884;margin-bottom:8px;">💡 ${step.hint}</div>
      <div class="tut-btns">
        ${TUT.stepIndex > 0 ? `<button class="btn-outline" id="btnTutPrev">⬅ 上一步</button>` : ""}
        ${step.autoDemo ? `<button class="btn-crimson" id="btnTutDemo">▶ 示範執行此步</button>` : ""}
        ${
          TUT.stepIndex < TUT.getTotalSteps() - 1
            ? `<button class="btn-brass" id="btnTutNext">下一步 ➡</button>`
            : `<button class="btn-brass" id="btnTutLobby">🗺 前往劇本大廳</button>`
        }
      </div>
    `;
    $("btnTutClose").onclick = () => {
      TUT.stop();
      renderAll();
    };
    if ($("btnTutPrev")) {
      $("btnTutPrev").onclick = () => {
        TUT.prev();
        const ns = TUT.getCurrentStep();
        if (ns && ns.focusHex) focusHex(ns.focusHex);
        renderAll();
      };
    }
    if ($("btnTutDemo")) {
      $("btnTutDemo").onclick = () => {
        step.autoDemo(ENG);
        TUT.next();
        const ns = TUT.getCurrentStep();
        if (ns && ns.focusHex) focusHex(ns.focusHex);
        renderAll();
      };
    }
    if ($("btnTutNext")) {
      $("btnTutNext").onclick = () => {
        TUT.next();
        const ns = TUT.getCurrentStep();
        if (ns && ns.focusHex) focusHex(ns.focusHex);
        renderAll();
      };
    }
    if ($("btnTutLobby")) {
      $("btnTutLobby").onclick = () => {
        TUT.stop();
        UI.lobbyOpen = true;
        renderHomeLobby();
      };
    }
  }

  function stepSpecOnce() {
    const st = ENG.state;
    if (UI.battleClosingSummary) {
      UI.battleClosingSummary = null;
      closeModal();
      renderAll();
      if (st && st.ended) openDebriefModal();
      return;
    }
    if (!st || st.ended) {
      UI.specPlaying = false;
      renderAll();
      return;
    }
    AI.step(ENG);
    renderAll();
  }

  function toggleSpecPlay() {
    UI.specPlaying = !UI.specPlaying;
    clearTimeout(UI.specTimer);
    if (UI.specPlaying) {
      const loop = () => {
        if (!UI.specPlaying || !ENG.state) {
          UI.specPlaying = false;
          renderAll();
          return;
        }
        if (UI.battleClosingSummary) {
          UI.battleClosingSummary = null;
          closeModal();
          if (ENG.state.ended) {
            UI.specPlaying = false;
            renderAll();
            openDebriefModal();
            return;
          }
          renderAll();
          UI.specTimer = setTimeout(loop, Math.max(650, UI.specSpeedMs * 0.6));
          return;
        }
        if (ENG.state.ended) {
          UI.specPlaying = false;
          renderAll();
          return;
        }
        const hadBattleFire = Boolean(ENG.state.battle && ENG.state.battle.phase === "fire");
        AI.step(ENG);
        renderAll();
        const extraDelay =
          ENG.state.mode === "fast"
            ? 100
            : UI.battleClosingSummary
            ? Math.max(2100, UI.specSpeedMs + 850)
            : hadBattleFire
            ? Math.max(1950, UI.specSpeedMs + 700)
            : UI.specSpeedMs;
        UI.specTimer = setTimeout(loop, extraDelay);
      };
      loop();
    }
    renderAll();
  }

  function runInstantFinish() {
    stopAllTimers();
    UI.battleClosingSummary = null;
    closeModal();
    let guard = 0;
    while (ENG.state && !ENG.state.ended && guard < 220) {
      AI.step(ENG);
      guard++;
    }
    if (ENG.state && ENG.state.lastBattleSummary) {
      UI.battleFinishedSummarySeq = ENG.state.lastBattleSummary.seq;
    }
    renderAll();
    openDebriefModal();
  }

  function scheduleSolitaireAiIfNeeded(st) {
    clearTimeout(UI.aiTimer);
    const toast = $("thinkingToast");
    if (UI.lobbyOpen || !st || st.ended || st.mode !== "solitaire" || isHumanTurn(st) || UI.battleClosingSummary) {
      if (toast) toast.classList.add("hidden");
      return;
    }
    // Wait during tutorial until user triggers Step 5
    if (TUT.active && st.scenarioNum === 0) return;

    if (toast) toast.classList.remove("hidden");
    UI.aiTimer = setTimeout(() => {
      if (toast) toast.classList.add("hidden");
      AI.step(ENG);
      renderAll();
    }, 780);
  }

  // ==================== MOBILE TABS & MASTER RENDER ====================

  function setMobileTab(tab) {
    UI.mobileTab = tab;
    const left = $("leftDrawer");
    const right = $("rightDrawer");
    const backdrop = $("drawerBackdrop");
    const hexW = $("hexPaneWrap");
    const logW = $("logPaneWrap");

    left.classList.remove("drawer-open");
    right.classList.remove("drawer-open");
    backdrop.classList.add("hidden");

    if (tab === "menu") {
      UI.lobbyOpen = true;
      renderHomeLobby();
      return;
    }
    if (tab === "units") {
      left.classList.add("drawer-open");
      backdrop.classList.remove("hidden");
    } else if (tab === "hex") {
      hexW.style.display = "flex";
      hexW.style.flex = "1";
      logW.style.display = "none";
      right.classList.add("drawer-open");
      backdrop.classList.remove("hidden");
    } else if (tab === "log") {
      hexW.style.display = "none";
      logW.style.display = "flex";
      logW.style.flex = "1";
      right.classList.add("drawer-open");
      backdrop.classList.remove("hidden");
    }

    document.querySelectorAll(".m-tab").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tab);
    });
  }

  function renderAll() {
    const st = ENG.state;
    if (!st) return;

    // Flash latest recon result cleanly (non-silent!)
    if (st.lastReconAnim && st.lastReconAnim.seq > UI.lastShownAnimSeq && st.mode !== "fast") {
      UI.lastShownAnimSeq = st.lastReconAnim.seq;
      const a = st.lastReconAnim;
      const resMsg =
        a.outcome === "crit" || a.outcome === "hit"
          ? a.flippedBlank
            ? `💨 掃雷翻出【空白疑兵】並移除（擲 ${a.roll.sum} → 總計 ${a.finalTotal}）！`
            : `🎯 掃雷揪出敵方真身【${a.flippedRealName}】${a.wipedCount > 0 ? `，觸發全色清場移除 ${a.wipedCount} 枚空白！` : "！"}`
          : a.outcome === "intel"
          ? `🔎 截獲線索（總計 ${a.finalTotal}），已掛上「情報」標記！`
          : `🌫 掃雷撲空（總計 ${a.finalTotal}），失敗計數 ＋1！`;
      showBanner(resMsg, a.outcome === "fail", 3600);
    }

    renderTopHud(st);
    renderRoomPill();
    renderLeftRoster(st);
    syncActiveTrailWindow(st);
    renderBoardSvg(st);
    triggerMapAnimations(st);
    renderHexInspector(st);
    renderBattleLog(st);
    renderActionDock(st);
    renderSpectatorHud(st);
    renderAdvisorHud(st);
    renderTutorialCoach(st);
    syncBlockingModals(st);
    scheduleSolitaireAiIfNeeded(st);
  }

  // ==================== BOOTSTRAP ====================

  function bindGlobalButtons() {
    $("btnBackHome").onclick = $("btnOpenScenarios").onclick = $("btnScenarioPill").onclick = () => {
      stopAllTimers();
      UI.lobbyOpen = true;
      renderHomeLobby();
    };
    if ($("btnRoomPill")) {
      $("btnRoomPill").onclick = () => openRoomManageModal();
    }
    $("btnStartTutorial").onclick = $("btnMobileTutorial").onclick = () => launchMatch(0, "solitaire_red", true);
    $("btnOpenRules").onclick = $("btnMobileRules").onclick = () => openRulesModal();
    $("btnToggleAdvisor").onclick = $("btnMobileAdvisor").onclick = () => {
      if (ENG.state && (ENG.state.mode === "online" || ENG.state.mode === "remote_spectator")) {
        showBanner("跨機連線對戰與遠端觀戰維持純粹真人情報博弈，不開放電腦參謀團。", true, 3200);
        return;
      }
      UI.advisorEnabled = !UI.advisorEnabled;
      UI.advisorCollapsed = false;
      invalidateAdvisorCache();
      syncAdvisorToggleButtons();
      if (ENG.state) renderAll();
    };
    $("btnOpenAiConfig").onclick = () => openAiConfigModal();
    $("btnOpenBalanceLab").onclick = () => openBalanceLabModal();
    $("btnDebrief").onclick = () => openDebriefModal();
    $("btnRestartScenario").onclick = () => {
      if (!ENG.state) return;
      if (NET && (NET.isGuest() || NET.isRemoteSpectator())) {
        showBanner("跨機房間僅限房主重新開局。", true, 2800);
        return;
      }
      if (NET && NET.isHost()) {
        const sc = ENG.state.scenarioNum;
        resetUiStateForMatch();
        closeModal();
        ENG.loadScenario(sc, {
          mode: NET.roomKind === "broadcast" ? "spectator" : "online",
          playerSide: NET.roomKind === "broadcast" ? "red" : NET.hostSide,
        });
        const focusH = (ENG.state.scenario && ENG.state.scenario.structured && ENG.state.scenario.structured.focusHex) || "1708";
        setTimeout(() => focusHex(focusH), 40);
        showBanner("已於原跨機房間重新開局，對手與觀戰者畫面已自動同步！");
        return;
      }
      const sc = ENG.state.scenarioNum;
      const mk =
        ENG.state.mode === "solitaire"
          ? ENG.state.playerSide === "kmt"
            ? "solitaire_kmt"
            : "solitaire_red"
          : ENG.state.mode;
      launchMatch(sc, mk, sc === 0);
    };

    $("btnZoomIn").onclick = () => {
      cancelCamPan();
      UI.cam.scale = Math.min(1.15, UI.cam.scale * 1.25);
      applyCamera();
    };
    $("btnZoomOut").onclick = () => {
      cancelCamPan();
      UI.cam.scale = Math.max(0.09, UI.cam.scale * 0.8);
      applyCamera();
    };
    $("btnZoomFocus").onclick = () => focusHex(UI.selectedHexId || "1708");
    $("btnZoomFull").onclick = () => zoomFullMap();

    document.querySelectorAll("[data-close-drawer]").forEach((b) => {
      b.onclick = () => setMobileTab("map");
    });
    $("drawerBackdrop").onclick = () => setMobileTab("map");
    document.querySelectorAll(".m-tab").forEach((b) => {
      b.onclick = () => setMobileTab(b.getAttribute("data-tab"));
    });
  }

  function boot() {
    initViewportInteractions();
    bindGlobalButtons();
    ENG.onChange(() => renderAll());

    if (NET) {
      NET.onNotice = (msg, isErr) => showBanner(msg, Boolean(isErr), 3800);
      NET.onChange((summary) => {
        renderRoomPill();
        if ((summary.role === "guest_pvp" || summary.role === "spectator") && summary.status === "connected") {
          if (UI.lobbyOpen || UI.onlineModalKind === "pvp" || UI.onlineModalKind === "watch") {
            UI.lobbyOpen = false;
            renderHomeLobby();
            closeModal();
            if (ENG.state && ENG.state.scenario && ENG.state.scenario.structured) {
              UI.selectedHexId = ENG.state.scenario.structured.focusHex || "1708";
              renderAll();
              setTimeout(() => focusHex(UI.selectedHexId), 60);
            }
          }
        }
        if (UI.onlineModalKind === "manage") {
          openRoomManageModal();
        } else if (UI.onlineModalKind === "pvp" && summary.status === "error") {
          openOnlinePvpModal(UI.lobbyScenario, summary.roomCode || "");
        } else if (UI.onlineModalKind === "watch" && summary.status === "error") {
          openOnlineWatchModal(UI.lobbyScenario, summary.roomCode || "");
        }
        if (ENG.state && !UI.lobbyOpen) {
          renderActionDock(ENG.state);
          renderSpectatorHud(ENG.state);
        }
      });
    }

    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get("room") || "").replace(/[^0-9]/g, "").slice(0, 6);
    const roleParam = params.get("role") === "watch" ? "watch" : "play";

    preloadAllAssets(() => {
      if (roomParam.length === 6 && NET) {
        ENG.loadScenario(1, { mode: "solitaire", playerSide: "red" });
        UI.lobbyOpen = true;
        renderHomeLobby();
        if (roleParam === "watch") {
          UI.lobbyMode = "online_watch";
          openOnlineWatchModal(1, roomParam);
        } else {
          UI.lobbyMode = "online_pvp";
          openOnlinePvpModal(1, roomParam);
        }
        NET.joinRoom({ roomCode: roomParam, joinRole: roleParam });
      } else if (params.get("tutorial") === "1") {
        launchMatch(0, "solitaire_red", true);
      } else if (params.get("sc")) {
        const scNum = Number(params.get("sc")) || 1;
        const m = params.get("mode") || "solitaire_red";
        launchMatch(scNum, m, scNum === 0);
      } else {
        ENG.loadScenario(1, { mode: "solitaire", playerSide: "red" });
        UI.lobbyOpen = true;
        renderHomeLobby();
        focusHex("1808");
      }
    });
  }

  window.addEventListener("DOMContentLoaded", boot);
})();
