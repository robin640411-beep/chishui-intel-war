#!/usr/bin/env node
// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》四代白箱神經網路凍結權重網頁版匯出腳本 (export_whitebox_web_weights.mjs)
 * 將一代直覺（56維）、二代一階讀心（64維）、三代二階反反陽謀（70維）與四代心理以真亂假（76維）
 * 全部四套千二局實戰凍結存檔壓縮精簡（四位小數）匯出至 02_線上網頁版/whitebox_weights.js
 */
import fs from "fs";
import path from "path";

const ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰";
const TEST_DIR = path.join(ROOT, "03_驗證與平衡測試");
const OUT_JS = path.join(ROOT, "02_線上網頁版", "whitebox_weights.js");

const SOURCES = {
  v2_base: path.join(TEST_DIR, "whitebox_v2_runs", "v2_ckpt_sc12_g1200.json"),
  v2_tom: path.join(TEST_DIR, "whitebox_v2_tom_runs", "v2_tom_ckpt_sc12_g1200.json"),
  v2_tom2: path.join(TEST_DIR, "whitebox_v2_tom2_runs", "v2_tom2_ckpt_sc12_g1200.json"),
  v2_psych: path.join(TEST_DIR, "whitebox_v2_psych_runs", "v2_psych_ckpt_sc12_g1200.json"),
};

function roundArr(arr) {
  return Array.from(arr || []).map((x) => {
    const v = Math.round(Number(x) * 10000) / 10000;
    return Object.is(v, -0) ? 0 : v;
  });
}

function slimHead(h) {
  return {
    D: h.D,
    H: h.H,
    wLin: roundArr(h.wLin),
    v: roundArr(h.v),
    b: roundArr(h.b),
    U: roundArr(h.U),
  };
}

function slimBrain(b) {
  return {
    side: b.side,
    version: b.version,
    gamesLearned: b.gamesLearned || 1200,
    main: slimHead(b.main),
    init: slimHead(b.init),
    blank: slimHead(b.blank),
    battle: slimHead(b.battle),
  };
}

const payload = {
  meta: {
    builtAt: new Date().toISOString().slice(0, 10),
    sourceGen1: "v2_ckpt_sc12_g1200",
    sourceToM: "v2_tom_ckpt_sc12_g1200",
    sourceToM2: "v2_tom2_ckpt_sc12_g1200",
    sourcePsych: "v2_psych_ckpt_sc12_g1200",
    gamesLearnedPerGen: 1200,
    totalGamesAllFourGens: 4800,
  },
};

for (const [key, fp] of Object.entries(SOURCES)) {
  const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
  payload[key] = {
    red: slimBrain(raw.red),
    kmt: slimBrain(raw.kmt),
  };
}

const out = `// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》四千八百局四代白箱神經網路凍結權重（自動由訓練存檔精簡匯出）
 * 內含全部四代獨立雙腦，支援網頁端紅藍自由混搭對決：
 *  - v2_base ：一代直覺白箱（56 維主戰略 ＋ 16 維奪爭權）
 *  - v2_tom  ：二代一階讀心白箱（64 維主戰略 ＋ 19 維奪爭權）
 *  - v2_tom2 ：三代二階反反陽謀白箱（70 維主戰略 ＋ 22 維奪爭權）
 *  - v2_psych：四代心理以真亂假白箱（76 維主戰略 ＋ 24 維奪爭權）
 */
(function (root) {
  "use strict";
  root.INTEL_WHITEBOX_WEIGHTS = ${JSON.stringify(payload)};
})(typeof window !== "undefined" ? window : globalThis);
`;

fs.writeFileSync(OUT_JS, out, "utf8");
const kb = (fs.statSync(OUT_JS).size / 1024).toFixed(1);
console.log(`Exported 4-generation whitebox weights to ${OUT_JS} (${kb} KB)`);
for (const k of Object.keys(SOURCES)) {
  const r = payload[k].red;
  const b = payload[k].kmt;
  console.log(`  - ${k}: Red main=${r.main.D}x${r.main.H}, init=${r.init.D}x${r.init.H} | Blue main=${b.main.D}x${b.main.H}, init=${b.init.D}x${b.init.H}`);
}
