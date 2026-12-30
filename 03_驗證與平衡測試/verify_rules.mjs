#!/usr/bin/env node
/**
 * 《赤水情報戰》全套規則不變量與純繁體中文自動化測試 (verify_rules.mjs)
 */
import fs from "fs";
import assert from "assert";

const WEB = "/Users/robin/Documents/中國之命運/赤水情報戰/02_線上網頁版";
globalThis.window = globalThis;

eval(fs.readFileSync(`${WEB}/game_data.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/engine.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/whitebox_weights.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/ai_commander.js`, "utf8"));
eval(fs.readFileSync(`${WEB}/tutorial.js`, "utf8"));

const ENG = globalThis.IntelEngine;
const TUT = globalThis.IntelTutorial;
const DATA = globalThis.INTEL_GAME_DATA;

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`  ✔ ${name}`);
}

console.log("=== 《赤水情報戰》核心規則自動化驗證 ===");

check("1. 四色問號上限公式（≥11→1、6~10→2、≤5→3、黑游擊與白地方保安團固定4）", () => {
  assert.strictEqual(ENG.getUnitQuota({ color: "blue", cubes: 12, isSecurityCorps: false }), 1);
  assert.strictEqual(ENG.getUnitQuota({ color: "blue", cubes: 11, isSecurityCorps: false }), 1);
  assert.strictEqual(ENG.getUnitQuota({ color: "red", cubes: 10, isSecurityCorps: false }), 2);
  assert.strictEqual(ENG.getUnitQuota({ color: "red", cubes: 6, isSecurityCorps: false }), 2);
  assert.strictEqual(ENG.getUnitQuota({ color: "red", cubes: 5, isSecurityCorps: false }), 3);
  assert.strictEqual(ENG.getUnitQuota({ color: "white", cubes: 5, isSecurityCorps: false }), 3);
  assert.strictEqual(ENG.getUnitQuota({ color: "black", cubes: 4, isSecurityCorps: false }), 4);
  assert.strictEqual(ENG.getUnitQuota({ color: "black", cubes: 2, isSecurityCorps: false }), 4);
  assert.strictEqual(ENG.getUnitQuota({ color: "white", cubes: 3, isSecurityCorps: true }), 4);
  assert.strictEqual(ENG.getMaxCubes("black", false), 4);
  assert.strictEqual(ENG.getMaxCubes("white", true), 4);
});

check("2. 單格偵查修正公式（1敵+3，每多1枚-1，上限封頂-3；同格每枚己方算子+1；表三無視山霧+1）", () => {
  ENG.loadScenario(0, { seed: 42 });
  const st = ENG.state;
  const testHex = "1707"; // non-fog
  st.counters = [];
  st.units.forEach((u) => (u.revealed = false));
  st.scouts.red = [];
  st.scouts.kmt = [];

  // Test 1..9 enemy counters in hex!
  const expectedEnemyMods = [null, 3, 2, 1, 0, -1, -2, -3, -3, -3];
  for (let n = 1; n <= 9; n++) {
    st.counters.push(ENG.makeCounter("kmt", "white", testHex, false, null));
    const mod = ENG.computeReconModifiers("red", st.counters[0], "ground");
    assert.strictEqual(mod.enemyMod, expectedEnemyMods[n], `n=${n} enemyMod should be ${expectedEnemyMods[n]}`);
    assert.strictEqual(mod.friendlyInHex, 0);
  }

  // Add 3 friendly red counters + 1 revealed red unit => +4 friendlyInHex!
  for (let i = 0; i < 3; i++) st.counters.push(ENG.makeCounter("red", "red", testHex, false, null));
  const r1 = ENG.getUnit("TF-R1");
  r1.revealed = true;
  r1.hex = testHex;
  const modWithFriends = ENG.computeReconModifiers("red", st.counters[0], "ground");
  assert.strictEqual(modWithFriends.friendlyInHex, 4);
  assert.strictEqual(modWithFriends.totalMod, -3 + 4);

  // Intel (+2) + Scout (+1)
  st.counters[0].intel = true;
  st.scouts.red.push({ id: "SC-T", hex: testHex });
  const modFull = ENG.computeReconModifiers("red", st.counters[0], "ground");
  assert.strictEqual(modFull.totalMod, -3 + 4 + 2 + 1);

  // Table 3 infiltration ignores Fog and adds +1!
  const fogHex = Object.keys(DATA.hexes).find((h) => DATA.hexes[h].fog);
  assert.ok(fogHex, "Map must have at least one fog hex");
  const fogTarget = ENG.makeCounter("kmt", "white", fogHex, false, null);
  st.counters.push(fogTarget);
  const mGroundFog = ENG.computeReconModifiers("red", fogTarget, "ground");
  const mInfilFog = ENG.computeReconModifiers("red", fogTarget, "infiltrate");
  assert.strictEqual(mGroundFog.terrainMod, -1);
  assert.strictEqual(mInfilFog.terrainMod, 0);
  assert.strictEqual(mInfilFog.infiltratorMod, 1);
  assert.strictEqual(mInfilFog.totalMod, mGroundFog.totalMod + 2);
});

check("3. 【1. 隱匿佈霧】同格蓋牌並嚴格僅動用本隊儲備空白且保留主動權", () => {
  ENG.loadScenario(0, { seed: 7 });
  const r1 = ENG.getUnit("TF-R1");
  assert.strictEqual(r1.revealed, true);
  assert.strictEqual(r1.blankReserve, 1, "教學開局已暴露的 8 塊紅一軍團，其 1 枚空白應存於本隊儲備中");
  const origHex = r1.hex;
  const beforeCount = ENG.getColorActiveCounters("red").length;
  const res = ENG.actionHideAndFog("TF-R1");
  assert.strictEqual(res.ok, true);
  assert.strictEqual(r1.revealed, false);
  assert.strictEqual(r1.blankReserve, 0, "補放後本隊儲備應歸零");
  assert.strictEqual(ENG.state.initiative, "red", "Hide MUST keep Initiative");
  assert.strictEqual(ENG.getColorActiveCounters("red").length, beforeCount + 2, "Adds real + 1 blank from R1's own reserve");
  const newOnHex = ENG.state.counters.filter((c) => c.color === "red" && c.hex === origHex);
  assert.ok(newOnHex.length >= 2, "New hidden real + blank MUST be placed on the EXACT SAME HEX");
});

