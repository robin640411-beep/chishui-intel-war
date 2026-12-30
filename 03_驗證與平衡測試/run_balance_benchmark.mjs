#!/usr/bin/env node
/**
 * 《赤水情報戰》十二劇本批次自我對弈平衡與行動覆蓋率基準測試 (run_balance_benchmark.mjs)
 */
import fs from "fs";

const WEB = "/Users/robin/Documents/中國之命運/赤水情報戰/02_線上網頁版";
globalThis.window = globalThis;

eval(fs.readFileSync(`${WEB}/game_data.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/engine.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/whitebox_weights.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/ai_commander.js`, "utf8"));

const gamesPerSc = Number(process.argv[2]) || 20;
const modeLabel = process.argv[3] || "tom"; // tom | base | mixed

const AI = globalThis.IntelAI;
if (AI.resetTacticStats) AI.resetTacticStats();
if (modeLabel === "base" || modeLabel === "rule") {
  AI.setCore("red", "base");
  AI.setCore("kmt", "base");
} else if (modeLabel === "mixed") {
  AI.setCore("red", "tom");
  AI.setCore("kmt", "base");
} else {
  AI.setCore("red", "tom");
  AI.setCore("kmt", "tom");
}

console.log(`=== 《赤水情報戰》十二劇本平衡基準（每劇本 ${gamesPerSc} 局・核心：${modeLabel}） ===`);

const totalActionsByType = {};
let grandRed = 0, grandKmt = 0, grandDraw = 0;
let grandWipes = 0, grandBattles = 0, grandSI = 0, grandVforI = 0;
const grandAirAssault = { total: 0, redRegular: 0, redSplit: 0, blackGuerrilla: 0 };
const grandAirCap = { total: 0, byHex: {} };
const rows = [];

for (let sc = 1; sc <= 12; sc++) {
  let redW = 0, kmtW = 0, drawW = 0;
  let sumAct = 0, sumWipe = 0, sumBat = 0, sumRecon = 0, sumHit = 0;
  for (let i = 0; i < gamesPerSc; i++) {
    const eng = new globalThis.IntelEngineClass();
    eng.loadScenario(sc, { mode: "fast", seed: 7000 + sc * 1000 + i });
    let guard = 0;
    while (!eng.state.ended && guard < 160) {
      AI.step(eng);
      guard++;
    }
    const st = eng.state;
    const w = st.winner || (st.vp.red > st.vp.kmt ? "red" : st.vp.kmt > st.vp.red ? "kmt" : "draw");
    if (w === "red") redW++;
    else if (w === "kmt") kmtW++;
    else drawW++;

    sumAct += st.actionCount;
    sumWipe += st.stats.fullColorWipes.red + st.stats.fullColorWipes.kmt;
    sumBat += st.stats.battlesFought;
    sumRecon += st.stats.reconTotal.red + st.stats.reconTotal.kmt;
    sumHit += st.stats.reconHits.red + st.stats.reconHits.kmt;
    grandSI += st.stats.siTriggered;
    grandVforI += st.stats.vforiTriggered;
    if (st.stats.airbaseAssaults) {
      grandAirAssault.total += st.stats.airbaseAssaults.total;
      grandAirAssault.redRegular += st.stats.airbaseAssaults.redRegular;
      grandAirAssault.redSplit += st.stats.airbaseAssaults.redSplit;
      grandAirAssault.blackGuerrilla += st.stats.airbaseAssaults.blackGuerrilla;
    }
    if (st.stats.airbasesCaptured) {
      grandAirCap.total += st.stats.airbasesCaptured.total;
      for (const [hx, cnt] of Object.entries(st.stats.airbasesCaptured.byHex || {})) {
        grandAirCap.byHex[hx] = (grandAirCap.byHex[hx] || 0) + cnt;
      }
    }
    for (const [k, v] of Object.entries(st.stats.actionsByType)) {
      totalActionsByType[k] = (totalActionsByType[k] || 0) + v;
    }
  }
  grandRed += redW;
  grandKmt += kmtW;
  grandDraw += drawW;
  grandWipes += sumWipe;
  grandBattles += sumBat;

  const scObj = globalThis.INTEL_GAME_DATA.scenarios.find((s) => s.num === sc);
  const rPct = Math.round((redW / gamesPerSc) * 100);
  const kPct = Math.round((kmtW / gamesPerSc) * 100);
  const hitPct = sumRecon > 0 ? Math.round((sumHit / sumRecon) * 100) : 0;
  rows.push({ sc, code: scObj.code, redW, kmtW, drawW, rPct, kPct, avgAct: (sumAct / gamesPerSc).toFixed(1), wipes: sumWipe, battles: sumBat, hitPct });
  console.log(
    `  #${String(sc).padStart(2, "0")} ${scObj.code.padEnd(4)} | 紅 ${String(rPct).padStart(3)}% : 藍 ${String(kPct).padStart(3)}% (和${drawW}) | 均動 ${(
      sumAct / gamesPerSc
    ).toFixed(1)} | 偵查命中 ${hitPct}% | 全色清場 ${sumWipe} | 野戰 ${sumBat}`
  );
}

const totalGames = 12 * gamesPerSc;
console.log("\n=== 總結統計 ===");
console.log(
  `總局數 ${totalGames}｜紅勝 ${grandRed}（${Math.round((grandRed / totalGames) * 100)}%）｜藍勝 ${grandKmt}（${Math.round(
    (grandKmt / totalGames) * 100
  )}%）｜和局 ${grandDraw}`
);
console.log(`全色清場總次 ${grandWipes}｜山地野戰總次 ${grandBattles}｜奪權觸發 ${grandSI}｜爭權觸發 ${grandVforI}`);
console.log("紅軍強攻機場統計：", grandAirAssault);
console.log("紅軍攻克並癱瘓機場統計：", grandAirCap);
console.log("各類行動觸發總數：", totalActionsByType);
if (AI.tacticCounts) console.log("主動心理干擾戰術觸發總數：", AI.tacticCounts);
