// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二版極簡規則專用・零人工評分白箱神經網路雙腦核心 (whitebox_v2_agent.mjs)
 *
 * 專為「第二版極簡大減法規則」打造之 56 維主戰略感測器 ＋ 16 維奪爭權感測器：
 *  1. 嚴格全零白紙起步：所有直連權重 wLin、輸出權重 v 與偏置 b 全為 0.0000（零人工分數偏見）。
 *  2. 嚴格零作弊隔離：全部狀態僅讀取 eng.getPublicSnapshot(side) 與公開規則目標，絕不偷看敵方問號底牌。
 *  3. 完整感知第二版新規則物理事實：
 *     - 五大劇本勝利原型識別（純戰鬥積分／指定縱隊抵達／重兵集結據點／全面破霧／癱瘓機場）
 *     - 雙統帥（毛澤東／蔣中正）地圖斬首獵殺與統帥護駕避險
 *     - 一骰兩用將領斬殺機會（敵縱隊表殘兵帶指揮將領 ＋2 分）與城市機場守軍零分純壓制識別
 *     - 純目標／破霧劇本採 100% 純粹勝負回饋（＋1／－1），積分劇本輔以戰損分差進度
 */
import {
  WhiteBoxPolicyHead,
  WhiteBoxDualController,
  BLANK_FEATURE_NAMES,
  BATTLE_FEATURE_NAMES,
} from "./whitebox_neural_agent.mjs";

export const V2_MAIN_FEATURE_NAMES = [
  // 0..22: 23 種客觀合法行動家族
  "行動：隱匿佈霧（蓋回問號補霧）",
  "行動：主動翻開真身（明牌留駐）",
  "行動：主動收回空白（示牌歸隊）",
  "行動：行軍—朝己方劇本目標格推進",
  "行動：行軍—朝敵方劇本目標格攔截",
  "行動：行軍—朝敵軍逼近貼身",
  "行動：行軍—向友軍靠攏疊厚霧",
  "行動：行軍—抽兵分頭佯動或繞翼脫離",
  "行動：行軍—朝國軍機場推進或回防",
  "行動：行軍—自由機動探索",
  "行動：表一實兵或情報偵查",
  "行動：表二空軍高空偵照",
  "行動：表三游擊或保安團滲透",
  "行動：佈設偵察兵",
  "行動：空軍空襲轟炸",
  "行動：黑游擊隊伏擊",
  "行動：圍殲交戰（含機場守軍攻堅）",
  "行動：亮牌宣告（抵達、集結、控城目標）",
  "行動：整編—拆分輕騎（擴增問號與高速）",
  "行動：整編—合併調撥兵力",
  "行動：整編—工程（扎西、奪船、斷橋、搶修、浮橋、碉堡、擴紅、增援、火燒輜重）",
  "行動：發動將領特技",
  "行動：主動讓出主動權",

  // 23..39: 17 項純客觀動作物理屬性
  "物理：行動結尾保留主動權（免骰連打）",
  "物理：行動結尾直接移交主動權",
  "物理：行動結尾觸發對手奪權",
  "物理：行動結尾觸發雙方爭權",
  "物理：本行動須主動暴露己方真身",
  "偵查物理：目標格敵問號稀疏度（孤影偏正、厚霧偏負）",
  "偵查物理：單格偵查總修正值（正規化）",
  "偵查物理：目標敵問號已掛情報標記",
  "偵查物理：若翻中敵真身將立即觸發全色清場或破霧勝利",
  "防禦物理：本動可解除己方瀕臨全色清場或破霧敗北危機",
  "行軍物理：所宣告編隊之三檔移動力高低",
  "行軍物理：本動啟動該色問號比例（全批或拆堆）",
  "行軍物理：行軍後距離目標縮短幅度",
  "行軍物理：純以空白疑兵單飛（正）或攜帶真身同行（負）",
  "行軍物理：落腳進入山霧掩護（正）或踏入敵機場半徑（負）",
  "交戰物理：攻防雙方木塊兵力優勢差",
  "斬將物理：目標為敵縱隊表殘兵帶指揮將領（擊滅有機率斬將＋2分）",

  // 40..47: 8 項第二版極簡新規專屬物理感測器
  "統帥獵殺：本動直接圍殲、空襲或逼近敵方暴露最高統帥（毛澤東／蔣中正）",
  "統帥護駕：本動保護己方最高統帥（蓋霧隱蔽、脫離敵格或拉開安全距離）",
  "劇本目標直進：本動推進指定抵達縱隊、重兵集結格或直接亮牌達標",
  "機場純壓制：本動強攻或癱瘓機場守軍（守軍不計分，純癱瘓空軍或機場劇本勝）",
  "劇本環境：本劇本啟用戰損積分勝負條件（木塊＋1、斬將＋2）",
  "劇本環境：本劇本含全面破霧勝負條件（己方需破霧正、己方防破霧負）",
  "劇本環境：本劇本含指定抵達或重兵集結條件（己方進攻正、攔截防守負）",
  "劇本環境：本劇本場上存在毛澤東或蔣中正最高統帥覆滅即勝條款",

  // 48..55: 8 項全域公開盤面情境特徵（供概念隱藏層學習非線性條件組合）
  "局勢：積分劇本下戰損積分進度差（非積分劇本恆為零）",
  "局勢：目前主動權失敗計數",
  "局勢：己方已暴露縱隊比例",
  "局勢：敵方已暴露縱隊比例",
  "局勢：己方本隊空白儲備待補比例",
  "局勢：本局已進行動數進度",
  "局勢：己方總兵力木塊佔比",
  "局勢：己方最高統帥目前正處於明牌暴露危險狀態",
];

export const V2_INIT_FEATURE_NAMES = [
  "抉擇：奪權發動擲骰搶權",
  "抉擇：奪權放棄改領迴避標記",
  "抉擇：搶權時額外消耗迴避標記加值",
  "抉擇：奪權時啟用將領特技（林彪／朱德／吳奇偉）",
  "抉擇：爭權時不耗迴避純擲對決",
  "情境交互：高失敗計數時發動奪權",
  "情境交互：敵方逼近劇本目標格或接近積分達標時奪權",
  "情境交互：己方真身與敵同格危機時奪權",
  "情境交互：己方瀕臨全色清場（或破霧敗北）時奪權",
  "情境交互：敵方暴露真身（或暴露統帥）可反殺時奪權",
  "情境交互：手握多枚迴避時耗迴避搶權",
  "情境交互：迴避隊位於山霧（加值翻倍）時耗迴避",
  "情境交互：對手剛分兵暴露時耗迴避爭權",
  "情境交互：積分劇本領先時改領迴避求穩（落後拚搶）",
  "情境交互：己方最高統帥（毛澤東／蔣中正）暴露遇險時奪權",
  "情境交互：敵方最高統帥暴露可斬首時奪權",
];

