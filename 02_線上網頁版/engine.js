// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》核心規則引擎 (IntelEngine v1.0)
 * 完整實作：
 *  1. 四色獨立雙面問號算子（紅正規／黑游擊／藍中央／白軍閥與地方保安團），背面無縱隊編號、異色不互通：
 *     - 一般縱隊上限（含真身 1 枚）：≥11 塊＝1、6～10 塊＝2、≤5 塊＝3
 *     - 黑色游擊隊 ＆ 白色地方保安團（木塊上限 4 塊）：固定 4 個問號
 *  2. 非輪流制【主動權／移交／奪權／爭權／失敗計數】（無時間軸）
 *  3. 八大行動：
 *     1. 隱匿佈霧（翻回問號面並於同格補齊該色問號，保留主動權）
 *     2. 行軍移動（宣告任一存活同色縱隊，移動所選／全部同色問號，沿用原版木塊移動力與地形／無橋涉水規則，移動完交換主動權；進敵問號格不自動翻牌）
 *     3. 整編／會合（拆分、合併、奪船、扎西整編、啟動會合點——須暴露真身）
 *     4. 偵查掃雷（合併偵查，取消接觸表，表一《實兵／情報偵查表》）
 *     5. 圍殲交戰（限雙方皆為已翻開真身且同格，三區梯隊山地野戰板）
 *     6. 空偵／空襲（5座史實機場 ≤ 3 格，表二《空軍高空偵照表》與空襲暴露真身）
 *     7. 偵察兵／滲透（≤ 2 格佈設移防偵察兵掛情報，黑游擊／白保安團表三《滲透偵查表》）
 *     8. 亮牌宣告（主動暴露真身佔領要點得分或宣告戰略突圍）
 *  4. 單格問號修正（目標 ≥ 9，天然雙六必中）：
 *     - 單格敵問號：1 枚 +3，每多 1 枚 -1，負修正封頂 -3
 *     - 同格己方算子（問號或真身）：每 1 枚 +1
 *  5. 同色全真身暴露清場鐵律：單一真身被翻開不撤空白，唯有該色全部存活真身同時翻開才一次清除地圖上該色全部空白問號（異色不受波及）。
 */
