#!/usr/bin/env node
/**
 * 《赤水情報戰》電腦對手零作弊隔離測試 (verify_zero_cheat.mjs)
 * 嚴格驗證：
 *  1. getPublicSnapshot(viewerSide) 徹底移除敵方問號之 isReal / realUnitId 與未暴露敵軍之真實座標 hex。
 *  2. 電腦對手在決策評估期間（enumerateCandidates / estimateEnemyCounterRealProb）若觸碰敵方未翻開問號之隱藏欄位立即拋錯！
 */
import fs from "fs";
import assert from "assert";

const WEB = "/Users/robin/Documents/中國之命運/赤水情報戰/02_線上網頁版";
globalThis.window = globalThis;

eval(fs.readFileSync(`${WEB}/game_data.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/engine.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/whitebox_weights.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/ai_commander.js`, "utf8"));

const ENG = globalThis.IntelEngine;
const AI = globalThis.IntelAI;

console.log("=== 《赤水情報戰》零作弊嚴格隔離驗證 ===");

let checks = 0;

for (const scNum of [1, 3, 6, 12]) {
  ENG.loadScenario(scNum, { mode: "fast", seed: 500 + scNum });

  for (const viewer of ["red", "kmt"]) {
    const pub = ENG.getPublicSnapshot(viewer);

    // 1. Public snapshot must NEVER expose enemy isReal / realUnitId / speed move-cost or hidden hex
    for (const ec of pub.enemyCountersPublic) {
      assert.strictEqual("isReal" in ec, false, "Public snapshot leaked enemy isReal!");
      assert.strictEqual("realUnitId" in ec, false, "Public snapshot leaked enemy realUnitId!");
      assert.strictEqual("lastMoveCost" in ec, false, "Public snapshot must NOT expose enemy lastMoveCost for speed deduction!");
    }
    for (const eu of pub.enemyUnitsPublic) {
      if (!eu.revealed) {
        assert.strictEqual(eu.hex, null, "Public snapshot leaked hidden enemy unit hex!");
      }
    }

    // 2. Proxy-trap enemy counters inside eng.state.counters during AI enumeration!
    const origCounters = ENG.state.counters;
    let cheatViolations = 0;
    ENG.state.counters = origCounters.map((c) => {
      if (c.side === viewer) return c;
      return new Proxy(c, {
        get(target, prop) {
          if (prop === "isReal" || prop === "realUnitId") {
            cheatViolations++;
            throw new Error(`CHEAT DETECTED: AI (${viewer}) accessed enemy counter.${String(prop)}!`);
          }
          return target[prop];
        },
      });
    });

    ENG.state.initiative = viewer;
    for (const core of ["base", "tom", "tom2", "psych", "foresight"]) {
      AI.setCore(viewer, core);
      const doc = AI.doctrineBySide[viewer];
      const cands = AI.enumerateCandidates(ENG, pub, viewer, doc, core);
      assert.ok(Array.isArray(cands) && cands.length > 0, `Sc#${scNum} ${viewer}/${core} must produce candidates`);
      checks++;
    }

    // 3. Also verify 5-generation War Room Advisor consultation under strict Proxy trap!
    const advRes = AI.consultAdvisors(ENG, viewer, ["base", "tom", "tom2", "psych", "foresight"]);
    assert.strictEqual(advRes.ok, true, `Sc#${scNum} ${viewer} consultAdvisors must succeed`);
    assert.strictEqual(advRes.opinions.length, 5, `Sc#${scNum} ${viewer} consultAdvisors must return all 5 opinions`);
    checks++;

    ENG.state.counters = origCounters;
    assert.strictEqual(cheatViolations, 0, "Zero cheat violations required!");
  }
}

console.log(`✅ 全部 ${checks} 組零作弊隔離測試（含 Proxy 陷阱封鎖）零洩漏全數通過！`);