function clamp(v, lo = -1, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function isSupremeCommanderUnit(u) {
  if (!u || !u.leaders) return false;
  return u.leaders.includes("毛澤東") || u.leaders.includes("蔣中正") || u.leaders.includes("蔣介石");
}

function parseVictoryInfo(v, side) {
  const oppSide = side === "red" ? "kmt" : "red";
  const myRules = (v && v[side]) || [];
  const oppRules = (v && v[oppSide]) || [];
  const flatten = (arr) => {
    const out = [];
    for (const r of arr || []) {
      if (r.type === "allOf") out.push(...flatten(r.clauses));
      else out.push(r);
    }
    return out;
  };
  const myFlat = flatten(myRules);
  const oppFlat = flatten(oppRules);

  const myReach = myFlat.filter((r) => r.type === "unitReach");
  const myStage = myFlat.filter((r) => r.type === "hexCubes");
  const myControl = myFlat.filter((r) => r.type === "multiHexControl");
  const myAir = myFlat.filter((r) => r.type === "paralyzeAirbases");
  const myFullRev = myFlat.filter((r) => r.type === "fullReveal");
  const myScore = myFlat.find((r) => r.type === "scoreTarget") || null;

  const oppFullRev = oppFlat.filter((r) => r.type === "fullReveal");
  const oppScore = oppFlat.find((r) => r.type === "scoreTarget") || null;
  const oppMapGoal = oppFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));

  return {
    hasScore: Boolean(v && v.hasScore),
    myScoreTarget: myScore ? myScore.target : null,
    oppScoreTarget: oppScore ? oppScore.target : null,
    myReach,
    myStage,
    myControl,
    myAir,
    myAirHexSet: new Set(myAir.flatMap((r) => r.hexes || [])),
    myFullRevColors: new Set(myFullRev.flatMap((r) => r.targetColors || [])),
    oppFullRevColors: new Set(oppFullRev.flatMap((r) => r.targetColors || [])),
    myHasMapGoal: myReach.length > 0 || myStage.length > 0 || myControl.length > 0 || myAir.length > 0,
    oppHasMapGoal: oppMapGoal,
  };
}

