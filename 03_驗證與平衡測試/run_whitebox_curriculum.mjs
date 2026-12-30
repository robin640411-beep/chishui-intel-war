#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》白箱神經網路・十二劇本各 100 局（共 1,200 局）連續課程式自我學習與體驗結構健檢
 *
 * 執行規則：
 *  - 劇本 01 第 1 局從全零白紙雙腦起步，每局結束立即以純勝負與分差回饋反向修正紅藍權重，帶入下一局
 *  - 劇本 01 跑完 100 局後，將累積演化權重無縫帶入劇本 02 第 1 局……一路連續成長至劇本 12 第 100 局（累計 1,200 局）
 *  - 全程記錄 12 劇本「好玩度五大結構指標」（平衡與演化、逆轉與領先交替、迷霧中計率、行動多樣性與規則存活性、開局熵與節奏）
 *  - 保存全部 12 個劇本之白箱權重快照與完整結構化紀錄，供後續撰寫診斷報告及與舊版手寫電腦對手對比！
 */
import fs from "fs";
import path from "path";
import { WhiteBoxDualController } from "./whitebox_neural_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const OUT_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_runs");
fs.mkdirSync(OUT_DIR, { recursive: true });

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const GAMES_PER_SCENARIO = Number(process.argv[2]) || 100;
const MAX_STEPS_PER_GAME = 220;

const ctrl = new WhiteBoxDualController(202604);
const t0 = Date.now();

console.log(`=== 《赤水情報戰》白箱神經網路 12 劇本 × ${GAMES_PER_SCENARIO} 局連續課程式自我對弈啟動 ===`);

const scenarioSummaries = [];
const grandTotals = {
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
  failedByKind: {},
  siTotal: 0,
  vforiTotal: 0,
  airbaseAssaults: { total: 0, redRegular: 0, redSplit: 0, blackGuerrilla: 0 },
  airbasesCaptured: { total: 0, byHex: {} },
};