check("4. 【2. 行軍移動】宣告未暴露同色編隊統一賦予全部問號移動力、明牌不可被假冒、進敵格不自動翻牌、結束交權、電腦不依移動力判斷", () => {
  ENG.loadScenario(0, { seed: 11 });
  ENG.actionHideAndFog("TF-R1"); // Now R1(8塊, MP 4) and R4(4塊, MP 6) are both hidden red!
  const st = ENG.state;
  const r1Counter = ENG.getRealCounterForUnit("TF-R1");
  const r4Counter = ENG.getRealCounterForUnit("TF-R4");
  const blankRed = st.counters.find((c) => c.color === "red" && !c.isReal);
  assert.ok(r1Counter && r4Counter && blankRed);

  // Declare faster TF-R4 (MP 6) -> ALL red `?` counters (including heavy real R1!) MUST uniformly receive declared MP 6!
  const bd = ENG.beginMoveDraft("red", "TF-R4");
  assert.strictEqual(bd.ok, true);
  assert.strictEqual(bd.draft.tokens[r1Counter.id].trueMP, 6, "Heavy real ? MUST inherit full declared MP (6), NOT keep original 4!");
  assert.strictEqual(bd.draft.tokens[blankRed.id].trueMP, 6);

  // Move blankRed onto an enemy counter hex -> MUST NOT auto-flip!
  const enemyHex = st.counters.find((c) => c.side === "kmt").hex;
  const path = globalThis.IntelAI.planPathToward(ENG, "red", "red", false, blankRed.hex, enemyHex, 6);
  assert.ok(path.length > 0);
  const kmtHiddenBefore = st.counters.filter((c) => c.side === "kmt").length;
  for (const h of path) ENG.stepMoveToken(blankRed.id, h);
  const cm = ENG.commitMoveDraft();
  assert.strictEqual(cm.ok, true);
  assert.strictEqual(st.initiative, "kmt", "Commit move MUST swap Initiative");
  assert.strictEqual(st.counters.filter((c) => c.side === "kmt").length, kmtHiddenBefore, "Moving into enemy ? MUST NOT auto-flip");

  // Once TF-R4 is revealed face-up, hidden red `?` counters can NO LONGER declare face-up TF-R4 (only hidden TF-R1)!
  // Declaring face-up TF-R4 activates ONLY face-up TF-R4 itself (NEVER any `?` counter!), and passing any `?` MUST be rejected!
  ENG.revealRealUnit("TF-R4");
  const declAfterRev = ENG.getDeclarableUnitsForColor("red", "red");
  assert.strictEqual(declAfterRev.length, 1);
  assert.strictEqual(declAfterRev[0].id, "TF-R1", "Face-up TF-R4 cannot be declared by remaining hidden ? counters!");
  ENG.state.initiative = "red";
  ENG.state.pendingInitiative = null;
  const anyRedBlank = ENG.state.counters.find((c) => c.color === "red" && !c.isReal);
  assert.strictEqual(
    ENG.beginMoveDraft("red", "TF-R4", [anyRedBlank.id]).ok,
    false,
    "Engine MUST reject activating `?` counters with an already-revealed corps!"
  );
  const revOnlyDraft = ENG.beginMoveDraft("red", "TF-R4");
  assert.strictEqual(revOnlyDraft.ok, true, "Declaring revealed TF-R4 alone activates ONLY TF-R4 itself");
  assert.strictEqual(revOnlyDraft.draft.activationKind, "revealed_unit");
  assert.deepStrictEqual(Object.keys(revOnlyDraft.draft.groups), ["U:TF-R4"], "Revealed draft MUST contain ONLY U:TF-R4, ZERO `?`!");
  ENG.cancelMoveDraft();

  // End-to-end test of user's 1-block split speed-umbrella plan failing when detected!
  const splitRes = ENG.actionSplitUnit("TF-R1", 1); // R1 (7塊, MP 4) + 1塊輕裝分隊 (MP 7), both exposed!
  assert.strictEqual(splitRes.ok, true);
  const fast1Id = splitRes.newUnit.id;
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  ENG.actionHideAndFog(fast1Id); // Co-located R1 + 1-block detachment both re-hidden under `?`!
  const bdFast = ENG.beginMoveDraft("red", fast1Id);
  assert.strictEqual(bdFast.ok, true, "Once 1-block fast detachment is hidden under ?, ALL red ? can declare it!");
  const r1HidAfter = ENG.getRealCounterForUnit("TF-R1");
  assert.strictEqual(bdFast.draft.tokens[r1HidAfter.id].trueMP, 6, "Heavy 7-block R1 ? inherits full 6 MP (1~5 blocks tier) from hidden 1-block detachment!");
  ENG.cancelMoveDraft();
  // Now enemy detects and reveals the 1-block detachment -> plan fails, remaining ? CANNOT declare fast1Id!
  ENG.revealRealUnit(fast1Id);
  assert.strictEqual(
    ENG.beginMoveDraft("red", fast1Id, [r1HidAfter.id]).ok,
    false,
    "Detected 1-block detachment can NO LONGER be declared by hidden `?`!"
  );
  const declFallback = ENG.getDeclarableUnitsForColor("red", "red");
  assert.strictEqual(declFallback.length, 1);
  assert.strictEqual(declFallback[0].id, "TF-R1", "Remaining red ? MUST fall back to unrevealed TF-R1 (4 MP)!");

  // Verify AI NEVER judges enemy ? probability by movement cost / speed!
  const kmtPub = ENG.getPublicSnapshot("kmt");
  const redC = kmtPub.enemyCountersPublic.find((c) => c.color === "red");
  assert.ok(redC);
  const p0 = globalThis.IntelAI.estimateEnemyCounterRealProb(kmtPub, { ...redC, lastMoveCost: 0 }, ENG);
  const p99 = globalThis.IntelAI.estimateEnemyCounterRealProb(kmtPub, { ...redC, lastMoveCost: 99 }, ENG);
  assert.strictEqual(p0, p99, "AI probability estimation MUST be 100% invariant to movement cost!");
});

check("5. 【同色全真身暴露清場鐵律】：翻1支不撤空白，全同色翻開才一次清光且絕不波及異色！", () => {
  ENG.loadScenario(0, { seed: 99 });
  ENG.actionHideAndFog("TF-R1"); // Red has 2 real (R1, R4) + 3 red blanks = 5 red counters; Black has 1 real (G1) + 3 black blanks = 4 black counters!
  const st = ENG.state;
  assert.strictEqual(st.counters.filter((c) => c.color === "red" && !c.isReal).length, 3);
  assert.strictEqual(st.counters.filter((c) => c.color === "black").length, 4);

  // Reveal ONLY TF-R1 -> Red blanks MUST ALL STAY!
  const rev1 = ENG.revealRealUnit("TF-R1", "測試1：");
  assert.strictEqual(rev1.wipedCount, 0);
  assert.strictEqual(st.counters.filter((c) => c.color === "red" && !c.isReal).length, 3, "Single real revealed MUST NOT wipe blanks!");
  assert.strictEqual(st.counters.filter((c) => c.color === "black").length, 4);

  // Reveal TF-R4 (last unrevealed RED unit) -> ALL 3 Red blanks wiped, 4 Black counters UNTOUCHED!
  const rev2 = ENG.revealRealUnit("TF-R4", "測試2：");
  assert.strictEqual(rev2.wipedCount, 3);
  assert.strictEqual(st.counters.filter((c) => c.color === "red").length, 0, "All red blanks MUST be wiped");
  assert.strictEqual(st.counters.filter((c) => c.color === "black").length, 4, "Black guerrilla counters MUST NOT be touched!");
});

check("6. 【5. 圍殲交戰】鐵律：僅雙方皆為已翻開真身且同格才可開戰", () => {
  ENG.loadScenario(0, { seed: 55 });
  const r1 = ENG.getUnit("TF-R1");
  const b2 = ENG.getUnit("TF-B2");
  r1.revealed = true;
  b2.revealed = false;
  r1.hex = b2.hex;

  const bad = ENG.actionEngage(r1.id, b2.id);
  assert.strictEqual(bad.ok, false, "MUST block engage when enemy is still hidden ?");

  ENG.revealRealUnit(b2.id);
  r1.hex = b2.hex;
  const good = ENG.actionEngage(r1.id, b2.id);
  assert.strictEqual(good.ok, true, "MUST allow engage when BOTH sides are revealed real units in same hex");
  assert.ok(ENG.state.battle);
  // Resolve battle to completion
  while (ENG.state.battle) {
    globalThis.IntelAI.stepBattle(ENG);
  }
  assert.ok(ENG.state.pendingInitiative || ENG.state.ended);
});

