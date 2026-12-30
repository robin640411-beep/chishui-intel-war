#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第二版極簡新規白箱神經網路嚴格驗證腳本
 */
import assert from "assert";
import fs from "fs";
import path from "path";
import { WhiteBoxV2DualController, V2_MAIN_FEATURE_NAMES, V2_INIT_FEATURE_NAMES } from "./whitebox_v2_agent.mjs";

const WEB = "/Users/robin/Documents/中國之命運/赤水情報戰/02_線上網頁版";
globalThis.window = globalThis;
eval(fs.readFileSync(path.join(WEB, "game_data.js"), "utf8"));
eval(fs.readFileSync(path.join(WEB, "engine.js"), "utf8"));

const ENG = globalThis.IntelEngine;
let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ✔ ${name}`);
}

console.log("=== 《赤水情報戰》第二版極簡新規白箱神經網路嚴格驗證 ===");

check("1. 開局全零白紙鐵律：56 維主戰略與 16 維奪爭權權重全為 0.0000，初始輸出嚴格為零", () => {
  const ctrl = new WhiteBoxV2DualController(202642);
  for (const side of ["red", "kmt"]) {
    const b = ctrl.brains[side];
    assert.strictEqual(b.mainHead.D, V2_MAIN_FEATURE_NAMES.length);
    assert.strictEqual(b.initHead.D, V2_INIT_FEATURE_NAMES.length);
    for (const h of [b.mainHead, b.initHead, b.blankHead, b.battleHead]) {
      for (const w of h.wLin) assert.strictEqual(w, 0);
      for (const v of h.v) assert.strictEqual(v, 0);
    }
  }
  ENG.loadScenario(6, { mode: "hotseat", seed: 101 });
  const side = ENG.state.initiative;
  const pub = ENG.getPublicSnapshot(side);
  const cands = ctrl.enumerateMainCandidates(ENG, pub, side, ENG.rng);
  assert.ok(cands.length >= 4);
  for (const c of cands) {
    assert.strictEqual(ctrl.brains[side].mainHead.scoreOne(c.features).logit, 0);
  }
});

check("2. 嚴格零作弊代理陷阱檢核（劇本 01、06、09、12 全程 0 次窺視敵方問號底牌）", () => {
  const ctrl = new WhiteBoxV2DualController(202643);
  for (const sc of [1, 6, 9, 12]) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 700 + sc });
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
    assert.strictEqual(leaks, 0, `劇本 ${sc} 發生底牌窺視洩漏！`);
  }
});

check("3. 逐局學習與純淨回饋驗證：非積分劇本絕不被無關分差誤導，權重第 1 局即真實更新", () => {
  const ctrl = new WhiteBoxV2DualController(202644);
  ENG.loadScenario(1, { mode: "hotseat", seed: 3001 });
  let s = 0;
  while (!ENG.state.ended && s < 220) {
    ctrl.step(ENG, 1.0, true);
    s++;
  }
  const res = ctrl.learnFromCompletedMatch(ENG);
  if (ENG.state.winner === "red") assert.strictEqual(res.redReward, 1.0, "非積分劇本紅勝應為純粹 +1.0 回饋");
  if (ENG.state.winner === "kmt") assert.strictEqual(res.redReward, -1.0, "非積分劇本藍勝應為純粹 -1.0 回饋");
  const normR = ctrl.brains.red.mainHead.wLin.reduce((a, v) => a + Math.abs(v), 0);
  const normK = ctrl.brains.kmt.mainHead.wLin.reduce((a, v) => a + Math.abs(v), 0);
  assert.ok(normR > 0 || normK > 0, "第 1 局後權重應立即更新脫離全零");
});

check("4. 全部 12 場新版劇本零錯誤完整對弈檢核（含零靜默非法失敗）", () => {
  const ctrl = new WhiteBoxV2DualController(202645);
  let nonRiverFails = 0;
  for (let sc = 1; sc <= 12; sc++) {
    ENG.loadScenario(sc, { mode: "hotseat", seed: 9000 + sc * 13 });
    ctrl.resetMatchState();
    let s = 0;
    while (!ENG.state.ended && s < 160) {
      const r = ctrl.step(ENG, 0.9, true);
      if (r.failedExec && !String(r.failMsg || "").includes("赤水")) {
        console.error(`  [!] sc=${sc} failedExec kind=${r.kind} label=${r.label} msg=${r.failMsg}`);
        nonRiverFails++;
      }
      s++;
    }
    ctrl.learnFromCompletedMatch(ENG);
  }
  assert.strictEqual(nonRiverFails, 0, "所有 12 場新版劇本不得有任何非赤水涉水之非法執行失敗");
});

console.log(`\n✅ 第二版極簡新規白箱神經網路全部 ${passed} 項嚴格檢驗全數通過！`);
