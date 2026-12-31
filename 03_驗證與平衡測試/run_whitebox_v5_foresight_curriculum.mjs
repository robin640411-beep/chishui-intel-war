#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第五代「遠見佈局・兩階段分層前瞻」1,200 局跨五代聯盟訓練 ＋ 跨代實戰評測
 *
 * 訓練編排（12 劇本 × 100 局 ＝ 1,200 局，全零白紙起步、嚴格零作弊）：
 *  - 每關 55 局：五代紅 對 五代藍（雙邊共演化長遠佈局、三步厚霧連招與空間卡位）
 *  - 每關 20 局：踢館凍結之四代以真亂假腦（紅藍各 10 局）
 *  - 每關 15 局：踢館凍結之三代反反陽謀腦（紅 8 局 ＋ 藍 7 局）
 *  - 每關 10 局：踢館凍結之二代一階讀心腦（紅藍各 5 局）
 *
 * 練成後自動跑「凍結五代內戰行為體檢（60 局）」＋「五代踢館一代至四代跨代對抗賽（各 48 局，共 192 局）」，
 * 精準量化比較移動率、蓋牌率、掃雷率、空間佈局與跨代勝率！
 */
import fs from "fs";
import path from "path";
import { WhiteBoxV2DualController } from "./whitebox_v2_agent.mjs";
import { WhiteBoxV2ToMDualController } from "./whitebox_v2_tom_agent.mjs";
import {
  WhiteBoxV2ToM2DualController,
  stepCrossGenControllers,
  computeV2Rewards,
} from "./whitebox_v2_tom2_agent.mjs";
import { WhiteBoxV2PsychDualController } from "./whitebox_v2_psych_agent.mjs";
import { WhiteBoxV5ForesightDualController, V5_PILLAR_NAMES } from "./whitebox_v5_foresight_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const GEN1_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_runs", "v2_ckpt_sc12_g1200.json");
const GEN2_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom_runs", "v2_tom_ckpt_sc12_g1200.json");
const GEN3_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom2_runs", "v2_tom2_ckpt_sc12_g1200.json");
const GEN4_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_psych_runs", "v2_psych_ckpt_sc12_g1200.json");
const OUT_DIR = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v5_foresight_runs");
fs.mkdirSync(OUT_DIR, { recursive: true });

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const gen1Snap = JSON.parse(fs.readFileSync(GEN1_CKPT, "utf8"));
const gen2Snap = JSON.parse(fs.readFileSync(GEN2_CKPT, "utf8"));
const gen3Snap = JSON.parse(fs.readFileSync(GEN3_CKPT, "utf8"));
const gen4Snap = JSON.parse(fs.readFileSync(GEN4_CKPT, "utf8"));

const GAMES_PER_SCENARIO = Number(process.argv[2]) || 120; // 兩輪合計：每輪 60 局 × 2 輪 ＝ 每關 120 局（總計 1,440 局，克服單輪遺忘並讓評論家全程校準！）
const PASSES = 2;
const GAMES_PER_PASS = Math.max(10, Math.floor(GAMES_PER_SCENARIO / PASSES));
const MAX_STEPS_PER_GAME = 220;

const gen5Ctrl = new WhiteBoxV5ForesightDualController(gen1Snap, gen2Snap, gen3Snap, 202888);
const gen4Frozen = new WhiteBoxV2PsychDualController(gen1Snap, gen2Snap, gen3Snap, 44444);
gen4Frozen.loadAll(gen4Snap);
const gen3Frozen = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 33333);
gen3Frozen.loadAll(gen3Snap);
const gen2Frozen = new WhiteBoxV2ToMDualController(gen1Snap, 22222);
gen2Frozen.loadAll(gen2Snap);
const gen1Frozen = new WhiteBoxV2DualController(11111);
gen1Frozen.loadAll(gen1Snap);

const t0 = Date.now();
console.log(`=== 《赤水情報戰》第五代「遠見佈局・兩階段分層前瞻」12 劇本 × ${GAMES_PER_SCENARIO} 局聯盟訓練啟動 ===`);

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
  sumActions: 0,
  battlesTotal: 0,
  reconTotal: 0,
  reconHitReal: 0,
  reconHitBlank: 0,
  leadersKiaTotal: 0,
  maoFallen: 0,
  chiangFallen: 0,
  airbasesCaptured: 0,
  failedExecs: 0,
  endReasonCounts: {},
  v5Metrics: {
    pillarPicks: { red: [0, 0, 0, 0, 0], kmt: [0, 0, 0, 0, 0] },
    chokeMoves: { red: 0, kmt: 0 },
    postHideEscapes: { red: 0, kmt: 0 },
    flankSpreads: { red: 0, kmt: 0 },
    combosUnlocked: { red: 0, kmt: 0 },
    valueMseSum: { red: 0, kmt: 0 },
    valueMseCnt: { red: 0, kmt: 0 },
  },
};