check("7. 【3. 整編拆分／合併】固定縱隊編制上限、自由拆 1 塊擴增問號、強制暴露真身並觸發爭奪主動權", () => {
  ENG.loadScenario(0, { seed: 77 });
  const r4 = ENG.getUnit("TF-R4");
  assert.strictEqual(r4.revealed, false);
  const sp = ENG.actionSplitUnit("TF-R4", 1);
  assert.strictEqual(sp.ok, true, "Should allow splitting just 1 block!");
  assert.strictEqual(r4.revealed, true, "Split MUST expose real unit");
  assert.strictEqual(sp.newUnit.revealed, true);
  assert.strictEqual(sp.newUnit.cubes, 1);
  assert.ok(ENG.state.pendingInitiative && ENG.state.pendingInitiative.kind === "VforI", "Split MUST trigger VforI (爭奪主動權)!");

  // Verify fixed color slot cap (red max 5 slots) prevents infinite splitting!
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  ENG.actionSplitUnit("TF-R1", 1); // 3rd red
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  ENG.actionSplitUnit("TF-R1", 1); // 4th red
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  ENG.actionSplitUnit("TF-R1", 1); // 5th red (at cap!)
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  const overCap = ENG.actionSplitUnit("TF-R1", 1);
  assert.strictEqual(overCap.ok, false, "MUST block splitting past fixed color corps slot cap (5)!");
});

check("8. 十步互動教學全流程與全部 12 場正式劇本健全開局", () => {
  ENG.loadScenario(0, { seed: 100 });
  TUT.start();
  let stepsRun = 0;
  while (TUT.active && stepsRun < 15) {
    const s = TUT.getCurrentStep();
    if (s.autoDemo) s.autoDemo(ENG);
    TUT.next();
    stepsRun++;
  }
  assert.strictEqual(stepsRun, 10, "Tutorial must have exactly 10 steps");

  for (let sc = 1; sc <= 12; sc++) {
    ENG.loadScenario(sc, { seed: 200 + sc });
    assert.ok(ENG.state.units.length >= 4, `Scenario ${sc} must have units`);
    assert.ok(ENG.state.counters.length >= 4, `Scenario ${sc} must deploy ? counters`);
    for (const col of ["red", "black", "blue", "white"]) {
      const cap = ENG.getColorQuotaTotal(col);
      const cur = ENG.getColorActiveCounters(col).length + ENG.getColorRevealedUnits(col).length;
      assert.ok(cur <= cap, `Sc ${sc} color ${col} exceeds cap (${cur} > ${cap})`);
    }
  }
});

check("9. 純繁體中文零英文縮寫檢核（網頁介面與劇本資料）", () => {
  const forbidden = /\b(AI|MP|VP|OP|SP|SW|DRM|CRT|VforI|1d6|2d6|HQ|MCTS|LLM|API|JSON|vs)\b/g;
  const html = fs.readFileSync(`${WEB}/index.html`, "utf8").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
  const htmlHits = html.match(forbidden) || [];
  assert.strictEqual(htmlHits.length, 0, `index.html contains forbidden English abbr: ${htmlHits.join(", ")}`);

  for (const sc of DATA.scenarios) {
    const blob = [sc.title, sc.scene, sc.objective, sc.setupText, sc.scoring, ...(sc.specialRules || [])].join(" ");
    const hits = blob.match(forbidden) || [];
    assert.strictEqual(hits.length, 0, `Scenario ${sc.code} contains forbidden abbr: ${hits.join(", ")}`);
  }
});

check("10. 二十二位將領頭像、總部督戰與主動／被動特技（二局破密、橫刀立馬、神速先鋒、殿後鐵盾）", () => {
  const leaders = DATA.leaders;
  assert.strictEqual(Object.keys(leaders).length, 22, "應完整收錄 22 位史實將領");
  for (const [k, ld] of Object.entries(leaders)) {
    assert.ok(ld.img && fs.existsSync(`${WEB}/assets/portraits/${ld.img}`), `將領 ${k} 缺少頭像檔 ${ld.img}`);
    assert.ok(ld.skillName && ld.desc && !/軌跡|航跡|木條|時間推移/.test(ld.desc), `將領 ${k} 特技說明殘留木條術語：${ld.desc}`);
  }
  ENG.loadScenario(12, { mode: "solitaire", seed: 1010 });
  assert.ok(ENG.state.hqLeaders.red.includes("曾希聖") && ENG.state.hqLeaders.kmt.includes("薛岳"), "劇本 #12 應具雙方總部將領");
  assert.ok(ENG.state.units.some((u) => u.leaders.includes("蔣中正")), "劇本 #12 蔣中正應親自坐鎮地圖行營縱隊");
  const rZeng = ENG.actionUseLeaderSkill("曾希聖");
  assert.strictEqual(rZeng.ok, true, "曾希聖【二局破密】應成功發動");
  assert.strictEqual(ENG.state.initiative, "red", "曾希聖發動後應保留主動權");
  assert.ok(ENG.state.counters.some((c) => c.side === "kmt" && c.intel), "曾希聖應對至少 1 枚藍方問號掛上情報");
  const rPeng = ENG.actionUseLeaderSkill("彭德懷");
  assert.strictEqual(rPeng.ok, true, "彭德懷【橫刀立馬】應成功發動");
  assert.strictEqual(ENG.state.leaderBuffs.reconPlus2.red, true, "彭德懷應啟動偵查 +2 增益");
  // Test Lin Biao auto-SI steal
  ENG.state.initiative = "kmt";
  ENG.promptInitiative("SI", "測試林彪特技奪權");
  const rLinSI = ENG.resolveSI(true, null, { useLinBiao: true });
  assert.strictEqual(rLinSI.stolen, true, "林彪【神速先鋒】發動奪權應自動成功");
  assert.strictEqual(ENG.state.initiative, "red", "林彪奪權後主動權應轉歸紅方");
  // Test Dong Zhentang auto-shield
  const dongU = ENG.state.units.find((u) => u.leaders.includes("董振堂"));
  const beforeCubes = dongU.cubes;
  ENG.applyUnitDamage(dongU, 2, "測試殿後鐵盾");
  assert.strictEqual(dongU.cubes, beforeCubes, "董振堂【殿後鐵盾】應自動擋下 2 顆紅木塊戰損");
});

