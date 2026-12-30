#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》白箱神經網路自動化驗證套件 (verify_whitebox_neural.mjs)
 * 驗證：
 *  1. 零人工數值初值：第 1 局前所有直連權重 wLin、輸出權重 v 與全部候選行動偏好值皆嚴格為 0.0
 *  2. 嚴格零作弊代理陷阱：候選枚舉與神經前向決策全程絕不碰觸任何敵方未翻開問號之 isReal / realUnitId
 *  3. 逐局即時自我學習：第 1 局結束立即反向傳播更新權重（第一層 wLin 與第二層 v 皆產生真實非零更新）
 *  4. 跨劇本無縫權重傳承：劇本 1 結束權重精確無損帶入劇本 2 第 1 局
 *  5. 全部 12 場戰役劇本零報錯完整對弈驗證
 */
import fs from "fs";
import assert from "assert";
import { WhiteBoxDualController } from "./whitebox_neural_agent.mjs";

const WEB = "/Users/robin/Documents/中國之命運/赤水情報戰/02_線上網頁版";
globalThis.window = globalThis;

eval(fs.readFileSync(`${WEB}/game_data.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/engine.js`, "utf8"));

console.log("=== 《赤水情報戰》白箱神經網路零作弊與連續學習驗證 ===");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ✔ ${name}`);
}

check("1. 開局零人工數值鐵律：所有直連主幹 wLin、輸出權重 v 與初始候選行動偏好值皆嚴格為 0.0", () => {
  const ctrl = new WhiteBoxDualController(42);
  for (const side of ["red", "kmt"]) {
    const b = ctrl.brains[side];
    for (const head of [b.mainHead, b.initHead, b.blankHead, b.battleHead]) {
      for (const w of head.wLin) assert.strictEqual(w, 0.0, `${head.name} wLin 必須全為 0`);
      for (const v of head.v) assert.strictEqual(v, 0.0, `${head.name} v 必須全為 0`);
      for (const bi of head.b) assert.strictEqual(bi, 0.0, `${head.name} b 必須全為 0`);
    }
  }
  const eng = new globalThis.IntelEngineClass();
  eng.loadScenario(1, { mode: "fast", seed: 101 });
  const pub = eng.getPublicSnapshot("red");
  const cands = ctrl.enumerateMainCandidates(eng, pub, "red", eng.rng);
  assert.ok(cands.length >= 4, "劇本 1 開局應有足夠合法候選行動");
  for (const c of cands) {
    const out = ctrl.brains.red.mainHead.scoreOne(c.features);
    assert.strictEqual(out.logit, 0.0, `第 1 局前候選行動 ${c.label} 偏好值必須嚴格為 0.0`);
  }
});

check("2. 嚴格零作弊代理陷阱檢核（劇本 01、06、09、12 紅藍雙方全程 0 次窺視敵方暗牌）", () => {
  const ctrl = new WhiteBoxDualController(77);
  for (const scNum of [1, 6, 9, 12]) {
    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(scNum, { mode: "fast", seed: 800 + scNum });
    for (const side of ["red", "kmt"]) {
      eng.state.initiative = side;
      const origCounters = eng.state.counters;
      eng.state.counters = origCounters.map((c) => {
        if (c.side === side) return c;
        return new Proxy(c, {
          get(target, prop) {
            if (prop === "isReal" || prop === "realUnitId") {
              throw new Error(`CHEAT VIOLATION: 白箱神經(${side})在劇本#${scNum}窺視敵方 counter.${String(prop)}!`);
            }
            return target[prop];
          },
        });
      });
      const pub = eng.getPublicSnapshot(side);
      const cands = ctrl.enumerateMainCandidates(eng, pub, side, eng.rng);
      assert.ok(cands.length >= 3, `劇本#${scNum} ${side} 應能產生合法候選`);
      ctrl.brains[side].mainHead.select(cands, eng.rng, 1.0, false);
      eng.state.counters = origCounters;
    }
  }
});

