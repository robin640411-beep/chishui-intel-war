// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》零人工評分雙層白箱神經網路雙腦自主學習核心 (whitebox_neural_agent.mjs)
 *
 * 設計鐵律：
 *  1. 零人工定義數值：所有決策頭之直連主幹權重 wLin 與輸出權重 v 全由 0.0 起步，
 *     第 1 局第 1 步所有合法候選行動之初始偏好值皆嚴格為 0.000000（完全無偏均勻探索）。
 *  2. 嚴格零作弊：全部狀態與特徵僅讀取 eng.getPublicSnapshot(side) 與公開圖板資訊，
 *     絕不觸碰任何敵方未翻開問號之 isReal / realUnitId 或未暴露敵軍之 hex。
 *  3. 完整四決策白箱頭：
 *     - mainHead   ：主戰略行動決策（9 大行動、10 項整編、22 位將領特技、三步驟行軍）
 *     - initHead   ：主動權奪權／爭權抉擇（拚奪權、拿迴避、耗迴避、用奪權特技）
 *     - blankHead  ：掃雷空白自由歸隊指定（將撤除空白歸入哪一支同色存活縱隊儲備）
 *     - battleHead ：三區山地野戰微決策（近戰穿插、前進／後退／掩護、脫離／耗迴避）
 *  4. 雙層可解釋白箱架構：
 *     z(s, a) = wLin · x(s, a) + sum_h v_h * tanh(U_h · x(s, a) + b_h)
 *     - 第一層 wLin 直接對應具名物理事實（可直接排序印出紅藍雙腦學到的正負核心鐵律）
 *     - 第二層隱藏概念神經元學會非線性條件組合戰術，且可逐顆拆解翻譯成人類可讀條文
 *  5. 逐局即時強化學習修正 ＋ 跨劇本連續傳承權重（純終局勝負與分差回饋，零人工中途引導）。
 */

export const MAIN_FEATURE_NAMES = [
  // 0..22: 23 種客觀合法行動家族獨熱標示
  "行動：隱匿佈霧（蓋回問號補霧）",
  "行動：主動翻開真身（明牌留駐）",
  "行動：主動收回空白（示牌歸隊）",
  "行動：行軍—朝要點或會合點推進",
  "行動：行軍—朝突圍出口推進",
  "行動：行軍—朝敵軍逼近貼身",
  "行動：行軍—向友軍靠攏疊厚霧",
  "行動：行軍—抽兵分頭佯動或繞翼",
  "行動：行軍—朝國軍運作機場逼近",
  "行動：行軍—自由機動探索",
  "行動：表一實兵或情報偵查",
  "行動：表二空軍高空偵照",
  "行動：表三游擊或保安團滲透",
  "行動：佈設偵察兵",
  "行動：空軍空襲轟炸",
  "行動：黑游擊隊伏擊",
  "行動：圍殲交戰（含機場守軍攻堅）",
  "行動：亮牌宣告（要點、會合、任務、突圍）",
  "行動：整編—拆分輕騎（擴增問號與高速）",
  "行動：整編—合併調撥兵力",
  "行動：整編—工程（扎西、奪船、斷橋、搶修、浮橋、碉堡、擴紅、增援）",
  "行動：發動將領特技",
  "行動：主動讓出主動權",

  // 23..39: 17 項純客觀動作物理屬性（正規化至 [-1, 1]）
  "物理：行動結尾保留主動權（免骰連打）",
  "物理：行動結尾直接移交主動權",
  "物理：行動結尾觸發對手奪權",
  "物理：行動結尾觸發雙方爭權",
  "物理：本行動須主動暴露己方真身",
  "偵查物理：目標格敵問號稀疏度（孤影偏正、厚霧偏負）",
  "偵查物理：單格偵查總修正值（正規化）",
  "偵查物理：目標敵問號已掛情報標記",
  "偵查物理：若翻中敵真身將立即觸發全色清場",
  "防禦物理：本動可解除己方瀕臨全色清場危機",
  "行軍物理：所宣告編隊之移動力高低",
  "行軍物理：本動啟動該色問號比例（全批或拆堆）",
  "行軍物理：行軍後距離目標縮短幅度",
  "行軍物理：純以空白疑兵單飛（正）或攜帶真身同行（負）",
  "行軍物理：落腳進入山霧掩護（正）或踏入敵機場半徑（負）",
  "交戰物理：攻防雙方木塊兵力優勢差",
  "得分物理：本行動即時斬獲勝利分或完成重大整編",

  // 40..47: 8 項全域公開盤面情境特徵（供概念隱藏層學習非線性條件戰術）
  "局勢：己方目前勝利分領先差",
  "局勢：目前主動權失敗計數",
  "局勢：己方已暴露縱隊比例",
  "局勢：敵方已暴露縱隊比例",
  "局勢：己方本隊空白儲備待補比例",
  "局勢：本局已進行動數進度",
  "局勢：己方存活縱隊編制規模",
  "局勢：對手目前是否正瀕臨全色清場",
];

export const INIT_FEATURE_NAMES = [
  "抉擇：奪權發動擲骰搶權",
  "抉擇：奪權放棄改領迴避標記",
  "抉擇：搶權時額外消耗迴避標記加值",
  "抉擇：奪權時啟用將領特技（林彪／朱德／吳奇偉）",
  "抉擇：爭權時不耗迴避純擲對決",
  "情境交互：高失敗計數時發動奪權",
  "情境交互：阻截對手戰略突圍時發動奪權",
  "情境交互：己方真身與敵同格危機時奪權",
  "情境交互：己方瀕臨全色清場時奪權",
  "情境交互：敵方暴露真身可反殺時奪權",
  "情境交互：手握多枚迴避時耗迴避搶權",
  "情境交互：迴避隊位於山霧（加值翻倍）時耗迴避",
  "情境交互：對手剛分兵暴露時耗迴避爭權",
  "情境交互：領先分差時改領迴避求穩（負為落後拚搶）",
];

export const BLANK_FEATURE_NAMES = [
  "歸隊候選：該縱隊目前正處於明牌暴露狀態",
  "歸隊候選：該縱隊本隊儲備空缺比例",
  "歸隊候選：該縱隊距離最近敵方單位貼近度",
  "歸隊候選：該縱隊兵力木塊規模",
  "歸隊候選：該縱隊屬高速輕裝（移動力五以上）",
  "歸隊候選：該縱隊所屬顏色正瀕臨全色清場",
];

export const BATTLE_FEATURE_NAMES = [
  "野戰抉擇：開火同時發動紅軍近戰穿插手榴彈",
  "野戰抉擇：一般射擊不發動穿插",
  "野戰抉擇：機動向敵前進壓近一區",
  "野戰抉擇：機動原地穩守不變區",
  "野戰抉擇：機動原地開啟山地掩護",
  "野戰抉擇：機動向後撤退拉遠一區",
  "野戰抉擇：脫離階段不撤退繼續交戰",
  "野戰抉擇：脫離階段擲骰嘗試全員脫離",
  "野戰抉擇：脫離階段消耗迴避直接撤離",
  "野戰交互：兵力佔優時前進壓近（或劣勢時後撤）",
  "野戰交互：藍中央軍向遠區拉開（發揮遠距＋1）",
  "野戰交互：紅正規軍壓入近／貼近區（發揮穿插）",
  "野戰交互：黑游擊隊遇強敵嘗試脫離保命",
  "野戰交互：兵力劣勢時開啟山地掩護減傷",
  "野戰交互：兵力劣勢時嘗試脫離戰場",
  "野戰交互：背負致命重創罰值時改耗迴避脫離",
];

