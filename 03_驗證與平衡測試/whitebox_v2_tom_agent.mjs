// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二版極簡新規・換邊心智預判雙層白箱神經網路 (whitebox_v2_tom_agent.mjs)
 *
 * 嚴格延續零作弊 ＋ 全零白紙起步原則：
 *  - 新紅腦（64 維主戰略 ＋ 19 維奪爭權，全由 0.0000 起步）掛載「第二版修訂一藍腦（1,200 局凍結權重）」預判藍方；
 *  - 新藍腦（64 維主戰略 ＋ 19 維奪爭權，全由 0.0000 起步）掛載「第二版修訂一紅腦（1,200 局凍結權重）」預判紅方！
 *  - 預判器嚴格只讀取己方公開視角 eng.getPublicSnapshot(side)，絕不窺視敵方問號底牌，
 *    完整納入第二版新規則（五類劇本勝利目標、毛蔣雙統帥斬首與護駕、一骰兩用殘兵斬將、零分機場攻防）推演對手下一拍動向！
 */
import {
  WhiteBoxPolicyHead,
  BLANK_FEATURE_NAMES,
  BATTLE_FEATURE_NAMES,
} from "./whitebox_neural_agent.mjs";
import {
  V2_MAIN_FEATURE_NAMES,
  V2_INIT_FEATURE_NAMES,
  WhiteBoxV2Brain,
  WhiteBoxV2DualController,
} from "./whitebox_v2_agent.mjs";

export const V2_TOM_MAIN_EXTRA = [
  "心智預判：本動作直接壓制或攔截對手預判最熱點格",
  "心智預判：鎖定對手「最像真身」高嫌疑問號掃雷或逼近",
  "心智預判：預判對手下拍將衝刺劇本目標或搶攻機場（高警訊下攔阻或搶先達標）",
  "心智預判：預判對手下拍將圍殲、空襲或斬首統帥與名將（高殺機下護駕隱匿或避險）",
  "心智預判：預判對手下拍將大舉掃雷破霧（高破霧警訊下疊霧、補霧或佯動）",
  "心智預判：反預判繞道——刻意避開對手預判將圍剿之熱點格",
  "心智預判：暴露破綻預警——本動暴露真身將正中對手斬首反殺區",
  "心智預判：二階誘敵——單派空白疑兵踏入對手高預判熱點釣魚",
];

export const V2_TOM_INIT_EXTRA = [
  "心智預判：對手下拍極可能達標或癱瘓機場（高目標威脅預判下搶權）",
  "心智預判：對手下拍極可能圍殲空襲或斬首我方將帥（高殺機預判下搶權）",
  "心智預判：預判對手下拍傾向被動迂迴（低威脅下改領迴避）",
];

export const V2_TOM_MAIN_FEATURE_NAMES = [...V2_MAIN_FEATURE_NAMES, ...V2_TOM_MAIN_EXTRA];
export const V2_TOM_INIT_FEATURE_NAMES = [...V2_INIT_FEATURE_NAMES, ...V2_TOM_INIT_EXTRA];

export const V2_MACRO_NAMES = [
  "達標亮牌整編",  // 0: objective / zhaxi / boats / burn_baggage
  "推進目標與機場", // 1: move toward goal / intercept / airbase
  "圍殲空襲斬將",  // 2: engage / air_strike / guerrilla_ambush
  "掃雷破霧滲透",  // 3: recon / air_recon / infiltrate / scout
  "隱匿翻牌護帥",  // 4: hide / flip_real / recall_blank
  "分合與工程築碉", // 5: split / merge / pillbox / bridge / town_recruit / reinforcement
  "發動將領特技",  // 6: leader_skill
  "迂迴佯動脫離",  // 7: decoy / flank / stack / random / enemy-approach / handover
];

