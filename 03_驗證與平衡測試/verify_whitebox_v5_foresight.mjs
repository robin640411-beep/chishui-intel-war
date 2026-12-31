#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第五代「遠見佈局・兩階段分層前瞻」白箱神經網路嚴格驗證 (verify_whitebox_v5_foresight.mjs)
 */
import fs from "fs";
import path from "path";
import assert from "assert";
import {
  WhiteBoxV5ForesightDualController,
  V5_MAIN_FEATURE_NAMES,
  V5_MACRO_FEATURE_NAMES,
  V5_VALUE_FEATURE_NAMES,
  V5_INIT_FEATURE_NAMES,
} from "./whitebox_v5_foresight_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const gen1Snap = JSON.parse(fs.readFileSync(path.join(ROOT, "03_驗證與平衡測試/whitebox_v2_runs/v2_ckpt_sc12_g1200.json"), "utf8"));
const gen2Snap = JSON.parse(fs.readFileSync(path.join(ROOT, "03_驗證與平衡測試/whitebox_v2_tom_runs/v2_tom_ckpt_sc12_g1200.json"), "utf8"));
const gen3Snap = JSON.parse(fs.readFileSync(path.join(ROOT, "03_驗證與平衡測試/whitebox_v2_tom2_runs/v2_tom2_ckpt_sc12_g1200.json"), "utf8"));

console.log("=== 《赤水情報戰》第五代遠見佈局白箱神經網路嚴格驗證 ===");

// 1. 全零白紙起步鐵律（全六顆決策與評估頭皆嚴格 0.0000）
{
  const ctrl = new WhiteBoxV5ForesightDualController(gen1Snap, gen2Snap, gen3Snap, 5050);
  assert.strictEqual(V5_MAIN_FEATURE_NAMES.length, 90);
  assert.strictEqual(V5_MACRO_FEATURE_NAMES.length, 24);
  assert.strictEqual(V5_VALUE_FEATURE_NAMES.length, 28);
  assert.strictEqual(V5_INIT_FEATURE_NAMES.length, 27);

  for (const side of ["red", "kmt"]) {
    const b = ctrl.brains[side];
    for (const h of [b.macroHead, b.mainHead, b.valueHead, b.initHead, b.blankHead, b.battleHead]) {
      assert.ok(Array.from(h.wLin).every((v) => v === 0), `${side}/${h.name} wLin 必須全為 0.0`);
      assert.ok(Array.from(h.v).every((v) => v === 0), `${side}/${h.name} v 必須全為 0.0`);
      assert.ok(Array.from(h.b).every((v) => v === 0), `${side}/${h.name} b 必須全為 0.0`);
    }
    const zeroVal = b.valueHead.evaluate(new Float64Array(28), false).val;
    assert.strictEqual(zeroVal, 0, "初始白箱局面勝率評估值必須嚴格為 0.0");
  }
  console.log("  ✔ 1. 全零白紙鐵律：90維戰術、24維支柱、28維勝率評估與27維奪爭權開局全為 0.0000");
}

// 2. 嚴格零作弊代理陷阱檢核（劇本 01、06、09、12 全程 0 次窺視敵方問號底牌）
{
  const ctrl = new WhiteBoxV5ForesightDualController(gen1Snap, gen2Snap, gen3Snap, 6060);
  for (const sc of [1, 6, 9, 12]) {
    ENG.loadScenario(sc, { mode: "fast", seed: 700 + sc });
    ctrl.resetMatchState();
    for (const viewer of ["red", "kmt"]) {
      const origCounters = ENG.state.counters;
      let leaks = 0;
      ENG.state.counters = origCounters.map((c) => {
        if (c.side === viewer) return c;
        return new Proxy(c, {
          get(target, prop) {
            if (prop === "isReal" || prop === "realUnitId") {
              leaks++;
              throw new Error(`LEAK DETECTED in v5 (${viewer}): accessed enemy.${String(prop)}`);
            }
            return target[prop];
          },
        });
      });

      ENG.state.initiative = viewer;
      const pub = ENG.getPublicSnapshot(viewer);
      const res = ctrl.enumerateV5ForesightCandidates(ENG, pub, viewer, ENG.rng);
      assert.ok(res.candidates.length > 0 && res.pillarCands.length >= 2, `Sc#${sc} ${viewer} 應產生多個戰略支柱候選`);
      assert.strictEqual(leaks, 0);
      ENG.state.counters = origCounters;
    }
  }
  console.log("  ✔ 2. 嚴格零作弊代理陷阱檢核（劇本 01、06、09、12 空間競速＋2～3步前瞻全程 0 次窺視敵暗牌）");
}