function clamp(v, lo = -1, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeSeededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 雙層白箱神經網路決策頭（WhiteBoxPolicyHead）
 * - wLin 全為 0.0、v 全為 0.0、b 全為 0.0 ➔ 初始輸出 z(s, a) 恆嚴格為 0.0（零人工偏見）！
 * - U 以極小對稱隨機探針（±0.025）破除全零鞍點，使第 1 局結束即啟動真實兩層反向傳播！
 */
export class WhiteBoxPolicyHead {
  constructor(name, featureNames, hiddenSize = 24, seed = 101) {
    this.name = name;
    this.featureNames = [...featureNames];
    this.D = featureNames.length;
    this.H = hiddenSize;

    // 1) Direct interpretable linear weights: STRICT ZERO initialization!
    this.wLin = new Float64Array(this.D);
    // 2) Hidden layer output weights v & bias b: STRICT ZERO initialization -> initial logits == 0.0!
    this.v = new Float64Array(this.H);
    this.b = new Float64Array(this.H);
    // 3) Hidden layer input projection U (H x D): tiny zero-mean symmetry-breaking probes
    this.U = new Float64Array(this.H * this.D);
    const rng = makeSeededRng(seed);
    for (let h = 0; h < this.H; h++) {
      let mean = 0;
      for (let d = 0; d < this.D; d++) {
        const val = (rng() * 2 - 1) * 0.035;
        this.U[h * this.D + d] = val;
        mean += val;
      }
      mean /= this.D;
      for (let d = 0; d < this.D; d++) this.U[h * this.D + d] -= mean;
    }

    // Momentum & RMS buffers for smooth, stable online per-game learning
    this.mW = new Float64Array(this.D);
    this.sW = new Float64Array(this.D);
    this.mV = new Float64Array(this.H);
    this.sV = new Float64Array(this.H);
    this.mB = new Float64Array(this.H);
    this.sB = new Float64Array(this.H);
    this.mU = new Float64Array(this.H * this.D);
    this.sU = new Float64Array(this.H * this.D);

    this.stepUpdates = 0;
    this.baseline = 0.0;
    this.trajectory = [];
  }

  resetEpisode() {
    this.trajectory = [];
  }

  resetBaselineForNewScenario() {
    this.baseline = 0.0;
  }

  scoreOne(x) {
    const D = this.D;
    const H = this.H;
    let zLin = 0.0;
    for (let d = 0; d < D; d++) {
      const xd = x[d];
      if (xd !== 0) zLin += this.wLin[d] * xd;
    }
    const hAct = new Float64Array(H);
    let zHid = 0.0;
    for (let h = 0; h < H; h++) {
      const off = h * D;
      let sum = this.b[h];
      for (let d = 0; d < D; d++) {
        const xd = x[d];
        if (xd !== 0) sum += this.U[off + d] * xd;
      }
      const act = Math.tanh(sum);
      hAct[h] = act;
      zHid += this.v[h] * act;
    }
    return { logit: zLin + zHid, zLin, zHid, hAct };
  }

  select(candidates, rng, temp = 1.0, record = true) {
    const K = candidates.length;
    if (K === 0) return null;
    if (K === 1) {
      // Single forced option: no decision gradient needed
      return { index: 0, candidate: candidates[0], probs: [1.0], logit: 0 };
    }

    const logits = new Float64Array(K);
    const hActs = new Array(K);
    const xs = new Array(K);
    let maxScaled = -Infinity;
    const invT = 1.0 / Math.max(0.15, temp);

    for (let k = 0; k < K; k++) {
      const x = candidates[k].features;
      xs[k] = x;
      const out = this.scoreOne(x);
      logits[k] = out.logit;
      hActs[k] = out.hAct;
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

    // Sample from policy distribution
    let r = rng();
    let chosenIdx = K - 1;
    for (let k = 0; k < K; k++) {
      r -= probs[k];
      if (r <= 0) {
        chosenIdx = k;
        break;
      }
    }

    if (record) {
      this.trajectory.push({ xs, hActs, probs, chosenIdx, temp: Math.max(0.15, temp) });
    }
    return { index: chosenIdx, candidate: candidates[chosenIdx], probs, logit: logits[chosenIdx] };
  }

  /**
   * 單局結束立即反向傳播更新本白箱決策頭權重！
   */
  updateFromEpisode(terminalReward, opts = {}) {
    const T = this.trajectory.length;
    if (T === 0) return { steps: 0, advantageMean: 0 };

    const lr = opts.lr ?? 0.018;
    const gamma = opts.gamma ?? 0.965;
    const entBeta = opts.entBeta ?? 0.012;
    const l2 = opts.l2 ?? 0.00025;

    const D = this.D;
    const H = this.H;
    const gW = new Float64Array(D);
    const gV = new Float64Array(H);
    const gB = new Float64Array(H);
    const gU = new Float64Array(H * D);

    const baseAdv = clamp(terminalReward - this.baseline, -1.6, 1.6);
    this.baseline = 0.9 * this.baseline + 0.1 * terminalReward;

    let advSum = 0;
    const normScale = 1.0 / Math.sqrt(T);

    for (let t = 0; t < T; t++) {
      const tr = this.trajectory[t];
      const disc = Math.pow(gamma, T - 1 - t);
      const adv = baseAdv * disc;
      advSum += adv;

      const K = tr.xs.length;
      const invT = 1.0 / tr.temp;

      // Entropy H(pi) = -sum pi log pi
      let Hpi = 0.0;
      for (let k = 0; k < K; k++) {
        const pk = tr.probs[k];
        if (pk > 1e-12) Hpi -= pk * Math.log(pk);
      }

      for (let k = 0; k < K; k++) {
        const pk = tr.probs[k];
        const pg = ((k === tr.chosenIdx ? 1.0 : 0.0) - pk) * invT;
        const logPk = pk > 1e-12 ? Math.log(pk) : -27.6;
        const entGrad = -pk * (logPk + Hpi) * invT;
        const deltaZ = (adv * pg + entBeta * entGrad) * normScale;
        if (Math.abs(deltaZ) < 1e-12) continue;

        const x = tr.xs[k];
        const hAct = tr.hActs[k];

        // 1) Direct linear pathway gradient
        for (let d = 0; d < D; d++) {
          const xd = x[d];
          if (xd !== 0) gW[d] += deltaZ * xd;
        }
        // 2) Hidden concept pathway gradient
        for (let h = 0; h < H; h++) {
          const ah = hAct[h];
          gV[h] += deltaZ * ah;
          const dPre = deltaZ * this.v[h] * (1.0 - ah * ah);
          if (Math.abs(dPre) > 1e-12) {
            gB[h] += dPre;
            const off = h * D;
            for (let d = 0; d < D; d++) {
              const xd = x[d];
              if (xd !== 0) gU[off + d] += dPre * xd;
            }
          }
        }
      }
    }

    // Adam-style ascent step with gentle L2 decay & weight clamp
    this.stepUpdates++;
    const b1 = 0.85;
    const b2 = 0.98;
    const eps = 1e-6;
    const bc1 = 1.0 - Math.pow(b1, this.stepUpdates);
    const bc2 = 1.0 - Math.pow(b2, this.stepUpdates);

    const applyAscent = (arr, grad, m, s, lrMult, clipVal) => {
      for (let i = 0; i < arr.length; i++) {
        const g = clamp(grad[i] - l2 * arr[i], -2.0, 2.0);
        m[i] = b1 * m[i] + (1 - b1) * g;
        s[i] = b2 * s[i] + (1 - b2) * g * g;
        const mHat = m[i] / bc1;
        const sHat = s[i] / bc2;
        arr[i] = clamp(arr[i] + (lr * lrMult * mHat) / (Math.sqrt(sHat) + eps), -clipVal, clipVal);
      }
    };

    applyAscent(this.wLin, gW, this.mW, this.sW, 1.0, 4.5);
    applyAscent(this.v, gV, this.mV, this.sV, 0.75, 2.5);
    applyAscent(this.b, gB, this.mB, this.sB, 0.5, 2.0);
    applyAscent(this.U, gU, this.mU, this.sU, 0.65, 2.5);

    this.trajectory = [];
    return { steps: T, advantageMean: advSum / T };
  }

  /**
   * 打開白箱：匯出直連主幹權重排行 ＋ 概念交互隱藏神經元人類可讀轉譯！
   */
  inspectWhiteBox(topK = 12, topNeurons = 6) {
    const linearEntries = [];
    for (let d = 0; d < this.D; d++) {
      linearEntries.push({ idx: d, name: this.featureNames[d], weight: Number(this.wLin[d].toFixed(4)) });
    }
    const sortedPos = [...linearEntries].sort((a, b) => b.weight - a.weight).slice(0, topK);
    const sortedNeg = [...linearEntries].sort((a, b) => a.weight - b.weight).slice(0, topK);

    const neurons = [];
    for (let h = 0; h < this.H; h++) {
      const vh = this.v[h];
      const off = h * this.D;
      const contrib = [];
      let norm2 = 0;
      for (let d = 0; d < this.D; d++) {
        // Flip sign if v_h < 0 so positive drivers ALWAYS mean "pushes action preference UP"!
        const effU = vh >= 0 ? this.U[off + d] : -this.U[off + d];
        norm2 += effU * effU;
        contrib.push({ name: this.featureNames[d], u: Number(effU.toFixed(4)) });
      }
      const strength = Math.abs(vh) * Math.sqrt(norm2);
      contrib.sort((a, b) => b.u - a.u);
      neurons.push({
        id: h + 1,
        outputWeight: Number(vh.toFixed(4)),
        bias: Number(this.b[h].toFixed(4)),
        strength: Number(strength.toFixed(4)),
        positiveDrivers: contrib.slice(0, 3),
        negativeDrivers: contrib.slice(-3).reverse(),
      });
    }
    neurons.sort((a, b) => b.strength - a.strength);

    return {
      headName: this.name,
      updates: this.stepUpdates,
      linearTopPositive: sortedPos,
      linearTopNegative: sortedNeg,
      allLinear: linearEntries,
      topConceptNeurons: neurons.slice(0, topNeurons),
    };
  }

  serialize() {
    return {
      name: this.name,
      D: this.D,
      H: this.H,
      stepUpdates: this.stepUpdates,
      baseline: this.baseline,
      wLin: Array.from(this.wLin),
      v: Array.from(this.v),
      b: Array.from(this.b),
      U: Array.from(this.U),
    };
  }

  loadSnapshot(snap) {
    this.wLin = Float64Array.from(snap.wLin);
    this.v = Float64Array.from(snap.v);
    this.b = Float64Array.from(snap.b);
    this.U = Float64Array.from(snap.U);
    this.stepUpdates = snap.stepUpdates || 0;
    this.baseline = snap.baseline || 0;
  }
}

/**
 * 單邊陣營完整白箱大腦（紅腦或藍腦）
 */
export class FactionWhiteBoxBrain {
  constructor(side, seedBase = 1000) {
    this.side = side;
    this.mainHead = new WhiteBoxPolicyHead(`${side}_主戰略行動`, MAIN_FEATURE_NAMES, 24, seedBase + 11);
    this.initHead = new WhiteBoxPolicyHead(`${side}_奪權與爭權`, INIT_FEATURE_NAMES, 8, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_空白歸隊分配`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_三區山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
    this.gamesLearned = 0;
  }

  resetEpisode() {
    this.mainHead.resetEpisode();
    this.initHead.resetEpisode();
    this.blankHead.resetEpisode();
    this.battleHead.resetEpisode();
  }

  onNewScenario() {
    this.mainHead.resetBaselineForNewScenario();
    this.initHead.resetBaselineForNewScenario();
    this.blankHead.resetBaselineForNewScenario();
    this.battleHead.resetBaselineForNewScenario();
  }

  updateFromEpisode(terminalReward, opts = {}) {
    this.gamesLearned++;
    return {
      main: this.mainHead.updateFromEpisode(terminalReward, opts),
      init: this.initHead.updateFromEpisode(terminalReward, opts),
      blank: this.blankHead.updateFromEpisode(terminalReward, opts),
      battle: this.battleHead.updateFromEpisode(terminalReward, opts),
    };
  }

  inspectWhiteBox() {
    return {
      side: this.side,
      gamesLearned: this.gamesLearned,
      main: this.mainHead.inspectWhiteBox(14, 6),
      init: this.initHead.inspectWhiteBox(8, 3),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }

  serialize() {
    return {
      side: this.side,
      gamesLearned: this.gamesLearned,
      main: this.mainHead.serialize(),
      init: this.initHead.serialize(),
      blank: this.blankHead.serialize(),
      battle: this.battleHead.serialize(),
    };
  }

  loadSnapshot(snap) {
    this.gamesLearned = snap.gamesLearned || 0;
    this.mainHead.loadSnapshot(snap.main);
    this.initHead.loadSnapshot(snap.init);
    this.blankHead.loadSnapshot(snap.blank);
    this.battleHead.loadSnapshot(snap.battle);
  }
}

/**
 * 零偏見白箱雙腦對弈控制器（完全不依賴 IntelAI，嚴格只讀公開視角！）
 */
export class WhiteBoxDualController {
  constructor(seed = 2026) {
    this.brains = {
      red: new FactionWhiteBoxBrain("red", seed + 100),
      kmt: new FactionWhiteBoxBrain("kmt", seed + 500),
    };
    this.turnGuard = {
      lastInitiative: null,
      keepStreak: 0,
      toggledUnitIds: new Set(),
      scoutRelocatedThisStreak: false,
    };
  }

  resetMatchState() {
    this.brains.red.resetEpisode();
    this.brains.kmt.resetEpisode();
    this.turnGuard = {
      lastInitiative: null,
      keepStreak: 0,
      toggledUnitIds: new Set(),
      scoutRelocatedThisStreak: false,
    };
  }

  onNewScenario() {
    this.brains.red.onNewScenario();
    this.brains.kmt.onNewScenario();
  }

  /**
   * 純幾何無偏最短路徑規劃（僅依引擎合法步進與步長，不加入任何戰術主觀分數）
   */
  bfsShortestPath(eng, side, color, isSec, startHex, goalHex, budget) {
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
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

  /**
   * 取得從 startHex 出發在 budget 內可到達之所有合法六角格（供「遠離敵軍」或「隨機探索」純客觀使用）
   */
  bfsReachableHexes(eng, side, color, isSec, startHex, budget) {
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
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

  getGlobalContext(pub, side) {
    const myLiving = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const myRev = myLiving.filter((u) => u.revealed).length;
    const oppRev = oppLiving.filter((u) => u.revealed).length;

    let myRes = 0;
    let myResCap = 0;
    for (const u of myLiving) {
      myRes += u.blankReserve || 0;
      myResCap += u.blankCap || 0;
    }

    const oppNearWipeColors = new Set();
    for (const col of ["red", "black", "blue", "white"]) {
      const us = oppLiving.filter((u) => u.color === col);
      if (us.length > 0 && us.filter((u) => !u.revealed).length === 1) {
        oppNearWipeColors.add(col);
      }
    }
    const myNearWipeColors = new Set();
    for (const col of ["red", "black", "blue", "white"]) {
      const us = myLiving.filter((u) => u.color === col);
      if (us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed)) {
        myNearWipeColors.add(col);
      }
    }

    const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
    const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;

    return {
      myLiving,
      oppLiving,
      oppNearWipeColors,
      myNearWipeColors,
      f40: clamp((myVP - oppVP) / 10),
      f41: clamp(pub.failureCount / 5, 0, 1),
      f42: myLiving.length > 0 ? myRev / myLiving.length : 0,
      f43: oppLiving.length > 0 ? oppRev / oppLiving.length : 0,
      f44: myResCap > 0 ? myRes / myResCap : 0,
      f45: clamp(pub.actionCount / 120, 0, 1),
      f46: clamp(myLiving.length / 8, 0, 1),
      f47: oppNearWipeColors.size > 0 ? 1 : 0,
    };
  }

  makeMainFeat(ctx, actionIdx, props = {}) {
    const x = new Float64Array(MAIN_FEATURE_NAMES.length);
    if (actionIdx >= 0 && actionIdx < 23) x[actionIdx] = 1.0;
    if (props.keep) x[23] = 1.0;
    if (props.handover) x[24] = 1.0;
    if (props.si) x[25] = 1.0;
    if (props.vfori) x[26] = 1.0;
    if (props.revealsSelf) x[27] = 1.0;
    if (props.enemySparsity !== undefined) x[28] = clamp(props.enemySparsity);
    if (props.reconModNorm !== undefined) x[29] = clamp(props.reconModNorm);
    if (props.targetIntel) x[30] = 1.0;
    if (props.couldWipeEnemy) x[31] = 1.0;
    if (props.preventsMyWipe) x[32] = 1.0;
    if (props.declaredMpNorm !== undefined) x[33] = clamp(props.declaredMpNorm);
    if (props.moveRatio !== undefined) x[34] = clamp(props.moveRatio, 0, 1);
    if (props.distDeltaNorm !== undefined) x[35] = clamp(props.distDeltaNorm);
    if (props.decoyPureFlag !== undefined) x[36] = clamp(props.decoyPureFlag);
    if (props.terrainSafety !== undefined) x[37] = clamp(props.terrainSafety);
    if (props.cubeAdvNorm !== undefined) x[38] = clamp(props.cubeAdvNorm);
    if (props.directReward) x[39] = 1.0;

    x[40] = ctx.f40;
    x[41] = ctx.f41;
    x[42] = ctx.f42;
    x[43] = ctx.f43;
    x[44] = ctx.f44;
    x[45] = ctx.f45;
    x[46] = ctx.f46;
    x[47] = ctx.f47;
    return x;
  }

  getObjectiveHexPools(pub, eng, side) {
    const oppSide = side === "red" ? "kmt" : "red";
    const objHexes = [...eng.getScenarioTargetHexes(side)];
    const breakoutHexes = [...eng.getScenarioTargetHexes(oppSide)];
    const airbaseHexes = [];

    if (side === "red") {
      if (!pub.zhaxiDone) objHexes.push("1206");
      for (const ab of globalThis.INTEL_GAME_DATA.meta.airbases || []) {
        if (eng.isAirbaseActive(ab)) airbaseHexes.push(ab);
      }
    } else {
      for (const ab of globalThis.INTEL_GAME_DATA.meta.airbases || []) {
        if (eng.isAirbaseControlledByRed(ab)) airbaseHexes.push(ab);
      }
    }
    return {
      objHexes: [...new Set(objHexes)],
      breakoutHexes: [...new Set(breakoutHexes)],
      airbaseHexes: [...new Set(airbaseHexes)],
    };
  }

  /**
   * 枚舉全部合法且無人工偏見之主戰略候選行動（嚴格僅讀取公開視角 pub！）
   */
  enumerateMainCandidates(eng, pub, side, rng) {
    const DATA = globalThis.INTEL_GAME_DATA;
    const HEXES = DATA.hexes;
    const FERRIES = DATA.ferries || {};
    const helpers = globalThis.INTEL_HELPERS;
    const ctx = this.getGlobalContext(pub, side);
    const { myLiving, oppLiving } = ctx;
    const candidates = [];

    const forceEndKeep = this.turnGuard.keepStreak >= 10;

    // 1. 【1. 隱匿佈霧】
    if (!forceEndKeep) {
      for (const u of myLiving) {
        if (!eng.canHideOrReplenish(u.id)) continue;
        if (this.turnGuard.toggledUnitIds.has(`FLIP:${u.id}`)) continue; // prevent same-turn ping-pong
        const prevents = ctx.myNearWipeColors.has(u.color);
        candidates.push({
          kind: "hide",
          label: `隱匿佈霧:${u.name}`,
          keepsInit: true,
          onExecTag: `HIDE:${u.id}`,
          features: this.makeMainFeat(ctx, 0, { keep: true, preventsMyWipe: prevents }),
          exec: () => eng.actionHideAndFog(u.id),
        });
      }
    }

    // 2. 【9. 主動翻牌（翻開真身 / 示牌收回空白）】
    if (!forceEndKeep) {
      const flipOpts = eng.getLegalFlipOwnCounterOptions(side);
      // 2a. Flip own real counter open (at most 1 per unrevealed unit)
      for (const opt of flipOpts) {
        if (opt.isReal && opt.realUnit) {
          const u = opt.realUnit;
          if (this.turnGuard.toggledUnitIds.has(`HIDE:${u.id}`)) continue;
          const hx = opt.counter.hex;
          const enemyHere = pub.enemyUnitsPublic.some((e) => e.revealed && !e.eliminated && !e.completed && e.hex === hx);
          const garrHere = side === "red" && pub.airbaseGarrisons && pub.airbaseGarrisons[hx] && !pub.airbaseGarrisons[hx].eliminated;
          candidates.push({
            kind: "flip_real",
            label: `主動翻開真身:${u.name}`,
            keepsInit: true,
            onExecTag: `FLIP:${u.id}`,
            features: this.makeMainFeat(ctx, 1, {
              keep: true,
              revealsSelf: true,
              cubeAdvNorm: enemyHere || garrHere ? 0.5 : 0,
            }),
            exec: () => eng.actionFlipOwnCounter(opt.counter.id, null),
          });
        }
      }
      // 2b. Flip own blank decoy and return to an eligible same-color unit reserve (1 representative per color)
      const blankFlipByColor = new Map();
      for (const opt of flipOpts) {
        if (!opt.isReal && opt.receivers && opt.receivers.length > 0) {
          const col = opt.counter.color;
          if (!blankFlipByColor.has(col)) blankFlipByColor.set(col, []);
          blankFlipByColor.get(col).push(opt);
        }
      }
      for (const [col, opts] of blankFlipByColor.entries()) {
        const pick = opts[Math.floor(rng() * opts.length)];
        const tgtU = pick.receivers.find((u) => u.revealed) || pick.receivers[Math.floor(rng() * pick.receivers.length)];
        candidates.push({
          kind: "recall_blank",
          label: `主動收回空白:${col}->${tgtU.name}`,
          keepsInit: true,
          features: this.makeMainFeat(ctx, 2, {
            keep: true,
            preventsMyWipe: ctx.myNearWipeColors.has(col),
          }),
          exec: () => eng.actionFlipOwnCounter(pick.counter.id, tgtU.id),
        });
      }
    }

    // 3. 【8. 亮牌宣告勝利目標（要點／會合點／動態任務／突圍）】
    const objs = eng.getLegalObjectiveActions(side);
    for (const o of objs) {
      const u = myLiving.find((x) => x.id === o.unitId);
      candidates.push({
        kind: "objective",
        subKind: o.type,
        label: `亮牌宣告:${o.type}@${o.hex}`,
        features: this.makeMainFeat(ctx, 17, {
          si: true,
          revealsSelf: u ? !u.revealed : false,
          directReward: true,
        }),
        exec: () => eng.actionDeclareObjective(o.unitId, o.type),
      });
    }

    // 4. 【5. 圍殲交戰（含攻堅五大機場守軍）】
    const engagePairs = eng.getLegalEngagePairs(side);
    for (const ep of engagePairs) {
      const att = ep.attacker;
      const def = ep.defender;
      const aCubes = att ? att.cubes : 4;
      const dCubes = def ? def.cubes : 4;
      candidates.push({
        kind: "engage",
        isGarrison: Boolean(ep.isAirbaseAssault),
        label: `圍殲交戰:${att.name}x${def.name}`,
        features: this.makeMainFeat(ctx, 16, {
          vfori: true,
          revealsSelf: Boolean(ep.willRevealAttacker),
          cubeAdvNorm: (aCubes - dCubes) / 8,
          directReward: Boolean(ep.isAirbaseAssault),
        }),
        exec: () => eng.actionEngage(att.id, def.id),
      });
    }

    // 5. 【4 / 6 / 7 三種統一偵查表】（按 (表別, hex, color, intel) 去重確保無偏抽樣！）
    const addReconCandidates = (targets, tableKind, featIdx) => {
      const seen = new Set();
      for (const tc of targets) {
        const key = `${tableKind}:${tc.hex}:${tc.color}:${tc.intel ? 1 : 0}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const mod = eng.computeReconModifiers(side, tc, tableKind);
        const couldWipe = ctx.oppNearWipeColors.has(tc.color);
        candidates.push({
          kind: tableKind === "ground" ? "recon" : tableKind === "air" ? "air_recon" : "infiltrate",
          label: `偵查(${tableKind})@${tc.hex}`,
          features: this.makeMainFeat(ctx, featIdx, {
            vfori: true, // avg outcome triggers VforI or SI or keep on 11+
            enemySparsity: (4 - mod.enemyHiddenInHex) / 3,
            reconModNorm: mod.totalMod / 6,
            targetIntel: Boolean(tc.intel),
            couldWipeEnemy: couldWipe,
          }),
          exec: () => eng.executeRecon(tc.id, tableKind),
        });
      }
    };
    addReconCandidates(eng.getLegalGroundReconTargets(side), "ground", 10);
    if (side === "kmt" && !pub.weather.airGrounded) {
      addReconCandidates(eng.getLegalAirReconTargets(), "air", 11);
    }
    addReconCandidates(eng.getLegalInfiltrateTargets(side), "infiltrate", 12);

    // 6. 【6-2. 空軍空襲轟炸】
    if (side === "kmt" && !pub.weather.airGrounded) {
      for (const tgt of eng.getLegalAirStrikeTargets()) {
        const h = HEXES[tgt.hex];
        candidates.push({
          kind: "air_strike",
          label: `空軍空襲:${tgt.name}`,
          features: this.makeMainFeat(ctx, 14, {
            si: true,
            cubeAdvNorm: (tgt.cubes - 4) / 6,
            terrainSafety: h && h.lv <= 1 ? 1 : 0,
            directReward: true,
          }),
          exec: () => eng.actionAirStrike(tgt.id),
        });
      }
    }

    // 7. 【7-2. 黑游擊隊伏擊】
    if (side === "red") {
      for (const amb of eng.getLegalGuerrillaAmbushTargets("red")) {
        const h = HEXES[amb.hex];
        candidates.push({
          kind: "guerrilla_ambush",
          label: `黑游擊伏擊@${amb.hex}`,
          features: this.makeMainFeat(ctx, 15, {
            vfori: true,
            targetIntel: amb.targetKind === "counter",
            terrainSafety: h && h.lv >= 4 ? 1 : 0,
            directReward: amb.targetKind === "unit",
          }),
          exec: () => eng.actionGuerrillaAmbush(amb.guerrillaId, amb.targetKind, amb.targetId),
        });
      }
    }

    // 8. 【7-1. 佈設偵察兵】（分四類客觀空間代表，不寫任何分數！）
    const scoutHexes = eng.getLegalScoutDeployHexes(side);
    const scoutsFull = pub.scouts[side].length >= (eng.state.scoutCap || 4);
    const allowScout = scoutHexes.length > 0 && (!scoutsFull || !this.turnGuard.scoutRelocatedThisStreak);
    if (allowScout) {
      const enemyQHexSet = new Set(pub.enemyCountersPublic.map((c) => c.hex));
      const enemyUnflaggedHexes = new Set(pub.enemyCountersPublic.filter((c) => !c.intel).map((c) => c.hex));
      const { objHexes, breakoutHexes } = this.getObjectiveHexPools(pub, eng, side);
      const keySet = new Set([...objHexes, ...breakoutHexes]);
      const relocFrom = scoutsFull ? pub.scouts[side][Math.floor(rng() * pub.scouts[side].length)].hex : null;

      const pickBuckets = [
        { tag: "踩未情報敵格", pool: scoutHexes.filter((h) => enemyUnflaggedHexes.has(h)), hitsEnemy: true },
        { tag: "守要點突圍口", pool: scoutHexes.filter((h) => !enemyQHexSet.has(h) && keySet.has(h)), hitsEnemy: false },
        {
          tag: "空地前沿卡點",
          pool: scoutHexes.filter((h) => !enemyQHexSet.has(h) && !keySet.has(h)),
          hitsEnemy: false,
        },
      ];
      for (const bkt of pickBuckets) {
        if (bkt.pool.length === 0) continue;
        if (!bkt.hitsEnemy && forceEndKeep) continue;
        const th = bkt.pool[Math.floor(rng() * bkt.pool.length)];
        const enCnt = pub.enemyCountersPublic.filter((c) => c.hex === th).length;
        candidates.push({
          kind: "scout",
          label: `偵察兵(${bkt.tag})@${th}`,
          keepsInit: !bkt.hitsEnemy,
          isScoutReloc: scoutsFull && !bkt.hitsEnemy,
          features: this.makeMainFeat(ctx, 13, {
            keep: !bkt.hitsEnemy,
            si: bkt.hitsEnemy,
            enemySparsity: bkt.hitsEnemy ? (4 - enCnt) / 3 : 0,
            targetIntel: bkt.hitsEnemy,
          }),
          exec: () => eng.actionDeployScout(th, relocFrom),
        });
      }
    }

    // 9. 【3. 整編：拆分（1塊輕騎 / 對半）＆ 合併】
    for (const u of myLiving) {
      if (eng.canSplitUnit(u.id).ok) {
        // Option A: split 1 cube scout/fog-expander!
        const newName1 = `${u.name.slice(0, 2)}分隊`;
        candidates.push({
          kind: "split",
          splitCubes: 1,
          label: `拆分1塊:${u.name}`,
          features: this.makeMainFeat(ctx, 18, {
            vfori: true,
            revealsSelf: true,
            cubeAdvNorm: (u.cubes - 5) / 8,
            declaredMpNorm: u.color === "red" ? 1.0 : 0.4,
          }),
          exec: () => eng.actionSplitUnit(u.id, 1, newName1),
        });
        // Option B: split half if cubes >= 4
        if (u.cubes >= 4) {
          const half = Math.floor(u.cubes / 2);
          if (half >= 2) {
            candidates.push({
              kind: "split",
              splitCubes: half,
              label: `對半拆分(${half}塊):${u.name}`,
              features: this.makeMainFeat(ctx, 18, {
                vfori: true,
                revealsSelf: true,
                cubeAdvNorm: (u.cubes - 6) / 8,
              }),
              exec: () => eng.actionSplitUnit(u.id, half, `${u.name.slice(0, 2)}支隊`),
            });
          }
        }
      }
    }

    // Merge co-located same-color units
    for (let i = 0; i < myLiving.length; i++) {
      for (let j = i + 1; j < myLiving.length; j++) {
        const a = myLiving[i];
        const b = myLiving[j];
        if (a.color === b.color && a.hex === b.hex && a.isSecurityCorps === b.isSecurityCorps) {
          const maxC = eng.getMaxCubes(b);
          if (a.cubes + b.cubes <= maxC) {
            candidates.push({
              kind: "merge",
              label: `合併:${a.name}+${b.name}`,
              features: this.makeMainFeat(ctx, 19, {
                vfori: true,
                revealsSelf: !a.revealed || !b.revealed,
                cubeAdvNorm: (a.cubes + b.cubes - 6) / 8,
              }),
              exec: () => eng.actionMergeUnits(a.id, b.id, a.cubes),
            });
          }
        }
      }
    }

    // 10. 【3. 整編工程全項】：扎西、奪船、斷橋、搶修、浮橋、碉堡、城鎮擴紅、劇本增援、火燒輜重、焚船
    for (const u of myLiving) {
      // 10a. Zhaxi Reorg
      if (side === "red" && !pub.zhaxiDone && u.hex === "1206") {
        candidates.push({
          kind: "zhaxi",
          label: `扎西整編:${u.name}`,
          features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, directReward: true }),
          exec: () => eng.actionSpecialReorg(u.id, "zhaxi"),
        });
      }
      // 10b. Seize Boats on ★ breakout ferries
      const hObj = HEXES[u.hex];
      if (side === "red" && hObj) {
        for (const nb of hObj.nb || []) {
          const ek = helpers.edgeKey(u.hex, nb);
          if (FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
            candidates.push({
              kind: "boats",
              label: `奇襲奪船:${FERRIES[ek].name}`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, directReward: true }),
              exec: () => eng.actionSpecialReorg(u.id, "boats", ek),
            });
            break;
          }
        }
      }
      // 10c. Destroy Bridge / Ferry (max 4 cap)
      const intactB = eng.getAdjacentIntactBridges(u.hex);
      for (const bInfo of intactB) {
        if (eng.canDestroyBridge(u.id, bInfo.ek).ok) {
          candidates.push({
            kind: "destroy_bridge",
            label: `破壞橋渡:${bInfo.ferry.name}`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
            exec: () => eng.actionDestroyBridge(u.id, bInfo.ek),
          });
          break;
        }
      }
      // 10d. Repair Broken Bridge / Ferry
      const brokenB = eng.getAdjacentBrokenBridges(u.hex);
      for (const bInfo of brokenB) {
        if (eng.canRepairBridge(u.id, bInfo.ek).ok) {
          candidates.push({
            kind: "repair_bridge",
            label: `搶修斷橋:${bInfo.ferry.name}`,
            features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
            exec: () => eng.actionRepairBridge(u.id, bInfo.ek),
          });
          break;
        }
      }
      // 10e. Build Pontoon (Red, Chishui unbridged, cap 3)
      if (side === "red" && pub.markers.pontoonBridges.size < 3 && hObj) {
        for (const nb of hObj.nb || []) {
          const ek = helpers.edgeKey(u.hex, nb);
          if (DATA.unbridgedRivers && DATA.unbridgedRivers[ek] && !pub.markers.pontoonBridges.has(ek)) {
            candidates.push({
              kind: "pontoon",
              label: `架臨時浮橋:${ek}`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
              exec: () => eng.actionBuildPontoon(u.id, ek),
            });
            break;
          }
        }
      }
      // 10f. Build Pillbox (KMT, cap 6)
      if (side === "kmt" && eng.canBuildPillbox && eng.canBuildPillbox(u.id).ok) {
        candidates.push({
          kind: "pillbox",
          label: `構築碉堡@${u.hex}`,
          features: this.makeMainFeat(ctx, 20, {
            si: true,
            revealsSelf: !u.revealed,
            directReward: pub.markers.pillboxes.size % 2 === 1,
          }),
          exec: () => eng.actionBuildPillbox(u.id),
        });
      }
      // 10g. Town Recruit / Replenish
      if (eng.canRecruitAtTown && eng.canRecruitAtTown(u.id).ok) {
        candidates.push({
          kind: "town_recruit",
          label: `城鎮擴紅整補:${u.name}`,
          features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed, cubeAdvNorm: 0.25 }),
          exec: () => eng.actionTownRecruit(u.id),
        });
      }
      // 10h. Sc11 KMT Burn Boats (only when Red seized boats exist there!)
      if (side === "kmt" && eng.state.scenarioNum === 11 && hObj) {
        for (const nb of hObj.nb || []) {
          const ek = helpers.edgeKey(u.hex, nb);
          if (FERRIES[ek] && FERRIES[ek].breakout && pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek)) {
            candidates.push({
              kind: "burn_boats",
              label: `焚船斷渡:${FERRIES[ek].name}`,
              features: this.makeMainFeat(ctx, 20, { si: true, revealsSelf: !u.revealed }),
              exec: () => eng.actionKmtBurnBoatsSc11(u.id, ek),
            });
            break;
          }
        }
      }
    }
    // 10i. Sc09 Red Burn Baggage
    if (side === "red" && eng.state.scenario.structured.canBurnBaggage && !pub.zhaxiDone && !eng.state.burnBaggageDone) {
      candidates.push({
        kind: "burn_baggage",
        label: "火燒輜重輕裝",
        keepsInit: true,
        features: this.makeMainFeat(ctx, 20, { keep: true, directReward: false }),
        exec: () => eng.actionBurnBaggageSc09(),
      });
    }
    // 10j. Scenario Reinforcements
    const reinf = eng.state.reinforcements || [];
    for (let idx = 0; idx < reinf.length; idx++) {
      const rf = reinf[idx];
      if (rf && !rf.deployed && rf.side === side && myLiving.length < 8) {
        candidates.push({
          kind: "reinforcement",
          label: `調用增援:${rf.name}`,
          keepsInit: true,
          features: this.makeMainFeat(ctx, 20, { keep: true, cubeAdvNorm: 0.35 }),
          exec: () => eng.actionDeployReinforcement(idx),
        });
      }
    }

    // 11. 【將領主動特技】
    if (!forceEndKeep) {
      const availLeaders = eng.getAvailableLeaderSkills(side);
      for (const item of availLeaders) {
        if (item.uses <= 0) continue;
        const ln = item.leaderName;
        const t = item.leader.skillType;
        if (t === "all_hide") {
          const anyNeed = myLiving.some((u) => u.revealed || (u.blankReserve || 0) > 0);
          if (!anyNeed) continue;
        } else if (t === "auto_boats") {
          if (!item.unit) continue;
          const h = HEXES[item.unit.hex];
          const hasF =
            h &&
            (h.nb || []).some((nb) => {
              const ek = helpers.edgeKey(item.unit.hex, nb);
              return FERRIES[ek] && FERRIES[ek].breakout && !pub.markers.boats.has(ek) && !pub.markers.burnedFerries.has(ek);
            });
          if (!hasF) continue;
        } else if (t === "reveal_intel" || t === "xue_net") {
          if (pub.enemyCountersPublic.length === 0) continue;
        } else if (t === "free_ambush") {
          if (!item.unit) continue;
          const uh = item.unit.hex;
          const hasE =
            oppLiving.some((e) => e.revealed && e.hex === uh) || pub.enemyCountersPublic.some((c) => c.hex === uh);
          if (!hasE) continue;
        } else if (t === "clear_intel") {
          if (!item.unit) continue;
        } else if ((t === "lin_biao" || t === "boost_mp2") && !item.unit) {
          continue;
        }
        candidates.push({
          kind: "leader_skill",
          leaderName: ln,
          label: `將領特技:${ln}【${item.leader.skillName}】`,
          keepsInit: true,
          features: this.makeMainFeat(ctx, 21, {
            keep: true,
            preventsMyWipe: t === "all_hide" || t === "mao_scheme",
            couldWipeEnemy: (t === "reveal_intel" || t === "xue_net" || t === "attack_plus2") && ctx.oppNearWipeColors.size > 0,
            directReward: t === "auto_boats" || t === "free_ambush",
          }),
          exec: () => eng.actionUseLeaderSkill(ln),
        });
      }
    }

    // 12. 【2. 三步驟行軍移動】（嚴格正反分流、同格成疊、零人工偏見之 7 種純客觀空間意圖！）
    this.appendUnbiasedMoveCandidates(eng, pub, side, ctx, candidates, rng);

    // 13. 【主動讓出主動權】（永遠提供合法退路）
    candidates.push({
      kind: "handover",
      label: "主動讓出主動權",
      features: this.makeMainFeat(ctx, 22, { handover: true }),
      exec: () => {
        eng.handoverInitiative("白箱神經決策主動移交主動權");
        return { ok: true };
      },
    });

    return candidates;
  }

  appendUnbiasedMoveCandidates(eng, pub, side, ctx, candidates, rng) {
    const DATA = globalThis.INTEL_GAME_DATA;
    const HEXES = DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
    const { myLiving, oppLiving } = ctx;
    const { objHexes, breakoutHexes, airbaseHexes } = this.getObjectiveHexPools(pub, eng, side);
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

    // (A) 背面問號算子行軍：按顏色分別處理，嚴格只能宣告「同色未暴露存活縱隊」！
    const myColors = [...new Set(myLiving.map((u) => u.color))];
    for (const col of myColors) {
      const hiddenUnits = myLiving.filter((u) => u.color === col && !u.revealed);
      const colCounters = pub.friendlyCounters.filter((c) => c.color === col);
      if (hiddenUnits.length === 0 || colCounters.length === 0) continue;

      // Pick fastest & slowest distinct unrevealed units to declare (or single one if all same MP)
      const sortedDecl = [...hiddenUnits].sort((a, b) => b.mp - a.mp);
      const declUnit = sortedDecl[0];
      const budget = declUnit.mp;
      const isSec = Boolean(declUnit.isSecurityCorps);

      // Group counters by hex (since co-located activated counters MUST move as one stack!)
      const byHex = new Map();
      for (const c of colCounters) {
        if (!byHex.has(c.hex)) byHex.set(c.hex, []);
        byHex.get(c.hex).push(c);
      }
      const hexList = [...byHex.keys()];

      // Helper to build a legal move plan for a subset of hexes (or partial stack!)
      const tryPushMove = (featIdx, labelTag, subsetCounters, targetMode, targetPool) => {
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
        for (const [hx, grp] of grouped.entries()) {
          let path = [];
          let targetHex = null;
          if (targetMode === "toward") {
            const nr = nearestOf(hx, targetPool);
            if (nr.hex && nr.hex !== hx) {
              targetHex = nr.hex;
              path = this.bfsShortestPath(eng, side, col, isSec, hx, targetHex, budget);
            }
          } else if (targetMode === "stack_friend") {
            const otherFriendHexes = hexList.filter((oh) => oh !== hx);
            const nr = nearestOf(hx, otherFriendHexes);
            if (nr.hex) {
              targetHex = nr.hex;
              path = this.bfsShortestPath(eng, side, col, isSec, hx, targetHex, budget);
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
            if (choices.length > 0) {
              const rh = choices[Math.floor(rng() * choices.length)];
              path = reach.buildPath(rh);
            }
          }
          if (path.length > 0) {
            const endH = path[path.length - 1];
            if (targetHex) {
              distDeltaSum += helpers.hexDistance(hx, targetHex) - helpers.hexDistance(endH, targetHex);
            }
            safetySum += evalTerrainSafety(hx, endH);
            for (const c of grp) {
              if (c.isReal) hasRealMoved = true;
              else hasBlankMoved = true;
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
          features: this.makeMainFeat(ctx, featIdx, {
            handover: true,
            declaredMpNorm: (budget - 4) / 3,
            moveRatio: plans.length / colCounters.length,
            distDeltaNorm: distDeltaSum / (5 * nGroups),
            decoyPureFlag: decoyFlag,
            terrainSafety: safetySum / nGroups,
          }),
          exec: () => eng.executeMovePlan(col, declUnit.id, plans),
        });
      };

      // Intent 1 (F3): Move all color `?` toward objective/RV/Zhaxi
      if (objHexes.length > 0) tryPushMove(3, "朝要點推進", colCounters, "toward", objHexes);
      // Intent 2 (F4): Move all color `?` toward breakout exit
      if (breakoutHexes.length > 0) tryPushMove(4, "朝突圍口推進", colCounters, "toward", breakoutHexes);
      // Intent 3 (F5): Move color `?` toward nearest enemy (press / support recon)
      if (enemyHexes.length > 0) {
        tryPushMove(5, "全組逼近敵軍", colCounters, "toward", enemyHexes);
        // Pure blank decoy push toward enemy (testing if AI discovers "空白拉網助搜" on its own!)
        const onlyBlanks = colCounters.filter((c) => !c.isReal);
        if (onlyBlanks.length > 0) tryPushMove(5, "空白逼近敵軍", onlyBlanks.slice(0, 2), "toward", enemyHexes);
      }
      // Intent 4 (F6): Consolidate / stack counters onto friendly hex (testing if AI discovers "疊厚霧護盾"!)
      if (hexList.length >= 2) tryPushMove(6, "靠攏疊厚霧", colCounters, "stack_friend", []);
      // Intent 5 (F7): Partial-stack split / blank decoy lure away or toward decoy target!
      const onlyBlanks = colCounters.filter((c) => !c.isReal);
      if (onlyBlanks.length > 0 && (objHexes.length > 0 || breakoutHexes.length > 0)) {
        tryPushMove(7, "空白單飛佯動", [onlyBlanks[Math.floor(rng() * onlyBlanks.length)]], "toward", [
          ...objHexes,
          ...breakoutHexes,
        ]);
      }
      const onlyReals = colCounters.filter((c) => c.isReal);
      if (onlyReals.length > 0 && enemyHexes.length > 0) {
        tryPushMove(7, "真身繞翼脫離", onlyReals, "diverge_away", []);
      }
      // Intent 6 (F8): Move toward active/captured airbase
      if (airbaseHexes.length > 0) tryPushMove(8, "朝機場推進", colCounters, "toward", airbaseHexes);
      // Intent 7 (F9): Pure unbiased random legal exploration
      const randSubset =
        colCounters.length > 1 && rng() < 0.5 ? [colCounters[Math.floor(rng() * colCounters.length)]] : colCounters;
      tryPushMove(9, "自由機動探索", randSubset, "random", []);
    }

    // (B) 正面已翻開明牌真身單獨行軍（嚴格絕不與問號算子混同啟動！）
    for (const ru of myLiving.filter((u) => u.revealed)) {
      const budget = ru.mp;
      const isSec = Boolean(ru.isSecurityCorps);
      const tryRevMove = (featIdx, tag, mode, pool) => {
        let path = [];
        let tgt = null;
        if (mode === "toward") {
          const nr = nearestOf(ru.hex, pool);
          if (nr.hex && nr.hex !== ru.hex) {
            tgt = nr.hex;
            path = this.bfsShortestPath(eng, side, ru.color, isSec, ru.hex, tgt, budget);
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
          features: this.makeMainFeat(ctx, featIdx, {
            handover: true,
            declaredMpNorm: (budget - 4) / 3,
            moveRatio: 1.0,
            distDeltaNorm: dd / 5,
            decoyPureFlag: -1.0,
            terrainSafety: evalTerrainSafety(ru.hex, endH),
          }),
          exec: () => eng.executeMovePlan(ru.color, ru.id, [{ tokenId: `U:${ru.id}`, path }]),
        });
      };
      if (objHexes.length > 0) tryRevMove(3, "朝要點", "toward", objHexes);
      if (breakoutHexes.length > 0) tryRevMove(4, "朝突圍口", "toward", breakoutHexes);
      if (enemyHexes.length > 0) {
        tryRevMove(5, "逼近敵軍", "toward", enemyHexes);
        tryRevMove(7, "脫離避險", "away", []);
      }
      if (airbaseHexes.length > 0) tryRevMove(8, "朝機場", "toward", airbaseHexes);
    }
  }

  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;

    if (p.kind === "VforI") {
      const side = p.activeSide === "red" ? "kmt" : "red";
      const pub = eng.getPublicSnapshot(side);
      const brain = this.brains[side];
      const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
      const evUnit = living.find((u) => u.evasive > 0) || null;
      const justSplit = String(p.reason || "").includes("拆分");
      const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
      const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
      const oppExp = pub.enemyUnitsPublic.some((u) => !u.eliminated && !u.completed && u.revealed);
      const myExp = living.some((u) => u.revealed);
      const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;

      const failN = clamp(pub.failureCount / 5, 0, 1);
      const evN = clamp(living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);
      const leadN = clamp((myVP - oppVP) / 10);

      const mkVforIFeat = (spendEv) => {
        const x = new Float64Array(INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[7] = myExp ? 1 : 0;
          x[9] = oppExp ? 1 : 0;
          x[13] = -leadN;
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = leadN;
        }
        return x;
      };

      const cands = [
        {
          label: "爭權不耗迴避",
          features: mkVforIFeat(false),
          exec: () => eng.resolveVforI({ spendEvasive: false }),
        },
      ];
      if (evUnit) {
        cands.push({
          label: "爭權消耗迴避",
          features: mkVforIFeat(true),
          exec: () => eng.resolveVforI({ spendEvasive: true }),
        });
      }
      const picked = brain.initHead.select(cands, eng.rng, temp, record);
      picked.candidate.exec();
      return { ok: true, action: "vfori" };
    }

    // Pending SI (奪取主動權)
    const side = p.deciderSide;
    const pub = eng.getPublicSnapshot(side);
    const brain = this.brains[side];
    const living = pub.friendlyUnits.filter((u) => !u.eliminated && !u.completed);
    const oppLiving = pub.enemyUnitsPublic.filter((u) => !u.eliminated && !u.completed);
    const evUnit = living.find((u) => u.evasive > 0) || null;
    const isBreakoutStop = Boolean(p.extra && p.extra.breakoutUnitId);
    const myExp = living.filter((u) => u.revealed);
    const oppExp = oppLiving.filter((u) => u.revealed);
    const dangerSameHex = myExp.some((u) => oppExp.some((e) => e.hex === u.hex));
    const nearMyWipe = ["red", "black", "blue", "white"].some((col) => {
      const us = living.filter((u) => u.color === col);
      return us.length > 0 && us.filter((u) => !u.revealed).length <= 1 && us.some((u) => u.revealed);
    });
    const myVP = side === "red" ? pub.vp.red : pub.vp.kmt;
    const oppVP = side === "red" ? pub.vp.kmt : pub.vp.red;
    const inFog = evUnit && HEXES[evUnit.hex] && HEXES[evUnit.hex].fog ? 1 : 0;
    const failN = clamp(pub.failureCount / 5, 0, 1);
    const evN = clamp(living.reduce((a, u) => a + u.evasive, 0) / 3, 0, 1);
    const leadN = clamp((myVP - oppVP) / 10);

    const mkSIFeat = (attemptRoll, spendEv, useSkill) => {
      const x = new Float64Array(INIT_FEATURE_NAMES.length);
      if (attemptRoll) {
        x[0] = 1;
        if (spendEv) x[2] = 1;
        if (useSkill) x[3] = 1;
        x[5] = failN;
        x[6] = isBreakoutStop ? 1 : 0;
        x[7] = dangerSameHex ? 1 : 0;
        x[8] = nearMyWipe ? 1 : 0;
        x[9] = oppExp.length > 0 ? 1 : 0;
        if (spendEv) {
          x[10] = evN;
          x[11] = inFog;
        }
        x[13] = -leadN;
      } else {
        x[1] = 1;
        x[13] = leadN;
      }
      return x;
    };

    const cands = [
      {
        label: "奪權擲骰",
        features: mkSIFeat(true, false, false),
        exec: () => eng.resolveSI(true, null, { spendEvasive: false }),
      },
      {
        label: "放棄奪權領迴避",
        features: mkSIFeat(false, false, false),
        exec: () => {
          const evTgt = living.length > 0 ? living[Math.floor(eng.rng() * living.length)].id : null;
          eng.resolveSI(false, evTgt);
        },
      },
    ];
    if (evUnit) {
      cands.push({
        label: "奪權耗迴避加值",
        features: mkSIFeat(true, true, false),
        exec: () => eng.resolveSI(true, null, { spendEvasive: true }),
      });
    }
    const canLin = side === "red" && eng.canUseLeaderSkill("red", "林彪");
    const canDie6 =
      (side === "red" && eng.canUseLeaderSkill("red", "朱德")) ||
      (side === "kmt" && eng.canUseLeaderSkill("kmt", "吳奇偉"));
    if (canLin || canDie6) {
      cands.push({
        label: "奪權用將領特技",
        features: mkSIFeat(true, false, true),
        exec: () => eng.resolveSI(true, null, { useLinBiao: canLin, useDieTo6: !canLin && canDie6 }),
      });
    }

    const picked = brain.initHead.select(cands, eng.rng, temp, record);
    picked.candidate.exec();
    return { ok: true, action: "si" };
  }

  stepBlankReturn(eng, temp, record) {
    const p = eng.state.pendingBlankReturn;
    if (!p) return { ok: false };
    const side = p.ownerSide;
    const pub = eng.getPublicSnapshot(side);
    const brain = this.brains[side];
    const helpers = globalThis.INTEL_HELPERS;
    const elig = eng.getBlankReturnEligibleUnits(side, p.color);
    if (elig.length === 0) {
      eng.resolveBlankReturn(null);
      return { ok: true, action: "blank_return" };
    }
    const enemyHexes = pub.enemyCountersPublic.map((c) => c.hex);
    const sameColorLiving = pub.friendlyUnits.filter((u) => u.color === p.color && !u.eliminated && !u.completed);
    const nearWipe = sameColorLiving.filter((u) => !u.revealed).length <= 1 && sameColorLiving.some((u) => u.revealed) ? 1 : 0;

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
      return { unitId: u.id, features: x };
    });
    const picked = brain.blankHead.select(cands, eng.rng, temp, record);
    eng.resolveBlankReturn(picked.candidate.unitId);
    return { ok: true, action: "blank_return" };
  }

  stepBattle(eng, temp, record) {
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
      x[9] = deltaSign * cubeAdv; // +1 forward with advantage, -1 back with disadvantage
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
      const picked = this.brains.red.battleHead.select(cands, eng.rng, temp, record);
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
        return this.brains[side].battleHead.select(cands, eng.rng, temp, record).candidate;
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
        return this.brains[side].battleHead.select(cands, eng.rng, temp, record).candidate;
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

  /**
   * 執行單步決策（支援學習探索溫度與凍結測試模式）
   */
  step(eng, temp = 1.0, record = true) {
    const st = eng.state;
    if (!st || st.ended) return { ok: false, reason: "ended" };

    if (st.battle) return this.stepBattle(eng, temp, record);
    if (st.pendingBlankReturn) return this.stepBlankReturn(eng, temp, record);
    if (st.pendingInitiative) return this.stepInitiative(eng, temp, record);

    const side = st.initiative;
    if (this.turnGuard.lastInitiative !== side) {
      this.turnGuard.lastInitiative = side;
      this.turnGuard.keepStreak = 0;
      this.turnGuard.toggledUnitIds.clear();
      this.turnGuard.scoutRelocatedThisStreak = false;
    }

    const pub = eng.getPublicSnapshot(side);
    const candidates = this.enumerateMainCandidates(eng, pub, side, eng.rng);
    const picked = this.brains[side].mainHead.select(candidates, eng.rng, temp, record);
    const chosen = picked.candidate;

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
    let failedExec = false;
    if (!res || !res.ok) {
      failedExec = true;
      eng.handoverInitiative("白箱執行回退移交主動權");
    }
    return {
      ok: true,
      failedExec,
      failMsg: failedExec && res ? res.msg : "",
      side,
      kind: chosen.kind,
      label: chosen.label,
      moveTag: chosen.moveTag || "",
      leaderName: chosen.leaderName || "",
    };
  }

  /**
   * 單局結束立即以純粹勝負與分差回傳修正紅藍雙腦權重！
   */
  learnFromCompletedMatch(eng, opts = {}) {
    const st = eng.state;
    const vpDiff = st.vp.red - st.vp.kmt; // positive favors Red
    let redBase = 0.0;
    if (st.winner === "red") redBase = 1.0;
    else if (st.winner === "kmt") redBase = -1.0;
    else if (vpDiff > 0) redBase = 0.5;
    else if (vpDiff < 0) redBase = -0.5;

    const redReward = redBase + 0.25 * Math.tanh(vpDiff / 8.0);
    const kmtReward = -redReward;

    const rUp = this.brains.red.updateFromEpisode(redReward, opts);
    const kUp = this.brains.kmt.updateFromEpisode(kmtReward, opts);
    return { redReward, kmtReward, redUpdate: rUp, kmtUpdate: kUp };
  }

  serializeAll() {
    return {
      red: this.brains.red.serialize(),
      kmt: this.brains.kmt.serialize(),
    };
  }

  loadAll(snap) {
    this.brains.red.loadSnapshot(snap.red);
    this.brains.kmt.loadSnapshot(snap.kmt);
  }
}