check("11. 原版第五版五大戰略規則、民團封鎖、增援、山區天象與進階野戰完整還原", () => {
  // Verify all 19 illustrated marker PNGs exist
  for (const m of ["rv.png", "militia.png", "fort.png", "boats.png", "zhaxi.png", "scout_red.png", "scout_kmt.png"]) {
    assert.ok(fs.existsSync(`${WEB}/assets/markers/${m}`), `缺少原版插畫標記圖檔 ${m}`);
  }
  ENG.loadScenario(12, { mode: "solitaire", seed: 1111 });
  assert.ok(ENG.state.markers.militia.size >= 4, "劇本 #12 應還原 4 處民團封鎖標記");
  assert.ok(ENG.state.reinforcements.length >= 1, "劇本 #12 應具黔北游擊支隊增援");

  // Dynamic weather: double-1 grounds airbases, handover clears fog; every 3rd handover refreshes Zeng Xisheng!
  ENG.checkDynamicWeatherFromPair(1, 1);
  assert.strictEqual(ENG.state.weather.airGrounded, true, "紅1+藍1 應觸發黔北濃霧停飛");
  assert.strictEqual(ENG.isWithinAirRange("1610"), false, "濃霧停飛期間五機場半徑應歸零");
  ENG.state.leaderUses["曾希聖"] = 0;
  ENG.handoverInitiative("輪次1");
  assert.strictEqual(ENG.state.weather.airGrounded, false, "主動權易手應使濃霧放晴");
  ENG.handoverInitiative("輪次2");
  ENG.handoverInitiative("輪次3");
  assert.strictEqual(ENG.state.leaderUses["曾希聖"], 1, "主動權易手滿 3 輪應重整曾希聖【二局破密】");

  // KMT Pillbox build & Red destruction on presence
  ENG.state.initiative = "kmt";
  const b1 = ENG.getUnit("TF-B2");
  b1.hex = "1610";
  const rPb = ENG.actionBuildPillbox(b1.id);
  assert.strictEqual(rPb.ok, true, "國軍於貴陽應可構築永久碉堡群");
  assert.ok(ENG.state.markers.pillboxes.has("1610"));

  // Town recruit (+1 cube)
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  const r1 = ENG.getUnit("TF-R1");
  r1.hex = "1206";
  r1.cubes = 6;
  const rRec = ENG.actionTownRecruit(r1.id);
  assert.strictEqual(rRec.ok, true, "紅軍於無敵軍之具名城鎮應可擴紅補 +1 塊");
  assert.strictEqual(r1.cubes, 7);

  // Advanced battle: Front-line screening & Red Close Assault
  ENG.state.pendingInitiative = null;
  const k1 = ENG.getUnit("TF-B1");
  r1.revealed = true;
  k1.revealed = true;
  r1.hex = "1707";
  k1.hex = "1707";
  const eb = ENG.actionEngage(r1.id, k1.id);
  assert.strictEqual(eb.ok, true);
  // Put echelon 2 in Near Zone -> flagship in Far Zone MUST be screened!
  ENG.state.battle.redEchelons[1].zone = 1;
  assert.strictEqual(ENG.isEchelonScreened(ENG.state.battle.redEchelons[0], ENG.state.battle.redEchelons), true, "前衛遮蔽線應保護遠區旗艦");
  ENG.state.battle.kmtEchelons[0].zone = 1;
  assert.strictEqual(ENG.canRedCloseAssault(ENG.state.battle), true, "林彪於近區應可觸發紅軍近戰穿插手榴彈突擊");
});

check("12. 五大機場預設藍軍守軍（大城3塊／小城2塊）、圍殲攻堅與留駐控制癱瘓機場（撤離即復飛）", () => {
  ENG.loadScenario(12, { mode: "solitaire", seed: 1212 });
  // Verify 5 historical airbase garrisons: Big cities (重慶/貴陽/昆明)=3, Small cities (瀘州/宜賓)=2
  assert.strictEqual(ENG.getAirbaseGarrison("1602").cubes, 3, "重慶大城開局應為 3 塊藍木塊");
  assert.strictEqual(ENG.getAirbaseGarrison("1610").cubes, 3, "貴陽大城開局應為 3 塊藍木塊");
  assert.strictEqual(ENG.getAirbaseGarrison("0515").cubes, 3, "昆明大城開局應為 3 塊藍木塊");
  assert.strictEqual(ENG.getAirbaseGarrison("1304").cubes, 2, "瀘州小城開局應為 2 塊藍木塊");
  assert.strictEqual(ENG.getAirbaseGarrison("1104").cubes, 2, "宜賓小城開局應為 2 塊藍木塊");

  // Clear any KMT field unit on 1104 (宜賓) and place hidden Red unit TF-R1 there
  const r1 = ENG.getUnit("TF-R1");
  const r1Cnt = ENG.getRealCounterForUnit("TF-R1");
  r1.hex = "1104";
  if (r1Cnt) r1Cnt.hex = "1104";
  assert.strictEqual(r1.revealed, false);
  assert.strictEqual(ENG.isAirbaseActive("1104"), true, "未擊潰機場守軍前，紅軍進格絕不可癱瘓機場！");
  assert.strictEqual(ENG.isAirbaseControlledByRed("1104"), false);

  // Even revealing Red unit without beating the 2 blue garrison cubes MUST NOT disable airbase!
  ENG.state.initiative = "red";
  const pairs = ENG.getLegalEngagePairs("red").filter((p) => p.isAirbaseAssault && p.hexId === "1104");
  assert.ok(pairs.length >= 1, "紅軍真身（即使蓋著問號）於機場格應可選取強攻【機場警備團】");

  // Launch battle via 【5. 圍殲交戰】 -> MUST auto-reveal Red attacker & apply garrison battle!
  const vpBefore = ENG.state.vp.red;
  const engRes = ENG.actionEngage(r1.id, "GARR:1104");
  assert.strictEqual(engRes.ok, true);
  assert.strictEqual(r1.revealed, true, "強攻機場警備團須依戰鬥鐵律自動翻開紅軍真身！");
  assert.strictEqual(ENG.state.battle.kmtId, "GARR:1104");

  // Defeat the 2 garrison blocks directly & finish battle -> Red controls 1104, airbase disabled, ZERO VP for city garrison!
  ENG.applyUnitDamage(ENG.getAirbaseGarrison("1104"), 2, "測試擊潰機場警備團");
  ENG.finishBattle("測試攻克機場");
  assert.strictEqual(ENG.getAirbaseGarrison("1104").cubes, 0);
  assert.strictEqual(ENG.isAirbaseControlledByRed("1104"), true, "擊潰守軍且紅軍真身留駐應正式控制機場！");
  assert.strictEqual(ENG.isAirbaseActive("1104"), false, "紅軍控制機場期間該機場必須停飛！");
  assert.strictEqual(ENG.state.vp.red, vpBefore, "移除國軍城市機場守軍絕不加分（分數僅取自對方縱隊表！）");

  // Requirement #3 (甲：須留駐控制): When Red hides back under `?` or leaves 1104 -> airbase MUST resume!
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  ENG.actionHideAndFog(r1.id);
  assert.strictEqual(ENG.isAirbaseControlledByRed("1104"), false, "紅軍蓋回問號不再明牌留駐時，應失去機場控制權！");
  assert.strictEqual(ENG.isAirbaseActive("1104"), true, "失去紅軍真身留駐後，該國軍機場必須立即恢復起降！");
});

