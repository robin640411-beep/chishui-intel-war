#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二代「雙方換邊心智預判」12 劇本 × 100 局（共 1,200 局）連續學習與對照實驗
 *
 * 嚴格控制變因對照第一代：
 *  - 現行規則與 12 劇本一字未改，採用與第一代完全相同之隨機種子與降溫排程
 *  - 新紅腦（全零起步）掛載一代藍腦作為對手預判器；新藍腦（全零起步）掛載一代紅腦作為對手預判器
 *  - 外部旁觀遙測客觀記錄：
 *      1. 紅預判藍／藍預判紅之「下一步行動族群命中率（第一猜與前三猜）」及其前後期變化（觀察是否出現反預判！）
 *      2. 「心智模型真身心理猜中率」與純亂猜基準線之提升幅度（檢驗能否不靠作弊推知敵方真身位置！）
 *      3. 與第一代 12 劇本勝率、逆轉率、踩空率、截斷率、佯動比例之精確對比
 */
import fs from "fs";
import path from "path";
import { ToMDualController, MACRO_ACTION_NAMES } from "./whitebox_tom_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const GEN1_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_runs");
const OUT_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_tom_runs");
fs.mkdirSync(OUT_DIR, { recursive: true });

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const GAMES_PER_SCENARIO = Number(process.argv[2]) || 100;
const MAX_STEPS_PER_GAME = 220;

const gen1Snap = JSON.parse(fs.readFileSync(path.join(GEN1_DIR, "checkpoint_sc12_g1200.json"), "utf8"));
const gen1Summary = JSON.parse(fs.readFileSync(path.join(GEN1_DIR, "curriculum_1200_summary.json"), "utf8"));

const ctrl = new ToMDualController(gen1Snap, 202699);
const t0 = Date.now();

console.log(`=== 《赤水情報戰》第二代「雙方換邊心智預判」12 劇本 × ${GAMES_PER_SCENARIO} 局連續學習啟動 ===`);

const scenarioSummaries = [];
const grand = {
  totalGames: 0,
  redWins: 0,
  kmtWins: 0,
  draws: 0,
  naturalEnds: 0,
  capEnds: 0,
  comeback3Count: 0,
  leadChangesSum: 0,
  quickBlowouts: 0,
  actionCounts: {},
  moveTagCounts: {},
  leaderSkillCounts: {},
  reconTotal: 0,
  reconHitReal: 0,
  reconHitBlank: 0,
  fullWipesRed: 0,
  fullWipesKmt: 0,
  battlesTotal: 0,
  failedExecs: 0,
  siTotal: 0,
  vforiTotal: 0,
  airbaseAssaults: { total: 0, redRegular: 0, redSplit: 0, blackGuerrilla: 0 },
  airbasesCaptured: { total: 0, byHex: {} },
  // Objective external Theory-of-Mind accuracy stats (NEVER leaked to agent!)
  predStats: {
    red: { total: 0, top1: 0, top3: 0, q1Total: 0, q1Top1: 0, q4Total: 0, q4Top1: 0 }, // Red predicting KMT
    kmt: { total: 0, top1: 0, top3: 0, q1Total: 0, q1Top1: 0, q4Total: 0, q4Top1: 0 }, // KMT predicting Red
  },
  suspectStats: {
    red: { total: 0, hit: 0, randomBaselineSum: 0 }, // Red guessing where hidden KMT real unit is
    kmt: { total: 0, hit: 0, randomBaselineSum: 0 }, // KMT guessing where hidden Red real unit is
  },
};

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

