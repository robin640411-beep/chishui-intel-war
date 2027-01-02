// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》六千局五代白箱神經網路・遠見佈局分層前瞻雙腦指揮官 (ai_commander.js)
 *
 * 全面以「零人工分數偏見、全零白紙起步、五代累計 6,000 局自主演化」之白箱神經網路驅動紅藍總參謀與五代參謀團：
 *  - 預設啟用【五代遠見佈局（90 維兩階段分層前瞻）】：24 維五大戰略支柱 ＋ 90 維空間遠見戰術 ＋ 28 維局面勝率評估 ＋ 27 維奪爭權，
 *    具備嚴格零作弊 2～3 步公開前瞻推演、圖論競速步數差、咽喉卡橋、三步佈霧脫身連招，破除單步反射與原地掃雷偏見！
 *  - 同時完整保留一代直覺（56 維）、二代一階讀心（64 維）、三代反反陽謀（70 維）、四代以真亂假（76 維）供紅藍任意混搭。
 *  - 內建三檔「思維彈性」：沉穩精算（0.65）、靈活奇謀（預設 1.00，兼顧棋力與適度跳脫思維變招）、大膽變招（1.20）。
 *  - 嚴格零作弊紅線：全決策、前瞻推演與五代參謀團僅讀取 eng.getPublicSnapshot(side)，絕不窺視敵方問號底牌！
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

  const V5_PILLAR_NAMES = [
    "機動佈局",
    "隱匿佈霧與備霧",
    "圍殲斬將與達標",
    "情報掃雷與偵察",
    "整編工程與節奏",
  ];

  const V5_VALUE_FEATURE_NAMES = [
    "局面：己方總兵力木塊佔比優勢",
    "局面：積分劇本戰損領先差",
    "局面：己方離劇本目標最優競速接近度",
    "局面：敵方離劇本目標競速威脅度",
    "局面：雙方達標競速步數領先差",
    "局面：己方已暴露縱隊比例",
    "局面：敵方已暴露縱隊比例",
    "局面：己方暴露單位身處敵打擊圈風險",
    "局面：敵方暴露單位落入我方打擊圈機會",
    "局面：己方最高統帥暴露遇險警訊",
    "局面：敵方最高統帥暴露可斬首機會",
    "局面：己方最高統帥安全隱蔽優勢",
    "局面：己方瀕臨全色清場或破霧敗北風險",
    "局面：敵方瀕臨全色清場或破霧勝利機會",
    "局面：己方真身格平均厚霧掩護度",
    "局面：己方本隊空白儲備再隱匿彈藥充裕度",
    "局面：剛完成隱匿佈霧待立即轉移脫身",
    "局面：己方全色高速移動傘完整度",
    "局面：己方扼守關鍵橋渡與戰略咽喉比例",
    "局面：己方多軸線展開包抄度",
    "局面：國軍運作中機場比例優勢",
    "局面：當前掌握主動權優勢",
    "局面：主動權失敗計數對己方節奏影響",
    "局面：己方迴避標記儲備量",
    "局面：本局對局動數進度",
    "局面：劇本屬積分戰型態",
    "局面：劇本屬破霧戰型態（我追正我守負）",
    "局面：劇本屬目標抵達或集結型態（我攻正我防負）",
  ];

  const V5_MACRO_FEATURE_NAMES = [
    "支柱：選擇【機動佈局】大方向",
    "支柱：選擇【隱匿佈霧與備霧】大方向",
    "支柱：選擇【圍殲斬將與達標】大方向",
    "支柱：選擇【情報掃雷與偵察】大方向",
    "支柱：選擇【整編工程與節奏】大方向",
    "支柱遠見：本支柱最優動作之單步勝率增幅",
    "支柱遠見：本支柱最優動作之二至三步前瞻淨增幅",
    "支柱遠見：本支柱開通高價值多步連招或即時達標",
    "支柱評分：本支柱內戰術頭最優評分訊號",
    "局勢驅動：雙方空間競速落後須急起直追或卡位",
    "局勢驅動：己方暴露主力或統帥處於立即遇險圈",
    "局勢驅動：己方瀕臨全色清場或破霧敗北危機",
    "局勢驅動：己方有暴露隊待補空白再蓋霧之連招條件",
    "局勢驅動：剛完成隱匿佈霧亟需立即帶霧轉移脫身",
    "節奏驅動：己方已連續多拍原地未行軍停滯度",
    "節奏驅動：己方連續重複掃雷疲勞度",
    "戰機驅動：敵方暴露真身或統帥可立即圍殲空襲",
    "戰機驅動：敵方瀕臨全色清場或破霧致勝窗口",
    "戰機驅動：本拍具直接亮牌達標或癱瘓機場機會",
    "讀心驅動：預判敵下拍將衝目標或搶機場威脅度",
    "讀心驅動：預判敵下拍將圍殲空襲斬首威脅度",
    "讀心驅動：預判敵下拍將大舉掃雷破霧威脅度",
    "佈局驅動：己方缺乏未暴露輕裝高速移動傘",
    "局勢驅動：對局進入中後盤決勝緊迫度",
  ];

  const V5_MAIN_EXTRA = [
    "空間競速：我方離劇本終點最優競速步數縮短幅度",
    "空間卡位：迫使敵方衝線步數拉長或封斷咽喉橋渡",
    "咽喉扼守：搶佔或破壞高樞紐度關鍵橋渡與隘口",
    "多軸展開：兩翼分進合擊展開度（避免擠成一團）",
    "暴露危窗：即時化解己方暴露主力或統帥遭斬首空襲危機",
    "機動節奏：打破連續原地停滯並啟動大踏步機動",
    "連招步一：為暴露或零儲備主力示牌回收空白備妥厚霧彈藥",
    "連招步二：攜帶本隊厚霧儲備將暴露真身翻回問號面重張迷霧",
    "連招步三：剛完成隱匿佈霧後立刻帶霧行軍脫離原格金蟬脫殼",
    "高速傘佈局：拆出輕騎或蓋回輕裝隊以重張全色高速移動傘",
    "防呆掃雷：連續原地重複掃雷未推進之疲勞感測",
    "遠見單步：執行後白箱局面勝率單步淨增幅",
    "遠見多步：二至三步連招與對手反制前瞻後之淨局面勝率增幅",
    "遠見開窗：本動作開通下拍立即達標、斬首或帶霧脫身連招",
  ];

  const V5_INIT_EXTRA = [
    "遠見搶權：搶回主動權後我方立即擁有高勝率達標或斬首連招",
    "遠見搶權：若讓對手續握主動權，二步推演我方將遭重創或失守",
    "遠見搶權：我方空間競速落後，須搶權搶回機動佈局節奏",
  ];

  const V5_MAIN_FEATURE_NAMES = [...V2_PSYCH_MAIN_FEATURE_NAMES, ...V5_MAIN_EXTRA];
  const V5_INIT_FEATURE_NAMES = [...V2_PSYCH_INIT_FEATURE_NAMES, ...V5_INIT_EXTRA];

  function mapCandidateToPillar(cand) {
    const k = cand.kind;
    if (k === "move") return 0;
    if (k === "hide" || k === "recall_blank") return 1;
    if (k === "leader_skill" && (cand.skillType === "all_hide" || cand.skillType === "clear_intel")) return 1;
    if (
      k === "engage" ||
      k === "objective" ||
      k === "air_strike" ||
      k === "guerrilla_ambush" ||
      k === "zhaxi" ||
      k === "boats" ||
      k === "burn_baggage" ||
      k === "flip_real"
    ) {
      return 2;
    }
    if (k === "recon" || k === "air_recon" || k === "infiltrate" || k === "scout") return 3;
    if (k === "leader_skill" && (cand.skillType === "reveal_intel" || cand.skillType === "xue_net")) return 3;
    return 4;
  }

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
    tom2: { id: "tom2", name: "三代反反陽謀", desc: "70 維二階遞迴讀心宗師腦（重兵明牌陽謀與聲東擊西）" },
    psych: { id: "psych", name: "四代以真亂假", desc: "76 維認知心理博弈大腦（逆向空城直插危區・孤影搶權絕殺・反陰險破霧）" },
    foresight: {
      id: "foresight",
      name: "五代遠見佈局",
      desc: "24 維五大支柱＋90 維空間遠見＋28 維勝率評估＋2～3 步公開前瞻",
    },
  };

  const FEATURE_NAMES_BY_CORE = {
    base: { main: V2_MAIN_FEATURE_NAMES, init: V2_INIT_FEATURE_NAMES },
    tom: { main: V2_TOM_MAIN_FEATURE_NAMES, init: V2_TOM_INIT_FEATURE_NAMES },
    tom2: { main: V2_TOM2_MAIN_FEATURE_NAMES, init: V2_TOM2_INIT_FEATURE_NAMES },
    psych: { main: V2_PSYCH_MAIN_FEATURE_NAMES, init: V2_PSYCH_INIT_FEATURE_NAMES },
    foresight: { main: V5_MAIN_FEATURE_NAMES, init: V5_INIT_FEATURE_NAMES },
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
    const oppAir = oppFlat.filter((r) => r.type === "paralyzeAirbases");
    const myFullRev = myFlat.filter((r) => r.type === "fullReveal");
    const oppFullRev = oppFlat.filter((r) => r.type === "fullReveal");
    const myElim = myFlat.filter((r) => r.type === "eliminateUnit" && r.unitId);
    const oppElim = oppFlat.filter((r) => r.type === "eliminateUnit" && r.unitId);
    const myMapGoal = myFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));
    const oppMapGoal = oppFlat.some((r) => ["unitReach", "hexCubes", "multiHexControl", "paralyzeAirbases"].includes(r.type));
    const myScore = myFlat.find((r) => r.type === "scoreTarget") || null;
    const oppScore = oppFlat.find((r) => r.type === "scoreTarget") || null;
    return {
      hasScore: Boolean(v && v.hasScore),
      myScoreTarget: myScore ? myScore.target : null,
      oppScoreTarget: oppScore ? oppScore.target : null,
      myAirHexSet: new Set(myAir.flatMap((r) => r.hexes || [])),
      oppAirHexSet: new Set(oppAir.flatMap((r) => r.hexes || [])),
      myFullRevColors: new Set(myFullRev.flatMap((r) => r.targetColors || [])),
      oppFullRevColors: new Set(oppFullRev.flatMap((r) => r.targetColors || [])),
      myEliminateUnitIds: new Set(myElim.map((r) => r.unitId)),
      oppEliminateUnitIds: new Set(oppElim.map((r) => r.unitId)),
      myClauses: (v && v[side]) || [],
      oppClauses: (v && v[oppSide]) || [],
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
          logit: sc.logit + (candidates[0].logitBias || 0),
          isCreativeDeviate: false,
        };
      }

      // 若存在立即可一擊決勝之合法行動，絕不因隨機抽樣錯失絕殺
      const winIdx = candidates.findIndex((c) => c && c.isInstantWin);
      if (winIdx >= 0) {
        const sc = this.scoreOne(candidates[winIdx].features);
        return {
          index: winIdx,
          candidate: candidates[winIdx],
          prob: 1.0,
          bestIdx: winIdx,
          logit: sc.logit + (candidates[winIdx].logitBias || 0),
          isCreativeDeviate: false,
        };
      }

      const logits = new Float64Array(K);
      let maxScaled = -Infinity;
      let bestIdx = 0;
      let bestLogit = -Infinity;
      let maxUrg = 0;
      for (let k = 0; k < K; k++) {
        if ((candidates[k].urgencyBonus || 0) > maxUrg) maxUrg = candidates[k].urgencyBonus || 0;
      }
      const effTemp = maxUrg >= 9.0 ? Math.min(temp, 0.22) : temp;
      const invT = 1.0 / Math.max(0.15, effTemp);

      for (let k = 0; k < K; k++) {
        const out = this.scoreOne(candidates[k].features);
        const effLogit = out.logit + (candidates[k].logitBias || 0);
        logits[k] = effLogit;
        if (effLogit > bestLogit) {
          bestLogit = effLogit;
          bestIdx = k;
        }
        const sc = effLogit * invT;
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

  /**
   * 輕量級白箱局面勝率評估器（輸出介於負一至正一，並支援權重透明檢視）
   */
  class WhiteBoxValueInferenceHead {
    constructor(featureNames, snap) {
      this.featureNames = featureNames;
      this.D = snap ? snap.D : featureNames.length;
      this.H = snap ? snap.H : 16;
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

    evaluate(phi) {
      const D = this.D;
      const H = this.H;
      let zLin = 0.0;
      for (let d = 0; d < D; d++) {
        const xd = phi[d];
        if (xd !== 0) zLin += this.wLin[d] * xd;
      }
      let zHid = 0.0;
      for (let h = 0; h < H; h++) {
        const vh = this.v[h];
        if (vh === 0) continue;
        const off = h * D;
        let sum = this.b[h];
        for (let d = 0; d < D; d++) {
          const xd = phi[d];
          if (xd !== 0) sum += this.U[off + d] * xd;
        }
        zHid += vh * Math.tanh(sum);
      }
      const raw = zLin + zHid;
      return { val: Math.tanh(raw), raw, zLin, zHid };
    }

    getTopWeights(topPos = 3, topNeg = 2) {
      const all = [];
      for (let d = 0; d < this.D; d++) {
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
      const fn = FEATURE_NAMES_BY_CORE[coreId] || FEATURE_NAMES_BY_CORE.foresight;
      this.mainHead = new WhiteBoxInferenceHead(fn.main, snap && snap.main);
      this.initHead = new WhiteBoxInferenceHead(fn.init, snap && snap.init);
      this.blankHead = new WhiteBoxInferenceHead(BLANK_FEATURE_NAMES, snap && snap.blank);
      this.battleHead = new WhiteBoxInferenceHead(BATTLE_FEATURE_NAMES, snap && snap.battle);
      this.macroHead = snap && snap.macro ? new WhiteBoxInferenceHead(V5_MACRO_FEATURE_NAMES, snap.macro) : null;
      this.valueHead = snap && snap.value ? new WhiteBoxValueInferenceHead(V5_VALUE_FEATURE_NAMES, snap.value) : null;
    }
  }

  function normalizeCoreId(core) {
    if (core === "base" || core === "rule") return "base";
    if (core === "tom" || core === "tree") return "tom";
    if (core === "tom2") return "tom2";
    if (core === "psych") return "psych";
    if (core === "foresight" || core === "v5") return "foresight";
    return "foresight";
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
        foresight: {
          red: new FrozenBrainBundle("foresight", W && W.v5_foresight && W.v5_foresight.red),
          kmt: new FrozenBrainBundle("foresight", W && W.v5_foresight && W.v5_foresight.kmt),
        },
      };

      // 一階換邊心智預判器（二代用）
      this.oppPredictor = {
        red: this.brains.base.kmt,
        kmt: this.brains.base.red,
      };
      // 二階遞迴心智預判器（三代／四代／五代用）：先推演「對手體內一代腦眼中的我」，再推演「二代讀心敵腦實際反應」
      this.oppGen2Brain = {
        red: this.brains.tom.kmt,
        kmt: this.brains.tom.red,
      };
      this.oppBelievesSelfBrain = {
        red: this.brains.base.red,
        kmt: this.brains.base.kmt,
      };
      // 四代／五代內嵌三代敵腦特徵（偵測三代對表面熱點之戒心與明牌強壓傾向）
      this.oppGen3Brain = {
        red: this.brains.tom2.kmt,
        kmt: this.brains.tom2.red,
      };

      // 預設雙方啟用第五代【五代遠見佈局】＋【靈活奇謀】（亦可自由切換一至五代任意混搭！）
      this.coreBySide = { red: "foresight", kmt: "foresight" };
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
        recalledBlankThisStreak: false,
      };
      this.lastPredictionByObserver = { red: null, kmt: null };
      this.recentSelfMacroHistory = { red: [], kmt: [] };
      this.recentPsychHistory = { red: [], kmt: [] };
      this.activeBaitUnitId = { red: null, kmt: null };
      this.nonMoveStreak = { red: 0, kmt: 0 };
      this.reconStreak = { red: 0, kmt: 0 };
      this.justHidHex = { red: null, kmt: null };
      this.recentMoveFootprints = { red: new Map(), kmt: new Map() };
      this.recentColorMoves = { red: new Map(), kmt: new Map() };
      this.distMapCache = new Map();
      this.chokepointCache = new Map();
    }

    syncDoctrineLabel(side) {
      const c = CORE_META[this.coreBySide[side]] || CORE_META.foresight;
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
      return this.doctrineBySide[side] ? this.doctrineBySide[side].name : "五代遠見佈局・靈活奇謀";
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
      const macroTop = brain.macroHead ? brain.macroHead.getTopWeights(3, 2) : null;
      const valTop = brain.valueHead ? brain.valueHead.getTopWeights(3, 2) : null;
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
        dimMacro: brain.macroHead ? brain.macroHead.D : 0,
        dimValue: brain.valueHead ? brain.valueHead.D : 0,
        topPositive: top.positive,
        topNegative: top.negative,
        macroTopPositive: macroTop ? macroTop.positive : [],
        macroTopNegative: macroTop ? macroTop.negative : [],
        valueTopPositive: valTop ? valTop.positive : [],
        valueTopNegative: valTop ? valTop.negative : [],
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
          recalledBlankThisStreak: false,
        };
        this.lastPredictionByObserver = { red: null, kmt: null };
        this.recentSelfMacroHistory = { red: [], kmt: [] };
        this.recentPsychHistory = { red: [], kmt: [] };
        this.activeBaitUnitId = { red: null, kmt: null };
        this.nonMoveStreak = { red: 0, kmt: 0 };
        this.reconStreak = { red: 0, kmt: 0 };
        this.justHidHex = { red: null, kmt: null };
        this.recentMoveFootprints = { red: new Map(), kmt: new Map() };
        this.recentColorMoves = { red: new Map(), kmt: new Map() };
      }
    }

    recordMoveFootprints(side, pub, chosen, actionStep) {
      if (!chosen || chosen.kind !== "move" || !Array.isArray(chosen.movePlans) || chosen.movePlans.length === 0) return;
      const fpMap = this.recentMoveFootprints[side];
      const colMap = this.recentColorMoves[side];
      const counterById = new Map(pub.friendlyCounters.map((c) => [c.id, c]));
      const unitById = new Map(pub.friendlyUnits.map((u) => [u.id, u]));
      const colorGroups = new Map();

      for (const mp of chosen.movePlans) {
        if (!mp || !mp.tokenId || !Array.isArray(mp.path) || mp.path.length === 0) continue;
        let fromHex = null;
        let col = null;
        if (String(mp.tokenId).startsWith("U:")) {
          const u = unitById.get(String(mp.tokenId).slice(2));
          if (u) {
            fromHex = u.hex;
            col = u.color;
          }
        } else {
          const c = counterById.get(mp.tokenId);
          if (c) {
            fromHex = c.hex;
            col = c.color;
          }
        }
        const toHex = mp.path[mp.path.length - 1];
        if (!fromHex || !toHex || fromHex === toHex) continue;
        const arr = fpMap.get(mp.tokenId) || [];
        arr.push({ from: fromHex, to: toHex, step: actionStep });
        if (arr.length > 3) arr.shift();
        fpMap.set(mp.tokenId, arr);
        if (col) {
          if (!colorGroups.has(col)) colorGroups.set(col, new Set());
          colorGroups.get(col).add(`${fromHex}>${toHex}`);
        }
      }
      for (const [col, pairSet] of colorGroups.entries()) {
        const arr = colMap.get(col) || [];
        for (const key of pairSet) {
          const [from, to] = key.split(">");
          arr.push({ from, to, step: actionStep });
        }
        while (arr.length > 8) arr.shift();
        colMap.set(col, arr);
      }
    }

    getRecentDepartedHexes(side, tokenIds, col, curStep) {
      const out = new Set();
      const fpMap = this.recentMoveFootprints[side];
      const colMap = this.recentColorMoves[side];
      for (const tid of tokenIds || []) {
        for (const h of fpMap.get(tid) || []) {
          if (curStep - h.step <= 6) out.add(h.from);
        }
      }
      if (col) {
        for (const h of colMap.get(col) || []) {
          if (curStep - h.step <= 4) out.add(h.from);
        }
      }
      return out;
    }

    computeMoveOscillationRatio(side, cand, pub, myGoals, activeAirbases, oppGoals = null) {
      if (!cand || cand.kind !== "move" || !Array.isArray(cand.movePlans) || cand.movePlans.length === 0) return 0;
      if (cand.isPostHideEscape || cand.isVictoryDefense || cand.isVipEscape) return 0;
      const fpMap = this.recentMoveFootprints[side];
      const colMap = this.recentColorMoves[side];
      const counterById = new Map(pub.friendlyCounters.map((c) => [c.id, c]));
      const unitById = new Map(pub.friendlyUnits.map((u) => [u.id, u]));
      const oppRevHexes = new Set(
        pub.enemyUnitsPublic.filter((u) => u.revealed && !u.eliminated && !u.completed && u.hex).map((u) => u.hex)
      );
      const goalSet = new Set([...(myGoals || []), ...(oppGoals || [])]);
      const curStep = pub.actionCount || 0;

      let total = 0;
      let oscScore = 0;
      const groupPairs = [];
      for (const mp of cand.movePlans) {
        if (!mp || !mp.tokenId || !Array.isArray(mp.path) || mp.path.length === 0) continue;
        let fromHex = null;
        let col = null;
        if (String(mp.tokenId).startsWith("U:")) {
          const u = unitById.get(String(mp.tokenId).slice(2));
          if (u) {
            fromHex = u.hex;
            col = u.color;
          }
        } else {
          const c = counterById.get(mp.tokenId);
          if (c) {
            fromHex = c.hex;
            col = c.color;
          }
        }
        const toHex = mp.path[mp.path.length - 1];
        if (!fromHex || !toHex || fromHex === toHex) continue;
        total++;
        groupPairs.push([fromHex, toHex]);

        // Tactical exceptions: never penalize purposeful objective capture, airbase assault, or engaging exposed enemy!
        if (goalSet.has(toHex) || oppRevHexes.has(toHex) || (side === "red" && activeAirbases && activeAirbases.has(toHex))) {
          continue;
        }

        let itemOsc = 0;
        const tHist = fpMap.get(mp.tokenId) || [];
        const lastT = tHist.length ? tHist[tHist.length - 1] : null;
        if (lastT && curStep - lastT.step <= 10 && lastT.from === toHex && lastT.to === fromHex) {
          itemOsc = 1.0;
        } else if (tHist.some((h) => curStep - h.step <= 10 && h.from === toHex)) {
          itemOsc = 0.72;
        } else if (col) {
          const cHist = colMap.get(col) || [];
          if (cHist.some((h) => curStep - h.step <= 8 && h.from === toHex && h.to === fromHex)) {
            itemOsc = 0.9;
          } else if (cHist.some((h) => curStep - h.step <= 6 && h.from === toHex)) {
            itemOsc = 0.55;
          }
        }
        oscScore += itemOsc;
      }
      // Penalize same-turn opposite-direction swaps (A -> B and B -> A simultaneously)
      for (let i = 0; i < groupPairs.length; i++) {
        for (let j = i + 1; j < groupPairs.length; j++) {
          if (groupPairs[i][0] === groupPairs[j][1] && groupPairs[i][1] === groupPairs[j][0]) {
            oscScore += Math.max(1, total * 0.75);
          }
        }
      }
      return total > 0 ? clamp(oscScore / total, 0, 1) : 0;
    }

    // ==================== 嚴格零作弊：全劇本對手勝利威脅偵測與主動阻勝評估 ====================

    assessVictoryThreats(eng, pub, side) {
      const oppSide = side === "red" ? "kmt" : "red";
      const DATA = root.INTEL_GAME_DATA;
      const HEXES = DATA.hexes;
      const FERRIES = DATA.ferries || {};
      const AIRBASES = DATA.meta.airbases || [];
      const helpers = root.INTEL_HELPERS;
      const vInfo = parseVictoryInfo(pub.victory, side);

      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const oppRev = oppLiving.filter((u) => u.revealed && u.hex);
      const myRev = myLiving.filter((u) => u.revealed && u.hex);
      const myRevByHex = new Map();
      for (const u of myRev) {
        if (!myRevByHex.has(u.hex)) myRevByHex.set(u.hex, []);
        myRevByHex.get(u.hex).push(u);
      }
      const myHiddenRealByHex = new Map();
      for (const c of pub.friendlyCounters) {
        if (!c.isReal) continue;
        if (!myHiddenRealByHex.has(c.hex)) myHiddenRealByHex.set(c.hex, []);
        myHiddenRealByHex.get(c.hex).push(c);
      }
      const oppRevByHex = new Map();
      for (const u of oppRev) {
        if (!oppRevByHex.has(u.hex)) oppRevByHex.set(u.hex, []);
        oppRevByHex.get(u.hex).push(u);
      }
      const oppQByHex = new Map();
      for (const c of pub.enemyCountersPublic) {
        if (!oppQByHex.has(c.hex)) oppQByHex.set(c.hex, []);
        oppQByHex.get(c.hex).push(c);
      }

      const activeAirbases = new Set(
        AIRBASES.filter((ab) => {
          if (pub.weather && pub.weather.airGrounded) return false;
          const garr = pub.airbaseGarrisons && pub.airbaseGarrisons[ab];
          if (garr && !garr.eliminated && garr.cubes > 0) return true;
          const redOcc = (side === "red" ? myRevByHex : oppRevByHex).has(ab);
          const kmtOcc = (side === "kmt" ? myRevByHex : oppRevByHex).has(ab);
          return !(redOcc && !kmtOcc);
        })
      );

      const isAirThreatForMe = (hx) => {
        if (side !== "red" || (pub.weather && pub.weather.airGrounded)) return false;
        const hObj = HEXES[hx];
        if (hObj && hObj.fog) return false;
        for (const ab of activeAirbases) {
          if (helpers.hexDistance(hx, ab) <= 3) return true;
        }
        return false;
      };

      const hexThreatLevel = new Map(); // hex -> 1(watch) | 2(high) | 3(critical)
      const criticalBlockHexes = new Set(); // unblocked or enemy-present hexes where opp is 0-1 step from winning
      const mustHoldBlockHexes = new Set(); // hexes where our sole revealed defender currently blocks an active threat
      const highThreatHexes = new Set();
      const alertSummaries = [];

      const raiseHexThreat = (hx, lvl, isMustHold, reasonText) => {
        const prev = hexThreatLevel.get(hx) || 0;
        if (lvl > prev) hexThreatLevel.set(hx, lvl);
        if (lvl >= 3) criticalBlockHexes.add(hx);
        if (lvl >= 2) highThreatHexes.add(hx);
        if (isMustHold) mustHoldBlockHexes.add(hx);
        if (lvl >= 3 && reasonText && !alertSummaries.includes(reasonText)) {
          alertSummaries.push(reasonText);
        }
      };

      const broken = new Set(pub.markers.burnedFerries || []);

      const evalOppClause = (clause, weightScale = 1.0) => {
        if (!clause) return;
        if (clause.type === "allOf") {
          const subs = clause.clauses || [];
          const hasFullRev = subs.some((c) => c.type === "fullReveal");
          let scale = 1.0;
          if (hasFullRev) {
            const alreadyFull = Boolean(pub.fullRevealAchieved && pub.fullRevealAchieved[oppSide]);
            const frClause = subs.find((c) => c.type === "fullReveal");
            const cols = new Set((frClause && frClause.targetColors) || []);
            const hiddenLeft = myLiving.filter((u) => cols.has(u.color) && !u.revealed).length;
            scale = alreadyFull || hiddenLeft <= 1 ? 1.0 : 0.55;
          }
          for (const sc of subs) evalOppClause(sc, scale);
          return;
        }

        if (clause.type === "unitReach") {
          const tgtUnit = oppLiving.find((u) => u.id === clause.unitId);
          if (!tgtUnit) return;
          const hexes = clause.hexes || [];
          for (const hx of hexes) {
            const myRevCnt = (myRevByHex.get(hx) || []).length;
            let onHex = false;
            let revAdj = false;
            let minDist = 99;
            if (tgtUnit.revealed && tgtUnit.hex) {
              if (tgtUnit.hex === hx) onHex = true;
              minDist = helpers.hexDistance(tgtUnit.hex, hx);
              if (minDist === 1) revAdj = true;
            } else {
              for (const ec of pub.enemyCountersPublic) {
                if (ec.color !== tgtUnit.color) continue;
                if (ec.hex === hx) onHex = true;
                const hd = helpers.hexDistance(ec.hex, hx);
                if (hd < minDist) minDist = hd;
              }
            }
            if (onHex && weightScale >= 0.85) {
              const lvl = myRevCnt === 0 ? 3 : 2;
              raiseHexThreat(hx, lvl, myRevCnt === 1, `敵已踏上目標格 ${helpers.hexLabel(hx)} 隨時亮牌奪勝`);
            } else if (revAdj && myRevCnt === 0 && weightScale >= 0.85) {
              raiseHexThreat(hx, 3, false, `敵明牌核心距目標格 ${helpers.hexLabel(hx)} 僅一步`);
            } else if (minDist <= 1) {
              raiseHexThreat(hx, 2, myRevCnt === 1 && onHex, null);
            } else if (minDist === 2) {
              raiseHexThreat(hx, 1, false, null);
            }
          }
          return;
        }

        if (clause.type === "hexCubes") {
          const hexes = clause.hexes || [];
          const need = clause.minCubes || 8;
          // 嚴格零作弊：依公開敵方未暴露縱隊兵力表，按色推算格內敵問號最大潛在木塊數（與人類查閱左側縱隊表完全相同！）
          const hiddenCubesByColor = {};
          for (const eu of oppLiving) {
            if (eu.revealed) continue;
            if (!hiddenCubesByColor[eu.color]) hiddenCubesByColor[eu.color] = [];
            hiddenCubesByColor[eu.color].push(eu.cubes);
          }
          for (const arr of Object.values(hiddenCubesByColor)) arr.sort((a, b) => b - a);

          for (const hx of hexes) {
            const myRevCnt = (myRevByHex.get(hx) || []).length;
            const oppRevHere = oppRevByHex.get(hx) || [];
            const oppRevCubes = oppRevHere.reduce((s, u) => s + u.cubes, 0);
            const oppQsHere = oppQByHex.get(hx) || [];
            const qCntByCol = {};
            for (const q of oppQsHere) qCntByCol[q.color] = (qCntByCol[q.color] || 0) + 1;
            let maxHiddenPotential = 0;
            for (const [col, cnt] of Object.entries(qCntByCol)) {
              const sorted = hiddenCubesByColor[col] || [];
              for (let i = 0; i < Math.min(cnt, sorted.length); i++) maxHiddenPotential += sorted[i];
            }
            const enemyOnHex = oppRevHere.length > 0 || oppQsHere.length > 0;
            const alreadyEnoughRev = oppRevCubes >= need;
            const canFlipWinNow = oppRevCubes + maxHiddenPotential >= need;
            if ((alreadyEnoughRev || (canFlipWinNow && (oppRevCubes >= need * 0.5 || oppQsHere.length >= 2))) && weightScale >= 0.85) {
              const lvl = myRevCnt === 0 ? 3 : 2;
              raiseHexThreat(hx, lvl, myRevCnt === 1, `敵於 ${helpers.hexLabel(hx)} 潛在兵力已達 ${need} 塊勝利門檻`);
            } else if (enemyOnHex && (oppRevCubes >= need * 0.45 || canFlipWinNow)) {
              raiseHexThreat(hx, 2, myRevCnt === 1 && oppRevCubes >= need * 0.5, null);
            } else if (enemyOnHex) {
              raiseHexThreat(hx, 1, false, null);
            }
          }
          return;
        }

        if (clause.type === "multiHexControl") {
          const hexes = clause.hexes || [];
          const need = clause.minCount || hexes.length;
          let oppAlreadyHeld = 0;
          for (const hx of hexes) {
            const myRevCnt = (myRevByHex.get(hx) || []).length;
            const oppRevHere = (oppRevByHex.get(hx) || []).length;
            const garr = pub.airbaseGarrisons && pub.airbaseGarrisons[hx];
            const airOk = !(AIRBASES.includes(hx) && oppSide === "red" && garr && !garr.eliminated && garr.cubes > 0);
            if (oppRevHere > 0 && myRevCnt === 0 && airOk) oppAlreadyHeld++;
          }
          for (const hx of hexes) {
            const myRevCnt = (myRevByHex.get(hx) || []).length;
            const oppOnHex = (oppRevByHex.get(hx) || []).length > 0 || (oppQByHex.get(hx) || []).length > 0;
            const oppRevAdj = oppRev.some((eu) => helpers.hexDistance(eu.hex, hx) === 1);
            if (oppOnHex && oppAlreadyHeld >= need - 1) {
              const lvl = myRevCnt === 0 ? 3 : 2;
              raiseHexThreat(hx, lvl, myRevCnt === 1, `敵逼近多點控制終點 ${helpers.hexLabel(hx)}`);
            } else if (oppRevAdj && oppAlreadyHeld >= need - 1 && myRevCnt === 0) {
              raiseHexThreat(hx, 3, false, `敵距多點控制終點 ${helpers.hexLabel(hx)} 僅一步`);
            } else if (oppOnHex) {
              raiseHexThreat(hx, 2, false, null);
            }
          }
          return;
        }

        if (clause.type === "paralyzeAirbases" && oppSide === "red") {
          const hexes = clause.hexes || [];
          for (const hx of hexes) {
            const myRevCnt = (myRevByHex.get(hx) || []).length;
            const garr = pub.airbaseGarrisons && pub.airbaseGarrisons[hx];
            const garrAlive = Boolean(garr && !garr.eliminated && garr.cubes > 0);
            const oppRevOnHex = (oppRevByHex.get(hx) || []).length > 0;
            const oppQOnHex = (oppQByHex.get(hx) || []).length > 0;
            const oppOnHex = oppRevOnHex || oppQOnHex;
            if (oppOnHex && (!garrAlive || oppRevOnHex)) {
              const lvl = myRevCnt === 0 ? 3 : 2;
              raiseHexThreat(hx, lvl, myRevCnt === 1, `紅軍進佔機場 ${helpers.hexLabel(hx)} 恐癱瘓致勝`);
            } else if (oppOnHex || (!garrAlive && oppRev.some((eu) => helpers.hexDistance(eu.hex, hx) <= 1))) {
              raiseHexThreat(hx, 2, myRevCnt === 1 && !garrAlive, null);
            }
          }
        }
      };

      for (const cl of vInfo.oppClauses || []) evalOppClause(cl, 1.0);

      // 2. 威脅型態二：敵奪船渡口與關鍵橋渡
      const threatenedFerryEdges = new Set();
      const criticalBridgeEdges = new Set();
      const targetHexArr = [...new Set([...highThreatHexes, ...eng.getScenarioTargetHexes(oppSide)])];
      if (targetHexArr.length > 0) {
        const oppDistNow = this.getMultiSourceDistMap(eng, oppSide, targetHexArr, broken);
        for (const [ek, fInfo] of Object.entries(FERRIES)) {
          if (broken.has(ek)) continue;
          const [h1, h2] = ek.split("-");
          const d1 = oppDistNow.get(h1);
          const d2 = oppDistNow.get(h2);
          if (d1 === undefined || d2 === undefined) continue;
          if (Math.min(d1, d2) <= 5) {
            if (side === "kmt" && fInfo.breakout && pub.markers.boats.has(ek)) {
              threatenedFerryEdges.add(ek);
              if (!alertSummaries.some((s) => s.includes("渡船"))) {
                alertSummaries.push(`紅軍已於 ${fInfo.name || ek} 奪船隨時北渡`);
              }
            }
            if (highThreatHexes.size > 0 && Math.abs(d1 - d2) >= 1 && Math.min(d1, d2) <= 3) {
              criticalBridgeEdges.add(ek);
            }
          }
        }
      }

      // 3. 威脅型態三：對手「全面破霧」勝利條件（僅限獨立 fullReveal 或 allOf 其餘條件亦已逼近時列為危急）
      let fullRevealCritical = false;
      let fullRevealHigh = false;
      const lastHiddenFullRevIds = new Set();
      const fullRevColors = vInfo.oppFullRevColors;
      const hasStandaloneFullRev = (vInfo.oppClauses || []).some((cl) => cl && cl.type === "fullReveal");
      if (fullRevColors.size > 0 && !(pub.fullRevealAchieved && pub.fullRevealAchieved[oppSide])) {
        const targetUnits = myLiving.filter((u) => fullRevColors.has(u.color));
        const hiddenUnits = targetUnits.filter((u) => !u.revealed);
        const exposedUnits = targetUnits.filter((u) => u.revealed);
        if (targetUnits.length > 0 && hiddenUnits.length <= 1 && exposedUnits.length >= 1) {
          if (hasStandaloneFullRev || criticalBlockHexes.size > 0 || highThreatHexes.size > 0) {
            fullRevealCritical = true;
            for (const hu of hiddenUnits) lastHiddenFullRevIds.add(hu.id);
            alertSummaries.push("僅剩最後 1 支隱匿縱隊，再遭翻牌即被敵破霧絕殺");
          } else {
            fullRevealHigh = true;
          }
        } else if (hasStandaloneFullRev && targetUnits.length > 0 && hiddenUnits.length === 2 && exposedUnits.length >= 1) {
          fullRevealHigh = true;
        }
      }

      // 4. 威脅型態四：最高統帥（毛澤東／蔣中正）與劇本斬首指定目標（eliminateUnit）存活危機
      const vipUnitIds = new Set();
      for (const u of myLiving) {
        if (isSupremeCommanderUnit(u) || vInfo.oppEliminateUnitIds.has(u.id)) {
          vipUnitIds.add(u.id);
        }
      }
      const vipInCriticalDanger = [];
      for (const u of myLiving) {
        if (!vipUnitIds.has(u.id)) continue;
        if (!u.revealed) continue;
        const airDanger = isAirThreatForMe(u.hex) && u.cubes <= 5;
        const sameHexEnemy = (oppRevByHex.get(u.hex) || []).some((e) => e.cubes >= Math.max(2, u.cubes - 2));
        const adjStrongEnemy = oppRev.some((e) => helpers.hexDistance(e.hex, u.hex) <= 1 && e.cubes >= u.cubes && u.cubes <= 5);
        const lowAndClose =
          u.cubes <= 3 &&
          (oppRev.some((e) => helpers.hexDistance(e.hex, u.hex) <= 2) ||
            pub.enemyCountersPublic.some((c) => helpers.hexDistance(c.hex, u.hex) <= 1));
        if (airDanger || sameHexEnemy || adjStrongEnemy || lowAndClose) {
          vipInCriticalDanger.push(u);
          alertSummaries.push(`關鍵核心【${u.name}】暴露處於險境，陣亡即敗`);
        }
      }

      // 我方可斬殺之敵核心目標（敵統帥或我方 eliminateUnit 目標）
      const myHuntTargetIds = new Set();
      const myHuntTargetHexes = new Set();
      for (const e of oppRev) {
        if (isSupremeCommanderUnit(e) || vInfo.myEliminateUnitIds.has(e.id)) {
          myHuntTargetIds.add(e.id);
          myHuntTargetHexes.add(e.hex);
        }
      }

      // 5. 威脅型態五：對手逼近積分勝利線
      const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
      const oppVpGap = vInfo.oppScoreTarget != null ? vInfo.oppScoreTarget - oppVP : 99;
      const vpCritical = oppVpGap <= 2;
      const vpHigh = oppVpGap <= 4;
      const fragileExposedUnits = myRev.filter((u) => {
        if (u.cubes > 3 && !(u.leaders && u.leaders.length > 0 && u.cubes <= 4)) return false;
        return (
          isAirThreatForMe(u.hex) ||
          (oppRevByHex.get(u.hex) || []).length > 0 ||
          oppRev.some((e) => helpers.hexDistance(e.hex, u.hex) <= 1)
        );
      });
      if (vpCritical && fragileExposedUnits.length > 0) {
        alertSummaries.push(`對手距積分勝僅差 ${Math.max(1, oppVpGap)} 分，須嚴防殘部遭殲送分`);
      }

      let urgencyLevel = 0;
      if (
        criticalBlockHexes.size > 0 ||
        threatenedFerryEdges.size > 0 ||
        fullRevealCritical ||
        vipInCriticalDanger.length > 0 ||
        (vpCritical && fragileExposedUnits.length > 0)
      ) {
        urgencyLevel = 3;
      } else if (highThreatHexes.size > 0 || fullRevealHigh || vpCritical || vpHigh) {
        urgencyLevel = 2;
      } else if (hexThreatLevel.size > 0) {
        urgencyLevel = 1;
      }

      return {
        vInfo,
        urgencyLevel,
        hexThreatLevel,
        criticalBlockHexes,
        mustHoldBlockHexes,
        highThreatHexes,
        threatenedFerryEdges,
        criticalBridgeEdges,
        fullRevealCritical,
        fullRevealHigh,
        fullRevColors,
        lastHiddenFullRevIds,
        vipUnitIds,
        vipInCriticalDanger,
        myHuntTargetIds,
        myHuntTargetHexes,
        oppVpGap,
        vpCritical,
        vpHigh,
        fragileExposedIds: new Set(fragileExposedUnits.map((u) => u.id)),
        myRevByHex,
        oppRevByHex,
        oppQByHex,
        activeAirbases,
        isAirThreatForMe,
        alertSummaries,
        summaryText: alertSummaries.slice(0, 2).join("；"),
      };
    }

    isInstantWinCandidate(cand, eng, pub, side, vInfo) {
      if (!cand || !vInfo) return false;
      const oppSide = side === "red" ? "kmt" : "red";
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppRevHexes = new Set(
        pub.enemyUnitsPublic.filter((u) => u.revealed && !u.eliminated && !u.completed && u.hex).map((u) => u.hex)
      );
      const AIRBASES = root.INTEL_GAME_DATA.meta.airbases || [];

      const checkWouldWinReveal = (unitId) => {
        const u = myLiving.find((x) => x.id === unitId);
        if (!u || !u.hex || oppRevHexes.has(u.hex)) return false;
        const revAt = (hx) =>
          myLiving.filter((x) => (x.revealed || x.id === unitId) && x.hex === hx);
        const airClearedAt = (hx) => {
          if (!AIRBASES.includes(hx)) return true;
          const g = pub.airbaseGarrisons && pub.airbaseGarrisons[hx];
          return !g || g.eliminated || g.cubes <= 0;
        };
        const evalClause = (cl) => {
          if (!cl) return false;
          if (cl.type === "allOf") return (cl.clauses || []).every(evalClause);
          if (cl.type === "fullReveal") return Boolean(pub.fullRevealAchieved && pub.fullRevealAchieved[side]);
          if (cl.type === "unitReach") {
            if (cl.unitId !== unitId) return false;
            if (cl.requireZhaxi && !pub.zhaxiDone) return false;
            return (cl.hexes || []).includes(u.hex) && !oppRevHexes.has(u.hex);
          }
          if (cl.type === "hexCubes") {
            if (cl.requireZhaxi && !pub.zhaxiDone) return false;
            for (const hx of cl.hexes || []) {
              if (oppRevHexes.has(hx)) continue;
              if (cl.requireAirbaseCleared && !airClearedAt(hx)) continue;
              const sumC = revAt(hx).reduce((s, x) => s + x.cubes, 0);
              if (sumC >= cl.minCubes) return true;
            }
            return false;
          }
          if (cl.type === "multiHexControl") {
            let cnt = 0;
            for (const hx of cl.hexes || []) {
              if (oppRevHexes.has(hx)) continue;
              if (side === "red" && AIRBASES.includes(hx) && !airClearedAt(hx)) continue;
              if (revAt(hx).length > 0) cnt++;
            }
            return cnt >= (cl.minCount || (cl.hexes || []).length);
          }
          if (cl.type === "paralyzeAirbases" && side === "red") {
            let cnt = 0;
            for (const hx of cl.hexes || []) {
              if (oppRevHexes.has(hx)) continue;
              if (airClearedAt(hx) && revAt(hx).length > 0) cnt++;
            }
            return cnt >= (cl.minCount || (cl.hexes || []).length);
          }
          return false;
        };
        return (vInfo.myClauses || []).some(evalClause);
      };

      if (cand.kind === "objective" && cand.unitId) {
        return checkWouldWinReveal(cand.unitId);
      }
      if (cand.kind === "flip_real" && cand.unitId) {
        return checkWouldWinReveal(cand.unitId);
      }
      return false;
    }

    computeVictoryUrgencyBias(cand, eng, pub, side, threat) {
      if (!cand || !threat) return { bonus: 0, reasonTag: "", isInstantWin: false };
      const helpers = root.INTEL_HELPERS;
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const unitById = new Map(myLiving.map((u) => [u.id, u]));
      const counterById = new Map(pub.friendlyCounters.map((c) => [c.id, c]));

      // 0. 立即可一擊決勝：最高優先！
      if (this.isInstantWinCandidate(cand, eng, pub, side, threat.vInfo)) {
        return { bonus: 18.0, reasonTag: "一擊決勝亮牌達標", isInstantWin: true };
      }

      let bonus = 0;
      let reasonTag = "";
      const addBonus = (val, tag) => {
        bonus += val;
        if (val > 0 && tag && (!reasonTag || val >= 5.0)) reasonTag = tag;
      };

      const k = cand.kind;
      const tHex = cand.targetHex || null;

      // 1. 【地圖目標格緊急阻勝】
      if (k === "flip_real" && cand.unitId) {
        const u = unitById.get(cand.unitId);
        if (u && u.hex) {
          const myRevHere = (threat.myRevByHex.get(u.hex) || []).length;
          const enemyRightHere = (threat.oppRevByHex.get(u.hex) || []).length > 0 || (threat.oppQByHex.get(u.hex) || []).length > 0;
          if (threat.criticalBlockHexes.has(u.hex) && myRevHere === 0) {
            addBonus(enemyRightHere ? 15.2 : 13.2, `緊急翻牌卡點 ${helpers.hexLabel(u.hex)} 阻敵亮牌奪勝`);
          } else if (threat.highThreatHexes.has(u.hex) && myRevHere === 0 && enemyRightHere) {
            addBonus(8.0, `主動翻牌扼守敵目標格 ${helpers.hexLabel(u.hex)}`);
          }
          // 若翻開的是最後 1 支受「全面破霧」保護之縱隊，絕不可自爆！
          if (threat.fullRevealCritical && threat.lastHiddenFullRevIds.has(u.id)) {
            bonus -= 11.0;
          }
        }
      }

      if (k === "burn_boats" && cand.edgeKey && threat.threatenedFerryEdges.has(cand.edgeKey)) {
        addBonus(14.8, "焚船斷渡阻截敵軍跨江奪勝");
      }

      if (k === "destroy_bridge" && cand.edgeKey && threat.criticalBridgeEdges.has(cand.edgeKey)) {
        const v = threat.criticalBlockHexes.size > 0 ? 4.8 : 2.2;
        addBonus(v, "斷橋封路阻延敵軍衝線");
      }

      if (k === "pillbox" && tHex && threat.highThreatHexes.has(tHex)) {
        addBonus(1.8, `於關鍵防禦點 ${helpers.hexLabel(tHex)} 築碉死守`);
      }

      if (k === "engage" || k === "air_strike" || k === "guerrilla_ambush") {
        if (tHex && threat.criticalBlockHexes.has(tHex)) {
          addBonus(9.5, `痛擊盤踞 ${helpers.hexLabel(tHex)} 準備奪勝之敵軍`);
        } else if (tHex && threat.highThreatHexes.has(tHex)) {
          addBonus(2.8, `打擊逼近勝利格 ${helpers.hexLabel(tHex)} 之敵主力`);
        }
        // 追殺已暴露之敵最高統帥／斬首指定目標
        if (cand.defId && threat.myHuntTargetIds.has(cand.defId)) {
          addBonus(k === "air_strike" ? 3.2 : 2.8, "集中火力斬首敵方核心統帥目標");
        }
        // 若進攻會讓瀕危 VIP／最後隱匿防線自爆，施加重罰
        if (k === "engage" && cand.attId) {
          const att = unitById.get(cand.attId);
          const def = pub.enemyUnitsPublic.find((e) => e.id === cand.defId);
          if (att) {
            if (threat.fullRevealCritical && !att.revealed && threat.lastHiddenFullRevIds.has(att.id)) {
              bonus -= 9.5;
            }
            if (threat.vipUnitIds.has(att.id) && def && att.cubes <= Math.max(4, def.cubes - 1)) {
              bonus -= 9.5;
            }
            if (threat.vpCritical && att.cubes <= 3 && def && att.cubes <= def.cubes - 2) {
              bonus -= 7.0;
            }
          }
        }
      }

      if ((k === "recon" || k === "air_recon" || k === "infiltrate" || k === "scout") && tHex) {
        if (threat.criticalBlockHexes.has(tHex)) {
          addBonus(k === "scout" ? 4.2 : 5.2, `掃雷鎖定侵入 ${helpers.hexLabel(tHex)} 之敵軍問號`);
        } else if (threat.highThreatHexes.has(tHex)) {
          addBonus(k === "scout" ? 1.0 : 1.4, `清查逼近要點 ${helpers.hexLabel(tHex)} 之敵疑兵`);
        }
      }

      // 2. 【防全面破霧／護統帥要員／防對手積分絕殺】之隱匿與收空白
      if (k === "hide" && cand.unitId) {
        const u = unitById.get(cand.unitId);
        if (u) {
          // 絕不可在敵人佔點時把自己唯一的明牌卡點守軍蓋牌讓對手立刻贏！
          if (u.revealed && threat.mustHoldBlockHexes.has(u.hex)) {
            bonus -= 12.0;
          } else {
            if (threat.fullRevealCritical && u.revealed && threat.fullRevColors.has(u.color)) {
              addBonus(13.5, `緊急蓋牌【${u.name}】阻敵全面破霧絕殺`);
            } else if (threat.fullRevealHigh && u.revealed && threat.fullRevColors.has(u.color)) {
              addBonus(4.5, `及時回霧防敵破霧清場`);
            }
            if (u.revealed && threat.vipInCriticalDanger.some((v) => v.id === u.id)) {
              addBonus(13.5, `緊急護送核心【${u.name}】入霧脫險`);
            }
            if (threat.vpCritical && u.revealed && threat.fragileExposedIds.has(u.id)) {
              addBonus(6.5, `殘部【${u.name}】入霧避損阻敵湊分`);
            }
          }
        }
      }

      if (k === "leader_skill" && cand.skillType) {
        if (cand.skillType === "all_hide" || cand.skillType === "evasive_hide") {
          if (threat.fullRevealCritical) addBonus(13.5, "發動特技全線入霧阻敵破霧絕殺");
          if (threat.vipInCriticalDanger.length > 0) addBonus(13.0, "發動特技緊急掩護統帥要員入霧");
        }
      }

      if (k === "recall_blank" && cand.recvUnitId) {
        const ru = unitById.get(cand.recvUnitId);
        if (ru && ru.revealed && (ru.blankReserve || 0) === 0) {
          if (threat.fullRevealCritical && threat.fullRevColors.has(ru.color)) {
            addBonus(8.5, `急收空白供【${ru.name}】下拍立即入霧防破霧`);
          }
          if (threat.vipInCriticalDanger.some((v) => v.id === ru.id)) {
            addBonus(8.0, `急收空白供核心【${ru.name}】下拍入霧保命`);
          }
        }
      }

      if (k === "split" && cand.unitId) {
        const su = unitById.get(cand.unitId);
        if (su && threat.fullRevealCritical && !su.revealed && threat.lastHiddenFullRevIds.has(su.id)) {
          bonus -= 10.5;
        }
      }

      // 3. 【行軍移動：回防阻勝／嚴禁撤離唯一卡點守軍／統帥逃生】
      if (k === "move" && Array.isArray(cand.movePlans) && cand.movePlans.length > 0) {
        let bestLandCritRev = false;
        let bestLandCritHidden = false;
        let bestCloseCrit = 0;
        let bestLandHigh = false;
        let bestCloseHigh = 0;
        let abandonedHoldHex = false;
        let savedVip = false;
        let savedFragile = false;
        let chasedHuntTarget = false;
        let critHexLabel = "";

        for (const mp of cand.movePlans) {
          if (!mp || !mp.tokenId || !Array.isArray(mp.path) || mp.path.length === 0) continue;
          const dest = mp.path[mp.path.length - 1];
          const isRevTok = String(mp.tokenId).startsWith("U:");
          let fromHex = null;
          let unitObj = null;
          let hasReal = false;
          if (isRevTok) {
            unitObj = unitById.get(String(mp.tokenId).slice(2)) || null;
            fromHex = unitObj ? unitObj.hex : null;
            hasReal = Boolean(unitObj);
          } else {
            const cObj = counterById.get(mp.tokenId);
            if (cObj) {
              fromHex = cObj.hex;
              hasReal = Boolean(cObj.isReal);
              if (cObj.isReal && cObj.realUnitId) unitObj = unitById.get(cObj.realUnitId) || null;
            }
          }
          if (!fromHex || !dest || fromHex === dest) continue;

          // 檢查是否擅離唯一卡點守軍位置！
          if (isRevTok && threat.mustHoldBlockHexes.has(fromHex) && !threat.criticalBlockHexes.has(dest)) {
            abandonedHoldHex = true;
          }

          // 檢查是否直抵或逼近 criticalBlockHexes / highThreatHexes
          for (const ch of threat.criticalBlockHexes) {
            if (dest === ch && hasReal) {
              if (isRevTok) bestLandCritRev = true;
              else bestLandCritHidden = true;
              critHexLabel = helpers.hexLabel(ch);
            } else if (hasReal) {
              const dBefore = helpers.hexDistance(fromHex, ch);
              const dAfter = helpers.hexDistance(dest, ch);
              if (dAfter < dBefore) {
                bestCloseCrit = Math.max(bestCloseCrit, (dBefore - dAfter) / Math.max(1, dBefore));
                if (!critHexLabel) critHexLabel = helpers.hexLabel(ch);
              }
            }
          }
          for (const hh of threat.highThreatHexes) {
            if (dest === hh && hasReal) {
              bestLandHigh = true;
              if (!critHexLabel) critHexLabel = helpers.hexLabel(hh);
            } else if (hasReal) {
              const dBefore = helpers.hexDistance(fromHex, hh);
              const dAfter = helpers.hexDistance(dest, hh);
              if (dAfter < dBefore) bestCloseHigh = Math.max(bestCloseHigh, (dBefore - dAfter) / Math.max(1, dBefore));
            }
          }

          // 瀕危統帥／VIP 撤離避險檢查
          if (unitObj && isRevTok && threat.vipInCriticalDanger.some((v) => v.id === unitObj.id)) {
            const wasAir = threat.isAirThreatForMe(fromHex);
            const nowAir = threat.isAirThreatForMe(dest);
            const nowFog = Boolean(HEXES[dest] && HEXES[dest].fog);
            const distNow = Math.min(
              99,
              ...pub.enemyUnitsPublic.filter((e) => e.revealed && e.hex).map((e) => helpers.hexDistance(dest, e.hex)),
              ...pub.enemyCountersPublic.map((c) => helpers.hexDistance(dest, c.hex))
            );
            const distBefore = Math.min(
              99,
              ...pub.enemyUnitsPublic.filter((e) => e.revealed && e.hex).map((e) => helpers.hexDistance(fromHex, e.hex)),
              ...pub.enemyCountersPublic.map((c) => helpers.hexDistance(fromHex, c.hex))
            );
            if ((wasAir && !nowAir) || distNow > distBefore || nowFog) savedVip = true;
          }

          // 積分危局中殘部脫險檢查
          if (unitObj && isRevTok && threat.vpCritical && threat.fragileExposedIds.has(unitObj.id)) {
            const wasAir = threat.isAirThreatForMe(fromHex);
            const nowAir = threat.isAirThreatForMe(dest);
            if (wasAir && !nowAir) savedFragile = true;
          }

          // 追擊已暴露之敵核心目標
          if (hasReal && threat.myHuntTargetHexes.size > 0) {
            for (const hh of threat.myHuntTargetHexes) {
              if (dest === hh || helpers.hexDistance(dest, hh) < helpers.hexDistance(fromHex, hh)) {
                chasedHuntTarget = true;
              }
            }
          }
        }

        if (abandonedHoldHex) {
          bonus -= 14.0;
        } else {
          if (bestLandCritRev) addBonus(13.5, `明牌直衝 ${critHexLabel} 卡點阻敵奪勝`);
          else if (bestLandCritHidden) addBonus(6.5, `搶進 ${critHexLabel} 準備翻牌阻敵奪勝`);
          else if (bestCloseCrit > 0) addBonus(2.4 + bestCloseCrit * 2.2, `火速馳援堵截 ${critHexLabel} 敵勝威脅`);
          else if (bestLandHigh) addBonus(2.0, `提前搶佔敵勝目標格 ${critHexLabel} 設防`);
          else if (bestCloseHigh > 0) addBonus(0.8 + bestCloseHigh * 0.9, "調兵向敵勝利目標線收口堵截");
        }
        if (savedVip) addBonus(7.8, "緊急護送暴露統帥要員撤離險境");
        if (savedFragile) addBonus(4.0, "殘部脫離敵空襲與圍殲圈阻敵湊分");
        if (chasedHuntTarget) addBonus(1.4, "急行包抄敵已暴露核心目標");
      }

      return { bonus: clamp(bonus, -15, 18), reasonTag, isInstantWin: false };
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
            unitId: u.id,
            targetHex: u.hex,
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
            unitId: u.id,
            counterId: opt.counter.id,
            targetHex: opt.counter.hex,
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
              recvUnitId: recv.id,
              counterId: opt.counter.id,
              targetHex: opt.counter.hex,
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
            reconMod: mod.totalMod,
            targetHex: tc.hex,
            counterId: tc.id,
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
            targetHex: sh,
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
            targetHex: tgt.hex,
            defId: tgt.id,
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
            targetHex: amb.hex,
            attId: amb.guerrillaId,
            defId: amb.targetKind === "unit" ? amb.targetId : null,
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
          targetHex: pair.hexId,
          attId: att.id,
          defId: def.id,
          isAirbaseAssault: isGarr,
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
          unitId: obj.unitId,
          targetHex: obj.hex,
          objType: obj.type,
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
              unitId: u.id,
              targetHex: u.hex,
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
              unitId: u.id,
              targetHex: u.hex,
              edgeKey: bInfo.ek,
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
            unitId: u.id,
            targetHex: u.hex,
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
                unitId: u.id,
                targetHex: u.hex,
                edgeKey: ek,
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
            skillType: t,
            unitId: item.unit ? item.unit.id : null,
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

      // 11. 【2. 行軍移動】（併入對手勝利威脅定向緊急回防與要員脫險機動）
      const threat = this.assessVictoryThreats(eng, pub, side);
      this.appendV2MoveCandidates(candidates, eng, pub, side, ctx, rng, threat);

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

      // 全線掛載零作弊「主動阻勝與一擊決勝」偏置（涵蓋全部五代大腦與五代參謀！）
      for (const c of candidates) {
        const uInfo = this.computeVictoryUrgencyBias(c, eng, pub, side, threat);
        c.urgencyBonus = uInfo.bonus;
        c.urgencyReason = uInfo.reasonTag;
        c.isInstantWin = uInfo.isInstantWin;
        c.logitBias = (c.logitBias || 0) + uInfo.bonus;
      }

      return candidates;
    }

    appendV2MoveCandidates(candidates, eng, pub, side, ctx, rng, threat = null) {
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

          // 單一錨點集結（修正過去兩格對開原地互換位置的破口！）
          let stackAnchorHex = null;
          if (targetMode === "stack_friend" && hexList.length >= 2) {
            let bestAnchorScore = -1e9;
            for (const candHx of hexList) {
              const gList = byHex.get(candHx) || [];
              let sc = gList.length * 10;
              if (gList.some((c) => c.isReal)) sc += 100;
              if (myCommander && gList.some((c) => c.isReal && c.realUnitId === myCommander.id)) sc += 200;
              const nrGoal = myObjHexes.length > 0 ? nearestOf(candHx, myObjHexes).dist : 6;
              sc -= nrGoal * 2;
              if (sc > bestAnchorScore) {
                bestAnchorScore = sc;
                stackAnchorHex = candHx;
              }
            }
          }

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
              if (stackAnchorHex && hx !== stackAnchorHex) {
                targetHex = stackAnchorHex;
                path = this.planPathToward(eng, side, col, isSec, hx, targetHex, budget);
              }
            } else if (targetMode === "diverge_away") {
              const reach = this.bfsReachableHexes(eng, side, col, isSec, hx, budget);
              const nrEn = nearestOf(hx, enemyHexes);
              const departed = this.getRecentDepartedHexes(side, grp.map((c) => c.id), col, pub.actionCount || 0);
              let bestH = null;
              let bestScore = -999;
              for (const rh of reach.bestCost.keys()) {
                if (rh === hx) continue;
                const dEn = nrEn.hex ? helpers.hexDistance(rh, nrEn.hex) : 3;
                const hObj = HEXES[rh];
                let sc = dEn * 1.0 + (hObj && hObj.fog ? 1.2 : 0) - (departed.has(rh) ? 2.8 : 0);
                if (sc > bestScore) {
                  bestScore = sc;
                  bestH = rh;
                }
              }
              if (bestH) path = reach.buildPath(bestH);
            } else if (targetMode === "random") {
              // 以有目的之「山霧高地側翼機動」取代無意義純隨機挑格，且嚴避剛離開之原格！
              const reach = this.bfsReachableHexes(eng, side, col, isSec, hx, budget);
              const departed = this.getRecentDepartedHexes(side, grp.map((c) => c.id), col, pub.actionCount || 0);
              const theaterPool = myObjHexes.length > 0 ? myObjHexes : oppObjHexes.length > 0 ? oppObjHexes : enemyHexes;
              const nrTh = theaterPool.length > 0 ? nearestOf(hx, theaterPool) : { hex: null, dist: 5 };
              let bestH = null;
              let bestSc = -999;
              for (const rh of reach.bestCost.keys()) {
                if (rh === hx) continue;
                const hObj = HEXES[rh];
                let sc = evalTerrainSafety(hx, rh) * 1.5 + (hObj && hObj.lv >= 3 ? 0.55 : 0);
                if (nrTh.hex) {
                  const newD = helpers.hexDistance(rh, nrTh.hex);
                  sc += (nrTh.dist - newD) * 0.45;
                }
                if (departed.has(rh)) sc -= 3.5;
                sc += (rng() - 0.5) * 0.35;
                if (sc > bestSc) {
                  bestSc = sc;
                  bestH = rh;
                }
              }
              if (bestH) path = reach.buildPath(bestH);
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
            movePlans: plans,
            isVictoryDefense: Boolean(extraProps.isVictoryDefense),
            targetHex: primaryDest || null,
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
        if (threat && threat.criticalBlockHexes && threat.criticalBlockHexes.size > 0) {
          const critList = [...threat.criticalBlockHexes];
          const realOnMove = colCounters.filter((c) => c.isReal && !threat.criticalBlockHexes.has(c.hex));
          if (realOnMove.length > 0) {
            tryPushMove(4, "緊急回防堵截", realOnMove, "toward", critList, { isVictoryDefense: true });
          }
          const nonOnCrit = colCounters.filter((c) => !threat.criticalBlockHexes.has(c.hex));
          if (nonOnCrit.length > 0) {
            tryPushMove(4, "全隊馳援堵截", nonOnCrit, "toward", critList, { isVictoryDefense: true });
          }
        } else if (threat && threat.highThreatHexes && threat.highThreatHexes.size > 0) {
          const highList = [...threat.highThreatHexes];
          const nonOnHigh = colCounters.filter((c) => !threat.highThreatHexes.has(c.hex));
          if (nonOnHigh.length > 0) {
            tryPushMove(4, "緊急回防堵截", nonOnHigh, "toward", highList, { isVictoryDefense: true });
          }
        }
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
            movePlans: [{ tokenId: `U:${ru.id}`, path }],
            isVictoryDefense: Boolean(extraProps.isVictoryDefense),
            isVipEscape: Boolean(extraProps.isVipEscape),
            targetHex: endH,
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
        if (threat && threat.criticalBlockHexes && threat.criticalBlockHexes.size > 0 && !threat.mustHoldBlockHexes.has(ru.hex)) {
          tryRevMove(4, "緊急回防卡點", "toward", [...threat.criticalBlockHexes], { isVictoryDefense: true });
        } else if (threat && threat.highThreatHexes && threat.highThreatHexes.size > 0 && !threat.mustHoldBlockHexes.has(ru.hex)) {
          tryRevMove(4, "緊急回防堵截", "toward", [...threat.highThreatHexes], { isVictoryDefense: true });
        }
        if (oppObjHexes.length > 0) tryRevMove(4, "攔截敵目標", "toward", oppObjHexes);
        if (threat && threat.myHuntTargetHexes && threat.myHuntTargetHexes.size > 0) {
          tryRevMove(5, "追擊敵核心", "toward", [...threat.myHuntTargetHexes], { huntCommander: true });
        }
        if (oppCommanderHex) tryRevMove(5, "圍獵敵統帥", "toward", [oppCommanderHex], { huntCommander: true });
        if (enemyHexes.length > 0) {
          tryRevMove(5, "逼近敵軍", "toward", enemyHexes);
          tryRevMove(7, "脫離避險", "away", [], {
            isVipEscape: Boolean(threat && threat.vipInCriticalDanger && threat.vipInCriticalDanger.some((v) => v.id === ru.id)),
          });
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
              movePlans: plans,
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
                movePlans: plans,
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
                movePlans: plans,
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
                movePlans: plans,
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
              movePlans: [{ tokenId: rc.id, path: [...p] }],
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
              movePlans: plans,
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
                  movePlans: [{ tokenId: heavyReal.id, path: [...p] }],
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
                  movePlans: [{ tokenId: boldReal.id, path: [...p] }],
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

    // ==================== 第五代「遠見佈局・兩階段分層前瞻」純公開空間與連招引擎 ====================

    getMultiSourceDistMap(eng, side, targetHexes, brokenSet) {
      const brokenKey = brokenSet && brokenSet.size > 0 ? [...brokenSet].sort().join(",") : "";
      const goalKey = [...targetHexes].sort().join(",");
      const key = `${side}|${goalKey}|${brokenKey}`;
      if (this.distMapCache.has(key)) return this.distMapCache.get(key);

      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      const dist = new Map();
      const queue = [];
      for (const h of targetHexes) {
        if (HEXES[h]) {
          dist.set(h, 0);
          queue.push(h);
        }
      }
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const cd = dist.get(cur);
        const hObj = HEXES[cur];
        if (!hObj) continue;
        for (const nb of hObj.nb || []) {
          if (dist.has(nb)) continue;
          const ek = helpers.edgeKey(cur, nb);
          if (brokenSet && brokenSet.has(ek)) continue;
          const leg = eng.checkStepLegality(side, nb, cur);
          if (!leg.ok) continue;
          dist.set(nb, cd + 1);
          queue.push(nb);
        }
      }
      if (this.distMapCache.size > 96) this.distMapCache.clear();
      this.distMapCache.set(key, dist);
      return dist;
    }

    getBridgeChokepointHexes(eng, oppSide, oppGoals, brokenSet) {
      const DATA = root.INTEL_GAME_DATA;
      const FERRIES = DATA.ferries || {};
      const HEXES = DATA.hexes;
      const brokenKey = brokenSet && brokenSet.size > 0 ? [...brokenSet].sort().join(",") : "";
      const goalKey = [...oppGoals].sort().join(",");
      const key = `choke|${oppSide}|${goalKey}|${brokenKey}`;
      if (this.chokepointCache.has(key)) return this.chokepointCache.get(key);

      const oppDist = this.getMultiSourceDistMap(eng, oppSide, oppGoals, brokenSet);
      const chokeScores = new Map();
      for (const [ek, f] of Object.entries(FERRIES)) {
        if (brokenSet && brokenSet.has(ek)) continue;
        const [h1, h2] = ek.split("-");
        const d1 = oppDist.get(h1);
        const d2 = oppDist.get(h2);
        if (d1 === undefined && d2 === undefined) continue;
        const minD = Math.min(d1 ?? 20, d2 ?? 20);
        if (minD <= 7) {
          const score = clamp((8 - minD) / 7, 0.2, 1.0) * (f.breakout ? 1.15 : 1.0);
          chokeScores.set(h1, Math.max(chokeScores.get(h1) || 0, score));
          chokeScores.set(h2, Math.max(chokeScores.get(h2) || 0, score));
        }
      }
      for (const [hx, hObj] of Object.entries(HEXES)) {
        if (!hObj.pass) continue;
        const d = oppDist.get(hx);
        if (d !== undefined && d <= 6) {
          const score = clamp((7 - d) / 7, 0.2, 0.9);
          chokeScores.set(hx, Math.max(chokeScores.get(hx) || 0, score));
        }
      }
      if (this.chokepointCache.size > 48) this.chokepointCache.clear();
      this.chokepointCache.set(key, chokeScores);
      return chokeScores;
    }

    buildPublicAbstractState(eng, pub, side) {
      const oppSide = side === "red" ? "kmt" : "red";
      const DATA = root.INTEL_GAME_DATA;
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const myGoals = [
        ...new Set([...eng.getScenarioTargetHexes(side), ...(side === "red" && !pub.zhaxiDone ? ["1206"] : [])]),
      ];
      const oppGoals = [...new Set(eng.getScenarioTargetHexes(oppSide))];
      const broken = new Set(pub.markers.burnedFerries || []);

      const oppQByHex = new Map();
      for (const c of pub.enemyCountersPublic) {
        if (!oppQByHex.has(c.hex)) oppQByHex.set(c.hex, { count: 0, colors: new Set(), hasIntel: false });
        const e = oppQByHex.get(c.hex);
        e.count++;
        e.colors.add(c.color);
        if (c.intel) e.hasIntel = true;
      }

      const activeAirbases = new Set((DATA.meta.airbases || []).filter((ab) => eng.isAirbaseActive(ab)));

      return {
        side,
        oppSide,
        vInfo: parseVictoryInfo(pub.victory, side),
        myGoals,
        oppGoals,
        broken,
        activeAirbases,
        airGrounded: Boolean(pub.weather && pub.weather.airGrounded),
        initSide: pub.initiative,
        failureCount: pub.failureCount,
        actionCount: pub.actionCount,
        myVP: side === "red" ? pub.vp.red : pub.vp.kmt,
        oppVP: side === "red" ? pub.vp.kmt : pub.vp.red,
        justHidHex: this.justHidHex[side],
        myUnits: myLiving.map((u) => ({
          id: u.id,
          name: u.name,
          color: u.color,
          hex: u.hex,
          cubes: u.cubes,
          mp: u.mp,
          revealed: u.revealed,
          isCmd: isSupremeCommanderUnit(u),
          hasLeader: Boolean(u.leaders && u.leaders.length > 0),
          blankReserve: u.blankReserve || 0,
          blankCap: u.blankCap || 0,
          evasive: u.evasive || 0,
        })),
        myCounters: pub.friendlyCounters.map((c) => ({
          id: c.id,
          color: c.color,
          hex: c.hex,
          isReal: c.isReal,
          realUnitId: c.realUnitId,
        })),
        oppRevUnits: oppLiving
          .filter((u) => u.revealed && u.hex)
          .map((u) => ({
            id: u.id,
            color: u.color,
            hex: u.hex,
            cubes: u.cubes,
            mp: u.mp || 3,
            isCmd: isSupremeCommanderUnit(u),
            hasLeader: Boolean(u.leaders && u.leaders.length > 0),
          })),
        oppHiddenCountByColor: (() => {
          const m = { red: 0, black: 0, blue: 0, white: 0 };
          for (const u of oppLiving) if (!u.revealed) m[u.color] = (m[u.color] || 0) + 1;
          return m;
        })(),
        oppTotalLiving: oppLiving.length,
        oppTotalCubes: oppLiving.reduce((s, u) => s + u.cubes, 0),
        oppQByHex,
      };
    }

    cloneAbs(abs) {
      const oppQByHex = new Map();
      for (const [h, v] of abs.oppQByHex.entries()) {
        oppQByHex.set(h, { count: v.count, colors: new Set(v.colors), hasIntel: v.hasIntel });
      }
      return {
        ...abs,
        broken: new Set(abs.broken),
        activeAirbases: new Set(abs.activeAirbases),
        myUnits: abs.myUnits.map((u) => ({ ...u })),
        myCounters: abs.myCounters.map((c) => ({ ...c })),
        oppRevUnits: abs.oppRevUnits.map((u) => ({ ...u })),
        oppHiddenCountByColor: { ...abs.oppHiddenCountByColor },
        oppQByHex,
      };
    }

    computeRaceMetrics(eng, abs) {
      const helpers = root.INTEL_HELPERS;
      const myDistMap = abs.myGoals.length > 0 ? this.getMultiSourceDistMap(eng, abs.side, abs.myGoals, abs.broken) : null;
      const oppDistMap = abs.oppGoals.length > 0 ? this.getMultiSourceDistMap(eng, abs.oppSide, abs.oppGoals, abs.broken) : null;

      let myMinTurns = 8;
      if (myDistMap && abs.myUnits.length > 0) {
        for (const u of abs.myUnits) {
          const d = myDistMap.get(u.hex);
          if (d !== undefined) {
            const turns = d / Math.max(2, u.mp || 4);
            if (turns < myMinTurns) myMinTurns = turns;
          }
        }
      }

      let oppMinTurns = 8;
      if (oppDistMap) {
        for (const u of abs.oppRevUnits) {
          const d = oppDistMap.get(u.hex);
          if (d !== undefined) {
            const turns = d / Math.max(2, u.mp || 3);
            if (turns < oppMinTurns) oppMinTurns = turns;
          }
        }
        for (const hx of abs.oppQByHex.keys()) {
          const d = oppDistMap.get(hx);
          if (d !== undefined) {
            const turns = d / 3.5;
            if (turns < oppMinTurns) oppMinTurns = turns;
          }
        }
      }

      const chokes =
        abs.oppGoals.length > 0 ? this.getBridgeChokepointHexes(eng, abs.oppSide, abs.oppGoals, abs.broken) : new Map();
      let chokeCtrl = 0;
      const occupiedMyHexes = new Set();
      for (const u of abs.myUnits) occupiedMyHexes.add(u.hex);
      for (const c of abs.myCounters) occupiedMyHexes.add(c.hex);
      for (const hx of occupiedMyHexes) {
        const cs = chokes.get(hx) || 0;
        if (cs > 0) chokeCtrl += cs;
      }

      const hxArr = [...occupiedMyHexes];
      let spread = 0;
      if (hxArr.length >= 2) {
        let sumD = 0;
        let pairs = 0;
        for (let i = 0; i < Math.min(hxArr.length, 6); i++) {
          for (let j = i + 1; j < Math.min(hxArr.length, 6); j++) {
            sumD += helpers.hexDistance(hxArr[i], hxArr[j]);
            pairs++;
          }
        }
        spread = pairs > 0 ? clamp(sumD / pairs / 5.0, 0, 1) : 0;
      }

      return { myMinTurns, oppMinTurns, chokeCtrl: clamp(chokeCtrl / 2.5, 0, 1), spread };
    }

    extractValueFeatures(eng, abs) {
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      const x = new Float64Array(V5_VALUE_FEATURE_NAMES.length);

      const myCubes = abs.myUnits.reduce((s, u) => s + u.cubes, 0);
      const oppCubes = abs.oppTotalCubes;
      const race = this.computeRaceMetrics(eng, abs);

      const myRev = abs.myUnits.filter((u) => u.revealed);
      const myCmd = abs.myUnits.find((u) => u.isCmd) || null;
      const oppCmd = abs.oppRevUnits.find((u) => u.isCmd) || null;

      const isAirThreat = (hx) => {
        if (abs.side !== "red" || abs.airGrounded) return false;
        const hObj = HEXES[hx];
        if (hObj && hObj.fog) return false;
        for (const ab of abs.activeAirbases) {
          if (helpers.hexDistance(hx, ab) <= 3) return true;
        }
        return false;
      };

      const isUnitInDanger = (u) => {
        if (!u.revealed) return false;
        if (isAirThreat(u.hex)) return true;
        for (const e of abs.oppRevUnits) {
          if (helpers.hexDistance(u.hex, e.hex) <= 1 && e.cubes >= u.cubes * 0.7) return true;
        }
        return false;
      };

      let myDangerCnt = 0;
      for (const u of myRev) if (isUnitInDanger(u)) myDangerCnt++;

      let oppKillOppCnt = 0;
      for (const e of abs.oppRevUnits) {
        const canAir = abs.side === "kmt" && !abs.airGrounded && !(HEXES[e.hex] && HEXES[e.hex].fog) && eng.isWithinAirRange(e.hex);
        const canEng = abs.myUnits.some((u) => u.hex === e.hex && u.cubes >= e.cubes * 0.8);
        if (canAir || canEng) oppKillOppCnt++;
      }

      let myNearWipe = 0;
      for (const col of ["red", "black", "blue", "white"]) {
        const us = abs.myUnits.filter((u) => u.color === col);
        if (us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed)) {
          myNearWipe = 1;
        }
      }
      let oppNearWipe = 0;
      for (const col of ["red", "black", "blue", "white"]) {
        if ((abs.oppHiddenCountByColor[col] || 0) === 1) oppNearWipe = 1;
      }

      const myHiddenReals = abs.myCounters.filter((c) => c.isReal);
      let fogThickSum = 0;
      for (const rc of myHiddenReals) {
        const stackN = abs.myCounters.filter((c) => c.hex === rc.hex).length;
        fogThickSum += clamp((stackN - 1) / 3, 0, 1);
      }
      const avgFogThick = myHiddenReals.length > 0 ? fogThickSum / myHiddenReals.length : 0;

      let resSum = 0;
      let resCap = 0;
      for (const u of abs.myUnits) {
        resSum += u.blankReserve;
        resCap += u.blankCap;
      }

      const myColors = [...new Set(abs.myUnits.map((u) => u.color))];
      let fastUmbrellaOk = 0;
      for (const col of myColors) {
        if (abs.myUnits.some((u) => u.color === col && !u.revealed && u.mp >= 5)) fastUmbrellaOk++;
      }

      const totalAirbases = (root.INTEL_GAME_DATA.meta.airbases || []).length || 5;
      const airRatio = abs.activeAirbases.size / totalAirbases;

      x[0] = myCubes + oppCubes > 0 ? clamp((myCubes - oppCubes) / (myCubes + oppCubes)) : 0;
      x[1] = abs.vInfo.hasScore ? clamp((abs.myVP - abs.oppVP) / 8.0) : 0;
      x[2] = abs.myGoals.length > 0 ? clamp(1.0 - race.myMinTurns / 6.0, -0.5, 1.0) : 0;
      x[3] = abs.oppGoals.length > 0 ? -clamp(1.0 - race.oppMinTurns / 6.0, -0.5, 1.0) : 0;
      x[4] = abs.myGoals.length > 0 || abs.oppGoals.length > 0 ? clamp((race.oppMinTurns - race.myMinTurns) / 5.0) : 0;
      x[5] = abs.myUnits.length > 0 ? myRev.length / abs.myUnits.length : 0;
      x[6] = abs.oppTotalLiving > 0 ? abs.oppRevUnits.length / abs.oppTotalLiving : 0;
      x[7] = abs.myUnits.length > 0 ? clamp(myDangerCnt / Math.max(1, abs.myUnits.length), 0, 1) : 0;
      x[8] = abs.oppTotalLiving > 0 ? clamp(oppKillOppCnt / Math.max(1, abs.oppTotalLiving), 0, 1) : 0;
      x[9] = myCmd && isUnitInDanger(myCmd) ? 1.0 : myCmd && myCmd.revealed ? 0.55 : 0.0;
      x[10] = oppCmd ? 1.0 : 0.0;
      x[11] = myCmd && !myCmd.revealed ? 1.0 : 0.0;
      x[12] = myNearWipe;
      x[13] = oppNearWipe;
      x[14] = avgFogThick;
      x[15] = resCap > 0 ? resSum / resCap : 0;
      x[16] = abs.justHidHex ? 1.0 : 0;
      x[17] = myColors.length > 0 ? fastUmbrellaOk / myColors.length : 0;
      x[18] = race.chokeCtrl;
      x[19] = race.spread;
      x[20] = abs.side === "kmt" ? airRatio : -airRatio;
      x[21] = abs.initSide === abs.side ? 1.0 : -1.0;
      x[22] = clamp(abs.failureCount / 5.0, 0, 1) * (abs.initSide === abs.side ? -1 : 1);
      x[23] = clamp(abs.myUnits.reduce((s, u) => s + u.evasive, 0) / 3.0, 0, 1);
      x[24] = clamp(abs.actionCount / 120.0, 0, 1);
      x[25] = abs.vInfo.hasScore ? 1.0 : 0.0;
      x[26] =
        abs.vInfo.myFullRevColors.size > 0 && abs.vInfo.oppFullRevColors.size > 0
          ? 0.5
          : abs.vInfo.myFullRevColors.size > 0
            ? 1.0
            : abs.vInfo.oppFullRevColors.size > 0
              ? -1.0
              : 0.0;
      x[27] =
        abs.vInfo.myHasMapGoal && !abs.vInfo.oppHasMapGoal
          ? 1.0
          : !abs.vInfo.myHasMapGoal && abs.vInfo.oppHasMapGoal
            ? -1.0
            : abs.vInfo.myHasMapGoal
              ? 0.5
              : 0.0;

      return { phi: x, race, myDangerCnt, myNearWipe, oppNearWipe };
    }

    projectActionOnAbs(eng, abs0, cand, side, pred) {
      const abs = this.cloneAbs(abs0);
      abs.actionCount++;
      const k = cand.kind;

      if (k === "hide" && cand.unitId) {
        const u = abs.myUnits.find((x) => x.id === cand.unitId);
        if (u) {
          const addedBlanks = u.blankReserve;
          if (u.revealed) {
            u.revealed = false;
            abs.myCounters.push({ id: `SIMR_${u.id}`, color: u.color, hex: u.hex, isReal: true, realUnitId: u.id });
          }
          for (let i = 0; i < addedBlanks; i++) {
            abs.myCounters.push({ id: `SIMB_${u.id}_${i}`, color: u.color, hex: u.hex, isReal: false, realUnitId: null });
          }
          u.blankReserve = 0;
          abs.justHidHex = u.hex;
        }
        abs.initSide = side;
      } else if (k === "recall_blank" && cand.recvUnitId) {
        const u = abs.myUnits.find((x) => x.id === cand.recvUnitId);
        if (u && u.blankReserve < u.blankCap) u.blankReserve++;
        if (cand.counterId) {
          abs.myCounters = abs.myCounters.filter((c) => c.id !== cand.counterId);
        }
        abs.initSide = side;
      } else if (k === "flip_real" && cand.unitId) {
        const u = abs.myUnits.find((x) => x.id === cand.unitId);
        if (u) {
          u.revealed = true;
          abs.myCounters = abs.myCounters.filter((c) => !(c.isReal && c.realUnitId === u.id));
        }
        abs.initSide = side;
      } else if (k === "move" && cand.movePlans) {
        for (const pl of cand.movePlans) {
          const dest = pl.path[pl.path.length - 1];
          if (!dest) continue;
          if (String(pl.tokenId).startsWith("U:")) {
            const uid = pl.tokenId.slice(2);
            const u = abs.myUnits.find((x) => x.id === uid);
            if (u) u.hex = dest;
          } else {
            const c = abs.myCounters.find((x) => x.id === pl.tokenId);
            if (c) {
              if (abs.justHidHex && c.hex === abs.justHidHex) abs.justHidHex = null;
              c.hex = dest;
              if (c.isReal && c.realUnitId) {
                const u = abs.myUnits.find((x) => x.id === c.realUnitId);
                if (u) u.hex = dest;
              }
            }
          }
        }
        abs.initSide = abs.oppSide;
        abs.failureCount = 0;
      } else if (k === "recon" || k === "air_recon" || k === "infiltrate") {
        const th = cand.targetHex;
        if (th && abs.oppQByHex.has(th)) {
          const q = abs.oppQByHex.get(th);
          const modVal = cand.reconMod ?? 0;
          const pHit = clamp((modVal + 4) / 10, 0.1, 0.92);
          const sus = (pred && pred.suspicionByHex.get(th)) || 0.4;
          if (pHit > 0.45) {
            q.count = Math.max(0, q.count - 1);
            if (q.count === 0) abs.oppQByHex.delete(th);
            if (sus > 0.55) {
              abs.oppRevUnits.push({
                id: "SIM_OPP",
                color: [...q.colors][0] || "red",
                hex: th,
                cubes: 5,
                mp: 4,
                isCmd: false,
                hasLeader: true,
              });
            }
          }
          abs.initSide = pHit >= 0.65 ? side : abs.oppSide;
        }
      } else if (k === "engage" || k === "air_strike" || k === "guerrilla_ambush") {
        const adv = cand.features ? cand.features[38] : 0;
        if (cand.isAirbaseAssault && cand.targetHex && adv >= 0) {
          abs.activeAirbases.delete(cand.targetHex);
        } else if (adv >= 0) {
          abs.oppTotalCubes = Math.max(0, abs.oppTotalCubes - 2);
          if (abs.vInfo.hasScore) abs.myVP += 2;
        } else {
          if (abs.vInfo.hasScore) abs.oppVP += 1;
        }
        abs.initSide = k === "air_strike" ? side : abs.oppSide;
      } else if (k === "objective" || k === "zhaxi") {
        abs.myVP += 3;
        abs.initSide = abs.oppSide;
      } else if (k === "destroy_bridge" && cand.edgeKey) {
        abs.broken.add(cand.edgeKey);
        abs.initSide = abs.oppSide;
      } else if (k === "split" && cand.unitId) {
        const u = abs.myUnits.find((x) => x.id === cand.unitId);
        if (u && u.cubes >= 3) {
          u.cubes -= 1;
          u.revealed = true;
          abs.myUnits.push({
            id: `SIM_SP_${u.id}`,
            color: u.color,
            hex: u.hex,
            cubes: 1,
            mp: u.color === "blue" ? 4 : u.color === "white" ? 5 : 6,
            revealed: true,
            isCmd: false,
            hasLeader: false,
            blankReserve: 2,
            blankCap: 2,
            evasive: 0,
          });
        }
        abs.initSide = abs.oppSide;
      } else if (k === "handover") {
        abs.initSide = abs.oppSide;
        abs.failureCount = 0;
      }
      return abs;
    }

    simulateBestOpponentReply(eng, abs1, pred) {
      const abs2 = this.cloneAbs(abs1);
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;

      // (0) 最高威脅模擬：敵軍若已踏上我方未以明牌真身卡點封鎖之敵勝利目標格，將立即亮牌衝線！
      if (abs2.oppGoals.length > 0) {
        const myRevHexSet = new Set(abs2.myUnits.filter((u) => u.revealed).map((u) => u.hex));
        for (const gh of abs2.oppGoals) {
          if (myRevHexSet.has(gh)) continue;
          const oppOnGoal =
            abs2.oppRevUnits.some((e) => e.hex === gh) || abs2.oppQByHex.has(gh);
          if (oppOnGoal) {
            abs2.oppVP += 8;
            abs2.initSide = abs2.side;
            return { abs2, oppReplyName: `敵趁 ${helpers.hexLabel(gh)} 無明牌阻擋亮牌奪勝` };
          }
        }
      }

      const exposedMy = abs2.myUnits.filter((u) => u.revealed);
      const myCmd = exposedMy.find((u) => u.isCmd);
      const strikeTarget = myCmd || exposedMy.sort((a, b) => a.cubes - b.cubes)[0] || null;
      if (strikeTarget) {
        const canAir =
          abs2.side === "red" &&
          !abs2.airGrounded &&
          !(HEXES[strikeTarget.hex] && HEXES[strikeTarget.hex].fog) &&
          [...abs2.activeAirbases].some((ab) => helpers.hexDistance(strikeTarget.hex, ab) <= 3);
        const canEng = abs2.oppRevUnits.some((e) => helpers.hexDistance(e.hex, strikeTarget.hex) <= 1);
        if (canAir || canEng) {
          strikeTarget.cubes = Math.max(0, strikeTarget.cubes - (canEng ? 2 : 1));
          if (abs2.vInfo.hasScore) abs2.oppVP += canEng ? 2 : 1;
          if (strikeTarget.cubes === 0) {
            abs2.myUnits = abs2.myUnits.filter((u) => u.id !== strikeTarget.id);
          }
          abs2.initSide = abs2.side;
          return { abs2, oppReplyName: myCmd ? "敵反手空襲圍獵統帥" : "敵趁隙打擊暴露縱隊" };
        }
      }

      if (pred && pred.oppGoalThreat >= pred.oppReconThreat && abs2.oppGoals.length > 0) {
        const dMap = this.getMultiSourceDistMap(eng, abs2.oppSide, abs2.oppGoals, abs2.broken);
        const bestOpp = abs2.oppRevUnits[0] || null;
        if (bestOpp && HEXES[bestOpp.hex]) {
          let bestH = bestOpp.hex;
          let bestD = dMap.get(bestH) ?? 99;
          for (const nb of HEXES[bestOpp.hex].nb || []) {
            const nd = dMap.get(nb);
            if (nd !== undefined && nd < bestD) {
              bestD = nd;
              bestH = nb;
            }
          }
          bestOpp.hex = bestH;
        }
        abs2.initSide = abs2.side;
        return { abs2, oppReplyName: "敵順勢推進劇本目標" };
      }

      if (abs2.myCounters.length > 0) {
        const counts = new Map();
        for (const c of abs2.myCounters) counts.set(c.hex, (counts.get(c.hex) || 0) + 1);
        let loneliest = null;
        let minC = 99;
        for (const c of abs2.myCounters) {
          const n = counts.get(c.hex);
          if (n < minC) {
            minC = n;
            loneliest = c;
          }
        }
        if (loneliest && minC === 1) {
          abs2.myCounters = abs2.myCounters.filter((c) => c.id !== loneliest.id);
          if (loneliest.isReal && loneliest.realUnitId) {
            const u = abs2.myUnits.find((x) => x.id === loneliest.realUnitId);
            if (u) u.revealed = true;
          }
        }
      }
      abs2.initSide = abs2.side;
      return { abs2, oppReplyName: "敵發動掃雷壓迫我方孤影" };
    }

    evaluateCandidateForesight(eng, abs0, v0, f0RaceTurns, cand, side, pred, valueHead) {
      const abs1 = this.projectActionOnAbs(eng, abs0, cand, side, pred);
      const f1 = this.extractValueFeatures(eng, abs1);
      const v1 = valueHead.evaluate(f1.phi).val;
      const valDelta1 = v1 - v0;

      let bestLookaheadV = v1;
      let comboUnlocked = 0;
      let planText = "";

      if (cand.keepsInit) {
        if (cand.kind === "recall_blank" && cand.recvUnitId) {
          const u = abs1.myUnits.find((x) => x.id === cand.recvUnitId);
          if (u && (u.revealed || u.blankReserve > 0)) {
            const abs2 = this.projectActionOnAbs(eng, abs1, { kind: "hide", unitId: u.id }, side, pred);
            const abs3 = this.cloneAbs(abs2);
            abs3.justHidHex = null;
            abs3.initSide = abs3.oppSide;
            const v3 = valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi).val;
            if (v3 >= bestLookaheadV) {
              bestLookaheadV = v3;
              comboUnlocked = u.revealed ? 1.0 : 0.6;
              planText = "預想三步連招：先示牌收空白 ➔ 下拍免骰厚霧蓋牌 ➔ 隨即帶霧轉移脫身";
            }
          }
        } else if (cand.kind === "hide" && cand.unitId) {
          const u = abs1.myUnits.find((x) => x.id === cand.unitId);
          if (u) {
            const abs2 = this.cloneAbs(abs1);
            abs2.justHidHex = null;
            abs2.initSide = abs2.oppSide;
            const { abs2: abs3 } = this.simulateBestOpponentReply(eng, abs2, pred);
            const v3 = valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi).val;
            bestLookaheadV = Math.max(v1, v3);
            comboUnlocked = 0.85;
            planText = "預想連招：厚霧蓋回問號避開空襲圍殲 ➔ 下拍立即帶霧轉移原格";
          }
        } else if (cand.kind === "flip_real" && cand.unitId) {
          const u = abs1.myUnits.find((x) => x.id === cand.unitId);
          if (u) {
            const sameEn = abs1.oppRevUnits.find((e) => e.hex === u.hex);
            const onGoal = abs1.myGoals.includes(u.hex);
            if (sameEn || onGoal) {
              const follow = onGoal
                ? { kind: "objective" }
                : { kind: "engage", features: { 38: (u.cubes - sameEn.cubes) / 8 } };
              const abs2 = this.projectActionOnAbs(eng, abs1, follow, side, pred);
              const v2 = valueHead.evaluate(this.extractValueFeatures(eng, abs2).phi).val;
              bestLookaheadV = Math.max(v1, v2);
              comboUnlocked = 0.9;
              planText = onGoal ? "預想連招：免骰亮出真身 ➔ 下拍立即宣告目標達標" : "預想連招：免骰翻真身 ➔ 緊接發動正面圍殲";
            }
          }
        }
      } else {
        const { abs2, oppReplyName } = this.simulateBestOpponentReply(eng, abs1, pred);
        const vAfterOpp = valueHead.evaluate(this.extractValueFeatures(eng, abs2).phi).val;

        let v3 = vAfterOpp;
        if (cand.kind === "move" && f1.race.myMinTurns <= 0.35) {
          const abs3 = this.projectActionOnAbs(eng, abs2, { kind: "objective" }, side, pred);
          v3 = Math.max(vAfterOpp, valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi).val);
          comboUnlocked = 0.95;
          planText = `預想連招：大踏步搶進目標格 ➔ 頂住「${oppReplyName}」後下拍亮牌衝線`;
        } else if (cand.kind === "move" && f1.race.myMinTurns < f0RaceTurns - 0.15) {
          const abs3 = this.cloneAbs(abs2);
          abs3.initSide = side;
          const dMap = abs3.myGoals.length > 0 ? this.getMultiSourceDistMap(eng, side, abs3.myGoals, abs3.broken) : null;
          if (dMap && abs3.myUnits.length > 0) {
            const leadU = abs3.myUnits.reduce(
              (best, u) => ((dMap.get(u.hex) ?? 99) < (dMap.get(best.hex) ?? 99) ? u : best),
              abs3.myUnits[0]
            );
            const HEXES = root.INTEL_GAME_DATA.hexes;
            let curH = leadU.hex;
            for (let step = 0; step < Math.min(3, leadU.mp || 3); step++) {
              const hObj = HEXES[curH];
              if (!hObj) break;
              let nxt = curH;
              let bestD = dMap.get(curH) ?? 99;
              for (const nb of hObj.nb || []) {
                const nd = dMap.get(nb);
                if (nd !== undefined && nd < bestD) {
                  bestD = nd;
                  nxt = nb;
                }
              }
              if (nxt === curH) break;
              curH = nxt;
            }
            leadU.hex = curH;
          }
          v3 = Math.max(vAfterOpp, valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi).val);
          comboUnlocked = Math.max(comboUnlocked, 0.55);
          planText = `長遠佈局：大踏步壓縮競速步數 ➔ 扛住「${oppReplyName}」後下輪再進一步逼宮`;
        } else if (cand.kind === "destroy_bridge" || cand.moveTag === "卡橋封喉") {
          comboUnlocked = 0.7;
          planText = `預想佈局：封鎖關鍵橋渡拉長敵軍繞路步數（防範「${oppReplyName}」）`;
        } else {
          planText = `二步推演：評估「${oppReplyName}」後之淨局勢價值`;
        }
        bestLookaheadV = 0.4 * v1 + 0.6 * v3;
      }

      return {
        valDelta1: clamp(valDelta1, -1, 1),
        valLookahead: clamp(bestLookaheadV - v0, -1, 1),
        comboUnlocked: clamp(comboUnlocked, 0, 1),
        planText,
        abs1,
        f1,
      };
    }

    appendV5SpatialMoves(cands76, eng, pub, side, pred3, abs0) {
      const HEXES = root.INTEL_GAME_DATA.hexes;
      const helpers = root.INTEL_HELPERS;
      const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const myGoals = abs0.myGoals;
      const oppGoals = abs0.oppGoals;
      const chokes = oppGoals.length > 0 ? this.getBridgeChokepointHexes(eng, abs0.oppSide, oppGoals, abs0.broken) : new Map();
      const topChokes = [...chokes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map((e) => e[0]);

      const refBase = cands76[0] ? cands76[0].features : new Float64Array(V2_PSYCH_MAIN_FEATURE_NAMES.length);
      const mk76 = (featIdx, props = {}) => {
        const x = new Float64Array(V2_PSYCH_MAIN_FEATURE_NAMES.length);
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
        return x;
      };

      const extra = [];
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

        // (1) 【佈霧脫身機動】
        const jh = this.justHidHex[side];
        if (jh && byHex.has(jh)) {
          const grp = byHex.get(jh);
          const reach = this.bfsReachableHexes(eng, side, col, isSec, jh, budget);
          let bestH = null;
          let bestScore = -999;
          for (const rh of reach.bestCost.keys()) {
            if (rh === jh) continue;
            const hObj = HEXES[rh];
            let sc = (hObj && hObj.fog ? 2.0 : 0) + helpers.hexDistance(jh, rh) * 0.6;
            if (myGoals.length > 0) {
              const minGd = Math.min(...myGoals.map((g) => helpers.hexDistance(rh, g)));
              sc -= minGd * 0.35;
            }
            if (side === "red" && eng.isWithinAirRange(rh) && !(hObj && hObj.fog)) sc -= 1.8;
            if (sc > bestScore) {
              bestScore = sc;
              bestH = rh;
            }
          }
          if (bestH) {
            const path = reach.buildPath(bestH);
            const plans = grp.map((c) => ({ tokenId: c.id, path: [...path] }));
            extra.push({
              kind: "move",
              moveTag: "佈霧脫身",
              label: `行軍(${col}/佈霧脫身):${plans.length}枚@${bestH}`,
              actionName: "2. 行軍移動",
              tacticTag: "佈霧脫身金蟬脫殼",
              choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，剛完成隱匿佈霧即刻帶霧轉移至 ${helpers.hexLabel(bestH)} 擺脫鎖定並移交主動權。`,
              targetHex: bestH,
              movePlans: plans,
              isPostHideEscape: true,
              features: mk76(7, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                decoyPureFlag: grp.some((c) => c.isReal) ? -0.5 : 1.0,
                terrainSafety: HEXES[bestH] && HEXES[bestH].fog ? 0.8 : 0.3,
                guardCommander: grp.some((c) => c.isReal && abs0.myUnits.some((u) => u.id === c.realUnitId && u.isCmd)),
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }

        // (2) 【卡橋封喉機動】（已駐守咽喉橋渡格之堆疊原地固守，嚴禁兩岸互跨折返！）
        if (topChokes.length > 0) {
          const topChokeSet = new Set(topChokes);
          const plans = [];
          let destChoke = null;
          for (const [hx, grp] of byHex.entries()) {
            if (topChokeSet.has(hx)) continue;
            let bestC = null;
            let bestD = 99;
            for (const ch of topChokes) {
              const d = helpers.hexDistance(hx, ch);
              if (d < bestD) {
                bestD = d;
                bestC = ch;
              }
            }
            if (bestC && bestD <= budget + 3) {
              const p = this.planPathToward(eng, side, col, isSec, hx, bestC, budget);
              if (p.length > 0) {
                if (!destChoke) destChoke = p[p.length - 1];
                for (const c of grp) plans.push({ tokenId: c.id, path: [...p] });
              }
            }
          }
          if (plans.length > 0 && destChoke) {
            extra.push({
              kind: "move",
              moveTag: "卡橋封喉",
              label: `行軍(${col}/卡橋封喉):${plans.length}枚@${destChoke}`,
              actionName: "2. 行軍移動",
              tacticTag: "卡橋封喉控咽喉",
              choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，啟動 ${plans.length} 枚問號搶佔戰略咽喉 ${helpers.hexLabel(destChoke)} 封鎖通道並移交主動權。`,
              targetHex: destChoke,
              movePlans: plans,
              isChokeMove: true,
              features: mk76(4, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                distDeltaNorm: 0.6,
                decoyPureFlag: 0.0,
                goalProgress: 0.5,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }

        // (3) 【兩翼展開機動】（修正為就近貪婪配對，徹底消除算子洗牌導致之東西折返跑！）
        const hexKeys = [...byHex.keys()].sort();
        if (hexKeys.length >= 2 && myGoals.length + topChokes.length >= 2) {
          const pool = [...new Set([...myGoals, ...topChokes])].sort();
          const allPairs = [];
          for (const hx of hexKeys) {
            for (const tgt of pool) {
              allPairs.push({ hx, tgt, d: helpers.hexDistance(hx, tgt) });
            }
          }
          allPairs.sort((a, b) => a.d - b.d || (a.hx < b.hx ? -1 : a.hx > b.hx ? 1 : 0));
          const assignedHex = new Map();
          const usedTgt = new Set();
          for (const pr of allPairs) {
            if (assignedHex.has(pr.hx) || usedTgt.has(pr.tgt)) continue;
            assignedHex.set(pr.hx, pr.tgt);
            usedTgt.add(pr.tgt);
          }
          // Fallback if more hexKeys than distinct targets
          for (const hx of hexKeys) {
            if (assignedHex.has(hx)) continue;
            let bestT = pool[0];
            let bestD = 999;
            for (const tgt of pool) {
              const d = helpers.hexDistance(hx, tgt);
              if (d < bestD) {
                bestD = d;
                bestT = tgt;
              }
            }
            assignedHex.set(hx, bestT);
          }
          const plans = [];
          let firstDest = null;
          for (const hx of hexKeys) {
            const tgt = assignedHex.get(hx);
            if (tgt && tgt !== hx) {
              const p = this.planPathToward(eng, side, col, isSec, hx, tgt, budget);
              if (p.length > 0) {
                if (!firstDest) firstDest = p[p.length - 1];
                for (const c of byHex.get(hx)) plans.push({ tokenId: c.id, path: [...p] });
              }
            }
          }
          if (plans.length > 0 && firstDest) {
            extra.push({
              kind: "move",
              moveTag: "兩翼展開",
              label: `行軍(${col}/兩翼展開):${plans.length}枚@${firstDest}`,
              actionName: "2. 行軍移動",
              tacticTag: "兩翼分進合擊",
              choiceText: `宣告${colName}【${declUnit.name}（移動力 ${budget}）】，啟動 ${plans.length} 枚問號採【兩翼展開】多軸分進合擊（主力指向 ${helpers.hexLabel(firstDest)}）並移交主動權。`,
              targetHex: firstDest,
              movePlans: plans,
              isFlankSpread: true,
              features: mk76(3, {
                declaredMpNorm: (budget - 4) / 2,
                moveRatio: plans.length / colCounters.length,
                distDeltaNorm: 0.5,
                goalProgress: 0.6,
              }),
              exec: () => eng.executeMovePlan(col, declUnit.id, plans),
            });
          }
        }
      }

      return [...cands76, ...extra];
    }

    enumerateForesightCandidates(eng, pub, side, rng) {
      const { candidates: cands76Raw, prediction: pred3 } = this.enumerateDeepMainCandidates(eng, pub, side, rng, true);
      const abs0 = this.buildPublicAbstractState(eng, pub, side);
      const threat = this.assessVictoryThreats(eng, pub, side);
      const f0 = this.extractValueFeatures(eng, abs0);
      const brain = this.brains.foresight[side];
      const v0 = brain.valueHead ? brain.valueHead.evaluate(f0.phi).val : 0;

      const enrichedBase = cands76Raw
        .map((c) => {
          const mHex = String(c.label || "").match(/@(\d{4})/);
          const targetHex = c.targetHex || (mHex ? mHex[1] : null);
          let unitId = c.unitId || null;
          let recvUnitId = c.recvUnitId || null;
          if (!unitId && (c.kind === "hide" || c.kind === "flip_real" || c.kind === "split")) {
            const u = abs0.myUnits.find((x) => c.label.includes(x.name));
            if (u) unitId = u.id;
          }
          if (!recvUnitId && c.kind === "recall_blank") {
            const u = abs0.myUnits.find((x) => c.label.includes(`->${x.name}`));
            if (u) recvUnitId = u.id;
          }
          const edgeMatch = String(c.label || "").match(/@(\d{4}-\d{4})/);
          const skillMeta = c.leaderName ? root.INTEL_GAME_DATA.leaders[c.leaderName] : null;
          return {
            ...c,
            targetHex,
            unitId,
            recvUnitId,
            edgeKey: c.edgeKey || (edgeMatch ? edgeMatch[1] : null),
            skillType: c.skillType || (skillMeta ? skillMeta.skillType : null),
            isAirbaseAssault: Boolean(c.isAirbaseAssault || (c.kind === "engage" && c.features && c.features[43] > 0.5)),
          };
        })
        .filter((c) => {
          if (c.keepsInit && this.turnGuard.keepStreak >= 2 && !(c.urgencyBonus >= 8.0)) return false;
          if (c.kind === "recall_blank") {
            if (this.turnGuard.recalledBlankThisStreak) return false;
            const ru = abs0.myUnits.find((u) => u.id === c.recvUnitId);
            if (!ru) return false;
            if (ru.revealed) return true;
            const sameHexStack = abs0.myCounters.filter((x) => x.hex === ru.hex).length;
            return ru.blankReserve === 0 && sameHexStack <= 1;
          }
          if (c.kind === "flip_real") {
            const u = abs0.myUnits.find((x) => x.id === c.unitId);
            if (!u) return false;
            const hasEnemyRevHere = abs0.oppRevUnits.some((e) => e.hex === u.hex);
            const onGoalOrAir = abs0.myGoals.includes(u.hex) || abs0.activeAirbases.has(u.hex);
            // 重大修補：己方隱匿真身若駐守於「對手勝利目標格」，必須允許主動翻牌即時卡點阻勝！
            const onThreatenedOppGoal =
              threat.criticalBlockHexes.has(u.hex) ||
              (threat.highThreatHexes.has(u.hex) && (abs0.oppQByHex.has(u.hex) || hasEnemyRevHere));
            return hasEnemyRevHere || onGoalOrAir || onThreatenedOppGoal;
          }
          if (c.kind === "scout") {
            if (c.keepsInit) {
              const curScouts = (pub.scouts && pub.scouts[side] && pub.scouts[side].length) || 0;
              if (curScouts >= (pub.scoutCap || 2)) return false;
            } else if (c.targetHex) {
              const enOnHex = pub.enemyCountersPublic.filter((ec) => ec.hex === c.targetHex);
              const alreadyHasMyScout = ((pub.scouts && pub.scouts[side]) || []).some((s) => s.hex === c.targetHex);
              if (alreadyHasMyScout || (enOnHex.length > 0 && enOnHex.every((ec) => ec.intel))) return false;
            }
          }
          if (c.kind === "handover") return false;
          return true;
        });
      const filtered76 = enrichedBase.length > 0 ? enrichedBase : cands76Raw;

      const all76 = this.appendV5SpatialMoves(filtered76, eng, pub, side, pred3, abs0);
      const chokes =
        abs0.oppGoals.length > 0 ? this.getBridgeChokepointHexes(eng, abs0.oppSide, abs0.oppGoals, abs0.broken) : new Map();

      const myColors = [...new Set(abs0.myUnits.map((u) => u.color))];
      const colorsLackingFastUmbrella = new Set(
        myColors.filter((col) => !abs0.myUnits.some((u) => u.color === col && !u.revealed && u.mp >= 5))
      );

      const rawNonMoveNorm = clamp(this.nonMoveStreak[side] / 4.0, 0, 1);
      // 純戰鬥積分局（無地圖抵達／集結目標）壓低停滯催動，避免電腦在原地無意義來回晃動
      const hasSpatialRace = abs0.myGoals.length > 0 || abs0.oppGoals.length > 0;
      const nonMoveNorm = hasSpatialRace ? rawNonMoveNorm : rawNonMoveNorm * 0.35;
      const reconStreakNorm = clamp(this.reconStreak[side] / 3.0, 0, 1);
      const valWarmup = clamp((brain.gamesLearned || 1200) / 40.0, 0, 1);

      const scoredAll76 = all76.map((c) => {
        const uInfo = this.computeVictoryUrgencyBias(c, eng, pub, side, threat);
        const oscRatio =
          c.kind === "move"
            ? this.computeMoveOscillationRatio(side, c, pub, abs0.myGoals, abs0.activeAirbases, abs0.oppGoals)
            : 0;
        return {
          ...c,
          urgencyBonus: uInfo.bonus,
          urgencyReason: uInfo.reasonTag,
          isInstantWin: uInfo.isInstantWin,
          logitBias: uInfo.bonus,
          oscRatio,
          oscPenalty: oscRatio > 0 ? oscRatio * 2.4 : 0,
        };
      });
      const nonOscPool = scoredAll76.filter((c) => !(c.kind === "move" && c.oscRatio >= 0.7 && (c.urgencyBonus || 0) < 3.0));
      const finalAll76 = nonOscPool.length > 0 ? nonOscPool : scoredAll76;

      const cands90 = finalAll76.map((c) => {
        const x = new Float64Array(V5_MAIN_FEATURE_NAMES.length);
        x.set(c.features, 0);

        const fore = brain.valueHead
          ? this.evaluateCandidateForesight(eng, abs0, v0, f0.race.myMinTurns, c, side, pred3, brain.valueHead)
          : { valDelta1: 0, valLookahead: 0, comboUnlocked: 0, planText: "", abs1: abs0, f1: f0 };
        const raceMyGain = clamp((f0.race.myMinTurns - fore.f1.race.myMinTurns) / 2.5, -1, 1);
        const raceOppDelay = clamp((fore.f1.race.oppMinTurns - f0.race.oppMinTurns) / 2.5, -1, 1);
        const chokeGain = clamp(fore.f1.race.chokeCtrl - f0.race.chokeCtrl, -1, 1);
        const spreadGain = clamp(fore.f1.race.spread - f0.race.spread, -1, 1);
        const dangerDrop = clamp((f0.myDangerCnt - fore.f1.myDangerCnt) / Math.max(1, abs0.myUnits.length), -1, 1);

        x[76] = raceMyGain;
        x[77] = clamp(raceOppDelay + (c.kind === "destroy_bridge" || c.isChokeMove ? 0.45 : 0), -1, 1);
        x[78] = clamp(chokeGain + (c.targetHex ? (chokes.get(c.targetHex) || 0) * 0.5 : 0), 0, 1);
        x[79] = clamp(spreadGain + (c.isFlankSpread ? 0.45 : 0), -1, 1);
        x[80] = clamp(dangerDrop + (c.kind === "hide" && f0.myDangerCnt > 0 ? 0.55 : 0), -1, 1);
        if (nonMoveNorm > 0) {
          x[81] = c.kind === "move" ? nonMoveNorm : c.kind === "engage" || c.kind === "objective" ? 0 : -nonMoveNorm * 0.6;
        }
        if (c.kind === "recall_blank" && c.recvUnitId) {
          const ru = abs0.myUnits.find((u) => u.id === c.recvUnitId);
          if (ru && (ru.revealed || ru.blankReserve === 0)) x[82] = ru.revealed ? 1.0 : 0.6;
        }
        if (c.kind === "hide" && c.unitId) {
          const hu = abs0.myUnits.find((u) => u.id === c.unitId);
          if (hu) {
            if (hu.revealed && hu.blankReserve >= 1) x[83] = 1.0;
            else if (hu.revealed) x[83] = 0.35;
            else if (hu.blankReserve >= 1) x[83] = 0.5;
          }
        }
        if (c.kind === "move" && (c.isPostHideEscape || (this.justHidHex[side] && fore.abs1.justHidHex === null))) {
          x[84] = 1.0;
        }
        if (c.kind === "split" && c.unitId) {
          const su = abs0.myUnits.find((u) => u.id === c.unitId);
          if (su && colorsLackingFastUmbrella.has(su.color)) x[85] = 0.9;
        } else if (c.kind === "hide" && c.unitId) {
          const hu = abs0.myUnits.find((u) => u.id === c.unitId);
          if (hu && hu.revealed && hu.mp >= 5 && colorsLackingFastUmbrella.has(hu.color)) x[85] = 1.0;
        }
        if ((c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate") && reconStreakNorm > 0) {
          x[86] = reconStreakNorm;
        }
        x[87] = fore.valDelta1 * valWarmup;
        x[88] = fore.valLookahead * valWarmup;
        x[89] = fore.comboUnlocked;

        const pillar = mapCandidateToPillar(c);
        return {
          ...c,
          pillar,
          features: x,
          foresight: {
            valDelta1: fore.valDelta1,
            valLookahead: fore.valLookahead,
            comboUnlocked: fore.comboUnlocked,
            planText: fore.planText,
          },
        };
      });

      const byPillar = [[], [], [], [], []];
      for (const c of cands90) byPillar[c.pillar].push(c);

      const hasBlankComboReady = abs0.myUnits.some((u) => u.revealed && u.blankReserve < u.blankCap);
      const hasImmediateGoal = cands90.some((c) => c.kind === "objective" || (c.kind === "engage" && c.isAirbaseAssault));
      const oppExposedCanStrike = f0.phi[8];
      const pillarCands = [];

      for (let p = 0; p < 5; p++) {
        const list = byPillar[p];
        if (list.length === 0) continue;

        let bestVal1 = -1;
        let bestLook = -1;
        let bestCombo = 0;
        let bestTacLogit = -10;
        for (const c of list) {
          if (c.foresight.valDelta1 > bestVal1) bestVal1 = c.foresight.valDelta1;
          if (c.foresight.valLookahead > bestLook) bestLook = c.foresight.valLookahead;
          if (c.foresight.comboUnlocked > bestCombo) bestCombo = c.foresight.comboUnlocked;
          const sc = brain.mainHead.scoreOne(c.features).logit - (c.oscPenalty || 0) + (c.urgencyBonus || 0);
          if (sc > bestTacLogit) bestTacLogit = sc;
        }

        const mx = new Float64Array(V5_MACRO_FEATURE_NAMES.length);
        mx[p] = 1.0;
        mx[5] = clamp(bestVal1);
        mx[6] = clamp(bestLook);
        mx[7] = clamp(bestCombo, 0, 1);
        mx[8] = Math.tanh(bestTacLogit * 0.5);
        mx[9] = p === 0 ? clamp(-f0.phi[4], -0.5, 1) : 0;
        mx[10] = p === 1 ? clamp(f0.phi[7] + f0.phi[9] * 0.8, 0, 1) : 0;
        mx[11] = p === 1 ? f0.myNearWipe : 0;
        mx[12] = p === 1 && hasBlankComboReady ? 1.0 : 0.0;
        mx[13] = p === 0 && this.justHidHex[side] ? 1.0 : 0.0;
        mx[14] = p === 0 ? nonMoveNorm : 0;
        mx[15] = p === 3 ? reconStreakNorm : 0;
        mx[16] = p === 2 ? oppExposedCanStrike : 0;
        mx[17] = p === 3 ? f0.oppNearWipe : 0;
        mx[18] = p === 2 && hasImmediateGoal ? 1.0 : 0.0;
        mx[19] = p === 0 || p === 4 ? pred3.oppGoalThreat : 0;
        mx[20] = p === 1 ? pred3.oppCombatThreat : 0;
        mx[21] = p === 1 || p === 0 ? pred3.oppReconThreat : 0;
        mx[22] = (p === 4 || p === 1) && colorsLackingFastUmbrella.size > 0 ? 1.0 : 0.0;
        mx[23] = p === 0 ? f0.phi[24] : p === 2 ? f0.phi[24] * 0.6 : 0;

        pillarCands.push({
          pillar: p,
          pillarName: V5_PILLAR_NAMES[p],
          candidates: list,
          features: mx,
        });
      }

      return {
        candidates: cands90,
        pillarCands,
        prediction: pred3,
        abs0,
        valPhi0: f0.phi,
        v0,
      };
    }

    scoreBestForesightDeterministic(brain, pillarCands, temp = 0.65) {
      const P = pillarCands.length;
      if (P === 0) return null;
      for (const pc of pillarCands) {
        const winC = pc.candidates.find((c) => c && c.isInstantWin);
        if (winC) {
          return {
            bestPillar: pc,
            bestPillarProb: 1.0,
            best: winC,
            bestProb: 1.0,
            second: null,
            secondProb: 0,
          };
        }
      }
      const effTemp = Math.max(0.2, temp);
      const invMacroT = 1.0 / effTemp;
      const invInnerT = 1.0 / Math.max(0.18, effTemp * 0.65);

      const pTotalLogits = new Float64Array(P);
      const innerData = new Array(P);
      let bestPillarIdx = 0;
      let bestPTotal = -Infinity;
      let maxPScaled = -Infinity;

      for (let i = 0; i < P; i++) {
        const pc = pillarCands[i];
        const mLogit = brain.macroHead ? brain.macroHead.scoreOne(pc.features).logit : 0;
        const list = pc.candidates;
        const L = list.length;
        const logits = new Float64Array(L);
        let bestInIdx = 0;
        let bestInLogit = -Infinity;
        let bestUrgency = -Infinity;
        let secondInIdx = -1;
        let secondInLogit = -Infinity;
        for (let j = 0; j < L; j++) {
          const ub = list[j].urgencyBonus || 0;
          if (ub > bestUrgency) bestUrgency = ub;
          const lg = brain.mainHead.scoreOne(list[j].features).logit - (list[j].oscPenalty || 0) + ub;
          logits[j] = lg;
          if (lg > bestInLogit) {
            secondInLogit = bestInLogit;
            secondInIdx = bestInIdx;
            bestInLogit = lg;
            bestInIdx = j;
          } else if (lg > secondInLogit) {
            secondInLogit = lg;
            secondInIdx = j;
          }
        }
        innerData[i] = { list, logits, bestInIdx, bestInLogit, secondInIdx };
        const tot = mLogit + bestInLogit + (bestUrgency > 0 ? bestUrgency * 0.45 : 0);
        pTotalLogits[i] = tot;
        if (tot > bestPTotal) {
          bestPTotal = tot;
          bestPillarIdx = i;
        }
        const sc = tot * invMacroT;
        if (sc > maxPScaled) maxPScaled = sc;
      }

      let sumP = 0;
      const pProbs = new Float64Array(P);
      for (let i = 0; i < P; i++) {
        const e = Math.exp(pTotalLogits[i] * invMacroT - maxPScaled);
        pProbs[i] = e;
        sumP += e;
      }
      for (let i = 0; i < P; i++) pProbs[i] /= sumP;

      const inn = innerData[bestPillarIdx];
      let sumIn = 0;
      const innerProbs = new Float64Array(inn.list.length);
      for (let j = 0; j < inn.list.length; j++) {
        const e = Math.exp((inn.logits[j] - inn.bestInLogit) * invInnerT);
        innerProbs[j] = e;
        sumIn += e;
      }
      for (let j = 0; j < inn.list.length; j++) innerProbs[j] /= sumIn;

      // 次選方案：先比支柱內次佳與次佳支柱的王牌
      let secondCand = null;
      let secondProb = 0;
      if (inn.secondInIdx >= 0) {
        secondCand = inn.list[inn.secondInIdx];
        secondProb = pProbs[bestPillarIdx] * innerProbs[inn.secondInIdx];
      }
      for (let i = 0; i < P; i++) {
        if (i === bestPillarIdx) continue;
        const alt = innerData[i];
        if (pProbs[i] > secondProb) {
          secondCand = alt.list[alt.bestInIdx];
          secondProb = pProbs[i];
        }
      }

      return {
        bestPillar: pillarCands[bestPillarIdx],
        bestPillarProb: pProbs[bestPillarIdx],
        best: inn.list[inn.bestInIdx],
        bestProb: pProbs[bestPillarIdx] * innerProbs[inn.bestInIdx],
        second: secondCand,
        secondProb,
      };
    }

    /**
     * 供零作弊代理陷阱驗證腳本直接呼叫之候選行動枚舉介面（涵蓋全部五代核心）
     */
    enumerateCandidates(eng, pub, side, _doc, coreOverride = null) {
      const core = coreOverride ? normalizeCoreId(coreOverride) : this.coreBySide[side];
      if (core === "foresight") return this.enumerateForesightCandidates(eng, pub, side, eng.rng).candidates;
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
          const oppU = side === "red" ? kmtU : redU;
          const pubSide = eng.getPublicSnapshot(side);
          const vInfo = parseVictoryInfo(pubSide.victory, side);
          const isMyVip = isSupremeCommanderUnit(unit) || vInfo.oppEliminateUnitIds.has(unit.id);
          const isOppVip = Boolean(oppU && (isSupremeCommanderUnit(oppU) || vInfo.myEliminateUnitIds.has(oppU.id)));
          const oppTargets = eng.getScenarioTargetHexes(side === "red" ? "kmt" : "red");
          const onOppGoal = Boolean(b.hexId && oppTargets.includes(b.hexId));
          const vipInDanger = isMyVip && (unit.cubes <= 3 || (oppU && unit.cubes <= oppU.cubes - 3));
          const mustHoldHere = (onOppGoal || isOppVip) && !vipInDanger;

          const cands = [
            {
              attempt: false,
              spendEv: false,
              logitBias: vipInDanger ? -6.5 : mustHoldHere ? 5.0 : 0,
              features: makeBatFeat(side, 6, 0, false, false, false),
            },
            {
              attempt: true,
              spendEv: false,
              logitBias: vipInDanger ? 6.0 : mustHoldHere ? -5.0 : 0,
              features: makeBatFeat(side, 7, 0, false, true, false),
            },
          ];
          if (unit.evasive > 0) {
            cands.push({
              attempt: true,
              spendEv: true,
              logitBias: vipInDanger ? 8.0 : mustHoldHere ? -5.0 : 0,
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
      const isDeep = core === "tom2" || core === "psych" || core === "foresight";
      const isPsych = core === "psych" || core === "foresight";
      const isForesight = core === "foresight";
      const pred = isDeep
        ? this.predictRecursiveFromPublic(eng, pub, side)
        : isToM
          ? this.predictOpponentFromPublic(eng, pub, side)
          : null;
      const brain = this.getActiveBrain(side);
      const temp = this.getTemp(side);

      const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
      const threat = this.assessVictoryThreats(eng, pub, side);
      const vInfo = threat.vInfo;
      const evUnit = living.find((u) => u.evasive > 0) || null;
      const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
      const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
      const oppSide = side === "red" ? "kmt" : "red";
      const oppTargets = eng.getScenarioTargetHexes(oppSide);
      const myTargets = eng.getScenarioTargetHexes(side);
      const oppNearGoal =
        threat.urgencyLevel >= 2 ||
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
      if (baitSprung) this.activeBaitUnitId[side] = null;

      let myImmediateCombo = 0;
      let dangerIfYield = 0;
      let raceBehind = 0;
      if (isForesight && brain.valueHead) {
        const abs0 = this.buildPublicAbstractState(eng, pub, side);
        const f0 = this.extractValueFeatures(eng, abs0);
        myImmediateCombo = f0.race.myMinTurns <= 0.5 || f0.phi[10] > 0.5 || f0.phi[8] > 0.5 ? 1 : 0;
        const { abs2: oppFreeAbs } = this.simulateBestOpponentReply(eng, abs0, pred);
        const vNow = brain.valueHead.evaluate(f0.phi).val;
        const vOppFree = brain.valueHead.evaluate(this.extractValueFeatures(eng, oppFreeAbs).phi).val;
        dangerIfYield = clamp(vNow - vOppFree + f0.phi[7] * 0.5 + f0.phi[9] * 0.6, 0, 1);
        raceBehind = clamp(-f0.phi[4], 0, 1);
      }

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
            if (isForesight) {
              x[24] = myImmediateCombo;
              x[25] = dangerIfYield;
              x[26] = raceBehind;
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
          {
            spendEv: false,
            logitBias: threat.urgencyLevel >= 3 ? -3.2 : 0,
            features: mkV(false),
            exec: () => eng.resolveVforI({ spendEvasive: false }),
          },
        ];
        if (evUnit) {
          cands.push({
            spendEv: true,
            logitBias: threat.urgencyLevel >= 3 ? 4.8 : threat.urgencyLevel === 2 ? 1.8 : 0,
            features: mkV(true),
            exec: () => eng.resolveVforI({ spendEvasive: true }),
          });
        }
        const picked = brain.initHead.select(cands, eng.rng, temp);
        const spendEv = picked.candidate.spendEv;
        const alertNote = threat.urgencyLevel >= 3 && threat.summaryText ? `🚨 阻勝警覺：${threat.summaryText}。` : "";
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
            alertNote +
            (isToM && pred
              ? `${isDeep ? "二階遞迴" : "心智"}預判對手下拍傾向【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】，由白箱權重權衡是否耗迴避搶先手。`
              : "依千二局白箱奪爭權權重評估當前主動權價值。"),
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
          if (isForesight) {
            x[24] = myImmediateCombo;
            x[25] = dangerIfYield;
            x[26] = raceBehind;
          }
        } else {
          x[1] = 1;
          x[13] = leadN;
          if (isToM && pred) x[18] = clamp(1 - pred.oppGoalThreat - pred.oppCombatThreat, 0, 1);
          if (isDeep) x[21] = oppChasingPureBlank;
        }
        return x;
      };

      const siPassBias = threat.urgencyLevel >= 3 ? -7.0 : threat.urgencyLevel === 2 ? -0.8 : 0;
      const siRollBias = threat.urgencyLevel >= 3 ? 5.2 : threat.urgencyLevel === 2 ? 0.7 : 0;
      const siBoostBias = threat.urgencyLevel >= 3 ? 6.8 : threat.urgencyLevel === 2 ? 1.0 : 0;

      const cands = [
        {
          mode: "pass",
          logitBias: siPassBias,
          features: mkS(false, false, false),
          exec: () => {
            const evTgt = living.length > 0 ? living[Math.floor(eng.rng() * living.length)].id : null;
            eng.resolveSI(false, evTgt);
          },
        },
        {
          mode: "roll",
          logitBias: siRollBias,
          features: mkS(true, false, false),
          exec: () => eng.resolveSI(true, null, { spendEvasive: false }),
        },
      ];
      if (evUnit) {
        cands.push({
          mode: "roll_ev",
          logitBias: siBoostBias,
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
          logitBias: siBoostBias + 0.8,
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

      const siAlertNote = threat.urgencyLevel >= 3 && threat.summaryText ? `🚨 阻勝警覺：${threat.summaryText}，絕不輕易讓權！` : "";
      st.lastCommentary = {
        side,
        doctrine: this.getCoreLabel(side),
        core: CORE_META[this.coreBySide[side]].name,
        tacticTag: m === "lin" || m === "die6" ? "將領特技奪權" : m === "pass" ? "讓權領迴避" : "白箱搶權",
        actionName: m === "pass" ? "放棄奪權換迴避" : "奪取主動權",
        choiceText,
        purposeText:
          siAlertNote +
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
        this.turnGuard.recalledBlankThisStreak = false;
      }

      const pub = eng.getPublicSnapshot(side);
      const core = this.coreBySide[side];
      const isToM = core !== "base";
      const isDeep = core === "tom2" || core === "psych" || core === "foresight";
      const brain = this.getActiveBrain(side);
      const temp = this.getTemp(side);

      let chosen = null;
      let probPct = 100;
      let isCreativeDeviate = false;
      let pred = null;
      let chosenPillar = null;
      let v0 = null;
      let abs0 = null;

      if (core === "foresight") {
        const resEnum = this.enumerateForesightCandidates(eng, pub, side, eng.rng);
        pred = resEnum.prediction;
        v0 = resEnum.v0;
        abs0 = resEnum.abs0;
        const pillarCands = resEnum.pillarCands || [];
        if (pillarCands.length > 0) {
          // 若存在立即可一擊決勝之合法行動，直接鎖定絕殺！
          let instantWinPair = null;
          for (const pc of pillarCands) {
            const winC = pc.candidates.find((c) => c && c.isInstantWin);
            if (winC) {
              instantWinPair = { pc, c: winC };
              break;
            }
          }
          if (instantWinPair) {
            chosenPillar = instantWinPair.pc;
            chosen = instantWinPair.c;
            probPct = 100;
            isCreativeDeviate = false;
          } else {
            let maxCandUrg = 0;
            for (const pc of pillarCands) {
              for (const c of pc.candidates) {
                if ((c.urgencyBonus || 0) > maxCandUrg) maxCandUrg = c.urgencyBonus || 0;
              }
            }
            const effTemp = maxCandUrg >= 9.0 ? 0.22 : Math.max(0.2, temp);
            const invMacroT = 1.0 / effTemp;
            const invInnerT = 1.0 / Math.max(0.16, effTemp * 0.65);

            const P = pillarCands.length;
            const pTotalLogits = new Float64Array(P);
            const innerEval = new Array(P);
            let bestPillarIdx = 0;
            let bestPTot = -Infinity;
            let maxPScaled = -Infinity;

            for (let i = 0; i < P; i++) {
              const pc = pillarCands[i];
              const mLogit = brain.macroHead ? brain.macroHead.scoreOne(pc.features).logit : 0;
              const list = pc.candidates;
              const L = list.length;
              const logits = new Float64Array(L);
              let bestInIdx = 0;
              let bestInLogit = -Infinity;
              let bestUrgency = -Infinity;
              for (let j = 0; j < L; j++) {
                const ub = list[j].urgencyBonus || 0;
                if (ub > bestUrgency) bestUrgency = ub;
                const lg = brain.mainHead.scoreOne(list[j].features).logit - (list[j].oscPenalty || 0) + ub;
                logits[j] = lg;
                if (lg > bestInLogit) {
                  bestInLogit = lg;
                  bestInIdx = j;
                }
              }
              innerEval[i] = { list, logits, bestInIdx, bestInLogit };
              const tot = mLogit + bestInLogit + (bestUrgency > 0 ? bestUrgency * 0.45 : 0);
              pTotalLogits[i] = tot;
              if (tot > bestPTot) {
                bestPTot = tot;
                bestPillarIdx = i;
              }
              const sc = tot * invMacroT;
              if (sc > maxPScaled) maxPScaled = sc;
            }

            const pProbs = new Float64Array(P);
            let sumP = 0;
            for (let i = 0; i < P; i++) {
              const e = Math.exp(pTotalLogits[i] * invMacroT - maxPScaled);
              pProbs[i] = e;
              sumP += e;
            }
            for (let i = 0; i < P; i++) pProbs[i] /= sumP;

            let r1 = eng.rng();
            let chosenPillarIdx = P - 1;
            for (let i = 0; i < P; i++) {
              r1 -= pProbs[i];
              if (r1 <= 0) {
                chosenPillarIdx = i;
                break;
              }
            }
            chosenPillar = pillarCands[chosenPillarIdx];
            const inn = innerEval[chosenPillarIdx];
            const L = inn.list.length;
            const innerProbs = new Float64Array(L);
            let sumIn = 0;
            for (let j = 0; j < L; j++) {
              const e = Math.exp((inn.logits[j] - inn.bestInLogit) * invInnerT);
              innerProbs[j] = e;
              sumIn += e;
            }
            for (let j = 0; j < L; j++) innerProbs[j] /= sumIn;

            let r2 = eng.rng();
            let chosenInnerIdx = L - 1;
            for (let j = 0; j < L; j++) {
              r2 -= innerProbs[j];
              if (r2 <= 0) {
                chosenInnerIdx = j;
                break;
              }
            }
            chosen = inn.list[chosenInnerIdx];
            probPct = Math.max(1, Math.round(pProbs[chosenPillarIdx] * innerProbs[chosenInnerIdx] * 100));
            isCreativeDeviate =
              (chosenPillarIdx !== bestPillarIdx &&
                pProbs[bestPillarIdx] >= 0.2 &&
                pProbs[chosenPillarIdx] < pProbs[bestPillarIdx] * 0.45) ||
              (chosenInnerIdx !== inn.bestInIdx &&
                innerProbs[inn.bestInIdx] >= 0.2 &&
                innerProbs[chosenInnerIdx] < innerProbs[inn.bestInIdx] * 0.45);
          }
        }
      } else {
        let candidates;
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
        if (candidates && candidates.length > 0) {
          const picked = brain.mainHead.select(candidates, eng.rng, temp);
          chosen = picked.candidate;
          probPct = Math.round(picked.prob * 100);
          isCreativeDeviate = picked.isCreativeDeviate;
        }
      }

      if (!chosen) {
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

      const baseTag = chosen.tacticTag || "";
      const tag = isCreativeDeviate ? (baseTag ? `奇謀變招・${baseTag}` : "跳脫思維變招") : baseTag;
      if (tag) this.recordTactic(tag);

      // 同步維護純公開節奏、足跡記憶與連招記憶
      if (chosen.kind === "move") {
        this.recordMoveFootprints(side, pub, chosen, st.actionCount || 0);
        this.nonMoveStreak[side] = 0;
        this.reconStreak[side] = 0;
        if (this.justHidHex[side]) this.justHidHex[side] = null;
      } else {
        this.nonMoveStreak[side] = Math.min(8, this.nonMoveStreak[side] + 1);
        if (chosen.kind === "recon" || chosen.kind === "air_recon" || chosen.kind === "infiltrate") {
          this.reconStreak[side] = Math.min(6, this.reconStreak[side] + 1);
        } else {
          this.reconStreak[side] = 0;
        }
        if (chosen.kind === "hide") {
          const hu =
            (abs0 && chosen.unitId ? abs0.myUnits.find((u) => u.id === chosen.unitId) : null) ||
            pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && String(chosen.label || "").includes(u.name));
          if (hu) this.justHidHex[side] = hu.hex;
        }
      }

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

      let pillarLead = "";
      let planTail = "";
      if (core === "foresight" && chosenPillar) {
        const winPct = Math.round(((v0 ?? 0) + 1) * 50);
        pillarLead = `支柱【${chosenPillar.pillarName}・局面勝率評估 ${winPct}%】｜`;
        if (chosen.foresight && chosen.foresight.planText) {
          planTail = `｜${chosen.foresight.planText}`;
        }
      }

      const urgencyLead =
        chosen.urgencyReason && (chosen.urgencyBonus || 0) >= 3.0 ? `🚨 阻勝警覺：${chosen.urgencyReason}｜` : "";

      st.lastCommentary = {
        side,
        doctrine: this.getCoreLabel(side),
        core: CORE_META[core].name,
        tacticTag: tag,
        actionName: chosen.actionName || chosen.label,
        choiceText: `${chosen.choiceText || chosen.label}（白箱選中機率 ${probPct}%${isCreativeDeviate ? "・跳脫慣性變招" : ""}）`,
        purposeText: `${urgencyLead}${pillarLead}${reasonStr ? `白箱主因：${reasonStr}` : "白箱隱層綜合戰局判斷"}${planTail}${tomStr}`,
      };

      if (chosen.keepsInit) {
        this.turnGuard.keepStreak++;
        if (chosen.onExecTag) this.turnGuard.toggledUnitIds.add(chosen.onExecTag);
        if (chosen.isScoutReloc) this.turnGuard.scoutRelocatedThisStreak = true;
        if (chosen.kind === "recall_blank") this.turnGuard.recalledBlankThisStreak = true;
      } else {
        this.turnGuard.keepStreak = 0;
        this.turnGuard.toggledUnitIds.clear();
        this.turnGuard.scoutRelocatedThisStreak = false;
        this.turnGuard.recalledBlankThisStreak = false;
      }

      const res = chosen.exec();
      if (!res || !res.ok) {
        eng.handoverInitiative("戰術轉向，移交主動權");
      }
      return { ok: true, action: chosen.kind, tacticTag: tag, res };
    }

    // ==================== 五代參謀團即時獻策引擎（嚴格零作弊・不更動對局狀態與隨機數） ====================

    getAdvisorCatalog() {
      return [
        { id: "base", shortName: "一代直覺", fullName: "一代直覺參謀", badge: "56維基本功", color: "#b6956c" },
        { id: "tom", shortName: "二代讀心", fullName: "二代讀心參謀", badge: "64維換邊讀心", color: "#5fa0e6" },
        { id: "tom2", shortName: "三代陽謀", fullName: "三代陽謀參謀", badge: "70維二階反推", color: "#e87868" },
        { id: "psych", shortName: "四代心理", fullName: "四代心理參謀", badge: "76維以真亂假", color: "#62cf8b" },
        { id: "foresight", shortName: "五代遠見", fullName: "五代遠見參謀", badge: "90維分層前瞻", color: "#f0b849" },
      ];
    }

    scoreBestDeterministic(head, candidates, temp = 0.65) {
      const K = candidates.length;
      if (K === 0) return null;
      const winIdx = candidates.findIndex((c) => c && c.isInstantWin);
      if (winIdx >= 0) {
        return {
          bestIdx: winIdx,
          best: candidates[winIdx],
          bestProb: 1.0,
          second: K > 1 ? candidates[winIdx === 0 ? 1 : 0] : null,
          secondProb: 0,
        };
      }
      const logits = new Float64Array(K);
      const invT = 1.0 / Math.max(0.15, temp);
      let bestIdx = 0;
      let bestLogit = -Infinity;
      let secondIdx = -1;
      let secondLogit = -Infinity;
      let maxScaled = -Infinity;
      for (let k = 0; k < K; k++) {
        const sc = head.scoreOne(candidates[k].features).logit + (candidates[k].logitBias || 0);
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
     * 供人類玩家隨時呼叫五代參謀團即時獻策（支援主行動、奪權／爭權、空白歸隊、山地野戰）
     * 嚴格只讀取 eng.getPublicSnapshot(side)，絕不窺視敵方問號底牌，亦不消耗 eng.rng！
     */
    consultAdvisors(eng, side, enabledCoreIds = ["base", "tom", "tom2", "psych", "foresight"]) {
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
          const threat = this.assessVictoryThreats(eng, pub, side);
          const vInfo = threat.vInfo;
          const evUnit = living.find((u) => u.evasive > 0) || null;
          const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
          const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
          const oppSide = side === "red" ? "kmt" : "red";
          const oppTargets = eng.getScenarioTargetHexes(oppSide);
          const myTargets = eng.getScenarioTargetHexes(side);
          const oppNearGoal =
            threat.urgencyLevel >= 2 ||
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
            activeIds.includes("tom2") || activeIds.includes("psych") || activeIds.includes("foresight")
              ? this.predictRecursiveFromPublic(eng, pub, side)
              : null;

          const opinions = activeIds.map((cid) => {
            const meta = catalog.find((c) => c.id === cid);
            const brain = this.brains[cid][side];
            const isToM = cid !== "base";
            const isDeep = cid === "tom2" || cid === "psych" || cid === "foresight";
            const isPsych = cid === "psych" || cid === "foresight";
            const isForesight = cid === "foresight";
            const pred = isDeep ? predDeep : isToM ? pred1 : null;
            const dim = brain.initHead.D;

            let myImmediateCombo = 0;
            let dangerIfYield = 0;
            let raceBehind = 0;
            let foresightInitText = "";
            if (isForesight && brain.valueHead) {
              const abs0 = this.buildPublicAbstractState(eng, pub, side);
              const f0 = this.extractValueFeatures(eng, abs0);
              myImmediateCombo = f0.race.myMinTurns <= 0.5 || f0.phi[10] > 0.5 || f0.phi[8] > 0.5 ? 1 : 0;
              const { abs2: oppFreeAbs } = this.simulateBestOpponentReply(eng, abs0, pred);
              const vNow = brain.valueHead.evaluate(f0.phi).val;
              const vOppFree = brain.valueHead.evaluate(this.extractValueFeatures(eng, oppFreeAbs).phi).val;
              dangerIfYield = clamp(vNow - vOppFree + f0.phi[7] * 0.5 + f0.phi[9] * 0.6, 0, 1);
              raceBehind = clamp(-f0.phi[4], 0, 1);
              foresightInitText = `遠見局面勝率評估 ${Math.round((vNow + 1) * 50)}%${dangerIfYield > 0.35 ? "・讓權二步風險偏高" : ""}`;
            }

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
                  if (isForesight) {
                    x[24] = myImmediateCombo;
                    x[25] = dangerIfYield;
                    x[26] = raceBehind;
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
                logitBias: threat.urgencyLevel >= 3 ? -3.2 : 0,
                features: mkV(false),
                exec: () => eng.resolveVforI({ spendEvasive: false }),
              });
              if (evUnit) {
                cands.push({
                  groupLabel: "耗迴避爭權",
                  choiceText: `消耗【${evUnit.name}】迴避標記（${inFog ? "山霧翻倍 ＋2" : "＋1"}），全力搶下主動權！`,
                  logitBias: threat.urgencyLevel >= 3 ? 4.8 : threat.urgencyLevel === 2 ? 1.8 : 0,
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
                  if (isForesight) {
                    x[24] = myImmediateCombo;
                    x[25] = dangerIfYield;
                    x[26] = raceBehind;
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
              const advPassBias = threat.urgencyLevel >= 3 ? -7.0 : threat.urgencyLevel === 2 ? -0.8 : 0;
              const advRollBias = threat.urgencyLevel >= 3 ? 5.2 : threat.urgencyLevel === 2 ? 0.7 : 0;
              const advBoostBias = threat.urgencyLevel >= 3 ? 6.8 : threat.urgencyLevel === 2 ? 1.0 : 0;
              cands.push({
                groupLabel: "放棄奪權領迴避",
                choiceText: `建議放棄奪權，改領 1 枚迴避標記交給【${fogUnit ? fogUnit.name : "主力"}】${
                  fogUnit && HEXES[fogUnit.hex] && HEXES[fogUnit.hex].fog ? "（停在山霧格，日後翻倍 ＋2！）" : "蓄勢。"
                }`,
                logitBias: advPassBias,
                features: mkS(false, false, false),
                exec: () => eng.resolveSI(false, fogUnit ? fogUnit.id : null),
              });
              cands.push({
                groupLabel: "擲骰發動奪權",
                choiceText: `建議不耗迴避、直接擲兩骰發動【奪取主動權】（失敗計數 ＋${pub.failureCount}，達 9 即搶權）！`,
                logitBias: advRollBias,
                features: mkS(true, false, false),
                exec: () => eng.resolveSI(true, null, { spendEvasive: false }),
              });
              if (evUnit) {
                cands.push({
                  groupLabel: "耗迴避全力奪權",
                  choiceText: `建議消耗【${evUnit.name}】迴避（${inFog ? "山霧翻倍 ＋2" : "＋1"}）全力發動奪權！`,
                  logitBias: advBoostBias,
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
                  logitBias: advBoostBias + 0.8,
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
            if (threat.urgencyLevel >= 3 && threat.summaryText) {
              reasons.unshift(`🚨 阻勝警覺：${threat.summaryText}`);
            }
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
              foresightText: foresightInitText,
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
          const oppU = side === "red" ? kmtU : redU;
          const vInfo = parseVictoryInfo(pub.victory, side);
          const isMyVip = Boolean(myUnit && (isSupremeCommanderUnit(myUnit) || vInfo.oppEliminateUnitIds.has(myUnit.id)));
          const isOppVip = Boolean(oppU && (isSupremeCommanderUnit(oppU) || vInfo.myEliminateUnitIds.has(oppU.id)));
          const oppTargets = eng.getScenarioTargetHexes(side === "red" ? "kmt" : "red");
          const onOppGoal = Boolean(b.hexId && oppTargets.includes(b.hexId));
          const vipInDanger = Boolean(myUnit && isMyVip && (myUnit.cubes <= 3 || (oppU && myUnit.cubes <= oppU.cubes - 3)));
          const mustHoldHere = (onOppGoal || isOppVip) && !vipInDanger;

          cands = [
            {
              battleAct: "brk_cont",
              groupLabel: "繼續交戰不撤退",
              choiceText: mustHoldHere
                ? "此格攸關阻止對手完成勝利條件或斬首敵核，建議死守繼續交戰！"
                : "建議留在戰場繼續下一輪交戰，擴大戰果或拚斬將！",
              logitBias: vipInDanger ? -6.5 : mustHoldHere ? 5.0 : 0,
              features: makeBatFeat(side, 6, 0, false, false, false),
            },
          ];
          if (!myUnit || !myUnit.isGarrison) {
            cands.push({
              battleAct: "brk_roll",
              groupLabel: "擲骰嘗試全員脫離",
              choiceText: vipInDanger
                ? "關鍵統帥或核心縱隊血線危急（陣亡即敗），建議立即擲骰嘗試脫離！"
                : "建議擲骰嘗試全員脫離戰場，保存主力有生力量。",
              logitBias: vipInDanger ? 6.0 : mustHoldHere ? -5.0 : 0,
              features: makeBatFeat(side, 7, 0, false, true, false),
            });
          }
          if (myUnit && !myUnit.isGarrison && myUnit.evasive > 0) {
            cands.push({
              battleAct: "brk_evade",
              groupLabel: "消耗迴避安全撤離",
              choiceText: vipInDanger
                ? "關鍵統帥或核心縱隊血線危急，建議果斷消耗迴避安全脫離保命！"
                : "建議直接消耗 1 枚迴避標記安全脫離戰場，避免名將遭重創！",
              logitBias: vipInDanger ? 8.0 : mustHoldHere ? -5.0 : 0,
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

      // 嚴格複用共用基礎候選與預判，讓五位參謀在數毫秒內同步給出獻策！
      const baseCands56 = this.enumerateBaseMainCandidates(eng, pub, side, localRng);
      const needTom1 = activeIds.includes("tom");
      const needDeep = activeIds.includes("tom2") || activeIds.includes("psych") || activeIds.includes("foresight");
      const pred1 = needTom1 ? this.predictOpponentFromPublic(eng, pub, side) : null;
      const predDeep = needDeep ? this.predictRecursiveFromPublic(eng, pub, side) : null;

      const opinions = activeIds.map((cid) => {
        const meta = catalog.find((c) => c.id === cid);
        const brain = this.brains[cid][side];
        let best = null;
        let bestProb = 0;
        let secondCand = null;
        let secondProb = 0;
        let pred = null;
        let foresightText = "";
        let absForAdopt = null;

        if (cid === "foresight") {
          const rf = this.enumerateForesightCandidates(eng, pub, side, localRng);
          pred = rf.prediction || predDeep;
          absForAdopt = rf.abs0;
          const hPick = this.scoreBestForesightDeterministic(brain, rf.pillarCands || [], 0.65);
          if (hPick) {
            best = hPick.best;
            bestProb = hPick.bestProb;
            secondCand = hPick.second;
            secondProb = hPick.secondProb;
            const winPct = Math.round(((rf.v0 ?? 0) + 1) * 50);
            const planStr = best.foresight && best.foresight.planText ? best.foresight.planText : "二至三步公開前瞻評估";
            foresightText = `支柱【${hPick.bestPillar.pillarName}・勝率評估 ${winPct}%】${planStr}`;
          }
        } else {
          let cands;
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
          if (picked) {
            best = picked.best;
            bestProb = picked.bestProb;
            secondCand = picked.second;
            secondProb = picked.secondProb;
          }
        }

        const reasons = brain.mainHead
          .explainFeatures(best.features, 2, 44, 56)
          .map((r) => `${r.name}（${r.contrib >= 0 ? "＋" : "－"}${Math.abs(r.contrib).toFixed(2)}）`);
        if (best.urgencyReason && (best.urgencyBonus || 0) >= 3.0) {
          reasons.unshift(`🚨 阻勝警覺：${best.urgencyReason}`);
        }

        let predTxt = "";
        if (cid !== "base" && pred) {
          const isDeep = cid === "tom2" || cid === "psych" || cid === "foresight";
          const hotHex = pred.topHotspotHexes && pred.topHotspotHexes[0];
          const hotStr = hotHex ? `，熱點 ${helpers.hexLabel(hotHex)}` : "";
          const recStr =
            isDeep && pred.oppExpectedMyTopMacroName ? `（敵猜我將【${pred.oppExpectedMyTopMacroName}】）` : "";
          predTxt = `${isDeep ? "二階讀心" : "讀心"}預判敵下拍：【${pred.topMacroName}（${Math.round(pred.topMacroProb * 100)}%）】${hotStr}${recStr}`;
        }

        const macroIdx = mapV2ActionToMacro(best.kind, best.moveTag || "");
        const targetHex = this.extractTargetHexFromCandidate(best);
        const adoptExec = () => {
          if (best.kind === "move") {
            this.nonMoveStreak[side] = 0;
            this.reconStreak[side] = 0;
            if (this.justHidHex[side]) this.justHidHex[side] = null;
          } else {
            this.nonMoveStreak[side] = Math.min(8, this.nonMoveStreak[side] + 1);
            if (best.kind === "recon" || best.kind === "air_recon" || best.kind === "infiltrate") {
              this.reconStreak[side] = Math.min(6, this.reconStreak[side] + 1);
            } else {
              this.reconStreak[side] = 0;
            }
            if (best.kind === "hide") {
              const hu =
                (absForAdopt && best.unitId ? absForAdopt.myUnits.find((u) => u.id === best.unitId) : null) ||
                pub.friendlyUnits.find((u) => !u.eliminated && !u.completed && String(best.label || "").includes(u.name));
              if (hu) this.justHidHex[side] = hu.hex;
            }
          }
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
            if (best.kind === "recall_blank") this.turnGuard.recalledBlankThisStreak = true;
          } else {
            this.turnGuard.keepStreak = 0;
            this.turnGuard.toggledUnitIds.clear();
            this.turnGuard.scoutRelocatedThisStreak = false;
            this.turnGuard.recalledBlankThisStreak = false;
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
          runnerUpText: secondCand ? `${secondCand.actionName || secondCand.label}（${Math.round(secondProb * 100)}%）` : "",
          confidencePct: Math.max(1, Math.round(bestProb * 100)),
          reasons,
          predictionText: predTxt,
          foresightText,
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
