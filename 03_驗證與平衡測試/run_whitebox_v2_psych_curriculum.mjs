#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第四代「以真亂假・人類心理戰」1,200 局跨四代聯盟訓練 ＋ 960 局 4×4 跨四代總錦標賽
 *
 * 訓練編排（12 劇本 × 100 局 ＝ 1,200 局，全零白紙起步、嚴格零作弊）：
 *  - 每關 60 局：四代紅 對 四代藍（雙邊互相練習「以真亂假」與「識破以真亂假」）
 *  - 每關 20 局：直接踢館凍結之三代反反讀心宗師腦（10 局四代紅打三代藍 ＋ 10 局三代紅打四代藍）
 *  - 每關 10 局：踢館凍結之二代一階讀心腦（紅藍各 5 局）
 *  - 每關 10 局：踢館凍結之一代直覺白箱腦（紅藍各 5 局）
 *
 * 練成後自動跑滿「4×4 跨四代凍結總錦標賽」（16 組紅藍配對 × 60 局 ＝ 960 局，涵蓋全部 12 劇本），
 * 並精準追蹤「以真亂假」四大招在實戰中的勝率、觸發次數、對手誤掃假厚霧次數與白箱條件權重！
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
import { WhiteBoxV2PsychDualController } from "./whitebox_v2_psych_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const GEN1_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_runs", "v2_ckpt_sc12_g1200.json");
const GEN2_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom_runs", "v2_tom_ckpt_sc12_g1200.json");
const GEN3_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom2_runs", "v2_tom2_ckpt_sc12_g1200.json");
const OUT_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_psych_runs");
fs.mkdirSync(OUT_DIR, { recursive: true });

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const gen1Snap = JSON.parse(fs.readFileSync(GEN1_CKPT, "utf8"));
const gen2Snap = JSON.parse(fs.readFileSync(GEN2_CKPT, "utf8"));
const gen3Snap = JSON.parse(fs.readFileSync(GEN3_CKPT, "utf8"));

const GAMES_PER_SCENARIO = Number(process.argv[2]) || 100;
const TOURNEY_GAMES_PER_SC = Number(process.argv[3]) || 5; // 5 × 12 = 60 局／組，16 組共 960 局
const MAX_STEPS_PER_GAME = 220;

const gen4Ctrl = new WhiteBoxV2PsychDualController(gen1Snap, gen2Snap, gen3Snap, 202777);
const gen3Frozen = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 33333);
gen3Frozen.loadAll(gen3Snap);
const gen2Frozen = new WhiteBoxV2ToMDualController(gen1Snap, 22222);
gen2Frozen.loadAll(gen2Snap);
const gen1Frozen = new WhiteBoxV2DualController(11111);
gen1Frozen.loadAll(gen1Snap);

const t0 = Date.now();
console.log(`=== 《赤水情報戰》第四代「以真亂假・人類心理戰」12 劇本 × ${GAMES_PER_SCENARIO} 局跨四代聯盟訓練啟動 ===`);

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
  vsGen3Games: 0,
  vsGen2Games: 0,
  vsGen1Games: 0,
  redWins: 0,
  kmtWins: 0,
  draws: 0,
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
  failedExecs: 0,
  endReasonCounts: {},
  psychStats: {
    redPredTotal: 0,
    redPredTop1: 0,
    redPredTop3: 0,
    kmtPredTotal: 0,
    kmtPredTop1: 0,
    kmtPredTop3: 0,
    usesByKind: {
      lone_real_infiltrate: { red: 0, kmt: 0 },
      reverse_feint: { red: 0, kmt: 0 },
      heavy_bait: { red: 0, kmt: 0 },
      bold_danger_zone: { red: 0, kmt: 0 },
    },
    // 統計「有用過以真亂假之對局」的勝率對照「沒用過之對局」
    gamesWithPsych: { red: { games: 0, wins: 0 }, kmt: { games: 0, wins: 0 } },
    gamesWithoutPsych: { red: { games: 0, wins: 0 }, kmt: { games: 0, wins: 0 } },
  },
};