check("13. 分隊空白儲備欄（受本隊上限約束）、掃雷空白自由歸隊、蓋牌絕不偷拿場上空白與【9. 主動翻牌】（真身留格／空白示牌歸隊皆保權）", () => {
  ENG.loadScenario(0, { mode: "hotseat", seed: 1313 });
  ENG.actionHideAndFog("TF-R1"); // Now R1(8塊, 上限1空, 儲備0) & R4(4塊, 上限2空, 儲備0) both hidden; 3 red blanks on map!
  const r1 = ENG.getUnit("TF-R1");
  const r4 = ENG.getUnit("TF-R4");
  assert.strictEqual(r1.blankReserve, 0);
  assert.strictEqual(r4.blankReserve, 0);

  // 1. Reveal ONLY R1 (does NOT recall any blanks from map!) -> R1 hides with 0 reserve -> adds 0 blanks!
  ENG.revealRealUnit("TF-R1");
  assert.strictEqual(r1.blankReserve, 0, "單隊暴露絕不可從場上自動收回空白");
  const mapBlanksBefore = ENG.state.counters.filter((c) => c.color === "red" && !c.isReal).length;
  assert.strictEqual(mapBlanksBefore, 3);
  const hideEmpty = ENG.actionHideAndFog("TF-R1");
  assert.strictEqual(hideEmpty.ok, true);
  assert.strictEqual(hideEmpty.addedBlanks, 0, "本隊儲備為 0 時翻回問號面只能單身蓋牌，絕不可從場上抽空白！");

  // 2. Action 9 【9. 主動翻牌】分支一：翻開己方【空白疑兵】 ➔ 示牌歸入同色存活編隊儲備、保留主動權且無奪權／爭權！
  const farBlank = ENG.state.counters.find((c) => c.color === "red" && !c.isReal && c.hex !== r1.hex);
  assert.ok(farBlank, "應存在異格紅方空白問號");
  const recRes = ENG.actionFlipOwnCounter(farBlank.id, "TF-R1");
  assert.strictEqual(recRes.ok, true, "主動翻開空白歸入紅一軍團儲備應成功");
  assert.strictEqual(recRes.flippedKind, "blank");
  assert.strictEqual(r1.blankReserve, 1, "紅一軍團本隊儲備應升至 1/1");
  assert.strictEqual(ENG.state.initiative, "red", "【9. 主動翻牌】絕不移交主動權");
  assert.strictEqual(ENG.state.pendingInitiative, null, "【9. 主動翻牌】絕不觸發任何奪權或爭權");

  // 3. Per-corps cap (甲): R1 (8 cubes -> max 1 blank) MUST reject a 2nd blank!
  const anotherBlank = ENG.state.counters.find((c) => c.color === "red" && !c.isReal && c.hex !== r1.hex);
  assert.strictEqual(ENG.actionFlipOwnCounter(anotherBlank.id, "TF-R1").ok, false, "超出本隊空白上限（1/1）應被拒絕");

  // 4. Action 9 【9. 主動翻牌】分支二：翻開己方【真實縱隊】 ➔ 明牌留駐原格、保留主動權且不誤歸入儲備！
  const realR4Counter = ENG.getRealCounterForUnit("TF-R4");
  assert.ok(realR4Counter && !r4.revealed);
  const r4HexBefore = realR4Counter.hex;
  const flipRealRes = ENG.actionFlipOwnCounter(realR4Counter.id);
  assert.strictEqual(flipRealRes.ok, true, "【9. 主動翻牌】應允許主動翻開己方真實縱隊留駐原格");
  assert.strictEqual(flipRealRes.flippedKind, "real");
  assert.strictEqual(r4.revealed, true, "翻開真身後應明牌留在原格");
  assert.strictEqual(r4.hex, r4HexBefore);
  assert.strictEqual(ENG.state.initiative, "red", "主動翻開真身亦保留主動權");
  assert.strictEqual(ENG.state.pendingInitiative, null, "主動翻開真身不觸發奪權或爭權");

  // 5. R4 cannot steal R1's blankReserve when R4 hides; R1 deploys ONLY its own 1 blank!
  assert.strictEqual(r4.blankReserve, 0);
  const hideR4 = ENG.actionHideAndFog("TF-R4");
  assert.strictEqual(hideR4.addedBlanks, 0, "紅九軍團不可挪用紅一軍團儲備裡的那枚空白！");
  assert.strictEqual(r1.blankReserve, 1, "紅一軍團儲備應絲毫未減");
  const hideR1Deploy = ENG.actionHideAndFog("TF-R1");
  assert.strictEqual(hideR1Deploy.addedBlanks, 1, "紅一軍團可將自己儲備裡的 1 枚空白投放至本隊所在格");
  assert.strictEqual(r1.blankReserve, 0);

  // 6. Swept blank return: in hotseat when both R1(0/1) & R4(0/2) have space, player chooses freely!
  ENG.handleRemovedBlankReturn("red", "red", { kind: "VforI", reason: "測試掃雷歸隊後爭權" });
  assert.ok(ENG.state.pendingBlankReturn, "兩隊皆有空位時應觸發由玩家自由指定歸隊縱隊");
  ENG.resolveBlankReturn("TF-R4");
  assert.strictEqual(r4.blankReserve, 1, "玩家指定歸入紅九軍團後，紅九儲備應 ＋1");
  assert.strictEqual(ENG.state.pendingBlankReturn, null);
  assert.ok(ENG.state.pendingInitiative && ENG.state.pendingInitiative.kind === "VforI", "完成歸隊選擇後應緊接進入爭權！");
});

check("14. 專屬「斷橋斷渡」標記資源存在、破壞橋渡（上限 4 處・封斷通行・對手奪權）與工兵搶修復渡", () => {
  const brokenPng = `${WEB}/assets/markers/broken_bridge.png`;
  assert.ok(fs.existsSync(brokenPng), "必須存在專屬斷橋插畫標記 assets/markers/broken_bridge.png");
  assert.ok(fs.statSync(brokenPng).size > 5000, "broken_bridge.png 應為有效高解析圖檔");

  // Scenario #01 starts with 3 broken Wujiang bridges -> room for 1 more before hitting 4-marker cap!
  ENG.loadScenario(1, { mode: "hotseat", seed: 1414 });
  ENG.state.initiative = "red";
  assert.strictEqual(ENG.state.markers.burnedFerries.size, 3, "劇本 1 開局應有 3 處烏江斷橋");
  const r4 = ENG.getUnit("TF-R4");
  // Put R4 on 1506 (太平渡, adjacent to intact 1406-1506 太平渡) to test Chishui destruction + repair cleanly
  r4.hex = "1506";
  const cR4 = ENG.getRealCounterForUnit("TF-R4");
  if (cR4) cR4.hex = "1506";
  const ekTaiping = globalThis.INTEL_HELPERS.edgeKey("1406", "1506");
  assert.ok(DATA.ferries[ekTaiping], "1406-1506 太平渡應為合法橋渡");
  assert.strictEqual(ENG.canDestroyBridge("TF-R4", ekTaiping).ok, true, "尚未達 4 處上限時應可破壞相鄰完好橋渡");

  const dRes = ENG.actionDestroyBridge("TF-R4", ekTaiping);
  assert.strictEqual(dRes.ok, true, "破壞太平渡應成功");
  assert.strictEqual(r4.revealed, true, "破壞橋渡必須主動亮出真身");
  assert.strictEqual(ENG.state.markers.burnedFerries.has(ekTaiping), true, "太平渡應加入斷橋斷渡集合");
  assert.strictEqual(ENG.state.markers.burnedFerries.size, 4, "全圖斷橋總數應達 4 處上限");
  assert.ok(ENG.state.pendingInitiative && ENG.state.pendingInitiative.kind === "SI", "破壞橋渡結尾應觸發對手奪權");

  // Movement across broken bridge MUST be blocked!
  const stepChk = ENG.checkStepLegality("red", "1506", "1406");
  assert.strictEqual(stepChk.ok, false, "遭破壞之斷橋斷渡必須禁止部隊跨越");

  // 5th destruction MUST be blocked by 4-marker physical cap!
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  const intactOthers = ENG.getAdjacentIntactBridges("1506");
  if (intactOthers.length > 0) {
    assert.strictEqual(ENG.canDestroyBridge("TF-R4", intactOthers[0].ek).ok, false, "已達 4 處實體上限不可再破壞第 5 處");
  }

  // Repair on Chishui River (target >= 6): force deterministic high roll to verify reopening!
  const origRoll = ENG.roll2d6.bind(ENG);
  ENG.roll2d6 = () => ({ red: 4, blue: 4, sum: 8 });
  const repRes = ENG.actionRepairBridge("TF-R4", ekTaiping);
  ENG.roll2d6 = origRoll;
  assert.strictEqual(repRes.ok, true);
  assert.strictEqual(repRes.repaired, true, "赤水河搶修擲出 8 ≥ 6 應搶通成功");
  assert.strictEqual(ENG.state.markers.burnedFerries.has(ekTaiping), false, "搶修成功應移除斷橋斷渡標記");
  assert.strictEqual(ENG.checkStepLegality("red", "1506", "1406").ok, true, "搶修通車後部隊應可再次通行");
  assert.ok(ENG.state.pendingInitiative && ENG.state.pendingInitiative.kind === "SI", "搶修成功應觸發對手奪權");

  // Repair failure on major river MUST handover initiative!
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  const ekWujiang = globalThis.INTEL_HELPERS.edgeKey("1708", "1709");
  r4.hex = "1708";
  ENG.roll2d6 = () => ({ red: 2, blue: 3, sum: 5 });
  const failRep = ENG.actionRepairBridge("TF-R4", ekWujiang);
  ENG.roll2d6 = origRoll;
  assert.strictEqual(failRep.ok, true);
  assert.strictEqual(failRep.repaired, false, "烏江搶修擲出 5 < 8 應受阻失敗");
  assert.strictEqual(ENG.state.initiative, "kmt", "工兵搶修失敗應直接移交主動權給對手");
});

