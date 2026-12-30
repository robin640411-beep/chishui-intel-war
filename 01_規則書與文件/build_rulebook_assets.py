#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式規則書與圖解手冊 — 八張高解析專屬圖解素材生成器（v2 零缺字精校版）
直接取用遊戲真實地形版圖（4966×3508）、20 款實體插畫標記與 22 位將領頭像，
內建逐字型缺字檢查（assert 零缺字方框），純繁體中文、零英文縮寫、護眼高對比大字！
"""
import os
import math
from PIL import Image, ImageDraw, ImageFont

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
ASSETS = os.path.join(WEB, "assets")
MARKERS_DIR = os.path.join(ASSETS, "markers")
PORTRAITS_DIR = os.path.join(ASSETS, "portraits")
OUT_DIR = os.path.join(ASSETS, "rulebook")
os.makedirs(OUT_DIR, exist_ok=True)

FONT_SERIF = "/System/Library/Fonts/Supplemental/Songti.ttc"
FONT_SANS = "/System/Library/Fonts/STHeiti Medium.ttc"
FONT_SANS_LIGHT = "/System/Library/Fonts/STHeiti Light.ttc"

_font_cache = {}
_miss_cache = {}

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
    verify_no_missing_glyphs(font, txt)
    draw.text(xy, txt, font=font, fill=fill)

def text_center(draw, cx, cy, txt, font, fill):
    verify_no_missing_glyphs(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    draw.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), txt, font=font, fill=fill)

# Palette
BG = (249, 244, 234)
CARD = (255, 252, 246)
INK = (35, 26, 18)
MUTED = (95, 80, 64)
BRASS = (182, 134, 46)
BRASS_LIGHT = (244, 210, 139)
BORDER = (212, 194, 162)
RED = (162, 36, 30)
RED_BG = (252, 236, 234)
BLUE = (30, 74, 130)
BLUE_BG = (233, 242, 252)
BLACK_G = (42, 42, 46)
GREEN = (32, 118, 66)
GREEN_BG = (232, 247, 237)
GOLD_BG = (253, 245, 224)

# Load map once & record exact raster scale vs SVG 9933x7016 viewBox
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

def rounded_rect(draw, xy, radius, fill=None, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)

def draw_header(img, title, subtitle):
    draw = ImageDraw.Draw(img)
    W, H = img.size
    rounded_rect(draw, [8, 8, W - 8, H - 8], 18, fill=BG, outline=BRASS, width=4)
    rounded_rect(draw, [24, 22, W - 24, 108], 12, fill=(44, 31, 20), outline=BRASS, width=3)
    T(draw, (48, 32), title, F(33, True, True), (250, 226, 168))
    T(draw, (48, 74), subtitle, F(19, False, False), (224, 210, 185))
    return draw

def draw_die(draw, cx, cy, size, val, color="red"):
    r = size // 2
    fill = (178, 36, 30) if color == "red" else (30, 78, 146)
    edge = (248, 226, 180)
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], max(6, size // 5), fill=fill, outline=edge, width=3)
    pip_r = max(3, size // 11)
    off = size * 0.27
    pips = {
        1: [(0, 0)],
        2: [(-off, -off), (off, off)],
        3: [(-off, -off), (0, 0), (off, off)],
        4: [(-off, -off), (off, -off), (-off, off), (off, off)],
        5: [(-off, -off), (off, -off), (0, 0), (-off, off), (off, off)],
        6: [(-off, -off), (off, -off), (-off, 0), (off, 0), (-off, off), (off, off)],
    }[val]
    for dx, dy in pips:
        draw.ellipse([cx + dx - pip_r, cy + dy - pip_r, cx + dx + pip_r, cy + dy + pip_r], fill=(255, 250, 240))

def draw_q_counter(img, cx, cy, size, color_key, peek_text=None, portrait_file=None, glow=None, intel=False):
    draw = ImageDraw.Draw(img)
    styles = {
        "red":   ((174, 42, 34), (242, 198, 130), (255, 246, 232), "★"),
        "black": ((44, 44, 48),  (210, 182, 128), (248, 242, 228), "◆"),
        "blue":  ((32, 74, 130), (218, 196, 142), (246, 250, 255), "●"),
        "white": ((242, 234, 218), (118, 98, 72), (38, 28, 18),    "▲"),
    }
    fill, edge, ink, emb = styles[color_key]
    r = size // 2
    rounded_rect(draw, [cx - r + 5, cy - r + 6, cx + r + 5, cy + r + 6], 14, fill=(40, 30, 20, 90))
    stroke_col = glow if glow else edge
    stroke_w = 6 if glow else 4
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 14, fill=fill, outline=stroke_col, width=stroke_w)
    rounded_rect(draw, [cx - r + 7, cy - r + 7, cx + r - 7, cy + r - 7], 9, fill=None, outline=edge, width=2)
    T(draw, (cx - r + 13, cy - r + 10), emb, F(max(14, size // 6)), ink)
    q_y = cy - 8 if peek_text else cy - 2
    text_center(draw, cx, q_y, "？", F(int(size * (0.50 if peek_text else 0.58)), True, True), ink)
    if portrait_file:
        pr = load_portrait(portrait_file, max(28, int(size * 0.34)))
        mask = Image.new("L", pr.size, 0)
        ImageDraw.Draw(mask).ellipse([0, 0, pr.size[0], pr.size[1]], fill=255)
        px = cx + r - pr.size[0] - 8
        py = cy - r + 8
        draw.ellipse([px - 2, py - 2, px + pr.size[0] + 2, py + pr.size[1] + 2], fill=(244, 210, 139))
        img.paste(pr, (px, py), mask)
    if peek_text:
        bar_h = max(22, size // 4)
        bar_fill = (224, 170, 56) if peek_text.startswith("真") else (38, 32, 26)
        bar_ink = (28, 18, 8) if peek_text.startswith("真") else (238, 228, 210)
        rounded_rect(draw, [cx - r + 7, cy + r - bar_h - 6, cx + r - 7, cy + r - 6], 6, fill=bar_fill)
        text_center(draw, cx, cy + r - bar_h // 2 - 6, peek_text, F(max(13, int(size * 0.145)), True), bar_ink)
    if intel:
        rounded_rect(draw, [cx + r - 48, cy - r - 10, cx + r + 8, cy - r + 18], 7, fill=(255, 193, 72), outline=(44, 26, 8), width=2)
        text_center(draw, cx + r - 20, cy - r + 4, "情報", F(15, True), (32, 18, 4))

def draw_revealed_counter(img, cx, cy, size, color_key, portrait_file, name, cubes_txt, glow=None):
    draw = ImageDraw.Draw(img)
    fills = {"red": (152, 32, 26), "black": (36, 36, 40), "blue": (28, 66, 118), "white": (236, 226, 206)}
    inks = {"red": (255, 246, 232), "black": (250, 242, 225), "blue": (245, 250, 255), "white": (32, 24, 16)}
    fill = fills[color_key]
    ink = inks[color_key]
    r = size // 2
    rounded_rect(draw, [cx - r + 5, cy - r + 6, cx + r + 5, cy + r + 6], 16, fill=(40, 30, 20, 95))
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 16, fill=fill, outline=glow or BRASS_LIGHT, width=6 if glow else 4)
    p_sz = int(size * 0.50)
    pr = load_portrait(portrait_file, p_sz)
    px = cx - p_sz // 2
    py = cy - r + 6
    img.paste(pr, (px, py), pr)
    draw.rectangle([px, py, px + p_sz, py + p_sz], outline=BRASS_LIGHT, width=2)
    text_center(draw, cx, cy + r - max(22, int(size * 0.27)), name, F(max(12, int(size * 0.14)), True), ink)
    text_center(draw, cx, cy + r - max(9, int(size * 0.11)), cubes_txt, F(max(11, int(size * 0.12)), False), BRASS_LIGHT if color_key != "white" else (120, 74, 24))

def draw_arrow(draw, x1, y1, x2, y2, fill=BRASS, width=7, head=18):
    draw.line([(x1, y1), (x2, y2)], fill=fill, width=width)
    ang = math.atan2(y2 - y1, x2 - x1)
    p1 = (x2 - head * math.cos(ang - 0.45), y2 - head * math.sin(ang - 0.45))
    p2 = (x2 - head * math.cos(ang + 0.45), y2 - head * math.sin(ang + 0.45))
    draw.polygon([(x2, y2), p1, p2], fill=fill)

def draw_cube(draw, cx, cy, sz, fill, outline=(255, 255, 255)):
    r = sz // 2
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 4, fill=fill, outline=outline, width=2)

# ==============================================================================
# 圖例一：四色雙面問號算子與問號額度解剖
# ==============================================================================
def make_fig01():
    W, H = 1800, 940
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例一｜四色雙面問號算子構造與問號配額一覽",
        "所有未暴露部隊皆以同色無編號「？」面朝上置於地圖，異色不可互相假冒；翻開背面才揭曉真身或空白疑兵"
    )

    cols = [
        ("red",   "★ 紅色｜紅軍正規縱隊", "上限 5 支 · 每塊 1,000 人", "林彪.webp",   "紅一軍團", "8 塊 · 移 4", "11+塊：1 枚｜6~10塊：2 枚\n5 塊以下：3 枚（含真身）"),
        ("black", "◆ 黑色｜紅方游擊隊",   "上限 2 支 · 每塊 300 人",   "徐策.webp",   "川南游擊", "4 塊 · 移 6", "上限 4 塊 · 山地一律 1 點\n固定 4 個問號（1 真＋3 空）"),
        ("blue",  "● 藍色｜中央軍正規縱隊","上限 3 支 · 每塊 3,000 人", "吳奇偉.webp", "中央一縱", "10塊 · 移 2", "11+塊：1 枚｜6~10塊：2 枚\n5 塊以下：3 枚（含真身）"),
        ("white", "▲ 白色｜地方軍閥＆保安團","上限 6 支 · 保安團限 1 支", "王家烈.webp", "黔軍主力", "6 塊 · 移 3", "軍閥依塊數（1／2／3 枚）\n保安團（≤4塊）固定 4 枚"),
    ]

    card_w = 414
    gap = 24
    start_x = 36
    for i, (ck, title, sub, port, uname, ustat, quota_txt) in enumerate(cols):
        x0 = start_x + i * (card_w + gap)
        y0 = 132
        x1 = x0 + card_w
        y1 = 760
        rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BORDER, width=3)
        bar_c = {"red": RED, "black": BLACK_G, "blue": BLUE, "white": (122, 102, 74)}[ck]
        rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 78], 10, fill=bar_c)
        text_center(draw, (x0 + x1) // 2, y0 + 34, title, F(23, True), (255, 250, 240))
        text_center(draw, (x0 + x1) // 2, y0 + 62, sub, F(16, False), (238, 224, 198))

        text_center(draw, (x0 + x1) // 2, y0 + 104, "【正面：戰場迷霧問號面】", F(18, True), MUTED)
        draw_q_counter(img, (x0 + x1) // 2, y0 + 188, 128, ck)

        text_center(draw, (x0 + x1) // 2, y0 + 274, "▼ 翻面揭曉底牌（唯 1 真身，其餘空白） ▼", F(15, True), BRASS)

        cx_l = x0 + card_w // 4 + 8
        cx_r = x0 + 3 * card_w // 4 - 8
        draw_revealed_counter(img, cx_l, y0 + 372, 134, ck, port, uname, ustat)
        text_center(draw, cx_l, y0 + 458, "真實縱隊面", F(17, True), RED if ck in ("red", "black") else BLUE)

        r = 67
        rounded_rect(draw, [cx_r - r + 4, y0 + 372 - r + 5, cx_r + r + 4, y0 + 372 + r + 5], 14, fill=(40, 30, 20, 75))
        rounded_rect(draw, [cx_r - r, y0 + 372 - r, cx_r + r, y0 + 372 + r], 14, fill=(244, 238, 226), outline=(170, 152, 122), width=3)
        rounded_rect(draw, [cx_r - r + 10, y0 + 372 - r + 10, cx_r + r - 10, y0 + 372 + r - 10], 8, fill=None, outline=(196, 180, 154), width=2)
        text_center(draw, cx_r, y0 + 358, "空 白", F(26, True, True), (138, 120, 96))
        text_center(draw, cx_r, y0 + 392, "疑兵誘餌", F(17, False), (148, 130, 108))
        text_center(draw, cx_r, y0 + 458, "空白疑兵面", F(17, True), MUTED)

        rounded_rect(draw, [x0 + 14, y0 + 486, x1 - 14, y1 - 14], 10, fill=GOLD_BG, outline=BRASS, width=2)
        lines = quota_txt.split("\n")
        text_center(draw, (x0 + x1) // 2, y0 + 520, lines[0], F(18, True), INK)
        text_center(draw, (x0 + x1) // 2, y0 + 556, lines[1], F(18, True), RED if ck in ("red", "black") else BLUE)

    rounded_rect(draw, [36, 784, W - 36, 906], 12, fill=(44, 31, 20), outline=BRASS, width=3)
    text_center(draw, W // 2, 822, "核心鐵律：單方場上存活縱隊編制上限 8 支｜同色問號外觀完全一致（僅己方於角落暗見透視標記，對手全盲）", F(22, True), (252, 226, 168))
    text_center(draw, W // 2, 868, "黑游擊隊不可假裝紅軍正規、白保安團不可假裝藍中央軍｜問號總額度皆含 1 枚真身（例如額度 3 枚 ＝ 1 真身 ＋ 2 空白）", F(19, False), (232, 218, 195))

    out = os.path.join(OUT_DIR, "fig01_four_color_counters.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例二：375 格寫實地形、公路、大江、赤水河渡口與機場守軍實景圖解
# ==============================================================================
def make_fig02():
    W, H = 1800, 1080
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例六｜地形高程、公路、六大江渡口、赤水河與史實機場實景圖解",
        "取自真實戰場版圖（土城—太平渡—婁山關—遵義—烏江渡—貴陽一線），呈現移動力消耗與關鍵地形標示"
    )

    box_x, box_y = 32, 132
    box_w, box_h = 1040, 916
    target_ratio = box_w / box_h
    src_h = 2760
    src_w = int(src_h * target_ratio)  # ~3134 SVG units
    cx_src, cy_src = 6020, 3410
    sx0, sy0 = cx_src - src_w // 2, cy_src - src_h // 2
    crop = crop_map_svg_box(sx0, sy0, sx0 + src_w, sy0 + src_h, box_w, box_h)
    img.paste(crop, (box_x, box_y))
    rounded_rect(draw, [box_x, box_y, box_x + box_w, box_y + box_h], 10, fill=None, outline=BRASS, width=4)

    def m2p(mx, my):
        return (int(box_x + (mx - sx0) * (box_w / src_w)), int(box_y + (my - sy0) * (box_h / src_h)))

    # Overlay broken_bridge.png on Wujiang crossing (6397.5, 3642.2)
    wx, wy = m2p(6397.5, 3642.2)
    bb = load_marker("broken_bridge.png", 64)
    img.paste(bb, (wx - 32, wy - 32), bb)

    # Overlay 3 blue cubes on Guiyang airbase (1610 -> 6041, 4438)
    gx, gy = m2p(6041, 4438)
    for ox in (-28, 0, 28):
        draw_cube(draw, gx + ox, gy + 48, 22, (36, 108, 206), (255, 255, 255))
    rounded_rect(draw, [gx - 68, gy + 64, gx + 68, gy + 90], 6, fill=(24, 52, 96), outline=BRASS_LIGHT, width=2)
    text_center(draw, gx, gy + 77, "預設守軍 3 塊", F(15, True), (255, 248, 232))

    # Overlay sample red `?` stack on 1507 Maotai & red scout on 1607 Lubanchang
    mx_mt, my_mt = m2p(5683, 2991)
    draw_q_counter(img, mx_mt - 22, my_mt - 14, 58, "red")
    draw_q_counter(img, mx_mt + 20, my_mt + 10, 58, "red")
    sc_x, sc_y = m2p(6041, 3198)
    sc_red = load_marker("scout_red.png", 46)
    img.paste(sc_red, (sc_x + 26, sc_y + 18), sc_red)

    # Callout pins directly on real map landmarks!
    pins = [
        ("①", m2p(5527, 2669), (-58, -44), RED),           # 太平渡（赤水河橋渡）
        ("②", m2p(6399, 2991), (62, -46),  (156, 98, 20)), # 婁山關（關隘＋公路）
        ("③", m2p(5683, 2991), (-68, 40),  RED),           # 茅台（同格雙紅問號）
        ("④", m2p(6397, 3642), (76, 12),   (186, 36, 28)), # 烏江渡（斷橋斷渡標記）
        ("⑤", m2p(6041, 4438), (-82, -28), BLUE),          # 貴陽（史實機場＋藍守軍3塊）
        ("⑥", m2p(5325, 2785), (-76, -30), GREEN),         # 古藺（公路地形示範）
    ]
    for sym, (px, py), (dx, dy), col in pins:
        ox, oy = px + dx, py + dy
        draw.line([(ox, oy), (px, py)], fill=(38, 26, 16), width=6)
        draw.line([(ox, oy), (px, py)], fill=(255, 245, 210), width=3)
        draw.ellipse([ox - 23, oy - 23, ox + 23, oy + 23], fill=col, outline=(255, 246, 224), width=3)
        text_center(draw, ox, oy, sym, F(24, True), (255, 252, 244))

    rx0, rx1 = 1096, 1768
    items = [
        ("① 赤水河橋渡與無橋涉水", RED,
         ["● 經橋樑、渡口、浮橋跨河：固定耗 1 點移動力。",
          "● 赤水河無橋河段涉水：不阻擋，改擲 1 顆六面骰決定本組移動上限！"]),
        ("② 公路與險要關隘（婁山關）", (156, 98, 20),
         ["● 高度變化或山峰（4～7 級）：無路 2 點、沿公路減半 1 點（游擊／保安團 1 點）。",
          "● 險要關隘開打山地野戰：守方首輪享額外掩護 －1！"]),
        ("③ 同格算子與偵察兵標記", RED,
         ["● 多枚同色問號疊同格可壓低敵方偵查修正（最多封頂 －3）。",
          "● 敵方問號踩進我方偵察兵格（如魯班場）即自動掛上「情報（＋2）」！"]),
        ("④ 六大江禁越與「斷橋斷渡」", (186, 36, 28),
         ["● 長江、金沙江、烏江、岷江、沱江、嘉陵江無橋嚴禁跨越。",
          "● 橋渡遭破壞擺放「斷橋斷渡」後全面禁行（全圖上限 4 處），須工兵搶通！"]),
        ("⑤ 五大國軍機場與預設藍守軍", BLUE,
         ["● 重慶、貴陽、昆明預設 3 塊藍木塊；瀘州、宜賓預設 2 塊藍木塊。",
          "● 機場 3 格內支援空偵／空襲；紅軍亮牌打贏守軍且真身留駐始癱瘓停飛！"]),
        ("⑥ 平地公路與山霧格", GREEN,
         ["● 同高程平地（0～3 級）：無路耗 1 點，沿公路減半僅 0.5 點。",
          "● 山霧格：普通偵查 －1 且禁空偵空襲，但表三游擊與保安團無視山霧！"]),
    ]
    cy = 132
    card_h = 142
    cgap = 12
    for title, col, lines in items:
        rounded_rect(draw, [rx0, cy, rx1, cy + card_h], 12, fill=CARD, outline=col, width=3)
        rounded_rect(draw, [rx0 + 10, cy + 8, rx1 - 10, cy + 44], 8, fill=col)
        T(draw, (rx0 + 22, cy + 14), title, F(21, True), (255, 252, 245))
        y_line = cy + 56
        for line in lines:
            T(draw, (rx0 + 18, y_line), line, F(15, False), INK)
            y_line += 38
        cy += card_h + cgap

    out = os.path.join(OUT_DIR, "fig02_terrain_and_rivers.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例三：全新三步驟行軍移動（正反分流·同格堆疊同走·抽兵拆堆）
# ==============================================================================
def make_fig03():
    W, H = 1800, 940
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例九｜全新三步驟【2. 行軍移動】：正反嚴格分流 · 同格堆疊同走 · 抽兵拆堆",
        "順序：① 宣告本次移動的編隊 → ② 勾選欲啟動的單位 → ③ 同格啟動必整疊同走、異格分別移動，走完移交主動權"
    )

    pw = 556
    gap = 28
    pxs = [38, 38 + pw + gap, 38 + 2 * (pw + gap)]
    py0, py1 = 134, 822

    # Panel 1
    x0, x1 = pxs[0], pxs[0] + pw
    rounded_rect(draw, [x0, py0, x1, py1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 12, py0 + 12, x1 - 12, py0 + 66], 10, fill=RED)
    text_center(draw, (x0 + x1) // 2, py0 + 39, "一、正反嚴格分流：真身不與問號混動", F(22, True), (255, 250, 240))

    rounded_rect(draw, [x0 + 20, py0 + 84, x1 - 20, py0 + 332], 12, fill=RED_BG, outline=(214, 154, 148), width=2)
    text_center(draw, (x0 + x1) // 2, py0 + 108, "宣告「已翻開明牌真身」→ 僅單獨動本隊", F(19, True), RED)
    draw_revealed_counter(img, x0 + 145, py0 + 215, 118, "red", "林彪.webp", "紅一軍團", "8塊 · 移4", glow=(244, 210, 139))
    draw_q_counter(img, x0 + 410, py0 + 215, 112, "red", "空白疑兵")
    cx_m, cy_m = (x0 + x1) // 2, py0 + 215
    draw.ellipse([cx_m - 30, cy_m - 30, cx_m + 30, cy_m + 30], fill=RED, outline=(255, 248, 236), width=3)
    draw.line([(cx_m - 14, cy_m - 14), (cx_m + 14, cy_m + 14)], fill=(255, 255, 255), width=6)
    draw.line([(cx_m + 14, cy_m - 14), (cx_m - 14, cy_m + 14)], fill=(255, 255, 255), width=6)
    text_center(draw, (x0 + x1) // 2, py0 + 304, "× 禁止把問號一起拉來移動（也不帶其他明牌隊）", F(17, True), RED)

    rounded_rect(draw, [x0 + 20, py0 + 352, x1 - 20, py1 - 20], 12, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, (x0 + x1) // 2, py0 + 378, "宣告「未暴露問號編隊」→ 自由勾選同色問號", F(19, True), INK)
    draw_q_counter(img, x0 + 125, py0 + 476, 102, "red", "真·紅九", "羅炳輝.webp", glow=(64, 180, 106))
    draw_q_counter(img, x0 + 265, py0 + 476, 102, "red", "空白疑兵", glow=(64, 180, 106))
    draw_q_counter(img, x0 + 405, py0 + 476, 102, "red", "空白疑兵")
    text_center(draw, x0 + 125, py0 + 548, "■ 啟動", F(17, True), GREEN)
    text_center(draw, x0 + 265, py0 + 548, "■ 啟動", F(17, True), GREEN)
    text_center(draw, x0 + 405, py0 + 548, "□ 留原地", F(17, True), MUTED)
    text_center(draw, (x0 + x1) // 2, py0 + 594, "★ 同色問號不限數量，全部統一獲得所宣告編隊移動力", F(17, True), GREEN)
    text_center(draw, (x0 + x1) // 2, py0 + 626, "（若輕裝分隊已被掀牌，剩餘問號立刻失去其高速宣告資格！）", F(15, False), MUTED)

    # Panel 2
    x0, x1 = pxs[1], pxs[1] + pw
    rounded_rect(draw, [x0, py0, x1, py1], 14, fill=CARD, outline=BRASS, width=3)
    rounded_rect(draw, [x0 + 12, py0 + 12, x1 - 12, py0 + 66], 10, fill=(142, 96, 24))
    text_center(draw, (x0 + x1) // 2, py0 + 39, "二、同格同時啟動 → 強制綁成堆疊同走", F(22, True), (255, 250, 240))

    rounded_rect(draw, [x0 + 24, py0 + 92, x1 - 24, py0 + 430], 14, fill=(242, 234, 216), outline=(188, 168, 134), width=2)
    text_center(draw, x0 + 145, py0 + 120, "出發格：1507 茅台", F(19, True), INK)
    rounded_rect(draw, [x0 + 50, py0 + 144, x0 + 248, py0 + 362], 14, fill=(255, 248, 224), outline=(228, 166, 36), width=5)
    draw_q_counter(img, x0 + 118, py0 + 218, 96, "red", "真·紅一", "林彪.webp", glow=(232, 174, 42))
    draw_q_counter(img, x0 + 184, py0 + 286, 96, "red", "空白疑兵", glow=(232, 174, 42))
    text_center(draw, x0 + 149, py0 + 346, "【同時勾選＝1 組堆疊】", F(15, True), (156, 96, 12))

    draw_arrow(draw, x0 + 258, py0 + 252, x0 + 344, py0 + 252, fill=(44, 146, 78), width=10, head=22)
    text_center(draw, x0 + 300, py0 + 220, "同一路線", F(17, True), GREEN)

    text_center(draw, x0 + 438, py0 + 120, "抵達格：1607 魯班場", F(19, True), INK)
    rounded_rect(draw, [x0 + 354, py0 + 144, x1 - 36, py0 + 362], 14, fill=GREEN_BG, outline=GREEN, width=4)
    draw_q_counter(img, x0 + 412, py0 + 218, 96, "red", "真·紅一", "林彪.webp")
    draw_q_counter(img, x0 + 468, py0 + 286, 96, "red", "空白疑兵")
    text_center(draw, x0 + 440, py0 + 346, "★ 整疊抵達同一格", F(16, True), GREEN)

    rounded_rect(draw, [x0 + 24, py0 + 452, x1 - 24, py1 - 20], 12, fill=RED_BG, outline=RED, width=2)
    text_center(draw, (x0 + x1) // 2, py0 + 486, "× 禁止在同一次移動中把同格堆疊劈成兩路！", F(19, True), RED)
    text_center(draw, (x0 + x1) // 2, py0 + 534, "凡於同一格同時被勾選啟動的問號算子，必須共走同一條路徑、", F(17, False), INK)
    text_center(draw, (x0 + x1) // 2, py0 + 566, "共用同一筆移動力（跨無橋赤水河共擲 1 顆單骰），一起停在同格！", F(17, False), INK)
    text_center(draw, (x0 + x1) // 2, py0 + 612, "戰術意義：整疊同行可一路保持厚霧護盾防空軍點名！", F(18, True), (134, 72, 14))

    # Panel 3
    x0, x1 = pxs[2], pxs[2] + pw
    rounded_rect(draw, [x0, py0, x1, py1], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [x0 + 12, py0 + 12, x1 - 12, py0 + 66], 10, fill=GREEN)
    text_center(draw, (x0 + x1) // 2, py0 + 39, "三、抽兵拆堆與異格分別移動", F(22, True), (255, 250, 240))

    rounded_rect(draw, [x0 + 24, py0 + 88, x1 - 24, py0 + 368], 12, fill=(242, 234, 216), outline=(188, 168, 134), width=2)
    text_center(draw, (x0 + x1) // 2, py0 + 114, "【本輪拆堆】同格不必全選：只勾 1 枚出擊、2 枚留原地", F(17, True), INK)
    draw_q_counter(img, x0 + 96, py0 + 224, 92, "red", "真·紅一", "林彪.webp")
    draw_q_counter(img, x0 + 188, py0 + 224, 92, "red", "空白疑兵")
    text_center(draw, x0 + 142, py0 + 306, "□ 未勾選：留守原格", F(16, True), MUTED)
    draw_arrow(draw, x0 + 250, py0 + 224, x0 + 372, py0 + 224, fill=RED, width=8, head=20)
    text_center(draw, x0 + 310, py0 + 194, "只啟動 1 枚", F(16, True), RED)
    draw_q_counter(img, x0 + 448, py0 + 224, 92, "red", "空白疑兵", glow=(232, 174, 42))
    text_center(draw, x0 + 448, py0 + 306, "■ 單飛誘敵釣魚", F(16, True), GREEN)

    rounded_rect(draw, [x0 + 24, py0 + 390, x1 - 24, py1 - 20], 12, fill=GREEN_BG, outline=GREEN, width=2)
    text_center(draw, (x0 + x1) // 2, py0 + 422, "【下輪異格】分處不同格的已啟動問號 → 各自獨立移動！", F(17, True), GREEN)
    draw_q_counter(img, x0 + 110, py0 + 528, 86, "red", "真·紅一", "林彪.webp", glow=(64, 180, 106))
    draw_arrow(draw, x0 + 162, py0 + 528, x0 + 244, py0 + 480, fill=GREEN, width=7, head=16)
    text_center(draw, x0 + 218, py0 + 462, "往北突圍", F(16, True), GREEN)

    draw_q_counter(img, x0 + 356, py0 + 528, 86, "red", "空白疑兵", glow=(64, 180, 106))
    draw_arrow(draw, x0 + 408, py0 + 528, x0 + 494, py0 + 586, fill=BLUE, width=7, head=16)
    text_center(draw, x0 + 466, py0 + 610, "往南拉網", F(16, True), BLUE)
    text_center(draw, (x0 + x1) // 2, py0 + 640, "各自享有完整宣告移動力，全數走完立即移交主動權！", F(17, True), INK)

    rounded_rect(draw, [38, 842, W - 38, 912], 12, fill=(44, 31, 20), outline=BRASS, width=3)
    text_center(draw, W // 2, 877, "行軍不翻牌鐵律：走進敵方問號格絕不自動翻牌！須另行發動偵查掃雷查明虛實；移動完畢無條件移交主動權且失敗計數歸零。", F(20, True), (252, 226, 168))

    out = os.path.join(OUT_DIR, "fig03_three_step_movement.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例四：單格問號偵查修正曲線與三表掃雷實戰算例
# ==============================================================================
def make_fig04():
    W, H = 1800, 980
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十一｜單格問號偵查修正階梯與實戰算例（統一目標：兩顆六面骰修正後 ≥ 9）",
        "取消複雜接觸表！目標格內敵問號越少越容易識破、越多越難查穿（封頂 －3）；同格己方算子越多加值越高！"
    )

    rounded_rect(draw, [36, 130, W - 36, 422], 14, fill=CARD, outline=BRASS, width=3)
    T(draw, (60, 146), "一、目標格內敵方未翻開問號數量修正表（一眼看懂為何要集體抱團疊厚霧！）", F(24, True), INK)

    ladder = [
        ("1 枚孤影", "+3", (186, 38, 30), "極易露餡（兩骰 6+ 即翻）"),
        ("2 枚並肩", "+2", (196, 86, 26), "偏薄護盾（兩骰 7+ 即翻）"),
        ("3 枚掩護", "+1", (184, 128, 24), "尚可防禦（兩骰 8+ 即翻）"),
        ("4 枚平衡", "0",  (118, 108, 92), "標準門檻（兩骰 9+ 即翻）"),
        ("5 枚厚霧", "－1", (48, 118, 92),  "穩健掩體（兩骰 10+ 即翻）"),
        ("6 枚深霧", "－2", (32, 92, 132),  "極難查穿（兩骰 11+ 即翻）"),
        ("7 枚以上", "－3", (28, 56, 112),  "封頂上限（僅雙六必中！）"),
    ]
    bw = 224
    bgap = 16
    bx0 = 64
    for i, (lbl, mod, col, hint) in enumerate(ladder):
        x0 = bx0 + i * (bw + bgap)
        y0 = 196
        rounded_rect(draw, [x0, y0, x0 + bw, y0 + 204], 12, fill=(252, 248, 240), outline=col, width=3)
        rounded_rect(draw, [x0 + 8, y0 + 8, x0 + bw - 8, y0 + 50], 8, fill=col)
        text_center(draw, x0 + bw // 2, y0 + 29, lbl, F(21, True), (255, 252, 245))
        text_center(draw, x0 + bw // 2, y0 + 110, mod, F(50, True, True), col)
        text_center(draw, x0 + bw // 2, y0 + 174, hint, F(15, True), MUTED)

    rounded_rect(draw, [36, 446, W - 36, 948], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [52, 460, W - 52, 514], 10, fill=BLUE)
    text_center(draw, W // 2, 487, "二、實戰計算範例：紅軍於【1607 魯班場（山霧格）】發動「表一：實兵／情報偵查」", F(24, True), (255, 252, 245))

    rounded_rect(draw, [64, 536, 636, 922], 14, fill=(238, 230, 212), outline=BRASS, width=3)
    text_center(draw, 350, 566, "目標格實況（1607 魯班場 · 山霧格）", F(21, True), INK)
    draw_q_counter(img, 158, 668, 92, "blue", intel=True)
    draw_q_counter(img, 260, 668, 92, "blue")
    draw_q_counter(img, 362, 668, 92, "blue")
    draw_q_counter(img, 176, 804, 92, "red", "真·紅三", "彭德懷.webp")
    draw_q_counter(img, 282, 804, 92, "red", "空白疑兵")
    sc = load_marker("scout_red.png", 80)
    im_int = load_marker("intel.png", 80)
    img.paste(sc, (472, 628), sc)
    text_center(draw, 512, 724, "同格紅偵察兵", F(16, True), RED)
    img.paste(im_int, (472, 756), im_int)
    text_center(draw, 512, 852, "目標已掛情報", F(16, True), (158, 96, 12))
    text_center(draw, 350, 896, "敵問號 3 枚｜己問號 2 枚｜紅偵察兵 1 枚｜情報標記｜山霧", F(15, True), MUTED)

    rounded_rect(draw, [662, 536, 1152, 922], 14, fill=GOLD_BG, outline=BRASS, width=3)
    text_center(draw, 907, 568, "修正逐項加總", F(23, True), INK)
    calc_rows = [
        ("目標格 3 枚敵問號（查上表）", "+1", INK),
        ("同格 2 枚己方算子協同（每枚 +1）", "+2", GREEN),
        ("目標已掛「情報」標記", "+2", (166, 98, 12)),
        ("同格有己方偵察兵協同", "+1", GREEN),
        ("山霧格地形（表三游擊／保安團無視）", "－1", RED),
    ]
    ry = 610
    for desc, val, col in calc_rows:
        T(draw, (686, ry), desc, F(18, False), INK)
        T(draw, (1084, ry), val, F(23, True), col)
        draw.line([(686, ry + 34), (1126, ry + 34)], fill=(224, 206, 174), width=2)
        ry += 48
    rounded_rect(draw, [686, 858, 1126, 906], 10, fill=(44, 31, 20))
    text_center(draw, 907, 882, "本回偵查總修正 ＝ ＋5", F(24, True), (252, 226, 168))

    rounded_rect(draw, [1178, 536, 1736, 922], 14, fill=(252, 246, 238), outline=RED, width=3)
    text_center(draw, 1457, 568, "擲紅藍兩顆六面骰（天然雙六必中！）", F(21, True), RED)
    draw_die(draw, 1322, 646, 72, 3, "red")
    text_center(draw, 1382, 646, "＋", F(30, True), INK)
    draw_die(draw, 1442, 646, 72, 3, "blue")
    text_center(draw, 1580, 646, "＋ 5 ＝ 11", F(34, True, True), RED)

    tiers = [
        ("11 以上｜精準識破", "翻出真身 → 暴露並保留主動權！\n翻出空白 → 撤除並改雙方爭權！", GREEN),
        ("9～10｜查明虛實",   "翻開查驗（真暴露／空撤除），雙方爭權", BLUE),
        ("7～8｜截獲線索",    "不翻牌，掛情報（＋2）並觸發對手奪權", (166, 102, 16)),
        ("6 以下｜撲空失利",  "不翻牌，失敗計數 ＋1 並觸發對手奪權", RED),
    ]
    ty = 708
    for t_hdr, t_desc, t_col in tiers:
        h_box = 62 if "\n" in t_desc else 44
        rounded_rect(draw, [1198, ty, 1716, ty + h_box], 8, fill=CARD, outline=t_col, width=2)
        T(draw, (1212, ty + 10), t_hdr, F(17, True), t_col)
        if "\n" in t_desc:
            l1, l2 = t_desc.split("\n")
            T(draw, (1392, ty + 6), l1, F(15, True), INK)
            T(draw, (1392, ty + 32), l2, F(15, True), RED)
        else:
            T(draw, (1392, ty + 12), t_desc, F(15, False), INK)
        ty += h_box + 8

    out = os.path.join(OUT_DIR, "fig04_recon_worked_example.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例五：同色全揭清場、分隊空白儲備與第九行動【主動翻牌】
# ==============================================================================
def make_fig05():
    W, H = 1800, 980
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例八｜同色全真身暴露清場、分隊空白儲備欄與【9. 主動翻牌】",
        "唯有「該顏色全部存活真身同時暴露」才清光該色空白（絕不波及異色）；蓋牌嚴格僅動用本隊儲備空白！"
    )

    rounded_rect(draw, [36, 132, 876, 512], 14, fill=CARD, outline=BORDER, width=3)
    rounded_rect(draw, [50, 146, 862, 198], 10, fill=(116, 86, 48))
    text_center(draw, 456, 172, "情況甲｜僅翻開 1 支紅真身（尚有紅九軍團隱蔽）→ 不清場！", F(22, True), (255, 250, 240))

    draw_revealed_counter(img, 148, 306, 114, "red", "林彪.webp", "紅一軍團", "剛被偵破")
    draw_q_counter(img, 306, 306, 102, "red", "空白疑兵")
    draw_q_counter(img, 434, 306, 102, "red", "空白疑兵")
    draw_q_counter(img, 562, 306, 102, "red", "真·紅九", "羅炳輝.webp")
    draw_q_counter(img, 738, 306, 102, "black", "真·游擊", "徐策.webp")
    text_center(draw, 370, 386, "★ 場上紅色空白全部保留原位，絕不自動收回！", F(18, True), GREEN)
    text_center(draw, 456, 434, "● 敵方首次偵破該縱隊真身獲得 ＋1 勝利分。", F(18, False), INK)
    text_center(draw, 456, 468, "● 紅一軍團此刻「本隊空白儲備」仍為 0，若立刻蓋牌只能孤身蓋 1 枚！", F(18, True), RED)

    rounded_rect(draw, [924, 132, W - 36, 512], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [938, 146, W - 50, 198], 10, fill=RED)
    text_center(draw, 1344, 172, "情況乙｜全部存活紅真身同時暴露 → 紅迷霧全清（黑游擊不動！）", F(22, True), (255, 250, 240))

    draw_revealed_counter(img, 1026, 306, 108, "red", "林彪.webp", "紅一軍團", "暴露中")
    draw_revealed_counter(img, 1158, 306, 108, "red", "羅炳輝.webp", "紅九軍團", "剛暴露！")
    for bx in (1302, 1418):
        draw_q_counter(img, bx, 306, 94, "red", "空白撤離")
        draw.line([(bx - 42, 264), (bx + 42, 348)], fill=RED, width=7)
        draw.line([(bx + 42, 264), (bx - 42, 348)], fill=RED, width=7)
    rounded_rect(draw, [1508, 224, 1744, 388], 12, fill=GREEN_BG, outline=GREEN, width=3)
    draw_q_counter(img, 1574, 302, 92, "black", "真·游擊", "徐策.webp")
    draw_q_counter(img, 1680, 302, 92, "black", "空白×3")
    text_center(draw, 1626, 368, "異色完全不受波及！", F(16, True), GREEN)

    text_center(draw, 1344, 426, "★ 全部紅空白一次撤離地圖並填回紅方各隊儲備（敵方首揭 ＋2 分，續揭 ＋1 分）！", F(18, True), RED)
    text_center(draw, 1344, 466, "（同色異軍：藍全揭不清白軍閥／白保安團；紅全揭不清黑游擊！）", F(17, False), MUTED)

    rounded_rect(draw, [36, 536, W - 36, 948], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [52, 550, W - 52, 602], 10, fill=BLUE)
    text_center(draw, W // 2, 576, "分隊空白儲備欄 ＆ 獨立行動【9. 主動翻牌（掀開己方算子 · 保留主動權）】", F(23, True), (255, 252, 245))

    rounded_rect(draw, [64, 622, 876, 924], 12, fill=GOLD_BG, outline=BRASS, width=2)
    T(draw, (88, 638), "◆ 各隊獨立「本隊空白儲備」（上限 ＝ 該隊問號額度 － 1）", F(21, True), INK)
    rounded_rect(draw, [88, 682, 460, 792], 10, fill=CARD, outline=RED, width=2)
    T(draw, (104, 692), "紅一軍團（8塊 · 儲備上限 1）", F(18, True), RED)
    rounded_rect(draw, [106, 728, 178, 778], 8, fill=RED_BG, outline=RED, width=2)
    text_center(draw, 142, 753, "空 1/1", F(17, True), RED)
    T(draw, (194, 738), "→ 蓋牌時僅投放這 1 枚", F(17, False), INK)

    rounded_rect(draw, [482, 682, 854, 792], 10, fill=CARD, outline=RED, width=2)
    T(draw, (498, 692), "紅九軍團（4塊 · 儲備上限 2）", F(18, True), RED)
    rounded_rect(draw, [500, 728, 562, 778], 8, fill=(240, 236, 228), outline=(170, 158, 142), width=2)
    rounded_rect(draw, [572, 728, 634, 778], 8, fill=(240, 236, 228), outline=(170, 158, 142), width=2)
    text_center(draw, 531, 753, "空位", F(15, False), MUTED)
    text_center(draw, 603, 753, "空位", F(15, False), MUTED)
    T(draw, (648, 738), "→ 儲備 0：只能孤身蓋牌", F(16, True), MUTED)

    T(draw, (88, 812), "● 空白遭敵掃雷撤除時，持有方可自由指定放回「任一支未滿額同色存活縱隊」儲備。", F(17, False), INK)
    T(draw, (88, 846), "● 執行【1. 隱匿佈霧】時嚴格只能把存在「本隊儲備」內的空白放回真身所在格，", F(17, True), RED)
    T(draw, (88, 878), "  絕不可從地圖上直接抽回或挪用友軍儲備（保留主動權）！", F(17, True), RED)

    rounded_rect(draw, [904, 622, W - 64, 924], 12, fill=BLUE_BG, outline=BLUE, width=2)
    T(draw, (928, 638), "★ 第九行動【9. 主動翻牌】：主動公開掀開地圖上任 1 枚己方問號", F(21, True), BLUE)
    draw_q_counter(img, 996, 776, 108, "red")
    draw_arrow(draw, 1062, 746, 1146, 712, fill=RED, width=7, head=16)
    draw_arrow(draw, 1062, 804, 1146, 836, fill=BLUE, width=7, head=16)

    rounded_rect(draw, [1156, 676, W - 82, 766], 10, fill=CARD, outline=RED, width=2)
    T(draw, (1174, 686), "分支一｜底牌為【真實縱隊】", F(19, True), RED)
    T(draw, (1174, 718), "即刻明牌留駐原格（可緊接圍殲、坐鎮機場或馳援），保留主動權！", F(16, False), INK)

    rounded_rect(draw, [1156, 782, W - 82, 876], 10, fill=CARD, outline=BLUE, width=2)
    T(draw, (1174, 792), "分支二｜底牌為【空白疑兵】", F(19, True), BLUE)
    T(draw, (1174, 822), "公開向對手展示確認為空白（防作弊）後撤離地圖，自由歸入", F(16, False), INK)
    T(draw, (1174, 846), "任一支未滿額同色存活編隊儲備，保留主動權！", F(16, False), INK)

    text_center(draw, 1320, 902, "★ 兩分支皆為獨立行動，完全不觸發移交、奪權或爭權檢定！", F(18, True), GREEN)

    out = os.path.join(OUT_DIR, "fig05_reserve_wipe_flip.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例六：非輪流主動權四種結尾機制對照圖
# ==============================================================================
def make_fig06():
    W, H = 1800, 920
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例四｜非輪流【主動權】四種結尾機制總覽（無固定回合 · 保權連打與搶權博弈）",
        "握有主動權者可連續執行行動，直到行動結尾觸發以下易手機制；務必分清「直接交權」「奪權」與「爭權」！"
    )

    cards = [
        (GREEN, GREEN_BG, "① 保留主動權（保權）", "基礎保權率：100%", "no_dice_keep",
         "判定方式：\n不擲骰，原主動方\n直接繼續下個行動！",
         "失敗計數與迴避：\n皆無變動。",
         "主要觸發行動：\n● 1. 隱匿佈霧\n● 9. 主動翻牌（真身／空白）\n● 偵查 11+ 翻出敵真身\n● 空地首派偵察兵\n● 增援成功、拆浮橋、多數特技"),
        (RED, RED_BG, "② 移交主動權（直接交權）", "基礎保權率：0%（必換邊）", "handover",
         "判定方式：\n不擲骰、無條件立即\n將主動權交給對手！",
         "失敗計數與迴避：\n失敗計數歸零，不領迴避\n（兼觸發濃霧放晴／二局重整）。",
         "主要觸發行動：\n● 2. 行軍移動結束\n● 奇襲奪船失敗（未達 6）\n● 工兵搶修斷橋失敗\n● 調用增援未果（未達 7）\n● 主動讓出主動權"),
        ((166, 108, 16), GOLD_BG, "③ 奪取主動權（奪權）", "基礎保權率：72.2%", "si",
         "非主動方單方面二選一：\n甲、放棄奪權 → 實拿 ＋1 迴避\n乙、兩骰＋計數＋迴避 ≥ 9 搶權！",
         "失敗計數與迴避：\n成功歸零（阻突圍＋2分）；\n失敗計數＋1；棄權不變。",
         "主要觸發行動：\n● 偵查 7～8 或 ≤6（先＋1計數）\n● 偵察兵踩敵掛情報、空襲\n● 8. 亮牌宣告（要點／突圍）\n● 奪船成功、扎西、破壞橋渡\n● 搶修成功、架橋築碉擴紅"),
        (BLUE, BLUE_BG, "④ 爭奪主動權（爭權）", "基礎保權率：58.3%", "vfori",
         "強制雙方對擲（禁改拿迴避）：\n紅藍各擲 1 骰（非主動方加計數\n與可耗迴避），平手原方保權！",
         "失敗計數與迴避：\n搶權易主歸零；原方保權則\n失敗計數＋1（無棄權選項）。",
         "主要觸發行動：\n● 3. 拆分縱隊、合併調撥\n● 偵查 9～10 翻牌（真假皆同）\n● 偵查 11+ 卻翻出空白疑兵！\n● 黑游擊隊隱密伏擊\n● 5. 山地野戰結束"),
    ]

    cw = 414
    gap = 24
    sx = 36
    y0, y1 = 132, 892
    im_init = load_marker("initiative.png", 66)
    im_ev = load_marker("evasive.png", 58)
    im_ta = load_marker("tally.png", 58)

    for i, (col, bgc, title, rate, mode, rule_t, tally_t, trig_t) in enumerate(cards):
        x0 = sx + i * (cw + gap)
        x1 = x0 + cw
        rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=col, width=3)
        rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 86], 10, fill=col)
        text_center(draw, (x0 + x1) // 2, y0 + 36, title, F(23, True), (255, 252, 245))
        text_center(draw, (x0 + x1) // 2, y0 + 68, rate, F(18, True), (255, 238, 196))

        rounded_rect(draw, [x0 + 16, y0 + 102, x1 - 16, y0 + 216], 10, fill=bgc, outline=col, width=2)
        cx = (x0 + x1) // 2
        cy = y0 + 159
        if mode == "no_dice_keep":
            img.paste(im_init, (cx - 88, cy - 33), im_init)
            draw_arrow(draw, cx - 10, cy, cx + 82, cy, fill=GREEN, width=8, head=18)
            text_center(draw, cx + 44, cy - 26, "免擲骰連打", F(18, True), GREEN)
        elif mode == "handover":
            img.paste(im_init, (cx - 106, cy - 33), im_init)
            draw_arrow(draw, cx - 28, cy, cx + 38, cy, fill=RED, width=8, head=18)
            img.paste(im_ta, (cx + 48, cy - 29), im_ta)
            text_center(draw, cx + 77, cy + 40, "計數歸零", F(15, True), RED)
        elif mode == "si":
            draw_die(draw, cx - 118, cy - 10, 52, 5, "red")
            draw_die(draw, cx - 58, cy - 10, 52, 4, "blue")
            text_center(draw, cx - 88, cy + 36, "兩骰≥9", F(15, True), (156, 92, 12))
            text_center(draw, cx, cy, "或", F(22, True), INK)
            img.paste(im_ev, (cx + 50, cy - 34), im_ev)
            text_center(draw, cx + 79, cy + 36, "棄權領＋1", F(15, True), (156, 92, 12))
        else:
            draw_die(draw, cx - 86, cy - 6, 56, 4, "red")
            text_center(draw, cx, cy - 6, "對決", F(22, True), BLUE)
            draw_die(draw, cx + 86, cy - 6, 56, 4, "blue")
            text_center(draw, cx, cy + 38, "平手由原主動方保權！", F(16, True), BLUE)

        ty = y0 + 234
        for blk_txt, b_fill in [(rule_t, INK), (tally_t, MUTED), (trig_t, INK)]:
            for idx_l, line in enumerate(blk_txt.split("\n")):
                fnt = F(18, True) if idx_l == 0 else F(16, False)
                T(draw, (x0 + 20, ty), line, fnt, col if idx_l == 0 else b_fill)
                ty += 28
            ty += 12
            if ty < y1 - 30:
                draw.line([(x0 + 20, ty - 6), (x1 - 20, ty - 6)], fill=(224, 210, 184), width=2)

    out = os.path.join(OUT_DIR, "fig06_initiative_four_endings.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例七：三區山地梯隊野戰板與四大進階規則圖解
# ==============================================================================
def make_fig07():
    W, H = 1800, 1040
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十三｜【5. 圍殲交戰】三區山地梯隊野戰板、四段射程擲骰法與四大進階規則",
        "限雙方皆為已翻開真身且同格始可開戰！每 1～3 塊編成 1 梯隊；四段射程決定擲骰方式，統一修正總和 ≥ 9 命中！"
    )

    zones = [
        ("遠區（區號 0 · 遠距對射）", (236, 242, 248), BLUE, "藍中央軍遠距重火器 ＋1 · 旗艦預設區\n（近／貼近有前衛時，敵禁直擊遠區旗艦！）"),
        ("近區（區號 1 · 中距拉鋸）", (252, 246, 232), (166, 102, 16), "主力交鋒前衛遮蔽線\n（名將率領紅軍正規可自此區穿插突擊）"),
        ("貼近區（區號 2 · 白刃衝鋒）", (252, 236, 234), RED, "貼近對決 3 骰取高 2 顆決死！\n（紅軍正規手榴彈近戰穿插突擊主場）"),
    ]
    zw = 548
    zgap = 32
    zx0 = 46
    zy0, zy1 = 134, 606

    for i, (ztitle, zbg, zcol, zdesc) in enumerate(zones):
        x0 = zx0 + i * (zw + zgap)
        x1 = x0 + zw
        rounded_rect(draw, [x0, zy0, x1, zy1], 14, fill=zbg, outline=zcol, width=4)
        rounded_rect(draw, [x0 + 10, zy0 + 10, x1 - 10, zy0 + 62], 10, fill=zcol)
        text_center(draw, (x0 + x1) // 2, zy0 + 36, ztitle, F(22, True), (255, 252, 245))
        lines = zdesc.split("\n")
        text_center(draw, (x0 + x1) // 2, zy0 + 88, lines[0], F(17, True), INK)
        text_center(draw, (x0 + x1) // 2, zy0 + 114, lines[1], F(15, False), MUTED)

    x0 = zx0
    rounded_rect(draw, [x0 + 24, zy0 + 144, x0 + 266, zy0 + 448], 12, fill=CARD, outline=BLUE, width=3)
    pr_wu = load_portrait("吳奇偉.webp", 74)
    img.paste(pr_wu, (x0 + 40, zy0 + 162), pr_wu)
    T(draw, (x0 + 124, zy0 + 166), "藍 · 旗艦梯隊", F(19, True), BLUE)
    T(draw, (x0 + 124, zy0 + 194), "將領坐鎮（＋戰術）", F(14, False), INK)
    for k in range(3):
        draw_cube(draw, x0 + 70 + k * 42, zy0 + 272, 30, BLUE)
    text_center(draw, x0 + 145, zy0 + 318, "3 塊藍木塊（火力＋3）", F(16, True), BLUE)
    text_center(draw, x0 + 145, zy0 + 348, "藍中央極遠／遠距 ＋1", F(14, True), (36, 78, 136))
    rounded_rect(draw, [x0 + 36, zy0 + 382, x0 + 254, zy0 + 422], 8, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, x0 + 145, zy0 + 402, "◆ 受近區前衛遮蔽保護", F(15, True), BLUE)

    rounded_rect(draw, [x0 + 286, zy0 + 144, x0 + 524, zy0 + 448], 12, fill=CARD, outline=RED, width=3)
    pr_zh = load_portrait("董振堂.webp", 70)
    img.paste(pr_zh, (x0 + 298, zy0 + 162), pr_zh)
    T(draw, (x0 + 376, zy0 + 166), "紅 · 第2輪馳援", F(17, True), RED)
    T(draw, (x0 + 376, zy0 + 194), "同格暴露友軍進場", F(14, False), INK)
    for k in range(2):
        draw_cube(draw, x0 + 356 + k * 42, zy0 + 272, 30, RED)
    text_center(draw, x0 + 405, zy0 + 318, "2 塊紅木塊（火力＋2）", F(16, True), RED)
    text_center(draw, x0 + 405, zy0 + 348, "每方限 1 支同格暴露友軍", F(14, False), MUTED)
    rounded_rect(draw, [x0 + 300, zy0 + 382, x0 + 510, zy0 + 422], 8, fill=RED_BG, outline=RED, width=2)
    text_center(draw, x0 + 405, zy0 + 402, "★ 第 2 輪投入遠區參戰", F(15, True), RED)

    x1z = zx0 + zw + zgap
    rounded_rect(draw, [x1z + 24, zy0 + 144, x1z + 266, zy0 + 448], 12, fill=CARD, outline=BLUE, width=3)
    T(draw, (x1z + 44, zy0 + 164), "● 藍 · 前衛梯隊", F(20, True), BLUE)
    T(draw, (x1z + 44, zy0 + 194), "吸收主力火力 · 遮蔽旗艦", F(15, False), MUTED)
    for k in range(3):
        draw_cube(draw, x1z + 70 + k * 42, zy0 + 260, 30, BLUE)
    im_cov = load_marker("cover.png", 58)
    img.paste(im_cov, (x1z + 116, zy0 + 300), im_cov)
    text_center(draw, x1z + 145, zy0 + 380, "山地掩護（敵射 －1）", F(15, True), BLUE)
    text_center(draw, x1z + 145, zy0 + 412, "（開掩護者下輪自射亦 －1）", F(13, False), MUTED)

    rounded_rect(draw, [x1z + 286, zy0 + 144, x1z + 524, zy0 + 448], 12, fill=CARD, outline=RED, width=3)
    pr_pd = load_portrait("彭德懷.webp", 70)
    img.paste(pr_pd, (x1z + 298, zy0 + 162), pr_pd)
    T(draw, (x1z + 376, zy0 + 166), "紅 · 旗艦突擊隊", F(17, True), RED)
    T(draw, (x1z + 376, zy0 + 194), "將領坐鎮（＋戰術）", F(14, False), INK)
    for k in range(3):
        draw_cube(draw, x1z + 332 + k * 42, zy0 + 272, 30, RED)
    text_center(draw, x1z + 405, zy0 + 318, "3 塊紅木塊（火力＋3）", F(16, True), RED)
    text_center(draw, x1z + 405, zy0 + 348, "紅軍名將可自近區穿插！", F(14, True), RED)
    rounded_rect(draw, [x1z + 300, zy0 + 382, x1z + 510, zy0 + 422], 8, fill=RED_BG, outline=RED, width=2)
    text_center(draw, x1z + 405, zy0 + 402, "★ 可發動近戰穿插突擊", F(15, True), RED)

    x2z = zx0 + 2 * (zw + zgap)
    rounded_rect(draw, [x2z + 18, zy0 + 140, x2z + zw - 18, zy0 + 454], 12, fill=CARD, outline=RED, width=3)
    text_center(draw, x2z + zw // 2, zy0 + 166, "四段射程擲骰法（依雙方區號相加）", F(20, True), RED)

    def draw_small_die(cx, cy, val, col, dropped=False):
        r = 16
        fill = (168, 162, 152) if dropped else ((178, 36, 30) if col == "red" else (30, 78, 146))
        edge = (110, 102, 92) if dropped else (246, 224, 178)
        rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 5, fill=fill, outline=edge, width=2)
        text_center(draw, cx, cy, str(val), F(18, True), (235, 230, 224) if dropped else (255, 252, 245))
        if dropped:
            draw.line([(cx - r + 2, cy - r + 2), (cx + r - 2, cy + r - 2)], fill=(70, 24, 18), width=3)

    ftbl = [
        ("極遠射程", "遠↔遠（和 0）", "3骰取低2", [(2, "red", False), (4, "blue", False), (6, "red", True)]),
        ("遠距射程", "遠↔近（和 1）", "正常 2 骰", [(3, "red", False), (5, "blue", False)]),
        ("近距射程", "近↔近 / 涉貼近", "正常 2 骰", [(4, "red", False), (5, "blue", False)]),
        ("貼近肉搏", "貼近↔貼近（和4）", "3骰取高2", [(2, "red", True), (5, "blue", False), (6, "red", False)]),
    ]
    fy = zy0 + 194
    for rname, rpair, rrule, dlist in ftbl:
        T(draw, (x2z + 30, fy + 2), rname, F(17, True), RED if rname == "貼近肉搏" else (BLUE if rname == "極遠射程" else INK))
        T(draw, (x2z + 30, fy + 24), rpair, F(14, False), MUTED)
        T(draw, (x2z + 208, fy + 12), rrule, F(17, True), INK)
        dx0 = x2z + 356
        for idx_d, (dv, dcol, ddrop) in enumerate(dlist):
            draw_small_die(dx0 + idx_d * 42, fy + 20, dv, dcol, ddrop)
        draw.line([(x2z + 30, fy + 48), (x2z + zw - 30, fy + 48)], fill=(232, 214, 200), width=2)
        fy += 53

    rounded_rect(draw, [x2z + 26, zy0 + 408, x2z + zw - 26, zy0 + 444], 8, fill=RED_BG, outline=RED, width=2)
    text_center(draw, x2z + zw // 2, zy0 + 426, "統一門檻：9～11 打 1 塊｜12+ 打 2 塊｜雙6或14+ 再多打 1 塊", F(15, True), RED)

    advs = [
        ("① 完整火力修正算式", BLUE,
         ["總和 ＝ 保留兩骰 ＋ 木塊數（1～3）",
          "＋ 藍軍極遠／遠距重火器（＋1）",
          "－ 黑游擊隊輕武器（－1）",
          "＋ 旗艦將領戰術（含白軍閥本省＋1）",
          "＋ 慢速大靶（＋1）＋ 標定射界（＋1）",
          "＋ 將領猛攻特技（＋2）－ 己方掩護（1）",
          "－ 敵方掩護／關隘／碉堡／城防（1～2）"]),
        ("② 前衛遮蔽＆紅近戰穿插", RED,
         ["● 近區或貼近區尚有存活友軍時，",
          "  敵方嚴禁直擊遠區旗艦將領梯隊！",
          "● 紅軍正規梯隊未開掩護且位於貼近區",
          "  （或四位紅軍先鋒名將於近區），",
          "  每梯隊每戰限 1 次手榴彈近戰穿插：",
          "  擲兩骰＋敵慢速（＋1～＋2），",
          "  完全無視掩護，10 打 1、11 以上打 2！"]),
        ("③ 致命重創＆脫離檢定", (166, 98, 16),
         ["● 命中且保留雙 6 或總和 14 以上：",
          "  額外再多打 1 塊，並使敵方本戰後續",
          "  脫離檢定累計 －2！",
          "● 脫離擲兩骰：全在遠區＋2、敵近迫－1、",
          "  速度慢於敵－1、將領加成、減重創罰值；",
          "  合計 9 以上全撤，或耗迴避先撤遠區！"]),
        ("④ 奇襲先攻＆機動馳援", GREEN,
         ["● 攻方移動力較快且木塊數 ≤ 守方時，",
          "  擲單骰 5～6 奇襲成功：守方被迫進入",
          "  近區並失去首輪地形與工事掩護，",
          "  第 1 輪改由攻方先開火先扣敵血！",
          "● 每輪依「慢速先動」調整區域或掩護；",
          "  第 2 輪同格已暴露友軍自動投入遠區！"]),
    ]
    aw = 414
    agap = 24
    ay0, ay1 = 628, 1012
    for i, (at, acol, alines) in enumerate(advs):
        ax0 = 36 + i * (aw + agap)
        rounded_rect(draw, [ax0, ay0, ax0 + aw, ay1], 14, fill=CARD, outline=acol, width=3)
        rounded_rect(draw, [ax0 + 10, ay0 + 10, ax0 + aw - 10, ay0 + 56], 8, fill=acol)
        text_center(draw, ax0 + aw // 2, ay0 + 33, at, F(20, True), (255, 252, 245))
        y_t = ay0 + 74
        for ln in alines:
            T(draw, (ax0 + 18, y_t), ln, F(17, False), INK)
            y_t += 33

        if i == 2:
            draw_die(draw, ax0 + aw // 2 - 36, ay1 - 40, 44, 6, "red")
            draw_die(draw, ax0 + aw // 2 + 36, ay1 - 40, 44, 6, "blue")
        elif i == 1:
            text_center(draw, ax0 + aw // 2, ay1 - 38, "無視關隘碉堡 · 10打1 ／ 11+打2", F(17, True), RED)
        elif i == 0:
            text_center(draw, ax0 + aw // 2, ay1 - 38, "9～11 打 1 塊 ｜ 12 以上打 2 塊", F(17, True), BLUE)
        else:
            text_center(draw, ax0 + aw // 2, ay1 - 38, "上限 3 輪（山霧 2 輪）· 戰後雙方爭權", F(17, True), GREEN)

    out = os.path.join(OUT_DIR, "fig07_mountain_battle_board.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例八：全套 28 款實體戰場與野戰標記圖鑑、五大機場守軍與斷橋搶修示範
# ==============================================================================
def make_fig08():
    W, H = 1800, 1480
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例三｜全套 28 款實體戰場與野戰標記圖鑑、五大機場警備守軍與斷橋搶修機制",
        "所有版圖、工程、天象、野戰與將領標記均採高辨識統一插畫呈現，一圖查清全部戰場功能"
    )

    markers_spec = [
        ("initiative.png",        "主動權",       "標示目前連續行動方"),
        ("tally.png",             "失敗計數",     "奪權／爭權加值累計"),
        ("evasive.png",           "迴避機動",     "搶權加值或野戰脫離"),
        ("intel.png",             "情報標記",     "偵查＋2且可遠距掃雷"),
        ("vp_1.png",              "勝利分",       "戰損積分與斬首計分"),
        ("scout_red.png",         "紅方偵察兵",   "同格掛情報 · 偵查＋1"),
        ("scout_kmt.png",         "藍方偵察兵",   "同格掛情報 · 偵查＋1"),
        ("rv.png",                "會合點",       "紅真身亮牌啟動要點"),
        ("militia.png",           "民團封鎖",     "紅過境掛情報奪船−1"),
        ("fort.png",              "永久碉堡群",   "上限6處 · 守軍掩護−1"),
        ("zhaxi.png",             "扎西整編",     "1206永久卸除輜重"),
        ("boats.png",             "已奪渡船",     "打通封江渡口供跨江"),
        ("broken_bridge.png",     "斷橋斷渡",     "上限4處 · 禁止通行"),
        ("pontoon.png",           "工兵浮橋",     "上限3座 · 赤水固定1點"),
        ("garrison.png",          "機場守軍",     "大城3小城2 · 城防−1"),
        ("airbase_paralyzed.png", "紅控停飛",     "紅真身留駐癱瘓機場"),
        ("recruited_town.png",    "城鎮已補",     "擴紅／整補每局限1次"),
        ("baggage.png",           "大搬家輜重",   "紅軍移動力暫鎖2點"),
        ("air_recon.png",         "空軍偵照",     "五機場3格遠距掃雷"),
        ("weather_fog.png",       "黔北濃霧",     "自然雙1 · 空軍暫停飛"),
        ("weather_flood.png",     "赤水山洪",     "自然雙6 · 涉水−1沖橋"),
        ("cover.png",             "山地掩護",     "野戰防禦敵命中−1"),
        ("battle_round.png",      "交戰輪次",     "野戰板1至3輪軌追蹤"),
        ("crit_damage.png",       "致命重創",     "野戰脫離累計罰值−2"),
        ("target_lock.png",       "標定射界",     "第2輪起連射同目標＋1"),
        ("grenade_used.png",      "穿插已用",     "紅正規手榴彈每戰1次"),
        ("leader_kia.png",        "將領陣亡",     "一骰兩用戰死加2分"),
        ("skill_used.png",        "特技已用",     "記錄將領主動特技次數"),
    ]
    mw = 236
    mh = 168
    mgap = 12
    mx0 = 38
    for idx, (fname, mtitle, mdesc) in enumerate(markers_spec):
        row = idx // 7
        col = idx % 7
        x0 = mx0 + col * (mw + mgap)
        y0 = 130 + row * (mh + 12)
        rounded_rect(draw, [x0, y0, x0 + mw, y0 + mh], 12, fill=CARD, outline=BORDER, width=2)
        im_m = load_marker(fname, 80)
        img.paste(im_m, (x0 + (mw - 80) // 2, y0 + 10), im_m)
        text_center(draw, x0 + mw // 2, y0 + 112, mtitle, F(19, True), INK)
        text_center(draw, x0 + mw // 2, y0 + 144, mdesc, F(14, False), MUTED)

    # Left Panel: Five Historical Airbases & Blue Garrison Cubes
    lx0, ly0, lx1, ly1 = 42, 864, 884, 1440
    rounded_rect(draw, [lx0, ly0, lx1, ly1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [lx0 + 12, ly0 + 12, lx1 - 12, ly0 + 62], 10, fill=BLUE)
    text_center(draw, (lx0 + lx1) // 2, ly0 + 37, "★ 五大史實機場預設藍軍守軍與留駐癱瘓流程", F(22, True), (255, 252, 245))

    # Real map crop of Guiyang (1610 -> SVG 6041, 4438)
    gcrop = crop_map_svg_box(6041 - 480, 4438 - 385, 6041 + 480, 4438 + 385, 290, 234)
    img.paste(gcrop, (lx0 + 24, ly0 + 82))
    rounded_rect(draw, [lx0 + 24, ly0 + 82, lx0 + 314, ly0 + 316], 10, fill=None, outline=BLUE, width=3)
    for ox in (-32, 0, 32):
        draw_cube(draw, lx0 + 169 + ox, ly0 + 246, 26, (36, 108, 206), (255, 255, 255))
    rounded_rect(draw, [lx0 + 84, ly0 + 268, lx0 + 254, ly0 + 300], 6, fill=(24, 52, 96), outline=BRASS_LIGHT, width=2)
    text_center(draw, lx0 + 169, ly0 + 284, "貴陽警備團 3 塊", F(16, True), (255, 248, 232))

    tx = lx0 + 336
    steps_air = [
        ("① 開局預設守軍（印繪藍木塊）", "重慶、貴陽、昆明駐 3 塊；瀘州、宜賓駐 2 塊。\n明牌不可移動、首輪城防掩護 －1、不佔編制上限。"),
        ("② 進格不翻牌 · 亮牌圍殲攻城", "紅軍問號進格可演「佯攻貴陽」；欲奪城須主動亮牌\n發動【5. 圍殲交戰】全殲警備守軍！"),
        ("③ 留駐真身始停飛（首占 ＋3 分）", "擊潰守軍且城內無國軍真身時，由紅軍明牌真身留駐\n癱瘓該機場；紅軍一旦撤離或蓋牌，機場即復飛！"),
    ]
    sy = ly0 + 82
    for stt, sbd in steps_air:
        T(draw, (tx, sy), stt, F(19, True), BLUE)
        sy += 28
        for l in sbd.split("\n"):
            T(draw, (tx, sy), l, F(16, False), INK)
            sy += 24
        sy += 12

    rounded_rect(draw, [lx0 + 24, ly0 + 356, lx1 - 24, ly1 - 18], 10, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, (lx0 + lx1) // 2, ly0 + 392, "五大史實機場預設藍軍守軍編制一覽", F(20, True), BLUE)
    ab_list = [("重慶 1602", 3), ("貴陽 1610", 3), ("昆明 0515", 3), ("瀘州 1304", 2), ("宜賓 1104", 2)]
    ab_x = lx0 + 48
    for ab_n, cnt in ab_list:
        rounded_rect(draw, [ab_x, ly0 + 422, ab_x + 142, ly1 - 32], 8, fill=CARD, outline=BLUE, width=2)
        text_center(draw, ab_x + 71, ly0 + 444, ab_n, F(18, True), INK)
        for k in range(cnt):
            ox = (k - (cnt - 1) / 2) * 28
            draw_cube(draw, int(ab_x + 71 + ox), ly0 + 482, 22, (36, 108, 206), (255, 255, 255))
        ab_x += 152

    # Right Panel: Historical Broken Bridge & Engineer Repair
    rx0, ry0, rx1, ry1 = 916, 864, W - 42, 1440
    rounded_rect(draw, [rx0, ry0, rx1, ry1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [rx0 + 12, ry0 + 12, rx1 - 12, ry0 + 62], 10, fill=RED)
    text_center(draw, (rx0 + rx1) // 2, ry0 + 37, "★ 史實「斷橋斷渡」（上限 4 處）與工兵搶修機制", F(22, True), (255, 252, 245))

    # Real map crop of Wujiang crossing (SVG 6397.5, 3642.2)
    wcrop = crop_map_svg_box(6397.5 - 480, 3642.2 - 385, 6397.5 + 480, 3642.2 + 385, 290, 234)
    img.paste(wcrop, (rx0 + 24, ry0 + 82))
    rounded_rect(draw, [rx0 + 24, ry0 + 82, rx0 + 314, ry0 + 316], 10, fill=None, outline=RED, width=3)
    bb_big = load_marker("broken_bridge.png", 92)
    img.paste(bb_big, (rx0 + 169 - 46, ry0 + 199 - 46), bb_big)
    rounded_rect(draw, [rx0 + 70, ry0 + 270, rx0 + 268, ry0 + 302], 6, fill=(72, 22, 16), outline=BRASS_LIGHT, width=2)
    text_center(draw, rx0 + 169, ry0 + 286, "精準落位於橋渡座標", F(16, True), (255, 248, 232))

    tx2 = rx0 + 336
    steps_br = [
        ("① 破壞橋渡（於【3. 整編／會合】）", "相鄰完好橋渡且同格無敵明牌真身時，主動亮牌破壞\n並同步焚毀已奪渡船（全圖上限 4 處 · 結尾對手奪權）。"),
        ("② 全面封斷通行與奪船", "擺放「斷橋斷渡」標記後，任何部隊嚴禁跨越該處，\n亦不得於斷渡上直接奪船！"),
        ("③ 工兵搶修斷橋／復渡（防鎖死）", "任一方相鄰斷橋皆可主動亮牌搶修並擲兩顆六面骰：\n成則撤除斷橋由對手奪權，敗則直接移交主動權！"),
    ]
    sy = ry0 + 82
    for stt, sbd in steps_br:
        T(draw, (tx2, sy), stt, F(19, True), RED)
        sy += 28
        for l in sbd.split("\n"):
            T(draw, (tx2, sy), l, F(16, False), INK)
            sy += 24
        sy += 12

    rounded_rect(draw, [rx0 + 24, ry0 + 356, rx1 - 24, ry1 - 18], 10, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, (rx0 + rx1) // 2, ry0 + 392, "工兵搶修斷橋擲骰門檻（兩顆六面骰）", F(20, True), INK)
    rounded_rect(draw, [rx0 + 48, ry0 + 420, rx0 + 412, ry1 - 32], 8, fill=CARD, outline=GREEN, width=2)
    draw_die(draw, rx0 + 96, ry0 + 464, 46, 3, "red")
    draw_die(draw, rx0 + 150, ry0 + 464, 46, 3, "blue")
    T(draw, (rx0 + 190, ry0 + 436), "赤水河 或 陳賡指揮", F(18, True), GREEN)
    T(draw, (rx0 + 190, ry0 + 468), "兩骰合計 ≥ 6 搶通！", F(19, True), INK)

    rounded_rect(draw, [rx0 + 432, ry0 + 420, rx1 - 48, ry1 - 32], 8, fill=CARD, outline=RED, width=2)
    draw_die(draw, rx0 + 480, ry0 + 464, 46, 4, "red")
    draw_die(draw, rx0 + 534, ry0 + 464, 46, 4, "blue")
    T(draw, (rx0 + 574, ry0 + 436), "烏江／金沙江等六大江", F(18, True), RED)
    T(draw, (rx0 + 574, ry0 + 468), "兩骰合計 ≥ 8 搶通！", F(19, True), INK)

    out = os.path.join(OUT_DIR, "fig08_markers_and_specials.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例二：遊戲怎麼進行？非輪流【主動權】完整循環圖解（fig09）
# ==============================================================================
def make_fig09():
    W, H = 1800, 760
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例二｜遊戲怎麼進行？非輪流【主動權】四步驟完整進行循環圖解",
        "沒有固定回合、不是你一動我一動！整場對局繞著一枚「主動權」標記循環推進，直至達成終局勝利條件"
    )

    steps = [
        ("步驟一｜開局鋪盤", (128, 86, 26), GOLD_BG,
         ["1. 依劇本擺好標記與五大機場", "   預設藍軍守軍木塊（3或2塊）", "2. 雙方暗置四色問號牌洗混", "3. 【主動權】交劇本先手方", "   【失敗計數】歸零！"]),
        ("步驟二｜主動方選動", RED, RED_BG,
         ["握有【主動權】者自九大行動", "任選 1 項執行（或先開將領", "主動特技，多數保留主動權）：", "佈霧 / 行軍 / 整編 / 偵查", "圍殲 / 空軍 / 斥候 / 宣告 / 翻牌"]),
        ("步驟三｜主動權結尾", BLUE, BLUE_BG,
         ["依該行動結尾四選一判定：", "● 保權：免骰繼續步驟二連打", "● 移交：無條件換邊計數歸零", "● 奪權：敵選棄權領迴避或兩骰≥9", "● 爭權：強制單骰對拚平手原方勝"]),
        ("步驟四｜檢核終局", GREEN, GREEN_BG,
         ["隨時檢查以下任一終局條件：", "● 任一方存活縱隊歸零即結算", "● 雙方勝利分差達 8 分即完勝", "  （總隊數 9 支以上局為 10 分）", "未終局 → 回到步驟二續戰！"]),
    ]
    cw = 398
    gap = 42
    sx = 42
    y0, y1 = 136, 620
    im_init = load_marker("initiative.png", 68)
    im_tally = load_marker("tally.png", 60)
    im_ev = load_marker("evasive.png", 60)
    im_vp = load_marker("vp_1.png", 66)

    for i, (st_t, col, bgc, lines) in enumerate(steps):
        x0 = sx + i * (cw + gap)
        x1 = x0 + cw
        rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=col, width=3)
        rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 62], 10, fill=col)
        text_center(draw, (x0 + x1) // 2, y0 + 36, st_t, F(23, True), (255, 252, 245))

        rounded_rect(draw, [x0 + 16, y0 + 76, x1 - 16, y0 + 216], 12, fill=bgc, outline=col, width=2)
        cx, cy = (x0 + x1) // 2, y0 + 146
        if i == 0:
            draw_q_counter(img, cx - 104, cy, 78, "red")
            draw_q_counter(img, cx - 22, cy, 78, "blue")
            img.paste(im_init, (cx + 36, cy - 34), im_init)
            img.paste(im_tally, (cx + 106, cy - 30), im_tally)
        elif i == 1:
            img.paste(im_init, (cx - 128, cy - 34), im_init)
            draw_arrow(draw, cx - 50, cy, cx + 6, cy, fill=RED, width=7, head=16)
            draw_q_counter(img, cx + 62, cy, 80, "red", "真·紅一", "林彪.webp")
            rounded_rect(draw, [cx + 112, cy - 28, cx + 174, cy + 28], 8, fill=RED)
            text_center(draw, cx + 143, cy, "9動", F(22, True), (255, 252, 245))
        elif i == 2:
            draw_die(draw, cx - 106, cy - 12, 52, 5, "red")
            draw_die(draw, cx - 46, cy - 12, 52, 4, "blue")
            img.paste(im_ev, (cx + 22, cy - 38), im_ev)
            img.paste(im_tally, (cx + 96, cy - 38), im_tally)
            text_center(draw, cx, cy + 44, "保權 / 移交 / 奪權 / 爭權", F(17, True), BLUE)
        else:
            img.paste(im_vp, (cx - 98, cy - 33), im_vp)
            text_center(draw, cx + 38, cy - 12, "分差 ≥ 8 分", F(24, True), GREEN)
            text_center(draw, cx + 38, cy + 24, "或一方全清退場", F(18, True), INK)

        ty = y0 + 236
        for ln in lines:
            T(draw, (x0 + 20, ty), ln, F(18, False), INK)
            ty += 38

        if i < 3:
            draw_arrow(draw, x1 + 4, (y0 + y1) // 2, x1 + gap - 4, (y0 + y1) // 2, fill=BRASS, width=9, head=20)

    # Return loop arrow from Step 4 back to Step 2
    loop_y = 668
    sx_s4 = sx + 3 * (cw + gap) + cw // 2
    sx_s2 = sx + 1 * (cw + gap) + cw // 2
    draw.line([(sx_s4, y1), (sx_s4, loop_y), (sx_s2, loop_y)], fill=BRASS, width=7)
    draw_arrow(draw, sx_s2, loop_y, sx_s2, y1 + 4, fill=BRASS, width=7, head=18)
    rounded_rect(draw, [(sx_s2 + sx_s4) // 2 - 270, loop_y - 22, (sx_s2 + sx_s4) // 2 + 270, loop_y + 22], 10, fill=(44, 31, 20), outline=BRASS, width=2)
    text_center(draw, (sx_s2 + sx_s4) // 2, loop_y, "未達終局 → 由目前握有【主動權】者緊接執行下一動！", F(19, True), (252, 226, 168))

    rounded_rect(draw, [42, 702, W - 42, 738], 8, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, W // 2, 720, "提示：主動權每換邊一次，黔北濃霧自動放晴；累計換邊每滿 3 輪，紅軍中樞自動重整 1 次【二局破密】！", F(18, True), INK)

    out = os.path.join(OUT_DIR, "fig09_game_loop_flow.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例五：奪權放棄、山霧耗迴避衝 9 與爭權平手實戰擲骰示範（fig10）
# ==============================================================================
def make_fig10():
    W, H = 1800, 740
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例五｜【主動權】三組實戰擲骰示範：放棄領迴避 · 山霧耗迴避奪權 · 爭權平手保權",
        "看懂失敗計數與迴避標記（普通 ＋1 ／ 山霧格 ＋2）如何在奪權與爭權瞬間左右戰場節奏！"
    )

    pw = 556
    gap = 28
    pxs = [38, 38 + pw + gap, 38 + 2 * (pw + gap)]
    y0, y1 = 134, 712
    im_ev = load_marker("evasive.png", 68)
    im_ta = load_marker("tally.png", 62)
    im_init = load_marker("initiative.png", 66)

    # Panel 1: Decline SI -> +1 Evasive
    x0, x1 = pxs[0], pxs[0] + pw
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=(166, 108, 16), width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 62], 10, fill=(166, 108, 16))
    text_center(draw, (x0 + x1) // 2, y0 + 36, "示範甲｜奪權時選擇「放棄奪權」", F(22, True), (255, 252, 245))
    rounded_rect(draw, [x0 + 20, y0 + 80, x1 - 20, y0 + 276], 12, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, (x0 + x1) // 2, y0 + 108, "失敗計數 ＝ 0（奪權成功率偏低僅 27.8%）", F(18, True), INK)
    img.paste(im_ta, (x0 + 86, y0 + 146), im_ta)
    text_center(draw, x0 + 117, y0 + 228, "計數 0", F(16, True), MUTED)
    draw_arrow(draw, x0 + 178, y0 + 178, x0 + 286, y0 + 178, fill=(166, 108, 16), width=8, head=18)
    text_center(draw, x0 + 232, y0 + 150, "放棄不骰", F(16, True), (150, 92, 12))
    img.paste(im_ev, (x0 + 318, y0 + 144), im_ev)
    text_center(draw, x0 + 352, y0 + 228, "實領 ＋1 迴避", F(17, True), GREEN)
    draw_q_counter(img, x0 + 462, y0 + 178, 86, "red", "真·紅一", "林彪.webp")
    lines1 = [
        "● 情境：藍方偵查擲出 7 點掛情報，輪到紅方奪權。",
        "● 紅方見失敗計數為 0，選擇「放棄奪權」穩拿資源！",
        "● 結果：紅一軍團獲得 ＋1 枚【迴避機動】標記；",
        "  失敗計數維持 0 不變；藍方繼續保留主動權。",
        "★ 戰術價值：這枚迴避日後進山霧格能換 ＋2 奪權，",
        "  或在遭圍殲時免骰撤離，絕非白白讓權！",
    ]
    ty = y0 + 298
    for ln in lines1:
        T(draw, (x0 + 22, ty), ln, F(17, False), INK)
        ty += 42

    # Panel 2: Spend Fog Evasive (+2) + Tally (+1) to reach 9!
    x0, x1 = pxs[1], pxs[1] + pw
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 62], 10, fill=RED)
    text_center(draw, (x0 + x1) // 2, y0 + 36, "示範乙｜山霧耗迴避（＋2）強行奪權翻盤！", F(21, True), (255, 252, 245))
    rounded_rect(draw, [x0 + 20, y0 + 80, x1 - 20, y0 + 276], 12, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, x0 + 82, y0 + 150, 60, 2, "red")
    text_center(draw, x0 + 132, y0 + 150, "＋", F(26, True), INK)
    draw_die(draw, x0 + 182, y0 + 150, 60, 4, "blue")
    text_center(draw, x0 + 240, y0 + 150, "＋", F(26, True), INK)
    img.paste(im_ta, (x0 + 266, y0 + 118), im_ta)
    text_center(draw, x0 + 297, y0 + 196, "計數＋1", F(15, True), RED)
    text_center(draw, x0 + 348, y0 + 150, "＋", F(26, True), INK)
    img.paste(im_ev, (x0 + 372, y0 + 116), im_ev)
    text_center(draw, x0 + 406, y0 + 196, "山霧＋2", F(15, True), BLUE)
    text_center(draw, x0 + 492, y0 + 150, "＝ 9！", F(32, True, True), RED)
    rounded_rect(draw, [x0 + 40, y0 + 224, x1 - 40, y0 + 264], 8, fill=RED)
    text_center(draw, (x0 + x1) // 2, y0 + 244, "2 ＋ 4 ＋ 1 ＋ 2 ＝ 9（≥ 9）→ 奪權成功、計數歸零！", F(18, True), (255, 250, 240))
    lines2 = [
        "● 情境：藍方再次偵查撲空，失敗計數先由 0 升至 1。",
        "● 紅方持有剛才那枚迴避（且紅一軍團正位於山霧格），",
        "  決心消耗該枚迴避（山霧格翻倍為 ＋2！）發動奪權！",
        "● 擲出 2＋4＝6，加上計數 1 與山霧迴避 2 ＝ 9！",
        "★ 結果：紅方當場搶走【主動權】，失敗計數立即歸零，",
        "  （若場上原有黔北濃霧停飛亦同步放晴！）",
    ]
    ty = y0 + 298
    for ln in lines2:
        T(draw, (x0 + 22, ty), ln, F(17, False), INK)
        ty += 42

    # Panel 3: VforI Tie -> Active Side Keeps!
    x0, x1 = pxs[2], pxs[2] + pw
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 62], 10, fill=BLUE)
    text_center(draw, (x0 + x1) // 2, y0 + 36, "示範丙｜爭權強制對拚（平手原方保權！）", F(21, True), (255, 252, 245))
    rounded_rect(draw, [x0 + 20, y0 + 80, x1 - 20, y0 + 276], 12, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, x0 + 130, y0 + 106, "主動方（紅）", F(18, True), RED)
    draw_die(draw, x0 + 130, y0 + 158, 66, 5, "red")
    text_center(draw, x0 + 130, y0 + 210, "點數 ＝ 5", F(19, True), RED)
    text_center(draw, (x0 + x1) // 2, y0 + 158, "平手！", F(28, True, True), BLUE)
    text_center(draw, x0 + 426, y0 + 106, "非主動方（藍）", F(18, True), BLUE)
    draw_die(draw, x0 + 382, y0 + 158, 66, 4, "blue")
    text_center(draw, x0 + 448, y0 + 158, "＋1＝5", F(24, True), BLUE)
    text_center(draw, x0 + 426, y0 + 210, "（藍骰 4 ＋ 計數 1）", F(15, False), MUTED)
    rounded_rect(draw, [x0 + 40, y0 + 228, x1 - 40, y0 + 266], 8, fill=BLUE)
    text_center(draw, (x0 + x1) // 2, y0 + 247, "須「嚴格大於」始搶權 → 平手由紅方穩保主動權！", F(18, True), (255, 250, 240))
    lines3 = [
        "● 情境：紅方執行【3-1. 拆分縱隊】強制進入爭權",
        "  （目前失敗計數 1；爭權禁止藍方改領迴避！）。",
        "● 紅方擲紅骰 5、藍方擲藍骰 4 加計數 1 ＝ 5。",
        "● 雙方 5 比 5 平手 → 原主動方（紅方）保權成功，",
        "  且【失敗計數】由 1 升至 2！",
        "★ 紅方隨即趁熱連打【1. 隱匿佈霧】將分兵蓋回問號！",
    ]
    ty = y0 + 298
    for ln in lines3:
        T(draw, (x0 + 22, ty), ln, F(17, False), INK)
        ty += 42

    out = os.path.join(OUT_DIR, "fig10_initiative_examples.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例七：逐步六角格移動耗費（0.5/1/2）、六大江禁越與赤水河無橋涉水單骰（fig11）
# ==============================================================================
def make_fig11():
    W, H = 1800, 960
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例七｜逐步六角格移動耗費（0.5 ／ 1 ／ 2 點）、六大江禁越與赤水河無橋涉水示範",
        "取自真實川黔版圖（古藺—茅台—打鼓新場—婁山關—遵義—烏江渡—息烽），標示每一步精確耗點與涉水單骰！"
    )

    # Left: Real Map Crop (x: 4920..6820, y: 2480..4480)
    bx, by, bw, bh = 34, 132, 1020, 796
    src_w, src_h = 2020, int(2020 * (bh / bw))  # ~1576
    sx0, sy0 = 4920, 2680
    crop = crop_map_svg_box(sx0, sy0, sx0 + src_w, sy0 + src_h, bw, bh)
    img.paste(crop, (bx, by))
    rounded_rect(draw, [bx, by, bx + bw, by + bh], 10, fill=None, outline=BRASS, width=4)

    def m2p(mx, my):
        return (int(bx + (mx - sx0) * (bw / src_w)), int(by + (my - sy0) * (bh / src_h)))

    def badge_on_edge(p1, p2, label, bg_col, offset=(0, 0)):
        mx = (p1[0] + p2[0]) // 2 + offset[0]
        my = (p1[1] + p2[1]) // 2 + offset[1]
        draw_arrow(draw, p1[0], p1[1], p2[0], p2[1], fill=bg_col, width=7, head=18)
        tw = max(72, len(label) * 18 + 20)
        rounded_rect(draw, [mx - tw // 2, my - 18, mx + tw // 2, my + 18], 8, fill=bg_col, outline=(255, 248, 232), width=2)
        text_center(draw, mx, my, label, F(17, True), (255, 252, 245))

    p_1707 = m2p(6399, 2991)  # 婁山關 L2
    p_1708 = m2p(6399, 3405)  # 遵義 L2
    p_1709 = m2p(6399, 3818)  # 息烽 L2
    p_1710 = m2p(6399, 4231)  # 1710 L3 (slightly clipped bottom -> clamp)
    p_1608 = m2p(6041, 3611)  # 1608 L2
    p_1507 = m2p(5683, 2991)  # 茅台 L2
    p_1508 = m2p(5683, 3405)  # 打鼓新場 L3
    p_1406 = m2p(5325, 2785)  # 古藺 L2
    p_1407 = m2p(5325, 3198)  # 1407 L2 (unbridged Chishui!)

    # Path A (Highway + Wujiang bridge): 1707 -> 1708 (0.5) -> 1709 (1 bridge) -> 1710 (1 hwy uphill)
    badge_on_edge((p_1707[0], p_1707[1] + 24), (p_1708[0], p_1708[1] - 24), "公路平地 0.5", GREEN, (78, 0))
    badge_on_edge((p_1708[0], p_1708[1] + 24), (p_1709[0], p_1709[1] - 24), "烏江渡橋 1", BLUE, (76, 0))
    # Impassable Wujiang 1608 -> 1709
    draw.line([p_1608, p_1709], fill=RED, width=6)
    mx_i, my_i = (p_1608[0] + p_1709[0]) // 2, (p_1608[1] + p_1709[1]) // 2
    rounded_rect(draw, [mx_i - 64, my_i - 18, mx_i + 64, my_i + 18], 8, fill=RED, outline=(255, 248, 232), width=2)
    text_center(draw, mx_i, my_i, "× 大江禁越", F(16, True), (255, 252, 245))

    # Path B (Off-road elevation change): 1507 (L2) -> 1508 (L3) = 2 (Black/Sec = 1!)
    badge_on_edge((p_1507[0], p_1507[1] + 24), (p_1508[0], p_1508[1] - 24), "無路變高 2", (166, 98, 16), (72, 0))

    # Path C (Unbridged Chishui River): 1406 -> 1407
    badge_on_edge((p_1406[0], p_1406[1] + 24), (p_1407[0], p_1407[1] - 24), "無橋涉水擲骰", RED, (-82, 0))

    # Scout & Militia pass-through markers
    sc_k = load_marker("scout_kmt.png", 52)
    img.paste(sc_k, (p_1608[0] - 26, p_1608[1] - 26), sc_k)
    rounded_rect(draw, [p_1608[0] - 74, p_1608[1] - 60, p_1608[0] + 74, p_1608[1] - 32], 6, fill=BLUE, outline=BRASS_LIGHT, width=2)
    text_center(draw, p_1608[0], p_1608[1] - 46, "踩入即掛情報！", F(15, True), (255, 250, 240))

    draw_q_counter(img, p_1406[0], p_1406[1] - 10, 56, "red")
    draw_q_counter(img, p_1707[0], p_1707[1] - 10, 56, "red")
    draw_q_counter(img, p_1507[0], p_1507[1] - 10, 56, "black")

    # Right Side: Step-by-Step Worked Examples
    rx0, rx1 = 1078, 1766
    # Box 1: Step Cost Legend
    rounded_rect(draw, [rx0, 132, rx1, 412], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [rx0 + 10, 142, rx1 - 10, 190], 8, fill=GREEN)
    text_center(draw, (rx0 + rx1) // 2, 166, "一、地圖四種典型步進耗點解析", F(21, True), (255, 252, 245))
    c_lines = [
        ("● 婁山關(2級) → 遵義(2級) 沿公路：", "同高程平地沿路僅耗 0.5 點！", GREEN),
        ("● 遵義(2級) → 息烽(2級) 經烏江渡：", "完好橋渡一律固定 1 點！", BLUE),
        ("● 茅台(2級) → 打鼓新場(3級) 無公路：", "高低差無路耗 2 點（黑游擊 1 點）！", (156, 92, 12)),
        ("● 1608 → 息烽 烏江無橋河段：", "六大江無橋雙方嚴禁跨越（紅叉）！", RED),
    ]
    cy = 210
    for k, v, col in c_lines:
        T(draw, (rx0 + 20, cy), k, F(17, True), INK)
        T(draw, (rx0 + 40, cy + 24), v, F(17, True), col)
        cy += 48

    # Box 2: Chishui Unbridged 1d6 Exact Calculation!
    rounded_rect(draw, [rx0, 430, rx1, 774], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [rx0 + 10, 440, rx1 - 10, 488], 8, fill=RED)
    text_center(draw, (rx0 + rx1) // 2, 464, "二、赤水河無橋涉水單骰判定（古藺 → 1407）", F(20, True), (255, 252, 245))
    T(draw, (rx0 + 20, 502), "假設紅軍宣告 5 點移動力，已先行軍耗 2 點，今欲涉水：", F(17, True), INK)

    # Sub-case A: Roll 2 -> blocked!
    rounded_rect(draw, [rx0 + 20, 540, rx1 - 20, 646], 10, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, rx0 + 68, 593, 56, 2, "red")
    T(draw, (rx0 + 114, 554), "情況甲｜涉水擲出 2 點（上限縮為 2！）", F(18, True), RED)
    T(draw, (rx0 + 114, 584), "原本已耗 2 點 ＋ 涉水步 1 點 ＝ 3 ＞ 上限 2！", F(17, False), INK)
    T(draw, (rx0 + 114, 614), "→ 河水湍急超支，本步涉水遭阻擋無法渡河！", F(17, True), RED)

    # Sub-case B: Roll 6 -> capped at original 5, succeeds!
    rounded_rect(draw, [rx0 + 20, 658, rx1 - 20, 760], 10, fill=GREEN_BG, outline=GREEN, width=2)
    draw_die(draw, rx0 + 68, 709, 56, 6, "red")
    T(draw, (rx0 + 114, 670), "情況乙｜涉水擲出 6 點（取較小值，上限仍為 5！）", F(18, True), GREEN)
    T(draw, (rx0 + 114, 700), "已耗 2 ＋ 涉水步 1 ＝ 3 ≤ 5，成功涉渡至 1407，", F(17, False), INK)
    T(draw, (rx0 + 114, 728), "尚餘 2 點移動力可繼續往前推進！（山洪時單骰 －1）", F(17, True), GREEN)

    # Box 3: Pass-through intel
    rounded_rect(draw, [rx0, 792, rx1, 928], 14, fill=GOLD_BG, outline=BRASS, width=3)
    T(draw, (rx0 + 20, 808), "三、行軍過境自動掛上【情報】標記", F(20, True), INK)
    im_int = load_marker("intel.png", 56)
    img.paste(im_int, (rx0 + 24, 846), im_int)
    T(draw, (rx0 + 96, 848), "任何未翻開問號踏入（含路過或停留）敵方偵察兵格，", F(17, False), INK)
    T(draw, (rx0 + 96, 880), "或紅問號踏入民團格，確認移動後立即自動掛【情報】！", F(17, True), RED)

    out = os.path.join(OUT_DIR, "fig11_hex_movement_and_chishui.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例十：整編分兵高速傘、奇襲奪船、浮橋築碉與亮牌突圍阻截（fig12）
# ==============================================================================
def make_fig12():
    W, H = 1800, 960
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十｜【3. 整編／會合】核心工程分合與【8. 亮牌宣告戰略突圍】圖解",
        "四大關鍵戰略操作一圖看懂：拆 1 塊撐起高速傘 · 封江奪船修正 · 浮橋與碉堡上限 · 藍方奪權阻截突圍"
    )

    # 2x2 Quadrant Layout
    qw, qh = 852, 392
    qgap_x, qgap_y = 28, 24
    qx = [34, 34 + qw + qgap_x]
    qy = [132, 132 + qh + qgap_y]

    # Q1: Split 1 cube -> High-speed umbrella & Collapse
    x0, y0 = qx[0], qy[0]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 58], 8, fill=RED)
    text_center(draw, (x0 + x1) // 2, y0 + 34, "一、【3-1. 拆分縱隊】拆 1 塊撐起 7 點高速傘（結尾：爭權）", F(20, True), (255, 252, 245))
    draw_revealed_counter(img, x0 + 96, y0 + 148, 100, "red", "林彪.webp", "紅一主力", "8塊 · 移4")
    draw_arrow(draw, x0 + 156, y0 + 148, x0 + 236, y0 + 148, fill=RED, width=8, head=18)
    text_center(draw, x0 + 196, y0 + 122, "拆出 1 塊", F(16, True), RED)
    draw_revealed_counter(img, x0 + 306, y0 + 148, 96, "red", "林彪.webp", "紅一主力", "7塊 · 移4")
    draw_revealed_counter(img, x0 + 422, y0 + 148, 96, "red", "羅炳輝.webp", "輕裝支隊", "1塊 · 移7!")
    rounded_rect(draw, [x0 + 492, y0 + 86, x1 - 20, y0 + 210], 10, fill=GREEN_BG, outline=GREEN, width=2)
    T(draw, (x0 + 508, y0 + 98), "★ 保權後蓋回問號：", F(18, True), GREEN)
    T(draw, (x0 + 508, y0 + 130), "● 新隊滿額 ＋3 問號！", F(17, False), INK)
    T(draw, (x0 + 508, y0 + 160), "● 全圖紅問號皆可宣告借用", F(17, True), RED)
    T(draw, (x0 + 508, y0 + 186), "  它驚人的 7 點高速移動力！", F(17, True), RED)
    rounded_rect(draw, [x0 + 22, y0 + 230, x1 - 22, y1 - 18], 10, fill=RED_BG, outline=RED, width=2)
    T(draw, (x0 + 38, y0 + 244), "【注意】 計畫翻車警告：若藍軍識破並掀開這支 1 塊輕裝支隊真身 →", F(18, True), RED)
    T(draw, (x0 + 38, y0 + 278), "剩餘紅問號立刻失去宣告 7 點高速之資格，被迫退回主力 4 點慢速，全線節奏遭拖慢！", F(17, False), INK)
    T(draw, (x0 + 38, y0 + 314), "（受編制上限約束：紅正規限 5 支、黑游擊限 2、藍中央限 3、白軍閥保安合限 6、單方總上限 8 支）", F(15, False), MUTED)

    # Q2: Action 3-3 Seize Boats on ★ Breakout Ferry
    x0, y0 = qx[1], qy[0]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 58], 8, fill=BLUE)
    text_center(draw, (x0 + x1) // 2, y0 + 34, "二、【3-3. 奇襲奪船】★封江渡口奪船修正（成奪權／敗交權）", F(20, True), (255, 252, 245))
    # Crop Hejiang ferry (1403-1404)
    hcrop = crop_map_svg_box(5325 - 420, 1751 - 310, 5325 + 420, 1751 + 310, 268, 200)
    img.paste(hcrop, (x0 + 22, y0 + 76))
    rounded_rect(draw, [x0 + 22, y0 + 76, x0 + 290, y0 + 276], 8, fill=None, outline=BLUE, width=3)
    im_boat = load_marker("boats.png", 64)
    im_mil = load_marker("militia.png", 56)
    img.paste(im_boat, (x0 + 124, y0 + 144), im_boat)
    img.paste(im_mil, (x0 + 216, y0 + 96), im_mil)
    T(draw, (x0 + 312, y0 + 82), "紅軍於★封江渡口亮牌擲紅藍兩骰：", F(19, True), INK)
    draw_die(draw, x0 + 346, y0 + 144, 52, 4, "red")
    text_center(draw, x0 + 388, y0 + 144, "＋", F(24, True), INK)
    draw_die(draw, x0 + 430, y0 + 144, 52, 3, "blue")
    T(draw, (x0 + 474, y0 + 126), "＋ 修正 ≥ 6 成功！", F(22, True), GREEN)
    b_mods = [
        "● 先鋒名將（林彪／羅炳輝／陳賡）：＋1",
        "● 兩岸任一格有【民團封鎖】：－1",
        "● 兩岸駐有國軍江防（潘佐／廖澤）：－2",
        "★ 達 6 擺放【已奪渡船】對手奪權；≤ 5 移交主動權！",
    ]
    by_t = y0 + 190
    for ln in b_mods:
        T(draw, (x0 + 312, by_t), ln, F(17, False), INK)
        by_t += 34
    rounded_rect(draw, [x0 + 22, y0 + 330, x1 - 22, y1 - 16], 8, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, (x0 + x1) // 2, y0 + 353, "註：陳賡【奇襲奪船】特技自動成功兼清民團且保留主動權！若渡口遭斷橋須先搶修！", F(16, True), BLUE)

    # Q3: Pontoon (cap 3) & Pillbox (cap 6)
    x0, y0 = qx[0], qy[1]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 58], 8, fill=GREEN)
    text_center(draw, (x0 + x1) // 2, y0 + 34, "三、【3-7. 臨時浮橋（限 3）】＆【3-8. 永久碉堡（限 6）】", F(20, True), (255, 252, 245))
    rounded_rect(draw, [x0 + 20, y0 + 76, x0 + 416, y1 - 18], 12, fill=RED_BG, outline=RED, width=2)
    text_center(draw, x0 + 218, y0 + 102, "紅軍工兵臨時浮橋（上限 3 座）", F(19, True), RED)
    im_pont = load_marker("pontoon.png", 66)
    img.paste(im_pont, (x0 + 185, y0 + 122), im_pont)
    p_l = ["● 紅軍亮牌架於無橋赤水河段（奪權）", "● 跨此處免擲單骰，固定耗 1 點！", "● 拆除保權；藍真身獨駐自動焚毀；", "  擲出自然雙 6 山洪自動沖毀 1 座！"]
    py_t = y0 + 204
    for ln in p_l:
        T(draw, (x0 + 34, py_t), ln, F(16, False), INK)
        py_t += 38

    rounded_rect(draw, [x0 + 436, y0 + 76, x1 - 20, y1 - 18], 12, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, x0 + 634, y0 + 102, "國軍永久碉堡群（上限 6 處）", F(19, True), BLUE)
    im_fort = load_marker("fort.png", 66)
    img.paste(im_fort, (x0 + 601, y0 + 122), im_fort)
    f_l = ["● 藍軍亮牌築於無紅軍城鎮或關隘（奪權）", "● 國軍於此野戰首輪額外掩護 －1！", "● 全圖達第 2 / 4 / 6 處各 ＋1 勝利分！", "● 紅軍明牌真身單獨進駐立即平毀！"]
    py_t = y0 + 204
    for ln in f_l:
        T(draw, (x0 + 450, py_t), ln, F(16, False), INK)
        py_t += 38

    # Q4: Action 8 Declare Strategic Breakout vs SI Interception!
    x0, y0 = qx[1], qy[1]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=(166, 108, 16), width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 58], 8, fill=(166, 108, 16))
    text_center(draw, (x0 + x1) // 2, y0 + 34, "四、【8. 亮牌宣告戰略突圍】藍方先行奪權阻截流程", F(20, True), (255, 252, 245))
    draw_revealed_counter(img, x0 + 96, y0 + 168, 100, "red", "毛澤東.webp", "紅軍主力", "無敵突圍格")
    draw_arrow(draw, x0 + 156, y0 + 168, x0 + 244, y0 + 168, fill=(166, 108, 16), width=8, head=18)
    rounded_rect(draw, [x0 + 252, y0 + 104, x0 + 448, y0 + 232], 12, fill=GOLD_BG, outline=BRASS, width=3)
    text_center(draw, x0 + 350, y0 + 130, "藍方先行【奪權】", F(19, True), INK)
    draw_die(draw, x0 + 318, y0 + 186, 48, 5, "red")
    draw_die(draw, x0 + 382, y0 + 186, 48, 4, "blue")
    draw_arrow(draw, x0 + 454, y0 + 138, x0 + 528, y0 + 114, fill=BLUE, width=7, head=16)
    draw_arrow(draw, x0 + 454, y0 + 196, x0 + 528, y0 + 220, fill=RED, width=7, head=16)

    rounded_rect(draw, [x0 + 536, y0 + 76, x1 - 20, y0 + 166], 10, fill=BLUE_BG, outline=BLUE, width=2)
    T(draw, (x0 + 550, y0 + 88), "藍方奪權成功（≥ 9）", F(18, True), BLUE)
    T(draw, (x0 + 550, y0 + 116), "當場阻截！紅軍留原地，", F(16, False), INK)
    T(draw, (x0 + 550, y0 + 140), "藍方獲 ＋2 分並接管主動權！", F(16, True), BLUE)

    rounded_rect(draw, [x0 + 536, y0 + 178, x1 - 20, y0 + 272], 10, fill=RED_BG, outline=RED, width=2)
    T(draw, (x0 + 550, y0 + 190), "藍方放棄 或 奪權失敗（≤ 8）", F(18, True), RED)
    T(draw, (x0 + 550, y0 + 218), "紅軍突圍成功離場退幕，", F(16, False), INK)
    T(draw, (x0 + 550, y0 + 242), "立即獲 ＋3 分（小局 ＋4 分）！", F(16, True), RED)

    rounded_rect(draw, [x0 + 22, y0 + 294, x1 - 22, y1 - 16], 10, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, (x0 + x1) // 2, y0 + 322, "突圍三大前提：① 達劇本最低會合數 ② 抵指定突圍格 ③ 該格完全無藍方真身與藍方問號！", F(17, True), INK)
    text_center(draw, (x0 + x1) // 2, y0 + 354, "（另：會合點 ＋2 分、戰略重鎮 ＋2 分、動態任務 ＋3 分，皆於亮牌得分後觸發對手奪權）", F(15, False), MUTED)

    out = os.path.join(OUT_DIR, "fig12_reorg_split_boats_works.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例十二：空軍 3 格空襲、偵察兵 2 格佈哨踩敵與黑游擊高山伏擊（fig13）
# ==============================================================================
def make_fig13():
    W, H = 1800, 860
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十二｜【6-2. 空軍空襲轟炸】、【7-1. 偵察兵佈哨】與【7-2. 黑游擊隊隱密伏擊】圖解",
        "除三張偵查表外，掌握機場 3 格空中打擊、2 格斥候佈哨掛情報，以及游擊隊暗處伏擊的完整條件與算式！"
    )

    pw = 556
    gap = 28
    pxs = [38, 38 + pw + gap, 38 + 2 * (pw + gap)]
    y0, y1 = 134, 828

    # Panel 1: Airbase 3-hex Air Strike on real map around Guiyang (1610)
    x0, x1 = pxs[0], pxs[0] + pw
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 60], 8, fill=BLUE)
    text_center(draw, (x0 + x1) // 2, y0 + 35, "一、【6-2. 空軍空襲轟炸】（藍專屬 · 紅奪權）", F(20, True), (255, 252, 245))
    acrop = crop_map_svg_box(6041 - 920, 4120 - 560, 6041 + 920, 4120 + 560, pw - 40, 310)
    acrop_draw = ImageDraw.Draw(acrop)
    cgx = (pw - 40) // 2
    cgy = int((4438 - (4120 - 560)) / 1120 * 310)
    acrop_draw.ellipse([cgx - 148, cgy - 148, cgx + 148, cgy + 148], outline=(62, 134, 224), width=5)
    img.paste(acrop, (x0 + 20, y0 + 74))
    rounded_rect(draw, [x0 + 20, y0 + 74, x1 - 20, y0 + 384], 8, fill=None, outline=BLUE, width=3)
    gx = x0 + 20 + cgx
    gy = y0 + 74 + cgy
    im_air = load_marker("air_recon.png", 54)
    img.paste(im_air, (gx - 27, gy - 27), im_air)
    # Target revealed red unit at 1708 / 1709 inside 3 hexes
    tx_a, ty_a = gx + 96, gy - 88
    draw_revealed_counter(img, tx_a, ty_a, 78, "red", "林彪.webp", "暴露紅軍", "7塊")
    draw_arrow(draw, gx + 20, gy - 20, tx_a - 36, ty_a + 24, fill=RED, width=6, head=15)
    rounded_rect(draw, [x0 + 30, y0 + 84, x0 + 258, y0 + 120], 6, fill=(24, 52, 96), outline=BRASS_LIGHT, width=2)
    text_center(draw, x0 + 144, y0 + 102, "運作機場 3 格內非山霧", F(16, True), (255, 250, 240))

    # Formula & dice
    rounded_rect(draw, [x0 + 20, y0 + 400, x1 - 20, y1 - 18], 10, fill=BLUE_BG, outline=BLUE, width=2)
    T(draw, (x0 + 36, y0 + 414), "限轟炸「已翻開暴露」紅軍（檢定天象）：", F(18, True), BLUE)
    draw_die(draw, x0 + 78, y0 + 474, 50, 5, "red")
    text_center(draw, x0 + 116, y0 + 474, "＋", F(24, True), INK)
    draw_die(draw, x0 + 154, y0 + 474, 50, 5, "blue")
    T(draw, (x0 + 194, y0 + 458), "＋平地/盆地(+1)＋規模(±1)", F(18, True), INK)
    a_lines = [
        "● 目標規模：≥6 塊 ＋1｜4～5 塊 0｜≤3 塊 －1",
        "● 總和 ≥ 11 → 重創打掉 2 塊（＋1 重創分）！",
        "● 總和 9～10 → 命中打掉 1 塊！",
        "● 總和 ≤ 8 → 落空（失敗計數 ＋1）！",
        "★ 結尾一律觸發紅方【奪權】！",
    ]
    ay = y0 + 516
    for ln in a_lines:
        T(draw, (x0 + 36, ay), ln, F(17, False), INK)
        ay += 32

    # Panel 2: Scout 2-hex deployment & tripwire
    x0, x1 = pxs[1], pxs[1] + pw
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 60], 8, fill=GREEN)
    text_center(draw, (x0 + x1) // 2, y0 + 35, "二、【7-1. 偵察兵佈設／移防】（每方限 4 枚）", F(20, True), (255, 252, 245))
    scrop = crop_map_svg_box(6041 - 760, 3198 - 460, 6041 + 760, 3198 + 460, pw - 40, 310)
    img.paste(scrop, (x0 + 20, y0 + 74))
    rounded_rect(draw, [x0 + 20, y0 + 74, x1 - 20, y0 + 384], 8, fill=None, outline=GREEN, width=3)
    scx, scy = x0 + 20 + (pw - 40) // 2, y0 + 74 + 155
    draw.ellipse([scx - 142, scy - 122, scx + 142, scy + 122], outline=(52, 164, 92), width=4)
    draw_q_counter(img, scx, scy, 64, "red", "己方問號")
    im_sr = load_marker("scout_red.png", 54)
    # Branch A: Empty hex -> Keep!
    img.paste(im_sr, (scx - 128, scy - 84), im_sr)
    draw_arrow(draw, scx - 36, scy - 16, scx - 74, scy - 46, fill=GREEN, width=6, head=14)
    rounded_rect(draw, [x0 + 28, y0 + 84, x0 + 220, y0 + 118], 6, fill=GREEN)
    text_center(draw, x0 + 124, y0 + 101, "空地佈哨 → 保留主動權", F(15, True), (255, 252, 245))
    # Branch B: Enemy ? hex -> Intel + SI!
    draw_q_counter(img, scx + 104, scy + 42, 60, "blue", intel=True)
    img.paste(im_sr, (scx + 62, scy + 18), im_sr)
    draw_arrow(draw, scx + 34, scy + 14, scx + 66, scy + 34, fill=RED, width=6, head=14)
    rounded_rect(draw, [x1 - 240, y0 + 340, x1 - 28, y0 + 374], 6, fill=RED)
    text_center(draw, x1 - 134, y0 + 357, "踩敵掛情報 → 對手奪權", F(15, True), (255, 252, 245))

    rounded_rect(draw, [x0 + 20, y0 + 400, x1 - 20, y1 - 18], 10, fill=GREEN_BG, outline=GREEN, width=2)
    s_lines = [
        "● 合法距離：距己方任一問號或真身 2 格內，",
        "  不可與己方既有偵察兵疊放同格。",
        "● 滿額移防：已達 4 枚上限時，選 1 枚舊偵察兵",
        "  移防至新格，規則與首派完全相同！",
        "● 常駐功用：同格己偵查 ＋1；敵問號過境自動掛情報！",
        "● 驅逐退場：敵方「明牌真身」單獨進駐該格時，",
        "  將我方偵察兵驅逐退回預備區（可日後再派）。",
    ]
    sy = y0 + 416
    for ln in s_lines:
        T(draw, (x0 + 34, sy), ln, F(17, False), INK)
        sy += 37

    # Panel 3: Black Guerrilla Ambush
    x0, x1 = pxs[2], pxs[2] + pw
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BLACK_G, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 60], 8, fill=BLACK_G)
    text_center(draw, (x0 + x1) // 2, y0 + 35, "三、【7-2. 黑游擊隊隱密伏擊】（紅專屬 · 爭權）", F(20, True), (255, 252, 245))

    rounded_rect(draw, [x0 + 20, y0 + 74, x1 - 20, y0 + 384], 12, fill=(238, 232, 218), outline=BLACK_G, width=2)
    text_center(draw, (x0 + x1) // 2, y0 + 102, "黑游擊同格暗中發動（免暴露真身！）", F(19, True), INK)
    draw_q_counter(img, x0 + 114, y0 + 230, 96, "black", "真·游擊", "徐策.webp")
    draw_arrow(draw, x0 + 174, y0 + 196, x0 + 260, y0 + 162, fill=RED, width=7, head=16)
    draw_arrow(draw, x0 + 174, y0 + 264, x0 + 260, y0 + 298, fill=BLUE, width=7, head=16)

    draw_revealed_counter(img, x0 + 332, y0 + 158, 92, "blue", "周渾元.webp", "暴露藍軍", "移2慢速")
    T(draw, (x0 + 394, y0 + 124), "目標甲：暴露真身", F(17, True), RED)
    T(draw, (x0 + 394, y0 + 152), "12+ 打 2 塊", F(18, True), RED)
    T(draw, (x0 + 394, y0 + 180), "9～11 打 1 塊", F(17, False), INK)

    draw_q_counter(img, x0 + 332, y0 + 302, 86, "blue", intel=True)
    T(draw, (x0 + 394, y0 + 266), "目標乙：情報問號", F(17, True), BLUE)
    T(draw, (x0 + 394, y0 + 294), "9+ 逼翻（11+真身", F(17, True), BLUE)
    T(draw, (x0 + 394, y0 + 320), "順勢再打 1 塊！）", F(17, True), BLUE)

    rounded_rect(draw, [x0 + 20, y0 + 400, x1 - 20, y1 - 18], 10, fill=GOLD_BG, outline=BRASS, width=2)
    T(draw, (x0 + 34, y0 + 416), "伏擊算式（擲紅藍兩骰，檢定動態天象）：", F(18, True), INK)
    draw_die(draw, x0 + 78, y0 + 474, 50, 4, "red")
    text_center(draw, x0 + 116, y0 + 474, "＋", F(24, True), INK)
    draw_die(draw, x0 + 154, y0 + 474, 50, 4, "blue")
    T(draw, (x0 + 194, y0 + 458), "＋ 高山(≥4級 ＋2) ＋ 慢敵(＋2)", F(17, True), RED)
    g_lines = [
        "● 高山密林（4 級以上）：一律 ＋2！",
        "● 伏擊暴露真身且敵移動力 ≤ 2 點：再 ＋2！",
        "● 未達 9 點 → 伏擊撲空（失敗計數 ＋1）！",
        "★ 不論命中或撲空，結尾一律進入【雙方爭權】！",
    ]
    gy_t = y0 + 518
    for ln in g_lines:
        T(draw, (x0 + 34, gy_t), ln, F(17, False), INK)
        gy_t += 38

    out = os.path.join(OUT_DIR, "fig13_air_scout_ambush.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例十四：遵義三區山地野戰一輪完整實戰拆解（fig14）
# ==============================================================================
def make_fig14():
    W, H = 1800, 920
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十四｜遵義三區山地野戰一輪完整實戰拆解（奇襲 → 致命重創 → 手榴彈穿插 → 脫離）",
        "實況：紅三軍團（彭德懷·6塊·移5）於 1708 遵義強攻中央一縱（吳奇偉·6塊·移3），手把手示範每一階段算式！"
    )

    qw, qh = 852, 372
    qx = [34, 34 + qw + 28]
    qy = [132, 132 + qh + 24]

    # Step 1: Surprise Check
    x0, y0 = qx[0], qy[0]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 56], 8, fill=GREEN)
    text_center(draw, (x0 + x1) // 2, y0 + 33, "步驟①｜開戰奇襲檢定（快打慢、少打多）", F(20, True), (255, 252, 245))
    draw_revealed_counter(img, x0 + 96, y0 + 150, 96, "red", "彭德懷.webp", "紅三軍團", "6塊 · 移5")
    text_center(draw, x0 + 188, y0 + 150, "強攻", F(22, True), RED)
    draw_revealed_counter(img, x0 + 280, y0 + 150, 96, "blue", "吳奇偉.webp", "中央一縱", "6塊 · 移3")
    draw_die(draw, x0 + 408, y0 + 148, 64, 5, "red")
    T(draw, (x0 + 462, y0 + 104), "紅移 5 ＞ 藍移 3 且 6 ≤ 6 塊！", F(18, True), GREEN)
    T(draw, (x0 + 462, y0 + 136), "擲單骰得 5（5～6 奇襲成功！）", F(19, True), RED)
    T(draw, (x0 + 462, y0 + 168), "→ 守方落入近區且失首輪掩護！", F(17, False), INK)
    rounded_rect(draw, [x0 + 22, y0 + 222, x1 - 22, y1 - 18], 10, fill=GREEN_BG, outline=GREEN, width=2)
    T(draw, (x0 + 38, y0 + 238), "● 雙方各 6 塊編成「第 1 旗艦梯隊（3塊）＋ 第 2 梯隊（3塊）」。", F(17, False), INK)
    T(draw, (x0 + 38, y0 + 272), "● 因奇襲成功：紅軍在遠區（0）、藍軍被迫在近區（1），", F(17, True), GREEN)
    T(draw, (x0 + 38, y0 + 304), "  第 1 輪改由紅軍「先開火先扣藍軍木塊」，存活藍軍才還擊！", F(17, True), RED)

    # Step 2: Firepower & Critical Hit (14 -> 3 cubes!)
    x0, y0 = qx[1], qy[0]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 56], 8, fill=RED)
    text_center(draw, (x0 + x1) // 2, y0 + 33, "步驟②｜遠距開火與 ★ 致命重創實算（總和 ＝ 14！）", F(20, True), (255, 252, 245))
    T(draw, (x0 + 26, y0 + 74), "紅第 1 旗艦（遠區 0）射 藍第 1 梯隊（近區 1）→ 區號和 1（遠距：擲 2 骰）", F(17, True), INK)
    draw_die(draw, x0 + 68, y0 + 140, 56, 4, "red")
    text_center(draw, x0 + 114, y0 + 140, "＋", F(24, True), INK)
    draw_die(draw, x0 + 160, y0 + 140, 56, 5, "blue")
    T(draw, (x0 + 206, y0 + 114), "＝ 9 ＋ 木塊(＋3) ＋ 彭德懷戰術(＋2)", F(19, True), INK)
    T(draw, (x0 + 206, y0 + 146), "＝ 總和 14！（≥ 12 打 2 塊 ＋ ≥ 14 致命重創再 ＋1 塊！）", F(19, True), RED)
    rounded_rect(draw, [x0 + 24, y0 + 194, x1 - 24, y1 - 18], 10, fill=RED_BG, outline=RED, width=2)
    T(draw, (x0 + 40, y0 + 210), "★ 單發直接打掉 3 塊，瞬間全殲藍第 1 梯隊！", F(19, True), RED)
    T(draw, (x0 + 40, y0 + 244), "  ● 紅方獲重創 ＋1 分；藍方本戰後續脫離永久累計 －2！", F(17, False), INK)
    T(draw, (x0 + 40, y0 + 276), "  ● 吳奇偉旗艦自動移轉至藍第 2 梯隊；存活藍隊隨即反擊：", F(17, False), INK)
    T(draw, (x0 + 40, y0 + 308), "    藍 2 塊梯隊擲 3＋5＝8 ＋木塊2 ＋藍遠距重火器1 ＋吳奇偉2 ＝ 13 → 反打紅 2 塊！", F(16, True), BLUE)

    # Step 3: Red Close Assault Grenade
    x0, y0 = qx[0], qy[1]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=(166, 98, 16), width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 56], 8, fill=(166, 98, 16))
    text_center(draw, (x0 + x1) // 2, y0 + 33, "步驟③｜紅軍正規【近戰手榴彈穿插】（無視一切掩護！）", F(20, True), (255, 252, 245))
    rounded_rect(draw, [x0 + 22, y0 + 74, x1 - 22, y0 + 186], 10, fill=GOLD_BG, outline=BRASS, width=2)
    draw_die(draw, x0 + 70, y0 + 130, 56, 5, "red")
    text_center(draw, x0 + 114, y0 + 130, "＋", F(24, True), INK)
    draw_die(draw, x0 + 158, y0 + 130, 56, 5, "blue")
    T(draw, (x0 + 206, y0 + 96), "＝ 10 ＋ 敵慢速修正（移 3 加 ＋1）＝ 11！", F(20, True), RED)
    T(draw, (x0 + 206, y0 + 132), "→ 11 以上無視關隘／碉堡／掩護直打 2 塊！（10 打 1）", F(18, True), INK)
    c_l = [
        "● 資格：未開掩護之紅色正規梯隊（每梯隊每戰限 1 次），",
        "  位於貼近區（或林／彭／陳／羅率領於近區），且敵在近／貼近。",
        "● 敵方移動力 ≤ 2 加 ＋2、移動力 3 加 ＋1；完全無視敵掩護！",
        "★ 專剋周渾元「烏龜殼築碉」與婁山關、永久碉堡群防線！",
    ]
    cy_t = y0 + 206
    for ln in c_l:
        T(draw, (x0 + 28, cy_t), ln, F(17, False), INK)
        cy_t += 38

    # Step 4: Maneuver & Breakaway / Evasive Retreat
    x0, y0 = qx[1], qy[1]
    x1, y1 = x0 + qw, y0 + qh
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 56], 8, fill=BLUE)
    text_center(draw, (x0 + x1) // 2, y0 + 33, "步驟④｜慢速先動機動、強脫檢定與迴避撤退", F(20, True), (255, 252, 245))
    im_cov = load_marker("cover.png", 52)
    im_ev = load_marker("evasive.png", 54)
    img.paste(im_cov, (x0 + 28, y0 + 76), im_cov)
    T(draw, (x0 + 94, y0 + 76), "機動（慢速藍方先動）：藍退遠區掛【山地掩護】；紅衝入近區壓迫！", F(17, True), BLUE)
    T(draw, (x0 + 94, y0 + 106), "（開掩護使下輪敵射 －1，但自身下輪開火亦 －1 且禁近戰穿插）", F(15, False), MUTED)

    rounded_rect(draw, [x0 + 24, y0 + 144, x1 - 24, y0 + 248], 10, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, x0 + 68, y0 + 196, 48, 3, "red")
    draw_die(draw, x0 + 124, y0 + 196, 48, 4, "blue")
    T(draw, (x0 + 168, y0 + 158), "方式甲｜擲骰脫離：7 ＋全遠區2 －敵壓迫1 －慢於敵1 －重創2", F(17, True), INK)
    T(draw, (x0 + 168, y0 + 192), "＝ 5（＜ 9）→ 脫離失敗！被迫續戰第 2 輪（同格暴露友軍馳援）！", F(17, True), RED)

    rounded_rect(draw, [x0 + 24, y0 + 260, x1 - 24, y1 - 18], 10, fill=GREEN_BG, outline=GREEN, width=2)
    img.paste(im_ev, (x0 + 40, y0 + 280), im_ev)
    T(draw, (x0 + 112, y0 + 276), "方式乙｜消耗 1 枚【迴避機動】（免擲骰！）：", F(18, True), GREEN)
    T(draw, (x0 + 112, y0 + 308), "全在遠區或僅剩 1 梯隊 → 全隊安全撤出；否則先撤走 1 支遠區梯隊續戰！", F(16, False), INK)

    out = os.path.join(OUT_DIR, "fig14_battle_worked_walkthrough.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例十五：五大機場留駐癱瘓與復飛 ＋ 動態雙 1 濃霧／雙 6 山洪天象（fig15）
# ==============================================================================
def make_fig15():
    W, H = 1800, 880
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十五｜五大機場守軍攻堅留駐生命週期 ＋ 零負擔雙骰動態山區天象",
        "機場須「亮牌打贏守軍＋紅真身留駐」方停飛（離城或蓋牌即復飛）；戰略雙骰自然開出雙 1／雙 6 即觸發天象！"
    )

    # Top Row: 3-stage Airbase Lifecycle
    y0, y1 = 132, 504
    sw = 532
    sgap = 66
    sx = 36
    im_air = load_marker("air_recon.png", 64)
    im_vp = load_marker("vp_1.png", 60)

    # Stage 1: Feint (no auto-flip!)
    x0 = sx
    rounded_rect(draw, [x0, y0, x0 + sw, y1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + sw - 10, y0 + 56], 8, fill=BLUE)
    text_center(draw, x0 + sw // 2, y0 + 33, "階段①｜紅問號進機場格 → 佯攻不翻牌！", F(19, True), (255, 252, 245))
    gc1 = crop_map_svg_box(6041 - 460, 4438 - 300, 6041 + 460, 4438 + 300, sw - 40, 198)
    img.paste(gc1, (x0 + 20, y0 + 70))
    rounded_rect(draw, [x0 + 20, y0 + 70, x0 + sw - 20, y0 + 268], 8, fill=None, outline=BLUE, width=2)
    draw_q_counter(img, x0 + 170, y0 + 168, 76, "red")
    for k in range(3):
        draw_cube(draw, x0 + 310 + k * 36, y0 + 168, 28, BLUE)
    text_center(draw, x0 + sw // 2, y0 + 298, "● 紅軍問號進格絕不自動翻牌（可演佯攻貴陽）", F(17, True), INK)
    text_center(draw, x0 + sw // 2, y0 + 334, "● 3 塊藍守軍尚存 → 機場照常起降運作！", F(17, True), BLUE)
    draw_arrow(draw, x0 + sw + 6, (y0 + y1) // 2, x0 + sw + sgap - 6, (y0 + y1) // 2, fill=BRASS, width=8, head=18)

    # Stage 2: Reveal & Defeat Garrison -> +3 VP & Grounded!
    x0 = sx + sw + sgap
    rounded_rect(draw, [x0, y0, x0 + sw, y1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + sw - 10, y0 + 56], 8, fill=RED)
    text_center(draw, x0 + sw // 2, y0 + 33, "階段②｜亮牌打贏守軍且真身留駐 → 停飛＋3分！", F(18, True), (255, 252, 245))
    img.paste(gc1, (x0 + 20, y0 + 70))
    rounded_rect(draw, [x0 + 20, y0 + 70, x0 + sw - 20, y0 + 268], 8, fill=None, outline=RED, width=3)
    draw_revealed_counter(img, x0 + 166, y0 + 168, 86, "red", "彭德懷.webp", "紅軍佔領", "明牌留駐")
    im_para = load_marker("airbase_paralyzed.png", 86)
    img.paste(im_para, (x0 + 318, y0 + 124), im_para)
    text_center(draw, x0 + sw // 2, y0 + 298, "● 圍殲全滅藍守軍（且無國軍真身）首佔 ＋3 分！", F(17, True), RED)
    text_center(draw, x0 + sw // 2, y0 + 334, "● 紅明牌真身留駐城內期間，該機場持續癱瘓停飛！", F(17, False), INK)
    draw_arrow(draw, x0 + sw + 6, (y0 + y1) // 2, x0 + sw + sgap - 6, (y0 + y1) // 2, fill=BRASS, width=8, head=18)

    # Stage 3: Red leaves OR hides -> Immediately Resumes!
    x0 = sx + 2 * (sw + sgap)
    rounded_rect(draw, [x0, y0, x0 + sw, y1], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + sw - 10, y0 + 56], 8, fill=GREEN)
    text_center(draw, x0 + sw // 2, y0 + 33, "階段③｜紅真身撤離或蓋回問號 → 立刻復飛！", F(18, True), (255, 252, 245))
    img.paste(gc1, (x0 + 20, y0 + 70))
    rounded_rect(draw, [x0 + 20, y0 + 70, x0 + sw - 20, y0 + 268], 8, fill=None, outline=GREEN, width=3)
    img.paste(im_air, (x0 + 150, y0 + 136), im_air)
    draw_q_counter(img, x0 + 340, y0 + 168, 76, "red")
    rounded_rect(draw, [x0 + 106, y0 + 214, x0 + 262, y0 + 252], 6, fill=GREEN)
    text_center(draw, x0 + 184, y0 + 233, "跑道恢復起降！", F(16, True), (255, 252, 245))
    text_center(draw, x0 + sw // 2, y0 + 298, "● 紅軍一旦開走或執行【1. 隱匿佈霧】蓋回問號，", F(17, True), INK)
    text_center(draw, x0 + sw // 2, y0 + 334, "  機場即刻恢復起降（藍守軍不重生，紅可再亮牌接管）！", F(16, True), GREEN)

    # Bottom Row: Dynamic Double-1 Fog & Double-6 River Flood
    by0, by1 = 528, 848
    bw2 = 852
    # Left: Double-1 Fog
    x0 = 36
    rounded_rect(draw, [x0, by0, x0 + bw2, by1], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, by0 + 10, x0 + bw2 - 10, by0 + 58], 8, fill=BLUE)
    text_center(draw, x0 + bw2 // 2, by0 + 34, "動態天象甲｜戰略雙骰開出自然雙 1 → 【黔北濃霧停飛】", F(21, True), (255, 252, 245))
    draw_die(draw, x0 + 96, by0 + 112, 54, 1, "red")
    draw_die(draw, x0 + 164, by0 + 112, 54, 1, "blue")
    text_center(draw, x0 + 130, by0 + 158, "自然紅 1 ＋ 藍 1", F(17, True), BLUE)
    im_fog = load_marker("weather_fog.png", 104)
    img.paste(im_fog, (x0 + 78, by0 + 186), im_fog)
    w1 = [
        "● 觸發時機：偵查、空襲、伏擊、奪船、搶修、增援或奪權雙骰。",
        "● 立即效果：國軍五大機場全線停飛！",
        "  禁空軍高空偵照、禁空襲轟炸、表一空援 ＋1 暫時歸零！",
        "● 消散時機：待「下一次主動權易手」自動放晴復飛！",
    ]
    wy = by0 + 84
    for ln in w1:
        T(draw, (x0 + 244, wy), ln, F(18, False), INK)
        wy += 48

    # Right: Double-6 Flood
    x0 = 36 + bw2 + 24
    rounded_rect(draw, [x0, by0, x0 + bw2, by1], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 10, by0 + 10, x0 + bw2 - 10, by0 + 58], 8, fill=RED)
    text_center(draw, x0 + bw2 // 2, by0 + 34, "動態天象乙｜戰略雙骰開出自然雙 6 → 【赤水山洪暴漲】", F(21, True), (255, 252, 245))
    draw_die(draw, x0 + 96, by0 + 112, 54, 6, "red")
    draw_die(draw, x0 + 164, by0 + 112, 54, 6, "blue")
    text_center(draw, x0 + 130, by0 + 158, "自然紅 6 ＋ 藍 6", F(17, True), RED)
    im_flood = load_marker("weather_flood.png", 104)
    img.paste(im_flood, (x0 + 78, by0 + 186), im_flood)
    w2 = [
        "● 觸發時機：同左（若係偵查雙 6 仍照常觸發天然雙六必中！）。",
        "● 立即效果①：下一次無橋涉渡赤水河之單骰強制 －1（最低 1）！",
        "● 立即效果②：若地圖上現有紅軍臨時浮橋，當場沖毀 1 座！",
        "● 消散時機：待完成下一次赤水河無橋涉水後自動解除！",
    ]
    wy = by0 + 84
    for ln in w2:
        T(draw, (x0 + 244, wy), ln, F(18, False), INK)
        wy += 48

    out = os.path.join(OUT_DIR, "fig15_airbase_and_weather.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

# ==============================================================================
# 圖例十六：新手上桌連續四動真實版圖實戰演練（fig16）
# ==============================================================================
def make_fig16():
    W, H = 1800, 1020
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十六｜新手上桌連續四動真實版圖實戰演練（土城—茅台—魯班場—婁山關—遵義）",
        "四連環實景一次串起：三步驟拆堆佯攻交權 → 佈哨保權 → 空偵中計爭權 → 【9. 主動翻牌】＋【1. 隱匿佈霧】保權二連擊！"
    )

    qw, qh = 852, 422
    qx = [34, 34 + qw + 28]
    qy = [132, 132 + qh + 24]
    # Shared map box covering 1505 Tucheng, 1507 Maotai, 1607 Lubanchang, 1707 Loushan, 1708 Zunyi
    msx0, msy0, msw, msh = 5160, 1840, 1820, 1820
    map_w, map_h = 372, 336

    def paste_panel_map(x0, y0):
        mc = crop_map_svg_box(msx0, msy0, msx0 + msw, msy0 + msh, map_w, map_h)
        img.paste(mc, (x0 + 18, y0 + 68))
        rounded_rect(draw, [x0 + 18, y0 + 68, x0 + 18 + map_w, y0 + 68 + map_h], 8, fill=None, outline=BRASS, width=3)
        def mp(mx, my):
            return (int(x0 + 18 + (mx - msx0) * (map_w / msw)), int(y0 + 68 + (my - msy0) * (map_h / msh)))
        return mp

    # Panel 1: Move 1 Red 3-step split-stack feint -> Handover
    x0, y0 = qx[0], qy[0]
    rounded_rect(draw, [x0, y0, x0 + qw, y0 + qh], 14, fill=CARD, outline=RED, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + qw - 10, y0 + 56], 8, fill=RED)
    text_center(draw, x0 + qw // 2, y0 + 33, "第一動｜紅方【2. 行軍移動】：拆堆佯攻 → 移交主動權", F(20, True), (255, 252, 245))
    mp = paste_panel_map(x0, y0)
    p_tu = mp(5683, 2165)  # 1505 土城
    p_mt = mp(5683, 2991)  # 1507 茅台
    p_lb = mp(6041, 3198)  # 1607 魯班場
    p_ls = mp(6399, 2991)  # 1707 婁山關
    p_zy = mp(6399, 3405)  # 1708 遵義
    draw_q_counter(img, p_mt[0] - 10, p_mt[1], 44, "red")
    draw_arrow(draw, p_mt[0] + 16, p_mt[1] + 8, p_lb[0] - 18, p_lb[1] - 6, fill=RED, width=6, head=14)
    draw_q_counter(img, p_lb[0] - 8, p_lb[1] - 8, 44, "red", glow=(244, 210, 139))
    draw_q_counter(img, p_lb[0] + 12, p_lb[1] + 10, 44, "red", glow=(244, 210, 139))
    draw_q_counter(img, p_tu[0], p_tu[1], 44, "red", glow=(64, 180, 106))
    draw_arrow(draw, p_tu[0], p_tu[1] - 14, p_tu[0] - 34, p_tu[1] - 42, fill=GREEN, width=5, head=12)
    tx = x0 + 408
    l1 = [
        "① 宣告未暴露「1 塊輕裝支隊」",
        "   → 全體紅問號獲 7 點高速！",
        "② 茅台 3 枚中只勾 2 枚（1 留原地）",
        "   ＋同時勾選 1505 土城 1 枚！",
        "③ 茅台 2 枚強制成疊推進魯班場；",
        "   土城 1 枚異格獨立向北佯攻！",
        "★ 移動完畢 → 無條件移交主動權給藍方！",
    ]
    ty = y0 + 78
    for ln in l1:
        T(draw, (tx, ty), ln, F(17, True if ln.startswith("★") else False), RED if ln.startswith("★") else INK)
        ty += 45

    # Panel 2: Move 2 Blue Scout on Empty Hex -> Keep Initiative!
    x0, y0 = qx[1], qy[0]
    rounded_rect(draw, [x0, y0, x0 + qw, y0 + qh], 14, fill=CARD, outline=BLUE, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + qw - 10, y0 + 56], 8, fill=BLUE)
    text_center(draw, x0 + qw // 2, y0 + 33, "第二動｜藍方【7-1. 偵察兵】：空地卡點 → 保留主動權！", F(20, True), (255, 252, 245))
    mp = paste_panel_map(x0, y0)
    p_lb = mp(6041, 3198)
    p_ls = mp(6399, 2991)
    p_zy = mp(6399, 3405)
    draw_q_counter(img, p_lb[0] - 8, p_lb[1] - 8, 44, "red")
    draw_q_counter(img, p_lb[0] + 12, p_lb[1] + 10, 44, "red")
    draw_q_counter(img, p_zy[0], p_zy[1], 48, "blue")
    im_sk = load_marker("scout_kmt.png", 52)
    img.paste(im_sk, (p_ls[0] - 26, p_ls[1] - 26), im_sk)
    draw_arrow(draw, p_zy[0], p_zy[1] - 26, p_ls[0], p_ls[1] + 24, fill=BLUE, width=6, head=14)
    tx = x0 + 408
    l2 = [
        "● 藍方接管主動權，見遵義藍軍",
        "  2 格內之 1707 婁山關無人駐守，",
        "  先派 1 枚藍偵察兵潛伏卡關！",
        "● 因目標格內並無紅方問號，",
        "  潛伏佈哨直接【保留主動權】！",
        "● 日後紅問號只要踩進婁山關",
        "  便自動掛上【情報】標記！",
        "★ 藍方不交權，立即接打第三動！",
    ]
    ty = y0 + 76
    for ln in l2:
        T(draw, (tx, ty), ln, F(17, True if ln.startswith("★") else False), BLUE if ln.startswith("★") else INK)
        ty += 40

    # Panel 3: Move 3 Blue Air Recon hits 11+ BUT Blank Decoy -> VforI Red steals!
    x0, y0 = qx[0], qy[1]
    rounded_rect(draw, [x0, y0, x0 + qw, y0 + qh], 14, fill=CARD, outline=(166, 108, 16), width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + qw - 10, y0 + 56], 8, fill=(166, 108, 16))
    text_center(draw, x0 + qw // 2, y0 + 33, "第三動｜藍方空偵 11+ 卻中空白計 → 爭權遭紅搶權！", F(20, True), (255, 252, 245))
    mp = paste_panel_map(x0, y0)
    p_lb = mp(6041, 3198)
    draw_q_counter(img, p_lb[0] - 12, p_lb[1] - 8, 46, "red")
    draw_q_counter(img, p_lb[0] + 18, p_lb[1] + 10, 46, "red", "空白")
    draw.line([(p_lb[0], p_lb[1] - 8), (p_lb[0] + 36, p_lb[1] + 28)], fill=RED, width=5)
    im_air = load_marker("air_recon.png", 50)
    img.paste(im_air, (p_lb[0] - 25, p_lb[1] + 42), im_air)
    tx = x0 + 408
    T(draw, (tx, y0 + 74), "貴陽機場起飛表二空偵魯班場：", F(18, True), INK)
    draw_die(draw, tx + 32, y0 + 128, 44, 4, "red")
    draw_die(draw, tx + 86, y0 + 128, 44, 5, "blue")
    T(draw, (tx + 120, y0 + 114), "＋2(2敵問號) ＝ 11！", F(19, True), BLUE)
    T(draw, (tx, y0 + 168), "→ 翻開竟是【空白疑兵】！", F(18, True), RED)
    T(draw, (tx, y0 + 202), "  紅方將此空白自由歸入紅一儲備！", F(16, False), INK)
    T(draw, (tx, y0 + 236), "→ 翻空白不得保權，強制【爭權】：", F(18, True), (156, 92, 12))
    draw_die(draw, tx + 42, y0 + 292, 48, 5, "red")
    text_center(draw, tx + 96, y0 + 292, "對", F(20, True), INK)
    draw_die(draw, tx + 150, y0 + 292, 48, 3, "blue")
    T(draw, (tx + 190, y0 + 278), "紅 5 ＞ 藍 3！", F(20, True), RED)
    T(draw, (tx, y0 + 340), "★ 紅方反手搶回【主動權】！", F(19, True), RED)

    # Panel 4: Move 4 Red Active Flip (9) + Hide & Fog (1) double keep!
    x0, y0 = qx[1], qy[1]
    rounded_rect(draw, [x0, y0, x0 + qw, y0 + qh], 14, fill=CARD, outline=GREEN, width=3)
    rounded_rect(draw, [x0 + 10, y0 + 10, x0 + qw - 10, y0 + 56], 8, fill=GREEN)
    text_center(draw, x0 + qw // 2, y0 + 33, "第四動｜紅方【9. 主動翻牌】＋【1. 隱匿佈霧】保權二連擊！", F(19, True), (255, 252, 245))
    mp = paste_panel_map(x0, y0)
    p_tu = mp(5683, 2165)
    p_zy = mp(6399, 3405)
    draw_q_counter(img, p_tu[0], p_tu[1], 48, "red", "示牌空")
    draw_arrow(draw, p_tu[0] + 18, p_tu[1] + 22, p_zy[0] - 24, p_zy[1] - 24, fill=BLUE, width=6, head=14)
    draw_q_counter(img, p_zy[0] - 12, p_zy[1] - 6, 48, "red", glow=(64, 180, 106))
    draw_q_counter(img, p_zy[0] + 14, p_zy[1] + 12, 48, "red", glow=(64, 180, 106))
    tx = x0 + 408
    l4 = [
        "① 紅三軍團在遵義暴露且儲備 0：",
        "   先發動【9. 主動翻牌】公開翻開",
        "   土城閒置空白示牌撤離地圖，",
        "   歸入紅三軍團本隊儲備（1/1）！",
        "   → 保留主動權（不觸發檢定）！",
        "② 緊接發動【1. 隱匿佈霧】：",
        "   紅三軍團蓋回問號並帶上剛補齊的",
        "   1 枚空白洗混 → 依舊保留主動權！",
    ]
    ty = y0 + 76
    for ln in l4:
        T(draw, (tx, ty), ln, F(17, True if "保留主動權" in ln else False), GREEN if "保留主動權" in ln else INK)
        ty += 40

    out = os.path.join(OUT_DIR, "fig16_four_action_walkthrough.png")
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("Saved:", out)

if __name__ == "__main__":
    make_fig01()
    make_fig02()
    make_fig03()
    make_fig04()
    make_fig05()
    make_fig06()
    make_fig07()
    make_fig08()
    make_fig09()
    make_fig10()
    make_fig11()
    make_fig12()
    make_fig13()
    make_fig14()
    make_fig15()
    make_fig16()
    print("ALL 16 RULEBOOK DIAGRAMS VERIFIED ZERO MISSING GLYPHS!")
