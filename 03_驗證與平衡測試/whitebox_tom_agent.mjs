// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二代「換邊心智預判」雙層白箱神經網路 (whitebox_tom_agent.mjs)
 *
 * 核心架構（嚴格零作弊 ＋ 零人工預設評分）：
 *  - 新紅腦（從全零權重重學紅方）內建「第一代藍腦（1,200 局凍結權重）」作為【對手心智預判器】；
 *  - 新藍腦（從全零權重重學藍方）內建「第一代紅腦（1,200 局凍結權重）」作為【對手心智預判器】！
 *  - 每一步決策前，僅依據己方公開視角 pub = eng.getPublicSnapshot(side)，透過對手的歷史經驗模型推演：
 *      1. 對手下一拍 8 大行動族群之預判機率分布 P_opp(macro)
 *      2. 對手最想行動／突圍／進攻之預判熱點格集合 HotspotHexes
 *      3. 各敵方問號格之「心智模型真身嫌疑度」Suspicion(hex)（純由對手過往偏好反推，絕不窺視暗牌！）
 *  - 將 8 項白箱心智預判特徵併入主戰略白箱頭（48 + 8 = 56 維）、3 項併入奪權爭權白箱頭（14 + 3 = 17 維），
 *    所有新腦權重皆由 0.0000 起步，完全由實戰勝負自己決定「信預判幾分、何時反預判繞道、何時以空白釣魚誘敵」！
 */
import {
  MAIN_FEATURE_NAMES,
  INIT_FEATURE_NAMES,
  BLANK_FEATURE_NAMES,
  BATTLE_FEATURE_NAMES,
  WhiteBoxPolicyHead,
  FactionWhiteBoxBrain,
  WhiteBoxDualController,
} from "./whitebox_neural_agent.mjs";

export const TOM_MAIN_EXTRA_FEATURES = [
  "心智預判：本動作直接壓制或攔截對手預判最熱點格",
  "心智預判：鎖定對手「最像真身」高嫌疑問號掃雷或逼近",
  "心智預判：預判對手下拍將搶分突圍（高警訊下搶先攔阻或搶分）",
  "心智預判：預判對手下拍將圍殲或空襲（高殺機下隱匿或避險）",
  "心智預判：預判對手下拍將大舉掃雷（掃雷警訊下疊霧、分兵或佯動）",
  "心智預判：反預判繞道——刻意避開對手預判將合圍之熱點",
  "心智預判：暴露破綻預警——本動暴露真身將正中對手預判反殺區",
  "心智預判：二階誘敵——單派空白疑兵踏入對手高預判熱點釣魚",
];

export const TOM_INIT_EXTRA_FEATURES = [
  "心智預判：對手下拍極可能得分或突圍（高威脅預判下搶權）",
  "心智預判：對手下拍極可能圍殲或空襲我方（高殺機預判下搶權）",
  "心智預判：預判對手下拍傾向被動推進（低威脅下改領迴避）",
];

export const TOM_MAIN_FEATURE_NAMES = [...MAIN_FEATURE_NAMES, ...TOM_MAIN_EXTRA_FEATURES];
export const TOM_INIT_FEATURE_NAMES = [...INIT_FEATURE_NAMES, ...TOM_INIT_EXTRA_FEATURES];

export const MACRO_ACTION_NAMES = [
  "搶分宣告",      // 0: objective / zhaxi / boats
  "推進要點突圍",  // 1: move toward goal / breakout / airbase
  "圍殲空襲伏擊",  // 2: engage / air_strike / guerrilla_ambush
  "偵查與偵察兵",  // 3: recon / air_recon / infiltrate / scout
  "隱匿與翻牌",    // 4: hide / flip_real / recall_blank
  "分合與工程",    // 5: split / merge / pillbox / town_recruit / destroy/repair_bridge / pontoon / reinforcement
  "將領特技",      // 6: leader_skill
  "迂迴佯動疊霧",  // 7: move decoy / flank / stack / random / enemy-approach / handover
];

export function mapActionToMacro(kind, moveTag = "") {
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
    if (
      moveTag.includes("要點") ||
      moveTag.includes("突圍") ||
      moveTag.includes("機場")
    ) {
      return 1;
    }
    return 7;
  }
  return 7;
}