export function mapV2ActionToMacro(kind, moveTag = "") {
  if (kind === "objective" || kind === "zhaxi" || kind === "boats" || kind === "burn_baggage") return 0;
  if (kind === "engage" || kind === "air_strike" || kind === "guerrilla_ambush") return 2;
  if (kind === "recon" || kind === "air_recon" || kind === "infiltrate" || kind === "scout") return 3;
  if (kind === "hide" || kind === "flip_real" || kind === "recall_blank") return 4;
  if (
    kind === "split" ||
    kind === "merge" ||
    kind === "pillbox" ||
    kind === "town_recruit" ||
    kind === "destroy_bridge" ||
    kind === "repair_bridge" ||
    kind === "pontoon" ||
    kind === "reinforcement" ||
    kind === "burn_boats"
  ) {
    return 5;
  }
  if (kind === "leader_skill") return 6;
  if (kind === "move") {
    if (moveTag.includes("目標") || moveTag.includes("機場") || moveTag.includes("圍獵敵統帥")) return 1;
    return 7;
  }
  return 7;
}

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

export class WhiteBoxV2ToMBrain {
  constructor(side, seedBase = 3000) {
    this.side = side;
    this.gamesLearned = 0;
    this.mainHead = new WhiteBoxPolicyHead(`${side}_二代換邊預判主戰略`, V2_TOM_MAIN_FEATURE_NAMES, 32, seedBase + 11);
    this.initHead = new WhiteBoxPolicyHead(`${side}_二代換邊預判奪爭權`, V2_TOM_INIT_FEATURE_NAMES, 10, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_二代換邊預判空白歸隊`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_二代換邊預判山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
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
      version: "v2.1_minimalist_tom",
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
      main: this.mainHead.inspectWhiteBox(18, 6),
      init: this.initHead.inspectWhiteBox(10, 3),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }
}

export class WhiteBoxV2ToMDualController extends WhiteBoxV2DualController {
  constructor(v2Gen1Snapshot, seed = 202688) {
    super(seed);
    this.brains = {
      red: new WhiteBoxV2ToMBrain("red", seed + 101),
      kmt: new WhiteBoxV2ToMBrain("kmt", seed + 202),
    };

    // 互換掛載凍結的第二版修訂一雙腦作為對手心智預判器！
    const predKmt = new WhiteBoxV2Brain("kmt", 11);
    predKmt.loadSnapshot(v2Gen1Snapshot.kmt);
    const predRed = new WhiteBoxV2Brain("red", 22);
    predRed.loadSnapshot(v2Gen1Snapshot.red);

    this.oppPredictor = {
      red: predKmt, // 新紅腦帶著舊藍腦經驗預判藍方
      kmt: predRed, // 新藍腦帶著舊紅腦經驗預判紅方
    };
    this.lastPredictionByObserver = { red: null, kmt: null };
  }

  resetMatchState() {
    super.resetMatchState();
    this.lastPredictionByObserver = { red: null, kmt: null };
  }

  /**
   * 嚴格零作弊換位預判（第二版極簡新規專屬 56 維預判器）：
   * 僅使用 observerSide 的公開資訊 pub，推演對手下一拍最可能採用的八大戰略族群、熱點格與真身嫌疑度！
   */
  predictOpponentFromPublic(eng, pub, observerSide) {
    const oppSide = observerSide === "red" ? "kmt" : "red";
    const oppBrain = this.oppPredictor[observerSide];
    const DATA = globalThis.INTEL_GAME_DATA;
    const HEXES = DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppRev = oppLiving.filter((u) => u.revealed && u.hex);
    const oppHidden = oppLiving.filter((u) => !u.revealed);
    const myRev = myLiving.filter((u) => u.revealed && u.hex);

    const oppVInfo = parseVictoryInfo(pub.victory, oppSide);
    const oppVP = oppSide === "red" ? pub.vp.red : pub.vp.kmt;
    const myVP = observerSide === "red" ? pub.vp.red : pub.vp.kmt;

    let oppCubes = 0;
    let myCubes = 0;
    for (const u of oppLiving) oppCubes += u.cubes;
    for (const u of myLiving) myCubes += u.cubes;

    const oppCmd = oppLiving.find((u) => isSupremeCommanderUnit(u)) || null;
    const myCmd = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;
    const myCmdExposedHex = myCmd && myCmd.revealed && myCmd.hex ? myCmd.hex : null;
    const hasCommanderRule = Boolean(oppCmd || myCmd);

    const myNearWipe = ["red", "black", "blue", "white"].some((col) => {
      const us = myLiving.filter((u) => u.color === col);
      return us.length > 0 && us.filter((u) => !u.revealed).length === 1;
    });

    const oppCtx = {
      f44: oppVInfo.hasScore ? 1.0 : 0.0,
      f45:
        oppVInfo.myFullRevColors.size > 0 && oppVInfo.oppFullRevColors.size > 0
          ? 0.5
          : oppVInfo.myFullRevColors.size > 0
            ? 1.0
            : oppVInfo.oppFullRevColors.size > 0
              ? -1.0
              : 0.0,
      f46:
        oppVInfo.myHasMapGoal && !oppVInfo.oppHasMapGoal
          ? 1.0
          : !oppVInfo.myHasMapGoal && oppVInfo.oppHasMapGoal
            ? -1.0
            : oppVInfo.myHasMapGoal
              ? 0.5
              : 0.0,
      f47: hasCommanderRule ? 1.0 : 0.0,
      f48: oppVInfo.hasScore ? clamp((oppVP - myVP) / 8.0) : 0,
      f49: clamp(pub.failureCount / 5, 0, 1),
      f50: oppLiving.length > 0 ? oppRev.length / oppLiving.length : 0,
      f51: myLiving.length > 0 ? myRev.length / myLiving.length : 0,
      f52: 0.35,
      f53: clamp(pub.actionCount / 120, 0, 1),
      f54: oppCubes + myCubes > 0 ? clamp((oppCubes - myCubes) / (oppCubes + myCubes)) : 0,
      f55: oppCmd && oppCmd.revealed ? 1.0 : 0.0,
    };

    const mkOppFeat = (actionIdx, props = {}) => {
      const x = new Float64Array(V2_MAIN_FEATURE_NAMES.length);
      if (actionIdx >= 0 && actionIdx < 23) x[actionIdx] = 1.0;
      if (props.keep) x[23] = 1.0;
      if (props.handover) x[24] = 1.0;
      if (props.si) x[25] = 1.0;
      if (props.vfori) x[26] = 1.0;
      if (props.revealsSelf) x[27] = 1.0;
      if (props.enemySparsity !== undefined) x[28] = clamp(props.enemySparsity);
      if (props.reconModNorm !== undefined) x[29] = clamp(props.reconModNorm);
      if (props.targetIntel) x[30] = 1.0;
      if (props.triggersWipe) x[31] = 1.0;
      if (props.preventsWipe) x[32] = 1.0;
      if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
      if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
      if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
      if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
      if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
      if (props.cubeAdvNorm !== undefined) x[38] = clamp(props.cubeAdvNorm);
      if (props.leaderKillChance) x[39] = 1.0;
      if (props.huntCommander) x[40] = 1.0;
      if (props.guardCommander) x[41] = 1.0;
      if (props.goalProgress) x[42] = clamp(props.goalProgress, 0, 1);
      if (props.airbasePureSuppress) x[43] = 1.0;
      x[44] = oppCtx.f44;
      x[45] = oppCtx.f45;
      x[46] = oppCtx.f46;
      x[47] = oppCtx.f47;
      x[48] = oppCtx.f48;
      x[49] = oppCtx.f49;
      x[50] = oppCtx.f50;
      x[51] = oppCtx.f51;
      x[52] = oppCtx.f52;
      x[53] = oppCtx.f53;
      x[54] = oppCtx.f54;
      x[55] = oppCtx.f55;
      return x;
    };

    const oppObjHexes = [
      ...new Set([...eng.getScenarioTargetHexes(oppSide), ...(oppSide === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
    ];
    const myObjHexes = [...new Set(eng.getScenarioTargetHexes(observerSide))];

    const oppHexInfo = new Map();
    for (const u of oppRev) {
      if (!oppHexInfo.has(u.hex)) oppHexInfo.set(u.hex, { revealedUnits: [], counters: [], colors: new Set() });
      oppHexInfo.get(u.hex).revealedUnits.push(u);
      oppHexInfo.get(u.hex).colors.add(u.color);
    }
    for (const c of pub.enemyCountersPublic) {
      if (!oppHexInfo.has(c.hex)) oppHexInfo.set(c.hex, { revealedUnits: [], counters: [], colors: new Set() });
      oppHexInfo.get(c.hex).counters.push(c);
      oppHexInfo.get(c.hex).colors.add(c.color);
    }

    const maxOppMp = oppLiving.reduce((m, u) => Math.max(m, u.mp || 3), 3);
    const avgOppCubes = oppLiving.length > 0 ? oppCubes / oppLiving.length : 5;

    const hypActions = [];
    const hexHeatRaw = new Map();
    const suspicionRaw = new Map();

    const addHyp = (macro, hex, feat) => {
      const logit = oppBrain.mainHead.scoreOne(feat).logit;
      hypActions.push({ macro, hex, logit });
      return logit;
    };

    const nearestDist = (hx, pool) => {
      let best = 12;
      for (const h of pool) {
        const d = helpers.hexDistance(hx, h);
        if (d < best) best = d;
      }
      return best;
    };

    for (const [hx, info] of oppHexInfo.entries()) {
      const hObj = HEXES[hx];
      const inFog = hObj && hObj.fog ? 1 : 0;
      const inAir = eng.isWithinAirRange(hx);
      const isOppGoal = oppObjHexes.includes(hx);
      const myRevHere = myRev.filter((u) => u.hex === hx);
      const myQHere = pub.friendlyCounters.filter((c) => c.hex === hx);
      const hasActiveAirGarr =
        oppSide === "red" && pub.airbaseGarrisons && pub.airbaseGarrisons[hx] && !pub.airbaseGarrisons[hx].eliminated;
      const oppMaxCubes =
        info.revealedUnits.length > 0
          ? info.revealedUnits.reduce((s, u) => Math.max(s, u.cubes), 0)
          : avgOppCubes;

      let hexPlaus = 0;

      // (1a) Objective / Staging / Zhaxi right here
      if (isOppGoal) {
        const lObj = addHyp(
          0,
          hx,
          mkOppFeat(17, { si: true, revealsSelf: info.revealedUnits.length === 0, goalProgress: 1.0 })
        );
        hexPlaus += lObj * 0.45;
      }

      // (1b) Engage / Commander Hunt / Leader Kill / Airbase Assault
      if (myRevHere.length > 0 && info.revealedUnits.length > 0) {
        const tgt = myRevHere[0];
        const isCmdTgt = isSupremeCommanderUnit(tgt);
        const lEng = addHyp(
          2,
          hx,
          mkOppFeat(16, {
            vfori: true,
            cubeAdvNorm: (oppMaxCubes - tgt.cubes) / 8,
            leaderKillChance: tgt.leaders && tgt.leaders.length > 0 && tgt.cubes <= 3,
            huntCommander: isCmdTgt,
            goalProgress: isCmdTgt ? 1.0 : oppVInfo.hasScore ? 0.7 : 0,
          })
        );
        hexPlaus += lEng * 0.35;
      }
      if (hasActiveAirGarr) {
        const gc = pub.airbaseGarrisons[hx].cubes;
        const neededAir = oppVInfo.myAirHexSet.has(hx);
        const lAir = addHyp(
          2,
          hx,
          mkOppFeat(16, {
            vfori: true,
            revealsSelf: info.revealedUnits.length === 0,
            cubeAdvNorm: (oppMaxCubes - gc) / 8,
            airbasePureSuppress: true,
            goalProgress: neededAir ? 1.0 : 0.2,
          })
        );
        hexPlaus += lAir * 0.4;
      }

      // (1c) Recon / Infiltrate our `?` right here
      if (myQHere.length > 0) {
        const triggersWipe = myNearWipe || myQHere.some((c) => oppVInfo.myFullRevColors.has(c.color));
        const hasInf = info.colors.has("black") || info.colors.has("white");
        const lRec = addHyp(
          3,
          hx,
          mkOppFeat(hasInf ? 12 : 10, {
            vfori: true,
            enemySparsity: (4 - myQHere.length) / 3,
            reconModNorm: (Math.max(-3, 4 - myQHere.length) + info.counters.length + info.revealedUnits.length) / 6,
            triggersWipe,
            goalProgress: triggersWipe ? 0.9 : 0,
          })
        );
        hexPlaus += lRec * 0.25;
      }

      // (1d) Move toward opp goals / intercept our goals / hunt our exposed commander
      const dObj = nearestDist(hx, oppObjHexes);
      if (oppObjHexes.length > 0 && dObj > 0 && dObj <= maxOppMp + 3) {
        const lMv = addHyp(
          1,
          hx,
          mkOppFeat(3, {
            handover: true,
            declaredMpNorm: (maxOppMp - 4) / 2,
            distDeltaNorm: Math.min(maxOppMp, dObj) / 5,
            terrainSafety: inFog ? 0.6 : oppSide === "red" && inAir ? -0.5 : 0,
            goalProgress: 0.75,
          })
        );
        hexPlaus += lMv * 0.3;
      }
      const dInt = nearestDist(hx, myObjHexes);
      if (myObjHexes.length > 0 && dInt > 0 && dInt <= maxOppMp + 3) {
        addHyp(
          1,
          hx,
          mkOppFeat(4, {
            handover: true,
            declaredMpNorm: (maxOppMp - 4) / 2,
            distDeltaNorm: Math.min(maxOppMp, dInt) / 5,
          })
        );
      }
      if (myCmdExposedHex && helpers.hexDistance(hx, myCmdExposedHex) <= maxOppMp + 2) {
        addHyp(
          1,
          myCmdExposedHex,
          mkOppFeat(5, { handover: true, huntCommander: true, declaredMpNorm: (maxOppMp - 4) / 2 })
        );
      }

      // (1e) Hide / Guard Commander if exposed here
      if (info.revealedUnits.length > 0) {
        const hasOppCmdHere = info.revealedUnits.some((u) => isSupremeCommanderUnit(u));
        addHyp(
          4,
          hx,
          mkOppFeat(0, { keep: true, preventsWipe: oppHidden.length <= 1, guardCommander: hasOppCmdHere })
        );
      }

      // (1f) Pure-public Theory-of-Mind real-unit suspicion for hidden `?` counters on hx
      if (info.counters.length > 0) {
        const goalProx = oppObjHexes.length > 0 ? clamp((5 - dObj) / 5, -0.5, 1.0) : 0;
        const terrainMatch = oppBrain.mainHead.wLin[37] * (inFog ? 0.7 : oppSide === "red" && inAir ? -0.6 : 0);
        const goalMatch =
          Math.max(0, oppBrain.mainHead.wLin[3] + oppBrain.mainHead.wLin[42] + oppBrain.mainHead.wLin[17]) * 0.28 * goalProx;
        const stackBias = info.counters.length >= 2 ? 0.25 * Math.min(3, info.counters.length - 1) : 0;
        const intelBonus = info.counters.some((c) => c.intel) ? 0.15 : 0;
        suspicionRaw.set(hx, hexPlaus * 0.35 + terrainMatch + goalMatch + stackBias + intelBonus);
      }
    }

    // (2) Opponent global actions (Air Strike, Air Recon, Split, Leader Skill, Scout, Decoy)
    if (oppSide === "kmt" && !pub.weather.airGrounded) {
      for (const ru of myRev) {
        if (HEXES[ru.hex] && !HEXES[ru.hex].fog && eng.isWithinAirRange(ru.hex)) {
          const isCmd = isSupremeCommanderUnit(ru);
          addHyp(
            2,
            ru.hex,
            mkOppFeat(14, {
              si: true,
              cubeAdvNorm: (ru.cubes - 3) / 6,
              leaderKillChance: ru.leaders && ru.leaders.length > 0 && ru.cubes <= 2,
              huntCommander: isCmd,
              goalProgress: isCmd ? 1.0 : oppVInfo.hasScore ? 0.6 : 0.2,
            })
          );
        }
      }
      for (const fc of pub.friendlyCounters.slice(0, 4)) {
        if (HEXES[fc.hex] && !HEXES[fc.hex].fog && eng.isWithinAirRange(fc.hex)) {
          const cnt = pub.friendlyCounters.filter((x) => x.hex === fc.hex).length;
          addHyp(
            3,
            fc.hex,
            mkOppFeat(11, {
              vfori: true,
              enemySparsity: (4 - cnt) / 3,
              triggersWipe: myNearWipe || oppVInfo.myFullRevColors.has(fc.color),
            })
          );
        }
      }
    }
    if (oppLiving.some((u) => u.cubes >= 3) && oppLiving.length < 8) {
      addHyp(5, null, mkOppFeat(18, { vfori: true, revealsSelf: true }));
    }
    addHyp(6, null, mkOppFeat(21, { keep: true }));
    addHyp(7, null, mkOppFeat(7, { handover: true, decoyPureFlag: 1.0 }));
    if (pub.friendlyCounters.length > 0) {
      addHyp(3, pub.friendlyCounters[0].hex, mkOppFeat(13, { si: true, targetIntel: true }));
    }

    // Softmax over hypothetical opponent actions
    const macroProbs = new Float64Array(V2_MACRO_NAMES.length);
    let maxL = -Infinity;
    for (const ha of hypActions) if (ha.logit > maxL) maxL = ha.logit;
    let sumE = 0;
    for (const ha of hypActions) {
      const w = Math.exp((ha.logit - maxL) / 0.6);
      ha.w = w;
      sumE += w;
    }
    for (const ha of hypActions) {
      const p = sumE > 0 ? ha.w / sumE : 0;
      macroProbs[ha.macro] += p;
      if (ha.hex) hexHeatRaw.set(ha.hex, (hexHeatRaw.get(ha.hex) || 0) + p);
    }

    for (const gh of oppObjHexes) {
      let bestNear = 0;
      for (const hx of oppHexInfo.keys()) {
        const d = helpers.hexDistance(hx, gh);
        if (d <= maxOppMp) {
          const c = (macroProbs[0] + macroProbs[1]) * (1 - d / (maxOppMp + 2));
          if (c > bestNear) bestNear = c;
        }
      }
      if (bestNear > 0) hexHeatRaw.set(gh, (hexHeatRaw.get(gh) || 0) + bestNear * 0.85);
    }

    const hotspotScores = new Map();
    let maxHeat = 1e-6;
    for (const v of hexHeatRaw.values()) if (v > maxHeat) maxHeat = v;
    for (const [hx, v] of hexHeatRaw.entries()) hotspotScores.set(hx, clamp(v / maxHeat, 0, 1));
    const topHotspotHexes = [...hotspotScores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map((e) => e[0]);

    const suspicionByHex = new Map();
    let topSuspectHex = null;
    if (suspicionRaw.size > 0) {
      let maxS = -Infinity;
      for (const s of suspicionRaw.values()) if (s > maxS) maxS = s;
      let sumS = 0;
      const tmp = [];
      for (const [hx, s] of suspicionRaw.entries()) {
        const e = Math.exp((s - maxS) / 0.75);
        tmp.push([hx, e]);
        sumS += e;
      }
      let bestP = -1;
      for (const [hx, e] of tmp) {
        const p = sumS > 0 ? e / sumS : 0;
        suspicionByHex.set(hx, clamp(p * tmp.length * 0.5, 0, 1));
        if (p > bestP) {
          bestP = p;
          topSuspectHex = hx;
        }
      }
    }

    const ranked = Array.from(macroProbs)
      .map((p, idx) => ({ idx, p }))
      .sort((a, b) => b.p - a.p);

    return {
      observerSide,
      oppSide,
      macroProbs,
      topMacroIdx: ranked[0].idx,
      top3Macros: ranked.slice(0, 3).map((x) => x.idx),
      hotspotScores,
      topHotspotHexes,
      suspicionByHex,
      topSuspectHex,
      oppGoalThreat: clamp(macroProbs[0] + macroProbs[1], 0, 1),
      oppCombatThreat: clamp(macroProbs[2], 0, 1),
      oppReconThreat: clamp(macroProbs[3], 0, 1),
    };
  }

  /**
   * 注入 8 項第二版心智預判感測器（56 ➔ 64 維）
   */
  enumerateV2ToMMainCandidates(eng, pub, side, rng) {
    const baseCands = this.enumerateMainCandidates(eng, pub, side, rng);
    const pred = this.predictOpponentFromPublic(eng, pub, side);
    const helpers = globalThis.INTEL_HELPERS;

    const getCandTargetHex = (c) => {
      const m = String(c.label || "").match(/@(\d{4})/);
      return m ? m[1] : null;
    };

    const topHot = pred.topHotspotHexes;
    const isNearHotspot = (hx) => {
      if (!hx || topHot.length === 0) return 0;
      let best = pred.hotspotScores.get(hx) || 0;
      for (const th of topHot) {
        const d = helpers.hexDistance(hx, th);
        if (d === 0) best = Math.max(best, 1.0);
        else if (d === 1) best = Math.max(best, 0.65);
      }
      return best;
    };

    const upgraded = baseCands.map((c) => {
      const x = new Float64Array(V2_TOM_MAIN_FEATURE_NAMES.length);
      x.set(c.features, 0);

      const th = getCandTargetHex(c);
      const hotProx = isNearHotspot(th);
      const susVal = th ? pred.suspicionByHex.get(th) || 0 : 0;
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

      // F56: Directly contests/suppresses opponent's predicted hotspot
      if (isBlockAct) {
        if (hotProx > 0) x[56] = hotProx;
        else if (isMove && (mt.includes("攔截") || mt.includes("機場")) && pred.oppGoalThreat > 0.3) {
          x[56] = pred.oppGoalThreat;
        }
      }
      // F57: Targets opponent's ToM-suspected real-unit `?` hex
      if (c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate" || c.kind === "scout") {
        x[57] = susVal;
      }
      // F58: High opponent goal/airbase threat -> block or race to objective
      if (pred.oppGoalThreat > 0.25) {
        if (
          c.kind === "objective" ||
          c.kind === "destroy_bridge" ||
          c.kind === "pillbox" ||
          c.kind === "engage" ||
          (isMove && (mt.includes("目標") || mt.includes("機場")))
        ) {
          x[58] = pred.oppGoalThreat;
        }
      }
      // F59: High opponent combat / air-strike / commander-hunt threat -> guard commander, hide, or evade!
      if (pred.oppCombatThreat > 0.15) {
        if (
          c.kind === "hide" ||
          c.kind === "recall_blank" ||
          c.features[41] > 0.5 ||
          (isMove && (mt.includes("脫離") || c.features[37] > 0.3))
        ) {
          x[59] = pred.oppCombatThreat;
        }
      }
      // F60: High opponent recon/wipe threat -> hide, stack fog, split, or decoy
      if (pred.oppReconThreat > 0.15) {
        if (c.kind === "hide" || c.kind === "split" || (isMove && (mt.includes("厚霧") || mt.includes("佯動")))) {
          x[60] = pred.oppReconThreat;
        }
      }
      // F61: Counter-prediction flank away from predicted kill hotspot
      if (isMove && (mt.includes("繞翼") || mt.includes("脫離") || mt.includes("自由"))) {
        x[61] = clamp(pred.oppCombatThreat + pred.oppReconThreat + 0.35 * pred.oppGoalThreat, 0, 1);
      }
      // F62: Exposure danger alert — exposing own real unit when opponent strongly favors combat/strike
      if (c.features[27] > 0.5) {
        x[62] = clamp(pred.oppCombatThreat + 0.5 * (hotProx > 0 ? 1 : 0), 0, 1);
      }
      // F63: Second-order bluff — pure blank decoy baiting opponent's hotspot
      if (isMove && c.features[36] > 0.5) {
        x[63] = clamp(0.5 + 0.5 * (pred.oppGoalThreat + pred.oppReconThreat), 0, 1);
      }

      return { ...c, features: x };
    });

    return { candidates: upgraded, prediction: pred };
  }

  /**
   * 覆寫第二版奪爭權決策：注入 3 項心智預判感測器（16 ➔ 19 維）
   */
  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
    const pub = eng.getPublicSnapshot(side);
    const pred = this.predictOpponentFromPublic(eng, pub, side);
    const brain = this.brains[side];
    const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const vInfo = parseVictoryInfo(pub.victory, side);
    const evUnit = living.find((u) => u.evasive > 0) || null;
    const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
    const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
    const oppSide = side === "red" ? "kmt" : "red";
    const oppTargets = eng.getScenarioTargetHexes(oppSide);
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

    if (p.kind === "VforI") {
      const justSplit = String(p.reason || "").includes("拆分");
      const mkV = (spendEv) => {
        const x = new Float64Array(V2_TOM_INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[6] = oppNearGoal;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[13] = -leadN;
          x[14] = myCmdExp;
          x[15] = oppCmdExp;
          x[16] = pred.oppGoalThreat;
          x[17] = pred.oppCombatThreat;
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = leadN;
          x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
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
      const x = new Float64Array(V2_TOM_INIT_FEATURE_NAMES.length);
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
        x[16] = pred.oppGoalThreat;
        x[17] = pred.oppCombatThreat;
      } else {
        x[1] = 1;
        x[13] = leadN;
        x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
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
    const { candidates, prediction } = this.enumerateV2ToMMainCandidates(eng, pub, side, eng.rng);
    const picked = this.brains[side].mainHead.select(candidates, eng.rng, temp, record);
    const chosen = picked.candidate;

    // 外部觀測檢驗對手上一拍預判是否命中本步實際行動（純統計，絕不回饋作弊！）
    let predEval = null;
    const prevOppPred = this.lastPredictionByObserver[oppSide];
    if (prevOppPred) {
      const actualMacro = mapV2ActionToMacro(chosen.kind, chosen.moveTag || "");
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
      eng.handoverInitiative("二代換邊預判回退移交主動權");
    }
    return {
      ok: true,
      failedExec,
      failMsg: failedExec && res ? res.msg : "",
      side,
      kind: chosen.kind,
      label: chosen.label,
      moveTag: chosen.moveTag || "",
      leaderName: chosen.leaderName || "",
      tomHotspotHit: chosen.features[56] > 0.3,
      tomBluffUsed: chosen.features[63] > 0.3,
      tomCounterFlank: chosen.features[61] > 0.3,
      predEval,
    };
  }
}