const scenarioSummaries = [];

for (let pass = 1; pass <= PASSES; pass++) {
  console.log(`\n--- 第 ${pass} / ${PASSES} 輪全十二劇本巡迴訓練（每關 ${GAMES_PER_PASS} 局） ---`);
  for (let sc = 1; sc <= 12; sc++) {
    if (sc > 1 || pass > 1) gen5Ctrl.onNewScenario();
    const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
    const scStart = Date.now();
    const scStat =
      pass === 1
        ? {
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
            endReasonCounts: {},
          }
        : scenarioSummaries[sc - 1];

    for (let g = 0; g < GAMES_PER_PASS; g++) {
      const globalProg = ((pass - 1) * 12 * GAMES_PER_PASS + (sc - 1) * GAMES_PER_PASS + g) / (PASSES * 12 * GAMES_PER_PASS);
      const temp = 1.05 - 0.30 * globalProg; // 1.05 -> 0.75
      const lr = 0.020 - 0.008 * globalProg;

      // 嚴格紅藍完全對稱雙輪聯盟配對：
      //  - 第 1 輪（基礎成形期）：60% 內戰 ＋ 20% 對戰二代（紅藍各半）＋ 20% 對戰四代（紅藍各半），防止紅方零起點遭三代單邊碾壓產生習得無助！
      //  - 第 2 輪（宗師精煉期）：40% 內戰 ＋ 30% 對戰三代稱王腦（紅藍嚴格各半）＋ 30% 對戰四代心理腦（紅藍嚴格各半）！
      let redCtrl = gen5Ctrl;
      let kmtCtrl = gen5Ctrl;
      let trainRed = true;
      let trainKmt = true;
      const mod = g % 10;
      if (pass === 1) {
        if (mod === 6) { kmtCtrl = gen2Frozen; trainKmt = false; }
        else if (mod === 7) { redCtrl = gen2Frozen; trainRed = false; }
        else if (mod === 8) { kmtCtrl = gen4Frozen; trainKmt = false; }
        else if (mod === 9) { redCtrl = gen4Frozen; trainRed = false; }
      } else {
        if (mod === 4) { kmtCtrl = gen3Frozen; trainKmt = false; }
        else if (mod === 5) { redCtrl = gen3Frozen; trainRed = false; }
        else if (mod === 6) { kmtCtrl = gen4Frozen; trainKmt = false; }
        else if (mod === 7) { redCtrl = gen4Frozen; trainRed = false; }
        else if (mod === 8) { kmtCtrl = gen3Frozen; trainKmt = false; }
        else if (mod === 9) { redCtrl = gen3Frozen; trainRed = false; }
      }

      ENG.loadScenario(sc, { mode: "fast", seed: 500000 + pass * 100000 + sc * 1000 + g });
    gen5Ctrl.resetMatchState();
    if (redCtrl !== gen5Ctrl) redCtrl.resetMatchState();
    if (kmtCtrl !== gen5Ctrl) kmtCtrl.resetMatchState();

    let guard = 0;
    while (!ENG.state.ended && guard < MAX_STEPS_PER_GAME) {
      const res =
        redCtrl === kmtCtrl
          ? gen5Ctrl.step(ENG, temp, true)
          : stepCrossGenControllers(ENG, redCtrl, kmtCtrl, {
              redTemp: trainRed ? temp : 0.85,
              kmtTemp: trainKmt ? temp : 0.85,
              recordRed: trainRed,
              recordKmt: trainKmt,
            });
      if (res && res.failedExec && !String(res.failMsg || "").includes("涉水")) grand.failedExecs++;
      if (res && res.side && res.pillar !== undefined) {
        const s = res.side;
        if ((s === "red" && trainRed) || (s === "kmt" && trainKmt)) {
          grand.v5Metrics.pillarPicks[s][res.pillar]++;
          if (res.isChokeMove) grand.v5Metrics.chokeMoves[s]++;
          if (res.isPostHideEscape) grand.v5Metrics.postHideEscapes[s]++;
          if (res.isFlankSpread) grand.v5Metrics.flankSpreads[s]++;
          if (res.comboUnlocked >= 0.6) grand.v5Metrics.combosUnlocked[s]++;
        }
      }
      guard++;
    }

    const { redReward, kmtReward } = computeV2Rewards(ENG);
    if (trainRed) {
      const upR = gen5Ctrl.brains.red.updateFromEpisode(redReward, { lr, gamma: 0.965, entBeta: 0.014, l2: 0.00025 });
      if (upR.value && upR.value.mse > 0) {
        grand.v5Metrics.valueMseSum.red += upR.value.mse;
        grand.v5Metrics.valueMseCnt.red++;
      }
    }
    if (trainKmt) {
      const upK = gen5Ctrl.brains.kmt.updateFromEpisode(kmtReward, { lr, gamma: 0.965, entBeta: 0.014, l2: 0.00025 });
      if (upK.value && upK.value.mse > 0) {
        grand.v5Metrics.valueMseSum.kmt += upK.value.mse;
        grand.v5Metrics.valueMseCnt.kmt++;
      }
    }

    const st = ENG.state;
    const endCat = classifyEnd(st);
    grand.totalGames++;
    grand.endReasonCounts[endCat] = (grand.endReasonCounts[endCat] || 0) + 1;
    scStat.endReasonCounts[endCat] = (scStat.endReasonCounts[endCat] || 0) + 1;

    if (st.ended) grand.naturalEnds++;
    else {
      grand.capEnds++;
      scStat.capEnds++;
    }
    if (st.winner === "red") {
      grand.redWins++;
      scStat.redWins++;
    } else if (st.winner === "kmt") {
      grand.kmtWins++;
      scStat.kmtWins++;
    } else {
      grand.draws++;
      scStat.draws++;
    }

    grand.sumActions += st.actionCount;
    scStat.sumActions += st.actionCount;
    grand.battlesTotal += st.stats.battlesFought || 0;
    scStat.battles += st.stats.battlesFought || 0;
    grand.reconTotal += (st.stats.reconTotal.red || 0) + (st.stats.reconTotal.kmt || 0);
    grand.reconHitReal += (st.stats.realsRevealed.red || 0) + (st.stats.realsRevealed.kmt || 0);
    grand.reconHitBlank += (st.stats.blanksSwept.red || 0) + (st.stats.blanksSwept.kmt || 0);
    grand.leadersKiaTotal += st.deadLeaders ? st.deadLeaders.size : 0;
    if (endCat === "毛澤東覆滅") {
      grand.maoFallen++;
      scStat.maoFallen++;
    }
    if (endCat === "蔣中正覆滅") {
      grand.chiangFallen++;
      scStat.chiangFallen++;
    }
    grand.airbasesCaptured += (st.stats.airbasesCaptured && st.stats.airbasesCaptured.total) || 0;
  }

  if (pass === PASSES) {
    const ckptPath = path.join(OUT_DIR, `v5_foresight_ckpt_sc${String(sc).padStart(2, "0")}_g${sc * GAMES_PER_SCENARIO}.json`);
    fs.writeFileSync(ckptPath, JSON.stringify(gen5Ctrl.serializeAll()), "utf8");
  }
  const scSec = ((Date.now() - scStart) / 1000).toFixed(1);
  if (pass === 1) scenarioSummaries.push(scStat);
  if (pass === PASSES || sc % 4 === 0) {
    console.log(
      `[P${pass} Sc#${String(sc).padStart(2, "0")} ${scObj.code}] 累計紅:${scStat.redWins} 藍:${scStat.kmtWins} 和:${scStat.draws} (截斷:${scStat.capEnds}) | 野戰:${scStat.battles} | 毛/蔣:${scStat.maoFallen}/${scStat.chiangFallen} (${scSec}s)`
    );
  }
  }
}