check("15. 全新三步驟行軍移動鐵律：嚴禁真身與問號混同啟動、同格可只啟動部分、同格啟動強制堆疊同走、異格分別移動", () => {
  ENG.loadScenario(0, { mode: "hotseat", seed: 1515 });
  ENG.actionHideAndFog("TF-R1"); // 1507 now has 2 red `?` (real R1 + 1 blank); 1607 & other hexes have red `?` (R4 + 2 blanks)
  const st = ENG.state;
  const on1507 = st.counters.filter((c) => c.color === "red" && c.hex === "1507");
  assert.ok(on1507.length >= 2, "1507 格應至少有 2 枚紅色問號");
  const otherRed = st.counters.find((c) => c.color === "red" && c.hex !== "1507");
  assert.ok(otherRed, "應有異格紅色問號");

  // 1) 同格同時啟動 2 枚問號 -> 必須綁成同一個堆疊群組 G:1507，移動一次兩枚一起走！
  const nb1507 = DATA.hexes["1507"].nb.find((h) => ENG.checkStepLegality("red", "1507", h).ok);
  const nbOther = DATA.hexes[otherRed.hex].nb.find((h) => ENG.checkStepLegality("red", otherRed.hex, h).ok);
  const bdStack = ENG.beginMoveDraft("red", "TF-R4", [on1507[0].id, on1507[1].id, otherRed.id]);
  assert.strictEqual(bdStack.ok, true);
  assert.strictEqual(Object.keys(bdStack.draft.groups).length, 2, "同格 2 枚應合併為 1 組堆疊，加上異格 1 枚共 2 組！");
  assert.strictEqual(bdStack.draft.groups["G:1507"].memberIds.length, 2, "G:1507 堆疊應綁定 2 枚問號");
  ENG.stepMoveToken(on1507[0].id, nb1507); // Stepping via member 0 MUST move BOTH members together!
  assert.strictEqual(bdStack.draft.tokens[on1507[1].id].curHex, nb1507, "同格堆疊另一枚必須同步到達同一格！");
  ENG.stepMoveToken(otherRed.id, nbOther); // Different hex moves independently!
  assert.strictEqual(bdStack.draft.tokens[otherRed.id].curHex, nbOther, "異格問號可分別獨立移動！");
  ENG.cancelMoveDraft();

  // 2) executeMovePlan 嚴禁同格同時啟動之問號走不同路線！
  const twoNbs = DATA.hexes["1507"].nb.filter((h) => ENG.checkStepLegality("red", "1507", h).ok);
  assert.ok(twoNbs.length >= 2);
  const badSplitStack = ENG.executeMovePlan("red", "TF-R4", [
    { tokenId: on1507[0].id, path: [twoNbs[0]] },
    { tokenId: on1507[1].id, path: [twoNbs[1]] },
  ]);
  assert.strictEqual(badSplitStack.ok, false, "同格同時啟動之問號不可在同次移動中分頭行軍！");

  // 3) 同格不必全選：只啟動 1507 其中 1 枚走出去，另一枚合法留在原格！
  const partialMove = ENG.executeMovePlan("red", "TF-R4", [{ tokenId: on1507[0].id, path: [twoNbs[0]] }]);
  assert.strictEqual(partialMove.ok, true, "同格可只啟動其中 1 枚走出去拆堆");
  assert.strictEqual(ENG.getCounter(on1507[0].id).hex, twoNbs[0], "已啟動之問號應到達新格");
  assert.strictEqual(ENG.getCounter(on1507[1].id).hex, "1507", "未啟動之同格問號應穩留原格不動");
  assert.strictEqual(st.initiative, "kmt", "移動結束必須移交主動權");

  // 4) 嚴禁混同啟動「非問號面已翻開真身」與「問號面算子」！
  st.initiative = "red";
  ENG.revealRealUnit("TF-R4");
  const mix1 = ENG.executeMovePlan("red", "TF-R1", [
    { tokenId: "U:TF-R4", path: [DATA.hexes[ENG.getUnit("TF-R4").hex].nb[0]] },
    { tokenId: on1507[1].id, path: [twoNbs[1]] },
  ]);
  assert.strictEqual(mix1.ok, false, "嚴禁同時啟動已翻開真身與問號算子！");
  const mix2 = ENG.executeMovePlan("red", "TF-R4", [
    { tokenId: on1507[1].id, path: [twoNbs[1]] },
  ]);
  assert.strictEqual(mix2.ok, false, "宣告已翻開真身時嚴禁啟動任何問號算子！");
});