export class WhiteBoxV2Brain {
  constructor(side, seedBase = 1000) {
    this.side = side;
    this.gamesLearned = 0;
    this.mainHead = new WhiteBoxPolicyHead(`${side}_二代新規主戰略`, V2_MAIN_FEATURE_NAMES, 28, seedBase + 11);
    this.initHead = new WhiteBoxPolicyHead(`${side}_二代新規奪爭權`, V2_INIT_FEATURE_NAMES, 10, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_二代新規空白歸隊`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_二代新規山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
  }

  onNewScenario() {
    this.mainHead.baseline = 0;
    this.initHead.baseline = 0;
    this.blankHead.baseline = 0;
    this.battleHead.baseline = 0;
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
    const m = this.mainHead.updateFromEpisode(reward, { lr, gamma, entBeta, l2 });
    const i = this.initHead.updateFromEpisode(reward, { lr: lr * 0.9, gamma, entBeta, l2 });
    const bl = this.blankHead.updateFromEpisode(reward, { lr: lr * 0.85, gamma, entBeta, l2 });
    const ba = this.battleHead.updateFromEpisode(reward, { lr: lr * 0.9, gamma, entBeta, l2 });
    return { main: m, init: i, blank: bl, battle: ba };
  }

  serialize() {
    return {
      side: this.side,
      version: "v2.0_minimalist",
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
      main: this.mainHead.inspectWhiteBox(16, 6),
      init: this.initHead.inspectWhiteBox(8, 3),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }
}

export class WhiteBoxV2DualController extends WhiteBoxDualController {
  constructor(seed = 202642) {
    super(seed);
    this.brains = {
      red: new WhiteBoxV2Brain("red", seed + 101),
      kmt: new WhiteBoxV2Brain("kmt", seed + 202),
    };
  }

  getGlobalContext(pub, side) {
    const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const myRev = myLiving.filter((u) => u.revealed).length;
    const oppRev = oppLiving.filter((u) => u.revealed).length;

    let myRes = 0;
    let myResCap = 0;
    let myCubes = 0;
    let oppCubes = 0;
    for (const u of myLiving) {
      myRes += u.blankReserve || 0;
      myResCap += u.blankCap || 0;
      myCubes += u.cubes;
    }
    for (const u of oppLiving) oppCubes += u.cubes;

    const oppNearWipeColors = new Set();
    for (const col of ["red", "black", "blue", "white"]) {
      const us = oppLiving.filter((u) => u.color === col);
      if (us.length > 0 && us.filter((u) => !u.revealed).length === 1) oppNearWipeColors.add(col);
    }
    const myNearWipeColors = new Set();
    for (const col of ["red", "black", "blue", "white"]) {
      const us = myLiving.filter((u) => u.color === col);
      if (us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed)) {
        myNearWipeColors.add(col);
      }
    }

    const vInfo = parseVictoryInfo(pub.victory, side);
    const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
    const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;

    const myCommander = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;
    const oppCommander = oppLiving.find((u) => isSupremeCommanderUnit(u)) || null;
    const hasCommanderRule = Boolean(myCommander || oppCommander);

    const scoreLeadNorm = vInfo.hasScore ? clamp((myVP - oppVP) / 8.0) : 0;
    const fullRevEnv = vInfo.myFullRevColors.size > 0 && vInfo.oppFullRevColors.size > 0 ? 0.5 : vInfo.myFullRevColors.size > 0 ? 1.0 : vInfo.oppFullRevColors.size > 0 ? -1.0 : 0.0;
    const mapGoalEnv = vInfo.myHasMapGoal && !vInfo.oppHasMapGoal ? 1.0 : !vInfo.myHasMapGoal && vInfo.oppHasMapGoal ? -1.0 : vInfo.myHasMapGoal ? 0.5 : 0.0;

    return {
      myLiving,
      oppLiving,
      oppNearWipeColors,
      myNearWipeColors,
      vInfo,
      myCommander,
      oppCommander,
      f44: vInfo.hasScore ? 1.0 : 0.0,
      f45: fullRevEnv,
      f46: mapGoalEnv,
      f47: hasCommanderRule ? 1.0 : 0.0,
      f48: scoreLeadNorm,
      f49: clamp(pub.failureCount / 5, 0, 1),
      f50: myLiving.length > 0 ? myRev / myLiving.length : 0,
      f51: oppLiving.length > 0 ? oppRev / oppLiving.length : 0,
      f52: myResCap > 0 ? myRes / myResCap : 0,
      f53: clamp(pub.actionCount / 120, 0, 1),
      f54: myCubes + oppCubes > 0 ? clamp((myCubes - oppCubes) / (myCubes + oppCubes)) : 0,
      f55: myCommander && myCommander.revealed ? 1.0 : 0.0,
    };
  }

  makeMainFeat(ctx, actionIdx, props = {}) {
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

    // 40..47: Second-edition pure minimalist physical sensors
    if (props.huntCommander) x[40] = 1.0;
    if (props.guardCommander) x[41] = 1.0;
    if (props.goalProgress) x[42] = clamp(props.goalProgress, 0, 1);
    if (props.airbasePureSuppress) x[43] = 1.0;
    x[44] = ctx.f44;
    x[45] = ctx.f45;
    x[46] = ctx.f46;
    x[47] = ctx.f47;

    // 48..55: Global public context
    x[48] = ctx.f48;
    x[49] = ctx.f49;
    x[50] = ctx.f50;
    x[51] = ctx.f51;
    x[52] = ctx.f52;
    x[53] = ctx.f53;
    x[54] = ctx.f54;
    x[55] = ctx.f55;
    return x;
  }

  /**
   * 枚舉第二版極簡新規下全部合法候選行動（嚴格零作弊、全零初值！）
   */
  enumerateMainCandidates(eng, pub, side, rng) {
    const DATA = globalThis.INTEL_GAME_DATA;
    const HEXES = DATA.hexes;
    const FERRIES = DATA.ferries || {};
    const helpers = globalThis.INTEL_HELPERS;
    const ctx = this.getGlobalContext(pub, side);
    const { myLiving, oppLiving, vInfo, myCommander, oppCommander } = ctx;
    const candidates = [];
    const allowKeepAction = this.turnGuard.keepStreak < 6;
    const oppRevealed = oppLiving.filter((u) => u.revealed && u.hex);
    const oppCommanderRevealedHex = oppCommander && oppCommander.revealed && oppCommander.hex ? oppCommander.hex : null;

    // 1. 【1. 隱匿佈霧】（翻回暴露真身，或從本隊儲備補霧至已隱蔽真身格）
    if (allowKeepAction) {
      for (const u of myLiving) {
        if (!eng.canHideOrReplenish(u.id)) continue;
        if (u.revealed && this.turnGuard.toggledUnitIds.has(`H:${u.id}`)) continue;
        const prevents = u.revealed && (ctx.myNearWipeColors.has(u.color) || vInfo.oppFullRevColors.has(u.color));
        const isCmd = isSupremeCommanderUnit(u);
        candidates.push({
          kind: "hide",
          keepsInit: true,
          onExecTag: u.revealed ? `F:${u.id}` : null,
          label: u.revealed ? `隱匿佈霧:${u.name}` : `本隊補霧:${u.name}`,
          features: this.makeMainFeat(ctx, 0, {
            keep: true,
            preventsWipe: prevents,
            guardCommander: isCmd,
            terrainSafety: HEXES[u.hex] && HEXES[u.hex].fog ? 0.5 : 0,
          }),
          exec: () => eng.actionHideAndFog(u.id),
        });
      }
    }

    // 2. 【9. 主動翻牌】
    if (allowKeepAction) {
      const flipOpts = eng.getLegalFlipOwnCounterOptions(side);
      const realFlips = flipOpts.filter((o) => o.isReal);
      for (const opt of realFlips) {
        const u = opt.realUnit;
        if (!u || this.turnGuard.toggledUnitIds.has(`F:${u.id}`)) continue;
        const sameHexEnemy = oppRevealed.some((e) => e.hex === opt.counter.hex);
        const isTargetHex = eng.getScenarioTargetHexes(side).includes(opt.counter.hex);
        candidates.push({
          kind: "flip_real",
          keepsInit: true,
          onExecTag: `H:${u.id}`,
          label: `主動翻真身:${u.name}`,
          features: this.makeMainFeat(ctx, 1, {
            keep: true,
            revealsSelf: true,
            goalProgress: isTargetHex ? 0.8 : 0,
            huntCommander: Boolean(oppCommanderRevealedHex && oppCommanderRevealedHex === opt.counter.hex),
            cubeAdvNorm: sameHexEnemy ? 0.4 : 0,
          }),
          exec: () => eng.actionFlipOwnCounter(opt.counter.id, null),
        });
      }
      const blankFlips = flipOpts.filter((o) => !o.isReal && o.receivers && o.receivers.length > 0);
      if (blankFlips.length > 0) {
        const seenColor = new Set();
        const shuffled = [...blankFlips].sort(() => rng() - 0.5);
        for (const opt of shuffled) {
          if (seenColor.has(opt.counter.color)) continue;
          seenColor.add(opt.counter.color);
          const recv =
            opt.receivers.find((u) => isSupremeCommanderUnit(u) && u.revealed) ||
            opt.receivers.find((u) => u.revealed) ||
            opt.receivers[0];
          if (!recv) continue;
          candidates.push({
            kind: "recall_blank",
            keepsInit: true,
            label: `示牌收空白->${recv.name}`,
            features: this.makeMainFeat(ctx, 2, {
              keep: true,
              preventsWipe: recv.revealed && ctx.myNearWipeColors.has(recv.color),
              guardCommander: isSupremeCommanderUnit(recv),
            }),
            exec: () => eng.actionFlipOwnCounter(opt.counter.id, recv.id),
          });
        }
      }
    }

    // 3. 【4. 表一實兵／情報偵查】、【6-1. 表二空軍偵照】、【7-3. 表三滲透偵查】
    const addReconCandidates = (targets, tableKind, featIdx) => {
      const seenHexColor = new Set();
      for (const tc of targets) {
        const key = `${tc.hex}|${tc.color}|${tc.intel ? 1 : 0}`;
        if (seenHexColor.has(key)) continue;
        seenHexColor.add(key);
        const mod = eng.computeReconModifiers(side, tc, tableKind);
        const triggersWipe = ctx.oppNearWipeColors.has(tc.color) || vInfo.myFullRevColors.has(tc.color);
        candidates.push({
          kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
          reconMod: mod.totalMod,
          label: `${tableKind}偵查@${tc.hex}`,
          features: this.makeMainFeat(ctx, featIdx, {
            si: mod.totalMod < 2,
            vfori: mod.totalMod >= 2,
            enemySparsity: (4 - mod.enemyHiddenInHex) / 3,
            reconModNorm: mod.totalMod / 6,
            targetIntel: tc.intel,
            triggersWipe,
            goalProgress: vInfo.myFullRevColors.has(tc.color) ? 0.9 : 0,
          }),
          exec: () => eng.executeRecon(tc.id, tableKind),
        });
      }
    };
    addReconCandidates(eng.getLegalGroundReconTargets(side), "ground", 10);
    if (side === "kmt") addReconCandidates(eng.getLegalAirReconTargets(), "air", 11);
    addReconCandidates(eng.getLegalInfiltrateTargets(side), "infiltrate", 12);

    // 4. 【7-1. 佈設／移防偵察兵】
    const scoutHexes = eng.getLegalScoutDeployHexes(side);
    if (scoutHexes.length > 0) {
      const existingScouts = pub.scouts[side] || [];
      const atCap = existingScouts.length >= pub.scoutCap;
      const fromHex = atCap ? existingScouts[0].hex : null;
      const enemyHexSet = new Set(pub.enemyCountersPublic.map((c) => c.hex));
      const enemyOnScout = scoutHexes.filter((h) => enemyHexSet.has(h));
      const emptyScout = scoutHexes.filter((h) => !enemyHexSet.has(h));

      for (const sh of enemyOnScout.slice(0, 3)) {
        candidates.push({
          kind: "scout",
          label: `偵察兵貼敵@${sh}`,
          features: this.makeMainFeat(ctx, 13, { si: true, targetIntel: true, reconModNorm: 0.5 }),
          exec: () => eng.actionDeployScout(sh, fromHex),
        });
      }
      if (allowKeepAction && !this.turnGuard.scoutRelocatedThisStreak && emptyScout.length > 0) {
        const sh = emptyScout[Math.floor(rng() * emptyScout.length)];
        candidates.push({
          kind: "scout",
          keepsInit: true,
          isScoutReloc: true,
          label: `偵察兵空地伏哨@${sh}`,
          features: this.makeMainFeat(ctx, 13, { keep: true, terrainSafety: HEXES[sh] && HEXES[sh].hw ? 0.5 : 0 }),
          exec: () => eng.actionDeployScout(sh, fromHex),
        });
      }
    }

    // 5. 【6-2. 空軍空襲轟炸】
    if (side === "kmt") {
      for (const tgt of eng.getLegalAirStrikeTargets()) {
        const isCmd = isSupremeCommanderUnit(tgt);
        const hasLeader = tgt.leaders && tgt.leaders.length > 0;
        candidates.push({
          kind: "air_strike",
          label: `空襲:${tgt.name}`,
          features: this.makeMainFeat(ctx, 14, {
            si: true,
            cubeAdvNorm: (tgt.cubes - 3) / 6,
            leaderKillChance: hasLeader && tgt.cubes <= 2,
            huntCommander: isCmd,
            goalProgress: vInfo.hasScore ? 0.6 : isCmd ? 1.0 : 0.2,
          }),
          exec: () => eng.actionAirStrike(tgt.id),
        });
      }
    }

    // 6. 【7-2. 黑游擊隊隱密伏擊】
    if (side === "red") {
      for (const amb of eng.getLegalGuerrillaAmbushTargets(side)) {
        const tgtU = amb.targetKind === "unit" ? oppLiving.find((u) => u.id === amb.targetId) : null;
        const isCmd = Boolean(tgtU && isSupremeCommanderUnit(tgtU));
        const hasLeader = Boolean(tgtU && tgtU.leaders && tgtU.leaders.length > 0);
        candidates.push({
          kind: "guerrilla_ambush",
          label: `黑游擊伏擊@${amb.hex}`,
          features: this.makeMainFeat(ctx, 15, {
            vfori: true,
            targetIntel: amb.targetKind === "counter",
            terrainSafety: HEXES[amb.hex] && HEXES[amb.hex].lv >= 4 ? 0.8 : 0,
            leaderKillChance: Boolean(tgtU && hasLeader && tgtU.cubes <= 2),
            huntCommander: isCmd,
          }),
          exec: () => eng.actionGuerrillaAmbush(amb.guerrillaId, amb.targetKind, amb.targetId),
        });
      }
    }

    // 7. 【5. 圍殲交戰（含機場守軍攻堅）】
    for (const pair of eng.getLegalEngagePairs(side)) {
      const att = pair.attacker;
      const def = pair.defender;
      if (!att || !def) continue;
      const isGarr = Boolean(pair.isAirbaseAssault || def.isGarrison);
      const isCmd = !isGarr && isSupremeCommanderUnit(def);
      const hasLeader = !isGarr && def.leaders && def.leaders.length > 0;
      const isNeededAir = isGarr && vInfo.myAirHexSet.has(pair.hexId);
      candidates.push({
        kind: "engage",
        label: `圍殲:${att.name}對${def.name}`,
        features: this.makeMainFeat(ctx, 16, {
          vfori: true,
          revealsSelf: !att.revealed,
          cubeAdvNorm: (att.cubes - def.cubes) / 8,
          leaderKillChance: Boolean(hasLeader && def.cubes <= 3),
          huntCommander: isCmd,
          airbasePureSuppress: isGarr,
          goalProgress: isNeededAir ? 1.0 : isCmd ? 1.0 : !isGarr && vInfo.hasScore ? 0.7 : 0,
        }),
        exec: () => eng.actionEngage(att.id, def.id),
      });
    }

    // 8. 【8. 亮牌宣告（劇本專屬抵達／集結／控城目標）】
    for (const obj of eng.getLegalObjectiveActions(side)) {
      const u = myLiving.find((x) => x.id === obj.unitId);
      candidates.push({
        kind: "objective",
        label: obj.label,
        features: this.makeMainFeat(ctx, 17, {
          si: true,
          revealsSelf: Boolean(u && !u.revealed),
          goalProgress: 1.0,
        }),
        exec: () => eng.actionDeclareObjective(obj.unitId, obj.type),
      });
    }

    // 9. 【3. 整編拆分／合併與工程】
    for (const u of myLiving) {
      if (eng.canSplitUnit(u.id).ok && u.cubes >= 3) {
        const half = Math.floor(u.cubes / 2);
        const splitOpts = [1];
        if (half > 1 && half !== 1) splitOpts.push(half);
        for (const take of splitOpts) {
          candidates.push({
            kind: "split",
            label: `拆分:${u.name}拆${take}塊`,
            features: this.makeMainFeat(ctx, 18, {
              vfori: true,
              revealsSelf: !u.revealed,
              declaredMpNorm: take <= 5 ? 0.8 : 0.2,
              moveRatio: take / u.cubes,
            }),
            exec: () => eng.actionSplitUnit(u.id, take),
          });
        }
      }
    }
    const seenMerge = new Set();
    for (const a of myLiving) {
      for (const b of myLiving) {
        if (a.id === b.id || a.color !== b.color || a.hex !== b.hex || a.isSecurityCorps !== b.isSecurityCorps) continue;
        const k = `${a.id}->${b.id}`;
        if (seenMerge.has(k)) continue;
        const maxC = eng.getMaxCubes(b);
        if (a.cubes + b.cubes > maxC) continue;
        seenMerge.add(k);
        candidates.push({
          kind: "merge",
          label: `合併:${a.name}->${b.name}`,
          features: this.makeMainFeat(ctx, 19, {
            vfori: true,
            revealsSelf: !a.revealed || !b.revealed,
            cubeAdvNorm: (a.cubes + b.cubes - 6) / 8,
          }),
          exec: () => eng.actionMergeUnits(a.id, b.id, a.cubes),
        });
      }
    }

    // 工程類（扎西、奪船、斷橋、搶修、浮橋、碉堡、擴紅、增援、火燒輜重、焚船）
    for (const u of myLiving) {
      if (side === "red" && !pub.zhaxiDone && u.hex === "1206") {
        candidates.push({
          kind: "zhaxi",
          label: `扎西整編:${u.name}`,
          features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, goalProgress: 1.0 }),
          exec: () => eng.actionSpecialReorg(u.id, "zhaxi"),
        });
      }
      const h = HEXES[u.hex];
      if (side === "red" && h) {
        for (const nb of h.nb || []) {
          const ek = helpers.edgeKey(u.hex, nb);
          if (FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
            candidates.push({
              kind: "boats",
              label: `奪船:${u.name}@${ek}`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, goalProgress: 0.7 }),
              exec: () => eng.actionSpecialReorg(u.id, "boats", ek),
            });
            break;
          }
        }
      }
      for (const bInfo of eng.getAdjacentIntactBridges(u.hex)) {
        if (eng.canDestroyBridge(u.id, bInfo.ek).ok) {
          candidates.push({
            kind: "destroy_bridge",
            label: `破壞橋渡:${u.name}@${bInfo.ek}`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
            exec: () => eng.actionDestroyBridge(u.id, bInfo.ek),
          });
          break;
        }
      }
      for (const bInfo of eng.getAdjacentBrokenBridges(u.hex)) {
        if (eng.canRepairBridge(u.id, bInfo.ek).ok) {
          candidates.push({
            kind: "repair_bridge",
            label: `搶修斷橋:${u.name}@${bInfo.ek}`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
            exec: () => eng.actionRepairBridge(u.id, bInfo.ek),
          });
          break;
        }
      }
      if (side === "red" && pub.markers.pontoonBridges.size < 3 && h) {
        for (const nb of h.nb || []) {
          const ek = helpers.edgeKey(u.hex, nb);
          if (DATA.unbridgedRivers && DATA.unbridgedRivers[ek] && !pub.markers.pontoonBridges.has(ek)) {
            candidates.push({
              kind: "pontoon",
              label: `架臨時浮橋:${u.name}@${ek}`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
              exec: () => eng.actionBuildPontoon(u.id, ek),
            });
            break;
          }
        }
      }
      if (side === "kmt" && eng.canBuildPillbox(u.id).ok) {
        candidates.push({
          kind: "pillbox",
          label: `築碉:${u.name}@${u.hex}`,
          features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
          exec: () => eng.actionBuildPillbox(u.id),
        });
      }
      if (eng.canRecruitAtTown(u.id).ok) {
        candidates.push({
          kind: "town_recruit",
          label: `城鎮擴紅整補:${u.name}`,
          features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, cubeAdvNorm: 0.3 }),
          exec: () => eng.actionTownRecruit(u.id),
        });
      }
    }
    for (const r of pub.reinforcements || []) {
      if (r.side === side && (myLiving.length < 8 || (r.name && r.name.includes("三人團")))) {
        candidates.push({
          kind: "reinforcement",
          label: `調用增援:${r.name}`,
          features: this.makeMainFeat(ctx, 20, { si: true, cubeAdvNorm: 0.5 }),
          exec: () => eng.actionDeployReinforcement(r.idx),
        });
      }
    }
    if (side === "red" && !pub.burnBaggageDone && eng.state.scenario.structured.canBurnBaggage && !pub.zhaxiDone) {
      candidates.push({
        kind: "burn_baggage",
        label: "火燒輜重輕裝",
        features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: true, goalProgress: 0.5 }),
        exec: () => eng.actionBurnBaggageSc09(),
      });
    }
    if (side === "kmt" && allowKeepAction) {
      for (const u of myLiving) {
        const h = HEXES[u.hex];
        if (!h) continue;
        for (const nb of h.nb || []) {
          const ek = helpers.edgeKey(u.hex, nb);
          if (FERRIES[ek] && FERRIES[ek].breakout && pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
            candidates.push({
              kind: "burn_boats",
              keepsInit: true,
              label: `焚船斷渡@${ek}`,
              features: this.makeMainFeat(ctx, 20, { keep: true, revealsSelf: !u.revealed }),
              exec: () => eng.actionKmtBurnBoatsSc11(u.id, ek),
            });
            break;
          }
        }
      }
    }

    // 10. 將領特技
    if (allowKeepAction) {
      for (const item of eng.getAvailableLeaderSkills(side)) {
        if (item.uses <= 0) continue;
        const ld = item.leader;
        const t = ld.skillType;
        if (t === "lin_biao" && eng.state.pendingInitiative) continue;
        if ((t === "lin_biao" || t === "boost_mp2" || t === "clear_intel") && !item.unit) continue;
        if (t === "all_hide") {
          const anyExp = myLiving.some((u) => u.revealed);
          const anyRes = myLiving.some((u) => !u.revealed && (u.blankReserve || 0) > 0);
          if (!anyExp && !anyRes) continue;
        }
        if ((t === "reveal_intel" || t === "xue_net") && pub.enemyCountersPublic.length === 0) continue;
        if (t === "auto_boats") {
          if (!item.unit) continue;
          const h = HEXES[item.unit.hex];
          const hasFerry =
            h &&
            (h.nb || []).some((nb) => {
              const ek = helpers.edgeKey(item.unit.hex, nb);
              return FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek);
            });
          if (!hasFerry) continue;
        }
        if (t === "free_ambush") {
          if (!item.unit) continue;
          const hasTgt =
            oppRevealed.some((e) => e.hex === item.unit.hex) ||
            pub.enemyCountersPublic.some((c) => c.hex === item.unit.hex);
          if (!hasTgt) continue;
        }
        if (t === "auto_fort" && pub.leaderBuffs && pub.leaderBuffs.fortReady && pub.leaderBuffs.fortReady[side]) continue;
        if (t === "attack_plus2" && pub.leaderBuffs && pub.leaderBuffs.attackPlus2 && pub.leaderBuffs.attackPlus2[side]) continue;
        if (t === "die_to_6" && pub.leaderBuffs && pub.leaderBuffs.dieTo6 && pub.leaderBuffs.dieTo6[side]) continue;
        if (t === "mao_scheme" && pub.leaderBuffs && pub.leaderBuffs.reconPlus2 && pub.leaderBuffs.reconPlus2[side]) continue;
        if ((t === "lin_biao" || t === "boost_mp2") && pub.leaderBuffs && pub.leaderBuffs.mpBoostUnitId) continue;

        candidates.push({
          kind: "leader_skill",
          keepsInit: t !== "free_ambush",
          leaderName: item.leaderName,
          label: `特技:${item.leaderName}【${ld.skillName}】`,
          features: this.makeMainFeat(ctx, 21, {
            keep: true,
            preventsWipe: t === "all_hide" && ctx.myNearWipeColors.size > 0,
            guardCommander: Boolean(t === "all_hide" && myCommander && myCommander.revealed),
            goalProgress: t === "auto_boats" ? 0.8 : 0,
          }),
          exec: () => eng.actionUseLeaderSkill(item.leaderName),
        });
      }
    }

    // 11. 【2. 行軍移動】（含專為第二版設計的抵達縱隊推進、集結格重兵彙聚、統帥獵殺與統帥護駕撤退！）
    this.appendV2MoveCandidates(candidates, eng, pub, side, ctx, rng);

    // 12. 主動讓權
    candidates.push({
      kind: "handover",
      label: "主動讓出主動權",
      features: this.makeMainFeat(ctx, 22, { handover: true }),
      exec: () => {
        eng.handoverInitiative("主動讓權");
        return { ok: true };
      },
    });

    return candidates;
  }

  appendV2MoveCandidates(candidates, eng, pub, side, ctx, rng) {
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
    const { myLiving, oppLiving, vInfo, myCommander, oppCommander } = ctx;
    const oppSide = side === "red" ? "kmt" : "red";

    const myObjHexes = [...new Set([...eng.getScenarioTargetHexes(side), ...(side === "red" && !pub.zhaxiDone ? ["1206"] : [])])];
    const oppObjHexes = [...new Set(eng.getScenarioTargetHexes(oppSide))];
    const airbaseHexes = (globalThis.INTEL_GAME_DATA.meta.airbases || []).filter((ab) =>
      side === "red" ? eng.isAirbaseActive(ab) : eng.isAirbaseControlledByRed(ab)
    );
    const oppCommanderHex = oppCommander && oppCommander.revealed && oppCommander.hex ? oppCommander.hex : null;
    const enemyHexes = [
      ...new Set([
        ...pub.enemyCountersPublic.map((c) => c.hex),
        ...oppLiving.filter((u) => u.revealed && u.hex).map((u) => u.hex),
      ]),
    ];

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

    // (A) 背面問號行軍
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
      const hexList = [...byHex.keys()];

      const tryPushMove = (featIdx, labelTag, subsetCounters, targetMode, targetPool, extraProps = {}) => {
        if (!subsetCounters || subsetCounters.length === 0) return;
        const grouped = new Map();
        for (const c of subsetCounters) {
          if (!grouped.has(c.hex)) grouped.set(c.hex, []);
          grouped.get(c.hex).push(c);
        }
        const plans = [];
        let distDeltaSum = 0;
        let safetySum = 0;
        let hasRealMoved = false;
        let hasBlankMoved = false;
        let movedCommander = false;
        for (const [hx, grp] of grouped.entries()) {
          let path = [];
          let targetHex = null;
          if (targetMode === "toward") {
            const nr = nearestOf(hx, targetPool);
            if (nr.hex && nr.hex !== hx) {
              targetHex = nr.hex;
              path = this.bfsShortestPath(eng, side, col, isSec, hx, targetHex, budget);
            }
          } else if (targetMode === "stack_friend") {
            const nr = nearestOf(hx, hexList.filter((oh) => oh !== hx));
            if (nr.hex) {
              targetHex = nr.hex;
              path = this.bfsShortestPath(eng, side, col, isSec, hx, targetHex, budget);
            }
          } else if (targetMode === "diverge_away") {
            const reach = this.bfsReachableHexes(eng, side, col, isSec, hx, budget);
            const nrEn = nearestOf(hx, enemyHexes);
            let bestH = null;
            let bestD = -1;
            for (const rh of reach.bestCost.keys()) {
              if (rh === hx) continue;
              const dEn = nrEn.hex ? helpers.hexDistance(rh, nrEn.hex) : 3;
              if (dEn > bestD) {
                bestD = dEn;
                bestH = rh;
              }
            }
            if (bestH) path = reach.buildPath(bestH);
          } else if (targetMode === "random") {
            const reach = this.bfsReachableHexes(eng, side, col, isSec, hx, budget);
            const choices = [...reach.bestCost.keys()].filter((rh) => rh !== hx);
            if (choices.length > 0) path = reach.buildPath(choices[Math.floor(rng() * choices.length)]);
          }
          if (path.length > 0) {
            const endH = path[path.length - 1];
            if (targetHex) distDeltaSum += helpers.hexDistance(hx, targetHex) - helpers.hexDistance(endH, targetHex);
            safetySum += evalTerrainSafety(hx, endH);
            for (const c of grp) {
              if (c.isReal) {
                hasRealMoved = true;
                if (myCommander && c.realUnitId === myCommander.id) movedCommander = true;
              } else hasBlankMoved = true;
              plans.push({ tokenId: c.id, path: [...path] });
            }
          }
        }
        if (plans.length === 0) return;
        const decoyFlag = hasBlankMoved && !hasRealMoved ? 1.0 : hasRealMoved && !hasBlankMoved ? -1.0 : 0.0;
        const nGroups = grouped.size || 1;
        candidates.push({
          kind: "move",
          moveTag: labelTag,
          movePlans: plans,
          label: `行軍(${col}/${labelTag}):${plans.length}枚`,
          features: this.makeMainFeat(ctx, featIdx, {
            handover: true,
            declaredMpNorm: (budget - 4) / 2,
            moveRatio: plans.length / colCounters.length,
            distDeltaNorm: distDeltaSum / (5 * nGroups),
            decoyPureFlag: decoyFlag,
            terrainSafety: safetySum / nGroups,
            guardCommander: Boolean(targetMode === "diverge_away" && movedCommander),
            ...extraProps,
          }),
          exec: () => eng.executeMovePlan(col, declUnit.id, plans),
        });
      };

      if (myObjHexes.length > 0) tryPushMove(3, "朝己目標推進", colCounters, "toward", myObjHexes, { goalProgress: 0.75 });
      if (oppObjHexes.length > 0) tryPushMove(4, "攔截敵目標", colCounters, "toward", oppObjHexes);
      if (oppCommanderHex) tryPushMove(5, "圍獵敵統帥", colCounters, "toward", [oppCommanderHex], { huntCommander: true });
      if (enemyHexes.length > 0) {
        tryPushMove(5, "全組逼近敵軍", colCounters, "toward", enemyHexes);
        const onlyBlanks = colCounters.filter((c) => !c.isReal);
        if (onlyBlanks.length > 0) tryPushMove(5, "空白逼近敵軍", onlyBlanks.slice(0, 2), "toward", enemyHexes);
      }
      if (hexList.length >= 2) tryPushMove(6, "靠攏疊厚霧", colCounters, "stack_friend", []);
      const onlyBlanks = colCounters.filter((c) => !c.isReal);
      if (onlyBlanks.length > 0 && (myObjHexes.length > 0 || oppObjHexes.length > 0)) {
        tryPushMove(7, "空白單飛佯動", [onlyBlanks[Math.floor(rng() * onlyBlanks.length)]], "toward", [...myObjHexes, ...oppObjHexes]);
      }
      const onlyReals = colCounters.filter((c) => c.isReal);
      if (onlyReals.length > 0 && enemyHexes.length > 0) tryPushMove(7, "真身繞翼脫離", onlyReals, "diverge_away", []);
      if (airbaseHexes.length > 0) tryPushMove(8, "朝機場推進", colCounters, "toward", airbaseHexes, { airbasePureSuppress: side === "red" });
      const randSubset = colCounters.length > 1 && rng() < 0.5 ? [colCounters[Math.floor(rng() * colCounters.length)]] : colCounters;
      tryPushMove(9, "自由機動探索", randSubset, "random", []);
    }

    // (B) 正面已翻開明牌真身單獨行軍
    for (const ru of myLiving.filter((u) => u.revealed)) {
      const budget = ru.mp;
      const isSec = Boolean(ru.isSecurityCorps);
      const isCmd = isSupremeCommanderUnit(ru);
      const tryRevMove = (featIdx, tag, mode, pool, extraProps = {}) => {
        let path = [];
        let tgt = null;
        if (mode === "toward") {
          const nr = nearestOf(ru.hex, pool);
          if (nr.hex && nr.hex !== ru.hex) {
            tgt = nr.hex;
            path = this.bfsShortestPath(eng, side, ru.color, isSec, ru.hex, tgt, budget);
          }
        } else if (mode === "away") {
          const reach = this.bfsReachableHexes(eng, side, ru.color, isSec, ru.hex, budget);
          const nrEn = nearestOf(ru.hex, enemyHexes);
          let bestH = null;
          let bestD = -1;
          for (const rh of reach.bestCost.keys()) {
            if (rh === ru.hex) continue;
            const dEn = nrEn.hex ? helpers.hexDistance(rh, nrEn.hex) : 3;
            if (dEn > bestD) {
              bestD = dEn;
              bestH = rh;
            }
          }
          if (bestH) path = reach.buildPath(bestH);
        }
        if (path.length === 0) return;
        const endH = path[path.length - 1];
        const dd = tgt ? helpers.hexDistance(ru.hex, tgt) - helpers.hexDistance(endH, tgt) : 0;
        candidates.push({
          kind: "move",
          moveTag: `明牌${tag}`,
          movePlans: [{ tokenId: `U:${ru.id}`, path }],
          label: `明牌行軍(${ru.name}/${tag})`,
          features: this.makeMainFeat(ctx, featIdx, {
            handover: true,
            declaredMpNorm: (budget - 4) / 2,
            moveRatio: 1.0,
            distDeltaNorm: dd / 5,
            decoyPureFlag: -1.0,
            terrainSafety: evalTerrainSafety(ru.hex, endH),
            guardCommander: Boolean(mode === "away" && isCmd),
            ...extraProps,
          }),
          exec: () => eng.executeMovePlan(ru.color, ru.id, [{ tokenId: `U:${ru.id}`, path }]),
        });
      };
      if (myObjHexes.length > 0) tryRevMove(3, "朝己目標", "toward", myObjHexes, { goalProgress: 0.85 });
      if (oppObjHexes.length > 0) tryRevMove(4, "攔截敵目標", "toward", oppObjHexes);
      if (oppCommanderHex) tryRevMove(5, "圍獵敵統帥", "toward", [oppCommanderHex], { huntCommander: true });
      if (enemyHexes.length > 0) {
        tryRevMove(5, "逼近敵軍", "toward", enemyHexes);
        tryRevMove(7, "脫離避險", "away", []);
      }
      if (airbaseHexes.length > 0) tryRevMove(8, "朝機場", "toward", airbaseHexes, { airbasePureSuppress: side === "red" });
    }
  }

  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const buildCommonCtx = (side) => {
      const pub = eng.getPublicSnapshot(side);
      const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const vInfo = parseVictoryInfo(pub.victory, side);
      const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
      const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
      const oppSide = side === "red" ? "kmt" : "red";
      const oppTargets = eng.getScenarioTargetHexes(oppSide);
      const oppNearGoal =
        (vInfo.oppScoreTarget && oppVP >= vInfo.oppScoreTarget - 3) ||
        oppTargets.some((th) =>
          pub.enemyCountersPublic.some((c) => helpers.hexDistance(c.hex, th) <= 1) ||
          oppLiving.some((u) => u.revealed && u.hex && helpers.hexDistance(u.hex, th) <= 1)
        );
      const myCmd = living.find((u) => isSupremeCommanderUnit(u));
      const oppCmd = oppLiving.find((u) => isSupremeCommanderUnit(u));
      return {
        pub,
        living,
        oppLiving,
        vInfo,
        oppNearGoal: oppNearGoal ? 1 : 0,
        leadN: vInfo.hasScore ? clamp((myVP - oppVP) / 8.0) : 0,
        myCmdExposed: myCmd && myCmd.revealed ? 1 : 0,
        oppCmdExposed: oppCmd && oppCmd.revealed ? 1 : 0,
      };
    };

    if (p.kind === "VforI") {
      const side = p.activeSide === "red" ? "kmt" : "red";
      const ic = buildCommonCtx(side);
      const brain = this.brains[side];
      const evUnit = ic.living.find((u) => u.evasive > 0) || null;
      const justSplit = String(p.reason || "").includes("拆分");
      const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;
      const failN = clamp(ic.pub.failureCount / 5, 0, 1);
      const evN = clamp(ic.living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);

      const mkVforIFeat = (spendEv) => {
        const x = new Float64Array(V2_INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[6] = ic.oppNearGoal;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[13] = -ic.leadN;
          x[14] = ic.myCmdExposed;
          x[15] = ic.oppCmdExposed;
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = ic.leadN;
        }
        return x;
      };

      const cands = [{ label: "爭權不耗迴避", features: mkVforIFeat(false), exec: () => eng.resolveVforI({ spendEvasive: false }) }];
      if (evUnit) cands.push({ label: "爭權消耗迴避", features: mkVforIFeat(true), exec: () => eng.resolveVforI({ spendEvasive: true }) });
      brain.initHead.select(cands, eng.rng, temp, record).candidate.exec();
      return { ok: true, action: "vfori" };
    }

    const side = p.deciderSide;
    const ic = buildCommonCtx(side);
    const brain = this.brains[side];
    const evUnit = ic.living.find((u) => u.evasive > 0) || null;
    const myExp = ic.living.filter((u) => u.revealed);
    const oppExp = ic.oppLiving.filter((u) => u.revealed);
    const dangerSameHex = myExp.some((u) => oppExp.some((e) => e.hex === u.hex)) ? 1 : 0;
    const nearMyWipe = ["red", "black", "blue", "white"].some((col) => {
      const us = ic.living.filter((u) => u.color === col);
      return us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed);
    }) ? 1 : 0;
    const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;
    const failN = clamp(ic.pub.failureCount / 5, 0, 1);
    const evN = clamp(ic.living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);

    const mkSIFeat = (attempt, spendEv, useSkill) => {
      const x = new Float64Array(V2_INIT_FEATURE_NAMES.length);
      if (attempt) {
        x[0] = 1;
        if (spendEv) {
          x[2] = 1;
          x[10] = evN;
          x[11] = inFog;
        }
        if (useSkill) x[3] = 1;
        x[5] = failN;
        x[6] = ic.oppNearGoal;
        x[7] = dangerSameHex;
        x[8] = nearMyWipe;
        x[9] = oppExp.length > 0 ? 1 : 0;
        x[13] = -ic.leadN;
        x[14] = ic.myCmdExposed;
        x[15] = ic.oppCmdExposed;
      } else {
        x[1] = 1;
        x[13] = ic.leadN;
      }
      return x;
    };

    const cands = [
      {
        label: "放棄奪權領迴避",
        features: mkSIFeat(false, false, false),
        exec: () => {
          const evTgt = ic.living.length > 0 ? ic.living[Math.floor(eng.rng() * ic.living.length)].id : null;
          eng.resolveSI(false, evTgt);
        },
      },
      {
        label: "發動奪權不耗迴避",
        features: mkSIFeat(true, false, false),
        exec: () => eng.resolveSI(true, null, { spendEvasive: false }),
      },
    ];
    if (evUnit) {
      cands.push({
        label: "奪權耗迴避",
        features: mkSIFeat(true, true, false),
        exec: () => eng.resolveSI(true, null, { spendEvasive: true }),
      });
    }
    const canLin = side === "red" && eng.canUseLeaderSkill("red", "林彪");
    const canDie6 = (side === "red" && eng.canUseLeaderSkill("red", "朱德")) || (side === "kmt" && eng.canUseLeaderSkill("kmt", "吳奇偉"));
    if (canLin || canDie6) {
      cands.push({
        label: "奪權用將領特技",
        features: mkSIFeat(true, false, true),
        exec: () => eng.resolveSI(true, null, { useLinBiao: canLin, useDieTo6: !canLin && canDie6 }),
      });
    }
    brain.initHead.select(cands, eng.rng, temp, record).candidate.exec();
    return { ok: true, action: "si" };
  }

  /**
   * 第二版純淨獎懲回饋：
   *  - 非積分劇本：自然勝負為純粹 ＋1.0 ／ －1.0；若雙方消極拖滿步數截斷則對稱小罰 －0.20，杜絕利用步數上限洗和局！
   *  - 積分劇本：勝負為主（±1.0），僅輔以微幅戰損分差進度（0.20 * tanh(vpDiff / 8)）；截斷時亦施以對稱 －0.20 避戰微罰。
   */
  learnFromCompletedMatch(eng, opts = {}) {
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
      // 對稱步數截斷消極微罰（零陣營偏見）：避免落後方將「逃往地圖角落拖滿 220 動」誤判為高報酬避風港！
      const scoreTilt = hasScore ? 0.15 * Math.tanh(vpDiff / 8.0) : 0.0;
      redReward = -0.2 + scoreTilt;
      kmtReward = -0.2 - scoreTilt;
    }

    const rUp = this.brains.red.updateFromEpisode(redReward, opts);
    const kUp = this.brains.kmt.updateFromEpisode(kmtReward, opts);
    return { redReward, kmtReward, redUpdate: rUp, kmtUpdate: kUp };
  }
}