// 3. 首局演員－評論家與分層頭真實反向傳播驗證
{
  const ctrl = new WhiteBoxV5ForesightDualController(gen1Snap, gen2Snap, gen3Snap, 7070);
  ENG.loadScenario(6, { mode: "fast", seed: 777 });
  ctrl.resetMatchState();
  let guard = 0;
  while (!ENG.state.ended && guard < 180) {
    ctrl.step(ENG, 1.0, true);
    guard++;
  }
  ctrl.learnFromCompletedMatch(ENG, { lr: 0.025 });
  const rValNorm = Array.from(ctrl.brains.red.valueHead.wLin).reduce((s, v) => s + Math.abs(v), 0);
  const rMacNorm = Array.from(ctrl.brains.red.macroHead.wLin).reduce((s, v) => s + Math.abs(v), 0);
  const rMainV5Norm = Array.from(ctrl.brains.red.mainHead.wLin.slice(76, 90)).reduce((s, v) => s + Math.abs(v), 0);
  const kValNorm = Array.from(ctrl.brains.kmt.valueHead.wLin).reduce((s, v) => s + Math.abs(v), 0);
  const kMacNorm = Array.from(ctrl.brains.kmt.macroHead.wLin).reduce((s, v) => s + Math.abs(v), 0);
  assert.ok(rValNorm > 0 && kValNorm > 0, `首局後雙方勝率評估頭必須更新 (R=${rValNorm}, K=${kValNorm})`);
  assert.ok(rMacNorm > 0 && kMacNorm > 0, `首局後雙方戰略支柱頭必須更新 (R=${rMacNorm}, K=${kMacNorm})`);
  assert.ok(rMainV5Norm > 0, `首局後五代遠見特徵(76..89)必須真實獲得梯度更新 (norm=${rMainV5Norm})`);
  console.log(
    `  ✔ 3. 首局分層＋評論家學習驗證通過（紅勝率頭=${rValNorm.toFixed(3)}、支柱頭=${rMacNorm.toFixed(3)}、遠見特徵=${rMainV5Norm.toFixed(3)}）`
  );
}

// 4. 全 12 場戰役完整對弈零報錯＋效能測試
{
  const t0 = Date.now();
  const ctrl = new WhiteBoxV5ForesightDualController(gen1Snap, gen2Snap, gen3Snap, 8080);
  let totalSteps = 0;
  let badFails = 0;
  for (let sc = 1; sc <= 12; sc++) {
    ENG.loadScenario(sc, { mode: "fast", seed: 8000 + sc });
    ctrl.resetMatchState();
    let guard = 0;
    while (!ENG.state.ended && guard < 220) {
      const r = ctrl.step(ENG, 1.0, true);
      totalSteps++;
      if (r.failedExec && !String(r.failMsg || "").includes("涉水")) badFails++;
      guard++;
    }
    ctrl.learnFromCompletedMatch(ENG);
  }
  const ms = Date.now() - t0;
  assert.strictEqual(badFails, 0, `不應出現任何非赤水涉水之非法失敗 (badFails=${badFails})`);
  console.log(
    `  ✔ 4. 全 12 場劇本完整對弈零錯誤通過（共 ${totalSteps} 步，耗時 ${(ms / 1000).toFixed(2)} 秒，平均 ${(ms / totalSteps).toFixed(2)} 毫秒／步）`
  );
}

console.log("\n✅ 第五代遠見佈局白箱神經網路全部 4 項嚴格檢驗全數通過！");