check("16. 線上圖文規則書、16 張全彩實戰圖例、可下載手冊、純文字規則圖例與網站連結完整性檢核", () => {
  const rbHtmlPath = `${WEB}/rulebook.html`;
  const rbMdPath = `/Users/robin/Documents/中國之命運/赤水情報戰/01_規則書與文件/赤水情報戰_正式規則與偵查表.md`;
  const rbPdfWeb = `${WEB}/docs/赤水情報戰_正式規則書與圖解手冊.pdf`;
  const rbPdfArc = `/Users/robin/Documents/中國之命運/赤水情報戰/01_規則書與文件/赤水情報戰_正式規則書與圖解手冊.pdf`;
  assert.ok(fs.existsSync(rbHtmlPath), "必須存在線上圖文規則書 rulebook.html");
  assert.ok(fs.existsSync(rbPdfWeb) && fs.statSync(rbPdfWeb).size > 5_000_000, "必須存在網站可下載正式規則書手冊");
  assert.ok(fs.existsSync(rbPdfArc) && fs.statSync(rbPdfArc).size > 5_000_000, "必須存在文件夾歸檔版正式規則書手冊");

  const figs = [
    "fig01_four_color_counters.png",
    "fig02_terrain_and_rivers.png",
    "fig03_three_step_movement.png",
    "fig04_recon_worked_example.png",
    "fig05_reserve_wipe_flip.png",
    "fig06_initiative_four_endings.png",
    "fig07_mountain_battle_board.png",
    "fig08_markers_and_specials.png",
    "fig09_game_loop_flow.png",
    "fig10_initiative_examples.png",
    "fig11_hex_movement_and_chishui.png",
    "fig12_reorg_split_boats_works.png",
    "fig13_air_scout_ambush.png",
    "fig14_battle_worked_walkthrough.png",
    "fig15_airbase_and_weather.png",
    "fig16_four_action_walkthrough.png",
  ];
  const rbHtml = fs.readFileSync(rbHtmlPath, "utf8");
  const rbMd = fs.readFileSync(rbMdPath, "utf8");
  for (const fn of figs) {
    const fp = `${WEB}/assets/rulebook/${fn}`;
    assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 50_000, `規則書圖解素材 ${fn} 必須存在且為高解析圖檔`);
    assert.ok(rbHtml.includes(fn), `rulebook.html 必須嵌入 ${fn}`);
    assert.ok(rbMd.includes(fn), `赤水情報戰_正式規則與偵查表.md 必須嵌入 ${fn}`);
  }

  const rbVisible = rbHtml.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");
  const badAbbr = rbVisible.match(/\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|vs)\b/g);
  assert.strictEqual(badAbbr, null, `rulebook.html 不可出現任何英文縮寫，發現：${badAbbr}`);

  const idxHtml = fs.readFileSync(`${WEB}/index.html`, "utf8");
  const uiJs = fs.readFileSync(`${WEB}/ui.js`, "utf8");
  assert.ok(idxHtml.includes("rulebook.html"), "index.html 必須包含線上閱讀圖文規則書連結");
  assert.ok(idxHtml.includes("player_aid.html"), "index.html 必須包含玩家幫助卡與戰鬥圖連結");
  assert.ok(idxHtml.includes("download=\"赤水情報戰_正式規則書與圖解手冊.pdf\""), "index.html 必須包含正式規則書下載連結");
  assert.ok(uiJs.includes("rulebook.html") && uiJs.includes("download=\"赤水情報戰_正式規則書與圖解手冊.pdf\""), "ui.js 首頁大廳與規則視窗必須包含閱讀與下載連結");
  assert.ok(uiJs.includes("player_aid.html") && uiJs.includes("download=\"赤水情報戰_玩家幫助卡與戰鬥圖.pdf\""), "ui.js 必須包含玩家幫助卡與戰鬥圖閱讀／下載連結");

  const aidHtmlPath = `${WEB}/player_aid.html`;
  const aidPdfWeb = `${WEB}/docs/赤水情報戰_玩家幫助卡與戰鬥圖.pdf`;
  const aidPdfArc = `/Users/robin/Documents/中國之命運/赤水情報戰/01_規則書與文件/赤水情報戰_玩家幫助卡與戰鬥圖.pdf`;
  const aidBg = `${WEB}/assets/rulebook/battle_board_terrain.png`;
  assert.ok(fs.existsSync(aidHtmlPath), "必須存在線上玩家幫助卡與戰鬥圖 player_aid.html");
  assert.ok(fs.existsSync(aidPdfWeb) && fs.statSync(aidPdfWeb).size > 500_000, "必須存在網站可下載玩家幫助卡與戰鬥圖手冊");
  assert.ok(fs.existsSync(aidPdfArc) && fs.statSync(aidPdfArc).size > 500_000, "必須存在文件夾歸檔版玩家幫助卡與戰鬥圖手冊");
  assert.ok(fs.existsSync(aidBg) && fs.statSync(aidBg).size > 50_000, "必須存在實體戰鬥圖山岳底紋圖檔");
  const aidHtml = fs.readFileSync(aidHtmlPath, "utf8");
  const aidVisible = aidHtml.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");
  const badAidAbbr = aidVisible.match(/\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|vs)\b/g);
  assert.strictEqual(badAidAbbr, null, `player_aid.html 不可出現任何英文縮寫，發現：${badAidAbbr}`);

  // Scenario Book & 13 real-map opening setup diagrams check
  const scHtmlPath = `${WEB}/scenario_book.html`;
  const scPdfWeb = `${WEB}/docs/赤水情報戰_正式劇本書與將領圖鑑.pdf`;
  const scPdfArc = `/Users/robin/Documents/中國之命運/赤水情報戰/01_規則書與文件/赤水情報戰_正式劇本書與將領圖鑑.pdf`;
  assert.ok(fs.existsSync(scHtmlPath), "必須存在線上劇本書 scenario_book.html");
  assert.ok(fs.existsSync(scPdfWeb) && fs.statSync(scPdfWeb).size > 5_000_000, "必須存在網站可下載正式劇本書手冊");
  assert.ok(fs.existsSync(scPdfArc) && fs.statSync(scPdfArc).size > 5_000_000, "必須存在文件夾歸檔版正式劇本書手冊");
  const scHtml = fs.readFileSync(scHtmlPath, "utf8");
  for (let i = 0; i <= 12; i++) {
    const fn = `sc${String(i).padStart(2, "0")}_setup.jpg`;
    const fp = `${WEB}/assets/scenarios/${fn}`;
    assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 80_000, `劇本開局圖例 ${fn} 必須存在且為高解析圖檔`);
    assert.ok(scHtml.includes(fn), `scenario_book.html 必須嵌入 ${fn}`);
  }
  const scVisible = scHtml.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");
  const badScAbbr = scVisible.match(/\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|vs)\b/g);
  assert.strictEqual(badScAbbr, null, `scenario_book.html 不可出現任何英文縮寫，發現：${badScAbbr}`);
  const badLegacy = scVisible.match(/(?:木條|收束點圓柱|接觸表|航跡總數|天候骰表)/g);
  assert.strictEqual(badLegacy, null, `scenario_book.html 不可殘留舊版追擊戰術語，發現：${badLegacy}`);
  assert.ok(idxHtml.includes("scenario_book.html"), "index.html 必須包含劇本書與將領圖鑑連結");
  assert.ok(uiJs.includes("scenario_book.html") && uiJs.includes("download=\"赤水情報戰_正式劇本書與將領圖鑑.pdf\""), "ui.js 必須包含劇本書閱讀與下載連結");
  assert.ok(rbHtml.includes("scenario_book.html"), "rulebook.html 導覽列必須串接劇本書連結");
  assert.ok(aidHtml.includes("scenario_book.html"), "player_aid.html 導覽列必須串接劇本書連結");
});