// ==================== 練後凍結評測：1) 五代內戰行為體檢 (60 局) ====================
console.log("\n=== 階段二：凍結五代內戰行為體檢（12 劇本 × 5 局 ＝ 60 局，溫度 0.90） ===");
const behaviorAudit = {
  games: 0,
  redWins: 0,
  kmtWins: 0,
  draws: 0,
  sumActions: 0,
  battles: 0,
  perSide: {
    red: { decisions: 0, hideAvail: 0, hidePick: 0, moveAvail: 0, movePick: 0, reconAvail: 0, reconPick: 0, recallPick: 0, chokeMoves: 0, postHideEsc: 0, flankSpreads: 0, pillars: [0, 0, 0, 0, 0], actions: {} },
    kmt: { decisions: 0, hideAvail: 0, hidePick: 0, moveAvail: 0, movePick: 0, reconAvail: 0, reconPick: 0, recallPick: 0, chokeMoves: 0, postHideEsc: 0, flankSpreads: 0, pillars: [0, 0, 0, 0, 0], actions: {} },
  },
  perScenario: [],
};

for (let sc = 1; sc <= 12; sc++) {
  let sr = 0, sk = 0, sd = 0;
  for (let g = 0; g < 5; g++) {
    ENG.loadScenario(sc, { mode: "fast", seed: 880000 + sc * 100 + g });
    gen5Ctrl.resetMatchState();
    let guard = 0;
    while (!ENG.state.ended && guard < MAX_STEPS_PER_GAME) {
      const st = ENG.state;
      if (!st.battle && !st.pendingBlankReturn && !st.pendingInitiative) {
        const side = st.initiative;
        const pub = ENG.getPublicSnapshot(side);
        const { candidates } = gen5Ctrl.enumerateV5ForesightCandidates(ENG, pub, side, ENG.rng);
        const seen = new Set(candidates.map((c) => c.kind));
        const ps = behaviorAudit.perSide[side];
        ps.decisions++;
        if (seen.has("hide")) ps.hideAvail++;
        if (seen.has("move")) ps.moveAvail++;
        if (seen.has("recon") || seen.has("air_recon") || seen.has("infiltrate")) ps.reconAvail++;
        const r = gen5Ctrl.step(ENG, 0.9, false);
        ps.actions[r.kind] = (ps.actions[r.kind] || 0) + 1;
        if (r.pillar !== undefined) ps.pillars[r.pillar]++;
        if (r.kind === "hide") ps.hidePick++;
        if (r.kind === "recall_blank") ps.recallPick++;
        if (r.kind === "move") ps.movePick++;
        if (r.kind === "recon" || r.kind === "air_recon" || r.kind === "infiltrate") ps.reconPick++;
        if (r.isChokeMove) ps.chokeMoves++;
        if (r.isPostHideEscape) ps.postHideEsc++;
        if (r.isFlankSpread) ps.flankSpreads++;
      } else {
        gen5Ctrl.step(ENG, 0.9, false);
      }
      guard++;
    }
    behaviorAudit.games++;
    behaviorAudit.sumActions += ENG.state.actionCount;
    behaviorAudit.battles += ENG.state.stats.battlesFought || 0;
    if (ENG.state.winner === "red") { sr++; behaviorAudit.redWins++; }
    else if (ENG.state.winner === "kmt") { sk++; behaviorAudit.kmtWins++; }
    else { sd++; behaviorAudit.draws++; }
  }
  behaviorAudit.perScenario.push({ sc, red: sr, kmt: sk, draw: sd });
}

