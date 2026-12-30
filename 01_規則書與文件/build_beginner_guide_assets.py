#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》兩千四百局白箱神經網路與心理博弈新手教學手冊 — 八張高解析全彩實戰圖例生成器
- 直接取用真實川黔滇湘地形版圖、實體插畫標記與史實將領雕版肖像
- 全部數據嚴格源自 2,400 局（一代直覺 1,200 局 ＋ 二代換邊讀心 1,200 局）白箱實測存檔
- 內建逐字型零缺字檢查（assert 零缺字方框）與純繁體中文零英文縮寫檢查
"""
import os
import re
import math
from PIL import Image, ImageDraw, ImageFont

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
ASSETS = os.path.join(WEB, "assets")
MARKERS_DIR = os.path.join(ASSETS, "markers")
PORTRAITS_DIR = os.path.join(ASSETS, "portraits")
OUT_DIR = os.path.join(ASSETS, "guide")
os.makedirs(OUT_DIR, exist_ok=True)

FONT_SERIF = "/System/Library/Fonts/Supplemental/Songti.ttc"
FONT_SANS = "/System/Library/Fonts/STHeiti Medium.ttc"
FONT_SANS_LIGHT = "/System/Library/Fonts/STHeiti Light.ttc"

_font_cache = {}
_miss_cache = {}
_all_drawn_texts = []


def F(size, bold=True, serif=False):
    key = (size, bold, serif)
    if key not in _font_cache:
        if serif:
            try:
                idx = 6 if bold else 5
                _font_cache[key] = ImageFont.truetype(FONT_SERIF, size, index=idx)
            except Exception:
                _font_cache[key] = ImageFont.truetype(FONT_SERIF, size, index=0)
        else:
            path = FONT_SANS if bold else FONT_SANS_LIGHT
            _font_cache[key] = ImageFont.truetype(path, size, index=0)
    return _font_cache[key]


def verify_no_missing_glyphs(font, text):
    fid = id(font)
    if fid not in _miss_cache:
        _miss_cache[fid] = bytes(font.getmask("\ue000"))
    miss = _miss_cache[fid]
    for ch in text:
        if ch in " \n\t":
            continue
        b = bytes(font.getmask(ch))
        if not b or b == miss:
            raise ValueError(f"MISSING GLYPH DETECTED: {repr(ch)} U+{ord(ch):04X} in text: {text}")


def T(draw, xy, txt, font, fill):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    draw.text(xy, txt, font=font, fill=fill)


def text_size(draw, txt, font):
    bb = draw.textbbox((0, 0), txt, font=font)
    return bb[2] - bb[0], bb[3] - bb[1], bb[0], bb[1]


def text_center(draw, cx, cy, txt, font, fill):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    tw, th, bx, by = text_size(draw, txt, font)
    draw.text((cx - tw / 2 - bx, cy - th / 2 - by), txt, font=font, fill=fill)


def text_right(draw, rx, y, txt, font, fill):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    tw, th, bx, by = text_size(draw, txt, font)
    draw.text((rx - tw - bx, y), txt, font=font, fill=fill)


def draw_wrapped(draw, x, y, max_w, txt, font, fill, line_gap=7):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    lines = []
    for para in txt.split("\n"):
        cur = ""
        for ch in para:
            test = cur + ch
            tw, _, _, _ = text_size(draw, test, font)
            if tw > max_w and cur:
                lines.append(cur)
                cur = ch
            else:
                cur = test
        if cur:
            lines.append(cur)
    cur_y = y
    for ln in lines:
        bb = draw.textbbox((0, 0), ln, font=font)
        draw.text((x, cur_y), ln, font=font, fill=fill)
        cur_y += (bb[3] - bb[1]) + line_gap
    return cur_y


# Palette aligned with rulebook & scenario book
BG = (249, 244, 234)
CARD = (255, 252, 246)
CARD_ALT = (247, 240, 226)
DARK = (42, 30, 20)
INK = (34, 25, 17)
MUTED = (92, 77, 61)
BRASS = (182, 134, 46)
BRASS_LIGHT = (244, 210, 139)
BORDER = (212, 194, 162)
RED = (165, 36, 30)
RED_SOFT = (252, 236, 234)
BLUE = (30, 74, 132)
BLUE_SOFT = (233, 242, 252)
BLACK_G = (42, 42, 46)
GREEN = (30, 118, 66)
GREEN_SOFT = (232, 247, 237)
GOLD_SOFT = (253, 244, 220)
AMBER = (176, 108, 16)

MAP_IMG = Image.open(os.path.join(ASSETS, "map_board.webp")).convert("RGBA")
MW, MH = MAP_IMG.size
SX = MW / 9933.0
SY = MH / 7016.0


def crop_map_svg_box(sx0, sy0, sx1, sy1, out_w, out_h):
    rx0 = max(0, int(round(sx0 * SX)))
    ry0 = max(0, int(round(sy0 * SY)))
    rx1 = min(MW, int(round(sx1 * SX)))
    ry1 = min(MH, int(round(sy1 * SY)))
    return MAP_IMG.crop((rx0, ry0, rx1, ry1)).resize((out_w, out_h), Image.LANCZOS)


def load_marker(name, size):
    im = Image.open(os.path.join(MARKERS_DIR, name)).convert("RGBA")
    return im.resize((size, size), Image.LANCZOS)


def load_portrait(name, size):
    im = Image.open(os.path.join(PORTRAITS_DIR, name)).convert("RGBA")
    w, h = im.size
    m = min(w, h)
    im = im.crop(((w - m) // 2, 0, (w + m) // 2, m))
    return im.resize((size, size), Image.LANCZOS)


def rr(draw, xy, radius, fill=None, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def new_canvas(w, h, title, subtitle):
    img = Image.new("RGBA", (w, h), BG)
    draw = ImageDraw.Draw(img)
    rr(draw, [8, 8, w - 8, h - 8], 18, fill=BG, outline=BRASS, width=4)
    rr(draw, [24, 22, w - 24, 108], 12, fill=DARK, outline=BRASS, width=3)
    T(draw, (48, 30), title, F(31, True, True), (252, 228, 170))
    T(draw, (48, 72), subtitle, F(18, False, False), (228, 214, 188))
    return img, draw


def draw_counter(draw, cx, cy, sz, color_key, label="?", sub="", intel=False):
    palette = {
        "red": ((176, 36, 30), (255, 245, 232), (244, 198, 118)),
        "black": ((38, 38, 42), (246, 238, 220), (218, 176, 92)),
        "blue": ((28, 76, 138), (244, 250, 255), (190, 218, 252)),
        "white": ((248, 244, 236), (32, 42, 62), (72, 92, 128)),
    }
    bg, fg, bd = palette[color_key]
    r = sz // 2
    rr(draw, [cx - r + 3, cy - r + 4, cx + r + 3, cy + r + 4], 9, fill=(25, 18, 12, 95))
    rr(draw, [cx - r, cy - r, cx + r, cy + r], 9, fill=bg, outline=bd, width=3)
    if sub:
        text_center(draw, cx, cy - sz * 0.16, label, F(int(sz * 0.42), True, False), fg)
        text_center(draw, cx, cy + sz * 0.24, sub, F(int(sz * 0.24), True, False), fg)
    else:
        text_center(draw, cx, cy, label, F(int(sz * 0.56), True, True), fg)
    if intel:
        rr(draw, [cx + r - 24, cy - r - 8, cx + r + 14, cy - r + 18], 6, fill=(235, 175, 24), outline=DARK, width=2)
        text_center(draw, cx + r - 5, cy - r + 5, "情", F(15, True, False), DARK)


def draw_die(draw, cx, cy, size, val, color="red"):
    r = size // 2
    fill = (178, 36, 30) if color == "red" else (28, 78, 146)
    rr(draw, [cx - r, cy - r, cx + r, cy + r], max(6, size // 5), fill=fill, outline=(248, 226, 180), width=3)
    pr = max(3, size // 11)
    d = size * 0.25
    pips = {
        1: [(0, 0)],
        2: [(-d, -d), (d, d)],
        3: [(-d, -d), (0, 0), (d, d)],
        4: [(-d, -d), (d, -d), (-d, d), (d, d)],
        5: [(-d, -d), (d, -d), (0, 0), (-d, d), (d, d)],
        6: [(-d, -d), (d, -d), (-d, 0), (d, 0), (-d, d), (d, d)],
    }[val]
    for px, py in pips:
        draw.ellipse([cx + px - pr, cy + py - pr, cx + px + pr, cy + py + pr], fill=(255, 250, 240))


def save_png(img, filename):
    out = os.path.join(OUT_DIR, filename)
    img.convert("RGB").save(out, optimize=True)
    kb = os.path.getsize(out) // 1024
    print(f"OK {filename} ({img.size[0]}x{img.size[1]}, {kb} KB)")


# ==============================================================================
# 圖例一：兩千四百局白箱演化全圖譜與十種終局結構
# ==============================================================================
def build_g01():
    W, H = 1600, 920
    img, draw = new_canvas(
        W, H,
        "圖例一：兩千四百局白箱神經網路實測全圖譜與十種終局結構",
        "零人工偏見全零起步：一代直覺白箱（一千二百局）與二代換邊讀心（一千二百局）累計九萬三千餘動實證"
    )

    # Top 4 KPI strip
    kpis = [
        ("累計實測對局", "2,400 局", "九萬三千二百七十七動", DARK, (252, 228, 170)),
        ("自然分出勝負", "93.8%", "二千二百五十局自然決勝", GREEN, (255, 252, 244)),
        ("三區山地野戰", "4,376 場", "平均每局近兩場硬仗", RED, (255, 250, 246)),
        ("一骰兩用斬將", "641 位", "每三點七局陣亡一名將", BLUE, (246, 251, 255)),
    ]
    kx = 32
    kw = 368
    for title, big, sub, bg_c, fg_c in kpis:
        rr(draw, [kx, 126, kx + kw, 244], 12, fill=bg_c, outline=BRASS, width=3)
        T(draw, (kx + 18, 138), title, F(18, True, False), BRASS_LIGHT if bg_c == DARK else (238, 242, 248))
        T(draw, (kx + 18, 166), big, F(38, True, True), fg_c)
        T(draw, (kx + 18, 214), sub, F(16, False, False), (235, 225, 206))
        kx += kw + 21

    # Left panel: 10 Endings horizontal bar chart
    lx0, ly0, lx1, ly1 = 32, 266, 868, 892
    rr(draw, [lx0, ly0, lx1, ly1], 14, fill=CARD, outline=BORDER, width=3)
    rr(draw, [lx0, ly0, lx1, ly0 + 50], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (lx0 + 20, ly0 + 12), "全部十種終局途徑分佈（2,400 局全數上演、零單調套路）", F(21, True, True), BRASS_LIGHT)

    endings = [
        ("重兵集結據點達標", 596, 24.8, RED),
        ("指定縱隊抵達目標", 457, 19.0, (192, 66, 42)),
        ("純粹戰鬥積分達標", 424, 17.7, AMBER),
        ("全面破霧掌握行蹤", 349, 14.5, BLUE),
        ("步數上限截斷和局", 150, 6.3, (120, 110, 98)),
        ("攻克癱瘓川南機場", 128, 5.3, (152, 48, 92)),
        ("最高統帥蔣中正覆滅", 108, 4.5, (186, 36, 30)),
        ("最高統帥毛澤東覆滅", 78, 3.3, (32, 92, 160)),
        ("關鍵縱隊或全軍全殲", 64, 2.7, (88, 66, 46)),
        ("雙城控制（遵義與貴陽）", 45, 1.9, GREEN),
    ]
    bar_x = lx0 + 258
    bar_max_w = 450
    row_y = ly0 + 70
    for name, cnt, pct, col in endings:
        T(draw, (lx0 + 20, row_y + 7), name, F(18, True, False), INK)
        rr(draw, [bar_x, row_y + 6, bar_x + bar_max_w, row_y + 34], 7, fill=(238, 230, 214))
        bw = max(14, int(bar_max_w * (cnt / 620.0)))
        rr(draw, [bar_x, row_y + 6, bar_x + bw, row_y + 34], 7, fill=col)
        T(draw, (bar_x + bar_max_w + 14, row_y + 8), f"{cnt} 局 ({pct:.1f}%)", F(17, True, False), INK)
        row_y += 53

    # Right panel: Gen 1 vs Gen 2 (ToM) comparison
    rx0, ry0, rx1, ry1 = 890, 266, 1568, 892
    rr(draw, [rx0, ry0, rx1, ry1], 14, fill=CARD, outline=BORDER, width=3)
    rr(draw, [rx0, ry0, rx1, ry0 + 50], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (rx0 + 20, ry0 + 12), "一代直覺對照二代換邊讀心：五大戲劇翻轉", F(21, True, True), BRASS_LIGHT)

    # Legend
    rr(draw, [rx0 + 24, ry0 + 62, rx0 + 48, ry0 + 80], 4, fill=(142, 128, 108))
    T(draw, (rx0 + 56, ry0 + 61), "一代直覺白箱（1,200 局）", F(16, True, False), MUTED)
    rr(draw, [rx0 + 310, ry0 + 62, rx0 + 334, ry0 + 80], 4, fill=RED)
    T(draw, (rx0 + 342, ry0 + 61), "二代換邊讀心（1,200 局）", F(16, True, False), RED)

    comps = [
        ("毛澤東覆滅次數（紅學會護駕）", 55, 24, 80, "驟降 56%！", GREEN),
        ("蔣中正覆滅次數（紅摸透行營）", 37, 72, 80, "暴增 95%！", RED),
        ("全場偵查掃雷總次數", 3534, 6133, 6600, "激增 74%！", BLUE),
        ("平均單局對弈動數（心理拉鋸）", 36.0, 41.7, 50.0, "多 5.7 動", AMBER),
        ("後三十局不同三步開局變化", 17.0, 18.5, 22.0, "反制背譜", (92, 68, 138)),
    ]
    cy = ry0 + 96
    for title, v1, v2, vmax, badge, bcol in comps:
        rr(draw, [rx0 + 20, cy, rx1 - 20, cy + 78], 10, fill=CARD_ALT, outline=BORDER, width=2)
        T(draw, (rx0 + 34, cy + 8), title, F(17, True, False), INK)
        rr(draw, [rx1 - 156, cy + 6, rx1 - 32, cy + 32], 8, fill=bcol)
        text_center(draw, rx1 - 94, cy + 19, badge, F(14, True, False), (255, 252, 244))

        bx0 = rx0 + 34
        bmax = 460
        w1 = max(16, int(bmax * (v1 / vmax)))
        w2 = max(16, int(bmax * (v2 / vmax)))
        rr(draw, [bx0, cy + 36, bx0 + w1, cy + 51], 4, fill=(142, 128, 108))
        v1s = f"{v1:.1f}" if isinstance(v1, float) else f"{v1}"
        T(draw, (bx0 + w1 + 10, cy + 35), v1s, F(14, True, False), MUTED)

        rr(draw, [bx0, cy + 56, bx0 + w2, cy + 71], 4, fill=bcol)
        v2s = f"{v2:.1f}" if isinstance(v2, float) else f"{v2}"
        T(draw, (bx0 + w2 + 10, cy + 55), v2s, F(14, True, False), bcol)
        cy += 84

    # Footer insight box
    rr(draw, [rx0 + 20, ry1 - 94, rx1 - 20, ry1 - 14], 10, fill=GOLD_SOFT, outline=BRASS, width=2)
    draw_wrapped(
        draw, rx0 + 34, ry1 - 83, rx1 - rx0 - 68,
        "凍結驗證結論：兩顆練滿一千二百局的成熟白箱雙腦跨十二關對決（一百二十局），自然收斂為 紅勝 51.7% 對 藍勝 43.3%（和局僅 5.0%），實力極度均衡！",
        F(16, True, False), DARK, line_gap=6
    )
    save_png(img, "g01_2400_panorama.png")


# ==============================================================================
# 圖例二：紅藍雙腦「白箱權重解剖圖」
# ==============================================================================
def build_g02():
    W, H = 1600, 980
    img, draw = new_canvas(
        W, H,
        "圖例二：紅藍雙腦白箱權重解剖——兩千四百局篩出的頂尖鐵律與禁忌",
        "正權重（綠條）為白箱反覆印證之致勝金律；負權重（紅條）為新手最易踩坑之扣分禁忌"
    )

    def draw_brain_panel(x0, y0, x1, y1, header, hdr_col, items, note):
        rr(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BORDER, width=3)
        rr(draw, [x0, y0, x1, y0 + 52], 14, fill=hdr_col, outline=BRASS, width=2)
        T(draw, (x0 + 20, y0 + 13), header, F(21, True, True), (255, 245, 224))

        zero_x = x0 + 496
        scale = 185.0  # per 1.0 weight
        draw.line([(zero_x, y0 + 66), (zero_x, y1 - 104)], fill=(150, 136, 118), width=2)
        text_center(draw, zero_x, y0 + 60, "零軸", F(14, True, False), MUTED)

        ry = y0 + 78
        for label, val, tag in items:
            T(draw, (x0 + 18, ry + 5), label, F(17, True, False), INK)
            if val >= 0:
                bw = max(8, int(min(1.35, val) * scale))
                rr(draw, [zero_x + 2, ry + 5, zero_x + 2 + bw, ry + 31], 5, fill=GREEN)
                T(draw, (zero_x + bw + 10, ry + 6), f"＋{val:.2f}", F(16, True, False), GREEN)
            else:
                bw = max(8, int(min(0.85, abs(val)) * scale))
                rr(draw, [zero_x - 2 - bw, ry + 5, zero_x - 2, ry + 31], 5, fill=RED)
                text_right(draw, zero_x - bw - 10, ry + 6, f"−{abs(val):.2f}", F(16, True, False), RED)
            if tag:
                T(draw, (x0 + 18, ry + 28), tag, F(13, False, False), MUTED)
            ry += 50 if tag else 42

        rr(draw, [x0 + 18, y1 - 94, x1 - 18, y1 - 16], 10, fill=GOLD_SOFT, outline=BRASS, width=2)
        draw_wrapped(draw, x0 + 30, y1 - 85, x1 - x0 - 60, note, F(15, True, False), DARK, line_gap=5)

    red_items = [
        ("行軍推進己方劇本目標格", +0.94, "直指核心勝局，絕不漫無目的游蕩"),
        ("劇本目標直進（抵達或集結）", +0.87, "一代更達＋1.26，目標意識排首位"),
        ("攻防木塊兵力優勢差圍殲", +0.78, "一代高達＋1.29：集中優勢打殲滅戰"),
        ("行動結尾保留主動權（免骰連打）", +0.64, "先佈霧開特技再總攻的黃金節奏"),
        ("發動史實將領特技", +0.60, "周恩來全軍蓋霧、朱德林彪改骰救場"),
        ("預判敵衝目標時搶先反制", +0.55, "讀心模組全場最高權重心理招！"),
        ("隱匿佈霧蓋回問號補霧", +0.50, "打完就躲回迷霧，讓藍軍空襲落空"),
        ("統帥護駕保護毛澤東", +0.46, "由一代−0.49逆轉，覆滅次數砍半！"),
        ("殘兵斬將＋2與獵殺蔣中正", +0.44, "專挑孤露殘血名將與行營下重手"),
        ("強攻零分機場癱瘓空軍（一代）", +0.55, "雖不計戰損分，直破川南與貴陽局"),
        ("禁忌：純空白疑兵單飛釣魚", -0.71, "二階純空白誘敵亦達−0.52：浪費交權"),
        ("禁忌：過度反預判繞遠路", -0.61, "怕被猜中而大繞路反把節奏送敵人"),
        ("禁忌：盲目分兵拆出孤弱小隊", -0.50, "拆分強制亮牌又觸發爭權，易被反殺"),
    ]
    blue_items = [
        ("圍殲交戰（優勢重兵壓制）", +1.04, "抓到紅軍暴露真身，立刻全力硬打"),
        ("劇本目標直進與反封鎖搶點", +0.98, "一代高達＋1.05：先搶昭通興文鎖喉"),
        ("向友軍靠攏疊厚霧防破綻", +0.83, "白藍軍團別當孤影被紅方輕易掀牌"),
        ("殘兵斬將（一骰兩用＋2分）", +0.82, "一代藍腦第二王牌，狂斬紅軍名將"),
        ("行軍朝紅軍目標格提前攔截", +0.74, "卡死扎西、打鼓新場與金沙江要道"),
        ("攻防木塊兵力優勢差", +0.67, "中央軍遠距＋1配合重兵形成火網"),
        ("表三白地方保安團滲透（一代）", +0.62, "無視山霧破紅霧，創七百九十三清場"),
        ("搶觸發全色清場或破霧勝（一代）", +0.63, "紅正規只剩最後一隊暗牌時猛掃！"),
        ("佈設偵察兵貼敵掛情報", +0.49, "封堵紅軍必經渡口，自動貼上情報"),
        ("空軍空襲轟炸暴露紅主力", +0.40, "逼迫紅軍暴露後即刻呼叫五城機隊"),
        ("警鐘：換邊遺忘表三滲透（二代）", -0.29, "自廢保安團武功致二代藍勝率下滑"),
        ("警鐘：看懂殺機卻不護駕蔣中正", -0.26, "知紅欲斬首卻未蓋霧避險，痛失行營"),
        ("禁忌：主動讓出主動權（一代）", -0.66, "拱手讓權等於放任紅軍連打佈霧逃生"),
    ]

    draw_brain_panel(
        30, 126, 788, 956,
        "紅軍白箱大腦（毛澤東·林彪·彭德懷系統）", RED, red_items,
        "紅軍一句話心法：絕不派純空白空轉浪費主動權！善用「保留主動權」連招先蓋霧、開特技、護住毛澤東，抓準兵力優勢與對手目標空檔一擊破局。"
    )
    draw_brain_panel(
        812, 126, 1570, 956,
        "藍軍白箱大腦（蔣中正·薛岳·地方保安團系統）", BLUE, blue_items,
        "藍軍一句話心法：一代藍腦「表三白保安團滲透＋殘兵斬將」威力無窮；切記不可犯二代換邊藍腦的心魔——既要搶卡目標格，見殺機更須火速護駕蔣中正！"
    )
    save_png(img, "g02_whitebox_brains_dna.png")


# ==============================================================================
# 圖例三：四色問號迷霧心理學與單格偵查修正實景速算圖
# ==============================================================================
def build_g03():
    W, H = 1600, 920
    img, draw = new_canvas(
        W, H,
        "圖例三：四色問號迷霧心理學與單格偵查修正實景速算",
        "兩千四百局累計九千六百六十七次掃雷實證：空白誘餌成功欺敵 65.8%，如何用數學破霧與防破霧？"
    )

    # Left: Real map crop of Zunyi - Maotai - Loushanguan (5150..6950, 2500..3880)
    mx0, my0, mw, mh = 32, 128, 860, 560
    sx0, sy0, sx1, sy1 = 5220, 2520, 6880, 3600
    crop = crop_map_svg_box(sx0, sy0, sx1, sy1, mw, mh)
    img.paste(crop, (mx0, my0))
    draw.rectangle([mx0, my0, mx0 + mw, my0 + mh], outline=BRASS, width=4)

    def mpt(sx, sy):
        return (int(mx0 + (sx - sx0) / (sx1 - sx0) * mw), int(my0 + (sy - sy0) / (sy1 - sy0) * mh))

    # Case A: 1507 茅台 — 孤影紅問號 (1枚 = +3，極危!)
    ax, ay = mpt(5682.5, 2991.3)
    draw_counter(draw, ax, ay, 58, "red", "?", "孤影", intel=True)
    rr(draw, [ax - 135, ay - 96, ax + 135, ay - 38], 8, fill=RED, outline=(255, 232, 180), width=2)
    text_center(draw, ax, ay - 78, "危！單格僅 1 敵問號", F(16, True, False), (255, 248, 236))
    text_center(draw, ax, ay - 54, "基礎＋3 再掛情報＋2＝＋5", F(15, True, False), (255, 224, 152))

    # Case B: 1707 婁山關 — 3 枚合疊厚霧 + 藍保安團表三滲透
    bx, by = mpt(6398.5, 2991.3)
    draw_counter(draw, bx - 30, by - 14, 52, "red", "?")
    draw_counter(draw, bx - 10, by + 2, 52, "red", "?")
    draw_counter(draw, bx + 10, by + 18, 52, "red", "?")
    draw_counter(draw, bx + 54, by - 6, 54, "white", "保", "表三")
    rr(draw, [bx - 125, by - 106, bx + 160, by - 46], 8, fill=BLUE, outline=(220, 236, 255), width=2)
    text_center(draw, bx + 18, by - 88, "白保安團表三滲透 3 枚紅霧", F(16, True, False), (255, 252, 244))
    text_center(draw, bx + 18, by - 64, "3敵＋1·同格＋1·表三＋1＝＋3", F(15, True, False), (210, 236, 255))

    # Case C: 1708 遵義 — 5 枚以上超厚鐵桶霧 (封頂 -3)
    cx, cy = mpt(6398.5, 3404.7)
    for idx, (dx, dy) in enumerate([(-42, -12), (-22, -4), (-2, 4), (18, 12), (38, 20)]):
        draw_counter(draw, cx + dx, cy + dy, 46, "blue" if idx < 2 else "white", "?")
    rr(draw, [cx - 145, cy + 48, cx + 150, cy + 106], 8, fill=DARK, outline=BRASS_LIGHT, width=2)
    text_center(draw, cx + 2, cy + 66, "鐵桶厚霧（5 枚敵問號）", F(16, True, False), BRASS_LIGHT)
    text_center(draw, cx + 2, cy + 90, "敵霧修正 −1（7枚起封頂 −3）", F(15, True, False), (242, 234, 218))

    # Map caption strip
    rr(draw, [mx0, my0 + mh + 12, mx0 + mw, 892], 12, fill=CARD, outline=BORDER, width=3)
    T(draw, (mx0 + 20, my0 + mh + 24), "兩千四百局掃雷實證：別傻傻去撞五枚厚霧，也絕別把真身當「1 枚孤影」！", F(20, True, True), RED)
    draw_wrapped(
        draw, mx0 + 20, my0 + mh + 58, mw - 40,
        "1. 單格只有 1 枚問號時修正高達 ＋3（兩骰擲出 6 點以上即掀牌，成功率逾七成二！）；若再被偵察兵貼上情報（＋2），擲 4 點以上必穿！\n"
        "2. 藍軍靠「白色地方保安團（表三滲透＋1且無視山霧）」在 2,400 局裡共觸發 793 次紅軍全色清場；紅軍反手清場藍軍僅 122 次——紅方務必保護最後一支未暴露同色真身！\n"
        "3. 掃中空白歸隊心法（白箱權重＋0.62）：空白被掃回儲備時，優先配給兵力最厚的主力縱隊（或最高統帥隊）備用蓋霧，別浪費給原本就不缺問號的高速輕裝分隊（−0.45）！",
        F(16, False, False), INK, line_gap=7
    )

    # Right side: Formula card + Quick Lookup Table + 65.8% Bait stat
    rx0, ry0, rx1 = 914, 128, 1568
    rr(draw, [rx0, ry0, rx1, 444], 14, fill=CARD, outline=BRASS, width=3)
    rr(draw, [rx0, ry0, rx1, ry0 + 48], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (rx0 + 20, ry0 + 11), "單格偵查修正速查表（兩骰修正後 9 以上翻牌）", F(20, True, True), BRASS_LIGHT)

    rows = [
        ("目標格內敵問號數", "基礎修正", "不加其他修正之翻牌機率"),
        ("1 枚（孤影暴露極高危）", "＋3", "擲 6 以上即穿（72.2%）"),
        ("2 枚（雙影標準掩護）", "＋2", "擲 7 以上即穿（58.3%）"),
        ("3 枚（三影穩固迷霧）", "＋1", "擲 8 以上即穿（41.7%）"),
        ("4 枚（四影厚霧陣）", "0", "擲 9 以上即穿（27.8%）"),
        ("5 枚（五影重霧）", "−1", "擲 10 以上即穿（16.7%）"),
        ("6 枚 ／ 7 枚以上（封頂）", "−2 ／ −3", "擲 11 或雙六天然必中"),
    ]
    ty = ry0 + 58
    for idx, (c1, c2, c3) in enumerate(rows):
        bg_r = (236, 224, 200) if idx == 0 else (CARD_ALT if idx % 2 == 0 else CARD)
        rr(draw, [rx0 + 16, ty, rx1 - 16, ty + 35], 5, fill=bg_r)
        T(draw, (rx0 + 28, ty + 8), c1, F(16, idx == 0, False), DARK if idx == 0 else INK)
        text_center(draw, rx0 + 318, ty + 18, c2, F(17, True, False), RED if "＋3" in c2 else (BLUE if "−" in c2 else INK))
        T(draw, (rx0 + 390, ty + 8), c3, F(15, idx == 0, False), MUTED if idx > 0 else DARK)
        ty += 37

    # Extra modifiers strip
    rr(draw, [rx0, 462, rx1, 648], 14, fill=BLUE_SOFT, outline=BLUE, width=2)
    T(draw, (rx0 + 20, 476), "實戰疊加修正口訣（同格越多己方算子越容易看穿！）", F(19, True, True), BLUE)
    draw_wrapped(
        draw, rx0 + 20, 510, rx1 - rx0 - 40,
        "• 同格每多 1 枚己方算子（問號或真身） → 額外 ＋1\n"
        "• 敵問號已掛「情報」標記（偵察兵／二局破密） → 額外 ＋2\n"
        "• 同格有己方偵察兵 → ＋1 ｜ 國軍機場三格空援 → ＋1\n"
        "• 山霧格或高山空偵 → −1（但表三黑游擊／白保安團 ＋1 且無視山霧！）",
        F(16, False, False), INK, line_gap=7
    )

    # Bottom right: 65.8% Bait Decoy Pie/Bar box
    rr(draw, [rx0, 666, rx1, 892], 14, fill=GOLD_SOFT, outline=BRASS, width=3)
    T(draw, (rx0 + 20, 680), "兩千四百局掃雷真相（共 9,667 次偵查）", F(20, True, True), DARK)
    # Stacked horizontal bar
    sbx, sby, sbw = rx0 + 22, 720, rx1 - rx0 - 44
    w_blank = int(sbw * (5143 / 9667))
    w_real = int(sbw * (2680 / 9667))
    w_miss = sbw - w_blank - w_real
    rr(draw, [sbx, sby, sbx + w_blank, sby + 44], 6, fill=AMBER)
    text_center(draw, sbx + w_blank // 2, sby + 22, "翻中空白 5,143 次", F(16, True, False), (255, 252, 244))
    rr(draw, [sbx + w_blank + 2, sby, sbx + w_blank + w_real, sby + 44], 6, fill=RED)
    text_center(draw, sbx + w_blank + w_real // 2, sby + 22, "揪出真身 2,680", F(15, True, False), (255, 252, 244))
    rr(draw, [sbx + w_blank + w_real + 2, sby, sbx + sbw, sby + 44], 6, fill=(135, 125, 112))
    text_center(draw, sbx + w_blank + w_real + w_miss // 2, sby + 22, "撲空 1,844", F(14, True, False), (255, 252, 244))

    draw_wrapped(
        draw, rx0 + 22, 780, rx1 - rx0 - 44,
        "在全部 7,823 次成功翻牌中，高達 65.8% 翻到的是空白疑兵！\n"
        "新手切記：翻中空白後不僅不會結束掃雷心理戰，還會觸發「雙方爭權」；別拿低修正硬賭，先貼偵察兵或派保安團／游擊隊拉高把握再動手！",
        F(16, True, False), DARK, line_gap=6
    )
    save_png(img, "g03_fog_and_recon_math.png")


# ==============================================================================
# 圖例四：換邊心智預判與「反讀心」心理博弈實戰圖解
# ==============================================================================
def build_g04():
    W, H = 1600, 960
    img, draw = new_canvas(
        W, H,
        "圖例四：換邊心智預判與「反讀心」心理博弈實戰解剖",
        "一千二百局雙向換邊讀心實測（累計兩萬二千六百六十五次即時預判檢驗）：該信哪幾招、別踩哪兩坑？"
    )

    # Top strip: 4-step Mind-Reading Loop
    steps = [
        ("第一步·換位讀心", "站在對手視角看公開盤面：\n他距離哪個目標格只剩一步？\n他哪支主將正暴露在外？", BLUE),
        ("第二步·圈定高嫌", "鎖定最符合對手目標路徑的\n問號格（非亂猜移動力）——\n紅藍雙腦皆給正向驗證！", GREEN),
        ("第三步·預先反制", "若預判對手下拍將衝線達標，\n立刻搶權攔截（紅＋0.55／\n藍＋0.34），絕不坐以待斃！", RED),
        ("第四步·反讀心變拍", "若你連用同套路被對手猜中，\n立即切換節奏——劇本一紅軍\n把藍方猜中率由 10.5% 壓至 0.8%！", AMBER),
    ]
    sx = 30
    sw = 370
    for idx, (st_t, st_b, col) in enumerate(steps):
        rr(draw, [sx, 126, sx + sw, 280], 12, fill=CARD, outline=col, width=3)
        rr(draw, [sx, 126, sx + sw, 168], 12, fill=col)
        text_center(draw, sx + sw // 2, 147, st_t, F(19, True, True), (255, 250, 240))
        draw_wrapped(draw, sx + 16, 180, sw - 32, st_b, F(16, False, False), INK, line_gap=6)
        if idx < 3:
            draw.polygon([(sx + sw + 4, 193), (sx + sw + 18, 203), (sx + sw + 4, 213)], fill=BRASS)
        sx += sw + 20

    # Left bottom: 8 ToM sensors Red vs Blue side-by-side comparison
    lx0, ly0, lx1, ly1 = 30, 302, 978, 934
    rr(draw, [lx0, ly0, lx1, ly1], 14, fill=CARD, outline=BORDER, width=3)
    rr(draw, [lx0, ly0, lx1, ly0 + 50], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (lx0 + 20, ly0 + 12), "八項心智預判感測器權重對決（紅腦帶舊藍經驗 對照 藍腦帶舊紅經驗）", F(20, True, True), BRASS_LIGHT)

    # Legend
    rr(draw, [lx0 + 24, ly0 + 62, lx0 + 48, ly0 + 80], 4, fill=RED)
    T(draw, (lx0 + 56, ly0 + 61), "新紅腦（讀穿藍軍）", F(16, True, False), RED)
    rr(draw, [lx0 + 246, ly0 + 62, lx0 + 270, ly0 + 80], 4, fill=BLUE)
    T(draw, (lx0 + 278, ly0 + 61), "新藍腦（讀穿紅軍）", F(16, True, False), BLUE)
    T(draw, (lx0 + 500, ly0 + 61), "右＝白箱驗證有效 ｜ 左＝實測淘汰禁忌", F(15, False, False), MUTED)

    tom_rows = [
        ("預判敵將衝目標或機場時搶先反制", +0.5536, +0.3415, "全場最強雙邊共識！"),
        ("鎖定「最像真身」高嫌疑問號掃雷", +0.1940, +0.3037, "換位猜真身確實有效"),
        ("預判敵將圍殲斬首時立刻護駕隱匿", +0.1540, -0.2557, "勝負分水嶺：藍腦盲點！"),
        ("直接壓制或攔截對手預判最熱點格", +0.0247, +0.1426, "藍方堵截要道特別有用"),
        ("預判敵下拍達標時搶主動權（奪權頭）", +0.5170, -0.3329, "紅搶權截胡，藍錯失良機"),
        ("預判敵將大舉掃雷時疊霧或補霧", -0.1793, +0.0764, "藍偶補霧，紅寧加速搶點"),
        ("二階誘敵：純派空白踏敵熱點釣魚", -0.5244, -0.0284, "假聰明陷阱：浪費主動權！"),
        ("反預判過度繞道避開敵預判熱點", -0.6072, +0.0945, "假聰明陷阱：自誤戰機！"),
    ]
    zx = lx0 + 640
    sc = 320.0
    draw.line([(zx, ly0 + 90), (zx, ly1 - 24)], fill=(155, 140, 122), width=2)
    ry = ly0 + 98
    for name, rv, bv, desc in tom_rows:
        T(draw, (lx0 + 20, ry + 4), name, F(16, True, False), INK)
        T(draw, (lx0 + 20, ry + 26), desc, F(14, False, False), MUTED)
        # Red bar
        if rv >= 0:
            w = max(5, int(min(0.65, rv) * sc))
            rr(draw, [zx + 2, ry + 4, zx + 2 + w, ry + 22], 4, fill=RED)
            T(draw, (zx + w + 8, ry + 4), f"＋{rv:.2f}", F(14, True, False), RED)
        else:
            w = max(5, int(min(0.65, abs(rv)) * sc))
            rr(draw, [zx - 2 - w, ry + 4, zx - 2, ry + 22], 4, fill=(196, 80, 74))
            text_right(draw, zx - w - 8, ry + 4, f"−{abs(rv):.2f}", F(14, True, False), RED)
        # Blue bar
        if bv >= 0:
            w = max(5, int(min(0.65, bv) * sc))
            rr(draw, [zx + 2, ry + 26, zx + 2 + w, ry + 44], 4, fill=BLUE)
            T(draw, (zx + w + 8, ry + 26), f"＋{bv:.2f}", F(14, True, False), BLUE)
        else:
            w = max(5, int(min(0.65, abs(bv)) * sc))
            rr(draw, [zx - 2 - w, ry + 26, zx - 2, ry + 44], 4, fill=(92, 126, 174))
            text_right(draw, zx - w - 8, ry + 26, f"−{abs(bv):.2f}", F(14, True, False), BLUE)
        ry += 64

    # Right bottom: Real campaign mind-reading proof cards
    rx0, ry0, rx1, ry1 = 998, 302, 1570, 934
    rr(draw, [rx0, ry0, rx1, ry1], 14, fill=CARD, outline=BORDER, width=3)
    rr(draw, [rx0, ry0, rx1, ry0 + 50], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (rx0 + 20, ry0 + 12), "讀心與反讀心：真實戰役翻盤實例", F(20, True, True), BRASS_LIGHT)

    cases = [
        ("案例一·劇本三《川南星火》讀心大逆轉", RED_SOFT, RED,
         "隨機猜中八大戰術首位僅 12.5%，紅軍此關讀穿藍軍首位準率高達 60.6%（隨機的 4.8 倍）！憑此讀心優勢，紅勝率由 19% 大逆轉為 55%！"),
        ("案例二·劇本六《貴陽保衛戰》54.7% 預判", BLUE_SOFT, BLUE,
         "紅軍讀穿貴陽藍軍動向達 54.7%，精準抓出蔣中正行營佈局，斬首蔣中正次數由 7 次暴增至 18 次，打出零截斷 56% 對 44% 經典攻防！"),
        ("案例三·藍軍前三預判命中率高達 54.1%", GREEN_SOFT, GREEN,
         "在劇本二《皎平渡》藍方首位命中 44.9%、劇本七至十一連五關穩鎖紅軍逾二成首位與七成前三動向——但若只顧「猜得準」卻忘記「搶權與護駕」，仍會痛失好局！"),
        ("案例四·劇本一與二「反讀心」變奏實證", GOLD_SOFT, AMBER,
         "劇本一開局前二十五局雙方猜中率 10.5%，後二十五局紅軍主動變換節奏把對手猜中率打至 0.8%；劇本二亦從 27.6% 壓回 9.8%——千萬別每局走同一條背譜路線！"),
    ]
    cy = ry0 + 66
    for ct, cbg, cbd, cbody in cases:
        rr(draw, [rx0 + 18, cy, rx1 - 18, cy + 128], 10, fill=cbg, outline=cbd, width=2)
        T(draw, (rx0 + 32, cy + 10), ct, F(17, True, False), cbd)
        draw_wrapped(draw, rx0 + 32, cy + 38, rx1 - rx0 - 64, cbody, F(15, False, False), INK, line_gap=5)
        cy += 140

    save_png(img, "g04_mindreading_warfare.png")


# ==============================================================================
# 圖例五：毛蔣雙統帥斬首對決護駕與一骰兩用名將陣亡風險圖
# ==============================================================================
def build_g05():
    W, H = 1600, 940
    img, draw = new_canvas(
        W, H,
        "圖例五：雙統帥斬首護駕大翻盤與「一骰兩用」名將陣亡榜",
        "最高統帥縱隊全滅即刻分勝負（無論戰死或逃離）；一般指揮將領陣亡額外 ＋2 戰損積分"
    )

    # Top left: Mao vs Chiang dramatic reversal card with portraits!
    lx0, ly0, lx1, ly1 = 30, 126, 868, 560
    rr(draw, [lx0, ly0, lx1, ly1], 14, fill=CARD, outline=BRASS, width=3)
    rr(draw, [lx0, ly0, lx1, ly0 + 48], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (lx0 + 20, ly0 + 11), "雙統帥生死翻轉：從「斬毛 55 對 斬蔣 37」逆轉成「24 對 72」", F(20, True, True), BRASS_LIGHT)

    # Mao portrait box
    mao_p = load_portrait("毛澤東.webp", 104)
    chiang_p = load_portrait("蔣中正.webp", 104)

    rr(draw, [lx0 + 22, ly0 + 66, lx0 + 408, ly1 - 18], 12, fill=RED_SOFT, outline=RED, width=2)
    img.paste(mao_p, (lx0 + 36, ly0 + 82), mao_p)
    draw.rectangle([lx0 + 36, ly0 + 82, lx0 + 140, ly0 + 186], outline=RED, width=3)
    T(draw, (lx0 + 154, ly0 + 84), "毛澤東（軍委 7 塊）", F(19, True, True), RED)
    T(draw, (lx0 + 154, ly0 + 114), "一代無預判：覆滅 55 次", F(16, False, False), MUTED)
    T(draw, (lx0 + 154, ly0 + 140), "二代換邊讀心：僅 24 次", F(18, True, False), GREEN)
    T(draw, (lx0 + 154, ly0 + 168), "護駕權重 −0.49 升至 ＋0.46", F(15, True, False), DARK)
    draw_wrapped(
        draw, lx0 + 36, ly0 + 204, 356,
        "新手紅方保帥三鐵律：\n1. 絕不拿毛澤東單隊衝進敵機場三格空襲圈。\n2. 一旦軍委暴露且藍方在旁，立刻搶權發動周恩來或毛澤東特技全軍蓋霧。\n3. 讓林彪、彭德懷在外圍擋箭開路！",
        F(15, False, False), INK, line_gap=6
    )

    rr(draw, [lx0 + 428, ly0 + 66, lx1 - 22, ly1 - 18], 12, fill=BLUE_SOFT, outline=BLUE, width=2)
    img.paste(chiang_p, (lx0 + 442, ly0 + 82), chiang_p)
    draw.rectangle([lx0 + 442, ly0 + 82, lx0 + 546, ly0 + 186], outline=BLUE, width=3)
    T(draw, (lx0 + 560, ly0 + 84), "蔣中正（行營 6 塊）", F(19, True, True), BLUE)
    T(draw, (lx0 + 560, ly0 + 114), "一代無預判：覆滅 37 次", F(16, False, False), MUTED)
    T(draw, (lx0 + 560, ly0 + 140), "二代換邊讀心：暴增 72 次", F(18, True, False), RED)
    T(draw, (lx0 + 560, ly0 + 168), "藍護駕僅 −0.03（嚴重警鐘）", F(15, True, False), RED)
    draw_wrapped(
        draw, lx0 + 442, ly0 + 204, 356,
        "新手藍方護駕三鐵律：\n1. 貴陽與昆明城內僅 6 塊，絕不可單獨孤懸城頭硬扛紅軍兩大主力合圍！\n2. 猜到紅軍逼近時，務必先搶奪主動權並善用蔣中正「全軍督整」蓋霧撤離。\n3. 保持兩支主力或保安團於行營外圍攔截！",
        F(15, False, False), INK, line_gap=6
    )

    # Bottom left: One-Die-Two-Uses visual demonstration
    rr(draw, [lx0, 580, lx1, 914], 14, fill=CARD, outline=BRASS, width=3)
    rr(draw, [lx0, 580, lx1, 628], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (lx0 + 20, 591), "「一骰兩用」將領戰死判定圖解（零額外雜骰、殘血名將價值翻倍！）", F(20, True, True), BRASS_LIGHT)

    draw_wrapped(
        draw, lx0 + 24, 642, lx1 - lx0 - 48,
        "當你打掉敵方縱隊表上的【最後 1 顆兵力木塊】使其全殲時，直接看剛才造成擊殺的那一對紅藍骰子點數比大小（無須補擲，若由無骰傷害觸發才補擲一對）：",
        F(16, True, False), INK, line_gap=5
    )

    # Example 1: Attacker Red wins die -> KIA +2
    rr(draw, [lx0 + 24, 706, lx0 + 412, 896], 10, fill=RED_SOFT, outline=RED, width=2)
    T(draw, (lx0 + 38, 718), "情況甲：攻擊方色骰 ＞ 防守方色骰", F(17, True, False), RED)
    draw_die(draw, lx0 + 96, 782, 54, 5, "red")
    text_center(draw, lx0 + 150, 782, "＞", F(28, True, False), DARK)
    draw_die(draw, lx0 + 204, 782, 54, 2, "blue")
    rr(draw, [lx0 + 246, 754, lx0 + 398, 810], 8, fill=RED)
    text_center(draw, lx0 + 322, 771, "指揮將領陣亡！", F(16, True, False), (255, 252, 244))
    text_center(draw, lx0 + 322, 795, "額外 ＋2 戰損分", F(15, True, False), (255, 232, 168))
    draw_wrapped(draw, lx0 + 38, 824, 360, "紅軍打掉王家烈最後一塊時紅骰 5 ＞ 藍骰 2：除了木塊＋1分，王家烈當場戰死再賺＋2分！", F(15, False, False), INK, line_gap=4)

    # Example 2: Tie or defender wins -> Escapes
    rr(draw, [lx0 + 428, 706, lx1 - 24, 896], 10, fill=BLUE_SOFT, outline=BLUE, width=2)
    T(draw, (lx0 + 442, 718), "情況乙：平手 或 防守方色骰較大", F(17, True, False), BLUE)
    draw_die(draw, lx0 + 500, 782, 54, 4, "red")
    text_center(draw, lx0 + 554, 782, "＝", F(28, True, False), DARK)
    draw_die(draw, lx0 + 608, 782, 54, 4, "blue")
    rr(draw, [lx0 + 650, 754, lx1 - 38, 810], 8, fill=BLUE)
    text_center(draw, lx0 + 725, 771, "將領突圍逃離", F(16, True, False), (255, 252, 244))
    text_center(draw, lx0 + 725, 795, "無額外斬將分", F(15, True, False), (210, 232, 255))
    draw_wrapped(draw, lx0 + 442, 824, 358, "平手即算將領脫險（僅算木塊分）。注意：毛澤東與蔣中正所在縱隊只要全滅，無論戰死或逃離敵方皆直接獲勝！", F(15, False, False), INK, line_gap=4)

    # Right panel: 2,400-game Leader KIA Risk Ranking
    rx0, ry0, rx1, ry1 = 890, 126, 1570, 914
    rr(draw, [rx0, ry0, rx1, ry1], 14, fill=CARD, outline=BORDER, width=3)
    rr(draw, [rx0, ry0, rx1, ry0 + 48], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (rx0 + 20, ry0 + 11), "兩千四百局名將陣亡高危榜（累計 641 位戰死）", F(20, True, True), BRASS_LIGHT)

    kia_top = [
        ("潘佐", "藍·川軍", 83, BLUE, "劇本二守皎平渡首當其衝"),
        ("王家烈", "藍·黔軍", 80, BLUE, "戰術−1且常孤守遵義婁山關"),
        ("彭德懷", "紅·三軍團", 75, RED, "紅軍最常衝鋒打硬仗之主將"),
        ("林彪", "紅·一軍團", 51, RED, "核心主力遭藍軍鎖定斬將補刀"),
        ("蔣中正", "藍·統帥", 43, BLUE, "另66次逃離，合計覆滅109次！"),
        ("羅炳輝", "紅·九軍團", 39, RED, "單隊唱空城計，孤露即險"),
        ("徐策", "紅·游擊", 36, BLACK_G, "4塊薄皮游擊隊切忌硬扛重兵"),
        ("孫渡", "藍·滇軍", 36, BLUE, "追擊金沙江常單兵前出被反殺"),
        ("郭勛祺", "藍·川軍", 34, BLUE, "土城青槓坡與川南肉搏高危"),
        ("毛澤東", "紅·統帥", 32, RED, "另47次逃離，二代成功降半！"),
    ]
    ky = ry0 + 62
    for name, role, cnt, col, tip in kia_top:
        p_file = f"{name}.webp"
        pim = load_portrait(p_file, 52)
        img.paste(pim, (rx0 + 20, ky), pim)
        draw.rectangle([rx0 + 20, ky, rx0 + 72, ky + 52], outline=col, width=2)
        T(draw, (rx0 + 84, ky + 2), f"{name}（{role}）", F(17, True, False), col)
        T(draw, (rx0 + 84, ky + 27), tip, F(14, False, False), MUTED)
        bx = rx0 + 382
        bw = int(210 * (cnt / 90.0))
        rr(draw, [bx, ky + 14, bx + 210, ky + 38], 6, fill=(238, 230, 214))
        rr(draw, [bx, ky + 14, bx + bw, ky + 38], 6, fill=col)
        T(draw, (bx + 218, ky + 15), f"{cnt} 次", F(16, True, False), INK)
        ky += 64

    rr(draw, [rx0 + 20, ry1 - 80, rx1 - 20, ry1 - 14], 10, fill=GOLD_SOFT, outline=BRASS, width=2)
    draw_wrapped(
        draw, rx0 + 32, ry1 - 71, rx1 - rx0 - 64,
        "白箱重要實戰技巧：藍軍在一代學出高達 ＋0.82 的「專挑殘兵名將補刀」權重！當你手上有帶將領的縱隊只剩 1～2 塊殘血時，千萬別硬拼，立刻隱匿蓋霧或後撤合併！",
        F(15, True, False), DARK, line_gap=5
    )
    save_png(img, "g05_commander_decapitation.png")


# ==============================================================================
# 圖例六：非輪流【主動權】免骰連打與奪權／爭權黃金決策矩陣
# ==============================================================================
def build_g06():
    W, H = 1600, 920
    img, draw = new_canvas(
        W, H,
        "圖例六：非輪流【主動權】節奏控制與奪權／爭權黃金決策樹",
        "本作非一人一步輪流制！兩千四百局累計一萬一千四百四十八次奪權、三萬零八百二十三次爭權心法"
    )

    # Top card: The Golden Keep-Initiative Combo (Red +0.64!)
    rr(draw, [30, 126, 1570, 314], 14, fill=CARD, outline=GREEN, width=3)
    rr(draw, [30, 126, 1570, 174], 14, fill=GREEN, outline=BRASS, width=2)
    T(draw, (50, 137), "白箱紅腦最愛黃金節奏：利用「保留主動權（＋0.64）」打出免骰三連擊，再把收尾交給對手！", F(20, True, True), (255, 252, 244))

    combo = [
        ("第一拍（保權免骰）", "發動【1. 隱匿佈霧】\n或【9. 主動翻牌】", "將暴露主力蓋回厚霧、\n或收回遠處閒置空白存回儲備。\n主動權牢牢握在手裡！"),
        ("第二拍（保權免骰）", "發動【將領特技】\n或【空地伏哨偵察兵】", "開曾希聖／薛岳遠程掛情報、\n或開毛澤東／彭德懷加值、\n或派偵察兵卡死敵必經渡口！"),
        ("第三拍（高勝率收官）", "【4. 偵查】大成功續打\n或【行軍】／【圍殲】", "掃雷擲出 11 以上揪出真身\n仍續保主動權！最後再行軍衝點\n或優勢圍殲，把壓力甩給對手！"),
    ]
    cx = 52
    cw = 474
    for i, (t1, t2, t3) in enumerate(combo):
        rr(draw, [cx, 188, cx + cw, 298], 10, fill=GREEN_SOFT if i < 2 else GOLD_SOFT, outline=GREEN if i < 2 else BRASS, width=2)
        T(draw, (cx + 16, 196), t1, F(15, True, False), GREEN if i < 2 else AMBER)
        T(draw, (cx + 16, 222), t2, F(17, True, True), DARK)
        draw_wrapped(draw, cx + 228, 198, cw - 242, t3, F(15, False, False), INK, line_gap=5)
        if i < 2:
            draw.polygon([(cx + cw + 6, 233), (cx + cw + 24, 243), (cx + cw + 6, 253)], fill=GREEN)
        cx += cw + 34

    # Bottom Left: When to SEIZE Initiative (SI: 2d6 + fail + evasive >= 9)
    lx0, ly0, lx1, ly1 = 30, 336, 848, 892
    rr(draw, [lx0, ly0, lx1, ly1], 14, fill=CARD, outline=RED, width=3)
    rr(draw, [lx0, ly0, lx1, ly0 + 50], 14, fill=RED, outline=BRASS, width=2)
    T(draw, (lx0 + 20, ly0 + 12), "觸發【奪權】時（兩骰＋失敗計數＋迴避 ≥ 9）：必搶五訊號！", F(20, True, True), (255, 250, 242))

    si_rules = [
        ("1. 高失敗計數（失敗計數 ≥ 2）", "紅 ＋0.56 ／ 藍 ＋0.69", "累計加值已讓兩骰成功率衝上七成以上，不搶白不搶！"),
        ("2. 預判對手下拍即將達標或拆機場", "紅 ＋0.52 ／ 藍 ＋0.51", "對手腳踩目標格旁，現在不搶權下一拍直接被宣告勝局！"),
        ("3. 己方同色瀕臨全色清場或破霧敗北", "紅 ＋0.50", "只剩最後一支暗牌時立刻搶權蓋霧，別讓對手再掃一次！"),
        ("4. 敵方主力或統帥暴露可立即反殺", "紅 ＋0.31 ／ 藍 ＋0.49", "對手剛亮牌攻城或整編，搶到主動權立刻圍殲或呼叫空襲！"),
        ("5. 己方毛澤東／蔣中正暴露遇險", "紅 ＋0.33 ／ 藍 ＋0.34", "寧可花掉迴避標記也要搶回主動權護駕蓋霧！"),
    ]
    sy = ly0 + 66
    for title, wt, body in si_rules:
        rr(draw, [lx0 + 18, sy, lx1 - 18, sy + 82], 9, fill=RED_SOFT, outline=(218, 152, 146), width=2)
        T(draw, (lx0 + 32, sy + 8), title, F(17, True, False), DARK)
        rr(draw, [lx1 - 246, sy + 8, lx1 - 30, sy + 34], 6, fill=RED)
        text_center(draw, lx1 - 138, sy + 21, wt, F(14, True, False), (255, 250, 240))
        T(draw, (lx0 + 32, sy + 44), body, F(15, False, False), INK)
        sy += 94

    # Bottom Right: When to PASS & take Evasive + VforI tips
    rx0, ry0, rx1, ry1 = 872, 336, 1570, 892
    rr(draw, [rx0, ry0, rx1, ry1], 14, fill=CARD, outline=BLUE, width=3)
    rr(draw, [rx0, ry0, rx1, ry0 + 50], 14, fill=BLUE, outline=BRASS, width=2)
    T(draw, (rx0 + 20, ry0 + 12), "什麼時候改領【迴避機動】？以及【爭權】精算術", F(20, True, True), (255, 250, 242))

    # Pass & take evasive box
    rr(draw, [rx0 + 20, ry0 + 68, rx1 - 20, ry0 + 266], 10, fill=BLUE_SOFT, outline=BLUE, width=2)
    T(draw, (rx0 + 34, ry0 + 80), "改領【迴避機動標記】的三大黃金時機：", F(18, True, True), BLUE)
    draw_wrapped(
        draw, rx0 + 34, ry0 + 114, rx1 - rx0 - 68,
        "• 失敗計數仍為 0 且對手並無即刻斬首或達標威脅（硬擲兩骰 ≥ 9 僅 27.8% 勝算，失敗還浪費機會）。\n"
        "• 積分劇本領先時求穩（藍二代 ＋0.21）：存下迴避標記，留到真正關鍵一拍或野戰保命！\n"
        "• 秘技「山霧翻倍」（紅 ＋0.17 ／ 藍 ＋0.30）：把迴避標記交給停在【山霧格】的縱隊，日後耗用搶權直接由 ＋1 翻倍為 ＋2！",
        F(15, False, False), INK, line_gap=6
    )

    # VforI box
    rr(draw, [rx0 + 20, ry0 + 284, rx1 - 20, ry0 + 444], 10, fill=GOLD_SOFT, outline=BRASS, width=2)
    T(draw, (rx0 + 34, ry0 + 296), "【爭權】（雙方各擲一骰，平手原方保權）白箱實戰口訣：", F(18, True, True), DARK)
    draw_wrapped(
        draw, rx0 + 34, ry0 + 330, rx1 - rx0 - 68,
        "• 全場 2,400 局共發生 30,823 次爭權（多半來自掃雷翻中空白、9～10 截獲情報、野戰與分合整編）。\n"
        "• 一般爭權時白箱偏好「不耗迴避純擲對決（紅 ＋0.13／藍 ＋0.19）」，把珍貴的迴避留給「奪權衝線」或「山霧 ＋2」再一口氣打出！",
        F(15, False, False), INK, line_gap=6
    )

    # Four endings mini strip
    rr(draw, [rx0 + 20, ry0 + 462, rx1 - 20, ry1 - 18], 10, fill=DARK, outline=BRASS, width=2)
    T(draw, (rx0 + 36, ry0 + 474), "四種收尾一秒記：", F(16, True, True), BRASS_LIGHT)
    T(draw, (rx0 + 186, ry0 + 475), "保權（佈霧/特技/翻牌） ｜ 交權（行軍移動）", F(15, False, False), (242, 234, 218))
    T(draw, (rx0 + 186, ry0 + 502), "奪權（掃雷失手/空襲/工程） ｜ 爭權（翻空/野戰/分合）", F(15, False, False), (242, 234, 218))

    save_png(img, "g06_initiative_tempo_matrix.png")


# ==============================================================================
# 圖例七：三區山地野戰微操作與「零分機場」破局心法
# ==============================================================================
def build_g07():
    W, H = 1600, 960
    img, draw = new_canvas(
        W, H,
        "圖例七：三區山地野戰微操鐵律（4,376 場實戰）與零分機場破局術",
        "每三塊木塊編成一梯隊；紅軍靠貼近穿插打殲滅、藍軍拉開遠區吃火力＋1、五城機場絕非無用擺設"
    )

    # Top: 3-Zone Mountain Battle Tactical Comparison
    rr(draw, [30, 126, 1570, 526], 14, fill=CARD, outline=BRASS, width=3)
    rr(draw, [30, 126, 1570, 174], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (50, 137), "三區山地野戰板：白箱在四千三百七十六場硬仗裡打出的紅藍專屬操盤法", F(20, True, True), BRASS_LIGHT)

    # Visual 3-zone track in the middle top
    zones = [
        ("遠區（遠距火網）", BLUE_SOFT, BLUE, "藍中央軍王牌區！\n遠距與極遠開火常態 ＋1\n白箱藍腦權重高達 ＋0.54"),
        ("近區（山腰拉鋸）", GOLD_SOFT, AMBER, "雙方主力中距互射\n紅軍名將可發動手榴彈穿插\n慢速先動、快速後動搶位"),
        ("貼近區（白刃肉搏）", RED_SOFT, RED, "紅軍正規軍決殺區！\n擲三骰取高二 ＋ 近戰穿插\n無視碉堡與山地掩護！"),
    ]
    zx = 54
    zw = 482
    for zt, zbg, zcol, zdesc in zones:
        rr(draw, [zx, 190, zx + zw, 326], 12, fill=zbg, outline=zcol, width=3)
        rr(draw, [zx, 190, zx + zw, 232], 12, fill=zcol)
        text_center(draw, zx + zw // 2, 211, zt, F(19, True, True), (255, 252, 244))
        draw_wrapped(draw, zx + 20, 244, zw - 40, zdesc, F(16, True, False), INK, line_gap=6)
        zx += zw + 23

    # Red vs Blue battle rules below zones
    rr(draw, [54, 342, 784, 508], 10, fill=RED_SOFT, outline=RED, width=2)
    T(draw, (70, 352), "紅軍野戰微操（一代＆二代白箱結論）", F(18, True, True), RED)
    draw_wrapped(
        draw, 70, 384, 696,
        "• 優勢壓近、決戰不輕退（繼續交戰 ＋0.52）：紅軍木塊單顆火力雖不輸，但要靠貼近與近戰穿插手榴彈（二代 ＋0.24）撕開藍軍碉堡！\n"
        "• 劣勢開山地掩護減傷（＋0.31），若有董振堂在場可直接免費擋掉 2 顆木塊！\n"
        "• 切忌讓 1～2 塊殘兵黑游擊去跟中央軍重兵硬拼（高陣亡風險），善用耗迴避安全脫離。",
        F(15, False, False), INK, line_gap=5
    )

    rr(draw, [816, 342, 1546, 508], 10, fill=BLUE_SOFT, outline=BLUE, width=2)
    T(draw, (832, 352), "藍軍野戰微操（一代＆二代白箱結論）", F(18, True, True), BLUE)
    draw_wrapped(
        draw, 832, 384, 696,
        "• 核心鐵律：中央軍藍塊果斷「向後撤退拉遠一區」（藍遠區權重 ＋0.54、拉遠 ＋0.28），用遠距 ＋1 穩賺火力優勢！\n"
        "• 大忌諱：千萬別原地呆站挨打（原地穩守 −0.30），讓紅軍貼臉就吃大虧！\n"
        "• 周渾元「烏龜殼」與何鍵「湘西鐵壁」首輪自動減敵火力 −2，是守城神技。",
        F(15, False, False), INK, line_gap=5
    )

    # Bottom: 5 Historical Airbases & "Zero-Score Garrison" Paradox
    rr(draw, [30, 548, 1570, 934], 14, fill=CARD, outline=BRASS, width=3)
    rr(draw, [30, 548, 1570, 596], 14, fill=DARK, outline=BRASS, width=2)
    T(draw, (50, 559), "解開新手最大迷思：機場守軍「零戰損分」，為何紅軍仍狂攻 742 次、攻克 531 次？", F(20, True, True), BRASS_LIGHT)

    # Left bottom: 5 airbase bar chart
    airbases = [
        ("1610 貴陽機場（大城 3 塊守軍）", 234, RED, "第 06 關攻城勝 ＋ 第 12 關雙城勝命脈"),
        ("0515 昆明機場（大城 3 塊守軍）", 124, (192, 66, 42), "第 11 關直取春城兼威脅蔣中正行營"),
        ("1304 瀘州機場（小城 2 塊守軍）", 120, AMBER, "第 03 與 09 關最易攻克之軟柿子！"),
        ("1104 宜賓機場（小城 2 塊守軍）", 41, BLUE, "川南雙機場之一，癱瘓即刻宣告紅勝"),
        ("1602 重慶機場（大城 3 塊守軍）", 12, MUTED, "深處長江北岸大後方，較少直接強攻"),
    ]
    ay = 614
    for name, cnt, col, note in airbases:
        T(draw, (52, ay + 4), name, F(17, True, False), INK)
        T(draw, (52, ay + 28), note, F(14, False, False), MUTED)
        bx = 396
        bw = max(14, int(360 * (cnt / 245.0)))
        rr(draw, [bx, ay + 12, bx + 360, ay + 38], 6, fill=(238, 230, 214))
        rr(draw, [bx, ay + 12, bx + bw, ay + 38], 6, fill=col)
        T(draw, (bx + 372, ay + 13), f"攻克 {cnt} 次", F(16, True, False), col)
        ay += 60

    # Right bottom: Strategic takeaway card
    rr(draw, [898, 614, 1546, 914], 12, fill=GOLD_SOFT, outline=BRASS, width=2)
    T(draw, (918, 628), "白箱悟出的「零分機場」三大戰略真相", F(19, True, True), DARK)
    draw_wrapped(
        draw, 918, 666, 608,
        "1. 切斷三格空軍天眼：只要紅軍擊潰守軍並留駐 1 支明牌真身，該機場立刻停飛（藍軍喪失表二空偵與空襲轟炸！撤離即復飛，記得派輕裝小隊留守）。\n"
        "2. 大小城選軟柿子打：瀘州、宜賓僅 2 塊守軍（無將領、首輪城防 −1），紅軍 4 塊正規隊或 3 塊以上黑游擊即可強拆，直接拿下第 03 與第 09 關勝局！\n"
        "3. 藍軍護機場口訣：機場守軍不能動、死守不退，千萬別把機場當鐵板放著不管——一旦紅軍主力逼近瀘州或貴陽，務必把主力縱隊調入城內與守軍形成雙重防線！",
        F(16, False, False), INK, line_gap=7
    )
    save_png(img, "g07_mountain_battle_and_airbases.png")


# ==============================================================================
# 圖例八：新手循序通關路線圖——十二場戰役白箱數據總覽
# ==============================================================================
def build_g08():
    W, H = 1600, 980
    img, draw = new_canvas(
        W, H,
        "圖例八：新手循序通關路線圖——十二場戰役白箱數據與破局口訣",
        "由小到大分為四大階段：先練單線破霧、再打純粹血戰、進階雙統帥斬首，最後決戰三百七十五格全圖"
    )

    stages = [
        ("第一階·入門破冰（1～3 關：認識暗棋與破霧）", GREEN, GREEN_SOFT, [
            ("01 烏江一", "藍先", "抵達對破霧", "均22動", "紅九唱空城直奔鎮雄／梵淨山；藍靠保安團緊咬掃雷", "42場野戰·反讀心0.8%"),
            ("02 金沙一", "紅先", "抵達對積分", "均27動", "陳賡特技自動奪皎平渡船；藍抓紅軍動向半路截殺", "173場野戰·藍讀穿44.9%"),
            ("03 赤水一", "藍先", "雙破霧／機場", "均30動", "三黑對三白純暗戰；紅讀穿藍軍或突襲瀘宜小機場", "119場野戰·紅讀穿60.6%"),
        ]),
        ("第二階·硬仗攻防（4～5 關：純血戰與重兵搶點）", AMBER, GOLD_SOFT, [
            ("04 遵義一", "紅先", "純戰鬥 7 分", "均88動", "純粹硬仗無花哨要點！專抓殘血名將拚一骰兩用＋2分", "469場野戰·87名將陣亡"),
            ("05 遵義二", "藍先", "重兵集結", "均33動", "改藍先手後成超級絞肉機！雙邊重兵硬搶打鼓新場", "406場野戰·79名將陣亡"),
        ]),
        ("第三階·統帥迷霧（6～10 關：毛蔣斬首與全圖大轉進）", BLUE, BLUE_SOFT, [
            ("06 烏江二", "藍先", "雙統帥攻城", "均16動", "雙統帥初登場！紅直逼貴陽斬蔣，藍緊護行營破紅霧", "246場野戰·斬蔣25斬毛8"),
            ("07 赤水二", "紅先", "扎西整編", "均15動", "先鋒輕裝開路護毛澤東，搶完扎西整編卸輜重立即翻盤", "289場野戰·59名將陣亡"),
            ("08 金沙二", "紅先", "穿霧對破霧", "均24動", "烏蒙山霧護毛澤東奔巧家會理；藍重兵卡昭通鎮雄攔截", "218場野戰·藍前三78.2%"),
            ("09 赤水三", "紅先", "癱機場／封江", "均40動", "川南最烈血戰！紅軍搶奪船癱瘓瀘宜雙機場或奔內江", "652場野戰·83名將陣亡"),
            ("10 烏江三", "紅先", "會師湘西", "均50動", "東征大血戰！紅主力破何鍵湘西鐵壁，藍反卡湄潭鎖路", "592場野戰·83名將陣亡"),
        ]),
        ("第四階·終極決戰（11～12 關：雙統帥五路大合圍）", RED, RED_SOFT, [
            ("11 金沙三", "藍先", "雙統帥逼宮", "均60動", "昆明城防與金沙江雙線大拉扯，雙統帥互斬高潮不斷", "599場野戰·斬蔣41斬毛15"),
            ("12 遵義三", "紅先", "全圖終極戰", "均61動", "五路終局全面開花（雙城、破霧、積分、斬毛蔣），巔峰決戰", "571場野戰·94名將陣亡"),
        ]),
    ]

    cy = 124
    for st_title, st_col, st_bg, rows in stages:
        box_h = 44 + len(rows) * 46 + 10
        rr(draw, [30, cy, 1570, cy + box_h], 12, fill=CARD, outline=st_col, width=3)
        rr(draw, [30, cy, 1570, cy + 40], 12, fill=st_col)
        T(draw, (48, cy + 9), st_title, F(19, True, True), (255, 252, 244))

        ry = cy + 48
        for code, init_s, vtype, avgm, tip, stat_tag in rows:
            rr(draw, [44, ry, 1556, ry + 40], 7, fill=st_bg)
            T(draw, (58, ry + 9), code, F(17, True, False), DARK)
            ic = RED if "紅" in init_s else BLUE
            rr(draw, [164, ry + 7, 224, ry + 33], 6, fill=ic)
            text_center(draw, 194, ry + 20, init_s, F(14, True, False), (255, 252, 244))
            rr(draw, [238, ry + 7, 396, ry + 33], 6, fill=CARD, outline=BORDER, width=1)
            text_center(draw, 317, ry + 20, vtype, F(15, True, False), INK)
            T(draw, (412, ry + 10), avgm, F(16, True, False), MUTED)
            T(draw, (492, ry + 10), tip, F(16, False, False), INK)
            rr(draw, [1292, ry + 6, 1546, ry + 34], 6, fill=CARD, outline=st_col, width=1)
            text_center(draw, 1419, ry + 20, stat_tag, F(14, True, False), st_col)
            ry += 46
        cy += box_h + 14

    save_png(img, "g08_twelve_scenarios_roadmap.png")


def build_g09():
    w, h = 1600, 980
    img, draw = new_canvas(
        w,
        h,
        "圖例九：四千八百局跨四代演化、二階反反陽謀與「以真亂假」心理戰",
        "九百六十局跨四代凍結總錦標賽實證 · 紅藍雙腦「以正合、以奇勝」終極兵法全景",
    )

    # 1. Top 4-generation evolution ribbon
    gens = [
        ("一代 · 直覺白箱", "56 維主戰略", "零人工偏見起步", "表三破霧 ＋0.62", (105, 86, 68), CARD_ALT),
        ("二代 · 一階讀心", "64 維換邊預判", "帶前世大腦猜敵", "護毛 ＋0.46 · 斬蔣 72 次", BLUE, BLUE_SOFT),
        ("三代 · 反反陽謀", "70 維二階遞迴", "錦標賽雙邊稱王", "藍明牌鐵壁 ＋0.84 · 不追假點", RED, RED_SOFT),
        ("四代 · 以真亂假", "76 維心理欺敵", "逆向空城與反陰險", "內戰 53:47 零和局 · 22 動", GREEN, GREEN_SOFT),
    ]
    gx = 24
    gw = 364
    for idx, (gt, gdim, g1, g2, col, soft) in enumerate(gens):
        rr(draw, [gx, 124, gx + gw, 232], 12, fill=soft, outline=col, width=3)
        rr(draw, [gx + 10, 134, gx + gw - 10, 168], 7, fill=col)
        text_center(draw, gx + gw // 2, 151, f"{gt}（{gdim}）", F(18, True), (255, 250, 240))
        text_center(draw, gx + gw // 2, 188, g1, F(17, True), INK)
        text_center(draw, gx + gw // 2, 214, g2, F(15, False), MUTED)
        if idx < 3:
            text_center(draw, gx + gw + 16, 178, "→", F(28, True), BRASS)
        gx += gw + 32

    # 2. Left Panel: 960-game 4x4 Championship Matrix
    lx0, ly0, lx1, ly1 = 24, 248, 774, 796
    rr(draw, [lx0, ly0, lx1, ly1], 14, fill=CARD, outline=BRASS, width=2)
    rr(draw, [lx0 + 12, ly0 + 12, lx1 - 12, ly0 + 52], 8, fill=DARK)
    text_center(draw, (lx0 + lx1) // 2, ly0 + 32, "九百六十局跨四代凍結總錦標賽（紅勝率 ： 藍勝率）", F(20, True), BRASS_LIGHT)

    cols = ["藍 · 一代直覺", "藍 · 二代讀心", "藍 · 三代陽謀", "藍 · 四代心理"]
    rows = ["紅 · 一代直覺", "紅 · 二代讀心", "紅 · 三代陽謀", "紅 · 四代心理"]
    matrix = [
        [(68.3, 31.7, ""), (61.7, 38.3, ""), (40.0, 60.0, "藍反殺"), (43.3, 56.7, "零和局")],
        [(61.7, 36.7, ""), (60.0, 36.7, ""), (43.3, 53.3, "藍壓制"), (45.0, 55.0, "破二代")],
        [(80.0, 5.0, "紅碾壓"), (78.3, 11.7, "紅碾壓"), (56.7, 30.0, "三代強"), (66.7, 30.0, "陽謀勝")],
        [(56.7, 40.0, ""), (70.0, 30.0, "破二代"), (23.3, 76.7, "陽謀剋"), (53.3, 46.7, "最平衡")],
    ]

    tx0 = lx0 + 20
    ty0 = ly0 + 64
    lbl_w = 148
    cell_w = 140
    cell_h = 72
    hdr_h = 38

    # Header corner
    rr(draw, [tx0, ty0, tx0 + lbl_w - 4, ty0 + hdr_h], 6, fill=(72, 54, 38))
    text_center(draw, tx0 + (lbl_w - 4) // 2, ty0 + hdr_h // 2, "紅方 ＼ 藍方", F(16, True), (252, 238, 210))
    for ci, cname in enumerate(cols):
        cx0 = tx0 + lbl_w + ci * cell_w
        rr(draw, [cx0, ty0, cx0 + cell_w - 4, ty0 + hdr_h], 6, fill=BLUE)
        text_center(draw, cx0 + (cell_w - 4) // 2, ty0 + hdr_h // 2, cname, F(16, True), (245, 250, 255))

    for ri, rname in enumerate(rows):
        ry0 = ty0 + hdr_h + 6 + ri * (cell_h + 5)
        rr(draw, [tx0, ry0, tx0 + lbl_w - 4, ry0 + cell_h], 6, fill=RED)
        text_center(draw, tx0 + (lbl_w - 4) // 2, ry0 + cell_h // 2, rname, F(16, True), (255, 245, 240))
        for ci in range(4):
            rv, bv, tag = matrix[ri][ci]
            cx0 = tx0 + lbl_w + ci * cell_w
            if ri == 3 and ci == 3:
                fill_c = GOLD_SOFT
                bd_c = AMBER
            elif bv > rv:
                fill_c = (212, 230, 252) if bv >= 60 else BLUE_SOFT
                bd_c = BLUE
            elif rv >= 70:
                fill_c = (250, 214, 210)
                bd_c = RED
            else:
                fill_c = RED_SOFT
                bd_c = (210, 145, 138)
            rr(draw, [cx0, ry0, cx0 + cell_w - 4, ry0 + cell_h], 6, fill=fill_c, outline=bd_c, width=2)
            text_center(draw, cx0 + (cell_w - 4) // 2, ry0 + 24, f"{rv:.1f}% : {bv:.1f}%", F(17, True), INK)
            if tag:
                tag_c = BLUE if bv > rv else (AMBER if ri == 3 and ci == 3 else RED)
                text_center(draw, cx0 + (cell_w - 4) // 2, ry0 + 52, f"★ {tag}", F(14, True), tag_c)
            else:
                text_center(draw, cx0 + (cell_w - 4) // 2, ry0 + 52, "六十局實測", F(13, False), MUTED)

    # Bottom summary strip inside left panel
    rr(draw, [lx0 + 18, ly1 - 114, lx1 - 18, ly1 - 14], 10, fill=CARD_ALT, outline=BORDER, width=2)
    draw_wrapped(
        draw,
        lx0 + 32,
        ly1 - 103,
        lx1 - lx0 - 64,
        "• 三代雙邊稱王：三代紅對二代藍高達 78.3%、三代藍對二代紅 53.3% 且反殺四代紅 76.7%！\n"
        "• 四代內戰史上最銳利平衡：紅 53.3% 對 藍 46.7%（零和局、均動僅 22.3 動），且四代藍對二代紅勝率 55.0% 創全世代新高！",
        F(15, True),
        INK,
        line_gap=7,
    )

    # 3. Right Panel: Psychological Deception ("以真亂假") Verdict
    rx0, ry0, rx1, ry1 = 794, 248, 1576, 796
    rr(draw, [rx0, ry0, rx1, ry1], 14, fill=CARD, outline=BRASS, width=2)
    rr(draw, [rx0 + 12, ry0 + 12, rx1 - 12, ry0 + 52], 8, fill=DARK)
    text_center(draw, (rx0 + rx1) // 2, ry0 + 32, "「以真亂假」四大心理戰招式 · 千二局白箱裁判", F(20, True), BRASS_LIGHT)

    # Conditional win-rate boost highlight
    rr(draw, [rx0 + 18, ry0 + 64, rx1 - 18, ry0 + 126], 10, fill=GREEN_SOFT, outline=GREEN, width=2)
    text_center(
        draw,
        (rx0 + rx1) // 2,
        ry0 + 83,
        "實戰條件勝率鐵證：敢使出「以真亂假」之對局雙邊勝率齊漲！",
        F(17, True),
        GREEN,
    )
    text_center(
        draw,
        (rx0 + rx1) // 2,
        ry0 + 110,
        "紅軍 46.3% → 51.4%（淨賺 ＋5.1%）  ｜  藍軍 38.5% → 48.0%（暴衝 ＋9.5%）",
        F(17, True),
        INK,
    )

    verdicts = [
        (
            "封神正分",
            GREEN,
            GREEN_SOFT,
            "招式甲 · 逆向空城直插危區（紅 ＋0.31 ／ 藍 ＋0.07）",
            "真身孤影大膽闖入敵機場或危區，賭聰明對手誤判為「佯攻空白」不攔截——紅藍雙腦一致打出正分！",
        ),
        (
            "封神絕殺",
            GREEN,
            GREEN_SOFT,
            "招式乙 · 孤影貼目標搶權絕殺（紅奪權 ＋0.78 ／ 藍 ＋0.21）",
            "假裝空白的孤影真身一旦溜到目標一格內且敵人正被假厚霧牽制，立刻全力搶權亮牌，榮登紅方奪權最高分！",
        ),
        (
            "看兵種用",
            AMBER,
            GOLD_SOFT,
            "招式丙 · 重兵孤影釣掃雷反咬（藍 ＋0.02 ／ 紅 −0.24）",
            "藍中央軍每塊三千人血厚耐打，可用孤影單格 ＋3 誘紅掃雷反吃；紅軍每塊千人反易遭空襲與藍主力反殺！",
        ),
        (
            "過度翻車",
            RED,
            RED_SOFT,
            "禁忌警鐘 · 頻繁拆真身演戲（紅 −0.56 ／ 清場暴增至 503 次）",
            "單格孤影修正高達 ＋3，過度為了陰險而捨棄厚霧或硬切節奏，遇表一實兵硬掃（藍 ＋0.72）立刻爆雷清場！",
        ),
    ]

    vy = ry0 + 140
    for badge, bcol, bsoft, vtitle, vdesc in verdicts:
        vh = 94
        rr(draw, [rx0 + 18, vy, rx1 - 18, vy + vh], 10, fill=bsoft, outline=bcol, width=2)
        rr(draw, [rx0 + 28, vy + 12, rx0 + 126, vy + 44], 7, fill=bcol)
        text_center(draw, rx0 + 77, vy + 28, badge, F(16, True), (255, 252, 245))
        T(draw, (rx0 + 140, vy + 16), vtitle, F(17, True), INK)
        draw_wrapped(draw, rx0 + 28, vy + 51, rx1 - rx0 - 56, vdesc, F(15, False), MUTED, line_gap=5)
        vy += vh + 11

    # 4. Bottom Sun Tzu Synthesis Banner
    by0, by1 = 812, 956
    rr(draw, [24, by0, w - 24, by1], 14, fill=DARK, outline=BRASS, width=3)
    text_center(
        draw,
        w // 2,
        by0 + 26,
        "四千八百局終極兵法共識：凡戰者「以正合，以奇勝」——博弈論基本功 ＋ 心理學逆向奇謀",
        F(21, True, True),
        BRASS_LIGHT,
    )
    rr(draw, [42, by0 + 50, w // 2 - 12, by1 - 14], 9, fill=(62, 46, 32), outline=BRASS, width=1)
    draw_wrapped(
        draw,
        56,
        by0 + 59,
        w // 2 - 80,
        "【以正合 · 三代博弈陽謀】讀穿敵欲搶線時直衝己目標（紅＋0.76／藍＋0.71），不追假點（紅−0.96）；藍軍明牌重兵卡點（＋0.84）配表一／表三雙破霧反獵毛澤東！",
        F(15, False),
        (250, 242, 224),
        line_gap=6,
    )
    rr(draw, [w // 2 + 12, by0 + 50, w - 42, by1 - 14], 9, fill=(62, 46, 32), outline=BRASS, width=1)
    draw_wrapped(
        draw,
        w // 2 + 26,
        by0 + 59,
        w // 2 - 80,
        "【以奇勝 · 四代以真亂假】平時守穩正兵基本功，關鍵賽點才甩出「逆向空城直插危區」穿透過度防備假餌的對手，孤影一貼目標立刻搶權絕殺（＋0.78），奇正相生方無敵！",
        F(15, False),
        (250, 242, 224),
        line_gap=6,
    )

    save_png(img, "g09_four_gen_psych_warfare.png")


def main():
    build_g01()
    build_g02()
    build_g03()
    build_g04()
    build_g05()
    build_g06()
    build_g07()
    build_g08()
    build_g09()

    # Strict zero-English-abbreviation check across ALL drawn texts!
    joined = " ".join(_all_drawn_texts)
    forbidden = re.findall(
        r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|ToM|vs|KPI|Top1|Top3)\b",
        joined,
        flags=re.IGNORECASE,
    )
    if forbidden:
        raise RuntimeError(f"FORBIDDEN ENGLISH ABBREVIATION IN GUIDE FIGURES: {sorted(set(forbidden))}")
    print("ALL 9 BEGINNER GUIDE FIGURES GENERATED WITH ZERO MISSING GLYPHS & ZERO ENGLISH ABBREVIATIONS!")


if __name__ == "__main__":
    main()
