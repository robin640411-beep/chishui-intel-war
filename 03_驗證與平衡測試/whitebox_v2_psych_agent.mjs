// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第四代「以真亂假・人類心理戰」白箱神經網路核心 (whitebox_v2_psych_agent.mjs)
 *
 * 結合「博弈論（二階遞迴讀心）」與「認知欺敵心理學（以真亂假）」：
 *  1. 嚴格全零白紙起步：76 維主戰略 ＋ 24 維奪爭權 ＋ 6 維空白歸隊 ＋ 16 維山地野戰全部自 0.0000 起步，
 *     絕不預設任何心理戰加分——究竟「以真亂假」是絕世奇招、條件神兵，還是自尋死路，全交由實戰勝負說話！
 *  2. 嚴格零作弊遞迴預判：內嵌凍結之【三代 70 維反反讀心敵腦】作為對手心智模型，僅讀取公開盤面，
 *     全程通過 Proxy 陷阱檢核 0 次窺視敵方問號底牌！
 *  3. 解鎖四大合法「以真亂假」人類心理戰動作（100% 遵守三步驟行軍與同格可抽兵拆堆規則）：
 *     - 抽真留假・孤影單騎穿插（留空白在原地扮高嫌疑厚霧，單抽真身成 1 枚孤影裝單飛空白直插目標）
 *     - 逆向聲東擊西（空白大軍走正路吸目光，反派真身直插三代對手最不想理會的表面熱點）
 *     - 重兵孤影釣掃雷反咬（故意派 6 塊以上厚血非統帥主力單影貼敵，藉單格 ＋3 誘敵掃雷再爭權反吃）
 *     - 逆向空城直插危區（真身大膽孤影直闖敵機場或熱點，賭對手誤判為佯攻空白而不攔截）
 */
import {
  WhiteBoxPolicyHead,
  BLANK_FEATURE_NAMES,
  BATTLE_FEATURE_NAMES,
} from "./whitebox_neural_agent.mjs";
import {
  V2_MAIN_FEATURE_NAMES,
  WhiteBoxV2Brain,
} from "./whitebox_v2_agent.mjs";
import {
  V2_MACRO_NAMES,
  mapV2ActionToMacro,
  WhiteBoxV2ToMBrain,
} from "./whitebox_v2_tom_agent.mjs";
import {
  V2_TOM2_MAIN_FEATURE_NAMES,
  V2_TOM2_INIT_FEATURE_NAMES,
  WhiteBoxV2ToM2Brain,
  WhiteBoxV2ToM2DualController,
} from "./whitebox_v2_tom2_agent.mjs";

export const V2_PSYCH_MAIN_EXTRA = [
  "心理欺敵：抽真留假孤影穿插——留空白疊厚扮主力，單抽真身成孤影假裝單飛空白直插目標",
  "心理欺敵：逆向聲東擊西——空白大軍走常規吸目光，反派真身直插敵認定為假餌的表面熱點",
  "心理欺敵：重兵孤影釣掃雷反咬——以六塊以上厚血主力單影貼敵，藉單格加三誘敵翻牌反吃",
  "心理欺敵：逆向空城直插危區——真身孤影大膽闖入敵機場或危區，賭對手當成佯攻空白不攔截",
  "心理護欄：安全以真亂假條件——非毛蔣統帥且非瀕臨全色清場時執行以真亂假（防一翻即爆）",
  "心理反叛：節奏習慣養成後突變——前兩拍連打常規模式後，本拍突然切換以真亂假反殺",
];

export const V2_PSYCH_INIT_EXTRA = [
  "心理奪爭權：釣掃雷反咬收網——敵軍剛踩進我重兵孤影陷阱翻出主力，立刻全力爭權反吃",
  "心理奪爭權：以真亂假直插賽點——我方孤影真身已貼近目標且敵被假霧牽制，果斷搶權絕殺",
];

export const V2_PSYCH_MAIN_FEATURE_NAMES = [...V2_TOM2_MAIN_FEATURE_NAMES, ...V2_PSYCH_MAIN_EXTRA];
export const V2_PSYCH_INIT_FEATURE_NAMES = [...V2_TOM2_INIT_FEATURE_NAMES, ...V2_PSYCH_INIT_EXTRA];

function clamp(v, lo = -1, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function isSupremeCommanderUnit(u) {
  if (!u || !u.leaders) return false;
  return u.leaders.includes("毛澤東") || u.leaders.includes("蔣中正") || u.leaders.includes("蔣介石");
}

function parseVictoryInfo(v, side) {
  const oppSide = side === "red" ? "kmt" : "red";
  const flatten = (arr) => {
    const out = [];
    for (const r of arr || []) {
      if (r.type === "allOf") out.push(...flatten(r.clauses));
      else out.push(r);
    }
    return out;
  };
  const myFlat = flatten((v && v[side]) || []);
  const oppFlat = flatten((v && v[oppSide]) || []);
  const myAir = myFlat.filter((r) => r.type === "paralyzeAirbases");
  const myFullRev = myFlat.filter((r) => r.type === "fullReveal");
  const oppFullRev = oppFlat.filter((r) => r.type === "fullReveal");
  const myMapGoal = myFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));
  const oppMapGoal = oppFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));
  const myScore = myFlat.find((r) => r.type === "scoreTarget") || null;
  const oppScore = oppFlat.find((r) => r.type === "scoreTarget") || null;
  return {
    hasScore: Boolean(v && v.hasScore),
    myScoreTarget: myScore ? myScore.target : null,
    oppScoreTarget: oppScore ? oppScore.target : null,
    myAirHexSet: new Set(myAir.flatMap((r) => r.hexes || [])),
    myFullRevColors: new Set(myFullRev.flatMap((r) => r.targetColors || [])),
    oppFullRevColors: new Set(oppFullRev.flatMap((r) => r.targetColors || [])),
    myHasMapGoal: myMapGoal,
    oppHasMapGoal: oppMapGoal,
  };
}

