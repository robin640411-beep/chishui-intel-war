#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二版極簡新規・第一代白箱神經網路 12 劇本 × 100 局（共 1,200 局）連續自我學習實驗
 *
 * 完整輸出獨立歸檔至 03_驗證與平衡測試/whitebox_v2_runs/（保留舊版實驗紀錄供前後對比！）
 */
import fs from "fs";
import path from "path";
import { WhiteBoxV2DualController } from "./whitebox_v2_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const OUT_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_runs");
fs.mkdirSync(OUT_DIR, { recursive: true });

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const GAMES_PER_SCENARIO = Number(process.argv[2]) || 100;
const MAX_STEPS_PER_GAME = 220;

const ctrl = new WhiteBoxV2DualController(202650);
const t0 = Date.now();

console.log(`=== 《赤水情報戰》第二版極簡新規白箱神經網路 12 劇本 × ${GAMES_PER_SCENARIO} 局連續自我學習啟動 ===`);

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
  redWins: 0,
  kmtWins: 0,
  draws: 0,
  naturalEnds: 0,
  capEnds: 0,
  quickBlowouts: 0,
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
  airbaseAssaultsBreakdown: { redRegular: 0, redSplit: 0, blackGuerrilla: 0 },
  airbasesCaptured: 0,
  airbasesCapturedByHex: {},
  failedExecs: 0,
  siTotal: 0,
  vforiTotal: 0,
  endReasonCounts: {},
  actionCounts: {},
  moveTagCounts: {},
  leaderSkillCounts: {},
};

const scenarioSummaries = [];

for (let sc = 1; sc <= 12; sc++) {
  if (sc > 1) ctrl.onNewScenario();
  const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
  const vInfo = scObj.structured.victory || {};
  const scStart = Date.now();

  const scStat = {
    sc,
    code: scObj.code,
    title: scObj.title,
    victoryType: vInfo.typeLabel || "",
    hasScore: Boolean(vInfo.hasScore),
    initSide: scObj.structured.initialInitiative || "red",
    games: GAMES_PER_SCENARIO,
    redWins: 0,
    kmtWins: 0,
    draws: 0,
    naturalEnds: 0,
    capEnds: 0,
    quickBlowouts: 0,
    sumActions: 0,
    battles: 0,
    reconTotal: 0,
    reconHitReal: 0,
    reconHitBlank: 0,
    fullWipesByRed: 0,
    fullWipesByKmt: 0,
    leadersKia: 0,
    maoFallen: 0,
    chiangFallen: 0,
    airbaseAssaults: 0,
    airbasesCaptured: 0,
    sumVpRed: 0,
    sumVpKmt: 0,
    endReasonCounts: {},
    actionCounts: {},
    moveTagCounts: {},
    quarters: {
      q1: { red: 0, kmt: 0, draw: 0 },
      mid: { red: 0, kmt: 0, draw: 0 },
      q4: { red: 0, kmt: 0, draw: 0 },
    },
    lateOpeningSeqs: {},
  };

  for (let g = 0; g < GAMES_PER_SCENARIO; g++) {
    const seed = 500000 + sc * 10000 + g * 17 + 5;
    ENG.loadScenario(sc, { mode: "hotseat", seed });
    ctrl.resetMatchState();
    const progress = GAMES_PER_SCENARIO > 1 ? g / (GAMES_PER_SCENARIO - 1) : 1;
    const tStart = sc === 1 ? 1.25 : 0.95;
    const tEnd = sc === 1 ? 0.58 : 0.50;
    const temp = tStart * (1 - progress) + tEnd * progress;

    const openSig = [];
    let steps = 0;
    while (!ENG.state.ended && steps < MAX_STEPS_PER_GAME) {
      const r = ctrl.step(ENG, temp, true);
      if (r.failedExec) grand.failedExecs++;
      if (r.kind) {
        scStat.actionCounts[r.kind] = (scStat.actionCounts[r.kind] || 0) + 1;
        grand.actionCounts[r.kind] = (grand.actionCounts[r.kind] || 0) + 1;
        if (openSig.length < 3) openSig.push(`${r.side[0]}:${r.kind}${r.moveTag ? "(" + r.moveTag + ")" : ""}`);
      }
      if (r.moveTag) {
        scStat.moveTagCounts[r.moveTag] = (scStat.moveTagCounts[r.moveTag] || 0) + 1;
        grand.moveTagCounts[r.moveTag] = (grand.moveTagCounts[r.moveTag] || 0) + 1;
      }
      if (r.leaderName) {
        grand.leaderSkillCounts[r.leaderName] = (grand.leaderSkillCounts[r.leaderName] || 0) + 1;
      }
      steps++;
    }

    const lr = sc <= 3 ? 0.018 : 0.013;
    ctrl.learnFromCompletedMatch(ENG, { lr, gamma: 0.965, entBeta: 0.012, l2: 0.00025 });

    const st = ENG.state;
    grand.totalGames++;
    const qKey = g < GAMES_PER_SCENARIO * 0.25 ? "q1" : g >= GAMES_PER_SCENARIO * 0.75 ? "q4" : "mid";

    if (st.winner === "red") {
      scStat.redWins++;
      grand.redWins++;
      scStat.quarters[qKey].red++;
    } else if (st.winner === "kmt") {
      scStat.kmtWins++;
      grand.kmtWins++;
      scStat.quarters[qKey].kmt++;
    } else {
      scStat.draws++;
      grand.draws++;
      scStat.quarters[qKey].draw++;
    }

    if (st.ended) {
      scStat.naturalEnds++;
      grand.naturalEnds++;
      if (st.actionCount <= 12) {
        scStat.quickBlowouts++;
        grand.quickBlowouts++;
      }
    } else {
      scStat.capEnds++;
      grand.capEnds++;
    }

    const endTag = classifyEnd(st);
    scStat.endReasonCounts[endTag] = (scStat.endReasonCounts[endTag] || 0) + 1;
    grand.endReasonCounts[endTag] = (grand.endReasonCounts[endTag] || 0) + 1;

    scStat.sumActions += st.actionCount;
    grand.sumActions += st.actionCount;
    scStat.sumVpRed += st.vp.red || 0;
    scStat.sumVpKmt += st.vp.kmt || 0;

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

    scStat.fullWipesByRed += s.fullColorWipes.red || 0;
    scStat.fullWipesByKmt += s.fullColorWipes.kmt || 0;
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
    if (s.airbaseAssaults) {
      grand.airbaseAssaultsBreakdown.redRegular += s.airbaseAssaults.redRegular || 0;
      grand.airbaseAssaultsBreakdown.redSplit += s.airbaseAssaults.redSplit || 0;
      grand.airbaseAssaultsBreakdown.blackGuerrilla += s.airbaseAssaults.blackGuerrilla || 0;
    }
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
  scStat.derived = {
    redWinPct: +((scStat.redWins / GAMES_PER_SCENARIO) * 100).toFixed(1),
    kmtWinPct: +((scStat.kmtWins / GAMES_PER_SCENARIO) * 100).toFixed(1),
    drawPct: +((scStat.draws / GAMES_PER_SCENARIO) * 100).toFixed(1),
    q1RedPct: +((scStat.quarters.q1.red / Math.max(1, GAMES_PER_SCENARIO * 0.25)) * 100).toFixed(0),
    q4RedPct: +((scStat.quarters.q4.red / Math.max(1, GAMES_PER_SCENARIO * 0.25)) * 100).toFixed(0),
    avgAct: +(scStat.sumActions / GAMES_PER_SCENARIO).toFixed(1),
    capPct: +((scStat.capEnds / GAMES_PER_SCENARIO) * 100).toFixed(1),
    blankTrapPct: scStat.reconHitReal + scStat.reconHitBlank > 0
      ? +((scStat.reconHitBlank / (scStat.reconHitReal + scStat.reconHitBlank)) * 100).toFixed(1)
      : 0,
    actionEntropy: +shannonEntropy(scStat.actionCounts).toFixed(2),
    openingUniqueLate30: Object.keys(scStat.lateOpeningSeqs).length,
    avgVpRed: +(scStat.sumVpRed / GAMES_PER_SCENARIO).toFixed(2),
    avgVpKmt: +(scStat.sumVpKmt / GAMES_PER_SCENARIO).toFixed(2),
    elapsedSec: Number(elapsed),
  };
  scenarioSummaries.push(scStat);

  const ckptPath = path.join(OUT_DIR, `v2_ckpt_sc${String(sc).padStart(2, "0")}_g${sc * GAMES_PER_SCENARIO}.json`);
  fs.writeFileSync(ckptPath, JSON.stringify(ctrl.serializeAll()), "utf8");

  const topEnds = Object.entries(scStat.endReasonCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k, v]) => `${k}${v}`)
    .join(" ");
  console.log(
    `[劇本 ${String(sc).padStart(2, "0")} ${scObj.code}] 紅${scStat.derived.redWinPct}%:藍${scStat.derived.kmtWinPct}%:和${scStat.derived.drawPct}% ` +
      `(前25紅${scStat.derived.q1RedPct}%→後25紅${scStat.derived.q4RedPct}%) | 均動${scStat.derived.avgAct} 截斷${scStat.derived.capPct}% ` +
      `| 野戰${scStat.battles} 陣亡將${scStat.leadersKia} 斬毛${scStat.maoFallen}/斬蔣${scStat.chiangFallen} | 終局:[${topEnds}] (${elapsed}s)`
  );
}

