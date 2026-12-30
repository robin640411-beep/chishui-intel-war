#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第三代「我預判了你的預判」二階遞迴心智預判 1,200 局跨代聯盟自我學習 ＋ 540 局三代錦標賽
 *
 * 訓練編排（12 劇本 × 100 局 ＝ 1,200 局，零人工分數、全零白紙起步、嚴格零作弊）：
 *  - 每關 70 局：三代紅 對 三代藍（雙邊同時以二階反反預判互搏演進）
 *  - 每關 20 局：跨代對練二代讀心腦（10 局三代紅打凍結二代藍 ＋ 10 局凍結二代紅打三代藍，專破二代斬蔣與讀心慣性！）
 *  - 每關 10 局：跨代防偏科抽考一代直覺腦（5 局三代紅打凍結一代藍 ＋ 5 局凍結一代紅打三代藍，防過度腦補吃直拳虧！）
 *
 * 練成後自動加跑「3×3 跨三代凍結錦標賽」（全部 9 組紅藍世代配對 × 60 局 ＝ 540 局，涵蓋全部 12 劇本），
 * 以完全客觀的凍結實戰勝率驗證第三代是否真正悟出擊敗二代與一代的新戰術！
 */
import fs from "fs";
import path from "path";
import { WhiteBoxV2DualController } from "./whitebox_v2_agent.mjs";
import { WhiteBoxV2ToMDualController, V2_MACRO_NAMES } from "./whitebox_v2_tom_agent.mjs";
import {
  WhiteBoxV2ToM2DualController,
  stepCrossGenControllers,
  computeV2Rewards,
} from "./whitebox_v2_tom2_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const GEN1_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_runs", "v2_ckpt_sc12_g1200.json");
const GEN2_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom_runs", "v2_tom_ckpt_sc12_g1200.json");
const OUT_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom2_runs");
fs.mkdirSync(OUT_DIR, { recursive: true });

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const gen1Snap = JSON.parse(fs.readFileSync(GEN1_CKPT, "utf8"));
const gen2Snap = JSON.parse(fs.readFileSync(GEN2_CKPT, "utf8"));

const GAMES_PER_SCENARIO = Number(process.argv[2]) || 100;
const TOURNEY_GAMES_PER_SC = Number(process.argv[3]) || 5; // 5 × 12 關 = 60 局／配對，9 組共 540 局
const MAX_STEPS_PER_GAME = 220;

const gen3Ctrl = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 202699);
const gen2Frozen = new WhiteBoxV2ToMDualController(gen1Snap, 11111);
gen2Frozen.loadAll(gen2Snap);
const gen1Frozen = new WhiteBoxV2DualController(22222);
gen1Frozen.loadAll(gen1Snap);

const t0 = Date.now();
console.log(`=== 《赤水情報戰》第三代「我預判了你的預判」12 劇本 × ${GAMES_PER_SCENARIO} 局跨代聯盟訓練啟動 ===`);

function shannonEntropy(countsMap) {
  const vals = Object.values(countsMap);
  const tot = vals.reduce((a, b) => a + b, 0);
  if (tot <= 0) return 0;
  let h = 0;
  for (const v of vals) {
    if (v > 0) {
      const p = v / tot;
      h -= p * Math.log2(p);
    }
  }
  return h;
}

function classifyEnd(st) {
  if (!st.ended) return "步數截斷";
  const r = st.endReason || "";
  if (r.includes("毛澤東")) return "毛澤東覆滅";
  if (r.includes("蔣中正")) return "蔣中正覆滅";
  if (r.includes("破霧")) return "全面破霧";
  if (r.includes("抵達")) return "指定抵達";
  if (r.includes("集結")) return "重兵集結";
  if (r.includes("控制")) return "雙城控制";
  if (r.includes("癱瘓")) return "癱瘓機場";
  if (r.includes("積分")) return "戰鬥積分";
  if (r.includes("全殲") || r.includes("圍殲") || r.includes("潰散") || r.includes("同歸於盡")) return "縱隊全殲";
  return "其他終局";
}