for (const s of ["red", "kmt"]) {
  const ps = behaviorAudit.perSide[s];
  console.log(
    `[五代凍結 ${s === "red" ? "紅方" : "藍方"}] 移動:${((ps.movePick / ps.decisions) * 100).toFixed(1)}% | 可蓋牌時蓋牌:${(
      (ps.hidePick / Math.max(1, ps.hideAvail)) * 100
    ).toFixed(1)}% (含示牌收空:${ps.recallPick}次) | 可掃雷時掃雷:${((ps.reconPick / Math.max(1, ps.reconAvail)) * 100).toFixed(
      1
    )}% | 卡橋:${ps.chokeMoves} 佈霧脫身:${ps.postHideEsc} 兩翼展開:${ps.flankSpreads}`
  );
  console.log(
    "  五大支柱占比: " +
      V5_PILLAR_NAMES.map((nm, i) => `${nm}=${((ps.pillars[i] / ps.decisions) * 100).toFixed(1)}%`).join(" | ")
  );
}
console.log(
  `[五代凍結 60 局總平衡] 紅勝 ${behaviorAudit.redWins} (${((behaviorAudit.redWins / 60) * 100).toFixed(1)}%) | 藍勝 ${
    behaviorAudit.kmtWins
  } (${((behaviorAudit.kmtWins / 60) * 100).toFixed(1)}%) | 截斷 ${behaviorAudit.draws} (${((behaviorAudit.draws / 60) * 100).toFixed(
    1
  )}%) | 均動 ${(behaviorAudit.sumActions / 60).toFixed(1)}`
);