const weightMilestones = {};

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
  if (sc > 1) ctrl.onNewScenario(); // Keep 100% of learned weights, reset only scenario-local reward baseline!

  const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
  const scStartTime = Date.now();

  const scStat = {
    sc,
    code: scObj.code,
    title: scObj.title,
    scaleTag: scObj.scaleTag,
    initSide: scObj.structured.initialInitiative || "red",
    games: GAMES_PER_SCENARIO,
    redWins: 0,
    kmtWins: 0,
    draws: 0,
    naturalEnds: 0,
    capEnds: 0,
    quickBlowouts: 0,
    sumActions: 0,
    minActions: 9999,
    maxActions: 0,
    sumFinalMargin: 0,
    comeback3Count: 0,
    sumLeadChanges: 0,
    reconTotal: 0,
    reconHitReal: 0,
    reconHitBlank: 0,
    fullWipesRed: 0,
    fullWipesKmt: 0,
    battles: 0,
    siTriggered: 0,
    vforiTriggered: 0,
    airbaseAssaults: 0,
    airbasesCaptured: 0,
    actionCounts: {},
    moveTagCounts: {},
    leaderSkillCounts: {},
    quarters: {
      q1: { red: 0, kmt: 0, draw: 0, sumAct: 0, comeback: 0, cap: 0 }, // games 1..25
      mid: { red: 0, kmt: 0, draw: 0, sumAct: 0, comeback: 0, cap: 0 }, // games 26..75
      q4: { red: 0, kmt: 0, draw: 0, sumAct: 0, comeback: 0, cap: 0 }, // games 76..100
    },
    lateOpeningSeqs: {}, // distinct opening 3-action signatures in final 30 games
    first10RedWins: 0,
    last10RedWins: 0,
  };

  for (let g = 0; g < GAMES_PER_SCENARIO; g++) {
    const progress = GAMES_PER_SCENARIO > 1 ? g / (GAMES_PER_SCENARIO - 1) : 1;
    // Scenario 1 starts warm (1.25 -> 0.58) from pure 0; subsequent scenarios gently re-warm (0.95 -> 0.50) to adapt to new terrain/rules!
    const tStart = sc === 1 ? 1.25 : 0.95;
    const tEnd = sc === 1 ? 0.58 : 0.50;
    const temp = tStart * (1 - progress) + tEnd * progress;

    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(sc, { mode: "hotseat", seed: 100000 + sc * 1000 + g });
    ctrl.resetMatchState();

    let guard = 0;
    let maxRedLead = 0;
    let maxKmtLead = 0;
    let lastLeader = 0; // 1 = red, -1 = kmt, 0 = tied
    let leadChanges = 0;
    const openingSeq = [];

    // Track blank-hits by watching recon stats + logs
    let matchReconReal = 0;
    let matchReconBlank = 0;
    let prevLogLen = eng.state.logs.length;

    while (!eng.state.ended && guard < MAX_STEPS_PER_GAME) {
      const res = ctrl.step(eng, temp, true);
      guard++;

      if (res && res.failedExec) {
        grandTotals.failedExecs++;
        grandTotals.failedByKind[res.kind] = (grandTotals.failedByKind[res.kind] || 0) + 1;
      }
      if (res && res.kind) {
        scStat.actionCounts[res.kind] = (scStat.actionCounts[res.kind] || 0) + 1;
        grandTotals.actionCounts[res.kind] = (grandTotals.actionCounts[res.kind] || 0) + 1;
        if (openingSeq.length < 3) openingSeq.push(`${res.side[0]}:${res.kind}`);
        if (res.moveTag) {
          scStat.moveTagCounts[res.moveTag] = (scStat.moveTagCounts[res.moveTag] || 0) + 1;
          grandTotals.moveTagCounts[res.moveTag] = (grandTotals.moveTagCounts[res.moveTag] || 0) + 1;
        }
        if (res.leaderName) {
          scStat.leaderSkillCounts[res.leaderName] = (scStat.leaderSkillCounts[res.leaderName] || 0) + 1;
          grandTotals.leaderSkillCounts[res.leaderName] = (grandTotals.leaderSkillCounts[res.leaderName] || 0) + 1;
        }
      }

      // Inspect newly appended logs for exact recon real vs blank decoy hits (for psychology telemetry)
      const curLogs = eng.state.logs;
      const added = curLogs.length - prevLogLen;
      if (added > 0) {
        // engine prepends new logs at index 0!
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

      // Track VP tension & lead changes
      const diff = eng.state.vp.red - eng.state.vp.kmt;
      if (diff > maxRedLead) maxRedLead = diff;
      if (-diff > maxKmtLead) maxKmtLead = -diff;
      const curLeader = diff > 0 ? 1 : diff < 0 ? -1 : 0;
      if (curLeader !== 0 && lastLeader !== 0 && curLeader !== lastLeader) {
        leadChanges++;
      }
      if (curLeader !== 0) lastLeader = curLeader;
    }

    // Immediate per-game online neural weight update -> feeds straight into Game g+1!
    const lr = sc <= 3 ? 0.018 : 0.013;
    ctrl.learnFromCompletedMatch(eng, { lr, gamma: 0.965, entBeta: 0.012, l2: 0.00025 });

    const st = eng.state;
    const hitCap = !st.ended;
    const winner = st.winner || (st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : "draw");
    const isComeback3 = (winner === "red" && maxKmtLead >= 3) || (winner === "kmt" && maxRedLead >= 3);
    const acts = st.actionCount;

    scStat.sumActions += acts;
    if (acts < scStat.minActions) scStat.minActions = acts;
    if (acts > scStat.maxActions) scStat.maxActions = acts;
    scStat.sumFinalMargin += Math.abs(st.vp.red - st.vp.kmt);
    scStat.sumLeadChanges += leadChanges;
    if (isComeback3) scStat.comeback3Count++;
    if (hitCap) scStat.capEnds++;
    else scStat.naturalEnds++;
    if (acts <= 12) scStat.quickBlowouts++;

    if (winner === "red") scStat.redWins++;
    else if (winner === "kmt") scStat.kmtWins++;
    else scStat.draws++;

    if (g < 10 && winner === "red") scStat.first10RedWins++;
    if (g >= GAMES_PER_SCENARIO - 10 && winner === "red") scStat.last10RedWins++;

    const qKey = g < GAMES_PER_SCENARIO * 0.25 ? "q1" : g >= GAMES_PER_SCENARIO * 0.75 ? "q4" : "mid";
    scStat.quarters[qKey][winner === "red" ? "red" : winner === "kmt" ? "kmt" : "draw"]++;
    scStat.quarters[qKey].sumAct += acts;
    if (isComeback3) scStat.quarters[qKey].comeback++;
    if (hitCap) scStat.quarters[qKey].cap++;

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
    scStat.siTriggered += st.stats.siTriggered || 0;
    scStat.vforiTriggered += st.stats.vforiTriggered || 0;
    if (st.stats.airbaseAssaults) {
      scStat.airbaseAssaults += st.stats.airbaseAssaults.total || 0;
      grandTotals.airbaseAssaults.total += st.stats.airbaseAssaults.total || 0;
      grandTotals.airbaseAssaults.redRegular += st.stats.airbaseAssaults.redRegular || 0;
      grandTotals.airbaseAssaults.redSplit += st.stats.airbaseAssaults.redSplit || 0;
      grandTotals.airbaseAssaults.blackGuerrilla += st.stats.airbaseAssaults.blackGuerrilla || 0;
    }
    if (st.stats.airbasesCaptured) {
      scStat.airbasesCaptured += st.stats.airbasesCaptured.total || 0;
      grandTotals.airbasesCaptured.total += st.stats.airbasesCaptured.total || 0;
      for (const [hx, cnt] of Object.entries(st.stats.airbasesCaptured.byHex || {})) {
        grandTotals.airbasesCaptured.byHex[hx] = (grandTotals.airbasesCaptured.byHex[hx] || 0) + cnt;
      }
    }

    // Accumulate grand totals
    grandTotals.totalGames++;
    if (winner === "red") grandTotals.redWins++;
    else if (winner === "kmt") grandTotals.kmtWins++;
    else grandTotals.draws++;
    if (hitCap) grandTotals.capEnds++;
    else grandTotals.naturalEnds++;
    if (isComeback3) grandTotals.comeback3Count++;
    grandTotals.leadChangesSum += leadChanges;
    if (acts <= 12) grandTotals.quickBlowouts++;
    grandTotals.reconTotal += rTot;
    grandTotals.reconHitReal += matchReconReal;
    grandTotals.reconHitBlank += matchReconBlank;
    grandTotals.fullWipesRed += st.stats.fullColorWipes.red || 0;
    grandTotals.fullWipesKmt += st.stats.fullColorWipes.kmt || 0;
    grandTotals.battlesTotal += st.stats.battlesFought || 0;
    grandTotals.siTotal += st.stats.siTriggered || 0;
    grandTotals.vforiTotal += st.stats.vforiTriggered || 0;
  }

  // Compute derived playability indicators for this scenario
  const avgAct = Number((scStat.sumActions / GAMES_PER_SCENARIO).toFixed(1));
  const comebackPct = Number(((scStat.comeback3Count / GAMES_PER_SCENARIO) * 100).toFixed(1));
  const avgLeadChanges = Number((scStat.sumLeadChanges / GAMES_PER_SCENARIO).toFixed(2));
  const capPct = Number(((scStat.capEnds / GAMES_PER_SCENARIO) * 100).toFixed(1));
  const reconFlips = scStat.reconHitReal + scStat.reconHitBlank;
  const blankTrapPct = reconFlips > 0 ? Number(((scStat.reconHitBlank / reconFlips) * 100).toFixed(1)) : 0;
  const actionEntropy = Number(shannonEntropy(scStat.actionCounts).toFixed(2));
  const openingUniqueLate30 = Object.keys(scStat.lateOpeningSeqs).length;

  scStat.derived = {
    redWinPct: Number(((scStat.redWins / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    kmtWinPct: Number(((scStat.kmtWins / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    drawPct: Number(((scStat.draws / GAMES_PER_SCENARIO) * 100).toFixed(1)),
    avgAct,
    comebackPct,
    avgLeadChanges,
    capPct,
    blankTrapPct,
    actionEntropy,
    openingUniqueLate30,
    elapsedSec: Number(((Date.now() - scStartTime) / 1000).toFixed(2)),
  };

  // Save checkpoint weights at end of EVERY scenario (g=100, 200, ..., 1200)
  const ckptPath = path.join(OUT_DIR, `checkpoint_sc${String(sc).padStart(2, "0")}_g${ctrl.brains.red.gamesLearned}.json`);
  fs.writeFileSync(ckptPath, JSON.stringify(ctrl.serializeAll()));

  if (sc === 1 || sc === 4 || sc === 8 || sc === 12) {
    weightMilestones[`sc${String(sc).padStart(2, "0")}`] = {
      gamesLearned: ctrl.brains.red.gamesLearned,
      red: ctrl.brains.red.inspectWhiteBox(),
      kmt: ctrl.brains.kmt.inspectWhiteBox(),
    };
  }

  scenarioSummaries.push(scStat);

  const q1R = Math.round((scStat.quarters.q1.red / Math.max(1, scStat.quarters.q1.red + scStat.quarters.q1.kmt + scStat.quarters.q1.draw)) * 100);
  const q4R = Math.round((scStat.quarters.q4.red / Math.max(1, scStat.quarters.q4.red + scStat.quarters.q4.kmt + scStat.quarters.q4.draw)) * 100);
  console.log(
    `  #${String(sc).padStart(2, "0")} ${scObj.code.padEnd(4)} | 紅 ${String(scStat.derived.redWinPct).padStart(5)}% : 藍 ${String(
      scStat.derived.kmtWinPct
    ).padStart(5)}% (前25紅${q1R}%→後25紅${q4R}%) | 均動 ${String(avgAct).padStart(5)} | 逆轉 ${String(comebackPct).padStart(
      4
    )}% | 領先交替 ${avgLeadChanges} | 踩空率 ${blankTrapPct}% | 清場 ${scStat.fullWipesRed + scStat.fullWipesKmt} | 野戰 ${
      scStat.battles
    } | 截斷 ${capPct}% | ${scStat.derived.elapsedSec}s`
  );
}

const totalSec = Number(((Date.now() - t0) / 1000).toFixed(2));
const summaryPayload = {
  generatedAt: new Date().toISOString(),
  gamesPerScenario: GAMES_PER_SCENARIO,
  totalGames: grandTotals.totalGames,
  totalElapsedSec: totalSec,
  grandTotals,
  scenarioSummaries,
  weightMilestones,
  finalWhiteBox: {
    red: ctrl.brains.red.inspectWhiteBox(),
    kmt: ctrl.brains.kmt.inspectWhiteBox(),
  },
};

const summaryPath = path.join(OUT_DIR, "curriculum_1200_summary.json");
fs.writeFileSync(summaryPath, JSON.stringify(summaryPayload, null, 2));

console.log(`\n=== 1,200 局連續課程式白箱自我學習完成（耗時 ${totalSec} 秒） ===`);
console.log(
  `總勝率：紅 ${grandTotals.redWins}（${((grandTotals.redWins / grandTotals.totalGames) * 100).toFixed(1)}%）｜藍 ${
    grandTotals.kmtWins
  }（${((grandTotals.kmtWins / grandTotals.totalGames) * 100).toFixed(1)}%）｜和 ${grandTotals.draws}｜自然完賽 ${
    grandTotals.naturalEnds
  }/${grandTotals.totalGames}`
);
console.log(`已寫入完整結構化報告與 12 份權重快照至：${OUT_DIR}`);
