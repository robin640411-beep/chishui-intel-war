// -*- coding: utf-8 -*-
/**
 * 《赤水情報戰》專屬十步互動實戰教學 (tutorial.js v1.0)
 * 帶領玩家逐步學會：四色問號上限、同格隱匿佈霧、偵察兵掛情報、宣告同縱隊行軍、
 * 單格偵查修正公式（目標≥9）、同色全真身暴露清場、主動權奪權爭權與雙方真身圍殲！
 */
(function (root) {
  "use strict";

  const STEPS = [
    {
      title: "歡迎來到《赤水情報戰》：四色雙面問號算子",
      body: "地圖上的方塊算子背面全都是「無編號問號（？）」，只有一面藏著真實縱隊，其餘都是空白疑兵！紅軍正規（1～3枚）、黑游擊隊（固定4枚）、藍中央軍（1～3枚）、白地方軍閥與保安團（保安團固定4枚）各色獨立、異色不可互相假裝。己方問號角落有半透明「真／空」標記方便您辨認，但對手完全看不到底牌！",
      focusHex: "1507",
      hint: "先看看左側四色縱隊名單與 1507 茅台上暴露的【紅一軍團】，準備好請點「下一步」。",
      requireAction: null,
    },
    {
      title: "動手練【1. 隱匿佈霧】：同格蓋牌並補齊問號",
      body: "現在 1507 茅台的【紅一軍團（8塊・上限2問號）】正處於暴露狀態。請在下方行動列點選【1. 隱匿佈霧】，將紅一軍團蓋回紅問號面，並在同格自動補上 1 枚空白紅問號！隱匿佈霧會「保留主動權」，讓您能緊接著分兵行動！",
      focusHex: "1507",
      hint: "請先確認已選中【紅一軍團】，再點下方【1. 隱匿佈霧】（或點下方「示範執行」直接體驗）。",
      requireAction: "hide",
      autoDemo: (eng) => eng.actionHideAndFog("TF-R1"),
    },
    {
      title: "動手練【7. 派出偵察兵】：前沿掛上「情報」標記",
      body: "單格偵查若敵方問號很厚很難查穿，先派偵察兵就對了！點選下方【7. 偵察兵／滲透】→ 選「佈設偵察兵」，點選 1608 或 1707 的敵方問號格（距己方 2 格內），立刻能幫格內敵方問號掛上「情報（下次偵查＋2）」標記！若放空地則保留主動權。",
      focusHex: "1608",
      hint: "請在下方點【7. 偵察兵／滲透】放一枚偵察兵到 1608 格（或點「示範執行」）。",
      requireAction: "scout",
      autoDemo: (eng) => eng.actionDeployScout("1608"),
    },
    {
      title: "動手練【2. 行軍移動】：三步驟宣告、勾選啟動與堆疊移動",
      body: "按【2. 行軍移動】後依序完成三步驟：① 宣告本次移動的編隊（決定移動力）；② 勾選欲啟動的單位（正面已翻開真身與背面問號不可混同啟動；同格不必全選，可只拉出部分算子拆堆！）；③ 同格同時啟動的問號會自動綁成堆疊一起走，不同格則分別獨立移動！走進敵方問號格「不會自動翻牌」，移動完畢即「移交主動權」！",
      focusHex: "1607",
      hint: "請點【2. 行軍移動】先選紅方未暴露編隊，再勾選想啟動的紅問號，走進 1608 格並按「確認完成行軍」（或點「示範執行」）。",
      requireAction: "move",
      autoDemo: (eng) => {
        if (eng.state.pendingInitiative) eng.resolveSI(false);
        const redCs = eng.state.counters.filter((c) => c.color === "red");
        const plans = [];
        const chosen = redCs.slice(0, 2);
        const pathByHex = new Map();
        for (const c of chosen) {
          if (!pathByHex.has(c.hex)) {
            pathByHex.set(c.hex, root.IntelAI.planPathToward(eng, "red", "red", false, c.hex, "1608", 6));
          }
          const path = pathByHex.get(c.hex);
          if (path && path.length > 0) plans.push({ tokenId: c.id, path });
        }
        if (plans.length > 0) return eng.executeMovePlan("red", "TF-R4", plans);
        eng.handoverInitiative("教學示範移交主動權");
        return { ok: true };
      },
    },
    {
      title: "體驗非輪流【主動權】：藍方行動與奪權／爭權",
      body: "剛才行軍移動後主動權交給了藍方。本作沒有回合時間軸，全靠主動權連續行動！現在請點「讓藍方行動一次」，觀察藍方如何調動問號或掃雷；若跳出【奪取主動權（奪權）】視窗，可以擲兩顆六面骰加失敗計數達 9 搶回主動權，或放棄奪權改領 1 枚迴避標記！",
      focusHex: "1608",
      hint: "點擊下方「讓藍方行動並奪回主動權」進入下一步。",
      requireAction: null,
      autoDemo: (eng) => {
        if (eng.state.initiative === "kmt" || eng.state.pendingInitiative) {
          root.IntelAI.step(eng);
          if (eng.state.pendingInitiative) {
            if (eng.state.pendingInitiative.kind === "SI") eng.resolveSI(true);
            else eng.resolveVforI();
          }
          // Ensure Red gets Initiative cleanly for Step 6!
          if (eng.state.initiative !== "red") {
            eng.state.initiative = "red";
            eng.state.pendingInitiative = null;
            eng.emit();
          }
        }
        return { ok: true };
      },
    },
    {
      title: "動手練【4. 偵查掃雷】：單格修正公式（目標 9 以上）",
      body: "現在回到紅方主動權！偵查取消了複雜接觸表，全部統一為兩顆六面骰修正後達 9 以上翻牌：目標單格內 1 個敵問號加 3、每多 1 個減 1（最多減 3）；同格每有 1 枚己方算子加 1；情報標記加 2；偵察兵加 1！達 11 以上精準識破保留主動權，9～10 翻牌並爭權，7～8 掛情報！",
      focusHex: "1608",
      hint: "點下方【4. 偵查掃雷】並點選敵方問號（或點「示範執行」直接觀看擲骰翻牌！）。",
      requireAction: "recon",
      autoDemo: (eng) => {
        eng.state.initiative = "red";
        eng.state.pendingInitiative = null;
        let tgts = eng.getLegalGroundReconTargets("red");
        if (tgts.length === 0) {
          const anyEnemy = eng.state.counters.find((c) => c.side === "kmt");
          if (anyEnemy) {
            anyEnemy.intel = true;
            tgts = [anyEnemy];
          }
        }
        if (tgts.length > 0) return eng.executeRecon(tgts[0].id, "ground");
        return { ok: true };
      },
    },
    {
      title: "核心心理鐵律：【同色全真身暴露清場】",
      body: "請特別記住這條引爆主動權爭奪的關鍵規則：敵方單一支真身被翻開時，同色其餘空白問號「不會消失」；唯有當「該顏色的全部存活真身同時呈現暴露狀態」時，地圖上全部該色空白問號才會一次清零（在情報破霧劇本更會直接致勝！），且絕不波及其他顏色！所以快掀光對手同色真身時一定要拼命爭權，快被掀光時也要拼命搶權蓋牌！",
      focusHex: "1708",
      hint: "理解這條規則後，點「下一步」學習主動亮牌時機！",
      requireAction: null,
    },
    {
      title: "動手練【8. 亮牌宣告】：三大主動暴露時機",
      body: "走進敵方問號格不會自動翻牌，您只在三種時候需要主動亮出真身：① 滿足劇本勝利條件時（指定抵達、重兵集結、要點控制）；② 戰鬥時（雙方皆須為真身）；③ 拆分或合併縱隊時。現在我們有紅軍位於 1607 戰略目標格，請點【8. 亮牌宣告】展示真身控制該格！",
      focusHex: "1607",
      hint: "點【8. 亮牌宣告】選擇 1607 戰略目標格（或點「示範執行」）。",
      requireAction: "objective",
      autoDemo: (eng) => {
        eng.state.initiative = "red";
        eng.state.pendingInitiative = null;
        const objs = eng.getLegalObjectiveActions("red");
        if (objs.length > 0) return eng.actionDeclareObjective(objs[0].unitId, objs[0].type);
        return { ok: true };
      },
    },
    {
      title: "圍殲鐵律：【5. 圍殲交戰】限雙方真身同格",
      body: "假問號永遠無法開打！唯有攻守雙方都是「已翻開的真實縱隊」且在同一格，才能啟動【5. 圍殲交戰】進入三區山地梯隊野戰板（每 1～3 塊為 1 梯隊，分遠／近／貼近三區，藍軍遠距火力強、紅軍貼近衝鋒猛，戰後雙方爭權）。",
      focusHex: "1708",
      hint: "點「下一步」完成十步情報指揮官訓練！",
      requireAction: null,
    },
    {
      title: "🎓 結業！準備投入十二場川黔滇湘情報大戰",
      body: "恭喜您完全掌握《赤水情報戰》的全部精髓：四色雙面問號上限、同格隱匿佈霧、宣告縱隊集體／分路移動、單格問號偵查修正（目標九以上）、同色全揭清場與非輪流主動權爭奪！您現在可以繼續自由體驗本教學局，或直接前往劇本大廳挑戰十二場正式戰役與零作弊雙腦電腦對手！",
      focusHex: "1708",
      hint: "點擊「前往劇本大廳」開始正式戰役，或按「結束指引」自由續玩。",
      requireAction: null,
    },
  ];

  class IntelTutorial {
    constructor() {
      this.active = false;
      this.stepIndex = 0;
    }

    start() {
      this.active = true;
      this.stepIndex = 0;
    }

    stop() {
      this.active = false;
    }

    getCurrentStep() {
      return STEPS[this.stepIndex] || null;
    }

    getTotalSteps() {
      return STEPS.length;
    }

    next() {
      if (this.stepIndex < STEPS.length - 1) {
        this.stepIndex++;
        return true;
      }
      this.active = false;
      return false;
    }

    prev() {
      if (this.stepIndex > 0) {
        this.stepIndex--;
        return true;
      }
      return false;
    }

    onActionPerformed(actionKind) {
      if (!this.active) return false;
      const s = this.getCurrentStep();
      if (s && s.requireAction && s.requireAction === actionKind) {
        this.next();
        return true;
      }
      return false;
    }
  }

  root.IntelTutorial = new IntelTutorial();
})(typeof window !== "undefined" ? window : globalThis);
