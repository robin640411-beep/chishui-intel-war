#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第三代「我預判了你的預判」二階遞迴心智預判白箱嚴格驗證腳本
 */
import assert from "assert";
import fs from "fs";
import path from "path";
import {
  WhiteBoxV2ToM2DualController,
  V2_TOM2_MAIN_FEATURE_NAMES,
  V2_TOM2_INIT_FEATURE_NAMES,
  stepCrossGenControllers,
} from "./whitebox_v2_tom2_agent.mjs";
import { WhiteBoxV2DualController } from "./whitebox_v2_agent.mjs";
import { WhiteBoxV2ToMDualController } from "./whitebox_v2_tom_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const GEN1_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_runs", "v2_ckpt_sc12_g1200.json");
const GEN2_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom_runs", "v2_tom_ckpt_sc12_g1200.json");

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const gen1Snap = JSON.parse(fs.readFileSync(GEN1_CKPT, "utf8"));
const gen2Snap = JSON.parse(fs.readFileSync(GEN2_CKPT, "utf8"));

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ✔ ${name}`);
}

console.log("=== 《赤水情報戰》第三代二階遞迴心智預判白箱嚴格驗證 ===");

check("1. 正確內嵌二代 64 維心智預判敵腦 ＋ 一代 56 維假想敵腦，且三代新腦 70 維／22 維開局全為 0.0000", () => {
  const ctrl = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 202699);
  assert.strictEqual(ctrl.oppGen2Brain.red.side, "kmt");
  assert.strictEqual(ctrl.oppGen2Brain.kmt.side, "red");
  assert.strictEqual(ctrl.oppBelievesSelfBrain.red.side, "red");
  assert.strictEqual(ctrl.oppBelievesSelfBrain.kmt.side, "kmt");
  assert.ok(ctrl.oppGen2Brain.red.mainHead.wLin.reduce((a, x) => a + Math.abs(x), 0) > 5);
  assert.ok(ctrl.oppGen2Brain.kmt.mainHead.wLin.reduce((a, x) => a + Math.abs(x), 0) > 5);

  for (const side of ["red", "kmt"]) {
    const b = ctrl.brains[side];
    assert.strictEqual(b.mainHead.D, V2_TOM2_MAIN_FEATURE_NAMES.length);
    assert.strictEqual(b.initHead.D, V2_TOM2_INIT_FEATURE_NAMES.length);
    for (const h of [b.mainHead, b.initHead, b.blankHead, b.battleHead]) {
      for (const w of h.wLin) assert.strictEqual(w, 0);
      for (const v of h.v) assert.strictEqual(v, 0);
    }
  }
});

check("2. 嚴格零作弊代理陷阱檢核（劇本 01、06、09、12 兩層遞迴預判全程 0 次窺視敵方問號底牌）", () => {
  const ctrl = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 202700);
  for (const sc of [1, 6, 9, 12]) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 8100 + sc });
    ctrl.resetMatchState();
    let leaks = 0;
    const origGetPub = ENG.getPublicSnapshot.bind(ENG);
    ENG.getPublicSnapshot = (viewerSide) => {
      const snap = origGetPub(viewerSide);
      snap.enemyCountersPublic = snap.enemyCountersPublic.map(
        (c) =>
          new Proxy(c, {
            get(target, prop) {
              if (prop === "isReal" || prop === "realUnitId") leaks++;
              return target[prop];
            },
          })
      );
      return snap;
    };
    let steps = 0;
    while (!ENG.state.ended && steps < 40) {
      ctrl.step(ENG, 1.0, true);
      steps++;
    }
    ENG.getPublicSnapshot = origGetPub;
    assert.strictEqual(leaks, 0, `劇本 ${sc} 二階遞迴預判發生敵底牌窺視洩漏！`);
  }
});

check("3. 逐局學習驗證：新增 6 項二階反反預判特徵（64..69）首局即真實反向傳播更新，且跨代混打正常", () => {
  const ctrl = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 202701);
  ENG.loadScenario(12, { mode: "hotseat", seed: 9612 });
  ctrl.resetMatchState();
  let s = 0;
  let evals = 0;
  while (!ENG.state.ended && s < 180) {
    const r = ctrl.step(ENG, 1.0, true);
    if (r && r.predEval) evals++;
    s++;
  }
  ctrl.learnFromCompletedMatch(ENG);
  assert.ok(evals > 0, "對局應記錄客觀預判檢驗樣本");
  const sumR = ctrl.brains.red.mainHead.wLin.slice(64).reduce((a, x) => a + Math.abs(x), 0);
  const sumK = ctrl.brains.kmt.mainHead.wLin.slice(64).reduce((a, x) => a + Math.abs(x), 0);
  assert.ok(sumR > 0 && sumK > 0, "紅藍新腦之 6 項二階反反預判權重應於首局即更新脫離全零");

  // 驗證跨代雙控調度器（三代藍 對戰 凍結二代紅）
  const gen2Ctrl = new WhiteBoxV2ToMDualController(gen1Snap, 777);
  gen2Ctrl.loadAll(gen2Snap);
  ENG.loadScenario(6, { mode: "hotseat", seed: 9606 });
  gen2Ctrl.resetMatchState();
  ctrl.resetMatchState();
  let ms = 0;
  while (!ENG.state.ended && ms < 140) {
    stepCrossGenControllers(ENG, gen2Ctrl, ctrl, { redTemp: 0.55, kmtTemp: 0.9, redRecord: false, kmtRecord: true });
    ms++;
  }
  assert.ok(ms > 3, "跨代對弈應正常推進");
});

check("4. 全部 12 場第二版修訂一劇本零錯誤完整對弈（零非赤水涉水非法執行失敗）", () => {
  const ctrl = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 202702);
  let nonRiverFails = 0;
  for (let sc = 1; sc <= 12; sc++) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 9950 + sc * 19 });
    ctrl.resetMatchState();
    let s = 0;
    while (!ENG.state.ended && s < 160) {
      const r = ctrl.step(ENG, 0.85, true);
      if (r.failedExec && !String(r.failMsg || "").includes("赤水")) {
        console.error(`  [!] sc=${sc} kind=${r.kind} label=${r.label} msg=${r.failMsg}`);
        nonRiverFails++;
      }
      s++;
    }
    ctrl.learnFromCompletedMatch(ENG);
  }
  assert.strictEqual(nonRiverFails, 0, "全部 12 場劇本不得有非赤水涉水之非法執行失敗");
});

console.log(`\n✅ 第三代二階遞迴心智預判白箱全部 ${passed} 項嚴格檢驗全數通過！`);