const scenarioSummaries = [];

for (let sc = 1; sc <= 12; sc++) {
  if (sc > 1) gen4Ctrl.onNewScenario();
  const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
  const scStart = Date.now();
  const scStat = {
    sc,
    code: scObj.code,
    title: scObj.title,
    redWins: 0,
    kmtWins: 0,
    draws: 0,
    capEnds: 0,
    sumActions: 0,
    battles: 0,
    maoFallen: 0,
    chiangFallen: 0,
    psychUses: { red: 0, kmt: 0 },
    endReasonCounts: {},
  };

  for (let g = 0; g < GAMES_PER_SCENARIO; g++) {
    const seed = 910000 + sc * 10000 + g * 29 + 13;
    ENG.loadScenario(sc, { mode: "hotseat", seed });

    const slot = g % 10;
    let modeTag = "g4_vs_g4";
    let redCtrl = gen4Ctrl;
    let kmtCtrl = gen4Ctrl;
    let redLearn = true;
    let kmtLearn = true;

    if (slot === 6) {
      modeTag = "g4r_vs_g3k";
      redCtrl = gen4Ctrl;
      kmtCtrl = gen3Frozen;
      redLearn = true;
      kmtLearn = false;
      grand.vsGen3Games++;
    } else if (slot === 7) {
      modeTag = "g3r_vs_g4k";
      redCtrl = gen3Frozen;
      kmtCtrl = gen4Ctrl;
      redLearn = false;
      kmtLearn = true;
      grand.vsGen3Games++;
    } else if (slot === 8) {
      if (Math.floor(g / 10) % 2 === 0) {
        modeTag = "g4r_vs_g2k";
        redCtrl = gen4Ctrl;
        kmtCtrl = gen2Frozen;
        redLearn = true;
        kmtLearn = false;
      } else {
        modeTag = "g2r_vs_g4k";
        redCtrl = gen2Frozen;
        kmtCtrl = gen4Ctrl;
        redLearn = false;
        kmtLearn = true;
      }
      grand.vsGen2Games++;
    } else if (slot === 9) {
      if (Math.floor(g / 10) % 2 === 0) {
        modeTag = "g4r_vs_g1k";
        redCtrl = gen4Ctrl;
        kmtCtrl = gen1Frozen;
        redLearn = true;
        kmtLearn = false;
      } else {
        modeTag = "g1r_vs_g4k";
        redCtrl = gen1Frozen;
        kmtCtrl = gen4Ctrl;
        redLearn = false;
        kmtLearn = true;
      }
      grand.vsGen1Games++;
    } else {
      grand.selfPlayGames++;
    }

    gen4Ctrl.resetMatchState();
    if (redCtrl !== gen4Ctrl) redCtrl.resetMatchState();
    if (kmtCtrl !== gen4Ctrl) kmtCtrl.resetMatchState();

    const progress = GAMES_PER_SCENARIO > 1 ? g / (GAMES_PER_SCENARIO - 1) : 1;
    const tStart = sc === 1 ? 1.25 : 0.95;
    const tEnd = sc === 1 ? 0.58 : 0.50;
    const temp = tStart * (1 - progress) + tEnd * progress;

    let redUsedPsych = false;
    let kmtUsedPsych = false;
    let steps = 0;

    while (!ENG.state.ended && steps < MAX_STEPS_PER_GAME) {
      let r;
      if (modeTag === "g4_vs_g4") {
        r = gen4Ctrl.step(ENG, temp, true);
      } else {
        r = stepCrossGenControllers(ENG, redCtrl, kmtCtrl, {
          redTemp: redLearn ? temp : 0.55,
          kmtTemp: kmtLearn ? temp : 0.55,
          redRecord: redLearn,
          kmtRecord: kmtLearn,
        });
      }
      if (r && r.failedExec) grand.failedExecs++;
      if (r && r.psychKind) {
        grand.psychStats.usesByKind[r.psychKind][r.side]++;
        scStat.psychUses[r.side]++;
        if (r.side === "red") redUsedPsych = true;
        else kmtUsedPsych = true;
      }
      if (r && r.predEval && modeTag === "g4_vs_g4") {
        const pe = r.predEval;
        if (pe.predictorSide === "red") {
          grand.psychStats.redPredTotal++;
          if (pe.hitTop1) grand.psychStats.redPredTop1++;
          if (pe.hitTop3) grand.psychStats.redPredTop3++;
        } else {
          grand.psychStats.kmtPredTotal++;
          if (pe.hitTop1) grand.psychStats.kmtPredTop1++;
          if (pe.hitTop3) grand.psychStats.kmtPredTop3++;
        }
      }
      steps++;
    }

    const lr = sc <= 3 ? 0.018 : 0.013;
    const { redReward, kmtReward } = computeV2Rewards(ENG);
    const updOpts = { lr, gamma: 0.965, entBeta: 0.012, l2: 0.00025 };
    if (redLearn) gen4Ctrl.brains.red.updateFromEpisode(redReward, updOpts);
    else gen4Ctrl.brains.red.resetEpisode();
    if (kmtLearn) gen4Ctrl.brains.kmt.updateFromEpisode(kmtReward, updOpts);
    else gen4Ctrl.brains.kmt.resetEpisode();

    const st = ENG.state;
    grand.totalGames++;
    if (redLearn) {
      const bucket = redUsedPsych ? grand.psychStats.gamesWithPsych.red : grand.psychStats.gamesWithoutPsych.red;
      bucket.games++;
      if (st.winner === "red") bucket.wins++;
    }
    if (kmtLearn) {
      const bucket = kmtUsedPsych ? grand.psychStats.gamesWithPsych.kmt : grand.psychStats.gamesWithoutPsych.kmt;
      bucket.games++;
      if (st.winner === "kmt") bucket.wins++;
    }

    if (st.winner === "red") {
      scStat.redWins++;
      grand.redWins++;
    } else if (st.winner === "kmt") {
      scStat.kmtWins++;
      grand.kmtWins++;
    } else {
      scStat.draws++;
      grand.draws++;
    }
    if (st.ended) grand.naturalEnds++;
    else {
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
    grand.reconTotal += (s.reconTotal.red || 0) + (s.reconTotal.kmt || 0);
    grand.reconHitReal += (s.realsRevealed.red || 0) + (s.realsRevealed.kmt || 0);
    grand.reconHitBlank += (s.blanksSwept.red || 0) + (s.blanksSwept.kmt || 0);
    grand.fullWipesByRed += s.fullColorWipes.red || 0;
    grand.fullWipesByKmt += s.fullColorWipes.kmt || 0;

    const kiaList = st.deadLeaders ? [...st.deadLeaders] : [];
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
    grand.airbaseAssaults += (s.airbaseAssaults && s.airbaseAssaults.total) || 0;
    grand.airbasesCaptured += (s.airbasesCaptured && s.airbasesCaptured.total) || 0;
  }

  const elapsed = ((Date.now() - scStart) / 1000).toFixed(2);
  scenarioSummaries.push(scStat);
  fs.writeFileSync(
    path.join(OUT_DIR, `v2_psych_ckpt_sc${String(sc).padStart(2, "0")}_g${sc * GAMES_PER_SCENARIO}.json`),
    JSON.stringify(gen4Ctrl.serializeAll()),
    "utf8"
  );
  console.log(
    `[劇本 ${String(sc).padStart(2, "0")} ${scObj.code}] 紅${scStat.redWins}%:藍${scStat.kmtWins}%:和${scStat.draws}% ` +
      `| 均動${(scStat.sumActions / GAMES_PER_SCENARIO).toFixed(1)} | 斬毛${scStat.maoFallen}/斬蔣${scStat.chiangFallen} ` +
      `| 以真亂假(紅${scStat.psychUses.red}/藍${scStat.psychUses.kmt}) (${elapsed}s)`
  );
}

const trainSec = ((Date.now() - t0) / 1000).toFixed(2);
console.log(`\n=== 四代 1,200 局訓練完成（${trainSec}s），緊接啟動 4×4 跨四代凍結總錦標賽（16 組 × ${TOURNEY_GAMES_PER_SC * 12} 局 ＝ ${TOURNEY_GAMES_PER_SC * 12 * 16} 局）===`);

// ==================== 4×4 跨四代凍結總錦標賽 ====================
const tTourney0 = Date.now();
const pool = [
  { id: "gen1", label: "一代直覺白箱", ctrl: gen1Frozen },
  { id: "gen2", label: "二代一階讀心", ctrl: gen2Frozen },
  { id: "gen3", label: "三代二階反反", ctrl: gen3Frozen },
  { id: "gen4", label: "四代以真亂假", ctrl: gen4Ctrl },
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
      psychUsesRed: 0,
      psychUsesKmt: 0,
      psychByKindRed: { lone_real_infiltrate: 0, reverse_feint: 0, heavy_bait: 0, bold_danger_zone: 0 },
      psychByKindKmt: { lone_real_infiltrate: 0, reverse_feint: 0, heavy_bait: 0, bold_danger_zone: 0 },
      byScenario: {},
    };
    for (let sc = 1; sc <= 12; sc++) {
      rec.byScenario[sc] = { red: 0, kmt: 0, draw: 0 };
      for (let g = 0; g < TOURNEY_GAMES_PER_SC; g++) {
        const seed = 960000 + sc * 1000 + g * 41;
        ENG.loadScenario(sc, { mode: "hotseat", seed });
        rEnt.ctrl.resetMatchState();
        if (kEnt.ctrl !== rEnt.ctrl) kEnt.ctrl.resetMatchState();
        let steps = 0;
        while (!ENG.state.ended && steps < MAX_STEPS_PER_GAME) {
          const r = stepCrossGenControllers(ENG, rEnt.ctrl, kEnt.ctrl, {
            redTemp: 0.55,
            kmtTemp: 0.55,
            redRecord: false,
            kmtRecord: false,
          });
          if (r && r.psychKind) {
            if (r.side === "red") {
              rec.psychUsesRed++;
              rec.psychByKindRed[r.psychKind]++;
            } else {
              rec.psychUsesKmt++;
              rec.psychByKindKmt[r.psychKind]++;
            }
          }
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
      `  [總錦標賽] 紅【${rEnt.label}】 對 藍【${kEnt.label}】 => 紅 ${rec.redWinPct}% : 藍 ${rec.kmtWinPct}% : 和 ${rec.drawPct}% | 均動 ${rec.avgAct} | 斬毛${rec.maoFallen}/斬蔣${rec.chiangFallen} | 以真亂假(紅${rec.psychUsesRed}/藍${rec.psychUsesKmt})`
    );
  }
}

const tourneySec = ((Date.now() - tTourney0) / 1000).toFixed(2);
const totalSec = ((Date.now() - t0) / 1000).toFixed(2);
const outSummary = {
  generatedAt: new Date().toISOString(),
  edition: "v2.1_minimalist_whitebox_psych_gen4",
  gamesPerScenario: GAMES_PER_SCENARIO,
  totalGames: grand.totalGames,
  trainElapsedSec: Number(trainSec),
  tourneyElapsedSec: Number(tourneySec),
  totalElapsedSec: Number(totalSec),
  grandTotals: grand,
  scenarioSummaries,
  tournament,
  finalWhiteBox: {
    red: gen4Ctrl.brains.red.describeWhiteBox(),
    kmt: gen4Ctrl.brains.kmt.describeWhiteBox(),
  },
};

fs.writeFileSync(path.join(OUT_DIR, "v2_psych_curriculum_1200_summary.json"), JSON.stringify(outSummary, null, 2), "utf8");
console.log(`\n=== 第四代「以真亂假」全套實驗完成！訓練 ${trainSec}s ＋ 總錦標賽 ${tourneySec}s ＝ ${totalSec}s ===`);