for (let sc = 1; sc <= 12; sc++) {
  if (sc > 1) ctrl.onNewScenario();

  const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
  const scStartTime = Date.now();

  const scStat = {
    sc,
    code: scObj.code,
    title: scObj.title,
    initSide: scObj.structured.initialInitiative || "red",
    games: GAMES_PER_SCENARIO,
    redWins: 0,
    kmtWins: 0,
    draws: 0,
    naturalEnds: 0,
    capEnds: 0,
    quickBlowouts: 0,
    sumActions: 0,
    comeback3Count: 0,
    sumLeadChanges: 0,
    reconTotal: 0,
    reconHitReal: 0,
    reconHitBlank: 0,
    fullWipesRed: 0,
    fullWipesKmt: 0,
    battles: 0,
    airbaseAssaults: 0,
    airbasesCaptured: 0,
    actionCounts: {},
    moveTagCounts: {},
    quarters: {
      q1: { red: 0, kmt: 0, draw: 0 },
      mid: { red: 0, kmt: 0, draw: 0 },
      q4: { red: 0, kmt: 0, draw: 0 },
    },
    lateOpeningSeqs: {},
    predStats: {
      red: { total: 0, top1: 0, top3: 0 },
      kmt: { total: 0, top1: 0, top3: 0 },
    },
    suspectStats: {
      red: { total: 0, hit: 0, randSum: 0 },
      kmt: { total: 0, hit: 0, randSum: 0 },
    },
  };

  for (let g = 0; g < GAMES_PER_SCENARIO; g++) {
    const progress = GAMES_PER_SCENARIO > 1 ? g / (GAMES_PER_SCENARIO - 1) : 1;
    const tStart = sc === 1 ? 1.25 : 0.95;
    const tEnd = sc === 1 ? 0.58 : 0.50;
    const temp = tStart * (1 - progress) + tEnd * progress;

    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(sc, { mode: "hotseat", seed: 100000 + sc * 1000 + g });
    ctrl.resetMatchState();

    let guard = 0;
    let maxRedLead = 0;
    let maxKmtLead = 0;
    let lastLeader = 0;
    let leadChanges = 0;
    const openingSeq = [];
    let matchReconReal = 0;
    let matchReconBlank = 0;
    let prevLogLen = eng.state.logs.length;

    const isQ1 = g < GAMES_PER_SCENARIO * 0.25;
    const isQ4 = g >= GAMES_PER_SCENARIO * 0.75;

    while (!eng.state.ended && guard < MAX_STEPS_PER_GAME) {
      // Snapshot ground-truth hidden enemy real hexes BEFORE step for purely external suspicion evaluation!
      const actSide = eng.state.initiative;
      const oppSide = actSide === "red" ? "kmt" : "red";
      let preHiddenRealHexes = null;
      let preEnemyQHexSet = null;
      if (!eng.state.battle && !eng.state.pendingInitiative && !eng.state.pendingBlankReturn) {
        preHiddenRealHexes = new Set();
        preEnemyQHexSet = new Set();
        for (const c of eng.state.counters) {
          if (c.side === oppSide) {
            preEnemyQHexSet.add(c.hex);
            if (c.isReal) preHiddenRealHexes.add(c.hex);
          }
        }
      }

      const res = ctrl.step(eng, temp, true);
      guard++;

      if (res && res.failedExec) grand.failedExecs++;

      // Record external ground-truth suspicion accuracy (when >=2 distinct enemy `?` hexes exist)
      if (res && res.prediction && res.prediction.topSuspectHex && preEnemyQHexSet && preEnemyQHexSet.size >= 2 && preHiddenRealHexes.size > 0) {
        const hit = preHiddenRealHexes.has(res.prediction.topSuspectHex) ? 1 : 0;
        const randP = preHiddenRealHexes.size / preEnemyQHexSet.size;
        scStat.suspectStats[actSide].total++;
        scStat.suspectStats[actSide].hit += hit;
        scStat.suspectStats[actSide].randSum += randP;
        grand.suspectStats[actSide].total++;
        grand.suspectStats[actSide].hit += hit;
        grand.suspectStats[actSide].randomBaselineSum += randP;
      }

      // Record external ground-truth action forecast hit rate
      if (res && res.predEval) {
        const ps = res.predEval.predictorSide;
        scStat.predStats[ps].total++;
        if (res.predEval.hitTop1) scStat.predStats[ps].top1++;
        if (res.predEval.hitTop3) scStat.predStats[ps].top3++;
        grand.predStats[ps].total++;
        if (res.predEval.hitTop1) grand.predStats[ps].top1++;
        if (res.predEval.hitTop3) grand.predStats[ps].top3++;
        if (isQ1) {
          grand.predStats[ps].q1Total++;
          if (res.predEval.hitTop1) grand.predStats[ps].q1Top1++;
        } else if (isQ4) {
          grand.predStats[ps].q4Total++;
          if (res.predEval.hitTop1) grand.predStats[ps].q4Top1++;
        }
      }

      if (res && res.kind) {
        scStat.actionCounts[res.kind] = (scStat.actionCounts[res.kind] || 0) + 1;
        grand.actionCounts[res.kind] = (grand.actionCounts[res.kind] || 0) + 1;
        if (openingSeq.length < 3) openingSeq.push(`${res.side[0]}:${res.kind}`);
        if (res.moveTag) {
          scStat.moveTagCounts[res.moveTag] = (scStat.moveTagCounts[res.moveTag] || 0) + 1;
          grand.moveTagCounts[res.moveTag] = (grand.moveTagCounts[res.moveTag] || 0) + 1;
        }
        if (res.leaderName) {
          grand.leaderSkillCounts[res.leaderName] = (grand.leaderSkillCounts[res.leaderName] || 0) + 1;
        }
      }

      const curLogs = eng.state.logs;
      const added = curLogs.length - prevLogLen;
      if (added > 0) {
        for (let i = 0; i < added; i++) {
          const lg = curLogs[i];
          if (lg && (lg.tag === "偵查掃雷" || lg.tag === "空軍偵照" || lg.tag === "滲透偵查")) {
            const h = String(lg.html || "");
            if (h.includes("空白疑兵")) matchReconBlank++;
            else if (h.includes("揪出真身") || h.includes("翻出真身") || h.includes("暴露真身") || h.includes("識破")) {
              matchReconReal++;
            }
          }
        }
        prevLogLen = curLogs.length;
      }

      const diff = eng.state.vp.red - eng.state.vp.kmt;
      if (diff > maxRedLead) maxRedLead = diff;
      if (-diff > maxKmtLead) maxKmtLead = -diff;
      const curLeader = diff > 0 ? 1 : diff < 0 ? -1 : 0;
      if (curLeader !== 0 && lastLeader !== 0 && curLeader !== lastLeader) leadChanges++;
      if (curLeader !== 0) lastLeader = curLeader;
    }

    const lr = sc <= 3 ? 0.018 : 0.013;
    ctrl.learnFromCompletedMatch(eng, { lr, gamma: 0.965, entBeta: 0.012, l2: 0.00025 });

    const st = eng.state;
    const hitCap = !st.ended;
    const winner = st.winner || (st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : "draw");
    const isComeback3 = (winner === "red" && maxKmtLead >= 3) || (winner === "kmt" && maxRedLead >= 3);
    const acts = st.actionCount;

    scStat.sumActions += acts;
    scStat.sumLeadChanges += leadChanges;
    if (isComeback3) scStat.comeback3Count++;
    if (hitCap) scStat.capEnds++;
    else scStat.naturalEnds++;
    if (acts <= 12) scStat.quickBlowouts++;
    if (winner === "red") scStat.redWins++;
    else if (winner === "kmt") scStat.kmtWins++;
    else scStat.draws++;

    const qKey = isQ1 ? "q1" : isQ4 ? "q4" : "mid";
    scStat.quarters[qKey][winner === "red" ? "red" : winner === "kmt" ? "kmt" : "draw"]++;
    if (g >= GAMES_PER_SCENARIO - 30) {
      const sig = openingSeq.join(" -> ");
      scStat.lateOpeningSeqs[sig] = (scStat.lateOpeningSeqs[sig] || 0) + 1;
    }

    const rTot = (st.stats.reconTotal.red || 0) + (st.stats.reconTotal.kmt || 0);
    scStat.reconTotal += rTot;
    scStat.reconHitReal += matchReconReal;
    scStat.reconHitBlank += matchReconBlank;
    scStat.fullWipesRed += st.stats.fullColorWipes.red || 0;
    scStat.fullWipesKmt += st.stats.fullColorWipes.kmt || 0;
    scStat.battles += st.stats.battlesFought || 0;
    if (st.stats.airbaseAssaults) {
      scStat.airbaseAssaults += st.stats.airbaseAssaults.total || 0;
      grand.airbaseAssaults.total += st.stats.airbaseAssaults.total || 0;
      grand.airbaseAssaults.redRegular += st.stats.airbaseAssaults.redRegular || 0;
      grand.airbaseAssaults.redSplit += st.stats.airbaseAssaults.redSplit || 0;
      grand.airbaseAssaults.blackGuerrilla += st.stats.airbaseAssaults.blackGuerrilla || 0;
    }
    if (st.stats.airbasesCaptured) {
      scStat.airbasesCaptured += st.stats.airbasesCaptured.total || 0;
      grand.airbasesCaptured.total += st.stats.airbasesCaptured.total || 0;
      for (const [hx, cnt] of Object.entries(st.stats.airbasesCaptured.byHex || {})) {
        grand.airbasesCaptured.byHex[hx] = (grand.airbasesCaptured.byHex[hx] || 0) + cnt;
      }
    }

    grand.totalGames++;
    if (winner === "red") grand.redWins++;
    else if (winner === "kmt") grand.kmtWins++;
    else grand.draws++;
    if (hitCap) grand.capEnds++;
    else grand.naturalEnds++;
    if (isComeback3) grand.comeback3Count++;
    grand.leadChangesSum += leadChanges;
    if (acts <= 12) grand.quickBlowouts++;
    grand.reconTotal += rTot;
    grand.reconHitReal += matchReconReal;
    grand.reconHitBlank += matchReconBlank;
    grand.fullWipesRed += st.stats.fullColorWipes.red || 0;
    grand.fullWipesKmt += st.stats.fullColorWipes.kmt || 0;
    grand.battlesTotal += st.stats.battlesFought || 0;
    grand.siTotal += st.stats.siTriggered || 0;
    grand.vforiTotal += st.stats.vforiTriggered || 0;
  }

  const reconFlips = scStat.reconHitReal + scStat.reconHitBlank;
  const kmtSusHit = scStat.suspectStats.kmt.total > 0 ? (scStat.suspectStats.kmt.hit / scStat.suspectStats.kmt.total) * 100 : 0;
  const kmtSusRnd = scStat.suspectStats.kmt.total > 0 ? (scStat.suspectStats.kmt.randSum / scStat.suspectStats.kmt.total) * 100 : 0;
  const redSusHit = scStat.suspectStats.red.total > 0 ? (scStat.suspectStats.red.hit / scStat.suspectStats.red.total) * 100 : 0;
  const redSusRnd = scStat.suspectStats.red.total > 0 ? (scStat.suspectStats.red.randSum / scStat.suspectStats.red.total) * 100 : 0;
  const kmtPredTop1 = scStat.predStats.kmt.total > 0 ? (scStat.predStats.kmt.top1 / scStat.predStats.kmt.total) * 100 : 0;
  const kmtPredTop3 = scStat.predStats.kmt.total > 0 ? (scStat.predStats.kmt.top3 / scStat.predStats.kmt.total) * 100 : 0;
  const redPredTop1 = scStat.predStats.red.total > 0 ? (scStat.predStats.red.top1 / scStat.predStats.red.total) * 100 : 0;
  const redPredTop3 = scStat.predStats.red.total > 0 ? (scStat.predStats.red.top3 / scStat.predStats.red.total) * 100 : 0;

  scStat.derived = {
    redWinPct: Number(((scStat.redWins / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    kmtWinPct: Number(((scStat.kmtWins / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    drawPct: Number(((scStat.draws / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    avgAct: Number((scStat.sumActions / GAMES_PER_SCENARIO).toFixed(1)),
    comebackPct: Number(((scStat.comeback3Count / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    avgLeadChanges: Number((scStat.sumLeadChanges / GAMES_PER_SCENARIO).toFixed(2)),
    capPct: Number(((scStat.capEnds / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    blankTrapPct: reconFlips > 0 ? Number(((scStat.reconHitBlank / reconFlips) * 100).toFixed(1)) : 0,
    actionEntropy: Number(shannonEntropy(scStat.actionCounts).toFixed(2)),
    openingUniqueLate30: Object.keys(scStat.lateOpeningSeqs).length,
    kmtPredTop1: Number(kmtPredTop1.toFixed(1)),
    kmtPredTop3: Number(kmtPredTop3.toFixed(1)),
    redPredTop1: Number(redPredTop1.toFixed(1)),
    redPredTop3: Number(redPredTop3.toFixed(1)),
    kmtSusHit: Number(kmtSusHit.toFixed(1)),
    kmtSusRnd: Number(kmtSusRnd.toFixed(1)),
    redSusHit: Number(redSusHit.toFixed(1)),
    redSusRnd: Number(redSusRnd.toFixed(1)),
    elapsedSec: Number(((Date.now() - scStartTime) / 1000).toFixed(2)),
  };

  fs.writeFileSync(
    path.join(OUT_DIR, `tom_ckpt_sc${String(sc).padStart(2, "0")}_g${ctrl.brains.red.gamesLearned}.json`),
    JSON.stringify(ctrl.serializeAll())
  );
  scenarioSummaries.push(scStat);

  const g1 = gen1Summary.scenarioSummaries[sc - 1];
  console.log(
    `  #${String(sc).padStart(2, "0")} ${scObj.code.padEnd(4)} | 紅 ${String(scStat.derived.redWinPct).padStart(4)}% : 藍 ${String(
      scStat.derived.kmtWinPct
    ).padStart(4)}% (一代 ${g1.derived.redWinPct}%:${g1.derived.kmtWinPct}%) | 藍猜紅首中 ${scStat.derived.kmtPredTop1}% / 紅猜藍 ${
      scStat.derived.redPredTop1
    }% | 藍猜真身 ${scStat.derived.kmtSusHit}%(亂猜${scStat.derived.kmtSusRnd}%) | 逆轉 ${scStat.derived.comebackPct}% | 踩空 ${
      scStat.derived.blankTrapPct
    }% | 野戰 ${scStat.battles} | ${scStat.derived.elapsedSec}s`
  );
}

const totalSec = Number(((Date.now() - t0) / 1000).toFixed(2));
const payload = {
  generatedAt: new Date().toISOString(),
  gamesPerScenario: GAMES_PER_SCENARIO,
  totalGames: grand.totalGames,
  totalElapsedSec: totalSec,
  grandTotals: grand,
  scenarioSummaries,
  finalWhiteBox: {
    red: ctrl.brains.red.inspectWhiteBox(),
    kmt: ctrl.brains.kmt.inspectWhiteBox(),
  },
};

fs.writeFileSync(path.join(OUT_DIR, "tom_curriculum_1200_summary.json"), JSON.stringify(payload, null, 2));

const kTop1 = ((grand.predStats.kmt.top1 / Math.max(1, grand.predStats.kmt.total)) * 100).toFixed(1);
const kTop3 = ((grand.predStats.kmt.top3 / Math.max(1, grand.predStats.kmt.total)) * 100).toFixed(1);
const rTop1 = ((grand.predStats.red.top1 / Math.max(1, grand.predStats.red.total)) * 100).toFixed(1);
const rTop3 = ((grand.predStats.red.top3 / Math.max(1, grand.predStats.red.total)) * 100).toFixed(1);
const kSus = ((grand.suspectStats.kmt.hit / Math.max(1, grand.suspectStats.kmt.total)) * 100).toFixed(1);
const kSusR = ((grand.suspectStats.kmt.randomBaselineSum / Math.max(1, grand.suspectStats.kmt.total)) * 100).toFixed(1);
const rSus = ((grand.suspectStats.red.hit / Math.max(1, grand.suspectStats.red.total)) * 100).toFixed(1);
const rSusR = ((grand.suspectStats.red.randomBaselineSum / Math.max(1, grand.suspectStats.red.total)) * 100).toFixed(1);

console.log(`\n=== 第二代換邊心智預判 1,200 局完成（耗時 ${totalSec} 秒） ===`);
console.log(
  `總勝率：紅 ${grand.redWins}（${((grand.redWins / grand.totalGames) * 100).toFixed(1)}%）｜藍 ${grand.kmtWins}（${(
    (grand.kmtWins / grand.totalGames) *
    100
  ).toFixed(1)}%）｜和 ${grand.draws}（一代為 紅 71.5%：藍 25.0%）`
);
console.log(`藍方預判紅方行動命中率：首猜 ${kTop1}% ／ 前三猜 ${kTop3}%（亂猜基準 12.5% ／ 37.5%）`);
console.log(`紅方預判藍方行動命中率：首猜 ${rTop1}% ／ 前三猜 ${rTop3}%（亂猜基準 12.5% ／ 37.5%）`);
console.log(`零作弊心理推估敵真身命中率：藍猜紅真身 ${kSus}%（純亂猜 ${kSusR}%）｜紅猜藍真身 ${rSus}%（純亂猜 ${rSusR}%）`);
