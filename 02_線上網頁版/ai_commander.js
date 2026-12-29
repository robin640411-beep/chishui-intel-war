// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》零作弊心理推理與主動情報干擾雙腦電腦對手 (IntelAI v2.0)
 * 核心升級（嚴格零作弊，僅讀取 eng.getPublicSnapshot(side)）：
 *  1. 【空白拉網助搜】：不讓真身涉險，刻意調派空白問號壓進敵方高嫌疑格，白賺「同格己方算子 ＋1」撬開敵軍厚霧！
 *  2. 【厚霧護盾】：當己方真身進入敵軍逼近或國軍五機場 3 格空偵半徑時，主動調集空白問號合流同格疊出「單格 −1 至 −3」防偵查護盾！
 *  3. 【金蟬脫殼分頭跑】＆【燈下黑空城計】：剛完成同格隱匿佈霧後，刻意讓空白問號全速衝向敵人最緊張的要點／渡口釣魚，真身反向繞翼或原地按兵不動！
 *  4. 【宣告輕裝高速掩護】：善用「宣告問號為哪支未暴露同色編隊，全色問號即統一獲得該編隊移動力」之規則，借輕裝小隊高速帶動主力隱密穿插！
 *  5. 【純空間與情報心理推理】：嚴格不憑移動力／速度反推敵方真偽，僅憑公開盤面、上次隱匿格、厚霧聚集度與戰略要點距離推估真身機率！
 */
