// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》千二局白箱神經網路・雙腦心智預判指揮官 (ai_commander.js)
 *
 * 全面以「零人工分數偏見、全零白紙起步、連打 1,200 局自主習得」之雙層白箱神經網路取代傳統手寫規則腳本：
 *  - 預設啟用【心智預判白箱（1,200 局換邊讀心）】：64 維主戰略 ＋ 19 維奪爭權 ＋ 6 維空白歸隊 ＋ 16 維山地野戰，
 *    紅方內建前世藍方千二局凍結大腦、藍方內建前世紅方千二局凍結大腦，僅憑公開盤面即時推演對手下一拍意圖！
 *  - 亦可單邊切換【直覺白箱（1,200 局自主習得）】：56 維主戰略 ＋ 16 維奪爭權純直覺自學大腦。
 *  - 內建三檔「思維彈性（溫度）」：沉穩精算（0.65）、靈活奇謀（預設 1.00，兼顧棋力與適度跳脫思維變招）、大膽變招（1.20）。
 *  - 嚴格零作弊紅線：全決策與心智預判僅讀取 eng.getPublicSnapshot(side)，絕不窺視敵方問號底牌，亦絕不依移動力反推敵真偽！
 */
(function (root) {
  "use strict";

  const V2_MAIN_FEATURE_NAMES = [
    // 0..22: 23 種客觀合法行動家族
    "隱匿佈霧（蓋回問號補霧）",
    "主動翻開真身（明牌留駐）",
    "主動收回空白（示牌歸隊）",
    "行軍朝己方劇本目標推進",
    "行軍朝敵方目標攔截",
    "行軍向敵軍逼近貼身",
    "行軍向友軍靠攏疊厚霧",
    "行軍抽兵佯動或繞翼脫離",
    "行軍朝國軍機場推進回防",
    "行軍自由機動探索",
    "表一實兵或情報偵查",
    "表二空軍高空偵照",
    "表三游擊或保安團滲透",
    "佈設或調動偵察兵",
    "空軍空襲轟炸",
    "黑游擊隊隱密伏擊",
    "圍殲交戰（含機場攻堅）",
    "亮牌宣告劇本目標",
    "整編拆分輕騎擴增問號",
    "整編合併調撥兵力",
    "工程整編（扎西、奪船、斷橋、碉堡、增援）",
    "發動史實將領特技",
    "主動讓出主動權",

    // 23..39: 17 項純客觀動作物理屬性
    "結尾保留主動權（免骰連打）",
    "結尾直接移交主動權",
    "結尾觸發對手奪權",
    "結尾觸發雙方爭權",
    "本行動須主動暴露己方真身",
    "目標格敵問號稀疏度",
    "單格偵查修正優勢",
    "目標敵問號已掛情報標記",
    "翻中將觸發全色清場或破霧勝利",
    "解除己方瀕臨全色清場危機",
    "宣告編隊三檔移動力優勢",
    "啟動該色問號比例",
    "行軍縮短目標距離幅度",
    "純以空白疑兵單飛（正）或帶真身（負）",
    "落腳進入山霧或避開敵空域",
    "攻防木塊兵力優勢差",
    "鎖定敵殘兵指揮將領拚斬將加分",

    // 40..47: 8 項第二版極簡新規專屬物理感測器
    "統帥獵殺（圍殲空襲逼近敵最高統帥）",
    "統帥護駕（蓋霧撤離保護己方最高統帥）",
    "劇本目標直進（抵達集結亮牌達標）",
    "機場純壓制（攻堅癱瘓敵機場）",
    "劇本啟用戰損積分勝負",
    "劇本含全面破霧勝負條件",
    "劇本含抵達或重兵集結條件",
    "場上存毛蔣最高統帥覆滅條款",

    // 48..55: 8 項全域公開盤面情境特徵
    "積分劇本下戰損積分領先差",
    "目前主動權失敗計數",
    "己方已暴露縱隊比例",
    "敵方已暴露縱隊比例",
    "己方本隊空白儲備待補比例",
    "本局已進行動數進度",
    "己方總兵力木塊佔比",
    "己方最高統帥正處於明牌暴露危險",
  ];

  const V2_TOM_MAIN_EXTRA = [
    "心智預判：直接壓制或攔截對手最熱點格",
    "心智預判：鎖定最像真身高嫌疑問號掃雷",
    "心智預判：預判敵將衝目標或機場時搶先反制",
    "心智預判：預判敵將圍殲斬首時護駕隱匿",
    "心智預判：預判敵將大舉掃雷時疊霧佯動",
    "心智預判：反預判繞道避開敵預判熱點",
    "心智預判：暴露破綻預警",
    "心智預判：二階空白誘敵踏入敵熱點",
  ];

  const V2_INIT_FEATURE_NAMES = [
    "發動奪權擲骰搶權",
    "放棄奪權改領迴避標記",
    "搶權時消耗迴避標記加值",
    "啟用奪權將領特技（林彪／朱德／吳奇偉）",
    "爭權不耗迴避純擲對決",
    "高失敗計數時發動奪權",
    "敵逼近目標或近達標時奪權",
    "己方真身與敵同格危機奪權",
    "己方瀕臨全色清場危機奪權",
    "敵暴露真身或統帥可反殺奪權",
    "手握多枚迴避時耗迴避搶權",
    "山霧迴避加值翻倍時搶權",
    "對手剛分兵暴露時搶權",
    "積分領先時改領迴避求穩",
    "己方最高統帥暴露遇險奪權",
    "敵方最高統帥暴露可斬首奪權",
  ];

  const V2_TOM_INIT_EXTRA = [
    "心智預判：敵下拍極可能達標時搶權",
    "心智預判：敵下拍將圍殲斬首時搶權",
    "心智預判：敵下拍偏向迂迴改領迴避",
  ];

  const BLANK_FEATURE_NAMES = [
    "明牌暴露縱隊優先補儲備",
    "本隊儲備空缺比例",
    "貼近敵軍前線縱隊",
    "縱隊兵力木塊規模",
    "高速輕裝縱隊",
    "所屬顏色瀕臨全色清場",
  ];

  const BATTLE_FEATURE_NAMES = [
    "開火發動紅軍近戰穿插手榴彈",
    "一般射擊不發動穿插",
    "機動向敵前進壓近一區",
    "機動原地穩守不變區",
    "機動原地開啟山地掩護",
    "機動向後撤退拉遠一區",
    "脫離階段不撤退繼續交戰",
    "脫離階段擲骰嘗試全員脫離",
    "脫離階段消耗迴避直接撤離",
    "兵力優勢壓近或劣勢後撤",
    "藍中央軍拉開遠距發揮火力",
    "紅正規軍壓入近區發揮穿插",
    "黑游擊隊遇強敵嘗試脫離",
    "兵力劣勢開啟山地掩護減傷",
    "兵力劣勢嘗試脫離戰場",
    "背負致命重創改耗迴避脫離",
  ];

  const V2_TOM_MAIN_FEATURE_NAMES = [...V2_MAIN_FEATURE_NAMES, ...V2_TOM_MAIN_EXTRA];
  const V2_TOM_INIT_FEATURE_NAMES = [...V2_INIT_FEATURE_NAMES, ...V2_TOM_INIT_EXTRA];

  const V2_MACRO_NAMES = [
    "達標亮牌整編",
    "推進目標與機場",
    "圍殲空襲斬將",
    "掃雷破霧滲透",
    "隱匿翻牌護帥",
    "分合與工程築碉",
    "發動將領特技",
    "迂迴佯動脫離",
  ];

  const STYLE_META = {
    steady: { id: "steady", name: "沉穩精算", temp: 0.65, desc: "高度集中於千二局高權重鐵律，防守與斬殺極為穩健。" },
    creative: { id: "creative", name: "靈活奇謀", temp: 1.0, desc: "預設黃金平衡風格，兼具千二局老練經驗與適度跳脫思維變招。" },
    bold: { id: "bold", name: "大膽變招", temp: 1.2, desc: "更常跳出慣性思維探索奇襲、佯動與非典型戰術路線。" },
  };

  const CORE_META = {
    tom: { id: "tom", name: "心智預判白箱", desc: "64 維千二局換邊讀心大腦（內建前世對手大腦即時推演敵意圖）" },
    base: { id: "base", name: "直覺白箱", desc: "56 維千二局自主習得大腦（零人工數值純直覺實戰經驗）" },
  };

  function clamp(v, lo = -1, hi = 1) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function isSupremeCommanderUnit(u) {
    if (!u || !u.leaders) return false;
    return u.leaders.includes("毛澤東") || u.leaders.includes("蔣中正") || u.leaders.includes("蔣介石");
  }

  function parseVictoryInfo(v, side) {
    const oppSide = side === "red" ? "kmt" : "red";
    const flatten = (arr) => {
      const out = [];
      for (const r of arr || []) {
        if (r.type === "allOf") out.push(...flatten(r.clauses));
        else out.push(r);
      }
      return out;
    };
    const myFlat = flatten((v && v[side]) || []);
    const oppFlat = flatten((v && v[oppSide]) || []);
    const myAir = myFlat.filter((r) => r.type === "paralyzeAirbases");
    const myFullRev = myFlat.filter((r) => r.type === "fullReveal");
    const oppFullRev = oppFlat.filter((r) => r.type === "fullReveal");
    const myMapGoal = myFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));
    const oppMapGoal = oppFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));
    const myScore = myFlat.find((r) => r.type === "scoreTarget") || null;
    const oppScore = oppFlat.find((r) => r.type === "scoreTarget") || null;
    return {
      hasScore: Boolean(v && v.hasScore),
      myScoreTarget: myScore ? myScore.target : null,
      oppScoreTarget: oppScore ? oppScore.target : null,
      myAirHexSet: new Set(myAir.flatMap((r) => r.hexes || [])),
      myFullRevColors: new Set(myFullRev.flatMap((r) => r.targetColors || [])),
      oppFullRevColors: new Set(oppFullRev.flatMap((r) => r.targetColors || [])),
      myHasMapGoal: myMapGoal,
      oppHasMapGoal: oppMapGoal,
    };
  }

  /**
   * 輕量級白箱推論決策頭（僅執行推論與白箱權重解釋，無訓練開銷）
   */
  class WhiteBoxInferenceHead {
    constructor(featureNames, snap) {
      this.featureNames = featureNames;
      this.D = snap ? snap.D : featureNames.length;
      this.H = snap ? snap.H : 8;
      this.wLin = new Float64Array(this.D);
      this.v = new Float64Array(this.H);
      this.b = new Float64Array(this.H);
      this.U = new Float64Array(this.H * this.D);
      if (snap) {
        if (snap.wLin) this.wLin.set(snap.wLin);
        if (snap.v) this.v.set(snap.v);
        if (snap.b) this.b.set(snap.b);
        if (snap.U) this.U.set(snap.U);
      }
    }

    scoreOne(x) {
      const D = this.D;
      const H = this.H;
      let zLin = 0.0;
      for (let d = 0; d < D; d++) {
        const xd = x[d];
        if (xd !== 0) zLin += this.wLin[d] * xd;
      }
      let zHid = 0.0;
      for (let h = 0; h < H; h++) {
        const vh = this.v[h];
        if (vh === 0) continue;
        const off = h * D;
        let sum = this.b[h];
        for (let d = 0; d < D; d++) {
          const xd = x[d];
          if (xd !== 0) sum += this.U[off + d] * xd;
        }
        zHid += vh * Math.tanh(sum);
      }
      return { logit: zLin + zHid, zLin, zHid };
    }

    select(candidates, rng, temp = 1.0) {
      const K = candidates.length;
      if (K === 0) return null;
      if (K === 1) {
        const sc = this.scoreOne(candidates[0].features);
        return {
          index: 0,
          candidate: candidates[0],
          prob: 1.0,
          bestIdx: 0,
          logit: sc.logit,
          isCreativeDeviate: false,
        };
      }

      const logits = new Float64Array(K);
      let maxScaled = -Infinity;
      let bestIdx = 0;
      let bestLogit = -Infinity;
      const invT = 1.0 / Math.max(0.15, temp);

      for (let k = 0; k < K; k++) {
        const out = this.scoreOne(candidates[k].features);
        logits[k] = out.logit;
        if (out.logit > bestLogit) {
          bestLogit = out.logit;
          bestIdx = k;
        }
        const sc = out.logit * invT;
        if (sc > maxScaled) maxScaled = sc;
      }

      const probs = new Float64Array(K);
      let sumExp = 0.0;
      for (let k = 0; k < K; k++) {
        const e = Math.exp(logits[k] * invT - maxScaled);
        probs[k] = e;
        sumExp += e;
      }
      for (let k = 0; k < K; k++) probs[k] /= sumExp;

      let r = rng();
      let chosenIdx = K - 1;
      for (let k = 0; k < K; k++) {
        r -= probs[k];
        if (r <= 0) {
          chosenIdx = k;
          break;
        }
      }

      const isCreativeDeviate =
        chosenIdx !== bestIdx && probs[bestIdx] >= 0.14 && probs[chosenIdx] < probs[bestIdx] * 0.45;
      return {
        index: chosenIdx,
        candidate: candidates[chosenIdx],
        prob: probs[chosenIdx],
        bestIdx,
        logit: logits[chosenIdx],
        isCreativeDeviate,
      };
    }

    /**
     * 將本次動作貢獻最高的前幾條白箱具名特徵翻譯成玩家可讀的繁體中文理由
     */
    explainFeatures(x, topK = 2, skipGlobalFrom = 44, includeTomFrom = 56) {
      const items = [];
      for (let d = 0; d < this.D; d++) {
        if (d >= skipGlobalFrom && d < includeTomFrom) continue;
        const xd = x[d];
        if (Math.abs(xd) < 0.05) continue;
        const contrib = this.wLin[d] * xd;
        if (Math.abs(contrib) < 0.04) continue;
        items.push({ d, name: this.featureNames[d] || `特徵${d}`, contrib, weight: this.wLin[d] });
      }
      items.sort((a, b) => b.contrib - a.contrib);
      const positives = items.filter((it) => it.contrib > 0.04).slice(0, topK);
      if (positives.length > 0) return positives;
      items.sort((a, b) => Math.abs(b.contrib) - Math.abs(a.contrib));
      return items.slice(0, topK);
    }

    getTopWeights(topPos = 4, topNeg = 3) {
      const all = [];
      for (let d = 0; d < this.D; d++) {
        // 僅取有實戰意義的行動、物理與心智預判特徵（跳過純環境常數 44..55）
        if (d >= 44 && d <= 55) continue;
        all.push({ idx: d, name: this.featureNames[d] || `特徵${d}`, w: this.wLin[d] });
      }
      all.sort((a, b) => b.w - a.w);
      return {
        positive: all.slice(0, topPos),
        negative: all.slice(-topNeg).reverse(),
      };
    }
  }

  class FrozenBrainBundle {
    constructor(isToM, snap) {
      this.isToM = isToM;
      this.gamesLearned = (snap && snap.gamesLearned) || 1200;
      this.mainHead = new WhiteBoxInferenceHead(
        isToM ? V2_TOM_MAIN_FEATURE_NAMES : V2_MAIN_FEATURE_NAMES,
        snap && snap.main
      );
      this.initHead = new WhiteBoxInferenceHead(
        isToM ? V2_TOM_INIT_FEATURE_NAMES : V2_INIT_FEATURE_NAMES,
        snap && snap.init
      );
      this.blankHead = new WhiteBoxInferenceHead(BLANK_FEATURE_NAMES, snap && snap.blank);
      this.battleHead = new WhiteBoxInferenceHead(BATTLE_FEATURE_NAMES, snap && snap.battle);
    }
  }

  class IntelAI {
    constructor() {
      const W = root.INTEL_WHITEBOX_WEIGHTS || null;
      this.weightsLoaded = Boolean(W);

      this.brains = {
        tom: {
          red: new FrozenBrainBundle(true, W && W.v2_tom && W.v2_tom.red),
          kmt: new FrozenBrainBundle(true, W && W.v2_tom && W.v2_tom.kmt),
        },
        base: {
          red: new FrozenBrainBundle(false, W && W.v2_base && W.v2_base.red),
          kmt: new FrozenBrainBundle(false, W && W.v2_base && W.v2_base.kmt),
        },
      };

      // 換邊心智預判器：紅方掛載前世藍方千二局凍結腦、藍方掛載前世紅方千二局凍結腦！
      this.oppPredictor = {
        red: this.brains.base.kmt,
        kmt: this.brains.base.red,
      };

      // 預設雙方啟用最新千二局【心智預判白箱】＋【靈活奇謀（溫度 1.00，兼顧平衡與跳脫思維變招）】
      this.coreBySide = { red: "tom", kmt: "tom" };
      this.styleBySide = { red: "creative", kmt: "creative" };
      this.doctrineBySide = { red: { id: "", name: "" }, kmt: { id: "", name: "" } };
      this.syncDoctrineLabel("red");
      this.syncDoctrineLabel("kmt");

      this.lastStateRef = null;
      this.tacticCounts = {};
      this.turnGuard = {
        lastInitiative: null,
        keepStreak: 0,
        toggledUnitIds: new Set(),
        scoutRelocatedThisStreak: false,
      };
      this.lastPredictionByObserver = { red: null, kmt: null };
    }

    syncDoctrineLabel(side) {
      const c = CORE_META[this.coreBySide[side]] || CORE_META.tom;
      const s = STYLE_META[this.styleBySide[side]] || STYLE_META.creative;
      this.doctrineBySide[side] = {
        id: `${c.id}_${s.id}`,
        name: `${c.name}・${s.name}`,
      };
    }

    setCore(side, core) {
      if (side !== "red" && side !== "kmt") return;
      // 向下相容舊版參數名稱（tree -> tom, rule -> base）
      const norm = core === "base" || core === "rule" ? "base" : "tom";
      this.coreBySide[side] = norm;
      this.syncDoctrineLabel(side);
    }

    setStyle(side, style) {
      if (side !== "red" && side !== "kmt") return;
      const norm = STYLE_META[style] ? style : "creative";
      this.styleBySide[side] = norm;
      this.syncDoctrineLabel(side);
    }

    getCoreLabel(side) {
      return this.doctrineBySide[side] ? this.doctrineBySide[side].name : "心智預判白箱・靈活奇謀";
    }

    getTemp(side) {
      const st = STYLE_META[this.styleBySide[side]] || STYLE_META.creative;
      return st.temp;
    }

    getActiveBrain(side, coreOverride = null) {
      const c = coreOverride ? (coreOverride === "base" || coreOverride === "rule" ? "base" : "tom") : this.coreBySide[side];
      return this.brains[c][side];
    }

    getWhiteBoxSummary(side) {
      const core = this.coreBySide[side];
      const brain = this.getActiveBrain(side);
      const top = brain.mainHead.getTopWeights(4, 3);
      return {
        side,
        core,
        coreName: CORE_META[core].name,
        styleName: STYLE_META[this.styleBySide[side]].name,
        temp: this.getTemp(side),
        gamesLearned: brain.gamesLearned,
        dimMain: brain.mainHead.D,
        dimInit: brain.initHead.D,
        topPositive: top.positive,
        topNegative: top.negative,
      };
    }

    resetTacticStats() {
      this.tacticCounts = {};
    }

    recordTactic(tag) {
      if (!tag) return;
      this.tacticCounts[tag] = (this.tacticCounts[tag] || 0) + 1;
    }

    ensureMatchReset(eng) {
      if (this.lastStateRef !== eng.state) {
        this.lastStateRef = eng.state;
        this.turnGuard = {
          lastInitiative: null,
          keepStreak: 0,
          toggledUnitIds: new Set(),
          scoutRelocatedThisStreak: false,
        };
        this.lastPredictionByObserver = { red: null, kmt: null };
      }
    }

    // ==================== 純幾何最短路徑與可達格（嚴格無主觀分數） ====================

    planPathToward(eng, side, color, isSec, startHex, goalHex, budget) {
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      if (!startHex || !goalHex || startHex === goalHex || budget <= 0) return [];

      const bestCost = new Map([[startHex, 0]]);
      const parent = new Map();
      const pq = [{ hex: startHex, cost: 0 }];
      let bestReach = { hex: startHex, dist: helpers.hexDistance(startHex, goalHex), cost: 0 };

      while (pq.length > 0) {
        let minIdx = 0;
        for (let i = 1; i < pq.length; i++) if (pq[i].cost < pq[minIdx].cost) minIdx = i;
        const cur = pq.splice(minIdx, 1)[0];
        if (cur.cost > (bestCost.get(cur.hex) ?? 999)) continue;

        const dGoal = helpers.hexDistance(cur.hex, goalHex);
        if (cur.hex !== startHex && (dGoal < bestReach.dist || (dGoal === bestReach.dist && cur.cost < bestReach.cost))) {
          bestReach = { hex: cur.hex, dist: dGoal, cost: cur.cost };
        }
        if (cur.hex === goalHex) break;

        const h = HEXES[cur.hex];
        if (!h) continue;
        for (const nb of h.nb || []) {
          const leg = eng.checkStepLegality(side, cur.hex, nb);
          if (!leg.ok) continue;
          const sc = eng.getStepMoveCost(color, isSec, cur.hex, nb);
          const nc = helpers.roundHalf(cur.cost + sc);
          if (nc > budget) continue;
          if (nc < (bestCost.get(nb) ?? 999)) {
            bestCost.set(nb, nc);
            parent.set(nb, cur.hex);
            pq.push({ hex: nb, cost: nc });
          }
        }
      }

      if (bestReach.hex === startHex) return [];
      const path = [];
      let p = bestReach.hex;
      while (p && p !== startHex) {
        path.push(p);
        p = parent.get(p);
      }
      path.reverse();
      return path;
    }

    bfsReachableHexes(eng, side, color, isSec, startHex, budget) {
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      const bestCost = new Map([[startHex, 0]]);
      const parent = new Map();
      const pq = [{ hex: startHex, cost: 0 }];
      while (pq.length > 0) {
        let minIdx = 0;
        for (let i = 1; i < pq.length; i++) if (pq[i].cost < pq[minIdx].cost) minIdx = i;
        const cur = pq.splice(minIdx, 1)[0];
        if (cur.cost > (bestCost.get(cur.hex) ?? 999)) continue;
        const h = HEXES[cur.hex];
        if (!h) continue;
        for (const nb of h.nb || []) {
          const leg = eng.checkStepLegality(side, cur.hex, nb);
          if (!leg.ok) continue;
          const sc = eng.getStepMoveCost(color, isSec, cur.hex, nb);
          const nc = helpers.roundHalf(cur.cost + sc);
          if (nc > budget) continue;
          if (nc < (bestCost.get(nb) ?? 999)) {
            bestCost.set(nb, nc);
            parent.set(nb, cur.hex);
            pq.push({ hex: nb, cost: nc });
          }
        }
      }
      const buildPath = (endHex) => {
        const path = [];
        let p = endHex;
        while (p && p !== startHex) {
          path.push(p);
          p = parent.get(p);
        }
        path.reverse();
        return path;
      };
      return { bestCost, buildPath };
    }

    /**
     * 純公開盤面真身嫌疑度估計（100% 嚴格零作弊，絕不讀取敵方底牌，亦絕不依移動消耗反推！）
     */
    estimateEnemyCounterRealProb(pub, c, eng) {
      const hiddenSame = pub.enemyUnitsPublic.filter(
        (u) => u.color === c.color && !u.eliminated && !u.completed && !u.revealed
      );
      const sameCounters = pub.enemyCountersPublic.filter((x) => x.color === c.color);
      if (hiddenSame.length === 0 || sameCounters.length === 0) return 0;
      if (sameCounters.length <= hiddenSame.length) return 1.0;

      const observerSide = c.side === "red" ? "kmt" : "red";
      const pred = this.predictOpponentFromPublic(eng, pub, observerSide);
      const baseP = hiddenSame.length / sameCounters.length;
      const tomSus = pred.suspicionByHex.get(c.hex) || 0.5;
      return clamp(baseP * (0.65 + 0.7 * tomSus), 0.02, 0.99);
    }

    // ==================== 56 維第二版極簡新規特徵構造 ====================

    getGlobalContext(pub, side) {
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const myRev = myLiving.filter((u) => u.revealed).length;
      const oppRev = oppLiving.filter((u) => u.revealed).length;

      let myRes = 0;
      let myResCap = 0;
      let myCubes = 0;
      let oppCubes = 0;
      for (const u of myLiving) {
        myRes += u.blankReserve || 0;
        myResCap += u.blankCap || 0;
        myCubes += u.cubes;
      }
      for (const u of oppLiving) oppCubes += u.cubes;

      const oppNearWipeColors = new Set();
      for (const col of ["red", "black", "blue", "white"]) {
        const us = oppLiving.filter((u) => u.color === col);
        if (us.length > 0 && us.filter((u) => !u.revealed).length === 1) oppNearWipeColors.add(col);
      }
      const myNearWipeColors = new Set();
      for (const col of ["red", "black", "blue", "white"]) {
        const us = myLiving.filter((u) => u.color === col);
        if (us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed)) {
          myNearWipeColors.add(col);
        }
      }

      const vInfo = parseVictoryInfo(pub.victory, side);
      const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
      const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
      const myCommander = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;
      const oppCommander = oppLiving.find((u) => isSupremeCommanderUnit(u)) || null;
      const hasCommanderRule = Boolean(myCommander || oppCommander);

      const scoreLeadNorm = vInfo.hasScore ? clamp((myVP - oppVP) / 8.0) : 0;
      const fullRevEnv =
        vInfo.myFullRevColors.size > 0 && vInfo.oppFullRevColors.size > 0
          ? 0.5
          : vInfo.myFullRevColors.size > 0
            ? 1.0
            : vInfo.oppFullRevColors.size > 0
              ? -1.0
              : 0.0;
      const mapGoalEnv =
        vInfo.myHasMapGoal && !vInfo.oppHasMapGoal
          ? 1.0
          : !vInfo.myHasMapGoal && vInfo.oppHasMapGoal
            ? -1.0
            : vInfo.myHasMapGoal
              ? 0.5
              : 0.0;

      return {
        myLiving,
        oppLiving,
        oppNearWipeColors,
        myNearWipeColors,
        vInfo,
        myCommander,
        oppCommander,
        f44: vInfo.hasScore ? 1.0 : 0.0,
        f45: fullRevEnv,
        f46: mapGoalEnv,
        f47: hasCommanderRule ? 1.0 : 0.0,
        f48: scoreLeadNorm,
        f49: clamp(pub.failureCount / 5, 0, 1),
        f50: myLiving.length > 0 ? myRev / myLiving.length : 0,
        f51: oppLiving.length > 0 ? oppRev / oppLiving.length : 0,
        f52: myResCap > 0 ? myRes / myResCap : 0,
        f53: clamp(pub.actionCount / 120, 0, 1),
        f54: myCubes + oppCubes > 0 ? clamp((myCubes - oppCubes) / (myCubes + oppCubes)) : 0,
        f55: myCommander && myCommander.revealed ? 1.0 : 0.0,
      };
    }

    makeMainFeat(ctx, actionIdx, props = {}) {
      const x = new Float64Array(V2_MAIN_FEATURE_NAMES.length);
      if (actionIdx >= 0 && actionIdx < 23) x[actionIdx] = 1.0;
      if (props.keep) x[23] = 1.0;
      if (props.handover) x[24] = 1.0;
      if (props.si) x[25] = 1.0;
      if (props.vfori) x[26] = 1.0;
      if (props.revealsSelf) x[27] = 1.0;
      if (props.enemySparsity !== undefined) x[28] = clamp(props.enemySparsity);
      if (props.reconModNorm !== undefined) x[29] = clamp(props.reconModNorm);
      if (props.targetIntel) x[30] = 1.0;
      if (props.triggersWipe) x[31] = 1.0;
      if (props.preventsWipe) x[32] = 1.0;
      if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
      if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
      if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
      if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
      if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
      if (props.cubeAdvNorm !== undefined) x[38] = clamp(props.cubeAdvNorm);
      if (props.leaderKillChance) x[39] = 1.0;
      if (props.huntCommander) x[40] = 1.0;
      if (props.guardCommander) x[41] = 1.0;
      if (props.goalProgress) x[42] = clamp(props.goalProgress, 0, 1);
      if (props.airbasePureSuppress) x[43] = 1.0;

      x[44] = ctx.f44;
      x[45] = ctx.f45;
      x[46] = ctx.f46;
      x[47] = ctx.f47;
      x[48] = ctx.f48;
      x[49] = ctx.f49;
      x[50] = ctx.f50;
      x[51] = ctx.f51;
      x[52] = ctx.f52;
      x[53] = ctx.f53;
      x[54] = ctx.f54;
      x[55] = ctx.f55;
      return x;
    }

    // ==================== 56 維合法候選行動枚舉（與訓練集完全同構） ====================

    enumerateBaseMainCandidates(eng, pub, side, rng) {
      const DATA = root.INTEL_GAME_DATA;
      const HEXES = DATA.hexes;
      const FERRIES = DATA.ferries || {};
      const helpers = root.INTEL_HELPERS;
      const ctx = this.getGlobalContext(pub, side);
      const { myLiving, oppLiving, vInfo, myCommander, oppCommander } = ctx;
      const candidates = [];
      const allowKeepAction = this.turnGuard.keepStreak < 6;
      const oppRevealed = oppLiving.filter((u) => u.revealed && u.hex);
      const oppCommanderRevealedHex = oppCommander && oppCommander.revealed && oppCommander.hex ? oppCommander.hex : null;

      // 1. 【1. 隱匿佈霧】
      if (allowKeepAction) {
        for (const u of myLiving) {
          if (!eng.canHideOrReplenish(u.id)) continue;
          if (u.revealed && this.turnGuard.toggledUnitIds.has(`H:${u.id}`)) continue;
          const prevents = u.revealed && (ctx.myNearWipeColors.has(u.color) || vInfo.oppFullRevColors.has(u.color));
          const isCmd = isSupremeCommanderUnit(u);
          candidates.push({
            kind: "hide",
            keepsInit: true,
            onExecTag: u.revealed ? `F:${u.id}` : null,
            label: u.revealed ? `隱匿佈霧:${u.name}` : `本隊補霧:${u.name}`,
            actionName: "1. 隱匿佈霧",
            tacticTag: isCmd ? "統帥護駕" : prevents ? "搶救全色清場" : "隱匿佈霧",
            choiceText: u.revealed
              ? `將位於 ${helpers.hexLabel(u.hex)} 的【${u.name}】翻回問號面並動用本隊儲備補霧（保留主動權）。`
              : `於 ${helpers.hexLabel(u.hex)} 為隱蔽中的【${u.name}】補放本隊儲備空白增厚迷霧（保留主動權）。`,
            features: this.makeMainFeat(ctx, 0, {
              keep: true,
              preventsWipe: prevents,
              guardCommander: isCmd,
              terrainSafety: HEXES[u.hex] && HEXES[u.hex].fog ? 0.5 : 0,
            }),
            exec: () => eng.actionHideAndFog(u.id),
          });
        }
      }

      // 2. 【9. 主動翻牌】
      if (allowKeepAction) {
        const flipOpts = eng.getLegalFlipOwnCounterOptions(side);
        const realFlips = flipOpts.filter((o) => o.isReal);
        for (const opt of realFlips) {
          const u = opt.realUnit;
          if (!u || this.turnGuard.toggledUnitIds.has(`F:${u.id}`)) continue;
          const sameHexEnemy = oppRevealed.some((e) => e.hex === opt.counter.hex);
          const isTargetHex = eng.getScenarioTargetHexes(side).includes(opt.counter.hex);
          candidates.push({
            kind: "flip_real",
            keepsInit: true,
            onExecTag: `H:${u.id}`,
            label: `主動翻真身:${u.name}`,
            actionName: "9. 主動翻牌",
            tacticTag: sameHexEnemy ? "亮牌準備開戰" : "主動亮牌控場",
            choiceText: `主動翻開位於 ${helpers.hexLabel(opt.counter.hex)} 的己方真身【${u.name}】明牌留駐（保留主動權）。`,
            features: this.makeMainFeat(ctx, 1, {
              keep: true,
              revealsSelf: true,
              goalProgress: isTargetHex ? 0.8 : 0,
              huntCommander: Boolean(oppCommanderRevealedHex && oppCommanderRevealedHex === opt.counter.hex),
              cubeAdvNorm: sameHexEnemy ? 0.4 : 0,
            }),
            exec: () => eng.actionFlipOwnCounter(opt.counter.id, null),
          });
        }
        const blankFlips = flipOpts.filter((o) => !o.isReal && o.receivers && o.receivers.length > 0);
        if (blankFlips.length > 0) {
          const seenColor = new Set();
          const shuffled = [...blankFlips].sort(() => rng() - 0.5);
          for (const opt of shuffled) {
            if (seenColor.has(opt.counter.color)) continue;
            seenColor.add(opt.counter.color);
            const recv =
              opt.receivers.find((u) => isSupremeCommanderUnit(u) && u.revealed) ||
              opt.receivers.find((u) => u.revealed) ||
              opt.receivers[0];
            if (!recv) continue;
            candidates.push({
              kind: "recall_blank",
              keepsInit: true,
              label: `示牌收空白->${recv.name}`,
              actionName: "9. 主動翻牌",
              tacticTag: "示牌回收空白",
              choiceText: `翻開位於 ${helpers.hexLabel(opt.counter.hex)} 的空白問號向對手確認後歸入【${recv.name}】儲備（保留主動權）。`,
              features: this.makeMainFeat(ctx, 2, {
                keep: true,
                preventsWipe: recv.revealed && ctx.myNearWipeColors.has(recv.color),
                guardCommander: isSupremeCommanderUnit(recv),
              }),
              exec: () => eng.actionFlipOwnCounter(opt.counter.id, recv.id),
            });
          }
        }
      }

      // 3. 三表偵查（表一實兵／表二空偵／表三滲透）
      const addReconCandidates = (targets, tableKind, featIdx) => {
        const seenHexColor = new Set();
        const actLabel =
          tableKind === "air" ? "6. 空軍偵照" : tableKind === "infiltrate" ? "7. 滲透偵查" : "4. 偵查掃雷";
        const kindTag =
          tableKind === "air" ? "表二空軍偵照" : tableKind === "infiltrate" ? "表三滲透掃雷" : "表一實兵掃雷";
        for (const tc of targets) {
          const key = `${tc.hex}|${tc.color}|${tc.intel ? 1 : 0}`;
          if (seenHexColor.has(key)) continue;
          seenHexColor.add(key);
          const mod = eng.computeReconModifiers(side, tc, tableKind);
          const triggersWipe = ctx.oppNearWipeColors.has(tc.color) || vInfo.myFullRevColors.has(tc.color);
          const colName = (helpers.COLOR_META[tc.color] && helpers.COLOR_META[tc.color].name) || "敵方";
          const modStr = mod.totalMod >= 0 ? `＋${mod.totalMod}` : `－${Math.abs(mod.totalMod)}`;
          candidates.push({
            kind: tableKind === "air" ? "air_recon" : tableKind === "infiltrate" ? "infiltrate" : "recon",
            label: `${tableKind}偵查@${tc.hex}`,
            actionName: actLabel,
            tacticTag: triggersWipe ? "破霧清場掃雷" : kindTag,
            choiceText: `發動【${kindTag}】查探 ${helpers.hexLabel(tc.hex)} 的${colName}問號（總修正 ${modStr}，需達 9 翻牌）。`,
            features: this.makeMainFeat(ctx, featIdx, {
              si: mod.totalMod < 2,
              vfori: mod.totalMod >= 2,
              enemySparsity: (4 - mod.enemyHiddenInHex) / 3,
              reconModNorm: mod.totalMod / 6,
              targetIntel: tc.intel,
              triggersWipe,
              goalProgress: vInfo.myFullRevColors.has(tc.color) ? 0.9 : 0,
            }),
            exec: () => eng.executeRecon(tc.id, tableKind),
          });
        }
      };
      addReconCandidates(eng.getLegalGroundReconTargets(side), "ground", 10);
      if (side === "kmt") addReconCandidates(eng.getLegalAirReconTargets(), "air", 11);
      addReconCandidates(eng.getLegalInfiltrateTargets(side), "infiltrate", 12);

      // 4. 【7. 佈設偵察兵】
      const scoutHexes = eng.getLegalScoutDeployHexes(side);
      if (scoutHexes.length > 0) {
        const existingScouts = pub.scouts[side] || [];
        const atCap = existingScouts.length >= pub.scoutCap;
        const fromHex = atCap ? existingScouts[0].hex : null;
        const enemyHexSet = new Set(pub.enemyCountersPublic.map((c) => c.hex));
        const enemyOnScout = scoutHexes.filter((h) => enemyHexSet.has(h));
        const emptyScout = scoutHexes.filter((h) => !enemyHexSet.has(h));

        for (const sh of enemyOnScout.slice(0, 3)) {
          candidates.push({
            kind: "scout",
            label: `偵察兵貼敵@${sh}`,
            actionName: "7. 佈設偵察兵",
            tacticTag: "貼敵掛情報",
            choiceText: `派遣偵察兵直插 ${helpers.hexLabel(sh)}，立即替格內敵方問號掛上「情報（下次偵查＋2）」標記！`,
            features: this.makeMainFeat(ctx, 13, { si: true, targetIntel: true, reconModNorm: 0.5 }),
            exec: () => eng.actionDeployScout(sh, fromHex),
          });
        }
        if (allowKeepAction && !this.turnGuard.scoutRelocatedThisStreak && emptyScout.length > 0) {
          const sh = emptyScout[Math.floor(rng() * emptyScout.length)];
          candidates.push({
            kind: "scout",
            keepsInit: true,
            isScoutReloc: true,
            label: `偵察兵空地伏哨@${sh}`,
            actionName: "7. 佈設偵察兵",
            tacticTag: "前沿設伏哨",
            choiceText: `將偵察兵潛伏佈設至 ${helpers.hexLabel(sh)} 監視敵軍動向（保留主動權）。`,
            features: this.makeMainFeat(ctx, 13, { keep: true, terrainSafety: HEXES[sh] && HEXES[sh].hw ? 0.5 : 0 }),
            exec: () => eng.actionDeployScout(sh, fromHex),
          });
        }
      }

      // 5. 【6. 空軍空襲轟炸】
      if (side === "kmt") {
        for (const tgt of eng.getLegalAirStrikeTargets()) {
          const isCmd = isSupremeCommanderUnit(tgt);
          const hasLeader = tgt.leaders && tgt.leaders.length > 0;
          candidates.push({
            kind: "air_strike",
            label: `空襲:${tgt.name}`,
            actionName: "6. 空軍轟炸",
            tacticTag: isCmd ? "空襲斬首統帥" : "空軍轟炸",
            choiceText: `起飛國軍航空隊空襲 ${helpers.hexLabel(tgt.hex)} 已暴露的【${tgt.name}（${tgt.cubes} 塊）】！`,
            features: this.makeMainFeat(ctx, 14, {
              si: true,
              cubeAdvNorm: (tgt.cubes - 3) / 6,
              leaderKillChance: hasLeader && tgt.cubes <= 2,
              huntCommander: isCmd,
              goalProgress: vInfo.hasScore ? 0.6 : isCmd ? 1.0 : 0.2,
            }),
            exec: () => eng.actionAirStrike(tgt.id),
          });
        }
      }

      // 6. 【7. 黑游擊隊隱密伏擊】
      if (side === "red") {
        for (const amb of eng.getLegalGuerrillaAmbushTargets(side)) {
          const tgtU = amb.targetKind === "unit" ? oppLiving.find((u) => u.id === amb.targetId) : null;
          const isCmd = Boolean(tgtU && isSupremeCommanderUnit(tgtU));
          const hasLeader = Boolean(tgtU && tgtU.leaders && tgtU.leaders.length > 0);
          candidates.push({
            kind: "guerrilla_ambush",
            label: `黑游擊伏擊@${amb.hex}`,
            actionName: "7. 游擊伏擊",
            tacticTag: isCmd ? "游擊斬首伏擊" : "黑游擊伏擊",
            choiceText: `發動黑游擊隊於 ${helpers.hexLabel(amb.hex)} 進行隱密山地伏擊！`,
            features: this.makeMainFeat(ctx, 15, {
              vfori: true,
              targetIntel: amb.targetKind === "counter",
              terrainSafety: HEXES[amb.hex] && HEXES[amb.hex].lv >= 4 ? 0.8 : 0,
              leaderKillChance: Boolean(tgtU && hasLeader && tgtU.cubes <= 2),
              huntCommander: isCmd,
            }),
            exec: () => eng.actionGuerrillaAmbush(amb.guerrillaId, amb.targetKind, amb.targetId),
          });
        }
      }

      // 7. 【5. 圍殲交戰】
      for (const pair of eng.getLegalEngagePairs(side)) {
        const att = pair.attacker;
        const def = pair.defender;
        if (!att || !def) continue;
        const isGarr = Boolean(pair.isAirbaseAssault || def.isGarrison);
        const isCmd = !isGarr && isSupremeCommanderUnit(def);
        const hasLeader = !isGarr && def.leaders && def.leaders.length > 0;
        const isNeededAir = isGarr && vInfo.myAirHexSet.has(pair.hexId);
        candidates.push({
          kind: "engage",
          label: `圍殲:${att.name}對${def.name}`,
          actionName: "5. 圍殲交戰",
          tacticTag: isCmd ? "統帥斬首會戰" : isGarr ? "強攻癱瘓機場" : "三區山地圍殲",
          choiceText: `令【${att.name}（${att.cubes} 塊）】於 ${helpers.hexLabel(pair.hexId)} 向【${def.name}（${def.cubes} 塊）】發動圍殲交戰！`,
          features: this.makeMainFeat(ctx, 16, {
            vfori: true,
            revealsSelf: !att.revealed,
            cubeAdvNorm: (att.cubes - def.cubes) / 8,
            leaderKillChance: Boolean(hasLeader && def.cubes <= 3),
            huntCommander: isCmd,
            airbasePureSuppress: isGarr,
            goalProgress: isNeededAir ? 1.0 : isCmd ? 1.0 : !isGarr && vInfo.hasScore ? 0.7 : 0,
          }),
          exec: () => eng.actionEngage(att.id, def.id),
        });
      }

      // 8. 【8. 亮牌宣告】
      for (const obj of eng.getLegalObjectiveActions(side)) {
        const u = myLiving.find((x) => x.id === obj.unitId);
        candidates.push({
          kind: "objective",
          label: obj.label,
          actionName: "8. 亮牌宣告",
          tacticTag: "亮牌達標宣告",
          choiceText: `亮出真身發動【${obj.label}】，正面推進劇本勝利目標！`,
          features: this.makeMainFeat(ctx, 17, {
            si: true,
            revealsSelf: Boolean(u && !u.revealed),
            goalProgress: 1.0,
          }),
          exec: () => eng.actionDeclareObjective(obj.unitId, obj.type),
        });
      }

      // 9. 【3. 整編拆分／合併／工程】
      for (const u of myLiving) {
        if (eng.canSplitUnit(u.id).ok && u.cubes >= 3) {
          const half = Math.floor(u.cubes / 2);
          const splitOpts = [1];
          if (half > 1 && half !== 1) splitOpts.push(half);
          for (const take of splitOpts) {
            candidates.push({
              kind: "split",
              label: `拆分:${u.name}拆${take}塊`,
              actionName: "3. 整編拆分",
              tacticTag: take === 1 ? "拆一塊輕騎擴霧" : "分兵擴增問號",
              choiceText: `將【${u.name}（${u.cubes} 塊）】拆出 ${take} 塊獨立縱隊以擴充問號上限與機動彈性（觸發爭權）。`,
              features: this.makeMainFeat(ctx, 18, {
                vfori: true,
                revealsSelf: !u.revealed,
                declaredMpNorm: take <= 5 ? 0.8 : 0.2,
                moveRatio: take / u.cubes,
              }),
              exec: () => eng.actionSplitUnit(u.id, take),
            });
          }
        }
      }
      const seenMerge = new Set();
      for (const a of myLiving) {
        for (const b of myLiving) {
          if (a.id === b.id || a.color !== b.color || a.hex !== b.hex || a.isSecurityCorps !== b.isSecurityCorps) continue;
          const k = `${a.id}->${b.id}`;
          if (seenMerge.has(k)) continue;
          const maxC = eng.getMaxCubes(b);
          if (a.cubes + b.cubes > maxC) continue;
          seenMerge.add(k);
          candidates.push({
            kind: "merge",
            label: `合併:${a.name}->${b.name}`,
            actionName: "3. 整編合併",
            tacticTag: "合兵攥拳決戰",
            choiceText: `於 ${helpers.hexLabel(a.hex)} 將【${a.name}】併入【${b.name}】集中主力（觸發爭權）。`,
            features: this.makeMainFeat(ctx, 19, {
              vfori: true,
              revealsSelf: !a.revealed || !b.revealed,
              cubeAdvNorm: (a.cubes + b.cubes - 6) / 8,
            }),
            exec: () => eng.actionMergeUnits(a.id, b.id, a.cubes),
          });
        }
      }

      // 工程類
      for (const u of myLiving) {
        if (side === "red" && !pub.zhaxiDone && u.hex === "1206") {
          candidates.push({
            kind: "zhaxi",
            label: `扎西整編:${u.name}`,
            actionName: "3. 扎西整編",
            tacticTag: "扎西縮編精簡",
            choiceText: `令【${u.name}】於 1206 扎西完成縮編整編，解除輜重拖累！`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, goalProgress: 1.0 }),
            exec: () => eng.actionSpecialReorg(u.id, "zhaxi"),
          });
        }
        const h = HEXES[u.hex];
        if (side === "red" && h) {
          for (const nb of h.nb || []) {
            const ek = helpers.edgeKey(u.hex, nb);
            if (FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
              candidates.push({
                kind: "boats",
                label: `奪船:${u.name}@${ek}`,
                actionName: "3. 渡口奪船",
                tacticTag: "搶渡奪船",
                choiceText: `令【${u.name}】搶佔【${FERRIES[ek].name || ek}】渡船，開闢強渡大江通道！`,
                features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, goalProgress: 0.7 }),
                exec: () => eng.actionSpecialReorg(u.id, "boats", ek),
              });
              break;
            }
          }
        }
        for (const bInfo of eng.getAdjacentIntactBridges(u.hex)) {
          if (eng.canDestroyBridge(u.id, bInfo.ek).ok) {
            candidates.push({
              kind: "destroy_bridge",
              label: `破壞橋渡:${u.name}@${bInfo.ek}`,
              actionName: "3. 破壞橋渡",
              tacticTag: "斷橋阻敵",
              choiceText: `令【${u.name}】破壞【${bInfo.name || bInfo.ek}】封斷江渡通道（對手奪權）！`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
              exec: () => eng.actionDestroyBridge(u.id, bInfo.ek),
            });
            break;
          }
        }
        for (const bInfo of eng.getAdjacentBrokenBridges(u.hex)) {
          if (eng.canRepairBridge(u.id, bInfo.ek).ok) {
            candidates.push({
              kind: "repair_bridge",
              label: `搶修斷橋:${u.name}@${bInfo.ek}`,
              actionName: "3. 工兵搶修",
              tacticTag: "工兵搶修復渡",
              choiceText: `令【${u.name}】搶修已斷之【${bInfo.name || bInfo.ek}】重開交通線！`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
              exec: () => eng.actionRepairBridge(u.id, bInfo.ek),
            });
            break;
          }
        }
        if (side === "red" && pub.markers.pontoonBridges.size < 3 && h) {
          for (const nb of h.nb || []) {
            const ek = helpers.edgeKey(u.hex, nb);
            if (DATA.unbridgedRivers && DATA.unbridgedRivers[ek] && !pub.markers.pontoonBridges.has(ek)) {
              candidates.push({
                kind: "pontoon",
                label: `架臨時浮橋:${u.name}@${ek}`,
                actionName: "3. 架設浮橋",
                tacticTag: "赤水架浮橋",
                choiceText: `令【${u.name}】於赤水河邊線架設臨時浮橋，打通跨河奇襲走廊！`,
                features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
                exec: () => eng.actionBuildPontoon(u.id, ek),
              });
              break;
            }
          }
        }
        if (side === "kmt" && eng.canBuildPillbox(u.id).ok) {
          candidates.push({
            kind: "pillbox",
            label: `築碉:${u.name}@${u.hex}`,
            actionName: "3. 構築碉堡",
            tacticTag: "築碉固守",
            choiceText: `令【${u.name}】於 ${helpers.hexLabel(u.hex)} 構築碉堡群強化防線！`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
            exec: () => eng.actionBuildPillbox(u.id),
          });
        }
        if (eng.canRecruitAtTown(u.id).ok) {
          candidates.push({
            kind: "town_recruit",
            label: `城鎮擴紅整補:${u.name}`,
            actionName: "3. 城鎮整補",
            tacticTag: side === "red" ? "擴紅籌糧" : "地方整補",
            choiceText: `令【${u.name}】於 ${helpers.hexLabel(u.hex)} 就地整補擴充兵力木塊！`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, cubeAdvNorm: 0.3 }),
            exec: () => eng.actionTownRecruit(u.id),
          });
        }
      }
      for (const r of pub.reinforcements || []) {
        if (r.side === side && (myLiving.length < 8 || (r.name && r.name.includes("三人團")))) {
          candidates.push({
            kind: "reinforcement",
            label: `調用增援:${r.name}`,
            actionName: "3. 調用增援",
            tacticTag: "投入戰略增援",
            choiceText: `調動戰略增援【${r.name}】投入戰場！`,
            features: this.makeMainFeat(ctx, 20, { si: true, cubeAdvNorm: 0.5 }),
            exec: () => eng.actionDeployReinforcement(r.idx),
          });
        }
      }
      if (side === "red" && !pub.burnBaggageDone && eng.state.scenario.structured.canBurnBaggage && !pub.zhaxiDone) {
        candidates.push({
          kind: "burn_baggage",
          label: "火燒輜重輕裝",
          actionName: "3. 火燒輜重",
          tacticTag: "輕裝急進",
          choiceText: "果斷火燒輜重解除全軍重裝備束縛，換取高速機動力！",
          features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: true, goalProgress: 0.5 }),
          exec: () => eng.actionBurnBaggageSc09(),
        });
      }
      if (side === "kmt" && allowKeepAction) {
        for (const u of myLiving) {
          const h = HEXES[u.hex];
          if (!h) continue;
          for (const nb of h.nb || []) {
            const ek = helpers.edgeKey(u.hex, nb);
            if (FERRIES[ek] && FERRIES[ek].breakout && pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
              candidates.push({
                kind: "burn_boats",
                keepsInit: true,
                label: `焚船斷渡@${ek}`,
                actionName: "3. 焚船封江",
                tacticTag: "焦土封江",
                choiceText: `令【${u.name}】焚毀【${FERRIES[ek].name || ek}】已備渡船，徹底切斷敵軍北渡之路！`,
                features: this.makeMainFeat(ctx, 20, { keep: true, revealsSelf: !u.revealed }),
                exec: () => eng.actionKmtBurnBoatsSc11(u.id, ek),
              });
              break;
            }
          }
        }
      }

      // 10. 將領特技
      if (allowKeepAction) {
        for (const item of eng.getAvailableLeaderSkills(side)) {
          if (item.uses <= 0) continue;
          const ld = item.leader;
          const t = ld.skillType;
          if (t === "lin_biao" && eng.state.pendingInitiative) continue;
          if ((t === "lin_biao" || t === "boost_mp2" || t === "clear_intel") && !item.unit) continue;
          if (t === "all_hide") {
            const anyExp = myLiving.some((u) => u.revealed);
            const anyRes = myLiving.some((u) => !u.revealed && (u.blankReserve || 0) > 0);
            if (!anyExp && !anyRes) continue;
          }
          if ((t === "reveal_intel" || t === "xue_net") && pub.enemyCountersPublic.length === 0) continue;
          if (t === "auto_boats") {
            if (!item.unit) continue;
            const h = HEXES[item.unit.hex];
            const hasFerry =
              h &&
              (h.nb || []).some((nb) => {
                const ek = helpers.edgeKey(item.unit.hex, nb);
                return FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek);
              });
            if (!hasFerry) continue;
          }
          if (t === "free_ambush") {
            if (!item.unit) continue;
            const hasTgt =
              oppRevealed.some((e) => e.hex === item.unit.hex) ||
              pub.enemyCountersPublic.some((c) => c.hex === item.unit.hex);
            if (!hasTgt) continue;
          }
          if (t === "auto_fort" && pub.leaderBuffs && pub.leaderBuffs.fortReady && pub.leaderBuffs.fortReady[side]) continue;
          if (t === "attack_plus2" && pub.leaderBuffs && pub.leaderBuffs.attackPlus2 && pub.leaderBuffs.attackPlus2[side]) continue;
          if (t === "die_to_6" && pub.leaderBuffs && pub.leaderBuffs.dieTo6 && pub.leaderBuffs.dieTo6[side]) continue;
          if (t === "mao_scheme" && pub.leaderBuffs && pub.leaderBuffs.reconPlus2 && pub.leaderBuffs.reconPlus2[side]) continue;
          if ((t === "lin_biao" || t === "boost_mp2") && pub.leaderBuffs && pub.leaderBuffs.mpBoostUnitId) continue;

          candidates.push({
            kind: "leader_skill",
            keepsInit: t !== "free_ambush",
            leaderName: item.leaderName,
            label: `特技:${item.leaderName}【${ld.skillName}】`,
            actionName: "將領特技",
            tacticTag: `${item.leaderName}・${ld.skillName}`,
            choiceText: `發動【${item.leaderName}・${ld.skillName}】史實將領特技！`,
            features: this.makeMainFeat(ctx, 21, {
              keep: true,
              preventsWipe: t === "all_hide" && ctx.myNearWipeColors.size > 0,
              guardCommander: Boolean(t === "all_hide" && myCommander && myCommander.revealed),
              goalProgress: t === "auto_boats" ? 0.8 : 0,
            }),
            exec: () => eng.actionUseLeaderSkill(item.leaderName),
          });
        }
      }

      // 11. 【2. 行軍移動】
      this.appendV2MoveCandidates(candidates, eng, pub, side, ctx, rng);

      // 12. 主動讓權
      candidates.push({
        kind: "handover",
        label: "主動讓出主動權",
        actionName: "移交主動權",
        tacticTag: "主動蓄勢讓權",
        choiceText: "評估盤面暫無更佳動作，主動移交主動權以待後發制人。",
        features: this.makeMainFeat(ctx, 22, { handover: true }),
        exec: () => {
          eng.handoverInitiative("主動讓權");
          return { ok: true };
        },
      });

      return candidates;
    }

    appendV2MoveCandidates(candidates, eng, pub, side, ctx, rng) {
      const DATA = root.INTEL_GAME_DATA;
      const HEXES = DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      const { myLiving, oppLiving, myCommander, oppCommander } = ctx;
      const oppSide = side === "red" ? "kmt" : "red";

      const myObjHexes = [
        ...new Set([...eng.getScenarioTargetHexes(side), ...(side === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
      ];
      const oppObjHexes = [...new Set(eng.getScenarioTargetHexes(oppSide))];
      const airbaseHexes = (DATA.meta.airbases || []).filter((ab) =>
        side === "red" ? eng.isAirbaseActive(ab) : eng.isAirbaseControlledByRed(ab)
      );
      const oppCommanderHex = oppCommander && oppCommander.revealed && oppCommander.hex ? oppCommander.hex : null;
      const enemyHexes = [
        ...new Set([
          ...pub.enemyCountersPublic.map((c) => c.hex),
          ...oppLiving.filter((u) => u.revealed && u.hex).map((u) => u.hex),
        ]),
      ];

      const nearestOf = (fromHex, pool) => {
        let best = null;
        let bestD = 999;
        for (const h of pool) {
          const d = helpers.hexDistance(fromHex, h);
          if (d < bestD) {
            bestD = d;
            best = h;
          }
        }
        return { hex: best, dist: bestD };
      };

      const evalTerrainSafety = (fromHex, toHex) => {
        const hTo = HEXES[toHex];
        let s = 0;
        if (hTo && hTo.fog) s += 0.6;
        if (side === "red") {
          const wasAir = eng.isWithinAirRange(fromHex);
          const nowAir = eng.isWithinAirRange(toHex);
          if (wasAir && !nowAir) s += 0.5;
          if (!wasAir && nowAir) s -= 0.7;
        }
        return clamp(s);
      };

      // (A) 背面問號行軍
      const myColors = [...new Set(myLiving.map((u) => u.color))];
      for (const col of myColors) {
        const hiddenUnits = myLiving.filter((u) => u.color === col && !u.revealed);
        const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
        if (hiddenUnits.length === 0 || colCounters.length === 0) continue;

        const declUnit = [...hiddenUnits].sort((a, b) => b.mp - a.mp)[0];
        const budget = declUnit.mp;
        const isSec = Boolean(declUnit.isSecurityCorps);
        const colName = (helpers.COLOR_META[col] && helpers.COLOR_META[col].name) || "己方";
        const byHex = new Map();
        for (const c of colCounters) {
          if (!byHex.has(c.hex)) byHex.set(c.hex, []);
          byHex.get(c.hex).push(c);
        }
        const hexList = [...byHex.keys()];

        const tryPushMove = (featIdx, labelTag, subsetCounters, targetMode, targetPool, extraProps = {}) => {
          if (!subsetCounters || subsetCounters.length === 0) return;
          const grouped = new Map();
          for (const c of subsetCounters) {
            if (!grouped.has(c.hex)) grouped.set(c.hex, []);
            grouped.get(c.hex).push(c);
          }
          const plans = [];
          let distDeltaSum = 0;
          let safetySum = 0;
          let hasRealMoved = false;
          let hasBlankMoved = false;
          let movedCommander = false;
          let primaryDest = null;

          for (const [hx, grp] of grouped.entries()) {
            let path = [];
            let targetHex = null;
            if (targetMode === "toward") {
              const nr = nearestOf(hx, targetPool);
              if (nr.hex && nr.hex !== hx) {
                targetHex = nr.hex;
                path = this.planPathToward(eng, side, col, isSec, hx, targetHex, budget);
              }
            } else if (targetMode === "stack_friend") {
              const nr = nearestOf(hx, hexList.filter((oh) => oh !== hx));
              if (nr.hex) {
                targetHex = nr.hex;
                path = this.planPathToward(eng, side, col, isSec, hx, targetHex, budget);
              }
            } else if (targetMode === "diverge_away") {
              const reach = this.bfsReachableHexes(eng, side, col, isSec, hx, budget);
              const nrEn = nearestOf(hx, enemyHexes);
              let bestH = null;
              let bestD = -1;
              for (const rh of reach.bestCost.keys()) {
                if (rh === hx) continue;
                const dEn = nrEn.hex ? helpers.hexDistance(rh, nrEn.hex) : 3;
                if (dEn > bestD) {
                  bestD = dEn;
                  bestH = rh;
                }
              }
              if (bestH) path = reach.buildPath(bestH);
            } else if (targetMode === "random") {
              const reach = this.bfsReachableHexes(eng, side, col, isSec, hx, budget);
              const choices = [...reach.bestCost.keys()].filter((rh) => rh !== hx);
              if (choices.length > 0) path = reach.buildPath(choices[Math.floor(rng() * choices.length)]);
            }
            if (path.length > 0) {
              const endH = path[path.length - 1];
              if (!primaryDest) primaryDest = endH;
              if (targetHex) distDeltaSum += helpers.hexDistance(hx, targetHex) - helpers.hexDistance(endH, targetHex);
              safetySum += evalTerrainSafety(hx, endH);
              for (const c of grp) {
                if (c.isReal) {
                  hasRealMoved = true;
                  if (myCommander && c.realUnitId === myCommander.id) movedCommander = true;
                } else hasBlankMoved = true;
                plans.push({ tokenId: c.id, path: [...path] });
              }
            }
          }
          if (plans.length === 0) return;
          const decoyFlag = hasBlankMoved && !hasRealMoved ? 1.0 : hasRealMoved && !hasBlankMoved ? -1.0 : 0.0;
          const nGroups = grouped.size || 1;
          candidates.push({
            kind: "move",
            moveTag: labelTag,
            label: `行軍(${col}/${labelTag}):${plans.length}枚`,
            actionName: "2. 行軍移動",
            tacticTag: labelTag,
            choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，啟動 ${plans.length} 枚問號採【${labelTag}】機動${
              primaryDest ? `（指向 ${helpers.hexLabel(primaryDest)}）` : ""
            }並移交主動權。`,
            features: this.makeMainFeat(ctx, featIdx, {
              handover: true,
              declaredMpNorm: (budget - 4) / 2,
              moveRatio: plans.length / colCounters.length,
              distDeltaNorm: distDeltaSum / (5 * nGroups),
              decoyPureFlag: decoyFlag,
              terrainSafety: safetySum / nGroups,
              guardCommander: Boolean(targetMode === "diverge_away" && movedCommander),
              ...extraProps,
            }),
            exec: () => eng.executeMovePlan(col, declUnit.id, plans),
          });
        };

        if (myObjHexes.length > 0) tryPushMove(3, "朝己目標推進", colCounters, "toward", myObjHexes, { goalProgress: 0.75 });
        if (oppObjHexes.length > 0) tryPushMove(4, "攔截敵目標", colCounters, "toward", oppObjHexes);
        if (oppCommanderHex) tryPushMove(5, "圍獵敵統帥", colCounters, "toward", [oppCommanderHex], { huntCommander: true });
        if (enemyHexes.length > 0) {
          tryPushMove(5, "全組逼近敵軍", colCounters, "toward", enemyHexes);
          const onlyBlanks = colCounters.filter((c) => !c.isReal);
          if (onlyBlanks.length > 0) tryPushMove(5, "空白逼近敵軍", onlyBlanks.slice(0, 2), "toward", enemyHexes);
        }
        if (hexList.length >= 2) tryPushMove(6, "靠攏疊厚霧", colCounters, "stack_friend", []);
        const onlyBlanks = colCounters.filter((c) => !c.isReal);
        if (onlyBlanks.length > 0 && (myObjHexes.length > 0 || oppObjHexes.length > 0)) {
          tryPushMove(7, "空白單飛佯動", [onlyBlanks[Math.floor(rng() * onlyBlanks.length)]], "toward", [
            ...myObjHexes,
            ...oppObjHexes,
          ]);
        }
        const onlyReals = colCounters.filter((c) => c.isReal);
        if (onlyReals.length > 0 && enemyHexes.length > 0) tryPushMove(7, "真身繞翼脫離", onlyReals, "diverge_away", []);
        if (airbaseHexes.length > 0) {
          tryPushMove(8, "朝機場推進", colCounters, "toward", airbaseHexes, { airbasePureSuppress: side === "red" });
        }
        const randSubset =
          colCounters.length > 1 && rng() < 0.5 ? [colCounters[Math.floor(rng() * colCounters.length)]] : colCounters;
        tryPushMove(9, "自由機動探索", randSubset, "random", []);
      }

      // (B) 正面已翻開明牌真身單獨行軍
      for (const ru of myLiving.filter((u) => u.revealed)) {
        const budget = ru.mp;
        const isSec = Boolean(ru.isSecurityCorps);
        const isCmd = isSupremeCommanderUnit(ru);
        const tryRevMove = (featIdx, tag, mode, pool, extraProps = {}) => {
          let path = [];
          let tgt = null;
          if (mode === "toward") {
            const nr = nearestOf(ru.hex, pool);
            if (nr.hex && nr.hex !== ru.hex) {
              tgt = nr.hex;
              path = this.planPathToward(eng, side, ru.color, isSec, ru.hex, tgt, budget);
            }
          } else if (mode === "away") {
            const reach = this.bfsReachableHexes(eng, side, ru.color, isSec, ru.hex, budget);
            const nrEn = nearestOf(ru.hex, enemyHexes);
            let bestH = null;
            let bestD = -1;
            for (const rh of reach.bestCost.keys()) {
              if (rh === ru.hex) continue;
              const dEn = nrEn.hex ? helpers.hexDistance(rh, nrEn.hex) : 3;
              if (dEn > bestD) {
                bestD = dEn;
                bestH = rh;
              }
            }
            if (bestH) path = reach.buildPath(bestH);
          }
          if (path.length === 0) return;
          const endH = path[path.length - 1];
          const dd = tgt ? helpers.hexDistance(ru.hex, tgt) - helpers.hexDistance(endH, tgt) : 0;
          candidates.push({
            kind: "move",
            moveTag: `明牌${tag}`,
            label: `明牌行軍(${ru.name}/${tag})`,
            actionName: "2. 行軍移動",
            tacticTag: `明牌${tag}`,
            choiceText: `單獨啟動明牌真身【${ru.name}（移動力 ${budget}）】，由 ${helpers.hexLabel(ru.hex)} 急行至 ${helpers.hexLabel(
              endH
            )}（${tag}）並移交主動權。`,
            features: this.makeMainFeat(ctx, featIdx, {
              handover: true,
              declaredMpNorm: (budget - 4) / 2,
              moveRatio: 1.0,
              distDeltaNorm: dd / 5,
              decoyPureFlag: -1.0,
              terrainSafety: evalTerrainSafety(ru.hex, endH),
              guardCommander: Boolean(mode === "away" && isCmd),
              ...extraProps,
            }),
            exec: () => eng.executeMovePlan(ru.color, ru.id, [{ tokenId: `U:${ru.id}`, path }]),
          });
        };
        if (myObjHexes.length > 0) tryRevMove(3, "朝己目標", "toward", myObjHexes, { goalProgress: 0.85 });
        if (oppObjHexes.length > 0) tryRevMove(4, "攔截敵目標", "toward", oppObjHexes);
        if (oppCommanderHex) tryRevMove(5, "圍獵敵統帥", "toward", [oppCommanderHex], { huntCommander: true });
        if (enemyHexes.length > 0) {
          tryRevMove(5, "逼近敵軍", "toward", enemyHexes);
          tryRevMove(7, "脫離避險", "away", []);
        }
        if (airbaseHexes.length > 0) {
          tryRevMove(8, "朝機場", "toward", airbaseHexes, { airbasePureSuppress: side === "red" });
        }
      }
    }

    // ==================== 嚴格零作弊換邊心智預判引擎 ====================

    predictOpponentFromPublic(eng, pub, observerSide) {
      const oppSide = observerSide === "red" ? "kmt" : "red";
      const oppBrain = this.oppPredictor[observerSide];
      const DATA = root.INTEL_GAME_DATA;
      const HEXES = DATA.hexes;
      const helpers = root.INTEL_HELPERS;

      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppRev = oppLiving.filter((u) => u.revealed && u.hex);
      const oppHidden = oppLiving.filter((u) => !u.revealed);
      const myRev = myLiving.filter((u) => u.revealed && u.hex);

      const oppVInfo = parseVictoryInfo(pub.victory, oppSide);
      const oppVP = oppSide === "red" ? pub.vp.red : pub.vp.kmt;
      const myVP = observerSide === "red" ? pub.vp.red : pub.vp.kmt;

      let oppCubes = 0;
      let myCubes = 0;
      for (const u of oppLiving) oppCubes += u.cubes;
      for (const u of myLiving) myCubes += u.cubes;

      const oppCmd = oppLiving.find((u) => isSupremeCommanderUnit(u)) || null;
      const myCmd = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;
      const myCmdExposedHex = myCmd && myCmd.revealed && myCmd.hex ? myCmd.hex : null;
      const hasCommanderRule = Boolean(oppCmd || myCmd);

      const myNearWipe = ["red", "black", "blue", "white"].some((col) => {
        const us = myLiving.filter((u) => u.color === col);
        return us.length > 0 && us.filter((u) => !u.revealed).length === 1;
      });

      const oppCtx = {
        f44: oppVInfo.hasScore ? 1.0 : 0.0,
        f45:
          oppVInfo.myFullRevColors.size > 0 && oppVInfo.oppFullRevColors.size > 0
            ? 0.5
            : oppVInfo.myFullRevColors.size > 0
              ? 1.0
              : oppVInfo.oppFullRevColors.size > 0
                ? -1.0
                : 0.0,
        f46:
          oppVInfo.myHasMapGoal && !oppVInfo.oppHasMapGoal
            ? 1.0
            : !oppVInfo.myHasMapGoal && oppVInfo.oppHasMapGoal
              ? -1.0
              : oppVInfo.myHasMapGoal
                ? 0.5
                : 0.0,
        f47: hasCommanderRule ? 1.0 : 0.0,
        f48: oppVInfo.hasScore ? clamp((oppVP - myVP) / 8.0) : 0,
        f49: clamp(pub.failureCount / 5, 0, 1),
        f50: oppLiving.length > 0 ? oppRev.length / oppLiving.length : 0,
        f51: myLiving.length > 0 ? myRev.length / myLiving.length : 0,
        f52: 0.35,
        f53: clamp(pub.actionCount / 120, 0, 1),
        f54: oppCubes + myCubes > 0 ? clamp((oppCubes - myCubes) / (oppCubes + myCubes)) : 0,
        f55: oppCmd && oppCmd.revealed ? 1.0 : 0.0,
      };

      const mkOppFeat = (actionIdx, props = {}) => {
        const x = new Float64Array(V2_MAIN_FEATURE_NAMES.length);
        if (actionIdx >= 0 && actionIdx < 23) x[actionIdx] = 1.0;
        if (props.keep) x[23] = 1.0;
        if (props.handover) x[24] = 1.0;
        if (props.si) x[25] = 1.0;
        if (props.vfori) x[26] = 1.0;
        if (props.revealsSelf) x[27] = 1.0;
        if (props.enemySparsity !== undefined) x[28] = clamp(props.enemySparsity);
        if (props.reconModNorm !== undefined) x[29] = clamp(props.reconModNorm);
        if (props.targetIntel) x[30] = 1.0;
        if (props.triggersWipe) x[31] = 1.0;
        if (props.preventsWipe) x[32] = 1.0;
        if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
        if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
        if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
        if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
        if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
        if (props.cubeAdvNorm !== undefined) x[38] = clamp(props.cubeAdvNorm);
        if (props.leaderKillChance) x[39] = 1.0;
        if (props.huntCommander) x[40] = 1.0;
        if (props.guardCommander) x[41] = 1.0;
        if (props.goalProgress) x[42] = clamp(props.goalProgress, 0, 1);
        if (props.airbasePureSuppress) x[43] = 1.0;
        x[44] = oppCtx.f44;
        x[45] = oppCtx.f45;
        x[46] = oppCtx.f46;
        x[47] = oppCtx.f47;
        x[48] = oppCtx.f48;
        x[49] = oppCtx.f49;
        x[50] = oppCtx.f50;
        x[51] = oppCtx.f51;
        x[52] = oppCtx.f52;
        x[53] = oppCtx.f53;
        x[54] = oppCtx.f54;
        x[55] = oppCtx.f55;
        return x;
      };

      const oppObjHexes = [
        ...new Set([...eng.getScenarioTargetHexes(oppSide), ...(oppSide === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
      ];
      const myObjHexes = [...new Set(eng.getScenarioTargetHexes(observerSide))];

      const oppHexInfo = new Map();
      for (const u of oppRev) {
        if (!oppHexInfo.has(u.hex)) oppHexInfo.set(u.hex, { revealedUnits: [], counters: [], colors: new Set() });
        oppHexInfo.get(u.hex).revealedUnits.push(u);
        oppHexInfo.get(u.hex).colors.add(u.color);
      }
      for (const c of pub.enemyCountersPublic) {
        if (!oppHexInfo.has(c.hex)) oppHexInfo.set(c.hex, { revealedUnits: [], counters: [], colors: new Set() });
        oppHexInfo.get(c.hex).counters.push(c);
        oppHexInfo.get(c.hex).colors.add(c.color);
      }

      const maxOppMp = oppLiving.reduce((m, u) => Math.max(m, u.mp || 3), 3);
      const avgOppCubes = oppLiving.length > 0 ? oppCubes / oppLiving.length : 5;

      const hypActions = [];
      const hexHeatRaw = new Map();
      const suspicionRaw = new Map();

      const addHyp = (macro, hex, feat) => {
        const logit = oppBrain.mainHead.scoreOne(feat).logit;
        hypActions.push({ macro, hex, logit });
        return logit;
      };

      const nearestDist = (hx, pool) => {
        let best = 12;
        for (const h of pool) {
          const d = helpers.hexDistance(hx, h);
          if (d < best) best = d;
        }
        return best;
      };

      for (const [hx, info] of oppHexInfo.entries()) {
        const hObj = HEXES[hx];
        const inFog = hObj && hObj.fog ? 1 : 0;
        const inAir = eng.isWithinAirRange(hx);
        const isOppGoal = oppObjHexes.includes(hx);
        const myRevHere = myRev.filter((u) => u.hex === hx);
        const myQHere = pub.friendlyCounters.filter((c) => c.hex === hx);
        const hasActiveAirGarr =
          oppSide === "red" && pub.airbaseGarrisons && pub.airbaseGarrisons[hx] && !pub.airbaseGarrisons[hx].eliminated;
        const oppMaxCubes =
          info.revealedUnits.length > 0
            ? info.revealedUnits.reduce((s, u) => Math.max(s, u.cubes), 0)
            : avgOppCubes;

        let hexPlaus = 0;

        if (isOppGoal) {
          const lObj = addHyp(
            0,
            hx,
            mkOppFeat(17, { si: true, revealsSelf: info.revealedUnits.length === 0, goalProgress: 1.0 })
          );
          hexPlaus += lObj * 0.45;
        }
        if (myRevHere.length > 0 && info.revealedUnits.length > 0) {
          const tgt = myRevHere[0];
          const isCmdTgt = isSupremeCommanderUnit(tgt);
          const lEng = addHyp(
            2,
            hx,
            mkOppFeat(16, {
              vfori: true,
              cubeAdvNorm: (oppMaxCubes - tgt.cubes) / 8,
              leaderKillChance: tgt.leaders && tgt.leaders.length > 0 && tgt.cubes <= 3,
              huntCommander: isCmdTgt,
              goalProgress: isCmdTgt ? 1.0 : oppVInfo.hasScore ? 0.7 : 0,
            })
          );
          hexPlaus += lEng * 0.35;
        }
        if (hasActiveAirGarr) {
          const gc = pub.airbaseGarrisons[hx].cubes;
          const neededAir = oppVInfo.myAirHexSet.has(hx);
          const lAir = addHyp(
            2,
            hx,
            mkOppFeat(16, {
              vfori: true,
              revealsSelf: info.revealedUnits.length === 0,
              cubeAdvNorm: (oppMaxCubes - gc) / 8,
              airbasePureSuppress: true,
              goalProgress: neededAir ? 1.0 : 0.2,
            })
          );
          hexPlaus += lAir * 0.4;
        }
        if (myQHere.length > 0) {
          const triggersWipe = myNearWipe || myQHere.some((c) => oppVInfo.myFullRevColors.has(c.color));
          const hasInf = info.colors.has("black") || info.colors.has("white");
          const lRec = addHyp(
            3,
            hx,
            mkOppFeat(hasInf ? 12 : 10, {
              vfori: true,
              enemySparsity: (4 - myQHere.length) / 3,
              reconModNorm: (Math.max(-3, 4 - myQHere.length) + info.counters.length + info.revealedUnits.length) / 6,
              triggersWipe,
              goalProgress: triggersWipe ? 0.9 : 0,
            })
          );
          hexPlaus += lRec * 0.25;
        }

        const dObj = nearestDist(hx, oppObjHexes);
        if (oppObjHexes.length > 0 && dObj > 0 && dObj <= maxOppMp + 3) {
          const lMv = addHyp(
            1,
            hx,
            mkOppFeat(3, {
              handover: true,
              declaredMpNorm: (maxOppMp - 4) / 2,
              distDeltaNorm: Math.min(maxOppMp, dObj) / 5,
              terrainSafety: inFog ? 0.6 : oppSide === "red" && inAir ? -0.5 : 0,
              goalProgress: 0.75,
            })
          );
          hexPlaus += lMv * 0.3;
        }
        const dInt = nearestDist(hx, myObjHexes);
        if (myObjHexes.length > 0 && dInt > 0 && dInt <= maxOppMp + 3) {
          addHyp(
            1,
            hx,
            mkOppFeat(4, {
              handover: true,
              declaredMpNorm: (maxOppMp - 4) / 2,
              distDeltaNorm: Math.min(maxOppMp, dInt) / 5,
            })
          );
        }
        if (myCmdExposedHex && helpers.hexDistance(hx, myCmdExposedHex) <= maxOppMp + 2) {
          addHyp(
            1,
            myCmdExposedHex,
            mkOppFeat(5, { handover: true, huntCommander: true, declaredMpNorm: (maxOppMp - 4) / 2 })
          );
        }
        if (info.revealedUnits.length > 0) {
          const hasOppCmdHere = info.revealedUnits.some((u) => isSupremeCommanderUnit(u));
          addHyp(
            4,
            hx,
            mkOppFeat(0, { keep: true, preventsWipe: oppHidden.length <= 1, guardCommander: hasOppCmdHere })
          );
        }
        if (info.counters.length > 0) {
          const goalProx = oppObjHexes.length > 0 ? clamp((5 - dObj) / 5, -0.5, 1.0) : 0;
          const terrainMatch = oppBrain.mainHead.wLin[37] * (inFog ? 0.7 : oppSide === "red" && inAir ? -0.6 : 0);
          const goalMatch =
            Math.max(0, oppBrain.mainHead.wLin[3] + oppBrain.mainHead.wLin[42] + oppBrain.mainHead.wLin[17]) *
            0.28 *
            goalProx;
          const stackBias = info.counters.length >= 2 ? 0.25 * Math.min(3, info.counters.length - 1) : 0;
          const intelBonus = info.counters.some((c) => c.intel) ? 0.15 : 0;
          suspicionRaw.set(hx, hexPlaus * 0.35 + terrainMatch + goalMatch + stackBias + intelBonus);
        }
      }

      if (oppSide === "kmt" && !pub.weather.airGrounded) {
        for (const ru of myRev) {
          if (HEXES[ru.hex] && !HEXES[ru.hex].fog && eng.isWithinAirRange(ru.hex)) {
            const isCmd = isSupremeCommanderUnit(ru);
            addHyp(
              2,
              ru.hex,
              mkOppFeat(14, {
                si: true,
                cubeAdvNorm: (ru.cubes - 3) / 6,
                leaderKillChance: ru.leaders && ru.leaders.length > 0 && ru.cubes <= 2,
                huntCommander: isCmd,
                goalProgress: isCmd ? 1.0 : oppVInfo.hasScore ? 0.6 : 0.2,
              })
            );
          }
        }
        for (const fc of pub.friendlyCounters.slice(0, 4)) {
          if (HEXES[fc.hex] && !HEXES[fc.hex].fog && eng.isWithinAirRange(fc.hex)) {
            const cnt = pub.friendlyCounters.filter((x) => x.hex === fc.hex).length;
            addHyp(
              3,
              fc.hex,
              mkOppFeat(11, {
                vfori: true,
                enemySparsity: (4 - cnt) / 3,
                triggersWipe: myNearWipe || oppVInfo.myFullRevColors.has(fc.color),
              })
            );
          }
        }
      }
      if (oppLiving.some((u) => u.cubes >= 3) && oppLiving.length < 8) {
        addHyp(5, null, mkOppFeat(18, { vfori: true, revealsSelf: true }));
      }
      addHyp(6, null, mkOppFeat(21, { keep: true }));
      addHyp(7, null, mkOppFeat(7, { handover: true, decoyPureFlag: 1.0 }));
      if (pub.friendlyCounters.length > 0) {
        addHyp(3, pub.friendlyCounters[0].hex, mkOppFeat(13, { si: true, targetIntel: true }));
      }

      const macroProbs = new Float64Array(V2_MACRO_NAMES.length);
      let maxL = -Infinity;
      for (const ha of hypActions) if (ha.logit > maxL) maxL = ha.logit;
      let sumE = 0;
      for (const ha of hypActions) {
        const w = Math.exp((ha.logit - maxL) / 0.6);
        ha.w = w;
        sumE += w;
      }
      for (const ha of hypActions) {
        const p = sumE > 0 ? ha.w / sumE : 0;
        macroProbs[ha.macro] += p;
        if (ha.hex) hexHeatRaw.set(ha.hex, (hexHeatRaw.get(ha.hex) || 0) + p);
      }

      for (const gh of oppObjHexes) {
        let bestNear = 0;
        for (const hx of oppHexInfo.keys()) {
          const d = helpers.hexDistance(hx, gh);
          if (d <= maxOppMp) {
            const c = (macroProbs[0] + macroProbs[1]) * (1 - d / (maxOppMp + 2));
            if (c > bestNear) bestNear = c;
          }
        }
        if (bestNear > 0) hexHeatRaw.set(gh, (hexHeatRaw.get(gh) || 0) + bestNear * 0.85);
      }

      const hotspotScores = new Map();
      let maxHeat = 1e-6;
      for (const v of hexHeatRaw.values()) if (v > maxHeat) maxHeat = v;
      for (const [hx, v] of hexHeatRaw.entries()) hotspotScores.set(hx, clamp(v / maxHeat, 0, 1));
      const topHotspotHexes = [...hotspotScores.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map((e) => e[0]);

      const suspicionByHex = new Map();
      let topSuspectHex = null;
      if (suspicionRaw.size > 0) {
        let maxS = -Infinity;
        for (const s of suspicionRaw.values()) if (s > maxS) maxS = s;
        let sumS = 0;
        const tmp = [];
        for (const [hx, s] of suspicionRaw.entries()) {
          const e = Math.exp((s - maxS) / 0.75);
          tmp.push([hx, e]);
          sumS += e;
        }
        let bestP = -1;
        for (const [hx, e] of tmp) {
          const p = sumS > 0 ? e / sumS : 0;
          suspicionByHex.set(hx, clamp(p * tmp.length * 0.5, 0, 1));
          if (p > bestP) {
            bestP = p;
            topSuspectHex = hx;
          }
        }
      }

      const ranked = Array.from(macroProbs)
        .map((p, idx) => ({ idx, p }))
        .sort((a, b) => b.p - a.p);

      return {
        observerSide,
        oppSide,
        macroProbs,
        topMacroIdx: ranked[0].idx,
        topMacroName: V2_MACRO_NAMES[ranked[0].idx],
        topMacroProb: ranked[0].p,
        top3Macros: ranked.slice(0, 3).map((x) => x.idx),
        hotspotScores,
        topHotspotHexes,
        suspicionByHex,
        topSuspectHex,
        oppGoalThreat: clamp(macroProbs[0] + macroProbs[1], 0, 1),
        oppCombatThreat: clamp(macroProbs[2], 0, 1),
        oppReconThreat: clamp(macroProbs[3], 0, 1),
      };
    }

    enumerateToMMainCandidates(eng, pub, side, rng) {
      const baseCands = this.enumerateBaseMainCandidates(eng, pub, side, rng);
      const pred = this.predictOpponentFromPublic(eng, pub, side);
      const helpers = root.INTEL_HELPERS;

      const getCandTargetHex = (c) => {
        const m = String(c.label || "").match(/@(\d{4})/);
        return m ? m[1] : null;
      };

      const topHot = pred.topHotspotHexes;
      const isNearHotspot = (hx) => {
        if (!hx || topHot.length === 0) return 0;
        let best = pred.hotspotScores.get(hx) || 0;
        for (const th of topHot) {
          const d = helpers.hexDistance(hx, th);
          if (d === 0) best = Math.max(best, 1.0);
          else if (d === 1) best = Math.max(best, 0.65);
        }
        return best;
      };

      const upgraded = baseCands.map((c) => {
        const x = new Float64Array(V2_TOM_MAIN_FEATURE_NAMES.length);
        x.set(c.features, 0);

        const th = getCandTargetHex(c);
        const hotProx = isNearHotspot(th);
        const susVal = th ? pred.suspicionByHex.get(th) || 0 : 0;
        const isMove = c.kind === "move";
        const mt = c.moveTag || "";
        const isBlockAct =
          c.kind === "scout" ||
          c.kind === "destroy_bridge" ||
          c.kind === "pillbox" ||
          c.kind === "engage" ||
          c.kind === "air_strike" ||
          c.kind === "guerrilla_ambush" ||
          (isMove && (mt.includes("攔截") || mt.includes("逼近") || mt.includes("圍獵") || mt.includes("機場")));

        if (isBlockAct) {
          if (hotProx > 0) x[56] = hotProx;
          else if (isMove && (mt.includes("攔截") || mt.includes("機場")) && pred.oppGoalThreat > 0.3) {
            x[56] = pred.oppGoalThreat;
          }
        }
        if (c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate" || c.kind === "scout") {
          x[57] = susVal;
        }
        if (pred.oppGoalThreat > 0.25) {
          if (
            c.kind === "objective" ||
            c.kind === "destroy_bridge" ||
            c.kind === "pillbox" ||
            c.kind === "engage" ||
            (isMove && (mt.includes("目標") || mt.includes("機場")))
          ) {
            x[58] = pred.oppGoalThreat;
          }
        }
        if (pred.oppCombatThreat > 0.15) {
          if (
            c.kind === "hide" ||
            c.kind === "recall_blank" ||
            c.features[41] > 0.5 ||
            (isMove && (mt.includes("脫離") || c.features[37] > 0.3))
          ) {
            x[59] = pred.oppCombatThreat;
          }
        }
        if (pred.oppReconThreat > 0.15) {
          if (c.kind === "hide" || c.kind === "split" || (isMove && (mt.includes("厚霧") || mt.includes("佯動")))) {
            x[60] = pred.oppReconThreat;
          }
        }
        if (isMove && (mt.includes("繞翼") || mt.includes("脫離") || mt.includes("自由"))) {
          x[61] = clamp(pred.oppCombatThreat + pred.oppReconThreat + 0.35 * pred.oppGoalThreat, 0, 1);
        }
        if (c.features[27] > 0.5) {
          x[62] = clamp(pred.oppCombatThreat + 0.5 * (hotProx > 0 ? 1 : 0), 0, 1);
        }
        if (isMove && c.features[36] > 0.5) {
          x[63] = clamp(0.5 + 0.5 * (pred.oppGoalThreat + pred.oppReconThreat), 0, 1);
        }

        return { ...c, features: x };
      });

      return { candidates: upgraded, prediction: pred };
    }

    /**
     * 供零作弊代理陷阱驗證腳本直接呼叫之候選行動枚舉介面
     */
    enumerateCandidates(eng, pub, side, _doc, coreOverride = null) {
      const core = coreOverride
        ? coreOverride === "base" || coreOverride === "rule"
          ? "base"
          : "tom"
        : this.coreBySide[side];
      if (core === "tom") {
        return this.enumerateToMMainCandidates(eng, pub, side, eng.rng).candidates;
      }
      return this.enumerateBaseMainCandidates(eng, pub, side, eng.rng);
    }

    // ==================== 四大子決策頭（主行動、奪爭權、空白歸隊、山地野戰） ====================

    stepBlankReturn(eng) {
      const p = eng.state.pendingBlankReturn;
      if (!p) return { ok: false };
      const side = p.ownerSide;
      const pub = eng.getPublicSnapshot(side);
      const brain = this.getActiveBrain(side);
      const helpers = root.INTEL_HELPERS;
      const elig = eng.getBlankReturnEligibleUnits(side, p.color);
      if (elig.length === 0) {
        eng.resolveBlankReturn(null);
        return { ok: true, action: "blank_return" };
      }

      const enemyHexes = pub.enemyCountersPublic.map((c) => c.hex);
      const sameColorLiving = pub.friendlyUnits.filter((u) => u.color === p.color && !u.eliminated && !u.completed);
      const nearWipe =
        sameColorLiving.filter((u) => !u.revealed).length <= 1 && sameColorLiving.some((u) => u.revealed) ? 1 : 0;

      const cands = elig.map((u) => {
        let minD = 8;
        for (const eh of enemyHexes) {
          const d = helpers.hexDistance(u.hex, eh);
          if (d < minD) minD = d;
        }
        const x = new Float64Array(BLANK_FEATURE_NAMES.length);
        x[0] = u.revealed ? 1 : 0;
        const cap = eng.getUnitBlankCap(u);
        x[1] = cap > 0 ? (cap - (u.blankReserve || 0)) / cap : 0;
        x[2] = clamp((6 - minD) / 6, 0, 1);
        x[3] = clamp(u.cubes / 10, 0, 1);
        x[4] = eng.getUnitMP(u) >= 5 ? 1 : 0;
        x[5] = nearWipe;
        return { unitId: u.id, unitName: u.name, features: x };
      });

      const picked = brain.blankHead.select(cands, eng.rng, this.getTemp(side));
      eng.state.lastCommentary = {
        side,
        doctrine: this.getCoreLabel(side),
        core: CORE_META[this.coreBySide[side]].name,
        tacticTag: "空白歸隊調度",
        actionName: "空白歸隊",
        choiceText: `將撤除之空白問號撥入【${picked.candidate.unitName}】本隊儲備欄。`,
        purposeText: "依千二局白箱權重動態補強前線或暴露縱隊的再隱蔽儲備。",
      };
      eng.resolveBlankReturn(picked.candidate.unitId);
      return { ok: true, action: "blank_return" };
    }

    stepBattle(eng) {
      const b = eng.state.battle;
      if (!b) return { ok: false };
      const redU = eng.getCombatant(b.redId);
      const kmtU = eng.getCombatant(b.kmtId);

      const makeBatFeat = (side, choiceIdx, deltaSign = 0, isCover = false, isBreak = false, isEvBreak = false) => {
        const myU = side === "red" ? redU : kmtU;
        const opU = side === "red" ? kmtU : redU;
        const cubeAdv = clamp(((myU ? myU.cubes : 0) - (opU ? opU.cubes : 0)) / 8);
        const isBlue = myU && myU.color === "blue" ? 1 : 0;
        const isRedReg = myU && myU.color === "red" ? 1 : 0;
        const isBlack = myU && myU.color === "black" ? 1 : 0;
        const critPen = clamp(((b.criticalBreakPen && b.criticalBreakPen[side]) || 0) / 4, 0, 1);

        const x = new Float64Array(BATTLE_FEATURE_NAMES.length);
        x[choiceIdx] = 1.0;
        x[9] = deltaSign * cubeAdv;
        if (deltaSign < 0 && isBlue) x[10] = 1.0;
        if (deltaSign > 0 && isRedReg) x[11] = 1.0;
        if (isBreak && isBlack) x[12] = 1.0;
        if (isCover && cubeAdv < 0) x[13] = -cubeAdv;
        if (isBreak && cubeAdv < 0) x[14] = -cubeAdv;
        if (isEvBreak && critPen > 0) x[15] = critPen;
        return x;
      };

      if (b.phase === "fire") {
        const canCA = eng.canRedCloseAssault(b);
        if (!canCA) {
          eng.resolveBattleFireRound(false);
          return { ok: true, action: "battle_fire" };
        }
        const cands = [
          { ca: true, features: makeBatFeat("red", 0, 1) },
          { ca: false, features: makeBatFeat("red", 1, 0) },
        ];
        const picked = this.getActiveBrain("red").battleHead.select(cands, eng.rng, this.getTemp("red"));
        eng.resolveBattleFireRound(picked.candidate.ca);
        return { ok: true, action: "battle_fire" };
      }

      if (b.phase === "maneuver") {
        const pickManeuver = (side, isGarr) => {
          if (isGarr) return { delta: 0, cover: false };
          const cands = [
            { delta: 1, cover: false, features: makeBatFeat(side, 2, 1, false) },
            { delta: 0, cover: false, features: makeBatFeat(side, 3, 0, false) },
            { delta: 0, cover: true, features: makeBatFeat(side, 4, 0, true) },
            { delta: -1, cover: false, features: makeBatFeat(side, 5, -1, false) },
          ];
          return this.getActiveBrain(side).battleHead.select(cands, eng.rng, this.getTemp(side)).candidate;
        };
        const rm = pickManeuver("red", false);
        const km = pickManeuver("kmt", Boolean(kmtU && kmtU.isGarrison));
        eng.resolveBattleManeuver(rm.delta, km.delta, { redCover: rm.cover, kmtCover: km.cover });
        return { ok: true, action: "battle_maneuver" };
      }

      if (b.phase === "breakaway") {
        const pickBreak = (side, unit) => {
          if (!unit || unit.isGarrison) return { attempt: false, spendEv: false };
          const cands = [
            { attempt: false, spendEv: false, features: makeBatFeat(side, 6, 0, false, false, false) },
            { attempt: true, spendEv: false, features: makeBatFeat(side, 7, 0, false, true, false) },
          ];
          if (unit.evasive > 0) {
            cands.push({
              attempt: true,
              spendEv: true,
              features: makeBatFeat(side, 8, 0, false, true, true),
            });
          }
          return this.getActiveBrain(side).battleHead.select(cands, eng.rng, this.getTemp(side)).candidate;
        };
        const rb = pickBreak("red", redU);
        const kb = pickBreak("kmt", kmtU);
        if (rb.attempt) eng.resolveBattleBreakaway("red", rb.spendEv);
        else if (kb.attempt) eng.resolveBattleBreakaway("kmt", kb.spendEv);
        else eng.resolveBattleBreakaway(null, false);
        return { ok: true, action: "battle_breakaway" };
      }
      return { ok: false };
    }

    stepInitiative(eng) {
      const st = eng.state;
      const p = st.pendingInitiative;
      if (!p) return { ok: false };
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;

      const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
      const pub = eng.getPublicSnapshot(side);
      const isToM = this.coreBySide[side] === "tom";
      const pred = isToM ? this.predictOpponentFromPublic(eng, pub, side) : null;
      const brain = this.getActiveBrain(side);
      const temp = this.getTemp(side);

      const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const vInfo = parseVictoryInfo(pub.victory, side);
      const evUnit = living.find((u) => u.evasive > 0) || null;
      const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
      const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
      const oppSide = side === "red" ? "kmt" : "red";
      const oppTargets = eng.getScenarioTargetHexes(oppSide);
      const oppNearGoal =
        (vInfo.oppScoreTarget && oppVP >= vInfo.oppScoreTarget - 3) ||
        oppTargets.some(
          (th) =>
            pub.enemyCountersPublic.some((c) => helpers.hexDistance(c.hex, th) <= 1) ||
            oppLiving.some((u) => u.revealed && u.hex && helpers.hexDistance(u.hex, th) <= 1)
        )
          ? 1
          : 0;
      const myCmd = living.find((u) => isSupremeCommanderUnit(u));
      const oppCmd = oppLiving.find((u) => isSupremeCommanderUnit(u));
      const myCmdExp = myCmd && myCmd.revealed ? 1 : 0;
      const oppCmdExp = oppCmd && oppCmd.revealed ? 1 : 0;
      const leadN = vInfo.hasScore ? clamp((myVP - oppVP) / 8.0) : 0;
      const failN = clamp(pub.failureCount / 5, 0, 1);
      const evN = clamp(living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);
      const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;
      const dim = isToM ? V2_TOM_INIT_FEATURE_NAMES.length : V2_INIT_FEATURE_NAMES.length;

      if (p.kind === "VforI") {
        const justSplit = String(p.reason || "").includes("拆分");
        const mkV = (spendEv) => {
          const x = new Float64Array(dim);
          if (spendEv) {
            x[2] = 1;
            x[6] = oppNearGoal;
            x[10] = evN;
            x[11] = inFog;
            x[12] = justSplit ? 1 : 0;
            x[13] = -leadN;
            x[14] = myCmdExp;
            x[15] = oppCmdExp;
            if (isToM && pred) {
              x[16] = pred.oppGoalThreat;
              x[17] = pred.oppCombatThreat;
            }
          } else {
            x[4] = 1;
            x[5] = failN;
            x[13] = leadN;
            if (isToM && pred) {
              x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
            }
          }
          return x;
        };
        const cands = [
          { spendEv: false, features: mkV(false), exec: () => eng.resolveVforI({ spendEvasive: false }) },
        ];
        if (evUnit) {
          cands.push({ spendEv: true, features: mkV(true), exec: () => eng.resolveVforI({ spendEvasive: true }) });
        }
        const picked = brain.initHead.select(cands, eng.rng, temp);
        const spendEv = picked.candidate.spendEv;
        st.lastCommentary = {
          side,
          doctrine: this.getCoreLabel(side),
          core: CORE_META[this.coreBySide[side]].name,
          tacticTag: spendEv ? "消耗迴避爭權" : "純擲爭權",
          actionName: "爭奪主動權",
          choiceText: spendEv
            ? `雙方擲紅藍單骰進行【爭奪主動權】，${side === "red" ? "紅方" : "藍方"}果斷消耗迴避標記全力搶權！`
            : "雙方擲紅藍單骰進行【爭奪主動權】，平手由原主動權方保留。",
          purposeText:
            isToM && pred
              ? `心智預判對手下拍傾向【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】，由白箱權重權衡是否耗迴避搶先手。`
              : "依千二局白箱奪爭權權重評估當前主動權價值。",
        };
        picked.candidate.exec();
        return { ok: true, action: "vfori" };
      }

      const myExp = living.filter((u) => u.revealed);
      const oppExp = oppLiving.filter((u) => u.revealed);
      const dangerSameHex = myExp.some((u) => oppExp.some((e) => e.hex === u.hex)) ? 1 : 0;
      const nearMyWipe = ["red", "black", "blue", "white"].some((col) => {
        const us = living.filter((u) => u.color === col);
        return us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed);
      })
        ? 1
        : 0;

      const mkS = (attempt, spendEv, useSkill) => {
        const x = new Float64Array(dim);
        if (attempt) {
          x[0] = 1;
          if (spendEv) {
            x[2] = 1;
            x[10] = evN;
            x[11] = inFog;
          }
          if (useSkill) x[3] = 1;
          x[5] = failN;
          x[6] = oppNearGoal;
          x[7] = dangerSameHex;
          x[8] = nearMyWipe;
          x[9] = oppExp.length > 0 ? 1 : 0;
          x[13] = -leadN;
          x[14] = myCmdExp;
          x[15] = oppCmdExp;
          if (isToM && pred) {
            x[16] = pred.oppGoalThreat;
            x[17] = pred.oppCombatThreat;
          }
        } else {
          x[1] = 1;
          x[13] = leadN;
          if (isToM && pred) {
            x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
          }
        }
        return x;
      };

      const cands = [
        {
          mode: "pass",
          features: mkS(false, false, false),
          exec: () => {
            const evTgt = living.length > 0 ? living[Math.floor(eng.rng() * living.length)].id : null;
            eng.resolveSI(false, evTgt);
          },
        },
        {
          mode: "roll",
          features: mkS(true, false, false),
          exec: () => eng.resolveSI(true, null, { spendEvasive: false }),
        },
      ];
      if (evUnit) {
        cands.push({
          mode: "roll_ev",
          features: mkS(true, true, false),
          exec: () => eng.resolveSI(true, null, { spendEvasive: true }),
        });
      }
      const canLin = side === "red" && eng.canUseLeaderSkill("red", "林彪");
      const canDie6 =
        (side === "red" && eng.canUseLeaderSkill("red", "朱德")) ||
        (side === "kmt" && eng.canUseLeaderSkill("kmt", "吳奇偉"));
      if (canLin || canDie6) {
        cands.push({
          mode: canLin ? "lin" : "die6",
          features: mkS(true, false, true),
          exec: () => eng.resolveSI(true, null, { useLinBiao: canLin, useDieTo6: !canLin && canDie6 }),
        });
      }

      const picked = brain.initHead.select(cands, eng.rng, temp);
      const m = picked.candidate.mode;
      const sideZh = side === "red" ? "紅方" : "藍方";
      const choiceText =
        m === "lin"
          ? "紅方果斷發動【林彪・神速先鋒】直接自動奪回主動權！"
          : m === "die6"
            ? `${side === "red" ? "紅方發動【朱德・總座督戰】" : "藍方發動【吳奇偉・急進猛攻】"}將奪權一骰改為 6 點全力搶權！`
            : m === "roll_ev"
              ? `${sideZh}消耗迴避標記並發動【奪取主動權】（失敗計數 ＋${pub.failureCount}）全力搶權！`
              : m === "roll"
                ? `${sideZh}發動【奪取主動權】（失敗計數 ＋${pub.failureCount}，達 9 即搶權）！`
                : `${sideZh}選擇放棄奪權，改領 1 枚迴避標記蓄勢待發。`;

      const reasons = brain.initHead.explainFeatures(picked.candidate.features, 2, 99, 99);
      const reasonStr = reasons
        .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`)
        .join("、");

      st.lastCommentary = {
        side,
        doctrine: this.getCoreLabel(side),
        core: CORE_META[this.coreBySide[side]].name,
        tacticTag: m === "lin" || m === "die6" ? "將領特技奪權" : m === "pass" ? "讓權領迴避" : "白箱搶權",
        actionName: m === "pass" ? "放棄奪權換迴避" : "奪取主動權",
        choiceText,
        purposeText:
          (reasonStr ? `白箱主因：${reasonStr}。` : "依千二局白箱權重權衡搶權與迴避收益。") +
          (isToM && pred
            ? ` 讀心預判敵下拍傾向【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】。`
            : ""),
      };

      picked.candidate.exec();
      return { ok: true, action: "si" };
    }

    step(eng) {
      const st = eng.state;
      if (!st || st.ended) return { ok: false, reason: "ended" };
      this.ensureMatchReset(eng);

      if (st.battle) return this.stepBattle(eng);
      if (st.pendingBlankReturn) return this.stepBlankReturn(eng);
      if (st.pendingInitiative) return this.stepInitiative(eng);

      const side = st.initiative;
      if (this.turnGuard.lastInitiative !== side) {
        this.turnGuard.lastInitiative = side;
        this.turnGuard.keepStreak = 0;
        this.turnGuard.toggledUnitIds.clear();
        this.turnGuard.scoutRelocatedThisStreak = false;
      }

      const pub = eng.getPublicSnapshot(side);
      const isToM = this.coreBySide[side] === "tom";
      const brain = this.getActiveBrain(side);
      const temp = this.getTemp(side);

      let candidates;
      let pred = null;
      if (isToM) {
        const resEnum = this.enumerateToMMainCandidates(eng, pub, side, eng.rng);
        candidates = resEnum.candidates;
        pred = resEnum.prediction;
      } else {
        candidates = this.enumerateBaseMainCandidates(eng, pub, side, eng.rng);
      }

      if (!candidates || candidates.length === 0) {
        st.lastCommentary = {
          side,
          doctrine: this.getCoreLabel(side),
          core: CORE_META[this.coreBySide[side]].name,
          tacticTag: "",
          actionName: "移交主動權",
          choiceText: `${side === "red" ? "紅方" : "藍方"}暫無可行進取動作，主動移交主動權。`,
          purposeText: "保存兵力與迷霧結構，等待戰機。",
        };
        eng.handoverInitiative("電腦主動讓出主動權");
        return { ok: true, action: "handover" };
      }

      const picked = brain.mainHead.select(candidates, eng.rng, temp);
      const chosen = picked.candidate;
      const probPct = Math.round(picked.prob * 100);
      const baseTag = chosen.tacticTag || "";
      const tag = picked.isCreativeDeviate ? (baseTag ? `奇謀變招・${baseTag}` : "跳脫思維變招") : baseTag;
      if (tag) this.recordTactic(tag);

      // 產生純繁體中文白箱透明解說（直接列出本步最高權重理由 ＋ 換邊讀心即時推估！）
      const topReasons = brain.mainHead.explainFeatures(chosen.features, 2, 44, 56);
      const reasonStr = topReasons
        .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`)
        .join("、");
      const helpers = root.INTEL_HELPERS;
      let tomStr = "";
      if (isToM && pred) {
        const hotHex = pred.topHotspotHexes[0];
        const hotStr = hotHex ? `，關注熱點 ${helpers.hexLabel(hotHex)}` : "";
        tomStr = `｜讀心預判敵下拍：【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】${hotStr}`;
      }

      st.lastCommentary = {
        side,
        doctrine: this.getCoreLabel(side),
        core: CORE_META[this.coreBySide[side]].name,
        tacticTag: tag,
        actionName: chosen.actionName || chosen.label,
        choiceText: `${chosen.choiceText || chosen.label}（白箱選中機率 ${probPct}%${picked.isCreativeDeviate ? "・跳脫慣性變招" : ""}）`,
        purposeText: `${reasonStr ? `白箱主因：${reasonStr}` : "白箱隱層綜合戰局判斷"}${tomStr}`,
      };

      if (chosen.keepsInit) {
        this.turnGuard.keepStreak++;
        if (chosen.onExecTag) this.turnGuard.toggledUnitIds.add(chosen.onExecTag);
        if (chosen.isScoutReloc) this.turnGuard.scoutRelocatedThisStreak = true;
      } else {
        this.turnGuard.keepStreak = 0;
        this.turnGuard.toggledUnitIds.clear();
        this.turnGuard.scoutRelocatedThisStreak = false;
      }

      const res = chosen.exec();
      if (!res || !res.ok) {
        eng.handoverInitiative("戰術轉向，移交主動權");
      }
      return { ok: true, action: chosen.kind, tacticTag: tag, res };
    }
  }

  root.IntelAI = new IntelAI();
})(typeof window !== "undefined" ? window : globalThis);