const grand = {
  totalGames: 0,
  selfPlayGames: 0,
  vsGen2Games: 0,
  vsGen1Games: 0,
  redWins: 0,
  kmtWins: 0,
  draws: 0,
  selfPlayWins: { red: 0, kmt: 0, draw: 0 },
  naturalEnds: 0,
  capEnds: 0,
  sumActions: 0,
  battlesTotal: 0,
  reconTotal: 0,
  reconHitReal: 0,
  reconHitBlank: 0,
  fullWipesByRed: 0,
  fullWipesByKmt: 0,
  leadersKiaTotal: 0,
  leadersKiaByName: {},
  maoFallen: 0,
  chiangFallen: 0,
  airbaseAssaults: 0,
  airbasesCaptured: 0,
  airbasesCapturedByHex: {},
  failedExecs: 0,
  siTotal: 0,
  vforiTotal: 0,
  endReasonCounts: {},
  actionCounts: {},
  tom2Stats: {
    redPredTotal: 0,
    redPredTop1: 0,
    redPredTop3: 0,
    kmtPredTotal: 0,
    kmtPredTop1: 0,
    kmtPredTop3: 0,
    q1PredTotal: 0,
    q1PredTop1: 0,
    q4PredTotal: 0,
    q4PredTop1: 0,
    linkedFeints: { red: 0, kmt: 0 },
    coldPivots: { red: 0, kmt: 0 },
    cicadaEscapes: { red: 0, kmt: 0 },
    counterPockets: { red: 0, kmt: 0 },
    tempoSwitches: { red: 0, kmt: 0 },
    actualMacroCounts: { red: new Array(V2_MACRO_NAMES.length).fill(0), kmt: new Array(V2_MACRO_NAMES.length).fill(0) },
    predMacroCounts: { red: new Array(V2_MACRO_NAMES.length).fill(0), kmt: new Array(V2_MACRO_NAMES.length).fill(0) },
  },
};

const scenarioSummaries = [];