(function (root) {
  "use strict";

  const DATA = root.INTEL_GAME_DATA;
  const HEXES = DATA.hexes;
  const IMPASSABLE = new Set(DATA.impassable || []);
  const UNBRIDGED_RIVERS = new Set(DATA.unbridgedRivers || []);
  const FERRIES = DATA.ferries || {};
  const HIGHWAYS = new Set(DATA.highways || []);
  const LEADERS = DATA.leaders || {};
  const AIRBASES = (DATA.meta && DATA.meta.airbases) || [];
  // 五大史實機場預設藍軍守軍（大城三省會 3 塊藍木塊 🟦🟦🟦、川南兩小城 2 塊藍木塊 🟦🟦）
  const AIRBASE_GARRISON_CUBES = {
    "1602": 3, // 重慶（大城）
    "1610": 3, // 貴陽（大城）
    "0515": 3, // 昆明（大城）
    "1304": 2, // 瀘州（小城）
    "1104": 2, // 宜賓（小城）
  };

  const DIE_FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

  const COLOR_META = {
    red: { name: "紅軍正規", short: "紅", side: "red", troopPerCube: 1000, maxSlots: 5 },
    black: { name: "黑游擊隊", short: "黑", side: "red", troopPerCube: 300, maxSlots: 2 },
    blue: { name: "藍中央軍", short: "藍", side: "kmt", troopPerCube: 3000, maxSlots: 3 },
    white: { name: "白軍閥保安", short: "白", side: "kmt", troopPerCube: 2500, maxSlots: 6 },
  };
  const MAX_SIDE_UNITS = 8;

  function edgeKey(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  }

  function roundHalf(v) {
    return Math.round(v * 2) / 2;
  }

  function fmtMP(v) {
    const r = roundHalf(v);
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }

  function hexLabel(hid) {
    const h = HEXES[hid];
    if (!h) return String(hid || "");
    return h.name ? `${hid} ${h.name}` : `${hid}（${h.lv}級）`;
  }

  function hexDistance(a, b) {
    if (a === b) return 0;
    const ha = HEXES[a];
    const hb = HEXES[b];
    if (!ha || !hb) return 99;
    return Math.max(1, Math.round(Math.hypot(ha.x - hb.x, ha.y - hb.y) / 413.4));
  }

  function exactHexDistance(startId, goalId) {
    if (startId === goalId) return 0;
    if (!HEXES[startId] || !HEXES[goalId]) return 99;
    const visited = new Set([startId]);
    const queue = [[startId, 0]];
    while (queue.length > 0) {
      const [cur, d] = queue.shift();
      for (const nb of HEXES[cur].nb || []) {
        if (nb === goalId) return d + 1;
        if (!visited.has(nb) && HEXES[nb]) {
          visited.add(nb);
          queue.push([nb, d + 1]);
        }
      }
    }
    return 99;
  }

  // Deterministic PRNG support for reproducible testing & benchmarks
  function createRng(seed) {
    let s = (Number(seed) || Date.now()) >>> 0;
    if (s === 0) s = 0x9e3779b9;
    return function next() {
      s ^= s << 13;
      s >>>= 0;
      s ^= s >>> 17;
      s >>>= 0;
      s ^= s << 5;
      s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }

  function renderDiceStripHtml(diceList, mode = "sum") {
    if (!Array.isArray(diceList) || diceList.length === 0) return "";
    const sep = mode === "versus" ? `<span class="die-sep">對</span>` : `<span class="die-sep">＋</span>`;
    return `<span class="dice-inline">${diceList
      .map((d) => {
        const col = d.color === "blue" ? "blue" : "red";
        const colZh = col === "blue" ? "藍骰" : "紅骰";
        const v = Math.max(1, Math.min(6, Number(d.value) || 1));
        const dropCls = d.dropped ? " die-dropped" : "";
        const pre = d.prefix ? `<span class="die-pre">${d.prefix}</span>` : "";
        const tag = d.tag ? `<span class="die-tag">${d.tag}</span>` : "";
        return `<span class="die-chip die-${col}${dropCls}" title="${colZh} ${v} 點">${pre}<span class="die-pip">${DIE_FACES[v]}</span><span class="die-num">${v}</span>${tag}</span>`;
      })
      .join(sep)}</span>`;
  }

  const SUPREME_COMMANDERS = {
    red: ["毛澤東"],
    kmt: ["蔣中正", "蔣介石"],
  };

  class IntelEngine {
    constructor() {
      this.state = null;
      this.listeners = new Set();
      this.rng = Math.random;
      this.counterSeq = 1;
      this.logSeq = 1;
      this.animSeq = 1;
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit() {
      for (const fn of this.listeners) {
        try {
          fn(this.state);
        } catch (err) {
          console.error("[IntelEngine listener]", err);
        }
      }
    }

    d6() {
      return Math.floor(this.rng() * 6) + 1;
    }

    roll2d6() {
      const red = this.d6();
      const blue = this.d6();
      return { red, blue, sum: red + blue };
    }

    roll3d6Pick(mode, extraColor = "red") {
      const dice = [
        { color: "red", value: this.d6(), dropped: false },
        { color: "blue", value: this.d6(), dropped: false },
        { color: extraColor === "blue" ? "blue" : "red", value: this.d6(), dropped: false },
      ];
      let dropIdx = 0;
      if (mode === "high2") {
        for (let i = 1; i < 3; i++) if (dice[i].value < dice[dropIdx].value) dropIdx = i;
      } else {
        for (let i = 1; i < 3; i++) if (dice[i].value > dice[dropIdx].value) dropIdx = i;
      }
      dice[dropIdx].dropped = true;
      const sum = dice.reduce((acc, d) => acc + (d.dropped ? 0 : d.value), 0);
      return { dice, sum, dropIdx };
    }

    // ==================== CORE QUOTA & MOVEMENT FORMULAS ====================

    getMaxCubes(unitOrColor, isSecurityCorps = false) {
      const col = typeof unitOrColor === "string" ? unitOrColor : unitOrColor.color;
      const isSec = typeof unitOrColor === "string" ? isSecurityCorps : Boolean(unitOrColor.isSecurityCorps);
      if (col === "black" || isSec) return 4;
      return 12;
    }

    /**
     * 四色問號總上限（包含真身 1 枚在內）：
     *  - 黑色游擊隊 / 白色地方保安團（木塊上限 4 塊）：固定 4 個問號
     *  - 一般縱隊：≥11 塊＝1、6～10 塊＝2、≤5 塊＝3
     */
    getUnitQuota(u) {
      if (!u || u.eliminated || u.completed) return 0;
      if (u.color === "black" || u.isSecurityCorps) return 4;
      if (u.cubes >= 11) return 1;
      if (u.cubes >= 6) return 2;
      return 3;
    }

    getColorQuotaTotal(color) {
      if (!this.state) return 0;
      return this.state.units
        .filter((u) => u.color === color && !u.eliminated && !u.completed)
        .reduce((acc, u) => acc + this.getUnitQuota(u), 0);
    }

    getColorActiveCounters(color) {
      if (!this.state) return [];
      return this.state.counters.filter((c) => c.color === color);
    }

    getColorRevealedUnits(color) {
      if (!this.state) return [];
      return this.state.units.filter((u) => u.color === color && !u.eliminated && !u.completed && u.revealed);
    }

    getUnitBlankCap(u) {
      return Math.max(0, this.getUnitQuota(u) - 1);
    }

    getColorLivingUnits(color) {
      if (!this.state) return [];
      return this.state.units.filter((u) => u.color === color && !u.eliminated && !u.completed);
    }

    /**
     * 該顏色各存活縱隊「本隊空白儲備」總和
     */
    getColorTotalBlankReserve(color) {
      return this.getColorLivingUnits(color).reduce((acc, u) => acc + Math.max(0, u.blankReserve || 0), 0);
    }

    /**
     * 該顏色尚可補放幾枚空白問號（回傳各存活縱隊本隊儲備總數，供相容查詢）
     */
    getColorMissingBlanks(color) {
      return this.getColorTotalBlankReserve(color);
    }

    /**
     * 取得該色仍具空白儲備空位之存活縱隊（受各隊本隊上限約束）
     */
    getBlankReturnEligibleUnits(side, color) {
      if (!this.state) return [];
      return this.state.units.filter(
        (u) => u.side === side && u.color === color && !u.eliminated && !u.completed && (u.blankReserve || 0) < this.getUnitBlankCap(u)
      );
    }

    /**
     * 電腦／自動選擇最需要空白儲備之同色存活縱隊（優先給已暴露準備蓋霧或靠近前線之縱隊）
     */
    pickDefaultBlankReturnUnit(side, color) {
      const elig = this.getBlankReturnEligibleUnits(side, color);
      if (elig.length === 0) return null;
      const oppSide = side === "red" ? "kmt" : "red";
      const oppHexes = [
        ...this.state.counters.filter((c) => c.side === oppSide).map((c) => c.hex),
        ...this.state.units.filter((e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed).map((e) => e.hex),
      ];
      return [...elig].sort((a, b) => {
        if (a.revealed !== b.revealed) return a.revealed ? -1 : 1;
        const da = oppHexes.length ? Math.min(...oppHexes.map((h) => hexDistance(a.hex, h))) : 9;
        const db = oppHexes.length ? Math.min(...oppHexes.map((h) => hexDistance(b.hex, h))) : 9;
        if (da !== db) return da - db;
        const freeA = this.getUnitBlankCap(a) - (a.blankReserve || 0);
        const freeB = this.getUnitBlankCap(b) - (b.blankReserve || 0);
        return freeB - freeA;
      })[0];
    }

    /**
     * 當場上空白問號遭移除離開地圖時，安排歸入同色存活縱隊本隊儲備：
     *  - 若為人類持有方且有 ≥2 支同色縱隊尚有空位 ➔ 彈出視窗由玩家自由指定歸隊縱隊！
     *  - 若僅 1 支縱隊有空位、或屬電腦／快推模式 ➔ 自動歸入最適合之存活縱隊並緊接執行後續主動權判定。
     */
    handleRemovedBlankReturn(ownerSide, color, afterPrompt = null) {
      const st = this.state;
      if (!st || st.ended) return false;
      const elig = this.getBlankReturnEligibleUnits(ownerSide, color);
      if (elig.length === 0) {
        if (afterPrompt) this.promptInitiative(afterPrompt.kind, afterPrompt.reason, afterPrompt.extra || null);
        return false;
      }
      const isHumanOwner =
        st.mode === "hotseat" || (st.mode === "solitaire" && st.playerSide === ownerSide);
      if (elig.length === 1 || !isHumanOwner) {
        const chosen = elig.length === 1 ? elig[0] : this.pickDefaultBlankReturnUnit(ownerSide, color);
        if (chosen) {
          chosen.blankReserve = Math.min(this.getUnitBlankCap(chosen), (chosen.blankReserve || 0) + 1);
          this.log(
            "空白歸隊",
            ownerSide,
            `📥 撤離地圖之${COLOR_META[color].short}色空白問號歸入 <b>【${chosen.name}】</b> 本隊儲備（現 ${chosen.blankReserve}/${this.getUnitBlankCap(chosen)}）。`
          );
        }
        if (afterPrompt) this.promptInitiative(afterPrompt.kind, afterPrompt.reason, afterPrompt.extra || null);
        return true;
      }
      st.pendingBlankReturn = {
        ownerSide,
        color,
        count: 1,
        reason: `敵方掃雷撤除 1 枚${COLOR_META[color].name}空白問號，請自由選擇歸入哪一支同色存活縱隊之本隊儲備！`,
        afterPrompt: afterPrompt || null,
      };
      this.emit();
      return true;
    }

    resolveBlankReturn(targetUnitId) {
      const st = this.state;
      const p = st && st.pendingBlankReturn;
      if (!p) return { ok: false, msg: "目前沒有待分配的空白問號。" };
      const elig = this.getBlankReturnEligibleUnits(p.ownerSide, p.color);
      const chosen = elig.find((u) => u.id === targetUnitId) || elig[0] || null;
      const after = p.afterPrompt;
      st.pendingBlankReturn = null;
      if (chosen) {
        chosen.blankReserve = Math.min(this.getUnitBlankCap(chosen), (chosen.blankReserve || 0) + 1);
        this.log(
          "空白歸隊",
          p.ownerSide,
          `📥 ${p.ownerSide === "red" ? "紅方" : "藍方"}選擇將撤除之${COLOR_META[p.color].short}色空白問號歸入 <b>【${chosen.name}】</b> 本隊儲備（現 ${chosen.blankReserve}/${this.getUnitBlankCap(chosen)}）！`
        );
      }
      if (after && !st.ended) {
        this.promptInitiative(after.kind, after.reason, after.extra || null);
      } else {
        this.emit();
      }
      return { ok: true, unit: chosen };
    }

    /**
     * 原汁原味木塊移動力公式（依真實木塊數決定！）
     */
    /**
     * 三檔位基礎移動力（與四色問號額度 1～5 ／ 6～10 ／ 11 以上完全同步）：
     *  - 紅軍正規／黑游擊隊：1～5 塊＝6、6～10 塊＝4、11 塊以上＝3
     *  - 白地方軍閥／保安團：1～5 塊＝5、6～10 塊＝3、11 塊以上＝2
     *  - 藍中央軍：1～5 塊＝4、6～10 塊＝3、11 塊以上＝2
     *  - 未完成扎西整編之大搬家輜重狀態維持固定 2 點
     */
    getUnitMP(u) {
      if (!u) return 2;
      if (u.isGarrison) return 2;
      let base;
      if (u.hasBaggage && !this.state.zhaxiDone) base = 2;
      else {
        const n = Math.max(1, u.cubes);
        if (u.color === "red" || u.color === "black") {
          if (n <= 5) base = 6;
          else if (n <= 10) base = 4;
          else base = 3;
        } else if (u.color === "white") {
          if (n <= 5) base = 5;
          else if (n <= 10) base = 3;
          else base = 2;
        } else {
          // blue Central Army
          if (n <= 5) base = 4;
          else if (n <= 10) base = 3;
          else base = 2;
        }
      }
      const buffs = this.state && this.state.leaderBuffs;
      if (buffs) {
        if (buffs.mpBoostUnitId && buffs.mpBoostUnitId === u.id) base += 2;
        if (buffs.enemyMovePenalty && buffs.enemyMovePenalty[u.side] > 0) {
          base = Math.max(1, base - buffs.enemyMovePenalty[u.side]);
        }
      }
      return base;
    }

    getTroopHeadcount(u) {
      if (!u) return 0;
      const per = u.isSecurityCorps ? 500 : (COLOR_META[u.color] && COLOR_META[u.color].troopPerCube) || 1000;
      return u.cubes * per;
    }

    /**
     * 取得該縱隊實際擔任指揮、提供擲骰修正的那 1 位將領：
     * 僅由此 1 位將領於最後一塊遭移除時承擔戰死判定，其餘同隊將領一律逃生。
     */
    getActiveCommandLeader(u) {
      if (!u || !u.leaders || u.leaders.length === 0) return null;
      const dead = this.state && this.state.deadLeaders ? this.state.deadLeaders : null;
      const alive = u.leaders.filter((ln) => LEADERS[ln] && (!dead || !dead.has(ln)));
      if (alive.length === 0) return null;
      let bestName = alive[0];
      let bestTac = LEADERS[bestName].tac;
      for (let i = 1; i < alive.length; i++) {
        const ln = alive[i];
        const tac = LEADERS[ln].tac;
        const isSup = SUPREME_COMMANDERS.red.includes(ln) || SUPREME_COMMANDERS.kmt.includes(ln);
        const bestIsSup = SUPREME_COMMANDERS.red.includes(bestName) || SUPREME_COMMANDERS.kmt.includes(bestName);
        if (tac > bestTac || (tac === bestTac && isSup && !bestIsSup)) {
          bestName = ln;
          bestTac = tac;
        }
      }
      return bestName;
    }

    getTacticalVal(u) {
      const ln = this.getActiveCommandLeader(u);
      return ln && LEADERS[ln] ? LEADERS[ln].tac : 0;
    }

    getHomeProvince(u) {
      if (!u || !u.leaders) return null;
      for (const ln of u.leaders) {
        if (LEADERS[ln] && LEADERS[ln].prov) return LEADERS[ln].prov;
      }
      return null;
    }

    isWhiteOutOfProvince(u, hexId) {
      if (!u || u.color !== "white") return false;
      const home = this.getHomeProvince(u);
      const h = HEXES[hexId];
      return Boolean(home && h && h.prov && home !== h.prov);
    }

    getAirbaseGarrison(hexId) {
      if (!this.state || !this.state.airbaseGarrisons) return null;
      return this.state.airbaseGarrisons[hexId] || null;
    }

    getCombatant(id) {
      if (!this.state || !id) return null;
      if (String(id).startsWith("GARR:")) {
        return this.getAirbaseGarrison(String(id).slice(5));
      }
      return this.getUnit(id);
    }

    /**
     * 紅軍是否正式控制該國軍機場：
     *  1) 該機場預設藍軍警備團已遭擊潰（0 塊）；
     *  2) 格內現有至少 1 支已暴露明牌的紅軍真實編隊留駐（方案甲：撤離或蓋回問號即失去控制）；
     *  3) 格內無已暴露之國軍機動真身抗衡。
     */
    isAirbaseControlledByRed(abHex) {
      const st = this.state;
      if (!st || !AIRBASES.includes(abHex)) return false;
      const g = this.getAirbaseGarrison(abHex);
      if (g && !g.eliminated && g.cubes > 0) return false;
      const redOcc = st.units.some((u) => u.side === "red" && u.revealed && !u.eliminated && !u.completed && u.hex === abHex);
      const kmtOcc = st.units.some((u) => u.side === "kmt" && u.revealed && !u.eliminated && !u.completed && u.hex === abHex);
      return redOcc && !kmtOcc;
    }

    isAirbaseActive(abHex) {
      const st = this.state;
      if (!st) return true;
      if (st.weather && st.weather.airGrounded) return false;
      return !this.isAirbaseControlledByRed(abHex);
    }

    checkAirbaseControlAward(abHex) {
      const st = this.state;
      if (!st || !AIRBASES.includes(abHex)) return false;
      if (!this.isAirbaseControlledByRed(abHex)) return false;
      if (!st.markers.airbaseCaptured.has(abHex)) {
        st.markers.airbaseCaptured.add(abHex);
        if (st.stats && st.stats.airbasesCaptured) {
          st.stats.airbasesCaptured.total++;
          st.stats.airbasesCaptured.byHex[abHex] = (st.stats.airbasesCaptured.byHex[abHex] || 0) + 1;
        }
        this.log(
          "機場癱瘓",
          "red",
          `🚩 <b>紅軍擊潰警備守軍並正式控制 ${hexLabel(abHex)}！</b>該國軍機場即刻停飛（須紅軍真身留駐維持控制；撤離則恢復起降）！`
        );
      }
      return true;
    }

    isWithinAirRange(hexId) {
      if (this.state && this.state.weather && this.state.weather.airGrounded) return false;
      for (const ab of AIRBASES) {
        if (!this.isAirbaseActive(ab)) continue;
        if (hexDistance(ab, hexId) <= 3 && exactHexDistance(ab, hexId) <= 3) return true;
      }
      return false;
    }

    findNearestActiveAirbase(hexId) {
      let best = null;
      let bestD = 999;
      for (const ab of AIRBASES) {
        if (!this.isAirbaseActive(ab)) continue;
        const d = exactHexDistance(ab, hexId);
        if (d < bestD) {
          bestD = d;
          best = ab;
        }
      }
      if (!best && AIRBASES.length) {
        for (const ab of AIRBASES) {
          const d = exactHexDistance(ab, hexId);
          if (d < bestD) {
            bestD = d;
            best = ab;
          }
        }
      }
      return best || hexId;
    }

    findNearestFriendlySourceHex(side, targetHexId) {
      const st = this.state;
      if (!st || !targetHexId) return targetHexId;
      const srcs = new Set();
      for (const c of st.counters) if (c.side === side) srcs.add(c.hex);
      for (const u of st.units) if (u.side === side && u.revealed && !u.eliminated && !u.completed) srcs.add(u.hex);
      for (const sc of (st.scouts && st.scouts[side]) || []) srcs.add(sc.hex);
      if (srcs.has(targetHexId)) return targetHexId;
      let best = targetHexId;
      let bestD = 999;
      for (const h of srcs) {
        const d = hexDistance(h, targetHexId);
        if (d < bestD) {
          bestD = d;
          best = h;
        }
      }
      return best;
    }

    getStepMoveCost(color, isSecurityCorps, fromHex, toHex) {
      const hFrom = HEXES[fromHex];
      const hTo = HEXES[toHex];
      if (!hFrom || !hTo) return 99;
      const ek = edgeKey(fromHex, toHex);
      if (FERRIES[ek] || (this.state && this.state.markers.pontoonBridges.has(ek))) {
        return 1;
      }
      const onRoad = HIGHWAYS.has(ek);
      const hasElevChange = hFrom.lv !== hTo.lv;
      const isPeak = Boolean(hTo.peak || hTo.lv >= 4);
      const isDifficult = hasElevChange || isPeak;
      if (color === "black" || isSecurityCorps) {
        return !isDifficult && onRoad ? 0.5 : 1;
      }
      if (isDifficult) return onRoad ? 1 : 2;
      return onRoad ? 0.5 : 1;
    }

    checkStepLegality(side, fromHex, toHex) {
      const hFrom = HEXES[fromHex];
      const hTo = HEXES[toHex];
      if (!hFrom || !hTo || !(hFrom.nb || []).includes(toHex)) {
        return { ok: false, reason: "非相鄰六角格" };
      }
      const ek = edgeKey(fromHex, toHex);
      if (IMPASSABLE.has(ek)) {
        return { ok: false, reason: "六大江面寬闊湍急，無橋樑或渡口嚴禁跨越！" };
      }
      if (this.state.markers.burnedFerries.has(ek)) {
        return { ok: false, reason: "此處渡口或浮橋已遭焚毀斷絕" };
      }
      const ferry = FERRIES[ek] || null;
      if (ferry && ferry.breakout && side === "red" && !this.state.markers.boats.has(ek)) {
        return {
          ok: false,
          reason: `★${ferry.name}封江無船，須由紅方真身於渡口執行「整編 → 奪取渡船」後方可通行`,
        };
      }
      const unbridgedRiver = UNBRIDGED_RIVERS.has(ek) && !this.state.markers.pontoonBridges.has(ek);
      return { ok: true, ferry, unbridgedRiver, ek };
    }

    // ==================== SCENARIO SETUP & STATE ====================

    loadScenario(scenarioNum = 1, opts = {}) {
      const sc = DATA.scenarios.find((s) => s.num === Number(scenarioNum)) || DATA.scenarios[1];
      const seed = opts.seed != null ? Number(opts.seed) : Math.floor(Math.random() * 1e9);
      this.rng = opts.seed != null ? createRng(seed) : Math.random;
      this.counterSeq = 1;
      this.logSeq = 1;

      const st = sc.structured;
      const mode = opts.mode || "solitaire"; // 'solitaire' | 'hotseat' | 'spectator' | 'fast'
      const playerSide = opts.playerSide || st.defaultSide || "red";

      const units = [];
      const counters = [];

      for (const uDef of st.units || []) {
        const u = {
          id: uDef.id,
          name: uDef.name,
          side: uDef.side,
          color: uDef.color,
          isSecurityCorps: Boolean(uDef.isSecurityCorps),
          cubes: uDef.cubes,
          maxCubes: this.getMaxCubes(uDef.color, uDef.isSecurityCorps),
          leaders: [...(uDef.leaders || [])],
          hasBaggage: Boolean(uDef.hasBaggage),
          isHQ: Boolean(uDef.isHQ),
          revealed: Boolean(uDef.startRevealed),
          hex: uDef.realHex,
          eliminated: false,
          completed: false,
          evasive: 0,
          firstReconScored: false,
          blankReserve: 0,
        };
        units.push(u);

        const quota = this.getUnitQuota(u);
        const seeds = uDef.seedHexes && uDef.seedHexes.length ? uDef.seedHexes : [u.hex];

        if (!u.revealed) {
          // Place 1 real counter + (quota - 1) blank counters
          // For non-tutorial games, randomize which seed hex holds the real unit for replayability!
          let chosenSeeds = seeds.slice(0, quota);
          while (chosenSeeds.length < quota) chosenSeeds.push(u.hex);
          if (sc.num !== 0 && chosenSeeds.length > 1) {
            const swapIdx = Math.floor(this.rng() * chosenSeeds.length);
            const tmp = chosenSeeds[0];
            chosenSeeds[0] = chosenSeeds[swapIdx];
            chosenSeeds[swapIdx] = tmp;
          }
          u.hex = chosenSeeds[0];
          counters.push(this.makeCounter(u.side, u.color, chosenSeeds[0], true, u.id));
          for (let i = 1; i < quota; i++) {
            counters.push(this.makeCounter(u.side, u.color, chosenSeeds[i], false, null));
          }
        } else {
          // Revealed at start (e.g., #00 tutorial 紅一軍團 starts revealed so player practices 【1. 隱匿佈霧】!)
          // Its blank allowance starts inside its OWN corps reserve!
          u.blankReserve = this.getUnitBlankCap(u);
        }
      }

      // Shuffle counter ordering so array order never leaks truth
      this.shuffleArray(counters);

      const brokenSet = new Set();
      for (const pair of st.brokenFerries || []) {
        if (Array.isArray(pair) && pair.length === 2) brokenSet.add(edgeKey(pair[0], pair[1]));
      }

      const leaderUses = {};
      for (const [k, v] of Object.entries(LEADERS)) {
        leaderUses[k] = v.uses || 1;
      }
      const hqLeaders = {
        red: [...((st.hqLeaders && st.hqLeaders.red) || [])],
        kmt: [...((st.hqLeaders && st.hqLeaders.kmt) || [])],
      };

      this.state = {
        seed,
        scenarioNum: sc.num,
        scenario: sc,
        mode,
        playerSide,
        hotseatViewer: st.initialInitiative || "red",
        hotseatCurtain: false,
        initiative: st.initialInitiative || "red",
        failureCount: st.initialTally || 0,
        actionCount: 0,
        zhaxiDone: Boolean(st.zhaxiDone),
        units,
        counters,
        hqLeaders,
        leaderUses,
        leaderBuffs: {
          reconPlus2: { red: false, kmt: false },
          enemyReconMinus2: { red: false, kmt: false },
          dieTo6: { red: false, kmt: false },
          attackPlus2: { red: false, kmt: false },
          mpBoostUnitId: null,
          linRiverAuto6: false,
          enemyMovePenalty: { red: 0, kmt: 0 },
          fortReady: { red: false, kmt: false },
          shield2Ready: false,
        },
        scouts: {
          red: [], // array of { id, hex }
          kmt: [],
        },
        scoutCap: sc.units && sc.units.length <= 6 ? 3 : 4,
        handoverCount: 0,
        lastErjuRefreshHandover: 0,
        weather: { airGrounded: false, riverFlood: false },
        reinforcements: JSON.parse(JSON.stringify(st.reinforcements || [])),
        burnBaggageDone: false,
        wujiangBridgeCutDone: false,
        vp: { red: 0, kmt: 0 },
        vpBreakdown: { red: [], kmt: [] },
        directives: { red: null, kmt: null },
        deadLeaders: new Set(),
        commanderFallen: { red: false, kmt: false },
        fullRevealAchieved: { red: false, kmt: false },
        markers: {
          boats: new Set(),
          burnedFerries: brokenSet,
          pontoonBridges: new Set(),
          militia: new Set(st.militiaHexes || []),
          rvClaimed: new Set(),
          cityClaimed: { red: new Set(), kmt: new Set() },
          pillboxes: new Set(),
          recruitedTowns: new Set(),
          airbaseCaptured: new Set(),
        },
        airbaseGarrisons: Object.fromEntries(
          AIRBASES.map((abHex) => {
            const initCubes = AIRBASE_GARRISON_CUBES[abHex] || 2;
            const cityName = (HEXES[abHex] && HEXES[abHex].name) || abHex;
            return [
              abHex,
              {
                id: `GARR:${abHex}`,
                isGarrison: true,
                side: "kmt",
                color: "blue",
                name: `${cityName}機場警備團`,
                hex: abHex,
                cubes: initCubes,
                maxCubes: initCubes,
                revealed: true,
                eliminated: false,
                completed: false,
                leaders: [],
                evasive: 0,
                isSecurityCorps: false,
                hasBaggage: false,
                isHQ: false,
              },
            ];
          })
        ),
        moveDraft: null,
        pendingInitiative: null,
        pendingBlankReturn: null,
        battle: null,
        lastReconAnim: null,
        lastMoveAnim: null,
        lastCombatAnim: null,
        lastActionAnim: null,
        lastInitiativeAnim: null,
        lastBattleSummary: null,
        lastCommentary: null,
        ended: false,
        winner: null,
        endReason: "",
        fullColorWipeCountByColor: { red: 0, black: 0, blue: 0, white: 0 },
        stats: {
          actionsByType: {},
          reconTotal: { red: 0, kmt: 0 },
          reconHits: { red: 0, kmt: 0 },
          blanksSwept: { red: 0, kmt: 0 },
          realsRevealed: { red: 0, kmt: 0 },
          fullColorWipes: { red: 0, kmt: 0 },
          battlesFought: 0,
          airbaseAssaults: { total: 0, redRegular: 0, redSplit: 0, blackGuerrilla: 0 },
          airbasesCaptured: { total: 0, byHex: {} },
          siTriggered: 0,
          siSucceeded: 0,
          vforiTriggered: 0,
          hidesUsed: { red: 0, kmt: 0 },
          blanksRecalled: { red: 0, kmt: 0 },
          ownReveals: { red: 0, kmt: 0 },
          bridgesDestroyed: { red: 0, kmt: 0 },
          bridgesRepaired: { red: 0, kmt: 0 },
        },
        logs: [],
      };

      this.log(
        "戰役開局",
        this.state.initiative,
        `進入 <b>${sc.code}《${sc.title}》</b>｜${this.state.initiative === "red" ? "紅方" : "藍方"}首握【主動權】！場上共有 <b>${counters.length}</b> 枚未翻開問號算子。`
      );
      if (sc.structured && sc.structured.victory && sc.structured.victory.summary) {
        this.log("劇本勝利條件", "neutral", `🎯 ${sc.structured.victory.summary}`);
      }

      this.emit();
      return this.state;
    }

    makeCounter(side, color, hex, isReal, realUnitId) {
      return {
        id: `C-${this.counterSeq++}`,
        side,
        color,
        hex,
        isReal: Boolean(isReal),
        realUnitId: isReal ? realUnitId : null,
        intel: false,
        lastMoveSteps: 0,
        lastMoveCost: 0,
        lastDeclaredId: null,
        lastDeclaredName: "",
      };
    }

    shuffleArray(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
    }

    getUnit(id) {
      return this.state ? this.state.units.find((u) => u.id === id) || null : null;
    }

    getCounter(id) {
      return this.state ? this.state.counters.find((c) => c.id === id) || null : null;
    }

    getRealCounterForUnit(unitId) {
      return this.state ? this.state.counters.find((c) => c.isReal && c.realUnitId === unitId) || null : null;
    }

    recordActionStat(name) {
      if (!this.state) return;
      this.state.actionCount++;
      this.state.stats.actionsByType[name] = (this.state.stats.actionsByType[name] || 0) + 1;
    }

    pushActionAnim(payload) {
      if (!this.state || !payload) return;
      const obj = { seq: ++this.animSeq, step: this.state.actionCount, ...payload };
      this.state.lastCombatAnim = obj;
      this.state.lastActionAnim = obj;
    }

    pushInitAnim(kind, side, label) {
      if (!this.state) return;
      this.state.lastInitiativeAnim = { seq: ++this.animSeq, kind, side, label };
    }

    addVP(side, pts, reason) {
      if (!this.state || !pts) return;
      this.state.vp[side] = (this.state.vp[side] || 0) + pts;
      this.state.vpBreakdown[side].push({ pts, reason, step: this.state.actionCount });
      this.log("勝利計分", side, `${side === "red" ? "紅方" : "藍方"}獲得 <b>＋${pts} 勝利分</b>（${reason}），累計 <b>${this.state.vp[side]}</b> 分。`);
    }

    log(tag, side, html, diceHtml = "") {
      if (!this.state) return;
      this.state.logs.unshift({
        seq: this.logSeq++,
        step: this.state.actionCount,
        tag,
        side,
        html,
        diceHtml,
      });
      if (this.state.logs.length > 260) this.state.logs.length = 260;
    }

    // ==================== ZERO-CHEAT PUBLIC VIEW SNAPSHOT ====================

    /**
     * 供零作弊電腦對手與單人玩家介面使用：
     * 嚴格剔除敵方未翻開問號之 isReal 與 realUnitId，並隱藏敵方未翻開縱隊的真實座標 hex！
     */
    getPublicSnapshot(viewerSide) {
      const st = this.state;
      if (!st) return null;
      const oppSide = viewerSide === "red" ? "kmt" : "red";

      const friendlyUnits = st.units
        .filter((u) => u.side === viewerSide)
        .map((u) => ({
          id: u.id,
          name: u.name,
          side: u.side,
          color: u.color,
          isSecurityCorps: u.isSecurityCorps,
          cubes: u.cubes,
          maxCubes: u.maxCubes,
          mp: this.getUnitMP(u),
          quota: this.getUnitQuota(u),
          blankReserve: u.blankReserve || 0,
          blankCap: this.getUnitBlankCap(u),
          leaders: [...u.leaders],
          revealed: u.revealed,
          hex: u.hex,
          eliminated: u.eliminated,
          completed: u.completed,
          evasive: u.evasive,
          hasBaggage: u.hasBaggage,
          isHQ: u.isHQ,
        }));

      const enemyUnitsPublic = st.units
        .filter((u) => u.side === oppSide)
        .map((u) => ({
          id: u.id,
          name: u.name,
          side: u.side,
          color: u.color,
          isSecurityCorps: u.isSecurityCorps,
          cubes: u.cubes,
          mp: this.getUnitMP(u),
          quota: this.getUnitQuota(u),
          blankReserve: u.blankReserve || 0,
          blankCap: this.getUnitBlankCap(u),
          leaders: [...u.leaders],
          revealed: u.revealed,
          hex: u.revealed ? u.hex : null, // NEVER expose hidden enemy unit's hex!
          eliminated: u.eliminated,
          completed: u.completed,
          evasive: u.evasive,
        }));

      const friendlyCounters = st.counters
        .filter((c) => c.side === viewerSide)
        .map((c) => ({ ...c }));

      const enemyCountersPublic = st.counters
        .filter((c) => c.side === oppSide)
        .map((c) => ({
          id: c.id,
          side: c.side,
          color: c.color,
          hex: c.hex,
          intel: c.intel,
          // INTENTIONALLY NO isReal, NO realUnitId, AND NO move-cost speed clues!
        }));

      return {
        scenarioNum: st.scenarioNum,
        initiative: st.initiative,
        failureCount: st.failureCount,
        actionCount: st.actionCount,
        zhaxiDone: st.zhaxiDone,
        viewerSide,
        vp: { ...st.vp },
        directives: { red: null, kmt: null },
        victory: st.scenario && st.scenario.structured ? st.scenario.structured.victory || null : null,
        deadLeaders: [...(st.deadLeaders || [])],
        commanderFallen: { ...(st.commanderFallen || { red: false, kmt: false }) },
        fullRevealAchieved: { ...(st.fullRevealAchieved || { red: false, kmt: false }) },
        friendlyUnits,
        enemyUnitsPublic,
        friendlyCounters,
        enemyCountersPublic,
        scouts: {
          red: st.scouts.red.map((s) => ({ ...s })),
          kmt: st.scouts.kmt.map((s) => ({ ...s })),
        },
        scoutCap: st.scoutCap,
        handoverCount: st.handoverCount || 0,
        weather: st.weather ? { ...st.weather } : { airGrounded: false, riverFlood: false },
        reinforcements: (st.reinforcements || []).map((r, idx) => ({ ...r, idx })),
        burnBaggageDone: Boolean(st.burnBaggageDone),
        hqLeaders: {
          red: [...(st.hqLeaders ? st.hqLeaders.red : [])],
          kmt: [...(st.hqLeaders ? st.hqLeaders.kmt : [])],
        },
        leaderUses: { ...(st.leaderUses || {}) },
        leaderBuffs: st.leaderBuffs
          ? {
              reconPlus2: { ...st.leaderBuffs.reconPlus2 },
              enemyReconMinus2: { ...st.leaderBuffs.enemyReconMinus2 },
              dieTo6: { ...st.leaderBuffs.dieTo6 },
              attackPlus2: { ...st.leaderBuffs.attackPlus2 },
              mpBoostUnitId: st.leaderBuffs.mpBoostUnitId,
              linRiverAuto6: st.leaderBuffs.linRiverAuto6,
              enemyMovePenalty: { ...st.leaderBuffs.enemyMovePenalty },
              fortReady: { ...st.leaderBuffs.fortReady },
              shield2Ready: st.leaderBuffs.shield2Ready,
            }
          : null,
        markers: {
          boats: new Set(st.markers.boats),
          burnedFerries: new Set(st.markers.burnedFerries),
          pontoonBridges: new Set(st.markers.pontoonBridges),
          militia: new Set(st.markers.militia),
          pillboxes: new Set(st.markers.pillboxes),
          recruitedTowns: new Set(st.markers.recruitedTowns),
          rvClaimed: new Set(st.markers.rvClaimed),
          cityClaimed: {
            red: new Set(st.markers.cityClaimed.red),
            kmt: new Set(st.markers.cityClaimed.kmt),
          },
          airbaseCaptured: new Set(st.markers.airbaseCaptured || []),
        },
        airbaseGarrisons: Object.fromEntries(
          Object.entries(st.airbaseGarrisons || {}).map(([hx, g]) => [hx, { ...g }])
        ),
        pendingInitiative: st.pendingInitiative ? { ...st.pendingInitiative } : null,
        pendingBlankReturn: st.pendingBlankReturn ? { ...st.pendingBlankReturn } : null,
        battle: st.battle ? { round: st.battle.round, phase: st.battle.phase, hexId: st.battle.hexId } : null,
        ended: st.ended,
      };
    }

    // ==================== CORE REVEAL & FULL-COLOR WIPE ====================

    /**
     * 翻開一個真實縱隊（由主動暴露或敵軍偵查觸發），並立即檢查【同色全真身暴露清場】！
     */
    revealRealUnit(unitId, reasonText = "", awardWipeVp = true) {
      const u = this.getUnit(unitId);
      if (!u || u.eliminated || u.completed) return { ok: false, wipedCount: 0 };
      if (u.revealed) return { ok: true, alreadyRevealed: true, wipedCount: 0 };

      // Remove its hidden real counter
      const cIdx = this.state.counters.findIndex((c) => c.isReal && c.realUnitId === u.id);
      if (cIdx >= 0) {
        u.hex = this.state.counters[cIdx].hex;
        this.state.counters.splice(cIdx, 1);
      }
      u.revealed = true;

      if (reasonText) {
        this.log(
          "真身現形",
          u.side,
          `${reasonText}<b>${u.name}</b>（${u.leaders.join("、")}｜${u.cubes} 塊・移動力 ${this.getUnitMP(u)}）於 <b>${hexLabel(u.hex)}</b> 翻開暴露！`
        );
      }

      this.onRealUnitPresenceAt(u.side, u.hex);
      const wipedCount = this.checkColorFullRevealWipe(u.color, awardWipeVp);
      return { ok: true, wipedCount, unit: u };
    }

    /**
     * 每當某方「已暴露真身」進駐或現形於 hexId 時的戰場聯動（完全承襲原版第五版收束點聯動規則！）：
     *  1. 驅逐該格敵方偵察兵回預備區（若敵方無真身同格）
     *  2. 國軍真身單獨進駐浮橋岸 ➔ 焚毀相鄰紅軍工兵臨時浮橋
     *  3. 紅軍真身單獨進駐碉堡／民團格 ➔ 平毀碉堡／肅清民團封鎖
     *  4. 紅軍真身單獨進駐國軍五大機場城 ➔ 癱瘓該機場起降並首占獲 ＋3 勝利分！
     */
    onRealUnitPresenceAt(side, hexId) {
      const st = this.state;
      if (!st || !hexId) return;
      const oppSide = side === "red" ? "kmt" : "red";
      const oppRealHere = st.units.some(
        (e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === hexId
      );
      if (oppRealHere) return;

      // 1. Evict enemy scout back to reserve
      const scIdx = st.scouts[oppSide].findIndex((s) => s.hex === hexId);
      if (scIdx >= 0) {
        st.scouts[oppSide].splice(scIdx, 1);
        this.log("驅逐哨站", side, `🏃 ${side === "red" ? "紅方" : "藍方"}真身進駐 <b>${hexLabel(hexId)}</b>，驅逐敵方偵察兵退回預備區！`);
      }

      if (side === "kmt") {
        // 2. KMT revealed unit on pontoon bank burns adjacent Red pontoon
        for (const ek of [...st.markers.pontoonBridges]) {
          if (ek.startsWith(`${hexId}-`) || ek.endsWith(`-${hexId}`)) {
            st.markers.pontoonBridges.delete(ek);
            this.log("拆毀浮橋", "kmt", `🔥 國軍真身進駐 <b>${hexLabel(hexId)}</b>，隨即焚毀河岸之紅軍工兵臨時浮橋（${ek}）！`);
          }
        }
      } else if (side === "red") {
        // 3a. Red revealed unit destroys KMT pillbox
        if (st.markers.pillboxes.has(hexId)) {
          st.markers.pillboxes.delete(hexId);
          this.log("平毀碉堡", "red", `💥 紅軍真身攻克 <b>${hexLabel(hexId)}</b>，徹底平毀當地國軍永久碉堡群！`);
        }
        // 3b. Red revealed unit clears militia blockade
        if (st.markers.militia.has(hexId)) {
          st.markers.militia.delete(hexId);
          this.log("肅清民團", "red", `🚩 紅軍真身進駐 <b>${hexLabel(hexId)}</b>，一舉擊潰當地反動民團封鎖！`);
        }
        // 4. Red revealed unit captures & disables KMT airbase ONLY AFTER defeating the airbase garrison!
        if (AIRBASES.includes(hexId)) {
          this.checkAirbaseControlAward(hexId);
        }
      }
    }

    /**
     * 第五版紅藍雙 1／雙 6 零負擔動態山區天象（不加額外擲骰，直接讀戰略紅藍雙骰自然點數！）
     */
    checkDynamicWeatherFromPair(rRed, rBlue) {
      const st = this.state;
      if (!st || st.scenarioNum === 0) return;
      if (rRed === 1 && rBlue === 1) {
        if (!st.weather.airGrounded) {
          st.weather.airGrounded = true;
          this.log(
            "山區天象",
            "red",
            `🌧 <b>【天無三日晴・黔北濃霧停飛】</b>自然擲出 <b>紅 1 ＋ 藍 1</b>！低雲濃霧籠罩戰區，國軍五大機場全線停飛（空偵／空襲／空援暫時歸零），直至下次主動權易手放晴！`
          );
        }
      } else if (rRed === 6 && rBlue === 6) {
        st.weather.riverFlood = true;
        let washNote = "";
        if (st.markers.pontoonBridges && st.markers.pontoonBridges.size > 0) {
          const firstEk = [...st.markers.pontoonBridges][0];
          st.markers.pontoonBridges.delete(firstEk);
          washNote = `，並當場沖毀位於 <b>${firstEk}</b> 之紅軍臨時浮橋`;
        }
        this.log(
          "山區天象",
          "kmt",
          `🌊 <b>【赤水山洪暴漲】</b>自然擲出 <b>紅 6 ＋ 藍 6</b>！下次無橋涉渡赤水河之移動力強制 <b>−1（最低 1 點）</b>${washNote}！`
        );
      }
    }

    /**
     * 每次主動權易手時：1) 黔北濃霧放晴恢復空軍起降；2) 累計每滿 3 輪重整 1 次【曾希聖・二局破密】！
     */
    onInitiativeFlippedWeatherAndErju() {
      const st = this.state;
      if (!st || st.scenarioNum === 0) return;
      st.handoverCount = (st.handoverCount || 0) + 1;
      if (st.weather && st.weather.airGrounded) {
        st.weather.airGrounded = false;
        this.log("天象放晴", "kmt", `☀ <b>黔北濃霧隨主動權易手逐漸消散</b>，國軍五大機場恢復起降！`);
      }
      if (st.handoverCount > 0 && st.handoverCount % 3 === 0 && st.lastErjuRefreshHandover < st.handoverCount) {
        const redAlive = st.units.some((u) => u.side === "red" && !u.eliminated && !u.completed);
        const hqDead = st.units.some((u) => u.isHQ && u.eliminated);
        if (redAlive && !hqDead) {
          st.lastErjuRefreshHandover = st.handoverCount;
          if (!st.hqLeaders.red.includes("曾希聖") && !st.units.some((u) => !u.eliminated && u.leaders.includes("曾希聖"))) {
            st.hqLeaders.red.push("曾希聖");
          }
          if ((st.leaderUses["曾希聖"] || 0) <= 0) {
            st.leaderUses["曾希聖"] = 1;
            this.log(
              "二局破密重整",
              "red",
              `🏮 <b>【二局燈籠破密・常駐截電就緒】</b>主動權易手累計滿第 <b>${st.handoverCount}</b> 輪！紅軍二局破譯國軍新密電本，重新獲得 <b>1 次「曾希聖・二局破密」</b>免費貼情報機會！`
            );
          }
        }
      }
    }

    /**
     * 核心鐵律：唯有該顏色的全部存活真身同時翻開暴露時，才一次清除地圖上該色全部空白問號！
     * 絕不波及其他顏色（紅全揭不清黑，藍全揭不清白）。
     * 僅由敵方偵查／殲滅促成之全色清場頒發勝利分，己方主動整編／亮牌不白送敵方清場分。
     */
    checkColorFullRevealWipe(color, awardVp = true) {
      const living = this.getColorLivingUnits(color);
      const blanks = this.state.counters.filter((c) => c.color === color && !c.isReal);
      if (blanks.length === 0) return 0;

      const allRevealed = living.length === 0 || living.every((u) => u.revealed);
      if (!allRevealed) return 0;

      // Remove ALL blank counters of THIS color only!
      this.state.counters = this.state.counters.filter((c) => !(c.color === color && !c.isReal));

      // 全色清場撤回之空白問號全數歸還該色各存活縱隊本隊儲備（各隊填滿至本隊上限）！
      for (const u of living) {
        u.blankReserve = this.getUnitBlankCap(u);
      }

      const colorSide = COLOR_META[color].side;
      const oppSide = colorSide === "red" ? "kmt" : "red";

      this.log(
        "全色清場",
        oppSide,
        `💥 <b>【全色迷霧崩盤】</b>${COLOR_META[color].name}全部存活真身皆已同時暴露！地圖上剩餘 <b>${blanks.length}</b> 枚${COLOR_META[color].short}色空白問號全數撤離並歸還各存活縱隊本隊儲備！（其他顏色問號不受影響）`
      );

      if (awardVp) {
        this.state.stats.fullColorWipes[oppSide]++;
        const wipeTimes = (this.state.fullColorWipeCountByColor[color] || 0) + 1;
        this.state.fullColorWipeCountByColor[color] = wipeTimes;
        this.checkFullRevealVictoryMilestone(oppSide);
      }

      return blanks.length;
    }

    /**
     * 檢查「掌握對方全部行蹤（目標色群所有存活真身同時暴露）」里程碑：
     * 須由敵方偵查／伏擊／空襲／殲滅促成，絕不因己方主動亮牌整編白送敵方勝利！
     */
    checkFullRevealVictoryMilestone(winnerSide) {
      const st = this.state;
      if (!st || st.scenarioNum === 0) return false;
      const v = st.scenario && st.scenario.structured && st.scenario.structured.victory;
      if (!v) return false;
      const sideRules = v[winnerSide] || [];
      let hit = false;
      for (const r of sideRules) {
        const subRules = r.type === "allOf" ? r.clauses || [] : [r];
        for (const sr of subRules) {
          if (sr.type !== "fullReveal") continue;
          const targetColors = sr.targetColors || (winnerSide === "kmt" ? ["red", "black"] : ["blue", "white"]);
          const targetUnits = st.units.filter(
            (u) => targetColors.includes(u.color) && !u.eliminated && !u.completed
          );
          if (targetUnits.length > 0 && targetUnits.every((u) => u.revealed)) {
            if (!st.fullRevealAchieved[winnerSide]) {
              st.fullRevealAchieved[winnerSide] = true;
              this.log(
                "掌握全軍行蹤",
                winnerSide,
                `🔍 <b>【全面破霧・掌握全軍行蹤】</b>${winnerSide === "kmt" ? "藍方" : "紅方"}已令目標色群全部存活真身同時暴露！`
              );
            }
            hit = true;
          }
        }
      }
      return hit;
    }

    // ==================== ACTION 1: 隱匿佈霧（嚴格僅動用本隊儲備空白！） ====================

    canHideOrReplenish(unitId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.pendingBlankReturn || st.moveDraft) return false;
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) return false;
      if (u.revealed) return true;
      return (u.blankReserve || 0) > 0;
    }

    /**
     * 【1. 隱匿佈霧】：
     *  - 若目標縱隊已暴露，將其（及同格同色已暴露友軍）翻回問號面置於原格；
     *  - 嚴格僅能將「存在自己縱隊本隊儲備欄」內之空白問號補充放到真身所在格，絕不從地圖上抽回、亦不挪用其他縱隊儲備！
     *  - 若本隊儲備為 0，仍可單純翻回 1 枚真身問號（0 空白）；
     *  - 保留主動權！
     */
    actionHideAndFog(unitId) {
      const st = this.state;
      if (!this.canHideOrReplenish(unitId)) {
        return { ok: false, msg: "目前無法執行【1. 隱匿佈霧】（須於己方主動權、選擇已暴露真身或本隊儲備尚有空白之縱隊）。" };
      }
      const u = this.getUnit(unitId);
      // Flip target revealed unit AND any co-located revealed units of the SAME color back to ? together!
      const coExposed = st.units.filter(
        (x) => x.side === u.side && x.color === u.color && x.hex === u.hex && x.revealed && !x.eliminated && !x.completed
      );
      const wasAirbaseCtrl = u.side === "red" && AIRBASES.includes(u.hex) && this.isAirbaseControlledByRed(u.hex);
      const wasRevealed = coExposed.length > 0;
      let addedBlanks = 0;

      if (wasRevealed) {
        for (const eu of coExposed) {
          eu.revealed = false;
          st.counters.push(this.makeCounter(eu.side, eu.color, eu.hex, true, eu.id));
          const give = Math.min(eu.blankReserve || 0, this.getUnitBlankCap(eu));
          for (let i = 0; i < give; i++) {
            st.counters.push(this.makeCounter(eu.side, eu.color, eu.hex, false, null));
          }
          eu.blankReserve = Math.max(0, (eu.blankReserve || 0) - give);
          addedBlanks += give;
        }
      } else {
        // Hidden unit deploying ONLY its own reserved blanks onto its own hex
        const give = Math.min(u.blankReserve || 0, this.getUnitBlankCap(u));
        for (let i = 0; i < give; i++) {
          st.counters.push(this.makeCounter(u.side, u.color, u.hex, false, null));
        }
        u.blankReserve = Math.max(0, (u.blankReserve || 0) - give);
        addedBlanks += give;
      }

      if (wasAirbaseCtrl && !this.isAirbaseControlledByRed(u.hex)) {
        this.log("機場復飛", "kmt", `✈ 紅軍於 <b>${hexLabel(u.hex)}</b> 蓋回問號隱匿撤出控制，該國軍機場恢復起降運作！`);
      }

      // Shuffle counter ordering in this hex so opponent cannot track which slot is real!
      const inHex = st.counters.filter((c) => c.hex === u.hex && c.color === u.color);
      const others = st.counters.filter((c) => !(c.hex === u.hex && c.color === u.color));
      this.shuffleArray(inHex);
      st.counters = [...others, ...inHex];

      this.recordActionStat("hide");
      st.stats.hidesUsed[u.side]++;
      this.pushActionAnim({
        kind: "hide_fog",
        side: u.side,
        color: u.color,
        fromHex: u.hex,
        toHex: u.hex,
        addedBlanks,
        wasRevealed,
        badgeText: wasRevealed
          ? addedBlanks > 0
            ? `🌫 隱匿佈霧（＋${addedBlanks} 空白）`
            : "🌫 翻回問號隱匿"
          : `🌫 補放 ${addedBlanks} 枚空白迷霧`,
      });

      const totalNow = this.getColorActiveCounters(u.color).length;
      const flippedNames = wasRevealed ? coExposed.map((x) => x.name).join("、") : u.name;
      this.log(
        "隱匿佈霧",
        u.side,
        wasRevealed
          ? addedBlanks > 0
            ? `🌫 <b>${flippedNames}</b> 於 <b>${hexLabel(u.hex)}</b> 翻回問號面，並從<b>本隊儲備</b>補放 <b>${addedBlanks}</b> 枚空白問號（該色場上現共 ${totalNow} 枚問號），<b>保留主動權</b>！`
            : `🌫 <b>${flippedNames}</b> 於 <b>${hexLabel(u.hex)}</b> 單獨翻回問號面（本隊空白儲備為 0，未補放空白問號），<b>保留主動權</b>！`
          : `🌫 <b>${u.name}</b> 於 <b>${hexLabel(u.hex)}</b> 從<b>本隊儲備</b>同格投放 <b>${addedBlanks}</b> 枚空白問號（該色場上現共 ${totalNow} 枚問號），<b>保留主動權</b>！`
      );
      this.emit();
      return { ok: true, wasRevealed, addedBlanks, hex: u.hex };
    }

    // ==================== ACTION 9: 主動翻牌（翻開己方算子：真身留駐原格／空白公開示牌歸隊，不觸發主動權檢定！） ====================

    getLegalFlipOwnCounterOptions(side) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.pendingBlankReturn || st.moveDraft) return [];
      const myCounters = st.counters.filter((c) => c.side === side);
      const out = [];
      for (const c of myCounters) {
        if (c.isReal) {
          const u = this.getUnit(c.realUnitId);
          if (u && !u.eliminated && !u.completed) {
            out.push({ counter: c, isReal: true, realUnit: u, receivers: [] });
          }
        } else {
          const receivers = this.getBlankReturnEligibleUnits(side, c.color);
          out.push({ counter: c, isReal: false, realUnit: null, receivers });
        }
      }
      return out;
    }

    getLegalRecallBlankOptions(side) {
      return this.getLegalFlipOwnCounterOptions(side)
        .filter((o) => !o.isReal && o.receivers.some((u) => u.hex !== o.counter.hex))
        .map((o) => ({ counter: o.counter, receivers: o.receivers.filter((u) => u.hex !== o.counter.hex) }));
    }

    /**
     * 【9. 主動翻牌（獨立行動・保留主動權）】：
     *  - 主動公開翻開地圖上任一枚己方問號算子：
     *    ① 若底牌為【真實縱隊】：該真身即刻明牌留駐原格（觸發同格進駐效果與清場檢查但不白送敵清場分）；
     *    ② 若底牌為【空白疑兵】：向對手公開翻面確認為空白後撤離地圖，歸入您指定之任一支同色存活縱隊本隊儲備（受本隊上限約束）；
     *  - 完全不觸發任何主動權移交、奪權或爭權檢定！
     */
    actionFlipOwnCounter(counterId, targetUnitId = null) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.pendingBlankReturn || st.moveDraft) {
        return { ok: false, msg: "目前無法執行【9. 主動翻牌】。" };
      }
      const side = st.initiative;
      const c = this.getCounter(counterId);
      if (!c || c.side !== side) {
        return { ok: false, msg: "找不到合法的己方地圖問號算子。" };
      }

      // 分支一：翻開的是【真實縱隊】 ➔ 明牌留駐原格，保留主動權！
      if (c.isReal) {
        const u = this.getUnit(c.realUnitId);
        if (!u || u.eliminated || u.completed) {
          return { ok: false, msg: "找不到對應的真實縱隊。" };
        }
        const fromHex = c.hex;
        // 主動翻牌暴露真身（若因此觸發全色清場，不白送敵方清場勝利分）
        const rev = this.revealRealUnit(u.id, "", false);
        this.recordActionStat("flip_own");
        if (st.stats && st.stats.ownReveals) st.stats.ownReveals[side]++;
        this.pushActionAnim({
          kind: "flip_real",
          side,
          color: c.color,
          fromHex,
          toHex: fromHex,
          unitName: u.name,
          badgeText: `🃏 主動亮牌：${u.name}`,
        });
        this.log(
          "主動翻牌",
          side,
          `🃏 <b>【9. 主動翻牌・真身現形】</b>${side === "red" ? "紅方" : "藍方"}於 <b>${hexLabel(fromHex)}</b> 主動翻開問號，真實縱隊 <b>【${u.name}（${u.cubes} 塊・移動力 ${this.getUnitMP(
            u
          )}）】</b> 明牌留駐該格${rev.wipedCount > 0 ? `（全同色已現形，撤回 ${rev.wipedCount} 枚空白至各隊儲備）` : ""}，<b>保留主動權</b>！`
        );
        this.checkEndConditions();
        this.emit();
        return { ok: true, flippedKind: "real", hex: fromHex, unit: u, wipedCount: rev.wipedCount || 0 };
      }

      // 分支二：翻開的是【空白疑兵】 ➔ 公開示牌確認為空白後歸入任一支同色存活縱隊儲備，保留主動權！
      const elig = this.getBlankReturnEligibleUnits(side, c.color);
      let u = null;
      if (targetUnitId) {
        u = this.getUnit(targetUnitId);
        if (!u || u.side !== side || u.color !== c.color || u.eliminated || u.completed) {
          return { ok: false, msg: "空白問號必須歸入一支場上存活的同色真實縱隊！" };
        }
        const cap = this.getUnitBlankCap(u);
        if ((u.blankReserve || 0) >= cap) {
          return { ok: false, msg: `【${u.name}】本隊空白儲備已達上限（${cap}/${cap}），請改選其他同色縱隊。` };
        }
      } else if (elig.length > 0) {
        u = this.pickDefaultBlankReturnUnit(side, c.color) || elig[0];
      }

      const fromHex = c.hex;
      st.counters = st.counters.filter((x) => x.id !== c.id);
      this.recordActionStat("flip_own");
      if (st.stats && st.stats.blanksRecalled) st.stats.blanksRecalled[side]++;
      this.pushActionAnim({
        kind: "flip_blank",
        side,
        color: c.color,
        fromHex,
        toHex: fromHex,
        targetUnitName: u ? u.name : "",
        badgeText: u ? `📥 示牌空白歸隊（${u.name}）` : "📥 示牌撤除空白",
      });

      if (u) {
        const cap = this.getUnitBlankCap(u);
        u.blankReserve = (u.blankReserve || 0) + 1;
        this.log(
          "主動翻牌",
          side,
          `📥 <b>【9. 主動翻牌・示牌空白歸隊】</b>${side === "red" ? "紅方" : "藍方"}自 <b>${hexLabel(fromHex)}</b> 主動翻開 1 枚${COLOR_META[c.color].short}色問號，<b>向對手公開翻面確認為【空白疑兵】</b>後撤離地圖，歸入 <b>【${u.name}】</b> 本隊儲備（現 ${u.blankReserve}/${cap}），<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true, flippedKind: "blank", fromHex, targetUnit: u, reserveNow: u.blankReserve, cap };
      }

      // 極罕見特例（例如羅炳輝額外投入暫破上限之疑兵，且全色儲備皆已滿額）：直接公開示牌移除
      this.log(
        "主動翻牌",
        side,
        `📥 <b>【9. 主動翻牌・示牌撤除額外疑兵】</b>${side === "red" ? "紅方" : "藍方"}自 <b>${hexLabel(fromHex)}</b> 主動翻開 1 枚額外疑兵，向對手確認為空白後撤離地圖，<b>保留主動權</b>！`
      );
      this.emit();
      return { ok: true, flippedKind: "blank", fromHex, targetUnit: null, reserveNow: 0, cap: 0 };
    }

    actionRecallBlank(counterId, targetUnitId) {
      const c = this.getCounter(counterId);
      if (c && c.isReal) {
        return { ok: false, msg: "此為真實縱隊；若欲翻開真身留駐原格，請使用【9. 主動翻牌】。" };
      }
      return this.actionFlipOwnCounter(counterId, targetUnitId);
    }

    // ==================== ACTION 2: 行軍移動（三步驟：宣告編隊 ➔ 勾選啟動單位 ➔ 同格堆疊同走／異格分走並交權） ====================

    /**
     * 回傳該色可供「問號算子」宣告之尚未暴露存活編隊（高速傘鐵律：已暴露明牌真身不可由問號假冒！）。
     */
    getDeclarableUnitsForColor(side, color) {
      if (!this.state) return [];
      const living = this.state.units.filter((u) => u.side === side && u.color === color && !u.eliminated && !u.completed);
      return living.filter((u) => !u.revealed);
    }

    /**
     * 步驟一：回傳本方所有可宣告行軍之存活編隊（明確區分「問號面」與「非問號面已翻開真身」）。
     */
    getMovableFormations(side) {
      if (!this.state) return [];
      return this.state.units
        .filter((u) => u.side === side && !u.eliminated && !u.completed)
        .map((u) => {
          const sameColorCounters = this.state.counters.filter((c) => c.side === side && c.color === u.color);
          return {
            unit: u,
            faceKind: u.revealed ? "revealed" : "hidden",
            mp: this.getUnitMP(u),
            canActivate: u.revealed ? true : sameColorCounters.length > 0,
            sameColorCounterCount: sameColorCounters.length,
          };
        });
    }

    getMoveGroup(draft, groupOrTokenId) {
      if (!draft || !groupOrTokenId) return null;
      if (draft.groups && draft.groups[groupOrTokenId]) return draft.groups[groupOrTokenId];
      if (draft.tokenToGroup && draft.tokenToGroup[groupOrTokenId]) {
        return draft.groups[draft.tokenToGroup[groupOrTokenId]] || null;
      }
      return null;
    }

    /**
     * 開啟三步驟互動式行軍草稿：
     *  1. 宣告本次移動的編隊（declaredUnitId）；
     *  2. 啟動該編隊的算子（嚴格禁止「非問號面真身」與「問號面算子」混同啟動！）：
     *     - 若宣告編隊已翻開真身（非問號面）：僅啟動該 1 支已翻開真身，嚴禁帶入任何問號或其他真身；
     *     - 若宣告編隊仍在迷霧中（問號面）：僅可勾選同色問號算子（不限數量、同格不必全選），一律獲得該編隊移動力；
     *  3. 同格同時啟動之問號強制綁成單一堆疊一起移動；不同格啟動之問號則分別獨立移動；移動完畢立即移交主動權！
     */
    beginMoveDraft(color, declaredUnitId, selectedCounterIds = null) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.pendingBlankReturn || st.moveDraft) {
        return { ok: false, msg: "目前無法開始行軍移動。" };
      }
      const side = st.initiative;
      const decl = st.units.find(
        (u) => u.id === declaredUnitId && u.side === side && u.color === color && !u.eliminated && !u.completed
      );
      if (!decl) {
        return { ok: false, msg: "找不到合法的己方存活編隊可宣告移動！" };
      }
      const declMP = this.getUnitMP(decl);
      const groups = {};
      const tokens = {};
      const tokenToGroup = {};

      // 分支甲：宣告之編隊為「非問號面朝上（已翻開真身）」➔ 僅單獨啟動該 1 支真身，嚴禁混帶任何問號！
      if (decl.revealed) {
        if (Array.isArray(selectedCounterIds) && selectedCounterIds.length > 0) {
          return { ok: false, msg: "非問號面朝上的真身算子不可與問號算子一起啟動！" };
        }
        const gid = `U:${decl.id}`;
        const grp = {
          id: gid,
          kind: "unit",
          unitId: decl.id,
          memberIds: [gid],
          color: decl.color,
          isSecurityCorps: Boolean(decl.isSecurityCorps),
          origHex: decl.hex,
          curHex: decl.hex,
          path: [decl.hex],
          spent: 0,
          declaredMP: declMP,
          trueMP: declMP,
          riverRolled: false,
          riverRollVal: null,
          scoutFlagged: false,
        };
        groups[gid] = grp;
        tokens[gid] = grp;
        tokenToGroup[gid] = gid;

        st.moveDraft = {
          side,
          color: decl.color,
          activationKind: "revealed_unit",
          declaredUnitId: decl.id,
          declaredName: decl.name,
          declaredMP: declMP,
          selectedGroupId: gid,
          selectedTokenId: gid,
          groups,
          tokens,
          tokenToGroup,
        };
        this.emit();
        return { ok: true, draft: st.moveDraft };
      }

      // 分支乙：宣告之編隊為「問號面朝上（未暴露）」➔ 僅可啟動同色問號算子（嚴禁混入任何已翻開真身！），同格必成堆疊！
      const colorCounters = st.counters.filter((x) => x.side === side && x.color === color);
      if (colorCounters.length === 0) {
        return { ok: false, msg: "地圖上目前沒有可啟動的同色問號算子。" };
      }

      let chosenCounters = [];
      if (Array.isArray(selectedCounterIds)) {
        if (selectedCounterIds.length === 0) {
          return { ok: false, msg: "請至少勾選 1 枚同色問號算子啟動！" };
        }
        const seen = new Set();
        for (const cid of selectedCounterIds) {
          if (typeof cid === "string" && cid.startsWith("U:")) {
            return { ok: false, msg: "非問號面朝上的真身算子不可與問號算子一起啟動！" };
          }
          if (seen.has(cid)) continue;
          const found = colorCounters.find((c) => c.id === cid);
          if (!found) {
            return { ok: false, msg: "所選單位包含非同色或非問號面之非法算子！" };
          }
          seen.add(cid);
          chosenCounters.push(found);
        }
      } else {
        chosenCounters = colorCounters;
      }

      // 步驟三核心不變量：依起始六角格分組！同格同時啟動之問號自動綁成單一不可拆分之移動堆疊；不同格則分別獨立移動！
      const byOrigHex = new Map();
      for (const c of chosenCounters) {
        if (!byOrigHex.has(c.hex)) byOrigHex.set(c.hex, []);
        byOrigHex.get(c.hex).push(c);
      }

      const groupIds = [];
      for (const [hx, list] of byOrigHex.entries()) {
        const gid = `G:${hx}`;
        const memberIds = list.map((c) => c.id);
        const grp = {
          id: gid,
          kind: "stack",
          color,
          isSecurityCorps: Boolean(decl.isSecurityCorps),
          memberIds,
          origHex: hx,
          curHex: hx,
          path: [hx],
          spent: 0,
          declaredMP: declMP,
          trueMP: declMP,
          riverRolled: false,
          riverRollVal: null,
          scoutFlagged: false,
        };
        groups[gid] = grp;
        groupIds.push(gid);
        for (const cid of memberIds) {
          tokens[cid] = grp;
          tokenToGroup[cid] = gid;
        }
      }

      st.moveDraft = {
        side,
        color,
        activationKind: "hidden_counters",
        declaredUnitId: decl.id,
        declaredName: decl.name,
        declaredMP: declMP,
        selectedGroupId: groupIds[0],
        selectedTokenId: groupIds[0],
        groups,
        tokens,
        tokenToGroup,
      };
      this.emit();
      return { ok: true, draft: st.moveDraft };
    }

    selectMoveToken(groupOrTokenId) {
      const draft = this.state && this.state.moveDraft;
      const grp = this.getMoveGroup(draft, groupOrTokenId);
      if (!grp) return { ok: false };
      draft.selectedGroupId = grp.id;
      draft.selectedTokenId = grp.id;
      this.emit();
      return { ok: true, groupId: grp.id };
    }

    getMoveTokenBudget(tok) {
      if (tok.riverRolled && tok.riverRollVal != null) {
        return Math.min(tok.trueMP, tok.riverRollVal);
      }
      return tok.trueMP;
    }

    getReachableNextHexes(groupOrTokenId) {
      const draft = this.state && this.state.moveDraft;
      const tok = this.getMoveGroup(draft, groupOrTokenId);
      if (!tok) return [];
      const h = HEXES[tok.curHex];
      if (!h) return [];
      const budget = this.getMoveTokenBudget(tok);
      const out = [];
      for (const nb of h.nb || []) {
        const leg = this.checkStepLegality(draft.side, tok.curHex, nb);
        if (!leg.ok) continue;
        const cost = this.getStepMoveCost(tok.color, tok.isSecurityCorps, tok.curHex, nb);
        // Allow stepping into unbridged Chishui river if not yet rolled (roll determines remaining budget) or within budget
        if (leg.unbridgedRiver && !tok.riverRolled) {
          out.push({ hex: nb, cost, unbridgedRiver: true, ferry: leg.ferry });
        } else if (roundHalf(tok.spent + cost) <= budget) {
          out.push({ hex: nb, cost, unbridgedRiver: false, ferry: leg.ferry });
        }
      }
      return out;
    }

    stepMoveToken(groupOrTokenId, toHex) {
      const st = this.state;
      const draft = st && st.moveDraft;
      if (!draft) return { ok: false, msg: "尚未啟動行軍草稿。" };
      const tok = this.getMoveGroup(draft, groupOrTokenId);
      if (!tok) return { ok: false, msg: "找不到該已啟動的行軍單位或堆疊。" };

      // Undo last step if clicking previous hex
      if (tok.path.length >= 2 && tok.path[tok.path.length - 2] === toHex) {
        const popped = tok.path.pop();
        const prev = tok.path[tok.path.length - 1];
        const refund = this.getStepMoveCost(tok.color, tok.isSecurityCorps, prev, popped);
        tok.spent = Math.max(0, roundHalf(tok.spent - refund));
        tok.curHex = prev;
        this.emit();
        return { ok: true, undone: true };
      }

      const leg = this.checkStepLegality(draft.side, tok.curHex, toHex);
      if (!leg.ok) return { ok: false, msg: leg.reason };

      const cost = this.getStepMoveCost(tok.color, tok.isSecurityCorps, tok.curHex, toHex);
      if (leg.unbridgedRiver && !tok.riverRolled) {
        const useLinAuto6 = draft.side === "red" && st.leaderBuffs && st.leaderBuffs.linRiverAuto6;
        let roll = useLinAuto6 ? 6 : this.d6();
        let floodNote = "";
        if (!useLinAuto6 && st.weather && st.weather.riverFlood) {
          st.weather.riverFlood = false;
          roll = Math.max(1, roll - 1);
          floodNote = "（受赤水山洪 −1）";
        }
        tok.riverRolled = true;
        tok.riverRollVal = roll;
        const cap = Math.min(tok.trueMP, roll);
        if (roundHalf(tok.spent + cost) > cap) {
          this.log(
            "赤水涉水",
            draft.side,
            `🌊 無橋涉渡赤水河擲單顆六面骰 <b>${roll} 點</b>${floodNote}（可用上限 ${cap} 點），水急難渡無法前進至 ${hexLabel(toHex)}！`,
            renderDiceStripHtml([{ color: draft.side === "red" ? "red" : "blue", value: roll }])
          );
          this.emit();
          return { ok: false, msg: `無橋涉水擲出 ${roll} 點${floodNote}，移動力不足以跨越此河段！` };
        }
        this.log(
          "赤水涉水",
          draft.side,
          useLinAuto6
            ? `⚡ <b>林彪【神速先鋒】</b>發威！無橋涉渡赤水河免擲骰直取 <b>6 點</b>（本組本輪移動力上限 ${cap} 點）！`
            : `🌊 無橋涉渡赤水河擲單顆六面骰 <b>${roll} 點</b>${floodNote}（本組本輪移動力上限 ${cap} 點）！`,
          renderDiceStripHtml([{ color: draft.side === "red" ? "red" : "blue", value: roll }])
        );
      }

      const budget = this.getMoveTokenBudget(tok);
      if (roundHalf(tok.spent + cost) > budget) {
        return {
          ok: false,
          msg: `移動力不足（已耗 ${fmtMP(tok.spent)} ＋ 本步 ${fmtMP(cost)} ＞ 上限 ${fmtMP(budget)} 點）！`,
        };
      }

      tok.path.push(toHex);
      tok.curHex = toHex;
      tok.spent = roundHalf(tok.spent + cost);

      // Enemy scout OR KMT militia detection on pass-through (flags all counters in this moving stack!)
      const oppSide = draft.side === "red" ? "kmt" : "red";
      const hitScout = st.scouts[oppSide].some((s) => s.hex === toHex);
      const hitMilitia = draft.side === "red" && st.markers.militia && st.markers.militia.has(toHex);
      if (hitScout || hitMilitia) {
        tok.scoutFlagged = true;
      }

      this.emit();
      return { ok: true, curHex: toHex, spent: tok.spent, remaining: roundHalf(budget - tok.spent) };
    }

    cancelMoveDraft() {
      if (!this.state || !this.state.moveDraft) return { ok: false };
      this.state.moveDraft = null;
      this.emit();
      return { ok: true };
    }

    /**
     * 確認完成【2. 行軍移動】：
     *  - 套用所有已移動群組／堆疊或明牌真身之新位置（走進敵方問號格絕不自動翻牌！）
     *  - 移動結束後立即【移交主動權】給對手！
     */
    commitMoveDraft() {
      const st = this.state;
      const draft = st && st.moveDraft;
      if (!draft) return { ok: false, msg: "沒有進行中的行軍草稿。" };

      let movedCounters = 0;
      let movedUnits = 0;
      let movedGroups = 0;
      let scoutSpotted = 0;
      const movedTrails = [];

      for (const grp of Object.values(draft.groups)) {
        if (grp.curHex === grp.origHex) continue;
        movedGroups++;
        if (grp.kind === "stack") {
          movedTrails.push({
            kind: "stack",
            color: draft.color,
            side: draft.side,
            path: [...grp.path],
            count: grp.memberIds.length,
            scoutFlagged: Boolean(grp.scoutFlagged),
          });
          for (const cid of grp.memberIds) {
            const c = this.getCounter(cid);
            if (!c) continue;
            c.hex = grp.curHex;
            c.lastMoveSteps = grp.path.length - 1;
            c.lastMoveCost = grp.spent;
            c.lastDeclaredId = draft.declaredUnitId;
            c.lastDeclaredName = draft.declaredName;
            if (grp.scoutFlagged) {
              c.intel = true;
              scoutSpotted++;
            }
            if (c.isReal && c.realUnitId) {
              const ru = this.getUnit(c.realUnitId);
              if (ru) ru.hex = grp.curHex;
            }
            movedCounters++;
          }
        } else {
          const u = this.getUnit(grp.unitId);
          if (u) {
            const ld0 = u.leaders && u.leaders[0] ? LEADERS[u.leaders[0]] : null;
            movedTrails.push({
              kind: "unit",
              color: u.color,
              side: u.side,
              path: [...grp.path],
              count: 1,
              unitId: u.id,
              unitName: u.name,
              cubes: u.cubes,
              leaderImg: (ld0 && ld0.img) || `unit_${u.color}.webp`,
            });
            const wasAirCtrl = u.side === "red" && AIRBASES.includes(grp.origHex) && this.isAirbaseControlledByRed(grp.origHex);
            u.hex = grp.curHex;
            if (wasAirCtrl && !this.isAirbaseControlledByRed(grp.origHex)) {
              this.log("機場復飛", "kmt", `✈ 紅軍撤離 <b>${hexLabel(grp.origHex)}</b>，該國軍機場恢復起降運作！`);
            }
            this.onRealUnitPresenceAt(u.side, u.hex);
            movedUnits++;
          }
        }
      }

      if (movedCounters === 0 && movedUnits === 0) {
        return { ok: false, msg: "尚未移動任何已啟動單位！請先點擊目標相鄰格移動，或按「取消」。" };
      }

      // Shuffle counter array slightly so ordering never reveals identity
      this.shuffleArray(st.counters);

      const totalMoved = movedCounters + movedUnits;
      const colorName = COLOR_META[draft.color].name;
      const side = draft.side;
      const actKind = draft.activationKind;
      st.moveDraft = null;
      st.lastMoveAnim = {
        seq: ++this.animSeq,
        side,
        color: draft.color,
        activationKind: actKind,
        declaredName: draft.declaredName,
        groups: movedTrails,
        step: st.actionCount + 1,
      };
      if (st.leaderBuffs) {
        if (st.leaderBuffs.mpBoostUnitId && draft.declaredUnitId === st.leaderBuffs.mpBoostUnitId) {
          st.leaderBuffs.mpBoostUnitId = null;
          st.leaderBuffs.linRiverAuto6 = false;
        } else if (st.leaderBuffs.mpBoostUnitId) {
          const bu = this.getUnit(st.leaderBuffs.mpBoostUnitId);
          if (bu && bu.side === side && bu.color === draft.color) {
            st.leaderBuffs.mpBoostUnitId = null;
            st.leaderBuffs.linRiverAuto6 = false;
          }
        }
        if (st.leaderBuffs.enemyMovePenalty && st.leaderBuffs.enemyMovePenalty[side] > 0) {
          st.leaderBuffs.enemyMovePenalty[side] = 0;
        }
      }

      this.recordActionStat("move");
      this.log(
        "行軍移動",
        side,
        actKind === "revealed_unit"
          ? `🥾 <b>${colorName}</b> 宣告並單獨啟動已翻開真身「<b>${draft.declaredName}</b>（移動力 ${draft.declaredMP}）」完成行軍，<b>移交主動權</b>！`
          : `🥾 <b>${colorName}</b> 宣告以「<b>${draft.declaredName}</b>（移動力 ${draft.declaredMP}）」啟動 <b>${movedCounters}</b> 枚問號（共 <b>${movedGroups}</b> 組堆疊／單位）完成行軍${
              scoutSpotted > 0 ? `（其中 <b>${scoutSpotted}</b> 枚遭敵偵察兵或民團截獲掛上「情報」標記！）` : ""
            }，<b>移交主動權</b>！`
      );

      this.checkEndConditions();
      if (!st.ended) {
        this.handoverInitiative("行軍移動結束，主動權移交對手");
      } else {
        this.emit();
      }
      return { ok: true, totalMoved, movedGroups, scoutSpotted };
    }

    /**
     * 給電腦對手與自動化測試用的單次原子行軍指令（嚴格檢核全新三步驟移動鐵律！）：
     *  - 禁止混同「非問號面真身」與「問號面算子」；
     *  - 宣告已翻開真身時僅限移動該 1 支真身；
     *  - 宣告未暴露問號編隊時，同起始格同時啟動之多枚問號必須走完全相同路徑（整疊同走）！
     */
    executeMovePlan(color, declaredUnitId, movePlans) {
      const st = this.state;
      if (!st || !Array.isArray(movePlans) || movePlans.length === 0) {
        return { ok: false, msg: "行軍計畫不可為空。" };
      }
      const side = st.initiative;
      const decl = st.units.find(
        (u) => u.id === declaredUnitId && u.side === side && u.color === color && !u.eliminated && !u.completed
      );
      if (!decl) return { ok: false, msg: "找不到合法之宣告編隊。" };

      const unitPlans = [];
      const counterPlans = [];
      for (const p of movePlans) {
        if (!p || !p.tokenId) continue;
        if (String(p.tokenId).startsWith("U:")) unitPlans.push(p);
        else counterPlans.push(p);
      }

      if (unitPlans.length > 0 && counterPlans.length > 0) {
        return { ok: false, msg: "非問號面朝上的真身算子不可與問號算子一起啟動！" };
      }

      if (decl.revealed) {
        if (counterPlans.length > 0) {
          return { ok: false, msg: "宣告已翻開真身編隊時，不可啟動任何問號算子！" };
        }
        if (unitPlans.length !== 1 || unitPlans[0].tokenId !== `U:${decl.id}`) {
          return { ok: false, msg: "宣告已翻開真身編隊時，僅能單獨啟動該 1 支真身！" };
        }
        const r0 = this.beginMoveDraft(color, declaredUnitId);
        if (!r0.ok) return r0;
        for (const h of unitPlans[0].path || []) {
          const r = this.stepMoveToken(`U:${decl.id}`, h);
          if (!r.ok) break;
        }
        const res = this.commitMoveDraft();
        if (!res.ok) this.cancelMoveDraft();
        return res;
      }

      // Hidden `?` formation activation
      if (unitPlans.length > 0) {
        return { ok: false, msg: "宣告未暴露問號編隊時，不可混同啟動非問號面真身算子！" };
      }

      const activatedIds = [];
      const pathByOrigHex = new Map();
      const pathKeyByOrigHex = new Map();
      for (const cp of counterPlans) {
        const c = this.getCounter(cp.tokenId);
        if (!c || c.side !== side || c.color !== color) {
          return { ok: false, msg: "包含非法或異色之問號算子。" };
        }
        const pArr = Array.isArray(cp.path) ? cp.path : [];
        const pKey = pArr.join(">");
        if (pathKeyByOrigHex.has(c.hex) && pathKeyByOrigHex.get(c.hex) !== pKey) {
          return { ok: false, msg: "同格同時啟動之問號算子必須當成堆疊一起移動，不可於同次移動中分頭行軍！" };
        }
        pathKeyByOrigHex.set(c.hex, pKey);
        pathByOrigHex.set(c.hex, pArr);
        activatedIds.push(c.id);
      }

      const r0 = this.beginMoveDraft(color, declaredUnitId, activatedIds);
      if (!r0.ok) return r0;
      for (const [hx, path] of pathByOrigHex.entries()) {
        const gid = `G:${hx}`;
        for (const h of path) {
          const r = this.stepMoveToken(gid, h);
          if (!r.ok) break;
        }
      }
      const res = this.commitMoveDraft();
      if (!res.ok) this.cancelMoveDraft();
      return res;
    }

    // ==================== ACTION 3: 整編／會合（須暴露真身、受固定縱隊編制上限約束、分合後交出主動權） ====================

    canSplitUnit(unitId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, reason: "目前無法執行拆分。" };
      }
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) {
        return { ok: false, reason: "找不到合法己方縱隊。" };
      }
      if (u.cubes < 2) {
        return { ok: false, reason: "至少須有 2 顆木塊方可拆出分隊。" };
      }
      const sideActive = st.units.filter((x) => x.side === u.side && !x.eliminated && !x.completed).length;
      if (sideActive >= MAX_SIDE_UNITS) {
        return { ok: false, reason: `己方在場縱隊數已達固定上限（${MAX_SIDE_UNITS} 支）。` };
      }
      const colorCap = (COLOR_META[u.color] && COLOR_META[u.color].maxSlots) || 5;
      const colorActive = st.units.filter((x) => x.color === u.color && !x.eliminated && !x.completed).length;
      if (colorActive >= colorCap) {
        return { ok: false, reason: `${COLOR_META[u.color].name}已達固定縱隊編制上限（${colorCap} 支），無空餘番號可拆分。` };
      }
      if (u.isSecurityCorps) {
        const secActive = st.units.filter((x) => x.isSecurityCorps && !x.eliminated && !x.completed).length;
        if (secActive >= 1) {
          return { ok: false, reason: "地方保安團編制僅限 1 支，不可再往下拆分。" };
        }
      }
      return { ok: true, maxSplit: u.cubes - 1, colorRemainingSlots: colorCap - colorActive };
    }

    actionSplitUnit(unitId, splitCubes, newName) {
      const st = this.state;
      const chk = this.canSplitUnit(unitId);
      if (!chk.ok) return { ok: false, msg: chk.reason };
      const u = this.getUnit(unitId);
      const amt = Math.floor(Number(splitCubes) || 0);
      if (amt < 1 || amt >= u.cubes) {
        return { ok: false, msg: "拆分木塊數須介於 1 至現有木塊減 1 之間。" };
      }
      // Rule: MUST reveal real unit to split, then enter VforI (爭奪主動權) instead of automatic handover!
      const oldBlankCapU = this.getUnitBlankCap(u);
      this.revealRealUnit(u.id, "執行【拆分縱隊】主動亮牌：", false);
      u.cubes -= amt;
      const newBlankCapU = this.getUnitBlankCap(u);
      if (newBlankCapU > oldBlankCapU) {
        u.blankReserve = Math.min(newBlankCapU, (u.blankReserve || 0) + (newBlankCapU - oldBlankCapU));
      }

      const subIdx = st.units.filter((x) => x.color === u.color).length + 1;
      const baseName = u.name.replace(/分隊$/, "");
      const newUnit = {
        id: `${u.id}-S${subIdx}`,
        name: newName || `${baseName}分隊`,
        side: u.side,
        color: u.color,
        isSecurityCorps: u.isSecurityCorps,
        cubes: amt,
        maxCubes: u.maxCubes,
        leaders: u.leaders.length > 1 ? [u.leaders.pop()] : [],
        hasBaggage: false,
        isHQ: false,
        isSplitDetachment: true,
        revealed: true,
        hex: u.hex,
        eliminated: false,
        completed: false,
        evasive: 0,
        firstReconScored: false,
        blankReserve: 0,
      };
      newUnit.blankReserve = this.getUnitBlankCap(newUnit);
      st.units.push(newUnit);

      this.recordActionStat("reorg_split");
      this.pushActionAnim({
        kind: "split_unit",
        side: u.side,
        color: u.color,
        fromHex: u.hex,
        toHex: u.hex,
        unitName: newUnit.name,
        splitCubes: amt,
        badgeText: `✂ 拆出 ${newUnit.name}（${amt} 塊）`,
      });
      const newQuotaTotal = this.getColorQuotaTotal(u.color);
      this.log(
        "整編拆分",
        u.side,
        `✂ <b>${u.name}</b> 於 <b>${hexLabel(u.hex)}</b> 拆出 <b>${newUnit.name}</b>（${amt} 塊・移動力 ${this.getUnitMP(newUnit)}），本隊餘 ${u.cubes} 塊（移動力 ${this.getUnitMP(
          u
        )}），${COLOR_META[u.color].name}問號上限升至 <b>${newQuotaTotal} 枚</b>！雙隊暴露整編，雙方進入<b>爭奪主動權（爭權）</b>！`
      );
      this.promptInitiative("VforI", "完成拆分縱隊（雙隊現形整編），雙方爭奪主動權");
      return { ok: true, newUnit };
    }

    actionMergeUnits(fromUnitId, toUnitId, transferCubes = null) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "目前無法執行合併調撥。" };
      }
      const a = this.getUnit(fromUnitId);
      const b = this.getUnit(toUnitId);
      if (!a || !b || a.id === b.id || a.side !== st.initiative || b.side !== st.initiative || a.color !== b.color) {
        return { ok: false, msg: "僅限同格同色之己方縱隊可合併或調撥木塊。" };
      }
      if (a.eliminated || b.eliminated || a.completed || b.completed || a.hex !== b.hex) {
        return { ok: false, msg: "兩支縱隊必須位於同一六角格內！" };
      }
      // Rule: MUST reveal BOTH real units to merge/transfer, then enter VforI (爭奪主動權)!
      this.revealRealUnit(a.id, "執行【合併調撥】主動亮牌：", false);
      this.revealRealUnit(b.id, "執行【合併調撥】主動亮牌：", false);

      const amt = transferCubes == null ? a.cubes : Math.max(1, Math.min(a.cubes, Math.floor(transferCubes)));
      const maxB = this.getMaxCubes(b.color, b.isSecurityCorps);
      if (b.cubes + amt > maxB) {
        return { ok: false, msg: `目標縱隊木塊上限為 ${maxB} 塊，無法超額併入。` };
      }
      a.cubes -= amt;
      b.cubes += amt;
      if (a.cubes <= 0) {
        a.eliminated = true;
        for (const ln of a.leaders) if (!b.leaders.includes(ln)) b.leaders.push(ln);
      }

      // Trim excess blank counters if quota shrunk
      this.trimExcessBlanksForColor(b.color);
      this.checkColorFullRevealWipe(b.color, false);

      this.recordActionStat("reorg_merge");
      this.pushActionAnim({
        kind: "merge_units",
        side: b.side,
        color: b.color,
        fromHex: b.hex,
        toHex: b.hex,
        unitName: b.name,
        mergedCubes: amt,
        badgeText: `🤝 會合整編：${b.name}（現 ${b.cubes} 塊）`,
      });
      this.log(
        "整編會合",
        b.side,
        `🤝 於 <b>${hexLabel(b.hex)}</b> 將 <b>${a.name}</b> ${amt} 塊調撥併入 <b>${b.name}</b>（現 ${b.cubes} 塊・移動力 ${this.getUnitMP(b)}），雙方進入<b>爭奪主動權（爭權）</b>！`
      );
      this.promptInitiative("VforI", "完成合併調撥整編，雙方爭奪主動權");
      return { ok: true };
    }

    actionSpecialReorg(unitId, kind, edgeOrHex = null) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "目前無法執行整編。" };
      }
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) {
        return { ok: false, msg: "找不到合法己方縱隊。" };
      }

      if (kind === "boats") {
        // Seize boats on an adjacent locked breakout ferry edge (Original 2d6 >= 6 check + militia -1 + Pan Zuo/Liao Ze -2 + Lin/Luo/Chen +1!)
        const h = HEXES[u.hex];
        let targetEk = edgeOrHex;
        if (!targetEk && h) {
          for (const nb of h.nb || []) {
            const ek = edgeKey(u.hex, nb);
            if (FERRIES[ek] && FERRIES[ek].breakout && !st.markers.boats.has(ek) && !st.markers.burnedFerries.has(ek)) {
              targetEk = ek;
              break;
            }
          }
        }
        if (!targetEk || !FERRIES[targetEk]) return { ok: false, msg: "所在格旁沒有待奪取之封江渡口。" };
        if (st.markers.burnedFerries.has(targetEk)) {
          return { ok: false, msg: "此處渡口已遭破壞斷絕，須先執行【工兵搶修斷橋／復渡】通車後方可奪船！" };
        }
        const ferry = FERRIES[targetEk];
        this.revealRealUnit(u.id, "執行【奪取渡船】主動亮牌：");
        const roll = this.roll2d6();
        this.checkDynamicWeatherFromPair(roll.red, roll.blue);
        let mod = 0;
        const mParts = [];
        if (u.leaders.some((l) => ["林彪", "羅炳輝", "陳賡"].includes(l))) {
          mod += 1;
          mParts.push("名將先鋒 +1");
        }
        const pairHexes = ferry.pair || [u.hex];
        if (pairHexes.some((ph) => st.markers.militia.has(ph))) {
          mod -= 1;
          mParts.push("民團封鎖 -1");
        }
        const hasRiverGuard = st.units.some(
          (e) =>
            e.side === "kmt" &&
            !e.eliminated &&
            !e.completed &&
            (e.leaders.includes("潘佐") || e.leaders.includes("廖澤")) &&
            pairHexes.includes(e.hex)
        );
        if (hasRiverGuard) {
          mod -= 2;
          mParts.push("江防戒嚴 -2");
        }
        const total = roll.sum + mod;
        const diceHtml = renderDiceStripHtml([
          { color: "red", value: roll.red },
          { color: "blue", value: roll.blue },
        ]);
        this.recordActionStat("reorg");
        this.pushActionAnim({
          kind: "seize_boats",
          side: u.side,
          fromHex: u.hex,
          toHex: u.hex,
          edgeKey: targetEk,
          success: total >= 6,
          total,
          badgeText: total >= 6 ? `⛵ 奇襲奪船：★${ferry.name}` : `⛔ 奪船受阻（總計 ${total}）`,
        });
        if (total >= 6) {
          st.markers.boats.add(targetEk);
          this.log(
            "奪取渡船",
            u.side,
            `⛵ <b>${u.name}</b> 於 <b>★${ferry.name}</b> 奪船擲 <b>${roll.sum}</b>${mParts.length ? `（${mParts.join("、")}）` : ""} ＝ <b>${total} ≥ 6</b> ➔ 奇襲奪船成功，開放紅軍跨江渡口！`,
            diceHtml
          );
          this.promptInitiative("SI", "奪取渡船後對手可發動奪權");
          return { ok: true, success: true };
        }
        this.log(
          "奪船受阻",
          u.side,
          `⛔ <b>${u.name}</b> 於 <b>★${ferry.name}</b> 奪船擲 <b>${roll.sum}</b>${mParts.length ? `（${mParts.join("、")}）` : ""} ＝ <b>${total} ＜ 6</b> ➔ 岸邊封江戒嚴受阻，<b>主動權移交對手</b>！`,
          diceHtml
        );
        this.handoverInitiative("奇襲奪船受阻，主動權移交對手");
        return { ok: true, success: false };
      }

      if (kind === "zhaxi") {
        if (st.zhaxiDone || u.side !== "red" || u.hex !== "1206") {
          return { ok: false, msg: "須由紅軍縱隊進抵 1206 扎西且尚未整編方可執行。" };
        }
        this.revealRealUnit(u.id, "執行【扎西整編】主動亮牌：", false);
        st.zhaxiDone = true;
        for (const ru of st.units) if (ru.side === "red") ru.hasBaggage = false;
        this.recordActionStat("reorg");
        this.pushActionAnim({
          kind: "zhaxi_reorg",
          side: "red",
          fromHex: "1206",
          toHex: "1206",
          badgeText: "🚩 扎西整編完成・全軍輕裝！",
        });
        this.log("扎西整編", "red", `🚩 <b>【扎西整編完成】</b>永久卸除大搬家輜重，紅軍全線恢復輕裝高速移動力！`);
        this.checkEndConditions();
        if (!st.ended) this.promptInitiative("SI", "扎西整編後對手可發動奪權");
        else this.emit();
        return { ok: true };
      }

      return { ok: false, msg: "未知的整編項目。" };
    }

    // ==================== 第五版五大戰略新規則：浮橋、碉堡、擴紅整補、劇本增援、焚船與燒輜重 ====================

    getAdjacentUnbridgedEdges(hexId) {
      const h = HEXES[hexId];
      if (!h || !this.state) return [];
      const out = [];
      for (const nb of h.nb || []) {
        const ek = edgeKey(hexId, nb);
        if (UNBRIDGED_RIVERS.has(ek) && !FERRIES[ek] && !this.state.markers.pontoonBridges.has(ek)) {
          out.push({ ek, fromHex: hexId, toHex: nb });
        }
      }
      return out;
    }

    getAdjacentPontoons(hexId) {
      const h = HEXES[hexId];
      if (!h || !this.state) return [];
      const out = [];
      for (const nb of h.nb || []) {
        const ek = edgeKey(hexId, nb);
        if (this.state.markers.pontoonBridges.has(ek)) out.push({ ek, fromHex: hexId, toHex: nb });
      }
      return out;
    }

    getAdjacentIntactBridges(hexId) {
      const h = HEXES[hexId];
      if (!h || !this.state) return [];
      const out = [];
      for (const nb of h.nb || []) {
        const ek = edgeKey(hexId, nb);
        if (FERRIES[ek] && !this.state.markers.burnedFerries.has(ek)) {
          out.push({ ek, fromHex: hexId, toHex: nb, ferry: FERRIES[ek] });
        }
      }
      return out;
    }

    getAdjacentBrokenBridges(hexId) {
      const h = HEXES[hexId];
      if (!h || !this.state) return [];
      const out = [];
      for (const nb of h.nb || []) {
        const ek = edgeKey(hexId, nb);
        if (FERRIES[ek] && this.state.markers.burnedFerries.has(ek)) {
          out.push({ ek, fromHex: hexId, toHex: nb, ferry: FERRIES[ek] });
        }
      }
      return out;
    }

    canDestroyBridge(unitId, ek) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.pendingBlankReturn || st.moveDraft) {
        return { ok: false, reason: "目前無法執行破壞橋樑／焚毀渡口。" };
      }
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) {
        return { ok: false, reason: "找不到合法己方縱隊。" };
      }
      if (st.markers.burnedFerries.size >= 4) {
        return { ok: false, reason: "全圖「斷橋斷渡」標記已達 4 處實體上限（須先搶通他處方能再破壞）。" };
      }
      const adj = this.getAdjacentIntactBridges(u.hex).find((x) => x.ek === ek);
      if (!adj) return { ok: false, reason: "該處非相鄰之完好橋樑／渡口，或已遭破壞斷絕。" };
      const oppSide = u.side === "red" ? "kmt" : "red";
      const enemyRevealedHere = st.units.some(
        (e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === u.hex
      );
      if (enemyRevealedHere) return { ok: false, reason: "同格尚有敵方明牌真實縱隊交鋒，無法安心破壞橋渡。" };
      return { ok: true, ferry: adj.ferry, toHex: adj.toHex };
    }

    /**
     * 史實破壞橋樑／焚毀渡口（全圖「斷橋斷渡」實體標記上限 4 處）：
     *  - 須主動亮出真實縱隊、同步焚毀該處已奪渡船、放置「斷橋斷渡」標記徹底封斷通行；
     *  - 結尾觸發對手【奪權】檢定（避免無代價連拆）。
     */
    actionDestroyBridge(unitId, ek) {
      const chk = this.canDestroyBridge(unitId, ek);
      if (!chk.ok) return { ok: false, msg: chk.reason };
      const st = this.state;
      const u = this.getUnit(unitId);
      const ferry = chk.ferry;
      this.revealRealUnit(u.id, "執行【破壞橋樑／焚毀渡口】主動亮牌：", false);
      const hadBoats = st.markers.boats.has(ek);
      if (hadBoats) st.markers.boats.delete(ek);
      st.markers.burnedFerries.add(ek);
      this.recordActionStat("destroy_bridge");
      if (st.stats && st.stats.bridgesDestroyed) st.stats.bridgesDestroyed[u.side]++;
      this.pushActionAnim({
        kind: "burn_bridge",
        side: u.side,
        fromHex: u.hex,
        toHex: chk.toHex || u.hex,
        edgeKey: ek,
        badgeText: `🔥 破壞橋渡：${ferry.name}`,
      });
      this.log(
        "破壞橋渡",
        u.side,
        `🔥 <b>${u.name}</b> 於 <b>${ferry.name}（${ferry.river}）</b>破壞橋樑焚毀渡口，放置「斷橋斷渡」標記徹底封斷通行${
          hadBoats ? "（並同步焚毀已奪渡船）" : ""
        }（全圖斷橋 ${st.markers.burnedFerries.size}/4）！對手可發動奪權！`
      );
      this.promptInitiative("SI", `${ferry.name}遭破壞斷絕，對手可發動奪權`);
      return { ok: true, ek, ferry };
    }

    canRepairBridge(unitId, ek) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.pendingBlankReturn || st.moveDraft) {
        return { ok: false, reason: "目前無法執行工兵搶修斷橋。" };
      }
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) {
        return { ok: false, reason: "找不到合法己方縱隊。" };
      }
      const adj = this.getAdjacentBrokenBridges(u.hex).find((x) => x.ek === ek);
      if (!adj) return { ok: false, reason: "所在格旁沒有已遭破壞之斷橋或斷渡。" };
      const oppSide = u.side === "red" ? "kmt" : "red";
      const enemyRevealedHere = st.units.some(
        (e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === u.hex
      );
      if (enemyRevealedHere) return { ok: false, reason: "同格尚有敵方明牌真實縱隊交鋒，無法進行搶修工程。" };
      const target = adj.ferry.river === "赤水河" || (u.leaders && u.leaders.includes("陳賡")) ? 6 : 8;
      return { ok: true, ferry: adj.ferry, toHex: adj.toHex, target };
    }

    /**
     * 工兵搶修斷橋／復渡（防戰局鎖死並重現反覆架橋）：
     *  - 須亮牌擲兩顆六面骰（赤水河或陳賡指揮 ≥ 6；其餘六大江 ≥ 8）；
     *  - 成功撤除「斷橋斷渡」標記恢復通行並由對手【奪權】；失敗則【移交主動權】。
     */
    actionRepairBridge(unitId, ek) {
      const chk = this.canRepairBridge(unitId, ek);
      if (!chk.ok) return { ok: false, msg: chk.reason };
      const st = this.state;
      const u = this.getUnit(unitId);
      const ferry = chk.ferry;
      const target = chk.target;
      this.revealRealUnit(u.id, "執行【工兵搶修斷橋／復渡】主動亮牌：", false);
      const roll = this.roll2d6();
      this.checkDynamicWeatherFromPair(roll.red, roll.blue);
      let dieNote = "";
      if (st.leaderBuffs && st.leaderBuffs.dieTo6 && st.leaderBuffs.dieTo6[u.side]) {
        st.leaderBuffs.dieTo6[u.side] = false;
        if (roll.red <= roll.blue) roll.red = 6;
        else roll.blue = 6;
        roll.sum = roll.red + roll.blue;
        dieNote = "［督戰改一骰為6］";
      }
      const diceHtml = renderDiceStripHtml([
        { color: "red", value: roll.red },
        { color: "blue", value: roll.blue },
      ]);
      this.recordActionStat("repair_bridge");
      this.pushActionAnim({
        kind: "repair_bridge",
        side: u.side,
        fromHex: u.hex,
        toHex: chk.toHex || u.hex,
        edgeKey: ek,
        success: roll.sum >= target,
        total: roll.sum,
        badgeText: roll.sum >= target ? `🔨 斷橋搶通：${ferry.name}` : `⛔ 搶修受阻（擲 ${roll.sum}）`,
      });
      if (roll.sum >= target) {
        st.markers.burnedFerries.delete(ek);
        if (st.stats && st.stats.bridgesRepaired) st.stats.bridgesRepaired[u.side]++;
        this.log(
          "搶修斷橋",
          u.side,
          `🔧 <b>${u.name}</b> 工兵於 <b>${ferry.name}（${ferry.river}）</b>搶修斷橋${dieNote}擲 <b>${roll.sum} ≥ ${target}</b> ➔ 搶通成功，撤除「斷橋斷渡」標記恢復橋渡通行！對手可發動奪權！`,
          diceHtml
        );
        this.promptInitiative("SI", `${ferry.name}搶修復渡後對手可發動奪權`);
        return { ok: true, repaired: true, roll, target };
      }
      this.log(
        "搶修受阻",
        u.side,
        `⛔ <b>${u.name}</b> 於 <b>${ferry.name}（${ferry.river}）</b>搶修斷橋${dieNote}擲 <b>${roll.sum} ＜ ${target}</b> ➔ 水急工艱尚未通車，<b>主動權移交對手</b>！`,
        diceHtml
      );
      this.handoverInitiative("工兵搶修斷橋受阻，主動權移交對手");
      return { ok: true, repaired: false, roll, target };
    }

    actionBuildPontoon(unitId, ek) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, msg: "目前無法架設浮橋。" };
      const u = this.getUnit(unitId);
      if (!u || u.side !== "red" || u.side !== st.initiative || u.eliminated || u.completed) {
        return { ok: false, msg: "須由紅方縱隊於無橋赤水河岸執行架橋。" };
      }
      if (st.markers.pontoonBridges.size >= 3) return { ok: false, msg: "全圖最多同時維持 3 座紅軍工兵臨時浮橋。" };
      const adj = this.getAdjacentUnbridgedEdges(u.hex).find((x) => x.ek === ek);
      if (!adj) return { ok: false, msg: "該河段非相鄰無橋赤水河段或已架有浮橋。" };

      this.revealRealUnit(u.id, "執行【工兵架浮橋】主動亮牌：", false);
      st.markers.pontoonBridges.add(ek);
      this.recordActionStat("pontoon");
      this.pushActionAnim({
        kind: "build_pontoon",
        side: "red",
        fromHex: u.hex,
        toHex: adj.toHex,
        edgeKey: ek,
        badgeText: "🔨 工兵架設臨時浮橋！",
      });
      this.log(
        "工兵架浮橋",
        "red",
        `🌉 <b>${u.name}</b> 工兵連於 <b>${hexLabel(u.hex)} ↔ ${hexLabel(adj.toHex)}</b> 架設臨時浮橋（經此跨河改按橋樑固定 1 點免擲單骰）！藍方可發動奪權！`
      );
      this.promptInitiative("SI", "紅軍架設臨時浮橋後藍方可發動奪權");
      return { ok: true };
    }

    actionBurnPontoon(unitId, ek) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, msg: "目前無法拆除浮橋。" };
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) return { ok: false, msg: "找不到合法己方縱隊。" };
      if (!this.getAdjacentPontoons(u.hex).some((x) => x.ek === ek)) return { ok: false, msg: "該隊未鄰接此座臨時浮橋。" };
      this.revealRealUnit(u.id, "執行【拆除浮橋】主動亮牌：", false);
      st.markers.pontoonBridges.delete(ek);
      this.recordActionStat("pontoon");
      this.pushActionAnim({
        kind: "burn_bridge",
        side: u.side,
        fromHex: u.hex,
        toHex: u.hex,
        edgeKey: ek,
        badgeText: "🔥 焚毀臨時浮橋！",
      });
      this.log("拆除浮橋", u.side, `🔥 <b>${u.name}</b> 拆除焚毀位於 <b>${ek}</b> 之臨時浮橋，<b>保留主動權</b>！`);
      this.emit();
      return { ok: true };
    }

    canBuildPillbox(unitId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, reason: "目前無法築碉。" };
      const u = this.getUnit(unitId);
      if (!u || u.side !== "kmt" || st.initiative !== "kmt" || u.eliminated || u.completed) return { ok: false, reason: "僅藍方縱隊可構築碉堡。" };
      const h = HEXES[u.hex];
      if (!h || (!h.name && !h.city && !h.pass)) return { ok: false, reason: "僅城鎮或山嶺關隘格可構築永久碉堡群。" };
      if (st.markers.pillboxes.has(u.hex)) return { ok: false, reason: "此格已建有國軍碉堡群。" };
      if (st.markers.pillboxes.size >= 6) return { ok: false, reason: "全圖國軍碉堡群已達 6 處上限。" };
      const redHere =
        st.counters.some((c) => c.side === "red" && c.hex === u.hex) ||
        st.units.some((r) => r.side === "red" && r.revealed && !r.eliminated && !r.completed && r.hex === u.hex);
      if (redHere) return { ok: false, reason: "該格尚有紅軍蹤跡，無法安心築碉。" };
      return { ok: true, hexId: u.hex };
    }

    actionBuildPillbox(unitId) {
      const chk = this.canBuildPillbox(unitId);
      if (!chk.ok) return { ok: false, msg: chk.reason };
      const st = this.state;
      const u = this.getUnit(unitId);
      this.revealRealUnit(u.id, "執行【構築碉堡】主動亮牌：", false);
      st.markers.pillboxes.add(chk.hexId);
      this.recordActionStat("pillbox");
      this.pushActionAnim({
        kind: "build_pillbox",
        side: "kmt",
        fromHex: chk.hexId,
        toHex: chk.hexId,
        badgeText: "🔨 構築永久碉堡群！",
      });
      this.log(
        "構築碉堡",
        "kmt",
        `🏰 <b>${u.name}</b> 於 <b>${hexLabel(chk.hexId)}</b> 構築永久碉堡群（日後於此格開打野戰國軍守方額外掩護 −1）！紅方可發動奪權！`
      );
      this.checkEndConditions();
      if (!st.ended) this.promptInitiative("SI", "國軍構築碉堡後紅方可發動奪權");
      return { ok: true };
    }

    canRecruitAtTown(unitId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, reason: "目前無法執行城鎮擴紅／整補。" };
      const u = this.getUnit(unitId);
      if (!u || u.side !== st.initiative || u.eliminated || u.completed) return { ok: false, reason: "找不到合法己方縱隊。" };
      const h = HEXES[u.hex];
      if (!h || (!h.name && !h.city)) return { ok: false, reason: "僅具名城鎮可執行籌糧擴紅／保安團整補。" };
      if (st.markers.recruitedTowns.has(u.hex)) return { ok: false, reason: `${hexLabel(u.hex)} 本局已完成過整補。` };
      const oppSide = u.side === "red" ? "kmt" : "red";
      const enemyHere =
        st.counters.some((c) => c.side === oppSide && c.hex === u.hex) ||
        st.units.some((e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === u.hex);
      if (enemyHere) return { ok: false, reason: "城內尚有敵軍蹤跡，無法整補徵兵。" };
      const cap = this.getMaxCubes(u.color, u.isSecurityCorps);
      if (u.cubes >= cap) return { ok: false, reason: `${u.name} 兵力木塊已達滿編上限（${cap} 塊）。` };
      return { ok: true, hexId: u.hex };
    }

    actionTownRecruit(unitId) {
      const chk = this.canRecruitAtTown(unitId);
      if (!chk.ok) return { ok: false, msg: chk.reason };
      const st = this.state;
      const u = this.getUnit(unitId);
      this.revealRealUnit(u.id, `執行【${u.side === "red" ? "打土豪擴紅" : "地方保安團整補"}】主動亮牌：`, false);
      u.cubes += 1;
      st.markers.recruitedTowns.add(chk.hexId);
      this.trimExcessBlanksForColor(u.color);
      this.recordActionStat("recruit");
      const tag = u.side === "red" ? "擴紅籌糧" : "保安團整補";
      this.pushActionAnim({
        kind: "town_recruit",
        side: u.side,
        color: u.color,
        fromHex: chk.hexId,
        toHex: chk.hexId,
        badgeText: `🚩 ${tag} ＋1 塊！`,
      });
      this.log(
        tag,
        u.side,
        `🚩 <b>${u.name}</b> 於 <b>${hexLabel(chk.hexId)}</b> 完成【${tag}】，補充 <b>＋1 顆木塊</b>（現 ${u.cubes} 塊 ≈ ${this.getTroopHeadcount(
          u
        ).toLocaleString()} 人）！對手可發動奪權！`
      );
      this.promptInitiative("SI", `${hexLabel(chk.hexId)}${tag}後對手可發動奪權`);
      return { ok: true };
    }

    actionDeployReinforcement(idx) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, msg: "目前無法調用增援。" };
      const r = st.reinforcements && st.reinforcements[idx];
      if (!r || r.side !== st.initiative) return { ok: false, msg: "找不到可調用之本方增援項目。" };

      // Special Scenario #5: 苟壩馬燈新三人團解鎖毛澤東與周恩來總部特技（免擲骰、免扣分）
      if (r.name && r.name.includes("三人團")) {
        st.reinforcements.splice(idx, 1);
        st.leaderUses["毛澤東"] = Math.max(1, st.leaderUses["毛澤東"] || 0);
        st.leaderUses["周恩來"] = Math.max(2, st.leaderUses["周恩來"] || 0);
        if (!st.hqLeaders.red.includes("毛澤東")) st.hqLeaders.red.push("毛澤東");
        if (!st.hqLeaders.red.includes("周恩來")) st.hqLeaders.red.push("周恩來");
        this.recordActionStat("reinforce");
        this.pushActionAnim({
          kind: "reinforce",
          side: "red",
          fromHex: "1508",
          toHex: "1508",
          arrived: true,
          badgeText: "🏮 苟壩馬燈・成立新三人團！",
        });
        this.log(
          "苟壩馬燈",
          "red",
          `🏮 <b>成立新三人團！</b>解鎖總部督戰將領 <b>毛澤東【四渡奇謀】</b> 與 <b>周恩來【全軍統籌】</b>，<b>藍方可發動奪權</b>！`
        );
        this.promptInitiative("SI", "成立新三人團後藍方可發動奪權");
        return { ok: true };
      }

      const roll = this.roll2d6();
      this.checkDynamicWeatherFromPair(roll.red, roll.blue);
      if (st.leaderBuffs && st.leaderBuffs.dieTo6 && st.leaderBuffs.dieTo6[r.side]) {
        st.leaderBuffs.dieTo6[r.side] = false;
        if (roll.red <= roll.blue) roll.red = 6;
        else roll.blue = 6;
        roll.sum = roll.red + roll.blue;
      }
      const diceHtml = renderDiceStripHtml([
        { color: "red", value: roll.red },
        { color: "blue", value: roll.blue },
      ]);
      this.recordActionStat("reinforce");
      if (roll.sum < 7) {
        this.pushActionAnim({
          kind: "reinforce",
          side: r.side,
          fromHex: r.hex,
          toHex: r.hex,
          arrived: false,
          badgeText: `📯 ${r.name} 尚未趕抵（擲 ${roll.sum}）`,
        });
        this.log(
          "增援未果",
          r.side,
          `📯 調用劇本增援 <b>${r.name}</b> 擲出 <b>${roll.sum} ＜ 7</b> ➔ 援軍尚未趕抵（不扣分，後續可重試），<b>主動權移交對手</b>！`,
          diceHtml
        );
        this.handoverInitiative("調用增援未果，主動權移交對手");
        return { ok: true, arrived: false };
      }

      st.reinforcements.splice(idx, 1);
      const col = r.color || r.stick || (r.side === "red" ? "red" : "white");
      const newUnit = {
        id: r.slot || `RF-${this.counterSeq++}`,
        name: r.name,
        side: r.side,
        color: col,
        isSecurityCorps: false,
        cubes: r.cubes || 2,
        maxCubes: this.getMaxCubes(col, false),
        leaders: [...(r.leaders || [])],
        hasBaggage: false,
        isHQ: false,
        revealed: false,
        hex: r.hex,
        eliminated: false,
        completed: false,
        evasive: 0,
        firstReconScored: false,
        blankReserve: 0,
      };
      st.units.push(newUnit);
      const quota = this.getUnitQuota(newUnit);
      st.counters.push(this.makeCounter(newUnit.side, newUnit.color, newUnit.hex, true, newUnit.id));
      for (let i = 1; i < quota; i++) st.counters.push(this.makeCounter(newUnit.side, newUnit.color, newUnit.hex, false, null));
      this.shuffleArray(st.counters);
      this.pushActionAnim({
        kind: "reinforce",
        side: r.side,
        color: col,
        fromHex: r.hex,
        toHex: r.hex,
        arrived: true,
        badgeText: `📯 增援趕抵：${r.name}！`,
      });
      this.log(
        "劇本增援",
        r.side,
        `📯 調用增援 <b>${r.name}</b> 擲出 <b>${roll.sum} ≥ 7</b> 成功趕抵 <b>${hexLabel(r.hex)}</b>（${newUnit.cubes} 塊・配發 ${quota} 枚問號），<b>對手可發動奪權</b>！`,
        diceHtml
      );
      this.promptInitiative("SI", "調用增援成功進場，對手可發動奪權");
      return { ok: true, arrived: true, unit: newUnit };
    }

    actionBurnBaggageSc09() {
      const st = this.state;
      if (!st || st.ended || st.initiative !== "red" || st.burnBaggageDone || !st.scenario.structured.canBurnBaggage) {
        return { ok: false, msg: "目前無法執行火燒輜重輕裝。" };
      }
      st.burnBaggageDone = true;
      st.zhaxiDone = true;
      for (const u of st.units) {
        if (u.side === "red" && !u.eliminated && !u.completed) {
          u.hasBaggage = false;
          if (!u.revealed) this.revealRealUnit(u.id, "火燒輜重火光暴露行蹤：", false);
        }
      }
      this.recordActionStat("reorg");
      const burnHex =
        (st.units.find((x) => x.side === "red" && !x.eliminated && x.isHQ) ||
          st.units.find((x) => x.side === "red" && !x.eliminated) || { hex: "1407" }).hex;
      this.pushActionAnim({
        kind: "burn_baggage",
        side: "red",
        fromHex: burnHex,
        toHex: burnHex,
        badgeText: "🔥 火燒輜重・全軍輕裝加速！",
      });
      this.log("火燒輜重", "red", `🔥 <b>紅軍果斷火燒輜重輕裝！</b>全軍立刻解除輜重拖累恢復高速移動力，但沖天火光令全紅軍暫時暴露真身，<b>藍方可發動奪權</b>！`);
      this.checkEndConditions();
      if (!st.ended) this.promptInitiative("SI", "紅軍火燒輜重暴露行蹤，藍方可發動奪權");
      else this.emit();
      return { ok: true };
    }

    actionKmtBurnBoatsSc11(unitId, ek) {
      const st = this.state;
      if (!st || st.ended || st.initiative !== "kmt") return { ok: false, msg: "僅藍方可執行焚船斷渡。" };
      const u = this.getUnit(unitId);
      if (!u || u.side !== "kmt" || u.eliminated || u.completed) return { ok: false, msg: "找不到合法藍方縱隊。" };
      if (!FERRIES[ek] || !FERRIES[ek].breakout || !st.markers.boats.has(ek)) return { ok: false, msg: "此處無已奪取之渡船可焚毀。" };
      this.revealRealUnit(u.id, "執行【焚船斷渡】主動亮牌：", false);
      st.markers.boats.delete(ek);
      st.markers.burnedFerries.add(ek);
      this.recordActionStat("reorg");
      this.pushActionAnim({
        kind: "burn_bridge",
        side: "kmt",
        fromHex: u.hex,
        toHex: u.hex,
        edgeKey: ek,
        badgeText: `🔥 焚船斷渡：★${FERRIES[ek].name}`,
      });
      this.log("焚船斷渡", "kmt", `🔥 <b>${u.name}</b> 焚毀 <b>★${FERRIES[ek].name}</b> 渡船徹底斷絕紅軍渡江通路，<b>保留主動權</b>！`);
      this.emit();
      return { ok: true };
    }

    // ==================== ACTION 7B: 黑游擊隊隱密伏擊（原版 §4.2 行動 8） ====================

    getLegalGuerrillaAmbushTargets(side) {
      const st = this.state;
      if (!st || side !== "red") return [];
      const gUnits = st.units.filter((u) => u.side === "red" && u.color === "black" && !u.eliminated && !u.completed);
      if (gUnits.length === 0) return [];
      const out = [];
      for (const g of gUnits) {
        for (const e of st.units) {
          if (e.side === "kmt" && e.revealed && !e.eliminated && !e.completed && e.hex === g.hex) {
            out.push({ guerrillaId: g.id, targetKind: "unit", targetId: e.id, hex: g.hex, label: `伏擊暴露敵真身【${e.name}（${e.cubes}塊）】` });
          }
        }
        for (const c of st.counters) {
          if (c.side === "kmt" && c.hex === g.hex && c.intel) {
            out.push({ guerrillaId: g.id, targetKind: "counter", targetId: c.id, hex: g.hex, label: `伏擊已掛「情報」之${COLOR_META[c.color].short}色問號` });
          }
        }
      }
      return out;
    }

    actionGuerrillaAmbush(guerrillaId, targetKind, targetId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, msg: "目前無法發動游擊伏擊。" };
      if (st.initiative !== "red") return { ok: false, msg: "僅紅方主動權時可發動黑游擊隊伏擊。" };
      const g = this.getUnit(guerrillaId);
      if (!g || g.color !== "black" || g.eliminated || g.completed) return { ok: false, msg: "找不到存活之黑游擊隊。" };
      const h = HEXES[g.hex];
      const roll = this.roll2d6();
      this.checkDynamicWeatherFromPair(roll.red, roll.blue);
      let mod = h && h.lv >= 4 ? 2 : 0;
      const diceHtml = renderDiceStripHtml([
        { color: "red", value: roll.red },
        { color: "blue", value: roll.blue },
      ]);
      this.recordActionStat("guerrilla_ambush");

      if (targetKind === "unit") {
        const tgt = this.getUnit(targetId);
        if (!tgt || tgt.side !== "kmt" || !tgt.revealed || tgt.hex !== g.hex) return { ok: false, msg: "目標須為同格已暴露之敵方真身。" };
        if (this.getUnitMP(tgt) <= 2) mod += 2;
        const tot = roll.sum + mod;
        const dmg = tot >= 12 ? 2 : tot >= 9 ? 1 : 0;
        if (dmg > 0) {
          this.applyUnitDamage(tgt, dmg, "黑游擊隊山地伏擊", roll);
          this.log("游擊伏擊", "red", `🌲 <b>${g.name}</b> 於 <b>${hexLabel(g.hex)}</b> 伏擊 <b>${tgt.name}</b> 擲 <b>${roll.sum}</b>（修正 +${mod} ＝ <b>${tot}</b>）➔ 奇襲打掉 <b>${dmg} 塊</b>木塊（雙方爭權）！`, diceHtml);
        } else {
          st.failureCount++;
          this.log("游擊伏擊", "red", `🌲 <b>${g.name}</b> 伏擊 <b>${tgt.name}</b> 擲 <b>${tot} ＜ 9</b> 未果（失敗計數 +1，雙方爭權）！`, diceHtml);
        }
        st.lastCombatAnim = {
          seq: ++this.animSeq,
          kind: "ambush",
          side: "red",
          fromHex: g.hex,
          toHex: g.hex,
          dmg,
          total: tot,
          attackerName: g.name,
          targetName: tgt.name,
          roll: { red: roll.red, blue: roll.blue, sum: roll.sum },
          badgeText: dmg > 0 ? `🌲 游擊伏擊命中 −${dmg} 塊！` : `🌲 游擊伏擊未果（總計 ${tot}）`,
        };
        this.checkEndConditions();
        if (!st.ended) this.promptInitiative("VforI", "游擊伏擊結尾雙方爭奪主動權");
        return { ok: true, dmg };
      }

      const tc = this.getCounter(targetId);
      if (!tc || tc.side !== "kmt" || tc.hex !== g.hex || !tc.intel) {
        return { ok: false, msg: "伏擊未翻開敵問號時，該敵問號須已掛有「情報」標記！" };
      }
      const tot = roll.sum + mod;
      let ambDmg = 0;
      let ambBadge = `🌲 游擊伏擊撲空（總計 ${tot}）`;
      if (tot >= 9) {
        if (tc.isReal) {
          const rev = this.revealRealUnit(tc.realUnitId, "遭黑游擊隊伏擊逼現真身：", true);
          if (rev.unit && tot >= 11) {
            ambDmg = 1;
            this.applyUnitDamage(rev.unit, 1, "游擊伏擊順勢重創", roll);
          }
          ambBadge = rev.unit
            ? `🌲 逼現 ${rev.unit.name}${ambDmg > 0 ? " −1 塊！" : "！"}`
            : "🌲 逼現敵方真身！";
          this.log("游擊伏擊", "red", `🌲 <b>${g.name}</b> 伏擊 <b>${hexLabel(g.hex)}</b> 情報敵問號擲 <b>${tot} ≥ 9</b> ➔ 逼現敵真身 <b>${rev.unit ? rev.unit.name : ""}</b>${tot >= 11 ? "並順勢打掉 1 塊！" : "！"}`, diceHtml);
        } else {
          st.counters = st.counters.filter((c) => c.id !== tc.id);
          ambBadge = "🌲 伏擊揭穿空白疑兵！";
          this.log("游擊伏擊", "red", `🌲 <b>${g.name}</b> 伏擊 <b>${hexLabel(g.hex)}</b> 敵問號擲 <b>${tot} ≥ 9</b> ➔ 揭穿並清除 1 枚空白疑兵！`, diceHtml);
        }
      } else {
        st.failureCount++;
        this.log("游擊伏擊", "red", `🌲 <b>${g.name}</b> 伏擊 <b>${hexLabel(g.hex)}</b> 敵問號擲 <b>${tot} ＜ 9</b> 撲空（失敗計數 +1）！`, diceHtml);
      }
      st.lastCombatAnim = {
        seq: ++this.animSeq,
        kind: "ambush",
        side: "red",
        fromHex: g.hex,
        toHex: g.hex,
        dmg: ambDmg,
        total: tot,
        attackerName: g.name,
        targetName: "敵方情報問號",
        roll: { red: roll.red, blue: roll.blue, sum: roll.sum },
        badgeText: ambBadge,
      };
      this.checkEndConditions();
      if (!st.ended) this.promptInitiative("VforI", "游擊伏擊結尾雙方爭奪主動權");
      return { ok: true };
    }

    trimExcessBlanksForColor(color) {
      // 1. 先將離場單位儲備歸零、存活單位儲備夾緊於各自本隊上限
      const living = this.getColorLivingUnits(color);
      for (const u of this.state.units.filter((x) => x.color === color)) {
        if (u.eliminated || u.completed) u.blankReserve = 0;
        else u.blankReserve = Math.max(0, Math.min(u.blankReserve || 0, this.getUnitBlankCap(u)));
      }
      // 2. 守恆校正：地圖上空白 ＋ 各存活縱隊本隊儲備 絕不可超過全色存活空白上限總和
      const totalBlankCap = living.reduce((acc, u) => acc + this.getUnitBlankCap(u), 0);
      let mapBlanks = this.state.counters.filter((c) => c.color === color && !c.isReal).length;
      let totalRes = living.reduce((acc, u) => acc + (u.blankReserve || 0), 0);
      let excess = mapBlanks + totalRes - totalBlankCap;
      while (excess > 0) {
        const resHolder = living.find((u) => (u.blankReserve || 0) > 0);
        if (resHolder) {
          resHolder.blankReserve--;
          excess--;
        } else {
          const idx = this.state.counters.findIndex((c) => c.color === color && !c.isReal);
          if (idx < 0) break;
          this.state.counters.splice(idx, 1);
          excess--;
        }
      }
    }

    // ==================== ACTION 4 / 6 / 7: 三種統一偵查表（單格修正，目標 ≥ 9） ====================

    /**
     * 計算單格偵查修正（嚴格遵循使用者拍板公式！）：
     *  - 敵方問號修正：單格 1 敵問號 +3，每多 1 個 -1，負修正封頂 -3（即 Math.max(-3, 4 - enemyHiddenInHex)）
     *  - 己方協同加值：同格每有 1 枚己方算子（問號或真身）即 +1
     *  - 情報標記：+2
     *  - 同格偵察兵：+1
     *  - 表一（實兵／情報偵查）：國軍空軍覆蓋 +1、山霧格 -1
     *  - 表二（空軍高空偵照）：免進同格，高山密林（lv >= 4）-1
     *  - 表三（黑游擊／白保安團滲透偵查）：地形馴染 +1，完全無視山霧減值！
     */
    computeReconModifiers(side, targetCounter, tableKind = "ground") {
      const st = this.state;
      const hexId = targetCounter.hex;
      const oppSide = side === "red" ? "kmt" : "red";
      const h = HEXES[hexId];

      const enemyHiddenInHex = st.counters.filter((c) => c.side === oppSide && c.hex === hexId).length;
      const enemyMod = Math.max(-3, 4 - enemyHiddenInHex);

      const friendlyCountersInHex = st.counters.filter((c) => c.side === side && c.hex === hexId).length;
      const friendlyRealsInHex = st.units.filter((u) => u.side === side && u.revealed && !u.eliminated && !u.completed && u.hex === hexId).length;
      const friendlyInHex = friendlyCountersInHex + friendlyRealsInHex;

      const intelMod = targetCounter.intel ? 2 : 0;
      const scoutMod = st.scouts[side].some((s) => s.hex === hexId) ? 1 : 0;

      let airMod = 0;
      let terrainMod = 0;
      let infiltratorMod = 0;
      let leaderMod = 0;
      const parts = [];

      parts.push(`單格${enemyHiddenInHex}敵問號 ${enemyMod >= 0 ? "+" : ""}${enemyMod}`);
      if (friendlyInHex > 0) parts.push(`同格${friendlyInHex}枚己方算子 +${friendlyInHex}`);
      if (intelMod > 0) parts.push(`情報標記 +${intelMod}`);
      if (scoutMod > 0) parts.push(`偵察兵 +${scoutMod}`);

      if (tableKind === "ground") {
        if (side === "kmt" && h && !h.fog && this.isWithinAirRange(hexId)) {
          airMod = 1;
          parts.push("空軍支援 +1");
        }
        if (h && h.fog) {
          terrainMod = -1;
          parts.push("山霧 -1");
        }
      } else if (tableKind === "air") {
        if (h && h.lv >= 4) {
          terrainMod = -1;
          parts.push("高山密林 -1");
        }
      } else if (tableKind === "infiltrate") {
        infiltratorMod = 1;
        parts.push("地形馴染 +1（無視山霧）");
      }

      // Passive leader home-province bonus (郭勛祺 in 四川 / 何鍵 in 湖南) when co-located with target hex
      if (tableKind !== "air" && h && h.prov) {
        const hasHomeAce = st.units.some(
          (u) =>
            u.side === side &&
            !u.eliminated &&
            !u.completed &&
            u.hex === hexId &&
            ((h.prov === "四川" && u.leaders.includes("郭勛祺")) || (h.prov === "湖南" && u.leaders.includes("何鍵")))
        );
        if (hasHomeAce) {
          leaderMod += 1;
          parts.push(`${h.prov === "四川" ? "郭勛祺川境" : "何鍵湘西"} +1`);
        }
      }
      // Active leader skill recon buffs (彭德懷 / 郭勛祺 / 毛澤東 / 薛岳)
      if (st.leaderBuffs) {
        if (st.leaderBuffs.reconPlus2 && st.leaderBuffs.reconPlus2[side]) {
          leaderMod += 2;
          parts.push("將領特技 +2");
        }
        if (st.leaderBuffs.enemyReconMinus2 && st.leaderBuffs.enemyReconMinus2[oppSide]) {
          leaderMod -= 2;
          parts.push("敵四渡奇謀 -2");
        }
      }

      const totalMod = enemyMod + friendlyInHex + intelMod + scoutMod + airMod + terrainMod + infiltratorMod + leaderMod;
      return {
        enemyHiddenInHex,
        enemyMod,
        friendlyInHex,
        intelMod,
        scoutMod,
        airMod,
        terrainMod,
        infiltratorMod,
        leaderMod,
        totalMod,
        summary: parts.join("、"),
      };
    }

    getLegalGroundReconTargets(side) {
      const st = this.state;
      if (!st) return [];
      const oppSide = side === "red" ? "kmt" : "red";
      const friendlyHexes = new Set([
        ...st.counters.filter((c) => c.side === side).map((c) => c.hex),
        ...st.units.filter((u) => u.side === side && u.revealed && !u.eliminated && !u.completed).map((u) => u.hex),
      ]);
      return st.counters.filter((c) => c.side === oppSide && (friendlyHexes.has(c.hex) || c.intel));
    }

    getLegalAirReconTargets() {
      const st = this.state;
      if (!st) return [];
      return st.counters.filter((c) => c.side === "red" && HEXES[c.hex] && !HEXES[c.hex].fog && this.isWithinAirRange(c.hex));
    }

    getLegalAirStrikeTargets() {
      const st = this.state;
      if (!st) return [];
      return st.units.filter(
        (u) => u.side === "red" && u.revealed && !u.eliminated && !u.completed && HEXES[u.hex] && !HEXES[u.hex].fog && this.isWithinAirRange(u.hex)
      );
    }

    getLegalInfiltrateTargets(side) {
      const st = this.state;
      if (!st) return [];
      const oppSide = side === "red" ? "kmt" : "red";
      // Hexes with a Black Guerrilla (for Red) or White 地方保安團 (for KMT)
      const infilHexes = new Set();
      if (side === "red") {
        for (const c of st.counters) if (c.color === "black") infilHexes.add(c.hex);
        for (const u of st.units) if (u.color === "black" && u.revealed && !u.eliminated && !u.completed) infilHexes.add(u.hex);
      } else {
        const hasSec = st.units.some((u) => u.isSecurityCorps && !u.eliminated && !u.completed);
        if (hasSec) {
          for (const c of st.counters) if (c.color === "white") infilHexes.add(c.hex);
          for (const u of st.units) if (u.isSecurityCorps && u.revealed && !u.eliminated && !u.completed) infilHexes.add(u.hex);
        }
      }
      return st.counters.filter((c) => c.side === oppSide && infilHexes.has(c.hex));
    }

    /**
     * 統一執行三張偵查表（表一 ground / 表二 air / 表三 infiltrate）
     */
    executeRecon(targetCounterId, tableKind = "ground") {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "目前無法執行偵查。" };
      }
      const side = st.initiative;
      const target = this.getCounter(targetCounterId);
      if (!target || target.side === side) {
        return { ok: false, msg: "找不到合法的敵方問號目標。" };
      }

      if (tableKind === "ground") {
        if (!this.getLegalGroundReconTargets(side).some((c) => c.id === target.id)) {
          return { ok: false, msg: "須與敵方問號同格，或該敵方問號已掛上「情報」標記方可發動【4. 偵查掃雷】！" };
        }
      } else if (tableKind === "air") {
        if (side !== "kmt" || !this.getLegalAirReconTargets().some((c) => c.id === target.id)) {
          return { ok: false, msg: "空軍偵照僅限國軍五座機場 3 格內之非山霧敵方問號！" };
        }
      } else if (tableKind === "infiltrate") {
        if (!this.getLegalInfiltrateTargets(side).some((c) => c.id === target.id)) {
          return { ok: false, msg: "須由黑游擊隊（紅方）或白地方保安團（藍方）同格方可發動滲透偵查！" };
        }
      }

      const oppSide = side === "red" ? "kmt" : "red";
      const mod = this.computeReconModifiers(side, target, tableKind);
      const roll = this.roll2d6();
      const rawNatDouble1 = roll.red === 1 && roll.blue === 1;
      const rawNatDouble6 = roll.red === 6 && roll.blue === 6;
      this.checkDynamicWeatherFromPair(roll.red, roll.blue);
      let dieBoostNote = "";
      if (st.leaderBuffs) {
        if (st.leaderBuffs.reconPlus2 && st.leaderBuffs.reconPlus2[side]) {
          st.leaderBuffs.reconPlus2[side] = false;
          if (st.leaderBuffs.attackPlus2) st.leaderBuffs.attackPlus2[side] = false;
        }
        if (st.leaderBuffs.enemyReconMinus2 && st.leaderBuffs.enemyReconMinus2[oppSide]) st.leaderBuffs.enemyReconMinus2[oppSide] = false;
        if (st.leaderBuffs.dieTo6 && st.leaderBuffs.dieTo6[side]) {
          st.leaderBuffs.dieTo6[side] = false;
          if (roll.red <= roll.blue) roll.red = 6;
          else roll.blue = 6;
          roll.sum = roll.red + roll.blue;
          dieBoostNote = `・${side === "red" ? "朱德總座督戰" : "吳奇偉急進猛攻"}改一骰為6`;
        }
      }
      // 5th Edition Rule #4: White Warlord out-of-province natural double-1 "保存實力" auto-misses recon!
      const warlordShirk =
        st.scenarioNum !== 0 &&
        rawNatDouble1 &&
        side === "kmt" &&
        tableKind !== "air" &&
        st.units.some(
          (u) => u.side === "kmt" && u.color === "white" && !u.eliminated && !u.completed && u.hex === target.hex && this.isWhiteOutOfProvince(u, target.hex)
        );
      const natDouble6 = roll.red === 6 && roll.blue === 6;
      const rawTotal = roll.sum + mod.totalMod;
      const finalTotal = warlordShirk ? 2 : natDouble6 ? Math.max(11, rawTotal) : rawTotal;
      if (warlordShirk) dieBoostNote += "・⚠省外軍閥雙1保存實力放水";
      const diceHtml = renderDiceStripHtml([
        { color: "red", value: roll.red },
        { color: "blue", value: roll.blue },
      ]);

      const tableTitle =
        tableKind === "air" ? "空軍高空偵照表" : tableKind === "infiltrate" ? "游擊／保安團滲透偵查表" : "實兵／情報偵查表";

      this.recordActionStat(tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon");
      st.stats.reconTotal[side]++;

      let outcome = "fail";
      let flippedReal = null;
      let flippedBlank = false;
      let wipedCount = 0;
      const hexId = target.hex;
      const targetColor = target.color;
      const reconFromHex =
        tableKind === "air" ? this.findNearestActiveAirbase(hexId) : this.findNearestFriendlySourceHex(side, hexId);

      if (finalTotal >= 9) {
        st.stats.reconHits[side]++;
        outcome = finalTotal >= 11 ? "crit" : "hit";

        if (target.isReal) {
          const rev = this.revealRealUnit(target.realUnitId, "", true);
          flippedReal = rev.unit;
          wipedCount = rev.wipedCount || 0;
          st.stats.realsRevealed[side]++;
          if (flippedReal && !flippedReal.firstReconScored) {
            flippedReal.firstReconScored = true;
          }
          this.checkFullRevealVictoryMilestone(side);
          this.log(
            tableKind === "air" ? "空軍偵照" : "偵查掃雷",
            side,
            `🎯 【${tableTitle}】於 <b>${hexLabel(hexId)}</b> 擲出 <b>${roll.sum}</b>（${mod.summary} ＝ <b>${finalTotal}</b>${
              natDouble6 ? "・天然雙六必中" : ""
            }${dieBoostNote}）➔ <b>${outcome === "crit" ? "精準識破" : "查明虛實"}！</b>翻出敵方真實縱隊 <b>${flippedReal.name}</b>（${flippedReal.cubes} 塊）！${
              outcome === "crit" ? "<b>保留主動權！</b>" : "雙方進入<b>爭奪主動權（爭權）</b>！"
            }`,
            diceHtml
          );
        } else {
          // Blank decoy removed — flipping a decoy NEVER grants free keep-Initiative!
          // Both 11+ and 9-10 on a blank decoy trigger VforI (爭權)!
          flippedBlank = true;
          st.counters = st.counters.filter((c) => c.id !== target.id);
          st.stats.blanksSwept[side]++;
          this.log(
            tableKind === "air" ? "空軍偵照" : "偵查掃雷",
            side,
            `💨 【${tableTitle}】於 <b>${hexLabel(hexId)}</b> 擲出 <b>${roll.sum}</b>（${mod.summary} ＝ <b>${finalTotal}</b>${
              natDouble6 ? "・天然雙六必中" : ""
            }）➔ 翻開該枚${COLOR_META[targetColor].short}色問號為 <b>【空白疑兵】</b>並撤除！中了疑兵計無法保權連打，雙方進入<b>爭奪主動權（爭權）</b>！`,
            diceHtml
          );
        }

        st.lastReconAnim = {
          seq: this.logSeq,
          hexId,
          fromHex: reconFromHex,
          tableKind,
          side,
          tableTitle,
          outcome,
          flippedBlank,
          flippedRealName: flippedReal ? flippedReal.name : null,
          wipedCount,
          roll,
          finalTotal,
          modSummary: mod.summary,
        };
        st.lastCombatAnim = {
          seq: ++this.animSeq,
          kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
          side,
          fromHex: reconFromHex,
          toHex: hexId,
          outcome,
          flippedBlank,
          flippedRealName: flippedReal ? flippedReal.name : null,
          wipedCount,
          total: finalTotal,
          roll: { red: roll.red, blue: roll.blue, sum: roll.sum },
          badgeText: flippedBlank
            ? "💨 清除空白疑兵"
            : `🎯 揪出 ${flippedReal ? flippedReal.name : "敵真身"}${wipedCount > 0 ? "・全色清場！" : "！"}`,
        };

        this.checkEndConditions();
        if (!st.ended) {
          if (flippedBlank) {
            // 撤除之空白問號由持有方自由指定歸入哪一支同色存活縱隊本隊儲備，完成後緊接進入爭權！
            this.handleRemovedBlankReturn(target.side, targetColor, {
              kind: "VforI",
              reason: "偵查翻出空白疑兵（無法保權連打），雙方爭奪主動權",
            });
          } else if (outcome === "hit") {
            this.promptInitiative("VforI", "偵查揪出真實縱隊後雙方爭奪主動權");
          } else {
            this.emit();
          }
        }
      } else if (finalTotal >= 7) {
        outcome = "intel";
        target.intel = true;
        st.lastReconAnim = {
          seq: this.logSeq,
          hexId,
          fromHex: reconFromHex,
          tableKind,
          side,
          tableTitle,
          outcome,
          flippedBlank: false,
          flippedRealName: null,
          wipedCount: 0,
          roll,
          finalTotal,
          modSummary: mod.summary,
        };
        st.lastCombatAnim = {
          seq: ++this.animSeq,
          kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
          side,
          fromHex: reconFromHex,
          toHex: hexId,
          outcome,
          flippedBlank: false,
          flippedRealName: null,
          wipedCount: 0,
          total: finalTotal,
          roll: { red: roll.red, blue: roll.blue, sum: roll.sum },
          badgeText: "🔎 截獲線索・掛上情報！",
        };
        this.log(
          tableKind === "air" ? "空軍偵照" : "偵查掃雷",
          side,
          `🔎 【${tableTitle}】於 <b>${hexLabel(hexId)}</b> 擲出 <b>${roll.sum}</b>（${mod.summary} ＝ <b>${finalTotal}</b>）➔ <b>截獲線索！</b>雖未翻開，已於該問號掛上「<b>情報</b>」標記（下次偵查 ＋2），對手可發動奪權！`,
          diceHtml
        );
        this.promptInitiative("SI", "偵查掛上情報標記後對手可發動奪權");
      } else {
        outcome = "fail";
        st.failureCount++;
        st.lastReconAnim = {
          seq: this.logSeq,
          hexId,
          fromHex: reconFromHex,
          tableKind,
          side,
          tableTitle,
          outcome,
          flippedBlank: false,
          flippedRealName: null,
          wipedCount: 0,
          roll,
          finalTotal,
          modSummary: mod.summary,
        };
        st.lastCombatAnim = {
          seq: ++this.animSeq,
          kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
          side,
          fromHex: reconFromHex,
          toHex: hexId,
          outcome,
          flippedBlank: false,
          flippedRealName: null,
          wipedCount: 0,
          total: finalTotal,
          roll: { red: roll.red, blue: roll.blue, sum: roll.sum },
          badgeText: `🌫 偵查撲空（總計 ${finalTotal}）`,
        };
        this.log(
          tableKind === "air" ? "空軍偵照" : "偵查掃雷",
          side,
          `🌫 【${tableTitle}】於 <b>${hexLabel(hexId)}</b> 擲出 <b>${roll.sum}</b>（${mod.summary} ＝ <b>${finalTotal}</b>）➔ <b>撲空失利</b>！失敗計數升至 <b>${st.failureCount}</b>，對手可發動奪權！`,
          diceHtml
        );
        this.promptInitiative("SI", "偵查失利，對手可發動奪權");
      }

      return { ok: true, outcome, roll, finalTotal, mod, flippedBlank, flippedReal, wipedCount };
    }

    actionAirStrike(targetUnitId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) return { ok: false, msg: "目前無法發動空襲。" };
      if (st.initiative !== "kmt") return { ok: false, msg: "僅國軍擁有空軍機隊！" };
      const u = this.getUnit(targetUnitId);
      if (!u || u.side !== "red" || !u.revealed || u.eliminated || u.completed) {
        return { ok: false, msg: "空襲僅能轟炸【已翻開暴露】的紅軍真實縱隊！" };
      }
      if (!HEXES[u.hex] || HEXES[u.hex].fog || !this.isWithinAirRange(u.hex)) {
        return { ok: false, msg: "目標超出五座機場 3 格半徑或隱蔽於山霧格內！" };
      }

      const roll = this.roll2d6();
      this.checkDynamicWeatherFromPair(roll.red, roll.blue);
      const h = HEXES[u.hex];
      const basinMod = h.basin || h.lv === 0 ? 1 : 0;
      const sizeMod = u.cubes >= 6 ? 1 : u.cubes <= 3 ? -1 : 0;
      const total = roll.sum + basinMod + sizeMod;
      const diceHtml = renderDiceStripHtml([
        { color: "red", value: roll.red },
        { color: "blue", value: roll.blue },
      ]);

      this.recordActionStat("air_strike");
      const airFromHex = this.findNearestActiveAirbase(u.hex);
      let dmg = 0;
      if (total >= 11) dmg = 2;
      else if (total >= 9) dmg = 1;

      if (dmg > 0) {
        this.applyUnitDamage(u, dmg, "國軍空襲轟炸", roll);
        this.log(
          "空襲轟炸",
          "kmt",
          `✈ 國軍機隊轟炸 <b>${hexLabel(u.hex)}</b> 暴露之 <b>${u.name}</b>，擲 <b>${roll.sum}</b>（地形${basinMod >= 0 ? "+" : ""}${basinMod}、規模${
            sizeMod >= 0 ? "+" : ""
          }${sizeMod} ＝ <b>${total}</b>）➔ 命中損耗 <b>${dmg} 塊</b>（餘 ${u.cubes} 塊）！`,
          diceHtml
        );
      } else {
        st.failureCount++;
        this.log(
          "空襲轟炸",
          "kmt",
          `✈ 國軍機隊轟炸 <b>${hexLabel(u.hex)}</b> 之 <b>${u.name}</b>，擲 <b>${roll.sum}</b>（總計 <b>${total}</b>）➔ 炸彈落空（失敗計數 ＋1）！`,
          diceHtml
        );
      }

      st.lastCombatAnim = {
        seq: ++this.animSeq,
        kind: "air_strike",
        side: "kmt",
        fromHex: airFromHex,
        toHex: u.hex,
        dmg,
        total,
        targetName: u.name,
        roll: { red: roll.red, blue: roll.blue, sum: roll.sum },
        badgeText: dmg > 0 ? `💥 空襲命中 ${u.name} −${dmg} 塊！` : `✈ 空襲落空（總計 ${total}）`,
      };

      this.checkEndConditions();
      if (!st.ended) this.promptInitiative("SI", "空襲結束，紅方可發動奪權");
      return { ok: true, dmg, roll, total };
    }

    // ==================== ACTION 7: 派出／移防偵察兵 ====================

    getLegalScoutDeployHexes(side) {
      const st = this.state;
      if (!st) return [];
      const sources = new Set([
        ...st.counters.filter((c) => c.side === side).map((c) => c.hex),
        ...st.units.filter((u) => u.side === side && u.revealed && !u.eliminated && !u.completed).map((u) => u.hex),
      ]);
      const existing = new Set(st.scouts[side].map((s) => s.hex));
      const out = new Set();
      for (const sh of sources) {
        const h0 = HEXES[sh];
        if (!h0) continue;
        if (!existing.has(sh)) out.add(sh);
        for (const n1 of h0.nb || []) {
          if (!HEXES[n1]) continue;
          if (!existing.has(n1)) out.add(n1);
          for (const n2 of HEXES[n1].nb || []) {
            if (HEXES[n2] && !existing.has(n2)) out.add(n2);
          }
        }
      }
      return [...out];
    }

    actionDeployScout(targetHex, relocateFromHex = null) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "目前無法部署偵察兵。" };
      }
      const side = st.initiative;
      if (!this.getLegalScoutDeployHexes(side).includes(targetHex)) {
        return { ok: false, msg: "偵察兵須部署於距己方縱隊或問號 2 格內，且不可與既有己方偵察兵重疊！" };
      }
      if (st.scouts[side].length >= st.scoutCap) {
        if (!relocateFromHex) return { ok: false, msg: `場上偵察兵已達上限（${st.scoutCap} 枚），請先點選要移防的舊偵察兵！` };
        const idx = st.scouts[side].findIndex((s) => s.hex === relocateFromHex);
        if (idx < 0) return { ok: false, msg: "找不到要移防的舊偵察兵。" };
        st.scouts[side].splice(idx, 1);
      }

      st.scouts[side].push({ id: `SC-${this.counterSeq++}`, hex: targetHex });
      const oppSide = side === "red" ? "kmt" : "red";
      const enemyQs = st.counters.filter((c) => c.side === oppSide && c.hex === targetHex);
      let spotted = 0;
      for (const c of enemyQs) {
        c.intel = true;
        spotted++;
      }

      this.recordActionStat("scout");
      this.pushActionAnim({
        kind: "deploy_scout",
        side,
        fromHex: relocateFromHex || targetHex,
        toHex: targetHex,
        spotted,
        badgeText: spotted > 0 ? `🔭 偵察佈哨・截獲 ${spotted} 情報！` : "🔭 潛伏佈設偵察兵",
      });
      if (spotted > 0) {
        this.log(
          "偵察佈哨",
          side,
          `🔭 於 <b>${hexLabel(targetHex)}</b> 佈設偵察兵，當場截獲格內 <b>${spotted}</b> 枚敵方問號掛上「<b>情報</b>」標記！對手可發動奪權！`
        );
        this.promptInitiative("SI", "偵察兵當場鎖定敵問號，對手可發動奪權");
      } else {
        this.log("偵察佈哨", side, `🔭 於 <b>${hexLabel(targetHex)}</b> 潛伏佈設偵察兵哨站，<b>保留主動權</b>！`);
        this.emit();
      }
      return { ok: true, spotted };
    }

    // ==================== ACTION 5: 圍殲交戰（僅限雙方皆為已翻開真身且同格；紅軍可亮牌強攻明牌機場警備團！） ====================

    getLegalEngagePairs(side) {
      const st = this.state;
      if (!st) return [];
      const oppSide = side === "red" ? "kmt" : "red";
      const myReals = st.units.filter((u) => u.side === side && u.revealed && !u.eliminated && !u.completed);
      const oppReals = st.units.filter((u) => u.side === oppSide && u.revealed && !u.eliminated && !u.completed);
      const pairs = [];
      for (const a of myReals) {
        for (const d of oppReals) {
          if (a.hex === d.hex) pairs.push({ attacker: a, defender: d, hexId: a.hex, isAirbaseAssault: false });
        }
      }
      // 紅軍真實編隊（即使尚蓋在問號面，強攻時將依鐵律自動亮牌暴露）於國軍機場格可強攻【機場警備團】！
      if (side === "red" && st.airbaseGarrisons) {
        const myLivingRed = st.units.filter((u) => u.side === "red" && !u.eliminated && !u.completed);
        for (const a of myLivingRed) {
          const g = this.getAirbaseGarrison(a.hex);
          if (g && !g.eliminated && g.cubes > 0) {
            pairs.push({
              attacker: a,
              defender: g,
              hexId: a.hex,
              isAirbaseAssault: true,
              willRevealAttacker: !a.revealed,
            });
          }
        }
      }
      return pairs;
    }

    actionEngage(attUnitId, defUnitId) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "目前無法發動圍殲交戰。" };
      }
      const att = this.getCombatant(attUnitId);
      const def = this.getCombatant(defUnitId);
      if (!att || !def || att.isGarrison || att.side !== st.initiative || def.side === st.initiative) {
        return { ok: false, msg: "須由己方主動權縱隊指定敵方縱隊或機場警備團開戰。" };
      }
      if (!def.revealed) {
        return { ok: false, msg: "戰鬥鐵律：必須雙方皆為已翻開的真實縱隊，才可發起【5. 圍殲交戰】！" };
      }
      if (att.eliminated || def.eliminated || att.completed || def.completed || att.hex !== def.hex) {
        return { ok: false, msg: "攻守雙方真實縱隊必須位於同一六角格內！" };
      }
      // 攻打明牌機場警備團時，若紅軍真身尚在問號面，須先依「戰鬥暴露鐵律」主動翻開真身！
      if (!att.revealed) {
        if (def.isGarrison) {
          this.revealRealUnit(att.id, "強攻國軍機場主動亮牌：");
        } else {
          return { ok: false, msg: "戰鬥鐵律：必須雙方皆為已翻開的真實縱隊，才可發起【5. 圍殲交戰】！" };
        }
      }

      this.recordActionStat("engage");
      st.stats.battlesFought++;
      if (def.isGarrison && st.stats.airbaseAssaults) {
        st.stats.airbaseAssaults.total++;
        if (att.color === "black") st.stats.airbaseAssaults.blackGuerrilla++;
        else if (att.isSplitDetachment) st.stats.airbaseAssaults.redSplit++;
        else st.stats.airbaseAssaults.redRegular++;
      }

      const redU = att.side === "red" ? att : def;
      const kmtU = att.side === "kmt" ? att : def;
      const hexId = att.hex;
      const h = HEXES[hexId];
      const maxRounds = h && h.fog ? 2 : 3;
      const fasterAttacker = this.getUnitMP(att) > this.getUnitMP(def);
      const surprise = fasterAttacker && att.cubes <= def.cubes && this.d6() >= 5;
      const defSide = def.side;
      let redCover = defSide === "red" && h && h.pass && !surprise ? 1 : 0;
      let kmtCover = defSide === "kmt" && h && h.pass && !surprise ? 1 : 0;
      if (def.isGarrison && !surprise) kmtCover = Math.min(2, kmtCover + 1); // 機場城防掩護 −1！
      const hasPillbox = Boolean(st.markers.pillboxes && st.markers.pillboxes.has(hexId) && !surprise);
      if (hasPillbox) kmtCover = Math.min(2, kmtCover + 1);
      if (st.scenarioNum === 4 && hexId === "1707" && redU.leaders.includes("彭德懷")) {
        kmtCover = 0;
        this.log("點蒼山奇襲", "red", `⚡ <b>彭德懷翻越點蒼山側擊！</b>無視婁山關黔軍首輪關隘掩護！`);
      }

      const buildEchelons = (u, initZone, cover, isReinforcement = false) => {
        const out = [];
        let rem = u.cubes;
        let idx = 1;
        while (rem > 0) {
          const take = Math.min(3, rem);
          out.push({
            id: `${u.id}-E${idx}`,
            ownerId: u.id,
            side: u.side,
            color: u.color,
            name: `${u.name}第${idx}梯隊`,
            cubes: take,
            maxCubes: take,
            zone: initZone, // 0=遠區, 1=近區, 2=貼近區
            cover,
            hasLeader: idx === 1 && !isReinforcement,
            flankUsed: false,
            lastTargetId: null,
            movedLastRound: false,
            targetId: null,
          });
          rem -= take;
          idx++;
        }
        return out;
      };

      // Leader automatic round-1 fortification: 周渾元【烏龜殼築碉】 / 何鍵【湘西鐵壁】
      let kmtFortNote = "";
      if (!surprise) {
        if (st.leaderBuffs && st.leaderBuffs.fortReady && st.leaderBuffs.fortReady.kmt) {
          st.leaderBuffs.fortReady.kmt = false;
          kmtCover = Math.max(kmtCover, 2);
          kmtFortNote = "｜🛡 築碉防禦（首輪敵火 −2）";
        } else if (kmtU.leaders.includes("周渾元") && (st.leaderUses["周渾元"] || 0) > 0) {
          st.leaderUses["周渾元"]--;
          kmtCover = Math.max(kmtCover, 2);
          kmtFortNote = "｜🛡 周渾元【烏龜殼築碉】首輪敵火 −2";
        } else if (kmtU.leaders.includes("何鍵") && (st.leaderUses["何鍵"] || 0) > 0) {
          st.leaderUses["何鍵"]--;
          kmtCover = Math.max(kmtCover, 2);
          kmtFortNote = "｜🛡 何鍵【湘西鐵壁】首輪敵火 −2";
        }
      }

      const redEchelons = buildEchelons(redU, surprise && att.side === "kmt" ? 1 : 0, redCover);
      const kmtEchelons = buildEchelons(kmtU, surprise && att.side === "red" ? 1 : 0, kmtCover);

      // 5th Edition Rule #9: Queue up to 1 co-located REVEALED friendly unit per side for Round-2 reinforcement!
      const redReinf = st.units
        .filter((u) => u.side === "red" && u.id !== redU.id && u.revealed && !u.eliminated && !u.completed && u.hex === hexId)
        .sort((a, b) => b.cubes - a.cubes)
        .slice(0, 1)
        .map((u) => u.id);
      const kmtReinf = st.units
        .filter((u) => u.side === "kmt" && u.id !== kmtU.id && u.revealed && !u.eliminated && !u.completed && u.hex === hexId)
        .sort((a, b) => b.cubes - a.cubes)
        .slice(0, 1)
        .map((u) => u.id);
      const reinfNames = [...redReinf, ...kmtReinf]
        .map((id) => this.getUnit(id))
        .filter(Boolean)
        .map((u) => u.name);

      const redMp = this.getUnitMP(redU);
      const kmtMp = this.getUnitMP(kmtU);
      const slowerSide = redMp < kmtMp ? "red" : kmtMp < redMp ? "kmt" : def.side;

      st.battle = {
        battleId: ++this.animSeq,
        hexId,
        round: 1,
        maxRounds,
        surprise,
        hasPillbox,
        attackerSide: att.side,
        redId: redU.id,
        kmtId: kmtU.id,
        slowerSide,
        pendingReinforcements: { red: redReinf, kmt: kmtReinf },
        criticalBreakPen: { red: 0, kmt: 0 },
        redEchelons,
        kmtEchelons,
        phase: "fire", // 'fire' | 'maneuver' | 'breakaway'
        lastFireAnim: null,
        lastManeuverAnim: null,
        roundLog: [
          `⚔ <b>${hexLabel(hexId)}</b> 三區梯隊山地野戰開打（上限 ${maxRounds} 輪${surprise ? "｜★快軍奇襲先攻！" : ""}${
            hasPillbox ? "｜🏰 國軍永久碉堡 −1" : ""
          }${kmtFortNote}）：<b>${redU.name}</b>（${redU.cubes} 塊）對陣 <b>${kmtU.name}</b>（${kmtU.cubes} 塊）${
            reinfNames.length ? `｜⏳ 第 2 輪友軍馳援：<b>${reinfNames.join("、")}</b>` : ""
          }！`,
        ],
      };
      this.assignBattleDefaultTargets(st.battle.redEchelons, st.battle.kmtEchelons);
      this.assignBattleDefaultTargets(st.battle.kmtEchelons, st.battle.redEchelons);

      st.lastCombatAnim = {
        seq: ++this.animSeq,
        kind: "battle_start",
        side: att.side,
        fromHex: hexId,
        toHex: hexId,
        redName: redU.name,
        kmtName: kmtU.name,
        surprise,
        badgeText: surprise ? `⚡ 奇襲開戰：${att.name}！` : `⚔ 圍殲開戰：${hexLabel(hexId)}！`,
      };

      this.log(
        "圍殲交戰",
        att.side,
        `⚔ 雙方真身於 <b>${hexLabel(hexId)}</b> 正面爆發【圍殲交戰】：<b>${att.name}</b>（${att.cubes} 塊）強攻 <b>${def.name}</b>（${def.cubes} 塊）！`
      );
      this.emit();
      return { ok: true, battle: st.battle };
    }

    isEchelonScreened(ech, sideEchelons) {
      if (!ech || ech.cubes <= 0 || !ech.hasLeader || ech.zone !== 0) return false;
      return sideEchelons.some((o) => o.id !== ech.id && o.cubes > 0 && o.zone >= 1);
    }

    getLegalBattleTargets(enemyEchelons) {
      const alive = enemyEchelons.filter((e) => e.cubes > 0);
      const unscreened = alive.filter((e) => !this.isEchelonScreened(e, enemyEchelons));
      return unscreened.length > 0 ? unscreened : alive;
    }

    assignBattleDefaultTargets(mine, theirs) {
      const legal = this.getLegalBattleTargets(theirs);
      if (!legal.length) return;
      for (const e of mine) {
        if (!e.targetId || !legal.some((t) => t.id === e.targetId)) e.targetId = legal[0].id;
      }
    }

    setBattleEchelonTarget(echId, targetEchId) {
      const b = this.state && this.state.battle;
      if (!b) return { ok: false };
      const all = [...b.redEchelons, ...b.kmtEchelons];
      const ech = all.find((e) => e.id === echId);
      if (!ech) return { ok: false };
      const enemyEchs = ech.side === "red" ? b.kmtEchelons : b.redEchelons;
      const tgt = enemyEchs.find((e) => e.id === targetEchId);
      if (tgt && this.isEchelonScreened(tgt, enemyEchs)) {
        return { ok: false, msg: "🛡 該敵方旗艦梯隊受近區／貼近區友軍【前衛遮蔽線】保護，須先擊潰或逼退前衛梯隊！" };
      }
      ech.targetId = targetEchId;
      this.emit();
      return { ok: true };
    }

    ensureBattleFlagship(echelons) {
      if (echelons.some((e) => e.cubes > 0 && e.hasLeader)) return;
      const surv = [...echelons].filter((e) => e.cubes > 0).sort((a, b) => b.cubes - a.cubes)[0];
      if (surv) surv.hasLeader = true;
    }

    canRedCloseAssault(b = this.state && this.state.battle) {
      if (!b || b.phase !== "fire") return false;
      const redU = this.getUnit(b.redId);
      const hasAssaultLeader = redU && redU.leaders.some((l) => ["林彪", "彭德懷", "陳賡", "羅炳輝"].includes(l));
      const enemyNearOrClose = b.kmtEchelons.some((e) => e.cubes > 0 && e.zone >= 1);
      if (!enemyNearOrClose) return false;
      return b.redEchelons.some(
        (e) => e.cubes > 0 && e.color === "red" && !e.flankUsed && e.cover === 0 && (e.zone === 2 || (e.zone === 1 && hasAssaultLeader))
      );
    }

    getBattleRangeInfo(zA, zB) {
      const sum = zA + zB;
      if (sum === 0) return { label: "極遠射程", code: "EXTREME", mode: "low2", thresh: 9 };
      if (sum === 1) return { label: "遠距射程", code: "LONG", mode: "normal", thresh: 9 };
      if (sum === 2 || sum === 3) return { label: "近距射程", code: "SHORT", mode: "normal", thresh: 9 };
      return { label: "貼近肉搏", code: "POINT_BLANK", mode: "high2", thresh: 9 };
    }

    resolveBattleFireRound(useCloseAssault = false) {
      const st = this.state;
      const b = st && st.battle;
      if (!b || b.phase !== "fire") return { ok: false };

      const redU = this.getCombatant(b.redId);
      const kmtU = this.getCombatant(b.kmtId);
      const h = HEXES[b.hexId];
      const preCubes = {};
      const preZone = {};
      for (const e of [...b.redEchelons, ...b.kmtEchelons]) {
        preCubes[e.id] = e.cubes;
        preZone[e.id] = e.zone;
      }
      const fireEvents = [];

      const fireSide = (myEchs, enemyEchs, fallbackMyU, fallbackEnU) => {
        const hits = [];
        const legal = this.getLegalBattleTargets(enemyEchs);
        if (!legal.length) return hits;
        this.assignBattleDefaultTargets(myEchs, enemyEchs);

        let usedAttackPlus2 = false;
        let usedDie6 = false;
        for (const e of myEchs) {
          if (e.cubes <= 0) continue;
          const myU = this.getCombatant(e.ownerId) || fallbackMyU;
          let tgt = legal.find((x) => x.id === e.targetId && x.cubes > 0) || legal.find((x) => x.cubes > 0);
          if (!tgt) continue;
          const enU = this.getCombatant(tgt.ownerId) || fallbackEnU;
          const rng = this.getBattleRangeInfo(e.zone, tgt.zone);
          let rollSum, diceObjs, diceHtml;
          if (rng.mode === "low2" || rng.mode === "high2") {
            const r3 = this.roll3d6Pick(rng.mode, myU.side === "red" ? "red" : "blue");
            diceObjs = r3.dice;
            if (!usedDie6 && e.hasLeader && st.leaderBuffs && st.leaderBuffs.dieTo6 && st.leaderBuffs.dieTo6[myU.side]) {
              st.leaderBuffs.dieTo6[myU.side] = false;
              usedDie6 = true;
              let minIdx = 0;
              for (let k = 1; k < r3.dice.length; k++) if (r3.dice[k].value < r3.dice[minIdx].value) minIdx = k;
              r3.dice[minIdx].value = 6;
              for (const d of r3.dice) d.dropped = false;
              let dropIdx = 0;
              if (rng.mode === "high2") {
                for (let k = 1; k < 3; k++) if (r3.dice[k].value < r3.dice[dropIdx].value) dropIdx = k;
              } else {
                for (let k = 1; k < 3; k++) if (r3.dice[k].value > r3.dice[dropIdx].value) dropIdx = k;
              }
              r3.dice[dropIdx].dropped = true;
              rollSum = r3.dice.reduce((acc, d) => acc + (d.dropped ? 0 : d.value), 0);
            } else {
              rollSum = r3.sum;
            }
            diceHtml = renderDiceStripHtml(r3.dice);
          } else {
            const r2 = this.roll2d6();
            if (!usedDie6 && e.hasLeader && st.leaderBuffs && st.leaderBuffs.dieTo6 && st.leaderBuffs.dieTo6[myU.side]) {
              st.leaderBuffs.dieTo6[myU.side] = false;
              usedDie6 = true;
              if (r2.red <= r2.blue) r2.red = 6;
              else r2.blue = 6;
              r2.sum = r2.red + r2.blue;
            }
            diceObjs = [
              { color: "red", value: r2.red },
              { color: "blue", value: r2.blue },
            ];
            rollSum = r2.sum;
            diceHtml = renderDiceStripHtml(diceObjs);
          }
          const diePair = { red: diceObjs[0].value, blue: diceObjs[1].value };

          const keptDice = diceObjs.filter((d) => !d.dropped);
          const natDouble1 = keptDice.length === 2 && keptDice[0].value === 1 && keptDice[1].value === 1;
          const natDouble6 = keptDice.length === 2 && keptDice[0].value === 6 && keptDice[1].value === 6;

          // 5th Edition Rule #4: White Warlord out-of-province natural double-1 "保存實力"
          if (st.scenarioNum !== 0 && natDouble1 && this.isWhiteOutOfProvince(myU, b.hexId)) {
            e.zone = Math.max(0, e.zone - 1);
            e.lastTargetId = null;
            hits.push({ attacker: e, target: tgt, dmg: 0, total: 2, diceHtml, rangeLabel: rng.label, warlordShirk: true });
            continue;
          }

          // Full 5th Edition Firepower Formula (木塊數 +1..+3、藍重火器 +1、黑輕武 -1、旗艦將領戰術＋本省 +1、慢速大靶 +1、標定射界 +1、己方掩護 -1、敵掩護/築碉)
          const cubeGv = e.cubes;
          const blueArtillery = e.color === "blue" && (rng.code === "EXTREME" || rng.code === "LONG") ? 1 : 0;
          const blackLight = e.color === "black" ? -1 : 0;
          const homeBonus = myU.color === "white" && h && this.getHomeProvince(myU) === h.prov && !myU.leaders.includes("王家烈") ? 1 : 0;
          const leaderMod = e.hasLeader ? this.getTacticalVal(myU) + homeBonus : 0;
          const enMP = this.getUnitMP(enU);
          const slowTargetMod = enMP <= 2 ? 1 : enMP === 3 && (rng.code === "SHORT" || rng.code === "POINT_BLANK") ? 1 : 0;
          const zeroedBonus = b.round >= 2 && e.lastTargetId === tgt.id && !tgt.movedLastRound ? 1 : 0;
          const ownCoverPen = e.cover > 0 ? 1 : 0;
          const tgtCoverPen = tgt.cover || 0;
          let skillFireMod = 0;
          if (!usedAttackPlus2 && e.hasLeader && st.leaderBuffs && st.leaderBuffs.attackPlus2 && st.leaderBuffs.attackPlus2[myU.side]) {
            st.leaderBuffs.attackPlus2[myU.side] = false;
            if (st.leaderBuffs.reconPlus2) st.leaderBuffs.reconPlus2[myU.side] = false;
            usedAttackPlus2 = true;
            skillFireMod = 2;
          }

          const total =
            rollSum + cubeGv + blueArtillery + blackLight + leaderMod + slowTargetMod + zeroedBonus + skillFireMod - ownCoverPen - tgtCoverPen;
          let dmg = total >= 12 ? 2 : total >= 9 ? 1 : 0;
          let critical = false;
          // 5th Edition Rule #7: 💥 致命重創（自然雙六或總和 ≥ 14：額外＋1損耗且敵後續脫離 －2！）
          if (st.scenarioNum !== 0 && dmg > 0 && (natDouble6 || total >= 14)) {
            critical = true;
            dmg += 1;
          }
          e.lastTargetId = tgt.id;
          hits.push({ attacker: e, target: tgt, dmg, critical, zeroedBonus, total, diceHtml, diePair, rangeLabel: rng.label });
        }
        return hits;
      };

      const applyHitsToUnitMap = (hitsList, enemySide, enemyEchs, stepTag, waveIdx = 0) => {
        const lossByUnit = new Map();
        const diePairByUnit = new Map();
        for (const hit of hitsList) {
          if (hit.warlordShirk) {
            b.roundLog.push(`⚠【省外保存實力】<b>${hit.attacker.name}</b> 擲出自然雙 1，取消射擊並擅自後撤 1 區！`);
            fireEvents.push({
              wave: waveIdx,
              stepTag: "省外保存實力",
              side: hit.attacker.side,
              attackerId: hit.attacker.id,
              attackerName: hit.attacker.name,
              attackerZone: preZone[hit.attacker.id] != null ? preZone[hit.attacker.id] : hit.attacker.zone,
              targetId: hit.target.id,
              targetName: hit.target.name,
              targetZone: hit.target.zone,
              dmg: 0,
              actualLost: 0,
              targetRemaining: hit.target.cubes,
              critical: false,
              warlordShirk: true,
              zeroedBonus: false,
              grenade: false,
              rangeLabel: hit.rangeLabel,
              total: hit.total,
              diceHtml: hit.diceHtml || "",
            });
            continue;
          }
          let actual = 0;
          if (hit.dmg > 0 && hit.target.cubes > 0) {
            actual = Math.min(hit.target.cubes, hit.dmg);
            hit.target.cubes -= actual;
            lossByUnit.set(hit.target.ownerId, (lossByUnit.get(hit.target.ownerId) || 0) + actual);
            if (hit.diePair) diePairByUnit.set(hit.target.ownerId, hit.diePair);
            if (hit.critical) b.criticalBreakPen[enemySide] = (b.criticalBreakPen[enemySide] || 0) + 2;
            b.roundLog.push(
              `【${stepTag}】<b>${hit.attacker.name}</b>${hit.zeroedBonus ? "（🎯標定＋1）" : ""} ➔ ${hit.target.name}［${hit.rangeLabel}］總和 <b>${
                hit.total
              }</b>：${hit.critical ? "<b>💥致命重創！</b>" : ""}打掉 <b>${actual} 塊</b>（餘 ${hit.target.cubes} 塊${
                hit.critical ? "，敵脫離−2" : ""
              }）！`
            );
          }
          fireEvents.push({
            wave: waveIdx,
            stepTag,
            side: hit.attacker.side,
            attackerId: hit.attacker.id,
            attackerName: hit.attacker.name,
            attackerZone: preZone[hit.attacker.id] != null ? preZone[hit.attacker.id] : hit.attacker.zone,
            targetId: hit.target.id,
            targetName: hit.target.name,
            targetZone: hit.target.zone,
            dmg: hit.dmg,
            actualLost: actual,
            targetRemaining: hit.target.cubes,
            critical: Boolean(hit.critical),
            warlordShirk: false,
            zeroedBonus: Boolean(hit.zeroedBonus),
            grenade: false,
            rangeLabel: hit.rangeLabel,
            total: hit.total,
            diceHtml: hit.diceHtml || "",
          });
        }
        let totalLost = 0;
        for (const [uid, lost] of lossByUnit.entries()) {
          const u = this.getCombatant(uid);
          if (u) this.applyUnitDamage(u, lost, `第 ${b.round} 輪山地野戰`, diePairByUnit.get(uid) || null);
          totalLost += lost;
        }
        if (totalLost > 0) this.ensureBattleFlagship(enemyEchs);
        return totalLost;
      };

      let redLoss = 0;
      let kmtLoss = 0;
      if (b.surprise && b.round === 1) {
        // Surprise Round 1: Attacker fires FIRST & removes casualties BEFORE surviving defenders return fire!
        if (b.attackerSide === "red") {
          kmtLoss += applyHitsToUnitMap(fireSide(b.redEchelons, b.kmtEchelons, redU, kmtU), "kmt", b.kmtEchelons, "奇襲先攻", 0);
          redLoss += applyHitsToUnitMap(fireSide(b.kmtEchelons, b.redEchelons, kmtU, redU), "red", b.redEchelons, "守軍還擊", 1);
        } else {
          redLoss += applyHitsToUnitMap(fireSide(b.kmtEchelons, b.redEchelons, kmtU, redU), "red", b.redEchelons, "奇襲先攻", 0);
          kmtLoss += applyHitsToUnitMap(fireSide(b.redEchelons, b.kmtEchelons, redU, kmtU), "kmt", b.kmtEchelons, "守軍還擊", 1);
        }
      } else {
        const rHits = fireSide(b.redEchelons, b.kmtEchelons, redU, kmtU);
        const kHits = fireSide(b.kmtEchelons, b.redEchelons, kmtU, redU);
        kmtLoss += applyHitsToUnitMap(rHits, "kmt", b.kmtEchelons, "紅方射擊", 0);
        redLoss += applyHitsToUnitMap(kHits, "red", b.redEchelons, "國方射擊", 0);
      }

      // Optional Step 2: 🔥 紅軍「近戰穿插／手榴彈突擊」（無視掩護，每梯隊每戰限 1 次！）
      if (useCloseAssault && this.canRedCloseAssault(b)) {
        const hasAssaultLeader = redU.leaders.some((l) => ["林彪", "彭德懷", "陳賡", "羅炳輝"].includes(l));
        const assaultTgtPool = b.kmtEchelons.filter((e) => e.cubes > 0 && e.zone >= 1);
        if (assaultTgtPool.length > 0) {
          for (const e of b.redEchelons) {
            if (e.cubes <= 0 || e.color !== "red" || e.flankUsed || e.cover > 0) continue;
            if (!(e.zone === 2 || (e.zone === 1 && hasAssaultLeader))) continue;
            const tgt = assaultTgtPool.find((x) => x.cubes > 0);
            if (!tgt) break;
            e.flankUsed = true;
            const enU = this.getCombatant(tgt.ownerId) || kmtU;
            const enMP = this.getUnitMP(enU);
            const r2 = this.roll2d6();
            const slowMod = enMP <= 2 ? 2 : enMP === 3 ? 1 : 0;
            const tot = r2.sum + slowMod;
            const dmg = tot >= 11 ? 2 : tot >= 10 ? 1 : 0;
            const gDiceHtml = renderDiceStripHtml([
              { color: "red", value: r2.red },
              { color: "blue", value: r2.blue },
            ]);
            let actual = 0;
            if (dmg > 0) {
              actual = Math.min(tgt.cubes, dmg);
              tgt.cubes -= actual;
              kmtLoss += actual;
              this.applyUnitDamage(enU, actual, "紅軍近戰穿插手榴彈突擊", r2);
              b.roundLog.push(
                `🔥【近戰穿插】<b>${e.name}</b> 奇襲手榴彈無視掩護擲 <b>${tot}</b> ➔ 直打 <b>${tgt.name}</b> <b>${actual} 塊</b>（餘 ${tgt.cubes} 塊）！`
              );
            } else {
              b.roundLog.push(`🔥【近戰穿插】${e.name} 擲 ${tot}（需 ≥ 10）未成突破。`);
            }
            fireEvents.push({
              wave: 2,
              stepTag: "近戰穿插手榴彈",
              side: "red",
              attackerId: e.id,
              attackerName: e.name,
              attackerZone: e.zone,
              targetId: tgt.id,
              targetName: tgt.name,
              targetZone: tgt.zone,
              dmg,
              actualLost: actual,
              targetRemaining: tgt.cubes,
              critical: false,
              warlordShirk: false,
              zeroedBonus: false,
              grenade: true,
              rangeLabel: "近戰穿插手榴彈",
              total: tot,
              diceHtml: gDiceHtml,
            });
          }
          this.ensureBattleFlagship(b.kmtEchelons);
        }
      }

      b.lastFireAnim = {
        seq: ++this.animSeq,
        round: b.round,
        surprise: Boolean(b.surprise && b.round === 1),
        redLoss,
        kmtLoss,
        preCubes,
        preZone,
        events: fireEvents,
      };
      st.lastCombatAnim = {
        seq: ++this.animSeq,
        kind: "battle_clash",
        side: b.attackerSide,
        fromHex: b.hexId,
        toHex: b.hexId,
        redLoss,
        kmtLoss,
        round: b.round,
        badgeText: `⚔ 第 ${b.round} 輪交火：紅 −${redLoss} ・ 藍 −${kmtLoss}`,
      };

      // Clear round cover after fire phase
      for (const e of [...b.redEchelons, ...b.kmtEchelons]) e.cover = 0;

      const redAliveAll = b.redEchelons.some((e) => e.cubes > 0);
      const kmtAliveAll = b.kmtEchelons.some((e) => e.cubes > 0);
      const summary = `第 <b>${b.round}</b> 輪交火結束：紅軍共損 <b>${redLoss}</b> 塊、國軍共損 <b>${kmtLoss}</b> 塊。`;
      b.roundLog.push(summary);
      this.log("野戰交火", b.attackerSide, summary);

      if (!redAliveAll || !kmtAliveAll || b.round >= b.maxRounds) {
        this.finishBattle(!redAliveAll || !kmtAliveAll ? "一方全殲分出勝負" : "完成全部交戰輪次");
        return { ok: true, finished: true, redLoss, kmtLoss };
      }

      b.phase = "maneuver";
      this.emit();
      return { ok: true, finished: false, redLoss, kmtLoss };
    }

    resolveBattleManeuver(redDelta = 0, kmtDelta = 0, opts = {}) {
      const b = this.state && this.state.battle;
      if (!b || b.phase !== "maneuver") return { ok: false };
      const kmtU = this.getCombatant(b.kmtId);
      const effKmtDelta = kmtU && kmtU.isGarrison ? 0 : kmtDelta;
      const prevZones = {};
      const nextZones = {};
      for (const e of b.redEchelons) {
        if (e.cubes <= 0) continue;
        const oldZ = e.zone;
        prevZones[e.id] = oldZ;
        e.zone = Math.max(0, Math.min(2, e.zone + redDelta));
        nextZones[e.id] = e.zone;
        e.movedLastRound = e.zone !== oldZ;
        if (opts && opts.redCover) e.cover = 1;
      }
      for (const e of b.kmtEchelons) {
        if (e.cubes <= 0) continue;
        const oldZ = e.zone;
        prevZones[e.id] = oldZ;
        const d = String(e.ownerId).startsWith("GARR:") ? 0 : effKmtDelta;
        e.zone = Math.max(0, Math.min(2, e.zone + d));
        nextZones[e.id] = e.zone;
        e.movedLastRound = e.zone !== oldZ;
        if (opts && opts.kmtCover) e.cover = 1;
      }
      b.lastManeuverAnim = {
        seq: ++this.animSeq,
        round: b.round,
        prevZones,
        nextZones,
        redCover: Boolean(opts && opts.redCover),
        kmtCover: Boolean(opts && opts.kmtCover),
      };
      const zoneZh = ["遠區", "近區", "貼近區"];
      const rAlive = b.redEchelons.find((e) => e.cubes > 0);
      const kAlive = b.kmtEchelons.find((e) => e.cubes > 0);
      b.roundLog.push(
        `機動調位（慢速先動）：紅軍轉入<b>${rAlive ? zoneZh[rAlive.zone] : "—"}</b>${opts && opts.redCover ? "（施放掩護 −1）" : ""}、國軍轉入<b>${
          kAlive ? zoneZh[kAlive.zone] : "—"
        }</b>${opts && opts.kmtCover ? "（施放掩護 −1）" : ""}。`
      );
      b.phase = "breakaway";
      this.emit();
      return { ok: true };
    }

    resolveBattleBreakaway(sideAttempting = null, spendEvasion = false) {
      const st = this.state;
      const b = st && st.battle;
      if (!b || b.phase !== "breakaway") return { ok: false };

      if (sideAttempting) {
        const u = this.getCombatant(sideAttempting === "red" ? b.redId : b.kmtId);
        const opp = this.getCombatant(sideAttempting === "red" ? b.kmtId : b.redId);
        if (u && u.isGarrison) {
          // 機場警備團死守城防，不可脫離戰場！
          sideAttempting = null;
        } else {
        const myEchs = sideAttempting === "red" ? b.redEchelons : b.kmtEchelons;
        const enEchs = sideAttempting === "red" ? b.kmtEchelons : b.redEchelons;

        if (spendEvasion && u && u.evasive > 0) {
          u.evasive--;
          const farEchs = myEchs.filter((e) => e.cubes > 0 && e.zone === 0);
          const allAlive = myEchs.filter((e) => e.cubes > 0);
          if (allAlive.length <= 1 || farEchs.length === allAlive.length) {
            b.roundLog.push(`💨 <b>${u.name}</b> 消耗 1 枚迴避標記全隊安全撤出戰場！`);
            this.finishBattle(`${u.name}消耗迴避脫離戰場`);
            return { ok: true, disengaged: true };
          } else if (farEchs.length > 0) {
            // Partial retreat of 1 Far-Zone echelon!
            const withdrew = farEchs[0];
            withdrew.cubes = 0;
            b.roundLog.push(`💨 <b>${u.name}</b> 消耗 1 枚迴避標記，掩護遠區【${withdrew.name}】率先安全撤出，其餘梯隊續戰！`);
          } else {
            b.roundLog.push(`💨 <b>${u.name}</b> 消耗 1 枚迴避標記脫離戰場！`);
            this.finishBattle(`${u.name}消耗迴避脫離戰場`);
            return { ok: true, disengaged: true };
          }
        } else {
          const roll = this.roll2d6();
          const allFarMod = myEchs.filter((e) => e.cubes > 0).every((e) => e.zone === 0) ? 2 : 0;
          const enemyClosePen = enEchs.some((e) => e.cubes > 0 && e.zone >= 1) ? -1 : 0;
          const spdMod = this.getUnitMP(u) < this.getUnitMP(opp) ? -1 : 0;
          const dongMod = u && u.leaders && u.leaders.includes("董振堂") ? 2 : 0;
          const critPen = -((b.criticalBreakPen && b.criticalBreakPen[sideAttempting]) || 0);
          const tot = roll.sum + allFarMod + enemyClosePen + spdMod + dongMod + critPen;
          if (tot >= 9) {
            b.roundLog.push(
              `💨 <b>${u.name}</b> 擲脫離骰 <b>${roll.sum}</b>（遠區 ${allFarMod >= 0 ? "+" : ""}${allFarMod}、敵壓迫 ${enemyClosePen}、速度 ${spdMod}${
                dongMod ? "、董振堂 +2" : ""
              }${critPen ? `、致命重創 ${critPen}` : ""} ＝ <b>${tot} ≥ 9</b>）➔ 全員脫離成功！`
            );
            this.finishBattle(`${u.name}成功脫離戰場`);
            return { ok: true, disengaged: true };
          }
          b.roundLog.push(`⛔ <b>${u.name}</b> 嘗試脫離擲總和 <b>${tot} ＜ 9</b> 失敗，被迫續戰！`);
        }
        }
      }

      b.round++;
      // 5th Edition Rule #9: Round-2 Co-Located Ally Reinforcement!
      if (b.round === 2 && b.pendingReinforcements) {
        const spawnSideReinf = (sKey, arr, echs) => {
          for (const rid of arr || []) {
            const ru = this.getUnit(rid);
            if (!ru || ru.eliminated || ru.completed || ru.cubes <= 0) continue;
            let rem = ru.cubes;
            let idx = 1;
            while (rem > 0) {
              const take = Math.min(3, rem);
              echs.push({
                id: `${ru.id}-R${idx}`,
                ownerId: ru.id,
                side: ru.side,
                color: ru.color,
                name: `★援・${ru.name}第${idx}梯隊`,
                cubes: take,
                maxCubes: take,
                zone: 0,
                cover: 0,
                hasLeader: false,
                flankUsed: false,
                lastTargetId: null,
                movedLastRound: false,
                targetId: null,
              });
              rem -= take;
              idx++;
            }
            b.roundLog.push(`★ <b>【第 2 輪友軍馳援】</b>同格友軍 <b>${ru.name}</b>（${ru.cubes} 塊）火速投入遠區參戰！`);
          }
        };
        spawnSideReinf("red", b.pendingReinforcements.red, b.redEchelons);
        spawnSideReinf("kmt", b.pendingReinforcements.kmt, b.kmtEchelons);
        b.pendingReinforcements = { red: [], kmt: [] };
        this.assignBattleDefaultTargets(b.redEchelons, b.kmtEchelons);
        this.assignBattleDefaultTargets(b.kmtEchelons, b.redEchelons);
      }

      b.phase = "fire";
      this.emit();
      return { ok: true, disengaged: false };
    }

    finishBattle(reason) {
      const st = this.state;
      const b = st && st.battle;
      if (!b) return;
      const hexId = b.hexId;
      const redU = this.getCombatant(b.redId);
      const kmtU = this.getCombatant(b.kmtId);
      st.lastBattleSummary = {
        seq: ++this.animSeq,
        battleId: b.battleId,
        hexId,
        round: b.round,
        maxRounds: b.maxRounds,
        surprise: b.surprise,
        hasPillbox: b.hasPillbox,
        attackerSide: b.attackerSide,
        redId: b.redId,
        kmtId: b.kmtId,
        redName: redU.name,
        kmtName: kmtU.name,
        redColor: redU.color,
        kmtColor: kmtU.color,
        redCubes: redU.cubes,
        kmtCubes: kmtU.cubes,
        redMaxCubes: redU.maxCubes,
        kmtMaxCubes: kmtU.maxCubes,
        redLeaders: [...(redU.leaders || [])],
        kmtLeaders: [...(kmtU.leaders || [])],
        kmtIsGarrison: Boolean(kmtU.isGarrison),
        redTac: this.getTacticalVal(redU),
        kmtTac: this.getTacticalVal(kmtU),
        criticalBreakPen: { ...(b.criticalBreakPen || { red: 0, kmt: 0 }) },
        redEchelons: b.redEchelons.map((e) => ({ ...e })),
        kmtEchelons: b.kmtEchelons.map((e) => ({ ...e })),
        roundLog: [...b.roundLog],
        lastFireAnim: b.lastFireAnim || null,
        reason,
      };
      this.log(
        "野戰結束",
        b.attackerSide,
        `🏁 <b>${hexLabel(hexId)}</b> 野戰結束（${reason}）｜${redU.name}餘 ${redU.cubes} 塊、${kmtU.name}餘 ${kmtU.cubes} 塊。`
      );
      st.battle = null;

      if (!redU.isGarrison) this.checkColorFullRevealWipe(redU.color);
      if (!kmtU.isGarrison) this.checkColorFullRevealWipe(kmtU.color);
      if (AIRBASES.includes(hexId)) this.checkAirbaseControlAward(hexId);
      this.checkEndConditions();
      if (!st.ended) {
        this.promptInitiative("VforI", "圍殲野戰結束，雙方爭奪主動權");
      } else {
        this.emit();
      }
    }

    applyUnitDamage(u, dmg, reason, diePair = null) {
      if (!u || u.eliminated || dmg <= 0) return;
      const st = this.state;
      if (u.isGarrison) {
        const actualG = Math.min(u.cubes, dmg);
        u.cubes -= actualG;
        if (u.cubes <= 0) {
          u.cubes = 0;
          u.eliminated = true;
          this.log("機場守軍覆滅", "red", `💥 紅軍徹底擊潰 <b>${u.name}</b>（${reason}，城市警備守軍不計入戰損積分）！`);
        }
        return;
      }
      // Passive/Auto trigger: 董振堂【殿後鐵盾】減免本隊或同格紅軍友軍最多 2 顆兵力木塊戰損！
      let effectiveDmg = dmg;
      if (u.side === "red" && st) {
        const dongUnit = st.units.find(
          (o) => !o.eliminated && !o.completed && o.hex === u.hex && o.leaders && o.leaders.includes("董振堂")
        );
        const canShield =
          (dongUnit && (st.leaderUses["董振堂"] || 0) > 0) ||
          (st.leaderBuffs && st.leaderBuffs.shield2Ready && dongUnit);
        if (canShield) {
          if (st.leaderBuffs && st.leaderBuffs.shield2Ready) st.leaderBuffs.shield2Ready = false;
          else st.leaderUses["董振堂"]--;
          const blocked = Math.min(2, effectiveDmg);
          effectiveDmg -= blocked;
          this.log("將領特技", "red", `🛡 <b>董振堂【殿後鐵盾】</b>自動發動！為 <b>${u.name}</b> 擋下 <b>${blocked} 顆</b>紅木塊戰損！`);
          if (effectiveDmg <= 0) return;
        }
      }
      const oldBlankCap = this.getUnitBlankCap(u);
      const actual = Math.min(u.cubes, effectiveDmg);
      u.cubes -= actual;
      const oppSide = u.side === "red" ? "kmt" : "red";

      // 唯一基礎戰損得分項：每移除對方 1 顆木塊 ＋1 分！
      if (actual > 0) {
        this.addVP(oppSide, actual, `移除敵方【${u.name}】${actual} 塊木塊（${reason}）`);
      }

      if (u.cubes <= 0) {
        u.cubes = 0;
        u.eliminated = true;
        u.blankReserve = 0;
        this.state.counters = this.state.counters.filter((c) => !(c.isReal && c.realUnitId === u.id));
        this.log("全殲敵隊", oppSide, `💥 <b>【${u.name}】</b>最後一塊木塊遭移除，全隊覆滅（${reason}）！`);

        // 檢查最高統帥（毛澤東／蔣中正）所在縱隊全滅（無論戰死或逃走，對方直接獲勝！）
        const hasMao = u.leaders && u.leaders.some((ln) => SUPREME_COMMANDERS.red.includes(ln));
        const hasChiang = u.leaders && u.leaders.some((ln) => SUPREME_COMMANDERS.kmt.includes(ln));

        // 一骰兩用將領戰死判定（僅判定實際使用擲骰修正的那 1 位指揮將領，其餘逃走！）
        const chief = this.getActiveCommandLeader(u);
        if (chief) {
          const dp = diePair && diePair.red != null && diePair.blue != null ? diePair : this.roll2d6();
          const attackerWonDie = oppSide === "red" ? dp.red > dp.blue : dp.blue > dp.red;
          const dieHtml = renderDiceStripHtml([
            { color: "red", value: dp.red },
            { color: "blue", value: dp.blue },
          ]);
          const others = (u.leaders || []).filter((ln) => ln !== chief);
          const othersNote = others.length ? `（同隊 ${others.join("、")} 趁亂逃脫）` : "";
          if (attackerWonDie) {
            st.deadLeaders.add(chief);
            st.leaderUses[chief] = 0;
            this.addVP(oppSide, 2, `擊斃敵將【${chief}】`);
            this.log(
              "將領戰死",
              oppSide,
              `☠ <b>【將領戰死判定】</b>紅骰 ${dp.red} 對 藍骰 ${dp.blue}（${oppSide === "red" ? "紅骰較大" : "藍骰較大"}）➔ <b>${chief}</b> 陣亡沙場，${
                oppSide === "red" ? "紅方" : "藍方"
              }額外 <b>＋2 分</b>！${othersNote}`,
              dieHtml
            );
          } else {
            this.log(
              "將領逃生",
              u.side,
              `🏃 <b>【將領戰死判定】</b>紅骰 ${dp.red} 對 藍骰 ${dp.blue}（攻方骰未勝出）➔ <b>${chief}</b> 幸運突圍逃走（對手不加分）！${othersNote}`,
              dieHtml
            );
          }
        }

        if (hasMao) {
          st.commanderFallen.red = true;
          this.log("統帥覆沒", "kmt", `👑 <b>紅軍軍委縱隊全滅（毛澤東陣亡或逃離戰場）！藍方直接獲勝！</b>`);
        }
        if (hasChiang) {
          st.commanderFallen.kmt = true;
          this.log("統帥覆沒", "red", `👑 <b>委員長行營縱隊全滅（蔣中正陣亡或逃離戰場）！紅方直接獲勝！</b>`);
        }

        this.trimExcessBlanksForColor(u.color);
        this.checkColorFullRevealWipe(u.color, true);
        this.checkFullRevealVictoryMilestone(oppSide);
      } else {
        const newBlankCap = this.getUnitBlankCap(u);
        if (newBlankCap > oldBlankCap) {
          u.blankReserve = Math.min(newBlankCap, (u.blankReserve || 0) + (newBlankCap - oldBlankCap));
        }
        this.trimExcessBlanksForColor(u.color);
      }

      // Historical Event: 吳奇偉烏江浮橋動搖砍橋檢定（只移除木塊並依新規計分）
      if (
        st &&
        st.scenarioNum !== 0 &&
        !st.wujiangBridgeCutDone &&
        u.side === "kmt" &&
        u.leaders &&
        u.leaders.includes("吳奇偉") &&
        ["1709", "1808", "1609"].includes(u.hex) &&
        actual >= 1 &&
        !u.eliminated
      ) {
        const cutDie = this.d6();
        if (cutDie >= 4) {
          st.wujiangBridgeCutDone = true;
          const extraLoss = Math.min(u.cubes, 1);
          this.log(
            "砍斷浮橋",
            "red",
            `💥 <b>史實名場面觸發（單骰 ${cutDie} ≥ 4）！</b>吳奇偉驚慌下令<b>提前砍斷烏江浮橋</b>！北岸半渡部隊再損 ${extraLoss} 顆藍木塊，烏江渡斷絕！`,
            renderDiceStripHtml([{ color: "blue", value: cutDie }])
          );
          const ek = edgeKey("1708", "1709");
          st.markers.burnedFerries.add(ek);
          if (extraLoss > 0) this.applyUnitDamage(u, extraLoss, "吳奇偉砍斷烏江浮橋潰損", diePair);
        }
      }
    }

    // ==================== ACTION 8: 亮牌宣告（達成劇本專屬地圖勝利條件） ====================

    getScenarioTargetHexes(side) {
      const st = this.state;
      const v = st && st.scenario && st.scenario.structured && st.scenario.structured.victory;
      if (!v) return [];
      const hexSet = new Set();
      const collect = (rules) => {
        for (const r of rules || []) {
          if (r.type === "allOf") collect(r.clauses);
          else if (Array.isArray(r.hexes)) for (const h of r.hexes) hexSet.add(h);
        }
      };
      collect(v[side]);
      return [...hexSet];
    }

    getLegalObjectiveActions(side) {
      const st = this.state;
      if (!st) return [];
      const v = st.scenario && st.scenario.structured && st.scenario.structured.victory;
      if (!v) return [];
      const sideRules = v[side] || [];
      const oppSide = side === "red" ? "kmt" : "red";
      const myUnits = st.units.filter((u) => u.side === side && !u.eliminated && !u.completed);
      const enemyRealHexes = new Set(
        st.units.filter((e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed).map((e) => e.hex)
      );
      const out = [];
      const seen = new Set();

      const scan = (rules) => {
        for (const r of rules || []) {
          if (r.type === "allOf") {
            scan(r.clauses);
            continue;
          }
          if (r.type === "unitReach") {
            const u = myUnits.find((x) => x.id === r.unitId);
            if (!u || !(r.hexes || []).includes(u.hex)) continue;
            if (r.requireZhaxi && !st.zhaxiDone) continue;
            if (enemyRealHexes.has(u.hex)) continue;
            const key = `${u.id}|reach|${u.hex}`;
            if (!seen.has(key)) {
              seen.add(key);
              out.push({
                type: "reach",
                unitId: u.id,
                hex: u.hex,
                label: `於 ${hexLabel(u.hex)} 亮牌宣告【${u.name} 達成戰略抵達目標】`,
              });
            }
          } else if (r.type === "hexCubes") {
            for (const u of myUnits) {
              if (u.revealed) continue;
              if (!(r.hexes || []).includes(u.hex)) continue;
              if (enemyRealHexes.has(u.hex)) continue;
              const key = `${u.id}|stage|${u.hex}`;
              if (!seen.has(key)) {
                seen.add(key);
                out.push({
                  type: "stage",
                  unitId: u.id,
                  hex: u.hex,
                  label: `於 ${hexLabel(u.hex)} 亮牌集結兵力（目標 ${r.minCubes} 塊）`,
                });
              }
            }
          } else if (r.type === "multiHexControl") {
            for (const u of myUnits) {
              if (u.revealed) continue;
              if (!(r.hexes || []).includes(u.hex)) continue;
              if (enemyRealHexes.has(u.hex)) continue;
              const key = `${u.id}|control|${u.hex}`;
              if (!seen.has(key)) {
                seen.add(key);
                out.push({
                  type: "control",
                  unitId: u.id,
                  hex: u.hex,
                  label: `於 ${hexLabel(u.hex)} 亮牌控制劇本要點`,
                });
              }
            }
          }
        }
      };
      scan(sideRules);
      return out;
    }

    actionDeclareObjective(unitId, objType) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "目前無法執行亮牌宣告。" };
      }
      const side = st.initiative;
      const legal = this.getLegalObjectiveActions(side).find((x) => x.unitId === unitId && x.type === objType);
      if (!legal) return { ok: false, msg: "該縱隊目前不符合此項劇本亮牌勝利條件。" };

      const u = this.getUnit(unitId);
      // 核心鐵律：為滿足勝利條件必須暴露真身（主動亮牌不送敵方破霧勝利！）
      this.revealRealUnit(u.id, "為達成劇本勝利條件主動亮牌：", false);
      this.recordActionStat("objective");
      this.pushActionAnim({
        kind: "declare_objective",
        side,
        fromHex: u.hex,
        toHex: u.hex,
        badgeText: `🚩 亮牌宣告：${legal.label}`,
      });
      this.log("亮牌宣告", side, `🚩 <b>${u.name}</b> 於 <b>${hexLabel(u.hex)}</b> 主動亮牌宣告執行【${legal.label}】！`);
      this.checkEndConditions();
      if (!st.ended) {
        this.promptInitiative("SI", "亮牌宣告勝利目標後，對手可發動奪權");
      } else {
        this.emit();
      }
      return { ok: true };
    }

    // ==================== INITIATIVE SYSTEM (SI / VforI / HANDOVER) ====================

    handoverInitiative(reason = "主動權移交") {
      const st = this.state;
      if (!st || st.ended) return;
      const next = st.initiative === "red" ? "kmt" : "red";
      st.initiative = next;
      st.failureCount = 0;
      st.pendingInitiative = null;
      if (st.mode === "hotseat") {
        st.hotseatViewer = next;
        st.hotseatCurtain = true;
      }
      this.log("主動權移交", next, `🔄 ${reason} ➔ 現由 <b>${next === "red" ? "紅方" : "藍方"}</b> 掌握【主動權】（失敗計數歸零）。`);
      this.pushInitAnim("handover", next, `🔄 主動權移交 ➔ ${next === "red" ? "紅方" : "藍方"}`);
      this.onInitiativeFlippedWeatherAndErju();
      this.checkEndConditions();
      this.emit();
    }

    promptInitiative(kind, reason, extra = null) {
      const st = this.state;
      if (!st || st.ended) return;
      const activeSide = st.initiative;
      const inactiveSide = activeSide === "red" ? "kmt" : "red";
      if (kind === "SI") st.stats.siTriggered++;
      else if (kind === "VforI") st.stats.vforiTriggered++;

      st.pendingInitiative = {
        kind, // "SI" | "VforI"
        activeSide,
        deciderSide: kind === "SI" ? inactiveSide : activeSide,
        reason,
        extra: extra || null,
      };
      this.emit();
    }

    resolveSI(attemptRoll = true, evasionUnitId = null, opts = {}) {
      const st = this.state;
      const p = st && st.pendingInitiative;
      if (!p || p.kind !== "SI") return { ok: false };

      const inactiveSide = p.deciderSide;
      const activeSide = p.activeSide;
      const extra = p.extra;
      st.pendingInitiative = null;

      // Special Leader Skill: 林彪【神速先鋒】自動奪權成功並獲 1 枚迴避標記！
      if (opts && opts.useLinBiao && inactiveSide === "red" && this.canUseLeaderSkill("red", "林彪")) {
        st.leaderUses["林彪"]--;
        const linU = this.findLeaderUnit("red", "林彪");
        if (linU) linU.evasive++;
        st.stats.siSucceeded++;
        st.initiative = "red";
        st.failureCount = 0;
        if (st.mode === "hotseat") {
          st.hotseatViewer = "red";
          st.hotseatCurtain = true;
        }
        this.log(
          "將領特技",
          "red",
          `⚡ <b>林彪【神速先鋒】</b>發動！<b>奪取主動權自動成功</b>並獲 <b>＋1 迴避標記</b>（失敗計數歸零）！`
        );
        this.pushInitAnim("si_win", "red", "★ 林彪【神速先鋒】自動奪權成功！");
        this.pushActionAnim({
          kind: "leader_skill",
          side: "red",
          leaderName: "林彪",
          skillName: "神速先鋒",
          leaderImg: (LEADERS["林彪"] && LEADERS["林彪"].img) || null,
          skillType: "lin_biao",
          toHex: linU ? linU.hex : null,
          hexPublic: Boolean(linU && linU.revealed),
          badgeText: "★ 林彪【神速先鋒】自動奪權！",
        });
        this.onInitiativeFlippedWeatherAndErju();
        this.emit();
        return { ok: true, stolen: true, usedLinBiao: true };
      }

      if (!attemptRoll) {
        // Decline SI -> gain +1 evasion token on chosen friendly unit, active keeps Initiative!
        const evU =
          this.getUnit(evasionUnitId) ||
          st.units.find((u) => u.side === inactiveSide && !u.eliminated && !u.completed) ||
          null;
        if (evU) evU.evasive++;
        this.log(
          "放棄奪權",
          inactiveSide,
          `🛡 ${inactiveSide === "red" ? "紅方" : "藍方"}放棄奪權，改領 <b>＋1 迴避標記</b>${evU ? `（配發 ${evU.name}）` : ""}，${
            activeSide === "red" ? "紅方" : "藍方"
          }保留主動權！`
        );
        this.pushInitAnim("si_decline", activeSide, `🛡 放棄奪權領迴避・${activeSide === "red" ? "紅方" : "藍方"}續握主動權`);
        if (extra && extra.breakoutUnitId) this.completeBreakout(extra.breakoutUnitId);
        this.emit();
        return { ok: true, stolen: false, declined: true };
      }

      const roll = this.roll2d6();
      this.checkDynamicWeatherFromPair(roll.red, roll.blue);
      let dieSkillNote = "";
      let evadeMod = 0;
      if (opts && opts.spendEvasive) {
        const evHolder = st.units.find((u) => u.side === inactiveSide && !u.eliminated && !u.completed && u.evasive > 0);
        if (evHolder) {
          evHolder.evasive--;
          const inFog = HEXES[evHolder.hex] && HEXES[evHolder.hex].fog;
          evadeMod = inFog ? 2 : 1;
          dieSkillNote += `［消耗迴避 ＋${evadeMod}］`;
        }
      }
      if (opts && opts.useDieTo6 && inactiveSide === "red" && this.canUseLeaderSkill("red", "朱德")) {
        st.leaderUses["朱德"]--;
        if (roll.red <= roll.blue) roll.red = 6;
        else roll.blue = 6;
        roll.sum = roll.red + roll.blue;
        dieSkillNote += "［朱德改一骰為 6］";
      } else if (opts && opts.useDieTo6 && inactiveSide === "kmt" && this.canUseLeaderSkill("kmt", "吳奇偉")) {
        st.leaderUses["吳奇偉"]--;
        if (roll.red <= roll.blue) roll.red = 6;
        else roll.blue = 6;
        roll.sum = roll.red + roll.blue;
        dieSkillNote += "［吳奇偉改一骰為 6］";
      } else if (st.leaderBuffs && st.leaderBuffs.dieTo6 && st.leaderBuffs.dieTo6[inactiveSide]) {
        st.leaderBuffs.dieTo6[inactiveSide] = false;
        if (roll.red <= roll.blue) roll.red = 6;
        else roll.blue = 6;
        roll.sum = roll.red + roll.blue;
        dieSkillNote += `［${inactiveSide === "red" ? "朱德" : "吳奇偉"}改一骰為 6］`;
      }
      const total = roll.sum + st.failureCount + evadeMod;
      const diceHtml = renderDiceStripHtml([
        { color: "red", value: roll.red },
        { color: "blue", value: roll.blue },
      ]);

      if (total >= 9) {
        st.stats.siSucceeded++;
        st.initiative = inactiveSide;
        st.failureCount = 0;
        if (st.mode === "hotseat") {
          st.hotseatViewer = inactiveSide;
          st.hotseatCurtain = true;
        }
        this.log(
          "奪權成功",
          inactiveSide,
          `⚡ ${inactiveSide === "red" ? "紅方" : "藍方"}發動【奪權】${dieSkillNote}擲 <b>${roll.sum}</b> ＋ 失敗計數 <b>${total - roll.sum - evadeMod}</b>${
            evadeMod ? ` ＋ 迴避 ${evadeMod}` : ""
          } ＝ <b>${total} ≥ 9</b> ➔ <b>奪權成功！</b>${
            extra && extra.breakoutUnitId ? "當場阻截紅軍突圍成功（獲 ＋2 勝利分）！" : ""
          }`,
          diceHtml
        );
        this.pushInitAnim("si_win", inactiveSide, `⚡ ${inactiveSide === "red" ? "紅方" : "藍方"}奪權成功（${total}）！`);
        this.onInitiativeFlippedWeatherAndErju();
        this.emit();
        return { ok: true, stolen: true, roll, total };
      }

      st.failureCount++;
      this.log(
        "奪權失敗",
        inactiveSide,
        `🎲 ${inactiveSide === "red" ? "紅方" : "藍方"}發動【奪權】${dieSkillNote}擲 <b>${roll.sum}</b> ＋ 失敗計數 <b>${total - roll.sum - evadeMod}</b>${
          evadeMod ? ` ＋ 迴避 ${evadeMod}` : ""
        } ＝ <b>${total} ＜ 9</b> ➔ 奪權未成（失敗計數升至 ${st.failureCount}），${
          activeSide === "red" ? "紅方" : "藍方"
        }保留主動權！`,
        diceHtml
      );
      this.pushInitAnim("si_fail", activeSide, `🎲 奪權未成（${total}）・${activeSide === "red" ? "紅方" : "藍方"}續握主動權`);
      this.emit();
      return { ok: true, stolen: false, roll, total };
    }

    completeBreakout(unitId) {
      const st = this.state;
      const u = this.getUnit(unitId);
      if (!u || u.eliminated || u.completed) return;
      u.completed = true;
      st.counters = st.counters.filter((c) => !(c.isReal && c.realUnitId === u.id));
      this.trimExcessBlanksForColor(u.color);
      this.checkColorFullRevealWipe(u.color, false);
      this.checkEndConditions();
    }

    resolveVforI(opts = {}) {
      const st = this.state;
      const p = st && st.pendingInitiative;
      if (!p || p.kind !== "VforI") return { ok: false };

      const activeSide = p.activeSide;
      const inactiveSide = activeSide === "red" ? "kmt" : "red";
      st.pendingInitiative = null;

      let rDie = this.d6();
      let bDie = this.d6();
      let vNote = "";
      if (st.leaderBuffs && st.leaderBuffs.dieTo6) {
        if (st.leaderBuffs.dieTo6.red) {
          st.leaderBuffs.dieTo6.red = false;
          rDie = 6;
          vNote += "［朱德改紅骰為6］";
        }
        if (st.leaderBuffs.dieTo6.kmt) {
          st.leaderBuffs.dieTo6.kmt = false;
          bDie = 6;
          vNote += "［吳奇偉改藍骰為6］";
        }
      }
      let evadeMod = 0;
      if (opts && opts.spendEvasive) {
        const evHolder = st.units.find((u) => u.side === inactiveSide && !u.eliminated && !u.completed && u.evasive > 0);
        if (evHolder) {
          evHolder.evasive--;
          evadeMod = HEXES[evHolder.hex] && HEXES[evHolder.hex].fog ? 2 : 1;
          vNote += `［非主動方消耗迴避＋${evadeMod}］`;
        }
      }
      const actVal = activeSide === "red" ? rDie : bDie;
      const inactVal = (inactiveSide === "red" ? rDie : bDie) + st.failureCount + evadeMod;
      const diceHtml = renderDiceStripHtml(
        [
          { color: "red", value: rDie, prefix: "紅" },
          { color: "blue", value: bDie, prefix: "藍" },
        ],
        "versus"
      );

      if (inactVal > actVal) {
        st.initiative = inactiveSide;
        st.failureCount = 0;
        if (st.mode === "hotseat") {
          st.hotseatViewer = inactiveSide;
          st.hotseatCurtain = true;
        }
        this.log(
          "爭權易主",
          inactiveSide,
          `⚔ 【爭奪主動權】${vNote}紅骰 <b>${rDie}</b> 對 藍骰 <b>${bDie}</b>（非主動方含加值＝<b>${inactVal}</b> ＞ <b>${actVal}</b>）➔ <b>${inactiveSide === "red" ? "紅方" : "藍方"}搶得主動權！</b>`,
          diceHtml
        );
        this.pushInitAnim("vfori_switch", inactiveSide, `⚔ 爭權易主 ➔ ${inactiveSide === "red" ? "紅方" : "藍方"}搶得主動權！`);
        this.onInitiativeFlippedWeatherAndErju();
        this.emit();
        return { ok: true, switched: true, rDie, bDie };
      }

      st.failureCount++;
      this.log(
        "爭權保權",
        activeSide,
        `⚔ 【爭奪主動權】${vNote}紅骰 <b>${rDie}</b> 對 藍骰 <b>${bDie}</b>（平手原方優先，失敗計數升至 ${st.failureCount}）➔ <b>${activeSide === "red" ? "紅方" : "藍方"}穩保主動權！</b>`,
        diceHtml
      );
      this.pushInitAnim("vfori_keep", activeSide, `⚔ 爭權獲勝・${activeSide === "red" ? "紅方" : "藍方"}穩保主動權！`);
      this.emit();
      return { ok: true, switched: false, rDie, bDie };
    }

    // ==================== LEADER SPECIAL ABILITIES (22 HISTORICAL COMMANDERS) ====================

    findLeaderUnit(side, leaderName) {
      if (!this.state) return null;
      return (
        this.state.units.find(
          (u) => u.side === side && !u.eliminated && !u.completed && u.leaders && u.leaders.includes(leaderName)
        ) || null
      );
    }

    canUseLeaderSkill(side, leaderName) {
      const st = this.state;
      if (!st || st.ended) return false;
      if (st.deadLeaders && st.deadLeaders.has(leaderName)) return false;
      const ld = LEADERS[leaderName];
      if (!ld || ld.side !== side) return false;
      if ((st.leaderUses[leaderName] || 0) <= 0) return false;
      if (st.hqLeaders && st.hqLeaders[side] && st.hqLeaders[side].includes(leaderName)) return true;
      return Boolean(this.findLeaderUnit(side, leaderName));
    }

    getAvailableLeaderSkills(side) {
      const st = this.state;
      if (!st) return [];
      const seen = new Set();
      const list = [];
      for (const ln of (st.hqLeaders && st.hqLeaders[side]) || []) {
        if (seen.has(ln) || !LEADERS[ln]) continue;
        seen.add(ln);
        list.push({
          leaderName: ln,
          leader: LEADERS[ln],
          unit: this.findLeaderUnit(side, ln),
          isHQ: true,
          uses: st.leaderUses[ln] || 0,
        });
      }
      for (const u of st.units) {
        if (u.side !== side || u.eliminated || u.completed) continue;
        for (const ln of u.leaders || []) {
          if (seen.has(ln) || !LEADERS[ln]) continue;
          seen.add(ln);
          list.push({
            leaderName: ln,
            leader: LEADERS[ln],
            unit: u,
            isHQ: false,
            uses: st.leaderUses[ln] || 0,
          });
        }
      }
      return list;
    }

    actionUseLeaderSkill(leaderName, opts = {}) {
      const st = this.state;
      if (!st || st.ended || st.battle || st.pendingInitiative || st.moveDraft) {
        return { ok: false, msg: "請於己方正常行動階段發動將領特技（奪權特技請於奪權視窗直接點選）。" };
      }
      const side = st.initiative;
      const oppSide = side === "red" ? "kmt" : "red";
      const ld = LEADERS[leaderName];
      if (!ld || !this.canUseLeaderSkill(side, leaderName)) {
        return { ok: false, msg: `目前無法發動【${leaderName}】特技（次數已用罄或非本方存活將領）。` };
      }
      const u = this.findLeaderUnit(side, leaderName);
      const t = ld.skillType;
      const emitSkillAnim = (toHex, hexPublic, extra = {}) => {
        this.pushActionAnim({
          kind: "leader_skill",
          side,
          leaderName,
          skillName: ld.skillName,
          leaderImg: ld.img || null,
          skillType: t,
          fromHex: toHex || null,
          toHex: toHex || null,
          hexPublic: Boolean(hexPublic),
          badgeText: `★ ${leaderName}【${ld.skillName}】！`,
          ...extra,
        });
      };

      if (t === "mao_scheme") {
        st.leaderUses[leaderName]--;
        st.leaderBuffs.reconPlus2.red = true;
        st.leaderBuffs.enemyReconMinus2.red = true;
        let hideNote = "";
        const wasRev = Boolean(u && u.revealed);
        if (u && u.revealed) {
          this.actionHideAndFog(u.id);
          hideNote = "，並將軍委縱隊原地免費蓋回問號補霧";
        }
        this.recordActionStat("leader_skill");
        emitSkillAnim(u ? u.hex : null, wasRev);
        this.log(
          "將領特技",
          side,
          `★ <b>毛澤東【四渡奇謀】</b>發動！紅方下一次偵查 ＋2、敵軍下一次對紅軍偵查強制 −2${hideNote}，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "all_hide") {
        const exposed = st.units.filter((x) => x.side === side && x.revealed && !x.eliminated && !x.completed);
        const withReserve = st.units.filter((x) => x.side === side && !x.revealed && !x.eliminated && !x.completed && (x.blankReserve || 0) > 0);
        if (exposed.length === 0 && withReserve.length === 0) {
          return { ok: false, msg: "目前全軍皆已隱匿且各隊空白儲備皆已佈放完畢，無須發動全軍統籌／督整。" };
        }
        st.leaderUses[leaderName]--;
        let flipped = 0;
        let added = 0;
        for (const eu of exposed) {
          eu.revealed = false;
          st.counters.push(this.makeCounter(eu.side, eu.color, eu.hex, true, eu.id));
          flipped++;
          const give = Math.min(eu.blankReserve || 0, this.getUnitBlankCap(eu));
          for (let i = 0; i < give; i++) {
            st.counters.push(this.makeCounter(eu.side, eu.color, eu.hex, false, null));
            added++;
          }
          eu.blankReserve = Math.max(0, (eu.blankReserve || 0) - give);
        }
        for (const hu of withReserve) {
          const give = Math.min(hu.blankReserve || 0, this.getUnitBlankCap(hu));
          for (let i = 0; i < give; i++) {
            st.counters.push(this.makeCounter(hu.side, hu.color, hu.hex, false, null));
            added++;
          }
          hu.blankReserve = Math.max(0, (hu.blankReserve || 0) - give);
        }
        this.shuffleArray(st.counters);
        this.recordActionStat("leader_skill");
        const firstH = (exposed[0] || withReserve[0] || {}).hex || null;
        emitSkillAnim(firstH, true);
        this.log(
          "將領特技",
          side,
          `★ <b>${leaderName}【${ld.skillName}】</b>發動！全軍共 <b>${flipped}</b> 支暴露縱隊一齊蓋回問號面，並各自投入本隊儲備共 <b>${added}</b> 枚空白迷霧，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "die_to_6") {
        st.leaderUses[leaderName]--;
        st.leaderBuffs.dieTo6[side] = true;
        this.recordActionStat("leader_skill");
        emitSkillAnim(u ? u.hex : null, Boolean(u && u.revealed));
        this.log(
          "將領特技",
          side,
          `★ <b>${leaderName}【${ld.skillName}】</b>發動！下一次偵查掃雷、奪權、爭權或山地野戰開火其中 1 顆骰子直接改為 <b>6 點</b>，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "lin_biao" || t === "boost_mp2") {
        if (!u) return { ok: false, msg: `場上無存活之【${leaderName}】縱隊可加速。` };
        st.leaderUses[leaderName]--;
        st.leaderBuffs.mpBoostUnitId = u.id;
        if (t === "lin_biao") st.leaderBuffs.linRiverAuto6 = true;
        this.recordActionStat("leader_skill");
        emitSkillAnim(u.hex, Boolean(u.revealed));
        this.log(
          "將領特技",
          side,
          `★ <b>${leaderName}【${ld.skillName}】</b>發動！<b>${u.name}</b>本輪行軍移動力額外 <b>＋2 點</b>${
            t === "lin_biao" ? "（赤水無橋涉水免擲骰直取 6 點）" : ""
          }，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "attack_plus2") {
        st.leaderUses[leaderName]--;
        st.leaderBuffs.reconPlus2[side] = true;
        st.leaderBuffs.attackPlus2[side] = true;
        this.recordActionStat("leader_skill");
        emitSkillAnim(u ? u.hex : null, Boolean(u && u.revealed));
        this.log(
          "將領特技",
          side,
          `★ <b>${leaderName}【${ld.skillName}】</b>發動！本方下一次偵查掃雷或山地野戰主力梯隊開火獲得額外 <b>＋2</b> 加值，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "shield_2") {
        st.leaderUses[leaderName]--;
        st.leaderBuffs.shield2Ready = true;
        this.recordActionStat("leader_skill");
        emitSkillAnim(u ? u.hex : null, Boolean(u && u.revealed));
        this.log(
          "將領特技",
          side,
          `★ <b>董振堂【殿後鐵盾】</b>預備就緒！下一次本隊或同格紅軍友軍承受戰損時自動擋下最多 <b>2 顆</b>木塊損失，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "decoy_lure") {
        if (!u) return { ok: false, msg: "場上無存活之羅炳輝縱隊。" };
        st.leaderUses[leaderName]--;
        // Spawn 1 extra decoy counter on u.hex (temporarily exceeding quota by 1!) + intel-tag nearest enemy hex within 3 hexes
        st.counters.push(this.makeCounter(u.side, u.color, u.hex, false, null));
        this.shuffleArray(st.counters);
        let bestHex = null;
        let bestD = 99;
        for (const ec of st.counters) {
          if (ec.side !== oppSide) continue;
          const d = hexDistance(u.hex, ec.hex);
          if (d <= 3 && d < bestD) {
            bestD = d;
            bestHex = ec.hex;
          }
        }
        let tagged = 0;
        if (bestHex) {
          for (const ec of st.counters) {
            if (ec.side === oppSide && ec.hex === bestHex) {
              ec.intel = true;
              tagged++;
            }
          }
        }
        this.recordActionStat("leader_skill");
        emitSkillAnim(bestHex || u.hex, Boolean(bestHex || u.revealed), { subEffect: bestHex ? "search" : "fog" });
        this.log(
          "將領特技",
          side,
          `★ <b>羅炳輝【烏江空城計】</b>發動！暗中多撒出 <b>1 枚額外疑兵問號</b>誘敵${
            bestHex ? `，同時鎖定 <b>${hexLabel(bestHex)}</b> 內 ${tagged} 枚敵問號掛上「情報」標記` : ""
          }，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "auto_boats") {
        if (!u) return { ok: false, msg: "場上無存活之陳賡縱隊。" };
        const h = HEXES[u.hex];
        let targetEk = opts.edgeKey || null;
        if (!targetEk && h) {
          for (const nb of h.nb || []) {
            const ek = edgeKey(u.hex, nb);
            if (FERRIES[ek] && FERRIES[ek].breakout && !st.markers.boats.has(ek) && !st.markers.burnedFerries.has(ek)) {
              targetEk = ek;
              break;
            }
          }
        }
        if (!targetEk || !FERRIES[targetEk]) {
          return { ok: false, msg: "陳賡所在格旁目前沒有待奪取之★封江渡口！" };
        }
        if (st.markers.burnedFerries.has(targetEk)) {
          return { ok: false, msg: "此處渡口已遭破壞斷絕，請先執行【工兵搶修斷橋／復渡】通車（陳賡指揮僅須 6 以上）！" };
        }
        st.leaderUses[leaderName]--;
        this.revealRealUnit(u.id, "發動【陳賡・奇襲奪船】主動亮牌：", false);
        st.markers.boats.add(targetEk);
        for (const ph of FERRIES[targetEk].pair || []) st.markers.militia.delete(ph);
        this.recordActionStat("leader_skill");
        emitSkillAnim(u.hex, true, { edgeKey: targetEk, subEffect: "boats" });
        this.log(
          "將領特技",
          side,
          `★ <b>陳賡【奇襲奪船】</b>成功！於 <b>★${FERRIES[targetEk].name}</b> 閃電奪船並肅清江岸民團，開放紅軍跨江通道且<b>免觸發對手奪權、保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "reveal_intel" || t === "xue_net") {
        const oppQs = st.counters.filter((c) => c.side === oppSide);
        if (oppQs.length === 0) return { ok: false, msg: "地圖上目前沒有未翻開的敵方問號可破密鎖定。" };
        let targetHex = opts.targetHex;
        if (!targetHex || !oppQs.some((c) => c.hex === targetHex)) {
          // Pick hex with most unflagged enemy counters
          const byHex = new Map();
          for (const c of oppQs) byHex.set(c.hex, (byHex.get(c.hex) || 0) + (c.intel ? 0.5 : 2));
          targetHex = [...byHex.entries()].sort((a, b) => b[1] - a[1])[0][0];
        }
        st.leaderUses[leaderName]--;
        let tagged = 0;
        for (const c of oppQs) {
          if (c.hex === targetHex) {
            c.intel = true;
            tagged++;
          }
        }
        if (t === "xue_net") st.leaderBuffs.reconPlus2[side] = true;
        this.recordActionStat("leader_skill");
        emitSkillAnim(targetHex, true, { subEffect: "search" });
        this.log(
          "將領特技",
          side,
          `★ <b>${leaderName}【${ld.skillName}】</b>發動！鎖定 <b>${hexLabel(targetHex)}</b> 格內全部 <b>${tagged} 枚</b>敵方問號掛上「<b>情報</b>」標記${
            t === "xue_net" ? "，且藍方下一次偵查掃雷／空軍偵照額外 ＋2" : ""
          }，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "free_ambush") {
        if (!u) return { ok: false, msg: "場上無存活之徐策游擊隊。" };
        const sameHexEnemyReal = st.units.find(
          (e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === u.hex
        );
        const sameHexEnemyQ = st.counters.find((c) => c.side === oppSide && c.hex === u.hex);
        if (!sameHexEnemyReal && !sameHexEnemyQ) {
          return { ok: false, msg: "徐策所在格目前沒有同格敵方單位或問號可發動竹海伏擊！" };
        }
        st.leaderUses[leaderName]--;
        this.recordActionStat("leader_skill");
        if (sameHexEnemyReal) {
          const ambDie = this.roll2d6();
          this.applyUnitDamage(sameHexEnemyReal, 1, "徐策竹海伏擊", ambDie);
          emitSkillAnim(u.hex, true, { subEffect: "ambush", badgeText: `★ 徐策【竹海伏擊】直損 1 塊！` });
          this.log(
            "將領特技",
            side,
            `★ <b>徐策【竹海伏擊】</b>突襲 <b>${hexLabel(u.hex)}</b> 敵方暴露真身 <b>${sameHexEnemyReal.name}</b>，直損 <b>1 塊</b>木塊且敵軍無法反擊，<b>保留主動權</b>！`
          );
          this.checkEndConditions();
          this.emit();
          return { ok: true };
        }
        // Ambush hidden enemy counter with immediate +2 Table 3 infiltrate recon!
        st.leaderBuffs.reconPlus2[side] = true;
        this.log("將領特技", side, `★ <b>徐策【竹海伏擊】</b>自暗處發起 ＋2 滲透破霧突襲！`);
        return this.executeRecon(sameHexEnemyQ.id, "infiltrate");
      }

      if (t === "sabotage_river") {
        if (!u) return { ok: false, msg: "場上無存活之黔北游擊支隊。" };
        st.leaderUses[leaderName]--;
        st.leaderBuffs.enemyMovePenalty[oppSide] = 1;
        let tagged = 0;
        for (const c of st.counters) {
          if (c.side === oppSide && hexDistance(u.hex, c.hex) <= 2) {
            c.intel = true;
            tagged++;
          }
        }
        this.recordActionStat("leader_skill");
        emitSkillAnim(u.hex, Boolean(u.revealed), { subEffect: "burn" });
        this.log(
          "將領特技",
          side,
          `★ <b>黔北支隊【拆橋擾敵】</b>發動！砍斷渡索令藍方下一次行軍移動力強制 <b>−1 點</b>${
            tagged > 0 ? `，並為周邊 2 格內 ${tagged} 枚藍方問號掛上「情報」標記` : ""
          }，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "auto_fort") {
        st.leaderUses[leaderName]--;
        st.leaderBuffs.fortReady[side] = true;
        this.recordActionStat("leader_skill");
        emitSkillAnim(u ? u.hex : null, Boolean(u && u.revealed), { subEffect: "build" });
        this.log(
          "將領特技",
          side,
          `★ <b>${leaderName}【${ld.skillName}】</b>構築碉堡就緒！下一次山地野戰首輪敵方開火判定強制 <b>−2</b>，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "river_block") {
        if (!u) return { ok: false, msg: `場上無存活之【${leaderName}】縱隊。` };
        st.leaderUses[leaderName]--;
        // Try revoking an adjacent seized boat marker first; otherwise tag enemy `?` within 2 hexes!
        const h = HEXES[u.hex];
        let revokedName = null;
        if (h) {
          for (const nb of h.nb || []) {
            const ek = edgeKey(u.hex, nb);
            if (st.markers.boats.has(ek)) {
              st.markers.boats.delete(ek);
              revokedName = (FERRIES[ek] && FERRIES[ek].name) || ek;
              break;
            }
          }
        }
        let tagged = 0;
        if (!revokedName) {
          for (const c of st.counters) {
            if (c.side === oppSide && hexDistance(u.hex, c.hex) <= 2) {
              c.intel = true;
              tagged++;
            }
          }
        }
        this.recordActionStat("leader_skill");
        emitSkillAnim(u.hex, Boolean(revokedName || u.revealed), { subEffect: revokedName ? "burn" : "search" });
        this.log(
          "將領特技",
          side,
          revokedName
            ? `★ <b>${leaderName}【${ld.skillName}】</b>發動！焚毀收繳 <b>★${revokedName}</b> 渡船重新封江，<b>保留主動權</b>！`
            : `★ <b>${leaderName}【${ld.skillName}】</b>沿江戒嚴搜查！為 2 格內 <b>${tagged} 枚</b>紅軍問號掛上「情報」標記，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "evade_token") {
        if (!u) return { ok: false, msg: "場上無存活之王家烈縱隊。" };
        st.leaderUses[leaderName]--;
        u.evasive++;
        let hid = false;
        const wasRev = Boolean(u.revealed);
        if (u.revealed) {
          this.actionHideAndFog(u.id);
          hid = true;
        }
        this.recordActionStat("leader_skill");
        emitSkillAnim(u.hex, wasRev);
        this.log(
          "將領特技",
          side,
          `★ <b>王家烈【黔軍急退】</b>發動！立即獲得 <b>＋1 迴避機動標記</b>${hid ? "並原地緊急蓋回問號避戰" : ""}，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      if (t === "clear_intel") {
        if (!u) return { ok: false, msg: "場上無存活之孫渡縱隊。" };
        st.leaderUses[leaderName]--;
        u.evasive++;
        let cleared = 0;
        for (const c of st.counters) {
          if (c.side === side && c.hex === u.hex && c.intel) {
            c.intel = false;
            cleared++;
          }
        }
        this.recordActionStat("leader_skill");
        emitSkillAnim(u.hex, Boolean(u.revealed || cleared > 0));
        this.log(
          "將領特技",
          side,
          `★ <b>孫渡【輕騎脫困】</b>發動！清除同格 <b>${cleared} 枚</b>己方「情報」標記並獲 <b>＋1 迴避機動標記</b>，<b>保留主動權</b>！`
        );
        this.emit();
        return { ok: true };
      }

      return { ok: false, msg: "未知的將領特技類型。" };
    }

    // ==================== VICTORY & END-OF-CAMPAIGN CHECKS ====================

    evaluateVictoryClause(side, clause) {
      const st = this.state;
      if (!st || !clause) return null;
      const oppSide = side === "red" ? "kmt" : "red";
      const enemyRealAt = (hx) =>
        st.units.some((e) => e.side === oppSide && e.revealed && !e.eliminated && !e.completed && e.hex === hx);
      const myRevealedAt = (hx) =>
        st.units.filter((u) => u.side === side && u.revealed && !u.eliminated && !u.completed && u.hex === hx);

      if (clause.type === "allOf") {
        const subReasons = [];
        for (const c of clause.clauses || []) {
          const r = this.evaluateVictoryClause(side, c);
          if (!r) return null;
          subReasons.push(r);
        }
        return subReasons.join("，並同時");
      }

      if (clause.type === "scoreTarget") {
        if ((st.vp[side] || 0) >= clause.target) {
          return `${side === "red" ? "紅方" : "藍方"}戰鬥積分率先達到 ${st.vp[side]}／${clause.target} 分`;
        }
        return null;
      }

      if (clause.type === "unitReach") {
        const u = this.getUnit(clause.unitId);
        if (!u || u.eliminated || u.completed || !u.revealed) return null;
        if (clause.requireZhaxi && !st.zhaxiDone) return null;
        if (!(clause.hexes || []).includes(u.hex)) return null;
        if (enemyRealAt(u.hex)) return null;
        return `【${u.name}】真身成功抵達目標格 ${hexLabel(u.hex)}`;
      }

      if (clause.type === "hexCubes") {
        if (clause.requireZhaxi && !st.zhaxiDone) return null;
        for (const hx of clause.hexes || []) {
          if (enemyRealAt(hx)) continue;
          if (clause.requireAirbaseCleared && AIRBASES.includes(hx) && !this.isAirbaseControlledByRed(hx)) continue;
          const totalCubes = myRevealedAt(hx).reduce((acc, u) => acc + u.cubes, 0);
          if (totalCubes >= clause.minCubes) {
            return `${side === "red" ? "紅方" : "藍方"}真身於 ${hexLabel(hx)} 集結達 ${totalCubes} 塊（門檻 ${clause.minCubes} 塊）`;
          }
        }
        return null;
      }

      if (clause.type === "multiHexControl") {
        const controlled = [];
        for (const hx of clause.hexes || []) {
          if (enemyRealAt(hx)) continue;
          if (AIRBASES.includes(hx) && side === "red" && !this.isAirbaseControlledByRed(hx)) continue;
          if (myRevealedAt(hx).length > 0) controlled.push(hx);
        }
        const need = clause.minCount || (clause.hexes || []).length;
        if (controlled.length >= need) {
          return `${side === "red" ? "紅方" : "藍方"}真身同時控制 ${controlled.map(hexLabel).join("、")}`;
        }
        return null;
      }

      if (clause.type === "paralyzeAirbases") {
        const list = (clause.hexes || []).filter((hx) => this.isAirbaseControlledByRed(hx));
        const need = clause.minCount || (clause.hexes || []).length;
        if (list.length >= need) {
          return `紅軍成功攻克並癱瘓國軍機場 ${list.map(hexLabel).join("、")}`;
        }
        return null;
      }

      if (clause.type === "fullReveal") {
        if (st.fullRevealAchieved && st.fullRevealAchieved[side]) {
          return `${side === "kmt" ? "藍方" : "紅方"}全面破霧、掌握敵方全部行蹤`;
        }
        return null;
      }

      if (clause.type === "eliminateUnit") {
        const u = this.getUnit(clause.unitId);
        if (u && u.eliminated) {
          return `徹底全殲目標縱隊【${u.name}】`;
        }
        return null;
      }

      return null;
    }

    checkEndConditions() {
      const st = this.state;
      if (!st || st.ended || st.scenarioNum === 0) return false;

      // 1. 最高統帥（毛澤東／蔣中正）全滅（戰死或逃走皆算對手直接獲勝！）
      if (st.commanderFallen && (st.commanderFallen.red || st.commanderFallen.kmt)) {
        st.ended = true;
        if (st.commanderFallen.red && st.commanderFallen.kmt) {
          st.winner = st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : "draw";
          st.endReason = `雙方最高統帥同輪覆沒（紅 ${st.vp.red} 分對藍 ${st.vp.kmt} 分）`;
        } else if (st.commanderFallen.red) {
          st.winner = "kmt";
          st.endReason = `毛澤東軍委縱隊全滅（戰死或逃離），藍方直接獲勝！`;
        } else {
          st.winner = "red";
          st.endReason = `蔣中正行營縱隊全滅（戰死或逃離），紅方直接獲勝！`;
        }
      }

      // 2. 任一方場上縱隊全滅
      if (!st.ended) {
        const redAlive = st.units.filter((u) => u.side === "red" && !u.eliminated && !u.completed);
        const kmtAlive = st.units.filter((u) => u.side === "kmt" && !u.eliminated && !u.completed);
        if (redAlive.length === 0 && kmtAlive.length === 0) {
          st.ended = true;
          st.winner = st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : "draw";
          st.endReason = `雙方場上縱隊同歸於盡（紅 ${st.vp.red} 分對藍 ${st.vp.kmt} 分）`;
        } else if (redAlive.length === 0) {
          st.ended = true;
          st.winner = "kmt";
          st.endReason = `紅軍場上縱隊全數遭圍殲（藍 ${st.vp.kmt} 分對紅 ${st.vp.red} 分）`;
        } else if (kmtAlive.length === 0) {
          st.ended = true;
          st.winner = "red";
          st.endReason = `國軍追剿縱隊全數潰散（紅 ${st.vp.red} 分對藍 ${st.vp.kmt} 分）`;
        }
      }

      // 3. 劇本專屬多樣化勝利條件（雙方同時核對）
      if (!st.ended) {
        const v = st.scenario && st.scenario.structured && st.scenario.structured.victory;
        if (v) {
          let redReason = null;
          let kmtReason = null;
          for (const c of v.red || []) {
            redReason = this.evaluateVictoryClause("red", c);
            if (redReason) break;
          }
          for (const c of v.kmt || []) {
            kmtReason = this.evaluateVictoryClause("kmt", c);
            if (kmtReason) break;
          }
          if (redReason && kmtReason) {
            st.ended = true;
            st.winner = st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : st.initiative;
            st.endReason = `雙方同拍達成目標（紅：${redReason}｜藍：${kmtReason}）`;
          } else if (redReason) {
            st.ended = true;
            st.winner = "red";
            st.endReason = redReason;
          } else if (kmtReason) {
            st.ended = true;
            st.winner = "kmt";
            st.endReason = kmtReason;
          }
        }
      }

      if (st.ended) {
        this.log(
          "戰役終局",
          st.winner === "draw" ? "neutral" : st.winner,
          `🏆 <b>${st.winner === "red" ? "紅方獲勝" : st.winner === "kmt" ? "藍方獲勝" : "雙方和局"}！</b>${st.endReason}`
        );
        this.emit();
      }
      return st.ended;
    }

    dismissHotseatCurtain() {
      if (!this.state) return;
      this.state.hotseatCurtain = false;
      this.emit();
    }

    // ==================== 跨機連線房間：零洩密快照投影、遠端同步與權威指令派發 ====================

    /**
     * 依觀看者身分嚴格過濾引擎狀態後輸出純資料快照：
     *  - viewerRole === "red" | "kmt"：僅保留該方真實座標與問號真假，敵方隱藏資訊徹底清除！
     *  - viewerRole === "blind"（雙盲迷霧觀戰）：紅藍雙方所有隱藏真身座標與問號真假徹底清除！
     *  - viewerRole === "god"（房主核准之上帝解說視角）：保留完整盤面供遠端觀戰切換視角。
     */
    serializeStateForViewer(viewerRole = "blind") {
      const st = this.state;
      if (!st) return null;
      const isGod = viewerRole === "god";
      const isRed = viewerRole === "red";
      const isKmt = viewerRole === "kmt";
      const canSeeSide = (side) => isGod || (isRed && side === "red") || (isKmt && side === "kmt");

      const units = (st.units || []).map((u) => {
        const allowTruth = Boolean(u.revealed || canSeeSide(u.side));
        return {
          ...u,
          leaders: [...(u.leaders || [])],
          hex: allowTruth ? u.hex : null,
        };
      });

      const counters = (st.counters || []).map((c) => {
        if (canSeeSide(c.side)) {
          return {
            id: c.id,
            side: c.side,
            color: c.color,
            hex: c.hex,
            intel: Boolean(c.intel),
            isReal: Boolean(c.isReal),
            realUnitId: c.realUnitId || null,
          };
        }
        return {
          id: c.id,
          side: c.side,
          color: c.color,
          hex: c.hex,
          intel: Boolean(c.intel),
          isReal: false,
          realUnitId: null,
        };
      });

      const sanitizeActionAnim = (a) => {
        if (!a) return null;
        const copy = { ...a };
        if (copy.kind === "leader_skill" && !copy.hexPublic && !canSeeSide(copy.side)) {
          copy.fromHex = null;
          copy.toHex = null;
        }
        return copy;
      };

      let battleOut = null;
      if (st.battle) {
        const b = st.battle;
        const oc = b.onlineChoices || { fire: { red: null, kmt: null }, maneuver: { red: null, kmt: null }, breakaway: { red: null, kmt: null } };
        const phaseKey = b.phase || "fire";
        const myChoice =
          (isRed || isKmt) && oc[phaseKey] ? oc[phaseKey][viewerRole] || null : null;
        battleOut = {
          ...b,
          redEchelons: (b.redEchelons || []).map((e) => ({ ...e })),
          kmtEchelons: (b.kmtEchelons || []).map((e) => ({ ...e })),
          roundLog: [...(b.roundLog || [])],
          criticalBreakPen: b.criticalBreakPen ? { ...b.criticalBreakPen } : { red: 0, kmt: 0 },
          onlineStatus: {
            fireReady: { red: Boolean(oc.fire && oc.fire.red), kmt: Boolean(oc.fire && oc.fire.kmt) },
            maneuverReady: { red: Boolean(oc.maneuver && oc.maneuver.red), kmt: Boolean(oc.maneuver && oc.maneuver.kmt) },
            breakawayReady: { red: Boolean(oc.breakaway && oc.breakaway.red), kmt: Boolean(oc.breakaway && oc.breakaway.kmt) },
            myChoice: myChoice ? { ...myChoice } : null,
          },
          onlineChoices: undefined,
        };
      }

      const m = st.markers || {};
      return {
        viewerRole,
        scenarioNum: st.scenarioNum,
        initiative: st.initiative,
        failureCount: st.failureCount,
        actionCount: st.actionCount,
        zhaxiDone: Boolean(st.zhaxiDone),
        units,
        counters,
        hqLeaders: {
          red: [...((st.hqLeaders && st.hqLeaders.red) || [])],
          kmt: [...((st.hqLeaders && st.hqLeaders.kmt) || [])],
        },
        leaderUses: { ...(st.leaderUses || {}) },
        leaderBuffs: st.leaderBuffs
          ? {
              reconPlus2: { ...(st.leaderBuffs.reconPlus2 || { red: false, kmt: false }) },
              enemyReconMinus2: { ...(st.leaderBuffs.enemyReconMinus2 || { red: false, kmt: false }) },
              dieTo6: { ...(st.leaderBuffs.dieTo6 || { red: false, kmt: false }) },
              attackPlus2: { ...(st.leaderBuffs.attackPlus2 || { red: false, kmt: false }) },
              mpBoostUnitId: st.leaderBuffs.mpBoostUnitId || null,
              linRiverAuto6: Boolean(st.leaderBuffs.linRiverAuto6),
              enemyMovePenalty: { ...(st.leaderBuffs.enemyMovePenalty || { red: 0, kmt: 0 }) },
              fortReady: { ...(st.leaderBuffs.fortReady || { red: false, kmt: false }) },
              shield2Ready: Boolean(st.leaderBuffs.shield2Ready),
            }
          : null,
        scouts: {
          red: ((st.scouts && st.scouts.red) || []).map((s) => ({ ...s })),
          kmt: ((st.scouts && st.scouts.kmt) || []).map((s) => ({ ...s })),
        },
        scoutCap: st.scoutCap,
        handoverCount: st.handoverCount || 0,
        lastErjuRefreshHandover: st.lastErjuRefreshHandover || 0,
        weather: st.weather ? { ...st.weather } : { airGrounded: false, riverFlood: false },
        reinforcements: (st.reinforcements || []).map((r) => ({ ...r })),
        burnBaggageDone: Boolean(st.burnBaggageDone),
        wujiangBridgeCutDone: Boolean(st.wujiangBridgeCutDone),
        vp: { ...(st.vp || { red: 0, kmt: 0 }) },
        vpBreakdown: {
          red: [...((st.vpBreakdown && st.vpBreakdown.red) || [])],
          kmt: [...((st.vpBreakdown && st.vpBreakdown.kmt) || [])],
        },
        deadLeaders: [...(st.deadLeaders || [])],
        commanderFallen: { ...(st.commanderFallen || { red: false, kmt: false }) },
        fullRevealAchieved: { ...(st.fullRevealAchieved || { red: false, kmt: false }) },
        markers: {
          boats: [...(m.boats || [])],
          burnedFerries: [...(m.burnedFerries || [])],
          pontoonBridges: [...(m.pontoonBridges || [])],
          militia: [...(m.militia || [])],
          rvClaimed: [...(m.rvClaimed || [])],
          cityClaimed: {
            red: [...((m.cityClaimed && m.cityClaimed.red) || [])],
            kmt: [...((m.cityClaimed && m.cityClaimed.kmt) || [])],
          },
          pillboxes: [...(m.pillboxes || [])],
          recruitedTowns: [...(m.recruitedTowns || [])],
          airbaseCaptured: [...(m.airbaseCaptured || [])],
        },
        airbaseGarrisons: Object.fromEntries(
          Object.entries(st.airbaseGarrisons || {}).map(([hx, g]) => [hx, { ...g }])
        ),
        pendingInitiative: st.pendingInitiative ? { ...st.pendingInitiative } : null,
        pendingBlankReturn: st.pendingBlankReturn ? { ...st.pendingBlankReturn } : null,
        battle: battleOut,
        lastReconAnim: st.lastReconAnim ? { ...st.lastReconAnim } : null,
        lastMoveAnim: st.lastMoveAnim
          ? { ...st.lastMoveAnim, groups: (st.lastMoveAnim.groups || []).map((g) => ({ ...g, path: [...(g.path || [])] })) }
          : null,
        lastCombatAnim: st.lastCombatAnim ? { ...st.lastCombatAnim } : null,
        lastActionAnim: sanitizeActionAnim(st.lastActionAnim),
        lastInitiativeAnim: st.lastInitiativeAnim ? { ...st.lastInitiativeAnim } : null,
        lastBattleSummary: st.lastBattleSummary ? JSON.parse(JSON.stringify(st.lastBattleSummary)) : null,
        lastCommentary: viewerRole === "blind" ? null : st.lastCommentary ? { ...st.lastCommentary } : null,
        logs: (st.logs || []).slice(0, 120).map((l) => ({ ...l })),
        ended: Boolean(st.ended),
        winner: st.winner || null,
        endReason: st.endReason || "",
        fullColorWipeCountByColor: { ...(st.fullColorWipeCountByColor || { red: 0, black: 0, blue: 0, white: 0 }) },
        stats: st.stats ? JSON.parse(JSON.stringify(st.stats)) : null,
      };
    }

    /**
     * 客端玩家或遠端觀戰者套用房主傳來之過濾快照（自動還原 Set 與劇本參照，並保護客端進行中之行軍草稿）
     */
    applyRemoteState(snap, localOpts = {}) {
      if (!snap) return false;
      const sc = DATA.scenarios.find((s) => s.num === Number(snap.scenarioNum)) || DATA.scenarios[1];
      const mode = localOpts.mode || "online";
      const playerSide = localOpts.playerSide || null;

      // 若客端正在本地規劃行軍草稿且房主盤面尚未前進，保留草稿不被心跳包覆蓋
      const prev = this.state;
      let keepDraft = null;
      if (
        prev &&
        prev.moveDraft &&
        mode === "online" &&
        playerSide &&
        prev.scenarioNum === snap.scenarioNum &&
        prev.actionCount === snap.actionCount &&
        snap.initiative === playerSide &&
        !snap.battle &&
        !snap.pendingInitiative &&
        !snap.pendingBlankReturn &&
        !snap.ended
      ) {
        keepDraft = prev.moveDraft;
      }

      const mk = snap.markers || {};
      this.state = {
        seed: 0,
        scenarioNum: sc.num,
        scenario: sc,
        mode,
        playerSide,
        remoteViewerRole: snap.viewerRole || "blind",
        hotseatViewer: snap.initiative,
        hotseatCurtain: false,
        initiative: snap.initiative,
        failureCount: snap.failureCount || 0,
        actionCount: snap.actionCount || 0,
        zhaxiDone: Boolean(snap.zhaxiDone),
        units: (snap.units || []).map((u) => ({ ...u, leaders: [...(u.leaders || [])] })),
        counters: (snap.counters || []).map((c) => ({ ...c })),
        hqLeaders: {
          red: [...((snap.hqLeaders && snap.hqLeaders.red) || [])],
          kmt: [...((snap.hqLeaders && snap.hqLeaders.kmt) || [])],
        },
        leaderUses: { ...(snap.leaderUses || {}) },
        leaderBuffs: snap.leaderBuffs || {
          reconPlus2: { red: false, kmt: false },
          enemyReconMinus2: { red: false, kmt: false },
          dieTo6: { red: false, kmt: false },
          attackPlus2: { red: false, kmt: false },
          mpBoostUnitId: null,
          linRiverAuto6: false,
          enemyMovePenalty: { red: 0, kmt: 0 },
          fortReady: { red: false, kmt: false },
          shield2Ready: false,
        },
        scouts: {
          red: ((snap.scouts && snap.scouts.red) || []).map((s) => ({ ...s })),
          kmt: ((snap.scouts && snap.scouts.kmt) || []).map((s) => ({ ...s })),
        },
        scoutCap: snap.scoutCap || 3,
        handoverCount: snap.handoverCount || 0,
        lastErjuRefreshHandover: snap.lastErjuRefreshHandover || 0,
        weather: snap.weather ? { ...snap.weather } : { airGrounded: false, riverFlood: false },
        reinforcements: (snap.reinforcements || []).map((r) => ({ ...r })),
        burnBaggageDone: Boolean(snap.burnBaggageDone),
        wujiangBridgeCutDone: Boolean(snap.wujiangBridgeCutDone),
        vp: { ...(snap.vp || { red: 0, kmt: 0 }) },
        vpBreakdown: {
          red: [...((snap.vpBreakdown && snap.vpBreakdown.red) || [])],
          kmt: [...((snap.vpBreakdown && snap.vpBreakdown.kmt) || [])],
        },
        directives: { red: null, kmt: null },
        deadLeaders: new Set(snap.deadLeaders || []),
        commanderFallen: { ...(snap.commanderFallen || { red: false, kmt: false }) },
        fullRevealAchieved: { ...(snap.fullRevealAchieved || { red: false, kmt: false }) },
        markers: {
          boats: new Set(mk.boats || []),
          burnedFerries: new Set(mk.burnedFerries || []),
          pontoonBridges: new Set(mk.pontoonBridges || []),
          militia: new Set(mk.militia || []),
          rvClaimed: new Set(mk.rvClaimed || []),
          cityClaimed: {
            red: new Set((mk.cityClaimed && mk.cityClaimed.red) || []),
            kmt: new Set((mk.cityClaimed && mk.cityClaimed.kmt) || []),
          },
          pillboxes: new Set(mk.pillboxes || []),
          recruitedTowns: new Set(mk.recruitedTowns || []),
          airbaseCaptured: new Set(mk.airbaseCaptured || []),
        },
        airbaseGarrisons: Object.fromEntries(
          Object.entries(snap.airbaseGarrisons || {}).map(([hx, g]) => [hx, { ...g }])
        ),
        moveDraft: keepDraft,
        pendingInitiative: snap.pendingInitiative ? { ...snap.pendingInitiative } : null,
        pendingBlankReturn: snap.pendingBlankReturn ? { ...snap.pendingBlankReturn } : null,
        battle: snap.battle ? JSON.parse(JSON.stringify(snap.battle)) : null,
        lastReconAnim: snap.lastReconAnim ? { ...snap.lastReconAnim } : null,
        lastMoveAnim: snap.lastMoveAnim ? JSON.parse(JSON.stringify(snap.lastMoveAnim)) : null,
        lastCombatAnim: snap.lastCombatAnim ? { ...snap.lastCombatAnim } : null,
        lastActionAnim: snap.lastActionAnim ? { ...snap.lastActionAnim } : null,
        lastInitiativeAnim: snap.lastInitiativeAnim ? { ...snap.lastInitiativeAnim } : null,
        lastBattleSummary: snap.lastBattleSummary ? JSON.parse(JSON.stringify(snap.lastBattleSummary)) : null,
        lastCommentary: snap.lastCommentary ? { ...snap.lastCommentary } : null,
        logs: (snap.logs || []).map((l) => ({ ...l })),
        ended: Boolean(snap.ended),
        winner: snap.winner || null,
        endReason: snap.endReason || "",
        fullColorWipeCountByColor: { ...(snap.fullColorWipeCountByColor || { red: 0, black: 0, blue: 0, white: 0 }) },
        stats: snap.stats ? JSON.parse(JSON.stringify(snap.stats)) : {},
      };
      this.emit();
      return true;
    }

    /**
     * 跨機雙人對戰之三區山地野戰同步提交（雙方暗置／就緒後由房主權威結算，杜絕搶按或外洩機動意圖）
     */
    submitOnlineBattleChoice(side, phase, payload = {}) {
      const st = this.state;
      const b = st && st.battle;
      if (!b || (side !== "red" && side !== "kmt")) return { ok: false, msg: "目前無進行中之山地野戰。" };
      if (b.phase !== phase) return { ok: false, msg: "野戰階段已切換，請依最新畫面操作。" };

      if (!b.onlineChoices) {
        b.onlineChoices = {
          fire: { red: null, kmt: null },
          maneuver: { red: null, kmt: null },
          breakaway: { red: null, kmt: null },
        };
      }
      const slot = b.onlineChoices[phase];
      if (!slot) return { ok: false, msg: "無效之野戰指令階段。" };
      slot[side] = { ...payload };

      if (phase === "fire" && slot.red && slot.kmt) {
        const useCloseAssault = Boolean(slot.red.closeAssault);
        b.onlineChoices.fire = { red: null, kmt: null };
        return this.resolveBattleFireRound(useCloseAssault);
      }
      if (phase === "maneuver" && slot.red && slot.kmt) {
        const rDel = Number(slot.red.delta) || 0;
        const kDel = Number(slot.kmt.delta) || 0;
        const opts = { redCover: Boolean(slot.red.cover), kmtCover: Boolean(slot.kmt.cover) };
        b.onlineChoices.maneuver = { red: null, kmt: null };
        return this.resolveBattleManeuver(rDel, kDel, opts);
      }
      if (phase === "breakaway" && slot.red && slot.kmt) {
        const br = slot.red;
        const bk = slot.kmt;
        b.onlineChoices.breakaway = { red: null, kmt: null };
        if (br.attempt && !bk.attempt) return this.resolveBattleBreakaway("red", Boolean(br.spendEvasive));
        if (!br.attempt && bk.attempt) return this.resolveBattleBreakaway("kmt", Boolean(bk.spendEvasive));
        if (br.attempt && bk.attempt) {
          // 雙方同欲脫離：優先處理消耗迴避（保證安全撤出）者，否則由攻方先檢定
          const firstSide = br.spendEvasive ? "red" : bk.spendEvasive ? "kmt" : b.attackerSide || "red";
          const firstChoice = firstSide === "red" ? br : bk;
          return this.resolveBattleBreakaway(firstSide, Boolean(firstChoice.spendEvasive));
        }
        return this.resolveBattleBreakaway(null, false);
      }

      this.emit();
      return { ok: true, waitingOpponent: true };
    }

    /**
     * 房主權威指令驗證與派發（所有客端操作皆由此閘門核對身分與回合權限後始得執行）
     */
    executeAuthorizedCommand(senderSide, cmd) {
      const st = this.state;
      if (!st || st.ended) return { ok: false, msg: "戰局已結束，無法再執行指令。" };
      if (!cmd || !cmd.action || (senderSide !== "red" && senderSide !== "kmt")) {
        return { ok: false, msg: "無效之跨機指令。" };
      }
      const a = cmd.action;
      const args = Array.isArray(cmd.args) ? cmd.args : [];

      // 1. 空白歸隊分配
      if (a === "resolveBlankReturn") {
        if (!st.pendingBlankReturn || st.pendingBlankReturn.ownerSide !== senderSide) {
          return { ok: false, msg: "目前不輪到您方分配歸隊空白。" };
        }
        return this.resolveBlankReturn(args[0]);
      }

      // 2. 奪權／爭權決策
      if (a === "resolveSI") {
        if (!st.pendingInitiative || st.pendingInitiative.kind !== "SI" || st.pendingInitiative.deciderSide !== senderSide) {
          return { ok: false, msg: "目前不輪到您方決定是否奪權。" };
        }
        return this.resolveSI(Boolean(args[0]), args[1] || null, args[2] || {});
      }
      if (a === "resolveVforI") {
        const decider =
          st.pendingInitiative && st.pendingInitiative.kind === "VforI"
            ? st.pendingInitiative.activeSide === "red"
              ? "kmt"
              : "red"
            : null;
        if (decider !== senderSide) {
          return { ok: false, msg: "目前應由非主動方決定是否消耗迴避爭權。" };
        }
        return this.resolveVforI(args[0] || {});
      }

      // 3. 三區山地野戰指令（嚴格綁定 senderSide，絕不採信客端自填陣營）
      if (a === "setBattleEchelonTarget") {
        if (!st.battle || st.battle.phase !== "fire") return { ok: false, msg: "目前非齊射瞄準階段。" };
        const ownList = senderSide === "red" ? st.battle.redEchelons : st.battle.kmtEchelons;
        if (!ownList.some((e) => e.id === args[0])) return { ok: false, msg: "不可代為指定敵方梯隊射擊目標。" };
        return this.setBattleEchelonTarget(args[0], args[1]);
      }
      if (a === "submitOnlineBattleChoice") {
        return this.submitOnlineBattleChoice(senderSide, args[0], args[1] || {});
      }

      // 4. 標準主行動回合（必須為主動權方且無待決彈窗）
      if (st.initiative !== senderSide || st.battle || st.pendingInitiative || st.pendingBlankReturn) {
        return { ok: false, msg: "目前主動權不在您方或尚有待決事件。" };
      }

      const TURN_ACTIONS = {
        actionHideAndFog: () => this.actionHideAndFog(args[0]),
        actionFlipOwnCounter: () => this.actionFlipOwnCounter(args[0], args[1] || null),
        executeRecon: () => this.executeRecon(args[0], args[1] || "ground"),
        actionDeployScout: () => this.actionDeployScout(args[0], args[1] || null),
        actionAirStrike: () => this.actionAirStrike(args[0]),
        actionGuerrillaAmbush: () => this.actionGuerrillaAmbush(args[0], args[1], args[2]),
        actionEngage: () => this.actionEngage(args[0], args[1]),
        actionDeclareObjective: () => this.actionDeclareObjective(args[0], args[1]),
        actionSplitUnit: () => this.actionSplitUnit(args[0], Number(args[1])),
        actionMergeUnits: () => this.actionMergeUnits(args[0], args[1], Number(args[2]) || 1),
        actionSpecialReorg: () => this.actionSpecialReorg(args[0], args[1], args[2] || null),
        actionDestroyBridge: () => this.actionDestroyBridge(args[0], args[1]),
        actionRepairBridge: () => this.actionRepairBridge(args[0], args[1]),
        actionBuildPontoon: () => this.actionBuildPontoon(args[0], args[1]),
        actionBurnPontoon: () => this.actionBurnPontoon(args[0], args[1]),
        actionBuildPillbox: () => this.actionBuildPillbox(args[0]),
        actionTownRecruit: () => this.actionTownRecruit(args[0]),
        actionDeployReinforcement: () => this.actionDeployReinforcement(Number(args[0])),
        actionBurnBaggageSc09: () => this.actionBurnBaggageSc09(),
        actionKmtBurnBoatsSc11: () => this.actionKmtBurnBoatsSc11(args[0], args[1]),
        actionUseLeaderSkill: () => this.actionUseLeaderSkill(args[0], args[1] || {}),
        executeMovePlan: () => this.executeMovePlan(args[0], args[1], args[2]),
        handoverInitiative: () => {
          this.handoverInitiative(args[0] || "主動讓權");
          return { ok: true };
        },
      };

      if (!TURN_ACTIONS[a]) return { ok: false, msg: `不支援之跨機行動：${a}` };
      return TURN_ACTIONS[a]();
    }
  }

  root.IntelEngine = new IntelEngine();
  root.IntelEngineClass = IntelEngine;
  root.INTEL_HELPERS = {
    COLOR_META,
    DIE_FACES,
    edgeKey,
    roundHalf,
    fmtMP,
    hexLabel,
    hexDistance,
    exactHexDistance,
    renderDiceStripHtml,
  };
})(typeof window !== "undefined" ? window : globalThis);