function clamp(v, lo = -1, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * 第二代換邊白箱大腦（主戰略頭 56 維 ＋ 奪權爭權頭 17 維 ＋ 空白頭 6 維 ＋ 野戰頭 16 維，全由零起步！）
 */
export class ToMFactionBrain {
  constructor(side, seedBase = 2000) {
    this.side = side;
    this.mainHead = new WhiteBoxPolicyHead(`${side}_換邊預判主戰略`, TOM_MAIN_FEATURE_NAMES, 28, seedBase + 11);
    this.initHead = new WhiteBoxPolicyHead(`${side}_換邊預判奪爭權`, TOM_INIT_FEATURE_NAMES, 10, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_換邊預判空白歸隊`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_換邊預判山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
    this.gamesLearned = 0;
  }

  resetEpisode() {
    this.mainHead.resetEpisode();
    this.initHead.resetEpisode();
    this.blankHead.resetEpisode();
    this.battleHead.resetEpisode();
  }

  onNewScenario() {
    this.mainHead.resetBaselineForNewScenario();
    this.initHead.resetBaselineForNewScenario();
    this.blankHead.resetBaselineForNewScenario();
    this.battleHead.resetBaselineForNewScenario();
  }

  updateFromEpisode(terminalReward, opts = {}) {
    this.gamesLearned++;
    return {
      main: this.mainHead.updateFromEpisode(terminalReward, opts),
      init: this.initHead.updateFromEpisode(terminalReward, opts),
      blank: this.blankHead.updateFromEpisode(terminalReward, opts),
      battle: this.battleHead.updateFromEpisode(terminalReward, opts),
    };
  }

  inspectWhiteBox() {
    return {
      side: this.side,
      gamesLearned: this.gamesLearned,
      main: this.mainHead.inspectWhiteBox(16, 6),
      init: this.initHead.inspectWhiteBox(10, 3),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }

  serialize() {
    return {
      side: this.side,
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
}

/**
 * 第二代「雙方換邊心智預判」白箱雙腦控制器
 * - gen1Snapshot 為第一代 1,200 局學完的 { red, kmt } 快照：
 *   * 新紅腦掛載 gen1Snapshot.kmt 作為「藍方對手預判器」
 *   * 新藍腦掛載 gen1Snapshot.red 作為「紅方對手預判器」
 * - 全程繼承 WhiteBoxDualController 的合法無偏枚舉器，嚴格僅讀 getPublicSnapshot(side)！
 */
export class ToMDualController extends WhiteBoxDualController {
  constructor(gen1Snapshot, seed = 202699) {
    super(seed);
    // Replace active learning brains with brand-new ZERO-INITIALIZED Gen 2 ToM brains!
    this.brains = {
      red: new ToMFactionBrain("red", seed + 100),
      kmt: new ToMFactionBrain("kmt", seed + 500),
    };

    // Mount SWAPPED frozen Gen 1 brains as Opponent Theory-of-Mind Predictors!
    // New Red carries Gen 1 KMT's brain to predict KMT; New KMT carries Gen 1 Red's brain to predict Red!
    const predKmt = new FactionWhiteBoxBrain("kmt", 1);
    predKmt.loadSnapshot(gen1Snapshot.kmt);
    const predRed = new FactionWhiteBoxBrain("red", 2);
    predRed.loadSnapshot(gen1Snapshot.red);

    this.oppPredictor = {
      red: predKmt, // Red uses Gen 1 KMT experience to predict KMT!
      kmt: predRed, // KMT uses Gen 1 Red experience to predict Red!
    };

    // Pending prediction buffer for live objective accuracy verification
    this.lastPredictionByObserver = { red: null, kmt: null };
  }

  resetMatchState() {
    super.resetMatchState();
    this.lastPredictionByObserver = { red: null, kmt: null };
  }

  /**
   * 嚴格零作弊換位思考：
   * 由 observerSide（例如藍方）拿自己公開看到的 pub，代入對面陣營（紅方）的 Gen 1 經驗白箱模型，
   * 計算：
   *  1. macroProbs[0..7]：預判對手下一拍最可能採用的 8 大行動族群機率
   *  2. topMacroIdx：最看好的對手單一行動族群（供客觀量測預判命中率）
   *  3. hotspotScores(Map hex -> 0..1) & topHotspotHexes：對手最可能發難／突圍／進攻的預判熱點格
   *  4. suspicionByHex(Map hex -> 0..1) & topSuspectHex：純憑對手過往習慣反推「最像真身」之敵方問號格！
   */
  predictOpponentFromPublic(eng, pub, observerSide) {
    const oppSide = observerSide === "red" ? "kmt" : "red";
    const oppBrain = this.oppPredictor[observerSide]; // Gen 1 brain of oppSide!
    const DATA = globalThis.INTEL_GAME_DATA;
    const HEXES = DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    // Build opponent's PUBLIC perspective strictly from observerSide's pub (ZERO hidden enemy info!)
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppRev = oppLiving.filter((u) => u.revealed);
    const oppHidden = oppLiving.filter((u) => !u.revealed);
    const myRev = myLiving.filter((u) => u.revealed);

    const oppVP = oppSide === "red" ? pub.vp.red : pub.vp.kmt;
    const myVP = observerSide === "red" ? pub.vp.red : pub.vp.kmt;

    // Opponent global context (purely public numbers!)
    const oppCtx = {
      f40: clamp((oppVP - myVP) / 10),
      f41: clamp(pub.failureCount / 5, 0, 1),
      f42: oppLiving.length > 0 ? oppRev.length / oppLiving.length : 0,
      f43: myLiving.length > 0 ? myRev.length / myLiving.length : 0,
      f44: 0.35, // public approximation of opponent reserve ratio
      f45: clamp(pub.actionCount / 120, 0, 1),
      f46: clamp(oppLiving.length / 8, 0, 1),
      f47: ["red", "black", "blue", "white"].some((col) => {
        const us = myLiving.filter((u) => u.color === col);
        return us.length > 0 && us.filter((u) => !u.revealed).length === 1;
      })
        ? 1
        : 0,
    };

    const mkOppFeat = (actionIdx, props = {}) => {
      const x = new Float64Array(MAIN_FEATURE_NAMES.length);
      if (actionIdx >= 0 && actionIdx < 23) x[actionIdx] = 1.0;
      if (props.keep) x[23] = 1.0;
      if (props.handover) x[24] = 1.0;
      if (props.si) x[25] = 1.0;
      if (props.vfori) x[26] = 1.0;
      if (props.revealsSelf) x[27] = 1.0;
      if (props.enemySparsity !== undefined) x[28] = clamp(props.enemySparsity);
      if (props.reconModNorm !== undefined) x[29] = clamp(props.reconModNorm);
      if (props.targetIntel) x[30] = 1.0;
      if (props.couldWipeEnemy) x[31] = 1.0;
      if (props.preventsMyWipe) x[32] = 1.0;
      if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
      if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
      if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
      if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
      if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
      if (props.cubeAdvNorm !== undefined) x[38] = clamp(props.cubeAdvNorm);
      if (props.directReward) x[39] = 1.0;
      x[40] = oppCtx.f40;
      x[41] = oppCtx.f41;
      x[42] = oppCtx.f42;
      x[43] = oppCtx.f43;
      x[44] = oppCtx.f44;
      x[45] = oppCtx.f45;
      x[46] = oppCtx.f46;
      x[47] = oppCtx.f47;
      return x;
    };

    // Gather opponent's known public objective/breakout/airbase hexes
    const scSt = eng.state.scenario.structured;
    const oppObjHexes = [];
    const oppBreakHexes = [];
    const oppAirTargets = [];
    if (oppSide === "red") {
      for (const h of scSt.rvHexes || []) if (!pub.markers.rvClaimed.has(h)) oppObjHexes.push(h);
      for (const h of scSt.goalCities || []) if (!pub.markers.cityClaimed.red.has(h)) oppObjHexes.push(h);
      if (pub.directives.red && !pub.directives.red.done && pub.directives.red.hexes) {
        for (const h of pub.directives.red.hexes) oppObjHexes.push(h);
      }
      if (!pub.zhaxiDone) oppObjHexes.push("1206");
      for (const h of scSt.breakoutHexes || []) oppBreakHexes.push(h);
      for (const ab of DATA.meta.airbases || []) if (eng.isAirbaseActive(ab)) oppAirTargets.push(ab);
    } else {
      for (const h of scSt.goalCities || []) if (!pub.markers.cityClaimed.kmt.has(h)) oppObjHexes.push(h);
      if (pub.directives.kmt && !pub.directives.kmt.done && pub.directives.kmt.hexes) {
        for (const h of pub.directives.kmt.hexes) oppObjHexes.push(h);
      }
      for (const h of scSt.breakoutHexes || []) oppBreakHexes.push(h);
      for (const ab of DATA.meta.airbases || []) if (eng.isAirbaseControlledByRed(ab)) oppAirTargets.push(ab);
    }
    const allOppGoals = [...new Set([...oppObjHexes, ...oppBreakHexes])];

    // Public presence hexes of opponent (revealed units + public `?` counters)
    const oppHexInfo = new Map(); // hex -> { revealedUnits: [], counters: [], colors: Set }
    for (const u of oppRev) {
      if (!u.hex) continue;
      if (!oppHexInfo.has(u.hex)) oppHexInfo.set(u.hex, { revealedUnits: [], counters: [], colors: new Set() });
      oppHexInfo.get(u.hex).revealedUnits.push(u);
      oppHexInfo.get(u.hex).colors.add(u.color);
    }
    for (const c of pub.enemyCountersPublic) {
      if (!oppHexInfo.has(c.hex)) oppHexInfo.set(c.hex, { revealedUnits: [], counters: [], colors: new Set() });
      oppHexInfo.get(c.hex).counters.push(c);
      oppHexInfo.get(c.hex).colors.add(c.color);
    }

    // Public presence hexes of observerSide (what opponent can publicly see of US!)
    const myPublicHexes = new Set([
      ...myRev.map((u) => u.hex),
      ...pub.friendlyCounters.map((c) => c.hex),
    ]);

    const maxOppMp = oppLiving.reduce((m, u) => Math.max(m, u.mp || 3), 3);
    const avgOppCubes = oppLiving.length > 0 ? oppLiving.reduce((s, u) => s + u.cubes, 0) / oppLiving.length : 4;

    // Enumerate hypothetical public opponent moves/actions & score them via Gen 1 oppBrain!
    const hypActions = []; // { macro, hex, logit }
    const hexHeatRaw = new Map(); // hex -> max/sum exp weight
    const suspicionRaw = new Map(); // enemy `?` hex -> raw ToM real-unit plausibility logit

    const addHyp = (macro, hex, feat) => {
      const logit = oppBrain.mainHead.scoreOne(feat).logit;
      hypActions.push({ macro, hex, logit });
      return logit;
    };

    const nearestDist = (hx, pool) => {
      let best = 12;
      for (const p of pool) {
        const d = helpers.hexDistance(hx, p);
        if (d < best) best = d;
      }
      return best;
    };

    // (1) Evaluate per-hex hypothetical opponent actions & Theory-of-Mind real-unit suspicion!
    for (const [hx, info] of oppHexInfo.entries()) {
      const hObj = HEXES[hx];
      const inFog = hObj && hObj.fog ? 1 : 0;
      const inAir = eng.isWithinAirRange(hx);
      const isGoal = oppObjHexes.includes(hx);
      const isBreak = oppBreakHexes.includes(hx);
      const hasMyRevHere = myRev.some((u) => u.hex === hx);
      const hasMyQHere = pub.friendlyCounters.some((c) => c.hex === hx);
      const hasActiveAirGarr =
        oppSide === "red" && pub.airbaseGarrisons && pub.airbaseGarrisons[hx] && !pub.airbaseGarrisons[hx].eliminated;
      const myCubesHere = myRev.filter((u) => u.hex === hx).reduce((s, u) => Math.max(s, u.cubes), 0);
      const oppMaxCubesHere =
        info.revealedUnits.length > 0
          ? info.revealedUnits.reduce((s, u) => Math.max(s, u.cubes), 0)
          : avgOppCubes;

      let hexPlausibility = 0;

      // (1a) Objective / Breakout / Zhaxi declaration right here!
      if (isGoal || isBreak) {
        const lObj = addHyp(0, hx, mkOppFeat(17, { si: true, revealsSelf: info.revealedUnits.length === 0, directReward: true }));
        hexPlausibility += lObj * 0.45;
      }

      // (1b) Engage / Airbase Assault right here!
      if (hasMyRevHere && info.revealedUnits.length > 0) {
        const lEng = addHyp(2, hx, mkOppFeat(16, { vfori: true, cubeAdvNorm: (oppMaxCubesHere - myCubesHere) / 8 }));
        hexPlausibility += lEng * 0.35;
      }
      if (hasActiveAirGarr) {
        const gc = pub.airbaseGarrisons[hx].cubes;
        const lAirAss = addHyp(
          2,
          hx,
          mkOppFeat(16, { vfori: true, revealsSelf: info.revealedUnits.length === 0, cubeAdvNorm: (oppMaxCubesHere - gc) / 8, directReward: true })
        );
        hexPlausibility += lAirAss * 0.35;
      }

      // (1c) Recon our `?` co-located here!
      if (hasMyQHere) {
        const myQHereCnt = pub.friendlyCounters.filter((c) => c.hex === hx).length;
        const lRec = addHyp(
          3,
          hx,
          mkOppFeat(10, {
            vfori: true,
            enemySparsity: (4 - myQHereCnt) / 3,
            reconModNorm: (Math.max(-3, 4 - myQHereCnt) + info.counters.length + info.revealedUnits.length) / 6,
            couldWipeEnemy: oppCtx.f47 === 1,
          })
        );
        hexPlausibility += lRec * 0.25;
      }

      // (1d) Move toward goals / breakouts from here!
      const dObj = nearestDist(hx, oppObjHexes);
      const dBrk = nearestDist(hx, oppBreakHexes);
      if (oppObjHexes.length > 0 && dObj > 0 && dObj <= maxOppMp + 2) {
        const lMvO = addHyp(
          1,
          hx,
          mkOppFeat(3, {
            handover: true,
            declaredMpNorm: (maxOppMp - 4) / 3,
            distDeltaNorm: Math.min(maxOppMp, dObj) / 5,
            terrainSafety: inFog ? 0.6 : oppSide === "red" && inAir ? -0.5 : 0,
          })
        );
        hexPlausibility += lMvO * 0.25;
      }
      if (oppBreakHexes.length > 0 && dBrk > 0 && dBrk <= maxOppMp + 2) {
        const lMvB = addHyp(
          1,
          hx,
          mkOppFeat(4, {
            handover: true,
            declaredMpNorm: (maxOppMp - 4) / 3,
            distDeltaNorm: Math.min(maxOppMp, dBrk) / 5,
            terrainSafety: inFog ? 0.6 : 0,
          })
        );
        hexPlausibility += lMvB * 0.25;
      }

      // (1e) Hide if exposed here!
      if (info.revealedUnits.length > 0) {
        addHyp(4, hx, mkOppFeat(0, { keep: true, preventsMyWipe: oppHidden.length <= 1 }));
      }

      // (1f) Theory-of-Mind real-unit suspicion for hidden `?` counters on hx!
      // Combine oppBrain's learned preference for terrain/objectives/fog/stack with pure public clues:
      if (info.counters.length > 0) {
        const goalProx = allOppGoals.length > 0 ? clamp((5 - Math.min(dObj, dBrk)) / 5, -0.5, 1.0) : 0;
        const terrainMatch = oppBrain.mainHead.wLin[37] * (inFog ? 0.7 : oppSide === "red" && inAir ? -0.6 : 0);
        const goalMatch =
          Math.max(0, oppBrain.mainHead.wLin[3] + oppBrain.mainHead.wLin[4] + oppBrain.mainHead.wLin[17]) * 0.35 * goalProx;
        const stackBias = info.counters.length >= 2 ? 0.25 * Math.min(3, info.counters.length - 1) : 0;
        const intelBonus = info.counters.some((c) => c.intel) ? 0.15 : 0;
        suspicionRaw.set(hx, hexPlausibility * 0.35 + terrainMatch + goalMatch + stackBias + intelBonus);
      }
    }

    // (2) Opponent global actions (Air Strike, Air Recon, Split, Leader Skill, Scout, Decoy/Flank)
    if (oppSide === "kmt" && !pub.weather.airGrounded) {
      for (const ru of myRev) {
        if (HEXES[ru.hex] && !HEXES[ru.hex].fog && eng.isWithinAirRange(ru.hex)) {
          addHyp(2, ru.hex, mkOppFeat(14, { si: true, directReward: true, cubeAdvNorm: (ru.cubes - 4) / 6 }));
        }
      }
      for (const fc of pub.friendlyCounters.slice(0, 4)) {
        if (HEXES[fc.hex] && !HEXES[fc.hex].fog && eng.isWithinAirRange(fc.hex)) {
          const cnt = pub.friendlyCounters.filter((x) => x.hex === fc.hex).length;
          addHyp(3, fc.hex, mkOppFeat(11, { vfori: true, enemySparsity: (4 - cnt) / 3 }));
        }
      }
    }
    if (oppLiving.some((u) => u.cubes >= 3) && oppLiving.length < 8) {
      addHyp(5, null, mkOppFeat(18, { vfori: true, revealsSelf: true }));
    }
    addHyp(6, null, mkOppFeat(21, { keep: true }));
    addHyp(7, null, mkOppFeat(7, { handover: true, decoyPureFlag: 1.0 }));
    if (myPublicHexes.size > 0) {
      const sampleMyH = [...myPublicHexes][0];
      addHyp(3, sampleMyH, mkOppFeat(13, { si: true, targetIntel: true }));
    }

    // Softmax over hypothetical opponent actions (using oppBrain's sharp converged temp 0.60)
    const macroProbs = new Float64Array(MACRO_ACTION_NAMES.length);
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
      if (ha.hex) {
        hexHeatRaw.set(ha.hex, (hexHeatRaw.get(ha.hex) || 0) + p);
      }
    }
    // Also project heat onto immediate goal/breakout hexes that opp can reach!
    for (const gh of allOppGoals) {
      let bestNearHeat = 0;
      for (const [hx, info] of oppHexInfo.entries()) {
        const d = helpers.hexDistance(hx, gh);
        if (d <= maxOppMp) {
          const contrib = (macroProbs[0] + macroProbs[1]) * (1 - d / (maxOppMp + 2));
          if (contrib > bestNearHeat) bestNearHeat = contrib;
        }
      }
      if (bestNearHeat > 0) {
        hexHeatRaw.set(gh, (hexHeatRaw.get(gh) || 0) + bestNearHeat * 0.85);
      }
    }

    // Normalize hotspot heat to [0, 1]
    const hotspotScores = new Map();
    let maxHeat = 1e-6;
    for (const v of hexHeatRaw.values()) if (v > maxHeat) maxHeat = v;
    for (const [hx, v] of hexHeatRaw.entries()) hotspotScores.set(hx, clamp(v / maxHeat, 0, 1));
    const topHotspotHexes = [...hotspotScores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map((e) => e[0]);

    // Normalize Theory-of-Mind real-unit suspicion across enemy `?` hexes via Softmax -> [0, 1]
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
        // Scale relative to uniform 1/N so >0.5 means above-average suspect!
        const rel = clamp(p * tmp.length * 0.5, 0, 1);
        suspicionByHex.set(hx, rel);
        if (p > bestP) {
          bestP = p;
          topSuspectHex = hx;
        }
      }
    }

    // Top-1 & Top-3 predicted opponent macro actions
    const rankedMacros = Array.from(macroProbs)
      .map((p, idx) => ({ idx, p }))
      .sort((a, b) => b.p - a.p);

    return {
      observerSide,
      oppSide,
      macroProbs,
      topMacroIdx: rankedMacros[0].idx,
      top3Macros: rankedMacros.slice(0, 3).map((x) => x.idx),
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
   * 將 8 項白箱心智預判特徵注入所有合法主戰略候選行動（48 ➔ 56 維）
   */
  enumerateToMMainCandidates(eng, pub, side, rng) {
    const baseCands = this.enumerateMainCandidates(eng, pub, side, rng);
    const pred = this.predictOpponentFromPublic(eng, pub, side);
    const helpers = globalThis.INTEL_HELPERS;

    // Helper: extract target hex from candidate label/properties cleanly
    const getCandTargetHex = (c) => {
      const m = String(c.label || "").match(/@(\d{4})/);
      if (m) return m[1];
      return null;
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
      const x = new Float64Array(TOM_MAIN_FEATURE_NAMES.length);
      x.set(c.features, 0);

      const th = getCandTargetHex(c);
      const hotProx = isNearHotspot(th);
      const susVal = th ? pred.suspicionByHex.get(th) || 0 : 0;
      const isMove = c.kind === "move";
      const isBlockAct =
        c.kind === "scout" ||
        c.kind === "destroy_bridge" ||
        c.kind === "pillbox" ||
        c.kind === "engage" ||
        c.kind === "air_strike" ||
        c.kind === "guerrilla_ambush" ||
        (isMove && (c.moveTag.includes("逼近敵軍") || c.moveTag.includes("要點") || c.moveTag.includes("突圍") || c.moveTag.includes("機場")));

      // F48: Directly contests/suppresses opponent's predicted hotspot
      if (isBlockAct) {
        if (hotProx > 0) x[48] = hotProx;
        else if (isMove && (c.moveTag.includes("突圍") || c.moveTag.includes("要點") || c.moveTag.includes("機場")) && pred.oppGoalThreat > 0.3) {
          x[48] = pred.oppGoalThreat;
        }
      }

      // F49: Targets opponent's ToM-suspected real-unit `?` hex
      if (c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate" || c.kind === "scout") {
        x[49] = susVal;
      }

      // F50: High opponent score/breakout threat -> blocking or racing to score!
      if (pred.oppGoalThreat > 0.25) {
        if (c.kind === "objective" || c.kind === "destroy_bridge" || c.kind === "pillbox" || c.kind === "engage" || (isMove && (c.moveTag.includes("突圍") || c.moveTag.includes("要點")))) {
          x[50] = pred.oppGoalThreat;
        }
      }

      // F51: High opponent combat/air-strike threat -> hide, fog, or evade!
      if (pred.oppCombatThreat > 0.15) {
        if (c.kind === "hide" || c.kind === "recall_blank" || (isMove && (c.moveTag.includes("脫離") || c.features[37] > 0.3))) {
          x[51] = pred.oppCombatThreat;
        }
      }

      // F52: High opponent recon threat -> stack fog, split, or decoy!
      if (pred.oppReconThreat > 0.15) {
        if (c.kind === "hide" || c.kind === "split" || (isMove && (c.moveTag.includes("厚霧") || c.moveTag.includes("佯動")))) {
          x[52] = pred.oppReconThreat;
        }
      }

      // F53: Counter-prediction flank — deliberately move away from opponent's predicted kill/block hotspot!
      if (isMove && (c.moveTag.includes("繞翼") || c.moveTag.includes("脫離") || c.moveTag.includes("自由"))) {
        x[53] = clamp(pred.oppCombatThreat + pred.oppReconThreat + 0.35 * pred.oppGoalThreat, 0, 1);
      }

      // F54: Exposure danger alert — exposing own real unit when opponent strongly favors combat/strike!
      if (c.features[27] > 0.5) {
        x[54] = clamp(pred.oppCombatThreat + 0.5 * (hotProx > 0 ? 1 : 0), 0, 1);
      }

      // F55: Second-order bluff — sending pure blank decoy(s) to bait opponent's hotspot / enemy stack!
      if (isMove && c.features[36] > 0.5) {
        x[55] = clamp(0.5 + 0.5 * (pred.oppGoalThreat + pred.oppReconThreat), 0, 1);
      }

      return { ...c, features: x };
    });

    return { candidates: upgraded, prediction: pred };
  }

  /**
   * 覆寫奪權與爭權步進：注入 3 項心智預判特徵（14 ➔ 17 維）！
   */
  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;

    const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
    const pub = eng.getPublicSnapshot(side);
    const pred = this.predictOpponentFromPublic(eng, pub, side);
    const brain = this.brains[side];
    const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const evUnit = living.find((u) => u.evasive > 0) || null;
    const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
    const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
    const failN = clamp(pub.failureCount / 5, 0, 1);
    const evN = clamp(living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);
    const leadN = clamp((myVP - oppVP) / 10);
    const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;

    if (p.kind === "VforI") {
      const justSplit = String(p.reason || "").includes("拆分");
      const oppExp = oppLiving.some((u) => u.revealed);
      const myExp = living.some((u) => u.revealed);
      const mkV = (spendEv) => {
        const x = new Float64Array(TOM_INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[7] = myExp ? 1 : 0;
          x[9] = oppExp ? 1 : 0;
          x[13] = -leadN;
          x[14] = pred.oppGoalThreat;
          x[15] = pred.oppCombatThreat;
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = leadN;
          x[16] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
        }
        return x;
      };
      const cands = [{ features: mkV(false), exec: () => eng.resolveVforI({ spendEvasive: false }) }];
      if (evUnit) cands.push({ features: mkV(true), exec: () => eng.resolveVforI({ spendEvasive: true }) });
      const picked = brain.initHead.select(cands, eng.rng, temp, record);
      picked.candidate.exec();
      return { ok: true, action: "vfori" };
    }

    const isBreakoutStop = Boolean(p.extra && p.extra.breakoutUnitId);
    const myExp = living.filter((u) => u.revealed);
    const oppExp = oppLiving.filter((u) => u.revealed);
    const dangerSameHex = myExp.some((u) => oppExp.some((e) => e.hex === u.hex));
    const nearMyWipe = ["red", "black", "blue", "white"].some((col) => {
      const us = living.filter((u) => u.color === col);
      return us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed);
    });

    const mkS = (attemptRoll, spendEv, useSkill) => {
      const x = new Float64Array(TOM_INIT_FEATURE_NAMES.length);
      if (attemptRoll) {
        x[0] = 1;
        if (spendEv) x[2] = 1;
        if (useSkill) x[3] = 1;
        x[5] = failN;
        x[6] = isBreakoutStop ? 1 : 0;
        x[7] = dangerSameHex ? 1 : 0;
        x[8] = nearMyWipe ? 1 : 0;
        x[9] = oppExp.length > 0 ? 1 : 0;
        if (spendEv) {
          x[10] = evN;
          x[11] = inFog;
        }
        x[13] = -leadN;
        x[14] = pred.oppGoalThreat;
        x[15] = pred.oppCombatThreat;
      } else {
        x[1] = 1;
        x[13] = leadN;
        x[16] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
      }
      return x;
    };

    const cands = [
      { features: mkS(true, false, false), exec: () => eng.resolveSI(true, null, { spendEvasive: false }) },
      {
        features: mkS(false, false, false),
        exec: () => {
          const evTgt = living.length > 0 ? living[Math.floor(eng.rng() * living.length)].id : null;
          eng.resolveSI(false, evTgt);
        },
      },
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
    const picked = brain.initHead.select(cands, eng.rng, temp, record);
    picked.candidate.exec();
    return { ok: true, action: "si" };
  }

  /**
   * 執行單步換邊預判決策，同時回傳「本步對手的預判檢驗結果」（僅用於實驗外部客觀量測預判準確率，絕不回饋給電腦作弊！）
   */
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
    const { candidates, prediction } = this.enumerateToMMainCandidates(eng, pub, side, eng.rng);
    const picked = this.brains[side].mainHead.select(candidates, eng.rng, temp, record);
    const chosen = picked.candidate;

    // External observer check (pure telemetry ONLY, never visible to agent!):
    // Did oppSide's PREVIOUS prediction accurately forecast THIS action by `side`?
    let predEval = null;
    const prevOppPred = this.lastPredictionByObserver[oppSide];
    if (prevOppPred) {
      const actualMacro = mapActionToMacro(chosen.kind, chosen.moveTag || "");
      predEval = {
        predictorSide: oppSide,
        predictedMacro: prevOppPred.topMacroIdx,
        actualMacro,
        hitTop1: actualMacro === prevOppPred.topMacroIdx,
        hitTop3: prevOppPred.top3Macros.includes(actualMacro),
      };
      this.lastPredictionByObserver[oppSide] = null;
    }
    // Store THIS side's forecast of opponent's next action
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
      eng.handoverInitiative("白箱預判執行回退移交主動權");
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
      prediction,
      predEval,
    };
  }
}