for (let sc = 1; sc <= 12; sc++) {
  if (sc > 1) gen3Ctrl.onNewScenario();
  const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
  const vInfo = scObj.structured.victory || {};
  const scStart = Date.now();

  const scStat = {
    sc,
    code: scObj.code,
    title: scObj.title,
    victoryType: vInfo.typeLabel || "",
    initSide: scObj.structured.initialInitiative || "red",
    games: GAMES_PER_SCENARIO,
    redWins: 0,
    kmtWins: 0,
    draws: 0,
    selfPlay: { red: 0, kmt: 0, draw: 0 },
    naturalEnds: 0,
    capEnds: 0,
    sumActions: 0,
    battles: 0,
    reconTotal: 0,
    reconHitReal: 0,
    reconHitBlank: 0,
    leadersKia: 0,
    maoFallen: 0,
    chiangFallen: 0,
    airbaseAssaults: 0,
    airbasesCaptured: 0,
    endReasonCounts: {},
    actionCounts: {},
    quarters: {
      q1: { red: 0, kmt: 0, draw: 0, pTot: 0, pHit1: 0 },
      mid: { red: 0, kmt: 0, draw: 0, pTot: 0, pHit1: 0 },
      q4: { red: 0, kmt: 0, draw: 0, pTot: 0, pHit1: 0 },
    },
    predAcc: { redTot: 0, redHit1: 0, redHit3: 0, kmtTot: 0, kmtHit1: 0, kmtHit3: 0 },
    lateOpeningSeqs: {},
  };

  for (let g = 0; g < GAMES_PER_SCENARIO; g++) {
    const seed = 800000 + sc * 10000 + g * 23 + 11;
    ENG.loadScenario(sc, { mode: "hotseat", seed });

    const slot = g % 10;
    let modeTag = "g3_vs_g3";
    let redCtrl = gen3Ctrl;
    let kmtCtrl = gen3Ctrl;
    let redLearn = true;
    let kmtLearn = true;

    if (slot === 7) {
      modeTag = "g3r_vs_g2k";
      redCtrl = gen3Ctrl;
      kmtCtrl = gen2Frozen;
      redLearn = true;
      kmtLearn = false;
      grand.vsGen2Games++;
    } else if (slot === 8) {
      modeTag = "g2r_vs_g3k";
      redCtrl = gen2Frozen;
      kmtCtrl = gen3Ctrl;
      redLearn = false;
      kmtLearn = true;
      grand.vsGen2Games++;
    } else if (slot === 9) {
      if (Math.floor(g / 10) % 2 === 0) {
        modeTag = "g3r_vs_g1k";
        redCtrl = gen3Ctrl;
        kmtCtrl = gen1Frozen;
        redLearn = true;
        kmtLearn = false;
      } else {
        modeTag = "g1r_vs_g3k";
        redCtrl = gen1Frozen;
        kmtCtrl = gen3Ctrl;
        redLearn = false;
        kmtLearn = true;
      }
      grand.vsGen1Games++;
    } else {
      grand.selfPlayGames++;
    }

    gen3Ctrl.resetMatchState();
    if (redCtrl !== gen3Ctrl) redCtrl.resetMatchState();
    if (kmtCtrl !== gen3Ctrl) kmtCtrl.resetMatchState();

    const progress = GAMES_PER_SCENARIO > 1 ? g / (GAMES_PER_SCENARIO - 1) : 1;
    const tStart = sc === 1 ? 1.25 : 0.95;
    const tEnd = sc === 1 ? 0.58 : 0.50;
    const temp = tStart * (1 - progress) + tEnd * progress;
    const qKey = g < GAMES_PER_SCENARIO * 0.25 ? "q1" : g >= GAMES_PER_SCENARIO * 0.75 ? "q4" : "mid";

    const openSig = [];
    let steps = 0;
    while (!ENG.state.ended && steps < MAX_STEPS_PER_GAME) {
      let r;
      if (modeTag === "g3_vs_g3") {
        r = gen3Ctrl.step(ENG, temp, true);
      } else {
        r = stepCrossGenControllers(ENG, redCtrl, kmtCtrl, {
          redTemp: redLearn ? temp : 0.55,
          kmtTemp: kmtLearn ? temp : 0.55,
          redRecord: redLearn,
          kmtRecord: kmtLearn,
        });
      }
      if (r && r.failedExec) grand.failedExecs++;
      if (r && r.kind) {
        scStat.actionCounts[r.kind] = (scStat.actionCounts[r.kind] || 0) + 1;
        grand.actionCounts[r.kind] = (grand.actionCounts[r.kind] || 0) + 1;
        if (openSig.length < 3) openSig.push(`${r.side[0]}:${r.kind}${r.moveTag ? "(" + r.moveTag + ")" : ""}`);
        if (r.tom2LinkedFeint) grand.tom2Stats.linkedFeints[r.side]++;
        if (r.tom2ColdPivot) grand.tom2Stats.coldPivots[r.side]++;
        if (r.tom2Cicada) grand.tom2Stats.cicadaEscapes[r.side]++;
        if (r.tom2CounterPocket) grand.tom2Stats.counterPockets[r.side]++;
        if (r.tom2TempoSwitch) grand.tom2Stats.tempoSwitches[r.side]++;
      }
      if (r && r.predEval && modeTag === "g3_vs_g3") {
        const pe = r.predEval;
        const ps = pe.predictorSide;
        grand.tom2Stats.predMacroCounts[ps][pe.predictedMacro]++;
        grand.tom2Stats.actualMacroCounts[ps === "red" ? "kmt" : "red"][pe.actualMacro]++;
        scStat.quarters[qKey].pTot++;
        if (pe.hitTop1) scStat.quarters[qKey].pHit1++;
        if (qKey === "q1") {
          grand.tom2Stats.q1PredTotal++;
          if (pe.hitTop1) grand.tom2Stats.q1PredTop1++;
        } else if (qKey === "q4") {
          grand.tom2Stats.q4PredTotal++;
          if (pe.hitTop1) grand.tom2Stats.q4PredTop1++;
        }
        if (ps === "red") {
          grand.tom2Stats.redPredTotal++;
          scStat.predAcc.redTot++;
          if (pe.hitTop1) {
            grand.tom2Stats.redPredTop1++;
            scStat.predAcc.redHit1++;
          }
          if (pe.hitTop3) {
            grand.tom2Stats.redPredTop3++;
            scStat.predAcc.redHit3++;
          }
        } else {
          grand.tom2Stats.kmtPredTotal++;
          scStat.predAcc.kmtTot++;
          if (pe.hitTop1) {
            grand.tom2Stats.kmtPredTop1++;
            scStat.predAcc.kmtHit1++;
          }
          if (pe.hitTop3) {
            grand.tom2Stats.kmtPredTop3++;
            scStat.predAcc.kmtHit3++;
          }
        }
      }
      steps++;
    }

    const lr = sc <= 3 ? 0.018 : 0.013;
    const { redReward, kmtReward } = computeV2Rewards(ENG);
    const updOpts = { lr, gamma: 0.965, entBeta: 0.012, l2: 0.00025 };
    if (redLearn) gen3Ctrl.brains.red.updateFromEpisode(redReward, updOpts);
    else gen3Ctrl.brains.red.resetEpisode();
    if (kmtLearn) gen3Ctrl.brains.kmt.updateFromEpisode(kmtReward, updOpts);
    else gen3Ctrl.brains.kmt.resetEpisode();

    const st = ENG.state;
    grand.totalGames++;
    if (st.winner === "red") {
      scStat.redWins++;
      grand.redWins++;
      scStat.quarters[qKey].red++;
      if (modeTag === "g3_vs_g3") {
        scStat.selfPlay.red++;
        grand.selfPlayWins.red++;
      }
    } else if (st.winner === "kmt") {
      scStat.kmtWins++;
      grand.kmtWins++;
      scStat.quarters[qKey].kmt++;
      if (modeTag === "g3_vs_g3") {
        scStat.selfPlay.kmt++;
        grand.selfPlayWins.kmt++;
      }
    } else {
      scStat.draws++;
      grand.draws++;
      scStat.quarters[qKey].draw++;
      if (modeTag === "g3_vs_g3") {
        scStat.selfPlay.draw++;
        grand.selfPlayWins.draw++;
      }
    }

    if (st.ended) {
      scStat.naturalEnds++;
      grand.naturalEnds++;
    } else {
      scStat.capEnds++;
      grand.capEnds++;
    }

    const endTag = classifyEnd(st);
    scStat.endReasonCounts[endTag] = (scStat.endReasonCounts[endTag] || 0) + 1;
    grand.endReasonCounts[endTag] = (grand.endReasonCounts[endTag] || 0) + 1;

    scStat.sumActions += st.actionCount;
    grand.sumActions += st.actionCount;

    const s = st.stats;
    scStat.battles += s.battlesFought || 0;
    grand.battlesTotal += s.battlesFought || 0;
    const rt = (s.reconTotal.red || 0) + (s.reconTotal.kmt || 0);
    const rr = (s.realsRevealed.red || 0) + (s.realsRevealed.kmt || 0);
    const rb = (s.blanksSwept.red || 0) + (s.blanksSwept.kmt || 0);
    scStat.reconTotal += rt;
    scStat.reconHitReal += rr;
    scStat.reconHitBlank += rb;
    grand.reconTotal += rt;
    grand.reconHitReal += rr;
    grand.reconHitBlank += rb;
    grand.fullWipesByRed += s.fullColorWipes.red || 0;
    grand.fullWipesByKmt += s.fullColorWipes.kmt || 0;

    const kiaList = st.deadLeaders ? [...st.deadLeaders] : [];
    scStat.leadersKia += kiaList.length;
    grand.leadersKiaTotal += kiaList.length;
    for (const ln of kiaList) grand.leadersKiaByName[ln] = (grand.leadersKiaByName[ln] || 0) + 1;

    if (st.commanderFallen && st.commanderFallen.red) {
      scStat.maoFallen++;
      grand.maoFallen++;
    }
    if (st.commanderFallen && st.commanderFallen.kmt) {
      scStat.chiangFallen++;
      grand.chiangFallen++;
    }

    scStat.airbaseAssaults += (s.airbaseAssaults && s.airbaseAssaults.total) || 0;
    grand.airbaseAssaults += (s.airbaseAssaults && s.airbaseAssaults.total) || 0;
    scStat.airbasesCaptured += (s.airbasesCaptured && s.airbasesCaptured.total) || 0;
    grand.airbasesCaptured += (s.airbasesCaptured && s.airbasesCaptured.total) || 0;
    if (s.airbasesCaptured && s.airbasesCaptured.byHex) {
      for (const [hx, cnt] of Object.entries(s.airbasesCaptured.byHex)) {
        grand.airbasesCapturedByHex[hx] = (grand.airbasesCapturedByHex[hx] || 0) + cnt;
      }
    }

    grand.siTotal += s.siTriggered || 0;
    grand.vforiTotal += s.vforiTriggered || 0;

    if (g >= GAMES_PER_SCENARIO - 30) {
      const k = openSig.join(" -> ");
      scStat.lateOpeningSeqs[k] = (scStat.lateOpeningSeqs[k] || 0) + 1;
    }
  }

  const elapsed = ((Date.now() - scStart) / 1000).toFixed(2);
  const rAcc1 = scStat.predAcc.redTot > 0 ? +((scStat.predAcc.redHit1 / scStat.predAcc.redTot) * 100).toFixed(1) : 0;
  const kAcc1 = scStat.predAcc.kmtTot > 0 ? +((scStat.predAcc.kmtHit1 / scStat.predAcc.kmtTot) * 100).toFixed(1) : 0;
  scStat.derived = {
    redWinPct: +((scStat.redWins / GAMES_PER_SCENARIO) * 100).toFixed(1),
    kmtWinPct: +((scStat.kmtWins / GAMES_PER_SCENARIO) * 100).toFixed(1),
    drawPct: +((scStat.draws / GAMES_PER_SCENARIO) * 100).toFixed(1),
    q1RedPct: +((scStat.quarters.q1.red / Math.max(1, GAMES_PER_SCENARIO * 0.25)) * 100).toFixed(0),
    q4RedPct: +((scStat.quarters.q4.red / Math.max(1, GAMES_PER_SCENARIO * 0.25)) * 100).toFixed(0),
    avgAct: +(scStat.sumActions / GAMES_PER_SCENARIO).toFixed(1),
    capPct: +((scStat.capEnds / GAMES_PER_SCENARIO) * 100).toFixed(1),
    blankTrapPct:
      scStat.reconHitReal + scStat.reconHitBlank > 0
        ? +((scStat.reconHitBlank / (scStat.reconHitReal + scStat.reconHitBlank)) * 100).toFixed(1)
        : 0,
    actionEntropy: +shannonEntropy(scStat.actionCounts).toFixed(2),
    openingUniqueLate30: Object.keys(scStat.lateOpeningSeqs).length,
    redPredTop1Pct: rAcc1,
    kmtPredTop1Pct: kAcc1,
    q1PredTop1Pct: scStat.quarters.q1.pTot > 0 ? +((scStat.quarters.q1.pHit1 / scStat.quarters.q1.pTot) * 100).toFixed(1) : 0,
    q4PredTop1Pct: scStat.quarters.q4.pTot > 0 ? +((scStat.quarters.q4.pHit1 / scStat.quarters.q4.pTot) * 100).toFixed(1) : 0,
    elapsedSec: Number(elapsed),
  };
  scenarioSummaries.push(scStat);

  const ckptPath = path.join(OUT_DIR, `v2_tom2_ckpt_sc${String(sc).padStart(2, "0")}_g${sc * GAMES_PER_SCENARIO}.json`);
  fs.writeFileSync(ckptPath, JSON.stringify(gen3Ctrl.serializeAll()), "utf8");

  const topEnds = Object.entries(scStat.endReasonCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k, v]) => `${k}${v}`)
    .join(" ");
  console.log(
    `[劇本 ${String(sc).padStart(2, "0")} ${scObj.code}] 紅${scStat.derived.redWinPct}%:藍${scStat.derived.kmtWinPct}%:和${scStat.derived.drawPct}% ` +
      `(前25紅${scStat.derived.q1RedPct}%→後25紅${scStat.derived.q4RedPct}%) | 均動${scStat.derived.avgAct} 截斷${scStat.derived.capPct}% ` +
      `| 預判準率 紅${rAcc1}%/藍${kAcc1}% | 斬毛${scStat.maoFallen}/斬蔣${scStat.chiangFallen} | [${topEnds}] (${elapsed}s)`
  );
}

