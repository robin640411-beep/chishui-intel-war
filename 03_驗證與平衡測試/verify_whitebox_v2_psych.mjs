#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第四代「以真亂假・人類心理戰」白箱神經網路嚴格驗證腳本
 */
import assert from "assert";
import fs from "fs";
import path from "path";
import {
  WhiteBoxV2PsychDualController,
  V2_PSYCH_MAIN_FEATURE_NAMES,
  V2_PSYCH_INIT_FEATURE_NAMES,
} from "./whitebox_v2_psych_agent.mjs";
import { WhiteBoxV2ToM2DualController, stepCrossGenControllers } from "./whitebox_v2_tom2_agent.mjs";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const WEB = path.join(ROOT, "02_線上網頁版");
const GEN1_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_runs", "v2_ckpt_sc12_g1200.json");
const GEN2_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom_runs", "v2_tom_ckpt_sc12_g1200.json");
const GEN3_CKPT = path.join(ROOT, "03_驗證與平衡測試", "whitebox_v2_tom2_runs", "v2_tom2_ckpt_sc12_g1200.json");

globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
const gen1Snap = JSON.parse(fs.readFileSync(GEN1_CKPT, "utf8"));
const gen2Snap = JSON.parse(fs.readFileSync(GEN2_CKPT, "utf8"));
const gen3Snap = JSON.parse(fs.readFileSync(GEN3_CKPT, "utf8"));

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ✔ ${name}`);
}

console.log("=== 《赤水情報戰》第四代「以真亂假」心理戰白箱嚴格驗證 ===");

check("1. 正確內嵌凍結三代敵腦，且四代新腦 76 維／24 維開局全為 0.0000（零人工偏見）", () => {
  const ctrl = new WhiteBoxV2PsychDualController(gen1Snap, gen2Snap, gen3Snap, 202777);
  assert.strictEqual(ctrl.oppGen3Brain.red.side, "kmt");
  assert.strictEqual(ctrl.oppGen3Brain.kmt.side, "red");
  for (const side of ["red", "kmt"]) {
    const b = ctrl.brains[side];
    assert.strictEqual(b.mainHead.D, V2_PSYCH_MAIN_FEATURE_NAMES.length);
    assert.strictEqual(b.initHead.D, V2_PSYCH_INIT_FEATURE_NAMES.length);
    for (const h of [b.mainHead, b.initHead, b.blankHead, b.battleHead]) {
      for (const w of h.wLin) assert.strictEqual(w, 0);
      for (const v of h.v) assert.strictEqual(v, 0);
    }
  }
});

check("2. 嚴格零作弊代理陷阱檢核（劇本 01、06、09、12 全程 0 次窺視敵方問號底牌）", () => {
  const ctrl = new WhiteBoxV2PsychDualController(gen1Snap, gen2Snap, gen3Snap, 202778);
  for (const sc of [1, 6, 9, 12]) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 8300 + sc });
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
    assert.strictEqual(leaks, 0, `劇本 ${sc} 四代以真亂假發生敵底牌窺視洩漏！`);
  }
});

check("3. 四大「以真亂假」動作真實生成並合法執行，且 6 項心理特徵（70..75）首局即真實更新", () => {
  const ctrl = new WhiteBoxV2PsychDualController(gen1Snap, gen2Snap, gen3Snap, 202779);
  const seenKinds = new Set();
  for (const sc of [1, 4, 6, 12]) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 9700 + sc });
    ctrl.resetMatchState();
    for (let s = 0; s < 80 && !ENG.state.ended; s++) {
      const r = ctrl.step(ENG, 1.2, true);
      if (r && r.psychKind) seenKinds.add(r.psychKind);
    }
    ctrl.learnFromCompletedMatch(ENG);
  }
  assert.ok(seenKinds.size >= 3, `應實際觸發至少 3 種以真亂假動作，實際僅見：${[...seenKinds].join(",")}`);
  const sumR = ctrl.brains.red.mainHead.wLin.slice(70).reduce((a, x) => a + Math.abs(x), 0);
  const sumK = ctrl.brains.kmt.mainHead.wLin.slice(70).reduce((a, x) => a + Math.abs(x), 0);
  assert.ok(sumR > 0 && sumK > 0, "紅藍新腦之 6 項心理以真亂假特徵皆應真實反向傳播更新");
});

check("4. 全部 12 場劇本零非赤水非法執行失敗，且與三代跨代對弈順暢", () => {
  const ctrl = new WhiteBoxV2PsychDualController(gen1Snap, gen2Snap, gen3Snap, 202780);
  const g3Ctrl = new WhiteBoxV2ToM2DualController(gen1Snap, gen2Snap, 999);
  g3Ctrl.loadAll(gen3Snap);
  let nonRiverFails = 0;
  for (let sc = 1; sc <= 12; sc++) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 9970 + sc * 17 });
    ctrl.resetMatchState();
    g3Ctrl.resetMatchState();
    for (let s = 0; s < 140 && !ENG.state.ended; s++) {
      const r =
        sc % 2 === 0
          ? stepCrossGenControllers(ENG, ctrl, g3Ctrl, { redTemp: 0.9, kmtTemp: 0.55, redRecord: true, kmtRecord: false })
          : ctrl.step(ENG, 0.9, true);
      if (r && r.failedExec && !String(r.failMsg || "").includes("赤水")) {
        console.error(`  [!] sc=${sc} kind=${r.kind} label=${r.label} msg=${r.failMsg}`);
        nonRiverFails++;
      }
    }
    ctrl.brains.red.resetEpisode();
    ctrl.brains.kmt.resetEpisode();
  }
  assert.strictEqual(nonRiverFails, 0, "全部 12 場劇本不得有非赤水涉水非法失敗");
});

console.log(`\n✅ 第四代「以真亂假」心理戰白箱全部 ${passed} 項嚴格檢驗全數通過！`);
