// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二版修訂一・第三代「我預判了你的預判」二階遞迴心智預判白箱神經網路 (whitebox_v2_tom2_agent.mjs)
 *
 * 嚴格恪守三條科學紅線：
 *  1. 全零白紙起步：三代新紅腦與新藍腦（70 維主戰略 ＋ 22 維奪爭權 ＋ 6 維空白歸隊 ＋ 16 維山地野戰）全部權重自 0.0000 出發。
 *  2. 嚴格零作弊遞迴推演：僅讀取 eng.getPublicSnapshot(observerSide)，絕不窺視敵方問號底牌；
 *     第一層先以「對手眼中的公開我方盤面（剝除我方暗牌底牌）」代入對手體內的一代假想敵腦，算出【對手以為我會幹嘛】；
 *     第二層再把這份預判注入【凍結之二代 64 維換邊讀心敵腦】，算出【帶著讀心的二代對手下拍真正會幹嘛】！
 *  3. 完全遵守現行三步驟行軍移動規則：所有二階新動作（真假聯動聲東擊西、棄熱打冷突襲、金蟬脫殼、空城反口袋）
 *     全數經由 eng.executeMovePlan 合法執行，絕不混同明暗算子、絕不違規拆堆！
 */
import {
  WhiteBoxPolicyHead,
  BLANK_FEATURE_NAMES,
  BATTLE_FEATURE_NAMES,
} from "./whitebox_neural_agent.mjs";
import {
  V2_MAIN_FEATURE_NAMES,
  WhiteBoxV2Brain,
  WhiteBoxV2DualController,
} from "./whitebox_v2_agent.mjs";
import {
  V2_TOM_MAIN_FEATURE_NAMES,
  V2_TOM_INIT_FEATURE_NAMES,
  V2_MACRO_NAMES,
  mapV2ActionToMacro,
  WhiteBoxV2ToMBrain,
} from "./whitebox_v2_tom_agent.mjs";

export const V2_TOM2_MAIN_EXTRA = [
  "二階反讀心：棄熱打冷——避開對手預判將封鎖之熱點，改攻次優目標或冷門機場",
  "二階反讀心：真假聯動聲東擊西——同拍真身推進並順路派異格空白赴敵預測熱點釣魚",
  "二階反讀心：金蟬脫殼——將遭對手眼中所鎖定之高嫌疑己方真身格撤出或疊霧化解",
  "二階反讀心：空城反口袋——二階算出敵將斬首或強攻我熱點時，抽離統帥或預伏重兵反咬",
  "二階反讀心：逆算攔截破霧——鎖定二代敵腦即將發動讀心突襲或搶點之主力搶先掃雷圍殲",
  "二階反讀心：主動變奏破規律——近期動作與對手預期高度重疊時主動切換戰術大類",
];

export const V2_TOM2_INIT_EXTRA = [
  "二階奪爭權：二階推演預見敵將斬首我統帥或強破空城時，緊急搶權或耗迴避反制",
  "二階奪爭權：敵方即將搶先攔截我次優熱點或發動讀心破霧時，先手搶權打亂節奏",
  "二階奪爭權：敵方被我假熱點牽制（對我低實質威脅）時，改領迴避白賺籌碼",
];

export const V2_TOM2_MAIN_FEATURE_NAMES = [...V2_TOM_MAIN_FEATURE_NAMES, ...V2_TOM2_MAIN_EXTRA];
export const V2_TOM2_INIT_FEATURE_NAMES = [...V2_TOM_INIT_FEATURE_NAMES, ...V2_TOM2_INIT_EXTRA];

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