const trainSec = ((Date.now() - t0) / 1000).toFixed(2);
console.log(`\n=== 三代 1,200 局訓練完成（${trainSec}s），緊接啟動 3×3 跨三代凍結錦標賽（每配對 ${TOURNEY_GAMES_PER_SC * 12} 局，共 ${TOURNEY_GAMES_PER_SC * 12 * 9} 局）===`);

// ==================== 3×3 跨三代凍結錦標賽（完全同溫度 0.55 公平實測）====================
const tTourney0 = Date.now();
const pool = [
  { id: "gen1", label: "一代直覺白箱", ctrl: gen1Frozen },
  { id: "gen2", label: "二代一階讀心", ctrl: gen2Frozen },
  { id: "gen3", label: "三代二階反反讀心", ctrl: gen3Ctrl },
];

const tournament = [];
for (const rEnt of pool) {
  for (const kEnt of pool) {
    const rec = {
      redGen: rEnt.id,
      redLabel: rEnt.label,
      kmtGen: kEnt.id,
      kmtLabel: kEnt.label,
      games: 0,
      redWins: 0,
      kmtWins: 0,
      draws: 0,
      maoFallen: 0,
      chiangFallen: 0,
      battles: 0,
      sumActions: 0,
      byScenario: {},
    };
    for (let sc = 1; sc <= 12; sc++) {
      rec.byScenario[sc] = { red: 0, kmt: 0, draw: 0 };
      for (let g = 0; g < TOURNEY_GAMES_PER_SC; g++) {
        const seed = 950000 + sc * 1000 + g * 37;
        ENG.loadScenario(sc, { mode: "hotseat", seed });
        rEnt.ctrl.resetMatchState();
        if (kEnt.ctrl !== rEnt.ctrl) kEnt.ctrl.resetMatchState();
        let steps = 0;
        while (!ENG.state.ended && steps < MAX_STEPS_PER_GAME) {
          stepCrossGenControllers(ENG, rEnt.ctrl, kEnt.ctrl, {
            redTemp: 0.55,
            kmtTemp: 0.55,
            redRecord: false,
            kmtRecord: false,
          });
          steps++;
        }
        const st = ENG.state;
        rec.games++;
        rec.sumActions += st.actionCount;
        rec.battles += (st.stats && st.stats.battlesFought) || 0;
        if (st.commanderFallen && st.commanderFallen.red) rec.maoFallen++;
        if (st.commanderFallen && st.commanderFallen.kmt) rec.chiangFallen++;
        if (st.winner === "red") {
          rec.redWins++;
          rec.byScenario[sc].red++;
        } else if (st.winner === "kmt") {
          rec.kmtWins++;
          rec.byScenario[sc].kmt++;
        } else {
          rec.draws++;
          rec.byScenario[sc].draw++;
        }
      }
    }
    rec.redWinPct = +((rec.redWins / rec.games) * 100).toFixed(1);
    rec.kmtWinPct = +((rec.kmtWins / rec.games) * 100).toFixed(1);
    rec.drawPct = +((rec.draws / rec.games) * 100).toFixed(1);
    rec.avgAct = +(rec.sumActions / rec.games).toFixed(1);
    tournament.push(rec);
    console.log(
      `  [錦標賽] 紅【${rEnt.label}】 對 藍【${kEnt.label}】 => 紅 ${rec.redWinPct}% : 藍 ${rec.kmtWinPct}% : 和 ${rec.drawPct}% | 均動 ${rec.avgAct} | 野戰 ${rec.battles} | 斬毛 ${rec.maoFallen} / 斬蔣 ${rec.chiangFallen}`
    );
  }
}