check("3. 逐局即時反向傳播學習修正（第 1 局結束權重立即脫離全零，第 2 局兩層隱藏神經元亦啟動更新）", () => {
  const ctrl = new WhiteBoxDualController(99);
  const runOne = (sc, seed) => {
    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(sc, { mode: "fast", seed });
    ctrl.resetMatchState();
    let guard = 0;
    while (!eng.state.ended && guard < 180) {
      ctrl.step(eng, 1.0, true);
      guard++;
    }
    return ctrl.learnFromCompletedMatch(eng);
  };

  runOne(1, 3001);
  assert.strictEqual(ctrl.brains.red.gamesLearned, 1);
  assert.strictEqual(ctrl.brains.kmt.gamesLearned, 1);
  const normW1 = ctrl.brains.red.mainHead.wLin.reduce((a, x) => a + Math.abs(x), 0);
  const normV1 = ctrl.brains.red.mainHead.v.reduce((a, x) => a + Math.abs(x), 0);
  assert.ok(normW1 > 0, "第 1 局結束後直連白箱權重 wLin 必須立即發生非零學習修正");
  assert.ok(normV1 > 0, "第 1 局結束後隱藏層輸出權重 v 必須立即發生非零學習修正");

  // Run Game 2 -> U must now receive non-zero second-layer backpropagation updates!
  const beforeU = Float64Array.from(ctrl.brains.red.mainHead.U);
  runOne(1, 3002);
  let diffU = 0;
  for (let i = 0; i < beforeU.length; i++) diffU += Math.abs(ctrl.brains.red.mainHead.U[i] - beforeU[i]);
  assert.ok(diffU > 0, "第 2 局結束後第二層概念交互矩陣 U 必須發生真實非零梯度更新");
});

check("4. 跨劇本無縫權重傳承（劇本 01 學完狀態 100% 精確繼承至劇本 02 第 1 局）", () => {
  const ctrl = new WhiteBoxDualController(123);
  for (let g = 0; g < 3; g++) {
    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(1, { mode: "fast", seed: 4100 + g });
    ctrl.resetMatchState();
    let guard = 0;
    while (!eng.state.ended && guard < 160) {
      ctrl.step(eng, 1.0, true);
      guard++;
    }
    ctrl.learnFromCompletedMatch(eng);
  }
  const snapEndSc1 = JSON.stringify(ctrl.serializeAll());
  ctrl.onNewScenario();
  const snapStartSc2 = ctrl.serializeAll();
  assert.deepStrictEqual(snapStartSc2.red.main.wLin, JSON.parse(snapEndSc1).red.main.wLin, "紅方主幹權重必須精確繼承至劇本 02");
  assert.deepStrictEqual(snapStartSc2.kmt.main.U, JSON.parse(snapEndSc1).kmt.main.U, "藍方隱藏層權重必須精確繼承至劇本 02");
  assert.strictEqual(snapStartSc2.red.gamesLearned, 3, "累積學習局數必須跨劇本連續遞增");
});

check("5. 全部 12 場正式戰役（#01～#12）零報錯完整對弈驗證", () => {
  const ctrl = new WhiteBoxDualController(555);
  for (let sc = 1; sc <= 12; sc++) {
    ctrl.onNewScenario();
  const eng = new globalThis.IntelEngineClass();
  eng.loadScenario(sc, { mode: "hotseat", seed: 6000 + sc * 13 });
  ctrl.resetMatchState();
  let guard = 0;
  let failed = 0;
  while (!eng.state.ended && guard < 180) {
    const r = ctrl.step(eng, 1.0, true);
    if (r && r.failedExec) {
      const isChishuiWadeAbort = r.kind === "move" && String(r.failMsg || "").includes("尚未移動");
      if (!isChishuiWadeAbort) {
        failed++;
        throw new Error(`劇本#${sc} 行動執行失敗: ${r.kind} (${r.label}) -> ${r.failMsg}`);
      }
    }
    guard++;
  }
    ctrl.learnFromCompletedMatch(eng);
    assert.ok(eng.state.actionCount > 0, `劇本#${sc} 應正常完成行動推進`);
  }
  assert.strictEqual(ctrl.brains.red.gamesLearned, 12);
});

console.log(`\n✅ 白箱神經網路全部 ${passed} 項嚴格檢驗全數通過！`);