export class WhiteBoxV2ToM2Brain {
  constructor(side, seedBase = 5000) {
    this.side = side;
    this.gamesLearned = 0;
    this.mainHead = new WhiteBoxPolicyHead(`${side}_三代反反預判主戰略`, V2_TOM2_MAIN_FEATURE_NAMES, 36, seedBase + 11);
    this.initHead = new WhiteBoxPolicyHead(`${side}_三代反反預判奪爭權`, V2_TOM2_INIT_FEATURE_NAMES, 12, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_三代反反預判空白歸隊`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_三代反反預判山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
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
      version: "v2.1_minimalist_tom2_gen3",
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
      main: this.mainHead.inspectWhiteBox(22, 8),
      init: this.initHead.inspectWhiteBox(12, 4),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }
}

export class WhiteBoxV2ToM2DualController extends WhiteBoxV2DualController {
  constructor(v2Gen1Snapshot, v2Gen2ToMSnapshot, seed = 202699) {
    super(seed);
    this.brains = {
      red: new WhiteBoxV2ToM2Brain("red", seed + 101),
      kmt: new WhiteBoxV2ToM2Brain("kmt", seed + 202),
    };

    // 內嵌「凍結之二代 64 維心智預判敵腦」
    const gen2Kmt = new WhiteBoxV2ToMBrain("kmt", 31);
    gen2Kmt.loadSnapshot(v2Gen2ToMSnapshot.kmt);
    const gen2Red = new WhiteBoxV2ToMBrain("red", 42);
    gen2Red.loadSnapshot(v2Gen2ToMSnapshot.red);

    // 內嵌「對手體內原本搭載的一代 56 維假想敵腦」（用於第一層遞迴：推演對手以為我會幹嘛）
    const gen1Red = new WhiteBoxV2Brain("red", 11);
    gen1Red.loadSnapshot(v2Gen1Snapshot.red);
    const gen1Kmt = new WhiteBoxV2Brain("kmt", 22);
    gen1Kmt.loadSnapshot(v2Gen1Snapshot.kmt);

    this.oppGen2Brain = {
      red: gen2Kmt, // 三代紅腦以「二代讀心藍腦」作為對手模型
      kmt: gen2Red, // 三代藍腦以「二代讀心紅腦」作為對手模型
    };
    this.oppBelievesSelfBrain = {
      red: gen1Red, // 二代藍腦體內原本掛載「一代直覺紅腦」來猜紅軍
      kmt: gen1Kmt, // 二代紅腦體內原本掛載「一代直覺藍腦」來猜藍軍
    };

    this.lastPredictionByObserver = { red: null, kmt: null };
    this.recentSelfMacroHistory = { red: [], kmt: [] };
  }

  resetMatchState() {
    super.resetMatchState();
    this.lastPredictionByObserver = { red: null, kmt: null };
    this.recentSelfMacroHistory = { red: [], kmt: [] };
  }

  /**
   * 泛用公開盤面推演核心（支援 56 維一代推演，亦支援帶 innerPred 之 64 維二代讀心推演）：
   * - actorSide: 我們現在正在模擬哪一方的下一步決策
   * - targetBrain: actorSide 所使用的白箱大腦（56 維一代或 64 維二代）
   * - actorCountersPublic / actorLivingPublic: 嚴格公開視角下的 actorSide 資訊（絕不讀問號底牌！）
   * - foeCountersPublic / foeLivingPublic: 嚴格公開視角下的另一方資訊
   * - innerPred: 若為 null 則進行第一層 56 維推演；若提供則注入 8 項二代心智特徵進行 64 維遞迴推演！
   */
  simulateActorPublic(eng, pub, actorSide, targetBrain, actorCountersPublic, actorLivingPublic, foeCountersPublic, foeLivingPublic, innerPred = null) {
    const foeSide = actorSide === "red" ? "kmt" : "red";
    const DATA = globalThis.INTEL_GAME_DATA;
    const HEXES = DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const actorRev = actorLivingPublic.filter((u) => u.revealed && u.hex);
    const actorHidden = actorLivingPublic.filter((u) => !u.revealed);
    const foeRev = foeLivingPublic.filter((u) => u.revealed && u.hex);

    const actorVInfo = parseVictoryInfo(pub.victory, actorSide);
    const actorVP = actorSide === "red" ? pub.vp.red : pub.vp.kmt;
    const foeVP = foeSide === "red" ? pub.vp.red : pub.vp.kmt;

    let actorCubes = 0;
    let foeCubes = 0;
    for (const u of actorLivingPublic) actorCubes += u.cubes;
    for (const u of foeLivingPublic) foeCubes += u.cubes;

    const actorCmd = actorLivingPublic.find((u) => isSupremeCommanderUnit(u)) || null;
    const foeCmd = foeLivingPublic.find((u) => isSupremeCommanderUnit(u)) || null;
    const foeCmdExposedHex = foeCmd && foeCmd.revealed && foeCmd.hex ? foeCmd.hex : null;
    const hasCommanderRule = Boolean(actorCmd || foeCmd);

    const foeNearWipe = ["red", "black", "blue", "white"].some((col) => {
      const us = foeLivingPublic.filter((u) => u.color === col);
      return us.length > 0 && us.filter((u) => !u.revealed).length === 1;
    });

    const dim = innerPred ? V2_TOM_MAIN_FEATURE_NAMES.length : V2_MAIN_FEATURE_NAMES.length;
    const ctx = {
      f44: actorVInfo.hasScore ? 1.0 : 0.0,
      f45:
        actorVInfo.myFullRevColors.size > 0 && actorVInfo.oppFullRevColors.size > 0
          ? 0.5
          : actorVInfo.myFullRevColors.size > 0
            ? 1.0
            : actorVInfo.oppFullRevColors.size > 0
              ? -1.0
              : 0.0,
      f46:
        actorVInfo.myHasMapGoal && !actorVInfo.oppHasMapGoal
          ? 1.0
          : !actorVInfo.myHasMapGoal && actorVInfo.oppHasMapGoal
            ? -1.0
            : actorVInfo.myHasMapGoal
              ? 0.5
              : 0.0,
      f47: hasCommanderRule ? 1.0 : 0.0,
      f48: actorVInfo.hasScore ? clamp((actorVP - foeVP) / 8.0) : 0,
      f49: clamp(pub.failureCount / 5, 0, 1),
      f50: actorLivingPublic.length > 0 ? actorRev.length / actorLivingPublic.length : 0,
      f51: foeLivingPublic.length > 0 ? foeRev.length / foeLivingPublic.length : 0,
      f52: 0.35,
      f53: clamp(pub.actionCount / 120, 0, 1),
      f54: actorCubes + foeCubes > 0 ? clamp((actorCubes - foeCubes) / (actorCubes + foeCubes)) : 0,
      f55: actorCmd && actorCmd.revealed ? 1.0 : 0.0,
    };

    const innerNearHot = (hx) => {
      if (!innerPred || !hx || !innerPred.topHotspotHexes.length) return 0;
      let best = innerPred.hotspotScores.get(hx) || 0;
      for (const th of innerPred.topHotspotHexes) {
        const d = helpers.hexDistance(hx, th);
        if (d === 0) best = Math.max(best, 1.0);
        else if (d === 1) best = Math.max(best, 0.65);
      }
      return best;
    };

    const mkFeat = (actionIdx, props = {}, hypHex = null) => {
      const x = new Float64Array(dim);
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
      x[44] = ctx.f44;
      x[45] = ctx.f45;
      x[46] = ctx.f46;
      x[47] = ctx.f47;
      x[48] = ctx.f48;
      x[49] = ctx.f49;
      x[50] = ctx.f50;
      x[51] = ctx.f51;
      x[52] = ctx.f52;
      x[53] = ctx.f53;
      x[54] = ctx.f54;
      x[55] = ctx.f55;

      // 第二層遞迴關鍵：將「對手眼中的我 (innerPred)」灌入對手二代腦的 56..63 感測器！
      if (innerPred) {
        const hp = innerNearHot(hypHex);
        const sus = hypHex ? innerPred.suspicionByHex.get(hypHex) || 0 : 0;
        const isBlock = actionIdx === 13 || actionIdx === 16 || actionIdx === 14 || actionIdx === 15 || actionIdx === 4 || actionIdx === 5 || actionIdx === 8;
        if (isBlock) {
          if (hp > 0) x[56] = hp;
          else if ((actionIdx === 4 || actionIdx === 8) && innerPred.oppGoalThreat > 0.3) x[56] = innerPred.oppGoalThreat;
        }
        if (actionIdx === 10 || actionIdx === 11 || actionIdx === 12 || actionIdx === 13) x[57] = sus;
        if (innerPred.oppGoalThreat > 0.25 && (actionIdx === 17 || actionIdx === 16 || actionIdx === 3 || actionIdx === 8)) {
          x[58] = innerPred.oppGoalThreat;
        }
        if (innerPred.oppCombatThreat > 0.15 && (actionIdx === 0 || props.guardCommander)) {
          x[59] = innerPred.oppCombatThreat;
        }
        if (innerPred.oppReconThreat > 0.15 && (actionIdx === 0 || actionIdx === 18 || actionIdx === 6 || actionIdx === 7)) {
          x[60] = innerPred.oppReconThreat;
        }
        if (actionIdx === 7) x[61] = clamp(innerPred.oppCombatThreat + innerPred.oppReconThreat + 0.35 * innerPred.oppGoalThreat, 0, 1);
        if (props.revealsSelf) x[62] = clamp(innerPred.oppCombatThreat + 0.5 * (hp > 0 ? 1 : 0), 0, 1);
        if (props.decoyPureFlag > 0.5) x[63] = clamp(0.5 + 0.5 * (innerPred.oppGoalThreat + innerPred.oppReconThreat), 0, 1);
      }
      return x;
    };

    const actorObjHexes = [
      ...new Set([...eng.getScenarioTargetHexes(actorSide), ...(actorSide === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
    ];
    const foeObjHexes = [...new Set(eng.getScenarioTargetHexes(foeSide))];

    const actorHexInfo = new Map();
    for (const u of actorRev) {
      if (!actorHexInfo.has(u.hex)) actorHexInfo.set(u.hex, { revealedUnits: [], counters: [], colors: new Set() });
      actorHexInfo.get(u.hex).revealedUnits.push(u);
      actorHexInfo.get(u.hex).colors.add(u.color);
    }
    for (const c of actorCountersPublic) {
      if (!actorHexInfo.has(c.hex)) actorHexInfo.set(c.hex, { revealedUnits: [], counters: [], colors: new Set() });
      actorHexInfo.get(c.hex).counters.push(c);
      actorHexInfo.get(c.hex).colors.add(c.color);
    }

    const maxActorMp = actorLivingPublic.reduce((m, u) => Math.max(m, u.mp || 3), 3);
    const avgActorCubes = actorLivingPublic.length > 0 ? actorCubes / actorLivingPublic.length : 5;

    const hypActions = [];
    const hexHeatRaw = new Map();
    const suspicionRaw = new Map();

    const addHyp = (macro, hex, feat, isCmdThreat = false) => {
      const logit = targetBrain.mainHead.scoreOne(feat).logit;
      hypActions.push({ macro, hex, logit, isCmdThreat });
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

    for (const [hx, info] of actorHexInfo.entries()) {
      const hObj = HEXES[hx];
      const inFog = hObj && hObj.fog ? 1 : 0;
      const inAir = eng.isWithinAirRange(hx);
      const isActorGoal = actorObjHexes.includes(hx);
      const foeRevHere = foeRev.filter((u) => u.hex === hx);
      const foeQHere = foeCountersPublic.filter((c) => c.hex === hx);
      const hasActiveAirGarr =
        actorSide === "red" && pub.airbaseGarrisons && pub.airbaseGarrisons[hx] && !pub.airbaseGarrisons[hx].eliminated;
      const actorMaxCubes =
        info.revealedUnits.length > 0
          ? info.revealedUnits.reduce((s, u) => Math.max(s, u.cubes), 0)
          : avgActorCubes;

      let hexPlaus = 0;

      if (isActorGoal) {
        const lObj = addHyp(
          0,
          hx,
          mkFeat(17, { si: true, revealsSelf: info.revealedUnits.length === 0, goalProgress: 1.0 }, hx)
        );
        hexPlaus += lObj * 0.45;
      }
      if (foeRevHere.length > 0 && info.revealedUnits.length > 0) {
        const tgt = foeRevHere[0];
        const isCmdTgt = isSupremeCommanderUnit(tgt);
        const lEng = addHyp(
          2,
          hx,
          mkFeat(
            16,
            {
              vfori: true,
              cubeAdvNorm: (actorMaxCubes - tgt.cubes) / 8,
              leaderKillChance: tgt.leaders && tgt.leaders.length > 0 && tgt.cubes <= 3,
              huntCommander: isCmdTgt,
              goalProgress: isCmdTgt ? 1.0 : actorVInfo.hasScore ? 0.7 : 0,
            },
            hx
          ),
          isCmdTgt
        );
        hexPlaus += lEng * 0.35;
      }
      if (hasActiveAirGarr) {
        const gc = pub.airbaseGarrisons[hx].cubes;
        const neededAir = actorVInfo.myAirHexSet.has(hx);
        const lAir = addHyp(
          2,
          hx,
          mkFeat(
            16,
            {
              vfori: true,
              revealsSelf: info.revealedUnits.length === 0,
              cubeAdvNorm: (actorMaxCubes - gc) / 8,
              airbasePureSuppress: true,
              goalProgress: neededAir ? 1.0 : 0.2,
            },
            hx
          )
        );
        hexPlaus += lAir * 0.4;
      }
      if (foeQHere.length > 0) {
        const triggersWipe = foeNearWipe || foeQHere.some((c) => actorVInfo.myFullRevColors.has(c.color));
        const hasInf = info.colors.has("black") || info.colors.has("white");
        const lRec = addHyp(
          3,
          hx,
          mkFeat(
            hasInf ? 12 : 10,
            {
              vfori: true,
              enemySparsity: (4 - foeQHere.length) / 3,
              reconModNorm: (Math.max(-3, 4 - foeQHere.length) + info.counters.length + info.revealedUnits.length) / 6,
              triggersWipe,
              goalProgress: triggersWipe ? 0.9 : 0,
            },
            hx
          )
        );
        hexPlaus += lRec * 0.25;
      }

      const dObj = nearestDist(hx, actorObjHexes);
      if (actorObjHexes.length > 0 && dObj > 0 && dObj <= maxActorMp + 3) {
        const lMv = addHyp(
          1,
          hx,
          mkFeat(
            3,
            {
              handover: true,
              declaredMpNorm: (maxActorMp - 4) / 2,
              distDeltaNorm: Math.min(maxActorMp, dObj) / 5,
              terrainSafety: inFog ? 0.6 : actorSide === "red" && inAir ? -0.5 : 0,
              goalProgress: 0.75,
            },
            hx
          )
        );
        hexPlaus += lMv * 0.3;
      }
      const dInt = nearestDist(hx, foeObjHexes);
      if (foeObjHexes.length > 0 && dInt > 0 && dInt <= maxActorMp + 3) {
        addHyp(
          1,
          hx,
          mkFeat(
            4,
            {
              handover: true,
              declaredMpNorm: (maxActorMp - 4) / 2,
              distDeltaNorm: Math.min(maxActorMp, dInt) / 5,
            },
            hx
          )
        );
      }
      if (foeCmdExposedHex && helpers.hexDistance(hx, foeCmdExposedHex) <= maxActorMp + 2) {
        addHyp(
          1,
          foeCmdExposedHex,
          mkFeat(5, { handover: true, huntCommander: true, declaredMpNorm: (maxActorMp - 4) / 2 }, foeCmdExposedHex),
          true
        );
      }
      if (info.revealedUnits.length > 0) {
        const hasActorCmdHere = info.revealedUnits.some((u) => isSupremeCommanderUnit(u));
        addHyp(
          4,
          hx,
          mkFeat(0, { keep: true, preventsWipe: actorHidden.length <= 1, guardCommander: hasActorCmdHere }, hx)
        );
      }
      if (info.counters.length > 0) {
        const goalProx = actorObjHexes.length > 0 ? clamp((5 - dObj) / 5, -0.5, 1.0) : 0;
        const terrainMatch = targetBrain.mainHead.wLin[37] * (inFog ? 0.7 : actorSide === "red" && inAir ? -0.6 : 0);
        const goalMatch =
          Math.max(0, targetBrain.mainHead.wLin[3] + targetBrain.mainHead.wLin[42] + targetBrain.mainHead.wLin[17]) * 0.28 * goalProx;
        const stackBias = info.counters.length >= 2 ? 0.25 * Math.min(3, info.counters.length - 1) : 0;
        const intelBonus = info.counters.some((c) => c.intel) ? 0.15 : 0;
        suspicionRaw.set(hx, hexPlaus * 0.35 + terrainMatch + goalMatch + stackBias + intelBonus);
      }
    }

    if (actorSide === "kmt" && !pub.weather.airGrounded) {
      for (const ru of foeRev) {
        if (HEXES[ru.hex] && !HEXES[ru.hex].fog && eng.isWithinAirRange(ru.hex)) {
          const isCmd = isSupremeCommanderUnit(ru);
          addHyp(
            2,
            ru.hex,
            mkFeat(
              14,
              {
                si: true,
                cubeAdvNorm: (ru.cubes - 3) / 6,
                leaderKillChance: ru.leaders && ru.leaders.length > 0 && ru.cubes <= 2,
                huntCommander: isCmd,
                goalProgress: isCmd ? 1.0 : actorVInfo.hasScore ? 0.6 : 0.2,
              },
              ru.hex
            ),
            isCmd
          );
        }
      }
      for (const fc of foeCountersPublic.slice(0, 4)) {
        if (HEXES[fc.hex] && !HEXES[fc.hex].fog && eng.isWithinAirRange(fc.hex)) {
          const cnt = foeCountersPublic.filter((x) => x.hex === fc.hex).length;
          addHyp(
            3,
            fc.hex,
            mkFeat(
              11,
              {
                vfori: true,
                enemySparsity: (4 - cnt) / 3,
                triggersWipe: foeNearWipe || actorVInfo.myFullRevColors.has(fc.color),
              },
              fc.hex
            )
          );
        }
      }
    }
    if (actorLivingPublic.some((u) => u.cubes >= 3) && actorLivingPublic.length < 8) {
      addHyp(5, null, mkFeat(18, { vfori: true, revealsSelf: true }));
    }
    addHyp(6, null, mkFeat(21, { keep: true }));
    addHyp(7, null, mkFeat(7, { handover: true, decoyPureFlag: 1.0 }));
    if (foeCountersPublic.length > 0) {
      addHyp(3, foeCountersPublic[0].hex, mkFeat(13, { si: true, targetIntel: true }, foeCountersPublic[0].hex));
    }

    const macroProbs = new Float64Array(V2_MACRO_NAMES.length);
    let maxL = -Infinity;
    for (const ha of hypActions) if (ha.logit > maxL) maxL = ha.logit;
    let sumE = 0;
    for (const ha of hypActions) {
      const w = Math.exp((ha.logit - maxL) / 0.6);
      ha.w = w;
      sumE += w;
    }
    let cmdHuntProb = 0;
    for (const ha of hypActions) {
      const p = sumE > 0 ? ha.w / sumE : 0;
      macroProbs[ha.macro] += p;
      if (ha.isCmdThreat) cmdHuntProb += p;
      if (ha.hex) hexHeatRaw.set(ha.hex, (hexHeatRaw.get(ha.hex) || 0) + p);
    }

    for (const gh of actorObjHexes) {
      let bestNear = 0;
      for (const hx of actorHexInfo.keys()) {
        const d = helpers.hexDistance(hx, gh);
        if (d <= maxActorMp) {
          const c = (macroProbs[0] + macroProbs[1]) * (1 - d / (maxActorMp + 2));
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
      actorSide,
      foeSide,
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
      cmdHuntThreat: clamp(cmdHuntProb, 0, 1),
    };
  }

  /**
   * 真正的二階遞迴心智預判（「我預判了你的預判」）：
   *  - 第一層（對手眼中的我）：剝除我方暗牌底牌，用對手體內的一代假想敵腦推算「對手猜我會幹嘛、懷疑我哪一格最像真身」
   *  - 第二層（我預判對手帶著這個猜測會怎麼出招）：用凍結之二代 64 維心智預判敵腦結合第一層結果，算出二代對手的真實動向！
   */
  predictRecursiveFromPublic(eng, pub, observerSide) {
    const oppSide = observerSide === "red" ? "kmt" : "red";

    // 嚴格只取公開資訊（對我方暗牌亦剝除底牌，模擬對手真實視角！）
    const myCountersAsOppSees = pub.friendlyCounters.map((c) => ({
      id: c.id,
      hex: c.hex,
      color: c.color,
      intel: Boolean(c.intel),
    }));
    const myLivingAsOppSees = pub.friendlyUnits
      .filter((u) => !u.eliminated && !u.completed)
      .map((u) => ({
        id: u.id,
        color: u.color,
        cubes: u.cubes,
        mp: u.mp,
        revealed: u.revealed,
        hex: u.revealed ? u.hex : null,
        leaders: u.leaders,
        eliminated: false,
        completed: false,
      }));
    const oppLivingPublic = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);

    // 第一層：對手以為我會幹嘛？
    const oppPredOfMe = this.simulateActorPublic(
      eng,
      pub,
      observerSide,
      this.oppBelievesSelfBrain[observerSide],
      myCountersAsOppSees,
      myLivingAsOppSees,
      pub.enemyCountersPublic,
      oppLivingPublic,
      null
    );

    // 第二層：二代讀心敵腦讀完「oppPredOfMe」後，實際會出什麼招？
    const predOppGen2 = this.simulateActorPublic(
      eng,
      pub,
      oppSide,
      this.oppGen2Brain[observerSide],
      pub.enemyCountersPublic,
      oppLivingPublic,
      myCountersAsOppSees,
      myLivingAsOppSees,
      oppPredOfMe
    );

    // 亦偵測對手二代腦是否正把火力／移動熱點指向我方最高統帥格（即使統帥尚未明牌，若我方統帥格正是對手頭號嫌疑或熱點！）
    const myCmd = pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && isSupremeCommanderUnit(u)) || null;
    let cmdDangerScore = predOppGen2.cmdHuntThreat;
    if (myCmd && myCmd.hex) {
      const hotAtCmd = predOppGen2.hotspotScores.get(myCmd.hex) || 0;
      const susAtCmd = oppPredOfMe.suspicionByHex.get(myCmd.hex) || 0;
      cmdDangerScore = clamp(Math.max(cmdDangerScore, 0.55 * hotAtCmd + 0.45 * susAtCmd * (predOppGen2.oppCombatThreat + predOppGen2.oppReconThreat)), 0, 1);
    }

    return {
      observerSide,
      oppSide,
      ...predOppGen2,
      oppPredOfMe,
      oppExpectedMyHotspots: oppPredOfMe.topHotspotHexes,
      oppExpectedMyTopMacro: oppPredOfMe.topMacroIdx,
      oppSuspectOfMyHex: oppPredOfMe.suspicionByHex,
      oppTopSuspectOfMyHex: oppPredOfMe.topSuspectHex,
      cmdDangerScore,
    };
  }

  /**
   * 增補 3 類合法之「二階反反預判專屬行軍動作」：
   *  1. 真假聯動聲東擊西（同拍：真身朝冷門或安全目標推進 ＋ 異格空白直赴對手預測我會去的熱點釣魚！）
   *  2. 棄熱打冷突襲（刻意避開對手二代預判會重兵攔截的頭號熱點，改攻第二目標／冷門機場）
   *  3. 金蟬脫殼（抽離遭對手高嫌疑鎖定之真身格）與空城反口袋（統帥抽離／重兵預伏統帥週邊反咬）
   */
  appendToM2MoveCandidates(baseCands, eng, pub, side, pred2, rng) {
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
    const oppSide = side === "red" ? "kmt" : "red";
    const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const myCmd = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;

    const myObjHexes = [
      ...new Set([...eng.getScenarioTargetHexes(side), ...(side === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
    ];
    const airbaseHexes = (globalThis.INTEL_GAME_DATA.meta.airbases || []).filter((ab) =>
      side === "red" ? eng.isAirbaseActive(ab) : eng.isAirbaseControlledByRed(ab)
    );
    const allGoalPool = [...new Set([...myObjHexes, ...airbaseHexes])];
    const enemyExpectedMeHex = pred2.oppExpectedMyHotspots[0] || null;
    const oppHotSet = new Set([...pred2.topHotspotHexes, ...pred2.oppExpectedMyHotspots.slice(0, 1)]);

    // 借用既有候選中任意一項之 44..55 全域盤面特徵基底，確保與 56 維完美對齊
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

    const extra = [];
    const myColors = [...new Set(myLiving.map((u) => u.color))];

    for (const col of myColors) {
      const hiddenUnits = myLiving.filter((u) => u.color === col && !u.revealed);
      const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
      if (hiddenUnits.length === 0 || colCounters.length === 0) continue;

      const declUnit = [...hiddenUnits].sort((a, b) => b.mp - a.mp)[0];
      const budget = declUnit.mp;
      const isSec = Boolean(declUnit.isSecurityCorps);

      const byHex = new Map();
      for (const c of colCounters) {
        if (!byHex.has(c.hex)) byHex.set(c.hex, []);
        byHex.get(c.hex).push(c);
      }
      const realHexes = [];
      const pureBlankHexes = [];
      for (const [hx, grp] of byHex.entries()) {
        if (grp.some((c) => c.isReal)) realHexes.push(hx);
        else pureBlankHexes.push(hx);
      }

      // (1) 真假聯動聲東擊西：真身格走冷點／目標，純空白異格同步赴敵預判我方之頭號熱點釣魚！
      if (realHexes.length > 0 && pureBlankHexes.length > 0 && enemyExpectedMeHex && allGoalPool.length > 0) {
        const coldGoals = allGoalPool.filter((g) => g !== enemyExpectedMeHex && !oppHotSet.has(g));
        const realPool = coldGoals.length > 0 ? coldGoals : allGoalPool;
        const plans = [];
        let distDeltaSum = 0;
        let safetySum = 0;
        let usedReal = false;
        let usedBlank = false;
        let targetForLabel = null;

        for (const rhx of realHexes) {
          let bestG = realPool[0];
          let bestD = 999;
          for (const g of realPool) {
            const d = helpers.hexDistance(rhx, g);
            if (d < bestD) {
              bestD = d;
              bestG = g;
            }
          }
          if (bestG && bestG !== rhx) {
            const p = this.bfsShortestPath(eng, side, col, isSec, rhx, bestG, budget);
            if (p.length > 0) {
              const endH = p[p.length - 1];
              distDeltaSum += helpers.hexDistance(rhx, bestG) - helpers.hexDistance(endH, bestG);
              safetySum += evalTerrainSafety(rhx, endH);
              targetForLabel = endH;
              usedReal = true;
              for (const c of byHex.get(rhx)) plans.push({ tokenId: c.id, path: [...p] });
            }
          }
        }
        for (const bhx of pureBlankHexes.slice(0, 2)) {
          if (bhx !== enemyExpectedMeHex) {
            const p = this.bfsShortestPath(eng, side, col, isSec, bhx, enemyExpectedMeHex, budget);
            if (p.length > 0) {
              usedBlank = true;
              for (const c of byHex.get(bhx)) plans.push({ tokenId: c.id, path: [...p] });
            }
          }
        }
        if (usedReal && usedBlank && plans.length > 0) {
          extra.push({
            kind: "move",
            moveTag: "真假聯動聲東擊西",
            tom2Kind: "linked_feint",
            movePlans: plans,
            label: `行軍(${col}/真假聯動聲東擊西)@${targetForLabel || enemyExpectedMeHex}`,
            features: mkBaseMoveFeat(3, {
              declaredMpNorm: (budget - 4) / 2,
              moveRatio: plans.length / colCounters.length,
              distDeltaNorm: distDeltaSum / Math.max(1, 5 * realHexes.length),
              decoyPureFlag: 0.0, // 真假並行（絕非純空白單飛！）
              terrainSafety: safetySum / Math.max(1, realHexes.length),
              goalProgress: 0.72,
            }),
            exec: () => eng.executeMovePlan(col, declUnit.id, plans),
          });
        }
      }

      // (2) 棄熱打冷突襲：己方擁有多個目標／機場時，刻意繞開對手預判封鎖之最熱目標，改奔冷門次目標！
      if (allGoalPool.length >= 2) {
        const coldGoals = allGoalPool.filter((g) => !oppHotSet.has(g));
        if (coldGoals.length > 0 && coldGoals.length < allGoalPool.length) {
          const plans = [];
          let distDeltaSum = 0;
          let safetySum = 0;
          let endLabel = null;
          for (const [hx, grp] of byHex.entries()) {
            let bestG = coldGoals[0];
            let bestD = 999;
            for (const g of coldGoals) {
              const d = helpers.hexDistance(hx, g);
              if (d < bestD) {
                bestD = d;
                bestG = g;
              }
            }
            if (bestG && bestG !== hx) {
              const p = this.bfsShortestPath(eng, side, col, isSec, hx, bestG, budget);
              if (p.length > 0) {
                const endH = p[p.length - 1];
                distDeltaSum += helpers.hexDistance(hx, bestG) - helpers.hexDistance(endH, bestG);
                safetySum += evalTerrainSafety(hx, endH);
                endLabel = endH;
                for (const c of grp) plans.push({ tokenId: c.id, path: [...p] });
              }
            }
          }
          if (plans.length > 0) {
            extra.push({
              kind: "move",
              moveTag: "棄熱打冷突襲",
              tom2Kind: "cold_pivot",
              movePlans: plans,
              label: `行軍(${col}/棄熱打冷突襲)@${endLabel}`,
              features: mkBaseMoveFeat(3, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                distDeltaNorm: distDeltaSum / Math.max(1, 5 * byHex.size),
                decoyPureFlag: -0.3,
                terrainSafety: safetySum / Math.max(1, byHex.size),
                goalProgress: 0.68,
                airbasePureSuppress: side === "red" && coldGoals.some((g) => airbaseHexes.includes(g)),
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }
      }

      // (3) 金蟬脫殼撤離：當我方某含真身之格遭「對手眼中的我」鎖定為高嫌疑目標時，立刻把該格真身移入山霧或厚霧友軍格！
      const topSusMe = pred2.oppTopSuspectOfMyHex;
      if (topSusMe && realHexes.includes(topSusMe) && (pred2.oppSuspectOfMyHex.get(topSusMe) || 0) >= 0.45) {
        const reach = this.bfsReachableHexes(eng, side, col, isSec, topSusMe, budget);
        let bestH = null;
        let bestScore = -999;
        for (const rh of reach.bestCost.keys()) {
          if (rh === topSusMe) continue;
          let sc = evalTerrainSafety(topSusMe, rh);
          if (byHex.has(rh)) sc += 0.65; // 併入他格疊厚霧
          if (oppHotSet.has(rh)) sc -= 1.0; // 避開敵預判熱點
          if (sc > bestScore) {
            bestScore = sc;
            bestH = rh;
          }
        }
        if (bestH) {
          const p = reach.buildPath(bestH);
          if (p.length > 0) {
            const grp = byHex.get(topSusMe);
            const hasCmd = grp.some((c) => c.isReal && myCmd && c.realUnitId === myCmd.id);
            const plans = grp.map((c) => ({ tokenId: c.id, path: [...p] }));
            extra.push({
              kind: "move",
              moveTag: "反讀心金蟬脫殼",
              tom2Kind: "cicada_escape",
              movePlans: plans,
              label: `行軍(${col}/金蟬脫殼)@${bestH}`,
              features: mkBaseMoveFeat(7, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                decoyPureFlag: -1.0,
                terrainSafety: evalTerrainSafety(topSusMe, bestH),
                guardCommander: hasCmd,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }
      }

      // (4) 空城反口袋調兵：當二階預判算出敵軍對我最高統帥斬首殺機高漲時，調遣非統帥同色主力壓向統帥格／敵殺機熱點反包圍！
      if (myCmd && myCmd.hex && pred2.cmdDangerScore > 0.22) {
        const escortHexes = realHexes.filter((hx) => hx !== myCmd.hex);
        if (escortHexes.length > 0) {
          const plans = [];
          let dd = 0;
          for (const ehx of escortHexes) {
            const p = this.bfsShortestPath(eng, side, col, isSec, ehx, myCmd.hex, budget);
            if (p.length > 0) {
              const endH = p[p.length - 1];
              dd += helpers.hexDistance(ehx, myCmd.hex) - helpers.hexDistance(endH, myCmd.hex);
              for (const c of byHex.get(ehx)) plans.push({ tokenId: c.id, path: [...p] });
            }
          }
          if (plans.length > 0) {
            extra.push({
              kind: "move",
              moveTag: "空城反口袋護帥",
              tom2Kind: "counter_pocket",
              movePlans: plans,
              label: `行軍(${col}/空城反口袋護帥)@${myCmd.hex}`,
              features: mkBaseMoveFeat(6, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                distDeltaNorm: dd / Math.max(1, 5 * escortHexes.length),
                decoyPureFlag: -0.5,
                guardCommander: true,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }
      }
    }

    return extra;
  }

  /**
   * 注入 8 項一階心智特徵（56..63）＋ 6 項二階反反預判特徵（64..69）＝ 70 維主戰略特徵！
   */
  enumerateV2ToM2MainCandidates(eng, pub, side, rng) {
    const baseCands = this.enumerateMainCandidates(eng, pub, side, rng);
    const pred2 = this.predictRecursiveFromPublic(eng, pub, side);
    const tom2ExtraMoves = this.appendToM2MoveCandidates(baseCands, eng, pub, side, pred2, rng);
    const allCands = [...baseCands, ...tom2ExtraMoves];

    const helpers = globalThis.INTEL_HELPERS;
    const myCmd = pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && isSupremeCommanderUnit(u)) || null;
    const topHot = pred2.topHotspotHexes;
    const oppExpMyHot = pred2.oppExpectedMyHotspots;
    const hist = this.recentSelfMacroHistory[side] || [];
    const lastTwoSameAsOppPred =
      hist.length >= 2 &&
      hist[hist.length - 1] === pred2.oppExpectedMyTopMacro &&
      hist[hist.length - 2] === pred2.oppExpectedMyTopMacro;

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
      const x = new Float64Array(V2_TOM2_MAIN_FEATURE_NAMES.length);
      x.set(c.features, 0);

      const th = getCandTargetHex(c);
      const hotProx = isNearPool(th, topHot, pred2.hotspotScores);
      const susVal = th ? pred2.suspicionByHex.get(th) || 0 : 0;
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

      // ---- 一階心智特徵 56..63（建基於更精準的二代遞迴敵方預測）----
      if (isBlockAct) {
        if (hotProx > 0) x[56] = hotProx;
        else if (isMove && (mt.includes("攔截") || mt.includes("機場")) && pred2.oppGoalThreat > 0.3) {
          x[56] = pred2.oppGoalThreat;
        }
      }
      if (c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate" || c.kind === "scout") {
        x[57] = susVal;
      }
      if (pred2.oppGoalThreat > 0.25) {
        if (
          c.kind === "objective" ||
          c.kind === "destroy_bridge" ||
          c.kind === "pillbox" ||
          c.kind === "engage" ||
          (isMove && (mt.includes("目標") || mt.includes("機場")))
        ) {
          x[58] = pred2.oppGoalThreat;
        }
      }
      if (pred2.oppCombatThreat > 0.15) {
        if (
          c.kind === "hide" ||
          c.kind === "recall_blank" ||
          c.features[41] > 0.5 ||
          (isMove && (mt.includes("脫離") || c.features[37] > 0.3))
        ) {
          x[59] = pred2.oppCombatThreat;
        }
      }
      if (pred2.oppReconThreat > 0.15) {
        if (c.kind === "hide" || c.kind === "split" || (isMove && (mt.includes("厚霧") || mt.includes("佯動")))) {
          x[60] = pred2.oppReconThreat;
        }
      }
      if (isMove && (mt.includes("繞翼") || mt.includes("脫離") || mt.includes("自由"))) {
        x[61] = clamp(pred2.oppCombatThreat + pred2.oppReconThreat + 0.35 * pred2.oppGoalThreat, 0, 1);
      }
      if (c.features[27] > 0.5) {
        x[62] = clamp(pred2.oppCombatThreat + 0.5 * (hotProx > 0 ? 1 : 0), 0, 1);
      }
      if (isMove && c.features[36] > 0.5) {
        x[63] = clamp(0.5 + 0.5 * (pred2.oppGoalThreat + pred2.oppReconThreat), 0, 1);
      }

      // ---- 二階反反預判專屬特徵 64..69 ----
      // F64: 棄熱打冷突襲（避開敵預測封鎖熱點，改衝次優目標／冷門機場）
      if (c.tom2Kind === "cold_pivot") {
        x[64] = clamp(0.6 + 0.4 * (pred2.oppGoalThreat + pred2.oppCombatThreat), 0, 1);
      } else if (isMove && th && (mt.includes("目標") || mt.includes("機場")) && oppExpMyHot.length > 0 && !oppExpMyHot.includes(th) && hotProx < 0.3) {
        x[64] = 0.55;
      }

      // F65: 真假聯動聲東擊西（同拍真身進攻＋異格空白塞敵預測熱點）
      if (c.tom2Kind === "linked_feint") {
        x[65] = clamp(0.65 + 0.35 * (pred2.oppReconThreat + pred2.oppGoalThreat), 0, 1);
      }

      // F66: 金蟬脫殼（抽離或疊霧保護遭「對手眼中的我」鎖定為高嫌疑的真身格）
      if (c.tom2Kind === "cicada_escape") {
        x[66] = clamp(0.6 + 0.4 * (pred2.oppReconThreat + pred2.oppCombatThreat), 0, 1);
      } else if ((c.kind === "hide" || (isMove && mt.includes("厚霧"))) && pred2.oppTopSuspectOfMyHex) {
        const mySus = pred2.oppSuspectOfMyHex.get(pred2.oppTopSuspectOfMyHex) || 0;
        if (mySus >= 0.45 && (pred2.oppReconThreat > 0.15 || pred2.oppCombatThreat > 0.15)) {
          x[66] = clamp(mySus * 0.7, 0, 1);
        }
      }

      // F67: 空城反口袋（二階預判算出敵將斬首或猛衝我統帥／熱點時，抽離統帥或預伏重兵反咬）
      if (c.tom2Kind === "counter_pocket") {
        x[67] = clamp(0.5 + 0.5 * pred2.cmdDangerScore, 0, 1);
      } else if (pred2.cmdDangerScore > 0.2) {
        if (c.features[41] > 0.5 || (c.kind === "leader_skill" && c.features[41] > 0.5)) {
          x[67] = pred2.cmdDangerScore;
        } else if (myCmd && myCmd.hex && (c.kind === "engage" || c.kind === "pillbox") && th && helpers.hexDistance(th, myCmd.hex) <= 1) {
          x[67] = clamp(0.8 * pred2.cmdDangerScore, 0, 1);
        }
      }

      // F68: 逆算攔截破霧（利用二代敵腦強慣性，搶先對敵預判必動之熱點／高嫌疑主力發動表三滲透、空偵或圍殲）
      if ((c.kind === "infiltrate" || c.kind === "recon" || c.kind === "air_recon" || c.kind === "engage" || c.kind === "guerrilla_ambush") && (hotProx > 0.45 || susVal > 0.55)) {
        x[68] = clamp(0.55 * hotProx + 0.45 * susVal, 0, 1);
      }

      // F69: 主動變奏破規律（近期已連兩拍落入對手預測大類時，本動主動切換至不同戰術大類！）
      const candMacro = mapV2ActionToMacro(c.kind, mt);
      if (lastTwoSameAsOppPred && candMacro !== pred2.oppExpectedMyTopMacro) {
        x[69] = 1.0;
      } else if (hist.length >= 1 && hist[hist.length - 1] === pred2.oppExpectedMyTopMacro && candMacro !== pred2.oppExpectedMyTopMacro) {
        x[69] = 0.45;
      }

      return { ...c, features: x };
    });

    return { candidates: upgraded, prediction: pred2 };
  }

  /**
   * 覆寫奪爭權決策：升級為 22 維（16 基礎 ＋ 3 一階預判 ＋ 3 二階反反預判）
   */
  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
    const pub = eng.getPublicSnapshot(side);
    const pred2 = this.predictRecursiveFromPublic(eng, pub, side);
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

    // 判斷敵方是否正被我方假熱點（僅含空白之格）誤導，對我實質威脅低
    const oppTopHot = pred2.topHotspotHexes[0] || null;
    const myHexesAtOppHot = oppTopHot ? pub.friendlyCounters.filter((c) => c.hex === oppTopHot) : [];
    const oppChasingPureBlank =
      myHexesAtOppHot.length > 0 && myHexesAtOppHot.every((c) => !c.isReal) && pred2.oppGoalThreat < 0.35 ? 1.0 : 0.0;

    if (p.kind === "VforI") {
      const justSplit = String(p.reason || "").includes("拆分");
      const mkV = (spendEv) => {
        const x = new Float64Array(V2_TOM2_INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[6] = oppNearGoal;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[13] = -leadN;
          x[14] = myCmdExp;
          x[15] = oppCmdExp;
          x[16] = pred2.oppGoalThreat;
          x[17] = pred2.oppCombatThreat;
          x[19] = pred2.cmdDangerScore;
          x[20] = clamp(pred2.oppReconThreat + 0.5 * pred2.oppGoalThreat, 0, 1);
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = leadN;
          x[18] = clamp(1 - pred2.oppGoalThreat - pred2.oppCombatThreat, 0, 1);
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
      const x = new Float64Array(V2_TOM2_INIT_FEATURE_NAMES.length);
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
        x[16] = pred2.oppGoalThreat;
        x[17] = pred2.oppCombatThreat;
        x[19] = pred2.cmdDangerScore;
        x[20] = clamp(pred2.oppReconThreat + 0.5 * pred2.oppGoalThreat, 0, 1);
      } else {
        x[1] = 1;
        x[13] = leadN;
        x[18] = clamp(1 - pred2.oppGoalThreat - pred2.oppCombatThreat, 0, 1);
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
    const { candidates, prediction } = this.enumerateV2ToM2MainCandidates(eng, pub, side, eng.rng);
    const picked = this.brains[side].mainHead.select(candidates, eng.rng, temp, record);
    const chosen = picked.candidate;

    const actualMacro = mapV2ActionToMacro(chosen.kind, chosen.moveTag || "");
    this.recentSelfMacroHistory[side].push(actualMacro);
    if (this.recentSelfMacroHistory[side].length > 6) this.recentSelfMacroHistory[side].shift();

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
      eng.handoverInitiative("三代反反預判回退移交主動權");
    }
    return {
      ok: true,
      failedExec,
      failMsg: failedExec && res ? res.msg : "",
      side,
      kind: chosen.kind,
      label: chosen.label,
      moveTag: chosen.moveTag || "",
      tom2Kind: chosen.tom2Kind || null,
      tom2LinkedFeint: chosen.tom2Kind === "linked_feint",
      tom2ColdPivot: chosen.tom2Kind === "cold_pivot",
      tom2Cicada: chosen.tom2Kind === "cicada_escape",
      tom2CounterPocket: chosen.tom2Kind === "counter_pocket",
      tom2TempoSwitch: chosen.features[69] > 0.5,
      predEval,
    };
  }
}

/**
 * 跨代雙控對戰單步調度器：
 * 允許紅方與藍方各自獨立使用不同世代控制器（一代／二代／三代）、各自獨立溫度與是否錄製梯度更新！
 */
export function stepCrossGenControllers(eng, redCtrl, kmtCtrl, opts = {}) {
  const st = eng.state;
  if (!st || st.ended) return { ok: false, reason: "ended" };
  const redTemp = opts.redTemp ?? 0.55;
  const kmtTemp = opts.kmtTemp ?? 0.55;
  const redRecord = opts.redRecord ?? false;
  const kmtRecord = opts.kmtRecord ?? false;

  if (st.battle) {
    const b = st.battle;
    const redU = eng.getCombatant(b.redId);
    const kmtU = eng.getCombatant(b.kmtId);
    const makeBatFeat = (side, choiceIdx, deltaSign = 0, isCover = false, isBreak = false, isEvBreak = false) => {
      const myU = side === "red" ? redU : kmtU;
      const opU = side === "red" ? kmtU : redU;
      const cubeAdv = clamp(((myU ? myU.cubes : 0) - (opU ? opU.cubes : 0)) / 8);
      const isBlue = myU && myU.color === "blue" ? 1 : 0;
      const isRedReg = myU && myU.color === "red" ? 1 : 0;
      const isBlack = myU && myU.color === "black" ? 1 : 0;
      const critPen = clamp(((b.criticalBreakPen && b.criticalBreakPen[side]) || 0) / 4, 0, 1);
      const x = new Float64Array(BATTLE_FEATURE_NAMES.length);
      x[choiceIdx] = 1.0;
      x[9] = deltaSign * cubeAdv;
      if (deltaSign < 0 && isBlue) x[10] = 1.0;
      if (deltaSign > 0 && isRedReg) x[11] = 1.0;
      if (isBreak && isBlack) x[12] = 1.0;
      if (isCover && cubeAdv < 0) x[13] = -cubeAdv;
      if (isBreak && cubeAdv < 0) x[14] = -cubeAdv;
      if (isEvBreak && critPen > 0) x[15] = critPen;
      return x;
    };
    if (b.phase === "fire") {
      if (!eng.canRedCloseAssault(b)) {
        eng.resolveBattleFireRound(false);
        return { ok: true, action: "battle_fire" };
      }
      const cands = [
        { ca: true, features: makeBatFeat("red", 0, 1) },
        { ca: false, features: makeBatFeat("red", 1, 0) },
      ];
      const picked = redCtrl.brains.red.battleHead.select(cands, eng.rng, redTemp, redRecord);
      eng.resolveBattleFireRound(picked.candidate.ca);
      return { ok: true, action: "battle_fire" };
    }
    if (b.phase === "maneuver") {
      const pickM = (side, ctrl, temp, rec, isGarr) => {
        if (isGarr) return { delta: 0, cover: false };
        const cands = [
          { delta: 1, cover: false, features: makeBatFeat(side, 2, 1, false) },
          { delta: 0, cover: false, features: makeBatFeat(side, 3, 0, false) },
          { delta: 0, cover: true, features: makeBatFeat(side, 4, 0, true) },
          { delta: -1, cover: false, features: makeBatFeat(side, 5, -1, false) },
        ];
        return ctrl.brains[side].battleHead.select(cands, eng.rng, temp, rec).candidate;
      };
      const rm = pickM("red", redCtrl, redTemp, redRecord, false);
      const km = pickM("kmt", kmtCtrl, kmtTemp, kmtRecord, Boolean(kmtU && kmtU.isGarrison));
      eng.resolveBattleManeuver(rm.delta, km.delta, { redCover: rm.cover, kmtCover: km.cover });
      return { ok: true, action: "battle_maneuver" };
    }
    if (b.phase === "breakaway") {
      const pickB = (side, ctrl, temp, rec, unit) => {
        if (!unit || unit.isGarrison) return { attempt: false, spendEv: false };
        const cands = [
          { attempt: false, spendEv: false, features: makeBatFeat(side, 6, 0, false, false, false) },
          { attempt: true, spendEv: false, features: makeBatFeat(side, 7, 0, false, true, false) },
        ];
        if (unit.evasive > 0) {
          cands.push({ attempt: true, spendEv: true, features: makeBatFeat(side, 8, 0, false, true, true) });
        }
        return ctrl.brains[side].battleHead.select(cands, eng.rng, temp, rec).candidate;
      };
      const rb = pickB("red", redCtrl, redTemp, redRecord, redU);
      const kb = pickB("kmt", kmtCtrl, kmtTemp, kmtRecord, kmtU);
      if (rb.attempt) eng.resolveBattleBreakaway("red", rb.spendEv);
      else if (kb.attempt) eng.resolveBattleBreakaway("kmt", kb.spendEv);
      else eng.resolveBattleBreakaway(null, false);
      return { ok: true, action: "battle_breakaway" };
    }
    return { ok: false };
  }

  if (st.pendingBlankReturn) {
    const side = st.pendingBlankReturn.ownerSide;
    return side === "red"
      ? redCtrl.stepBlankReturn(eng, redTemp, redRecord)
      : kmtCtrl.stepBlankReturn(eng, kmtTemp, kmtRecord);
  }
  if (st.pendingInitiative) {
    const p = st.pendingInitiative;
    const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
    return side === "red"
      ? redCtrl.stepInitiative(eng, redTemp, redRecord)
      : kmtCtrl.stepInitiative(eng, kmtTemp, kmtRecord);
  }

  const side = st.initiative;
  return side === "red" ? redCtrl.step(eng, redTemp, redRecord) : kmtCtrl.step(eng, kmtTemp, kmtRecord);
}

/**
 * 計算第二版純淨獎懲並只針對指定學習陣營執行反向傳播更新
 */
export function computeV2Rewards(eng) {
  const st = eng.state;
  const v = st.scenario && st.scenario.structured && st.scenario.structured.victory;
  const hasScore = Boolean(v && v.hasScore);
  const vpDiff = st.vp.red - st.vp.kmt;

  let redReward = 0.0;
  let kmtReward = 0.0;
  if (st.winner === "red") {
    redReward = hasScore ? 1.0 + 0.2 * Math.tanh(vpDiff / 8.0) : 1.0;
    kmtReward = -redReward;
  } else if (st.winner === "kmt") {
    kmtReward = hasScore ? 1.0 + 0.2 * Math.tanh(-vpDiff / 8.0) : 1.0;
    redReward = -kmtReward;
  } else {
    const scoreTilt = hasScore ? 0.15 * Math.tanh(vpDiff / 8.0) : 0.0;
    redReward = -0.2 + scoreTilt;
    kmtReward = -0.2 - scoreTilt;
  }
  return { redReward, kmtReward };
}