const tourneySec = ((Date.now() - tTourney0) / 1000).toFixed(2);
const totalSec = ((Date.now() - t0) / 1000).toFixed(2);
const ts = grand.tom2Stats;

const outSummary = {
  generatedAt: new Date().toISOString(),
  edition: "v2.1_minimalist_whitebox_tom2_gen3",
  gamesPerScenario: GAMES_PER_SCENARIO,
  totalGames: grand.totalGames,
  trainElapsedSec: Number(trainSec),
  tourneyElapsedSec: Number(tourneySec),
  totalElapsedSec: Number(totalSec),
  grandTotals: grand,
  scenarioSummaries,
  tournament,
  finalWhiteBox: {
    red: gen3Ctrl.brains.red.describeWhiteBox(),
    kmt: gen3Ctrl.brains.kmt.describeWhiteBox(),
  },
};

fs.writeFileSync(path.join(OUT_DIR, "v2_tom2_curriculum_1200_summary.json"), JSON.stringify(outSummary, null, 2), "utf8");

console.log(`\n=== 全部實驗完成！訓練 ${trainSec}s ＋ 錦標賽 ${tourneySec}s ＝ 總計 ${totalSec}s ===`);
console.log(
  `千二局訓練總勝率：紅 ${((grand.redWins / grand.totalGames) * 100).toFixed(1)}% ｜ 藍 ${((grand.kmtWins / grand.totalGames) * 100).toFixed(1)}% ｜ 和 ${((grand.draws / grand.totalGames) * 100).toFixed(1)}%`
);
console.log(
  `純三代互搏（${grand.selfPlayGames} 局）：紅 ${((grand.selfPlayWins.red / Math.max(1, grand.selfPlayGames)) * 100).toFixed(1)}% ｜ 藍 ${((grand.selfPlayWins.kmt / Math.max(1, grand.selfPlayGames)) * 100).toFixed(1)}% ｜ 和 ${((grand.selfPlayWins.draw / Math.max(1, grand.selfPlayGames)) * 100).toFixed(1)}%`
);
console.log(
  `自然分勝負：${grand.naturalEnds} 局 ｜ 截斷：${grand.capEnds} 局 (${((grand.capEnds / grand.totalGames) * 100).toFixed(1)}%) ｜ 野戰：${grand.battlesTotal} ｜ 陣亡將領：${grand.leadersKiaTotal} ｜ 斬毛 ${grand.maoFallen} ／ 斬蔣 ${grand.chiangFallen}`
);
console.log(
  `二階新動作施展統計：真假聯動(紅${ts.linkedFeints.red}/藍${ts.linkedFeints.kmt})｜棄熱打冷(紅${ts.coldPivots.red}/藍${ts.coldPivots.kmt})｜金蟬脫殼(紅${ts.cicadaEscapes.red}/藍${ts.cicadaEscapes.kmt})｜空城反口袋(紅${ts.counterPockets.red}/藍${ts.counterPockets.kmt})｜破規律變奏(紅${ts.tempoSwitches.red}/藍${ts.tempoSwitches.kmt})`
);
console.log(
  `三代客觀預判準確率：紅預判藍 首位 ${((ts.redPredTop1 / Math.max(1, ts.redPredTotal)) * 100).toFixed(1)}%（前三 ${((ts.redPredTop3 / Math.max(1, ts.redPredTotal)) * 100).toFixed(1)}%）｜ 藍預判紅 首位 ${((ts.kmtPredTop1 / Math.max(1, ts.kmtPredTotal)) * 100).toFixed(1)}%（前三 ${((ts.kmtPredTop3 / Math.max(1, ts.kmtPredTotal)) * 100).toFixed(1)}%）`
);
