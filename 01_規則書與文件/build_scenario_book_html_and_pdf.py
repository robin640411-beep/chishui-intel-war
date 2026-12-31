#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式劇本書與將領圖鑑 — 線上閱讀網頁（scenario_book.html）與印刷版 A4 手冊生成器
- 參考《赤水追擊戰》劇本書之史實引言、戰役脈絡、按規模由小至大編排與戰後簡報評級，
  全面改編為 100% 符合《赤水情報戰》四色雙面問號算子、暗牌洗混、五大機場預設守軍、
  斷橋斷渡、分隊空白儲備與開放戰區動態任務之專屬劇本書！
- 直接讀取 02_線上網頁版/game_data.js 權威資料，確保每場劇本之格號、木塊、移動力、問號額度、
  開局佈放格、標記與將領數值與線上版 100% 同步。
- 內建十三張高解析真實版圖開局配置圖例（sc00_setup.png ~ sc12_setup.png）與 22 位史實將領全彩頭像。
- 純繁體中文、零英文縮寫、零舊版木條／圓柱／接觸表殘留（內建嚴格斷言檢查）。
"""
import os
import re
import json
import html
import shutil
import subprocess
from collections import Counter

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
DOCS_DIR = os.path.join(WEB, "docs")
RULE_DIR = os.path.join(ROOT, "01_規則書與文件")
os.makedirs(DOCS_DIR, exist_ok=True)

HTML_OUT = os.path.join(WEB, "scenario_book.html")
PDF_ARCHIVE = os.path.join(RULE_DIR, "赤水情報戰_正式劇本書與將領圖鑑.pdf")
PDF_WEB = os.path.join(DOCS_DIR, "赤水情報戰_正式劇本書與將領圖鑑.pdf")

VER = "4.8"
PDF_DL_HREF = (
    "docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E5%8A%87%E6%9C%AC%E6%9B%B8%E8%88%87%E5%B0%87%E9%A0%98%E5%9C%96%E9%91%91.pdf"
    f"?v={VER}"
)
RULEBOOK_HREF = f"rulebook.html?v={VER}"
PLAYERAID_HREF = f"player_aid.html?v={VER}"


def load_game_data():
    node_code = f"""
    const fs = require('fs');
    const code = fs.readFileSync({json.dumps(os.path.join(WEB, 'game_data.js'))}, 'utf8');
    const ctx = {{ window: {{}} }};
    new Function('window', code)(ctx.window);
    const d = ctx.window.INTEL_GAME_DATA;
    process.stdout.write(JSON.stringify({{ hexes: d.hexes, leaders: d.leaders, scenarios: d.scenarios }}));
    """
    res = subprocess.run(["node", "-e", node_code], capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def calc_unit_quota(u):
    if u["color"] == "black" or u.get("isSecurityCorps"):
        return 4
    c = u["cubes"]
    if c >= 11:
        return 1
    if c >= 6:
        return 2
    return 3


def calc_unit_mp(u, zhaxi_done):
    if u.get("hasBaggage") and not zhaxi_done:
        return 2
    n = max(1, u["cubes"])
    col = u["color"]
    if col in ("red", "black"):
        if n <= 5:
            return 6
        if n <= 10:
            return 4
        return 3
    if col == "white":
        if n <= 5:
            return 5
        if n <= 10:
            return 3
        return 2
    # blue
    if n <= 5:
        return 4
    if n <= 10:
        return 3
    return 2


def fmt_hex(hid, hexes):
    h = hexes.get(hid)
    if not h:
        return hid
    nm = h.get("name", "")
    return f"{hid} {nm}" if nm else hid


def fmt_seed_hexes(seeds, hexes):
    cnt = Counter(seeds)
    seen = []
    for s in seeds:
        if s not in seen:
            seen.append(s)
    parts = []
    for s in seen:
        lbl = fmt_hex(s, hexes)
        if cnt[s] > 1:
            parts.append(f"<b>{lbl}（×{cnt[s]} 枚）</b>")
        else:
            parts.append(lbl)
    return "、".join(parts)


COLOR_BADGE = {
    "red":   ('<span class="cbadge cb-red">★ 紅正規</span>', "每塊 1,000 人"),
    "black": ('<span class="cbadge cb-black">◆ 黑游擊</span>', "每塊 300 人 · 山峰 1 點"),
    "blue":  ('<span class="cbadge cb-blue">● 藍中央</span>', "每塊 3,000 人 · 遠距＋1"),
    "white": ('<span class="cbadge cb-white">▲ 白軍閥</span>', "每塊 2,500 人"),
    "sec":   ('<span class="cbadge cb-sec">▲ 白保安團</span>', "每塊 2,500 人 · 山峰 1 點"),
}

# 10 Tutorial Steps (100% synced with tutorial.js)
TUTORIAL_STEPS_DOC = [
    ("認識四色雙面問號算子", "觀察左側編制名單與地圖上 1507 茅台明牌的【紅一軍團】，理解紅、黑、藍、白四色問號互不相通與己方透視角標。"),
    ("執行【1. 隱匿佈霧】", "選中暴露中的紅一軍團執行隱匿佈霧：蓋回紅問號面並把本隊儲備的 1 枚空白投入同格洗混，保留主動權！"),
    ("執行【7. 派出偵察兵】", "將 1 枚紅方偵察兵派往距己方 2 格內的 1608 格，立即為格內敵方問號掛上「情報（下次偵查 ＋2）」標記！"),
    ("執行【2. 行軍移動】（三步驟）", "① 宣告尚未暴露的紅方編隊決定移動力 → ② 勾選欲啟動的紅問號（同格不必全選） → ③ 同格整疊同走、異格獨立移動，完畢移交主動權！"),
    ("體驗非輪流【主動權】與奪權／爭權", "觀察藍方連打行動；當跳出【奪取主動權】視窗時，抉擇擲兩骰加失敗計數 ≥ 9 搶回主動權，或放棄奪權實領 ＋1 迴避標記！"),
    ("執行【4. 偵查掃雷】（單格問號修正）", "對敵方問號格發動表一偵查，體驗「單格 1 敵問號 ＋3、每多 1 枚 －1（封頂 －3）；同格己算子各 ＋1；情報 ＋2；偵察兵 ＋1；目標 ≥ 9」公式！"),
    ("領悟【同色全真身暴露清場】鐵律", "確認單支真身被掀開時同色空白不消失；唯獨同色全部存活真身同時暴露才清光該色空白（且絕不波及異色）！"),
    ("執行【8. 亮牌宣告】達標示範", "於指定據點主動翻開己方真身宣告達標，理解唯有在達成勝利條件、圍殲交戰或整編時才須主動暴露真身！"),
    ("學習【5. 圍殲交戰】三區山地野戰", "牢記唯有雙方均為已翻開真身且同格始可開戰，每 1～3 塊編成一梯隊於遠／近／貼近三區交鋒；移除敵縱隊表木塊 ＋1 分、一骰兩用斬將 ＋2 分！"),
    ("結業邁向十二場正式戰役", "熟稔以上九招後，即可關閉教學或續玩本局，正式挑戰由小到大十二場第二版極簡新規戰役！"),
]

# Authoritative pure-《赤水情報戰》v2.1 scenario content (zero wood-stick/old-VP remnants!)
SCENARIO_CONTENT = {
    0: {
        "short_title": "新手實戰教學 · 迷霧初啼",
        "epigraph": "「虛則實之，實則虛之；疑兵滿山，莫辨真身。」",
        "scene": "1935 年 2 月下旬，茅台、魯班場（苟壩）、婁山關與遵義山區。本教學局專為初次接觸《赤水情報戰》的指揮官設計，場上僅配置紅、黑、藍、白四色共 5 支精簡縱隊，讓您於十個循序漸進的步驟中，親手體驗蓋霧佈疑、三步驟宣告移動、偵察兵卡點、單格問號掃雷、同色全揭清場、主動亮牌宣告與三區山地野戰！",
        "red_goal": "跟著十步實戰指引依序操作：將 1507 茅台的紅一軍團隱匿佈霧，善用川南黑游擊與紅九軍團穿插，偵破並圍殲婁山關（1707）或遵義（1708）的國軍追兵！",
        "kmt_goal": "演練中央軍（吳奇偉）與黔北地方保安團（4 枚白色問號）協同防禦，運用偵察兵與表三保安團滲透反掃紅軍問號，迫使紅一與紅九軍團同時暴露觸發紅色全揭清場！",
        "special_rules": [
            "<b>明牌開局示範【隱匿佈霧】</b>：開局時唯有 <b>紅一軍團（1507 茅台，8 塊）</b>以明牌真身面向置於版圖，其對應的 <b>1 枚空白紅問號</b>先置於紅一軍團「本隊空白儲備欄」內，供您第一步立刻練習【1. 隱匿佈霧】蓋牌補霧！",
            "<b>四色獨立演練</b>：本局同時備齊紅正規（2 支）、黑游擊（1 支，固定 4 問號）、藍中央（1 支）與白地方保安團（1 支，上限 4 塊固定 4 問號），完整展示異色互不相通與保安團免受山霧遮蔽之特性。",
            "<b>純淨教學局設定</b>：本教學局採純淨十步實戰演練，完成指引後可自由續戰或切入十二場正式戰役。",
        ],
        "tactics_red": "第一步先將紅一軍團隱匿佈霧（保留主動權），隨即派出偵察兵幫 1608 白保安團掛情報，再宣告尚未暴露的紅九軍團（6 點移動力）拉動全部紅問號快速逼近魯班場與遵義。",
        "tactics_kmt": "白地方保安團擁有 4 枚白色問號，最適合分散於 1608、1707、1808 充當外圍迷霧眼線，保護僅有 2 枚藍問號的中央第一縱隊免遭紅軍過早點名。",
        "end_cond": "完成十步實戰指引即宣告結業；自由續戰時以全殲敵軍或自行約定戰損目標判定勝負。",
        "debrief": None,
    },
    1: {
        "short_title": "烏江一 · 孤軍唱空城（藍方先手）",
        "epigraph": "「那時我們只有三千人，卻要在烏江北岸擺出三萬大軍的架勢——白天滿山插紅旗、吹衝鋒號，夜裡多燒火堆、發假電報，硬是把敵人幾個師牽在北岸轉圈子。」——何長工（紅九軍團政委）回憶錄",
        "tactics_red": "紅九軍團（4 塊・6 點高速）有東西兩條逃生目標（1207 鎮雄與 2207 梵淨山），務必用 3 枚紅問號雙向拉扯、並以 4 枚無將領黔北黑游擊替主力擋道或干擾王家烈！千萬別讓紅黑兩支真身同時暴露，否則藍方直接全面破霧獲勝！",
        "tactics_kmt": "把握藍方先手！先調王家烈與黔北保安團緊貼 1807／1907 搶先掃雷並封鎖東出梵淨山走廊，一旦掀中紅九軍團真身（立即清光紅霧），立刻合圍強攻或順勢搜出黑游擊直接全面破霧奪勝！",
    },
    2: {
        "short_title": "金沙一 · 急襲皎平渡",
        "epigraph": "「金沙江兩岸高山聳立，江面寬闊水急。一旦敵人把船燒光，我們三萬人就要被壓在江邊打背水戰！」——劉伯承（紅軍總參謀長兼先遣司令）",
        "tactics_red": "開局不要暴露陳賡幹部團（4 塊・6 點移動力）！先宣告尚未暴露的陳賡讓 5 枚紅問號分撲皎平渡與洪門渡，待抵達渡口南岸才突然亮牌發動陳賡特技免骰必奪渡船、一舉跨江直衝 0410 會理！同時嚴防損血過多讓藍方湊滿 5 分！",
        "tactics_kmt": "孫渡滇軍已前壓至 0713／0613 公路要衝！一旦翻開陳賡真身，紅問號將再也不能宣告 6 點高速；藍方應善用昆明機場空偵＋空襲追炸暴露紅軍，或逼紅軍硬碰硬拼滿 5 分戰損積分（移除縱隊木塊 ＋1、一骰兩用斬將 ＋2）直接獲勝！",
    },
    3: {
        "short_title": "赤水一 · 川南星火（藍方先手）",
        "epigraph": "「你們留在川滇黔邊，既是掩護主力東返的疑兵，也是插在劉湘背後的一把尖刀——要讓四川軍閥日夜睡不著覺！」——周恩來於扎西整編後對徐策、余澤鴻之囑託",
        "tactics_red": "本場為「三黑對三白」純情報破霧與機場突襲對決！三支黑游擊坐擁 12 枚黑問號、山峰 1 點與表三滲透無視山霧，可先在敘永、興文、筠連山區逐一揪出三支白川軍達成白色全破霧，或趁川軍南下掃雷時奇襲攻克並留駐 1304 瀘州／1104 宜賓任一座機場！",
        "tactics_kmt": "把握藍方先手與瀘州、宜賓雙機場空偵優勢！利用川南地方保安團（4 枚白問號、山峰 1 點）主動深入竹海滲透掃雷，只要同時翻開三支黑游擊真身或全殲徐策縱隊即可直接獲勝，並務必護住兩座沿江機場！",
    },
    4: {
        "short_title": "遵義一 · 西風烈·婁山關",
        "epigraph": "「雄關漫道真如鐵，而今邁步從頭越。從頭越，蒼山如海，殘陽如血。」——毛澤東《憶秦娥·婁山關》，1935 年 2 月",
        "tactics_red": "純粹 7 分戰損血戰！紅一（8 塊・4 點）與紅三（6 塊・4 點）正面火力兇猛，善用彭德懷特技與近戰穿插手榴彈重創王家烈（僅 5 塊！全殲拼一骰兩用斬將可直接拿 5＋2＝7 分一戰定江山！），但切忌讓殘兵暴露在貴陽空軍射程內白送分數！",
        "tactics_kmt": "藍軍擁有兩支中央軍（遠距射擊 ＋1）與總兵力 18 塊對 14 塊優勢！開局先護住 5 塊脆皮王家烈免遭斬將暴賺，再沿川黔公路以周渾元、吳奇偉配合貴陽空襲穩穩換血搶先拿滿 7 分！",
    },
    5: {
        "short_title": "遵義二 · 苟壩之爭（藍方先手）",
        "epigraph": "「你們硬要打打鼓新場，我不贊成！你們去打，這個前敵政委我不當了！」——1935 年 3 月 10 日苟壩會議毛澤東力排眾議之言",
        "tactics_red": "純重兵據點爭奪戰（不計分），勝負全在 1508 打鼓新場！藍方握有先手，紅一（8 塊）單隊不足 11 塊門檻，必須協同紅三或紅五兩支縱隊一齊推進並清走同格暴露藍軍，再於無藍 1508 亮牌湊滿 11 塊以上一錘定音！",
        "tactics_kmt": "把握藍方先手！周渾元（9 塊，距打鼓新場僅一步之遙）與郭勛祺（7 塊）兵力雄厚，切忌讓紅軍兩支縱隊輕易在無敵 1508 亮牌集結；先用王家烈或周渾元搶進卡位，再集結 12 塊以上明牌真身反客為主！",
    },
    6: {
        "short_title": "烏江二 · 貴陽空城保衛戰（藍方先手）",
        "epigraph": "「只要能將滇軍調出來，就是勝利！」——毛澤東 ｜ 「預備轎子、挑夫與良馬二十匹，隨時伺候委座移駐！」——1935 年 4 月初貴陽行營密令",
        "tactics_red": "雙統帥親臨戰場！切記 7 塊毛澤東軍委縱隊絕不能孤軍暴露遭空襲集火；善用紅三（5 塊・6 點・3 問號）與紅九（4 塊・6 點・3 問號）的高速迷霧掩護主力，或趁蔣中正（6 塊）行營暴露時全軍撲上斬首，或集中 8 塊以上強攻貴陽 3 塊守軍奪城獲勝！",
        "tactics_kmt": "把握藍方先手與貴陽機場 3 格空偵空襲！先保護 6 塊蔣中正行營藏身藍霧免遭斬首，同時用省防保安團（4 枚白問號）與薛岳特技點名紅軍四支正規縱隊——只要全部翻開即可破霧獲勝，一旦掀出毛澤東立刻全軍空襲圍殲！",
    },
    7: {
        "short_title": "赤水二 · 血戰青槓坡",
        "epigraph": "「土城這一仗，我們以為尾巴上的川軍只有四個團，結果越打敵人越多，連朱總司令都親自上了火線……不渡赤水，全軍都要陷進死胡同！」——聶榮臻回憶錄",
        "tactics_red": "紅一、紅三已輕裝上陣（無輜重！），唯有 7 塊毛澤東軍委與紅五背負輜重（移動力鎖 2）。務必先由未暴露的輕裝紅一／紅三拉動大隊紅問號一渡赤水搶赴 1206 扎西執行【扎西整編】卸掉全軍輜重，並協同湊滿 10 塊以上紅真身於無藍 1206 達標！",
        "tactics_kmt": "三路合圍不能只顧追殺！藍方除搶先打滿 10 分戰損積分或趁毛澤東背輜重慢速將其斬首外，亦可由郭勛祺、潘佐合力搶進 1206 扎西集結 10 塊以上藍真身直接封死紅軍整編之路！",
    },
    8: {
        "short_title": "金沙二 · 烏蒙雲海（歷史假想）",
        "epigraph": "「烏蒙磅礴走泥丸，金沙水拍雲崖暖。」——毛澤東《七律·長征》",
        "tactics_red": "依托烏蒙 5～6 級永久山霧禁飛帶屏蔽空軍！善用黑游擊（山峰 1 點、無視山霧）替 7 塊毛澤東軍委開道，直撲 0609 巧家／0410 會理／0406 西昌三處出口之一，或在山區以兵優打殘孤立川滇追兵搶拿 9 分戰損積分！",
        "tactics_kmt": "善用滇北地方保安團（山峰 1 點、無視山霧）與孫渡、廖澤在雲海內反掃紅霧！若紅軍躲入深山避戰，藍方切忌乾等——立即調集周渾元、孫渡等部於 0808 昭通或 1207 鎮雄集結 10 塊以上藍真身直接封鎖獲勝！",
    },
    9: {
        "short_title": "赤水三 · 飲馬長江（歷史假想）",
        "epigraph": "「在瀘州上游宜賓、南溪之間北渡長江，迅速轉入川西北，與紅四方面軍協同赤化四川！」——1935 年 1 月中旬遵義會議《關於渡江的作戰計畫》原案",
        "tactics_red": "攻克並留駐 1304 瀘州或 1104 宜賓任一座機場即直接獲勝（機場僅 2 塊小城守軍，移除雖不計分卻能一擊勝局兼斷空軍！）！也可聲東擊西護送 7 塊毛澤東軍委北渡長江衝向 1201 內江，或與川軍硬拼 10 分戰損！",
        "tactics_kmt": "重慶、瀘州、宜賓三座沿江機場全線運作！除死守兩座沿江小城機場與攔截北渡長江外，若紅軍退縮避戰，藍方可主動壓入 1205 興文或 1404 赤水縣集結 11 塊以上藍真身反封川南獲勝，或鎖定毛澤東空襲斬首！",
    },
    10: {
        "short_title": "烏江三 · 東出梵淨山（歷史假想）",
        "epigraph": "「中央紅軍既已四渡赤水折返遵義東北，難保不再尋隙東竄思南、印江，與湘西賀、蕭股匪合流！務令何鍵嚴堵銅仁、芷江！」——1935 年 3 月下旬蔣中正急電",
        "tactics_red": "全軍反向東出！只需於無藍 2407 銅仁或 2508 芷江集結 8 塊以上紅真身即可獲勝（單支滿編紅一軍團即可達標！），亦可利用黔北黑游擊先行滲透梵淨山替主力掛情報清道，或趁藍軍分兵打滿 10 分戰損！",
        "tactics_kmt": "紅軍東出最怕渡口被斷與老巢被抄！除由何鍵湘軍（湖南本省 ＋1）與孫渡嚴守銅仁、芷江外，吳奇偉與王家烈應主動西進紅軍腹地 1907 湄潭或 1808 馬鬃嶺集結 11 塊以上藍真身，迫使紅軍回頭決戰或一舉截斷東路奪勝！",
    },
    11: {
        "short_title": "金沙三 · 金沙合圍（藍方先手）",
        "epigraph": "「共軍入滇，志不在昆明而在渡江入川！務令龍雲固守省垣、毀盡金沙江船隻，薛岳督吳、周、孫三部星夜兼程，聚殲該敵於大江以南！」——1935 年 4 月中旬蔣中正急電",
        "tactics_red": "雙統帥終極雲南大博弈！紅軍五支正規共 12 枚紅問號，可同時威逼 0515 昆明（攻克守軍並集結 9 塊或直接斬首 6 塊蔣中正行營！）與金沙江北渡口（護送 7 塊毛澤東軍委抵 0410 會理／0406 西昌），進退兩路令藍軍顧此失彼！",
        "tactics_kmt": "把握藍方先手！先穩護昆明與 6 塊蔣中正行營，善用昆明機場空襲與周渾元（10 塊）重兵從東線壓入 0911 宣威或 1013 盤縣集結 12 塊以上藍真身封死退路，或以空襲＋合圍搶先拿滿 11 分／斬首毛澤東！",
    },
    12: {
        "short_title": "遵義三 · 四省合圍大戰役（終極沙盒）",
        "epigraph": "「凡可以包圍匪軍之處，各路司令官務須築碉推進，不留一隙！務於赤水、烏江之間一舉聚殲共匪主力！」——1935 年 3 月中旬蔣中正重慶行營手令",
        "tactics_red": "全圖 375 格四色滿編大決戰！紅軍握有四條活路（斬首 6 塊蔣中正、戰損 12 分、毛澤東 7 塊軍委自北／西／東四大出口突圍、雙控 1708 遵義＋1610 貴陽）！開局善用 16 枚紅黑問號隱匿主攻方向，切忌過早暴露毛澤東軍委！",
        "tactics_kmt": "坐擁五大機場與 46 塊龐大總兵力！切忌平均分兵，應優先保護貴陽行營蔣中正安全，同時用五大機場免費空偵與川黔保安團（4 枚白問號）層層剝霧，瞄準「12 分戰損」、「斬首毛澤東」或「紅正規全破霧＋8 塊進佔遵義／打鼓新場」三線施壓！",
    },
}

# Historical flavor notes for all 22 leaders (appended concisely to each leader card)
LEADER_TIPS = {
    "毛澤東": "紅軍核心統帥，最適合於準備大規模偵查反攻或剛被敵軍掀破時發動「四渡奇謀」，一招兼顧攻防修正與原地蓋霧！",
    "周恩來": "紅方最強救場王牌（限 2 次）！當對手即將掀開最後一支紅真身觸發「全揭清場」前夕，發動全軍統籌可瞬間全線重霧化險為夷。",
    "朱德": "全能決戰定海神針，無論是金沙江關鍵奪船、搶回救命主動權，還是老鴉山決戰補刀，直接將 1 顆骰子釘成 6 點！",
    "林彪": "雙效機動王牌：平時可於對手連打時強行自動奪權並領迴避；攻堅破圍時令紅一軍團移動力 ＋2 且赤水涉水直取 6 點！",
    "彭德懷": "攻堅殲滅尖刀，戰術 ＋2 搭配「橫刀立馬」額外 ＋2，無論表一掃雷點名或貼近白刃戰皆能一錘定音。",
    "董振堂": "全場最強殿後護盾！常駐野戰脫離 ＋2 讓紅五軍團幾乎必能全身而退，減免 2 塊戰損更能保護同格軍委中樞安全撤離。",
    "羅炳輝": "疑兵空城計大師！可於同格硬生生多塞 1 枚紅問號拉厚防禦（暫破上限），同時令 3 格內敵軍全數掛情報反制追兵。",
    "陳賡": "金沙江與長江渡口殺手鐧！只要挺進 ★ 封江渡口南岸即可免骰必成奪船兼清民團，且保留主動權讓全軍即刻搶渡！",
    "曾希聖": "軍委二局電訊神眼！無須靠近即可遠程把全圖任一格國軍問號全數掛情報（＋2），並可每歷 3 次主動權移交自動重整！",
    "徐策": "黑游擊隊靈魂將領，既可直接於同格暗殺已暴露國軍 1 塊，也可免費發動 ＋2 表三滲透掃雷，專剋厚霧地方軍閥。",
    "黔北支隊": "烏江與梵淨山地下奇兵，保留主動權給 2 格內敵軍掛情報同時令藍方下次行軍移動力強制 －1，拖垮重兵追擊節奏！",
    "蔣中正": "藍方雙次全線重整王牌（限 2 次）！在貴陽、昆明、四省合圍三場戰役親臨地圖獨鎮行營藏身問號，一旦覆滅紅方直接獲勝！",
    "薛岳": "追剿軍總指揮靈魂！先遠程給紅軍關鍵疊格全掛情報（＋2），下拍緊接偵查或空軍偵照再 ＋2，合計 ＋4 強行破厚霧！",
    "周渾元": "12 塊重兵「烏龜殼」化身！首輪築碉令敵方火力強制 －2，紅軍若無近戰穿插手榴彈幾乎難以撼動其陣線。",
    "吳奇偉": "中央軍最具侵略性的追擊名將（戰術 ＋2），關鍵掃雷、搶權或遠距齊射直接把 1 顆骰子改為 6 點一擊致勝。",
    "上官雲相": "解決中央軍重兵移動緩慢（2～3 點）的奇效引擎，＋2 移動力沿川黔或湘黔公路可一舉狂奔 8～10 格封鎖要津！",
    "郭勛祺": "川軍模範師猛將（戰術 ＋2），在四川境內自帶常駐 ＋1，疊加「川境悍將」＋2 可打出全場最恐怖的單拍 ＋5 火力！",
    "潘佐": "長江與金沙江北岸守門人！不但常駐提高紅軍奪船警戒，更能直接撤除紅軍好不容易搶下的【已奪渡船】重鎖大江！",
    "廖澤": "川南與昭通江防幹將，與潘佐互為犄角，既可收船封江亦可遠程給 2 格內逼近之紅軍掛情報引導機場空襲。",
    "王家烈": "黔軍「雙槍兵」戰術雖為 －1，但特技保命極強——保留主動權白拿 1 枚迴避並原地蓋回問號，極適合拖延戰與打游擊哨！",
    "孫渡": "滇軍輕騎追擊專家，能一鍵洗掉同格全部紅色「情報」標記並獲 ＋1 迴避，徹底瓦解紅軍曾希聖或偵察兵的點名佈局。",
    "何鍵": "湘西銅仁與芷江的鋼鐵壁壘！在湖南境內常駐 ＋1 且自帶首輪築碉敵火力 －2，紅軍若欲東出湘西必先想方設法將其調離湘境。",
}


def render_leader_card(name, ld):
    side = ld["side"]
    stick = ld["stick"]
    tac = ld["tac"]
    tac_str = f"＋{tac}" if tac > 0 else ("－1" if tac < 0 else "0")
    uses_str = f"每局 {ld.get('uses', 1)} 次"
    prov = ld.get("prov", "")
    is_hq = name in ("周恩來", "曾希聖", "薛岳")

    if stick == "red":
        badge = '<span class="cbadge cb-red">★ 紅正規</span>'
    elif stick == "black":
        badge = '<span class="cbadge cb-black">◆ 黑游擊</span>'
    elif stick == "blue":
        badge = '<span class="cbadge cb-blue">● 藍中央</span>'
    else:
        badge = f'<span class="cbadge cb-white">▲ 白軍閥{("·" + prov) if prov else ""}</span>'

    hq_pill = '<span class="hq-pill">總部指揮</span>' if is_hq else ""
    prov_note = f'<span class="prov-pill">{prov}本省 ＋1</span>' if prov else ""
    tip = LEADER_TIPS.get(name, "")
    cls = "leader-card side-red" if side == "red" else "leader-card side-blue"

    return f"""
      <div class="{cls}">
        <div class="ld-top">
          <img class="ld-port" src="assets/portraits/{html.escape(ld['img'])}?v={VER}" alt="{html.escape(name)}" />
          <div class="ld-meta">
            <div class="ld-name-row">
              <span class="ld-name">{html.escape(name)}</span>
              <span class="ld-role">{html.escape(ld['role'])}</span>
            </div>
            <div class="ld-tags">
              {badge} {hq_pill} {prov_note}
              <span class="stat-pill">戰術值 <b>{tac_str}</b></span>
              <span class="stat-pill">{uses_str}</span>
            </div>
            <div class="ld-skill-title">★ 特技【{html.escape(ld['skillName'])}】</div>
          </div>
        </div>
        <div class="ld-desc">{html.escape(ld['desc'])}</div>
        <div class="ld-tip"><b>實戰運用：</b>{html.escape(tip)}</div>
      </div>"""


def render_unit_rows(units, zhaxi_done, hexes, leaders):
    rows = []
    for u in units:
        col = u["color"]
        is_sec = bool(u.get("isSecurityCorps"))
        b_html, _ = COLOR_BADGE["sec" if is_sec else col]
        ld_parts = []
        for ln in u.get("leaders", []):
            tac = leaders.get(ln, {}).get("tac", 0)
            ts = f"＋{tac}" if tac > 0 else ("－1" if tac < 0 else "0")
            ld_parts.append(f"<b>{html.escape(ln)}</b>（{ts}）")
        ld_str = "、".join(ld_parts) if ld_parts else "—"
        cubes = u["cubes"]
        mp = calc_unit_mp(u, zhaxi_done)
        quota = calc_unit_quota(u)
        blanks = max(0, quota - 1)
        bag_note = ' <span class="warn-tag">輜重鎖2</span>' if (u.get("hasBaggage") and not zhaxi_done) else ""
        spec_note = ""
        if u.get("startRevealed"):
            seed_html = f"<b>{fmt_hex(u['realHex'], hexes)}</b> <span class='gold-tag'>教學明牌（1空置儲備）</span>"
        else:
            seed_html = fmt_seed_hexes(u.get("seedHexes", []), hexes)
        if col == "black" or is_sec:
            spec_note = "<span class='mini-note'>·山1</span>"

        rows.append(f"""
          <tr>
            <td style="width:24%;">{b_html} <span class="u-name-inline">{html.escape(u['name'])}</span></td>
            <td style="width:17%;">{ld_str}</td>
            <td style="width:15%;text-align:center;white-space:nowrap;"><b>{cubes}塊</b> · <span class="mp-pill">移{mp}{spec_note}</span>{bag_note}</td>
            <td style="width:13%;text-align:center;white-space:nowrap;"><b>{quota}枚</b> <span class="mini-note">({1}真{blanks}空)</span></td>
            <td style="width:31%;">{seed_html}</td>
          </tr>""")
    return "".join(rows)


def render_scenario_section(sc, hexes, leaders):
    num = sc["num"]
    st = sc["structured"]
    content = SCENARIO_CONTENT[num]
    zhaxi_done = bool(st.get("zhaxiDone", True))
    units = st.get("units", [])
    red_units = [u for u in units if u["side"] == "red"]
    kmt_units = [u for u in units if u["side"] == "kmt"]
    init_side = st.get("initialInitiative", "red")
    init_badge = '<span class="init-red">🔴 紅方先手</span>' if init_side == "red" else '<span class="init-blue">🔵 藍方先手</span>'
    v_obj = st.get("victory") or {}
    margin_txt = "教學局不計勝負" if num == 0 else f"<b>{html.escape(v_obj.get('typeLabel', sc.get('kind', '')))}</b>"
    zhaxi_txt = "已完成扎西整編（全軍輕裝）" if zhaxi_done else "<b>尚未整編（軍委與後衛攜帶大搬家輜重，移動力鎖 2）</b>"

    hq_r = "、".join((st.get("hqLeaders") or {}).get("red", [])) or "無"
    hq_k = "、".join((st.get("hqLeaders") or {}).get("kmt", [])) or "無"

    # Build marker & target setup summary directly from authoritative game_data.js victory structure
    mk_parts = []
    if st.get("militiaHexes"):
        ml_s = "、".join(fmt_hex(h, hexes) for h in st["militiaHexes"])
        mk_parts.append(f"<b>民團封鎖</b>：{ml_s}")
    if st.get("brokenFerries"):
        bf_s = "、".join(f"{a}–{b}" for a, b in st["brokenFerries"])
        mk_parts.append(f"<b>斷橋斷渡（開局禁越）</b>：{bf_s}")
    if not zhaxi_done:
        mk_parts.append("<b>扎西整編標記</b>：1206 扎西（卸輜重，不額外加分）")
    if num > 0 and v_obj:
        mk_parts.append(f"<b>劇本勝負總則</b>：{html.escape(v_obj.get('summary', sc.get('scoring', '')))}")
    mk_html = "<br/>".join(mk_parts) if mk_parts else "依圖例擺放雙方四色問號與五大機場預設藍守軍即可開局。"

    # Reinforcements summary (no VP deduction in minimalist v2.0!)
    reinf_list = st.get("reinforcements", [])
    if reinf_list:
        rf_items = []
        for rf in reinf_list:
            r_col = "黑游擊（固定 4 問號）" if rf["color"] == "black" else "紅正規（3 問號）"
            ld_txt = "、".join(rf.get("leaders", [])) or "無將領"
            rf_items.append(
                f"<b>{html.escape(rf['name'])}</b>（{r_col}｜{rf['cubes']} 塊｜將領：{ld_txt}｜進場格：{fmt_hex(rf['hex'], hexes)}｜免扣分，兩骰 ≥ 7 進場給奪權）"
            )
        reinf_html = "<br/>".join(rf_items)
    else:
        reinf_html = "本局無額外增援部隊；全圖 375 格自由機動。"

    # Exact opening counter count verification
    c_tot = {"red": 0, "black": 0, "blue": 0, "white": 0}
    for u in units:
        if not u.get("startRevealed"):
            c_tot[u["color"]] += len(u.get("seedHexes", []))
    tally_str = (
        f"★ 紅問號 <b>{c_tot['red']}</b> 枚 · "
        f"◆ 黑問號 <b>{c_tot['black']}</b> 枚 · "
        f"● 藍問號 <b>{c_tot['blue']}</b> 枚 · "
        f"▲ 白問號 <b>{c_tot['white']}</b> 枚（合計 <b>{sum(c_tot.values())}</b> 枚暗面問號"
        + ("；另含 1 枚明牌紅一軍團於 1507 茅台" if num == 0 else "")
        + "）"
    )

    rules_src = sc.get("specialRules") if num > 0 else content["special_rules"]
    rules_li = "".join(f"<li>{html.escape(r) if num > 0 else r}</li>" for r in rules_src)

    # Tutorial #00 gets the 10-step walkthrough; #01-#12 show crisp authoritative victory rules!
    if num == 0:
        step_cards = "".join(
            f'<div class="tut-mini-card"><b>第 {idx:02d} 步｜{st_t}</b>：{st_b}</div>'
            for idx, (st_t, st_b) in enumerate(TUTORIAL_STEPS_DOC, 1)
        )
        bottom_block = f"""
        <h3 class="sub-hdr">十步互動實戰演練指南（實體桌遊亦可逐條對照操演）</h3>
        <div class="tut-mini-grid">{step_cards}</div>"""
    else:
        score_note = "本劇本啟用極簡戰損積分：<b>移除敵方縱隊表 1 塊木塊 ＋1 分、一骰兩用擊斃指揮將領 ＋2 分</b>（移除城市機場守軍不計分）。" if v_obj.get("hasScore") else "<b>本劇本為純目標／情報戰，不計算戰損積分！</b>（仍保留紅藍雙骰一骰兩用將領戰死與統帥覆滅即勝鐵律。）"
        bottom_block = f"""
        <h3 class="sub-hdr">本劇本專屬終局與勝負裁定（第二版極簡規則）</h3>
        <div class="end-note"><b>終局判定：</b>{html.escape(sc.get('theEnd', ''))}<br/>{score_note}</div>
        <table class="data-tbl compact-tbl">
          <thead><tr><th style="width:22%;text-align:center;">勝利方</th><th>達成即勝條件</th></tr></thead>
          <tbody>
            <tr><td style="text-align:center;color:var(--red);font-weight:800;">🔴 紅方勝利</td><td><b>{html.escape(v_obj.get('redText', ''))}</b>（或全殲藍軍場上縱隊）</td></tr>
            <tr><td style="text-align:center;color:var(--blue);font-weight:800;">🔵 藍方勝利</td><td><b>{html.escape(v_obj.get('kmtText', ''))}</b>（或全殲紅軍場上縱隊）</td></tr>
          </tbody>
        </table>"""

    # Clean title & authoritative scene/goals from game_data.js for #01..#12
    sc_label = "教學劇本 00" if num == 0 else f"劇本 {num:02d}（{sc['code']}）"
    clean_title = sc["title"]
    scene_html = html.escape(sc["scene"]) if num > 0 else content["scene"]
    red_goal_html = html.escape(v_obj.get("redText", sc["objective"])) if num > 0 else content["red_goal"]
    kmt_goal_html = html.escape(v_obj.get("kmtText", sc["objective"])) if num > 0 else content["kmt_goal"]
    epigraph_txt = sc.get("epigraph") or content["epigraph"]

    return f"""
    <!-- ==================== 劇本 {num:02d} ==================== -->
    <section class="scenario-sec" id="sc{num:02d}">
      <div class="sc-banner">
        <div class="sc-banner-top">
          <span class="sc-num-pill">{sc_label}</span>
          <span class="sc-meta-pill">{html.escape(sc['series'])}</span>
          <span class="sc-meta-pill">{html.escape(sc['date'])}</span>
          <span class="sc-meta-pill">{html.escape(sc['scaleTag'])}</span>
          {init_badge}
        </div>
        <h2 class="sc-title">{html.escape(clean_title)}</h2>
      </div>

      <blockquote class="epigraph">{html.escape(epigraph_txt)}</blockquote>

      <div class="scene-text"><b>【戰役場景】</b>{scene_html}</div>

      <div class="goals-grid">
        <div class="goal-box goal-red">
          <div class="goal-hdr">🔴 紅方勝利條件</div>
          <p>{red_goal_html}</p>
        </div>
        <div class="goal-box goal-blue">
          <div class="goal-hdr">🔵 藍方勝利條件</div>
          <p>{kmt_goal_html}</p>
        </div>
      </div>

      <div class="setup-fig-box">
        <img src="assets/scenarios/sc{num:02d}_setup.jpg?v={VER}" alt="劇本 {num:02d} 真實版圖開局配置圖例" />
        <div class="setup-fig-cap">
          <b>圖例（劇本 {num:02d} 開局佈防圖）</b>：{tally_str}。實體開局時請依上圖標示格，由雙方各自秘密洗混本色真身與空白算子，統一以「？」面朝上暗置！
        </div>
      </div>

      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-k">先手與勝利類型</div>
          <div class="meta-v">{'紅方先手' if init_side == 'red' else '藍方先手'}（失敗計數歸 0）｜{margin_txt}</div>
        </div>
        <div class="meta-card">
          <div class="meta-k">扎西整編與總部將領</div>
          <div class="meta-v">{zhaxi_txt}<br/>紅總部：<b>{html.escape(hq_r)}</b> ｜ 藍總部：<b>{html.escape(hq_k)}</b></div>
        </div>
        <div class="meta-card meta-wide">
          <div class="meta-k">場上標記與勝利條件總覽（另請於圖內機場放置預設藍木塊：大城 3／小城 2，移除不計分）</div>
          <div class="meta-v">{mk_html}</div>
        </div>
        <div class="meta-card meta-wide">
          <div class="meta-k">劇本增援與全圖機動提示</div>
          <div class="meta-v">{reinf_html}</div>
        </div>
      </div>

      <div class="sc-page-break"></div>

      <div class="sc-cont-bar">
        <span>{sc_label}｜{html.escape(content['short_title'])}（續頁：起始編制表、專屬特規與勝利裁定）</span>
        <span>全圖 375 格開放 · {html.escape(v_obj.get('typeLabel', '教學'))}</span>
      </div>

      <h3 class="sub-hdr red-sub">🔴 紅方起始縱隊與問號佈放表（共 {len(red_units)} 支縱隊）</h3>
      <table class="data-tbl unit-tbl">
        <thead>
          <tr>
            <th>顏色與縱隊名稱</th>
            <th>配屬將領（戰術值）</th>
            <th style="text-align:center;">木塊與移動力</th>
            <th style="text-align:center;">問號總配額</th>
            <th>建議開局問號佈放格（暗面洗混）</th>
          </tr>
        </thead>
        <tbody>{render_unit_rows(red_units, zhaxi_done, hexes, leaders)}</tbody>
      </table>

      <h3 class="sub-hdr blue-sub">🔵 藍方起始縱隊與問號佈放表（共 {len(kmt_units)} 支縱隊 · 機場守軍另計不佔編制）</h3>
      <table class="data-tbl unit-tbl">
        <thead>
          <tr>
            <th>顏色與縱隊名稱</th>
            <th>配屬將領（戰術值）</th>
            <th style="text-align:center;">木塊與移動力</th>
            <th style="text-align:center;">問號總配額</th>
            <th>建議開局問號佈放格（暗面洗混）</th>
          </tr>
        </thead>
        <tbody>{render_unit_rows(kmt_units, zhaxi_done, hexes, leaders)}</tbody>
      </table>

      <div class="rules-box">
        <div class="rules-hdr">★ 本場專屬特殊規則（《赤水情報戰》情報博弈改編）</div>
        <ul>{rules_li}</ul>
      </div>

      <div class="tactics-grid">
        <div class="tac-card tac-red"><b>🔴 紅方開局奇謀提示：</b>{content['tactics_red']}</div>
        <div class="tac-card tac-blue"><b>🔵 藍方防線應對提示：</b>{content['tactics_kmt']}</div>
      </div>

      {bottom_block}
    </section>"""


def main():
    data = load_game_data()
    hexes = data["hexes"]
    leaders = data["leaders"]
    scenarios = data["scenarios"]

    # Build TOC rows
    toc_rows = []
    for sc in scenarios:
        num = sc["num"]
        st = sc["structured"]
        units = st.get("units", [])
        n_r = sum(1 for u in units if u["side"] == "red")
        n_k = sum(1 for u in units if u["side"] == "kmt")
        q_tot = sum(len(u.get("seedHexes", [])) for u in units if not u.get("startRevealed"))
        init_s = "紅先手" if st.get("initialInitiative", "red") == "red" else "<b>藍先手</b>"
        margin_s = "教學" if num == 0 else html.escape((st.get("victory") or {}).get("typeLabel", "")[:8])
        code_lbl = "教學 00" if num == 0 else f"{num:02d} {sc['code']}"
        toc_rows.append(f"""
          <tr>
            <td style="text-align:center;font-weight:800;"><a href="#sc{num:02d}">{code_lbl}</a></td>
            <td><a href="#sc{num:02d}"><b>{html.escape(SCENARIO_CONTENT[num]['short_title'])}</b></a><div class="mini-note">{html.escape(sc['date'])}</div></td>
            <td style="text-align:center;">{html.escape(sc['series'][:5])}</td>
            <td style="text-align:center;">紅 {n_r} 對 藍 {n_k}</td>
            <td style="text-align:center;"><b>{q_tot} 枚</b>{'+1明' if num == 0 else ''}</td>
            <td style="text-align:center;">{init_s}</td>
            <td style="text-align:center;">{margin_s}</td>
            <td>{html.escape(sc['theaterFocus'].split('（')[0])}</td>
          </tr>""")

    # Leader lists (Red 11 = 6 + 5; KMT 11 = 5 Central + 6 Warlords)
    red_order = ["毛澤東", "周恩來", "朱德", "林彪", "彭德懷", "董振堂", "羅炳輝", "陳賡", "曾希聖", "徐策", "黔北支隊"]
    kmt_central = ["蔣中正", "薛岳", "周渾元", "吳奇偉", "上官雲相"]
    kmt_warlord = ["郭勛祺", "潘佐", "廖澤", "王家烈", "孫渡", "何鍵"]

    red_cards_p1 = "".join(render_leader_card(n, leaders[n]) for n in red_order[:6])
    red_cards_p2 = "".join(render_leader_card(n, leaders[n]) for n in red_order[6:])
    kmt_cards_p1 = "".join(render_leader_card(n, leaders[n]) for n in kmt_central)
    kmt_cards_p2 = "".join(render_leader_card(n, leaders[n]) for n in kmt_warlord)

    scenarios_html = "".join(render_scenario_section(sc, hexes, leaders) for sc in scenarios)

    html_doc = f"""<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>《赤水情報戰》正式劇本書與二十二位史實將領圖鑑</title>
  <link rel="icon" type="image/png" href="assets/icon-192.png?v=1.0" />
  <style>
    :root {{
      --bg: #f6efe2;
      --paper: #fffcf6;
      --ink: #241a12;
      --muted: #5f4f3f;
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
      font-size: 15.5px;
      line-height: 1.66;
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
      gap: 10px;
      flex-wrap: wrap;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    }}
    .web-brand {{
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 800;
      font-size: 17px;
      color: #f8dfa3;
    }}
    .web-brand img {{
      width: 32px;
      height: 32px;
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
      padding: 7px 13px;
      border-radius: 8px;
      font-size: 13.5px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
      border: 1.5px solid var(--brass);
      background: rgba(255, 255, 255, 0.08);
      color: #f8ead0;
    }}
    .nav-btn:hover {{ background: rgba(244, 210, 139, 0.22); }}
    .nav-btn.primary {{
      background: linear-gradient(135deg, #b82820, #8a1914);
      border-color: #f4cc83;
      color: #fff8ea;
    }}

    .book-wrap {{
      max-width: 980px;
      margin: 22px auto 48px;
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 36px 42px 48px;
      box-shadow: 0 12px 34px rgba(40, 26, 12, 0.12);
    }}

    a {{ color: var(--blue); text-decoration: none; }}
    a:hover {{ text-decoration: underline; }}

    /* Cover */
    .cover {{
      background: linear-gradient(155deg, #352416 0%, #24180f 52%, #3b1c15 100%);
      color: #faecd2;
      border: 3px solid var(--brass);
      border-radius: 14px;
      padding: 40px 36px 34px;
      text-align: center;
      position: relative;
      margin-bottom: 24px;
    }}
    .cover-kicker {{
      display: inline-block;
      border: 1.5px solid #e7c070;
      color: #f7d996;
      padding: 4px 16px;
      border-radius: 999px;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 2px;
      margin-bottom: 18px;
    }}
    .cover h1 {{
      margin: 0 0 10px;
      font-size: 40px;
      line-height: 1.2;
      letter-spacing: 4px;
      color: #fde4a8;
      font-family: "Songti TC", "STSong", "Noto Serif TC", serif;
    }}
    .cover-sub {{
      font-size: 20px;
      color: #f3d79e;
      font-weight: 700;
      margin-bottom: 22px;
    }}
    .cover-img-frame {{
      max-width: 780px;
      margin: 0 auto 22px;
      border: 3px solid #d4a448;
      border-radius: 10px;
      overflow: hidden;
      background: #1b120b;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    }}
    .cover-img-frame img {{ width: 100%; display: block; }}
    .cover-highlights {{
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin: 18px 0 20px;
      text-align: center;
    }}
    .cov-stat {{
      background: rgba(255, 245, 224, 0.08);
      border: 1px solid rgba(232, 189, 104, 0.45);
      border-radius: 9px;
      padding: 10px 8px;
    }}
    .cov-stat b {{ display: block; font-size: 20px; color: #fde19c; }}
    .cov-stat span {{ font-size: 12.5px; color: #e2d1b5; }}
    .cover-foot {{
      font-size: 13.5px;
      color: #dbc7a6;
      border-top: 1px solid rgba(226, 188, 114, 0.35);
      padding-top: 14px;
    }}

    /* Headings */
    .chap-hdr {{
      margin: 0 0 12px;
      padding: 9px 15px;
      background: linear-gradient(90deg, #352416, #573a22);
      color: #fde6b0;
      border-left: 6px solid #d69c32;
      border-radius: 8px;
      font-size: 20px;
      letter-spacing: 1px;
    }}
    .sub-hdr {{
      margin: 12px 0 6px;
      font-size: 15.5px;
      font-weight: 800;
      color: var(--dark);
      border-bottom: 2px solid var(--border);
      padding-bottom: 3px;
    }}
    .red-sub {{ color: var(--red); border-bottom-color: #dfaaa4; }}
    .blue-sub {{ color: var(--blue); border-bottom-color: #a8c4e4; }}

    /* Tables */
    .data-tbl {{
      width: 100%;
      border-collapse: collapse;
      margin: 6px 0 10px;
      font-size: 13.5px;
      line-height: 1.48;
      background: #fffdf9;
    }}
    .data-tbl th {{
      background: #3d2b1c;
      color: #fbe6b6;
      padding: 6px 7px;
      text-align: left;
      font-weight: 700;
      border: 1px solid #5c432d;
    }}
    .data-tbl td {{
      padding: 5.5px 7px;
      border: 1px solid var(--border);
      vertical-align: middle;
    }}
    .data-tbl tbody tr:nth-child(even) {{ background: #fbf6ec; }}
    .compact-tbl td, .compact-tbl th {{ padding: 4.5px 7px; font-size: 13px; }}
    .unit-tbl td {{ padding: 5px 6px; font-size: 13px; }}

    /* Setup steps & callouts */
    .step-grid {{
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
      margin: 8px 0 12px;
    }}
    .step-card {{
      background: #fbf5e8;
      border: 1.5px solid var(--border);
      border-top: 4px solid var(--brass);
      border-radius: 8px;
      padding: 8px 9px;
      font-size: 12.8px;
      line-height: 1.5;
    }}
    .step-num {{
      font-weight: 800;
      color: var(--red);
      font-size: 13.5px;
      margin-bottom: 3px;
    }}

    .series-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin: 8px 0 12px;
    }}
    .series-card {{
      background: #fffaf0;
      border: 1.5px solid var(--border);
      border-left: 5px solid var(--brass);
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 13.5px;
      line-height: 1.55;
    }}
    .series-card b {{ color: var(--dark); font-size: 14.5px; }}

    .callout {{
      background: var(--brass-soft);
      border: 1.5px solid var(--brass);
      border-radius: 9px;
      padding: 9px 13px;
      font-size: 13.5px;
      line-height: 1.58;
      margin: 8px 0 10px;
    }}

    /* Leader Encyclopedia Cards */
    .leader-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin: 8px 0 10px;
    }}
    .leader-card {{
      background: #fffdf8;
      border: 1.5px solid var(--border);
      border-radius: 10px;
      padding: 9px 11px;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .leader-card.side-red {{ border-top: 4px solid var(--red); }}
    .leader-card.side-blue {{ border-top: 4px solid var(--blue); }}
    .ld-top {{
      display: flex;
      gap: 10px;
      align-items: flex-start;
      margin-bottom: 6px;
    }}
    .ld-port {{
      width: 62px;
      height: 62px;
      object-fit: cover;
      object-position: top center;
      border-radius: 8px;
      border: 2px solid var(--brass);
      flex-shrink: 0;
    }}
    .ld-meta {{ flex: 1; min-width: 0; }}
    .ld-name-row {{
      display: flex;
      align-items: baseline;
      gap: 7px;
      flex-wrap: wrap;
      margin-bottom: 3px;
    }}
    .ld-name {{ font-size: 17px; font-weight: 800; color: var(--dark); }}
    .ld-role {{ font-size: 12.5px; color: var(--muted); font-weight: 600; }}
    .ld-tags {{
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 4px;
    }}
    .ld-skill-title {{
      font-size: 13.5px;
      font-weight: 800;
      color: var(--red);
    }}
    .side-blue .ld-skill-title {{ color: var(--blue); }}
    .ld-desc {{
      font-size: 13px;
      line-height: 1.52;
      margin-bottom: 4px;
    }}
    .ld-tip {{
      font-size: 12.4px;
      color: var(--muted);
      background: #f8f2e6;
      border-radius: 6px;
      padding: 4px 7px;
      line-height: 1.46;
    }}

    /* Badges */
    .cbadge {{
      display: inline-block;
      padding: 1px 6px;
      border-radius: 5px;
      font-size: 11.5px;
      font-weight: 800;
      white-space: nowrap;
    }}
    .cb-red {{ background: #9e211b; color: #fff6e8; }}
    .cb-black {{ background: #2c2c30; color: #f6ead4; }}
    .cb-blue {{ background: #1e4b84; color: #eff6ff; }}
    .cb-white {{ background: #efe5d3; color: #3a2a1a; border: 1px solid #967c5c; }}
    .cb-sec {{ background: #f8f1e4; color: #6a3d10; border: 1.5px solid #b5852a; }}
    .hq-pill {{
      display: inline-block;
      background: #472f17;
      color: #fde09a;
      padding: 1px 6px;
      border-radius: 5px;
      font-size: 11px;
      font-weight: 700;
    }}
    .prov-pill {{
      display: inline-block;
      background: var(--green-soft);
      color: var(--green);
      border: 1px solid #7fc098;
      padding: 1px 6px;
      border-radius: 5px;
      font-size: 11px;
      font-weight: 700;
    }}
    .stat-pill {{
      display: inline-block;
      background: #f2e7d2;
      color: var(--dark);
      padding: 1px 6px;
      border-radius: 5px;
      font-size: 11.5px;
    }}
    .mp-pill {{
      display: inline-block;
      background: #f2e6cf;
      color: #5b3b12;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11.8px;
      font-weight: 700;
    }}
    .warn-tag {{
      display: inline-block;
      background: #fde5e2;
      color: #9e1f19;
      border: 1px solid #d9827b;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 800;
      margin-top: 2px;
    }}
    .gold-tag {{
      display: inline-block;
      background: #fcebc0;
      color: #6b4308;
      border: 1px solid #cc962e;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
    }}
    .mini-note {{ font-size: 11.8px; color: var(--muted); }}
    .u-name {{ font-weight: 800; font-size: 13.5px; margin-top: 2px; color: var(--dark); }}
    .u-name-inline {{ font-weight: 800; font-size: 13.2px; color: var(--dark); }}
    .tut-mini-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
      margin-top: 4px;
    }}
    .tut-mini-card {{
      background: #fbf6ec;
      border: 1px solid var(--border);
      border-left: 3px solid var(--brass);
      border-radius: 6px;
      padding: 5px 8px;
      font-size: 12.6px;
      line-height: 1.46;
    }}

    /* Scenario Blocks */
    .scenario-sec {{
      margin-top: 32px;
      padding-top: 12px;
      border-top: 3px double var(--brass);
    }}
    .sc-banner {{
      background: linear-gradient(120deg, #322114 0%, #4b2d1b 70%, #5c221b 100%);
      color: #fdf0d6;
      border: 2px solid var(--brass);
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 9px;
    }}
    .sc-banner-top {{
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 5px;
    }}
    .sc-num-pill {{
      background: #d4982a;
      color: #241608;
      font-weight: 900;
      padding: 2px 9px;
      border-radius: 5px;
      font-size: 13px;
    }}
    .sc-meta-pill {{
      background: rgba(255, 245, 224, 0.14);
      color: #f3dfba;
      border: 1px solid rgba(235, 198, 126, 0.45);
      padding: 1px 8px;
      border-radius: 5px;
      font-size: 12px;
      font-weight: 600;
    }}
    .init-red {{
      background: #a8241d;
      color: #fff6e8;
      padding: 2px 8px;
      border-radius: 5px;
      font-size: 12px;
      font-weight: 800;
      margin-left: auto;
    }}
    .init-blue {{
      background: #1e508e;
      color: #eef6ff;
      padding: 2px 8px;
      border-radius: 5px;
      font-size: 12px;
      font-weight: 800;
      margin-left: auto;
    }}
    .sc-title {{
      margin: 0;
      font-size: 20px;
      color: #fde4a8;
      letter-spacing: 0.5px;
      line-height: 1.3;
    }}
    .epigraph {{
      margin: 0 0 8px;
      padding: 7px 13px;
      background: #faf3e4;
      border-left: 4px solid var(--brass);
      border-radius: 0 7px 7px 0;
      font-style: italic;
      font-size: 13.5px;
      color: #4d3b28;
      line-height: 1.55;
    }}
    .scene-text {{
      font-size: 13.8px;
      line-height: 1.62;
      margin-bottom: 8px;
      text-align: justify;
    }}
    .goals-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 9px;
      margin-bottom: 9px;
    }}
    .goal-box {{
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 13px;
      line-height: 1.52;
    }}
    .goal-box p {{ margin: 3px 0 0; }}
    .goal-red {{ background: var(--red-soft); border: 1.5px solid #d99c96; }}
    .goal-blue {{ background: var(--blue-soft); border: 1.5px solid #9bbad9; }}
    .goal-hdr {{ font-weight: 800; font-size: 13.5px; }}
    .goal-red .goal-hdr {{ color: var(--red); }}
    .goal-blue .goal-hdr {{ color: var(--blue); }}

    .setup-fig-box {{
      border: 2px solid var(--brass);
      border-radius: 9px;
      overflow: hidden;
      background: #fbf5e9;
      margin-bottom: 9px;
    }}
    .setup-fig-box img {{ width: 100%; display: block; }}
    .setup-fig-cap {{
      padding: 6px 10px;
      font-size: 12.5px;
      background: #f5ead4;
      border-top: 1px solid var(--border);
      color: var(--dark);
      line-height: 1.48;
    }}

    .meta-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 7px;
      margin-bottom: 6px;
    }}
    .meta-card {{
      background: #fbf7ee;
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 6px 9px;
      font-size: 12.8px;
      line-height: 1.5;
    }}
    .meta-wide {{ grid-column: span 2; }}
    .meta-k {{ font-weight: 800; color: var(--red); font-size: 12.2px; margin-bottom: 2px; }}

    .sc-cont-bar {{
      display: none;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      font-weight: 700;
      color: #6b543a;
      border-bottom: 1.5px solid var(--brass);
      padding-bottom: 4px;
      margin-bottom: 8px;
    }}

    .rules-box {{
      background: #fff9ec;
      border: 1.5px solid var(--brass);
      border-radius: 8px;
      padding: 8px 12px;
      margin: 8px 0;
      font-size: 13.2px;
      line-height: 1.56;
    }}
    .rules-hdr {{ font-weight: 800; color: #7c4c0a; margin-bottom: 4px; font-size: 14px; }}
    .rules-box ul {{ margin: 0; padding-left: 18px; }}
    .rules-box li {{ margin-bottom: 4px; }}
    .rules-box li:last-child {{ margin-bottom: 0; }}

    .tactics-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      margin: 8px 0 9px;
    }}
    .tac-card {{
      border-radius: 7px;
      padding: 7px 10px;
      font-size: 12.8px;
      line-height: 1.52;
    }}
    .tac-red {{ background: var(--red-soft); border-left: 4px solid var(--red); }}
    .tac-blue {{ background: var(--blue-soft); border-left: 4px solid var(--blue); }}

    .end-note {{
      font-size: 13px;
      background: #f5efe2;
      border-radius: 6px;
      padding: 5px 9px;
      margin-bottom: 5px;
    }}

    /* Screen-only mobile responsiveness (NEVER bare @media max-width so Chrome print stays multi-column!) */
    @media screen and (max-width: 780px) {{
      .book-wrap {{ margin: 0; border-radius: 0; padding: 18px 14px 32px; border: none; }}
      .cover h1 {{ font-size: 28px; }}
      .cover-highlights, .step-grid, .series-grid, .leader-grid, .goals-grid, .meta-grid, .tactics-grid, .tut-mini-grid {{
        grid-template-columns: 1fr;
      }}
      .meta-wide {{ grid-column: span 1; }}
      .data-tbl {{ font-size: 12px; display: block; overflow-x: auto; }}
    }}

    /* Crisp A4 Portrait Print Layout */
    @page {{
      size: A4 portrait;
      margin: 9.5mm 10.5mm 10.5mm 10.5mm;
    }}
    @media print {{
      body {{
        background: #fff;
        font-size: 10pt;
        line-height: 1.48;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }}
      .web-topbar {{ display: none !important; }}
      .book-wrap {{
        max-width: none;
        margin: 0;
        padding: 0;
        border: none;
        border-radius: 0;
        box-shadow: none;
        background: #fff;
      }}
      .page-break, .sc-page-break, .scenario-sec {{
        break-before: page;
        page-break-before: always;
      }}
      .scenario-sec {{
        margin-top: 0;
        padding-top: 0;
        border-top: none;
      }}
      .sc-cont-bar {{ display: flex !important; }}
      .cover {{
        min-height: 270mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        margin-bottom: 0;
        padding: 22px 24px 18px;
      }}
      .cover h1 {{ font-size: 33pt; margin-bottom: 6px; }}
      .cover-kicker {{ margin-bottom: 12px; }}
      .cover-sub {{ font-size: 14.5pt; margin-bottom: 12px; }}
      .cover-img-frame {{ max-width: 100%; margin: 0 auto 14px; }}
      .cover-img-frame img {{ width: 100%; height: auto; max-height: none; display: block; }}
      .cover-highlights {{ grid-template-columns: repeat(4, 1fr); margin: 12px 0 12px; }}
      .step-grid {{ grid-template-columns: repeat(5, 1fr); }}
      .series-grid, .leader-grid, .goals-grid, .meta-grid, .tactics-grid, .tut-mini-grid {{
        grid-template-columns: repeat(2, 1fr);
      }}
      .meta-wide {{ grid-column: span 2; }}
      .chap-hdr {{ font-size: 14pt; padding: 5.5px 11px; margin-bottom: 6px; }}
      .sub-hdr {{ font-size: 10.5pt; margin: 5.5px 0 3px; }}
      .sc-banner {{ padding: 7px 11px; margin-bottom: 6px; }}
      .sc-title {{ font-size: 14pt; }}
      .epigraph {{ font-size: 9.2pt; padding: 5px 10px; margin-bottom: 6px; line-height: 1.42; }}
      .scene-text {{ font-size: 9.5pt; line-height: 1.46; margin-bottom: 6px; }}
      .goal-box {{ font-size: 9pt; padding: 5px 8px; line-height: 1.4; }}
      .goal-hdr {{ font-size: 9.5pt; }}
      .setup-fig-box {{ margin-bottom: 5.5px; }}
      .setup-fig-box img {{ width: 100%; height: auto; max-height: none; display: block; }}
      .setup-fig-cap {{ font-size: 8.6pt; padding: 4px 8px; line-height: 1.38; }}
      .meta-grid {{ gap: 5px; margin-bottom: 0; }}
      .meta-card {{ font-size: 8.8pt; padding: 4.5px 7px; line-height: 1.4; }}
      .meta-k {{ font-size: 8.6pt; }}
      .data-tbl {{ font-size: 8.6pt; line-height: 1.32; margin: 3px 0 5.5px; }}
      .data-tbl th {{ padding: 3.5px 5.5px; }}
      .data-tbl td {{ padding: 3px 5px; }}
      .unit-tbl td {{ font-size: 8.4pt; padding: 2.8px 4.8px; line-height: 1.3; }}
      .compact-tbl td, .compact-tbl th {{ font-size: 8.3pt; padding: 2.8px 5px; line-height: 1.32; }}
      .u-name, .u-name-inline {{ font-size: 8.8pt; }}
      .cbadge {{ font-size: 7.8pt; padding: 0.5px 4.5px; }}
      .mp-pill {{ font-size: 8pt; padding: 0.5px 4px; }}
      .mini-note {{ font-size: 7.8pt; }}
      .rules-box {{ font-size: 8.6pt; padding: 5px 9px; margin: 5px 0; line-height: 1.38; }}
      .rules-hdr {{ font-size: 9.4pt; margin-bottom: 2.5px; }}
      .rules-box li {{ margin-bottom: 2px; }}
      .tactics-grid {{ gap: 5.5px; margin: 5px 0 5.5px; }}
      .tac-card {{ font-size: 8.4pt; padding: 4.5px 7.5px; line-height: 1.36; }}
      .end-note {{ font-size: 8.5pt; padding: 3.5px 7.5px; margin-bottom: 3.5px; }}
      .tut-mini-card {{ font-size: 8.3pt; padding: 4px 7px; line-height: 1.35; }}
      .leader-card {{ padding: 7px 9px; }}
      .ld-port {{ width: 52px; height: 52px; }}
      .ld-name {{ font-size: 12pt; }}
      .ld-desc {{ font-size: 8.7pt; line-height: 1.38; }}
      .ld-tip {{ font-size: 8.3pt; line-height: 1.35; padding: 3px 6px; }}
      .callout {{ font-size: 8.8pt; padding: 5.5px 9px; margin: 5px 0; line-height: 1.38; }}
      .series-grid {{ gap: 7px; margin: 5px 0 7px; }}
      .series-card {{ font-size: 8.6pt; padding: 5px 8px; line-height: 1.36; }}
      .step-grid {{ gap: 6px; margin: 5px 0 7px; }}
      .step-card {{ font-size: 8.3pt; padding: 5px 6px; line-height: 1.33; }}
    }}
  </style>
</head>
<body>
  <header class="web-topbar">
    <div class="web-brand">
      <img src="assets/icon-192.png?v=1.0" alt="赤水情報戰" />
      <span>《赤水情報戰》正式劇本書與將領圖鑑</span>
    </div>
    <div class="web-actions">
      <a class="nav-btn" href="index.html">🎮 回到遊戲</a>
      <a class="nav-btn" href="{RULEBOOK_HREF}">📖 閱讀規則書</a>
      <a class="nav-btn" href="{PLAYERAID_HREF}">🗂 玩家幫助卡</a>
      <a class="nav-btn primary" href="{PDF_DL_HREF}" download="赤水情報戰_正式劇本書與將領圖鑑.pdf">⬇ 下載印刷版手冊</a>
      <button class="nav-btn" onclick="window.print()">🖨 列印本書</button>
    </div>
  </header>

  <main class="book-wrap">
    <!-- ==================== 封面頁 ==================== -->
    <section class="cover">
      <div>
        <div class="cover-kicker">一九三五年川黔滇湘情報心理戰棋 · 配套戰役典藏本</div>
        <h1>赤水情報戰</h1>
        <div class="cover-sub">正式劇本書、十三張實景開局配置圖例與二十二位史實將領全彩圖鑑</div>
        <div class="cover-img-frame">
          <img src="assets/scenarios/sc12_setup.jpg?v={VER}" alt="四省合圍全景開局配置圖" />
        </div>
        <div class="cover-highlights">
          <div class="cov-stat"><b>1 ＋ 12 場</b><span>十步教學局與史實／假想戰役</span></div>
          <div class="cov-stat"><b>13 張實景圖例</b><span>真實版圖逐格核對問號與標記</span></div>
          <div class="cov-stat"><b>22 位將領</b><span>紅藍全彩肖像、戰術值與特技</span></div>
          <div class="cov-stat"><b>十二專屬勝局</b><span>純積分、集結、破霧與雙統帥</span></div>
        </div>
      </div>
      <div class="cover-foot">
        本書完全依《赤水情報戰》四色雙面問號算子規則編訂，與配套《正式規則書》及《玩家幫助卡與三區戰鬥圖》全線同步。<br/>
        線上互動試玩與零作弊雙腦對戰：<b>https://robin640411-beep.github.io/chishui-intel-war/</b>
      </div>
    </section>

    <!-- ==================== 全書目錄與十三場戰役總表 ==================== -->
    <section class="page-break" id="toc">
      <h2 class="chap-hdr">全書目錄與十三場戰役規模一覽表（按參戰縱隊由少至多編排）</h2>
      <p style="margin:0 0 8px;font-size:13.5px;">本書不依歷史時間先後，而係按<b>「場上縱隊規模與問號總數（由 4 隊 10 枚問號漸增至 13 隊 33 枚問號大戰役）」</b>循序編排。所有劇本皆開放全圖 375 格自由機動，雙邊任選陣營對弈，亦支援線上零作弊雙腦自動推演！</p>

      <div class="callout" style="margin-bottom:8px;">
        <b>快速導覽：</b>
        <a href="#preface">卷首｜開局暗牌鋪設指南、極簡計分與機場守軍</a> ｜
        <a href="#leaders-red">附篇壹（上）｜紅方十一位史實將領</a> ｜
        <a href="#leaders-kmt">附篇壹（下）｜藍方十一位史實將領</a> ｜
        <a href="#sc00">教學劇本 00</a> ｜
        <a href="#sc01">戰役劇本 01～12</a>
      </div>

      <table class="data-tbl">
        <thead>
          <tr>
            <th style="text-align:center;width:10%;">編號</th>
            <th style="width:27%;">劇本名稱與歷史時期</th>
            <th style="text-align:center;width:10%;">戰役系</th>
            <th style="text-align:center;width:11%;">縱隊規模</th>
            <th style="text-align:center;width:9%;">問號數</th>
            <th style="text-align:center;width:8%;">先手</th>
            <th style="text-align:center;width:9%;">勝負類型</th>
            <th style="width:18%;">主戰場焦點</th>
          </tr>
        </thead>
        <tbody>{''.join(toc_rows)}</tbody>
      </table>

      <div class="callout">
        <b>閱讀與實體對戰提醒：</b><br/>
        ① 每場劇本的<b>開局配置圖例</b>均直接擷取自 375 格真實地形版圖，格內角標 <b>×2／×3／×4</b> 代表在該格疊放對應數量的同色問號算子。<br/>
        ② 實體兩人對戰時，雙方各自在視線遮擋下將本色真身與空白算子暗面洗混，再依圖例建議格位朝上擺出「？」面（亦可由玩家自由決定將哪一枚真身藏入圖中哪一格，大幅提升心理博弈！）；線上開局則於建議格位內自動亂數洗置真身。
      </div>
    </section>

    <!-- ==================== 卷首：實體開局指南、四大戰役脈絡、動態任務與機場守軍 ==================== -->
    <section class="page-break" id="preface">
      <h2 class="chap-hdr">卷首｜實體開局暗牌鋪設指南與四大戰役脈絡</h2>

      <h3 class="sub-hdr">一、五步驟完成任何一場劇本開局鋪設</h3>
      <div class="step-grid">
        <div class="step-card">
          <div class="step-num">步驟一｜點齊縱隊</div>
          依本場劇本「紅方／藍方起始縱隊表」，於桌邊編制欄擺好雙方縱隊名牌、配屬將領肖像與對應數量兵力木塊。
        </div>
        <div class="step-card">
          <div class="step-num">步驟二｜核對問號</div>
          按木塊數配領各色雙面算子（1 真身 ＋ 對應枚空白；黑游擊與白保安團固定 4 枚），並對照圖例底欄清點四色總數。
        </div>
        <div class="step-card">
          <div class="step-num">步驟三｜秘密暗置</div>
          各色將「真身與空白」暗面洗混（四色各自獨立不混洗），統一以無編號「？」面朝上擺進圖例標示之開局佈放格。
        </div>
        <div class="step-card">
          <div class="step-num">步驟四｜佈放標記</div>
          依圖例放置會合點、民團封鎖、斷橋斷渡、扎西整編、大搬家輜重，並於五大機場放置預設藍色守軍木塊（大城 3／小城 2）。
        </div>
        <div class="step-card">
          <div class="step-num">步驟五｜核對目標開戰</div>
          將失敗計數歸 0、主動權交予先手方；確認本場專屬勝利條件與毛澤東／蔣中正最高統帥終局條款即可開戰！
        </div>
      </div>

      <h3 class="sub-hdr">二、四大戰役系列歷史脈絡</h3>
      <div class="series-grid">
        <div class="series-card">
          <b>【赤水系】一渡赤水與川南星火（劇本 03、07、09）</b><br/>
          聚焦 1935 年 1 月下旬至 2 月中旬土城青槓坡、一渡赤水赴扎西消腫整編、川南游擊孤軍牽制，以及假想貫徹遵義會議原案強渡瀘州、宜賓北入四川！劇本 07、09 軍委仍攜帶【大搬家輜重】（移動力鎖 2），節奏張力十足。
        </div>
        <div class="series-card">
          <b>【遵義系】婁山雄關與四省大合圍（劇本 04、05、12）</b><br/>
          聚焦 1935 年 2 月下旬至 3 月中旬二渡赤水奇襲婁山關與遵義、假想苟壩會議強攻打鼓新場，以及壓軸的川黔滇湘 13 支縱隊全景大戰役！中央軍嫡系重兵與紅軍主力在此展開最激烈的正面情報與野戰對撞。
        </div>
        <div class="series-card">
          <b>【烏江系】烏江迷陣與調虎東西（劇本 01、06、10）</b><br/>
          聚焦 1935 年 3 月下旬至 4 月中旬三渡、四渡赤水與南越烏江。收錄最易上手的紅九軍團北岸空城計、藍方先手的貴陽行營空城保衛戰，以及假想四渡後反向東出梵淨山會師湘西紅二、六軍團之大奇襲！
        </div>
        <div class="series-card">
          <b>【金沙系】烏蒙雲海與巧渡金沙江（劇本 02、08、11）</b><br/>
          聚焦 1935 年 4 月中旬至 5 月初跳出四十萬大軍包圍圈的終極一躍！包含陳賡幹部團一夜百六十里奪船皎平渡、假想穿過 5～6 級烏蒙永久山霧直取西昌，以及藍方先手的昆明戒嚴與金沙江全線大封鎖！
        </div>
      </div>

      <h3 class="sub-hdr">三、極簡戰損計分、一骰兩用將領戰死與最高統帥鐵律（全劇本通用）</h3>
      <table class="data-tbl compact-tbl">
        <thead>
          <tr><th style="width:26%;">核心鐵律</th><th style="width:18%;text-align:center;">分值／裁定</th><th>規則精要</th></tr>
        </thead>
        <tbody>
          <tr><td><b>移除對方縱隊表木塊</b></td><td style="text-align:center;"><b>＋1 分／塊</b></td><td>僅限積分型劇本計算，且須為自<b>對方縱隊表</b>移除之木塊；移除國軍城市機場守軍木塊<b>絕不計分</b>！</td></tr>
          <tr><td><b>一骰兩用將領戰死</b></td><td style="text-align:center;"><b>＋2 分</b></td><td>最後 1 塊移除時直接比較該次原始紅藍雙骰：攻方色骰 ＞ 守方色骰，提供擲骰修正之單一指揮將領戰死（同隊其餘將領或未贏骰皆逃走不加分）。</td></tr>
          <tr><td><b>👑 毛澤東／蔣中正覆滅</b></td><td style="text-align:center;"><b>敵方直接獲勝！</b></td><td>凡毛澤東（軍委縱隊）或蔣中正（行營縱隊）所在縱隊最後 1 塊木塊歸零，<b>無論判定戰死或逃走，敵方皆當場直接獲勝！</b></td></tr>
        </tbody>
      </table>

      <h3 class="sub-hdr">四、五大國軍史實機場與開局預設藍軍守軍速查（全劇本通用）</h3>
      <table class="data-tbl compact-tbl">
        <thead>
          <tr>
            <th>機場座標與城名</th>
            <th style="text-align:center;">規模與預設守軍</th>
            <th>空軍 3 格支援涵蓋要區</th>
            <th>紅軍奪控與癱瘓規則</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>1602 重慶</b></td>
            <td style="text-align:center;"><b>大城 · 3 塊藍木塊</b></td>
            <td>合川、永川、合江、江津、綦江、土城北線</td>
            <td rowspan="5">守軍為明牌固定警備部隊（不可移動、首輪享城防掩護 －1、不佔 8 支編制上限亦不產問號，<b>且移除不計入戰損積分</b>）。紅軍須主動亮牌交戰全殲該城全部藍守軍且<b>明牌真身留駐格內</b>，始能癱瘓機場停飛！</td>
          </tr>
          <tr>
            <td><b>1610 貴陽</b></td>
            <td style="text-align:center;"><b>大城 · 3 塊藍木塊</b></td>
            <td>烏江渡、息烽、遵義南、龍里、安順、甕安</td>
          </tr>
          <tr>
            <td><b>0515 昆明</b></td>
            <td style="text-align:center;"><b>大城 · 3 塊藍木塊</b></td>
            <td>嵩明、尋甸、曲靖、武定、元謀龍街渡（無霧低谷！）</td>
          </tr>
          <tr>
            <td><b>1304 瀘州</b></td>
            <td style="text-align:center;"><b>小城 · 2 塊藍木塊</b></td>
            <td>南溪、合江、赤水縣、興文、敘永、自貢東南</td>
          </tr>
          <tr>
            <td><b>1104 宜賓</b></td>
            <td style="text-align:center;"><b>小城 · 2 塊藍木塊</b></td>
            <td>自貢、南溪、屏山、筠連、興文西、長江上游</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- ==================== 附篇壹（上）：紅方 11 位史實將領圖鑑 ==================== -->
    <section class="page-break" id="leaders-red">
      <h2 class="chap-hdr">附篇壹（上）｜紅方十一位史實將領全彩肖像與特技圖鑑</h2>
      <div class="callout">
        <b>將領通用規則速記：</b>所有將領的「戰術值」於山地野戰主力旗艦射擊與相關判定常駐生效；主動特技均標明每局可用次數（總部將領位於統帥部不隨單隊陣亡，其餘隨配屬縱隊行動，縱隊全殲或突圍後離場）。凡發動註明「保留主動權」之特技皆可緊接連打！
      </div>
      <div class="leader-grid">{red_cards_p1}</div>
    </section>

    <section class="page-break">
      <div class="sc-cont-bar" style="display:flex;">
        <span>附篇壹（上）｜紅方史實將領全彩圖鑑（續：紅九軍團、幹部團、二局與游擊隊）</span>
        <span>紅軍正規 9 位 ＋ 黑游擊隊 2 位</span>
      </div>
      <div class="leader-grid">{red_cards_p2}</div>
      <div class="callout" style="margin-top:10px;">
        <b>🔴 紅方將領組合技經典示範：</b><br/>
        • <b>【二局點名＋橫刀立馬】</b>：曾希聖遠程給敵軍關鍵格全掛「情報（＋2）」（保權） → 彭德懷開啟「橫刀立馬（＋2）」（保權） → 單拍偵查直接暴增 ＋4 修正，哪怕 5 枚厚霧也能強行掀牌！<br/>
        • <b>【空城計反殺＋全軍統籌】</b>：羅炳輝發動「烏江空城計」多塞疑兵並給追兵掛情報，萬一遭敵掃雷逼近全揭危機，周恩來即刻發動「全軍統籌」讓全軍一齊蓋霧重來！<br/>
        • <b>【神速奇襲奪船】</b>：林彪加速推進至封江渡口掩護，陳賡緊接發動「奇襲奪船」免骰開渡清民團且保留主動權，全軍順勢搶渡金沙江！
      </div>
    </section>

    <!-- ==================== 附篇壹（下）：藍方 11 位史實將領圖鑑 ==================== -->
    <section class="page-break" id="leaders-kmt">
      <h2 class="chap-hdr">附篇壹（下）｜藍方十一位史實將領全彩肖像與特技圖鑑</h2>
      <div class="callout">
        <b>中央軍（藍）與地方軍閥（白）分際：</b>藍方共有 5 位中央軍將領（蔣中正、薛岳、周渾元、吳奇偉、上官雲相）與 6 位川、黔、滇、湘四省地方軍閥將領。地方軍閥於<b>本省境內</b>作戰與偵查享常駐 <b>＋1</b>；一旦跨出本省境外作戰，野戰擲出自然雙 1 將取消射擊並擅自後撤 1 區保存實力！
      </div>
      <h3 class="sub-hdr blue-sub">一、中央軍嫡系與追剿總部將領（5 位）</h3>
      <div class="leader-grid">{kmt_cards_p1}</div>
    </section>

    <section class="page-break">
      <div class="sc-cont-bar" style="display:flex;">
        <span>附篇壹（下）｜藍方史實將領全彩圖鑑（續：川、黔、滇、湘四省地方軍閥 6 位）</span>
        <span>本省作戰 ＋1 · 省外自然雙 1 後撤保實力</span>
      </div>
      <h3 class="sub-hdr blue-sub" style="margin-top:0;">二、川、黔、滇、湘四省地方軍閥將領（6 位）</h3>
      <div class="leader-grid">{kmt_cards_p2}</div>
      <div class="callout" style="margin-top:8px;">
        <b>🔵 藍方將領組合技經典示範：</b><br/>
        • <b>【伯陵合圍＋急進猛攻】</b>：薛岳遠程點名紅軍厚霧格掛情報（＋2）且令下次偵查再 ＋2（保權） → 吳奇偉發動「急進猛攻」將其中 1 顆骰子釘成 6 點（保權） → 高空偵照或實兵掃雷幾乎必達 11 以上精準識破！<br/>
        • <b>【封江收船＋烏龜殼卡點】</b>：潘佐／廖澤先手撤除紅軍已奪渡船或給渡口紅軍掛情報，周渾元／何鍵於要衝城鎮築碉死守，逼紅軍撞上 －2 火力鐵壁！
      </div>
    </section>

    <!-- ==================== 十三場戰役劇本（#00 教學局 + #01～#12 正式戰役） ==================== -->
    {scenarios_html}

  </main>
</body>
</html>
"""

    # Replace bitmap color-emojis (U+1F000..U+1FFFF) with crisp vector typographic glyphs so Chrome PDF Skia font subsetting NEVER overflows on 33+ pages and print output is razor-sharp!
    emoji_repl = {
        "🔴": '<span style="color:#b4221a;">●</span>',
        "🔵": '<span style="color:#1d4f8c;">●</span>',
        "👑": "♛",
        "🎮": "▸",
        "📖": "§",
        "🗂": "▤",
        "🖨": "⊞",
    }
    for em, rep in emoji_repl.items():
        html_doc = html_doc.replace(em, rep)
    html_doc = re.sub(r"[\U0001F000-\U0001FFFF]", "", html_doc)

    # 1. Strict Quality Audits on Visible Text!
    visible = re.sub(r"<style[\s\S]*?</style>", " ", html_doc)
    visible = re.sub(r"<[^>]+>", " ", visible)
    forbidden_abbr = re.findall(
        r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|SVG|CSS|JS|vs|TF-R|TF-B|TF-W|TF-G|TF-S)\b",
        visible,
    )
    if forbidden_abbr:
        raise RuntimeError(f"FORBIDDEN ENGLISH ABBREVIATION FOUND: {sorted(set(forbidden_abbr))}")

    forbidden_legacy = re.findall(r"(?:木條|收束點圓柱|收束點（圓柱）|接觸表|航跡總數|天候骰表)", visible)
    if forbidden_legacy:
        raise RuntimeError(f"FORBIDDEN LEGACY WOOD-STICK TERM FOUND: {sorted(set(forbidden_legacy))}")

    with open(HTML_OUT, "w", encoding="utf-8") as f:
        f.write(html_doc)
    print("Generated HTML:", HTML_OUT)

    # 2. Render Print-Ready A4 PDF via Chrome Headless (always remove stale PDF first so silent failure is impossible!)
    if os.path.exists(PDF_ARCHIVE):
        os.remove(PDF_ARCHIVE)
    chrome_bin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    file_url = "file://" + HTML_OUT
    cmd = [
        chrome_bin,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--user-data-dir=/tmp/chishui_chrome_scen",
        "--no-pdf-header-footer",
        f"--print-to-pdf={PDF_ARCHIVE}",
        file_url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not os.path.exists(PDF_ARCHIVE):
        print("Chrome stdout:", res.stdout)
        print("Chrome stderr:", res.stderr)
        raise RuntimeError(f"Chrome print-to-pdf failed with exit code {res.returncode}")

    shutil.copy2(PDF_ARCHIVE, PDF_WEB)
    sz_mb = os.path.getsize(PDF_ARCHIVE) / (1024 * 1024)
    # Count PDF pages using python/mdls or pypdf/strings
    page_cnt = None
    try:
        out_p = subprocess.run(["mdls", "-name", "kMDItemNumberOfPages", "-raw", PDF_ARCHIVE], capture_output=True, text=True)
        if out_p.stdout.strip().isdigit():
            page_cnt = int(out_p.stdout.strip())
    except Exception:
        pass
    if page_cnt is None:
        raw_b = open(PDF_ARCHIVE, "rb").read()
        page_cnt = len(re.findall(rb"/Type\s*/Page\b", raw_b))
    print(f"Generated PDF: {PDF_ARCHIVE} ({sz_mb:.2f} MB, {page_cnt} pages)")
    print(f"Copied Web PDF: {PDF_WEB}")


if __name__ == "__main__":
    main()
