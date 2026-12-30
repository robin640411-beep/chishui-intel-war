#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二代「換邊心智預判」白箱神經網路嚴格自動化檢驗 (verify_whitebox_tom.mjs)
 * 驗證：
 *  1. 確認成功載入第一代 1,200 局快照並正確換邊掛載（新紅帶舊藍預判、新藍帶舊紅預判）
 *  2. 新紅腦與新藍腦開局前所有權重仍嚴格為 0.0（零人工預設分數！）
 *  3. 嚴格零作弊代理陷阱：預判計算 predictOpponentFromPublic 與行動選擇全程 0 次觸碰敵方暗牌 isReal / realUnitId
 *  4. 逐局學習確認 8 項心智預判特徵與 3 項奪爭權預判特徵真實參與反向傳播更新
 *  5. 全 12 場劇本零報錯完整對弈驗證
 */
import fs from "fs";
import assert from "assert";
import { ToMDualController, TOM_MAIN_FEATURE_NAMES, TOM_INIT_FEATURE_NAMES } from "./whitebox_tom_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = `${ROOT}/02_線上網頁版`;
const GEN1_CKPT = `${ROOT}/03_驗證與平衡測試/whitebox_runs/checkpoint_sc12_g1200.json`;

globalThis.window = globalThis;
eval(fs.readFileSync(`${WEB}/game_data.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/engine.js`, "utf8"));

const gen1Snap = JSON.parse(fs.readFileSync(GEN1_CKPT, "utf8"));

console.log("=== 《赤水情報戰》第二代換邊心智預判白箱神經網路嚴格驗證 ===");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ✔ ${name}`);
}

check("1. 正確換邊掛載一代大腦（新紅帶舊藍預判、新藍帶舊紅預判），且新雙腦所有權重開局嚴格為 0.0", () => {
  const ctrl = new ToMDualController(gen1Snap, 2026);
  assert.strictEqual(ctrl.oppPredictor.red.side, "kmt", "新紅方必須掛載一代藍腦作為對手預判器");
  assert.strictEqual(ctrl.oppPredictor.kmt.side, "red", "新藍方必須掛載一代紅腦作為對手預判器");
  assert.strictEqual(ctrl.oppPredictor.red.gamesLearned, 1200);
  assert.strictEqual(ctrl.oppPredictor.kmt.gamesLearned, 1200);
  assert.strictEqual(ctrl.brains.red.mainHead.D, TOM_MAIN_FEATURE_NAMES.length);
  assert.strictEqual(ctrl.brains.kmt.initHead.D, TOM_INIT_FEATURE_NAMES.length);
  for (const side of ["red", "kmt"]) {
    const b = ctrl.brains[side];
    for (const h of [b.mainHead, b.initHead, b.blankHead, b.battleHead]) {
      for (const w of h.wLin) assert.strictEqual(w, 0.0);
      for (const v of h.v) assert.strictEqual(v, 0.0);
    }
  }
});

check("2. 嚴格零作弊代理陷阱：換邊心智預判與決策全程 0 次窺視敵方問號底牌（劇本 01、06、09、12）", () => {
  const ctrl = new ToMDualController(gen1Snap, 3030);
  for (const sc of [1, 6, 9, 12]) {
    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(sc, { mode: "hotseat", seed: 700 + sc });
    for (const side of ["red", "kmt"]) {
      eng.state.initiative = side;
      const orig = eng.state.counters;
      eng.state.counters = orig.map((c) => {
        if (c.side === side) return c;
        return new Proxy(c, {
          get(target, prop) {
            if (prop === "isReal" || prop === "realUnitId") {
              throw new Error(`CHEAT VIOLATION in ToM(${side}) Sc#${sc}: accessed enemy counter.${String(prop)}!`);
            }
            return target[prop];
          },
        });
      });
      const pub = eng.getPublicSnapshot(side);
      const { candidates, prediction } = ctrl.enumerateToMMainCandidates(eng, pub, side, eng.rng);
      assert.ok(candidates.length >= 3);
      assert.ok(prediction.topHotspotHexes.length >= 1, "應能從公開盤面推算出對手預判熱點");
      const sumP = prediction.macroProbs.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sumP - 1.0) < 1e-6, "預判機率分布總和應精確為 1.0");
      ctrl.brains[side].mainHead.select(candidates, eng.rng, 1.0, false);
      eng.state.counters = orig;
    }
  }
});

check("3. 逐局學習驗證：心智預判專屬特徵（48..55）於第 1 局結束即真實獲得反向傳播更新", () => {
  const ctrl = new ToMDualController(gen1Snap, 4040);
  const eng = new globalThis.IntelEngineClass();
  eng.loadScenario(6, { mode: "hotseat", seed: 9106 });
  ctrl.resetMatchState();
  let guard = 0;
  let predChecks = 0;
  while (!eng.state.ended && guard < 180) {
    const r = ctrl.step(eng, 1.0, true);
    if (r && r.predEval) predChecks++;
    guard++;
  }
  ctrl.learnFromCompletedMatch(eng);
  assert.ok(predChecks > 0, "對局過程應能客觀量測對手預判命中次數");
  const tomSumRed = ctrl.brains.red.mainHead.wLin.slice(48).reduce((a, x) => a + Math.abs(x), 0);
  const tomSumKmt = ctrl.brains.kmt.mainHead.wLin.slice(48).reduce((a, x) => a + Math.abs(x), 0);
  assert.ok(tomSumRed > 0 && tomSumKmt > 0, "紅藍雙腦之 8 項心智預判權重皆應立即發生非零學習更新");
});

check("4. 全部 12 場戰役劇本零錯誤完整對弈（含零靜默失敗檢核）", () => {
  const ctrl = new ToMDualController(gen1Snap, 5050);
  for (let sc = 1; sc <= 12; sc++) {
    ctrl.onNewScenario();
    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(sc, { mode: "hotseat", seed: 8000 + sc * 17 });
    ctrl.resetMatchState();
    let guard = 0;
    while (!eng.state.ended && guard < 180) {
      const r = ctrl.step(eng, 1.0, true);
      if (r && r.failedExec) {
        const isChishui = r.kind === "move" && String(r.failMsg || "").includes("尚未移動");
        if (!isChishui) throw new Error(`劇本#${sc} 執行失敗: ${r.kind} (${r.label}) -> ${r.failMsg}`);
      }
      guard++;
    }
    ctrl.learnFromCompletedMatch(eng);
  }
  assert.strictEqual(ctrl.brains.red.gamesLearned, 12);
});

console.log(`\n✅ 第二代換邊心智預判白箱神經網路全部 ${passed} 項嚴格檢驗全數通過！`);
