// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》第五代「遠見佈局・兩階段分層前瞻」白箱神經網路核心 (whitebox_v5_foresight_agent.mjs)
 *
 * 針對前四代「單步反射、無長遠佈局、不愛移動、不愛翻回問號面、過度迷戀原地掃雷」四大結構瓶頸，進行三大底層革新：
 *  1. 【白箱局面勝率評估器（28 維）＋ 零作弊 2～3 步公開前瞻推演】：
 *     - 嚴格只憑己方公開視角 eng.getPublicSnapshot(side) 建構輕量公開抽象盤面，絕不觸碰敵方問號底牌；
 *     - 對候選行動即時模擬第 1 步落點 ➔ 第 2 步連招續動（如「示牌收空白➔厚霧蓋牌➔帶霧脫離」）或對手最強公開反制 ➔ 第 3 步己方跟進，
 *       搭配以真實勝負學會的白箱局面勝率網路 V(s)，讓大腦真正看懂「犧牲一拍交權換兩拍後衝線」與「先收空白再蓋霧救命」的遠期回報！
 *     - 同時升級為「時序差分優勢評估（演員－評論家架構）」，大幅降低長局回推雜訊，使長線鋪墊也能即時獲得明確功過回饋。
 *  2. 【兩階段分層白箱決策（戰略支柱頭 5 大支柱 ➔ 戰術執行頭 90 維）】：
 *     - 第一層「戰略支柱頭（24 維）」先在五大平等戰略支柱（機動佈局／隱匿佈霧／圍殲達標／情報掃雷／整編工程）間公平對決，
 *       徹底根除「2 個蓋牌選項被 40 個其他選項淹沒」的候選數量偏見！
 *     - 第二層「戰術執行頭（90 維＝四代 76 維＋14 維空間遠見連招感測）」再於勝出支柱內挑出最優具體方案。
 *  3. 【空間大局視野與連招節奏記憶】：
 *     - 新增圖論最短步數「雙方達標競速步數差」、咽喉橋渡封鎖度、兩翼包抄展開度、暴露危險時間窗、原地停滯節奏、重複掃雷疲勞，
 *       並補入「卡橋封喉機動」「佈霧脫身機動」「兩翼展開機動」三大長遠佈局走法！
 *
 * 嚴格延續零人工數值紅線：全六顆白箱頭之直連主幹、輸出權重與偏置開局全為 0.0000，全程通過代理陷阱檢核零作弊！
 */
import {
  WhiteBoxPolicyHead,
  BLANK_FEATURE_NAMES,
  BATTLE_FEATURE_NAMES,
} from "./whitebox_neural_agent.mjs";
import { V2_MAIN_FEATURE_NAMES } from "./whitebox_v2_agent.mjs";
import { mapV2ActionToMacro } from "./whitebox_v2_tom_agent.mjs";
import {
  V2_PSYCH_MAIN_FEATURE_NAMES,
  V2_PSYCH_INIT_FEATURE_NAMES,
  WhiteBoxV2PsychDualController,
} from "./whitebox_v2_psych_agent.mjs";

export const V5_PILLAR_NAMES = [
  "機動佈局",
  "隱匿佈霧與備霧",
  "圍殲斬將與達標",
  "情報掃雷與偵察",
  "整編工程與節奏",
];

