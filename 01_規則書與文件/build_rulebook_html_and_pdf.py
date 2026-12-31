#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式規則書（完整實戰手冊版）— 線上閱讀網頁（rulebook.html）與印刷版手冊生成器
- 純規則本體（劇本與個別史實將領留待《劇本書》收錄），完整詳述怎麼玩、怎麼進行、主動權、
  全套 28 款標記、九大行動完整步驟與修正、三種偵查／空襲／伏擊表、三區山地野戰完整戰鬥表與實戰示範
- 不壓縮頁數，採護眼大字（網頁 16px／印刷 ≥10.5pt）寬鬆排版
- 純繁體中文、零英文縮寫（內建嚴格檢查）
"""
import os
import re
import html
import shutil
import subprocess

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
DOCS_DIR = os.path.join(WEB, "docs")
RULE_DIR = os.path.join(ROOT, "01_規則書與文件")
os.makedirs(DOCS_DIR, exist_ok=True)

HTML_OUT = os.path.join(WEB, "rulebook.html")
PDF_ARCHIVE = os.path.join(RULE_DIR, "赤水情報戰_正式規則書與圖解手冊.pdf")
PDF_WEB = os.path.join(DOCS_DIR, "赤水情報戰_正式規則書與圖解手冊.pdf")

PDF_DL_HREF = "docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E8%A6%8F%E5%89%87%E6%9B%B8%E8%88%87%E5%9C%96%E8%A7%A3%E6%89%8B%E5%86%8A.pdf?v=4.8"


def die(val, color="red", dropped=False):
    cls = f"die-chip {color}" + (" dropped" if dropped else "")
    return f'<span class="{cls}">{val}</span>'


def marker_row(icon_file, name, cap, placement, effect, removal):
    icon_html = f'<img class="mk-ico" src="assets/markers/{icon_file}?v=4.8" alt="{html.escape(name)}" />'
    return f"""
        <tr>
          <td style="text-align:center;width:62px;">{icon_html}</td>
          <td style="width:15%;"><b>{name}</b><div class="mk-cap">{cap}</div></td>
          <td style="width:17%;">{placement}</td>
          <td style="width:41%;">{effect}</td>
          <td style="width:21%;">{removal}</td>
        </tr>"""


MARKERS_TABLE_ROWS = "".join([
    marker_row(
        "initiative.png", "主動權標記", "全場共 1 枚",
        "置於目前主動方玩家面前",
        "標示誰是「主動方」。握有此標記之一方可連續挑選並執行行動，直到觸發移交、奪權成功或爭權易主為止。",
        "不移除；隨主動權轉換移交予另一方。"
    ),
    marker_row(
        "tally.png", "失敗計數標記", "全場共 1 枚（數值軌道）",
        "置於版圖邊緣計數區（0 起跳）",
        "記錄主動方連打期間之失利與搶權未果次數。每當非主動方進行「奪權」或「爭權」擲骰時，直接將目前失敗計數加到非主動方的擲骰點數上！",
        "每當主動權換邊（無論移交、奪權成功或爭權易主）立即歸零。"
    ),
    marker_row(
        "evasive.png", "迴避機動標記", "依戰局累積配發",
        "配發並疊放於特定存活縱隊旁",
        "於奪權或爭權前消耗 1 枚可為非主動方擲骰 <b>＋1</b>（若該標記持有隊位於山霧格則改為 <b>＋2</b>）；亦可用於山地野戰脫離階段免擲骰撤出遠區梯隊或全隊。",
        "主動消耗 1 枚即移除；若持有縱隊遭全殲或突圍退場則一併移除。"
    ),
    marker_row(
        "intel.png", "情報標記", "依戰局需要無限供應",
        "疊掛於地圖上任一枚未翻開之敵方問號算子上",
        "① 該問號成為全圖合法的【表一：實兵／情報偵查】目標（免進同格即可遠距掃雷）；② 對該問號偵查時額外 <b>＋2</b>；③ 允許同格黑游擊隊對其發動【7-2. 游擊伏擊】。",
        "該枚問號翻面暴露（或確認空白撤除）時移除；亦可能由特定將領特技清除。"
    ),
    marker_row(
        "vp_1.png", "勝利分標記", "戰損積分計數",
        "置於紅方與藍方戰損計分區（或直接收置打掉之敵木塊）",
        "僅於積分型劇本計算：每移除對方縱隊表 1 顆木塊 ＋1 分、一骰兩用擊斃對方指揮將領 ＋2 分（機場城市守軍不計分）。",
        "調用劇本增援或火燒輜重等事件可能扣除對應分數（最低扣至 0 分）。"
    ),
    marker_row(
        "scout_red.png", "紅方偵察兵", "紅方全圖上限 4 枚",
        "佈設於距紅方任一算子或真身 2 格內之六角格（不可與己方既有偵察兵疊格）",
        "① 佈設瞬間格內若有藍方問號，立刻全數掛上【情報】；② 日後任何藍方問號行軍踩入此格即自動掛【情報】；③ 紅方於此格偵查額外 <b>＋1</b>。",
        "滿額時可主動移防至新格；若藍方已翻開真身單獨佔據此格（無紅軍真身同格）即遭驅逐退回預備區。"
    ),
    marker_row(
        "scout_kmt.png", "藍方偵察兵", "藍方全圖上限 4 枚",
        "佈設於距藍方任一算子或真身 2 格內之六角格（不可與己方既有偵察兵疊格）",
        "① 佈設瞬間格內若有紅方問號，立刻全數掛上【情報】；② 日後任何紅方問號行軍踩入此格即自動掛【情報】；③ 藍方於此格偵查額外 <b>＋1</b>。",
        "滿額時可主動移防至新格；若紅方已翻開真身單獨佔據此格（無藍軍真身同格）即遭驅逐退回預備區。"
    ),
    marker_row(
        "rv.png", "會合點標記", "依劇本開局配置",
        "置於劇本指定之紅軍戰略會合六角格",
        "紅軍縱隊進入劇本指定目標格並執行【8. 亮牌宣告】暴露真身，用以標示已啟動之歷史會合或集結要點（不另給雜項勝利分）。",
        "啟動得分後即翻面或移除，每處會合點每局僅得一次分。"
    ),
    marker_row(
        "militia.png", "民團封鎖標記", "依劇本開局配置",
        "置於劇本指定之渡口岸邊或鄉鎮六角格",
        "① 紅方問號行軍踩入民團格即自動掛上【情報】；② 紅軍於相鄰★封江渡口執行【奇襲奪船】時，兩岸任一格有民團即受 <b>−1</b> 懲罰。",
        "紅軍已翻開真身單獨進駐該格（無藍軍真身同格）時立即肅清移除；亦可能由特定奪船特技一併清除。"
    ),
    marker_row(
        "fort.png", "永久碉堡群標記", "全圖上限 6 處",
        "藍軍真身於無紅軍算子與真身之具名城鎮或山嶺關隘格執行【構築碉堡】時放置",
        "① 國軍於此格開打野戰時首輪守方享額外掩護 <b>−1</b>（可與關隘或城防疊至 −2，奇襲除外）；純粹作為陣地防禦工事，不額外計勝利分。",
        "紅軍已翻開真身單獨進駐該格（無藍軍真身同格）時立即平毀移除。"
    ),
    marker_row(
        "zhaxi.png", "扎西整編標記", "全場共 1 枚",
        "置於 1206 扎西（紅軍尚未整編之劇本）",
        "紅軍進入 1206 扎西並於【3. 整編／會合】主動亮牌執行【扎西整編】，永久卸除全軍【大搬家輜重】恢復輕裝三檔高速移動力（並作為相關劇本前置條件，不額外加分）。",
        "完成扎西整編後移除，整場對局生效不逆轉。"
    ),
    marker_row(
        "boats.png", "已奪渡船標記", "隨奪船行動放置",
        "置於紅軍成功奪船之「★ 封江渡口」河岸邊界",
        "代表紅軍已控制該處大江渡船，此後紅軍所有縱隊與問號皆可以固定 <b>1 點移動力</b>自由跨越該封江渡口。",
        "若任一方對該渡口發動【破壞橋渡】或劇本【焚船斷渡】，以及江防將領收繳渡船時立即移除。"
    ),
    marker_row(
        "broken_bridge.png", "斷橋斷渡標記", "全圖上限 4 處",
        "精準擺放於遭破壞之橋樑或渡口河岸邊界座標上（含部分劇本開局配置）",
        "① 紅藍雙方所有單位<b>全面禁止跨越</b>該處橋渡；② 紅軍禁止於斷渡處發動【奇襲奪船】；③ 擺放同時焚毀該處既有之【已奪渡船】。",
        "任一方相鄰縱隊主動亮牌執行【工兵搶修斷橋／復渡】擲骰達標（赤水河或工兵先鋒 ≥6、六大江 ≥8）即撤除復通！"
    ),
    marker_row(
        "baggage.png", "大搬家輜重標記", "依劇本開局掛於紅軍",
        "置於尚未完成整編之紅軍縱隊編制卡上",
        "反映 1935 年初紅軍攜帶龐大軍委輜重之困境：凡攜帶此標記之紅軍縱隊，不論兵力木塊多寡，基礎移動力一律強制鎖定為 <b>2 點</b>！",
        "完成 1206 扎西整編（或劇本專屬「火燒輜重」）後全軍永久移除。"
    ),
    marker_row(
        "cover.png", "山地掩護標記", "野戰專用臨時標記",
        "置於野戰板機動階段選擇「施放山地掩護」之己方梯隊上",
        "下一輪開火階段中，敵方射擊此梯隊之火力總和 <b>−1</b>；作為代價，開啟掩護之梯隊該輪自行開火之火力總和亦 <b>−1</b>（且無法發動近戰穿插）。",
        "該輪開火階段結算完畢後一律自動清除。"
    ),
    marker_row(
        "air_recon.png", "空軍偵照／支援標記", "輔助標示用",
        "標記五大國軍機場 3 格運作半徑，或反轉標示濃霧／紅控停飛狀態",
        "運作中之五大機場於半徑 3 格內之非山霧格提供：① 【表一】偵查空援 <b>＋1</b>；② 【表二】遠距空軍高空偵照；③ 【6-2】空軍空襲轟炸暴露紅軍。",
        "遇自然雙 1 濃霧停飛（至下次主動權易手放晴），或遭紅軍擊潰守軍且明牌真身留駐時暫時停飛。"
    ),
    marker_row(
        "pontoon.png", "紅軍工兵臨時浮橋", "全圖上限 3 座",
        "由紅軍真身於無橋赤水河段河岸邊界架設",
        "將該段無橋赤水河暫時轉為橋樑：雙方跨過此處皆改按固定 <b>1 點移動力</b>通行，無須擲涉水單骰！",
        "① 任一方相鄰真身主動拆除（保留主動權）；② 藍軍明牌真身單獨進駐浮橋岸邊自動焚毀；③ 擲出自然雙 6「赤水山洪」沖毀 1 座。"
    ),
    marker_row(
        "garrison.png", "機場預設藍軍守軍標記", "大城 3 塊／小城 2 塊",
        "開局即擺放（或印繪）於重慶、貴陽、昆明（各 3 塊）與瀘州、宜賓（各 2 塊）",
        "明牌警備部隊：不可移動、死守不退、首輪享城防掩護 <b>−1</b>、不佔國軍 8 支編制上限亦不產生問號。紅軍須主動亮牌交戰全殲之始能控制該機場！",
        "遭紅軍於【5. 圍殲交戰】打光所有藍色木塊後覆滅移除（屬於城市警備守軍、不在國軍縱隊表上，移除不計入戰損分數）。"
    ),
    marker_row(
        "airbase_paralyzed.png", "機場紅控停飛標記", "五大機場最多 5 枚",
        "置於遭紅軍擊潰守軍且由紅軍明牌真身留駐控制之史實機場格",
        "明確標示該座史實機場目前已遭紅軍癱瘓停飛：其半徑 3 格內之空軍高空偵照、空襲轟炸與【表一】空援 ＋1 全面暫停。",
        "留駐紅軍明牌真身一旦撤離該城，或執行【1. 隱匿佈霧】蓋回問號面，立即撤除並恢復起降！"
    ),
    marker_row(
        "recruited_town.png", "城鎮已擴紅／整補標記", "依戰局城鎮數供應",
        "置於已完成【3-9. 城鎮擴紅／保安團整補】之具名城鎮格上",
        "記錄該具名城鎮本局已發動過擴紅或保安團整補（＋1 塊），提醒雙方本局不得再次於此城鎮重複整補。",
        "全場對局保留不移除，確保每處具名城鎮每局僅限整補一次。"
    ),
    marker_row(
        "weather_fog.png", "黔北濃霧停飛標記", "動態天象 1 枚",
        "凡戰略紅藍雙骰自然開出雙 1 時置於版圖邊緣天象區",
        "觸發【黔北濃霧】：國軍五大史實機場全線暫時停飛，禁止空軍偵照、空襲轟炸，且【表一】空援 ＋1 暫時失效。",
        "待「下一次主動權易手」（移交、奪權成功或爭權易主）時立即移除放晴！"
    ),
    marker_row(
        "weather_flood.png", "赤水山洪暴漲標記", "動態天象 1 枚",
        "凡戰略紅藍雙骰自然開出雙 6 時置於版圖邊緣天象區",
        "觸發【赤水山洪】：① 若地圖上有紅軍臨時浮橋，立刻沖毀 1 座；② 下一次任一方無橋涉渡赤水河之單骰強制 <b>−1</b>（最低 1）。",
        "待完成下一次無橋赤水河涉水檢定後立即移除解除。"
    ),
    marker_row(
        "battle_round.png", "交戰輪次標記", "野戰板專用 1 枚",
        "置於實體三區野戰戰鬥圖頂部「交戰輪次軌」（第 1／2／3 輪）",
        "追蹤【5. 圍殲交戰】目前進行輪次（一般地形上限 3 輪、山霧格上限 2 輪；第 2 輪開火前同格暴露友軍投入遠區馳援）。",
        "該場山地野戰結束時歸位至第 1 輪待命。"
    ),
    marker_row(
        "crit_damage.png", "致命重創標記", "野戰板紅藍各 1 枚",
        "置於實體三區野戰戰鬥圖頂部「致命重創累計脫離罰值軌」（0／−2／−4／−6）",
        "野戰開火命中且保留雙 6 或總和 ≥14 觸發致命重創時，將受害方標記向右推一格，累計其本戰後續脫離擲骰 <b>−2</b> 罰值。",
        "該場山地野戰結束後雙方均歸零重置。"
    ),
    marker_row(
        "target_lock.png", "標定射界標記", "野戰板專用輔助標記",
        "疊置於自第 2 輪起遭同一梯隊連續瞄準且未換區之敵方梯隊旁",
        "明確標示已形成【標定射界】，令瞄準方梯隊本輪射擊該目標之火力總和額外 <b>＋1</b>。",
        "目標梯隊於機動階段主動換區（進或退）或被擊潰時立即解除移除。"
    ),
    marker_row(
        "grenade_used.png", "手榴彈穿插已用標記", "紅正規梯隊野戰輔助",
        "置於本場野戰已施放過【近戰穿插手榴彈突擊】之紅軍正規梯隊上",
        "標示該紅軍正規梯隊已消耗每戰限 1 次之無視掩護手榴彈穿插機會，避免同梯隊重複施放。",
        "該場山地野戰結束後一併收回。"
    ),
    marker_row(
        "leader_kia.png", "將領陣亡標記", "依戰局擊斃將領供應",
        "覆蓋於一骰兩用判定戰死之史實將領頭像卡或編制欄上",
        "標示該名將領已於本戰役陣亡（攻方於積分型劇本額外獲 <b>＋2 分</b>），本局後續不再提供戰術修正或主動特技。",
        "整場對局保留不移除（若為毛澤東或蔣中正覆滅則當場終局）。"
    ),
    marker_row(
        "skill_used.png", "特技已用標記", "將領技能計次輔助",
        "置於已發動主動特技之將領卡上（多次特技每用 1 次放置 1 枚）",
        "清楚記錄 22 位史實將領主動特技的剩餘次數與當輪生效狀態，方便實體桌遊無負擔管理總部與隨隊特技。",
        "一次性特技保留至終局；紅軍中樞【二局破密】於主動權每累計易手滿 3 輪時撤除 1 枚重整。"
    ),
])


HTML_CONTENT = f"""<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>《赤水情報戰》正式規則書（完整實戰手冊）</title>
  <link rel="icon" type="image/png" href="assets/icon-192.png?v=1.0" />
  <style>
    :root {{
      --bg: #f6efe2;
      --paper: #fffcf6;
      --ink: #241a12;
      --muted: #625242;
      --brass: #b5852a;
      --brass-soft: #f7ebd0;
      --border: #d8c6a6;
      --red: #9f221c;
      --red-soft: #fcede9;
      --blue: #1e4b84;
      --blue-soft: #ebf3fc;
      --green: #1f6f42;
      --green-soft: #e9f6ee;
      --dark: #2c1f14;
    }}

    * {{ box-sizing: border-box; }}
    html {{ scroll-behavior: smooth; }}
    body {{
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: "PingFang TC", "Hiragino Sans GB", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
      font-size: 16px;
      line-height: 1.78;
      -webkit-font-smoothing: antialiased;
    }}

    /* Sticky Web Navigation Bar (hidden in print) */
    .web-topbar {{
      position: sticky;
      top: 0;
      z-index: 100;
      background: rgba(34, 24, 15, 0.96);
      color: #f6e7c8;
      border-bottom: 2px solid var(--brass);
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    }}
    .web-brand {{
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 800;
      font-size: 18px;
      color: #f8dfa3;
    }}
    .web-brand img {{
      width: 34px;
      height: 34px;
      border-radius: 7px;
      border: 1.5px solid var(--brass);
    }}
    .web-actions {{
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }}
    .nav-btn {{
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
      border: 1.5px solid var(--brass);
      background: rgba(255, 255, 255, 0.08);
      color: #f8ead0;
    }}
    .nav-btn:hover {{ background: rgba(244, 210, 139, 0.2); }}
    .nav-btn.primary {{
      background: linear-gradient(135deg, #b82820, #8a1914);
      border-color: #f4d28b;
      color: #fff8eb;
    }}
    .nav-btn.brass {{
      background: linear-gradient(135deg, #c99635, #9a6d1d);
      border-color: #ffe3a3;
      color: #1f1408;
    }}

    .web-toc-bar {{
      background: #efe4cf;
      border-bottom: 1px solid var(--border);
      padding: 8px 18px;
      display: flex;
      gap: 7px;
      flex-wrap: wrap;
      justify-content: center;
    }}
    .web-toc-bar a {{
      color: var(--dark);
      text-decoration: none;
      font-size: 13.5px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      background: rgba(255, 252, 246, 0.88);
      border: 1px solid var(--border);
    }}
    .web-toc-bar a:hover {{ background: var(--brass-soft); border-color: var(--brass); }}

    .book-wrap {{
      max-width: 980px;
      margin: 24px auto 60px;
      padding: 0 18px;
    }}

    /* Cover Sheet */
    .cover-sheet {{
      background: var(--paper);
      border: 3px solid var(--brass);
      border-radius: 16px;
      padding: 32px 36px 28px;
      box-shadow: 0 10px 30px rgba(40, 28, 16, 0.12);
      margin-bottom: 28px;
    }}
    .cover-top {{
      background: linear-gradient(135deg, #2d1e12, #462c1a);
      color: #fbe6b8;
      border: 2px solid var(--brass);
      border-radius: 12px;
      padding: 24px 26px;
      display: flex;
      align-items: center;
      gap: 20px;
      margin-bottom: 20px;
    }}
    .cover-crest {{
      width: 88px;
      height: 88px;
      border-radius: 16px;
      border: 3px solid #f4d28b;
      flex-shrink: 0;
    }}
    .cover-title {{
      margin: 0;
      font-family: "Songti TC", "Noto Serif TC", Georgia, serif;
      font-size: 36px;
      letter-spacing: 3px;
      line-height: 1.2;
      color: #fce4ae;
    }}
    .cover-subtitle {{
      margin: 8px 0 0;
      font-size: 16px;
      color: #e6d5b8;
      font-weight: 500;
    }}
    .cover-version {{
      display: inline-block;
      margin-top: 10px;
      padding: 3px 12px;
      border-radius: 999px;
      background: rgba(244, 210, 139, 0.18);
      border: 1px solid #e4bd6d;
      color: #ffe7b2;
      font-size: 13.5px;
      font-weight: 700;
    }}
    .cover-intro {{
      background: var(--brass-soft);
      border-left: 5px solid var(--brass);
      border-radius: 8px;
      padding: 13px 16px;
      margin-bottom: 18px;
      font-size: 15.5px;
    }}
    .cover-toc-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 9px 16px;
      margin-top: 10px;
    }}
    .toc-item {{
      display: flex;
      align-items: baseline;
      gap: 10px;
      padding: 7px 12px;
      background: #faf5ea;
      border: 1px solid var(--border);
      border-radius: 8px;
      text-decoration: none;
      color: var(--ink);
    }}
    .toc-num {{ font-weight: 800; color: var(--red); white-space: nowrap; font-size: 14.5px; }}
    .toc-title {{ font-weight: 700; font-size: 14.8px; }}

    /* Chapter Cards */
    .chapter {{
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 26px 32px;
      margin-bottom: 26px;
      box-shadow: 0 6px 20px rgba(40, 28, 16, 0.06);
    }}
    h2.chap-hdr {{
      margin: 0 0 16px;
      padding: 10px 16px;
      background: linear-gradient(90deg, #2e2014, #4e3420);
      color: #fce4ae;
      border-left: 6px solid var(--red);
      border-radius: 8px;
      font-family: "Songti TC", "Noto Serif TC", serif;
      font-size: 23px;
      letter-spacing: 1px;
    }}
    h3 {{
      margin: 22px 0 10px;
      font-size: 18.5px;
      color: var(--red);
      border-bottom: 2px solid #eadcc2;
      padding-bottom: 4px;
    }}
    h4 {{
      margin: 15px 0 6px;
      font-size: 16.5px;
      color: var(--blue);
    }}
    p {{ margin: 8px 0 12px; }}
    ul, ol {{ margin: 6px 0 14px; padding-left: 24px; }}
    li {{ margin-bottom: 7px; }}

    /* Figures */
    .fig-box {{
      margin: 16px 0 20px;
      padding: 10px;
      background: #fbf7ee;
      border: 2px solid var(--brass);
      border-radius: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .fig-box img {{
      display: block;
      width: 100%;
      height: auto;
      border-radius: 8px;
    }}
    .fig-cap {{
      margin-top: 8px;
      font-size: 14px;
      color: var(--muted);
      text-align: center;
      font-weight: 700;
    }}

    /* Callouts & Formula Boxes */
    .callout {{
      margin: 14px 0;
      padding: 12px 16px;
      border-radius: 10px;
      border: 1.5px solid var(--brass);
      background: var(--brass-soft);
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .callout.red {{ background: var(--red-soft); border-color: #d6857f; }}
    .callout.blue {{ background: var(--blue-soft); border-color: #8ab0da; }}
    .callout.green {{ background: var(--green-soft); border-color: #7ec29b; }}
    .callout-title {{ font-weight: 800; margin-bottom: 5px; font-size: 16px; color: var(--dark); }}
    .callout.red .callout-title {{ color: var(--red); }}
    .callout.blue .callout-title {{ color: var(--blue); }}
    .callout.green .callout-title {{ color: var(--green); }}

    .formula-box {{
      margin: 12px 0 16px;
      padding: 12px 16px;
      background: #2f2115;
      color: #fce8bc;
      border: 2px solid var(--brass);
      border-radius: 10px;
      font-weight: 700;
      font-size: 15.5px;
      line-height: 1.7;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .formula-box .f-label {{
      color: #f4c66a;
      font-size: 14px;
      display: block;
      margin-bottom: 3px;
    }}

    /* Example Boxes */
    .example-box {{
      margin: 14px 0 18px;
      padding: 13px 16px;
      border-radius: 10px;
      border: 1.5px dashed #a87b28;
      background: #fcf8ee;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .example-hdr {{
      font-weight: 800;
      color: #8a5608;
      margin-bottom: 6px;
      font-size: 16px;
    }}

    /* Game Flow Step Strip */
    .flow-steps {{
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin: 14px 0 18px;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .flow-step {{
      background: #fffdf8;
      border: 2px solid var(--brass);
      border-radius: 10px;
      padding: 10px 11px;
    }}
    .flow-num {{
      display: inline-block;
      background: var(--red);
      color: #fff;
      font-weight: 800;
      font-size: 13px;
      padding: 2px 8px;
      border-radius: 999px;
      margin-bottom: 5px;
    }}
    .flow-t {{ font-weight: 800; font-size: 15.5px; color: var(--dark); margin-bottom: 4px; }}
    .flow-d {{ font-size: 13.8px; line-height: 1.5; color: var(--muted); }}

    /* Tables */
    table.rtbl {{
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 18px;
      font-size: 14.8px;
      line-height: 1.62;
    }}
    table.rtbl th {{
      background: #3a291a;
      color: #fce5b4;
      font-weight: 800;
      padding: 8px 10px;
      border: 1px solid #5c432c;
      text-align: left;
    }}
    table.rtbl td {{
      padding: 7.5px 10px;
      border: 1px solid var(--border);
      vertical-align: top;
      background: #fffdf9;
    }}
    table.rtbl tr:nth-child(even) td {{ background: #faf4e8; }}
    table.rtbl tr {{ break-inside: avoid; page-break-inside: avoid; }}
    table.rtbl thead {{ display: table-header-group; }}

    .mk-ico {{
      width: 46px;
      height: 46px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }}
    .mk-badge {{
      width: 44px;
      height: 44px;
      line-height: 44px;
      text-align: center;
      margin: 0 auto;
      border-radius: 8px;
      background: #e6effa;
      border: 2px solid var(--blue);
      font-size: 20px;
      font-weight: 800;
    }}
    .mk-badge.wood {{
      background: #f5e6cc;
      border-color: #9e6b24;
      color: #5a380c;
      font-size: 13px;
    }}
    .mk-cap {{
      font-size: 12.5px;
      color: var(--muted);
      margin-top: 2px;
      font-weight: 700;
    }}

    /* Action Detailed Cards */
    .action-detail {{
      border: 1.5px solid var(--border);
      border-left: 6px solid var(--brass);
      border-radius: 10px;
      padding: 13px 16px;
      margin: 14px 0 18px;
      background: #fffdf8;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .action-detail.red-b {{ border-left-color: var(--red); }}
    .action-detail.blue-b {{ border-left-color: var(--blue); }}
    .action-detail.green-b {{ border-left-color: var(--green); }}
    .action-hdr {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #eadcc2;
    }}
    .action-name {{ font-size: 18px; font-weight: 800; color: var(--dark); }}
    .end-tag {{
      font-size: 13px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }}
    .end-keep {{ background: var(--green-soft); color: var(--green); border: 1px solid #82c29d; }}
    .end-handover {{ background: var(--red-soft); color: var(--red); border: 1px solid #dd948e; }}
    .end-si {{ background: var(--brass-soft); color: #8c5a0a; border: 1px solid #d7ad53; }}
    .end-vfori {{ background: var(--blue-soft); color: var(--blue); border: 1px solid #8eb3db; }}

    .meta-line {{ margin: 4px 0; }}
    .meta-k {{ font-weight: 800; color: var(--blue); }}

    /* Dice Chips */
    .die-chip {{
      display: inline-block;
      width: 22px;
      height: 22px;
      line-height: 22px;
      text-align: center;
      border-radius: 5px;
      font-weight: 800;
      font-size: 13px;
      color: #fff;
      margin: 0 2px;
      vertical-align: middle;
    }}
    .die-chip.red {{ background: #b12720; }}
    .die-chip.blue {{ background: #1e5094; }}
    .die-chip.dropped {{
      background: #9a948a;
      text-decoration: line-through;
      opacity: 0.75;
    }}

    /* Quick Reference Back Page */
    .quick-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }}
    .quick-box {{
      border: 1.5px solid var(--brass);
      border-radius: 10px;
      padding: 10px 12px;
      background: #fffdf8;
      font-size: 13.8px;
      line-height: 1.55;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .quick-box h4 {{
      margin: 0 0 6px;
      padding-bottom: 3px;
      border-bottom: 1.5px solid #e4d4b7;
      font-size: 15.5px;
    }}

    @media (max-width: 720px) {{
      .book-wrap {{ padding: 0 10px; margin-top: 12px; }}
      .cover-sheet, .chapter {{ padding: 18px 15px; }}
      .cover-top {{ flex-direction: column; text-align: center; padding: 18px; }}
      .cover-title {{ font-size: 27px; }}
      .cover-toc-grid, .flow-steps, .quick-grid {{ grid-template-columns: 1fr; }}
      table.rtbl {{ font-size: 13.5px; }}
    }}

    /* ================= A4 PRINT PRODUCTION STYLESHEET (無強制頁數限制・護眼大字自然分頁) ================= */
    .cover-highlights {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      margin: 14px 0 16px;
    }}
    .cover-hl-card {{
      background: #fffcf4;
      border: 1.5px solid #c9a66b;
      border-left: 5px solid var(--red);
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 14.5px;
      line-height: 1.58;
      color: var(--ink);
    }}
    .cover-hl-card.blue {{ border-left-color: var(--blue); }}
    .cover-hl-card.green {{ border-left-color: var(--green); }}
    .cover-hl-card b {{ display: block; font-size: 16px; color: var(--dark); margin-bottom: 4px; }}

    @page {{
      size: A4 portrait;
      margin: 11mm 10mm 13mm 10mm;
      @bottom-center {{
        content: "《赤水情報戰》正式規則書　｜　第 " counter(page) " 頁 ／ 共 " counter(pages) " 頁";
        font-family: "PingFang TC", "STHeiti", sans-serif;
        font-size: 9pt;
        color: #6b5946;
      }}
    }}
    @page :first {{
      @bottom-center {{ content: none; }}
    }}
    @media print {{
      body {{
        background: #ffffff;
        font-size: 10.5pt;
        line-height: 1.62;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }}
      .web-topbar, .web-toc-bar {{ display: none !important; }}
      .book-wrap {{ max-width: none; margin: 0; padding: 0; }}
      .cover-sheet {{
        box-shadow: none;
        margin: 0;
        padding: 18px 20px;
        height: 271mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        break-after: page;
        page-break-after: always;
      }}
      .cover-top {{ padding: 16px 20px; gap: 18px; margin-bottom: 12px; }}
      .cover-crest {{ width: 76px; height: 76px; border-radius: 14px; }}
      .cover-title {{ font-size: 25pt; letter-spacing: 2px; }}
      .cover-subtitle {{ font-size: 11pt; margin-top: 5px; }}
      .cover-version {{ font-size: 9.4pt; margin-top: 7px; padding: 3px 11px; }}
      .cover-intro {{ padding: 11px 14px; margin-bottom: 12px; font-size: 10.4pt; line-height: 1.58; }}
      .cover-highlights {{ gap: 10px; margin: 10px 0 12px; }}
      .cover-hl-card {{ padding: 9px 12px; font-size: 9.8pt; line-height: 1.5; }}
      .cover-hl-card b {{ font-size: 10.8pt; margin-bottom: 3px; }}
      .cover-toc-grid {{ gap: 7px 12px; margin-top: 8px; }}
      .toc-item {{ padding: 6px 11px; }}
      .toc-num, .toc-title {{ font-size: 9.9pt; }}

      .chapter {{
        box-shadow: none;
        border: 1px solid #d5c4a3;
        padding: 12px 14px;
        margin: 0 0 10px;
        break-before: page;
        page-break-before: always;
      }}
      h2.chap-hdr {{ font-size: 15pt; padding: 7px 12px; margin: 0 0 11px; }}
      h3 {{ font-size: 12pt; margin: 13px 0 6px; break-after: avoid; page-break-after: avoid; }}
      h4 {{ font-size: 10.8pt; margin: 9px 0 4px; break-after: avoid; page-break-after: avoid; }}
      p {{ margin: 5px 0 8px; }}
      ul, ol {{ margin: 4px 0 8px; }}
      li {{ margin-bottom: 4px; }}
      .fig-box {{ margin: 8px 0 11px; padding: 4px; break-inside: avoid; page-break-inside: avoid; }}
      .fig-box img {{ display: block; width: 100%; height: auto; max-height: 244mm; object-fit: contain; margin: 0 auto; }}
      #ch2 .action-detail {{ padding: 6px 10px; margin: 5px 0 6px; font-size: 9.8pt; line-height: 1.48; }}
      #ch2 .formula-box {{ padding: 6px 10px; margin: 5px 0 6px; font-size: 9.4pt; line-height: 1.44; }}
      #ch2 .example-box {{ padding: 7px 10px; margin: 6px 0 0; font-size: 9.4pt; line-height: 1.44; }}
      #ch3 table.rtbl th, #ch3 table.rtbl td {{ padding: 3.8px 6px; font-size: 9.4pt; line-height: 1.4; }}
      #ch3 .callout {{ padding: 6.5px 10px; margin: 6px 0 7px; font-size: 9.4pt; line-height: 1.44; }}
      #ch3 h3 {{ margin: 10px 0 5px; }}
      .fig-cap {{ font-size: 9.8pt; margin-top: 5px; }}
      table.rtbl {{ font-size: 9.6pt; line-height: 1.44; margin: 6px 0 10px; }}
      table.rtbl th, table.rtbl td {{ padding: 4.5px 6.5px; }}
      #ch1 table.rtbl th, #ch1 table.rtbl td {{ padding: 4px 6px; font-size: 9.3pt; line-height: 1.38; }}
      #ch9 table.rtbl th, #ch9 table.rtbl td {{ padding: 4px 6.5px; font-size: 9.4pt; line-height: 1.4; }}
      #ch8 {{ font-size: 9.8pt; line-height: 1.46; }}
      #ch8 h3 {{ margin: 8px 0 4px; font-size: 11pt; }}
      #ch8 li {{ break-inside: avoid; page-break-inside: avoid; margin-bottom: 3px; }}
      #ch8 p {{ margin: 4px 0 6px; }}
      #ch10 .example-box {{ padding: 6px 10px; margin: 5px 0; font-size: 9.4pt; line-height: 1.44; }}
      #ch10 p {{ margin: 3px 0 5px; font-size: 9.8pt; }}
      .mk-ico {{ width: 30px; height: 30px; }}
      .mk-badge {{ width: 30px; height: 30px; line-height: 28px; font-size: 14px; }}
      .mk-badge.wood {{ font-size: 9.5px; }}
      .mk-cap {{ font-size: 8.4pt; }}
      .callout, .example-box {{ padding: 8px 11px; margin: 7px 0 9px; font-size: 9.6pt; line-height: 1.46; }}
      .formula-box {{ padding: 8px 11px; margin: 7px 0 9px; font-size: 9.6pt; line-height: 1.48; }}
      .action-detail {{ padding: 8px 11px; margin: 7px 0 9px; }}
      .action-detail.allow-split {{ break-inside: auto; page-break-inside: auto; }}
      .action-name {{ font-size: 11.2pt; }}
      .end-tag {{ font-size: 8.6pt; }}
      .flow-step {{ padding: 7px 8px; }}
      .flow-t {{ font-size: 10pt; }}
      .flow-d {{ font-size: 8.8pt; }}
      #appendix .quick-grid {{ gap: 8px; }}
      #appendix .quick-box {{ font-size: 8.9pt; line-height: 1.38; padding: 6.5px 9px; }}
      #appendix .quick-box h4 {{ font-size: 10pt; margin: 0 0 4px; }}
      #appendix .callout {{ margin-top: 8px !important; padding: 6px 10px; font-size: 9.1pt; }}
    }}
  </style>
</head>
<body>

  <!-- 網站置頂導覽列（列印時自動隱藏） -->
  <header class="web-topbar">
    <div class="web-brand">
      <img src="assets/icon-192.png?v=1.0" alt="赤水情報戰" />
      <span>《赤水情報戰》正式規則書（完整實戰手冊）</span>
    </div>
    <div class="web-actions">
      <a class="nav-btn primary" href="{PDF_DL_HREF}" download="赤水情報戰_正式規則書與圖解手冊.pdf">⬇ 下載完整正式規則書（可列印保存）</a>
      <a class="nav-btn" href="scenario_book.html?v=4.8">📜 劇本書＆將領圖鑑</a>
      <a class="nav-btn" href="player_aid.html?v=4.8">🃏 玩家幫助卡＆戰鬥圖</a>
      <a class="nav-btn brass" href="index.html">⚔ 返回線上戰場遊玩</a>
    </div>
  </header>

  <nav class="web-toc-bar" aria-label="規則書章節快速導覽">
    <a href="#ch1">一、怎麼玩與全套標記</a>
    <a href="#ch2">二、主動權完全規則</a>
    <a href="#ch3">三、地形移動與渡口</a>
    <a href="#ch4">四、情報迷霧核心鐵律</a>
    <a href="#ch5">五、九大行動詳解</a>
    <a href="#ch6">六、偵查・空襲・伏擊表</a>
    <a href="#ch7">七、三區野戰與戰鬥表</a>
    <a href="#ch8">八、機場・天象・將領通則</a>
    <a href="#ch9">九、計分與終局勝負</a>
    <a href="#ch10">十、實戰開局示範</a>
    <a href="#appendix">封底隨身速查表</a>
  </nav>

  <main class="book-wrap">

    <!-- ==================== 封面與目錄 ==================== -->
    <section class="cover-sheet">
      <div>
        <div class="cover-top">
          <img class="cover-crest" src="assets/icon-512.png?v=1.0" alt="赤水情報戰徽章" />
          <div>
            <h1 class="cover-title">《赤水情報戰》正式規則書</h1>
            <p class="cover-subtitle">1935 年川黔滇湘四渡赤水戰役 · 四色雙面問號算子情報戰棋完整實戰手冊</p>
            <span class="cover-version">第二版大減法革新（全書 16 張全彩實戰圖例・極簡戰損計分・一骰兩用將領戰死・三檔移動力・十二劇本專屬勝利條件）</span>
          </div>
        </div>

        <div class="cover-intro">
          <b>致指揮官：</b>本書為《赤水情報戰》的<b>唯一完整正式規則手冊</b>。您不需要任何先備戰棋經驗，只要照著本書第一章的「遊戲進行流程」鋪好版圖，即可依各章的行動步驟、標記功能、偵查表與山地野戰戰鬥表，獨立完成一整場驚心動魄的紅藍情報博弈！凡各場戰役之開局配置與 22 位史實將領之個別能力明細，皆另行收錄於配套之《劇本書》。
        </div>

        <div class="cover-highlights">
          <div class="cover-hl-card"><b>① 非輪流【主動權】連續節奏</b>無固定回合！靠保權連打、移交換邊、奪權博弈與強制爭權創造極致攻防拉鋸。</div>
          <div class="cover-hl-card blue"><b>② 四色雙面問號情報迷霧</b>紅正規、黑游擊、藍中央、白軍閥保安異色獨立；進敵格不翻牌、同色全揭才清場。</div>
          <div class="cover-hl-card green"><b>③ 三區山地梯隊野戰系統</b>遠／近／貼近三區與四段射程擲骰，結合奇襲、前衛遮蔽、手榴彈穿插與致命重創。</div>
          <div class="cover-hl-card"><b>④ 護眼滿寬大字全彩圖例</b>全書十六張全彩圖例皆採直式滿寬大字編排（實印 9～14 點），閱讀與紙本列印零瞇眼。</div>
        </div>
      </div>

      <div>
        <h3 style="margin-top:8px;">正式規則書章節目錄（含十六張全彩實戰圖例與全部判定表）</h3>
        <div class="cover-toc-grid">
          <a class="toc-item" href="#ch1"><span class="toc-num">第一章</span><span class="toc-title">遊戲怎麼進行、四色編制與 28 款標記全圖鑑</span></a>
          <a class="toc-item" href="#ch2"><span class="toc-num">第二章</span><span class="toc-title">什麼是【主動權】？四種結尾、計數與迴避</span></a>
          <a class="toc-item" href="#ch3"><span class="toc-num">第三章</span><span class="toc-title">地形高程、移動力對照與江河渡口完全規則</span></a>
          <a class="toc-item" href="#ch4"><span class="toc-num">第四章</span><span class="toc-title">情報迷霧鐵律、同色清場與分隊空白儲備</span></a>
          <a class="toc-item" href="#ch5"><span class="toc-num">第五章</span><span class="toc-title">九大核心行動完整執行手冊（含 10 項整編）</span></a>
          <a class="toc-item" href="#ch6"><span class="toc-num">第六章</span><span class="toc-title">三種偵查表、空襲轟炸、偵察兵與游擊伏擊</span></a>
          <a class="toc-item" href="#ch7"><span class="toc-num">第七章</span><span class="toc-title">三區山地梯隊野戰流程與完整戰鬥判定表</span></a>
          <a class="toc-item" href="#ch8"><span class="toc-num">第八章</span><span class="toc-title">五大機場守軍、動態天象與將領通用規則</span></a>
          <a class="toc-item" href="#ch9"><span class="toc-num">第九章</span><span class="toc-title">完整勝利分計分總表與終局勝負判定</span></a>
          <a class="toc-item" href="#ch10"><span class="toc-num">第十章</span><span class="toc-title">新手上桌實戰演練：連續四動完整示範</span></a>
          <a class="toc-item" href="#appendix" style="grid-column:span 2;"><span class="toc-num">封底附錄</span><span class="toc-title">完整版玩家隨身速查頁（射程擲骰戰鬥表・偵查修正・主動權四結尾）</span></a>
        </div>
      </div>
    </section>

    <!-- ==================== 第一章 ==================== -->
    <section class="chapter" id="ch1">
      <h2 class="chap-hdr">第一章｜遊戲怎麼進行、四色編制與全套標記圖鑑</h2>

      <h3>1.1 遊戲到底怎麼玩？（新手一分鐘看懂完整進行流程）</h3>
      <p>《赤水情報戰》是一款<b>雙人對弈（或單人對電腦）的暗牌情報戰棋</b>。一位玩家扮演<b>紅方（中央紅軍與游擊隊）</b>，另一位玩家扮演<b>藍方（國軍中央軍、地方軍閥與地方保安團）</b>。雙方在一張 375 格的川黔滇湘地形版圖上，透過<b>雙面問號算子</b>隱藏真實部隊位置、佈設空白疑兵混淆敵軍視聽，設法搶佔戰略要點、破霧圍殲對手或突圍破局。</p>

      <div class="callout red">
        <div class="callout-title">最重要核心觀念：本遊戲「沒有固定回合」，也「不是你一動、我一動」的輪流制！</div>
        整場遊戲由一枚<b>【主動權】標記</b>主導節奏。握有這枚標記的一方稱為<b>「主動方」</b>，另一方稱為<b>「非主動方」</b>。只要您握有主動權，就可以<b>接二連三地連續執行行動</b>，直到您執行的某項行動在結尾觸發主動權易手，才改由對手接管主動權連打！
      </div>

      <p><b>一整局遊戲從開局到結束，永遠反覆進行以下四個步驟：</b></p>
      <div class="flow-steps">
        <div class="flow-step">
          <div class="flow-num">步驟 1</div>
          <div class="flow-t">開局鋪盤與暗置問號</div>
          <div class="flow-d">依《劇本書》擺妥版圖標記、五大機場藍軍守軍與四色問號暗牌，將【主動權】交給劇本指定之先手方，【失敗計數】歸零。</div>
        </div>
        <div class="flow-step">
          <div class="flow-num">步驟 2</div>
          <div class="flow-t">主動方擇一執行行動</div>
          <div class="flow-d">主動方自第五章「九大核心行動」中任選 1 項執行（或先發動 1 次將領主動特技），依該行動步驟完成移動、偵查、工程或交戰。</div>
        </div>
        <div class="flow-step">
          <div class="flow-num">步驟 3</div>
          <div class="flow-t">結算該行動主動權結尾</div>
          <div class="flow-d">依該行動規定的結尾方式判定：<b>保留主動權</b>（繼續步驟 2）、<b>移交主動權</b>（直接換邊）、<b>奪權</b>（對手二選一）或<b>爭權</b>（單骰對拚）。</div>
        </div>
        <div class="flow-step">
          <div class="flow-num">步驟 4</div>
          <div class="flow-t">檢查劇本勝利與終局</div>
          <div class="flow-d">隨時檢查是否觸發毛澤東／蔣中正統帥覆滅、一方場上縱隊歸零，或達成該劇本專屬勝利條件（純戰鬥積分達標、指定縱隊抵達、重兵集結、全面破霧或癱瘓機場）；若尚未終局，回到步驟 2 繼續推進！</div>
        </div>
      </div>

      <div class="fig-box">
        <img src="assets/rulebook/fig09_game_loop_flow.png?v=4.8" alt="遊戲怎麼進行？非輪流主動權四步驟完整循環圖解" />
        <div class="fig-cap">圖例二：遊戲怎麼進行？非輪流【主動權】四步驟完整進行循環圖解</div>
      </div>

      <h3>1.2 四色雙面算子、兵力木塊與問號配額表</h3>
      <p>遊戲中每支真實縱隊皆擁有若干顆代表兵力與戰力的<b>兵力木塊</b>（放於己方編制卡上，移動力與戰鬥火力皆由木塊數量決定）。凡處於隱蔽狀態的部隊，在地圖上均以<b>「同色、無縱隊編號的問號面（？）」</b>朝上顯示；翻開背面才揭曉該枚算子究竟是<b>真實縱隊</b>，還是虛張聲勢的<b>空白疑兵</b>。</p>
      <ul>
        <li><b>異色絕不互通</b>：紅方分為「紅色正規軍」與「黑色游擊隊」；藍方分為「藍色中央軍」與「白色地方軍閥／地方保安團」。不同顏色的問號算子外觀不同，<b>絕不可互相假冒</b>（例如黑色游擊隊不可假裝紅色正規縱隊，白色地方保安團不可假裝藍色中央軍）。</li>
        <li><b>編制上限鐵律</b>：單一方場上同時存活的縱隊總數上限為 <b>8 支</b>，且各色另受獨立編制上限約束（如下表）。</li>
        <li><b>問號配額與本隊儲備上限</b>：每支存活縱隊依兵力木塊數決定其「問號總額度」（<b>永遠包含 1 枚真實算子在內</b>），扣掉真身 1 枚後，即為該隊可擁有的<b>「空白問號上限（亦即本隊空白儲備上限）」</b>。例如紅一軍團有 8 塊木塊，額度為 2 枚 ＝ 1 枚真身 ＋ 1 枚空白。</li>
      </ul>

      <table class="rtbl">
        <thead>
          <tr><th>陣營與顏色</th><th>部隊類別與場上編制上限</th><th>每顆木塊人數</th><th>單隊木塊上限</th><th>問號總額度（含真身 1 枚）</th><th>本隊空白儲備上限</th></tr>
        </thead>
        <tbody>
          <tr><td><b>🔴 紅方 · 紅色</b></td><td>紅軍正規縱隊（最多 5 支）</td><td>1,000 人</td><td>12 塊</td><td>11 塊以上：<b>1 枚</b><br/>6～10 塊：<b>2 枚</b><br/>5 塊以下：<b>3 枚</b></td><td>11 塊以上：<b>0 枚</b><br/>6～10 塊：<b>1 枚</b><br/>5 塊以下：<b>2 枚</b></td></tr>
          <tr><td><b>⚫ 紅方 · 黑色</b></td><td>紅方游擊隊（最多 2 支）</td><td>300 人</td><td>4 塊</td><td>不計塊數固定 <b>4 枚</b></td><td>固定 <b>3 枚</b></td></tr>
          <tr><td><b>🔵 藍方 · 藍色</b></td><td>中央軍正規縱隊（最多 3 支）</td><td>3,000 人</td><td>12 塊</td><td>11 塊以上：<b>1 枚</b><br/>6～10 塊：<b>2 枚</b><br/>5 塊以下：<b>3 枚</b></td><td>11 塊以上：<b>0 枚</b><br/>6～10 塊：<b>1 枚</b><br/>5 塊以下：<b>2 枚</b></td></tr>
          <tr><td><b>⚪ 藍方 · 白色</b></td><td>地方軍閥＆地方保安團<br/>（合計最多 6 支，保安團限 1 支）</td><td>軍閥 2,500 人<br/>保安團 500 人</td><td>軍閥 12 塊<br/>保安團 4 塊</td><td>軍閥依塊數：<b>1 ／ 2 ／ 3 枚</b><br/><b>地方保安團固定 4 枚</b></td><td>軍閥 <b>0 ／ 1 ／ 2 枚</b><br/><b>保安團固定 3 枚</b></td></tr>
        </tbody>
      </table>

      <div class="fig-box">
        <img src="assets/rulebook/fig01_four_color_counters.png?v=4.8" alt="四色雙面問號算子構造與問號配額一覽" />
        <div class="fig-cap">圖例一：四色雙面問號算子構造、背面真假對照與各色問號配額一覽</div>
      </div>

      <h3>1.3 全套 28 款遊戲標記與配件逐一詳解圖鑑</h3>
      <p>本作所有版圖、工程、天象、三區野戰與將領輔助標記的功能、上限、擺放位置與移除條件皆完整臚列於下表。遊戲進行中遇見任何標記，直接查閱本表即可立即執行：</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig08_markers_and_specials.png?v=4.8" alt="全套 28 款實體戰場與野戰標記圖鑑、五大機場守軍與斷橋搶修示範" />
        <div class="fig-cap">圖例三：全套 28 款實體插畫標記一覽、五大機場藍軍守軍與斷橋搶修示範</div>
      </div>

      <table class="rtbl">
        <thead>
          <tr><th style="text-align:center;">圖示</th><th>標記名稱與上限</th><th>擺放位置</th><th>完整規則效果</th><th>移防／移除條件</th></tr>
        </thead>
        <tbody>
          {MARKERS_TABLE_ROWS}
        </tbody>
      </table>

      <h3>1.4 標準開局鋪盤五步驟（實體桌遊與線上版完全同步）</h3>
      <ol>
        <li><b>鋪開地形版圖與準備雙色骰</b>：攤開 375 格川黔滇湘版圖，準備 <b>2 顆紅色六面骰</b>與 <b>2 顆藍色六面骰</b>（一般檢定擲 1 紅 1 藍共兩骰；極遠／貼近野戰須同擲三骰）。</li>
        <li><b>擺設固定戰場標記與機場守軍</b>：依所選《劇本書》條目，將【會合點】、【民團封鎖】、【扎西整編】、【開局斷橋斷渡】擺上指定格或渡口邊界；並於五大機場格放妥藍軍警備木塊（重慶／貴陽／昆明各 3 塊、瀘州／宜賓各 2 塊）。</li>
        <li><b>建立各隊編制卡與木塊</b>：依《劇本書》為每支參戰縱隊放妥木塊數、綁定將領卡與【大搬家輜重】標記（若有）；所有【本隊空白儲備欄】初始歸零（若劇本指定某隊開局即為明牌暴露，則其空白額度全數放入該隊空白儲備欄）。</li>
        <li><b>蓋置四色雙面暗牌</b>：對每支開局隱蔽的縱隊，取 <b>1 枚真實算子</b>與 <b>（問號額度 − 1）枚同色空白算子</b>，全部翻至「？」問號面洗混後，由己方秘密排入劇本指定格位（實體遊玩時己方須隨時檢視暗牌背面確認真身，絕不可讓對手窺見；線上版則僅於己方螢幕角落顯示暗號，對手完全看不見）。</li>
        <li><b>確認劇本勝利條件與交付主動權</b>：雙方確認本場劇本的專屬勝利條件（純戰鬥積分、指定抵達、重兵集結、全面破霧或雙統帥對決）；將【失敗計數】歸零、將【主動權】標記交給劇本指定之先手方，對局正式開始！</li>
      </ol>
    </section>

    <!-- ==================== 第二章 ==================== -->
    <section class="chapter" id="ch2">
      <h2 class="chap-hdr">第二章｜什麼是【主動權】？四種結尾、失敗計數與迴避機動</h2>

      <h3>2.1 什麼是【主動權】？（非輪流制戰場主動的精髓）</h3>
      <p>真實戰場從來不是「紅軍走一步、等國軍走一步」的禮讓輪流，而是<b>誰搶到戰場節奏，誰就能乘勝追擊連出重拳</b>！在《赤水情報戰》中，我們用一枚實體的<b>【主動權】標記</b>來模擬這種戰場節奏：</p>
      <ul>
        <li><b>主動方（持有主動權標記）</b>：只有主動方可以發動九大核心行動與將領主動特技。每執行完一個行動，視該行動的結尾結果決定是否繼續握有主動權。</li>
        <li><b>非主動方（未持有主動權標記）</b>：無法主動行軍或進攻，但並非只能挨打！每當主動方的行動觸發「奪權」或「爭權」時，非主動方都能出手截斷對手連招，甚至藉此累積<b>【迴避機動】標記</b>或推高<b>【失敗計數】</b>，等待一舉翻盤接管主動權！</li>
        <li><b>主動讓出主動權</b>：主動方若無意繼續行動，任何時候皆可主動宣告「移交主動權」，無條件將主動權交給對手並將失敗計數歸零。</li>
      </ul>

      <h3>2.2 【失敗計數】與【迴避機動】標記完全規則</h3>
      <table class="rtbl">
        <thead>
          <tr><th style="width:20%;">核心指示物</th><th style="width:30%;">何時獲得／增加</th><th style="width:32%;">實際遊戲效果</th><th style="width:18%;">何時歸零／消耗</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>失敗計數</b><br/>（全場共用 1 個數值，由 0 起跳）</td>
            <td>只要發生以下任一情況，失敗計數立即 <b>＋1</b>：<br/>① 主動方【偵查掃雷／空偵／滲透】擲出 <b>6 以下（撲空）</b>；<br/>② 主動方【空襲轟炸】擲出 <b>8 以下（落空）</b>；<br/>③ 主動方【黑游擊伏擊】擲出 <b>8 以下（未果）</b>；<br/>④ 非主動方發動【奪權】擲骰 <b>失敗（未達 9）</b>；<br/>⑤ 雙方【爭權】後仍由 <b>原主動方保權</b>。</td>
            <td>代表主動方連打久了漸露破綻，對手愈來愈容易搶回主導權！<br/>凡非主動方進行<b>【奪權】</b>或<b>【爭權】</b>擲骰時，直接將目前的失敗計數<b>全部加進非主動方的擲骰點數</b>！<br/>（例如失敗計數已累積到 3，非主動方奪權時兩骰只需擲出 6，加 3 即達 9 成功搶權！）</td>
            <td>只要<b>主動權易手</b>（無論移交、奪權成功或爭權易主），失敗計數立刻<b>無條件歸零</b>！</td>
          </tr>
          <tr>
            <td><b>迴避機動標記</b><br/>（配發於己方個別存活縱隊上）</td>
            <td>① 非主動方於【奪權】選擇<b>「放棄奪權」</b>時，可指定 1 支己方存活縱隊領取 <b>＋1 枚迴避標記</b>；<br/>② 發動特定將領特技（如先鋒自動奪權、急退脫困等）時獲得。</td>
            <td>全遊戲共有 <b>三大戰術用途</b>（使用時須消耗 1 枚）：<br/>① <b>強化奪權</b>：非主動方奪權擲骰前消耗 1 枚，本次奪權 <b>＋1</b>（若該枚迴避所屬縱隊正位於<b>山霧格</b>，改為 <b>＋2</b>！）；<br/>② <b>強化爭權</b>：非主動方爭權擲骰前消耗 1 枚，本次爭權 <b>＋1</b>（山霧格 <b>＋2</b>！）；<br/>③ <b>野戰脫離</b>：於山地野戰脫離階段免擲骰安全撤出遠區梯隊或全隊（詳見 §7.7）。</td>
            <td>每使用一次上述用途，移除 1 枚迴避標記。未消耗前跨局勢永久保留，直到該持有縱隊遭殲滅或突圍退場。</td>
          </tr>
        </tbody>
      </table>

      <h3>2.3 四種主動權結尾機制完全判定手冊</h3>
      <p>本作每一項行動結束後，必定歸屬於下列四種主動權結尾之一。下圖總覽四種結尾的保權機率與差異，圖後逐條詳列完整執行步驟與公式：</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig06_initiative_four_endings.png?v=4.8" alt="非輪流主動權四種結尾機制總覽圖" />
        <div class="fig-cap">圖例四：非輪流【主動權】四種結尾機制（保權、移交、奪權、爭權）一覽圖</div>
      </div>

      <div class="action-detail green-b">
        <div class="action-hdr"><span class="action-name">結尾一｜保留主動權（保權・基礎保權率 100%）</span><span class="end-tag end-keep">免擲骰連打</span></div>
        <p class="meta-line"><span class="meta-k">執行規則：</span>完全不擲骰，亦不更動失敗計數與迴避標記；【主動權】標記繼續留在原主動方手中，立即挑選並執行下一個行動。</p>
        <p class="meta-line"><span class="meta-k">觸發行動：</span>【1. 隱匿佈霧】、【9. 主動翻牌（真身與空白兩分支）】、偵查擲出 <b>11 以上且翻出敵方真實縱隊</b>、空地佈設／移防【偵察兵】（格內無敵問號）、調用【劇本增援】成功（兩骰 ≥ 7）、拆除臨時浮橋、劇本專屬火燒輜重／焚船斷渡／成立新三人團，以及絕大多數將領主動特技。</p>
      </div>

      <div class="action-detail red-b">
        <div class="action-hdr"><span class="action-name">結尾二｜移交主動權（直接交權・基礎保權率 0%）</span><span class="end-tag end-handover">無條件換邊歸零</span></div>
        <p class="meta-line"><span class="meta-k">執行規則：</span>完全不擲骰，無條件立即將【主動權】標記交給對手！雙方皆不領取迴避標記，且【失敗計數】立即<b>歸零</b>。</p>
        <p class="meta-line"><span class="meta-k">易手伴隨效應（任何原因造成主動權換邊皆觸發）：</span>① 若目前正處於「黔北濃霧停飛」天象，濃霧立即消散放晴，五大機場恢復起降；② 主動權易手次數累計每滿第 3、6、9… 次時，若紅軍中樞尚存，自動重整 1 次紅軍【二局破密】情報特技！</p>
        <p class="meta-line"><span class="meta-k">觸發行動：</span>【2. 行軍移動】結束、奇襲奪船失敗（未達 6）、工兵搶修斷橋失敗（未達 6／8）、調用劇本增援未果（未達 7）、主動宣告讓出主動權。</p>
      </div>

      <div class="action-detail">
        <div class="action-hdr"><span class="action-name">結尾三｜奪取主動權（奪權・基礎保權率 72.2%）</span><span class="end-tag end-si">非主動方二選一</span></div>
        <p class="meta-line"><span class="meta-k">核心意義：</span>主動方執行了較具風險或耗時的行動，露出可趁之機，交由<b>非主動方</b>自行決定要「穩拿資源（迴避）」還是「擲骰強搶主動權」！</p>
        <p class="meta-line"><span class="meta-k">執行步驟（由非主動方於甲、乙兩項中擇一）：</span></p>
        <ul style="margin-bottom:6px;">
          <li><b>選項甲｜放棄奪權（改領迴避）</b>：不擲骰。非主動方任選 1 支己方存活縱隊，立即配發 <b>＋1 枚【迴避機動】標記</b>；【失敗計數】維持不變；原主動方繼續保留主動權。</li>
          <li><b>選項乙｜發動奪權（擲兩骰衝 9）</b>：非主動方可選擇是否先消耗 1 枚己方迴避標記（普通格 ＋1、山霧格 ＋2），接著擲<b>紅藍兩顆六面骰</b>（此雙骰<b>須檢定動態山區天象</b>，亦適用將領改一骰為 6 或自動奪權特技）：</li>
        </ul>
        <div class="formula-box">
          <span class="f-label">【奪取主動權（奪權）】判定算式</span>
          奪權總和 ＝ 紅骰 ＋ 藍骰 ＋ 目前失敗計數 ＋（選用）消耗 1 枚迴避標記（普通 ＋1 ／ 山霧 ＋2）<br/>
          ● <b>總和 ≥ 9（奪權成功）</b>：非主動方立刻奪走【主動權】標記，失敗計數歸零（同步觸發放晴與易手計次）！<br/>
          ● <b>總和 ≤ 8（奪權失敗）</b>：原主動方繼續保留主動權，<b>失敗計數立即 ＋1</b>（若係阻截突圍失敗，紅軍隨即完成突圍退場得分）！
        </div>
        <p class="meta-line"><span class="meta-k">觸發行動：</span>偵查擲出 <b>7～8（掛情報）</b>或 <b>6 以下（撲空，注意撲空會先令失敗計數 ＋1 再進入奪權！）</b>、偵察兵踩敵掛情報、【6-2. 空軍空襲】、【8. 亮牌宣告（要點／會合／任務／突圍）】、奇襲奪船成功、扎西整編、破壞橋渡、工兵搶修斷橋成功、紅軍架浮橋、國軍築碉堡、城鎮擴紅／保安團整補。</p>
      </div>

      <div class="action-detail blue-b">
        <div class="action-hdr"><span class="action-name">結尾四｜爭奪主動權（爭權・基礎保權率 58.3%）</span><span class="end-tag end-vfori">強制單骰對拚・禁棄權</span></div>
        <p class="meta-line"><span class="meta-k">核心意義：</span>雙方陷入劇烈接觸、分合整編或踩中疑兵陷阱，局勢瞬間混亂，<b>完全不允許放棄領迴避</b>，雙方強制立即擲骰拼搶下一拍主動權！</p>
        <p class="meta-line"><span class="meta-k">執行步驟：</span></p>
        <ol style="margin-bottom:6px;">
          <li>擲骰前，非主動方可選擇是否消耗 1 枚己方迴避標記（普通格 ＋1、山霧格 ＋2）；若雙方預先開啟過「改一骰為 6」將領特技，該方骰點直接設為 6。</li>
          <li><b>紅方擲 1 顆紅骰、藍方擲 1 顆藍骰</b>（爭權為兩邊各自單骰對決，不觸發動態天象）。</li>
        </ol>
        <div class="formula-box">
          <span class="f-label">【爭奪主動權（爭權）】對決算式</span>
          主動方數值 ＝ 主動方單骰點數　　對決　　非主動方數值 ＝ 非主動方單骰點數 ＋ 目前失敗計數 ＋（選用）迴避加值（＋1／＋2）<br/>
          ● <b>非主動方數值 嚴格大於（＞）主動方數值</b>：主動權易主！非主動方搶得【主動權】，失敗計數歸零（觸發放晴與易手計次）！<br/>
          ● <b>平手（＝）或 主動方較大</b>：<b>平手由原主動方保權！</b>原主動方繼續保留主動權，但<b>失敗計數立即 ＋1</b>！
        </div>
        <p class="meta-line"><span class="meta-k">觸發行動：</span>【3-1. 拆分縱隊】、【3-2. 合併調撥】、偵查擲出 <b>9～10</b>、偵查擲出 <b>11 以上卻翻出空白疑兵</b>、【7-2. 黑游擊隊伏擊】、【5. 圍殲交戰】結束。</p>
      </div>

      <div class="example-box">
        <div class="example-hdr">實戰算例：一眼看懂「奪權」與「爭權」怎麼結算！</div>
        <b>情況甲（奪權）</b>：藍方握有主動權，發動偵查掃雷擲出 5 點撲空。首先因撲空失利，<b>失敗計數由 0 升至 1</b>，接著觸發【奪權】由紅方決策。紅方選擇「發動奪權」，且暫不花迴避，擲出紅骰 {die(3,'red')} ＋ 藍骰 {die(5,'blue')} ＝ 8，加上目前失敗計數 1 ＝ <b>9（≥ 9）</b>！紅方成功搶回主動權，失敗計數歸零，換紅方連續行動！<br/>
        <b>情況乙（爭權平手）</b>：紅方剛把紅一軍團拆出 1 塊輕裝小隊，進入強制【爭權】（此時失敗計數為 1，藍方不耗迴避）。紅方擲紅骰 {die(5,'red')}（數值 5），藍方擲藍骰 {die(4,'blue')} 加失敗計數 1 ＝ 5。雙方 5 比 5 平手——依規則<b>平手由原主動方保權</b>！紅方穩保主動權，失敗計數升至 2，紅方立刻趁機執行【1. 隱匿佈霧】將兩支剛分兵的部隊蓋回問號！
      </div>

      <div class="fig-box">
        <img src="assets/rulebook/fig10_initiative_examples.png?v=4.8" alt="主動權三組實戰擲骰示範：放棄領迴避、山霧耗迴避衝9、爭權平手保權" />
        <div class="fig-cap">圖例五：【主動權】三組實戰擲骰示範：放棄奪權領迴避、山霧耗迴避（＋2）翻盤、與爭權平手原方保權</div>
      </div>
    </section>

    <!-- ==================== 第三章 ==================== -->
    <section class="chapter" id="ch3">
      <h2 class="chap-hdr">第三章｜戰場版圖、地形高程、移動力與江河渡口規則</h2>

      <div class="fig-box">
        <img src="assets/rulebook/fig02_terrain_and_rivers.png?v=4.8" alt="地形高程、公路、六大江渡口、赤水河與史實機場實景圖解" />
        <div class="fig-cap">圖例六：川黔滇湘 375 格地形版圖實景解說（高程、公路、六大江、赤水河、斷橋與五大機場）</div>
      </div>

      <h3>3.1 六角格地形元素判讀</h3>
      <ul>
        <li><b>八級高程色階（0 級～7 級）</b>：每格中央標示座標與高程等級（如 <code>2 級／912 公尺</code>）。<b>0～3 級且無山峰標記者</b>為平緩地帶（淺綠至淺土黃）；<b>4～7 級或繪有手繪山峰者</b>屬險峻山地／山峰。</li>
        <li><b>省級公路線</b>：貫穿相鄰兩格邊界的雙線道路即為公路；唯當移動部隊從甲格走入乙格所跨越的「相鄰邊界」正有公路線相連時，方享有沿公路減半優待！</li>
        <li><b>山霧格</b>：格內印有雲霧徽記之高寒多霧山區（烏蒙山、黔北密霧帶）。山霧格對普通偵查造成 <b>−1</b>、禁止空軍偵照與空襲、使山地野戰輪次縮減為最多 <b>2 輪</b>，且位於山霧格之縱隊消耗迴避標記搶權時加值翻倍至 <b>＋2</b>！</li>
        <li><b>險要關隘</b>（如婁山關等標註關隘格）：於關隘格開打山地野戰時，守方首輪享額外掩護 <b>−1</b>（奇襲除外）。</li>
        <li><b>具名城鎮與五大史實機場</b>：重慶（1602）、貴陽（1610）、昆明（0515）、瀘州（1304）、宜賓（1104）五城印有機場徽記並駐有預設藍軍守軍（詳見第八章）。</li>
      </ul>

      <h3>3.2 部隊三檔位基礎移動力對照表（與問號配額完全同步！）</h3>
      <p>為貫徹極簡好記原則，全部縱隊的基礎移動力與問號配額完全同步劃分為<b>「1～5 塊」、「6～10 塊」、「11 塊以上」</b>三大檔位：</p>
      <table class="rtbl">
        <thead>
          <tr><th>部隊顏色與類別</th><th>1～5 塊</th><th>6～10 塊</th><th>11 塊以上</th><th>特殊移動力修正</th></tr>
        </thead>
        <tbody>
          <tr><td><b>🔴 紅軍正規 ／ ⚫ 黑游擊隊</b></td><td><b>6 點</b></td><td><b>4 點</b></td><td><b>3 點</b></td><td>攜帶【大搬家輜重】時一律鎖定 <b>2 點</b></td></tr>
          <tr><td><b>⚪ 白色地方軍閥 ／ 保安團</b></td><td><b>5 點</b></td><td><b>3 點</b></td><td><b>2 點</b></td><td>白地方保安團另享山地一律 1 點減免</td></tr>
          <tr><td><b>🔵 藍色中央軍正規</b></td><td><b>4 點</b></td><td><b>3 點</b></td><td><b>2 點</b></td><td>重裝備火力優勢，但機動最緩慢</td></tr>
        </tbody>
      </table>
      <p><b>臨時特技加減</b>：若發動將領加速特技（如急進先鋒），該編隊本輪行軍移動力額外 <b>＋2 點</b>（用後清除）；若遭敵軍拆橋擾敵特技命中，己方下一次行軍移動力 <b>−1 點（最低 1 點）</b>。</p>

      <h3>3.3 地形與公路移動力消耗表（對稱高低差，不分上下山）</h3>
      <table class="rtbl">
        <thead>
          <tr><th>移動所跨地形條件</th><th>無公路相連</th><th>沿公路相連</th><th>黑游擊隊 ／ 白地方保安團</th></tr>
        </thead>
        <tbody>
          <tr><td><b>同高程平地</b>（起訖兩格高程級相同，且進入格非山峰、高程 0～3 級）</td><td><b>1 點</b></td><td><b>0.5 點</b></td><td>無路 <b>1 點</b> ／ 沿路 <b>0.5 點</b></td></tr>
          <tr><td><b>高度變化或山峰</b>（起訖兩格高程級不同，不論上坡或下坡；或進入 4～7 級／山峰格）</td><td><b>2 點</b></td><td><b>1 點</b></td><td>無路或沿路一律 <b>1 點</b><br/>（山區健步無視崎嶇！）</td></tr>
        </tbody>
      </table>

      <h3>3.4 江河、橋樑、封江渡口、斷橋與赤水河涉水完全規則</h3>
      <p>凡相鄰兩格之間隔有水系邊界時，優先按下列江河渡口規則判定通行資格與移動力消耗：</p>
      <table class="rtbl">
        <thead>
          <tr><th style="width:28%;">水系或渡口類別</th><th style="width:20%;">紅方通行資格</th><th style="width:20%;">藍方通行資格</th><th style="width:32%;">跨河移動力耗費與特殊檢定</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>一般完好橋樑 ／ 普通渡口 ／ 紅軍工兵臨時浮橋</b></td>
            <td>自由通行</td>
            <td>自由通行</td>
            <td>直接覆蓋該步地形高程消耗，固定耗 <b>1 點移動力</b>！</td>
          </tr>
          <tr>
            <td><b>★ 封江渡口</b>（長江、金沙江等大江戒嚴渡口）</td>
            <td>須先奪船放上【已奪渡船】標記始可通行</td>
            <td>自由通行</td>
            <td>通行時固定耗 <b>1 點移動力</b>。紅軍奪船前嚴禁跨越！</td>
          </tr>
          <tr>
            <td><b>掛有【斷橋斷渡】標記之橋渡</b></td>
            <td><b>全面禁止通行</b></td>
            <td><b>全面禁止通行</b></td>
            <td>亦禁止於該處奪船！必須先發動【工兵搶修斷橋／復渡】撤除標記始可恢復通車。</td>
          </tr>
          <tr>
            <td><b>六大江無橋河段</b>（長江、金沙江、烏江、岷江、沱江、嘉陵江）</td>
            <td><b>嚴禁跨越</b></td>
            <td><b>嚴禁跨越</b></td>
            <td>波濤險惡，沒有完好橋樑或渡口絕不可強渡。</td>
          </tr>
          <tr>
            <td><b>赤水河無橋河段（涉水）</b></td>
            <td>允許涉水跨越</td>
            <td>允許涉水跨越</td>
            <td><b>不阻擋通行，改擲 1 顆六面骰決定本組可用上限！</b><br/>詳見下方精確涉水判定步驟。</td>
          </tr>
        </tbody>
      </table>

      <div class="callout blue">
        <div class="callout-title">赤水河無橋涉水精確判定法（每組移動單位每輪限擲 1 次）</div>
        當某個移動單位（或同格問號堆疊）在該次行軍中<b>首次</b>試圖跨越無橋且未架浮橋之赤水河段時：<br/>
        1. 立即擲 <b>1 顆六面骰</b>（若目前處於「赤水山洪」天象，骰點 <b>−1</b> 最低 1 點，隨後清除山洪狀態；若已啟動先鋒涉水特技則免擲直取 <b>6 點</b>）。<br/>
        2. 該移動單位（或堆疊）本輪的<b>有效移動力總上限</b>立即變為 <code>原本宣告移動力</code> 與 <code>涉水單骰點數</code> 兩者之<b>較小值</b>！（例如宣告 5 點移動力、已走 2 點，涉水擲出 3 → 總上限鎖定為 3，剩餘僅 1 點；若這步跨進對岸山地耗 2 點則超過上限，該步涉水失敗無法踏入！反之若擲出 6 → 上限仍為原本 5 點，扣完跨河地形消耗後可繼續走完剩餘點數！）
      </div>

      <h3>3.5 行軍過境自動掛上【情報】標記</h3>
      <p>任何未翻開的問號算子（不論底牌真假），在移動路徑中<b>只要踏入（包含經過或停留）</b>以下格位，確認移動後該枚問號（若係同格堆疊則整疊全部問號）立即自動掛上<b>【情報】標記</b>：</p>
      <ul>
        <li>任何敵方<b>【偵察兵】</b>所在六角格；</li>
        <li>（僅針對紅方問號）任何掛有<b>【民團封鎖】</b>標記的六角格。</li>
      </ul>

      <div class="fig-box">
        <img src="assets/rulebook/fig11_hex_movement_and_chishui.png?v=4.8" alt="逐步六角格移動耗費、六大江禁越與赤水河無橋涉水單骰示範" />
        <div class="fig-cap">圖例七：逐步六角格移動耗費（0.5／1／2 點）、六大江無橋禁越、赤水河無橋涉水單骰與過境掛情報實景示範</div>
      </div>
    </section>

    <!-- ==================== 第四章 ==================== -->
    <section class="chapter" id="ch4">
      <h2 class="chap-hdr">第四章｜情報迷霧核心鐵律（暴露時機、同色清場與分隊儲備）</h2>

      <div class="fig-box">
        <img src="assets/rulebook/fig05_reserve_wipe_flip.png?v=4.8" alt="同色全真身暴露清場、分隊空白儲備欄與主動翻牌圖解" />
        <div class="fig-cap">圖例八：單隊暴露不收空白、同色全揭清場（異色不受波及）、分隊儲備欄與【9. 主動翻牌】</div>
      </div>

      <h3>4.1 走進敵格絕不自動翻牌！主動暴露的「唯三時機」</h3>
      <p>本作將偵察與交戰完全分開——<b>行軍走進敵方問號格（甚至與敵方真身同格）絕不會自動翻牌！</b>您大可讓真身或空白疑兵與敵軍擦肩而過、混跡同格虛張聲勢。己方真身除了遭敵方偵查／伏擊強制掀開外，<b>僅於以下三個主動時機</b>必須（或得以）翻開暴露：</p>
      <ol>
        <li><b>滿足勝利條件時</b>：執行【8. 亮牌宣告】達成劇本指定縱隊抵達、重兵集結據點或控制核心要點時。</li>
        <li><b>戰鬥時</b>：執行【5. 圍殲交戰】必須雙方皆為已翻開真身（紅軍強攻五大機場預設明牌守軍時自動亮牌）；亦可在戰鬥前透過【9. 主動翻牌】自行掀開己方真身。</li>
        <li><b>整編與戰場工程時</b>：執行【3. 整編／會合】下之拆分、合併、奇襲奪船、扎西整編、破壞／搶修橋渡、架設／拆除浮橋、構築碉堡、城鎮擴紅／保安團整補時，執行縱隊皆須主動亮出真身！</li>
      </ol>

      <h3>4.2 同色全真身暴露清場法則（異色絕不受波及）</h3>
      <ul>
        <li><b>單一真身暴露絕不收空白</b>：當某支縱隊真身被翻開暴露時，只要該顏色在場上<b>還有至少 1 支存活縱隊仍隱蔽於問號面</b>，地圖上該色所有的空白問號皆<b>原封不動留在原地</b>，絕不會自動飛回！</li>
        <li><b>全色所有存活真身同時暴露 ➔ 一次清光該色迷霧！</b>：一旦某個顏色（例如「紅色」）在場上<b>全部存活的真實縱隊同時處於暴露狀態</b>，地圖上該顏色剩餘的全部空白問號立刻一次性全數撤離地圖，並全數填回該色各存活縱隊之【本隊空白儲備欄】（各隊補滿至儲備上限）！</li>
        <li><b>異色完全獨立</b>：紅方正規軍全揭清場時，<b>黑色游擊隊</b>的問號分毫無損；藍方中央軍全揭清場時，<b>白色地方軍閥與地方保安團</b>的問號亦分毫無損！</li>
        <li><b>清場得分歸屬</b>：唯有因<b>敵方偵查、伏擊、空襲或野戰殲滅</b>促成全色清場時，敵方才獲得清場獎勵（該色全場首次清場 <b>＋2 勝利分</b>，日後再次清場每次 <b>＋1 勝利分</b>）。若係己方主動整編、亮牌或主動翻牌造成全色暴露，只清走空白，<b>絕不白送對手清場分</b>！</li>
      </ul>

      <h3>4.3 分隊獨立「本隊空白儲備」與空白守恆規則</h3>
      <p>地圖上的空白問號不寫編號、不歸屬特定縱隊，因此每支存活縱隊於編制卡上皆設有獨立的<b>「本隊空白儲備欄」</b>（上限 ＝ 該隊問號額度 − 1）：</p>
      <ul>
        <li><b>空白撤離後的自由歸隊</b>：每當場上某枚空白問號遭敵方掃雷撤除，或由己方透過【9. 主動翻牌】收回時，<b>持有方玩家可自由指定</b>將這枚空白放進<b>「任一支尚有儲備空位之同色存活縱隊」</b>的本隊儲備欄中！</li>
        <li><b>蓋牌嚴格只用本隊儲備</b>：日後執行【1. 隱匿佈霧】將某支已暴露真身翻回問號面時，<b>嚴格只能投放存在「該縱隊自己儲備欄」內的空白問號</b>，絕不可從地圖上直接抽回其他空白，亦不可挪用同色友軍儲備欄內的空白！（若該隊儲備欄目前為 0，仍可孤身 1 枚蓋回問號面；想帶厚霧一起蓋牌，可先用保留主動權的【9. 主動翻牌】收回遠處閒置空白存進本隊儲備！）</li>
        <li><b>兵力增減與空白總量守恆</b>：同色「場上空白問號總數 ＋ 各存活隊本隊儲備總數」永遠不得超過「該色所有存活縱隊之空白上限總和」。
          <ul>
            <li>當縱隊受創令兵力跌過門檻（例如由 6 塊打成 5 塊，空白上限由 1 增為 2）時，多出的 1 枚額度立即補入<b>該受創隊之本隊儲備欄</b>。</li>
            <li>當縱隊整補／合併跨過門檻，或有縱隊遭殲滅／突圍退場導致總上限下降時，多出的空白先自本隊儲備扣除，若仍超額再自地圖移除至符合總上限。</li>
          </ul>
        </li>
      </ul>

      <h3>4.4 真身單獨進駐戰場清除效應</h3>
      <p>每當己方一支<b>已翻開明牌真身</b>停駐、抵達或翻現於某一六角格，且該格內<b>沒有任何敵方已翻開明牌真身</b>時（即便格內有敵方未翻開問號仍算單獨進駐！），立即自動觸發以下戰場效應：</p>
      <ol>
        <li><b>驅逐敵方偵察兵</b>：格內若有敵方偵察兵，立即將其驅逐退回敵方預備區。</li>
        <li><b>藍軍焚毀紅軍浮橋</b>：若為藍方真身且該格鄰接紅軍工兵臨時浮橋，立即焚毀拆除該浮橋。</li>
        <li><b>紅軍平毀碉堡與肅清民團</b>：若為紅方真身，立即平毀格內國軍【永久碉堡群】並肅清【民團封鎖】。</li>
        <li><b>紅軍接管無守軍機場</b>：若為紅方真身且該格為五大國軍機場之一、格內藍軍警備守軍已歸零，紅軍立即控制並癱瘓該機場（全場首次佔領該機場獲 <b>＋3 勝利分</b>！）。</li>
      </ol>

      <div class="callout">
        <div class="callout-title">心理戰精髓：「高速宣告傘」與「計畫翻車」</div>
        行軍移動時，同色所有問號皆可借用<b>「場上尚未暴露之任一同色存活編隊」</b>的移動力。因此您可以把 8 塊主力拆出 1 塊輕裝小隊（紅軍 7 點高速！）並蓋回問號，使同色所有問號都披上 7 點高速外衣；然而一旦對手識破並掀開這支 1 塊輕裝小隊的真身，地圖上剩餘的同色問號便立刻喪失宣告它的資格，全線被迫退回慢速主力而拖慢節奏！
      </div>
    </section>

    <!-- ==================== 第五章 ==================== -->
    <section class="chapter" id="ch5">
      <h2 class="chap-hdr">第五章｜九大核心行動完全執行手冊（逐項詳解步驟與結尾）</h2>

      <h3>5.0 九大核心行動總覽</h3>
      <table class="rtbl">
        <thead>
          <tr><th style="width:20%;">行動編號與名稱</th><th style="width:14%;text-align:center;">須暴露真身？</th><th style="width:42%;">主要功能摘要</th><th style="width:24%;">主動權結尾</th></tr>
        </thead>
        <tbody>
          <tr><td><b>1. 隱匿佈霧</b></td><td style="text-align:center;">否（蓋回暗牌）</td><td>暴露真身蓋回問號面並投放本隊儲備空白（或原地補投本隊儲備空白）</td><td><b>保留主動權</b></td></tr>
          <tr><td><b>2. 行軍移動</b></td><td style="text-align:center;">否（正反分流）</td><td>三步驟移動：宣告編隊 → 勾選單位 → 同格堆疊同走／異格分走</td><td><b>移交主動權</b></td></tr>
          <tr><td><b>3. 整編／會合</b></td><td style="text-align:center;"><b>是</b>（除增援外）</td><td>含拆分、合併、奪船、扎西、斷橋、搶修、浮橋、碉堡、擴紅與增援共 10 項</td><td>分合 <b>爭權</b>／工程 <b>奪權</b>／失敗 <b>交權</b></td></tr>
          <tr><td><b>4. 偵查掃雷</b></td><td style="text-align:center;">否</td><td>依《表一》掃雷同格敵問號或全圖已掛【情報】之敵問號（詳第六章）</td><td>11+ 真身 <b>保權</b>／翻空白或 9~10 <b>爭權</b>／≤8 <b>奪權</b></td></tr>
          <tr><td><b>5. 圍殲交戰</b></td><td style="text-align:center;"><b>是</b>（雙方明牌）</td><td>進入三區山地梯隊野戰板激戰最多 3 輪（詳第七章）</td><td><b>爭奪主動權（爭權）</b></td></tr>
          <tr><td><b>6. 空偵／空襲</b></td><td style="text-align:center;">否（國軍專屬）</td><td>五機場 3 格非山霧格：《表二》高空偵照或空襲暴露紅軍（詳第六章）</td><td>空偵同上／空襲 <b>奪權</b></td></tr>
          <tr><td><b>7. 偵察兵／滲透／伏擊</b></td><td style="text-align:center;">否</td><td>2 格內佈設移防偵察兵；黑游擊／白保安《表三》滲透；黑游擊伏擊（詳第六章）</td><td>空地佈哨 <b>保權</b>／踩敵 <b>奪權</b>／伏擊 <b>爭權</b></td></tr>
          <tr><td><b>8. 亮牌宣告</b></td><td style="text-align:center;"><b>是</b></td><td>於劇本目標格亮牌宣告抵達、重兵集結或要點控制</td><td>達標即勝／否則<b>奪權</b></td></tr>
          <tr><td><b>9. 主動翻牌</b></td><td style="text-align:center;">主動掀 1 枚</td><td>公開翻開地圖上任 1 枚己方問號（真身明牌留格／空白示牌歸隊儲備）</td><td><b>保留主動權（免檢定）</b></td></tr>
        </tbody>
      </table>

      <h3>5.1 行動一【1. 隱匿佈霧】</h3>
      <div class="action-detail green-b">
        <div class="action-hdr"><span class="action-name">1. 隱匿佈霧（翻回問號面 · 嚴格僅動用本隊儲備空白）</span><span class="end-tag end-keep">保留主動權</span></div>
        <p class="meta-line"><span class="meta-k">前置條件：</span>主動方選定 1 支己方存活縱隊，且該縱隊滿足「目前處於已暴露明牌狀態」<b>或</b>「雖已在問號面，但本隊空白儲備欄尚有 ≥ 1 枚空白」。</p>
        <p class="meta-line"><span class="meta-k">執行步驟：</span></p>
        <ol style="margin-bottom:6px;">
          <li><b>若該縱隊為已暴露明牌</b>：將該縱隊與<b>同格內所有其他同色已暴露友軍</b>一齊蓋回問號面（產生各自之真身問號）；接著將每支蓋牌縱隊<b>自己本隊儲備欄</b>內現有的全部空白問號（受本隊上限約束），投放至該格中並將格內所有算子充分洗混！<b>注意：本隊儲備為 0 時仍可合法孤身蓋回問號面（投放 0 枚空白），絕不可自地圖他處或友軍儲備欄抽拿空白！</b></li>
          <li><b>若該縱隊原已在問號面</b>：直接將存在該縱隊本隊儲備欄內的空白問號投放至其真身所在格，並洗混該格算子。</li>
          <li><b>機場復飛檢查</b>：若係紅軍於原遭癱瘓之五大國軍機場格蓋回問號，致該機場格不再有紅軍明牌真身留駐，該機場即刻恢復運作！</li>
        </ol>
        <p class="meta-line"><span class="meta-k">行動結尾：</span><b>保留主動權</b>（不擲骰，直接繼續下一個行動）。</p>
      </div>

      <h3>5.2 行動二【2. 行軍移動】（三步驟完全細則）</h3>
      <div class="fig-box">
        <img src="assets/rulebook/fig03_three_step_movement.png?v=4.8" alt="全新三步驟行軍移動：正反嚴格分流、同格堆疊同走與抽兵拆堆" />
        <div class="fig-cap">圖例九：三步驟行軍移動流程、正反面嚴格分流、同格堆疊同走與抽兵拆堆實戰示範</div>
      </div>

      <div class="action-detail red-b allow-split">
        <div class="action-hdr"><span class="action-name">2. 行軍移動（宣告編隊 ➔ 勾選單位 ➔ 同格堆疊同走／異格分走）</span><span class="end-tag end-handover">移交主動權</span></div>
        <p class="meta-line"><span class="meta-k">步驟一｜宣告本次移動的編隊：</span></p>
        <p style="margin-top:2px;">主動方公開宣告一支己方場上存活編隊，決定本次移動之色系、基礎移動力（依 §3.2 查表並計入臨時加速／減速）及是否享有黑游擊／白保安團「山地一律 1 點」特性。<b>重要鐵律：只有尚未暴露真身的問號編隊，才可作為問號算子的移動宣告對象；已暴露之明牌真身絕不能被問號算子拿來宣告借用移動力！</b></p>
        <p class="meta-line"><span class="meta-k">步驟二｜勾選欲啟動的單位（正反面嚴格分流！）：</span></p>
        <ul style="margin-bottom:6px;">
          <li><b>情況甲（宣告的是「已翻開明牌真身」）</b>：系統僅啟動<b>該 1 支被宣告的明牌真身</b>單獨行軍。<b>非問號面朝上的真身，嚴禁與任何問號算子（或其他明牌縱隊）一起啟動！</b></li>
          <li><b>情況乙（宣告的是「未暴露之問號編隊」）</b>：玩家可自由勾選地圖上<b>任意數量（至少 1 枚，無上限）的同色問號算子</b>，不論其底牌是真身或空白！<b>同一格內不必全部勾選</b>（可刻意只勾 1 枚走出去、其餘留在原格完成「抽兵拆堆」）。所有被勾選的問號統一獲得本次宣告編隊的移動力與山地特性——免記原本歸屬，絕不從步數洩漏真身！</li>
        </ul>
        <p class="meta-line"><span class="meta-k">步驟三｜執行移動與堆疊規則：</span></p>
        <ol style="margin-bottom:6px;">
          <li><b>同格強制成疊同走</b>：凡於步驟二在<b>同一個出發格</b>同時被勾選啟動的問號算子，自動綁為<b>一個不可分割的移動堆疊</b>——它們必須走完全相同的路徑、共用同一筆移動力（跨越無橋赤水河時整疊共擲 1 顆涉水單骰），並一起停在同一終點格！不可在途中劈成兩路。</li>
          <li><b>異格分別獨立移動</b>：來自不同出發格的已啟動問號（或堆疊），各自享有完整一筆宣告移動力，各自獨立走格、選擇不同路線。</li>
          <li><b>合法結束條件</b>：至少須有 1 組啟動單位確實移動至少 1 格始可確認結束。行軍走進敵方問號格或真身格<b>絕不自動翻牌</b>；途經敵偵察兵或民團格自動掛上【情報】；若移動的是明牌真身，抵達時觸發 §4.4 真身單獨進駐效應，且離開機場格時檢查機場是否復飛。</li>
        </ol>
        <p class="meta-line"><span class="meta-k">行動結尾：</span><b>移交主動權給對手</b>（無條件換邊，失敗計數歸零，並觸發放晴與易手計次）。</p>
      </div>

      <h3>5.3 行動三【3. 整編／會合】（全 10 項子行動逐條完整規則）</h3>
      <p>【3. 整編／會合】統轄所有兵力分合、跨江奪船、斷橋搶修、陣地工程與劇本增援行動。除【3-10. 調用劇本增援】外，<b>執行下列所有整編子行動之己方縱隊皆須先主動翻開暴露真身</b>（且因係己方主動亮牌，若導致全色暴露僅清走空白、不頒發敵方清場分）：</p>

      <table class="rtbl">
        <thead>
          <tr><th style="width:18%;">子行動項目</th><th style="width:27%;">前置條件</th><th style="width:37%;">完整執行步驟與擲骰判定</th><th style="width:18%;">主動權結尾</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>3-1. 拆分縱隊</b></td>
            <td>① 該縱隊現有木塊 <b>≥ 2 塊</b>；<br/>② 己方存活總縱隊數 <b>＜ 8 支</b>；<br/>③ 該顏色尚未達編制上限（紅 5／黑 2／藍 3／白 6）；<br/>④ <b>地方保安團不可拆分</b>（限 1 支）。</td>
            <td>原縱隊亮牌，自由指定拆出 <b>1 塊至（現有 − 1）塊</b>於同格組成新支隊（亦以明牌進場）。<br/>• 原縱隊若因塊數下降而空白上限提高，增加額度補入原隊儲備；<br/>• 新支隊開局即配滿其全部空白儲備上限，無輜重；若原隊原有 ≥ 2 位將領，第 2 位將領隨新支隊分出。</td>
            <td><b>爭奪主動權（爭權）</b></td>
          </tr>
          <tr>
            <td><b>3-2. 合併調撥</b></td>
            <td>同格有 2 支<b>同色</b>存活己方縱隊（甲隊與乙隊），且接收方尚未達單隊木塊上限（12 塊／黑游擊 4 塊）。</td>
            <td>兩隊皆須亮牌暴露；由甲隊自由撥出 <b>1 塊至甲隊全數</b>予乙隊（不得超過乙隊木塊上限）。若甲隊塊數歸零則撤編並將其將領移轉給乙隊；隨即執行同色空白總量守恆修剪。</td>
            <td><b>爭奪主動權（爭權）</b></td>
          </tr>
          <tr>
            <td><b>3-3. 奇襲奪船</b><br/>（紅方專屬）</td>
            <td>紅軍縱隊位於任一<b>完好、尚未奪船</b>之「★ 封江渡口」岸邊格（若掛有斷橋標記須先搶修）。</td>
            <td>紅軍亮牌，擲<b>紅藍兩顆六面骰</b>（檢定動態天象）並套用修正：<br/>• 本隊含紅軍先鋒名將（林彪／羅炳輝／陳賡）：<b>＋1</b><br/>• 兩岸任一格有【民團封鎖】：<b>−1</b><br/>• 兩岸任一格駐有國軍江防戒嚴將領（潘佐／廖澤）：<b>−2</b><br/>● <b>總和 ≥ 6</b>：放置【已奪渡船】標記，開放紅軍跨江！<br/>● <b>總和 ≤ 5</b>：奪船受阻失敗！</td>
            <td>成功：<b>奪權</b><br/>失敗：<b>移交主動權</b></td>
          </tr>
          <tr>
            <td><b>3-4. 扎西整編</b><br/>（紅方專屬）</td>
            <td>紅軍縱隊位於 <b>1206 扎西</b>，且本局尚未完成扎西整編。</td>
            <td>紅軍亮牌，移除【扎西整編】標記並永久卸除全體紅軍之【大搬家輜重】（全軍立刻恢復輕裝三檔高速移動力；若於指定劇本選【火燒輜重】則全紅軍暴露真身換取立即輕裝，皆不加減分數）！</td>
            <td><b>奪權</b></td>
          </tr>
          <tr>
            <td><b>3-5. 破壞橋樑／焚毀渡口</b></td>
            <td>① 任一方縱隊相鄰任一完好橋樑或渡口；<br/>② 同格<b>無敵方明牌真身</b>；<br/>③ 全圖【斷橋斷渡】標記目前 <b>＜ 4 處</b>。</td>
            <td>執行縱隊亮牌，於該橋渡座標放置<b>【斷橋斷渡】</b>標記徹底封斷雙方通行；若該處原有【已奪渡船】標記，一併焚毀移除！</td>
            <td><b>奪權</b></td>
          </tr>
          <tr>
            <td><b>3-6. 工兵搶修斷橋／復渡</b></td>
            <td>① 任一方縱隊相鄰掛有【斷橋斷渡】標記之橋渡；<br/>② 同格<b>無敵方明牌真身</b>。</td>
            <td>執行縱隊亮牌，擲<b>紅藍兩顆六面骰</b>（檢定動態天象；適用「改一骰為 6」將領特技）：<br/>• <b>赤水河橋渡</b> 或 <b>陳賡指揮</b>：總和 <b>≥ 6</b> 搶通！<br/>• <b>長江／金沙江／烏江等六大江</b>：總和 <b>≥ 8</b> 搶通！<br/>● 達標即撤除【斷橋斷渡】標記恢復通行；未達標則工程受阻。</td>
            <td>成功：<b>奪權</b><br/>失敗：<b>移交主動權</b></td>
          </tr>
          <tr>
            <td><b>3-7. 紅軍工兵臨時浮橋</b></td>
            <td><b>架設</b>：紅方相鄰無橋且未架橋之赤水河段、全圖 <b>＜ 3 座</b>。<br/><b>拆除</b>：雙方任一相鄰既有臨時浮橋之縱隊。</td>
            <td>執行縱隊亮牌。架設時於該河段放置臨時浮橋（雙方跨此改固定 1 點免涉水骰）；拆除時立即移除該座臨時浮橋。</td>
            <td>架設：<b>奪權</b><br/>拆除：<b>保留主動權</b></td>
          </tr>
          <tr>
            <td><b>3-8. 國軍構築永久碉堡群</b><br/>（藍方專屬）</td>
            <td>① 藍軍位於具名城鎮或關隘格、尚未築碉；<br/>② 全圖碉堡 <b>＜ 6 處</b>；<br/>③ 格內完全無紅軍算子與明牌真身。</td>
            <td>藍軍亮牌，放置【永久碉堡群】標記（日後國軍於此格野戰守軍首輪掩護 −1，純粹強化陣地防禦，不額外加分）！</td>
            <td><b>奪權</b></td>
          </tr>
          <tr>
            <td><b>3-9. 城鎮擴紅／保安團整補</b></td>
            <td>① 位於本局尚未整補之具名城鎮；<br/>② 格內完全無敵方算子與真身；<br/>③ 該隊木塊未達滿編上限。</td>
            <td>執行縱隊亮牌，立即補充 <b>＋1 顆兵力木塊</b>，標記該城鎮本局已整補（每城每局限 1 次），並檢查空白總量守恆。</td>
            <td><b>奪權</b></td>
          </tr>
          <tr>
            <td><b>3-10. 調用劇本增援</b></td>
            <td>劇本增援清單內尚有屬於己方之可用增援項目（詳《劇本書》）。</td>
            <td>① <b>部隊增援</b>：擲<b>紅藍兩顆六面骰</b>（檢定動態天象，適用「改一骰為 6」）：<b>≥ 7</b> 依劇本指定格以完整問號額度隱蔽進場（免扣分，對手奪權）；<b>≤ 6</b> 尚未趕抵（移交主動權、日後可重試）。<br/>② <b>指揮部事件</b>（如成立新三人團）：免擲骰免扣分生效（對手奪權）。</td>
            <td>成功／事件：<b>保留主動權</b><br/>未果：<b>移交主動權</b></td>
          </tr>
        </tbody>
      </table>

      <div class="fig-box">
        <img src="assets/rulebook/fig12_reorg_split_boats_works.png?v=4.8" alt="整編核心工程分合與亮牌宣告戰略突圍圖解" />
        <div class="fig-cap">圖例十：【3. 整編／會合】拆 1 塊撐起高速傘、★封江奪船、浮橋與碉堡上限，及【8. 亮牌突圍】藍方奪權阻截圖解</div>
      </div>

      <h3>5.4 行動四【4. 偵查掃雷】、行動六【6. 空偵／空襲】、行動七【7. 偵察兵／滲透／伏擊】</h3>
      <p>此三項行動統管情報搜集、空軍打擊與游擊奇襲，涉及完整的三張偵查表、空襲轟炸表、偵察兵規則與游擊伏擊表，將於<b>第六章</b>逐表詳解。</p>

      <h3>5.5 行動五【5. 圍殲交戰】</h3>
      <p>當雙方已翻開真實縱隊位於同格（或紅軍主動亮牌強攻機場守軍）時，啟動三區山地梯隊野戰板激戰最多 3 輪，結尾進入<b>雙方爭權</b>。完整流程與四張戰鬥判定表詳載於<b>第七章</b>。</p>

      <h3>5.6 行動八【8. 亮牌宣告（達成劇本專屬地圖勝利條件）】</h3>
      <div class="action-detail">
        <div class="action-hdr"><span class="action-name">8. 亮牌宣告（為滿足劇本勝利條件主動暴露真身）</span><span class="end-tag end-si">達標立即獲勝，否則對手奪權</span></div>
        <p style="margin-top:2px;">為達成劇本專屬地圖目標（指定縱隊抵達、重兵集結木塊數或控制核心要點）時，強制令執行縱隊<b>主動翻開真身暴露</b>（主動亮牌絕不贈敵破霧勝利）：</p>
        <table class="rtbl" style="margin-bottom:6px;">
          <thead>
            <tr><th style="width:20%;">劇本目標類型</th><th style="width:20%;">代表劇本</th><th style="width:32%;">格位與敵軍清場條件</th><th style="width:28%;">結算與主動權流向</th></tr>
          </thead>
          <tbody>
            <tr><td><b>指定縱隊抵達</b></td><td>烏江一、金沙一、金沙二、赤水三、金沙三、遵義三</td><td>指定縱隊進駐劇本目標格，且格內無敵暴露真身</td><td>主動翻開真身立即達成抵達勝利！</td></tr>
            <tr><td><b>重兵集結據點</b></td><td>遵義二、烏江二、赤水二、烏江三、金沙三、遵義三</td><td>進駐集結格且格內無敵暴露真身（機場須清守軍；扎西須完成整編）</td><td>翻開真身併計同格己方木塊，達門檻即勝；未達則由對手<b>奪權</b>！</td></tr>
            <tr><td><b>控制核心要點</b></td><td>遵義三（雙控遵義與貴陽）等</td><td>進駐劇本指定要點格，且格內無敵暴露真身</td><td>翻開真身確立控制，全數控齊即勝；否則由對手<b>奪權</b>！</td></tr>
          </tbody>
        </table>
      </div>

      <h3>5.7 行動九【9. 主動翻牌（掀開己方算子・獨立行動）】</h3>
      <div class="action-detail blue-b">
        <div class="action-hdr"><span class="action-name">9. 主動翻牌（公開掀開地圖上任 1 枚己方問號算子）</span><span class="end-tag end-keep">保留主動權（不觸發任何檢定）</span></div>
        <p class="meta-line"><span class="meta-k">設計目的：</span>讓主動方在不交出主動權的前提下，靈活調度空白儲備或主動亮牌準備圍殲與接管空城！</p>
        <p class="meta-line"><span class="meta-k">執行步驟：</span>主動方挑選地圖上<b>任意 1 枚己方未翻開的問號算子</b>，當著對手的面公開翻開背面：</p>
        <ul style="margin-bottom:6px;">
          <li><b>分支甲｜背面是【真實縱隊】</b>：該縱隊立即轉為已暴露明牌並<b>留駐原格</b>（不會送給對手清場分，並立即觸發 §4.4 真身單獨進駐效應——可用於主動接管守軍已清的機場、平毀碉堡、緊接發起【5. 圍殲交戰】或提供野戰第 2 輪馳援！）。</li>
          <li><b>分支乙｜背面是【空白疑兵】</b>：<b>必須公開向對手展示確認為空白（嚴防作弊！）</b>，隨後將這枚空白撤離地圖，由您自由放入<b>任一支尚有儲備空位之同色存活縱隊的本隊儲備欄</b>中！常緊接【1. 隱匿佈霧】讓已暴露主力帶著充足厚霧重新隱身！</li>
        </ul>
        <p class="meta-line"><span class="meta-k">行動結尾：</span>無論翻出真身或空白，皆為獨立行動且<b>完全不觸發移交、奪權或爭權檢定（保留主動權）</b>！</p>
      </div>
    </section>

    <!-- ==================== 第六章 ==================== -->
    <section class="chapter" id="ch6">
      <h2 class="chap-hdr">第六章｜偵查掃雷、空襲轟炸、偵察兵與游擊伏擊完全判定手冊</h2>

      <p>本作取消舊式接觸表，將所有情報掃雷整合為<b>三種統一偵查表</b>：一律擲<b>紅藍兩顆六面骰</b>（須檢定動態天象），套用單格與輔助修正後，<b>總和達 9 以上即翻牌揭曉底牌！</b></p>

      <div class="fig-box">
        <img src="assets/rulebook/fig04_recon_worked_example.png?v=4.8" alt="單格問號偵查修正階梯與實戰計算範例" />
        <div class="fig-cap">圖例十一：目標格敵方問號數量修正階梯（+3 至 −3 封頂）與 1607 魯班場實戰加總算例</div>
      </div>

      <h3>6.1 三種偵查表發動資格與完整修正項目表</h3>
      <table class="rtbl">
        <thead>
          <tr><th style="width:20%;">偵查表別</th><th style="width:28%;">合法發動條件</th><th style="width:52%;">該表專屬修正（與下方共通修正疊加）</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>表一：實兵／情報偵查</b><br/>（行動 4）</td>
            <td>紅藍雙方皆可用。<br/>目標敵方問號須滿足：<b>① 與己方任一算子或真身同格</b>，<b>或 ② 已掛有【情報】標記</b>（免同格可全圖遠距掃雷！）。</td>
            <td>• （藍方限定）目標格位於運作中五大機場 <b>3 格內且非山霧格</b>：<b>＋1（空軍支援）</b><br/>• 目標格為<b>山霧格</b>：<b>−1</b></td>
          </tr>
          <tr>
            <td><b>表二：空軍高空偵照</b><br/>（行動 6-1）</td>
            <td><b>國軍專屬</b>；免進同格。<br/>目標紅方問號須位於運作中五大機場 <b>3 格內之非山霧格</b>（濃霧停飛時禁用）。</td>
            <td>• 目標格為<b>高山密林（4 級以上）</b>：<b>−1</b><br/>• 不計將領本省被動加值，亦不觸發省外軍閥雙 1 放水。</td>
          </tr>
          <tr>
            <td><b>表三：游擊／保安團滲透</b><br/>（行動 7）</td>
            <td>目標格內須有己方之<b>黑色游擊隊（紅方）</b>或<b>白色地方保安團（藍方，且該色尚有存活保安團）</b>同格。</td>
            <td>• 地形馴染固定 <b>＋1</b><br/>• <b>完全無視山霧格 −1 懲罰！</b></td>
          </tr>
        </tbody>
      </table>

      <table class="rtbl">
        <thead>
          <tr><th style="width:32%;">三表共通修正項目</th><th style="width:18%;text-align:center;">修正數值</th><th style="width:50%;">計算細則與舉例</th></tr>
        </thead>
        <tbody>
          <tr><td><b>目標格內敵方未翻開問號總數</b></td><td style="text-align:center;"><b>＋3 至 −3</b></td><td>1 枚 <b>＋3</b>、2 枚 <b>＋2</b>、3 枚 <b>＋1</b>、4 枚 <b>0</b>、5 枚 <b>−1</b>、6 枚 <b>−2</b>、<b>7 枚以上一律封頂 −3</b>！（僅算該格內敵方「未翻開問號」，不含已暴露敵真身）</td></tr>
          <tr><td><b>同格己方算子與真身協同</b></td><td style="text-align:center;"><b>每枚 ＋1</b></td><td>目標格內己方每有 1 枚問號算子（不論真假）或 1 支已翻開明牌真身，各加 <b>＋1</b>（無上限）。</td></tr>
          <tr><td><b>目標已掛【情報】標記</b></td><td style="text-align:center;"><b>＋2</b></td><td>該枚被點名偵查之敵方問號掛有【情報】時加 <b>＋2</b>。</td></tr>
          <tr><td><b>同格己方【偵察兵】</b></td><td style="text-align:center;"><b>＋1</b></td><td>目標格內駐有己方偵察兵哨站時加 <b>＋1</b>。</td></tr>
          <tr><td><b>將領本省被動 ／ 主動特技</b></td><td style="text-align:center;"><b>＋1 ／ ＋2 ／ −2</b></td><td>表一／表三同格含本省專長將領 <b>＋1</b>；發動己方偵查特技 <b>＋2</b>；若中了敵方反偵查奇謀特技 <b>−2</b>；若有「改一骰為 6」特技自動將較低那顆骰改為 6。</td></tr>
        </tbody>
      </table>

      <div class="callout red">
        <div class="callout-title">兩項極端自然骰面特例（先於總和結算！）</div>
        1. <b>天然雙六必中 {die(6,'red')}{die(6,'blue')}</b>：只要最終骰面為紅 6 ＋ 藍 6，不論負修正有多高，<b>總和保底視為 11 以上（必達精準識破！）</b>。<br/>
        2. <b>白色地方軍閥省外自然雙 1 {die(1,'red')}{die(1,'blue')}「保存實力」</b>：國軍進行表一或表三偵查時，若同格有跨省作戰之白色地方軍閥且原始雙骰擲出自然雙 1，軍閥消極敷衍——本次偵查總和<b>強制視為 2 點直接撲空</b>（並同步觸發黔北濃霧停飛）！
      </div>

      <h3>6.2 三表共通四級判定結果表</h3>
      <table class="rtbl">
        <thead>
          <tr><th style="width:16%;">修正後總和</th><th style="width:16%;">判定等級</th><th style="width:44%;">盤面結算效果</th><th style="width:24%;">主動權結尾</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>11 以上</b></td>
            <td><b>精準識破</b></td>
            <td><b>翻開該枚目標問號：</b><br/>• <b>底牌為真實縱隊</b>：真身暴露；若屬本局首次被偵破，偵查方獲 <b>＋1 勝利分</b>，並檢查同色全揭清場！<br/>• <b>底牌為空白疑兵</b>：空白撤除並由持有方自由歸入任一支未滿額同色存活隊儲備。</td>
            <td>翻出真身：<b>保留主動權！</b><br/>翻出空白：<b>中計不得連打，強制改為【爭權】！</b></td>
          </tr>
          <tr>
            <td><b>9～10</b></td>
            <td><b>查明虛實</b></td>
            <td>翻開該枚目標問號（真身暴露首破 ＋1 分並檢查全色清場；空白撤除由持有方自由歸入同色存活隊儲備）。</td>
            <td><b>爭奪主動權（爭權）</b></td>
          </tr>
          <tr>
            <td><b>7～8</b></td>
            <td><b>截獲線索</b></td>
            <td>不翻牌；於該目標問號掛上<b>【情報】標記</b>（日後偵查 ＋2 且免同格可遠距掃雷）。</td>
            <td><b>對手奪權</b></td>
          </tr>
          <tr>
            <td><b>6 以下</b></td>
            <td><b>撲空失利</b></td>
            <td>不翻牌；<b>失敗計數立刻 ＋1</b>（在對手決定奪權之前即先加上去！）。</td>
            <td><b>對手奪權</b></td>
          </tr>
        </tbody>
      </table>

      <div class="fig-box">
        <img src="assets/rulebook/fig13_air_scout_ambush.png?v=4.8" alt="空軍空襲轟炸、偵察兵佈哨踩敵與黑游擊隊隱密伏擊圖解" />
        <div class="fig-cap">圖例十二：【6-2. 空軍空襲轟炸】運作機場 3 格半徑、【7-1. 偵察兵佈哨】2 格圈與【7-2. 黑游擊隊隱密伏擊】實景圖解</div>
      </div>

      <h3>6.3 行動六之二【6-2. 空軍空襲轟炸】（國軍專屬判定表）</h3>
      <p><b>前置條件：</b>國軍主動權；目標必須為<b>已翻開暴露之紅軍真實縱隊</b>，且位於運作中五大機場 <b>3 格內之非山霧格</b>（濃霧停飛時禁用）。</p>
      <div class="formula-box">
        <span class="f-label">【空軍空襲轟炸】判定算式（擲紅藍兩顆六面骰，須檢定動態天象）</span>
        空襲總和 ＝ 紅骰 ＋ 藍骰 ＋ 地形修正（0 級平地／盆地 <b>＋1</b>，其餘 0）＋ 目標規模修正（≥ 6 塊 <b>＋1</b>｜4～5 塊 <b>0</b>｜≤ 3 塊 <b>−1</b>）
      </div>
      <table class="rtbl">
        <thead>
          <tr><th style="width:20%;">空襲總和</th><th style="width:55%;">轟炸戰果</th><th style="width:25%;">主動權結尾</th></tr>
        </thead>
        <tbody>
          <tr><td><b>11 以上</b></td><td>重創轟炸！目標紅軍損耗 <b>2 顆兵力木塊</b>（藍方獲重創 ＋1 分；若全殲再獲 ＋3 分並檢查清場）。</td><td rowspan="3" style="vertical-align:middle;"><b>紅方奪權</b></td></tr>
          <tr><td><b>9～10</b></td><td>命中目標！目標紅軍損耗 <b>1 顆兵力木塊</b>（若全殲獲 ＋3 分並檢查清場）。</td></tr>
          <tr><td><b>8 以下</b></td><td>炸彈落空，無戰損；<b>失敗計數立即 ＋1</b>！</td></tr>
        </tbody>
      </table>

      <h3>6.4 行動七之一【7-1. 偵察兵佈設與移防】完全規則</h3>
      <ul>
        <li><b>數量上限</b>：紅藍雙方每方全圖上限各為 <b>4 枚</b>偵察兵。</li>
        <li><b>部署距離</b>：須放置於距離己方任一問號算子或已翻開真身 <b>2 格以內（含同格，按相鄰六角格步數計算）</b>，且<b>不可與己方既有偵察兵重疊同格</b>。若己方偵察兵已達 4 枚上限，可挑選場上任意 1 枚舊偵察兵移防至新的合法格位。</li>
        <li><b>兩種主動權結尾</b>：
          <ul>
            <li>若目標格內<b>沒有敵方問號</b>：潛伏佈哨完成，<b>保留主動權</b>！</li>
            <li>若目標格內<b>已有敵方問號</b>：格內所有敵方問號立刻全數自動掛上<b>【情報】標記</b>，結尾觸發<b>對手奪權</b>！</li>
          </ul>
        </li>
      </ul>

      <h3>6.5 行動七之二【7-2. 黑游擊隊隱密伏擊】（紅方專屬判定表）</h3>
      <p><b>前置條件：</b>紅方主動權；須有一支存活之<b>黑色游擊隊</b>（無論隱蔽於問號或明牌暴露皆可發動，<b>發動伏擊不強制暴露游擊隊！</b>）與目標位於同一六角格。合法目標限以下兩種之一：<b>甲、已暴露的藍方真實縱隊</b>；或 <b>乙、已掛有【情報】標記的藍方問號算子</b>。</p>
      <div class="formula-box">
        <span class="f-label">【黑游擊隊隱密伏擊】判定算式（擲紅藍兩顆六面骰，須檢定動態天象）</span>
        伏擊總和 ＝ 紅骰 ＋ 藍骰 ＋ 高山密林（目標格高程 ≥ 4 級 <b>＋2</b>）＋（僅限目標甲：敵暴露真身移動力 ≤ 2 點 <b>＋2</b>）
      </div>
      <table class="rtbl">
        <thead>
          <tr><th style="width:22%;">伏擊目標類型</th><th style="width:18%;">伏擊總和</th><th style="width:40%;">判定結果</th><th style="width:20%;">主動權結尾</th></tr>
        </thead>
        <tbody>
          <tr><td rowspan="3"><b>甲、已暴露國軍真身</b></td><td><b>12 以上</b></td><td>致命伏擊！目標損耗 <b>2 顆兵力木塊</b>（並計重創／殲滅分）。</td><td rowspan="6" style="vertical-align:middle;"><b>一律進入<br/>雙方爭權！</b></td></tr>
          <tr><td><b>9～11</b></td><td>奇襲命中！目標損耗 <b>1 顆兵力木塊</b>。</td></tr>
          <tr><td><b>8 以下</b></td><td>伏擊撲空；<b>失敗計數 ＋1</b>。</td></tr>
          <tr><td rowspan="3"><b>乙、掛【情報】敵問號</b></td><td><b>11 以上</b></td><td>逼翻該問號：若為<b>真身</b>，立即暴露且順勢多打掉 <b>1 顆木塊</b>；若為<b>空白</b>，直接撤除歸還敵方儲備！</td></tr>
          <tr><td><b>9～10</b></td><td>逼翻該問號（真身暴露、無額外損傷；空白撤除歸還敵方儲備）。</td></tr>
          <tr><td><b>8 以下</b></td><td>伏擊撲空；<b>失敗計數 ＋1</b>。</td></tr>
        </tbody>
      </table>
    </section>

    <!-- ==================== 第七章 ==================== -->
    <section class="chapter" id="ch7">
      <h2 class="chap-hdr">第七章｜【5. 圍殲交戰】三區山地梯隊野戰完全手冊與戰鬥表</h2>

      <p>只有貨真價實的真實部隊才能正面交鋒！本遊戲的戰鬥並非簡單比大小，而是將戰場展開至<b>三區山地梯隊野戰板</b>（分為<b>遠區、近區、貼近區</b>），完整重現「中央軍遠距重火器壓制」與「紅軍搶進貼近白刃穿插」的不對稱山地野戰博弈！</p>

      <h3>7.1 開戰資格、戰場輪次與開局掩護準備</h3>
      <ol>
        <li><b>開戰資格</b>：主動方必須有一支<b>已翻開明牌真身</b>，與敵方一支<b>已翻開明牌真身</b>位於同一六角格，始可發起【5. 圍殲交戰】。（特例：紅軍縱隊位於尚有守軍之五大國軍機場格時，即便紅軍尚在問號面亦可發起強攻，系統將於開戰瞬間自動翻開該紅軍真身！）</li>
        <li><b>最大交戰輪次</b>：一般六角格最多激戰 <b>3 輪</b>；若戰場位於<b>山霧格</b>，視線受阻最多僅戰 <b>2 輪</b>。若任一方全殲或成功脫離則提早結束。</li>
        <li><b>開局首輪地形與工事掩護（僅套用於第 1 輪開火，奇襲成功時全數失效！）</b>：
          <ul>
            <li>守方位於<b>險要關隘</b>格：首輪守方獲得掩護 <b>1</b>；</li>
            <li>守方為<b>機場警備守軍</b>：首輪獲得城防掩護 <b>＋1</b>；</li>
            <li>格內建有國軍<b>【永久碉堡群】</b>：首輪國軍獲得掩護 <b>＋1</b>（以上地形／城防／碉堡合計<b>最高疊至 2</b>）；</li>
            <li>若國軍參戰將領具備首輪築碉特技（如周渾元／何鍵，或已預先開啟築碉），未遭奇襲時首輪國軍掩護直接設為 <b>2</b>！（註：部分劇本特規如彭德懷奇襲婁山關可破除首輪關隘掩護。）</li>
          </ul>
        </li>
      </ol>

      <h3>7.2 奇襲先攻檢定（快打慢、少打多）</h3>
      <p>開戰部署前，立即檢查攻守雙方之基礎條件：當<b>攻方移動力 嚴格大於（＞）守方移動力</b>，且<b>攻方木塊數 小於或等於（≤）守方木塊數</b>時，攻方立即擲 <b>1 顆六面骰</b>進行奇襲檢定：</p>
      <ul>
        <li><b>擲出 5 或 6（★ 奇襲先攻成功！）</b>：發生三大關鍵效果——① 守方喪失全部第 1 輪地形、關隘、碉堡、城防與築碉掩護；② 守方所有梯隊開局被迫落入<b>近區（區號 1）</b>，攻方則正常從遠區（區號 0）發起突擊；③ <b>第 1 輪開火改為「攻方先射、立即扣除守方戰損，存活守軍始得還擊」</b>！</li>
        <li><b>擲出 1～4（或未達條件）</b>：正常開戰——雙方所有梯隊開局皆置於<b>遠區（區號 0）</b>，第 1 輪雙方同步開火。</li>
      </ul>

      <div class="fig-box">
        <img src="assets/rulebook/fig07_mountain_battle_board.png?v=4.8" alt="三區山地梯隊野戰板、四段射程擲骰法與四大進階規則圖解" />
        <div class="fig-cap">圖例十三：三區山地梯隊野戰板、四段射程擲骰法（3 骰取低 2／正常 2 骰／3 骰取高 2）與完整戰鬥修正總覽</div>
      </div>

      <h3>7.3 木塊編梯隊、旗艦將領與 🛡 前衛遮蔽線</h3>
      <ul>
        <li><b>每 1～3 塊編成 1 支作戰梯隊</b>：開戰前將雙方縱隊的兵力木塊，每 <b>3 塊</b>拆成一支獨立作戰梯隊，餘數自成最後一隊（例如：8 塊縱隊 ＝ 3 塊第 1 梯隊 ＋ 3 塊第 2 梯隊 ＋ 2 塊第 3 梯隊；2 塊縱隊 ＝ 2 塊第 1 梯隊）。</li>
        <li><b>旗艦將領梯隊</b>：雙方之「第 1 梯隊」為<b>旗艦梯隊</b>，承載該縱隊將領的戰術值與猛攻／改骰特技。若旗艦梯隊遭全殲，旗艦身分自動移轉給己方現存木塊最多的存活梯隊。</li>
        <li><b>🛡 前衛遮蔽線鐵律</b>：只要己方在<b>近區（1）</b>或<b>貼近區（2）</b>尚有任何存活梯隊，敵方即<b>嚴禁點名射擊己方位於遠區（0）的旗艦梯隊</b>！必須先打穿或逼退前衛，始能直搗敵帥！</li>
      </ul>

      <h3>7.4 每輪步驟一：開火階段與完整戰鬥判定表</h3>
      <p>除「奇襲第 1 輪」由攻方先開火先扣血外，其餘各輪皆由<b>雙方所有存活梯隊先指定合法目標，再同步開火結算戰損</b>！每一支開火梯隊依序查閱以下三張核心戰鬥表：</p>

      <h4>戰鬥表甲｜四段射程擲骰表（依「開火梯隊區號 ＋ 目標梯隊區號」決定擲骰方式！）</h4>
      <p style="margin-top:2px;">各區域編號：<b>遠區 ＝ 0</b>、<b>近區 ＝ 1</b>、<b>貼近區 ＝ 2</b>。將開火方與目標方所在區號相加，對照下表擲骰取得「保留兩骰和」：</p>
      <table class="rtbl">
        <thead>
          <tr><th style="width:18%;">雙方所在區域</th><th style="width:12%;text-align:center;">區號和</th><th style="width:16%;">射程級別</th><th style="width:26%;">擲骰方式與骰面示範</th><th style="width:28%;">戰術特性</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>遠區 ↔ 遠區</td>
            <td style="text-align:center;"><b>0</b></td>
            <td><b>極遠射程</b></td>
            <td><b>擲 3 顆六面骰，捨棄最高 1 顆</b>（取較低 2 顆相加）<br/>例：{die(2,'red')}{die(4,'blue')}{die(6,'red',True)} ＝ <b>6</b></td>
            <td>命中偏難；<b>藍中央軍享重火器 ＋1</b>，遠距壓制佔優！</td>
          </tr>
          <tr>
            <td>遠區 ↔ 近區</td>
            <td style="text-align:center;"><b>1</b></td>
            <td><b>遠距射程</b></td>
            <td><b>正常擲 2 顆六面骰相加</b><br/>例：{die(3,'red')}{die(5,'blue')} ＝ <b>8</b></td>
            <td>標準交火；<b>藍中央軍仍享重火器 ＋1</b>！</td>
          </tr>
          <tr>
            <td>近區 ↔ 近區<br/>遠區 ↔ 貼近<br/>近區 ↔ 貼近</td>
            <td style="text-align:center;"><b>2 或 3</b></td>
            <td><b>近距射程</b></td>
            <td><b>正常擲 2 顆六面骰相加</b><br/>例：{die(4,'red')}{die(5,'blue')} ＝ <b>9</b></td>
            <td>中近距肉搏前奏；藍軍失去重火器優勢，敵移 3 隊變慢速大靶！</td>
          </tr>
          <tr>
            <td>貼近 ↔ 貼近</td>
            <td style="text-align:center;"><b>4</b></td>
            <td><b>貼近肉搏</b></td>
            <td><b>擲 3 顆六面骰，捨棄最低 1 顆</b>（取較高 2 顆相加）<br/>例：{die(2,'red',True)}{die(5,'blue')}{die(6,'red')} ＝ <b>11</b></td>
            <td>白刃決死！極高機率打出 12 以上雙塊傷害與致命重創！</td>
          </tr>
        </tbody>
      </table>

      <h4>戰鬥表乙｜十項火力修正完全計算表</h4>
      <div class="formula-box">
        <span class="f-label">【單一梯隊開火總和公式】</span>
        火力總和 ＝ 保留兩骰和 ＋ 本梯隊木塊數 ＋ 兵種修正 ＋ 旗艦將領 ＋ 慢速大靶 ＋ 標定射界 ＋ 將領猛攻 − 己方掩護 − 目標掩護
      </div>
      <table class="rtbl">
        <thead>
          <tr><th style="width:28%;">修正項目</th><th style="width:16%;text-align:center;">加減值</th><th style="width:56%;">精確適用條件</th></tr>
        </thead>
        <tbody>
          <tr><td><b>1. 本梯隊現存木塊數</b></td><td style="text-align:center;"><b>＋1 ～ ＋3</b></td><td>該開火梯隊目前存活幾顆木塊就加幾點（3 塊滿編梯隊 ＋3，殘餘 1 塊梯隊 ＋1）。</td></tr>
          <tr><td><b>2. 藍中央軍遠距重火器</b></td><td style="text-align:center;"><b>＋1</b></td><td>僅限<b>藍色中央軍</b>梯隊，且本次射擊落於<b>極遠射程（和 0）</b>或<b>遠距射程（和 1）</b>時生效。</td></tr>
          <tr><td><b>3. 黑游擊隊輕武器</b></td><td style="text-align:center;"><b>−1</b></td><td><b>黑色游擊隊</b>缺乏重火力，正面野戰開火常駐 <b>−1</b>。</td></tr>
          <tr><td><b>4. 旗艦將領戰術值</b></td><td style="text-align:center;"><b>依將領卡</b></td><td>僅<b>旗艦梯隊</b>加計該縱隊主帥之戰術值（一般為 0、＋1 或 ＋2）。</td></tr>
          <tr><td><b>5. 白色地方軍閥本省作戰</b></td><td style="text-align:center;"><b>＋1</b></td><td>僅白色地方軍閥之<b>旗艦梯隊</b>，於該將領所屬本省境內作戰時額外 <b>＋1</b>（王家烈除外）。</td></tr>
          <tr><td><b>6. 慢速大靶目標</b></td><td style="text-align:center;"><b>＋1</b></td><td>目標所屬縱隊移動力 <b>≤ 2 點</b>時全射程皆 <b>＋1</b>；若目標移動力為 <b>3 點</b>，則僅於<b>近距（和 2～3）</b>或<b>貼近（和 4）</b>時 <b>＋1</b>。</td></tr>
          <tr><td><b>7. 標定射界</b></td><td style="text-align:center;"><b>＋1</b></td><td>第 2 輪起，該開火梯隊連續鎖定<b>同一支敵方梯隊</b>，且該目標上一輪機動階段<b>未變換區域</b>時自動 <b>＋1</b>！</td></tr>
          <tr><td><b>8. 將領猛攻特技</b></td><td style="text-align:center;"><b>＋2</b></td><td>若開戰前已啟動將領猛攻特技（如橫刀立馬），套用於己方旗艦梯隊首發開火（用後清除）。</td></tr>
          <tr><td><b>9. 己方山地掩護自射懲罰</b></td><td style="text-align:center;"><b>−1</b></td><td>若本開火梯隊於上一輪開啟了【山地掩護】標記（或首輪擁有掩護），自身開火須扣 <b>−1</b>。</td></tr>
          <tr><td><b>10. 目標掩護／關隘／碉堡／城防</b></td><td style="text-align:center;"><b>−1 或 −2</b></td><td>扣除目標梯隊本輪持有之掩護值（山地掩護 −1、關隘／碉堡／城防 −1～−2、首輪築碉特技 −2）。</td></tr>
        </tbody>
      </table>

      <p><b>⚠ 省外軍閥自然雙 1 規避</b>：若白色地方軍閥於省外作戰，且該梯隊「保留之兩顆骰子」恰好為自然雙 1 {die(1,'red')}{die(1,'blue')}，該梯隊立即<b>取消本次射擊並擅自往後撤退 1 區</b>（最低退至遠區）！</p>

      <h4>戰鬥表丙｜火力傷害與 💥 致命重創判定表（四段射程統一門檻！）</h4>
      <table class="rtbl">
        <thead>
          <tr><th style="width:24%;">火力總和 ／ 特殊條件</th><th style="width:18%;text-align:center;">造成戰損</th><th style="width:58%;">詳細結算與戰果計分</th></tr>
        </thead>
        <tbody>
          <tr><td><b>8 以下</b></td><td style="text-align:center;"><b>未命中（0 塊）</b></td><td>火力遭山地地形或掩護化解，目標無損。</td></tr>
          <tr><td><b>9 ～ 11</b></td><td style="text-align:center;"><b>打掉 1 塊</b></td><td>立即自目標梯隊（並同步自其所屬縱隊）移除 1 顆兵力木塊。</td></tr>
          <tr><td><b>12 以上</b></td><td style="text-align:center;"><b>打掉 2 塊</b></td><td>立即自目標梯隊移除 2 顆兵力木塊（超過該梯隊殘存塊數之溢出傷害不波及其他梯隊）。</td></tr>
          <tr><td><b>💥 致命重創</b><br/>（已命中且保留兩骰為自然雙 6 {die(6,'red')}{die(6,'blue')} <b>或</b> 總和 ≥ 14）</td><td style="text-align:center;"><b>額外再 ＋1 塊！</b></td><td>在原傷害基礎上<b>額外多打掉 1 顆木塊</b>（最高可單發打空整支 3 塊梯隊！），且令敵方於本場野戰剩餘所有輪次的<b>脫離檢定永久累計 −2</b>！</td></tr>
        </tbody>
      </table>
      <ul>
        <li><b>殿後擋傷特技</b>：若紅方同格駐有具備自動擋傷特技之將領（如董振堂），該輪紅軍受損時自動擋下最多 2 顆木塊戰損。</li>
        <li><b>極簡戰損計分與一骰兩用將領戰死</b>：每自敵方<b>縱隊表</b>移除 1 顆兵力木塊即獲 <b>＋1 分</b>（機場城市守軍不計分）。當某縱隊最後 1 顆木塊被移除時，直接比對該次原始紅藍雙骰：<b>攻方顏色骰 ＞ 守方顏色骰</b>則實際提供修正的 <b>1 位指揮將領戰死</b>（攻方額外 <b>＋2 分</b>），否則逃走不加分；若同輪雙方同時打光對方最後 1 塊，雙方同時各自判定！（詳見第九章。）</li>
      </ul>

      <h3>7.5 可選步驟：💣 紅軍近戰穿插／手榴彈突擊表（紅軍正規專屬）</h3>
      <p>每輪主開火結算後、清除本輪掩護前，若紅軍場上尚有符合條件之梯隊，紅方可宣告發動<b>近戰穿插手榴彈突擊</b>：</p>
      <ul>
        <li><b>發動資格（須全部滿足）</b>：① 屬於<b>紅色正規軍</b>梯隊（黑游擊不可）；② 該梯隊本場野戰<b>尚未發動過</b>近戰穿插（每梯隊每戰限 1 次）；③ 該梯隊本輪<b>未開啟掩護</b>；④ 該梯隊位於<b>貼近區（2）</b>，<b>或</b>位於<b>近區（1）且紅軍主帥為先鋒名將（林彪／彭德懷／陳賡／羅炳輝）</b>；⑤ 國軍至少有 1 支存活梯隊位於近區（1）或貼近區（2）。</li>
        <li><b>判定方式（完全無視一切山地掩護、關隘、碉堡與城防！）</b>：每支符合條件之紅軍梯隊對目標擲<b>紅藍兩顆六面骰</b>，加上敵方慢速修正（目標移動力 ≤ 2 點 <b>＋2</b>；移動力 3 點 <b>＋1</b>；4 點以上 0）：</li>
      </ul>
      <table class="rtbl">
        <thead>
          <tr><th style="width:24%;">手榴彈突擊總和</th><th style="width:22%;text-align:center;">戰損結果</th><th style="width:54%;">說明</th></tr>
        </thead>
        <tbody>
          <tr><td><b>11 以上</b></td><td style="text-align:center;"><b>直打 2 塊！</b></td><td>手榴彈撕開防線，無視掩護直接打掉目標梯隊 2 顆木塊！</td></tr>
          <tr><td><b>10</b></td><td style="text-align:center;"><b>直打 1 塊！</b></td><td>成功投彈壓制，無視掩護打掉目標梯隊 1 顆木塊！</td></tr>
          <tr><td><b>9 以下</b></td><td style="text-align:center;"><b>未成突破（0 塊）</b></td><td>突擊遭壓回，該梯隊本戰之穿插次數仍視同消耗完畢。</td></tr>
        </tbody>
      </table>
      <p><b>本輪開火尾聲</b>：清除場上所有【山地掩護】與首輪掩護標記。若任一方已全殲，或已完成本戰最大輪次（一般 3 輪／山霧 2 輪），野戰立即結束（跳至 §7.8）！否則進入步驟二「機動階段」。</p>

      <h3>7.6 每輪步驟二：機動與山地掩護階段（慢速方先動！）</h3>
      <p>由<b>基礎移動力較慢的一方先宣告機動</b>（若雙方移動力相同，則由<b>守方</b>先宣告），另一方看清對手意向後再後手應對！每一方可令己方全體存活梯隊集體選擇以下操作之一：</p>
      <ul>
        <li><b>推進（＋1 區）</b>：由遠區進至近區，或由近區衝入貼近區（貼近區不可再進）。</li>
        <li><b>維持原區（0 區）</b>：原地陣地對射（方便下輪累積「標定射界 ＋1」）。</li>
        <li><b>拉開距離（−1 區）</b>：由貼近區退至近區，或由近區退至遠區（退入遠區有助下輪脫離戰場！）。</li>
        <li><b>加掛【山地掩護】標記（可選）</b>：可於機動同時宣告施放【山地掩護】，令下輪敵方射擊本方 <b>−1</b>（但本方下輪自射亦 <b>−1</b>，且無法發動近戰穿插）。</li>
        <li><b>機場守軍限制</b>：五大機場預設藍軍警備守軍死守工事，區域固定鎖定為 <b>0 變動</b>（不可前進亦不可後撤），但仍可選擇開啟掩護。</li>
      </ul>

      <h3>7.7 每輪步驟三：脫離戰場階段與戰鬥表丁（脫離檢定表）</h3>
      <p>機動結束後，任一方若不願繼續硬拚，可宣告嘗試脫離戰場（<b>機場警備守軍死守城防，永不脫離！</b>）。脫離有<b>甲、乙兩種方式</b>：</p>
      <table class="rtbl">
        <thead>
          <tr><th style="width:22%;">脫離方式</th><th style="width:52%;">執行規則與完整修正公式</th><th style="width:26%;">判定結果</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>方式甲｜擲骰強行脫離</b><br/>（紅藍兩顆六面骰）</td>
            <td><b>脫離總和 ＝ 紅骰 ＋ 藍骰 ＋ 以下各項加減：</b><br/>• 己方全部存活梯隊皆位於<b>遠區（0）</b>：<b>＋2</b><br/>• 敵方仍有任一存活梯隊逼近至<b>近區或貼近區（≥ 1）</b>：<b>−1</b><br/>• 己方基礎移動力<b>慢於</b>對手：<b>−1</b><br/>• 隊內含殿後名將（如董振堂）：<b>＋2</b><br/>• 本場野戰累計承受之「💥 致命重創」罰值：每次 <b>−2</b></td>
            <td><b>總和 ≥ 9</b>：全軍安全脫離，野戰立即結束！<br/><b>總和 ≤ 8</b>：脫離失敗，被迫進入下一輪交火！</td>
          </tr>
          <tr>
            <td><b>方式乙｜消耗 1 枚【迴避機動】標記</b><br/>（免擲骰！）</td>
            <td>自該參戰縱隊消耗 1 枚【迴避機動】標記：<br/>• 若己方僅剩 <b>1 支梯隊</b>，或<b>所有存活梯隊皆在遠區（0）</b> ➔ <b>全隊立即安全脫離</b>，野戰結束！<br/>• 若尚有多支梯隊分布前線，但遠區（0）有梯隊 ➔ <b>先掩護遠區 1 支梯隊安全撤出戰場</b>，其餘梯隊留下續戰！</td>
            <td>必然成功（全撤結束，或局部撤走 1 支遠區梯隊續戰）！</td>
          </tr>
        </tbody>
      </table>

      <h3>7.8 第 2 輪友軍馳援與野戰結束結算</h3>
      <ul>
        <li><b>★ 第 2 輪同格暴露友軍馳援</b>：若戰鬥進入第 2 輪，且雙方於該六角格內尚有其他<b>已翻開明牌之己方存活縱隊</b>（每方最多自動投入兵力最大的 <b>1 支</b>），該友軍將於第 2 輪開火前自動編成梯隊投入<b>遠區（0）</b>參戰！</li>
        <li><b>野戰結束流程</b>：一旦戰鬥因全殲、脫離或打滿最大輪次而結束，關閉野戰板返回大地圖，依序檢查：① 同色全揭清場；② 五大機場控制得分（若守軍清空且紅真身留駐）；③ 終局勝負條件。若尚未終局，一律進入<b>【爭奪主動權（爭權）】</b>！</li>
      </ul>

      <div class="example-box">
        <div class="example-hdr">實戰算例：完整一輪三區山地野戰計算示範！</div>
        <b>戰況</b>：紅三軍團（彭德懷，戰術 ＋2，6 塊木塊，移動力 4）於平地 1708 遵義主動圍殲已暴露的中央第一縱隊（吳奇偉，戰術 ＋2，6 塊木塊，移動力 3）。無關隘、無碉堡。<br/>
        <b>① 奇襲檢定</b>：紅方移動力 4 ＞ 藍方 3，且紅方 6 塊 ≤ 藍方 6 塊 ➔ 符合奇襲條件！紅方擲單骰得 <b>5</b>（5～6 成功）！藍軍被迫落入<b>近區（1）</b>，紅軍自<b>遠區（0）</b>發動奇襲先攻！<br/>
        <b>② 編制梯隊</b>：雙方各 6 塊，均編成「第 1 旗艦梯隊（3 塊）」與「第 2 梯隊（3 塊）」。<br/>
        <b>③ 奇襲第 1 輪紅軍先開火</b>：紅第 1 旗艦梯隊（遠區 0）射擊藍第 1 梯隊（近區 1），區號和 0＋1＝1 屬<b>遠距射程（擲 2 骰）</b>。擲出 {die(4,'red')}{die(5,'blue')} ＝ 9，加本梯隊木塊 <b>＋3</b>、加彭德懷旗艦戰術 <b>＋2</b>（藍移 3 在遠距非慢速大靶、無掩護）＝ <b>14</b>！<br/>
        <b>④ 傷害與致命重創</b>：14 ≥ 12 原本打 2 塊，且因總和 ≥ 14 觸發<b>💥 致命重創</b>再多打 <b>1 塊</b>——單發直接將 3 塊滿編的藍第 1 梯隊全殲（藍方本戰脫離累計 −2，藍旗艦自動轉移至藍第 2 梯隊）！紅第 2 梯隊接著射擊藍第 2 梯隊，假設再打掉 1 塊。<br/>
        <b>⑤ 倖存守軍還擊</b>：僅存 2 塊的藍第 2 梯隊（近區 1）還擊紅第 1 梯隊（遠區 0），遠距擲 2 骰得 {die(3,'red')}{die(5,'blue')} ＝ 8，加木塊 ＋2、加藍中央遠距重火器 ＋1、加吳奇偉旗艦戰術 ＋2 ＝ <b>13（≥ 12）</b>，亦反手打掉紅第 1 梯隊 2 塊！<br/>
        <b>⑥ 機動與脫離</b>：藍方移動力 3 較慢須先動，選擇退至遠區並加掛【山地掩護】；紅方後動選擇衝進近區壓迫！脫離階段藍方嘗試強脫，擲兩骰得 7，加全在遠區 ＋2、減紅軍在近區壓迫 −1、減藍速慢於紅 −1、減致命重創罰值 −2 ＝ <b>5（＜ 9）</b>，脫離失敗被迫續戰第 2 輪！
      </div>

      <div class="fig-box">
        <img src="assets/rulebook/fig14_battle_worked_walkthrough.png?v=4.8" alt="遵義三區山地野戰一輪完整實戰拆解圖解" />
        <div class="fig-cap">圖例十四：遵義三區山地野戰一輪完整實戰拆解（奇襲先攻 → 致命重創 → 手榴彈穿插 → 慢速先動與脫離／迴避撤退）</div>
      </div>
    </section>

    <!-- ==================== 第八章 ==================== -->
    <section class="chapter" id="ch8">
      <h2 class="chap-hdr">第八章｜五大機場守軍、動態天象與將領通用規則</h2>

      <div class="fig-box">
        <img src="assets/rulebook/fig15_airbase_and_weather.png?v=4.8" alt="五大機場守軍攻堅留駐生命週期與雙骰動態山區天象圖解" />
        <div class="fig-cap">圖例十五：五大機場預設藍守軍攻堅留駐癱瘓與復飛流程，以及自然雙 1 濃霧停飛／雙 6 赤水山洪動態天象圖解</div>
      </div>

      <h3>8.1 五大史實機場預設藍軍守軍與留駐癱瘓規則</h3>
      <table class="rtbl">
        <thead>
          <tr><th>機場城市（座標）</th><th style="text-align:center;">開局預設藍守軍</th><th>守軍特性與癱瘓條件</th></tr>
        </thead>
        <tbody>
          <tr><td><b>重慶（1602）、貴陽（1610）、昆明（0515）</b></td><td style="text-align:center;">各 <b>3 塊藍木塊</b></td><td rowspan="2">① 明牌駐守、不可移動、死守不退、首輪享城防掩護 <b>−1</b>；<br/>② 不佔國軍 8 支編制上限，不產生問號，<b>不在國軍縱隊表上故移除不計入戰損積分</b>；<br/>③ 紅軍問號進格<b>不自動翻牌</b>（可佯攻誘敵）；欲癱瘓須由紅軍真身亮牌打贏全部守軍並肅清同格國軍真身！<br/>④ <b>留駐維持鐵律</b>：必須保持至少 1 支紅軍<b>明牌真身</b>駐守城內，該機場方維持停飛（於特定機場劇本亦為勝利要件）；一旦紅軍撤離或蓋回問號，機場即刻復飛！</td></tr>
          <tr><td><b>瀘州（1304）、宜賓（1104）</b></td><td style="text-align:center;">各 <b>2 塊藍木塊</b></td></tr>
        </tbody>
      </table>

      <h3>8.2 動態雙骰山區天象（零額外擲骰！）</h3>
      <p>本作不另設天象擲骰階段，凡對局中進行任何<b>戰略紅藍雙骰檢定</b>（包括：三種偵查表、空襲轟炸、游擊伏擊、奇襲奪船、工兵搶修斷橋、調用劇本增援、奪權擲骰），只要原始自然骰面恰好開出以下極端對子，立即同步觸發山區天象（教學局除外）：</p>
      <ul>
        <li><b>自然雙 1 {die(1,'red')}{die(1,'blue')} ➔ 【天無三日晴・黔北濃霧停飛】</b>：低雲濃霧籠罩全區，國軍五大機場即刻全線停飛（禁空軍偵照、禁空襲轟炸、表一空援歸零），直到<b>下一次主動權易手</b>自動放晴！</li>
        <li><b>自然雙 6 {die(6,'red')}{die(6,'blue')} ➔ 【赤水山洪暴漲】</b>：河水驟漲！使下一次無橋涉渡赤水河之涉水單骰強制 <b>−1（最低 1 點）</b>，並立即沖毀地圖上 <b>1 座紅軍工兵臨時浮橋</b>（若有）！</li>
      </ul>

      <h3>8.3 將領系統通用規則（個別史實將領明細詳見《劇本書》）</h3>
      <p>戰場上的指揮官分為「隨隊將領」與「總部督戰將領」兩類，遵循以下統一規則：</p>
      <ol>
        <li><b>隨隊將領與戰術值</b>：每位將領綁定於劇本指定的縱隊中（拆分縱隊且原隊有 2 位以上將領時，第 2 位隨新分隊行動；合併撤編時將領併入接收隊）。隨隊將領提供之<b>戰術值（0～＋2）</b>於山地野戰由該隊之「旗艦梯隊」套用。己方在暗牌狀態下可於真身問號角標暗認將領，對手完全看不見。</li>
        <li><b>將領主動特技與次數上限</b>：每位將領擁有 1 項專屬歷史特技與固定使用次數（一般為 1 次，總部全軍統籌／督整為 2 次）。<b>除少數特技直接進入偵查或於奪權視窗發動外，主動方於自己行動階段發動將領主動特技一律保留主動權！</b></li>
        <li><b>總部督戰將領與二局破密常駐重整</b>：總部將領不綁定於單一作戰棋子，只要己方中樞尚未覆滅皆可隨時遠程施展。此外，每當整場對局之<b>主動權易手累計滿 3 輪（第 3、6、9… 次）</b>且紅軍中樞尚存時，紅軍自動重整獲得 <b>1 次「二局破密」</b>免費貼情報機會！</li>
        <li><b>白色地方軍閥省籍雙面刃規則</b>：部分白色地方軍閥帶有省籍（川／黔／滇／湘）——於<b>本省境內</b>作戰時，旗艦野戰火力額外 <b>＋1</b>（王家烈除外，部分名將兼享本省偵查 ＋1）；但一旦跨出本省赴<b>省外</b>作戰，只要於非空偵之偵查或野戰開火擲出<b>自然雙 1 {die(1,'red')}{die(1,'blue')}</b>，即觸發「保存實力」——偵查強制撲空、野戰取消射擊並擅自後撤 1 區！</li>
      </ol>

      <h3>8.4 隨隊將領戰死（一骰兩用）與最高統帥終局鐵律</h3>
      <p>本作將領系統與紅藍雙骰深度整合，<b>完全不加擲額外骰子</b>即可演繹沙場斬將與統帥安危：</p>
      <ol>
        <li><b>何時判定將領戰死</b>：唯有當一支帶有隨隊將領之縱隊，其<b>最後 1 顆兵力木塊被移除（全隊覆滅）</b>的那一刻，才進行將領戰死判定（部隊尚存 1 塊以上時絕不判定）。若野戰同一輪中<b>雙方剛好同時打掉對方最後 1 塊</b>，則雙方同時各自判定。</li>
        <li><b>紅藍原始雙骰一骰兩用</b>：直接檢視剛才移除最後 1 塊的那組<b>原始紅藍雙骰點數</b>——若<b>攻擊方顏色骰點數 嚴格大於（＞） 守方顏色骰點數</b>（紅打藍看紅骰 ＞ 藍骰；藍打紅看藍骰 ＞ 紅骰），則該縱隊<b>實際擔任指揮、提供擲骰修正的那 1 位將領戰死</b>（攻擊方額外獲 <b>＋2 分</b>）；若點數平手或守方骰較大，該將領成功逃走（對手不加分）。若同隊原本有多位將領，其餘未提供修正者一律逃走！</li>
        <li><b>👑 最高統帥（毛澤東 ／ 蔣中正）終局鐵律</b>：於毛澤東（軍委縱隊）或蔣中正（委員長行營縱隊）進駐地圖之劇本，一旦該統帥所在縱隊最後 1 顆木塊被移除，<b>無論當次紅藍雙骰判為戰死或逃走，敵方一律當場直接獲勝！</b>（游擊隊與地方保安團依劇本可配將領，亦可不配將領。）</li>
      </ol>
    </section>

    <!-- ==================== 第九章 ==================== -->
    <section class="chapter" id="ch9">
      <h2 class="chap-hdr">第九章｜極簡戰損計分與五大劇本勝利原型</h2>

      <h3>9.1 全遊戲唯一計分規則（徹底砍除雜燴計分！）</h3>
      <p>《赤水情報戰》貫徹極簡設計哲學——<b>並非每場劇本都算分數</b>！凡劇本勝利條件包含「戰鬥積分達標」時，全場只看以下唯一兩條戰損計分（實體桌上直接把從對方縱隊表打掉的木塊放進自己計分盤即可）：</p>
      <table class="rtbl">
        <thead>
          <tr><th style="width:28%;">計分項目</th><th style="width:18%;text-align:center;">分值</th><th style="width:54%;">精確觸發條件與鐵律</th></tr>
        </thead>
        <tbody>
          <tr><td><b>移除對方縱隊表 1 顆木塊</b></td><td style="text-align:center;"><b>＋1 分</b></td><td>凡透過野戰開火、手榴彈穿插、空軍空襲、黑游擊伏擊或將領特技，每自<b>敵方縱隊表</b>移除 1 顆兵力木塊即得 1 分。<b>⚠ 移除國軍五大機場之城市警備守軍木塊絕不加分！</b></td></tr>
          <tr><td><b>擊斃對方指揮將領</b></td><td style="text-align:center;"><b>＋2 分</b></td><td>移除敵縱隊最後 1 塊木塊時，該次原始紅藍雙骰若<b>攻方顏色骰 ＞ 守方顏色骰</b>，提供擲骰修正之單一指揮將領戰死，攻方額外 ＋2 分（平手或守方骰大則將領逃走不加分）。</td></tr>
        </tbody>
      </table>

      <h3>9.2 五大劇本專屬勝利原型與共通終局鐵律</h3>
      <p>每一場正式戰役（詳見配套《劇本書》）皆依史實設計獨特勝利條件，不再千篇一律刷分：</p>
      <ol>
        <li><b>👑 最高統帥全滅即勝（共通鐵律）</b>：凡場上有毛澤東或蔣中正親自坐鎮之縱隊，一旦該隊木塊歸零（<b>無論戰死或逃走</b>），對方立刻獲勝！另若任一方場上全部縱隊歸零，對手亦立即獲勝。</li>
        <li><b>純戰鬥積分型</b>（如《遵義一》）：紅藍雙方比拚純戰損積分（木塊 ＋1、斬將 ＋2），率先達劇本目標分數者直接獲勝！</li>
        <li><b>指定縱隊抵達型</b>（如《烏江一》、《金沙一》、《金沙二》）：指定核心縱隊以已暴露真身安全抵達目標格（且無敵真身同格）立即獲勝！</li>
        <li><b>重兵集結據點型</b>（如《遵義二》、《赤水二》、《烏江三》）：在劇本指定戰略格內，以己方暴露真身集結達指定木塊總數（無敵真身同格）立即獲勝！</li>
        <li><b>全面破霧與癱瘓機場型</b>（如《赤水一》、《烏江二》、《赤水三》、《金沙三》、《遵義三》）：透過敵方偵查或殲滅令對方指定色群<b>全部存活真身同時暴露一次（掌握對方全部行蹤）</b>，或攻克並留駐癱瘓指定國軍機場，立即宣告勝利！</li>
      </ol>
    </section>

    <!-- ==================== 第十章 ==================== -->
    <section class="chapter" id="ch10">
      <h2 class="chap-hdr">第十章｜新手上桌實戰演練：連續四動完整示範</h2>

      <p>讀完前九章規則後，讓我們透過一段連貫的四動實戰推演，搭配下方真實川黔版圖四連環實景圖解，親眼看看<b>主動權、三步驟行軍、偵察兵、掃雷中計爭權、主動翻牌收空白與隱匿佈霧</b>如何環環相扣！</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig16_four_action_walkthrough.png?v=4.8" alt="新手上桌連續四動真實版圖實戰演練圖解" />
        <div class="fig-cap">圖例十六：新手上桌連續四動真實版圖實戰演練（土城—茅台—魯班場—婁山關—遵義）</div>
      </div>

      <div class="example-box">
        <div class="example-hdr">第一動｜紅方主動權：發動【2. 行軍移動】抽兵拆堆佯攻</div>
        <b>盤面</b>：紅方握有主動權（失敗計數 0）。在 1507 茅台疊有 3 枚紅色問號（內含 8 塊的紅一軍團真身與 2 枚空白疑兵）；另在 1505 土城隱蔽著 1 支剛拆出、尚未暴露的 1 塊紅軍輕裝分隊（移動力高達 <b>7 點</b>！）。<br/>
        <b>執行</b>：紅方發動【2. 行軍移動】——<br/>
        • <b>步驟一（宣告編隊）</b>：宣告尚未暴露的「1 塊紅軍輕裝分隊」，全體啟動的紅問號統一獲得 <b>7 點移動力</b>！<br/>
        • <b>步驟二（勾選單位）</b>：紅方在 1507 茅台刻意<b>只勾選其中 2 枚問號</b>（1 枚留守原地演空城），並同時勾選 1505 土城的 1 枚問號。<br/>
        • <b>步驟三（同格成疊、異格分走）</b>：茅台同時勾選的 2 枚綁成 1 疊，一舉推進至 1607 魯班場（仍保持雙問號護盾）；土城那 1 枚則獨立向北佯攻赤水渡口！<br/>
        <b>結尾</b>：行軍結束無條件<b>移交主動權給藍方</b>（失敗計數保持 0）！
      </div>

      <div class="example-box">
        <div class="example-hdr">第二動與第三動｜藍方主動權：空地佈哨保權連打 ➔ 掃雷卻中計爭權！</div>
        <b>藍方第 1 招（7-1. 偵察兵）</b>：藍方剛接管主動權，先派 1 枚藍偵察兵潛伏到空無一人的 1707 婁山關卡點。因格內無紅軍問號，藍方<b>保留主動權</b>繼續出招！<br/>
        <b>藍方第 2 招（6-1. 空軍高空偵照表二）</b>：藍方自貴陽機場（運作中、距離 3 格內）起飛，對 1607 魯班場（非山霧、2 枚紅問號）點名其中 1 枚發動高空偵照！<br/>
        • <b>計算修正</b>：目標格有 2 枚敵問號 <b>＋2</b>，無己方算子、無高山減值 ➔ 總修正 <b>＋2</b>。<br/>
        • <b>擲骰結算</b>：藍方擲出紅骰 {die(4,'red')} ＋ 藍骰 {die(5,'blue')} ＝ 9，加修正 2 ＝ <b>11（精準識破！）</b>。藍方原本期待翻出真身就能保權連打，怎料翻開背面卻是<b>【空白疑兵】</b>！<br/>
        • <b>空白歸隊與中計爭權</b>：該枚空白撤離地圖，紅方自由選擇將它放進「紅一軍團本隊儲備欄（0/1 → 1/1）」。因翻出空白不得免費連打，強制進入<b>【爭奪主動權（爭權）】</b>！紅方擲紅骰 {die(5,'red')}、藍方擲藍骰 {die(3,'blue')}（失敗計數 0），紅 5 ＞ 藍 3 —— <b>紅方成功搶回主動權！</b>
      </div>

      <div class="example-box">
        <div class="example-hdr">第四動｜紅方主動權：【9. 主動翻牌】＋【1. 隱匿佈霧】保權二連擊！</div>
        <b>盤面</b>：紅方剛搶回主動權，此時紅三軍團正於遵義城外處於明牌暴露狀態，且本隊空白儲備為 0，怕下拍遭國軍空襲與圍殲。<br/>
        <b>紅方第 1 招（9. 主動翻牌）</b>：紅方挑選遠方 1505 土城的一枚閒置紅空白，向藍方公開翻開驗明為空白後撤離地圖，指定放入<b>紅三軍團本隊儲備欄（0/1 → 1/1）</b>——此為獨立行動，<b>保留主動權</b>！<br/>
        <b>紅方第 2 招（1. 隱匿佈霧）</b>：紅方緊接對紅三軍團發動隱匿佈霧，將紅三軍團蓋回問號面並把剛剛充實的 1 枚本隊儲備空白一併投入該格洗混——同樣<b>保留主動權</b>！紅軍瞬間化霧隱身，接下來仍握有主動權可從容決定發動【2. 行軍移動】或反手偵查藍軍！
      </div>
    </section>

    <!-- ==================== 封底附錄：玩家隨身速查頁 ==================== -->
    <section class="chapter" id="appendix">
      <h2 class="chap-hdr">封底附錄｜玩家隨身速查表（建議單頁列印置於桌邊）</h2>
      <div class="quick-grid">
        <div class="quick-box">
          <h4>一、四色問號配額與儲備上限（含真身 1 枚）</h4>
          • <b>紅正規（限 5）／藍中央（限 3）／白軍閥（白合限 6）</b>：<br/>
            11+ 塊 ＝ <b>1 枚（儲備 0）</b>｜6～10 塊 ＝ <b>2 枚（儲備 1）</b>｜≤ 5 塊 ＝ <b>3 枚（儲備 2）</b>。<br/>
          • <b>黑游擊隊（限 2，≤4 塊）＆白地方保安團（限 1，≤4 塊）</b>：固定 <b>4 枚（儲備 3）</b>。<br/>
          • 單方存活縱隊上限 <b>8 支</b>；異色絕不可假冒；單隊暴露不收空白，唯全色所有存活真身同時暴露才清光該色空白。
        </div>
        <div class="quick-box">
          <h4>二、三檔位移動力與地形跨河耗費</h4>
          • <b>紅／黑</b>：1~5 塊 <b>6</b>｜6~10 塊 <b>4</b>｜11+ 塊 <b>3</b>（輜重鎖 2）。<br/>
          • <b>白軍閥／保安團</b>：1~5 塊 <b>5</b>｜6~10 塊 <b>3</b>｜11+ 塊 <b>2</b>。<br/>
          • <b>藍中央軍</b>：1~5 塊 <b>4</b>｜6~10 塊 <b>3</b>｜11+ 塊 <b>2</b>。<br/>
          • <b>同高程平地</b> 1（沿路 0.5）；<b>高低差／山峰</b> 2（沿路 1；黑／保安團一律 1）；<b>橋渡浮橋</b> 1；<b>六大江無橋禁越</b>；<b>斷橋禁行</b>；<b>赤水無橋擲單骰</b>取較小值。
        </div>
        <div class="quick-box">
          <h4>三、主動權四種結尾與極簡戰損計分</h4>
          • <b>保留（100%）</b>：1. 隱匿佈霧、9. 主動翻牌、偵查 11+ 真身、空地佈哨、拆浮橋、多數將領特技。<br/>
          • <b>移交（0%・計數歸零）</b>：2. 行軍移動結束、奪船／搶修／增援失敗、主動讓權。<br/>
          • <b>奪權（敵二選一）</b>：棄權領 ＋1 迴避；或 <b>兩骰＋計數＋可耗迴避（＋1／霧＋2）≥ 9</b> 搶權，敗計數 ＋1。<br/>
          • <b>極簡計分</b>：移除敵縱隊表木塊 <b>＋1</b>（機場守軍不計）、紅藍原骰攻大擊斃指揮將領 <b>＋2</b>；<b>毛澤東／蔣中正全滅即敵勝！</b>
        </div>
        <div class="quick-box">
          <h4>四、三種偵查表、空襲與伏擊速查</h4>
          • <b>敵問號修正</b>：1枚 <b>+3</b>｜2枚 <b>+2</b>｜3枚 <b>+1</b>｜4枚 <b>0</b>｜5枚 <b>−1</b>｜6枚 <b>−2</b>｜7+枚 <b>−3</b>。<br/>
          • <b>偵查加減</b>：同格己算子各 <b>+1</b>｜情報 <b>+2</b>｜己偵察兵 <b>+1</b>｜表一空援 <b>+1</b>／山霧 <b>−1</b>｜表二高山 <b>−1</b>｜表三 <b>+1（無視山霧）</b>｜雙六必中！<br/>
          • <b>偵查結果</b>：<b>11+</b> 真身保權／空白爭權｜<b>9~10</b> 翻牌爭權｜<b>7~8</b> 掛情報奪權｜<b>≤6</b> 計數+1 奪權。<br/>
          • <b>空襲（兩骰＋平地+1＋規模±1）</b>：11+ 打 2、9~10 打 1、≤8 落空（紅奪權）。<br/>
          • <b>黑游擊伏擊（兩骰＋高山+2＋敵移≤2加+2）</b>：對真身 12+ 打 2、9~11 打 1；對情報問號 9+ 翻（11+ 真身多打 1），皆爭權。
        </div>
        <div class="quick-box" style="grid-column:span 2;">
          <h4>五、【5. 圍殲交戰】三區山地野戰完整戰鬥速查表（上限 3 輪／山霧 2 輪・戰後雙方爭權）</h4>
          • <b>奇襲先攻</b>：攻方移動力 ＞ 守方 且 木塊數 ≤ 守方，擲單骰 <b>5～6</b> 成功（守方入近區失首輪掩護，第 1 輪攻方先射先扣血）。<br/>
          • <b>四段射程擲骰法（區號：遠 0、近 1、貼近 2）</b>：<b>極遠（和 0）＝ 3 骰取低 2</b>｜<b>遠距（和 1）＝ 2 骰</b>｜<b>近距（和 2~3）＝ 2 骰</b>｜<b>貼近（和 4）＝ 3 骰取高 2</b>。<br/>
          • <b>火力總和</b> ＝ 保留兩骰 ＋ 木塊數(1~3) ＋ 藍中央極遠／遠距(＋1) − 黑游擊(1) ＋ 旗艦戰術(含白軍閥本省＋1) ＋ 慢速大靶(敵移≤2全距＋1；敵移3近/貼近＋1) ＋ 標定(＋1) ＋ 特技(＋2) − 己掩護(1) − 敵掩護／關隘／碉堡／城防(1~2)。<br/>
          • <b>統一傷害門檻</b>：<b>9～11 打 1 塊</b>｜<b>12 以上 打 2 塊</b>｜<b>💥 致命重創（保留雙 6 或 ≥ 14）額外再 ＋1 塊且敵本戰脫離累計 −2</b>！<br/>
          • <b>💣 紅軍近戰穿插</b>：貼近（或先鋒名將於近區）未開掩護紅正規每梯隊每戰限 1 次，兩骰＋敵慢速(移≤2加+2／移3加+1)，<b>無視一切掩護：10 打 1、11+ 打 2</b>！<br/>
          • <b>脫離檢定</b>：兩骰 ＋ 全在遠區(+2) ＋ 敵近迫(−1) ＋ 慢於敵(−1) ＋ 殿後(+2) − 重創罰值 <b>≥ 9</b> 全撤；或耗 1 迴避全撤遠區／撤出 1 遠區梯隊。
        </div>
        <div class="quick-box" style="grid-column:span 2;">
          <h4>六、工程門檻、機場守軍與動態天象速查</h4>
          • <b>奪船（★封江）</b>：兩骰＋先鋒+1 −民團1 −江防2 <b>≥ 6</b> 成奪權、敗交權｜<b>斷橋（限 4 處）</b>：亮牌破壞奪權；<b>搶修</b>赤水河／陳賡 <b>≥ 6</b>、六大江 <b>≥ 8</b>（成奪權、敗交權）｜<b>劇本增援</b>：兩骰 <b>≥ 7</b> 保權、≤6 交權。<br/>
          • <b>五大機場守軍</b>：重慶／貴陽／昆明 <b>3 塊藍</b>、瀘州／宜賓 <b>2 塊藍</b>（不計戰損分）；擊潰且紅明牌真身留駐始癱瘓停飛；撤離或蓋牌立即復飛。<br/>
          • <b>動態天象（戰略雙骰自然開出）</b>：自然雙 1 {die(1,'red')}{die(1,'blue')} <b>黔北濃霧停飛</b>（至下次易手放晴）；自然雙 6 {die(6,'red')}{die(6,'blue')} <b>赤水山洪</b>（下次涉水 −1 並沖毀 1 浮橋）。
        </div>
      </div>
      <div class="callout" style="margin-top:12px;text-align:center;">
        <b>《赤水情報戰》線上版網址：</b>https://robin640411-beep.github.io/chishui-intel-war/<br/>
        本手冊專注完整遊戲規則與戰鬥表；十二場史實與假想戰役開局配置與二十二位史實將領明細，詳見配套《劇本書》或線上大廳。
      </div>
    </section>

  </main>
</body>
</html>
"""

# 1. Strict zero-English-abbreviation check on visible HTML text!
visible_text = re.sub(r"<style[\s\S]*?</style>", " ", HTML_CONTENT)
visible_text = re.sub(r"<[^>]+>", " ", visible_text)
forbidden = re.findall(r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|vs)\b", visible_text)
if forbidden:
    raise RuntimeError(f"FORBIDDEN ENGLISH ABBREVIATION FOUND IN RULEBOOK TEXT: {set(forbidden)}")

with open(HTML_OUT, "w", encoding="utf-8") as f:
    f.write(HTML_CONTENT)
print("Generated HTML:", HTML_OUT)

# 2. Render A4 PDF using local Chrome Headless!
chrome_bin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
file_url = "file://" + HTML_OUT
cmd = [
    chrome_bin,
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--user-data-dir=/tmp/chishui_chrome_pdf",
    "--no-pdf-header-footer",
    f"--print-to-pdf={PDF_ARCHIVE}",
    file_url,
]
res = subprocess.run(cmd, capture_output=True, text=True)
if res.returncode != 0 or not os.path.exists(PDF_ARCHIVE):
    print("Chrome stdout:", res.stdout)
    print("Chrome stderr:", res.stderr)
    raise RuntimeError(f"Chrome headless print-to-pdf failed with code {res.returncode}")

shutil.copy2(PDF_ARCHIVE, PDF_WEB)
sz_mb = os.path.getsize(PDF_ARCHIVE) / (1024 * 1024)
print(f"Generated PDF: {PDF_ARCHIVE} ({sz_mb:.2f} MB)")
print(f"Copied Web PDF: {PDF_WEB}")