check("17. 極簡新規總檢核：三檔移動力組乙、唯一木塊與斬將計分、一骰兩用將領戰死、毛蔣全滅即敗與十二劇本專屬勝利條件", () => {
  // (A) Three-tier movement points (Group B: Red/Black 6/4/3, White 5/3/2, Blue 4/3/2)
  ENG.loadScenario(4, { seed: 1701 });
  const rUnit = ENG.state.units.find((u) => u.color === "red");
  const wUnit = ENG.state.units.find((u) => u.color === "white");
  const bUnit = ENG.state.units.find((u) => u.color === "blue");
  for (const [u, exp] of [
    [rUnit, [6, 4, 3]],
    [wUnit, [5, 3, 2]],
    [bUnit, [4, 3, 2]],
  ]) {
    u.cubes = 1; assert.strictEqual(ENG.getUnitMP(u), exp[0]);
    u.cubes = 5; assert.strictEqual(ENG.getUnitMP(u), exp[0]);
    u.cubes = 6; assert.strictEqual(ENG.getUnitMP(u), exp[1]);
    u.cubes = 10; assert.strictEqual(ENG.getUnitMP(u), exp[1]);
    u.cubes = 11; assert.strictEqual(ENG.getUnitMP(u), exp[2]);
  }

  // (B) Only removing enemy corps-sheet cubes (+1 each) and leader KIA (+2 on attacker die > defender die) score!
  ENG.loadScenario(4, { seed: 1702 });
  const kW = ENG.getUnit("TF-W3"); // 王家烈 5 blocks
  assert.strictEqual(ENG.state.vp.red, 0);
  ENG.applyUnitDamage(kW, 2, "測試扣2塊", { red: 6, blue: 1 });
  assert.strictEqual(ENG.state.vp.red, 2, "移除 2 塊敵縱隊木塊應精準 ＋2 分（未全殲不判將領）");
  assert.strictEqual(ENG.state.deadLeaders.has("王家烈"), false);

  // Last 3 blocks removed with RED die <= BLUE die -> leader escapes (NO +2 bonus!)
  ENG.applyUnitDamage(kW, 3, "測試全殲但紅骰未贏", { red: 3, blue: 3 });
  assert.strictEqual(kW.eliminated, true);
  assert.strictEqual(ENG.state.vp.red, 5, "將領平手逃走，總分應僅為 5 塊＝5 分，不加斬將 2 分！");
  assert.strictEqual(ENG.state.deadLeaders.has("王家烈"), false);

  // Multi-leader corps killed with attacker die > defender die -> ONLY the single active command leader dies (+2 once), others escape!
  const kB = ENG.getUnit("TF-B2"); // 吳奇偉(tac 2)
  kB.leaders = ["吳奇偉", "上官雲相"]; // 吳奇偉 tac 2 > 上官雲相 tac 1 -> 吳奇偉 is active command leader!
  kB.cubes = 1;
  const vpPreKill = ENG.state.vp.red;
  ENG.applyUnitDamage(kB, 1, "測試複數將領只判指揮將", { red: 5, blue: 2 });
  assert.strictEqual(ENG.state.vp.red, vpPreKill + 3, "最後 1 塊 (+1) ＋ 單一指揮將戰死 (+2) ＝ +3 分");
  assert.strictEqual(ENG.state.deadLeaders.has("吳奇偉"), true, "使用擲骰修正之吳奇偉應戰死");
  assert.strictEqual(ENG.state.deadLeaders.has("上官雲相"), false, "同隊其餘將領上官雲相應逃走");

  // (C) Supreme commander (毛澤東 / 蔣中正) eliminated -> enemy wins IMMEDIATELY whether KIA OR ESCAPED!
  ENG.loadScenario(6, { seed: 1703 });
  const chiangU = ENG.getUnit("TF-BHQ");
  assert.ok(chiangU && chiangU.leaders.includes("蔣中正"));
  chiangU.cubes = 1;
  ENG.applyUnitDamage(chiangU, 1, "測試蔣中正逃走亦算紅勝", { red: 1, blue: 6 }); // Red die loses -> escaped!
  ENG.checkEndConditions();
  assert.strictEqual(ENG.state.ended, true, "蔣中正縱隊全滅即使逃走亦應立即終局！");
  assert.strictEqual(ENG.state.winner, "red", "蔣中正逃走亦算紅方直接獲勝！");

  ENG.loadScenario(6, { seed: 1704 });
  const maoU = ENG.getUnit("TF-R3");
  assert.ok(maoU && maoU.leaders.includes("毛澤東"));
  maoU.cubes = 1;
  ENG.applyUnitDamage(maoU, 1, "測試毛澤東逃走亦算藍勝", { red: 6, blue: 1 }); // Blue die loses -> escaped!
  ENG.checkEndConditions();
  assert.strictEqual(ENG.state.ended, true, "毛澤東縱隊全滅即使逃走亦應立即終局！");
  assert.strictEqual(ENG.state.winner, "kmt", "毛澤東逃走亦算藍方直接獲勝！");

  // (D) Scenario #01 fullReveal (掌握全軍行蹤) & unitReach (#01 抵達)
  ENG.loadScenario(1, { seed: 1705 });
  const r9 = ENG.getUnit("TF-R4");
  const g2 = ENG.getUnit("TF-G2");
  assert.strictEqual(g2.leaders.length, 0, "劇本 #01 黔北游擊隊應支援無將領配置");
  ENG.revealRealUnit(r9.id, "", true);
  assert.strictEqual(ENG.state.ended, false, "僅翻開 1 支紅隊不應立即結束");
  ENG.revealRealUnit(g2.id, "", true);
  ENG.checkEndConditions();
  assert.strictEqual(ENG.state.ended, true, "敵方同時揭破紅方全部 2 支真身（掌握全軍行蹤）應立即藍勝！");
  assert.strictEqual(ENG.state.winner, "kmt");

  // (E) Scenario #05 hexCubes (重兵集結 1508 打鼓新場 ≥ 10 塊：單支 8 塊不應秒勝，兩支協同 ≥ 10 塊即勝！)
  ENG.loadScenario(5, { seed: 1706 });
  ENG.state.initiative = "red";
  // Clear enemy units from 1508 to test pure staging threshold
  for (const e of ENG.state.units.filter((u) => u.side === "kmt" && u.hex === "1508")) e.hex = "1408";
  const r1s5 = ENG.getUnit("TF-R1"); // 8 blocks
  const r2s5 = ENG.getUnit("TF-R2"); // 6 blocks
  r1s5.hex = "1508";
  const r1c5 = ENG.getRealCounterForUnit("TF-R1");
  if (r1c5) r1c5.hex = "1508";
  const objs5 = ENG.getLegalObjectiveActions("red");
  assert.ok(objs5.some((o) => o.unitId === "TF-R1" && o.hex === "1508"), "1508 應出現亮牌集結宣告");
  ENG.actionDeclareObjective("TF-R1", "stage");
  assert.strictEqual(ENG.state.ended, false, "單支紅一 8 塊尚未達 10 塊門檻，不應單隊秒勝！");
  ENG.state.pendingInitiative = null;
  ENG.state.initiative = "red";
  r2s5.hex = "1508";
  const r2c5 = ENG.getRealCounterForUnit("TF-R2");
  if (r2c5) r2c5.hex = "1508";
  ENG.actionDeclareObjective("TF-R2", "stage");
  assert.strictEqual(ENG.state.ended, true, "紅一＋紅三合計 14 塊（≥ 10 塊）於無敵 1508 亮牌集結應立即紅勝！");
  assert.strictEqual(ENG.state.winner, "red");
});

console.log(`\n✅ 全部 ${passed} 項核心規則與語文紅線驗證全數通過！`);