export const V5_VALUE_FEATURE_NAMES = [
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

export const V5_MACRO_FEATURE_NAMES = [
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

export const V5_MAIN_EXTRA = [
  "空間競速：我方離劇本終點最優競速步數縮短幅度",
  "空間卡位：迫使敵方衝線步數拉長或封斷咽喉橋渡",
  "咽喉扼守：搶佔或破壞高樞紐度關鍵橋渡與隘口",
  "多軸展開：兩翼分進合擊展開度（避免擠成一團）",
  "暴露危窗：即時化解己方暴露主力或統帥遭斬首空襲危機",
  "機動節奏：打破連續原地停滯並啟動大踏步機動（停滯越久正值越高）",
  "連招步一：為暴露或零儲備主力示牌回收空白備妥厚霧彈藥",
  "連招步二：攜帶本隊厚霧儲備將暴露真身翻回問號面重張迷霧",
  "連招步三：剛完成隱匿佈霧後立刻帶霧行軍脫離原格金蟬脫殼",
  "高速傘佈局：拆出輕騎或蓋回輕裝隊以重張全色高速移動傘",
  "防呆掃雷：連續原地重複掃雷未推進之疲勞感測",
  "遠見單步：執行後白箱局面勝率單步淨增幅",
  "遠見多步：二至三步連招與對手反制前瞻後之淨局面勝率增幅",
  "遠見開窗：本動作開通下拍立即達標、斬首或帶霧脫身連招",
];

export const V5_INIT_EXTRA = [
  "遠見搶權：搶回主動權後我方立即擁有高勝率達標或斬首連招",
  "遠見搶權：若讓對手續握主動權，二步推演我方將遭重創或失守",
  "遠見搶權：我方空間競速落後，須搶權搶回機動佈局節奏",
];

export const V5_MAIN_FEATURE_NAMES = [...V2_PSYCH_MAIN_FEATURE_NAMES, ...V5_MAIN_EXTRA];
export const V5_INIT_FEATURE_NAMES = [...V2_PSYCH_INIT_FEATURE_NAMES, ...V5_INIT_EXTRA];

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

export function mapCandidateToPillar(cand) {
  const k = cand.kind;
  if (k === "move") return 0; // 機動佈局
  if (k === "hide" || k === "recall_blank") return 1; // 隱匿佈霧與備霧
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
    return 2; // 圍殲斬將與達標（含同格開戰／奪點前之主動亮牌連招）
  }
  if (k === "recon" || k === "air_recon" || k === "infiltrate" || k === "scout") return 3; // 情報掃雷與偵察
  if (k === "leader_skill" && (cand.skillType === "reveal_intel" || cand.skillType === "xue_net")) return 3;
  return 4; // 整編工程與節奏
}

/**
 * 支援時序差分優勢更新（演員－評論家）與精準步號對齊之雙層白箱決策頭
 */
export class ActorCriticWhiteBoxHead extends WhiteBoxPolicyHead {
  recordExternalSelection(xs, hActs, probs, chosenIdx, temp, valStepIdx) {
    this.trajectory.push({ xs, hActs, probs, chosenIdx, temp: Math.max(0.15, temp), valStepIdx });
  }

  updateFromAdvantages(advantages, opts = {}) {
    const T = this.trajectory.length;
    if (T === 0) return { steps: 0, advantageMean: 0 };

    const lr = opts.lr ?? 0.018;
    const entBeta = opts.entBeta ?? 0.012;
    const l2 = opts.l2 ?? 0.00025;
    const D = this.D;
    const H = this.H;
    const gW = new Float64Array(D);
    const gV = new Float64Array(H);
    const gB = new Float64Array(H);
    const gU = new Float64Array(H * D);

    const normScale = 1.0 / Math.sqrt(T);
    let advSum = 0;

    for (let t = 0; t < T; t++) {
      const tr = this.trajectory[t];
      const vIdx = tr.valStepIdx !== undefined ? tr.valStepIdx : t;
      const adv = clamp(advantages[vIdx] ?? 0, -1.6, 1.6);
      advSum += adv;

      const K = tr.xs.length;
      const invT = 1.0 / tr.temp;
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
        for (let d = 0; d < D; d++) {
          const xd = x[d];
          if (xd !== 0) gW[d] += deltaZ * xd;
        }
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
}

/**
 * 白箱局面勝率評估器（WhiteBoxValueHead）：
 * 雙層可解釋結構，輸出 V(s) ∈ (-1, +1)，全零白紙起步（初始輸出嚴格為 0.000000）！
 */
export class WhiteBoxValueHead {
  constructor(name, featureNames, hiddenSize = 16, seed = 701) {
    this.name = name;
    this.featureNames = [...featureNames];
    this.D = featureNames.length;
    this.H = hiddenSize;

    this.wLin = new Float64Array(this.D);
    this.v = new Float64Array(this.H);
    this.b = new Float64Array(this.H);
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

    this.mW = new Float64Array(this.D);
    this.sW = new Float64Array(this.D);
    this.mV = new Float64Array(this.H);
    this.sV = new Float64Array(this.H);
    this.mB = new Float64Array(this.H);
    this.sB = new Float64Array(this.H);
    this.mU = new Float64Array(this.H * this.D);
    this.sU = new Float64Array(this.H * this.D);

    this.stepUpdates = 0;
    this.trajectory = [];
  }

  resetEpisode() {
    this.trajectory = [];
  }

  evaluate(phi, record = false) {
    const D = this.D;
    const H = this.H;
    let zLin = 0.0;
    for (let d = 0; d < D; d++) {
      const xd = phi[d];
      if (xd !== 0) zLin += this.wLin[d] * xd;
    }
    const hAct = new Float64Array(H);
    let zHid = 0.0;
    for (let h = 0; h < H; h++) {
      const off = h * D;
      let sum = this.b[h];
      for (let d = 0; d < D; d++) {
        const xd = phi[d];
        if (xd !== 0) sum += this.U[off + d] * xd;
      }
      const act = Math.tanh(sum);
      hAct[h] = act;
      zHid += this.v[h] * act;
    }
    const raw = zLin + zHid;
    const val = Math.tanh(raw);
    if (record) {
      this.trajectory.push({ phi, hAct, val });
    }
    return { val, raw, zLin, zHid };
  }

  /**
   * 單局結束：
   *  1) 計算每一步時序差分結合終局回報之優勢值 A_t（提供給戰略支柱頭與戰術頭）；
   *  2) 以均方誤差反向傳播更新白箱勝率評估網路 V(s)！
   */
  updateAndComputeAdvantages(terminalReward, opts = {}) {
    const T = this.trajectory.length;
    if (T === 0) return { advantages: [], mse: 0 };

    const lr = opts.lr ?? 0.014;
    const gamma = opts.gamma ?? 0.965;
    const l2 = opts.l2 ?? 0.00025;
    const D = this.D;
    const H = this.H;
    const gW = new Float64Array(D);
    const gV = new Float64Array(H);
    const gB = new Float64Array(H);
    const gU = new Float64Array(H * D);

    const advantages = new Float64Array(T);
    const normScale = 1.0 / Math.sqrt(T);
    let mseSum = 0;

    for (let t = 0; t < T; t++) {
      const tr = this.trajectory[t];
      const disc = Math.pow(gamma, T - 1 - t);
      const target = clamp(terminalReward * disc, -0.98, 0.98);
      const nextVal = t + 1 < T ? this.trajectory[t + 1].val : clamp(terminalReward, -0.98, 0.98);
      const tdErr = gamma * nextVal - tr.val;
      const mcErr = target - tr.val;
      // 混合 55% 終局折現殘差 ＋ 45% 單步時序差分，兼顧長遠連招即時歸因與終局真實勝負！
      advantages[t] = clamp(0.55 * mcErr + 0.45 * tdErr, -1.5, 1.5);

      const err = target - tr.val;
      mseSum += err * err;
      const dRaw = err * (1.0 - tr.val * tr.val) * normScale;
      if (Math.abs(dRaw) < 1e-12) continue;

      for (let d = 0; d < D; d++) {
        const xd = tr.phi[d];
        if (xd !== 0) gW[d] += dRaw * xd;
      }
      for (let h = 0; h < H; h++) {
        const ah = tr.hAct[h];
        gV[h] += dRaw * ah;
        const dPre = dRaw * this.v[h] * (1.0 - ah * ah);
        if (Math.abs(dPre) > 1e-12) {
          gB[h] += dPre;
          const off = h * D;
          for (let d = 0; d < D; d++) {
            const xd = tr.phi[d];
            if (xd !== 0) gU[off + d] += dPre * xd;
          }
        }
      }
    }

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

    applyAscent(this.wLin, gW, this.mW, this.sW, 1.0, 3.5);
    applyAscent(this.v, gV, this.mV, this.sV, 0.75, 2.0);
    applyAscent(this.b, gB, this.mB, this.sB, 0.5, 1.5);
    applyAscent(this.U, gU, this.mU, this.sU, 0.65, 2.0);

    this.trajectory = [];
    return { advantages, mse: mseSum / T };
  }

  serialize() {
    return {
      name: this.name,
      D: this.D,
      H: this.H,
      stepUpdates: this.stepUpdates,
      wLin: Array.from(this.wLin),
      v: Array.from(this.v),
      b: Array.from(this.b),
      U: Array.from(this.U),
    };
  }

  loadSnapshot(snap) {
    if (!snap) return;
    this.stepUpdates = snap.stepUpdates || 0;
    if (snap.wLin) this.wLin.set(snap.wLin);
    if (snap.v) this.v.set(snap.v);
    if (snap.b) this.b.set(snap.b);
    if (snap.U) this.U.set(snap.U);
  }

  inspectWhiteBox(topK = 10) {
    const entries = [];
    for (let d = 0; d < this.D; d++) {
      entries.push({ idx: d, name: this.featureNames[d], weight: Number(this.wLin[d].toFixed(4)) });
    }
    return {
      name: this.name,
      stepUpdates: this.stepUpdates,
      topPositive: [...entries].sort((a, b) => b.weight - a.weight).slice(0, topK),
      topNegative: [...entries].sort((a, b) => a.weight - b.weight).slice(0, topK),
    };
  }
}

export class WhiteBoxV5ForesightBrain {
  constructor(side, seedBase = 9000) {
    this.side = side;
    this.gamesLearned = 0;
    this.macroHead = new ActorCriticWhiteBoxHead(`${side}_五代遠見戰略支柱`, V5_MACRO_FEATURE_NAMES, 12, seedBase + 5);
    this.mainHead = new ActorCriticWhiteBoxHead(`${side}_五代遠見戰術執行`, V5_MAIN_FEATURE_NAMES, 44, seedBase + 11);
    this.valueHead = new WhiteBoxValueHead(`${side}_五代遠見局面勝率`, V5_VALUE_FEATURE_NAMES, 16, seedBase + 17);
    this.initHead = new WhiteBoxPolicyHead(`${side}_五代遠見奪爭權`, V5_INIT_FEATURE_NAMES, 14, seedBase + 23);
    this.blankHead = new WhiteBoxPolicyHead(`${side}_五代遠見空白歸隊`, BLANK_FEATURE_NAMES, 6, seedBase + 37);
    this.battleHead = new WhiteBoxPolicyHead(`${side}_五代遠見山地野戰`, BATTLE_FEATURE_NAMES, 8, seedBase + 53);
  }

  onNewScenario() {
    this.macroHead.resetBaselineForNewScenario();
    this.mainHead.resetBaselineForNewScenario();
    this.initHead.resetBaselineForNewScenario();
    this.blankHead.resetBaselineForNewScenario();
    this.battleHead.resetBaselineForNewScenario();
  }

  resetEpisode() {
    this.macroHead.resetEpisode();
    this.mainHead.resetEpisode();
    this.valueHead.resetEpisode();
    this.initHead.resetEpisode();
    this.blankHead.resetEpisode();
    this.battleHead.resetEpisode();
  }

  updateFromEpisode(reward, opts = {}) {
    this.gamesLearned++;
    const lr = opts.lr ?? 0.017;
    const gamma = opts.gamma ?? 0.965;
    const entBeta = opts.entBeta ?? 0.014;
    const l2 = opts.l2 ?? 0.00025;

    const valRes = this.valueHead.updateAndComputeAdvantages(reward, { lr: lr * 0.85, gamma, l2 });
    const advs = valRes.advantages;
    const macroUp =
      advs.length > 0
        ? this.macroHead.updateFromAdvantages(advs, { lr: lr * 1.1, entBeta: entBeta * 1.1, l2 })
        : this.macroHead.updateFromEpisode(reward, { lr: lr * 1.1, gamma, entBeta: entBeta * 1.1, l2 });
    const mainUp =
      advs.length > 0
        ? this.mainHead.updateFromAdvantages(advs, { lr, entBeta, l2 })
        : this.mainHead.updateFromEpisode(reward, { lr, gamma, entBeta, l2 });

    return {
      value: valRes,
      macro: macroUp,
      main: mainUp,
      init: this.initHead.updateFromEpisode(reward, { lr: lr * 0.9, gamma, entBeta, l2 }),
      blank: this.blankHead.updateFromEpisode(reward, { lr: lr * 0.85, gamma, entBeta, l2 }),
      battle: this.battleHead.updateFromEpisode(reward, { lr: lr * 0.9, gamma, entBeta, l2 }),
    };
  }

  serialize() {
    return {
      side: this.side,
      version: "v2.2_foresight_gen5",
      gamesLearned: this.gamesLearned,
      macro: this.macroHead.serialize(),
      main: this.mainHead.serialize(),
      value: this.valueHead.serialize(),
      init: this.initHead.serialize(),
      blank: this.blankHead.serialize(),
      battle: this.battleHead.serialize(),
    };
  }

  loadSnapshot(snap) {
    this.gamesLearned = snap.gamesLearned || 0;
    if (snap.macro) this.macroHead.loadSnapshot(snap.macro);
    if (snap.main) this.mainHead.loadSnapshot(snap.main);
    if (snap.value) this.valueHead.loadSnapshot(snap.value);
    if (snap.init) this.initHead.loadSnapshot(snap.init);
    if (snap.blank) this.blankHead.loadSnapshot(snap.blank);
    if (snap.battle) this.battleHead.loadSnapshot(snap.battle);
  }

  describeWhiteBox() {
    return {
      side: this.side,
      gamesLearned: this.gamesLearned,
      macro: this.macroHead.inspectWhiteBox(12, 4),
      main: this.mainHead.inspectWhiteBox(24, 8),
      value: this.valueHead.inspectWhiteBox(10),
      init: this.initHead.inspectWhiteBox(12, 4),
      blank: this.blankHead.inspectWhiteBox(6, 2),
      battle: this.battleHead.inspectWhiteBox(10, 3),
    };
  }
}

export class WhiteBoxV5ForesightDualController extends WhiteBoxV2PsychDualController {
  constructor(v2Gen1Snapshot, v2Gen2ToMSnapshot, v2Gen3ToM2Snapshot, seed = 202888) {
    super(v2Gen1Snapshot, v2Gen2ToMSnapshot, v2Gen3ToM2Snapshot, seed);
    this.brains = {
      red: new WhiteBoxV5ForesightBrain("red", seed + 101),
      kmt: new WhiteBoxV5ForesightBrain("kmt", seed + 202),
    };
    // 純公開節奏與連招記憶（僅記錄己方公開執行過的動作序列，絕不碰敵方隱藏資訊！）
    this.nonMoveStreak = { red: 0, kmt: 0 };
    this.reconStreak = { red: 0, kmt: 0 };
    this.justHidHex = { red: null, kmt: null };
    this.distMapCache = new Map();
    this.chokepointCache = new Map();
  }

  resetMatchState() {
    super.resetMatchState();
    this.turnGuard.recalledBlankThisStreak = false;
    this.nonMoveStreak = { red: 0, kmt: 0 };
    this.reconStreak = { red: 0, kmt: 0 };
    this.justHidHex = { red: null, kmt: null };
  }

  // ==================== 快取圖論最短路徑與咽喉橋渡拓撲分析（純靜態公開地圖） ====================

  getMultiSourceDistMap(eng, side, targetHexes, brokenSet) {
    const brokenKey = brokenSet && brokenSet.size > 0 ? [...brokenSet].sort().join(",") : "";
    const goalKey = [...targetHexes].sort().join(",");
    const key = `${side}|${goalKey}|${brokenKey}`;
    if (this.distMapCache.has(key)) return this.distMapCache.get(key);

    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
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
        // 僅檢查地形與斷橋可通行性（嚴格公開拓撲）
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
    const DATA = globalThis.INTEL_GAME_DATA;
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

  // ==================== 純公開抽象盤面建構與 28 維勝率特徵萃取 ====================

  buildPublicAbstractState(eng, pub, side) {
    const oppSide = side === "red" ? "kmt" : "red";
    const DATA = globalThis.INTEL_GAME_DATA;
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

    const activeAirbases = new Set(
      (DATA.meta.airbases || []).filter((ab) => eng.isAirbaseActive(ab))
    );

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
    const helpers = globalThis.INTEL_HELPERS;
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

    // 計算我方在敵方咽喉格的卡位度與多軸展開度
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

    // 多軸線展開度：計算己方有算子佔領之相異格之間的平均空間離散度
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
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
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

    // 己方真身格平均厚霧保護度
    const myHiddenReals = abs.myCounters.filter((c) => c.isReal);
    let fogThickSum = 0;
    for (const rc of myHiddenReals) {
      const stackN = abs.myCounters.filter((c) => c.hex === rc.hex).length;
      fogThickSum += clamp((stackN - 1) / 3, 0, 1);
    }
    const avgFogThick = myHiddenReals.length > 0 ? fogThickSum / myHiddenReals.length : 0;

    // 本隊儲備彈藥充裕度
    let resSum = 0;
    let resCap = 0;
    for (const u of abs.myUnits) {
      resSum += u.blankReserve;
      resCap += u.blankCap;
    }

    // 高速傘完整度
    const myColors = [...new Set(abs.myUnits.map((u) => u.color))];
    let fastUmbrellaOk = 0;
    for (const col of myColors) {
      if (abs.myUnits.some((u) => u.color === col && !u.revealed && u.mp >= 5)) fastUmbrellaOk++;
    }

    const totalAirbases = (globalThis.INTEL_GAME_DATA.meta.airbases || []).length || 5;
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

  // ==================== 輕量公開狀態 2～3 步前瞻模擬器（嚴格零作弊） ====================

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
            abs.oppRevUnits.push({ id: "SIM_OPP", color: [...q.colors][0] || "red", hex: th, cubes: 5, mp: 4, isCmd: false, hasLeader: true });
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

  /**
   * 模擬對手在公開盤面 abs1 下最強的一拍反制（僅使用公開狀態＋心智預判，絕不作弊！）
   */
  simulateBestOpponentReply(eng, abs1, pred) {
    const abs2 = this.cloneAbs(abs1);
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    // 1) 若我方統帥或暴露主力落入敵打擊圈，優先模擬對手斬首／空襲／圍殲！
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

    // 2) 否則模擬對手推進其公開目標或對我高暴露格掃雷
    if (pred && pred.oppGoalThreat >= pred.oppReconThreat && abs2.oppGoals.length > 0) {
      const dMap = this.getMultiSourceDistMap(eng, abs2.oppSide, abs2.oppGoals, abs2.broken);
      let bestOpp = abs2.oppRevUnits[0] || null;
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

    // 3) 模擬對手掃雷我方最孤單的問號格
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
        // 單枚孤影（＋3 修正）極易被翻開！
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

  /**
   * 完整 2～3 步公開遠見推演：計算單步 ΔV1、二至三步前瞻淨增幅 ΔV_23、連招開窗訊號與人類可讀預想連招文字
   */
  evaluateCandidateForesight(eng, abs0, v0, f0RaceTurns, cand, side, pred, valueHead) {
    const abs1 = this.projectActionOnAbs(eng, abs0, cand, side, pred);
    const f1 = this.extractValueFeatures(eng, abs1);
    const v1 = valueHead.evaluate(f1.phi, false).val;
    const valDelta1 = v1 - v0;

    let bestLookaheadV = v1;
    let comboUnlocked = 0;
    let planText = "";

    // 分支甲：本拍「保留主動權」➔ 模擬我方第 2 步連招 ＋ 第 3 步轉移或敵反制！
    if (cand.keepsInit) {
      if (cand.kind === "recall_blank" && cand.recvUnitId) {
        const u = abs1.myUnits.find((x) => x.id === cand.recvUnitId);
        if (u && (u.revealed || u.blankReserve > 0)) {
          // 步二：立即以剛收回的空白執行「厚霧隱匿佈霧」
          const abs2 = this.projectActionOnAbs(eng, abs1, { kind: "hide", unitId: u.id }, side, pred);
          // 步三：立即帶霧撤離原格避險（模擬移出原格）
          const abs3 = this.cloneAbs(abs2);
          abs3.justHidHex = null;
          abs3.initSide = abs3.oppSide;
          const v3 = valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi, false).val;
          if (v3 >= bestLookaheadV) {
            bestLookaheadV = v3;
            comboUnlocked = u.revealed ? 1.0 : 0.6;
            planText = "預想三步連招：先示牌收空白 ➔ 下拍免骰厚霧蓋牌 ➔ 隨即帶霧轉移脫身";
          }
        }
      } else if (cand.kind === "hide" && cand.unitId) {
        const u = abs1.myUnits.find((x) => x.id === cand.unitId);
        if (u) {
          // 步二：蓋牌後立即帶霧移出原格 ➔ 步三：承受對手反制（此時對手已無法空襲或圍殲該隊！）
          const abs2 = this.cloneAbs(abs1);
          abs2.justHidHex = null;
          abs2.initSide = abs2.oppSide;
          const { abs2: abs3 } = this.simulateBestOpponentReply(eng, abs2, pred);
          const v3 = valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi, false).val;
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
            const v2 = valueHead.evaluate(this.extractValueFeatures(eng, abs2).phi, false).val;
            bestLookaheadV = Math.max(v1, v2);
            comboUnlocked = 0.9;
            planText = onGoal ? "預想連招：免骰亮出真身 ➔ 下拍立即宣告目標達標" : "預想連招：免骰翻真身 ➔ 緊接發動正面圍殲";
          }
        }
      }
    } else {
      // 分支乙：本拍交權／奪權／爭權 ➔ 模擬「步二對手最強公開反制 ➔ 步三我方順勢推進」
      const { abs2, oppReplyName } = this.simulateBestOpponentReply(eng, abs1, pred);
      const vAfterOpp = valueHead.evaluate(this.extractValueFeatures(eng, abs2).phi, false).val;

      // 若我方本動推進目標或卡橋，模擬步三續進一拍，讓 2～3 步前瞻真正看見長距離行軍與卡位價值！
      let v3 = vAfterOpp;
      if (cand.kind === "move" && f1.race.myMinTurns <= 0.35) {
        const abs3 = this.projectActionOnAbs(eng, abs2, { kind: "objective" }, side, pred);
        v3 = Math.max(vAfterOpp, valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi, false).val);
        comboUnlocked = 0.95;
        planText = `預想連招：大踏步搶進目標格 ➔ 頂住「${oppReplyName}」後下拍亮牌衝線`;
      } else if (cand.kind === "move" && f1.race.myMinTurns < f0RaceTurns - 0.15) {
        const abs3 = this.cloneAbs(abs2);
        abs3.initSide = side;
        // 模擬步三續朝目標推進一拍之收斂勢能
        const dMap = abs3.myGoals.length > 0 ? this.getMultiSourceDistMap(eng, side, abs3.myGoals, abs3.broken) : null;
        if (dMap && abs3.myUnits.length > 0) {
          const leadU = abs3.myUnits.reduce((best, u) => ((dMap.get(u.hex) ?? 99) < (dMap.get(best.hex) ?? 99) ? u : best), abs3.myUnits[0]);
          const HEXES = globalThis.INTEL_GAME_DATA.hexes;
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
        v3 = Math.max(vAfterOpp, valueHead.evaluate(this.extractValueFeatures(eng, abs3).phi, false).val);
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

  // ==================== 增補三大空間遠見佈局行軍候選 ====================

  appendV5SpatialMoves(cands76, eng, pub, side, pred3, abs0, rng) {
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;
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
      const byHex = new Map();
      for (const c of colCounters) {
        if (!byHex.has(c.hex)) byHex.set(c.hex, []);
        byHex.get(c.hex).push(c);
      }

      // (1) 【佈霧脫身機動】：剛於 justHidHex 隱匿佈霧後，立即把該格問號整疊移入山霧或朝目標轉移！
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

      // (2) 【卡橋封喉機動】：派問號堆疊搶佔敵軍衝線必經之最高樞紐度橋渡或隘口！
      if (topChokes.length > 0) {
        const plans = [];
        let destChoke = null;
        for (const [hx, grp] of byHex.entries()) {
          let bestC = null;
          let bestD = 99;
          for (const ch of topChokes) {
            if (ch === hx) continue;
            const d = helpers.hexDistance(hx, ch);
            if (d < bestD) {
              bestD = d;
              bestC = ch;
            }
          }
          if (bestC && bestD <= budget + 3) {
            const p = this.bfsShortestPath(eng, side, col, isSec, hx, bestC, budget);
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

      // (3) 【兩翼展開機動】：當有多格同色問號時，讓不同格分指不同目標或不同翼側，形成多軸夾擊！
      const hexKeys = [...byHex.keys()];
      if (hexKeys.length >= 2 && myGoals.length + topChokes.length >= 2) {
        const pool = [...new Set([...myGoals, ...topChokes])];
        const plans = [];
        let firstDest = null;
        hexKeys.forEach((hx, idx) => {
          const tgt = pool[idx % pool.length];
          if (tgt && tgt !== hx) {
            const p = this.bfsShortestPath(eng, side, col, isSec, hx, tgt, budget);
            if (p.length > 0) {
              if (!firstDest) firstDest = p[p.length - 1];
              for (const c of byHex.get(hx)) plans.push({ tokenId: c.id, path: [...p] });
            }
          }
        });
        if (plans.length > 0 && firstDest) {
          extra.push({
            kind: "move",
            moveTag: "兩翼展開",
            label: `行軍(${col}/兩翼展開):${plans.length}枚@${firstDest}`,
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

  // ==================== 90 維遠見候選建構 ＋ 兩階段分層支柱向量建構 ====================

  enumerateV5ForesightCandidates(eng, pub, side, rng) {
    const { candidates: cands76Raw, prediction: pred3 } = this.enumerateV2PsychMainCandidates(eng, pub, side, rng);
    const abs0 = this.buildPublicAbstractState(eng, pub, side);
    const f0 = this.extractValueFeatures(eng, abs0);
    const brain = this.brains[side];
    const v0 = brain.valueHead.evaluate(f0.phi, false).val;

    // 補齊現有 76 維候選的中繼欄位（供輕量前瞻模擬器識別單位與目標格，100% 公開資訊）
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const enrichedBase = cands76Raw.map((c) => {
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
      const skillMeta = c.leaderName ? globalThis.INTEL_GAME_DATA.leaders[c.leaderName] : null;
      return {
        ...c,
        targetHex,
        unitId,
        recvUnitId,
        edgeKey: edgeMatch ? edgeMatch[1] : null,
        skillType: skillMeta ? skillMeta.skillType : null,
        isAirbaseAssault: Boolean(c.kind === "engage" && c.features && c.features[43] > 0.5),
      };
    }).filter((c) => {
      // 1) 過濾無意義空轉保權動作（保權連段最多 2 步鋪墊，第 3 步必須執行實質機動／交戰／掃雷！）
      if (c.keepsInit && this.turnGuard.keepStreak >= 2) return false;
      // 2) 防止無意義把場上疑兵吸光：僅當接收縱隊暴露或零儲備且同格孤單、且本連段未收過空白時，才列為備霧動作！
      if (c.kind === "recall_blank") {
        if (this.turnGuard.recalledBlankThisStreak) return false;
        const ru = abs0.myUnits.find((u) => u.id === c.recvUnitId);
        if (!ru) return false;
        if (ru.revealed) return true;
        const sameHexStack = abs0.myCounters.filter((x) => x.hex === ru.hex).length;
        return ru.blankReserve === 0 && sameHexStack <= 1;
      }
      // 3) 防止無意義在空地暴露自己：主動翻開真身僅在同格有敵明牌（馬上圍殲）或位於目標／無守軍機場格（馬上達標控城）時列為戰術連招！
      if (c.kind === "flip_real") {
        const u = abs0.myUnits.find((x) => x.id === c.unitId);
        if (!u) return false;
        const hasEnemyRevHere = abs0.oppRevUnits.some((e) => e.hex === u.hex);
        const onGoalOrAir = abs0.myGoals.includes(u.hex) || abs0.activeAirbases.has(u.hex);
        return hasEnemyRevHere || onGoalOrAir;
      }
      // 4) 防止偵察兵空地空轉或對「已全部掛有情報標記之敵格」反覆來回乒乓洗拍！
      if (c.kind === "scout") {
        if (c.keepsInit) {
          const curScouts = (pub.scouts && pub.scouts[side] && pub.scouts[side].length) || 0;
          if (curScouts >= (pub.scoutCap || 2)) return false;
        } else if (c.targetHex) {
          const enOnHex = pub.enemyCountersPublic.filter((ec) => ec.hex === c.targetHex);
          const alreadyHasMyScout = (pub.scouts && pub.scouts[side] || []).some((s) => s.hex === c.targetHex);
          if (alreadyHasMyScout || (enOnHex.length > 0 && enOnHex.every((ec) => ec.intel))) return false;
        }
      }
      // 5) 只要場上還有任何其他實質行動，不把消極讓權塞進獨立支柱灌水
      if (c.kind === "handover") return false;
      return true;
    });
    const filtered76 = enrichedBase.length > 0 ? enrichedBase : cands76Raw;

    const all76 = this.appendV5SpatialMoves(filtered76, eng, pub, side, pred3, abs0, rng);
    const chokes =
      abs0.oppGoals.length > 0 ? this.getBridgeChokepointHexes(eng, abs0.oppSide, abs0.oppGoals, abs0.broken) : new Map();

    const myColors = [...new Set(abs0.myUnits.map((u) => u.color))];
    const colorsLackingFastUmbrella = new Set(
      myColors.filter((col) => !abs0.myUnits.some((u) => u.color === col && !u.revealed && u.mp >= 5))
    );

    const nonMoveNorm = clamp(this.nonMoveStreak[side] / 4.0, 0, 1);
    const reconStreakNorm = clamp(this.reconStreak[side] / 3.0, 0, 1);

    // 計算每個候選的 14 維空間＋連招＋2～3 步遠見前瞻特徵（76 ➔ 90 維）
    const cands90 = all76.map((c) => {
      const x = new Float64Array(V5_MAIN_FEATURE_NAMES.length);
      x.set(c.features, 0);

      const fore = this.evaluateCandidateForesight(eng, abs0, v0, f0.race.myMinTurns, c, side, pred3, brain.valueHead);
      const raceMyGain = clamp((f0.race.myMinTurns - fore.f1.race.myMinTurns) / 2.5, -1, 1);
      const raceOppDelay = clamp((fore.f1.race.oppMinTurns - f0.race.oppMinTurns) / 2.5, -1, 1);
      const chokeGain = clamp(fore.f1.race.chokeCtrl - f0.race.chokeCtrl, -1, 1);
      const spreadGain = clamp(fore.f1.race.spread - f0.race.spread, -1, 1);
      const dangerDrop = clamp((f0.myDangerCnt - fore.f1.myDangerCnt) / Math.max(1, abs0.myUnits.length), -1, 1);

      // F76: 空間競速縮短我方步數
      x[76] = raceMyGain;
      // F77: 空間卡位拉長敵方步數或阻斷咽喉
      x[77] = clamp(raceOppDelay + (c.kind === "destroy_bridge" || c.isChokeMove ? 0.45 : 0), -1, 1);
      // F78: 咽喉橋渡扼守
      x[78] = clamp(chokeGain + (c.targetHex ? (chokes.get(c.targetHex) || 0) * 0.5 : 0), 0, 1);
      // F79: 多軸展開度
      x[79] = clamp(spreadGain + (c.isFlankSpread ? 0.45 : 0), -1, 1);
      // F80: 化解己方暴露危險時間窗
      x[80] = clamp(dangerDrop + (c.kind === "hide" && f0.myDangerCnt > 0 ? 0.55 : 0), -1, 1);
      // F81: 打破原地停滯節奏（移動為正，連續原地非移動動作為負）
      if (nonMoveNorm > 0) {
        x[81] = c.kind === "move" ? nonMoveNorm : c.kind === "engage" || c.kind === "objective" ? 0 : -nonMoveNorm * 0.6;
      }
      // F82: 連招步一（為暴露或零儲備主力示牌回收空白備妥再隱匿彈藥）
      if (c.kind === "recall_blank" && c.recvUnitId) {
        const ru = abs0.myUnits.find((u) => u.id === c.recvUnitId);
        if (ru && (ru.revealed || ru.blankReserve === 0)) x[82] = ru.revealed ? 1.0 : 0.6;
      }
      // F83: 連招步二（攜帶本隊空白儲備將暴露真身翻回問號面重張厚霧）
      if (c.kind === "hide" && c.unitId) {
        const hu = abs0.myUnits.find((u) => u.id === c.unitId);
        if (hu) {
          if (hu.revealed && hu.blankReserve >= 1) x[83] = 1.0;
          else if (hu.revealed) x[83] = 0.35;
          else if (hu.blankReserve >= 1) x[83] = 0.5;
        }
      }
      // F84: 連招步三（剛完成隱匿佈霧後立刻帶霧脫離原格金蟬脫殼）
      if (c.kind === "move" && (c.isPostHideEscape || (this.justHidHex[side] && fore.abs1.justHidHex === null))) {
        x[84] = 1.0;
      }
      // F85: 高速移動傘佈局連招
      if (c.kind === "split" && c.unitId) {
        const su = abs0.myUnits.find((u) => u.id === c.unitId);
        if (su && colorsLackingFastUmbrella.has(su.color)) x[85] = 0.9;
      } else if (c.kind === "hide" && c.unitId) {
        const hu = abs0.myUnits.find((u) => u.id === c.unitId);
        if (hu && hu.revealed && hu.mp >= 5 && colorsLackingFastUmbrella.has(hu.color)) x[85] = 1.0;
      }
      // F86: 連續重複掃雷疲勞感測
      if ((c.kind === "recon" || c.kind === "air_recon" || c.kind === "infiltrate") && reconStreakNorm > 0) {
        x[86] = reconStreakNorm;
      }
      // F87..F89: 白箱 2～3 步遠見前瞻訊號（前 40 局平滑暖機，避免未訓練評論家雜訊干擾！）
      const valWarmup = clamp(brain.gamesLearned / 40.0, 0, 1);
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

    // 為每個「當前可用之戰略支柱」建構 24 維平等競爭特徵向量！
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
        const sc = brain.mainHead.scoreOne(c.features).logit;
        if (sc > bestTacLogit) bestTacLogit = sc;
      }

      const mx = new Float64Array(V5_MACRO_FEATURE_NAMES.length);
      mx[p] = 1.0;
      mx[5] = clamp(bestVal1);
      mx[6] = clamp(bestLook);
      mx[7] = clamp(bestCombo, 0, 1);
      mx[8] = Math.tanh(bestTacLogit * 0.5);
      // 關鍵修復：將 9..23 局勢驅動特徵精準綁定至對應戰略支柱，避免常數特徵在機率對決中梯度互相抵消為零！
      mx[9] = p === 0 ? clamp(-f0.phi[4], -0.5, 1) : 0; // 空間競速落後 ➔ 機動佈局
      mx[10] = p === 1 ? clamp(f0.phi[7] + f0.phi[9] * 0.8, 0, 1) : 0; // 己方主力或統帥暴露遇險 ➔ 隱匿佈霧
      mx[11] = p === 1 ? f0.myNearWipe : 0; // 己方瀕臨全色清場 ➔ 隱匿佈霧
      mx[12] = p === 1 && hasBlankComboReady ? 1.0 : 0.0; // 暴露隊待補空白再蓋霧連招 ➔ 隱匿佈霧
      mx[13] = p === 0 && this.justHidHex[side] ? 1.0 : 0.0; // 剛蓋牌待轉移脫身 ➔ 機動佈局金蟬脫殼
      mx[14] = p === 0 ? nonMoveNorm : 0; // 己方連續原地停滯 ➔ 機動佈局
      mx[15] = p === 3 ? reconStreakNorm : 0; // 連續重複掃雷疲勞度 ➔ 情報掃雷
      mx[16] = p === 2 ? oppExposedCanStrike : 0; // 敵暴露可圍殲空襲 ➔ 圍殲達標
      mx[17] = p === 3 ? f0.oppNearWipe : 0; // 敵瀕臨全色清場破霧窗口 ➔ 情報掃雷
      mx[18] = p === 2 && hasImmediateGoal ? 1.0 : 0.0; // 本拍具立即亮牌達標或攻機場機會 ➔ 圍殲達標
      mx[19] = p === 0 || p === 4 ? pred3.oppGoalThreat : 0; // 預判敵衝目標 ➔ 機動卡位或工程斷橋
      mx[20] = p === 1 ? pred3.oppCombatThreat : 0; // 預判敵圍殲斬首 ➔ 隱匿佈霧護帥
      mx[21] = p === 1 || p === 0 ? pred3.oppReconThreat : 0; // 預判敵大舉掃雷 ➔ 疊霧隱匿或機動轉移
      mx[22] = (p === 4 || p === 1) && colorsLackingFastUmbrella.size > 0 ? 1.0 : 0.0; // 缺高速傘 ➔ 拆分或蓋回輕裝
      mx[23] = p === 0 ? f0.phi[24] : p === 2 ? f0.phi[24] * 0.6 : 0; // 中後盤決勝推進緊迫度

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

  // ==================== 27 維遠見奪爭權決策 ====================

  stepInitiative(eng, temp, record) {
    const st = eng.state;
    const p = st.pendingInitiative;
    if (!p) return { ok: false };
    const HEXES = globalThis.INTEL_GAME_DATA.hexes;
    const helpers = globalThis.INTEL_HELPERS;

    const side = p.kind === "VforI" ? (p.activeSide === "red" ? "kmt" : "red") : p.deciderSide;
    const pub = eng.getPublicSnapshot(side);
    const pred3 = this.predictGen3OpponentFromPublic(eng, pub, side);
    const abs0 = this.buildPublicAbstractState(eng, pub, side);
    const f0 = this.extractValueFeatures(eng, abs0);
    const brain = this.brains[side];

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

    const baitId = this.activeBaitUnitId[side];
    const baitUnit = baitId ? living.find((u) => u.id === baitId) : null;
    const baitSprung = baitUnit && baitUnit.revealed ? 1 : 0;
    if (baitSprung) this.activeBaitUnitId[side] = null;

    const loneRealNearGoal = myTargets.some((th) =>
      pub.friendlyCounters.some((c) => c.isReal && helpers.hexDistance(c.hex, th) <= 1)
    )
      ? 1
      : 0;
    const oppHot0 = pred3.topHotspotHexes[0];
    const oppChasingPureBlank =
      oppHot0 &&
      pub.friendlyCounters.some((c) => c.hex === oppHot0 && !c.isReal) &&
      !pub.friendlyCounters.some((c) => c.hex === oppHot0 && c.isReal)
        ? 1
        : 0;

    // 新增 3 維遠見奪爭權感測（24..26）
    const myImmediateCombo = f0.race.myMinTurns <= 0.5 || f0.phi[10] > 0.5 || f0.phi[8] > 0.5 ? 1 : 0;
    const { abs2: oppFreeAbs } = this.simulateBestOpponentReply(eng, abs0, pred3);
    const vNow = brain.valueHead.evaluate(f0.phi, false).val;
    const vOppFree = brain.valueHead.evaluate(this.extractValueFeatures(eng, oppFreeAbs).phi, false).val;
    const dangerIfYield = clamp(vNow - vOppFree + f0.phi[7] * 0.5 + f0.phi[9] * 0.6, 0, 1);
    const raceBehind = clamp(-f0.phi[4], 0, 1);

    if (p.kind === "VforI") {
      const justSplit = String(p.reason || "").includes("拆分");
      const mkV = (spendEv) => {
        const x = new Float64Array(V5_INIT_FEATURE_NAMES.length);
        if (spendEv) {
          x[2] = 1;
          x[6] = oppNearGoal;
          x[10] = evN;
          x[11] = inFog;
          x[12] = justSplit ? 1 : 0;
          x[13] = -leadN;
          x[14] = myCmdExp;
          x[15] = oppCmdExp;
          x[16] = pred3.oppGoalThreat;
          x[17] = pred3.oppCombatThreat;
          x[19] = pred3.cmdDangerScore;
          x[20] = clamp(pred3.oppReconThreat + 0.5 * pred3.oppGoalThreat, 0, 1);
          x[22] = baitSprung;
          x[23] = loneRealNearGoal;
          x[24] = myImmediateCombo;
          x[25] = dangerIfYield;
          x[26] = raceBehind;
        } else {
          x[4] = 1;
          x[5] = failN;
          x[13] = leadN;
          x[18] = clamp(1 - pred3.oppGoalThreat - pred3.oppCombatThreat, 0, 1);
          x[21] = oppChasingPureBlank;
        }
        return x;
      };
      const cands = [{ features: mkV(false), exec: () => eng.resolveVforI({ spendEvasive: false }) }];
      if (evUnit) cands.push({ features: mkV(true), exec: () => eng.resolveVforI({ spendEvasive: true }) });
      brain.initHead.select(cands, eng.rng, temp, record).candidate.exec();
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
      const x = new Float64Array(V5_INIT_FEATURE_NAMES.length);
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
        x[16] = pred3.oppGoalThreat;
        x[17] = pred3.oppCombatThreat;
        x[19] = pred3.cmdDangerScore;
        x[20] = clamp(pred3.oppReconThreat + 0.5 * pred3.oppGoalThreat, 0, 1);
        x[22] = baitSprung;
        x[23] = loneRealNearGoal;
        x[24] = myImmediateCombo;
        x[25] = dangerIfYield;
        x[26] = raceBehind;
      } else {
        x[1] = 1;
        x[13] = leadN;
        x[18] = clamp(1 - pred3.oppGoalThreat - pred3.oppCombatThreat, 0, 1);
        x[21] = oppChasingPureBlank;
      }
      return x;
    };

    const cands = [
      {
        features: mkS(false, false, false),
        exec: () => {
          const evTgt = living.length > 0 ? living[Math.floor(eng.rng() * living.length)].id : null;
          eng.resolveSI(false, evTgt);
        },
      },
      { features: mkS(true, false, false), exec: () => eng.resolveSI(true, null, { spendEvasive: false }) },
    ];
    if (evUnit) cands.push({ features: mkS(true, true, false), exec: () => eng.resolveSI(true, null, { spendEvasive: true }) });
    const canLin = side === "red" && eng.canUseLeaderSkill("red", "林彪");
    const canDie6 =
      (side === "red" && eng.canUseLeaderSkill("red", "朱德")) ||
      (side === "kmt" && eng.canUseLeaderSkill("kmt", "吳奇偉"));
    if (canLin || canDie6) {
      cands.push({
        features: mkS(true, false, true),
        exec: () => eng.resolveSI(true, null, { useLinBiao: canLin, useDieTo6: !canLin && canDie6 }),
      });
    }
    brain.initHead.select(cands, eng.rng, temp, record).candidate.exec();
    return { ok: true, action: "si" };
  }

  // ==================== 兩階段分層主決策（戰略支柱頭 ➔ 戰術執行頭） ====================

  step(eng, temp = 1.0, record = true) {
    const st = eng.state;
    if (!st || st.ended) return { ok: false, reason: "ended" };

    if (st.battle) return this.stepBattle(eng, temp, record);
    if (st.pendingBlankReturn) return this.stepBlankReturn(eng, temp, record);
    if (st.pendingInitiative) return this.stepInitiative(eng, temp, record);

    const side = st.initiative;
    const oppSide = side === "red" ? "kmt" : "red";
    if (this.turnGuard.lastInitiative !== side) {
      this.turnGuard.lastInitiative = side;
      this.turnGuard.keepStreak = 0;
      this.turnGuard.toggledUnitIds.clear();
      this.turnGuard.scoutRelocatedThisStreak = false;
      this.turnGuard.recalledBlankThisStreak = false;
    }

    const pub = eng.getPublicSnapshot(side);
    const { pillarCands, prediction, valPhi0, abs0 } = this.enumerateV5ForesightCandidates(eng, pub, side, eng.rng);
    const brain = this.brains[side];

    // 同步記錄局面勝率評估軌跡（取得精準步號 valStepIdx，確保演員－評論家嚴格對齊！）
    const valStepIdx = brain.valueHead.trajectory.length;
    if (record) brain.valueHead.evaluate(valPhi0, true);

    // 精準「最大值池化」兩階段分層決策：
    //  - 徹底消除候選數量淹沒（22 個行軍與 1 個蓋牌在 0.0000 初始權重下完全平等），
    //  - 絕不像 -ln|A_p| 平均池化那樣懲罰多選項支柱的王牌動作（每個支柱以最強單招 m_p 參與一對一競爭！）。
    const effTemp = Math.max(0.2, temp);
    const invMacroT = 1.0 / effTemp;
    const invInnerT = 1.0 / Math.max(0.18, effTemp * 0.65);

    const P = pillarCands.length;
    const pXs = new Array(P);
    const pHActs = new Array(P);
    const pTotalLogits = new Float64Array(P);
    const innerEvalByPillar = new Array(P);
    let maxPScaled = -Infinity;

    for (let i = 0; i < P; i++) {
      const pc = pillarCands[i];
      pXs[i] = pc.features;
      const mOut = brain.macroHead.scoreOne(pc.features);
      pHActs[i] = mOut.hAct;

      const list = pc.candidates;
      const L = list.length;
      const xs = new Array(L);
      const hActs = new Array(L);
      const logits = new Float64Array(L);
      let bestInnerLogit = -Infinity;
      for (let j = 0; j < L; j++) {
        xs[j] = list[j].features;
        const tOut = brain.mainHead.scoreOne(list[j].features);
        logits[j] = tOut.logit;
        hActs[j] = tOut.hAct;
        if (tOut.logit > bestInnerLogit) bestInnerLogit = tOut.logit;
      }
      innerEvalByPillar[i] = { list, xs, hActs, logits, bestInnerLogit };

      // 支柱總分 ＝ 24 維支柱戰略偏好 ＋ 該支柱最優單招戰術分 m_p（無候選個數偏見！）
      const tot = mOut.logit + bestInnerLogit;
      pTotalLogits[i] = tot;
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
    const chosenPillar = pillarCands[chosenPillarIdx];
    const inn = innerEvalByPillar[chosenPillarIdx];
    const L = inn.list.length;
    const innerProbs = new Float64Array(L);
    let sumIn = 0;
    for (let j = 0; j < L; j++) {
      const e = Math.exp((inn.logits[j] - inn.bestInnerLogit) * invInnerT);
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
    const chosen = inn.list[chosenInnerIdx];

    if (record) {
      if (P > 1) brain.macroHead.recordExternalSelection(pXs, pHActs, pProbs, chosenPillarIdx, effTemp, valStepIdx);
      if (L > 1) {
        brain.mainHead.recordExternalSelection(
          inn.xs,
          inn.hActs,
          innerProbs,
          chosenInnerIdx,
          Math.max(0.18, effTemp * 0.65),
          valStepIdx
        );
      }
    }

    // 更新純公開節奏與連招記憶
    if (chosen.kind === "move") {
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
      if (chosen.kind === "hide" && chosen.unitId) {
        const hu = abs0.myUnits.find((u) => u.id === chosen.unitId);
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

    let predEval = null;
    const prevOppPred = this.lastPredictionByObserver[oppSide];
    if (prevOppPred) {
      predEval = {
        predictorSide: oppSide,
        predictedMacro: prevOppPred.topMacroIdx,
        actualMacro,
        hitTop1: actualMacro === prevOppPred.topMacroIdx,
        hitTop3: prevOppPred.top3Macros.includes(actualMacro),
      };
      this.lastPredictionByObserver[oppSide] = null;
    }
    this.lastPredictionByObserver[side] = prediction;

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
    let failedExec = false;
    if (!res || !res.ok) {
      failedExec = true;
      eng.handoverInitiative("五代遠見白箱回退移交主動權");
    }
    return {
      ok: true,
      failedExec,
      failMsg: failedExec && res ? res.msg : "",
      side,
      pillar: chosenPillar.pillar,
      pillarName: chosenPillar.pillarName,
      kind: chosen.kind,
      label: chosen.label,
      moveTag: chosen.moveTag || "",
      psychKind: chosen.psychKind || null,
      isChokeMove: Boolean(chosen.isChokeMove),
      isPostHideEscape: Boolean(chosen.isPostHideEscape),
      isFlankSpread: Boolean(chosen.isFlankSpread),
      comboUnlocked: chosen.foresight ? chosen.foresight.comboUnlocked : 0,
      planText: chosen.foresight ? chosen.foresight.planText : "",
      predEval,
    };
  }
}