export class WhiteBoxV2PsychBrain {
  constructor(side, seedBase = 7000) {
    this.side = side;
    this.gamesLearned = 0;
    this.mainHead = new WhiteBoxPolicyHead(`${side}_四代心理以真亂假主戰略`, V2_PSYCH_MAIN_FEATURE_NAMES, 40, seedBase + 11);
    this.initHead = new WhiteBoxPolicyHead(`${side}_四代心理以真亂假奪爭權`, V2_PSYCH_INIT_FEATURE_NAMES, 14, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_四代心理以真亂假空白歸隊`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_四代心理以真亂假山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
  }

  onNewScenario() {
    this.mainHead.resetBaselineForNewScenario();
    this.initHead.resetBaselineForNewScenario();
    this.blankHead.resetBaselineForNewScenario();
    this.battleHead.resetBaselineForNewScenario();
  }

  resetEpisode() {
    this.mainHead.resetEpisode();
    this.initHead.resetEpisode();
    this.blankHead.resetEpisode();
    this.battleHead.resetEpisode();
  }

  updateFromEpisode(reward, opts = {}) {
    this.gamesLearned++;
    const lr = opts.lr ?? 0.018;
    const gamma = opts.gamma ?? 0.965;
    const entBeta = opts.entBeta ?? 0.012;
    const l2 = opts.l2 ?? 0.00025;
    return {
      main: this.mainHead.updateFromEpisode(reward, { lr, gamma, entBeta, l2 }),
      init: this.initHead.updateFromEpisode(reward, { lr: lr * 0.9, gamma, entBeta, l2 }),
      blank: this.blankHead.updateFromEpisode(reward, { lr: lr * 0.85, gamma, entBeta, l2 }),
      battle: this.battleHead.updateFromEpisode(reward, { lr: lr * 0.9, gamma, entBeta, l2 }),
    };
  }

  serialize() {
    return {
      side: this.side,
      version: "v2.1_minimalist_psych_gen4",
      gamesLearned: this.gamesLearned,
      main: this.mainHead.serialize(),
      init: this.initHead.serialize(),
      blank: this.blankHead.serialize(),
      battle: this.battleHead.serialize(),
    };
  }

  loadSnapshot(snap) {
    this.gamesLearned = snap.gamesLearned || 0;
    this.mainHead.loadSnapshot(snap.main);
    this.initHead.loadSnapshot(snap.init);
    this.blankHead.loadSnapshot(snap.blank);
    this.battleHead.loadSnapshot(snap.battle);
  }

  describeWhiteBox() {
    return {
      side: this.side,
      gamesLearned: this.gamesLearned,
      main: this.mainHead.inspectWhiteBox(24, 8),
      init: this.initHead.inspectWhiteBox(12, 4),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }
}

export class WhiteBoxV2PsychDualController extends WhiteBoxV2ToM2DualController {
  constructor(v2Gen1Snapshot, v2Gen2ToMSnapshot, v2Gen3ToM2Snapshot, seed = 202777) {
    super(v2Gen1Snapshot, v2Gen2ToMSnapshot, seed);
    this.brains = {
      red: new WhiteBoxV2PsychBrain("red", seed + 101),
      kmt: new WhiteBoxV2PsychBrain("kmt", seed + 202),
    };

    // 內嵌「凍結之三代 70 維反反讀心敵腦」作為對手心理反應模型！
    const gen3Kmt = new WhiteBoxV2ToM2Brain("kmt", 51);
    gen3Kmt.loadSnapshot(v2Gen3ToM2Snapshot.kmt);
    const gen3Red = new WhiteBoxV2ToM2Brain("red", 62);
    gen3Red.loadSnapshot(v2Gen3ToM2Snapshot.red);
    this.oppGen3Brain = {
      red: gen3Kmt,
      kmt: gen3Red,
    };

    // 追蹤己方最近是否剛打過「常規步」或剛佈設「重兵孤影陷阱」（嚴格僅追蹤己方公開與自有記憶！）
    this.recentPsychHistory = { red: [], kmt: [] };
    this.activeBaitUnitId = { red: null, kmt: null };
  }

  resetMatchState() {
    super.resetMatchState();
    this.recentPsychHistory = { red: [], kmt: [] };
    this.activeBaitUnitId = { red: null, kmt: null };
  }

  /**
   * 利用三代 70 維對手大腦做公開盤面加權預判（繼承嚴格零作弊兩層遞迴，並納入三代對手權重特徵）
   */
  predictGen3OpponentFromPublic(eng, pub, observerSide) {
    // 先沿用完全零作弊之二階遞迴推演（得出對手眼中的我 oppPredOfMe 與對手二代讀心預測），
    // 再額外檢查三代敵腦對「表面熱點迴避／明牌強壓／表三破霧」的傾向修正！
    const basePred = this.predictRecursiveFromPublic(eng, pub, observerSide);
    const oppG3 = this.oppGen3Brain[observerSide];
    const w3 = oppG3.mainHead.wLin;

    // 估算三代對手對「追表面熱點」之戒心（三代紅 w[56] ≈ -0.96，三代藍 w[56] ≈ -0.42）
    const oppHotspotSkepticism = clamp(-w3[56], 0, 1);
    // 估算三代對手是否偏好以明牌重兵硬壓（三代藍 w[1] ≈ +0.84）
    const oppOpenAggression = clamp(w3[1] + 0.5 * w3[38], 0, 1);

    return {
      ...basePred,
      oppHotspotSkepticism,
      oppOpenAggression,
    };
  }

  /**
   * 增補四大合法「以真亂假」人類心理戰行軍候選動作（全數遵守三步驟行軍移動與同格可抽兵拆堆規則！）
   */
  appendPsychDeceptionMoves(baseCands, eng, pub, side, pred3, rng) {
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
    const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const myCmd = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;

    const myObjHexes = [
      ...new Set([...eng.getScenarioTargetHexes(side), ...(side === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
    ];
    const oppObjHexes = [...new Set(eng.getScenarioTargetHexes(side === "red" ? "kmt" : "red"))];
    const airbaseHexes = (globalThis.INTEL_GAME_DATA.meta.airbases || []).filter((ab) =>
      side === "red" ? eng.isAirbaseActive(ab) : eng.isAirbaseControlledByRed(ab)
    );
    const enemyHexes = [
      ...new Set([
        ...pub.enemyCountersPublic.map((c) => c.hex),
        ...oppLiving.filter((u) => u.revealed && u.hex).map((u) => u.hex),
      ]),
    ];
    const enemyExpectedMeHex = pred3.oppExpectedMyHotspots[0] || pred3.topHotspotHexes[0] || null;
    const oppHotSet = new Set([...pred3.topHotspotHexes, ...pred3.oppExpectedMyHotspots.slice(0, 1)]);

    const refBase = baseCands[0] ? baseCands[0].features : new Float64Array(V2_MAIN_FEATURE_NAMES.length);
    const mkBaseMoveFeat = (featIdx, props = {}) => {
      const x = new Float64Array(V2_MAIN_FEATURE_NAMES.length);
      for (let i = 44; i <= 55; i++) x[i] = refBase[i];
      x[featIdx] = 1.0;
      x[24] = 1.0; // handover
      if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
      if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
      if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
      if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
      if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
      if (props.guardCommander) x[41] = 1.0;
      if (props.goalProgress) x[42] = clamp(props.goalProgress, 0, 1);
      if (props.airbasePureSuppress) x[43] = 1.0;
      return x;
    };

    const evalTerrainSafety = (fromHex, toHex) => {
      const hTo = HEXES[toHex];
      let s = 0;
      if (hTo && hTo.fog) s += 0.6;
      if (side === "red") {
        const wasAir = eng.isWithinAirRange(fromHex);
        const nowAir = eng.isWithinAirRange(toHex);
        if (wasAir && !nowAir) s += 0.5;
        if (!wasAir && nowAir) s -= 0.7;
      }
      return clamp(s);
    };

    const nearestOf = (fromHex, pool) => {
      let best = null;
      let bestD = 999;
      for (const h of pool) {
        const d = helpers.hexDistance(fromHex, h);
        if (d < bestD) {
          bestD = d;
          best = h;
        }
      }
      return { hex: best, dist: bestD };
    };

    const extra = [];
    const myColors = [...new Set(myLiving.map((u) => u.color))];

    for (const col of myColors) {
      const colLiving = myLiving.filter((u) => u.color === col);
      const hiddenUnits = colLiving.filter((u) => !u.revealed);
      const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
      if (hiddenUnits.length === 0 || colCounters.length === 0) continue;

      const nearWipeThisColor = hiddenUnits.length <= 1;
      const declUnit = [...hiddenUnits].sort((a, b) => b.mp - a.mp)[0];
      const budget = declUnit.mp;
      const isSec = Boolean(declUnit.isSecurityCorps);

      const byHex = new Map();
      for (const c of colCounters) {
        if (!byHex.has(c.hex)) byHex.set(c.hex, []);
        byHex.get(c.hex).push(c);
      }

      const unitById = new Map(colLiving.map((u) => [u.id, u]));
      const realCounters = colCounters.filter((c) => c.isReal);
      const pureBlankHexes = [];
      for (const [hx, grp] of byHex.entries()) {
        if (grp.every((c) => !c.isReal)) pureBlankHexes.push(hx);
      }

      // ==================== 招式一：抽真留假・孤影單騎穿插 ====================
      // 同一格同時有真身與至少 1 枚空白時，把空白留在原地裝「高嫌疑厚霧」，單獨抽出真身 1 枚假裝成單飛空白直插目標！
      const goalPool = myObjHexes.length > 0 ? myObjHexes : oppObjHexes;
      if (goalPool.length > 0) {
        for (const rc of realCounters) {
          const grp = byHex.get(rc.hex) || [];
          const hasSameHexBlank = grp.some((c) => !c.isReal);
          if (!hasSameHexBlank) continue;
          const uObj = unitById.get(rc.realUnitId);
          const isCmd = Boolean(uObj && isSupremeCommanderUnit(uObj));
          const nr = nearestOf(rc.hex, goalPool);
          if (!nr.hex || nr.hex === rc.hex) continue;
          const p = this.bfsShortestPath(eng, side, col, isSec, rc.hex, nr.hex, budget);
          if (p.length === 0) continue;
          const endH = p[p.length - 1];
          const dd = helpers.hexDistance(rc.hex, nr.hex) - helpers.hexDistance(endH, nr.hex);
          extra.push({
            kind: "move",
            moveTag: "以真亂假孤影穿插",
            psychKind: "lone_real_infiltrate",
            psychSafe: !isCmd && !nearWipeThisColor,
            psychRealUnitId: rc.realUnitId,
            movePlans: [{ tokenId: rc.id, path: [...p] }],
            label: `行軍(${col}/抽真留假孤影穿插)@${endH}`,
            features: mkBaseMoveFeat(3, {
              declaredMpNorm: (budget - 4) / 2,
              moveRatio: 1 / colCounters.length,
              distDeltaNorm: dd / 5,
              decoyPureFlag: -1.0,
              terrainSafety: evalTerrainSafety(rc.hex, endH),
              goalProgress: 0.78,
            }),
            exec: () => eng.executeMovePlan(col, declUnit.id, [{ tokenId: rc.id, path: [...p] }]),
          });
          break; // 每色取一個代表真身，避免候選膨脹
        }
      }

      // ==================== 招式二：逆向聲東擊西（空白走正路扮主力 ＋ 真身直插敵認定為假餌的表面熱點！） ====================
      if (realCounters.length > 0 && pureBlankHexes.length > 0 && enemyExpectedMeHex) {
        const rc = realCounters[0];
        const uObj = unitById.get(rc.realUnitId);
        const isCmd = Boolean(uObj && isSupremeCommanderUnit(uObj));
        const realPath =
          rc.hex !== enemyExpectedMeHex ? this.bfsShortestPath(eng, side, col, isSec, rc.hex, enemyExpectedMeHex, budget) : [];
        const altBlankPool = [...myObjHexes, ...oppObjHexes, ...airbaseHexes].filter((h) => h !== enemyExpectedMeHex);
        const plans = [];
        let movedBlank = false;
        let endH = enemyExpectedMeHex;

        if (realPath.length > 0) {
          endH = realPath[realPath.length - 1];
          // 只抽真身 1 枚單騎直插表面熱點（完全偽裝成單飛誘餌空白！）
          plans.push({ tokenId: rc.id, path: [...realPath] });

          for (const bhx of pureBlankHexes.slice(0, 2)) {
            const bPool = altBlankPool.length > 0 ? altBlankPool : enemyHexes;
            const nr = nearestOf(bhx, bPool);
            if (nr.hex && nr.hex !== bhx) {
              const bp = this.bfsShortestPath(eng, side, col, isSec, bhx, nr.hex, budget);
              if (bp.length > 0) {
                movedBlank = true;
                for (const c of byHex.get(bhx)) plans.push({ tokenId: c.id, path: [...bp] });
              }
            }
          }
        }
        if (movedBlank && plans.length >= 2) {
          const dd = helpers.hexDistance(rc.hex, enemyExpectedMeHex) - helpers.hexDistance(endH, enemyExpectedMeHex);
          extra.push({
            kind: "move",
            moveTag: "逆向以真亂假聲東擊西",
            psychKind: "reverse_feint",
            psychSafe: !isCmd && !nearWipeThisColor,
            psychRealUnitId: rc.realUnitId,
            movePlans: plans,
            label: `行軍(${col}/逆向以真亂假)@${endH}`,
            features: mkBaseMoveFeat(3, {
              declaredMpNorm: (budget - 4) / 2,
              moveRatio: plans.length / colCounters.length,
              distDeltaNorm: dd / 5,
              decoyPureFlag: 0.0,
              terrainSafety: evalTerrainSafety(rc.hex, endH),
              goalProgress: 0.74,
            }),
            exec: () => eng.executeMovePlan(col, declUnit.id, plans),
          });
        }
      }

      // ==================== 招式三：重兵孤影釣掃雷反咬（故意派 ≥6 塊厚血主力單影貼敵誘翻反吃！） ====================
      if (enemyHexes.length > 0) {
        const heavyReal = realCounters.find((rc) => {
          const u = unitById.get(rc.realUnitId);
          return u && u.cubes >= 6 && !isSupremeCommanderUnit(u);
        });
        if (heavyReal) {
          const nrEn = nearestOf(heavyReal.hex, enemyHexes);
          if (nrEn.hex && nrEn.hex !== heavyReal.hex && nrEn.dist <= budget + 2) {
            const p = this.bfsShortestPath(eng, side, col, isSec, heavyReal.hex, nrEn.hex, budget);
            if (p.length > 0) {
              const endH = p[p.length - 1];
              const dd = helpers.hexDistance(heavyReal.hex, nrEn.hex) - helpers.hexDistance(endH, nrEn.hex);
              extra.push({
                kind: "move",
                moveTag: "重兵孤影釣掃雷反咬",
                psychKind: "heavy_bait",
                psychSafe: !nearWipeThisColor,
                psychRealUnitId: heavyReal.realUnitId,
                movePlans: [{ tokenId: heavyReal.id, path: [...p] }],
                label: `行軍(${col}/重兵孤影釣掃雷)@${endH}`,
                features: mkBaseMoveFeat(5, {
                  declaredMpNorm: (budget - 4) / 2,
                  moveRatio: 1 / colCounters.length,
                  distDeltaNorm: dd / 5,
                  decoyPureFlag: -1.0,
                  terrainSafety: evalTerrainSafety(heavyReal.hex, endH),
                }),
                exec: () => eng.executeMovePlan(col, declUnit.id, [{ tokenId: heavyReal.id, path: [...p] }]),
              });
            }
          }
        }
      }

      // ==================== 招式四：逆向空城直插危區（真身大膽孤影直插敵機場或敵高危熱點，賭對手誤判為佯攻空白！） ====================
      const dangerPool =
        side === "red"
          ? airbaseHexes.length > 0
            ? airbaseHexes
            : [...oppHotSet]
          : oppObjHexes.length > 0
            ? oppObjHexes
            : [...oppHotSet];
      if (dangerPool.length > 0) {
        const boldReal = realCounters.find((rc) => {
          const u = unitById.get(rc.realUnitId);
          return u && !isSupremeCommanderUnit(u);
        });
        if (boldReal) {
          const nr = nearestOf(boldReal.hex, dangerPool);
          if (nr.hex && nr.hex !== boldReal.hex && nr.dist <= budget + 2) {
            const p = this.bfsShortestPath(eng, side, col, isSec, boldReal.hex, nr.hex, budget);
            if (p.length > 0) {
              const endH = p[p.length - 1];
              const dd = helpers.hexDistance(boldReal.hex, nr.hex) - helpers.hexDistance(endH, nr.hex);
              extra.push({
                kind: "move",
                moveTag: "逆向空城直插危區",
                psychKind: "bold_danger_zone",
                psychSafe: !nearWipeThisColor,
                psychRealUnitId: boldReal.realUnitId,
                movePlans: [{ tokenId: boldReal.id, path: [...p] }],
                label: `行軍(${col}/逆向空城闖危區)@${endH}`,
                features: mkBaseMoveFeat(side === "red" && airbaseHexes.includes(nr.hex) ? 8 : 4, {
                  declaredMpNorm: (budget - 4) / 2,
                  moveRatio: 1 / colCounters.length,
                  distDeltaNorm: dd / 5,
                  decoyPureFlag: -1.0,
                  terrainSafety: evalTerrainSafety(boldReal.hex, endH),
                  airbasePureSuppress: side === "red" && airbaseHexes.includes(nr.hex),
                  goalProgress: myObjHexes.includes(nr.hex) ? 0.8 : 0.4,
                }),
                exec: () => eng.executeMovePlan(col, declUnit.id, [{ tokenId: boldReal.id, path: [...p] }]),
              });
            }
          }
        }
      }
    }

    return extra;
  }

  /**
   * 建構完整 76 維主戰略候選（70 維三代特徵 ＋ 6 維心理欺敵「以真亂假」感測器）
   */
  enumerateV2PsychMainCandidates(eng, pub, side, rng) {
    // 先產出完整 70 維三代候選與預判，再針對三代敵腦補上心理欺敵屬性並增補四大「以真亂假」動作
    const baseCands56 = this.enumerateMainCandidates(eng, pub, side, rng);
    const pred3 = this.predictGen3OpponentFromPublic(eng, pub, side);
    const tom2Extra = this.appendToM2MoveCandidates(baseCands56, eng, pub, side, pred3, rng);
    const psychExtra = this.appendPsychDeceptionMoves(baseCands56, eng, pub, side, pred3, rng);
    const allCands = [...baseCands56, ...tom2Extra, ...psychExtra];

    const helpers = globalThis.INTEL_HELPERS;
    const myCmd = pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && isSupremeCommanderUnit(u)) || null;
    const topHot = pred3.topHotspotHexes;
    const oppExpMyHot = pred3.oppExpectedMyHotspots;
    const histMacro = this.recentSelfMacroHistory[side] || [];
    const lastTwoSameAsOppPred =
      histMacro.length >= 2 &&
      histMacro[histMacro.length - 1] === pred3.oppExpectedMyTopMacro &&
      histMacro[histMacro.length - 2] === pred3.oppExpectedMyTopMacro;

    // 心理學：前兩拍都打「常規非以真亂假」動作時，本拍切入「以真亂假」觸發節奏反叛效應！
    const pHist = this.recentPsychHistory[side] || [];
    const conditionedNormal = pHist.length >= 2 && !pHist[pHist.length - 1] && !pHist[pHist.length - 2];

    const getCandTargetHex = (c) => {
      const m = String(c.label || "").match(/@(\d{4})/);
      return m ? m[1] : null;
    };
    const isNearPool = (hx, pool, scoreMap) => {
      if (!hx || !pool || pool.length === 0) return 0;
      let best = (scoreMap && scoreMap.get(hx)) || 0;
      for (const th of pool) {
        const d = helpers.hexDistance(hx, th);
        if (d === 0) best = Math.max(best, 1.0);
        else if (d === 1) best = Math.max(best, 0.65);
      }
      return best;
    };

    const upgraded = allCands.map((c) => {
      const x = new Float64Array(V2_PSYCH_MAIN_FEATURE_NAMES.length);
      x.set(c.features, 0);

      const th = getCandTargetHex(c);
      const hotProx = isNearPool(th, topHot, pred3.hotspotScores);
      const susVal = th ? pred3.suspicionByHex.get(th) || 0 : 0;
      const isMove = c.kind === "move";
      const mt = c.moveTag || "";
      const isBlockAct =
        c.kind === "scout" ||
        c.kind === "destroy_bridge" ||
        c.kind === "pillbox" ||
        c.kind === "engage" ||
        c.kind === "air_strike" ||
        c.kind === "guerrilla_ambush" ||
        (isMove && (mt.includes("攔截") || mt.includes("逼近") || mt.includes("圍獵") || mt.includes("機場")));

      // ---- 56..63 一階心智 ----
      if (isBlockAct) {
        if (hotProx > 0) x[56] = hotProx;
        else if (isMove && (mt.includes("攔截") || mt.includes("機場")) && pred3.oppGoalThreat > 0.3) x[56] = pred3.oppGoalThreat;
      }
      if (c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate" || c.kind === "scout") x[57] = susVal;
      if (pred3.oppGoalThreat > 0.25) {
        if (c.kind === "objective" || c.kind === "destroy_bridge" || c.kind === "pillbox" || c.kind === "engage" || (isMove && (mt.includes("目標") || mt.includes("機場")))) {
          x[58] = pred3.oppGoalThreat;
        }
      }
      if (pred3.oppCombatThreat > 0.15) {
        if (c.kind === "hide" || c.kind === "recall_blank" || c.features[41] > 0.5 || (isMove && (mt.includes("脫離") || c.features[37] > 0.3))) {
          x[59] = pred3.oppCombatThreat;
        }
      }
      if (pred3.oppReconThreat > 0.15) {
        if (c.kind === "hide" || c.kind === "split" || (isMove && (mt.includes("厚霧") || mt.includes("佯動")))) x[60] = pred3.oppReconThreat;
      }
      if (isMove && (mt.includes("繞翼") || mt.includes("脫離") || mt.includes("自由"))) {
        x[61] = clamp(pred3.oppCombatThreat + pred3.oppReconThreat + 0.35 * pred3.oppGoalThreat, 0, 1);
      }
      if (c.features[27] > 0.5) x[62] = clamp(pred3.oppCombatThreat + 0.5 * (hotProx > 0 ? 1 : 0), 0, 1);
      if (isMove && c.features[36] > 0.5) x[63] = clamp(0.5 + 0.5 * (pred3.oppGoalThreat + pred3.oppReconThreat), 0, 1);

      // ---- 64..69 二階反反讀心 ----
      if (c.tom2Kind === "cold_pivot") x[64] = clamp(0.6 + 0.4 * (pred3.oppGoalThreat + pred3.oppCombatThreat), 0, 1);
      else if (isMove && th && (mt.includes("目標") || mt.includes("機場")) && oppExpMyHot.length > 0 && !oppExpMyHot.includes(th) && hotProx < 0.3) x[64] = 0.55;
      if (c.tom2Kind === "linked_feint") x[65] = clamp(0.65 + 0.35 * (pred3.oppReconThreat + pred3.oppGoalThreat), 0, 1);
      if (c.tom2Kind === "cicada_escape") x[66] = clamp(0.6 + 0.4 * (pred3.oppReconThreat + pred3.oppCombatThreat), 0, 1);
      else if ((c.kind === "hide" || (isMove && mt.includes("厚霧"))) && pred3.oppTopSuspectOfMyHex) {
        const mySus = pred3.oppSuspectOfMyHex.get(pred3.oppTopSuspectOfMyHex) || 0;
        if (mySus >= 0.45 && (pred3.oppReconThreat > 0.15 || pred3.oppCombatThreat > 0.15)) x[66] = clamp(mySus * 0.7, 0, 1);
      }
      if (c.tom2Kind === "counter_pocket") x[67] = clamp(0.5 + 0.5 * pred3.cmdDangerScore, 0, 1);
      else if (pred3.cmdDangerScore > 0.2) {
        if (c.features[41] > 0.5) x[67] = pred3.cmdDangerScore;
        else if (myCmd && myCmd.hex && (c.kind === "engage" || c.kind === "pillbox") && th && helpers.hexDistance(th, myCmd.hex) <= 1) x[67] = clamp(0.8 * pred3.cmdDangerScore, 0, 1);
      }
      if ((c.kind === "infiltrate" || c.kind === "recon" || c.kind === "air_recon" || c.kind === "engage" || c.kind === "guerrilla_ambush") && (hotProx > 0.45 || susVal > 0.55)) {
        x[68] = clamp(0.55 * hotProx + 0.45 * susVal, 0, 1);
      }
      const candMacro = mapV2ActionToMacro(c.kind, mt);
      if (lastTwoSameAsOppPred && candMacro !== pred3.oppExpectedMyTopMacro) x[69] = 1.0;
      else if (histMacro.length >= 1 && histMacro[histMacro.length - 1] === pred3.oppExpectedMyTopMacro && candMacro !== pred3.oppExpectedMyTopMacro) x[69] = 0.45;

      // ---- 70..75 全新心理學「以真亂假」感測器 ----
      const isPsych = Boolean(c.psychKind);
      if (c.psychKind === "lone_real_infiltrate") x[70] = 1.0;
      if (c.psychKind === "reverse_feint") x[71] = clamp(0.65 + 0.35 * pred3.oppHotspotSkepticism, 0, 1);
      if (c.psychKind === "heavy_bait") x[72] = 1.0;
      if (c.psychKind === "bold_danger_zone") x[73] = clamp(0.6 + 0.4 * pred3.oppHotspotSkepticism, 0, 1);
      if (isPsych && c.psychSafe) x[74] = 1.0;
      if (isPsych && conditionedNormal) x[75] = 1.0;

      return { ...c, features: x };
    });

    return { candidates: upgraded, prediction: pred3 };
  }

  /**
   * 奪爭權升級為 24 維（22 維三代 ＋ 2 維心理「以真亂假收網」感測器）
   */
  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
    const pub = eng.getPublicSnapshot(side);
    const pred3 = this.predictGen3OpponentFromPublic(eng, pub, side);
    const brain = this.brains[side];
    const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const vInfo = parseVictoryInfo(pub.victory, side);
    const evUnit = living.find((u) => u.evasive > 0) || null;
    const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
    const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
    const oppSide = side === "red" ? "kmt" : "red";
    const oppTargets = eng.getScenarioTargetHexes(oppSide);
    const myTargets = eng.getScenarioTargetHexes(side);
    const oppNearGoal =
      (vInfo.oppScoreTarget && oppVP >= vInfo.oppScoreTarget - 3) ||
      oppTargets.some(
        (th) =>
          pub.enemyCountersPublic.some((c) => helpers.hexDistance(c.hex, th) <= 1) ||
          oppLiving.some((u) => u.revealed && u.hex && helpers.hexDistance(u.hex, th) <= 1)
      )
        ? 1
        : 0;
    const myCmd = living.find((u) => isSupremeCommanderUnit(u));
    const oppCmd = oppLiving.find((u) => isSupremeCommanderUnit(u));
    const myCmdExp = myCmd && myCmd.revealed ? 1 : 0;
    const oppCmdExp = oppCmd && oppCmd.revealed ? 1 : 0;
    const leadN = vInfo.hasScore ? clamp((myVP - oppVP) / 8.0) : 0;
    const failN = clamp(pub.failureCount / 5, 0, 1);
    const evN = clamp(living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);
    const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;

    const oppTopHot = pred3.topHotspotHexes[0] || null;
    const myHexesAtOppHot = oppTopHot ? pub.friendlyCounters.filter((c) => c.hex === oppTopHot) : [];
    const oppChasingPureBlank =
      myHexesAtOppHot.length > 0 && myHexesAtOppHot.every((c) => !c.isReal) && pred3.oppGoalThreat < 0.35 ? 1.0 : 0.0;

    // 心理感測 22：我剛派出的重兵孤影陷阱被敵翻開且同格有敵軍可反吃！
    const baitU = this.activeBaitUnitId[side] ? living.find((u) => u.id === this.activeBaitUnitId[side]) : null;
    const baitSprung =
      baitU && baitU.revealed && baitU.cubes >= 5 && oppLiving.some((e) => e.revealed && e.hex === baitU.hex) ? 1.0 : 0.0;
    // 心理感測 23：我方孤影真身已貼近目標格（距離 ≤ 1）且對手正被假霧牽制，搶權直接絕殺！
    const loneRealNearGoal = pub.friendlyCounters.some((c) => {
      if (!c.isReal) return false;
      const sameHexCnt = pub.friendlyCounters.filter((x) => x.hex === c.hex && x.color === c.color).length;
      return sameHexCnt === 1 && myTargets.some((th) => helpers.hexDistance(c.hex, th) <= 1);
    })
      ? 1.0
      : 0.0;

    if (p.kind === "VforI") {
      const justSplit = String(p.reason || "").includes("拆分");
      const mkV = (spendEv) => {
        const x = new Float64Array(V2_PSYCH_INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[6] = oppNearGoal;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[13] = -leadN;
          x[14] = myCmdExp;
          x[15] = oppCmdExp;
          x[16] = pred3.oppGoalThreat;
          x[17] = pred3.oppCombatThreat;
          x[19] = pred3.cmdDangerScore;
          x[20] = clamp(pred3.oppReconThreat + 0.5 * pred3.oppGoalThreat, 0, 1);
          x[22] = baitSprung;
          x[23] = loneRealNearGoal;
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = leadN;
          x[18] = clamp(1 - pred3.oppGoalThreat - pred3.oppCombatThreat, 0, 1);
          x[21] = oppChasingPureBlank;
        }
        return x;
      };
      const cands = [{ features: mkV(false), exec: () => eng.resolveVforI({ spendEvasive: false }) }];
      if (evUnit) cands.push({ features: mkV(true), exec: () => eng.resolveVforI({ spendEvasive: true }) });
      brain.initHead.select(cands, eng.rng, temp, record).candidate.exec();
      return { ok: true, action: "vfori" };
    }

    const myExp = living.filter((u) => u.revealed);
    const oppExp = oppLiving.filter((u) => u.revealed);
    const dangerSameHex = myExp.some((u) => oppExp.some((e) => e.hex === u.hex)) ? 1 : 0;
    const nearMyWipe = ["red", "black", "blue", "white"].some((col) => {
      const us = living.filter((u) => u.color === col);
      return us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed);
    })
      ? 1
      : 0;

    const mkS = (attempt, spendEv, useSkill) => {
      const x = new Float64Array(V2_PSYCH_INIT_FEATURE_NAMES.length);
      if (attempt) {
        x[0] = 1;
        if (spendEv) {
          x[2] = 1;
          x[10] = evN;
          x[11] = inFog;
        }
        if (useSkill) x[3] = 1;
        x[5] = failN;
        x[6] = oppNearGoal;
        x[7] = dangerSameHex;
        x[8] = nearMyWipe;
        x[9] = oppExp.length > 0 ? 1 : 0;
        x[13] = -leadN;
        x[14] = myCmdExp;
        x[15] = oppCmdExp;
        x[16] = pred3.oppGoalThreat;
        x[17] = pred3.oppCombatThreat;
        x[19] = pred3.cmdDangerScore;
        x[20] = clamp(pred3.oppReconThreat + 0.5 * pred3.oppGoalThreat, 0, 1);
        x[22] = baitSprung;
        x[23] = loneRealNearGoal;
      } else {
        x[1] = 1;
        x[13] = leadN;
        x[18] = clamp(1 - pred3.oppGoalThreat - pred3.oppCombatThreat, 0, 1);
        x[21] = oppChasingPureBlank;
      }
      return x;
    };

    const cands = [
      {
        features: mkS(false, false, false),
        exec: () => {
          const evTgt = living.length > 0 ? living[Math.floor(eng.rng() * living.length)].id : null;
          eng.resolveSI(false, evTgt);
        },
      },
      { features: mkS(true, false, false), exec: () => eng.resolveSI(true, null, { spendEvasive: false }) },
    ];
    if (evUnit) {
      cands.push({ features: mkS(true, true, false), exec: () => eng.resolveSI(true, null, { spendEvasive: true }) });
    }
    const canLin = side === "red" && eng.canUseLeaderSkill("red", "林彪");
    const canDie6 =
      (side === "red" && eng.canUseLeaderSkill("red", "朱德")) ||
      (side === "kmt" && eng.canUseLeaderSkill("kmt", "吳奇偉"));
    if (canLin || canDie6) {
      cands.push({
        features: mkS(true, false, true),
        exec: () => eng.resolveSI(true, null, { useLinBiao: canLin, useDieTo6: !canLin && canDie6 }),
      });
    }
    brain.initHead.select(cands, eng.rng, temp, record).candidate.exec();
    return { ok: true, action: "si" };
  }

  step(eng, temp = 1.0, record = true) {
    const st = eng.state;
    if (!st || st.ended) return { ok: false, reason: "ended" };

    if (st.battle) return this.stepBattle(eng, temp, record);
    if (st.pendingBlankReturn) return this.stepBlankReturn(eng, temp, record);
    if (st.pendingInitiative) return this.stepInitiative(eng, temp, record);

    const side = st.initiative;
    const oppSide = side === "red" ? "kmt" : "red";
    if (this.turnGuard.lastInitiative !== side) {
      this.turnGuard.lastInitiative = side;
      this.turnGuard.keepStreak = 0;
      this.turnGuard.toggledUnitIds.clear();
      this.turnGuard.scoutRelocatedThisStreak = false;
    }

    const pub = eng.getPublicSnapshot(side);
    const { candidates, prediction } = this.enumerateV2PsychMainCandidates(eng, pub, side, eng.rng);
    const picked = this.brains[side].mainHead.select(candidates, eng.rng, temp, record);
    const chosen = picked.candidate;

    const actualMacro = mapV2ActionToMacro(chosen.kind, chosen.moveTag || "");
    this.recentSelfMacroHistory[side].push(actualMacro);
    if (this.recentSelfMacroHistory[side].length > 6) this.recentSelfMacroHistory[side].shift();

    this.recentPsychHistory[side].push(Boolean(chosen.psychKind));
    if (this.recentPsychHistory[side].length > 6) this.recentPsychHistory[side].shift();
    if (chosen.psychKind === "heavy_bait" && chosen.psychRealUnitId) {
      this.activeBaitUnitId[side] = chosen.psychRealUnitId;
    }

    let predEval = null;
    const prevOppPred = this.lastPredictionByObserver[oppSide];
    if (prevOppPred) {
      predEval = {
        predictorSide: oppSide,
        predictedMacro: prevOppPred.topMacroIdx,
        actualMacro,
        hitTop1: actualMacro === prevOppPred.topMacroIdx,
        hitTop3: prevOppPred.top3Macros.includes(actualMacro),
      };
      this.lastPredictionByObserver[oppSide] = null;
    }
    this.lastPredictionByObserver[side] = prediction;

    if (chosen.keepsInit) {
      this.turnGuard.keepStreak++;
      if (chosen.onExecTag) this.turnGuard.toggledUnitIds.add(chosen.onExecTag);
      if (chosen.isScoutReloc) this.turnGuard.scoutRelocatedThisStreak = true;
    } else {
      this.turnGuard.keepStreak = 0;
      this.turnGuard.toggledUnitIds.clear();
      this.turnGuard.scoutRelocatedThisStreak = false;
    }

    const res = chosen.exec();
    let failedExec = false;
    if (!res || !res.ok) {
      failedExec = true;
      eng.handoverInitiative("四代心理以真亂假回退移交主動權");
    }
    return {
      ok: true,
      failedExec,
      failMsg: failedExec && res ? res.msg : "",
      side,
      kind: chosen.kind,
      label: chosen.label,
      moveTag: chosen.moveTag || "",
      psychKind: chosen.psychKind || null,
      predEval,
    };
  }
}