const totalSec = ((Date.now() - t0) / 1000).toFixed(2);
const outSummary = {
  generatedAt: new Date().toISOString(),
  edition: "v2.0_minimalist_whitebox_gen1",
  gamesPerScenario: GAMES_PER_SCENARIO,
  totalGames: grand.totalGames,
  totalElapsedSec: Number(totalSec),
  grandTotals: grand,
  scenarioSummaries,
  finalWhiteBox: {
    red: ctrl.brains.red.describeWhiteBox(),
    kmt: ctrl.brains.kmt.describeWhiteBox(),
  },
};

fs.writeFileSync(path.join(OUT_DIR, "v2_curriculum_1200_summary.json"), JSON.stringify(outSummary, null, 2), "utf8");

console.log(`\n=== 完成！第二版極簡新規白箱 1,200 局耗時 ${totalSec}s ===`);
console.log(
  `總勝率：紅 ${((grand.redWins / grand.totalGames) * 100).toFixed(1)}% ｜ 藍 ${((grand.kmtWins / grand.totalGames) * 100).toFixed(1)}% ｜ 和 ${((grand.draws / grand.totalGames) * 100).toFixed(1)}%`
);
console.log(
  `自然分勝負：${grand.naturalEnds} 局 ｜ 220 動截斷：${grand.capEnds} 局 (${((grand.capEnds / grand.totalGames) * 100).toFixed(1)}%) ｜ 總野戰：${grand.battlesTotal} ｜ 總陣亡將領：${grand.leadersKiaTotal} ｜ 斬毛 ${grand.maoFallen} ／ 斬蔣 ${grand.chiangFallen}`
);
