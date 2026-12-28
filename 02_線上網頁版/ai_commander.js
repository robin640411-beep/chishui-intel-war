// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》零作弊心理推理雙腦電腦對手 (IntelAI v1.0)
 * 設計原則：
 *  1. 嚴格零作弊：僅透過 eng.getPublicSnapshot(side) 讀取公開盤面，絕不存取敵方問號之 isReal / realUnitId。
 *  2. 貝葉斯心理推理：依敵方問號上次宣告與實測移動消耗推算「可能真身機率」，並追蹤同色剩餘未暴露真身數與全揭清場機會。
 *  3. 紅藍雙邊獨立大腦 ＋ 每局隨機派別 ＋ 近最優溫度抽樣（絕無死板固定開局）。
 *  4. 支援「規則戰術核心」與「樹搜索深思核心」雙引擎，並為觀戰模式產出純繁體中文意圖解說。
 */
(function (root) {
  "use strict";

  const DATA = root.INTEL_GAME_DATA;
  const HEXES = DATA.hexes;
  const FERRIES = DATA.ferries || {};

  const DOCTRINES = {
    red: [
      { id: "deception", name: "虛實穿插派", hideW: 1.25, decoySpread: 1.3, aggro: 0.85, objW: 1.2 },
      { id: "ironfist", name: "鐵拳反擊派", hideW: 0.95, decoySpread: 0.85, aggro: 1.35, objW: 1.0 },
      { id: "guerrilla", name: "游擊迷陣派", hideW: 1.15, decoySpread: 1.15, aggro: 1.05, objW: 1.1 },
    ],
    kmt: [
      { id: "airwrap", name: "空地合圍派", airW: 1.35, scoutW: 1.25, aggro: 1.05, wipeW: 1.3 },
      { id: "ironnet", name: "重拳清場派", airW: 1.0, scoutW: 1.0, aggro: 1.35, wipeW: 1.2 },
      { id: "militianet", name: "保安拉網派", airW: 1.05, scoutW: 1.3, aggro: 1.0, wipeW: 1.35 },
    ],
  };

  // Probability of rolling 2d6 + mod >= 9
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
    if (thresh >= 12) return 1 / 36; // natural double-6 always succeeds
    return PROB_2D6_GE[thresh] || 1 / 36;
  }

  class IntelAI {
    constructor() {
      this.coreBySide = { red: "rule", kmt: "tree" }; // dual-core by default!
      this.doctrineBySide = { red: DOCTRINES.red[0], kmt: DOCTRINES.kmt[0] };
      this.lastMatchSeed = null;
    }

    setCore(side, core) {
      this.coreBySide[side] = core === "tree" ? "tree" : "rule";
    }

    ensureDoctrinesForMatch(eng) {
      const seed = eng.state ? eng.state.seed : 0;
      if (this.lastMatchSeed !== seed) {
        this.lastMatchSeed = seed;
        const rIdx = Math.floor(eng.rng() * DOCTRINES.red.length);
        const kIdx = Math.floor(eng.rng() * DOCTRINES.kmt.length);
        this.doctrineBySide.red = DOCTRINES.red[rIdx];
        this.doctrineBySide.kmt = DOCTRINES.kmt[kIdx];
      }
    }

    /**
     * 零作弊心理推理：完全只憑公開資訊 pub 估計某枚敵方問號「背後是真身」的機率！
     */
    estimateEnemyCounterRealProb(pub, c, eng) {
      const hiddenSameColorUnits = pub.enemyUnitsPublic.filter(
        (u) => u.color === c.color && !u.eliminated && !u.completed && !u.revealed
      );
      const sameColorCounters = pub.enemyCountersPublic.filter((x) => x.color === c.color);
      if (hiddenSameColorUnits.length === 0 || sameColorCounters.length === 0) return 0;

      // Exact deduction: if total counters == remaining hidden real units, 100% real!
      if (sameColorCounters.length <= hiddenSameColorUnits.length) return 1.0;

      let prob = hiddenSameColorUnits.length / sameColorCounters.length;

      // Speed deduction clue: if this counter spent MORE MP than ALL unrevealed units of its color can physically spend, it MUST be a blank!
      if (c.lastMoveCost > 0) {
        const compatibleUnits = hiddenSameColorUnits.filter((u) => u.mp >= c.lastMoveCost - 0.01);
        if (compatibleUnits.length === 0) {
          return 0.02; // almost certainly a fast decoy blank!
        }
        if (compatibleUnits.length < hiddenSameColorUnits.length) {
          prob *= compatibleUnits.length / hiddenSameColorUnits.length;
        }
      }

      // Positional intent clue: closer to enemy objectives -> slightly higher suspicion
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
        if (minD <= 1) prob = Math.min(0.95, prob * 1.35);
        else if (minD <= 3) prob = Math.min(0.92, prob * 1.15);
      }

      if (c.intel) prob = Math.min(0.96, prob * 1.1);
      return Math.max(0.02, Math.min(0.99, prob));
    }

    /**
     * 規劃一步最短合法路徑（BFS/Dijkstra），限在 budget 移動力內朝向目標格推進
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
          // Slightly penalize unbridged Chishui river unless necessary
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

    /**
     * 執行單步電腦決策（處理戰鬥、主動權奪權／爭權，或從八大行動擇優執行）
     */
    step(eng) {
      const st = eng.state;
      if (!st || st.ended) return { ok: false, reason: "ended" };
      this.ensureDoctrinesForMatch(eng);

      // 1. Resolve ongoing Battle step
      if (st.battle) {
        return this.stepBattle(eng);
      }

      // 2. Resolve pending Initiative prompt (SI or VforI)
      if (st.pendingInitiative) {
        return this.stepInitiative(eng);
      }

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
          actionName: "移交主動權",
          choiceText: `${side === "red" ? "紅方" : "藍方"}暫無更佳進取行動，主動移交主動權以待戰機。`,
          purposeText: "避免無效消耗，保存兵力與迷霧結構。",
        };
        eng.handoverInitiative("電腦對手主動讓出主動權");
        return { ok: true, action: "handover" };
      }

      // If tree core enabled, perform lightweight multi-ply tactical bonus evaluation (strictly on public snapshot!)
      if (core === "tree" && candidates.length > 1) {
        for (const cand of candidates.slice(0, 8)) {
          cand.score += this.treeLookaheadBonus(pub, cand, side, doc);
        }
      }

      const chosen = this.pickTopKWeighted(candidates, eng.rng, core === "tree" ? 5 : 9);
      st.lastCommentary = {
        side,
        doctrine: doc.name,
        core: core === "tree" ? "樹搜索深思核心" : "規則戰術核心",
        actionName: chosen.actionName,
        choiceText: chosen.choiceText,
        purposeText: chosen.purposeText,
      };

      const res = chosen.exec();
      if (!res || !res.ok) {
        // Safe fallback: handover if chosen failed unexpectedly
        eng.handoverInitiative("戰術轉向，移交主動權");
      }
      return { ok: true, action: chosen.kind, res };
    }

    treeLookaheadBonus(pub, cand, side, doc) {
      // Strictly uses public snapshot (ZERO hidden enemy access!)
      let bonus = 0;
      if (cand.kind === "recon" || cand.kind === "air_recon" || cand.kind === "infiltrate") {
        // Value follow-up potential: if we have another friendly unit already in the same hex or about to wipe color!
        if (cand.couldTriggerWipe) bonus += 14 * (doc.wipeW || 1);
        if (cand.hitProb >= 0.58) bonus += 7;
        else if (cand.hitProb < 0.18) bonus -= 10;
      } else if (cand.kind === "hide") {
        // Protecting against full-color wipe is huge in 2-ply lookahead
        if (cand.preventsWipe) bonus += 18;
      } else if (cand.kind === "move") {
        // Prefer moves that create future same-hex recon advantage or objective reach
        bonus += Math.min(10, (cand.tacticalGain || 0) * 0.5);
      } else if (cand.kind === "engage") {
        bonus += cand.advantage ? 12 : -8;
      }
      return bonus;
    }

    stepBattle(eng) {
      const b = eng.state.battle;
      if (!b) return { ok: false };
      if (b.phase === "fire") {
        eng.resolveBattleFireRound();
        return { ok: true, action: "battle_fire" };
      }
      if (b.phase === "maneuver") {
        const redU = eng.getUnit(b.redId);
        const kmtU = eng.getUnit(b.kmtId);
        // Red wants close/melee (+1) if strong, retreat (-1) if badly hurt; Blue prefers far (-1) for artillery!
        const redDelta = redU.cubes >= kmtU.cubes * 0.7 ? 1 : -1;
        const kmtDelta = kmtU.color === "blue" ? -1 : kmtU.cubes >= redU.cubes ? 1 : -1;
        eng.resolveBattleManeuver(redDelta, kmtDelta);
        return { ok: true, action: "battle_maneuver" };
      }
      if (b.phase === "breakaway") {
        const redU = eng.getUnit(b.redId);
        const kmtU = eng.getUnit(b.kmtId);
        let attempt = null;
        let useEv = false;
        if (redU.cubes <= 2 && kmtU.cubes >= 4) {
          attempt = "red";
          useEv = redU.evasive > 0;
        } else if (kmtU.cubes <= 2 && redU.cubes >= 4) {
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
        st.lastCommentary = {
          side: p.activeSide,
          doctrine: this.doctrineBySide[p.activeSide].name,
          core: "主動權爭奪",
          actionName: "爭奪主動權",
          choiceText: "雙方擲紅藍單骰進行【爭奪主動權】，平手由原主動權方保留。",
          purposeText: "力爭連續行動主導權，搶佔翻牌或隱匿先機。",
        };
        eng.resolveVforI();
        return { ok: true, action: "vfori" };
      }

      // SI decision for deciderSide (inactive side!)
      const side = p.deciderSide;
      const pub = eng.getPublicSnapshot(side);
      const doc = this.doctrineBySide[side];
      const isBreakoutStop = Boolean(p.extra && p.extra.breakoutUnitId);

      // Evaluate urgency to steal Initiative:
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

      st.lastCommentary = {
        side,
        doctrine: doc.name,
        core: this.coreBySide[side] === "tree" ? "樹搜索深思核心" : "規則戰術核心",
        actionName: shouldRoll ? "發動奪權" : "放棄奪權換迴避",
        choiceText: shouldRoll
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
      eng.resolveSI(shouldRoll, evTarget ? evTarget.id : null);
      return { ok: true, action: "si" };
    }

    enumerateCandidates(eng, pub, side, doc, core) {
      const candidates = [];
      const scSt = eng.state.scenario.structured;
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const enRevealed = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed && u.revealed);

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
          score,
          actionName: "8. 亮牌宣告",
          choiceText: `令【${u.name}】${obj.label}！`,
          purposeText: "時機成熟，主動亮出真身收割關鍵戰略勝利分。",
          exec: () => eng.actionDeclareObjective(obj.unitId, obj.type),
        });
      }

      // ---- 2. ACTION 5: 圍殲交戰（限雙方皆已翻開真身且同格！） ----
      for (const pair of eng.getLegalEngagePairs(side)) {
        const att = pair.attacker;
        const def = pair.defender;
        const ratio = att.cubes / Math.max(1, def.cubes);
        if (ratio < 0.55) continue;
        const score = (62 + ratio * 22 + (def.cubes <= 3 ? 16 : 0)) * (doc.aggro || 1);
        candidates.push({
          kind: "engage",
          score,
          advantage: ratio >= 1.0,
          actionName: "5. 圍殲交戰",
          choiceText: `以已暴露真身【${att.name}（${att.cubes}塊）】對同格敵方真身【${def.name}（${def.cubes}塊）】發動【圍殲交戰】！`,
          purposeText: "敵方真身已暴露且我方兵力佔優，果斷發起山地梯隊圍殲擴大戰果！",
          exec: () => eng.actionEngage(att.id, def.id),
        });
      }

      // ---- 3. ACTION 1: 隱匿佈霧（暴露真身翻回問號＋同格補齊，保留主動權！） ----
      // Avoid hiding twice in a row with no move if already hid recently
      const lastLog = eng.state.logs[0];
      const justHid = lastLog && lastLog.tag === "隱匿佈霧" && lastLog.side === side;
      if (!justHid) {
        for (const u of myLiving) {
          if (!eng.canHideOrReplenish(u.id)) continue;
          const sameColLiving = myLiving.filter((x) => x.color === u.color);
          const exposedCount = sameColLiving.filter((x) => x.revealed).length;
          const missing = eng.getColorMissingBlanks(u.color);
          const threatened = enRevealed.some((e) => e.hex === u.hex && e.cubes >= u.cubes * 0.8);
          const preventsWipe = u.revealed && exposedCount >= Math.max(1, sameColLiving.length - 1);

          // Don't hide if we're currently standing ready to engage a weaker revealed enemy!
          const canKillHere = u.revealed && enRevealed.some((e) => e.hex === u.hex && u.cubes > e.cubes * 1.15);
          if (canKillHere) continue;

          let score = 0;
          if (u.revealed) {
            score = (56 + (threatened ? 26 : 0) + (preventsWipe ? 20 : 0) + missing * 5) * (doc.hideW || 1);
          } else if (missing >= 2) {
            score = (40 + missing * 7) * (doc.hideW || 1);
          }
          if (score > 25) {
            candidates.push({
              kind: "hide",
              score,
              preventsWipe,
              actionName: "1. 隱匿佈霧",
              choiceText: u.revealed
                ? `將已暴露的【${u.name}】於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 重新翻回問號面，並同格補放 ${missing} 枚空白問號！`
                : `於 ${root.INTEL_HELPERS.hexLabel(u.hex)} 同格補齊 ${missing} 枚空白問號重整迷霧！`,
              purposeText: preventsWipe
                ? "防止敵軍掀翻同色全部真身觸發全色清場，立刻蓋牌化影並保留主動權準備分路脫身！"
                : "加厚單格問號護盾並保留主動權，準備下一步分兵佯動。",
              exec: () => eng.actionHideAndFog(u.id),
            });
          }
        }
      }

      // ---- 4. ACTION 4 / 6 / 7: 三種統一偵查掃雷（零作弊貝葉斯推理！） ----
      const pushReconCandidate = (c, tableKind, actionName, weight = 1) => {
        const mod = eng.computeReconModifiers(side, c, tableKind);
        const hitProb = prob2d6AtLeast(9 - mod.totalMod);
        const realProb = this.estimateEnemyCounterRealProb(pub, c, eng);
        if (hitProb < 0.08) return;

        const oppUnrevealedSameCol = pub.enemyUnitsPublic.filter(
          (u) => u.color === c.color && !u.eliminated && !u.completed && !u.revealed
        ).length;
        const couldTriggerWipe = oppUnrevealedSameCol === 1;

        let score = (34 + hitProb * 44 + realProb * 28 + (c.intel ? 10 : 0) + (couldTriggerWipe ? 14 : 0)) * weight;
        // Prefer sweeping hexes where we can also follow up with Engage if real!
        if (myLiving.some((u) => u.revealed && u.hex === c.hex)) score += 9;
        if (tableKind === "infiltrate") score += 6;

        candidates.push({
          kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
          score,
          hitProb,
          couldTriggerWipe,
          actionName,
          choiceText: `於 ${root.INTEL_HELPERS.hexLabel(c.hex)} 對敵方${root.INTEL_HELPERS.COLOR_META[c.color].short}色問號發動【${actionName}】（修正 ${
            mod.totalMod >= 0 ? "+" : ""
          }${mod.totalMod}，命中率約 ${Math.round(hitProb * 100)}%）！`,
          purposeText: couldTriggerWipe
            ? `推算該色僅剩最後 1 支未暴露真身，掃雷命中即可一口氣清光全圖該色空白問號！`
            : `依單格修正（${mod.summary}）與真身推估（約 ${Math.round(realProb * 100)}%），逐層剝除敵軍迷霧！`,
          exec: () => eng.executeRecon(c.id, tableKind),
        });
      };

      // Table 1: Ground / Intel Recon
      for (const c of eng.getLegalGroundReconTargets(side)) {
        pushReconCandidate(c, "ground", "4. 偵查掃雷", doc.wipeW || 1);
      }

      // Table 2: KMT Air Recon & Air Strike
      if (side === "kmt") {
        for (const c of eng.getLegalAirReconTargets()) {
          pushReconCandidate(c, "air", "6. 空軍偵照", doc.airW || 1);
        }
        for (const ru of eng.getLegalAirStrikeTargets()) {
          const score = (52 + ru.cubes * 3.5) * (doc.airW || 1);
          candidates.push({
            kind: "air_strike",
            score,
            actionName: "6. 空襲轟炸",
            choiceText: `自鄰近機場起飛轟炸 ${root.INTEL_HELPERS.hexLabel(ru.hex)} 已暴露之【${ru.name}（${ru.cubes}塊）】！`,
            purposeText: "趁紅軍主力真身暴露於無山霧地帶，以空襲削弱其兵力木塊。",
            exec: () => eng.actionAirStrike(ru.id),
          });
        }
      }

      // Table 3: Black Guerrilla / White 保安團 Infiltration Recon
      for (const c of eng.getLegalInfiltrateTargets(side)) {
        pushReconCandidate(c, "infiltrate", "7. 滲透偵查", doc.scoutW || 1);
      }

      // ---- 5. ACTION 7: 佈設／移防偵察兵 ----
      const scoutRem = pub.scoutCap - pub.scouts[side].length;
      const legalScouts = eng.getLegalScoutDeployHexes(side);
      if (legalScouts.length > 0 && !(lastLog && lastLog.tag === "偵察佈哨" && lastLog.side === side)) {
        // Prefer hexes containing enemy un-flagged `?` counters!
        const hotHexes = legalScouts.filter((h) => pub.enemyCountersPublic.some((c) => c.hex === h && !c.intel));
        if (hotHexes.length > 0) {
          const bestH = hotHexes.sort((a, b) => {
            const ca = pub.enemyCountersPublic.filter((c) => c.hex === a && !c.intel).length;
            const cb = pub.enemyCountersPublic.filter((c) => c.hex === b && !c.intel).length;
            return cb - ca;
          })[0];
          const fromHex = scoutRem > 0 ? null : pub.scouts[side][0].hex;
          candidates.push({
            kind: "scout",
            score: (60 + (scoutRem > 0 ? 8 : 0)) * (doc.scoutW || 1),
            actionName: "7. 派出偵察兵",
            choiceText: `於 ${root.INTEL_HELPERS.hexLabel(bestH)} 佈設偵察兵，當場對格內敵方問號掛上「情報」標記！`,
            purposeText: "先掛上情報標記（＋2）與同格偵察兵（＋1），大幅拉高後續掃雷成功率！",
            exec: () => eng.actionDeployScout(bestH, fromHex),
          });
        } else if (scoutRem > 0 && pub.enemyCountersPublic.length > 0) {
          // Place scout on forward choke hex near closest enemy counter
          let bestH = null;
          let bestD = 99;
          for (const lh of legalScouts) {
            for (const ec of pub.enemyCountersPublic) {
              const d = root.INTEL_HELPERS.hexDistance(lh, ec.hex);
              if (d < bestD) {
                bestD = d;
                bestH = lh;
              }
            }
          }
          if (bestH && bestD <= 2) {
            candidates.push({
              kind: "scout",
              score: 36 * (doc.scoutW || 1),
              actionName: "7. 派出偵察兵",
              choiceText: `於前沿要衝 ${root.INTEL_HELPERS.hexLabel(bestH)} 潛伏佈哨偵察兵（保留主動權）！`,
              purposeText: "預先卡位敵軍問號可能必經之路，敵軍經過將自動觸發情報標記。",
              exec: () => eng.actionDeployScout(bestH, null),
            });
          }
        }
      }

      // ---- 6. ACTION 3: 整編（奪船／扎西整編） ----
      if (side === "red") {
        for (const u of myLiving) {
          if (!pub.zhaxiDone && u.hex === "1206") {
            candidates.push({
              kind: "reorg",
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
            if (FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek)) {
              candidates.push({
                kind: "reorg",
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

      // ---- 7. ACTION 2: 行軍移動（宣告同色存活縱隊集體／多路移動！） ----
      const myColors = [...new Set(myLiving.map((u) => u.color))];
      for (const col of myColors) {
        const colUnits = myLiving.filter((u) => u.color === col);
        const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
        const colRevealed = colUnits.filter((u) => u.revealed);
        if (colCounters.length === 0 && colRevealed.length === 0) continue;

        // Pick declared unit: either fastest (for bold spread/pursuit) or slowest (to mask heavy corps!)
        const sortedByMP = [...colUnits].sort((a, b) => b.mp - a.mp);
        const declUnit = eng.rng() < 0.65 ? sortedByMP[0] : sortedByMP[sortedByMP.length - 1];
        const declMP = declUnit.mp;

        // Determine target hexes for real units vs decoy blanks
        const goalHexes = this.getStrategicGoalsForSide(pub, eng, side);
        const decoyHexes = this.getDecoyTargetsForSide(pub, eng, side);

        const movePlans = [];
        let tacticalGain = 0;

        // Plan for hidden counters of this color
        const usedDecoys = new Set();
        for (const c of colCounters) {
          const realU = c.isReal ? colUnits.find((u) => u.id === c.realUnitId) : null;
          const budget = realU ? Math.min(declMP, realU.mp) : declMP;
          const isSec = realU ? realU.isSecurityCorps : declUnit.isSecurityCorps;

          let targetHex = null;
          if (realU) {
            // Real unit marches toward best objective (Red) or best enemy cluster/suspicious `?` (KMT)
            targetHex = this.pickBestTargetForReal(pub, eng, side, realU, goalHexes);
          } else {
            // Decoy blank: either stacks with friendly counters for thick fog/recon assist, OR splits to fake objective!
            const wantSplit = (doc.decoySpread || 1) >= 1.05 && eng.rng() < 0.65;
            if (wantSplit && decoyHexes.length > 0) {
              targetHex = decoyHexes.find((h) => !usedDecoys.has(h) && h !== c.hex) || decoyHexes[0];
              usedDecoys.add(targetHex);
            } else {
              // Move toward enemy `?` to boost friendly hex recon +1 or stack with friendly!
              targetHex = this.pickBestTargetForReal(pub, eng, side, declUnit, goalHexes);
            }
          }

          if (targetHex && targetHex !== c.hex) {
            const path = this.planPathToward(eng, side, col, isSec, c.hex, targetHex, budget);
            if (path.length > 0) {
              movePlans.push({ tokenId: c.id, path });
              const dBefore = root.INTEL_HELPERS.hexDistance(c.hex, targetHex);
              const dAfter = root.INTEL_HELPERS.hexDistance(path[path.length - 1], targetHex);
              tacticalGain += Math.max(1, (dBefore - dAfter) * (realU ? 4.5 : 2.2));
            }
          }
        }

        // Plan for revealed units of this color
        for (const u of colRevealed) {
          const targetHex = this.pickBestTargetForReal(pub, eng, side, u, goalHexes);
          if (targetHex && targetHex !== u.hex) {
            const path = this.planPathToward(eng, side, col, u.isSecurityCorps, u.hex, targetHex, u.mp);
            if (path.length > 0) {
              movePlans.push({ tokenId: `U:${u.id}`, path });
              tacticalGain += 4;
            }
          }
        }

        if (movePlans.length > 0) {
          const score = 38 + Math.min(34, tacticalGain);
          candidates.push({
            kind: "move",
            score,
            tacticalGain,
            actionName: "2. 行軍移動",
            choiceText: `宣告全部${root.INTEL_HELPERS.COLOR_META[col].name}按【${declUnit.name}（移動力 ${declMP}）】步調調動 ${movePlans.length} 枚算子行軍並交換主動權！`,
            purposeText:
              side === "red"
                ? "以真身搭配空白問號多路穿插或抱團推進，搶佔渡口要點並混淆敵軍判斷。"
                : "調動重兵與問號分隊逼近紅軍高嫌疑區域，疊加同格己方算子＋1 拉網壓迫！",
            exec: () => eng.executeMovePlan(col, declUnit.id, movePlans),
          });
        }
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
      } else {
        // KMT prioritizes defending goal cities & blocking breakout hexes, hunting revealed Red units, and sweeping high-suspicion `?`!
        for (const u of pub.enemyUnitsPublic) {
          if (!u.eliminated && !u.completed && u.revealed && u.hex) {
            goals.push({ hex: u.hex, w: 18 });
          }
        }
        for (const h of scSt.goalCities || []) if (!pub.markers.cityClaimed.kmt.has(h)) goals.push({ hex: h, w: 15 });
        for (const h of scSt.breakoutHexes || []) goals.push({ hex: h, w: 12 });
        if (pub.directives.kmt && !pub.directives.kmt.done && pub.directives.kmt.hexes) {
          for (const h of pub.directives.kmt.hexes) goals.push({ hex: h, w: 14 });
        }
        for (const c of pub.enemyCountersPublic) {
          const p = this.estimateEnemyCounterRealProb(pub, c, eng);
          goals.push({ hex: c.hex, w: 7 + p * 11 + (c.intel ? 5 : 0) });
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
      let bestHex = null;
      let bestScore = -1e9;
      for (const g of goals) {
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