// ==================== 階段三：五代踢館一代～四代凍結對抗賽（各 48 局，共 192 局） ====================
console.log("\n=== 階段三：五代遠見白箱 跨代實戰踢館賽（每對手 12 劇本 × 雙方各執紅藍 2 局 ＝ 48 局） ===");
const opponents = [
  { id: "gen1", name: "一代直覺(56維)", ctrl: gen1Frozen },
  { id: "gen2", name: "二代讀心(64維)", ctrl: gen2Frozen },
  { id: "gen3", name: "三代陽謀(70維)", ctrl: gen3Frozen },
  { id: "gen4", name: "四代心理(76維)", ctrl: gen4Frozen },
];

const crossGenArena = {};
for (const opp of opponents) {
  let v5W = 0, oppW = 0, dr = 0;
  let v5RedW = 0, v5KmtW = 0;
  for (let sc = 1; sc <= 12; sc++) {
    for (let rep = 0; rep < 2; rep++) {
      // (A) 五代執紅 vs 對手執藍
      ENG.loadScenario(sc, { mode: "fast", seed: 950000 + sc * 100 + rep * 2 });
      gen5Ctrl.resetMatchState();
      opp.ctrl.resetMatchState();
      let g1 = 0;
      while (!ENG.state.ended && g1 < MAX_STEPS_PER_GAME) {
        stepCrossGenControllers(ENG, gen5Ctrl, opp.ctrl, { redTemp: 0.85, kmtTemp: 0.85, recordRed: false, recordKmt: false });
        g1++;
      }
      if (ENG.state.winner === "red") { v5W++; v5RedW++; }
      else if (ENG.state.winner === "kmt") oppW++;
      else dr++;

      // (B) 對手執紅 vs 五代執藍
      ENG.loadScenario(sc, { mode: "fast", seed: 950000 + sc * 100 + rep * 2 + 1 });
      gen5Ctrl.resetMatchState();
      opp.ctrl.resetMatchState();
      let g2 = 0;
      while (!ENG.state.ended && g2 < MAX_STEPS_PER_GAME) {
        stepCrossGenControllers(ENG, opp.ctrl, gen5Ctrl, { redTemp: 0.85, kmtTemp: 0.85, recordRed: false, recordKmt: false });
        g2++;
      }
      if (ENG.state.winner === "kmt") { v5W++; v5KmtW++; }
      else if (ENG.state.winner === "red") oppW++;
      else dr++;
    }
  }
  crossGenArena[opp.id] = {
    name: opp.name,
    games: 48,
    v5Wins: v5W,
    oppWins: oppW,
    draws: dr,
    v5WinRatePct: Number(((v5W / 48) * 100).toFixed(1)),
    v5AsRedWins: v5RedW,
    v5AsKmtWins: v5KmtW,
  };
  console.log(
    `  五代遠見 vs ${opp.name}：五代勝 ${v5W} (${((v5W / 48) * 100).toFixed(1)}%) ｜ 對手勝 ${oppW} (${((oppW / 48) * 100).toFixed(
      1
    )}%) ｜ 和 ${dr} （五代執紅 ${v5RedW}/24、執藍 ${v5KmtW}/24）`
  );
}

const totalSec = ((Date.now() - t0) / 1000).toFixed(1);
const summary = {
  version: "v2.2_foresight_gen5",
  elapsedSeconds: Number(totalSec),
  grand,
  scenarioSummaries,
  behaviorAudit,
  crossGenArena,
  finalWhiteBox: {
    red: gen5Ctrl.brains.red.describeWhiteBox(),
    kmt: gen5Ctrl.brains.kmt.describeWhiteBox(),
  },
};

const sumPath = path.join(OUT_DIR, "v5_foresight_curriculum_1200_summary.json");
fs.writeFileSync(sumPath, JSON.stringify(summary, null, 2), "utf8");
console.log(`\n✅ 第五代遠見佈局千二局聯盟訓練 ＋ 跨代實戰評測全數完成！總耗時 ${totalSec} 秒，存檔：${sumPath}`);
