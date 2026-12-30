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

  const V2_TOM2_MAIN_EXTRA = [
    "二階反讀心：棄熱打冷改攻次目標或冷門機場",
    "二階反讀心：真假聯動聲東擊西（真身進攻＋空白赴熱點）",
    "二階反讀心：金蟬脫殼抽離遭敵鎖定之真身格",
    "二階反讀心：空城反口袋護帥或預伏反咬",
    "二階反讀心：逆算攔截敵讀心主力搶先破霧",
    "二階反讀心：主動變奏打破規律避免被猜穿",
  ];

  const V2_PSYCH_MAIN_EXTRA = [
    "心理欺敵：抽真留假孤影穿插（留空白扮厚霧）",
    "心理欺敵：逆向聲東擊西（空白走正路＋真身踩熱點）",
    "心理欺敵：重兵孤影釣掃雷反咬（單格加三誘翻）",
    "心理欺敵：逆向空城直插危區（真身大膽闖敵區）",
    "心理護欄：安全以真亂假條件（非統帥且非瀕清場）",
    "心理反叛：節奏習慣養成後突切換以真亂假",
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

  const V2_TOM2_INIT_EXTRA = [
    "二階奪爭權：二階見敵將斬首或破空城緊急搶權",
    "二階奪爭權：敵將搶先讀心攔截或破霧時搶權打亂",
    "二階奪爭權：敵被假熱點牽制時放棄奪權白賺迴避",
  ];

  const V2_PSYCH_INIT_EXTRA = [
    "心理奪爭權：重兵孤影陷阱觸發立刻爭權反吃",
    "心理奪爭權：孤影真身已貼近目標果斷搶權絕殺",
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
  const V2_TOM2_MAIN_FEATURE_NAMES = [...V2_TOM_MAIN_FEATURE_NAMES, ...V2_TOM2_MAIN_EXTRA];
  const V2_TOM2_INIT_FEATURE_NAMES = [...V2_TOM_INIT_FEATURE_NAMES, ...V2_TOM2_INIT_EXTRA];
  const V2_PSYCH_MAIN_FEATURE_NAMES = [...V2_TOM2_MAIN_FEATURE_NAMES, ...V2_PSYCH_MAIN_EXTRA];
  const V2_PSYCH_INIT_FEATURE_NAMES = [...V2_TOM2_INIT_FEATURE_NAMES, ...V2_PSYCH_INIT_EXTRA];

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

  function mapV2ActionToMacro(kind, moveTag = "") {
    if (kind === "objective" || kind === "zhaxi" || kind === "boats" || kind === "burn_baggage") return 0;
    if (kind === "engage" || kind === "air_strike" || kind === "guerrilla_ambush") return 2;
    if (kind === "recon" || kind === "air_recon" || kind === "infiltrate" || kind === "scout") return 3;
    if (kind === "hide" || kind === "flip_real" || kind === "recall_blank") return 4;
    if (
      kind === "split" ||
      kind === "merge" ||
      kind === "pillbox" ||
      kind === "town_recruit" ||
      kind === "destroy_bridge" ||
      kind === "repair_bridge" ||
      kind === "pontoon" ||
      kind === "reinforcement" ||
      kind === "burn_boats"
    ) {
      return 5;
    }
    if (kind === "leader_skill") return 6;
    if (kind === "move") {
      if (moveTag.includes("目標") || moveTag.includes("機場") || moveTag.includes("圍獵敵統帥") || moveTag.includes("穿插") || moveTag.includes("危區")) {
        return 1;
      }
      return 7;
    }
    return 7;
  }

  const STYLE_META = {
    steady: { id: "steady", name: "沉穩精算", temp: 0.65, desc: "高度集中於千二局高權重鐵律，防守與斬殺極為穩健。" },
    creative: { id: "creative", name: "靈活奇謀", temp: 1.0, desc: "預設黃金平衡風格，兼具千二局老練經驗與適度跳脫思維變招。" },
    bold: { id: "bold", name: "大膽變招", temp: 1.2, desc: "更常跳出慣性思維探索奇襲、佯動與非典型戰術路線。" },
  };

  const CORE_META = {
    base: { id: "base", name: "一代直覺白箱", desc: "56 維千二局純直覺自學大腦（零人工數值基準）" },
    tom: { id: "tom", name: "二代一階讀心", desc: "64 維千二局換邊讀心大腦（內建前世對手模型即時預判）" },
    tom2: { id: "tom2", name: "三代反反陽謀", desc: "70 維二階遞迴讀心宗師腦（錦標賽稱王・重兵明牌陽謀與聲東擊西）" },
    psych: { id: "psych", name: "四代以真亂假", desc: "76 維認知心理博弈大腦（逆向空城直插危區・孤影搶權絕殺・反陰險破霧）" },
  };

  const FEATURE_NAMES_BY_CORE = {
    base: { main: V2_MAIN_FEATURE_NAMES, init: V2_INIT_FEATURE_NAMES },
    tom: { main: V2_TOM_MAIN_FEATURE_NAMES, init: V2_TOM_INIT_FEATURE_NAMES },
    tom2: { main: V2_TOM2_MAIN_FEATURE_NAMES, init: V2_TOM2_INIT_FEATURE_NAMES },
    psych: { main: V2_PSYCH_MAIN_FEATURE_NAMES, init: V2_PSYCH_INIT_FEATURE_NAMES },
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
    constructor(coreId, snap) {
      this.coreId = coreId;
      this.isToM = coreId !== "base";
      this.gamesLearned = (snap && snap.gamesLearned) || 1200;
      const fn = FEATURE_NAMES_BY_CORE[coreId] || FEATURE_NAMES_BY_CORE.tom;
      this.mainHead = new WhiteBoxInferenceHead(fn.main, snap && snap.main);
      this.initHead = new WhiteBoxInferenceHead(fn.init, snap && snap.init);
      this.blankHead = new WhiteBoxInferenceHead(BLANK_FEATURE_NAMES, snap && snap.blank);
      this.battleHead = new WhiteBoxInferenceHead(BATTLE_FEATURE_NAMES, snap && snap.battle);
    }
  }

  function normalizeCoreId(core) {
    if (core === "base" || core === "rule") return "base";
    if (core === "tom" || core === "tree") return "tom";
    if (core === "tom2") return "tom2";
    if (core === "psych") return "psych";
    return "tom2";
  }

  class IntelAI {
    constructor() {
      const W = root.INTEL_WHITEBOX_WEIGHTS || null;
      this.weightsLoaded = Boolean(W);

      this.brains = {
        base: {
          red: new FrozenBrainBundle("base", W && W.v2_base && W.v2_base.red),
          kmt: new FrozenBrainBundle("base", W && W.v2_base && W.v2_base.kmt),
        },
        tom: {
          red: new FrozenBrainBundle("tom", W && W.v2_tom && W.v2_tom.red),
          kmt: new FrozenBrainBundle("tom", W && W.v2_tom && W.v2_tom.kmt),
        },
        tom2: {
          red: new FrozenBrainBundle("tom2", W && W.v2_tom2 && W.v2_tom2.red),
          kmt: new FrozenBrainBundle("tom2", W && W.v2_tom2 && W.v2_tom2.kmt),
        },
        psych: {
          red: new FrozenBrainBundle("psych", W && W.v2_psych && W.v2_psych.red),
          kmt: new FrozenBrainBundle("psych", W && W.v2_psych && W.v2_psych.kmt),
        },
      };

      // 一階換邊心智預判器（二代用）
      this.oppPredictor = {
        red: this.brains.base.kmt,
        kmt: this.brains.base.red,
      };
      // 二階遞迴心智預判器（三代／四代用）：先推演「對手體內一代腦眼中的我」，再推演「二代讀心敵腦實際反應」
      this.oppGen2Brain = {
        red: this.brains.tom.kmt,
        kmt: this.brains.tom.red,
      };
      this.oppBelievesSelfBrain = {
        red: this.brains.base.red,
        kmt: this.brains.base.kmt,
      };
      // 四代內嵌三代敵腦特徵（偵測三代對表面熱點之戒心與明牌強壓傾向）
      this.oppGen3Brain = {
        red: this.brains.tom2.kmt,
        kmt: this.brains.tom2.red,
      };

      // 預設雙方啟用四代實測最銳利平衡的【四代以真亂假】＋【靈活奇謀】（亦可自由切換一代／二代／三代／四代任意混搭！）
      this.coreBySide = { red: "psych", kmt: "psych" };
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
      this.recentSelfMacroHistory = { red: [], kmt: [] };
      this.recentPsychHistory = { red: [], kmt: [] };
      this.activeBaitUnitId = { red: null, kmt: null };
    }

    syncDoctrineLabel(side) {
      const c = CORE_META[this.coreBySide[side]] || CORE_META.psych;
      const s = STYLE_META[this.styleBySide[side]] || STYLE_META.creative;
      this.doctrineBySide[side] = {
        id: `${c.id}_${s.id}`,
        name: `${c.name}・${s.name}`,
      };
    }

    setCore(side, core) {
      if (side !== "red" && side !== "kmt") return;
      this.coreBySide[side] = normalizeCoreId(core);
      this.syncDoctrineLabel(side);
    }

    setStyle(side, style) {
      if (side !== "red" && side !== "kmt") return;
      const norm = STYLE_META[style] ? style : "creative";
      this.styleBySide[side] = norm;
      this.syncDoctrineLabel(side);
    }

    getCoreLabel(side) {
      return this.doctrineBySide[side] ? this.doctrineBySide[side].name : "四代以真亂假・靈活奇謀";
    }

    getTemp(side) {
      const st = STYLE_META[this.styleBySide[side]] || STYLE_META.creative;
      return st.temp;
    }

    getActiveBrain(side, coreOverride = null) {
      const c = coreOverride ? normalizeCoreId(coreOverride) : this.coreBySide[side];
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
        coreDesc: CORE_META[core].desc,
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
        this.recentSelfMacroHistory = { red: [], kmt: [] };
        this.recentPsychHistory = { red: [], kmt: [] };
        this.activeBaitUnitId = { red: null, kmt: null };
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

    // ==================== 三代二階遞迴讀心 ＋ 四代「以真亂假」心理欺敵引擎 ====================

    simulateActorPublic(eng, pub, actorSide, targetBrain, actorCountersPublic, actorLivingPublic, foeCountersPublic, foeLivingPublic, innerPred = null) {
      const foeSide = actorSide === "red" ? "kmt" : "red";
      const DATA = root.INTEL_GAME_DATA;
      const HEXES = DATA.hexes;
      const helpers = root.INTEL_HELPERS;

      const actorRev = actorLivingPublic.filter((u) => u.revealed && u.hex);
      const actorHidden = actorLivingPublic.filter((u) => !u.revealed);
      const foeRev = foeLivingPublic.filter((u) => u.revealed && u.hex);

      const actorVInfo = parseVictoryInfo(pub.victory, actorSide);
      const actorVP = actorSide === "red" ? pub.vp.red : pub.vp.kmt;
      const foeVP = foeSide === "red" ? pub.vp.red : pub.vp.kmt;

      let actorCubes = 0;
      let foeCubes = 0;
      for (const u of actorLivingPublic) actorCubes += u.cubes;
      for (const u of foeLivingPublic) foeCubes += u.cubes;

      const actorCmd = actorLivingPublic.find((u) => isSupremeCommanderUnit(u)) || null;
      const foeCmd = foeLivingPublic.find((u) => isSupremeCommanderUnit(u)) || null;
      const foeCmdExposedHex = foeCmd && foeCmd.revealed && foeCmd.hex ? foeCmd.hex : null;
      const hasCommanderRule = Boolean(actorCmd || foeCmd);

      const foeNearWipe = ["red", "black", "blue", "white"].some((col) => {
        const us = foeLivingPublic.filter((u) => u.color === col);
        return us.length > 0 && us.filter((u) => !u.revealed).length === 1;
      });

      const dim = innerPred ? V2_TOM_MAIN_FEATURE_NAMES.length : V2_MAIN_FEATURE_NAMES.length;
      const ctx = {
        f44: actorVInfo.hasScore ? 1.0 : 0.0,
        f45:
          actorVInfo.myFullRevColors.size > 0 && actorVInfo.oppFullRevColors.size > 0
            ? 0.5
            : actorVInfo.myFullRevColors.size > 0
              ? 1.0
              : actorVInfo.oppFullRevColors.size > 0
                ? -1.0
                : 0.0,
        f46:
          actorVInfo.myHasMapGoal && !actorVInfo.oppHasMapGoal
            ? 1.0
            : !actorVInfo.myHasMapGoal && actorVInfo.oppHasMapGoal
              ? -1.0
              : actorVInfo.myHasMapGoal
                ? 0.5
                : 0.0,
        f47: hasCommanderRule ? 1.0 : 0.0,
        f48: actorVInfo.hasScore ? clamp((actorVP - foeVP) / 8.0) : 0,
        f49: clamp(pub.failureCount / 5, 0, 1),
        f50: actorLivingPublic.length > 0 ? actorRev.length / actorLivingPublic.length : 0,
        f51: foeLivingPublic.length > 0 ? foeRev.length / foeLivingPublic.length : 0,
        f52: 0.35,
        f53: clamp(pub.actionCount / 120, 0, 1),
        f54: actorCubes + foeCubes > 0 ? clamp((actorCubes - foeCubes) / (actorCubes + foeCubes)) : 0,
        f55: actorCmd && actorCmd.revealed ? 1.0 : 0.0,
      };

      const innerNearHot = (hx) => {
        if (!innerPred || !hx || !innerPred.topHotspotHexes.length) return 0;
        let best = innerPred.hotspotScores.get(hx) || 0;
        for (const th of innerPred.topHotspotHexes) {
          const d = helpers.hexDistance(hx, th);
          if (d === 0) best = Math.max(best, 1.0);
          else if (d === 1) best = Math.max(best, 0.65);
        }
        return best;
      };

      const mkFeat = (actionIdx, props = {}, hypHex = null) => {
        const x = new Float64Array(dim);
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
        if (innerPred) {
          const hp = innerNearHot(hypHex);
          const sus = hypHex ? innerPred.suspicionByHex.get(hypHex) || 0 : 0;
          const isBlock = actionIdx === 13 || actionIdx === 16 || actionIdx === 14 || actionIdx === 15 || actionIdx === 4 || actionIdx === 5 || actionIdx === 8;
          if (isBlock) {
            if (hp > 0) x[56] = hp;
            else if ((actionIdx === 4 || actionIdx === 8) && innerPred.oppGoalThreat > 0.3) x[56] = innerPred.oppGoalThreat;
          }
          if (actionIdx === 10 || actionIdx === 11 || actionIdx === 12 || actionIdx === 13) x[57] = sus;
          if (innerPred.oppGoalThreat > 0.25 && (actionIdx === 17 || actionIdx === 16 || actionIdx === 3 || actionIdx === 8)) x[58] = innerPred.oppGoalThreat;
          if (innerPred.oppCombatThreat > 0.15 && (actionIdx === 0 || props.guardCommander)) x[59] = innerPred.oppCombatThreat;
          if (innerPred.oppReconThreat > 0.15 && (actionIdx === 0 || actionIdx === 18 || actionIdx === 6 || actionIdx === 7)) x[60] = innerPred.oppReconThreat;
          if (actionIdx === 7) x[61] = clamp(innerPred.oppCombatThreat + innerPred.oppReconThreat + 0.35 * innerPred.oppGoalThreat, 0, 1);
          if (props.revealsSelf) x[62] = clamp(innerPred.oppCombatThreat + 0.5 * (hp > 0 ? 1 : 0), 0, 1);
          if (props.decoyPureFlag > 0.5) x[63] = clamp(0.5 + 0.5 * (innerPred.oppGoalThreat + innerPred.oppReconThreat), 0, 1);
        }
        return x;
      };

      const actorObjHexes = [
        ...new Set([...eng.getScenarioTargetHexes(actorSide), ...(actorSide === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
      ];
      const foeObjHexes = [...new Set(eng.getScenarioTargetHexes(foeSide))];

      const actorHexInfo = new Map();
      for (const u of actorRev) {
        if (!actorHexInfo.has(u.hex)) actorHexInfo.set(u.hex, { revealedUnits: [], counters: [], colors: new Set() });
        actorHexInfo.get(u.hex).revealedUnits.push(u);
        actorHexInfo.get(u.hex).colors.add(u.color);
      }
      for (const c of actorCountersPublic) {
        if (!actorHexInfo.has(c.hex)) actorHexInfo.set(c.hex, { revealedUnits: [], counters: [], colors: new Set() });
        actorHexInfo.get(c.hex).counters.push(c);
        actorHexInfo.get(c.hex).colors.add(c.color);
      }

      const maxActorMp = actorLivingPublic.reduce((m, u) => Math.max(m, u.mp || 3), 3);
      const avgActorCubes = actorLivingPublic.length > 0 ? actorCubes / actorLivingPublic.length : 5;

      const hypActions = [];
      const hexHeatRaw = new Map();
      const suspicionRaw = new Map();

      const addHyp = (macro, hex, feat, isCmdThreat = false) => {
        const logit = targetBrain.mainHead.scoreOne(feat).logit;
        hypActions.push({ macro, hex, logit, isCmdThreat });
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

      for (const [hx, info] of actorHexInfo.entries()) {
        const hObj = HEXES[hx];
        const inFog = hObj && hObj.fog ? 1 : 0;
        const inAir = eng.isWithinAirRange(hx);
        const isActorGoal = actorObjHexes.includes(hx);
        const foeRevHere = foeRev.filter((u) => u.hex === hx);
        const foeQHere = foeCountersPublic.filter((c) => c.hex === hx);
        const hasActiveAirGarr =
          actorSide === "red" && pub.airbaseGarrisons && pub.airbaseGarrisons[hx] && !pub.airbaseGarrisons[hx].eliminated;
        const actorMaxCubes =
          info.revealedUnits.length > 0 ? info.revealedUnits.reduce((s, u) => Math.max(s, u.cubes), 0) : avgActorCubes;

        let hexPlaus = 0;
        if (isActorGoal) {
          const lObj = addHyp(0, hx, mkFeat(17, { si: true, revealsSelf: info.revealedUnits.length === 0, goalProgress: 1.0 }, hx));
          hexPlaus += lObj * 0.45;
        }
        if (foeRevHere.length > 0 && info.revealedUnits.length > 0) {
          const tgt = foeRevHere[0];
          const isCmdTgt = isSupremeCommanderUnit(tgt);
          const lEng = addHyp(
            2,
            hx,
            mkFeat(
              16,
              {
                vfori: true,
                cubeAdvNorm: (actorMaxCubes - tgt.cubes) / 8,
                leaderKillChance: tgt.leaders && tgt.leaders.length > 0 && tgt.cubes <= 3,
                huntCommander: isCmdTgt,
                goalProgress: isCmdTgt ? 1.0 : actorVInfo.hasScore ? 0.7 : 0,
              },
              hx
            ),
            isCmdTgt
          );
          hexPlaus += lEng * 0.35;
        }
        if (hasActiveAirGarr) {
          const gc = pub.airbaseGarrisons[hx].cubes;
          const neededAir = actorVInfo.myAirHexSet.has(hx);
          const lAir = addHyp(
            2,
            hx,
            mkFeat(16, { vfori: true, revealsSelf: info.revealedUnits.length === 0, cubeAdvNorm: (actorMaxCubes - gc) / 8, airbasePureSuppress: true, goalProgress: neededAir ? 1.0 : 0.2 }, hx)
          );
          hexPlaus += lAir * 0.4;
        }
        if (foeQHere.length > 0) {
          const triggersWipe = foeNearWipe || foeQHere.some((c) => actorVInfo.myFullRevColors.has(c.color));
          const hasInf = info.colors.has("black") || info.colors.has("white");
          const lRec = addHyp(
            3,
            hx,
            mkFeat(
              hasInf ? 12 : 10,
              {
                vfori: true,
                enemySparsity: (4 - foeQHere.length) / 3,
                reconModNorm: (Math.max(-3, 4 - foeQHere.length) + info.counters.length + info.revealedUnits.length) / 6,
                triggersWipe,
                goalProgress: triggersWipe ? 0.9 : 0,
              },
              hx
            )
          );
          hexPlaus += lRec * 0.25;
        }

        const dObj = nearestDist(hx, actorObjHexes);
        if (actorObjHexes.length > 0 && dObj > 0 && dObj <= maxActorMp + 3) {
          const lMv = addHyp(
            1,
            hx,
            mkFeat(3, { handover: true, declaredMpNorm: (maxActorMp - 4) / 2, distDeltaNorm: Math.min(maxActorMp, dObj) / 5, terrainSafety: inFog ? 0.6 : actorSide === "red" && inAir ? -0.5 : 0, goalProgress: 0.75 }, hx)
          );
          hexPlaus += lMv * 0.3;
        }
        const dInt = nearestDist(hx, foeObjHexes);
        if (foeObjHexes.length > 0 && dInt > 0 && dInt <= maxActorMp + 3) {
          addHyp(1, hx, mkFeat(4, { handover: true, declaredMpNorm: (maxActorMp - 4) / 2, distDeltaNorm: Math.min(maxActorMp, dInt) / 5 }, hx));
        }
        if (foeCmdExposedHex && helpers.hexDistance(hx, foeCmdExposedHex) <= maxActorMp + 2) {
          addHyp(1, foeCmdExposedHex, mkFeat(5, { handover: true, huntCommander: true, declaredMpNorm: (maxActorMp - 4) / 2 }, foeCmdExposedHex), true);
        }
        if (info.revealedUnits.length > 0) {
          const hasActorCmdHere = info.revealedUnits.some((u) => isSupremeCommanderUnit(u));
          addHyp(4, hx, mkFeat(0, { keep: true, preventsWipe: actorHidden.length <= 1, guardCommander: hasActorCmdHere }, hx));
        }
        if (info.counters.length > 0) {
          const goalProx = actorObjHexes.length > 0 ? clamp((5 - dObj) / 5, -0.5, 1.0) : 0;
          const terrainMatch = targetBrain.mainHead.wLin[37] * (inFog ? 0.7 : actorSide === "red" && inAir ? -0.6 : 0);
          const goalMatch =
            Math.max(0, targetBrain.mainHead.wLin[3] + targetBrain.mainHead.wLin[42] + targetBrain.mainHead.wLin[17]) * 0.28 * goalProx;
          const stackBias = info.counters.length >= 2 ? 0.25 * Math.min(3, info.counters.length - 1) : 0;
          const intelBonus = info.counters.some((c) => c.intel) ? 0.15 : 0;
          suspicionRaw.set(hx, hexPlaus * 0.35 + terrainMatch + goalMatch + stackBias + intelBonus);
        }
      }

      if (actorSide === "kmt" && !pub.weather.airGrounded) {
        for (const ru of foeRev) {
          if (HEXES[ru.hex] && !HEXES[ru.hex].fog && eng.isWithinAirRange(ru.hex)) {
            const isCmd = isSupremeCommanderUnit(ru);
            addHyp(2, ru.hex, mkFeat(14, { si: true, cubeAdvNorm: (ru.cubes - 3) / 6, leaderKillChance: ru.leaders && ru.leaders.length > 0 && ru.cubes <= 2, huntCommander: isCmd, goalProgress: isCmd ? 1.0 : actorVInfo.hasScore ? 0.6 : 0.2 }, ru.hex), isCmd);
          }
        }
        for (const fc of foeCountersPublic.slice(0, 4)) {
          if (HEXES[fc.hex] && !HEXES[fc.hex].fog && eng.isWithinAirRange(fc.hex)) {
            const cnt = foeCountersPublic.filter((x) => x.hex === fc.hex).length;
            addHyp(3, fc.hex, mkFeat(11, { vfori: true, enemySparsity: (4 - cnt) / 3, triggersWipe: foeNearWipe || actorVInfo.myFullRevColors.has(fc.color) }, fc.hex));
          }
        }
      }
      if (actorLivingPublic.some((u) => u.cubes >= 3) && actorLivingPublic.length < 8) addHyp(5, null, mkFeat(18, { vfori: true, revealsSelf: true }));
      addHyp(6, null, mkFeat(21, { keep: true }));
      addHyp(7, null, mkFeat(7, { handover: true, decoyPureFlag: 1.0 }));
      if (foeCountersPublic.length > 0) addHyp(3, foeCountersPublic[0].hex, mkFeat(13, { si: true, targetIntel: true }, foeCountersPublic[0].hex));

      const macroProbs = new Float64Array(V2_MACRO_NAMES.length);
      let maxL = -Infinity;
      for (const ha of hypActions) if (ha.logit > maxL) maxL = ha.logit;
      let sumE = 0;
      for (const ha of hypActions) {
        const w = Math.exp((ha.logit - maxL) / 0.6);
        ha.w = w;
        sumE += w;
      }
      let cmdHuntProb = 0;
      for (const ha of hypActions) {
        const p = sumE > 0 ? ha.w / sumE : 0;
        macroProbs[ha.macro] += p;
        if (ha.isCmdThreat) cmdHuntProb += p;
        if (ha.hex) hexHeatRaw.set(ha.hex, (hexHeatRaw.get(ha.hex) || 0) + p);
      }
      for (const gh of actorObjHexes) {
        let bestNear = 0;
        for (const hx of actorHexInfo.keys()) {
          const d = helpers.hexDistance(hx, gh);
          if (d <= maxActorMp) {
            const c = (macroProbs[0] + macroProbs[1]) * (1 - d / (maxActorMp + 2));
            if (c > bestNear) bestNear = c;
          }
        }
        if (bestNear > 0) hexHeatRaw.set(gh, (hexHeatRaw.get(gh) || 0) + bestNear * 0.85);
      }

      const hotspotScores = new Map();
      let maxHeat = 1e-6;
      for (const v of hexHeatRaw.values()) if (v > maxHeat) maxHeat = v;
      for (const [hx, v] of hexHeatRaw.entries()) hotspotScores.set(hx, clamp(v / maxHeat, 0, 1));
      const topHotspotHexes = [...hotspotScores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map((e) => e[0]);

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

      const ranked = Array.from(macroProbs).map((p, idx) => ({ idx, p })).sort((a, b) => b.p - a.p);
      return {
        actorSide,
        foeSide,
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
        cmdHuntThreat: clamp(cmdHuntProb, 0, 1),
      };
    }

    predictRecursiveFromPublic(eng, pub, observerSide) {
      const oppSide = observerSide === "red" ? "kmt" : "red";
      const myCountersAsOppSees = pub.friendlyCounters.map((c) => ({
        id: c.id,
        hex: c.hex,
        color: c.color,
        intel: Boolean(c.intel),
      }));
      const myLivingAsOppSees = pub.friendlyUnits
        .filter((u) => !u.eliminated && !u.completed)
        .map((u) => ({
          id: u.id,
          color: u.color,
          cubes: u.cubes,
          mp: u.mp,
          revealed: u.revealed,
          hex: u.revealed ? u.hex : null,
          leaders: u.leaders,
          eliminated: false,
          completed: false,
        }));
      const oppLivingPublic = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);

      const oppPredOfMe = this.simulateActorPublic(
        eng,
        pub,
        observerSide,
        this.oppBelievesSelfBrain[observerSide],
        myCountersAsOppSees,
        myLivingAsOppSees,
        pub.enemyCountersPublic,
        oppLivingPublic,
        null
      );
      const predOppGen2 = this.simulateActorPublic(
        eng,
        pub,
        oppSide,
        this.oppGen2Brain[observerSide],
        pub.enemyCountersPublic,
        oppLivingPublic,
        myCountersAsOppSees,
        myLivingAsOppSees,
        oppPredOfMe
      );

      const myCmd = pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && isSupremeCommanderUnit(u)) || null;
      let cmdDangerScore = predOppGen2.cmdHuntThreat;
      if (myCmd && myCmd.hex) {
        const hotAtCmd = predOppGen2.hotspotScores.get(myCmd.hex) || 0;
        const susAtCmd = oppPredOfMe.suspicionByHex.get(myCmd.hex) || 0;
        cmdDangerScore = clamp(Math.max(cmdDangerScore, 0.55 * hotAtCmd + 0.45 * susAtCmd * (predOppGen2.oppCombatThreat + predOppGen2.oppReconThreat)), 0, 1);
      }
      const w3 = this.oppGen3Brain[observerSide].mainHead.wLin;
      const oppHotspotSkepticism = clamp(-(w3[56] || 0), 0, 1);

      return {
        observerSide,
        oppSide,
        ...predOppGen2,
        oppPredOfMe,
        oppExpectedMyHotspots: oppPredOfMe.topHotspotHexes,
        oppExpectedMyTopMacro: oppPredOfMe.topMacroIdx,
        oppExpectedMyTopMacroName: oppPredOfMe.topMacroName,
        oppSuspectOfMyHex: oppPredOfMe.suspicionByHex,
        oppTopSuspectOfMyHex: oppPredOfMe.topSuspectHex,
        cmdDangerScore,
        oppHotspotSkepticism,
      };
    }

    appendToM2AndPsychMoves(baseCands, eng, pub, side, pred, includePsych) {
      const DATA = root.INTEL_GAME_DATA;
      const HEXES = DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const myCmd = myLiving.find((u) => isSupremeCommanderUnit(u)) || null;

      const myObjHexes = [
        ...new Set([...eng.getScenarioTargetHexes(side), ...(side === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
      ];
      const oppObjHexes = [...new Set(eng.getScenarioTargetHexes(side === "red" ? "kmt" : "red"))];
      const airbaseHexes = (DATA.meta.airbases || []).filter((ab) =>
        side === "red" ? eng.isAirbaseActive(ab) : eng.isAirbaseControlledByRed(ab)
      );
      const allGoalPool = [...new Set([...myObjHexes, ...airbaseHexes])];
      const enemyHexes = [
        ...new Set([
          ...pub.enemyCountersPublic.map((c) => c.hex),
          ...oppLiving.filter((u) => u.revealed && u.hex).map((u) => u.hex),
        ]),
      ];
      const enemyExpectedMeHex = pred.oppExpectedMyHotspots[0] || pred.topHotspotHexes[0] || null;
      const oppHotSet = new Set([...pred.topHotspotHexes, ...pred.oppExpectedMyHotspots.slice(0, 1)]);

      const refBase = baseCands[0] ? baseCands[0].features : new Float64Array(V2_MAIN_FEATURE_NAMES.length);
      const mkBaseMoveFeat = (featIdx, props = {}) => {
        const x = new Float64Array(V2_MAIN_FEATURE_NAMES.length);
        for (let i = 44; i <= 55; i++) x[i] = refBase[i];
        x[featIdx] = 1.0;
        x[24] = 1.0;
        if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
        if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
        if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
        if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
        if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
        if (props.guardCommander) x[41] = 1.0;
        if (props.goalProgress) x[42] = clamp(props.goalProgress, 0, 1);
        if (props.airbasePureSuppress) x[43] = 1.0;
        return x;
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

      const extra = [];
      const myColors = [...new Set(myLiving.map((u) => u.color))];

      for (const col of myColors) {
        const colLiving = myLiving.filter((u) => u.color === col);
        const hiddenUnits = colLiving.filter((u) => !u.revealed);
        const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
        if (hiddenUnits.length === 0 || colCounters.length === 0) continue;

        const nearWipeThisColor = hiddenUnits.length <= 1;
        const declUnit = [...hiddenUnits].sort((a, b) => b.mp - a.mp)[0];
        const budget = declUnit.mp;
        const isSec = Boolean(declUnit.isSecurityCorps);
        const colName = (helpers.COLOR_META[col] && helpers.COLOR_META[col].name) || "己方";

        const byHex = new Map();
        for (const c of colCounters) {
          if (!byHex.has(c.hex)) byHex.set(c.hex, []);
          byHex.get(c.hex).push(c);
        }
        const unitById = new Map(colLiving.map((u) => [u.id, u]));
        const realCounters = colCounters.filter((c) => c.isReal);
        const realHexes = [];
        const pureBlankHexes = [];
        for (const [hx, grp] of byHex.entries()) {
          if (grp.some((c) => c.isReal)) realHexes.push(hx);
          else pureBlankHexes.push(hx);
        }

        // --- 三代二階招式（1）真假聯動聲東擊西 ---
        if (realHexes.length > 0 && pureBlankHexes.length > 0 && enemyExpectedMeHex && allGoalPool.length > 0) {
          const coldGoals = allGoalPool.filter((g) => g !== enemyExpectedMeHex && !oppHotSet.has(g));
          const realPool = coldGoals.length > 0 ? coldGoals : allGoalPool;
          const plans = [];
          let distDeltaSum = 0;
          let safetySum = 0;
          let usedReal = false;
          let usedBlank = false;
          let targetForLabel = null;
          for (const rhx of realHexes) {
            const nr = nearestOf(rhx, realPool);
            if (nr.hex && nr.hex !== rhx) {
              const p = this.planPathToward(eng, side, col, isSec, rhx, nr.hex, budget);
              if (p.length > 0) {
                const endH = p[p.length - 1];
                distDeltaSum += helpers.hexDistance(rhx, nr.hex) - helpers.hexDistance(endH, nr.hex);
                safetySum += evalTerrainSafety(rhx, endH);
                targetForLabel = endH;
                usedReal = true;
                for (const c of byHex.get(rhx)) plans.push({ tokenId: c.id, path: [...p] });
              }
            }
          }
          for (const bhx of pureBlankHexes.slice(0, 2)) {
            if (bhx !== enemyExpectedMeHex) {
              const p = this.planPathToward(eng, side, col, isSec, bhx, enemyExpectedMeHex, budget);
              if (p.length > 0) {
                usedBlank = true;
                for (const c of byHex.get(bhx)) plans.push({ tokenId: c.id, path: [...p] });
              }
            }
          }
          if (usedReal && usedBlank && plans.length > 0) {
            extra.push({
              kind: "move",
              moveTag: "真假聯動聲東擊西",
              tom2Kind: "linked_feint",
              label: `行軍(${col}/真假聯動聲東擊西)@${targetForLabel || enemyExpectedMeHex}`,
              actionName: "2. 行軍移動",
              tacticTag: "真假聯動聲東擊西",
              choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，同拍發動【真假聯動聲東擊西】：主力指向 ${helpers.hexLabel(targetForLabel || enemyExpectedMeHex)}、異格空白順路誘敵並移交主動權。`,
              features: mkBaseMoveFeat(3, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                distDeltaNorm: distDeltaSum / Math.max(1, 5 * realHexes.length),
                decoyPureFlag: 0.0,
                terrainSafety: safetySum / Math.max(1, realHexes.length),
                goalProgress: 0.72,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }

        // --- 三代二階招式（2）棄熱打冷突襲 ---
        if (allGoalPool.length >= 2) {
          const coldGoals = allGoalPool.filter((g) => !oppHotSet.has(g));
          if (coldGoals.length > 0 && coldGoals.length < allGoalPool.length) {
            const plans = [];
            let distDeltaSum = 0;
            let safetySum = 0;
            let endLabel = null;
            for (const [hx, grp] of byHex.entries()) {
              const nr = nearestOf(hx, coldGoals);
              if (nr.hex && nr.hex !== hx) {
                const p = this.planPathToward(eng, side, col, isSec, hx, nr.hex, budget);
                if (p.length > 0) {
                  const endH = p[p.length - 1];
                  distDeltaSum += helpers.hexDistance(hx, nr.hex) - helpers.hexDistance(endH, nr.hex);
                  safetySum += evalTerrainSafety(hx, endH);
                  endLabel = endH;
                  for (const c of grp) plans.push({ tokenId: c.id, path: [...p] });
                }
              }
            }
            if (plans.length > 0) {
              extra.push({
                kind: "move",
                moveTag: "棄熱打冷突襲",
                tom2Kind: "cold_pivot",
                label: `行軍(${col}/棄熱打冷突襲)@${endLabel}`,
                actionName: "2. 行軍移動",
                tacticTag: "棄熱打冷突襲",
                choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，採【棄熱打冷突襲】避開敵預判封鎖線、轉向 ${helpers.hexLabel(endLabel)} 並移交主動權。`,
                features: mkBaseMoveFeat(3, {
                  declaredMpNorm: (budget - 4) / 2,
                  moveRatio: plans.length / colCounters.length,
                  distDeltaNorm: distDeltaSum / Math.max(1, 5 * byHex.size),
                  decoyPureFlag: -0.3,
                  terrainSafety: safetySum / Math.max(1, byHex.size),
                  goalProgress: 0.68,
                  airbasePureSuppress: side === "red" && coldGoals.some((g) => airbaseHexes.includes(g)),
                }),
                exec: () => eng.executeMovePlan(col, declUnit.id, plans),
              });
            }
          }
        }

        // --- 三代二階招式（3）金蟬脫殼 ---
        const topSusMe = pred.oppTopSuspectOfMyHex;
        if (topSusMe && realHexes.includes(topSusMe) && (pred.oppSuspectOfMyHex.get(topSusMe) || 0) >= 0.45) {
          const reach = this.bfsReachableHexes(eng, side, col, isSec, topSusMe, budget);
          let bestH = null;
          let bestScore = -999;
          for (const rh of reach.bestCost.keys()) {
            if (rh === topSusMe) continue;
            let sc = evalTerrainSafety(topSusMe, rh);
            if (byHex.has(rh)) sc += 0.65;
            if (oppHotSet.has(rh)) sc -= 1.0;
            if (sc > bestScore) {
              bestScore = sc;
              bestH = rh;
            }
          }
          if (bestH) {
            const p = reach.buildPath(bestH);
            if (p.length > 0) {
              const grp = byHex.get(topSusMe);
              const hasCmd = grp.some((c) => c.isReal && myCmd && c.realUnitId === myCmd.id);
              const plans = grp.map((c) => ({ tokenId: c.id, path: [...p] }));
              extra.push({
                kind: "move",
                moveTag: "反讀心金蟬脫殼",
                tom2Kind: "cicada_escape",
                label: `行軍(${col}/金蟬脫殼)@${bestH}`,
                actionName: "2. 行軍移動",
                tacticTag: "反讀心金蟬脫殼",
                choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，察覺遭敵鎖定即刻施展【金蟬脫殼】撤向 ${helpers.hexLabel(bestH)} 並移交主動權。`,
                features: mkBaseMoveFeat(7, {
                  declaredMpNorm: (budget - 4) / 2,
                  moveRatio: plans.length / colCounters.length,
                  decoyPureFlag: -1.0,
                  terrainSafety: evalTerrainSafety(topSusMe, bestH),
                  guardCommander: hasCmd,
                }),
                exec: () => eng.executeMovePlan(col, declUnit.id, plans),
              });
            }
          }
        }

        // --- 三代二階招式（4）空城反口袋護帥 ---
        if (myCmd && myCmd.hex && pred.cmdDangerScore > 0.22) {
          const escortHexes = realHexes.filter((hx) => hx !== myCmd.hex);
          if (escortHexes.length > 0) {
            const plans = [];
            let dd = 0;
            for (const ehx of escortHexes) {
              const p = this.planPathToward(eng, side, col, isSec, ehx, myCmd.hex, budget);
              if (p.length > 0) {
                const endH = p[p.length - 1];
                dd += helpers.hexDistance(ehx, myCmd.hex) - helpers.hexDistance(endH, myCmd.hex);
                for (const c of byHex.get(ehx)) plans.push({ tokenId: c.id, path: [...p] });
              }
            }
            if (plans.length > 0) {
              extra.push({
                kind: "move",
                moveTag: "空城反口袋護帥",
                tom2Kind: "counter_pocket",
                label: `行軍(${col}/空城反口袋護帥)@${myCmd.hex}`,
                actionName: "2. 行軍移動",
                tacticTag: "空城反口袋護帥",
                choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，預見斬首殺機即刻調重兵向 ${helpers.hexLabel(myCmd.hex)} 週邊設【空城反口袋】護帥並移交主動權。`,
                features: mkBaseMoveFeat(6, {
                  declaredMpNorm: (budget - 4) / 2,
                  moveRatio: plans.length / colCounters.length,
                  distDeltaNorm: dd / Math.max(1, 5 * escortHexes.length),
                  decoyPureFlag: -0.5,
                  guardCommander: true,
                }),
                exec: () => eng.executeMovePlan(col, declUnit.id, plans),
              });
            }
          }
        }

        if (!includePsych) continue;

        // --- 四代心理欺敵（1）抽真留假・孤影單騎穿插 ---
        const goalPool = myObjHexes.length > 0 ? myObjHexes : oppObjHexes;
        if (goalPool.length > 0) {
          for (const rc of realCounters) {
            const grp = byHex.get(rc.hex) || [];
            if (!grp.some((c) => !c.isReal)) continue;
            const uObj = unitById.get(rc.realUnitId);
            const isCmd = Boolean(uObj && isSupremeCommanderUnit(uObj));
            const nr = nearestOf(rc.hex, goalPool);
            if (!nr.hex || nr.hex === rc.hex) continue;
            const p = this.planPathToward(eng, side, col, isSec, rc.hex, nr.hex, budget);
            if (p.length === 0) continue;
            const endH = p[p.length - 1];
            const dd = helpers.hexDistance(rc.hex, nr.hex) - helpers.hexDistance(endH, nr.hex);
            extra.push({
              kind: "move",
              moveTag: "以真亂假孤影穿插",
              psychKind: "lone_real_infiltrate",
              psychSafe: !isCmd && !nearWipeThisColor,
              psychRealUnitId: rc.realUnitId,
              label: `行軍(${col}/抽真留假孤影穿插)@${endH}`,
              actionName: "2. 行軍移動",
              tacticTag: "以真亂假・孤影穿插",
              choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，施展【抽真留假】留空白裝厚霧、單騎孤影直插 ${helpers.hexLabel(endH)} 並移交主動權。`,
              features: mkBaseMoveFeat(3, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: 1 / colCounters.length,
                distDeltaNorm: dd / 5,
                decoyPureFlag: -1.0,
                terrainSafety: evalTerrainSafety(rc.hex, endH),
                goalProgress: 0.78,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, [{ tokenId: rc.id, path: [...p] }]),
            });
            break;
          }
        }

        // --- 四代心理欺敵（2）逆向聲東擊西 ---
        if (realCounters.length > 0 && pureBlankHexes.length > 0 && enemyExpectedMeHex) {
          const rc = realCounters[0];
          const uObj = unitById.get(rc.realUnitId);
          const isCmd = Boolean(uObj && isSupremeCommanderUnit(uObj));
          const realPath =
            rc.hex !== enemyExpectedMeHex ? this.planPathToward(eng, side, col, isSec, rc.hex, enemyExpectedMeHex, budget) : [];
          const altBlankPool = [...myObjHexes, ...oppObjHexes, ...airbaseHexes].filter((h) => h !== enemyExpectedMeHex);
          const plans = [];
          let movedBlank = false;
          let endH = enemyExpectedMeHex;
          if (realPath.length > 0) {
            endH = realPath[realPath.length - 1];
            plans.push({ tokenId: rc.id, path: [...realPath] });
            for (const bhx of pureBlankHexes.slice(0, 2)) {
              const bPool = altBlankPool.length > 0 ? altBlankPool : enemyHexes;
              const nr = nearestOf(bhx, bPool);
              if (nr.hex && nr.hex !== bhx) {
                const bp = this.planPathToward(eng, side, col, isSec, bhx, nr.hex, budget);
                if (bp.length > 0) {
                  movedBlank = true;
                  for (const c of byHex.get(bhx)) plans.push({ tokenId: c.id, path: [...bp] });
                }
              }
            }
          }
          if (movedBlank && plans.length >= 2) {
            const dd = helpers.hexDistance(rc.hex, enemyExpectedMeHex) - helpers.hexDistance(endH, enemyExpectedMeHex);
            extra.push({
              kind: "move",
              moveTag: "逆向以真亂假聲東擊西",
              psychKind: "reverse_feint",
              psychSafe: !isCmd && !nearWipeThisColor,
              psychRealUnitId: rc.realUnitId,
              label: `行軍(${col}/逆向以真亂假)@${endH}`,
              actionName: "2. 行軍移動",
              tacticTag: "以真亂假・逆向聲東擊西",
              choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，施展【逆向以真亂假】：空白大軍走常規、反派孤影真身直插 ${helpers.hexLabel(endH)} 並移交主動權。`,
              features: mkBaseMoveFeat(3, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                distDeltaNorm: dd / 5,
                decoyPureFlag: 0.0,
                terrainSafety: evalTerrainSafety(rc.hex, endH),
                goalProgress: 0.74,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }

        // --- 四代心理欺敵（3）重兵孤影釣掃雷反咬 ---
        if (enemyHexes.length > 0) {
          const heavyReal = realCounters.find((rc) => {
            const u = unitById.get(rc.realUnitId);
            return u && u.cubes >= 6 && !isSupremeCommanderUnit(u);
          });
          if (heavyReal) {
            const nrEn = nearestOf(heavyReal.hex, enemyHexes);
            if (nrEn.hex && nrEn.hex !== heavyReal.hex && nrEn.dist <= budget + 2) {
              const p = this.planPathToward(eng, side, col, isSec, heavyReal.hex, nrEn.hex, budget);
              if (p.length > 0) {
                const endH = p[p.length - 1];
                const dd = helpers.hexDistance(heavyReal.hex, nrEn.hex) - helpers.hexDistance(endH, nrEn.hex);
                extra.push({
                  kind: "move",
                  moveTag: "重兵孤影釣掃雷反咬",
                  psychKind: "heavy_bait",
                  psychSafe: !nearWipeThisColor,
                  psychRealUnitId: heavyReal.realUnitId,
                  label: `行軍(${col}/重兵孤影釣掃雷)@${endH}`,
                  actionName: "2. 行軍移動",
                  tacticTag: "以真亂假・重兵釣掃雷",
                  choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，故意以厚血主力孤影逼近 ${helpers.hexLabel(endH)} 設下【釣掃雷反咬】陷阱並移交主動權。`,
                  features: mkBaseMoveFeat(5, {
                    declaredMpNorm: (budget - 4) / 2,
                    moveRatio: 1 / colCounters.length,
                    distDeltaNorm: dd / 5,
                    decoyPureFlag: -1.0,
                    terrainSafety: evalTerrainSafety(heavyReal.hex, endH),
                  }),
                  exec: () => eng.executeMovePlan(col, declUnit.id, [{ tokenId: heavyReal.id, path: [...p] }]),
                });
              }
            }
          }
        }

        // --- 四代心理欺敵（4）逆向空城直插危區 ---
        const dangerPool =
          side === "red"
            ? airbaseHexes.length > 0
              ? airbaseHexes
              : [...oppHotSet]
            : oppObjHexes.length > 0
              ? oppObjHexes
              : [...oppHotSet];
        if (dangerPool.length > 0) {
          const boldReal = realCounters.find((rc) => {
            const u = unitById.get(rc.realUnitId);
            return u && !isSupremeCommanderUnit(u);
          });
          if (boldReal) {
            const nr = nearestOf(boldReal.hex, dangerPool);
            if (nr.hex && nr.hex !== boldReal.hex && nr.dist <= budget + 2) {
              const p = this.planPathToward(eng, side, col, isSec, boldReal.hex, nr.hex, budget);
              if (p.length > 0) {
                const endH = p[p.length - 1];
                const dd = helpers.hexDistance(boldReal.hex, nr.hex) - helpers.hexDistance(endH, nr.hex);
                extra.push({
                  kind: "move",
                  moveTag: "逆向空城直插危區",
                  psychKind: "bold_danger_zone",
                  psychSafe: !nearWipeThisColor,
                  psychRealUnitId: boldReal.realUnitId,
                  label: `行軍(${col}/逆向空城闖危區)@${endH}`,
                  actionName: "2. 行軍移動",
                  tacticTag: "以真亂假・逆向空城闖危區",
                  choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，發動【逆向空城】大膽孤影直插 ${helpers.hexLabel(endH)} 賭敵誤判為佯攻空白並移交主動權！`,
                  features: mkBaseMoveFeat(side === "red" && airbaseHexes.includes(nr.hex) ? 8 : 4, {
                    declaredMpNorm: (budget - 4) / 2,
                    moveRatio: 1 / colCounters.length,
                    distDeltaNorm: dd / 5,
                    decoyPureFlag: -1.0,
                    terrainSafety: evalTerrainSafety(boldReal.hex, endH),
                    airbasePureSuppress: side === "red" && airbaseHexes.includes(nr.hex),
                    goalProgress: myObjHexes.includes(nr.hex) ? 0.8 : 0.4,
                  }),
                  exec: () => eng.executeMovePlan(col, declUnit.id, [{ tokenId: boldReal.id, path: [...p] }]),
                });
              }
            }
          }
        }
      }
      return extra;
    }

    enumerateDeepMainCandidates(eng, pub, side, rng, includePsych) {
      const baseCands = this.enumerateBaseMainCandidates(eng, pub, side, rng);
      const pred = this.predictRecursiveFromPublic(eng, pub, side);
      const extraMoves = this.appendToM2AndPsychMoves(baseCands, eng, pub, side, pred, includePsych);
      const allCands = [...baseCands, ...extraMoves];

      const helpers = root.INTEL_HELPERS;
      const dim = includePsych ? V2_PSYCH_MAIN_FEATURE_NAMES.length : V2_TOM2_MAIN_FEATURE_NAMES.length;
      const myCmd = pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && isSupremeCommanderUnit(u)) || null;
      const topHot = pred.topHotspotHexes;
      const oppExpMyHot = pred.oppExpectedMyHotspots;
      const histMacro = this.recentSelfMacroHistory[side] || [];
      const lastTwoSameAsOppPred =
        histMacro.length >= 2 &&
        histMacro[histMacro.length - 1] === pred.oppExpectedMyTopMacro &&
        histMacro[histMacro.length - 2] === pred.oppExpectedMyTopMacro;
      const pHist = this.recentPsychHistory[side] || [];
      const conditionedNormal = pHist.length >= 2 && !pHist[pHist.length - 1] && !pHist[pHist.length - 2];

      const getCandTargetHex = (c) => {
        const m = String(c.label || "").match(/@(\d{4})/);
        return m ? m[1] : null;
      };
      const isNearPool = (hx, pool, scoreMap) => {
        if (!hx || !pool || pool.length === 0) return 0;
        let best = (scoreMap && scoreMap.get(hx)) || 0;
        for (const th of pool) {
          const d = helpers.hexDistance(hx, th);
          if (d === 0) best = Math.max(best, 1.0);
          else if (d === 1) best = Math.max(best, 0.65);
        }
        return best;
      };

      const upgraded = allCands.map((c) => {
        const x = new Float64Array(dim);
        x.set(c.features, 0);

        const th = getCandTargetHex(c);
        const hotProx = isNearPool(th, topHot, pred.hotspotScores);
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
          else if (isMove && (mt.includes("攔截") || mt.includes("機場")) && pred.oppGoalThreat > 0.3) x[56] = pred.oppGoalThreat;
        }
        if (c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate" || c.kind === "scout") x[57] = susVal;
        if (pred.oppGoalThreat > 0.25) {
          if (c.kind === "objective" || c.kind === "destroy_bridge" || c.kind === "pillbox" || c.kind === "engage" || (isMove && (mt.includes("目標") || mt.includes("機場")))) {
            x[58] = pred.oppGoalThreat;
          }
        }
        if (pred.oppCombatThreat > 0.15) {
          if (c.kind === "hide" || c.kind === "recall_blank" || c.features[41] > 0.5 || (isMove && (mt.includes("脫離") || c.features[37] > 0.3))) {
            x[59] = pred.oppCombatThreat;
          }
        }
        if (pred.oppReconThreat > 0.15) {
          if (c.kind === "hide" || c.kind === "split" || (isMove && (mt.includes("厚霧") || mt.includes("佯動")))) x[60] = pred.oppReconThreat;
        }
        if (isMove && (mt.includes("繞翼") || mt.includes("脫離") || mt.includes("自由"))) {
          x[61] = clamp(pred.oppCombatThreat + pred.oppReconThreat + 0.35 * pred.oppGoalThreat, 0, 1);
        }
        if (c.features[27] > 0.5) x[62] = clamp(pred.oppCombatThreat + 0.5 * (hotProx > 0 ? 1 : 0), 0, 1);
        if (isMove && c.features[36] > 0.5) x[63] = clamp(0.5 + 0.5 * (pred.oppGoalThreat + pred.oppReconThreat), 0, 1);

        // 64..69 二階反反讀心
        if (c.tom2Kind === "cold_pivot") x[64] = clamp(0.6 + 0.4 * (pred.oppGoalThreat + pred.oppCombatThreat), 0, 1);
        else if (isMove && th && (mt.includes("目標") || mt.includes("機場")) && oppExpMyHot.length > 0 && !oppExpMyHot.includes(th) && hotProx < 0.3) x[64] = 0.55;
        if (c.tom2Kind === "linked_feint") x[65] = clamp(0.65 + 0.35 * (pred.oppReconThreat + pred.oppGoalThreat), 0, 1);
        if (c.tom2Kind === "cicada_escape") x[66] = clamp(0.6 + 0.4 * (pred.oppReconThreat + pred.oppCombatThreat), 0, 1);
        else if ((c.kind === "hide" || (isMove && mt.includes("厚霧"))) && pred.oppTopSuspectOfMyHex) {
          const mySus = pred.oppSuspectOfMyHex.get(pred.oppTopSuspectOfMyHex) || 0;
          if (mySus >= 0.45 && (pred.oppReconThreat > 0.15 || pred.oppCombatThreat > 0.15)) x[66] = clamp(mySus * 0.7, 0, 1);
        }
        if (c.tom2Kind === "counter_pocket") x[67] = clamp(0.5 + 0.5 * pred.cmdDangerScore, 0, 1);
        else if (pred.cmdDangerScore > 0.2) {
          if (c.features[41] > 0.5) x[67] = pred.cmdDangerScore;
          else if (myCmd && myCmd.hex && (c.kind === "engage" || c.kind === "pillbox") && th && helpers.hexDistance(th, myCmd.hex) <= 1) x[67] = clamp(0.8 * pred.cmdDangerScore, 0, 1);
        }
        if ((c.kind === "infiltrate" || c.kind === "recon" || c.kind === "air_recon" || c.kind === "engage" || c.kind === "guerrilla_ambush") && (hotProx > 0.45 || susVal > 0.55)) {
          x[68] = clamp(0.55 * hotProx + 0.45 * susVal, 0, 1);
        }
        const candMacro = mapV2ActionToMacro(c.kind, mt);
        if (lastTwoSameAsOppPred && candMacro !== pred.oppExpectedMyTopMacro) x[69] = 1.0;
        else if (histMacro.length >= 1 && histMacro[histMacro.length - 1] === pred.oppExpectedMyTopMacro && candMacro !== pred.oppExpectedMyTopMacro) x[69] = 0.45;

        // 70..75 四代心理欺敵
        if (includePsych) {
          const isPsych = Boolean(c.psychKind);
          if (c.psychKind === "lone_real_infiltrate") x[70] = 1.0;
          if (c.psychKind === "reverse_feint") x[71] = clamp(0.65 + 0.35 * pred.oppHotspotSkepticism, 0, 1);
          if (c.psychKind === "heavy_bait") x[72] = 1.0;
          if (c.psychKind === "bold_danger_zone") x[73] = clamp(0.6 + 0.4 * pred.oppHotspotSkepticism, 0, 1);
          if (isPsych && c.psychSafe) x[74] = 1.0;
          if (isPsych && conditionedNormal) x[75] = 1.0;
        }
        return { ...c, features: x };
      });

      return { candidates: upgraded, prediction: pred };
    }

    /**
     * 供零作弊代理陷阱驗證腳本直接呼叫之候選行動枚舉介面（涵蓋全部四代核心）
     */
    enumerateCandidates(eng, pub, side, _doc, coreOverride = null) {
      const core = coreOverride ? normalizeCoreId(coreOverride) : this.coreBySide[side];
      if (core === "psych") return this.enumerateDeepMainCandidates(eng, pub, side, eng.rng, true).candidates;
      if (core === "tom2") return this.enumerateDeepMainCandidates(eng, pub, side, eng.rng, false).candidates;
      if (core === "tom") return this.enumerateToMMainCandidates(eng, pub, side, eng.rng).candidates;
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
      const core = this.coreBySide[side];
      const isToM = core !== "base";
      const isDeep = core === "tom2" || core === "psych";
      const isPsych = core === "psych";
      const pred = isDeep
        ? this.predictRecursiveFromPublic(eng, pub, side)
        : isToM
          ? this.predictOpponentFromPublic(eng, pub, side)
          : null;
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
      const myTargets = eng.getScenarioTargetHexes(side);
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
      const dim = brain.initHead.D;

      const oppTopHot = isDeep && pred && pred.topHotspotHexes[0] ? pred.topHotspotHexes[0] : null;
      const myHexesAtOppHot = oppTopHot ? pub.friendlyCounters.filter((c) => c.hex === oppTopHot) : [];
      const oppChasingPureBlank =
        isDeep && pred && myHexesAtOppHot.length > 0 && myHexesAtOppHot.every((c) => !c.isReal) && pred.oppGoalThreat < 0.35
          ? 1.0
          : 0.0;
      const baitU = isPsych && this.activeBaitUnitId[side] ? living.find((u) => u.id === this.activeBaitUnitId[side]) : null;
      const baitSprung =
        baitU && baitU.revealed && baitU.cubes >= 5 && oppLiving.some((e) => e.revealed && e.hex === baitU.hex) ? 1.0 : 0.0;
      const loneRealNearGoal =
        isPsych &&
        pub.friendlyCounters.some((c) => {
          if (!c.isReal) return false;
          const sameHexCnt = pub.friendlyCounters.filter((x) => x.hex === c.hex && x.color === c.color).length;
          return sameHexCnt === 1 && myTargets.some((th) => helpers.hexDistance(c.hex, th) <= 1);
        })
          ? 1.0
          : 0.0;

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
            if (isDeep && pred) {
              x[19] = pred.cmdDangerScore;
              x[20] = clamp(pred.oppReconThreat + 0.5 * pred.oppGoalThreat, 0, 1);
            }
            if (isPsych) {
              x[22] = baitSprung;
              x[23] = loneRealNearGoal;
            }
          } else {
            x[4] = 1;
            x[5] = failN;
            x[13] = leadN;
            if (isToM && pred) x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
            if (isDeep) x[21] = oppChasingPureBlank;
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
          core: CORE_META[core].name,
          tacticTag: spendEv ? "消耗迴避爭權" : "純擲爭權",
          actionName: "爭奪主動權",
          choiceText: spendEv
            ? `雙方擲紅藍單骰進行【爭奪主動權】，${side === "red" ? "紅方" : "藍方"}果斷消耗迴避標記全力搶權！`
            : "雙方擲紅藍單骰進行【爭奪主動權】，平手由原主動權方保留。",
          purposeText:
            isToM && pred
              ? `${isDeep ? "二階遞迴" : "心智"}預判對手下拍傾向【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】，由白箱權重權衡是否耗迴避搶先手。`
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
          if (isDeep && pred) {
            x[19] = pred.cmdDangerScore;
            x[20] = clamp(pred.oppReconThreat + 0.5 * pred.oppGoalThreat, 0, 1);
          }
          if (isPsych) {
            x[22] = baitSprung;
            x[23] = loneRealNearGoal;
          }
        } else {
          x[1] = 1;
          x[13] = leadN;
          if (isToM && pred) x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
          if (isDeep) x[21] = oppChasingPureBlank;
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
      const core = this.coreBySide[side];
      const isToM = core !== "base";
      const isDeep = core === "tom2" || core === "psych";
      const brain = this.getActiveBrain(side);
      const temp = this.getTemp(side);

      let candidates;
      let pred = null;
      if (core === "psych") {
        const resEnum = this.enumerateDeepMainCandidates(eng, pub, side, eng.rng, true);
        candidates = resEnum.candidates;
        pred = resEnum.prediction;
      } else if (core === "tom2") {
        const resEnum = this.enumerateDeepMainCandidates(eng, pub, side, eng.rng, false);
        candidates = resEnum.candidates;
        pred = resEnum.prediction;
      } else if (core === "tom") {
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
          core: CORE_META[core].name,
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

      const actualMacro = mapV2ActionToMacro(chosen.kind, chosen.moveTag || "");
      this.recentSelfMacroHistory[side].push(actualMacro);
      if (this.recentSelfMacroHistory[side].length > 6) this.recentSelfMacroHistory[side].shift();
      this.recentPsychHistory[side].push(Boolean(chosen.psychKind));
      if (this.recentPsychHistory[side].length > 6) this.recentPsychHistory[side].shift();
      if (chosen.psychKind === "heavy_bait" && chosen.psychRealUnitId) {
        this.activeBaitUnitId[side] = chosen.psychRealUnitId;
      }

      const topReasons = brain.mainHead.explainFeatures(chosen.features, 2, 44, 56);
      const reasonStr = topReasons
        .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`)
        .join("、");
      const helpers = root.INTEL_HELPERS;
      let tomStr = "";
      if (isToM && pred) {
        const hotHex = pred.topHotspotHexes[0];
        const hotStr = hotHex ? `，熱點 ${helpers.hexLabel(hotHex)}` : "";
        const recStr =
          isDeep && pred.oppExpectedMyTopMacroName
            ? `（反推敵猜我將【${pred.oppExpectedMyTopMacroName}】）`
            : "";
        tomStr = `｜${isDeep ? "二階讀心" : "讀心"}預判敵下拍：【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】${hotStr}${recStr}`;
      }

      st.lastCommentary = {
        side,
        doctrine: this.getCoreLabel(side),
        core: CORE_META[core].name,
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

    // ==================== 四代參謀團即時獻策引擎（嚴格零作弊・不更動對局狀態與隨機數） ====================

    getAdvisorCatalog() {
      return [
        { id: "base", shortName: "一代直覺", fullName: "一代直覺參謀", badge: "56維基本功", color: "#b6956c" },
        { id: "tom", shortName: "二代讀心", fullName: "二代讀心參謀", badge: "64維換邊讀心", color: "#5fa0e6" },
        { id: "tom2", shortName: "三代陽謀", fullName: "三代陽謀參謀", badge: "70維二階稱王", color: "#e87868" },
        { id: "psych", shortName: "四代心理", fullName: "四代心理參謀", badge: "76維以真亂假", color: "#62cf8b" },
      ];
    }

    scoreBestDeterministic(head, candidates, temp = 0.65) {
      const K = candidates.length;
      if (K === 0) return null;
      const logits = new Float64Array(K);
      const invT = 1.0 / Math.max(0.15, temp);
      let bestIdx = 0;
      let bestLogit = -Infinity;
      let secondIdx = -1;
      let secondLogit = -Infinity;
      let maxScaled = -Infinity;
      for (let k = 0; k < K; k++) {
        const sc = head.scoreOne(candidates[k].features).logit;
        logits[k] = sc;
        if (sc > bestLogit) {
          secondLogit = bestLogit;
          secondIdx = bestIdx;
          bestLogit = sc;
          bestIdx = k;
        } else if (sc > secondLogit) {
          secondLogit = sc;
          secondIdx = k;
        }
        const scaled = sc * invT;
        if (scaled > maxScaled) maxScaled = scaled;
      }
      let sumExp = 0;
      const probs = new Float64Array(K);
      for (let k = 0; k < K; k++) {
        const e = Math.exp(logits[k] * invT - maxScaled);
        probs[k] = e;
        sumExp += e;
      }
      for (let k = 0; k < K; k++) probs[k] /= sumExp;
      return {
        bestIdx,
        best: candidates[bestIdx],
        bestProb: probs[bestIdx],
        second: secondIdx >= 0 ? candidates[secondIdx] : null,
        secondProb: secondIdx >= 0 ? probs[secondIdx] : 0,
      };
    }

    extractTargetHexFromCandidate(cand) {
      if (!cand) return null;
      const m1 = String(cand.label || "").match(/@(\d{4})/);
      if (m1) return m1[1];
      const m2 = String(cand.choiceText || "").match(/(\d{4})/);
      if (m2 && root.INTEL_GAME_DATA && root.INTEL_GAME_DATA.hexes && root.INTEL_GAME_DATA.hexes[m2[1]]) return m2[1];
      return null;
    }

    buildConsensusSummary(opinions) {
      if (!opinions || opinions.length === 0) {
        return { level: "none", text: "目前未勾選任何參謀，請勾選上方任一代參謀聽取獻策。" };
      }
      if (opinions.length === 1) {
        return {
          level: "single",
          text: `單獨聽取【${opinions[0].fullName}】意見：主張【${opinions[0].groupLabel}】。`,
        };
      }
      const counts = new Map();
      for (const op of opinions) {
        const k = op.groupLabel || op.actionName;
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
      const [topLbl, topCnt] = sorted[0];
      if (topCnt === opinions.length) {
        return { level: "unanimous", text: `🤝 參謀團高度共識（${topCnt}/${opinions.length} 位全員主張【${topLbl}】）` };
      }
      if (topCnt >= Math.ceil(opinions.length / 2)) {
        const others = sorted
          .slice(1)
          .map(([k]) => `【${k}】`)
          .join("、");
        return {
          level: "majority",
          text: `🧭 多數共識（${topCnt}/${opinions.length} 位主張【${topLbl}】，另見${others}路線）`,
        };
      }
      return {
        level: "split",
        text: `⚖️ 參謀團激辯分歧（${sorted.map(([k]) => `【${k}】`).join(" 對 ")}，請總司令乾綱獨斷！）`,
      };
    }

    /**
     * 供人類玩家隨時呼叫四代參謀團即時獻策（支援主行動、奪權／爭權、空白歸隊、山地野戰）
     * 嚴格只讀取 eng.getPublicSnapshot(side)，絕不窺視敵方問號底牌，亦不消耗 eng.rng！
     */
    consultAdvisors(eng, side, enabledCoreIds = ["base", "tom", "tom2", "psych"]) {
      const st = eng && eng.state;
      if (!st || st.ended) {
        return { ok: false, phase: "ended", opinions: [], consensus: { level: "none", text: "本局已結束。" } };
      }
      this.ensureMatchReset(eng);
      const catalog = this.getAdvisorCatalog();
      const activeIds = catalog.map((c) => c.id).filter((id) => enabledCoreIds.includes(id));
      const helpers = root.INTEL_HELPERS;
      const HEXES = root.INTEL_GAME_DATA.hexes;

      // 區域確定性偽隨機源（供候選生成抽樣用，絕不干擾 eng.rng！）
      let seedNum = ((st.actionCount + 1) * 2654435761 + (side === "red" ? 17 : 53)) >>> 0;
      const localRng = () => {
        seedNum = (1664525 * seedNum + 1013904223) >>> 0;
        return seedNum / 4294967296;
      };

      const pub = eng.getPublicSnapshot(side);

      // ---- 情境甲：空白歸隊分配 ----
      if (st.pendingBlankReturn && st.pendingBlankReturn.ownerSide === side) {
        const p = st.pendingBlankReturn;
        const elig = eng.getBlankReturnEligibleUnits(side, p.color);
        if (elig.length === 0) {
          return { ok: true, phase: "blank_return", side, opinions: [], consensus: { level: "none", text: "目前無可分配空白之縱隊。" } };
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
          return {
            unitId: u.id,
            unitName: u.name,
            hex: u.hex,
            features: x,
            exec: () => eng.resolveBlankReturn(u.id),
          };
        });

        const opinions = activeIds.map((cid) => {
          const meta = catalog.find((c) => c.id === cid);
          const brain = this.brains[cid][side];
          const res = this.scoreBestDeterministic(brain.blankHead, cands, 0.65);
          const best = res.best;
          const reasons = brain.blankHead
            .explainFeatures(best.features, 2, 99, 99)
            .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`);
          return {
            ...meta,
            phase: "blank_return",
            actionName: "空白歸隊",
            groupLabel: `歸入【${best.unitName}】`,
            tacticTag: "空白儲備調度",
            choiceText: `建議將空白撥入【${best.unitName}】（位於 ${helpers.hexLabel(best.hex)}）本隊儲備欄。`,
            confidencePct: Math.round(res.bestProb * 100),
            reasons,
            predictionText: "",
            targetHex: best.hex,
            canAdopt: true,
            exec: best.exec,
          };
        });
        return { ok: true, phase: "blank_return", side, opinions, consensus: this.buildConsensusSummary(opinions) };
      }

      // ---- 情境乙：奪取／爭奪主動權 ----
      if (st.pendingInitiative) {
        const p = st.pendingInitiative;
        const decider = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
        if (decider === side) {
          const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
          const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
          const vInfo = parseVictoryInfo(pub.victory, side);
          const evUnit = living.find((u) => u.evasive > 0) || null;
          const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
          const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
          const oppSide = side === "red" ? "kmt" : "red";
          const oppTargets = eng.getScenarioTargetHexes(oppSide);
          const myTargets = eng.getScenarioTargetHexes(side);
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
          const myExp = living.filter((u) => u.revealed);
          const oppExp = oppLiving.filter((u) => u.revealed);
          const dangerSameHex = myExp.some((u) => oppExp.some((e) => e.hex === u.hex)) ? 1 : 0;
          const nearMyWipe = ["red", "black", "blue", "white"].some((col) => {
            const us = living.filter((u) => u.color === col);
            return us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed);
          })
            ? 1
            : 0;

          // 先算出共用預判（一階與二階各只需算一次，速度極快！）
          const pred1 = activeIds.includes("tom") ? this.predictOpponentFromPublic(eng, pub, side) : null;
          const predDeep =
            activeIds.includes("tom2") || activeIds.includes("psych") ? this.predictRecursiveFromPublic(eng, pub, side) : null;

          const opinions = activeIds.map((cid) => {
            const meta = catalog.find((c) => c.id === cid);
            const brain = this.brains[cid][side];
            const isToM = cid !== "base";
            const isDeep = cid === "tom2" || cid === "psych";
            const isPsych = cid === "psych";
            const pred = isDeep ? predDeep : isToM ? pred1 : null;
            const dim = brain.initHead.D;

            const oppTopHot = isDeep && pred && pred.topHotspotHexes[0] ? pred.topHotspotHexes[0] : null;
            const myHexesAtOppHot = oppTopHot ? pub.friendlyCounters.filter((c) => c.hex === oppTopHot) : [];
            const oppChasingPureBlank =
              isDeep && pred && myHexesAtOppHot.length > 0 && myHexesAtOppHot.every((c) => !c.isReal) && pred.oppGoalThreat < 0.35
                ? 1.0
                : 0.0;
            const baitU = isPsych && this.activeBaitUnitId[side] ? living.find((u) => u.id === this.activeBaitUnitId[side]) : null;
            const baitSprung =
              baitU && baitU.revealed && baitU.cubes >= 5 && oppLiving.some((e) => e.revealed && e.hex === baitU.hex) ? 1.0 : 0.0;
            const loneRealNearGoal =
              isPsych &&
              pub.friendlyCounters.some((c) => {
                if (!c.isReal) return false;
                const sameHexCnt = pub.friendlyCounters.filter((x) => x.hex === c.hex && x.color === c.color).length;
                return sameHexCnt === 1 && myTargets.some((th) => helpers.hexDistance(c.hex, th) <= 1);
              })
                ? 1.0
                : 0.0;

            let cands = [];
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
                  if (isDeep && pred) {
                    x[19] = pred.cmdDangerScore;
                    x[20] = clamp(pred.oppReconThreat + 0.5 * pred.oppGoalThreat, 0, 1);
                  }
                  if (isPsych) {
                    x[22] = baitSprung;
                    x[23] = loneRealNearGoal;
                  }
                } else {
                  x[4] = 1;
                  x[5] = failN;
                  x[13] = leadN;
                  if (isToM && pred) x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
                  if (isDeep) x[21] = oppChasingPureBlank;
                }
                return x;
              };
              cands.push({
                groupLabel: "純擲爭權",
                choiceText: "不消耗迴避標記，直接雙方對擲單骰爭奪主動權。",
                features: mkV(false),
                exec: () => eng.resolveVforI({ spendEvasive: false }),
              });
              if (evUnit) {
                cands.push({
                  groupLabel: "耗迴避爭權",
                  choiceText: `消耗【${evUnit.name}】迴避標記（${inFog ? "山霧翻倍 ＋2" : "＋1"}），全力搶下主動權！`,
                  features: mkV(true),
                  exec: () => eng.resolveVforI({ spendEvasive: true }),
                });
              }
            } else {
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
                  if (isDeep && pred) {
                    x[19] = pred.cmdDangerScore;
                    x[20] = clamp(pred.oppReconThreat + 0.5 * pred.oppGoalThreat, 0, 1);
                  }
                  if (isPsych) {
                    x[22] = baitSprung;
                    x[23] = loneRealNearGoal;
                  }
                } else {
                  x[1] = 1;
                  x[13] = leadN;
                  if (isToM && pred) x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
                  if (isDeep) x[21] = oppChasingPureBlank;
                }
                return x;
              };
              const fogUnit = living.find((u) => HEXES[u.hex] && HEXES[u.hex].fog) || living[0];
              cands.push({
                groupLabel: "放棄奪權領迴避",
                choiceText: `建議放棄奪權，改領 1 枚迴避標記交給【${fogUnit ? fogUnit.name : "主力"}】${
                  fogUnit && HEXES[fogUnit.hex] && HEXES[fogUnit.hex].fog ? "（停在山霧格，日後翻倍 ＋2！）" : "蓄勢。"
                }`,
                features: mkS(false, false, false),
                exec: () => eng.resolveSI(false, fogUnit ? fogUnit.id : null),
              });
              cands.push({
                groupLabel: "擲骰發動奪權",
                choiceText: `建議不耗迴避、直接擲兩骰發動【奪取主動權】（失敗計數 ＋${pub.failureCount}，達 9 即搶權）！`,
                features: mkS(true, false, false),
                exec: () => eng.resolveSI(true, null, { spendEvasive: false }),
              });
              if (evUnit) {
                cands.push({
                  groupLabel: "耗迴避全力奪權",
                  choiceText: `建議消耗【${evUnit.name}】迴避（${inFog ? "山霧翻倍 ＋2" : "＋1"}）全力發動奪權！`,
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
                  groupLabel: "將領特技奪權",
                  choiceText: canLin
                    ? "建議立即發動【林彪・神速先鋒】免骰強制奪回主動權！"
                    : `建議發動【${side === "red" ? "朱德" : "吳奇偉"}】特技將奪權一骰改為 6 點全力搶權！`,
                  features: mkS(true, false, true),
                  exec: () => eng.resolveSI(true, null, { useLinBiao: canLin, useDieTo6: !canLin && canDie6 }),
                });
              }
            }

            const res = this.scoreBestDeterministic(brain.initHead, cands, 0.65);
            const best = res.best;
            const reasons = brain.initHead
              .explainFeatures(best.features, 2, 99, 99)
              .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`);
            const predTxt =
              isToM && pred
                ? `${isDeep ? "二階讀心" : "讀心"}預判敵下拍：【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】`
                : "";
            return {
              ...meta,
              phase: p.kind === "VforI" ? "vfori" : "si",
              actionName: p.kind === "VforI" ? "爭奪主動權" : "奪取主動權",
              groupLabel: best.groupLabel,
              tacticTag: best.groupLabel,
              choiceText: best.choiceText,
              confidencePct: Math.round(res.bestProb * 100),
              reasons,
              predictionText: predTxt,
              targetHex: null,
              canAdopt: true,
              exec: best.exec,
            };
          });
          return { ok: true, phase: "initiative", side, opinions, consensus: this.buildConsensusSummary(opinions) };
        }
      }

      // ---- 情境丙：三區山地野戰 ----
      if (st.battle) {
        const b = st.battle;
        const redU = eng.getCombatant(b.redId);
        const kmtU = eng.getCombatant(b.kmtId);
        const makeBatFeat = (bSide, choiceIdx, deltaSign = 0, isCover = false, isBreak = false, isEvBreak = false) => {
          const myU = bSide === "red" ? redU : kmtU;
          const opU = bSide === "red" ? kmtU : redU;
          const cubeAdv = clamp(((myU ? myU.cubes : 0) - (opU ? opU.cubes : 0)) / 8);
          const isBlue = myU && myU.color === "blue" ? 1 : 0;
          const isRedReg = myU && myU.color === "red" ? 1 : 0;
          const isBlack = myU && myU.color === "black" ? 1 : 0;
          const critPen = clamp(((b.criticalBreakPen && b.criticalBreakPen[bSide]) || 0) / 4, 0, 1);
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

        const myUnit = side === "red" ? redU : kmtU;
        let cands = [];
        if (b.phase === "fire") {
          if (side === "red" && eng.canRedCloseAssault(b)) {
            cands = [
              { battleAct: "fire_ca", groupLabel: "發動近戰穿插手榴彈", choiceText: "建議開火同時發動【紅軍近戰穿插手榴彈】（無視敵掩護爆破）！", features: makeBatFeat("red", 0, 1) },
              { battleAct: "fire_std", groupLabel: "一般齊射保留穿插", choiceText: "建議本輪採一般齊射，保留手榴彈穿插待後續良機。", features: makeBatFeat("red", 1, 0) },
            ];
          } else {
            cands = [{ battleAct: "fire_std", groupLabel: "執行本輪齊射", choiceText: "本輪直接執行火力齊射結算戰損。", features: makeBatFeat(side, 1, 0) }];
          }
        } else if (b.phase === "maneuver") {
          if (myUnit && myUnit.isGarrison) {
            cands = [
              { battleAct: "man_hold", groupLabel: "固守城防火力", choiceText: "建議固守城防並維持全火力射擊。", features: makeBatFeat(side, 3, 0, false) },
              { battleAct: "man_cover", groupLabel: "強化城防掩護", choiceText: "建議強化城防掩護（敵火 −1），拖住紅軍攻勢。", features: makeBatFeat(side, 4, 0, true) },
            ];
          } else {
            cands = [
              { battleAct: "man_close", groupLabel: "前進壓近一區", choiceText: "建議機動【前進壓近一區】，強化近距與穿插爆發火力。", features: makeBatFeat(side, 2, 1, false) },
              { battleAct: "man_hold", groupLabel: "原地穩守不變區", choiceText: "建議機動【原地穩守】，維持現有射程對峙。", features: makeBatFeat(side, 3, 0, false) },
              { battleAct: "man_cover", groupLabel: "原地開啟山地掩護", choiceText: "建議機動【原地開啟山地掩護】，降低敵方下輪命中傷害。", features: makeBatFeat(side, 4, 0, true) },
              { battleAct: "man_far", groupLabel: "後撤拉開遠區", choiceText: "建議機動【向後拉遠一區】，拉開射程減少接敵或發揮中央軍遠距 ＋1。", features: makeBatFeat(side, 5, -1, false) },
            ];
          }
        } else if (b.phase === "breakaway") {
          cands = [
            { battleAct: "brk_cont", groupLabel: "繼續交戰不撤退", choiceText: "建議留在戰場繼續下一輪交戰，擴大戰果或拚斬將！", features: makeBatFeat(side, 6, 0, false, false, false) },
          ];
          if (!myUnit || !myUnit.isGarrison) {
            cands.push({ battleAct: "brk_roll", groupLabel: "擲骰嘗試全員脫離", choiceText: "建議擲骰嘗試全員脫離戰場，保存主力有生力量。", features: makeBatFeat(side, 7, 0, false, true, false) });
          }
          if (myUnit && !myUnit.isGarrison && myUnit.evasive > 0) {
            cands.push({
              battleAct: "brk_evade",
              groupLabel: "消耗迴避安全撤離",
              choiceText: "建議直接消耗 1 枚迴避標記安全脫離戰場，避免名將遭重創！",
              features: makeBatFeat(side, 8, 0, false, true, true),
            });
          }
        }

        const opinions = activeIds.map((cid) => {
          const meta = catalog.find((c) => c.id === cid);
          const brain = this.brains[cid][side];
          const res = this.scoreBestDeterministic(brain.battleHead, cands, 0.65);
          const best = res.best;
          const reasons = brain.battleHead
            .explainFeatures(best.features, 2, 99, 99)
            .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`);
          return {
            ...meta,
            phase: "battle",
            battleAct: best.battleAct,
            actionName: "山地野戰微操",
            groupLabel: best.groupLabel,
            tacticTag: best.groupLabel,
            choiceText: best.choiceText,
            confidencePct: Math.round(res.bestProb * 100),
            reasons,
            predictionText: "",
            targetHex: b.hexId || null,
            canAdopt: true,
            exec: null,
          };
        });
        return { ok: true, phase: "battle", side, opinions, consensus: this.buildConsensusSummary(opinions) };
      }

      // ---- 情境丁：標準主行動回合 ----
      if (st.moveDraft) {
        return {
          ok: true,
          phase: "move_draft",
          side,
          opinions: [],
          consensus: { level: "none", text: "目前正在規劃行軍草稿，請先「確認完成」或「取消草稿」再向參謀團請益。" },
        };
      }
      if (st.initiative !== side) {
        return {
          ok: true,
          phase: "waiting",
          side,
          opinions: [],
          consensus: { level: "none", text: "目前為主動權在對方，待輪到您方決策時參謀團將自動獻策。" },
        };
      }

      // 嚴格複用共用基礎候選與預判，讓四位參謀在數毫秒內同步給出獻策！
      const baseCands56 = this.enumerateBaseMainCandidates(eng, pub, side, localRng);
      const needTom1 = activeIds.includes("tom");
      const needDeep = activeIds.includes("tom2") || activeIds.includes("psych");
      const pred1 = needTom1 ? this.predictOpponentFromPublic(eng, pub, side) : null;
      const predDeep = needDeep ? this.predictRecursiveFromPublic(eng, pub, side) : null;

      const opinions = activeIds.map((cid) => {
        const meta = catalog.find((c) => c.id === cid);
        const brain = this.brains[cid][side];
        let cands;
        let pred = null;
        if (cid === "base") {
          cands = baseCands56;
        } else if (cid === "tom") {
          const r1 = this.enumerateToMMainCandidates(eng, pub, side, localRng);
          cands = r1.candidates;
          pred = r1.prediction || pred1;
        } else if (cid === "tom2") {
          const r2 = this.enumerateDeepMainCandidates(eng, pub, side, localRng, false);
          cands = r2.candidates;
          pred = r2.prediction || predDeep;
        } else {
          const r3 = this.enumerateDeepMainCandidates(eng, pub, side, localRng, true);
          cands = r3.candidates;
          pred = r3.prediction || predDeep;
        }

        const picked = this.scoreBestDeterministic(brain.mainHead, cands, 0.65);
        const best = picked.best;
        const reasons = brain.mainHead
          .explainFeatures(best.features, 2, 44, 56)
          .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`);

        let predTxt = "";
        if (cid !== "base" && pred) {
          const isDeep = cid === "tom2" || cid === "psych";
          const hotHex = pred.topHotspotHexes && pred.topHotspotHexes[0];
          const hotStr = hotHex ? `，熱點 ${helpers.hexLabel(hotHex)}` : "";
          const recStr =
            isDeep && pred.oppExpectedMyTopMacroName ? `（敵猜我將【${pred.oppExpectedMyTopMacroName}】）` : "";
          predTxt = `${isDeep ? "二階讀心" : "讀心"}預判敵下拍：【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】${hotStr}${recStr}`;
        }

        const macroIdx = mapV2ActionToMacro(best.kind, best.moveTag || "");
        const targetHex = this.extractTargetHexFromCandidate(best);
        const adoptExec = () => {
          // 同步更新歷史與保權保護狀態，再合法執行該參謀方案
          this.recentSelfMacroHistory[side].push(macroIdx);
          if (this.recentSelfMacroHistory[side].length > 6) this.recentSelfMacroHistory[side].shift();
          this.recentPsychHistory[side].push(Boolean(best.psychKind));
          if (this.recentPsychHistory[side].length > 6) this.recentPsychHistory[side].shift();
          if (best.psychKind === "heavy_bait" && best.psychRealUnitId) {
            this.activeBaitUnitId[side] = best.psychRealUnitId;
          }
          if (best.keepsInit) {
            this.turnGuard.keepStreak++;
            if (best.onExecTag) this.turnGuard.toggledUnitIds.add(best.onExecTag);
            if (best.isScoutReloc) this.turnGuard.scoutRelocatedThisStreak = true;
          } else {
            this.turnGuard.keepStreak = 0;
            this.turnGuard.toggledUnitIds.clear();
            this.turnGuard.scoutRelocatedThisStreak = false;
          }
          return best.exec();
        };

        return {
          ...meta,
          phase: "main",
          kind: best.kind,
          actionName: best.actionName || best.label,
          groupLabel: V2_MACRO_NAMES[macroIdx] || best.actionName || "戰術行動",
          tacticTag: best.tacticTag || best.moveTag || best.actionName || "",
          choiceText: best.choiceText || best.label,
          runnerUpText: picked.second ? `${picked.second.actionName || picked.second.label}（${Math.round(picked.secondProb * 100)}%）` : "",
          confidencePct: Math.round(picked.bestProb * 100),
          reasons,
          predictionText: predTxt,
          targetHex,
          canAdopt: true,
          exec: adoptExec,
        };
      });

      return { ok: true, phase: "main", side, opinions, consensus: this.buildConsensusSummary(opinions) };
    }
  }

  root.IntelAI = new IntelAI();
})(typeof window !== "undefined" ? window : globalThis);