(function (root) {
  "use strict";

  const DATA = root.INTEL_GAME_DATA;
  const HEXES = DATA.hexes;
  const FERRIES = DATA.ferries || {};

  const DOCTRINES = {
    red: [
      { id: "deception", name: "虛實穿插派", hideW: 1.25, decoySpread: 1.35, shieldW: 1.2, swarmW: 1.0, aggro: 0.9, objW: 1.2 },
      { id: "ironfist", name: "鐵拳反擊派", hideW: 0.95, decoySpread: 0.9, shieldW: 1.05, swarmW: 1.25, aggro: 1.35, objW: 1.05 },
      { id: "guerrilla", name: "游擊迷陣派", hideW: 1.15, decoySpread: 1.25, shieldW: 1.25, swarmW: 1.3, aggro: 1.05, objW: 1.1 },
    ],
    kmt: [
      { id: "airwrap", name: "空地合圍派", airW: 1.35, scoutW: 1.25, shieldW: 1.0, swarmW: 1.25, aggro: 1.05, wipeW: 1.3 },
      { id: "ironnet", name: "重拳清場派", airW: 1.0, scoutW: 1.05, shieldW: 1.15, swarmW: 1.2, aggro: 1.35, wipeW: 1.2 },
      { id: "militianet", name: "保安拉網派", airW: 1.05, scoutW: 1.3, shieldW: 1.1, swarmW: 1.4, aggro: 1.0, wipeW: 1.35 },
    ],
  };

  const PROB_2D6_GE = {
    2: 1.0,
    3: 35 / 36,
    4: 33 / 36,
    5: 30 / 36,
    6: 26 / 36,
    7: 21 / 36,
    8: 15 / 36,
    9: 10 / 36,
    10: 6 / 36,
    11: 3 / 36,
    12: 1 / 36,
  };

  function prob2d6AtLeast(thresh) {
    if (thresh <= 2) return 1.0;
    if (thresh >= 12) return 1 / 36;
    return PROB_2D6_GE[thresh] || 1 / 36;
  }

  class IntelAI {
    constructor() {
      this.coreBySide = { red: "rule", kmt: "tree" };
      this.doctrineBySide = { red: DOCTRINES.red[0], kmt: DOCTRINES.kmt[0] };
      this.lastStateRef = null;
      this.publicHideHexes = { red: new Map(), kmt: new Map() }; // hex -> actionCount (purely public memory!)
      this.tacticCounts = {};
    }

    setCore(side, core) {
      this.coreBySide[side] = core === "tree" ? "tree" : "rule";
    }

    resetTacticStats() {
      this.tacticCounts = {};
    }

    recordTactic(tag) {
      if (!tag) return;
      this.tacticCounts[tag] = (this.tacticCounts[tag] || 0) + 1;
    }

    ensureDoctrinesForMatch(eng) {
      if (this.lastStateRef !== eng.state) {
        this.lastStateRef = eng.state;
        const seed = (eng.state && eng.state.seed) || 1;
        const rIdx = Math.abs((seed * 2654435761) >>> 0) % DOCTRINES.red.length;
        const kIdx = Math.abs(((seed + 17) * 2246822519) >>> 0) % DOCTRINES.kmt.length;
        this.doctrineBySide.red = DOCTRINES.red[rIdx];
        this.doctrineBySide.kmt = DOCTRINES.kmt[kIdx];
        this.publicHideHexes = { red: new Map(), kmt: new Map() };
      }
    }

    /**
     * 僅從公開戰報更新「敵軍最近在哪一格執行了隱匿佈霧」（雙方玩家都看得到的公開資訊！）
     */
    syncPublicMemory(eng) {
      const logs = (eng.state && eng.state.logs) || [];
      for (let i = 0; i < Math.min(4, logs.length); i++) {
        const l = logs[i];
        if (l.tag === "隱匿佈霧" && (l.side === "red" || l.side === "kmt")) {
          const m = String(l.html || "").match(/\b(\d{4})\b/);
          if (m && HEXES[m[1]]) {
            this.publicHideHexes[l.side].set(m[1], l.step);
          }
        }
      }
    }

    /**
     * 零作弊貝葉斯心理推理：完全只憑公開資訊 pub 與公開隱匿記憶估計敵方問號「是真身」機率！
     */
    estimateEnemyCounterRealProb(pub, c, eng) {
      const hiddenSameColorUnits = pub.enemyUnitsPublic.filter(
        (u) => u.color === c.color && !u.eliminated && !u.completed && !u.revealed
      );
      const sameColorCounters = pub.enemyCountersPublic.filter((x) => x.color === c.color);
      if (hiddenSameColorUnits.length === 0 || sameColorCounters.length === 0) return 0;

      // Exact deduction: if total counters <= remaining unrevealed real units -> 100% real!
      if (sameColorCounters.length <= hiddenSameColorUnits.length) return 1.0;

      let prob = hiddenSameColorUnits.length / sameColorCounters.length;

      // 注意：問號行軍一律統一套用所宣告編隊之移動力，故嚴格不以移動力或移動消耗作為真偽判斷依據！

      // Clue 1: Recent public Hide hex proximity (if enemy just flipped real back to ? nearby!)
      const hideMap = this.publicHideHexes[c.side];
      if (hideMap && hideMap.size > 0) {
        for (const [hHex, hStep] of hideMap.entries()) {
          if (pub.actionCount - hStep <= 6) {
            const dist = root.INTEL_HELPERS.hexDistance(c.hex, hHex);
            if (dist === 0) prob = Math.min(0.95, prob * 1.45);
            else if (dist <= 2) prob = Math.min(0.92, prob * 1.22);
          }
        }
      }

      // Clue 3: Thick fog stacking suspicion (multiple same-color `?` stacked together often shield a real!)
      const sameHexStack = pub.enemyCountersPublic.filter((x) => x.hex === c.hex && x.color === c.color).length;
      if (sameHexStack >= 3) prob = Math.min(0.94, prob * 1.18);

      // Clue 4: Proximity to strategic objectives
      const scSt = eng.state.scenario.structured;
      const keyHexes =
        c.side === "red"
          ? [...(scSt.breakoutHexes || []), ...(scSt.rvHexes || []), ...(scSt.goalCities || [])]
          : [...(scSt.goalCities || []), ...(scSt.breakoutHexes || [])];
      if (keyHexes.length > 0) {
        let minD = 99;
        for (const kh of keyHexes) {
          const d = root.INTEL_HELPERS.hexDistance(c.hex, kh);
          if (d < minD) minD = d;
        }
        if (minD <= 1) prob = Math.min(0.95, prob * 1.3);
        else if (minD <= 3) prob = Math.min(0.92, prob * 1.12);
      }

      if (c.intel) prob = Math.min(0.96, prob * 1.1);
      return Math.max(0.02, Math.min(0.99, prob));
    }

    /**
     * 規劃一步最短合法路徑（BFS/Dijkstra），限在 budget 移動力內朝目標格推進
     */
    planPathToward(eng, side, color, isSec, startHex, goalHex, budget) {
      if (startHex === goalHex || budget <= 0) return [];
      const bestCost = new Map([[startHex, 0]]);
      const parent = new Map();
      const pq = [{ hex: startHex, cost: 0 }];
      let bestReach = { hex: startHex, dist: root.INTEL_HELPERS.hexDistance(startHex, goalHex), cost: 0 };

      while (pq.length > 0) {
        pq.sort((a, b) => a.cost - b.cost);
        const cur = pq.shift();
        if (cur.cost > (bestCost.get(cur.hex) ?? 999)) continue;

        const dGoal = root.INTEL_HELPERS.hexDistance(cur.hex, goalHex);
        if (cur.hex !== startHex && (dGoal < bestReach.dist || (dGoal === bestReach.dist && cur.cost < bestReach.cost))) {
          bestReach = { hex: cur.hex, dist: dGoal, cost: cur.cost };
        }
        if (cur.hex === goalHex) break;

        const h = HEXES[cur.hex];
        if (!h) continue;
        for (const nb of h.nb || []) {
          const leg = eng.checkStepLegality(side, cur.hex, nb);
          if (!leg.ok) continue;
          const stepCost = eng.getStepMoveCost(color, isSec, cur.hex, nb);
          const nextCost = root.INTEL_HELPERS.roundHalf(cur.cost + stepCost);
          if (nextCost > budget) continue;
          if (nextCost < (bestCost.get(nb) ?? 999)) {
            bestCost.set(nb, nextCost);
            parent.set(nb, cur.hex);
            pq.push({ hex: nb, cost: nextCost });
          }
        }
      }

      if (bestReach.hex === startHex) return [];
      const path = [];
      let p = bestReach.hex;
      while (p && p !== startHex) {
        path.push(p);
        p = parent.get(p);
      }
      path.reverse();
      return path;
    }

    /**
     * 規劃「遠離指定格」的側翼繞行路徑（用於金蟬脫殼反向突圍！）
     */
    planFlankPath(eng, side, color, isSec, startHex, avoidHex, goalHex, budget) {
      if (budget <= 0 || !HEXES[startHex]) return [];
      const bestCost = new Map([[startHex, 0]]);
      const parent = new Map();
      const pq = [{ hex: startHex, cost: 0 }];
      let bestChoice = null;
      let bestVal = -1e9;

      while (pq.length > 0) {
        pq.sort((a, b) => a.cost - b.cost);
        const cur = pq.shift();
        if (cur.cost > (bestCost.get(cur.hex) ?? 999)) continue;

        if (cur.hex !== startHex) {
          const dAvoid = avoidHex ? root.INTEL_HELPERS.hexDistance(cur.hex, avoidHex) : 2;
          const dGoal = goalHex ? root.INTEL_HELPERS.hexDistance(cur.hex, goalHex) : 5;
          const hObj = HEXES[cur.hex];
          const fogBonus = hObj && hObj.fog ? 2.5 : 0;
          const val = dAvoid * 1.6 - dGoal * 1.3 + fogBonus;
          if (val > bestVal) {
            bestVal = val;
            bestChoice = cur.hex;
          }
        }

        const h = HEXES[cur.hex];
        if (!h) continue;
        for (const nb of h.nb || []) {
          const leg = eng.checkStepLegality(side, cur.hex, nb);
          if (!leg.ok) continue;
          const stepCost = eng.getStepMoveCost(color, isSec, cur.hex, nb);
          const nextCost = root.INTEL_HELPERS.roundHalf(cur.cost + stepCost);
          if (nextCost > budget) continue;
          if (nextCost < (bestCost.get(nb) ?? 999)) {
            bestCost.set(nb, nextCost);
            parent.set(nb, cur.hex);
            pq.push({ hex: nb, cost: nextCost });
          }
        }
      }

      if (!bestChoice) return [];
      const path = [];
      let p = bestChoice;
      while (p && p !== startHex) {
        path.push(p);
        p = parent.get(p);
      }
      path.reverse();
      return path;
    }

    pickTopKWeighted(candidates, rng, delta = 8) {
      if (!candidates.length) return null;
      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0].score;
      const pool = candidates.filter((c) => c.score >= best - delta).slice(0, 4);
      if (pool.length === 1) return pool[0];
      const weights = pool.map((c) => Math.exp((c.score - best) / 5.5));
      const sum = weights.reduce((a, b) => a + b, 0);
      let r = rng() * sum;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
      }
      return pool[0];
    }

    step(eng) {
      const st = eng.state;
      if (!st || st.ended) return { ok: false, reason: "ended" };
      this.ensureDoctrinesForMatch(eng);
      this.syncPublicMemory(eng);

      if (st.battle) return this.stepBattle(eng);
      if (st.pendingBlankReturn) {
        const p = st.pendingBlankReturn;
        const chosen = eng.pickDefaultBlankReturnUnit(p.ownerSide, p.color);
        eng.resolveBlankReturn(chosen ? chosen.id : null);
        return { ok: true, action: "blank_return" };
      }
      if (st.pendingInitiative) return this.stepInitiative(eng);

      const side = st.initiative;
      const pub = eng.getPublicSnapshot(side);
      const doc = this.doctrineBySide[side];
      const core = this.coreBySide[side];

      const candidates = this.enumerateCandidates(eng, pub, side, doc, core);
      if (candidates.length === 0) {
        st.lastCommentary = {
          side,
          doctrine: doc.name,
          core: core === "tree" ? "樹搜索深思核心" : "規則戰術核心",
          tacticTag: "",
          actionName: "移交主動權",
          choiceText: `${side === "red" ? "紅方" : "藍方"}暫無更佳進取行動，主動移交主動權以待戰機。`,
          purposeText: "避免無效消耗，保存兵力與迷霧結構。",
        };
        eng.handoverInitiative("電腦對手主動讓出主動權");
        return { ok: true, action: "handover" };
      }

      if (core === "tree" && candidates.length > 1) {
        for (const cand of candidates.slice(0, 10)) {
          cand.score += this.treeLookaheadBonus(pub, cand, side, doc);
        }
      }

      const chosen = this.pickTopKWeighted(candidates, eng.rng, core === "tree" ? 5 : 9);
      if (chosen.tacticTag) this.recordTactic(chosen.tacticTag);

      st.lastCommentary = {
        side,
        doctrine: doc.name,
        core: core === "tree" ? "樹搜索深思核心" : "規則戰術核心",
        tacticTag: chosen.tacticTag || "",
        actionName: chosen.actionName,
        choiceText: chosen.choiceText,
        purposeText: chosen.purposeText,
      };

      const res = chosen.exec();
      if (!res || !res.ok) {
        eng.handoverInitiative("戰術轉向，移交主動權");
      }
      return { ok: true, action: chosen.kind, tacticTag: chosen.tacticTag || "", res };
    }

    treeLookaheadBonus(pub, cand, side, doc) {
      let bonus = 0;
      if (cand.kind === "recon" || cand.kind === "air_recon" || cand.kind === "infiltrate") {
        if (cand.couldTriggerWipe) bonus += 13 * (doc.wipeW || 1);
        if (cand.hitProb >= 0.6) bonus += 6;
        else if (cand.hitProb < 0.22) bonus -= 10;
      } else if (cand.kind === "hide") {
        if (cand.preventsWipe) bonus += 17;
      } else if (cand.kind === "move") {
        bonus += Math.min(10, (cand.tacticalGain || 0) * 0.3);
        if (cand.reachedObjective) bonus += 8;
        if (cand.postHideEscape) bonus += 6;
        if (cand.tacticTag === "厚霧整疊護盾") bonus += 4 * (doc.shieldW || 1);
        if (cand.tacticTag === "空白拉網助搜") bonus += 3 * (doc.swarmW || 1);
        if (cand.tacticTag === "抽兵金蟬脫殼") bonus += 3 * (doc.decoySpread || 1);
      } else if (cand.kind === "engage") {
        bonus += cand.advantage ? 12 : -8;
      }
      return bonus;
    }

    stepBattle(eng) {
      const b = eng.state.battle;
      if (!b) return { ok: false };
      if (b.phase === "fire") {
        // Red actively uses Close Assault / Grenade Flank whenever eligible!
        eng.resolveBattleFireRound(eng.canRedCloseAssault(b));
        return { ok: true, action: "battle_fire" };
      }
      if (b.phase === "maneuver") {
        const redU = eng.getCombatant(b.redId);
        const kmtU = eng.getCombatant(b.kmtId);
        const redDelta = redU.cubes >= kmtU.cubes * 0.7 ? 1 : -1;
        const kmtDelta = kmtU.isGarrison ? 0 : kmtU.color === "blue" ? -1 : kmtU.cubes >= redU.cubes ? 1 : -1;
        const opts = {
          redCover: redDelta === 0 && redU.cubes <= 3,
          kmtCover: kmtDelta === 0 && (kmtU.isGarrison || kmtU.cubes <= 4),
        };
        eng.resolveBattleManeuver(redDelta, kmtDelta, opts);
        return { ok: true, action: "battle_maneuver" };
      }
      if (b.phase === "breakaway") {
        const redU = eng.getCombatant(b.redId);
        const kmtU = eng.getCombatant(b.kmtId);
        let attempt = null;
        let useEv = false;
        if (redU.cubes <= 2 && kmtU.cubes >= 3) {
          attempt = "red";
          useEv = redU.evasive > 0;
        } else if (!kmtU.isGarrison && kmtU.cubes <= 2 && redU.cubes >= 4) {
          attempt = "kmt";
          useEv = kmtU.evasive > 0;
        }
        eng.resolveBattleBreakaway(attempt, useEv);
        return { ok: true, action: "battle_breakaway" };
      }
      return { ok: false };
    }

    stepInitiative(eng) {
      const st = eng.state;
      const p = st.pendingInitiative;
      if (!p) return { ok: false };

      if (p.kind === "VforI") {
        const inactiveSide = p.activeSide === "red" ? "kmt" : "red";
        const inactPub = eng.getPublicSnapshot(inactiveSide);
        const justSplitOpp = String(p.reason || "").includes("拆分");
        const oppHasExposed = inactPub.enemyUnitsPublic.some((u) => !u.eliminated && !u.completed && u.revealed);
        const hasInactEv = inactPub.friendlyUnits.some((u) => !u.eliminated && !u.completed && u.evasive > 0);
        const spendEvasive = hasInactEv && (justSplitOpp || (oppHasExposed && inactPub.failureCount === 0));
        st.lastCommentary = {
          side: p.activeSide,
          doctrine: this.doctrineBySide[p.activeSide].name,
          core: "主動權爭奪",
          tacticTag: spendEvasive ? "迴避搶權" : "",
          actionName: "爭奪主動權",
          choiceText: spendEvasive
            ? `雙方擲紅藍單骰進行【爭奪主動權】，${inactiveSide === "red" ? "紅方" : "藍方"}消耗迴避標記全力搶權！`
            : "雙方擲紅藍單骰進行【爭奪主動權】，平手由原主動權方保留。",
          purposeText: justSplitOpp
            ? "對手剛分兵雙隊暴露，全力爭權以搶先乘虛痛擊或保權化霧！"
            : "力爭連續行動主導權，搶佔翻牌或隱匿先機。",
        };
        eng.resolveVforI({ spendEvasive });
        return { ok: true, action: "vfori" };
      }

      const side = p.deciderSide;
      const pub = eng.getPublicSnapshot(side);
      const doc = this.doctrineBySide[side];
      const isBreakoutStop = Boolean(p.extra && p.extra.breakoutUnitId);

      const myExposed = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed && u.revealed);
      const enemyExposed = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed && u.revealed);
      const hasDangerToHide = myExposed.some((u) => enemyExposed.some((e) => e.hex === u.hex));
      const nearFullWipe = ["red", "black", "blue", "white"].some((col) => {
        const mine = pub.friendlyUnits.filter((u) => u.color === col && !u.eliminated && !u.completed);
        return mine.length >= 2 && mine.filter((u) => u.revealed).length >= mine.length - 1;
      });
      const canFinishEnemy = myExposed.some((u) => enemyExposed.some((e) => e.hex === u.hex && u.cubes >= e.cubes));
      const rollProb = prob2d6AtLeast(9 - pub.failureCount);
      const shouldRoll = isBreakoutStop || hasDangerToHide || nearFullWipe || canFinishEnemy || pub.failureCount >= 2 || rollProb >= 0.42;

      const urgentSI = isBreakoutStop || hasDangerToHide || nearFullWipe || canFinishEnemy;
      const useLinBiao = shouldRoll && urgentSI && side === "red" && eng.canUseLeaderSkill("red", "林彪");
      const useDieTo6 =
        !useLinBiao &&
        shouldRoll &&
        urgentSI &&
        pub.failureCount <= 2 &&
        ((side === "red" && eng.canUseLeaderSkill("red", "朱德")) || (side === "kmt" && eng.canUseLeaderSkill("kmt", "吳奇偉")));

      st.lastCommentary = {
        side,
        doctrine: doc.name,
        core: this.coreBySide[side] === "tree" ? "樹搜索深思核心" : "規則戰術核心",
        tacticTag: useLinBiao || useDieTo6 ? "將領特技奪權" : nearFullWipe ? "搶權保霧" : "",
        actionName: useLinBiao ? "林彪特技奪權" : shouldRoll ? "發動奪權" : "放棄奪權換迴避",
        choiceText: useLinBiao
          ? "紅方果斷發動【林彪・神速先鋒】直接自動奪回主動權並獲迴避標記！"
          : useDieTo6
          ? `${side === "red" ? "紅方發動【朱德・總座督戰】" : "藍方發動【吳奇偉・急進猛攻】"}將奪權一骰直接改為 6 點全力搶權！`
          : shouldRoll
          ? `${side === "red" ? "紅方" : "藍方"}發動【奪取主動權】（失敗計數 ＋${pub.failureCount}，達 9 即搶權）！`
          : `${side === "red" ? "紅方" : "藍方"}評估奪權成功率偏低，選擇放棄奪權改領 1 枚迴避標記蓄勢。`,
        purposeText: isBreakoutStop
          ? "必須全力阻截紅軍亮牌戰略突圍！"
          : nearFullWipe
          ? "搶回主動權以便火速【隱匿佈霧】，保衛同色問號防線免遭全色清場！"
          : shouldRoll
          ? "趁失敗計數累積優勢搶回主動權發動反擊。"
          : "累積迴避標記以備後續山地野戰脫身。",
      };

      const evTarget = pub.friendlyUnits.find((u) => !u.eliminated && !u.completed);
      const spendEvasive =
        shouldRoll &&
        urgentSI &&
        !useLinBiao &&
        pub.friendlyUnits.some((u) => !u.eliminated && !u.completed && u.evasive > 0);
      eng.resolveSI(shouldRoll, evTarget ? evTarget.id : null, { useLinBiao, useDieTo6, spendEvasive });
      return { ok: true, action: "si" };
    }

    // ==================== ACTIVE PSYCHOLOGICAL INTERFERENCE MOVE BUILDERS (三步驟嚴格堆疊新規則) ====================

    /**
     * 計算本方自上次「行軍移動」以來已連續原地操作了幾次（完全讀取公開戰報 logs，零作弊！），
     * 用以消除電腦只顧原地互掃互蓋、不肯大踏步機動的呆滯毛病！
     */
    getNonMoveStreak(eng, side) {
      const logs = (eng.state && eng.state.logs) || [];
      let streak = 0;
      for (const l of logs) {
        if (l.side !== side) continue;
        if (l.tag === "行軍移動") break;
        if (
          [
            "實兵偵查",
            "空軍偵照",
            "滲透偵查",
            "偵查撲空",
            "截獲情報",
            "隱匿佈霧",
            "偵察佈哨",
            "主動翻牌",
            "回收空白",
            "將領特技",
            "擴紅籌糧",
            "保安團整補",
            "構築碉堡",
          ].includes(l.tag)
        ) {
          streak++;
        }
        if (streak >= 6) break;
      }
      return streak;
    }

    /**
     * 單獨調動一支「非問號面朝上（已翻開明牌真身）」編隊（嚴格不混帶任何問號或其他真身！）
     */
    buildRevealedUnitMoveCandidate(eng, pub, side, doc, u, goalHexes, nonMoveStreak) {
      const targetHex = this.pickBestTargetForReal(pub, eng, side, u, goalHexes);
      const enRevealed = pub.enemyUnitsPublic.filter((e) => !e.eliminated && !e.completed && e.revealed && e.hex);
      const strongerEnemyHere = enRevealed.find((e) => e.hex === u.hex && e.cubes > u.cubes * 1.15);

      let path = [];
      let tacticTag = side === "red" ? "明牌急進突圍" : "明牌強襲圍剿";
      let purposeText = "";

      if (strongerEnemyHere) {
        path = this.planFlankPath(eng, side, u.color, u.isSecurityCorps, u.hex, strongerEnemyHere.hex, targetHex, u.mp);
        tacticTag = "明牌脫離強敵";
        purposeText = `同格敵軍【${strongerEnemyHere.name}】兵力佔優，果斷單獨撤離明牌真身避免遭正面圍殲！`;
      } else if (targetHex && targetHex !== u.hex) {
        path = this.planPathToward(eng, side, u.color, u.isSecurityCorps, u.hex, targetHex, u.mp);
        purposeText =
          side === "red"
            ? `單獨調動明牌主力【${u.name}】大踏步挺進 ${root.INTEL_HELPERS.hexLabel(targetHex)} 搶佔戰略要點！`
            : `單獨調動明牌主力【${u.name}】向 ${root.INTEL_HELPERS.hexLabel(targetHex)} 強行收緊包圍圈或搶佔據點！`;
      }
      if (!path || path.length === 0) return null;

      const dest = path[path.length - 1];
      const scSt = eng.state.scenario.structured;
      const keyObjSet = new Set([
        ...(scSt.breakoutHexes || []),
        ...(scSt.rvHexes || []).filter((h) => !pub.markers.rvClaimed.has(h)),
        ...(scSt.goalCities || []).filter((h) => !pub.markers.cityClaimed[side].has(h)),
        ...(!pub.zhaxiDone && side === "red" ? ["1206"] : []),
      ]);
      const reachedObjective = keyObjSet.has(dest);
      const reachedRevealedEnemy = enRevealed.some((e) => e.hex === dest && u.cubes >= e.cubes * 0.85);
      const distGain = targetHex
        ? Math.max(0, root.INTEL_HELPERS.hexDistance(u.hex, targetHex) - root.INTEL_HELPERS.hexDistance(dest, targetHex))
        : 1;

      const streakBonus = nonMoveStreak >= 2 ? Math.min(16, (nonMoveStreak - 1) * 4.5) : 0;
      const score = Math.min(
        82,
        48 +
          Math.min(14, distGain * 4.5) +
          (reachedObjective ? 18 : 0) +
          (reachedRevealedEnemy ? 14 : 0) +
          (strongerEnemyHere ? 18 : 0) +
          streakBonus
      );

      return {
        kind: "move",
        tacticTag,
        score,
        tacticalGain: distGain * 6 + (reachedObjective ? 16 : 0) + (reachedRevealedEnemy ? 12 : 0),
        reachedObjective: reachedObjective || reachedRevealedEnemy,
        postHideEscape: false,
        actionName: "2. 行軍移動",
        choiceText: `宣告並單獨啟動明牌真身【${u.name}（移動力 ${u.mp}）】，由 ${root.INTEL_HELPERS.hexLabel(u.hex)} 急行至 ${root.INTEL_HELPERS.hexLabel(
          dest
        )} 並移交主動權！`,
        purposeText,
        exec: () => eng.executeMovePlan(u.color, u.id, [{ tokenId: `U:${u.id}`, path }]),
      };
    }

    /**
     * 為單一顏色之「問號面算子」生成嚴格合規之心理博弈行軍方案：
     *  - 嚴格只啟動同色問號算子（絕不混入已翻開真身！）；
     *  - 同起始格同時啟動之問號強制走完全相同路徑（同格堆疊同走）；
     *  - 欲拆開同格堆疊時，刻意只啟動其中一部分、其餘留在原格（抽兵金蟬脫殼）！
     */
    buildPsychologicalMoveCandidates(eng, pub, side, doc, col, colUnits, colCounters, nonMoveStreak, justHidColor) {
      const out = [];
      if (colCounters.length === 0) return out;

      // 問號僅能宣告尚未暴露之同色編隊；選移動力最高者讓全部已啟動問號統一獲得最佳步距！
      const declarableRaw = eng.getDeclarableUnitsForColor(side, col);
      const declarableUnits = declarableRaw
        .map((du) => colUnits.find((u) => u.id === du.id) || { ...du, mp: eng.getUnitMP(du) })
        .sort((a, b) => {
          if (b.mp !== a.mp) return b.mp - a.mp;
          return (b.isSecurityCorps ? 1 : 0) - (a.isSecurityCorps ? 1 : 0);
        });
      const decl = declarableUnits[0];
      if (!decl) return out;

      const goalHexes = this.getStrategicGoalsForSide(pub, eng, side);
      const decoyHexes = this.getDecoyTargetsForSide(pub, eng, side);
      const colName = root.INTEL_HELPERS.COLOR_META[col].name;
      const scSt = eng.state.scenario.structured;
      const keyObjSet = new Set([
        ...(scSt.breakoutHexes || []),
        ...(scSt.rvHexes || []).filter((h) => !pub.markers.rvClaimed.has(h)),
        ...(scSt.goalCities || []).filter((h) => !pub.markers.cityClaimed[side].has(h)),
        ...(!pub.zhaxiDone && side === "red" ? ["1206"] : []),
      ]);
      const postHideEscape = justHidColor === col;
      const postHideBonus = postHideEscape ? 12 : 0;
      const streakBonus = nonMoveStreak >= 2 ? Math.min(18, (nonMoveStreak - 1) * 5) : 0;

      // Group same-color `?` counters by starting hex!
      const byHex = new Map();
      for (const c of colCounters) {
        if (!byHex.has(c.hex)) byHex.set(c.hex, []);
        byHex.get(c.hex).push(c);
      }

      // Enemy hot hexes for recon synergy & decoy avoidance
      const enemyHotHexes = [];
      const seenEnH = new Set();
      for (const ec of pub.enemyCountersPublic) {
        if (seenEnH.has(ec.hex)) continue;
        seenEnH.add(ec.hex);
        const cntInHex = pub.enemyCountersPublic.filter((x) => x.hex === ec.hex).length;
        const maxProb = Math.max(
          ...pub.enemyCountersPublic.filter((x) => x.hex === ec.hex).map((x) => this.estimateEnemyCounterRealProb(pub, x, eng))
        );
        const curFriendlyInHex =
          pub.friendlyCounters.filter((f) => f.hex === ec.hex).length +
          pub.friendlyUnits.filter((u) => u.revealed && !u.eliminated && !u.completed && u.hex === ec.hex).length;
        const value = maxProb * 14 + cntInHex * 3.5 + (ec.intel ? 5 : 0) - curFriendlyInHex * 2;
        enemyHotHexes.push({ hex: ec.hex, cntInHex, maxProb, value });
      }
      enemyHotHexes.sort((a, b) => b.value - a.value);

      const enemyOccupied = new Set([
        ...pub.enemyCountersPublic.map((e) => e.hex),
        ...pub.enemyUnitsPublic.filter((e) => e.revealed && e.hex).map((e) => e.hex),
      ]);
      const safeDecoys = decoyHexes.filter((dh) => !enemyOccupied.has(dh));
      const baitPool = safeDecoys.length > 0 ? safeDecoys : decoyHexes;

      // Helper: verify & emit legal per-hex stack plans (members in same hex share ONE identical path!)
      const pushStack = (plans, members, path) => {
        if (!path || path.length === 0 || !members || members.length === 0) return;
        for (const m of members) plans.push({ tokenId: m.id, path });
      };

      // ---- 方案一：【主力大踏步機動／異格多路推進】（核心行軍主力：整疊帶霧進軍目標＋異格空白同步拉網／佯動！） ----
      {
        const plans = [];
        let totalProgress = 0;
        let reachedObj = false;
        let reachedEnemySyn = false;
        let groupsActivated = 0;
        const usedBaits = new Set();

        for (const [hx, list] of byHex.entries()) {
          const realHere = list.find((c) => c.isReal);
          if (realHere) {
            const ru = colUnits.find((u) => u.id === realHere.realUnitId);
            const tgt = this.pickBestTargetForReal(pub, eng, side, ru || decl, goalHexes);
            if (tgt && tgt !== hx) {
              const path = this.planPathToward(eng, side, col, decl.isSecurityCorps, hx, tgt, decl.mp);
              if (path.length > 0) {
                const dest = path[path.length - 1];
                // 同格若有 ≥2 枚，整疊一起帶霧推進（保護真身免遭單枚＋3掃雷）；若已達 4 枚超厚疊，可留 1 空白守原地！
                const movers = list.length >= 4 ? list.slice(0, list.length - 1) : list;
                pushStack(plans, movers, path);
                groupsActivated++;
                const dGain = Math.max(
                  0,
                  root.INTEL_HELPERS.hexDistance(hx, tgt) - root.INTEL_HELPERS.hexDistance(dest, tgt)
                );
                totalProgress += Math.max(1, dGain);
                if (keyObjSet.has(dest)) reachedObj = true;
                if (enemyOccupied.has(dest)) reachedEnemySyn = true;
              }
            }
          } else {
            // Pure blank hex: march toward enemy hot hex (for ground recon +1) OR unoccupied decoy objective!
            let tgt = null;
            if (enemyHotHexes.length > 0 && (side === "kmt" || eng.rng() < 0.55)) {
              let bestEH = null;
              let bestS = -1e9;
              for (const eh of enemyHotHexes.slice(0, 4)) {
                if (eh.hex === hx) continue;
                const d = root.INTEL_HELPERS.hexDistance(hx, eh.hex);
                const s = eh.value - d * 2.2;
                if (s > bestS) {
                  bestS = s;
                  bestEH = eh;
                }
              }
              if (bestEH) tgt = bestEH.hex;
            }
            if (!tgt) {
              tgt = baitPool.find((dh) => !usedBaits.has(dh) && dh !== hx) || baitPool.find((dh) => dh !== hx);
              if (tgt) usedBaits.add(tgt);
            }
            if (tgt && tgt !== hx) {
              const path = this.planPathToward(eng, side, col, decl.isSecurityCorps, hx, tgt, decl.mp);
              if (path.length > 0) {
                const dest = path[path.length - 1];
                pushStack(plans, list, path);
                groupsActivated++;
                totalProgress += 0.8;
                if (enemyOccupied.has(dest)) reachedEnemySyn = true;
              }
            }
          }
        }

        if (plans.length > 0) {
          const score = Math.min(
            82,
            49 +
              Math.min(16, totalProgress * 4.2) +
              (reachedObj ? 16 : 0) +
              (reachedEnemySyn ? 5 : 0) +
              postHideBonus +
              streakBonus
          );
          out.push({
            kind: "move",
            tacticTag: postHideEscape ? "佈霧疾退轉移" : side === "red" ? "穿插推進" : "合圍挺進",
            score,
            tacticalGain: totalProgress * 6 + (reachedObj ? 14 : 0),
            reachedObjective: reachedObj,
            postHideEscape,
            actionName: "2. 行軍移動",
            choiceText: `宣告${colName}「${decl.name}（移動力 ${decl.mp}）」，啟動 ${plans.length} 枚問號（${groupsActivated} 組堆疊／單位）大踏步機動並移交主動權！`,
            purposeText: postHideEscape
              ? "剛完成隱匿佈霧立刻整疊撤離原格，讓對手無法憑記憶鎖定真身所在！"
              : side === "red"
              ? "整疊帶霧高速穿插戰略要點與渡口，同時以異格空白分路干擾國軍判斷！"
              : "調遣主力問號堆疊大踏步向紅軍高嫌疑區與戰略渡口收緊合圍網！",
            exec: () => eng.executeMovePlan(col, decl.id, plans),
          });
        }
      }

      // ---- 方案二：【抽兵金蟬脫殼（同格刻意只啟動部分、留其餘在原格合法拆堆！）】 ----
      const mixedHexEntry = [...byHex.entries()].find(([, list]) => list.some((c) => c.isReal) && list.some((c) => !c.isReal));
      if (mixedHexEntry) {
        const [mHex, mList] = mixedHexEntry;
        const realInM = mList.find((c) => c.isReal);
        const blanksInM = mList.filter((c) => !c.isReal);
        const ru = colUnits.find((u) => u.id === realInM.realUnitId);
        const realGoal = this.pickBestTargetForReal(pub, eng, side, ru || decl, goalHexes);

        // 兩種合法拆堆模式（嚴防把真身剝光成孤單 1 枚問號送進敵軍空偵／＋3 掃雷射程！）：
        // 模式甲：同格有 ≥2 空白（總計 ≥3 枚）或目的地安全無空偵／無敵逼近時，抽出真身（優先帶 1 空白掩護！）滑向要點，留剩餘空白守原格！
        // 模式乙：若同格僅 1 真＋1 空且處於威脅地帶，改為只抽出空白或不動真身，避免真身孤單露餡！
        const realPathCand =
          realGoal && realGoal !== mHex ? this.planPathToward(eng, side, col, decl.isSecurityCorps, mHex, realGoal, decl.mp) : [];
        const realDest = realPathCand.length > 0 ? realPathCand[realPathCand.length - 1] : null;
        const destUnderAir =
          side === "red" && realDest && HEXES[realDest] && !HEXES[realDest].fog && eng.isWithinAirRange(realDest);
        const destNearEnemy =
          realDest &&
          (pub.enemyCountersPublic.some((ec) => root.INTEL_HELPERS.hexDistance(ec.hex, realDest) <= 1) ||
            pub.enemyUnitsPublic.some((eu) => eu.revealed && eu.hex && root.INTEL_HELPERS.hexDistance(eu.hex, realDest) <= 2));
        const safeToSlipReal =
          realPathCand.length > 0 &&
          (blanksInM.length >= 2 || (keyObjSet.has(realDest) && !destNearEnemy) || (!destUnderAir && !destNearEnemy));

        const plans = [];
        let reachedObj = false;
        let descMove = "";

        if (safeToSlipReal && (!realGoal || root.INTEL_HELPERS.hexDistance(mHex, realGoal) >= 2 || keyObjSet.has(realDest))) {
          const movers = blanksInM.length >= 2 ? [realInM, blanksInM[0]] : [realInM];
          pushStack(plans, movers, realPathCand);
          if (keyObjSet.has(realDest)) reachedObj = true;
          descMove = `自 ${root.INTEL_HELPERS.hexLabel(mHex)} 刻意只抽出 ${movers.length} 枚問號（留 ${
            mList.length - movers.length
          } 枚在原格守空城）暗渡至 ${root.INTEL_HELPERS.hexLabel(realDest)}`;
        } else if (blanksInM.length >= 2 || (!destUnderAir && !destNearEnemy)) {
          const baitTgt = baitPool.find((dh) => dh !== mHex) || (enemyHotHexes[0] && enemyHotHexes[0].hex);
          if (baitTgt && baitTgt !== mHex) {
            const bPath = this.planPathToward(eng, side, col, decl.isSecurityCorps, mHex, baitTgt, decl.mp);
            if (bPath.length > 0) {
              // 至少留 1 枚空白護住原格真身（若同格 ≥2 空才抽 1～多枚出擊）
              const sendBlanks = blanksInM.length >= 2 ? blanksInM.slice(0, blanksInM.length - 1) : blanksInM;
              pushStack(plans, sendBlanks, bPath);
              descMove = `自 ${root.INTEL_HELPERS.hexLabel(mHex)} 刻意只抽出 ${sendBlanks.length} 枚空白問號直撲 ${root.INTEL_HELPERS.hexLabel(
                bPath[bPath.length - 1]
              )} 誘敵，真身留守原格玩燈下黑`;
            }
          }
        }

        // 異格其他問號亦同步獨立機動！
        for (const [hx, list] of byHex.entries()) {
          if (hx === mHex) continue;
          const rOther = list.find((c) => c.isReal);
          const tgt = rOther
            ? this.pickBestTargetForReal(pub, eng, side, colUnits.find((u) => u.id === rOther.realUnitId) || decl, goalHexes)
            : baitPool.find((dh) => dh !== hx);
          if (tgt && tgt !== hx) {
            const p = this.planPathToward(eng, side, col, decl.isSecurityCorps, hx, tgt, decl.mp);
            if (p.length > 0) pushStack(plans, list, p);
          }
        }

        if (plans.length > 0 && descMove) {
          const score = Math.min(
            80,
            (46 + (reachedObj ? 16 : 5) + (postHideEscape ? 12 : 3)) * (doc.decoySpread || 1) + streakBonus
          );
          out.push({
            kind: "move",
            tacticTag: "抽兵金蟬脫殼",
            score,
            tacticalGain: 14 + (reachedObj ? 12 : 0),
            reachedObjective: reachedObj,
            postHideEscape,
            actionName: "2. 行軍移動",
            choiceText: `【抽兵金蟬脫殼】宣告${colName}「${decl.name}」，${descMove}（下輪異格即全面分流）！`,
            purposeText: "善用同格不必全選規則刻意只抽部分算子出擊、其餘留原格充當誘餌，合法拆開堆疊迷惑對手！",
            exec: () => eng.executeMovePlan(col, decl.id, plans),
          });
        }
      }

      // ---- 方案三：【厚霧整疊護盾】（真身受空偵或敵軍逼近威脅時，異格空白合流真身格，或整疊退入山霧／掩體！） ----
      const realCounters = colCounters.filter((c) => c.isReal);
      if (realCounters.length > 0 && colCounters.length >= 2) {
        let endangered = null;
        let maxDanger = 0;
        for (const rc of realCounters) {
          const stackNow = pub.friendlyCounters.filter((f) => f.hex === rc.hex).length;
          if (stackNow >= 5) continue;
          const hObj = HEXES[rc.hex];
          const underAir = side === "red" && hObj && !hObj.fog && eng.isWithinAirRange(rc.hex);
          const nearEnemy =
            pub.enemyCountersPublic.some((ec) => root.INTEL_HELPERS.hexDistance(ec.hex, rc.hex) <= 2) ||
            pub.enemyUnitsPublic.some((eu) => eu.revealed && eu.hex && root.INTEL_HELPERS.hexDistance(eu.hex, rc.hex) <= 2);
          const danger = (rc.intel ? 14 : 0) + (underAir ? 10 : 0) + (nearEnemy ? 8 : 0) + (4 - stackNow) * 2;
          if (danger > maxDanger && (underAir || nearEnemy || rc.intel)) {
            maxDanger = danger;
            endangered = rc;
          }
        }

        if (endangered) {
          const ru = colUnits.find((u) => u.id === endangered.realUnitId);
          const goal = this.pickBestTargetForReal(pub, eng, side, ru || decl, goalHexes);
          const endStack = byHex.get(endangered.hex) || [endangered];
          const plans = [];
          let rallyHex = endangered.hex;
          if (goal && goal !== endangered.hex) {
            const rPath = this.planPathToward(eng, side, col, decl.isSecurityCorps, endangered.hex, goal, decl.mp);
            if (rPath.length > 0) {
              pushStack(plans, endStack, rPath);
              rallyHex = rPath[rPath.length - 1];
            }
          }
          let joinedCount = endStack.length;
          for (const [hx, list] of byHex.entries()) {
            if (hx === endangered.hex) continue;
            if (list.some((c) => c.isReal)) continue; // Don't pull another real unit off mission
            const bPath = this.planPathToward(eng, side, col, decl.isSecurityCorps, hx, rallyHex, decl.mp);
            if (bPath.length > 0 && bPath[bPath.length - 1] === rallyHex) {
              pushStack(plans, list, bPath);
              joinedCount += list.length;
            }
          }
          if (plans.length > 0 && joinedCount >= 2) {
            const projectedMod = Math.max(-3, 4 - joinedCount);
            const score = Math.min(
              82,
              (46 + Math.min(15, maxDanger * 0.6) + joinedCount * 3) * (doc.shieldW || 1) + postHideBonus + streakBonus
            );
            out.push({
              kind: "move",
              tacticTag: "厚霧整疊護盾",
              score,
              tacticalGain: maxDanger + joinedCount * 4,
              reachedObjective: keyObjSet.has(rallyHex),
              postHideEscape,
              actionName: "2. 行軍移動",
              choiceText: `【厚霧整疊護盾】宣告${colName}「${decl.name}」，集結 ${plans.length} 枚問號會師 ${root.INTEL_HELPERS.hexLabel(
                rallyHex
              )}（同格疊成 ${joinedCount} 枚問號）！`,
              purposeText: `真身面臨空偵或敵軍逼近，將問號整疊推進並調集鄰近空白合流掩護，把敵軍單格偵查壓低至 ${
                projectedMod >= 0 ? "+" : ""
              }${projectedMod}！`,
              exec: () => eng.executeMovePlan(col, decl.id, plans),
            });
          }
        }
      }

      // ---- 方案四：【空白拉網助搜】（以純空白所在格整疊壓進敵方厚霧格白賺同格己方 ＋1！） ----
      const pureBlankHexes = [...byHex.entries()].filter(([, list]) => list.every((c) => !c.isReal));
      const thickEnemyHexes = enemyHotHexes.filter((eh) => eh.cntInHex >= 2);
      if (pureBlankHexes.length > 0 && thickEnemyHexes.length > 0) {
        const plans = [];
        let swarmCount = 0;
        let swarmTarget = thickEnemyHexes[0].hex;
        for (const [hx, list] of pureBlankHexes) {
          let bestEH = null;
          let bestS = -1e9;
          for (const eh of thickEnemyHexes.slice(0, 3)) {
            if (eh.hex === hx) continue;
            const d = root.INTEL_HELPERS.hexDistance(hx, eh.hex);
            const s = eh.value - d * 2.5;
            if (s > bestS) {
              bestS = s;
              bestEH = eh;
            }
          }
          if (bestEH) {
            const p = this.planPathToward(eng, side, col, decl.isSecurityCorps, hx, bestEH.hex, decl.mp);
            if (p.length > 0 && p[p.length - 1] === bestEH.hex) {
              pushStack(plans, list, p);
              swarmCount += list.length;
              swarmTarget = bestEH.hex;
            }
          }
        }
        if (plans.length > 0 && swarmCount >= 1) {
          const score = Math.min(76, (45 + swarmCount * 5.5) * (doc.swarmW || 1) + streakBonus);
          out.push({
            kind: "move",
            tacticTag: "空白拉網助搜",
            score,
            tacticalGain: swarmCount * 8,
            reachedObjective: false,
            postHideEscape: false,
            actionName: "2. 行軍移動",
            choiceText: `【空白拉網助搜】宣告${colName}「${decl.name}」，派 ${swarmCount} 枚空白問號壓進 ${root.INTEL_HELPERS.hexLabel(
              swarmTarget
            )} 敵方厚霧格並移交主動權！`,
            purposeText: `調動純空白問號壓進敵方厚霧格白賺「同格己方算子 ＋${swarmCount}」，替主力撬開敵霧！`,
            exec: () => eng.executeMovePlan(col, decl.id, plans),
          });
        }
      }

      return out;
    }

    enumerateCandidates(eng, pub, side, doc, core) {
      const candidates = [];
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const enRevealed = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed && u.revealed);
      const nonMoveStreak = this.getNonMoveStreak(eng, side);
      const topLog = eng.state.logs[0];
      let justHidColor = null;
      if (topLog && topLog.tag === "隱匿佈霧" && topLog.side === side) {
        const hidUnit = myLiving.find((u) => String(topLog.html || "").includes(u.name));
        if (hidUnit) justHidColor = hidUnit.color;
      }

      // ---- 0. 將領特技（嚴格零作弊，僅依公開狀態 pub 擇機發動，多數免費保留主動權！） ----
      const lastLogTop = eng.state.logs[0];
      const justUsedSkill = lastLogTop && lastLogTop.tag === "將領特技" && lastLogTop.side === side;
      if (!justUsedSkill && pub.leaderUses) {
        const buffs = pub.leaderBuffs || {};
        const availSkills = eng.getAvailableLeaderSkills(side).filter((s) => s.uses > 0);
        const hasLegalReconNow =
          eng.getLegalGroundReconTargets(side).length > 0 ||
          (side === "kmt" && eng.getLegalAirReconTargets().length > 0) ||
          eng.getLegalInfiltrateTargets(side).length > 0;
        const hasLegalEngageNow = eng.getLegalEngagePairs(side).length > 0;
        const myExposedNow = myLiving.filter((u) => u.revealed);

        for (const sk of availSkills) {
          const ln = sk.leaderName;
          const t = sk.leader.skillType;
          const u = sk.unit ? myLiving.find((x) => x.id === sk.unit.id) : null;

          if (t === "all_hide" && myExposedNow.length >= 2) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 86,
              actionName: `將領特技：${ln}`,
              choiceText: `發動總部特技【${ln}・${sk.leader.skillName}】，令全軍 ${myExposedNow.length} 支暴露縱隊一次蓋回問號補霧（保留主動權）！`,
              purposeText: "一口氣挽救多路暴露縱隊並全面補滿迷霧防線，免遭敵軍全色清場。",
              exec: () => eng.actionUseLeaderSkill(ln),
            });
          } else if (t === "auto_boats" && u) {
            const h = HEXES[u.hex];
            let lockEk = null;
            if (h) {
              for (const nb of h.nb || []) {
                const ek = root.INTEL_HELPERS.edgeKey(u.hex, nb);
                if (FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
                  lockEk = ek;
                  break;
                }
              }
            }
            if (lockEk) {
              candidates.push({
                kind: "leader_skill",
                tacticTag: "將領特技",
                score: 94,
                actionName: `將領特技：${ln}`,
                choiceText: `發動【陳賡・奇襲奪船】於 ★${FERRIES[lockEk].name} 閃電奪船成功並保留主動權！`,
                purposeText: "免觸發對手奪權直接打開跨江通道，立刻繼續突圍推進！",
                exec: () => eng.actionUseLeaderSkill("陳賡", { edgeKey: lockEk }),
              });
            }
          } else if ((t === "reveal_intel" || t === "xue_net") && pub.enemyCountersPublic.some((c) => !c.intel)) {
            const byH = new Map();
            for (const c of pub.enemyCountersPublic) if (!c.intel) byH.set(c.hex, (byH.get(c.hex) || 0) + 1);
            const bestHex = [...byH.entries()].sort((a, b) => b[1] - a[1])[0][0];
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 77,
              actionName: `將領特技：${ln}`,
              choiceText: `發動【${ln}・${sk.leader.skillName}】遠程破密，鎖定 ${root.INTEL_HELPERS.hexLabel(bestHex)} 敵方問號掛上「情報」標記（保留主動權）！`,
              purposeText: "零風險遠程掛上 ＋2 情報標記（薛岳再疊 ＋2 偵查），大幅提高緊接掃雷命中率！",
              exec: () => eng.actionUseLeaderSkill(ln, { targetHex: bestHex }),
            });
          } else if (t === "mao_scheme" && (hasLegalReconNow || (u && u.revealed) || pub.actionCount >= 4)) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 79,
              actionName: `將領特技：${ln}`,
              choiceText: "發動【毛澤東・四渡奇謀】！紅軍下次偵查 ＋2 且壓制敵下次偵查 −2（保留主動權）！",
              purposeText: "強化己方破霧精度同時干擾國軍圍剿偵查，擴大情報落差。",
              exec: () => eng.actionUseLeaderSkill("毛澤東"),
            });
          } else if (t === "attack_plus2" && (hasLegalReconNow || hasLegalEngageNow) && !(buffs.reconPlus2 && buffs.reconPlus2[side])) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 76,
              actionName: `將領特技：${ln}`,
              choiceText: `發動【${ln}・${sk.leader.skillName}】！為即將展開的偵查掃雷／山地野戰注入額外 ＋2 猛攻加值（保留主動權）！`,
              purposeText: "搭配緊接而來的關鍵掃雷或圍殲一舉擊破敵陣！",
              exec: () => eng.actionUseLeaderSkill(ln),
            });
          } else if (t === "die_to_6" && (hasLegalReconNow || hasLegalEngageNow) && !(buffs.dieTo6 && buffs.dieTo6[side])) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 75,
              actionName: `將領特技：${ln}`,
              choiceText: `發動【${ln}・${sk.leader.skillName}】！下一次關鍵掃雷或野戰交火其中一骰直接改為 6 點（保留主動權）！`,
              purposeText: "確保關鍵檢定穩定過關甚至衝出 11 以上保權連打！",
              exec: () => eng.actionUseLeaderSkill(ln),
            });
          } else if (t === "decoy_lure" && u && pub.enemyCountersPublic.some((c) => root.INTEL_HELPERS.hexDistance(u.hex, c.hex) <= 3)) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 75,
              actionName: `將領特技：${ln}`,
              choiceText: "發動【羅炳輝・烏江空城計】！暗中多投入 1 枚額外疑兵問號並標記 3 格內最近敵軍情報（保留主動權）！",
              purposeText: "加厚問號迷霧誘餌並同步反標國軍追兵情報！",
              exec: () => eng.actionUseLeaderSkill("羅炳輝"),
            });
          } else if (t === "free_ambush" && u) {
            const canAmb =
              enRevealed.some((e) => e.hex === u.hex) || pub.enemyCountersPublic.some((c) => c.hex === u.hex);
            if (canAmb) {
              candidates.push({
                kind: "leader_skill",
                tacticTag: "將領特技",
                score: 83,
                actionName: `將領特技：${ln}`,
                choiceText: "發動【徐策・竹海伏擊】對同格敵軍發起奇襲！",
                purposeText: "善用川南游擊隊伏擊專長，零戰損削弱或破霧同格敵軍！",
                exec: () => eng.actionUseLeaderSkill("徐策"),
              });
            }
          } else if (t === "sabotage_river" && u && pub.enemyCountersPublic.some((c) => root.INTEL_HELPERS.hexDistance(u.hex, c.hex) <= 2)) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 72,
              actionName: `將領特技：${ln}`,
              choiceText: "發動【黔北支隊・拆橋擾敵】砍斷渡索阻敵 −1 移動力並掛情報（保留主動權）！",
              purposeText: "遲滯國軍合圍步調並同步標記周邊藍方問號。",
              exec: () => eng.actionUseLeaderSkill("黔北支隊"),
            });
          } else if ((t === "boost_mp2" || (t === "lin_biao" && pub.actionCount >= 6)) && u && !buffs.mpBoostUnitId && !hasLegalEngageNow) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 64,
              actionName: `將領特技：${ln}`,
              choiceText: `發動【${ln}・${sk.leader.skillName}】令【${u.name}】本輪移動力額外 ＋2 點（保留主動權）！`,
              purposeText: "為即將展開的長途奔襲或穿插合圍爭取關鍵步距。",
              exec: () => eng.actionUseLeaderSkill(ln),
            });
          } else if (t === "clear_intel" && u && pub.friendlyCounters.some((c) => c.hex === u.hex && c.intel)) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 78,
              actionName: `將領特技：${ln}`,
              choiceText: "發動【孫渡・輕騎脫困】瞬間抹除同格「情報」標記並獲迴避（保留主動權）！",
              purposeText: "徹底切斷敵方 ＋2 遠程掃雷鎖定，保住滇軍迷霧安全。",
              exec: () => eng.actionUseLeaderSkill("孫渡"),
            });
          } else if (t === "evade_token" && u && (u.revealed || pub.enemyCountersPublic.some((c) => root.INTEL_HELPERS.hexDistance(u.hex, c.hex) <= 2))) {
            candidates.push({
              kind: "leader_skill",
              tacticTag: "將領特技",
              score: 72,
              actionName: `將領特技：${ln}`,
              choiceText: "發動【王家烈・黔軍急退】領取迴避機動標記並就地隱蔽保命（保留主動權）！",
              purposeText: "防範雙槍黔軍在山戰中吃虧，預備迴避撤出手段。",
              exec: () => eng.actionUseLeaderSkill("王家烈"),
            });
          } else if (t === "river_block" && u) {
            const h = HEXES[u.hex];
            const adjBoat = h && (h.nb || []).some((nb) => pub.markers.boats.has(root.INTEL_HELPERS.edgeKey(u.hex, nb)));
            const nearRed = pub.enemyCountersPublic.some((c) => !c.intel && root.INTEL_HELPERS.hexDistance(u.hex, c.hex) <= 2);
            if (adjBoat || nearRed) {
              candidates.push({
                kind: "leader_skill",
                tacticTag: "將領特技",
                score: adjBoat ? 84 : 71,
                actionName: `將領特技：${ln}`,
                choiceText: `發動【${ln}・${sk.leader.skillName}】${adjBoat ? "焚船重新封鎖江岸" : "沿江戒嚴標記周邊紅軍問號"}（保留主動權）！`,
                purposeText: adjBoat ? "切斷紅軍已奪之渡江通道！" : "擴大江防情報網鎖定紅軍動向！",
                exec: () => eng.actionUseLeaderSkill(ln),
              });
            }
          }
        }
      }

      // ---- 1. ACTION 8: 亮牌宣告（佔領要點 / 戰略突圍） ----
      for (const obj of eng.getLegalObjectiveActions(side)) {
        const u = myLiving.find((x) => x.id === obj.unitId);
        if (!u) continue;
        const enemySameHex = enRevealed.some((e) => e.hex === u.hex && e.cubes > u.cubes);
        let score = obj.type === "breakout" ? 96 : obj.type === "directive" ? 86 : 74;
        score *= doc.objW || 1;
        if (enemySameHex) score -= 24;
        candidates.push({
          kind: "objective",
          tacticTag: "時機成熟亮牌",
          score,
          actionName: "8. 亮牌宣告",
          choiceText: `令【${u.name}】${obj.label}！`,
          purposeText: "確認周邊威脅可控，果斷主動亮出真身收割關鍵戰略勝利分。",
          exec: () => eng.actionDeclareObjective(obj.unitId, obj.type),
        });
      }

      // ---- 2. ACTION 5: 圍殲交戰（限雙方皆已翻開真身且同格；紅軍亦會精算勝算強攻機場警備團！） ----
      for (const pair of eng.getLegalEngagePairs(side)) {
        const att = pair.attacker;
        const def = pair.defender;
        if (pair.isAirbaseAssault) {
          // 評估紅軍強攻國軍機場警備團（藍 2～3 塊＋城防掩護 −1）：
          // 1～2 塊小分隊硬碰藍警備團送頭必避；黑游擊 3～4 塊打 2 塊小城（瀘州／宜賓）或正規 4+ 塊攻城才果斷出手！
          const kmtFieldHere = enRevealed.some((e) => e.hex === def.hex && e.cubes >= 3);
          if (kmtFieldHere) continue;
          const effAtt = att.color === "black" ? att.cubes * 0.72 : att.cubes;
          const neededEff = def.cubes >= 3 ? 3.5 : 2.1;
          if (effAtt < neededEff) continue;
          const uncapturedBonus = !(pub.markers.airbaseCaptured && pub.markers.airbaseCaptured.has(def.hex)) ? 14 : 4;
          const redNearAir =
            pub.friendlyCounters.filter((c) => root.INTEL_HELPERS.hexDistance(c.hex, def.hex) <= 3).length +
            myLiving.filter((u) => u.revealed && root.INTEL_HELPERS.hexDistance(u.hex, def.hex) <= 3).length;
          const score = Math.min(88, (54 + (effAtt / Math.max(1, def.cubes)) * 12 + uncapturedBonus + Math.min(10, redNearAir * 2)) * (doc.aggro || 1));
          candidates.push({
            kind: "engage",
            tacticTag: att.color === "black" ? "游擊奇襲機場" : att.isSplitDetachment ? "分兵強奪機場" : "主力攻克機場",
            score,
            advantage: effAtt >= def.cubes * 1.15,
            actionName: "5. 圍殲交戰",
            choiceText: `令【${att.name}（${att.cubes}塊）】${pair.willRevealAttacker ? "主動亮牌" : ""}於 ${root.INTEL_HELPERS.hexLabel(def.hex)} 強攻【${def.name}（🟦×${def.cubes}）】！`,
            purposeText: "擊潰機場預設藍軍警備守軍即可佔領城市並癱瘓機場起降，徹底解除周邊空偵與空襲威脅！",
            exec: () => eng.actionEngage(att.id, def.id),
          });
          continue;
        }
        const ratio = att.cubes / Math.max(1, def.cubes);
        if (ratio < 0.55) continue;
        const oppOtherHidden = pub.enemyUnitsPublic.filter(
          (u) => u.color === def.color && !u.eliminated && !u.completed && !u.revealed
        );
        const oppOtherMaxMP = oppOtherHidden.length > 0 ? Math.max(...oppOtherHidden.map((u) => u.mp)) : 0;
        const killsSpeedUmbrella = oppOtherHidden.length > 0 && def.mp > oppOtherMaxMP;
        const score = (62 + ratio * 22 + (def.cubes <= 3 ? 16 : 0) + (killsSpeedUmbrella ? 8 : 0)) * (doc.aggro || 1);
        candidates.push({
          kind: "engage",
          tacticTag: killsSpeedUmbrella ? "斬草除根斷傘" : "",
          score,
          advantage: ratio >= 1.0,
          actionName: "5. 圍殲交戰",
          choiceText: `以已暴露真身【${att.name}（${att.cubes}塊）】對同格敵方真身【${def.name}（${def.cubes}塊）】發動【圍殲交戰】！`,
          purposeText: killsSpeedUmbrella
            ? "徹底消滅剛暴露的敵方輕裝高速編隊，使其再也無法蓋回問號重張高速宣告傘！"
            : "敵方真身已暴露且我方兵力佔優，果斷發起山地梯隊圍殲擴大戰果！",
          exec: () => eng.actionEngage(att.id, def.id),
        });
      }

      // ---- 3. ACTION 1: 隱匿佈霧（嚴格僅動用本隊儲備空白！）＆ ACTION 9: 主動翻牌（翻真身強攻／示牌收空白，皆保權！） ----
      const lastLog = eng.state.logs[0];
      const justHid = lastLog && lastLog.tag === "隱匿佈霧" && lastLog.side === side;
      let flipsInRow = 0;
      for (const l of eng.state.logs) {
        if (l.side === side && (l.tag === "主動翻牌" || l.tag === "回收空白")) flipsInRow++;
        else break;
      }

      // 3A-1. 【9. 主動翻牌（翻開真身留駐原格）】：
      //   ① 當己方隱藏真身與「已暴露之弱敵」同格時，先主動翻開真身（保留主動權）➔ 緊接下一步立刻【5. 圍殲交戰】痛擊！
      //   ② 當紅軍隱藏真身站在「守軍已歸零、無國軍明牌」之機場城時，主動翻開真身立即接管並癱瘓機場！
      if (flipsInRow < 2 && !justHid) {
        const flipOpts = eng.getLegalFlipOwnCounterOptions(side);
        for (const opt of flipOpts) {
          if (!opt.isReal || !opt.realUnit) continue;
          const ru = opt.realUnit;
          const beatableOpp = enRevealed.find((e) => e.hex === ru.hex && ru.cubes >= e.cubes * 0.9);
          if (beatableOpp) {
            const ratio = ru.cubes / Math.max(1, beatableOpp.cubes);
            candidates.push({
              kind: "flip_own_real",
              tacticTag: "主動亮牌伏擊",
              score: Math.min(86, (64 + ratio * 16 + (beatableOpp.cubes <= 3 ? 12 : 0)) * (doc.aggro || 1)),
              actionName: "9. 主動翻牌",
              choiceText: `於 ${root.INTEL_HELPERS.hexLabel(ru.hex)} 發動【9. 主動翻牌】令【${ru.name}（${ru.cubes}塊）】明牌現形（保留主動權）！`,
              purposeText: `同格敵軍【${beatableOpp.name}（${beatableOpp.cubes}塊）】已暴露且我方兵力佔優，先主動亮牌保權、緊接發起【5. 圍殲交戰】！`,
              exec: () => eng.actionFlipOwnCounter(opt.counter.id),
            });
          } else if (
            side === "red" &&
            (DATA.meta.airbases || []).includes(ru.hex) &&
            eng.isAirbaseActive(ru.hex) &&
            !enRevealed.some((e) => e.hex === ru.hex)
          ) {
            const g = pub.airbaseGarrisons && pub.airbaseGarrisons[ru.hex];
            if (!g || g.eliminated || g.cubes <= 0) {
              candidates.push({
                kind: "flip_own_real",
                tacticTag: "主動亮牌控場",
                score: 80,
                actionName: "9. 主動翻牌",
                choiceText: `於 ${root.INTEL_HELPERS.hexLabel(ru.hex)} 發動【9. 主動翻牌】令【${ru.name}】明牌坐鎮機場城（保留主動權）！`,
                purposeText: "該機場警備守軍已清且無國軍抗衡，主動亮出紅軍真身留駐即可立即癱瘓機場！",
                exec: () => eng.actionFlipOwnCounter(opt.counter.id),
              });
            }
          }
        }
      }

      // 3A-2. 【9. 主動翻牌（公開示牌回收空白）】：當某支已暴露縱隊準備翻回問號面但本隊儲備為 0（或受威脅真身缺掩護）時，
      //       把遠方孤立無用（不在友軍真身同格、亦不在敵軍問號同格）的空白公開示牌收回給該隊，保留主動權緊接蓋霧！
      if (flipsInRow < 2 && !justHid) {
        const recallOpts = eng.getLegalRecallBlankOptions(side);
        if (recallOpts.length > 0) {
          const enemyQHexes = new Set(pub.enemyCountersPublic.map((ec) => ec.hex));
          const friendlyRealHexes = new Set(myLiving.map((u) => u.hex));
          let bestRecall = null;
          let bestRScore = -1e9;
          for (const opt of recallOpts) {
            const c = opt.counter;
            if (friendlyRealHexes.has(c.hex) || enemyQHexes.has(c.hex)) continue;
            for (const recv of opt.receivers) {
              const recvRes = recv.blankReserve || 0;
              const recvCap = eng.getUnitBlankCap(recv);
              if (recvRes >= recvCap) continue;
              const recvStack = pub.friendlyCounters.filter((f) => f.hex === recv.hex && f.color === recv.color).length;
              const needsForHide = recv.revealed && recvRes === 0;
              const needsForShield = !recv.revealed && recvStack <= 1 && recvRes === 0 && (recv.intel || enRevealed.some((e) => root.INTEL_HELPERS.hexDistance(e.hex, recv.hex) <= 2));
              if (!needsForHide && !needsForShield) continue;
              const s = (needsForHide ? 82 : 58) + (recv.cubes >= 5 ? 6 : 0) - recvRes * 10;
              if (s > bestRScore) {
                bestRScore = s;
                bestRecall = { counter: c, receiver: recv, needsForHide };
              }
            }
          }
          if (bestRecall) {
            const c = bestRecall.counter;
            const recv = bestRecall.receiver;
            candidates.push({
              kind: "flip_own_blank",
              tacticTag: "示牌收霧備逃",
              score: bestRScore * (doc.hideW || 1),
              actionName: "9. 主動翻牌",
              choiceText: `自 ${root.INTEL_HELPERS.hexLabel(c.hex)} 主動翻開並公開示牌回收 1 枚孤立空白歸入【${recv.name}】本隊儲備（保留主動權）！`,
              purposeText: bestRecall.needsForHide
                ? `【${recv.name}】目前暴露且本隊儲備為 0；先將遠方閒置空白示牌收回充實本隊儲備，緊接立刻執行【1. 隱匿佈霧】帶霧逃脫！`
                : `把遠方閒置空白調回前線【${recv.name}】本隊儲備，準備同格增厚迷霧護盾！`,
              exec: () => eng.actionFlipOwnCounter(c.id, recv.id),
            });
          }
        }
      }

      if (!justHid) {
        for (const u of myLiving) {
          if (!eng.canHideOrReplenish(u.id)) continue;
          const sameColLiving = myLiving.filter((x) => x.color === u.color);
          const exposedCount = sameColLiving.filter((x) => x.revealed).length;
          const otherHiddenSameCol = sameColLiving.filter((x) => !x.revealed);
          const bestOtherHiddenMP = otherHiddenSameCol.length > 0 ? Math.max(...otherHiddenSameCol.map((x) => x.mp)) : 0;
          const umbrellaRestoreGain = u.revealed && otherHiddenSameCol.length > 0 ? Math.max(0, u.mp - bestOtherHiddenMP) : 0;
          const ownRes = u.blankReserve || 0;
          const threatened = enRevealed.some((e) => e.hex === u.hex && e.cubes >= u.cubes * 0.8);
          const preventsWipe = u.revealed && exposedCount >= Math.max(1, sameColLiving.length - 1);

          const canKillHere = u.revealed && enRevealed.some((e) => e.hex === u.hex && u.cubes > e.cubes * 1.15);
          if (canKillHere) continue;
          // 若紅軍真身正在留駐控制剛奪下的國軍機場（方案甲：蓋牌將令機場復飛！），除非受重威脅或瀕臨清場否則優先留守不輕易蓋牌！
          const holdingCapturedAirbase = u.side === "red" && u.revealed && eng.isAirbaseControlledByRed(u.hex);

          let score = 0;
          if (u.revealed) {
            score = (52 + (threatened ? 26 : 0) + (preventsWipe ? 22 : 0) + ownRes * 8 + umbrellaRestoreGain * 7 - (holdingCapturedAirbase && !threatened && !preventsWipe ? 34 : 0)) * (doc.hideW || 1);
          } else if (ownRes >= 1) {
            score = (44 + ownRes * 8) * (doc.hideW || 1);
          }
          if (score > 25) {
            candidates.push({
              kind: "hide",
              tacticTag: preventsWipe ? "急蓋保霧" : umbrellaRestoreGain >= 1 ? "重張高速傘" : ownRes > 0 ? "本隊儲備補霧" : "單身蓋牌",
              score,
              preventsWipe,
              actionName: "1. 隱匿佈霧",
              choiceText: u.revealed
                ? ownRes > 0
                  ? `將已暴露的【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 重新翻回問號面，並投入本隊儲備 ${ownRes} 枚空白問號！`
                  : `將已暴露的【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 單獨翻回問號面（本隊儲備 0 枚空白）！`
                : `令【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 從本隊儲備同格投放 ${ownRes} 枚空白問號！`,
              purposeText: preventsWipe
                ? "防止敵軍掀翻同色全部真身觸發全色清場，立刻蓋牌化影並保留主動權，緊接準備金蟬脫殼分頭撤離！"
                : umbrellaRestoreGain >= 1
                ? `此高速編隊先前暴露導致同色問號被迫退回宣告移動力 ${bestOtherHiddenMP}；立刻蓋回問號面，重新恢復全色問號 ${u.mp} 點高速宣告資格！`
                : ownRes > 0
                ? "動用本隊儲備空白加厚同格問號護盾並保留主動權，準備下一步展開空白拉網或分路佯動。"
                : "本隊尚無空白儲備，但先將真身蓋回問號免遭直接圍殲，再設法與場上既有問號會合！",
              exec: () => eng.actionHideAndFog(u.id),
            });
          }
        }
      }

      // ---- 4. ACTION 4 / 6 / 7: 三種統一偵查掃雷（零作弊期望值心理推理＋主動斬斷敵方高速宣告傘！） ----
      const pushReconCandidate = (c, tableKind, actionName, weight = 1) => {
        const mod = eng.computeReconModifiers(side, c, tableKind);
        const hitProb = prob2d6AtLeast(9 - mod.totalMod);
        const critProb = prob2d6AtLeast(11 - mod.totalMod);
        const intelProb = Math.max(0, prob2d6AtLeast(7 - mod.totalMod) - hitProb);
        const failProb = Math.max(0, 1 - prob2d6AtLeast(7 - mod.totalMod));
        const realProb = this.estimateEnemyCounterRealProb(pub, c, eng);
        if (hitProb < 0.14) return;

        const stackInHex = pub.enemyCountersPublic.filter((x) => x.hex === c.hex).length;
        const oppHiddenSameCol = pub.enemyUnitsPublic
          .filter((u) => u.color === c.color && !u.eliminated && !u.completed && !u.revealed)
          .sort((a, b) => b.mp - a.mp);
        const oppUnrevealedSameCol = oppHiddenSameCol.length;
        const couldTriggerWipe = oppUnrevealedSameCol === 1;
        // 若敵方該色藏有明顯較快的未暴露輕裝編隊，揪出其真身即可迫使剩餘問號退回慢速編隊、徹底打亂敵方節奏！
        const umbrellaGap = oppHiddenSameCol.length >= 2 ? Math.max(0, oppHiddenSameCol[0].mp - oppHiddenSameCol[1].mp) : 0;
        const breaksSpeedUmbrella = !couldTriggerWipe && umbrellaGap >= 2;

        const realValue = 48 + (couldTriggerWipe ? 25 : 0) + (breaksSpeedUmbrella ? umbrellaGap * 4.5 : 0) + critProb * 19;
        const blankValue = stackInHex >= 2 ? 15 : 5;
        const expectedFlipVal = realProb * realValue + (1 - realProb) * blankValue;
        const remoteAirBonus = tableKind === "air" ? 8 : 0;
        let score = (24 + hitProb * expectedFlipVal + intelProb * 12 - failProb * 18 + (c.intel ? 7 : 0) + remoteAirBonus) * weight;
        if (myLiving.some((u) => u.revealed && u.hex === c.hex)) score += 11;
        if (tableKind === "infiltrate") score += 8;
        if (realProb <= 0.03 && stackInHex <= 1) score -= 22;
        // 避免原地無休止反覆遠程點名掃雷而停滯不動：若已連續 3 動未行軍，調降非清場低把握偵查！
        if (nonMoveStreak >= 3 && !couldTriggerWipe && (realProb < 0.45 || mod.friendlyInHex === 0)) {
          score -= Math.min(16, (nonMoveStreak - 2) * 5);
        }

        candidates.push({
          kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
          tacticTag: couldTriggerWipe ? "清場鎖定" : breaksSpeedUmbrella ? "獵殺高速傘" : mod.friendlyInHex >= 2 ? "多路拉網掃雷" : "",
          score,
          hitProb,
          couldTriggerWipe,
          actionName,
          choiceText: `於 ${root.INTEL_HELPERS.hexLabel(c.hex)} 對敵方${root.INTEL_HELPERS.COLOR_META[c.color].short}色問號發動【${actionName}】（修正 ${
            mod.totalMod >= 0 ? "+" : ""
          }${mod.totalMod}，命中率約 ${Math.round(hitProb * 100)}%）！`,
          purposeText: couldTriggerWipe
            ? `推算該色僅剩最後 1 支未暴露真身，掃雷命中即可一口氣清光全圖該色空白問號！`
            : breaksSpeedUmbrella
            ? `敵方該色暗藏未暴露高速編隊（移動力 ${oppHiddenSameCol[0].mp}），若能揪出其真身，剩餘問號將被迫退回宣告移動力 ${oppHiddenSameCol[1].mp}、徹底拖慢敵軍節奏！`
            : `依單格修正（${mod.summary}）與空間情報推估真身機率（約 ${Math.round(realProb * 100)}%），精算期望值後果斷掃雷！`,
          exec: () => eng.executeRecon(c.id, tableKind),
        });
      };

      for (const c of eng.getLegalGroundReconTargets(side)) {
        pushReconCandidate(c, "ground", "4. 偵查掃雷", doc.wipeW || 1);
      }
      if (side === "kmt") {
        for (const c of eng.getLegalAirReconTargets()) {
          pushReconCandidate(c, "air", "6. 空軍偵照", doc.airW || 1);
        }
        for (const ru of eng.getLegalAirStrikeTargets()) {
          // Only prioritize Air Strike when it's a kill-shot (<=2 cubes -> +3 VP!) or heavy basin target (>=6 cubes)!
          const killShot = ru.cubes <= 2 ? 32 : 0;
          const heavyBonus = ru.cubes >= 6 ? 12 : 0;
          const basinBonus = HEXES[ru.hex] && (HEXES[ru.hex].basin || HEXES[ru.hex].lv === 0) ? 10 : 0;
          const score = (38 + killShot + heavyBonus + basinBonus) * (doc.airW || 1);
          candidates.push({
            kind: "air_strike",
            tacticTag: "",
            score,
            actionName: "6. 空襲轟炸",
            choiceText: `自鄰近機場起飛轟炸 ${root.INTEL_HELPERS.hexLabel(ru.hex)} 已暴露之【${ru.name}（${ru.cubes}塊）】！`,
            purposeText: "趁紅軍主力真身暴露於無山霧地帶，以空襲削弱其兵力木塊。",
            exec: () => eng.actionAirStrike(ru.id),
          });
        }
      }
      for (const c of eng.getLegalInfiltrateTargets(side)) {
        pushReconCandidate(c, "infiltrate", "7. 滲透偵查", doc.scoutW || 1);
      }
      for (const amb of eng.getLegalGuerrillaAmbushTargets(side)) {
        const isUnitTgt = amb.targetKind === "unit";
        candidates.push({
          kind: "guerrilla_ambush",
          tacticTag: "游擊山地伏擊",
          score: isUnitTgt ? 78 : 66,
          actionName: "7. 游擊伏擊",
          choiceText: `黑游擊隊於 ${root.INTEL_HELPERS.hexLabel(amb.hex)} 發動【游擊伏擊】：${amb.label}！`,
          purposeText: "善用黑游擊隊高山伏擊加值直損敵軍木塊或逼現情報敵問號！",
          exec: () => eng.actionGuerrillaAmbush(amb.guerrillaId, amb.targetKind, amb.targetId),
        });
      }

      // ---- 5. ACTION 7: 佈設／移防偵察兵（前沿鎖霧直接破盾＋空餘兵力免費伏哨截情＋智能移防閒置哨！） ----
      const scoutRem = pub.scoutCap - pub.scouts[side].length;
      const legalScouts = eng.getLegalScoutDeployHexes(side);
      const justScouted = lastLog && lastLog.tag === "偵察佈哨" && lastLog.side === side;
      const justEmptyScouted = justScouted && String(lastLog.html || "").includes("潛伏佈設");
      if (legalScouts.length > 0 && (!justScouted || justEmptyScouted)) {
        const hotHexes = legalScouts.filter((h) => pub.enemyCountersPublic.some((c) => c.hex === h && !c.intel));
        if (hotHexes.length > 0) {
          const bestH = hotHexes.sort((a, b) => {
            const ca = pub.enemyCountersPublic.filter((c) => c.hex === a && !c.intel).length;
            const cb = pub.enemyCountersPublic.filter((c) => c.hex === b && !c.intel).length;
            return cb - ca;
          })[0];
          const stackInH = pub.enemyCountersPublic.filter((c) => c.hex === bestH && !c.intel).length;
          // Smart FIFO relocation when at cap: pull a far-behind empty-hex scout (dist >= 3 from all enemies) first, otherwise rotate oldest scout!
          let fromHex = null;
          if (scoutRem <= 0 && pub.scouts[side].length > 0) {
            const abandonedSc = pub.scouts[side].find((sc) => {
              if (pub.enemyCountersPublic.some((c) => c.hex === sc.hex)) return false;
              let minD = 99;
              for (const c of pub.enemyCountersPublic) {
                const d = root.INTEL_HELPERS.hexDistance(sc.hex, c.hex);
                if (d < minD) minD = d;
              }
              return minD >= 3;
            });
            fromHex = abandonedSc ? abandonedSc.hex : pub.scouts[side][0].hex;
          }
          candidates.push({
            kind: "scout",
            tacticTag: "前沿鎖霧",
            score: ((scoutRem > 0 ? 64 : 56) - (nonMoveStreak >= 4 ? 8 : 0)) * (doc.scoutW || 1),
            actionName: "7. 派出偵察兵",
            choiceText: `於 ${root.INTEL_HELPERS.hexLabel(bestH)} ${fromHex ? "移防閒置偵察兵" : "佈設偵察兵"}，當場對格內 ${stackInH} 枚敵方問號掛上「情報」標記！`,
            purposeText: "先掛上情報標記（＋2）與同格偵察兵（＋1）共 ＋3 破盾，大幅提高後續掃雷命中與保權率！",
            exec: () => eng.actionDeployScout(bestH, fromHex),
          });
        } else if (!justEmptyScouted && scoutRem > 0 && pub.enemyCountersPublic.length > 0) {
          // When no enemy `?` is inside 2-hex range yet, drop a FREE Initiative-keeping tripwire scout on an adjacent choke point!
          const scSt = eng.state.scenario.structured;
          const keySet = new Set([
            ...(scSt.breakoutHexes || []),
            ...(scSt.rvHexes || []),
            ...(scSt.goalCities || []),
          ]);
          let bestH = null;
          let bestS = -1e9;
          for (const lh of legalScouts) {
            let minD = 99;
            for (const ec of pub.enemyCountersPublic) {
              const d = root.INTEL_HELPERS.hexDistance(lh, ec.hex);
              if (d < minD) minD = d;
            }
            if (minD > 2) continue;
            const hObj = HEXES[lh];
            const s = (minD === 1 ? 14 : 6) + (keySet.has(lh) ? 8 : 0) + (hObj && hObj.hw ? 4 : 0) + (hObj && hObj.pass ? 3 : 0);
            if (s > bestS) {
              bestS = s;
              bestH = lh;
            }
          }
          if (bestH) {
            candidates.push({
              kind: "scout",
              tacticTag: "免費伏哨截情",
              score: Math.min(64, 56 * (doc.scoutW || 1)),
              actionName: "7. 派出偵察兵",
              choiceText: `趁敵問號尚在兩格外且空地首派免交主動權，於前沿要衝 ${root.INTEL_HELPERS.hexLabel(bestH)} 潛伏佈設偵察兵（保留主動權）！`,
              purposeText: "零成本架設前沿伏哨並保留主動權繼續行軍，敵軍問號一旦經過立即自動掛上「情報（＋2）」標記！",
              exec: () => eng.actionDeployScout(bestH, null),
            });
          }
        }
      }

      // ---- 6. ACTION 3: 整編（扎西整編、奪船、浮橋、碉堡、城鎮擴紅整補、劇本增援、安全分兵擴霧、殘血合併收攏！） ----
      // 6A-0. 劇本增援調用（苟壩馬燈新三人團／黔北游擊支隊／陳賡幹部團）
      for (const r of pub.reinforcements || []) {
        if (r.side !== side) continue;
        const isTrio = r.name && r.name.includes("三人團");
        if (isTrio && pub.actionCount >= 4) {
          candidates.push({
            kind: "reorg",
            tacticTag: "調用增援",
            score: 79,
            actionName: "3. 整編／會合",
            choiceText: "發動【苟壩馬燈・成立新三人團】解鎖毛澤東與周恩來總部特技（保留主動權）！",
            purposeText: "以 2 勝利分換取全圖統籌與四渡奇謀雙核特技，大幅拉高迷霧上限。",
            exec: () => eng.actionDeployReinforcement(r.idx),
          });
        } else if (!isTrio && pub.actionCount >= 6 && pub.vp[side] >= (r.vpCost || 0)) {
          candidates.push({
            kind: "reorg",
            tacticTag: "調用增援",
            score: 64,
            actionName: "3. 整編／會合",
            choiceText: `調用劇本增援【${r.name}（${r.cubes}塊）】自 ${root.INTEL_HELPERS.hexLabel(r.hex)} 進場參戰！`,
            purposeText: "投入生力軍並擴充問號迷霧縱深。",
            exec: () => eng.actionDeployReinforcement(r.idx),
          });
        }
      }
      // 6A-1. 城鎮擴紅籌糧／保安團整補、國軍築碉堡、紅軍工兵架浮橋
      for (const u of myLiving) {
        if (eng.canRecruitAtTown(u.id).ok && u.cubes <= u.maxCubes - 2 && (u.revealed || pub.actionCount >= 10)) {
          candidates.push({
            kind: "reorg",
            tacticTag: side === "red" ? "擴紅籌糧" : "保安團整補",
            score: u.revealed ? 68 : 55,
            actionName: "3. 整編／會合",
            choiceText: `【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 執行【${side === "red" ? "打土豪擴紅" : "保安團整補"}】補充 ＋1 塊兵力！`,
            purposeText: "把握無敵軍之具名城鎮恢復戰損兵力木塊。",
            exec: () => eng.actionTownRecruit(u.id),
          });
        }
        if (side === "kmt" && eng.canBuildPillbox(u.id).ok && pub.markers.pillboxes.size < 4 && (u.revealed || pub.actionCount >= 8)) {
          candidates.push({
            kind: "reorg",
            tacticTag: "構築碉堡",
            score: u.revealed ? 66 : 54,
            actionName: "3. 整編／會合",
            choiceText: `【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 構築國軍永久碉堡群！`,
            purposeText: "築起碉堡封鎖線（每 2 座獲 ＋1 勝利分，且野戰守軍額外掩護 −1）！",
            exec: () => eng.actionBuildPillbox(u.id),
          });
        }
        if (side === "red" && pub.markers.pontoonBridges.size < 2 && u.revealed) {
          const unb = eng.getAdjacentUnbridgedEdges(u.hex);
          if (unb.length > 0) {
            candidates.push({
              kind: "reorg",
              tacticTag: "工兵架浮橋",
              score: 63,
              actionName: "3. 整編／會合",
              choiceText: `【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 架設赤水河工兵臨時浮橋！`,
              purposeText: "打通赤水河無橋渡口，後續跨河免擲單骰固定 1 點速渡！",
              exec: () => eng.actionBuildPontoon(u.id, unb[0].ek),
            });
          }
        }
        // 6A-1b. 史實破壞橋樑／焚毀渡口（上限 4 處）＆ 工兵搶修斷橋／復渡（嚴格零作弊）
        if (pub.scenarioNum !== 0) {
          const scStBr = eng.state.scenario.structured;
          const redObjHexes = [
            ...(scStBr.breakoutHexes || []),
            ...(scStBr.rvHexes || []).filter((h) => !pub.markers.rvClaimed.has(h)),
            ...(scStBr.goalCities || []),
          ];
          const enemyPubHexes = [
            ...pub.enemyCountersPublic.map((c) => c.hex),
            ...pub.enemyUnitsPublic.filter((e) => e.revealed && !e.eliminated && !e.completed && e.hex).map((e) => e.hex),
          ];
          const minDistTo = (hx, arr) => {
            let best = 99;
            for (const t of arr) {
              const d = root.INTEL_HELPERS.hexDistance(hx, t);
              if (d < best) best = d;
            }
            return best;
          };

          // 破壞完好橋渡
          if (pub.markers.burnedFerries.size < 4) {
            for (const adjB of eng.getAdjacentIntactBridges(u.hex)) {
              if (!eng.canDestroyBridge(u.id, adjB.ek).ok) continue;
              const enDistToOther = minDistTo(adjB.toHex, enemyPubHexes);
              const enDistHere = minDistTo(u.hex, enemyPubHexes);
              const uDistRedObj = minDistTo(u.hex, redObjHexes);
              const otherDistRedObj = minDistTo(adjB.toHex, redObjHexes);

              if (side === "kmt") {
                const isBreakoutWithBoats = adjB.ferry.breakout && pub.markers.boats.has(adjB.ek);
                const isThreatenedBreakout = adjB.ferry.breakout && Math.min(enDistToOther, enDistHere) <= 2;
                const blocksRedAdvance = enDistToOther <= 2 && uDistRedObj < otherDistRedObj;
                if (isBreakoutWithBoats || isThreatenedBreakout || blocksRedAdvance) {
                  const baseS = isBreakoutWithBoats ? 74 : isThreatenedBreakout ? 64 : 58;
                  const s = baseS + (u.revealed ? 8 : 0);
                  candidates.push({
                    kind: "reorg",
                    tacticTag: "焦土斷橋阻渡",
                    score: s,
                    actionName: "3. 整編／會合",
                    choiceText: `【${u.name}】搶先破壞 ${adjB.ferry.name}（${adjB.ferry.river}）放置「斷橋斷渡」標記封鎖紅軍渡口！`,
                    purposeText: isBreakoutWithBoats
                      ? "徹底焚毀紅軍已奪渡船並破壞渡口，逼使紅軍改道或耗費行動重修！"
                      : "趁紅軍逼近要衝之際先下手斷橋封江，切斷其突圍捷徑！",
                    exec: () => eng.actionDestroyBridge(u.id, adjB.ek),
                  });
                }
              } else {
                // 紅軍：絕不自斷突圍渡口；僅當已跨至目標岸且敵追兵在對岸 ≤2 格時斷橋阻追！
                const enemyChasingBehind = !adjB.ferry.breakout && enDistToOther <= 2 && uDistRedObj < otherDistRedObj;
                if (enemyChasingBehind) {
                  const s = 56 + (u.revealed ? 9 : 0);
                  candidates.push({
                    kind: "reorg",
                    tacticTag: "過河斷橋阻追",
                    score: s,
                    actionName: "3. 整編／會合",
                    choiceText: `【${u.name}】過河後果斷破壞身後 ${adjB.ferry.name}（${adjB.ferry.river}）放置「斷橋斷渡」標記截斷追兵！`,
                    purposeText: "重現四渡赤水拆橋阻追戰法，將緊追在後的國軍主力隔絕於對岸！",
                    exec: () => eng.actionDestroyBridge(u.id, adjB.ek),
                  });
                }
              }
            }
          }

          // 工兵搶修斷橋／復渡（當斷橋正好攔住己方前往主要戰略目標的最短路線時！）
          const repairGoalList =
            side === "red"
              ? redObjHexes
              : enemyPubHexes.length > 0
              ? enemyPubHexes
              : redObjHexes;
          const uGoal = this.pickBestTargetForReal(pub, eng, side, u, repairGoalList);
          for (const adjBrk of eng.getAdjacentBrokenBridges(u.hex)) {
            const chkR = eng.canRepairBridge(u.id, adjBrk.ek);
            if (!chkR.ok) continue;
            const needBreakout = side === "red" && adjBrk.ferry.breakout;
            const bringsCloser =
              uGoal &&
              root.INTEL_HELPERS.hexDistance(adjBrk.toHex, uGoal) < root.INTEL_HELPERS.hexDistance(u.hex, uGoal);
            if (needBreakout || bringsCloser) {
              const easyBonus = chkR.target <= 6 ? 6 : 0;
              const s = (needBreakout ? 75 : 64) + easyBonus + (u.revealed ? 5 : 0);
              candidates.push({
                kind: "reorg",
                tacticTag: "工兵搶修斷橋",
                score: s,
                actionName: "3. 整編／會合",
                choiceText: `【${u.name}】動員工兵搶修 ${adjBrk.ferry.name}（${adjBrk.ferry.river}）斷橋（須兩骰 ≥ ${chkR.target}）！`,
                purposeText: "搶通被毀橋渡以打通通往關鍵目標之最短動脈！",
                exec: () => eng.actionRepairBridge(u.id, adjBrk.ek),
              });
            }
          }
        }
      }
      if (side === "red") {
        for (const u of myLiving) {
          if (!pub.zhaxiDone && u.hex === "1206") {
            candidates.push({
              kind: "reorg",
              tacticTag: "",
              score: 88,
              actionName: "3. 整編／會合",
              choiceText: `【${u.name}】於 1206 扎西亮牌執行【扎西整編】卸除輜重！`,
              purposeText: "永久解除大搬家移動力限制並獲取 2 勝利分。",
              exec: () => eng.actionSpecialReorg(u.id, "zhaxi"),
            });
          }
          const h = HEXES[u.hex];
          for (const nb of (h && h.nb) || []) {
            const ek = root.INTEL_HELPERS.edgeKey(u.hex, nb);
            if (FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
              candidates.push({
                kind: "reorg",
                tacticTag: "",
                score: 76,
                actionName: "3. 整編／會合",
                choiceText: `【${u.name}】於 ${FERRIES[ek].name} 亮牌奇襲【奪取渡船】！`,
                purposeText: "打通封江渡口，開啟跨江戰略通道。",
                exec: () => eng.actionSpecialReorg(u.id, "boats", ek),
              });
            }
          }
        }
      }

      // 6B. 【爭權分兵擴霧】：拆分改為觸發【爭奪主動權】（失敗計數 0 時有 58.3% 機率保權連打→立刻同格隱匿佈霧一次補滿 4～5 枚新問號！
      //     但仍有 41.7% 機率遭對手搶權趁雙隊暴露反擊），因此於失敗計數為 0、無暴露敵軍緊貼且能暴增 ＋4 枚問號時積極評估出招！
      const enemyAllHexes = [
        ...pub.enemyCountersPublic.map((c) => c.hex),
        ...pub.enemyUnitsPublic.filter((e) => e.revealed && !e.eliminated && !e.completed && e.hex).map((e) => e.hex),
      ];
      const scStSplit = eng.state.scenario.structured;
      const redThreateningWin =
        side === "kmt" &&
        enemyAllHexes.some((eh) =>
          [...(scStSplit.breakoutHexes || []), ...(scStSplit.rvHexes || []).filter((h) => !pub.markers.rvClaimed.has(h))].some(
            (oh) => root.INTEL_HELPERS.hexDistance(eh, oh) <= 1
          )
        );
      const maxSplitStep = side === "red" ? 26 : 18;

      if (pub.actionCount <= maxSplitStep && pub.failureCount === 0 && !redThreateningWin) {
        for (const u of myLiving) {
          const chk = eng.canSplitUnit(u.id);
          if (!chk.ok || u.cubes < (side === "red" ? 6 : 10)) continue;

          let minEnemyDist = 99;
          for (const eh of enemyAllHexes) {
            const d = root.INTEL_HELPERS.hexDistance(u.hex, eh);
            if (d < minEnemyDist) minEnemyDist = d;
          }
          const nearRevealedEnemy = enRevealed.some((e) => root.INTEL_HELPERS.hexDistance(u.hex, e.hex) <= 2);
          const oppSide = side === "red" ? "kmt" : "red";
          const nearEnemyScout = (pub.scouts[oppSide] || []).some((s) => root.INTEL_HELPERS.hexDistance(u.hex, s.hex) <= 2);
          const underAirThreat = side === "red" && HEXES[u.hex] && !HEXES[u.hex].fog && eng.isWithinAirRange(u.hex);
          // 敵偵察兵／空軍偵照或敵明牌緊逼時絕不貿然分兵，否則輕裝分隊一旦被偵破，全色問號退回慢速且拖慢節奏！
          if (nearRevealedEnemy || nearEnemyScout || underAirThreat) continue;

          // With VforI (58.3% keep Initiative when failureCount=0): Red safe at >=3 hexes (avoiding fragile near-enemy kills); Blue only splits heavy >=10-cube corps at >=4 hexes!
          const requiredSafeDist = side === "red" ? 3 : 4;
          if (minEnemyDist < requiredSafeDist) continue;

          const sameColUnits = myLiving.filter((x) => x.color === u.color);
          const hiddenSameColUnits = sameColUnits.filter((x) => !x.revealed);
          const hiddenSameCol = hiddenSameColUnits.length;
          const curColorMaxHiddenMP = hiddenSameCol > 0 ? Math.max(...hiddenSameColUnits.map((x) => x.mp)) : 0;
          const activeBlanksSameCol = pub.friendlyCounters.filter((c) => c.color === u.color && !c.isReal).length;
          if (!u.revealed && hiddenSameCol === 1 && activeBlanksSameCol >= 3) continue;

          const minAmt = side === "red" ? 1 : 2;
          // 紅軍靠近可奪之國軍機場（≤4格）時，亦納入拆出 3～4 塊突擊分隊強攻機場之選項（1 塊打不贏藍警備團！）
          const nearTargetAirbase =
            side === "red" &&
            (DATA.meta.airbases || []).some((ab) => {
              const g = pub.airbaseGarrisons && pub.airbaseGarrisons[ab];
              return eng.isAirbaseActive(ab) && root.INTEL_HELPERS.hexDistance(u.hex, ab) <= 4 && (!g || g.cubes <= 2 || u.cubes >= 8);
            });
          const tryAmts = [1, 2, u.cubes - 5, ...(nearTargetAirbase && u.cubes >= 7 ? [3, 4] : [])].filter(
            (a) => a >= minAmt && a < u.cubes
          );
          const uniqueAmts = [...new Set(tryAmts)];
          let bestSplit = null;
          let bestSplitVal = -1e9;
          const qBefore = eng.getUnitQuota(u);
          const mpBefore = u.mp;

          for (const amt of uniqueAmts) {
            const keep = u.cubes - amt;
            const qAfter =
              eng.getUnitQuota({ color: u.color, cubes: keep, isSecurityCorps: u.isSecurityCorps }) +
              eng.getUnitQuota({ color: u.color, cubes: amt, isSecurityCorps: u.isSecurityCorps });
            const qGain = qAfter - qBefore;
            const airRaidSplit = nearTargetAirbase && amt >= 3 && keep >= 3 && qGain >= 2;
            if (qGain < 4 && !airRaidSplit) continue; // Require +4 `?` jump OR viable 3-4 block airbase-assault detachment!
            const keepMP = eng.getUnitMP({ color: u.color, cubes: keep, hasBaggage: u.hasBaggage });
            const splitMP = eng.getUnitMP({ color: u.color, cubes: amt, hasBaggage: false });
            const umbrellaMpGain = Math.max(0, splitMP - curColorMaxHiddenMP);
            const mpGain = Math.max(0, keepMP - mpBefore) + Math.max(0, splitMP - mpBefore);
            const val = qGain * 8 + mpGain * 4 + umbrellaMpGain * 6 + (airRaidSplit ? 16 : 0) + (u.revealed ? 12 : 0) + (minEnemyDist >= 3 ? 6 : 0);
            if (val > bestSplitVal) {
              bestSplitVal = val;
              bestSplit = { amt, keep, qBefore, qAfter, qGain, splitMP, umbrellaMpGain, airRaidSplit };
            }
          }

          if (bestSplit) {
            const score = Math.min(73, (u.revealed ? 66 : 62) + (minEnemyDist >= 3 ? 4 : 0) + (bestSplit.umbrellaMpGain >= 2 ? 3 : 0));
            const sTag = bestSplit.airRaidSplit
              ? "分兵奇襲機場"
              : bestSplit.umbrellaMpGain >= 2
              ? "爭權分兵撐高速傘"
              : "爭權分兵擴霧";
            candidates.push({
              kind: "reorg_split",
              tacticTag: sTag,
              score,
              actionName: "3. 整編／會合",
              choiceText: `【${sTag}】確認安全且失敗計數歸零，將【${u.name}（${u.cubes}塊）】拆出 ${bestSplit.amt} 塊分隊（移動力 ${bestSplit.splitMP}・留 ${bestSplit.keep} 塊），問號額度由 ${bestSplit.qBefore} 枚增至 ${bestSplit.qAfter} 枚並進入爭權！`,
              purposeText: bestSplit.airRaidSplit
                ? `拆出具備攻堅戰力的 ${bestSplit.amt} 塊突擊分隊，準備伺機奇襲並留駐癱瘓鄰近國軍機場！`
                : bestSplit.umbrellaMpGain >= 2
                ? `搏取 58% 爭權保權連打：若保權成功立刻【隱匿佈霧】將 ${bestSplit.amt} 塊輕裝小隊蓋回問號，不僅鋪開 ＋${bestSplit.qGain} 枚問號，更為全色問號撐起移動力 ${bestSplit.splitMP} 之高速宣告傘！`
                : `搏取 58% 爭權保權連打：若保權成功立刻原地【隱匿佈霧】瞬間鋪開 ＋${bestSplit.qGain} 枚問號迷霧並加速分進！`,
              exec: () => eng.actionSplitUnit(u.id, bestSplit.amt),
            });
          }
        }
      }

      // 6C. 【殘血合併收編】：若脆弱殘血小隊（≤2塊）已暴露且與同色大隊同格、又有敵軍逼近，主動合併防遭秒殺送 3 勝利分！
      for (const small of myLiving) {
        if (!small.revealed || small.cubes > 2) continue;
        const nearEnemy = enemyAllHexes.some((eh) => root.INTEL_HELPERS.hexDistance(small.hex, eh) <= 2);
        if (!nearEnemy) continue;
        const partner = myLiving.find(
          (other) =>
            other.id !== small.id &&
            other.color === small.color &&
            other.hex === small.hex &&
            other.cubes + small.cubes <= other.maxCubes
        );
        if (partner) {
          candidates.push({
            kind: "reorg_merge",
            tacticTag: "殘血合併防殲",
            score: 68,
            actionName: "3. 整編／會合",
            choiceText: `【殘血合併防殲】於 ${root.INTEL_HELPERS.hexLabel(small.hex)} 將脆弱殘部【${small.name}（${small.cubes}塊）】併入【${partner.name}】並進入爭權！`,
            purposeText: "敵軍逼近在即，主動收編殘部防範遭對手一輪全殲白送 3 勝利分，且仍有機會爭權保權立刻蓋霧！",
            exec: () => eng.actionMergeUnits(small.id, partner.id, small.cubes),
          });
        }
      }

      // ---- 7. ACTION 2: 嚴格三步驟行軍移動（問號面與非問號面真身徹底分流，且給予充分機動權重！） ----
      const moveGoalHexes = this.getStrategicGoalsForSide(pub, eng, side);
      const myColors = [...new Set(myLiving.map((u) => u.color))];
      for (const col of myColors) {
        const colUnits = myLiving.filter((u) => u.color === col);
        const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
        if (colCounters.length > 0) {
          const psyMoves = this.buildPsychologicalMoveCandidates(
            eng,
            pub,
            side,
            doc,
            col,
            colUnits,
            colCounters,
            nonMoveStreak,
            justHidColor
          );
          if (psyMoves.length > 0) {
            const pickedMove = this.pickTopKWeighted(psyMoves, eng.rng, 4);
            if (pickedMove) candidates.push(pickedMove);
          }
        }
      }
      // 已翻開明牌真身各自獨立生成單隊行軍候選（絕不與問號算子混同啟動！）
      for (const ru of myLiving.filter((u) => u.revealed)) {
        const revMove = this.buildRevealedUnitMoveCandidate(eng, pub, side, doc, ru, moveGoalHexes, nonMoveStreak);
        if (revMove) candidates.push(revMove);
      }

      return candidates;
    }

    getStrategicGoalsForSide(pub, eng, side) {
      const scSt = eng.state.scenario.structured;
      const goals = [];
      if (side === "red") {
        for (const h of scSt.breakoutHexes || []) goals.push({ hex: h, w: 12 });
        for (const h of scSt.rvHexes || []) if (!pub.markers.rvClaimed.has(h)) goals.push({ hex: h, w: 10 });
        for (const h of scSt.goalCities || []) if (!pub.markers.cityClaimed.red.has(h)) goals.push({ hex: h, w: 9 });
        if (pub.directives.red && !pub.directives.red.done && pub.directives.red.hexes) {
          for (const h of pub.directives.red.hexes) goals.push({ hex: h, w: 11 });
        }
        if (!pub.zhaxiDone) goals.push({ hex: "1206", w: 10 });
        // 紅軍評估攻克並癱瘓五大國軍機場的戰略收益（依周邊受空偵威脅程度、是否首次＋3分、以及守軍 2 塊小城 vs 3 塊大城難度精算！）
        for (const abHex of DATA.meta.airbases || []) {
          if (!eng.isAirbaseActive(abHex)) continue;
          const g = pub.airbaseGarrisons && pub.airbaseGarrisons[abHex];
          const gCubes = g && !g.eliminated ? g.cubes : 0;
          const kmtHeavyOnAb = pub.enemyUnitsPublic.some((e) => e.revealed && !e.eliminated && e.hex === abHex && e.cubes >= 4);
          if (kmtHeavyOnAb) continue;
          const redUnderThisAir =
            pub.friendlyCounters.filter((c) => root.INTEL_HELPERS.hexDistance(c.hex, abHex) <= 3).length +
            pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed && root.INTEL_HELPERS.hexDistance(u.hex, abHex) <= 3).length;
          const uncaptured = !(pub.markers.airbaseCaptured && pub.markers.airbaseCaptured.has(abHex));
          if (redUnderThisAir >= 1 || uncaptured) {
            const w = (uncaptured ? 8 : 5) + Math.min(3, redUnderThisAir) - (gCubes >= 3 ? 2 : 0);
            goals.push({ hex: abHex, w, isAirbase: true, garrisonCubes: gCubes });
          }
        }
      } else {
        for (const abHex of DATA.meta.airbases || []) {
          if (eng.isAirbaseControlledByRed(abHex)) {
            goals.push({ hex: abHex, w: 22 }); // 紅軍奪走機場停飛！國軍優先反撲收復機場！
          }
        }
        for (const u of pub.enemyUnitsPublic) {
          if (!u.eliminated && !u.completed && u.revealed && u.hex) {
            goals.push({ hex: u.hex, w: 20 });
          }
        }
        for (const h of scSt.breakoutHexes || []) goals.push({ hex: h, w: 17 });
        for (const h of scSt.goalCities || []) if (!pub.markers.cityClaimed.kmt.has(h)) goals.push({ hex: h, w: 16 });
        if (pub.directives.kmt && !pub.directives.kmt.done && pub.directives.kmt.hexes) {
          for (const h of pub.directives.kmt.hexes) goals.push({ hex: h, w: 15 });
        }
        for (const c of pub.enemyCountersPublic) {
          const p = this.estimateEnemyCounterRealProb(pub, c, eng);
          goals.push({ hex: c.hex, w: 8 + p * 12 + (c.intel ? 5 : 0) });
        }
      }
      return goals;
    }

    getDecoyTargetsForSide(pub, eng, side) {
      const scSt = eng.state.scenario.structured;
      const pool = [
        ...(scSt.breakoutHexes || []),
        ...(scSt.goalCities || []),
        ...(scSt.rvHexes || []),
        "1708",
        "1707",
        "1507",
        "1610",
        "1406",
      ].filter((h) => HEXES[h]);
      return [...new Set(pool)];
    }

    pickBestTargetForReal(pub, eng, side, unit, goals) {
      if (!goals || goals.length === 0) return null;
      // 方案甲（須留駐控制）：若紅軍小／中編隊（游擊隊或 ≤5 塊分隊）已明牌佔領國軍機場使其停飛，且無強敵壓境則優先留守該機場！
      if (
        side === "red" &&
        unit &&
        unit.revealed &&
        eng.isAirbaseControlledByRed(unit.hex) &&
        (unit.color === "black" || unit.cubes <= 5)
      ) {
        const threatHere = pub.enemyUnitsPublic.some(
          (e) => e.revealed && !e.eliminated && e.hex && root.INTEL_HELPERS.hexDistance(e.hex, unit.hex) <= 1 && e.cubes > unit.cubes
        );
        if (!threatHere) return unit.hex;
      }
      let bestHex = null;
      let bestScore = -1e9;
      for (const g of goals) {
        // 紅軍過小編隊（1～2塊）不盲目衝擊仍有 2～3 塊守軍之機場；黑游擊僅攻 2 塊小城（瀘州／宜賓）或無守軍機場！
        if (side === "red" && g.isAirbase && g.garrisonCubes > 0 && unit) {
          if (unit.color === "black" && (unit.cubes < 3 || g.garrisonCubes >= 3)) continue;
          if (unit.color !== "black" && unit.cubes < g.garrisonCubes + 1) continue;
        }
        const d = root.INTEL_HELPERS.hexDistance(unit.hex, g.hex);
        const s = g.w - d * 1.4;
        if (s > bestScore) {
          bestScore = s;
          bestHex = g.hex;
        }
      }
      return bestHex;
    }
  }

  root.IntelAI = new IntelAI();
})(typeof window !== "undefined" ? window : globalThis);
