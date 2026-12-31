#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式規則書與圖解手冊 — 十六張直式護眼大字實戰圖例生成器（v4.8 護眼大字全面翻新版）
設計規範（直式 A4 滿寬列印 186mm = 527pt，零高度壓縮）：
  - 統一畫布寬度 W = 1600（218 DPI，1px = 0.3294pt），高寬比嚴守 H / W <= 1.28（H <= 2048）
  - 嚴格字級底線：assert size >= 26（實印 >= 8.6pt）；標準說明正文 29~32px（9.6~10.5pt）；
    卡片標題 34~36px（11.2~11.9pt）；圖例主標 42~44px（13.8~14.5pt）
  - 內建中文避頭點自動換行、邊界溢位檢查與逐字型缺字檢查，純繁體中文、零英文縮寫！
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
OUT_DIR = os.path.join(ASSETS, "rulebook")
os.makedirs(OUT_DIR, exist_ok=True)

FONT_SERIF = "/System/Library/Fonts/Supplemental/Songti.ttc"
FONT_SANS = "/System/Library/Fonts/STHeiti Medium.ttc"
FONT_SANS_LIGHT = "/System/Library/Fonts/STHeiti Light.ttc"

W = 1600
MIN_FONT_PX = 26
FORBIDDEN_LATIN_RE = re.compile(r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|SVG|JPG|CSS|DPI|vs)\b", re.I)
NO_START_PUNCT = set("，。、；：！？）」』】》〉〕％‰·—…")

_font_cache = {}
_miss_cache = {}

def F(size, bold=True, serif=False):
    if size < MIN_FONT_PX:
        raise ValueError(f"字級 {size}px 低於護眼底線 {MIN_FONT_PX}px（8.6pt）！")
    key = (size, bold, serif)
    if key not in _font_cache:
        if serif:
            try:
                idx = 2 if bold else 7  # Songti TC Bold / Regular
                _font_cache[key] = ImageFont.truetype(FONT_SERIF, size, index=idx)
            except Exception:
                _font_cache[key] = ImageFont.truetype(FONT_SERIF, size, index=0)
        else:
            path = FONT_SANS if bold else FONT_SANS_LIGHT
            _font_cache[key] = ImageFont.truetype(path, size, index=0)
    return _font_cache[key]

def verify_text(font, text):
    if FORBIDDEN_LATIN_RE.search(text):
        raise ValueError(f"偵測到禁用英文縮寫：{text}")
    fid = id(font)
    if fid not in _miss_cache:
        _miss_cache[fid] = bytes(font.getmask("\ue000"))
    miss = _miss_cache[fid]
    for ch in text:
        if ch in " \n\t":
            continue
        b = bytes(font.getmask(ch))
        if not b or b == miss:
            raise ValueError(f"MISSING GLYPH: {repr(ch)} U+{ord(ch):04X} in {text}")

def T(draw, xy, txt, font, fill):
    verify_text(font, txt)
    draw.text(xy, txt, font=font, fill=fill)

def text_w(draw, txt, font):
    bb = draw.textbbox((0, 0), txt, font=font)
    return bb[2] - bb[0]

def text_center(draw, cx, cy, txt, font, fill, max_w=None):
    verify_text(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    if max_w is not None and tw > max_w + 4:
        raise ValueError(f"置中文字超寬 ({tw}px > {max_w}px): {txt}")
    draw.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), txt, font=font, fill=fill)

def wrap_lines(draw, txt, font, max_w):
    """精準依像素寬度自動換行（中文避頭點，保留顯式換行與縮排）。"""
    out = []
    for para in txt.split("\n"):
        if not para:
            out.append("")
            continue
        cur = ""
        for ch in para:
            test = cur + ch
            if cur and text_w(draw, test, font) > max_w:
                if ch in NO_START_PUNCT and len(cur) > 1:
                    # 避頭點：將前一個字與標點一起帶到下一行
                    out.append(cur[:-1])
                    cur = cur[-1] + ch
                else:
                    out.append(cur)
                    cur = ch.lstrip(" ") if ch == " " else ch
            else:
                cur = test
        if cur:
            out.append(cur)
    return out

def draw_wrapped(draw, x, y, max_w, txt, font, fill, line_h=None, max_y=None):
    lines = wrap_lines(draw, txt, font, max_w)
    if line_h is None:
        bb = draw.textbbox((0, 0), "測", font=font)
        line_h = int((bb[3] - bb[1]) * 1.38)
    cy = y
    for ln in lines:
        T(draw, (x, cy), ln, font, fill)
        cy += line_h
    if max_y is not None and cy - (line_h - font.size) > max_y + 4:
        raise ValueError(f"文字溢位超底 (end_y={cy} > max_y={max_y}): {txt[:40]}")
    return cy

def draw_bullets(draw, x, y, max_w, bullets, font, default_fill, line_h=None, para_gap=10, max_y=None):
    """繪製項目清單，支援 (text, color, bold_font_or_None) 或純字串。"""
    cy = y
    for item in bullets:
        if isinstance(item, tuple):
            txt = item[0]
            col = item[1]
            fnt = item[2] if len(item) > 2 and item[2] is not None else font
        else:
            txt, col, fnt = item, default_fill, font
        lh = line_h if line_h is not None else int(fnt.size * 1.36)
        cy = draw_wrapped(draw, x, cy, max_w, txt, fnt, col, line_h=lh, max_y=max_y)
        cy += para_gap
    return cy

# Palette
BG = (249, 244, 234)
CARD = (255, 252, 246)
INK = (32, 23, 15)
MUTED = (88, 74, 58)
BRASS = (178, 128, 40)
BRASS_LIGHT = (244, 210, 139)
BORDER = (208, 188, 154)
RED = (162, 34, 28)
RED_BG = (252, 237, 234)
BLUE = (28, 72, 128)
BLUE_BG = (233, 242, 252)
BLACK_G = (42, 42, 46)
GREEN = (30, 114, 62)
GREEN_BG = (232, 247, 237)
GOLD_BG = (253, 245, 224)
AMBER = (158, 96, 14)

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
    iw, ih = img.size
    assert ih / iw <= 1.29, f"高寬比超限 ({iw}x{ih}, ratio={ih/iw:.2f} > 1.29)"
    rounded_rect(draw, [6, 6, iw - 7, ih - 7], 18, fill=BG, outline=BRASS, width=4)
    rounded_rect(draw, [22, 20, iw - 22, 134], 12, fill=(44, 31, 20), outline=BRASS, width=3)
    # Auto-fit title between 42 and 36 so it never clips
    tf_sz = 42
    while tf_sz > 34 and text_w(draw, title, F(tf_sz, True, True)) > iw - 92:
        tf_sz -= 2
    T(draw, (44, 30), title, F(tf_sz, True, True), (252, 228, 170))
    sf_sz = 28
    while sf_sz > 26 and text_w(draw, subtitle, F(sf_sz, False)) > iw - 92:
        sf_sz -= 1
    T(draw, (44, 86), subtitle, F(sf_sz, False), (232, 218, 194))
    return draw

def draw_panel(draw, x0, y0, x1, y1, title, col, title_size=33):
    rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=col, width=3)
    hdr_h = 62
    rounded_rect(draw, [x0 + 10, y0 + 10, x1 - 10, y0 + 10 + hdr_h], 10, fill=col)
    ts = title_size
    while ts > 28 and text_w(draw, title, F(ts, True)) > (x1 - x0 - 44):
        ts -= 1
    text_center(draw, (x0 + x1) // 2, y0 + 10 + hdr_h // 2, title, F(ts, True), (255, 252, 245))
    return y0 + 10 + hdr_h + 14

def draw_die(draw, cx, cy, size, val, color="red"):
    r = size // 2
    fill = (178, 36, 30) if color == "red" else (30, 78, 146)
    edge = (248, 226, 180)
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], max(8, size // 5), fill=fill, outline=edge, width=3)
    pip_r = max(4, size // 10)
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

def draw_num_die(draw, cx, cy, size, val, col, dropped=False):
    r = size // 2
    fill = (164, 158, 148) if dropped else ((178, 36, 30) if col == "red" else (30, 78, 146))
    edge = (110, 102, 92) if dropped else (246, 224, 178)
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 8, fill=fill, outline=edge, width=3)
    text_center(draw, cx, cy, str(val), F(max(26, int(size * 0.56)), True), (235, 230, 224) if dropped else (255, 252, 245))
    if dropped:
        draw.line([(cx - r + 4, cy - r + 4), (cx + r - 4, cy + r - 4)], fill=(70, 24, 18), width=4)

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
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 14, fill=fill, outline=glow or edge, width=6 if glow else 4)
    rounded_rect(draw, [cx - r + 7, cy - r + 7, cx + r - 7, cy + r - 7], 9, fill=None, outline=edge, width=2)
    T(draw, (cx - r + 11, cy - r + 8), emb, F(max(26, size // 5)), ink)
    q_y = cy - int(size * 0.10) if peek_text else cy - 2
    text_center(draw, cx, q_y, "？", F(max(30, int(size * (0.44 if peek_text else 0.56))), True, True), ink)
    if portrait_file:
        pr = load_portrait(portrait_file, max(34, int(size * 0.34)))
        mask = Image.new("L", pr.size, 0)
        ImageDraw.Draw(mask).ellipse([0, 0, pr.size[0], pr.size[1]], fill=255)
        px = cx + r - pr.size[0] - 8
        py = cy - r + 8
        draw.ellipse([px - 2, py - 2, px + pr.size[0] + 2, py + pr.size[1] + 2], fill=(244, 210, 139))
        img.paste(pr, (px, py), mask)
    if peek_text:
        bar_h = max(32, int(size * 0.28))
        bar_fill = (224, 170, 56) if peek_text.startswith("真") else (38, 32, 26)
        bar_ink = (28, 18, 8) if peek_text.startswith("真") else (238, 228, 210)
        rounded_rect(draw, [cx - r + 6, cy + r - bar_h - 6, cx + r - 6, cy + r - 6], 6, fill=bar_fill)
        text_center(draw, cx, cy + r - bar_h // 2 - 6, peek_text, F(26, True), bar_ink)
    if intel:
        rounded_rect(draw, [cx + r - 64, cy - r - 14, cx + r + 12, cy - r + 24], 8, fill=(255, 193, 72), outline=(44, 26, 8), width=3)
        text_center(draw, cx + r - 26, cy - r + 5, "情報", F(26, True), (32, 18, 4))

def draw_revealed_counter(img, cx, cy, size, color_key, portrait_file, name, cubes_txt, glow=None):
    draw = ImageDraw.Draw(img)
    fills = {"red": (152, 32, 26), "black": (36, 36, 40), "blue": (28, 66, 118), "white": (236, 226, 206)}
    inks = {"red": (255, 246, 232), "black": (250, 242, 225), "blue": (245, 250, 255), "white": (32, 24, 16)}
    fill = fills[color_key]
    ink = inks[color_key]
    r = size // 2
    rounded_rect(draw, [cx - r + 5, cy - r + 6, cx + r + 5, cy + r + 6], 16, fill=(40, 30, 20, 95))
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 16, fill=fill, outline=glow or BRASS_LIGHT, width=6 if glow else 4)
    p_sz = int(size * 0.48)
    pr = load_portrait(portrait_file, p_sz)
    px = cx - p_sz // 2
    py = cy - r + 8
    img.paste(pr, (px, py), pr)
    draw.rectangle([px, py, px + p_sz, py + p_sz], outline=BRASS_LIGHT, width=2)
    text_center(draw, cx, cy + r - 48, name, F(26, True), ink)
    text_center(draw, cx, cy + r - 18, cubes_txt, F(26, False), BRASS_LIGHT if color_key != "white" else (112, 66, 18))

def draw_arrow(draw, x1, y1, x2, y2, fill=BRASS, width=8, head=22):
    draw.line([(x1, y1), (x2, y2)], fill=fill, width=width)
    ang = math.atan2(y2 - y1, x2 - x1)
    p1 = (x2 - head * math.cos(ang - 0.45), y2 - head * math.sin(ang - 0.45))
    p2 = (x2 - head * math.cos(ang + 0.45), y2 - head * math.sin(ang + 0.45))
    draw.polygon([(x2, y2), p1, p2], fill=fill)

def draw_cube(draw, cx, cy, sz, fill, outline=(255, 255, 255)):
    r = sz // 2
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], 5, fill=fill, outline=outline, width=2)

def save_fig(img, fname):
    out = os.path.join(OUT_DIR, fname)
    img.convert("RGB").save(out, "PNG", optimize=True)
    print(f"Saved: {out} ({img.size[0]}x{img.size[1]})")

# ==============================================================================
# 圖例一：四色雙面問號算子構造與問號配額一覽（2×2 大字直式）
# ==============================================================================
def make_fig01():
    H = 1820
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例一｜四色雙面問號算子構造與問號配額一覽",
        "未暴露部隊以同色無編號「？」朝上，異色絕不互通；翻開背面才揭曉真身或空白疑兵"
    )

    cols = [
        ("red",   "★ 紅色｜紅軍正規縱隊", "上限 5 支 · 每塊 1,000 人", "林彪.webp",   "紅一軍團", "8塊·移4", "11+塊：1 枚｜6~10塊：2 枚\n5 塊以下：3 枚（含真身 1）"),
        ("black", "◆ 黑色｜紅方游擊隊",   "上限 2 支 · 每塊 300 人",   "徐策.webp",   "川南游擊", "4塊·移6", "上限 4 塊 · 山地一律 1 點\n固定 4 個問號（1 真＋3 空）"),
        ("blue",  "● 藍色｜中央軍正規縱隊","上限 3 支 · 每塊 3,000 人", "吳奇偉.webp", "中央一縱", "10塊·移3", "11+塊：1 枚｜6~10塊：2 枚\n5 塊以下：3 枚（含真身 1）"),
        ("white", "▲ 白色｜地方軍閥＆保安團","合限 6 支 · 保安限 1 支", "王家烈.webp", "黔軍主力", "6塊·移3", "軍閥依塊數（1／2／3 枚）\n地方保安團（≤4塊）固定 4 枚"),
    ]

    cw, ch = 758, 700
    gx, gy = 28, 26
    for i, (ck, title, sub, port, uname, ustat, quota_txt) in enumerate(cols):
        r, c = divmod(i, 2)
        x0 = 28 + c * (cw + gx)
        y0 = 154 + r * (ch + gy)
        x1, y1 = x0 + cw, y0 + ch
        bar_c = {"red": RED, "black": BLACK_G, "blue": BLUE, "white": (122, 102, 74)}[ck]
        rounded_rect(draw, [x0, y0, x1, y1], 14, fill=CARD, outline=bar_c, width=3)
        rounded_rect(draw, [x0 + 12, y0 + 12, x1 - 12, y0 + 106], 10, fill=bar_c)
        text_center(draw, (x0 + x1) // 2, y0 + 44, title, F(34, True), (255, 252, 245))
        text_center(draw, (x0 + x1) // 2, y0 + 84, sub, F(26, False), (242, 230, 206))

        # Left: Front ? ; Arrow ; Middle: Real ; Right: Blank
        text_center(draw, x0 + 124, y0 + 144, "正面：迷霧問號", F(26, True), MUTED)
        draw_q_counter(img, x0 + 124, y0 + 270, 174, ck)

        draw_arrow(draw, x0 + 228, y0 + 270, x0 + 286, y0 + 270, fill=BRASS, width=9, head=22)
        text_center(draw, x0 + 256, y0 + 226, "翻面", F(26, True), BRASS)

        text_center(draw, x0 + 402, y0 + 144, "背面：真實縱隊", F(26, True), RED if ck in ("red", "black") else BLUE)
        draw_revealed_counter(img, x0 + 402, y0 + 270, 184, ck, port, uname, ustat)

        text_center(draw, x0 + 622, y0 + 144, "背面：空白疑兵", F(26, True), MUTED)
        cx_r, cy_r, rr = x0 + 622, y0 + 270, 92
        rounded_rect(draw, [cx_r - rr + 5, cy_r - rr + 6, cx_r + rr + 5, cy_r + rr + 6], 16, fill=(40, 30, 20, 75))
        rounded_rect(draw, [cx_r - rr, cy_r - rr, cx_r + rr, cy_r + rr], 16, fill=(244, 238, 226), outline=(170, 152, 122), width=4)
        rounded_rect(draw, [cx_r - rr + 10, cy_r - rr + 10, cx_r + rr - 10, cy_r + rr - 10], 10, fill=None, outline=(196, 180, 154), width=2)
        text_center(draw, cx_r, cy_r - 22, "空 白", F(40, True, True), (128, 108, 84))
        text_center(draw, cx_r, cy_r + 32, "疑兵誘餌", F(28, True), (140, 122, 98))

        # Quota Box
        rounded_rect(draw, [x0 + 20, y0 + 402, x1 - 20, y1 - 20], 12, fill=GOLD_BG, outline=BRASS, width=2)
        qlines = quota_txt.split("\n")
        text_center(draw, (x0 + x1) // 2, y0 + 452, "【問號配額與儲備上限】", F(28, True), MUTED)
        text_center(draw, (x0 + x1) // 2, y0 + 516, qlines[0], F(31, True), INK)
        text_center(draw, (x0 + x1) // 2, y0 + 584, qlines[1], F(31, True), RED if ck in ("red", "black") else BLUE)

    # Bottom core rule bar
    rounded_rect(draw, [28, 1606, W - 28, H - 26], 14, fill=(44, 31, 20), outline=BRASS, width=3)
    text_center(draw, W // 2, 1666, "核心鐵律：單方場上存活縱隊總限 8 支｜同色問號外觀完全一致（敵全盲）", F(32, True), (252, 228, 170))
    text_center(draw, W // 2, 1732, "黑游擊不可冒充紅正規、白保安團不可冒充藍中央｜問號總額度皆含 1 枚真身", F(29, False), (236, 222, 198))
    save_fig(img, "fig01_four_color_counters.png")

# ==============================================================================
# 圖例二：遊戲怎麼進行？非輪流【主動權】四步驟循環（fig09，2×2 順時針循環）
# ==============================================================================
def make_fig09():
    H = 1660
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例二｜遊戲怎麼進行？非輪流【主動權】四步驟循環圖解",
        "沒有固定回合、不是你一動我一動！整場對局繞著一枚「主動權」標記循環連打至終局"
    )

    im_init = load_marker("initiative.png", 92)
    im_tally = load_marker("tally.png", 86)
    im_ev = load_marker("evasive.png", 86)
    im_vp = load_marker("vp_1.png", 92)

    cw, ch = 720, 620
    # Positions: 0=top-left, 1=top-right, 2=bot-right, 3=bot-left (clockwise!)
    pos = [
        (36, 156),
        (W - 36 - cw, 156),
        (W - 36 - cw, 854),
        (36, 854),
    ]
    specs = [
        ("步驟一｜開局鋪盤與暗置問號", AMBER, GOLD_BG, [
            "1. 依劇本擺好地圖標記與五大機場預設藍軍守軍木塊（3 或 2 塊）。",
            "2. 雙方暗置四色問號算子洗混。",
            "3. 【主動權】交先手方，失敗計數歸零。",
        ]),
        ("步驟二｜主動方擇一執行行動", RED, RED_BG, [
            "握有【主動權】者自九大核心行動任選 1 項執行（可先開將領主動特技）：",
            "佈霧、行軍、整編、偵查、圍殲、空軍、斥候、宣告、主動翻牌。",
        ]),
        ("步驟三｜結算該行動主動權結尾", BLUE, BLUE_BG, [
            "● 保權：免骰直接回步驟二連打！",
            "● 移交：無條件換邊且失敗計數歸零。",
            "● 奪權：敵選棄權領迴避，或兩骰 ≥ 9。",
            "● 爭權：強制單骰對拚，平手原方保權。",
        ]),
        ("步驟四｜即時檢核勝負與終局", GREEN, GREEN_BG, [
            "● 毛澤東或蔣中正縱隊全滅立即勝負！",
            "● 一方場上存活縱隊歸零立即結算。",
            "● 達成該劇本專屬勝利條件即完勝；若未終局，回到步驟二續戰！",
        ]),
    ]

    for i, ((x0, y0), (title, col, bgc, bullets)) in enumerate(zip(pos, specs)):
        x1, y1 = x0 + cw, y0 + ch
        cy_top = draw_panel(draw, x0, y0, x1, y1, title, col, 33)
        # Visual box
        vy0, vy1 = cy_top, cy_top + 150
        rounded_rect(draw, [x0 + 20, vy0, x1 - 20, vy1], 12, fill=bgc, outline=col, width=2)
        cx, vcy = (x0 + x1) // 2, (vy0 + vy1) // 2
        if i == 0:
            draw_q_counter(img, cx - 200, vcy, 108, "red")
            draw_q_counter(img, cx - 70, vcy, 108, "blue")
            img.paste(im_init, (cx + 28, vcy - 46), im_init)
            img.paste(im_tally, (cx + 148, vcy - 43), im_tally)
        elif i == 1:
            img.paste(im_init, (cx - 230, vcy - 46), im_init)
            draw_arrow(draw, cx - 122, vcy, cx - 44, vcy, fill=RED, width=9, head=22)
            draw_q_counter(img, cx + 32, vcy, 114, "red", "真·紅一", "林彪.webp")
            rounded_rect(draw, [cx + 114, vcy - 42, cx + 266, vcy + 42], 12, fill=RED)
            text_center(draw, cx + 190, vcy, "九大行動", F(30, True), (255, 252, 245))
        elif i == 2:
            draw_die(draw, cx - 220, vcy, 72, 5, "red")
            draw_die(draw, cx - 134, vcy, 72, 4, "blue")
            img.paste(im_ev, (cx - 60, vcy - 43), im_ev)
            img.paste(im_tally, (cx + 46, vcy - 43), im_tally)
            rounded_rect(draw, [cx + 148, vcy - 40, cx + 308, vcy + 40], 10, fill=BLUE)
            text_center(draw, cx + 228, vcy, "四種結尾", F(29, True), (255, 252, 245))
        else:
            img.paste(im_vp, (cx - 220, vcy - 46), im_vp)
            text_center(draw, cx + 66, vcy - 24, "統帥覆滅／縱隊歸零", F(31, True), RED)
            text_center(draw, cx + 66, vcy + 26, "或達成劇本目標即勝出！", F(30, True), GREEN)

        draw_bullets(draw, x0 + 26, vy1 + 20, cw - 52, bullets, F(29, False), INK, line_h=41, para_gap=10, max_y=y1 - 12)

    # Arrows connecting clockwise cycle: 1 -> 2 -> 3 -> 4 -> 2!
    draw_arrow(draw, 36 + cw + 6, 156 + ch // 2, W - 36 - cw - 6, 156 + ch // 2, fill=BRASS, width=11, head=26)
    draw_arrow(draw, W - 36 - cw // 2, 156 + ch + 6, W - 36 - cw // 2, 854 - 6, fill=BRASS, width=11, head=26)
    draw_arrow(draw, W - 36 - cw - 6, 854 + ch // 2, 36 + cw + 6, 854 + ch // 2, fill=BRASS, width=11, head=26)
    # Return loop arrow from Step 4 top-right corner diagonally/cleanly to Step 2 bottom-left!
    draw_arrow(draw, 36 + cw - 30, 854 - 6, W - 36 - cw + 30, 156 + ch + 6, fill=RED, width=10, head=26)
    rounded_rect(draw, [W // 2 - 220, 782, W // 2 + 220, 842], 12, fill=(44, 31, 20), outline=BRASS, width=3)
    text_center(draw, W // 2, 812, "未終局 → 主動方續打步驟二！", F(29, True), (252, 228, 170))

    rounded_rect(draw, [36, 1506, W - 36, H - 28], 12, fill=GOLD_BG, outline=BRASS, width=3)
    text_center(draw, W // 2, 1568, "聯動提醒：主動權每換邊一次，黔北濃霧自動放晴；累計易手每滿 3 輪，紅軍自動重整 1 次【二局破密】！", F(28, True), INK)
    save_fig(img, "fig09_game_loop_flow.png")

# ==============================================================================
# 圖例三：全套 28 款實體戰場標記圖鑑、五大機場守軍與斷橋搶修（fig08）
# ==============================================================================
def make_fig08():
    H = 2040
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例三｜全套 28 款實體戰場標記圖鑑、機場守軍與斷橋搶修",
        "所有版圖、工程、天象、野戰與將領標記均採高辨識統一插畫呈現，一圖查清全部功能"
    )

    markers_spec = [
        ("initiative.png",        "主動權",     "標示目前\n連續行動方"),
        ("tally.png",             "失敗計數",   "奪權／爭權\n加值累計"),
        ("evasive.png",           "迴避機動",   "搶權加值\n或野戰脫離"),
        ("intel.png",             "情報標記",   "偵查＋2且\n可遠距掃雷"),
        ("vp_1.png",              "勝利分",     "戰損木塊與\n斬將計分"),
        ("scout_red.png",         "紅偵察兵",   "上限4枚·過境\n掛情報偵＋1"),
        ("scout_kmt.png",         "藍偵察兵",   "上限4枚·過境\n掛情報偵＋1"),
        ("rv.png",                "會合點",     "紅真身亮牌\n啟動要點"),
        ("militia.png",           "民團封鎖",   "紅過境掛情報\n奪船−1"),
        ("fort.png",              "永久碉堡",   "上限6處·守軍\n首輪掩護−1"),
        ("zhaxi.png",             "扎西整編",   "1206 亮牌\n卸除輜重"),
        ("boats.png",             "已奪渡船",   "打通★封江\n渡口1點過江"),
        ("broken_bridge.png",     "斷橋斷渡",   "上限4處·雙方\n全面禁行"),
        ("pontoon.png",           "工兵浮橋",   "上限3座·赤水\n固定1點通行"),
        ("garrison.png",          "機場守軍",   "大城3小城2\n城防−1不動"),
        ("airbase_paralyzed.png", "紅控停飛",   "紅真身留駐\n癱瘓該機場"),
        ("recruited_town.png",    "城鎮已補",   "擴紅／整補\n每鎮限1次"),
        ("baggage.png",           "大搬家",     "紅軍未整編\n移動鎖2點"),
        ("air_recon.png",         "空軍偵照",   "五機場3格\n遠距空偵轟炸"),
        ("weather_fog.png",       "黔北濃霧",   "自然雙1觸發\n空軍暫停飛"),
        ("weather_flood.png",     "赤水山洪",   "自然雙6觸發\n涉水−1沖橋"),
        ("cover.png",             "山地掩護",   "野戰施放\n敵命中−1"),
        ("battle_round.png",      "交戰輪次",   "野戰板1至3\n輪次軌追蹤"),
        ("crit_damage.png",       "致命重創",   "野戰脫離\n累計罰值−2"),
        ("target_lock.png",       "標定射界",   "第2輪起連射\n同目標＋1"),
        ("grenade_used.png",      "穿插已用",   "紅正規手榴彈\n每梯隊限1次"),
        ("leader_kia.png",        "將領陣亡",   "一骰兩用\n戰死加2分"),
        ("skill_used.png",        "特技已用",   "記錄將領主動\n特技剩餘次"),
    ]

    # 4 cols x 7 rows horizontal cards: huge 104px marker on left + 30px title + 26px 2-line desc on right!
    mw, mh = 376, 128
    gx, gy = 14, 10
    mx0, my0 = 26, 150
    for idx, (fname, mtitle, mdesc) in enumerate(markers_spec):
        row, col = divmod(idx, 4)
        x0 = mx0 + col * (mw + gx)
        y0 = my0 + row * (mh + gy)
        rounded_rect(draw, [x0, y0, x0 + mw, y0 + mh], 12, fill=CARD, outline=BORDER, width=2)
        im_m = load_marker(fname, 104)
        img.paste(im_m, (x0 + 10, y0 + 12), im_m)
        tx = x0 + 124
        T(draw, (tx, y0 + 14), mtitle, F(30, True), INK)
        dl = mdesc.split("\n")
        T(draw, (tx, y0 + 56), dl[0], F(26, False), MUTED)
        if len(dl) > 1:
            T(draw, (tx, y0 + 88), dl[1], F(26, False), MUTED)

    # Bottom 2 spacious panels: y = 1134..2016 (882px tall!)
    py0, py1 = 1134, 2016
    pw = 764

    # Left: Five Airbases & Blue Garrison
    lx0, lx1 = 26, 26 + pw
    cy = draw_panel(draw, lx0, py0, lx1, py1, "★ 五大史實機場預設藍軍守軍與留駐癱瘓", BLUE, 31)
    gcrop = crop_map_svg_box(6041 - 480, 4438 - 350, 6041 + 480, 4438 + 350, 310, 226)
    img.paste(gcrop, (lx0 + 20, cy))
    rounded_rect(draw, [lx0 + 20, cy, lx0 + 330, cy + 226], 10, fill=None, outline=BLUE, width=3)
    for ox in (-36, 0, 36):
        draw_cube(draw, lx0 + 175 + ox, cy + 152, 30, (36, 108, 206), (255, 255, 255))
    rounded_rect(draw, [lx0 + 52, cy + 178, lx0 + 298, cy + 216], 8, fill=(24, 52, 96), outline=BRASS_LIGHT, width=2)
    text_center(draw, lx0 + 175, cy + 197, "貴陽警備團 3 塊", F(26, True), (255, 248, 232))

    # Right of map crop: key bullets
    draw_bullets(draw, lx0 + 348, cy + 2, 396, [
        ("① 明牌守軍不動", BLUE, F(29, True)),
        "首輪城防 −1、不佔編制、不計戰損分數。",
        ("② 進格不自動翻牌", RED, F(29, True)),
        "紅問號可演佯攻，欲奪城須亮牌圍殲！",
    ], F(27, False), INK, line_h=36, para_gap=6, max_y=cy + 240)

    # Middle explanation
    draw_bullets(draw, lx0 + 24, cy + 276, pw - 48, [
        ("③ 擊潰守軍且紅明牌真身留駐始癱瘓停飛：", BLUE, F(29, True)),
        "紅軍一旦撤離該城或蓋回問號，機場即刻恢復起降（守軍不重生，紅可再亮牌接管）。",
    ], F(28, False), INK, line_h=38, para_gap=8, max_y=py1 - 242)

    # 5 Airbases bar at bottom
    rounded_rect(draw, [lx0 + 20, py1 - 230, lx1 - 20, py1 - 20], 12, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, (lx0 + lx1) // 2, py1 - 196, "五大史實機場開局藍軍守軍木塊一覽", F(29, True), BLUE)
    ab_list = [("重慶", "1602", 3), ("貴陽", "1610", 3), ("昆明", "0515", 3), ("瀘州", "1304", 2), ("宜賓", "1104", 2)]
    ab_w = 132
    ab_x = lx0 + 36
    for nm, hx, cnt in ab_list:
        rounded_rect(draw, [ab_x, py1 - 166, ab_x + ab_w, py1 - 36], 10, fill=CARD, outline=BLUE, width=2)
        text_center(draw, ab_x + ab_w // 2, py1 - 140, nm, F(28, True), INK)
        text_center(draw, ab_x + ab_w // 2, py1 - 108, hx, F(26, False), MUTED)
        for k in range(cnt):
            ox = (k - (cnt - 1) / 2) * 32
            draw_cube(draw, int(ab_x + ab_w // 2 + ox), py1 - 64, 24, (36, 108, 206), (255, 255, 255))
        ab_x += ab_w + 10

    # Right: Historical Broken Bridge & Engineer Repair
    rx0, rx1 = W - 26 - pw, W - 26
    cy = draw_panel(draw, rx0, py0, rx1, py1, "★ 史實「斷橋斷渡」（限 4 處）與工兵搶修", RED, 31)
    wcrop = crop_map_svg_box(6397.5 - 480, 3642.2 - 350, 6397.5 + 480, 3642.2 + 350, 310, 226)
    img.paste(wcrop, (rx0 + 20, cy))
    rounded_rect(draw, [rx0 + 20, cy, rx0 + 330, cy + 226], 10, fill=None, outline=RED, width=3)
    bb_big = load_marker("broken_bridge.png", 104)
    img.paste(bb_big, (rx0 + 175 - 52, cy + 100 - 52), bb_big)
    rounded_rect(draw, [rx0 + 44, cy + 178, rx0 + 306, cy + 216], 8, fill=(72, 22, 16), outline=BRASS_LIGHT, width=2)
    text_center(draw, rx0 + 175, cy + 197, "精準落位於橋渡座標", F(26, True), (255, 248, 232))

    draw_bullets(draw, rx0 + 348, cy + 2, 396, [
        ("① 破壞橋渡（整編）", RED, F(29, True)),
        "相鄰完好橋渡亮牌破壞，同步焚船（奪權）。",
        ("② 全面禁行禁奪船", RED, F(29, True)),
        "全圖上限 4 處，雙方嚴禁跨越或直接奪船！",
    ], F(27, False), INK, line_h=36, para_gap=6, max_y=cy + 240)

    draw_bullets(draw, rx0 + 24, cy + 276, pw - 48, [
        ("③ 工兵搶修斷橋／復渡（防鎖死）：", GREEN, F(29, True)),
        "任一方相鄰斷橋亮牌擲兩顆六面骰：達標撤除斷橋由對手奪權，失敗直接移交主動權！",
    ], F(28, False), INK, line_h=38, para_gap=8, max_y=py1 - 242)

    rounded_rect(draw, [rx0 + 20, py1 - 230, rx1 - 20, py1 - 20], 12, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, (rx0 + rx1) // 2, py1 - 196, "工兵搶修斷橋擲骰門檻（兩顆六面骰）", F(29, True), INK)
    # Two threshold cards side by side
    rounded_rect(draw, [rx0 + 36, py1 - 166, rx0 + 374, py1 - 36], 10, fill=CARD, outline=GREEN, width=2)
    draw_die(draw, rx0 + 82, py1 - 102, 54, 3, "red")
    draw_die(draw, rx0 + 144, py1 - 102, 54, 3, "blue")
    T(draw, (rx0 + 186, py1 - 144), "赤水河／陳賡", F(27, True), GREEN)
    T(draw, (rx0 + 186, py1 - 96), "合計 ≥ 6 搶通", F(28, True), INK)

    rounded_rect(draw, [rx0 + 390, py1 - 166, rx1 - 36, py1 - 36], 10, fill=CARD, outline=RED, width=2)
    draw_die(draw, rx0 + 436, py1 - 102, 54, 4, "red")
    draw_die(draw, rx0 + 498, py1 - 102, 54, 4, "blue")
    T(draw, (rx0 + 540, py1 - 144), "烏江等六大江", F(27, True), RED)
    T(draw, (rx0 + 540, py1 - 96), "合計 ≥ 8 搶通", F(28, True), INK)

    save_fig(img, "fig08_markers_and_specials.png")

# ==============================================================================
# 圖例四：非輪流【主動權】四種結尾機制總覽（fig06，2×2 大字格）
# ==============================================================================
def make_fig06():
    H = 1980
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例四｜非輪流【主動權】四種結尾機制總覽",
        "握有主動權者可連續執行行動，務必分清保權、移交、奪權與爭權的觸發與結算差異！"
    )

    im_init = load_marker("initiative.png", 92)
    im_ev = load_marker("evasive.png", 86)
    im_ta = load_marker("tally.png", 86)

    cards = [
        (GREEN, GREEN_BG, "① 保留主動權（保權 · 100%）", "no_dice_keep", [
            ("判定方式：", GREEN, F(30, True)),
            "不擲骰，原主動方直接繼續執行下一個行動！失敗計數與迴避皆無變動。",
            ("主要觸發行動：", GREEN, F(30, True)),
            "● 【1. 隱匿佈霧】、【9. 主動翻牌（真身／空白）】",
            "● 偵查 11 以上翻出敵方真實縱隊",
            "● 空地佈設偵察兵、拆臨時浮橋、多數將領特技",
        ]),
        (RED, RED_BG, "② 移交主動權（直接交權 · 0%）", "handover", [
            ("判定方式：", RED, F(30, True)),
            "不擲骰、無條件立即換邊！失敗計數歸零（不領迴避），兼令濃霧放晴、滿 3 輪重整二局破密。",
            ("主要觸發行動：", RED, F(30, True)),
            "● 【2. 行軍移動】全部單位走完",
            "● 奇襲奪船、工兵搶修或調用增援未達門檻",
            "● 主動讓出主動權",
        ]),
        (AMBER, GOLD_BG, "③ 奪取主動權（奪權 · 72.2% 保權）", "si", [
            ("非主動方單方面二選一：", AMBER, F(30, True)),
            "甲、放棄奪權 → 不擲骰，實領 ＋1 迴避標記，計數不變。\n乙、兩骰＋失敗計數＋耗迴避 ≥ 9 搶權歸零；≤ 8 失敗計數 ＋1！",
            ("主要觸發行動：", AMBER, F(30, True)),
            "● 偵查 7～8（掛情報）或 ≤ 6（先＋1計數再奪權）",
            "● 偵察兵踩敵、空軍空襲、【8. 亮牌宣告】",
            "● 奪船／搶修／增援成、扎西、斷橋、架橋、築碉、整補",
        ]),
        (BLUE, BLUE_BG, "④ 爭奪主動權（爭權 · 58.3% 保權）", "vfori", [
            ("強制雙方對擲（禁改領迴避！）：", BLUE, F(30, True)),
            "紅藍各擲 1 骰，非主動方加上失敗計數與（可選）耗迴避；嚴格大於（＞）始搶權歸零，平手原方保權且計數 ＋1！",
            ("主要觸發行動：", BLUE, F(30, True)),
            "● 【3-1. 拆分縱隊】、【3-2. 合併調撥】",
            "● 偵查 9～10 翻牌，或偵查 11+ 卻翻出空白疑兵！",
            "● 【7-2. 黑游擊隊伏擊】、【5. 山地野戰】結束",
        ]),
    ]

    cw, ch = 760, 886
    gx, gy = 24, 24
    for i, (col, bgc, title, mode, bullets) in enumerate(cards):
        r, c = divmod(i, 2)
        x0 = 28 + c * (cw + gx)
        y0 = 154 + r * (ch + gy)
        x1, y1 = x0 + cw, y0 + ch
        cy = draw_panel(draw, x0, y0, x1, y1, title, col, 32)

        vy0, vy1 = cy, cy + 160
        rounded_rect(draw, [x0 + 20, vy0, x1 - 20, vy1], 12, fill=bgc, outline=col, width=2)
        cx, vcy = (x0 + x1) // 2, (vy0 + vy1) // 2
        if mode == "no_dice_keep":
            img.paste(im_init, (cx - 190, vcy - 46), im_init)
            draw_arrow(draw, cx - 78, vcy, cx + 28, vcy, fill=GREEN, width=10, head=24)
            rounded_rect(draw, [cx + 42, vcy - 38, cx + 236, vcy + 38], 10, fill=GREEN)
            text_center(draw, cx + 139, vcy, "免骰直接連打", F(29, True), (255, 252, 245))
        elif mode == "handover":
            img.paste(im_init, (cx - 210, vcy - 46), im_init)
            draw_arrow(draw, cx - 102, vcy, cx - 14, vcy, fill=RED, width=10, head=24)
            img.paste(im_ta, (cx + 2, vcy - 43), im_ta)
            rounded_rect(draw, [cx + 104, vcy - 38, cx + 276, vcy + 38], 10, fill=RED)
            text_center(draw, cx + 190, vcy, "換邊計數歸零", F(28, True), (255, 252, 245))
        elif mode == "si":
            draw_die(draw, cx - 234, vcy - 18, 66, 5, "red")
            draw_die(draw, cx - 156, vcy - 18, 66, 4, "blue")
            text_center(draw, cx - 195, vcy + 46, "兩骰 ≥ 9 搶權", F(27, True), AMBER)
            text_center(draw, cx - 44, vcy, "或", F(34, True), INK)
            img.paste(im_ev, (cx + 12, vcy - 44), im_ev)
            text_center(draw, cx + 216, vcy - 20, "放棄不擲骰", F(28, True), AMBER)
            text_center(draw, cx + 216, vcy + 24, "實領 ＋1 迴避", F(28, True), GREEN)
        else:
            draw_die(draw, cx - 178, vcy - 16, 72, 4, "red")
            text_center(draw, cx - 64, vcy - 16, "對決", F(32, True), BLUE)
            draw_die(draw, cx + 48, vcy - 16, 72, 4, "blue")
            text_center(draw, cx + 186, vcy - 16, "＋計數/迴避", F(27, True), BLUE)
            text_center(draw, cx, vcy + 48, "非主動方須嚴格大於（＞）始搶權，平手原方保權！", F(27, True), BLUE)

        draw_bullets(draw, x0 + 24, vy1 + 18, cw - 48, bullets, F(28, False), INK, line_h=39, para_gap=10, max_y=y1 - 14)

    save_fig(img, "fig06_initiative_four_endings.png")

# ==============================================================================
# 圖例五：【主動權】三組實戰擲骰示範（fig10，三層橫向寬卡）
# ==============================================================================
def make_fig10():
    H = 1920
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例五｜【主動權】三組實戰擲骰示範：放棄領迴避 · 山霧衝 9 · 爭權平手",
        "看懂失敗計數與迴避標記（普通 ＋1 ／ 山霧格 ＋2）如何在關鍵時刻左右戰場節奏！"
    )

    im_ev = load_marker("evasive.png", 96)
    im_ta = load_marker("tally.png", 92)

    bh = 556
    bgap = 26
    y_starts = [154, 154 + bh + bgap, 154 + 2 * (bh + bgap)]

    # Band 1: Decline SI -> +1 Evasive
    y0, y1 = y_starts[0], y_starts[0] + bh
    cy = draw_panel(draw, 28, y0, W - 28, y1, "示範甲｜奪權時選擇「放棄奪權」穩領 ＋1 迴避標記", AMBER, 33)
    rounded_rect(draw, [50, cy, 740, y1 - 24], 12, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, 395, cy + 44, "失敗計數 ＝ 0（硬擲奪權成功率僅 27.8%）", F(28, True), INK)
    img.paste(im_ta, (94, cy + 114), im_ta)
    text_center(draw, 140, cy + 236, "計數 0", F(28, True), MUTED)
    draw_arrow(draw, 214, cy + 160, 322, cy + 160, fill=AMBER, width=10, head=24)
    text_center(draw, 268, cy + 118, "放棄不骰", F(28, True), AMBER)
    img.paste(im_ev, (346, cy + 112), im_ev)
    text_center(draw, 394, cy + 236, "實領 ＋1 迴避", F(28, True), GREEN)
    draw_q_counter(img, 606, cy + 168, 134, "red", "真·紅一", "林彪.webp")
    rounded_rect(draw, [82, cy + 286, 708, y1 - 44], 10, fill=CARD, outline=AMBER, width=2)
    text_center(draw, 395, cy + 332, "結果：紅一軍團獲得 ＋1 枚迴避標記，計數維持 0", F(28, True), AMBER)
    text_center(draw, 395, cy + 374, "藍方繼續保有主動權（紅方絕非白白讓權！）", F(27, False), MUTED)

    draw_bullets(draw, 768, cy + 14, W - 820, [
        "● 情境：藍方偵查擲出 7 點掛上情報，輪到紅方決定是否發動奪權。",
        "● 紅方見目前失敗計數為 0，判斷硬拚不易過 9，果斷選擇「放棄奪權」先存迴避資源！",
        ("★ 戰術價值：", GREEN, F(30, True)),
        "這枚迴避日後只要紅一軍團進入山霧格，奪權時就能翻倍換 ＋2；或在遭圍殲時免擲骰安全撤離遠區梯隊！",
    ], F(29, False), INK, line_h=44, para_gap=14, max_y=y1 - 18)

    # Band 2: Fog Evasive (+2) + Tally (+1) -> 9!
    y0, y1 = y_starts[1], y_starts[1] + bh
    cy = draw_panel(draw, 28, y0, W - 28, y1, "示範乙｜山霧耗迴避（＋2）強行奪權衝 9 翻盤！", RED, 33)
    rounded_rect(draw, [50, cy, 740, y1 - 24], 12, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, 118, cy + 114, 78, 2, "red")
    text_center(draw, 180, cy + 114, "＋", F(34, True), INK)
    draw_die(draw, 242, cy + 114, 78, 4, "blue")
    text_center(draw, 308, cy + 114, "＋", F(34, True), INK)
    img.paste(im_ta, (342, cy + 68), im_ta)
    text_center(draw, 388, cy + 188, "計數 ＋1", F(27, True), RED)
    text_center(draw, 464, cy + 114, "＋", F(34, True), INK)
    img.paste(im_ev, (496, cy + 66), im_ev)
    text_center(draw, 544, cy + 188, "山霧 ＋2", F(27, True), BLUE)
    text_center(draw, 668, cy + 114, "＝ 9！", F(40, True, True), RED)
    rounded_rect(draw, [82, cy + 250, 708, y1 - 44], 10, fill=RED)
    text_center(draw, 395, cy + 296, "2 ＋ 4 ＋ 1 ＋ 2 ＝ 9（達 9 成功！）", F(31, True), (255, 252, 245))
    text_center(draw, 395, cy + 344, "紅方當場搶走【主動權】並將計數歸零！", F(29, True), (255, 236, 194))

    draw_bullets(draw, 768, cy + 14, W - 820, [
        "● 情境：藍方再次偵查撲空，依規則失敗計數先由 0 升至 1，再由紅方決定是否奪權。",
        "● 紅一軍團此刻正身處山霧格，紅方消耗迴避標記享山霧雙倍加值 ＋2！",
        ("★ 立即連鎖效應：", RED, F(30, True)),
        "奪權達 9 搶過主動權，失敗計數即刻歸零；若場上原有「黔北濃霧停飛」亦於主動權換邊瞬間自動放晴！",
    ], F(29, False), INK, line_h=44, para_gap=14, max_y=y1 - 18)

    # Band 3: VforI Tie -> Active Keeps!
    y0, y1 = y_starts[2], y_starts[2] + bh
    cy = draw_panel(draw, 28, y0, W - 28, y1, "示範丙｜爭權強制單骰對拚（平手由原主動方保權！）", BLUE, 33)
    rounded_rect(draw, [50, cy, 740, y1 - 24], 12, fill=BLUE_BG, outline=BLUE, width=2)
    text_center(draw, 190, cy + 44, "主動方（紅）", F(30, True), RED)
    draw_die(draw, 190, cy + 132, 86, 5, "red")
    text_center(draw, 190, cy + 206, "總計 ＝ 5", F(30, True), RED)

    text_center(draw, 395, cy + 132, "平手！", F(38, True, True), BLUE)

    text_center(draw, 586, cy + 44, "非主動方（藍）", F(30, True), BLUE)
    draw_die(draw, 530, cy + 132, 86, 4, "blue")
    text_center(draw, 636, cy + 132, "＋ 1 ＝ 5", F(32, True), BLUE)
    text_center(draw, 586, cy + 206, "（藍骰 4 ＋ 計數 1）", F(26, False), MUTED)

    rounded_rect(draw, [82, cy + 258, 708, y1 - 44], 10, fill=BLUE)
    text_center(draw, 395, cy + 302, "非主動方須「嚴格大於」始搶權！", F(30, True), (255, 252, 245))
    text_center(draw, 395, cy + 348, "5 比 5 平手 → 原主動方紅方保權（計數 ＋1）", F(28, True), (255, 236, 194))

    draw_bullets(draw, 768, cy + 14, W - 820, [
        "● 情境：紅方執行【3-1. 拆分縱隊】強制進入雙方爭權（爭權不可放棄領迴避）。",
        "● 紅擲單骰 5、藍擲單骰 4 加失敗計數 1 合計 5，雙方戰平。",
        ("★ 平手結算與連打：", BLUE, F(30, True)),
        "平手由原主動方（紅方）穩保主動權，失敗計數由 1 升至 2；紅方隨即趁熱連打【1. 隱匿佈霧】蓋牌！",
    ], F(29, False), INK, line_h=44, para_gap=14, max_y=y1 - 18)

    save_fig(img, "fig10_initiative_examples.png")

# ==============================================================================
# 圖例六：地形高程、公路、六大江渡口、赤水河與史實機場實景圖解（fig02）
# ==============================================================================
def make_fig02():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例六｜地形高程、公路、六大江渡口、赤水河與機場實景圖解",
        "取自真實戰場版圖（土城—太平渡—婁山關—遵義—烏江渡—貴陽），一圖看清全部地形標示"
    )

    # Top: Full-width spacious map crop! (1544 x 910)
    bx, by, bw, bh = 28, 150, W - 56, 910
    src_h = 2640
    src_w = int(src_h * (bw / bh))
    cx_src, cy_src = 6020, 3420
    sx0, sy0 = cx_src - src_w // 2, cy_src - src_h // 2
    crop = crop_map_svg_box(sx0, sy0, sx0 + src_w, sy0 + src_h, bw, bh)
    img.paste(crop, (bx, by))
    rounded_rect(draw, [bx, by, bx + bw, by + bh], 12, fill=None, outline=BRASS, width=4)

    def m2p(mx, my):
        return (int(bx + (mx - sx0) * (bw / src_w)), int(by + (my - sy0) * (bh / src_h)))

    wx, wy = m2p(6397.5, 3642.2)
    bb = load_marker("broken_bridge.png", 86)
    img.paste(bb, (wx - 43, wy - 43), bb)

    gx, gy = m2p(6041, 4438)
    for ox in (-38, 0, 38):
        draw_cube(draw, gx + ox, gy + 50, 30, (36, 108, 206), (255, 255, 255))
    rounded_rect(draw, [gx - 108, gy + 74, gx + 108, gy + 112], 8, fill=(24, 52, 96), outline=BRASS_LIGHT, width=2)
    text_center(draw, gx, gy + 93, "預設守軍 3 塊", F(26, True), (255, 248, 232))

    mx_mt, my_mt = m2p(5683, 2991)
    draw_q_counter(img, mx_mt - 26, my_mt - 14, 72, "red")
    draw_q_counter(img, mx_mt + 24, my_mt + 12, 72, "red")
    sc_x, sc_y = m2p(6041, 3198)
    sc_red = load_marker("scout_red.png", 68)
    img.paste(sc_red, (sc_x + 28, sc_y + 18), sc_red)

    pins = [
        ("①", m2p(5527, 2669), (-86, -56), RED),
        ("②", m2p(6399, 2991), (86, -56),  AMBER),
        ("③", m2p(5683, 2991), (-96, 56),  RED),
        ("④", m2p(6397, 3642), (104, 10),  (186, 36, 28)),
        ("⑤", m2p(6041, 4438), (-118, -32), BLUE),
        ("⑥", m2p(5325, 2785), (-106, -34), GREEN),
    ]
    for sym, (px, py), (dx, dy), col in pins:
        ox, oy = px + dx, py + dy
        draw.line([(ox, oy), (px, py)], fill=(38, 26, 16), width=8)
        draw.line([(ox, oy), (px, py)], fill=(255, 245, 210), width=4)
        draw.ellipse([ox - 30, oy - 30, ox + 30, oy + 30], fill=col, outline=(255, 246, 224), width=4)
        text_center(draw, ox, oy, sym, F(34, True), (255, 252, 244))

    # Bottom: 2 cols x 3 rows spacious legend cards (760 x 284 each!)
    items = [
        ("① 赤水河橋渡與無橋涉水", RED,
         "● 經橋樑、渡口、浮橋跨河固定耗 1 點。\n● 赤水河無橋涉水改擲 1 顆六面骰決定本組移動上限！"),
        ("② 公路與險要關隘（婁山關）", AMBER,
         "● 高度變化或山峰：無路 2 點、沿公路減半 1 點（游擊／保安團 1 點）。\n● 關隘野戰守方首輪額外掩護 −1！"),
        ("③ 同格算子與偵察兵標記", RED,
         "● 多枚同色問號疊格可壓低敵偵查修正（封頂 −3）。\n● 敵問號踩進我方偵察兵格即自動掛【情報（＋2）】！"),
        ("④ 六大江禁越與斷橋斷渡", (186, 36, 28),
         "● 長江、金沙江、烏江、岷江、沱江、嘉陵江無橋禁越。\n● 擺放【斷橋斷渡】全面禁行（限 4 處），須工兵搶修！"),
        ("⑤ 五大國軍機場與藍守軍", BLUE,
         "● 重慶／貴陽／昆明駐 3 塊；瀘州／宜賓駐 2 塊藍木塊。\n● 3 格內支援空偵空襲；紅軍亮牌全殲並留駐始停飛！"),
        ("⑥ 平地公路與山霧格", GREEN,
         "● 同高程平地（0～3 級）：無路 1 點、沿公路 0.5 點。\n● 山霧格普通偵查 −1 且禁空軍，表三滲透無視山霧！"),
    ]
    cw, ch = 760, 284
    gx, gy = 24, 18
    for idx, (title, col, txt) in enumerate(items):
        r, c = divmod(idx, 2)
        x0 = 28 + c * (cw + gx)
        y0 = 1084 + r * (ch + gy)
        cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, title, col, 31)
        draw_wrapped(draw, x0 + 22, cy + 2, cw - 44, txt, F(28, False), INK, line_h=39, max_y=y0 + ch - 12)

    save_fig(img, "fig02_terrain_and_rivers.png")

# ==============================================================================
# 圖例七：逐步六角格移動耗費、六大江禁越與赤水河無橋涉水（fig11）
# ==============================================================================
def make_fig11():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例七｜逐步移動耗費（0.5／1／2 點）、大江禁越與赤水河涉水",
        "取自真實川黔版圖（古藺—茅台—婁山關—遵義—烏江渡—息烽），實測每一步耗點與涉水單骰！"
    )

    bx, by, bw, bh = 28, 150, W - 56, 870
    src_w = 2360
    src_h = int(src_w * (bh / bw))
    sx0, sy0 = 4780, 2630
    crop = crop_map_svg_box(sx0, sy0, sx0 + src_w, sy0 + src_h, bw, bh)
    img.paste(crop, (bx, by))
    rounded_rect(draw, [bx, by, bx + bw, by + bh], 12, fill=None, outline=BRASS, width=4)

    def m2p(mx, my):
        return (int(bx + (mx - sx0) * (bw / src_w)), int(by + (my - sy0) * (bh / src_h)))

    def badge_edge(p1, p2, label, bg_col, offset=(0, 0)):
        mx = (p1[0] + p2[0]) // 2 + offset[0]
        my = (p1[1] + p2[1]) // 2 + offset[1]
        draw_arrow(draw, p1[0], p1[1], p2[0], p2[1], fill=bg_col, width=9, head=22)
        tw = text_w(draw, label, F(28, True)) + 30
        rounded_rect(draw, [mx - tw // 2, my - 24, mx + tw // 2, my + 24], 10, fill=bg_col, outline=(255, 248, 232), width=3)
        text_center(draw, mx, my, label, F(28, True), (255, 252, 245))

    p_1707 = m2p(6399, 2991)
    p_1708 = m2p(6399, 3405)
    p_1709 = m2p(6399, 3818)
    p_1608 = m2p(6041, 3611)
    p_1507 = m2p(5683, 2991)
    p_1508 = m2p(5683, 3405)
    p_1406 = m2p(5325, 2785)
    p_1407 = m2p(5325, 3198)

    badge_edge((p_1707[0], p_1707[1] + 34), (p_1708[0], p_1708[1] - 34), "公路平地 0.5", GREEN, (124, 0))
    badge_edge((p_1708[0], p_1708[1] + 34), (p_1709[0], p_1709[1] - 34), "烏江渡橋 1", BLUE, (116, 0))

    draw.line([p_1608, p_1709], fill=RED, width=8)
    mx_i, my_i = (p_1608[0] + p_1709[0]) // 2, (p_1608[1] + p_1709[1]) // 2
    rounded_rect(draw, [mx_i - 94, my_i - 24, mx_i + 94, my_i + 24], 10, fill=RED, outline=(255, 248, 232), width=3)
    text_center(draw, mx_i, my_i, "× 大江禁越", F(28, True), (255, 252, 245))

    badge_edge((p_1507[0], p_1507[1] + 34), (p_1508[0], p_1508[1] - 34), "無路變高 2", AMBER, (110, 0))
    badge_edge((p_1406[0], p_1406[1] + 34), (p_1407[0], p_1407[1] - 34), "無橋涉水擲骰", RED, (-126, 0))

    sc_k = load_marker("scout_kmt.png", 74)
    img.paste(sc_k, (p_1608[0] - 37, p_1608[1] - 37), sc_k)
    rounded_rect(draw, [p_1608[0] - 110, p_1608[1] - 84, p_1608[0] + 110, p_1608[1] - 42], 8, fill=BLUE, outline=BRASS_LIGHT, width=2)
    text_center(draw, p_1608[0], p_1608[1] - 63, "踩入即掛情報！", F(26, True), (255, 250, 240))

    draw_q_counter(img, p_1406[0], p_1406[1] - 14, 72, "red")
    draw_q_counter(img, p_1707[0], p_1707[1] - 14, 72, "red")
    draw_q_counter(img, p_1507[0], p_1507[1] - 14, 72, "black")

    # Bottom 2 columns: y = 1042..1976 (934px tall)
    # Left col: Box 1 (step costs) + Box 3 (pass-through intel)
    lx0, lx1 = 28, 774
    cy = draw_panel(draw, lx0, 1042, lx1, 1656, "一、地圖四種典型步進耗點解析", GREEN, 32)
    draw_bullets(draw, lx0 + 24, cy + 4, lx1 - lx0 - 48, [
        ("● 婁山關(2級) → 遵義(2級) 沿公路：", INK, F(29, True)),
        ("  同高程平地沿公路減半，僅耗 0.5 點！", GREEN, F(28, True)),
        ("● 遵義(2級) → 息烽(2級) 經烏江渡：", INK, F(29, True)),
        ("  完好橋渡直接覆蓋地形，一律固定 1 點！", BLUE, F(28, True)),
        ("● 茅台(2級) → 打鼓新場(3級) 無公路：", INK, F(29, True)),
        ("  高低差無路耗 2 點（黑游擊／保安團 1 點）！", AMBER, F(28, True)),
        ("● 1608 → 息烽 烏江無橋河段：", INK, F(29, True)),
        ("  六大江無橋雙方嚴禁跨越（紅叉阻絕）！", RED, F(28, True)),
    ], F(28, False), INK, line_h=38, para_gap=10, max_y=1646)

    rounded_rect(draw, [lx0, 1678, lx1, 1976], 14, fill=GOLD_BG, outline=BRASS, width=3)
    T(draw, (lx0 + 24, 1698), "三、行軍過境自動掛上【情報】標記", F(31, True), INK)
    im_int = load_marker("intel.png", 98)
    img.paste(im_int, (lx0 + 26, 1762), im_int)
    draw_wrapped(draw, lx0 + 144, 1756, lx1 - lx0 - 168,
                 "任何未翻開問號踏入（含路過或停留）敵方偵察兵格，或紅問號踏入民團封鎖格，確認移動後立即自動掛上【情報（＋2）】！",
                 F(28, False), INK, line_h=40, max_y=1964)

    # Right col: Box 2 Chishui Unbridged 1d6
    rx0, rx1 = 798, W - 28
    cy = draw_panel(draw, rx0, 1042, rx1, 1976, "二、赤水河無橋涉水單骰判定（古藺 → 1407）", RED, 31)
    cy = draw_wrapped(draw, rx0 + 24, cy + 4, rx1 - rx0 - 48,
                      "情境：紅軍宣告 6 點移動力，已先行軍耗 2 點，今欲跨無橋赤水河段（每組每輪首次涉水擲 1 顆單骰）：",
                      F(29, True), INK, line_h=42)

    # Case A
    ca_y0, ca_y1 = cy + 16, cy + 362
    rounded_rect(draw, [rx0 + 22, ca_y0, rx1 - 22, ca_y1], 12, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, rx0 + 86, ca_y0 + 86, 78, 2, "red")
    T(draw, (rx0 + 146, ca_y0 + 22), "情況甲｜涉水擲出 2 點", F(31, True), RED)
    T(draw, (rx0 + 146, ca_y0 + 68), "（本輪有效上限縮為 2！）", F(28, True), RED)
    draw_wrapped(draw, rx0 + 44, ca_y0 + 146, rx1 - rx0 - 88,
                 "原本已耗 2 點 ＋ 涉水步 1 點 ＝ 3 點 ＞ 上限 2 點！\n→ 河水湍急超支，本步涉水遭阻擋無法渡河！",
                 F(29, False), INK, line_h=42, max_y=ca_y1 - 12)

    # Case B
    cb_y0, cb_y1 = ca_y1 + 22, 1954
    rounded_rect(draw, [rx0 + 22, cb_y0, rx1 - 22, cb_y1], 12, fill=GREEN_BG, outline=GREEN, width=2)
    draw_die(draw, rx0 + 86, cb_y0 + 86, 78, 6, "red")
    T(draw, (rx0 + 146, cb_y0 + 22), "情況乙｜涉水擲出 6 點", F(31, True), GREEN)
    T(draw, (rx0 + 146, cb_y0 + 68), "（取較小值，上限仍為 6！）", F(28, True), GREEN)
    draw_wrapped(draw, rx0 + 44, cb_y0 + 146, rx1 - rx0 - 88,
                 "已耗 2 ＋ 涉水步 1 ＝ 3 ≤ 6，成功涉渡至 1407，尚餘 3 點移動力可繼續推進！（遇山洪時單骰 −1 最低 1）",
                 F(29, False), INK, line_h=42, max_y=cb_y1 - 12)

    save_fig(img, "fig11_hex_movement_and_chishui.png")

# ==============================================================================
# 圖例八：同色全真身暴露清場、分隊空白儲備欄與【9. 主動翻牌】（fig05）
# ==============================================================================
def make_fig05():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例八｜同色全真身暴露清場、分隊空白儲備與【9. 主動翻牌】",
        "唯有該色全部存活真身同時暴露才清光該色空白（異色不動）；蓋牌嚴格僅動用本隊儲備！"
    )

    # Row 1: Two side-by-side cards (760 x 560 each)
    cw = 760
    cy = draw_panel(draw, 28, 150, 28 + cw, 710, "情況甲｜僅翻 1 支紅真身（紅九仍隱匿）→ 不清場！", (126, 86, 40), 30)
    draw_revealed_counter(img, 124, cy + 84, 134, "red", "林彪.webp", "紅一軍團", "剛被偵破")
    draw_q_counter(img, 276, cy + 84, 118, "red", "空白疑兵")
    draw_q_counter(img, 412, cy + 84, 118, "red", "真·紅九", "羅炳輝.webp")
    draw_q_counter(img, 586, cy + 84, 118, "black", "真·游擊", "徐策.webp")
    draw_bullets(draw, 50, cy + 178, cw - 44, [
        ("★ 場上紅色空白全部保留原位，絕不自動收回！", GREEN, F(29, True)),
        "● 紅一軍團此刻「本隊儲備」為 0，若立刻蓋牌只能孤身蓋回 1 枚，絕不可抽走地圖上其他空白！",
    ], F(28, False), INK, line_h=40, para_gap=10, max_y=700)

    rx0 = W - 28 - cw
    cy = draw_panel(draw, rx0, 150, W - 28, 710, "情況乙｜全部存活紅真身同時暴露 → 紅迷霧全清！", RED, 30)
    draw_revealed_counter(img, rx0 + 96, cy + 84, 126, "red", "林彪.webp", "紅一軍團", "暴露中")
    draw_revealed_counter(img, rx0 + 236, cy + 84, 126, "red", "羅炳輝.webp", "紅九軍團", "剛暴露！")
    bx = rx0 + 378
    draw_q_counter(img, bx, cy + 84, 110, "red", "撤空")
    draw.line([(bx - 46, cy + 36), (bx + 46, cy + 132)], fill=RED, width=8)
    draw.line([(bx + 46, cy + 36), (bx - 46, cy + 132)], fill=RED, width=8)
    rounded_rect(draw, [rx0 + 466, cy + 10, W - 44, cy + 178], 12, fill=GREEN_BG, outline=GREEN, width=3)
    draw_q_counter(img, rx0 + 536, cy + 78, 102, "black", "游擊")
    draw_q_counter(img, rx0 + 654, cy + 78, 102, "black", "空×3")
    text_center(draw, rx0 + 595, cy + 154, "黑游擊毫無波及！", F(26, True), GREEN)
    draw_bullets(draw, rx0 + 22, cy + 194, cw - 44, [
        ("★ 全部紅空白一次撤離地圖，填回紅方各存活隊儲備！", RED, F(29, True)),
        "（同色獨立：藍全揭不清白軍閥／保安團；紅全揭不清黑游擊；破霧型劇本由敵促成全揭即勝！）",
    ], F(27, False), INK, line_h=38, para_gap=8, max_y=700)

    # Row 2: Full-width Unit Blank Reserve (y = 734..1296)
    cy = draw_panel(draw, 28, 734, W - 28, 1296, "分隊獨立「本隊空白儲備欄」（儲備上限 ＝ 該隊問號額度 − 1）", AMBER, 32)
    # Two visual unit reserve cards side by side
    rounded_rect(draw, [54, cy, 780, cy + 190], 12, fill=GOLD_BG, outline=RED, width=2)
    T(draw, (76, cy + 14), "紅一軍團（8 塊 · 額度 2 → 儲備上限 1）", F(29, True), RED)
    rounded_rect(draw, [76, cy + 72, 232, cy + 158], 10, fill=RED_BG, outline=RED, width=3)
    text_center(draw, 154, cy + 115, "空 1 / 1", F(30, True), RED)
    draw_wrapped(draw, 254, cy + 74, 506, "執行【1. 隱匿佈霧】蓋牌時，僅能投放存在本隊儲備裡的這 1 枚空白！", F(28, False), INK, line_h=39)

    rounded_rect(draw, [816, cy, W - 54, cy + 190], 12, fill=GOLD_BG, outline=BLUE, width=2)
    T(draw, (838, cy + 14), "紅九軍團（4 塊 · 額度 3 → 儲備上限 2）", F(29, True), BLUE)
    rounded_rect(draw, [838, cy + 72, 954, cy + 158], 10, fill=(240, 236, 228), outline=(164, 152, 134), width=2)
    rounded_rect(draw, [968, cy + 72, 1084, cy + 158], 10, fill=(240, 236, 228), outline=(164, 152, 134), width=2)
    text_center(draw, 896, cy + 115, "空位", F(27, False), MUTED)
    text_center(draw, 1026, cy + 115, "空位", F(27, False), MUTED)
    draw_wrapped(draw, 1106, cy + 74, 424, "儲備為 0 時仍可孤身蓋回 1 枚問號，絕不挪用友軍儲備！", F(28, False), INK, line_h=39)

    draw_bullets(draw, 54, cy + 214, W - 108, [
        "● 空白遭敵掃雷撤除時，持有方可自由指定歸入「任一支尚有空位之同色存活縱隊」儲備欄中。",
        ("● 兵力增減總量守恆：部隊受創跨過門檻（如 6 塊打成 5 塊），多出的空白額度立即補入本隊儲備！", RED, F(29, True)),
    ], F(29, False), INK, line_h=42, para_gap=12, max_y=1284)

    # Row 3: Full-width Action 9 Active Flip (y = 1320..1976)
    cy = draw_panel(draw, 28, 1320, W - 28, 1976, "第九行動【9. 主動翻牌】：公開掀開地圖上任 1 枚己方問號（保留主動權！）", BLUE, 32)
    draw_q_counter(img, 166, cy + 240, 174, "red")
    text_center(draw, 166, cy + 362, "任選地圖上", F(28, True), INK)
    text_center(draw, 166, cy + 402, "1 枚己方問號", F(28, True), RED)
    draw_arrow(draw, 268, cy + 196, 392, cy + 124, fill=RED, width=10, head=24)
    draw_arrow(draw, 268, cy + 284, 392, cy + 356, fill=BLUE, width=10, head=24)

    # Branch 1
    rounded_rect(draw, [408, cy + 16, W - 54, cy + 224], 12, fill=RED_BG, outline=RED, width=3)
    T(draw, (434, cy + 32), "分支一｜底牌為【真實縱隊】 → 保留主動權！", F(31, True), RED)
    draw_wrapped(draw, 434, cy + 84, W - 514,
                 "即刻明牌留駐原格（可緊接在同一波主動權內發動【5. 圍殲交戰】、坐鎮機場癱瘓敵空軍，或為同格友軍第 2 輪野戰馳援）！",
                 F(29, False), INK, line_h=42, max_y=cy + 216)

    # Branch 2
    rounded_rect(draw, [408, cy + 248, W - 54, cy + 468], 12, fill=BLUE_BG, outline=BLUE, width=3)
    T(draw, (434, cy + 264), "分支二｜底牌為【空白疑兵】 → 保留主動權！", F(31, True), BLUE)
    draw_wrapped(draw, 434, cy + 316, W - 514,
                 "公開向對手展示確認為空白（杜絕偷換）後撤離地圖，由己方自由放進「任一支未滿額同色存活縱隊」本隊儲備，隨後立即蓋牌帶厚霧！",
                 F(29, False), INK, line_h=42, max_y=cy + 460)

    rounded_rect(draw, [54, cy + 492, W - 54, 1954], 10, fill=GREEN_BG, outline=GREEN, width=2)
    text_center(draw, W // 2, cy + 526, "★ 兩分支皆為獨立行動，完全免擲骰、不觸發移交、奪權或爭權檢定！", F(30, True), GREEN)
    save_fig(img, "fig05_reserve_wipe_flip.png")

# ==============================================================================
# 圖例九：全新三步驟【2. 行軍移動】（fig03，三層橫向寬卡）
# ==============================================================================
def make_fig03():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例九｜全新三步驟【2. 行軍移動】：正反分流 · 同格堆疊 · 抽兵拆堆",
        "① 宣告移動編隊 → ② 勾選欲啟動單位 → ③ 同格必整疊同走、異格分別走，走完移交主動權"
    )

    # Band 1: Strict revealed vs hidden split (y = 150..726, 576px tall)
    cy = draw_panel(draw, 28, 150, W - 28, 726, "步驟一｜正反嚴格分流：明牌真身絕不可與問號混動！", RED, 33)
    # Left subcard
    rounded_rect(draw, [50, cy, 782, 704], 12, fill=RED_BG, outline=RED, width=2)
    text_center(draw, 416, cy + 34, "宣告「已翻開明牌真身」→ 僅單獨動本隊", F(29, True), RED)
    draw_revealed_counter(img, 206, cy + 168, 154, "red", "林彪.webp", "紅一軍團", "8塊·移4", glow=BRASS_LIGHT)
    draw_q_counter(img, 620, cy + 168, 144, "red", "空白疑兵")
    draw.ellipse([376, cy + 128, 456, cy + 208], fill=RED, outline=(255, 248, 236), width=4)
    draw.line([(396, cy + 148), (436, cy + 188)], fill=(255, 255, 255), width=8)
    draw.line([(436, cy + 148), (396, cy + 188)], fill=(255, 255, 255), width=8)
    draw_wrapped(draw, 74, cy + 278, 684,
                 "× 禁止把問號一起拉來移動，也不可帶動其他明牌友軍；明牌部隊已暴露，其他問號無法借用它的移動力！",
                 F(28, True), RED, line_h=40, max_y=694)

    # Right subcard
    rounded_rect(draw, [806, cy, W - 50, 704], 12, fill=GOLD_BG, outline=BRASS, width=2)
    text_center(draw, 1178, cy + 34, "宣告「未暴露問號編隊」→ 自由勾選同色問號", F(29, True), INK)
    draw_q_counter(img, 938, cy + 154, 134, "red", "真·紅九", "羅炳輝.webp", glow=(64, 180, 106))
    draw_q_counter(img, 1178, cy + 154, 134, "red", "空白疑兵", glow=(64, 180, 106))
    draw_q_counter(img, 1418, cy + 154, 134, "red", "空白疑兵")
    text_center(draw, 938, cy + 244, "■ 勾選啟動", F(27, True), GREEN)
    text_center(draw, 1178, cy + 244, "■ 勾選啟動", F(27, True), GREEN)
    text_center(draw, 1418, cy + 244, "□ 留守原地", F(27, True), MUTED)
    draw_wrapped(draw, 830, cy + 286, 696,
                 "★ 不限數量，全部勾選之同色問號統一獲得該編隊移動力！（若輕裝隊已被掀牌，其餘問號即刻喪失其高速宣告資格！）",
                 F(28, False), INK, line_h=40, max_y=694)

    # Band 2: Same-hex stack moves together (y = 750..1286, 536px tall)
    cy = draw_panel(draw, 28, 750, W - 28, 1286, "步驟二｜同格同時啟動 → 強制綁成堆疊共走同一路徑！", AMBER, 33)
    rounded_rect(draw, [50, cy, 886, 1264], 12, fill=(242, 234, 216), outline=(188, 168, 134), width=2)
    text_center(draw, 234, cy + 34, "出發格：1507 茅台", F(29, True), INK)
    rounded_rect(draw, [84, cy + 68, 384, cy + 342], 14, fill=(255, 248, 224), outline=(228, 166, 36), width=5)
    draw_q_counter(img, 182, cy + 156, 124, "red", "真·紅一", "林彪.webp", glow=(232, 174, 42))
    draw_q_counter(img, 288, cy + 236, 124, "red", "空白疑兵", glow=(232, 174, 42))
    text_center(draw, 234, cy + 372, "【同時勾選＝1組堆疊】", F(27, True), AMBER)

    draw_arrow(draw, 400, cy + 206, 532, cy + 206, fill=GREEN, width=11, head=26)
    text_center(draw, 466, cy + 162, "同一路線", F(28, True), GREEN)

    text_center(draw, 704, cy + 34, "抵達格：1607 魯班場", F(29, True), INK)
    rounded_rect(draw, [550, cy + 68, 858, cy + 342], 14, fill=GREEN_BG, outline=GREEN, width=4)
    draw_q_counter(img, 648, cy + 156, 124, "red", "真·紅一", "林彪.webp")
    draw_q_counter(img, 754, cy + 236, 124, "red", "空白疑兵")
    text_center(draw, 704, cy + 372, "★ 整疊抵達同一格", F(27, True), GREEN)

    rounded_rect(draw, [912, cy, W - 50, 1264], 12, fill=RED_BG, outline=RED, width=2)
    draw_bullets(draw, 938, cy + 18, W - 1014, [
        ("× 嚴禁同次移動把同格堆疊劈成兩路！", RED, F(30, True)),
        "凡於同格同時勾選啟動之問號，必須共走同一條路線、共用同一筆移動力（涉赤水河共擲 1 顆單骰），一起停在同格！",
        ("戰術意義：", AMBER, F(29, True)),
        "整疊同行可全程維持厚霧護盾，防敵軍空偵點名孤影！",
    ], F(28, False), INK, line_h=40, para_gap=12, max_y=1256)

    # Band 3: Split stack & separate hexes (y = 1310..1836, 526px tall)
    cy = draw_panel(draw, 28, 1310, W - 28, 1836, "步驟三｜同格抽兵拆堆 ＆ 異格各自獨立移動", GREEN, 33)
    rounded_rect(draw, [50, cy, 782, 1814], 12, fill=(242, 234, 216), outline=(188, 168, 134), width=2)
    text_center(draw, 416, cy + 34, "【抽兵拆堆】同格不必全勾：只飛 1 枚、2 枚留守", F(28, True), INK)
    draw_q_counter(img, 146, cy + 178, 120, "red", "真·紅一", "林彪.webp")
    draw_q_counter(img, 276, cy + 178, 120, "red", "空白疑兵")
    text_center(draw, 211, cy + 278, "□ 未勾選：留守原格", F(27, True), MUTED)
    draw_arrow(draw, 356, cy + 178, 536, cy + 178, fill=RED, width=10, head=24)
    text_center(draw, 446, cy + 134, "只啟動 1 枚", F(27, True), RED)
    draw_q_counter(img, 646, cy + 178, 126, "red", "空白疑兵", glow=(232, 174, 42))
    text_center(draw, 646, cy + 278, "■ 單飛誘敵", F(27, True), GREEN)
    text_center(draw, 416, cy + 356, "靈活分兵同時又不破壞同格堆疊一致性！", F(28, True), AMBER)

    rounded_rect(draw, [806, cy, W - 50, 1814], 12, fill=GREEN_BG, outline=GREEN, width=2)
    text_center(draw, 1178, cy + 34, "【異格獨立】分處不同格的問號各自獨立走格", F(28, True), GREEN)
    draw_q_counter(img, 932, cy + 184, 120, "red", "真·紅一", "林彪.webp", glow=(64, 180, 106))
    draw_arrow(draw, 1004, cy + 168, 1118, cy + 114, fill=GREEN, width=9, head=22)
    text_center(draw, 1084, cy + 92, "往北突圍", F(27, True), GREEN)
    draw_q_counter(img, 1264, cy + 184, 120, "red", "空白疑兵", glow=(64, 180, 106))
    draw_arrow(draw, 1336, cy + 200, 1456, cy + 258, fill=BLUE, width=9, head=22)
    text_center(draw, 1422, cy + 294, "往南拉網", F(27, True), BLUE)
    text_center(draw, 1178, cy + 356, "各組皆享完整宣告移動力，走完立即交權！", F(28, True), INK)

    rounded_rect(draw, [28, 1860, W - 28, H - 24], 12, fill=(44, 31, 20), outline=BRASS, width=3)
    text_center(draw, W // 2, 1918, "行軍不翻牌鐵律：走進敵格絕不自動翻牌！移動完畢無條件移交主動權並將失敗計數歸零。", F(30, True), (252, 228, 170))
    save_fig(img, "fig03_three_step_movement.png")

# ==============================================================================
# 圖例十：整編分兵高速傘、奇襲奪船、浮橋築碉與亮牌突圍（fig12，2×2 大字格）
# ==============================================================================
def make_fig12():
    H = 2020
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十｜【3. 整編／會合】核心工程與【8. 亮牌宣告戰略突圍】",
        "拆 1 塊撐起 6 點高速傘 · 封江奪船修正 · 浮橋與碉堡上限 · 藍方奪權阻截突圍流程"
    )

    cw, ch = 760, 906
    gx, gy = 24, 24

    # Q1: Split 1 cube -> 6 MP speed umbrella
    x0, y0 = 28, 152
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "一、【3-1. 拆分縱隊】拆 1 塊撐 6 點高速傘", RED, 31)
    draw_revealed_counter(img, x0 + 114, cy + 94, 148, "red", "林彪.webp", "紅一主力", "8塊·移4")
    draw_arrow(draw, x0 + 202, cy + 94, x0 + 296, cy + 94, fill=RED, width=9, head=22)
    text_center(draw, x0 + 248, cy + 54, "拆 1 塊", F(27, True), RED)
    draw_revealed_counter(img, x0 + 394, cy + 94, 148, "red", "林彪.webp", "紅一主力", "7塊·移4")
    draw_revealed_counter(img, x0 + 602, cy + 94, 148, "red", "羅炳輝.webp", "輕裝支隊", "1塊·移6!")

    rounded_rect(draw, [x0 + 22, cy + 196, x0 + cw - 22, cy + 432], 12, fill=GREEN_BG, outline=GREEN, width=2)
    draw_bullets(draw, x0 + 44, cy + 214, cw - 88, [
        ("★ 拆分結束強制【雙方爭權】，若紅方保權隨即蓋牌：", GREEN, F(29, True)),
        "● 新分隊立即獲得滿額 3 枚問號（1 真＋2 空）！",
        "● 全圖所有紅問號日後皆可宣告借用它 6 點輕裝高速！",
    ], F(28, False), INK, line_h=40, para_gap=10, max_y=cy + 426)

    rounded_rect(draw, [x0 + 22, cy + 454, x0 + cw - 22, y0 + ch - 22], 12, fill=RED_BG, outline=RED, width=2)
    draw_bullets(draw, x0 + 44, cy + 472, cw - 88, [
        ("【注意】計畫翻車風險：", RED, F(29, True)),
        "若藍軍掀開這支 1 塊輕裝隊真身，剩餘紅問號即刻失去 6 點高速資格，被迫退回 4 點慢速！",
        ("（編制上限：紅正規 5、黑游擊 2、藍中央 3、白 6、單方總限 8）", MUTED, F(26, False)),
    ], F(28, False), INK, line_h=40, para_gap=10, max_y=y0 + ch - 28)

    # Q2: Seize Boats
    x0, y0 = 28 + cw + gx, 152
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "二、【3-3. 奇襲奪船】★封江渡口奪船修正", BLUE, 31)
    hcrop = crop_map_svg_box(5325 - 420, 1751 - 310, 5325 + 420, 1751 + 310, 310, 224)
    img.paste(hcrop, (x0 + 22, cy))
    rounded_rect(draw, [x0 + 22, cy, x0 + 332, cy + 224], 10, fill=None, outline=BLUE, width=3)
    im_boat = load_marker("boats.png", 86)
    im_mil = load_marker("militia.png", 76)
    img.paste(im_boat, (x0 + 132, cy + 78), im_boat)
    img.paste(im_mil, (x0 + 242, cy + 22), im_mil)

    T(draw, (x0 + 354, cy + 8), "亮牌擲紅藍兩骰：", F(30, True), INK)
    draw_die(draw, x0 + 404, cy + 98, 72, 4, "red")
    text_center(draw, x0 + 464, cy + 98, "＋", F(32, True), INK)
    draw_die(draw, x0 + 524, cy + 98, 72, 3, "blue")
    T(draw, (x0 + 354, cy + 162), "＋ 修正 ≥ 6 成功！", F(32, True), GREEN)

    draw_bullets(draw, x0 + 24, cy + 248, cw - 48, [
        "● 先鋒名將（林彪／羅炳輝／陳賡）：＋1",
        "● 兩岸任一格有【民團封鎖】：−1",
        "● 兩岸駐有國軍江防（潘佐／廖澤）：−2",
        ("★ 達 6 擺放【已奪渡船】對手奪權；≤ 5 移交主動權！", BLUE, F(29, True)),
    ], F(29, False), INK, line_h=42, para_gap=12, max_y=y0 + ch - 154)

    rounded_rect(draw, [x0 + 22, y0 + ch - 140, x0 + cw - 22, y0 + ch - 22], 12, fill=BLUE_BG, outline=BLUE, width=2)
    draw_wrapped(draw, x0 + 42, y0 + ch - 124, cw - 84,
                 "註：陳賡【奇襲奪船】特技自動成功兼清民團並保權！若渡口已被破壞成斷橋，須先工兵搶修。",
                 F(28, True), BLUE, line_h=40, max_y=y0 + ch - 28)

    # Q3: Pontoon & Pillbox
    x0, y0 = 28, 152 + ch + gy
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "三、【3-7. 臨時浮橋】＆【3-8. 永久碉堡】", GREEN, 31)
    # Top sub-box: Pontoon
    rounded_rect(draw, [x0 + 22, cy, x0 + cw - 22, cy + 382], 12, fill=RED_BG, outline=RED, width=2)
    im_pont = load_marker("pontoon.png", 128)
    img.paste(im_pont, (x0 + 42, cy + 26), im_pont)
    T(draw, (x0 + 190, cy + 22), "紅軍工兵臨時浮橋（上限 3 座）", F(31, True), RED)
    draw_bullets(draw, x0 + 190, cy + 70, cw - 226, [
        "● 紅亮牌架於無橋赤水河段（奪權）。",
        "● 雙方跨過固定耗 1 點，免涉水單骰！",
    ], F(28, False), INK, line_h=40, para_gap=8)
    draw_wrapped(draw, x0 + 42, cy + 216, cw - 84,
                 "移除條件：① 任一方相鄰主動拆除（保留主動權）；② 藍明牌真身獨駐岸邊自動焚毀；③ 擲出自然雙 6「赤水山洪」自動沖毀 1 座！",
                 F(28, False), INK, line_h=40, max_y=cy + 374)

    # Bottom sub-box: Pillbox
    rounded_rect(draw, [x0 + 22, cy + 404, x0 + cw - 22, y0 + ch - 22], 12, fill=BLUE_BG, outline=BLUE, width=2)
    im_fort = load_marker("fort.png", 128)
    img.paste(im_fort, (x0 + 42, cy + 430), im_fort)
    T(draw, (x0 + 190, cy + 426), "國軍永久碉堡群（上限 6 處）", F(31, True), BLUE)
    draw_bullets(draw, x0 + 190, cy + 474, cw - 226, [
        "● 藍亮牌築於無紅軍城鎮／關隘（奪權）。",
        "● 國軍於此野戰首輪守軍掩護 −1！",
    ], F(28, False), INK, line_h=40, para_gap=8)
    draw_wrapped(draw, x0 + 42, cy + 620, cw - 84,
                 "純粹作為陣地防禦工事（可與關隘／城防疊加至 −2，奇襲除外，不額外計勝利分）；紅軍明牌真身單獨進駐該格立即平毀！",
                 F(28, False), INK, line_h=40, max_y=y0 + ch - 28)

    # Q4: Action 8 Declare Victory / Breakout
    x0, y0 = 28 + cw + gx, 152 + ch + gy
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "四、【8. 亮牌宣告】抵達目標與奪權阻截", AMBER, 31)
    draw_revealed_counter(img, x0 + 122, cy + 104, 148, "red", "毛澤東.webp", "紅軍主力", "目標格")
    draw_arrow(draw, x0 + 210, cy + 104, x0 + 308, cy + 104, fill=AMBER, width=9, head=22)
    rounded_rect(draw, [x0 + 320, cy + 18, x0 + cw - 24, cy + 190], 12, fill=GOLD_BG, outline=BRASS, width=3)
    text_center(draw, x0 + 528, cy + 54, "藍方先行【奪權】阻截", F(30, True), INK)
    draw_die(draw, x0 + 476, cy + 128, 72, 5, "red")
    draw_die(draw, x0 + 580, cy + 128, 72, 4, "blue")

    rounded_rect(draw, [x0 + 22, cy + 218, x0 + cw - 22, cy + 394], 12, fill=BLUE_BG, outline=BLUE, width=2)
    T(draw, (x0 + 44, cy + 234), "分支甲｜藍方奪權成功（兩骰＋修正 ≥ 9）", F(30, True), BLUE)
    draw_wrapped(draw, x0 + 44, cy + 282, cw - 88,
                 "當場阻截成功！紅軍留駐原地不得脫身，藍方立刻接管【主動權】並將失敗計數歸零！",
                 F(28, False), INK, line_h=40, max_y=cy + 388)

    rounded_rect(draw, [x0 + 22, cy + 416, x0 + cw - 22, cy + 592], 12, fill=RED_BG, outline=RED, width=2)
    T(draw, (x0 + 44, cy + 432), "分支乙｜藍方放棄 或 奪權失敗（≤ 8）", F(30, True), RED)
    draw_wrapped(draw, x0 + 44, cy + 480, cw - 88,
                 "紅軍宣告生效！達成劇本指定抵達、重兵集結木塊數或要點控制條件，立即檢核終局勝出！",
                 F(28, False), INK, line_h=40, max_y=cy + 586)

    rounded_rect(draw, [x0 + 22, cy + 616, x0 + cw - 22, y0 + ch - 22], 12, fill=GOLD_BG, outline=BRASS, width=2)
    draw_wrapped(draw, x0 + 44, cy + 634, cw - 88,
                 "宣告核心前提：執行隊須先亮出真身，且目標格須符合該劇本勝利條件（例如無藍軍明牌真身，或木塊總數達標）。",
                 F(28, True), INK, line_h=40, max_y=y0 + ch - 28)

    save_fig(img, "fig12_reorg_split_boats_works.png")

# ==============================================================================
# 圖例十一：單格問號偵查修正階梯與實戰算例（fig04）
# ==============================================================================
def make_fig04():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十一｜單格問號偵查修正階梯與實戰算例（修正後 ≥ 9 翻牌）",
        "目標格敵問號越少越易識破、越多越難查穿（封頂 −3）；同格己方算子越多加值越高！"
    )

    # Top Band: 7-cell ladder (y = 150..508)
    rounded_rect(draw, [28, 150, W - 28, 508], 14, fill=CARD, outline=BRASS, width=3)
    T(draw, (52, 166), "一、目標格內敵方未翻開問號數量修正表（抱團疊厚霧最難查穿！）", F(32, True), INK)
    ladder = [
        ("1 枚孤影", "+3", (186, 38, 30), "6+即翻"),
        ("2 枚並肩", "+2", (196, 86, 26), "7+即翻"),
        ("3 枚掩護", "+1", (184, 128, 24), "8+即翻"),
        ("4 枚平衡", "0",  (118, 108, 92), "9+即翻"),
        ("5 枚厚霧", "−1", (48, 118, 92),  "10+即翻"),
        ("6 枚深霧", "−2", (32, 92, 132),  "11+即翻"),
        ("7 枚以上", "−3", (28, 56, 112),  "雙六必中"),
    ]
    bw, bgap = 204, 13
    bx0 = 46
    for i, (lbl, mod, col, hint) in enumerate(ladder):
        x0 = bx0 + i * (bw + bgap)
        y0 = 222
        rounded_rect(draw, [x0, y0, x0 + bw, y0 + 266], 12, fill=(252, 248, 240), outline=col, width=3)
        rounded_rect(draw, [x0 + 8, y0 + 8, x0 + bw - 8, y0 + 62], 8, fill=col)
        text_center(draw, x0 + bw // 2, y0 + 35, lbl, F(28, True), (255, 252, 245))
        text_center(draw, x0 + bw // 2, y0 + 144, mod, F(64, True, True), col)
        text_center(draw, x0 + bw // 2, y0 + 230, hint, F(26, True), MUTED)

    # Middle Band: Worked Example Setup + Modifiers (y = 532..1234)
    cy = draw_panel(draw, 28, 532, W - 28, 1234, "二、實戰算例：紅軍於【1607 魯班場（山霧格）】發動表一偵查", BLUE, 32)
    # Left box: Visual hex state
    rounded_rect(draw, [50, cy, 780, 1212], 12, fill=(238, 230, 212), outline=BRASS, width=3)
    text_center(draw, 415, cy + 34, "目標格實況（1607 魯班場 · 山霧格）", F(30, True), INK)
    draw_q_counter(img, 148, cy + 166, 120, "blue", intel=True)
    draw_q_counter(img, 284, cy + 166, 120, "blue")
    draw_q_counter(img, 420, cy + 166, 120, "blue")
    draw_q_counter(img, 180, cy + 344, 124, "red", "真·紅三", "彭德懷.webp")
    draw_q_counter(img, 336, cy + 344, 124, "red", "空白疑兵")
    sc = load_marker("scout_red.png", 108)
    im_int = load_marker("intel.png", 108)
    img.paste(sc, (568, cy + 92), sc)
    text_center(draw, 622, cy + 224, "紅偵察兵", F(26, True), RED)
    img.paste(im_int, (568, cy + 272), im_int)
    text_center(draw, 622, cy + 404, "已掛情報", F(26, True), AMBER)
    rounded_rect(draw, [72, cy + 448, 758, 1192], 10, fill=CARD, outline=BORDER, width=2)
    text_center(draw, 415, cy + 494, "敵 3 枚｜己 2 枚｜紅偵察兵｜情報｜山霧", F(28, True), INK)

    # Right box: Modifier breakdown
    rounded_rect(draw, [804, cy, W - 50, 1212], 12, fill=GOLD_BG, outline=BRASS, width=3)
    text_center(draw, 1178, cy + 34, "修正逐項加總", F(32, True), INK)
    calc_rows = [
        ("目標格 3 枚敵問號（查上表）", "＋1", INK),
        ("同格 2 枚己方算子協同（各 ＋1）", "＋2", GREEN),
        ("目標問號已掛【情報】標記", "＋2", AMBER),
        ("同格有己方偵察兵協同", "＋1", GREEN),
        ("山霧格地形（表三滲透無視）", "−1", RED),
    ]
    ry = cy + 84
    for desc, val, col in calc_rows:
        T(draw, (834, ry), desc, F(29, False), INK)
        T(draw, (1446, ry), val, F(34, True), col)
        draw.line([(834, ry + 52), (W - 76, ry + 52)], fill=(224, 206, 174), width=2)
        ry += 72
    rounded_rect(draw, [834, 1112, W - 76, 1190], 12, fill=(44, 31, 20))
    text_center(draw, 1178, 1151, "本回偵查總修正 ＝ ＋5", F(36, True), (252, 228, 170))

    # Bottom Band: Roll & 4 Outcome Tiers (y = 1258..1976)
    cy = draw_panel(draw, 28, 1258, W - 28, 1976, "三、擲紅藍兩骰（天然雙六保底 11 必中！）與四級結算表", RED, 32)
    # Dice equation strip
    rounded_rect(draw, [50, cy, W - 50, cy + 124], 12, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, 250, cy + 62, 82, 3, "red")
    text_center(draw, 336, cy + 62, "＋", F(38, True), INK)
    draw_die(draw, 422, cy + 62, 82, 3, "blue")
    text_center(draw, 626, cy + 62, "＋ 5（修正）＝", F(36, True), INK)
    text_center(draw, 842, cy + 62, "11 點！", F(44, True, True), RED)
    text_center(draw, 1230, cy + 62, "→ 落入【11 以上精準識破】！", F(33, True), GREEN)

    # 2x2 tiers
    tiers = [
        ("11 以上｜精準識破", GREEN, GREEN_BG,
         "● 翻出真實縱隊：真身暴露並保留主動權！\n● 翻出空白疑兵：撤除歸隊並強制改【爭權】！"),
        ("9～10｜查明虛實", BLUE, BLUE_BG,
         "● 翻開目標算子查驗（真身暴露／空白撤除由持有方自由歸隊），結尾一律進入【雙方爭權】！"),
        ("7～8｜截獲線索", AMBER, GOLD_BG,
         "● 不翻開目標算子，直接掛上【情報（＋2 且可遠距掃雷）】，結尾觸發【對手奪權】！"),
        ("6 以下｜撲空失利", RED, RED_BG,
         "● 不翻牌且【失敗計數先 ＋1】，再交由對手決定是否發動【奪權】或放棄領迴避！"),
    ]
    tw_c, th_c = 740, 214
    for i, (thdr, tcol, tbg, tdesc) in enumerate(tiers):
        r, c = divmod(i, 2)
        tx0 = 50 + c * (tw_c + 20)
        ty0 = cy + 148 + r * (th_c + 18)
        rounded_rect(draw, [tx0, ty0, tx0 + tw_c, ty0 + th_c], 12, fill=tbg, outline=tcol, width=3)
        T(draw, (tx0 + 22, ty0 + 16), thdr, F(31, True), tcol)
        draw_wrapped(draw, tx0 + 22, ty0 + 64, tw_c - 44, tdesc, F(28, False), INK, line_h=40, max_y=ty0 + th_c - 10)

    save_fig(img, "fig04_recon_worked_example.png")

# ==============================================================================
# 圖例十二：空軍空襲、偵察兵佈哨與黑游擊伏擊（fig13，三層橫向寬卡）
# ==============================================================================
def make_fig13():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十二｜【6-2. 空軍空襲】、【7-1. 偵察兵】與【7-2. 黑游擊伏擊】",
        "掌握五大機場 3 格空中打擊、2 格斥候佈哨掛情報，以及黑游擊隊暗處伏擊的完整算式！"
    )

    bh = 588
    bgap = 22
    ys = [150, 150 + bh + bgap, 150 + 2 * (bh + bgap)]

    # Band 1: Air Strike
    y0, y1 = ys[0], ys[0] + bh
    cy = draw_panel(draw, 28, y0, W - 28, y1, "一、【6-2. 空軍空襲轟炸】（藍方專屬 · 結尾紅方奪權）", BLUE, 32)
    acrop = crop_map_svg_box(6041 - 960, 4120 - 560, 6041 + 960, 4120 + 560, 560, 470)
    ad = ImageDraw.Draw(acrop)
    cgx, cgy = 280, int((4438 - (4120 - 560)) / 1120 * 470)
    ad.ellipse([cgx - 196, cgy - 196, cgx + 196, cgy + 196], outline=(52, 128, 224), width=6)
    img.paste(acrop, (50, cy))
    rounded_rect(draw, [50, cy, 610, cy + 470], 10, fill=None, outline=BLUE, width=3)
    gx, gy = 50 + cgx, cy + cgy
    im_air = load_marker("air_recon.png", 80)
    img.paste(im_air, (gx - 40, gy - 40), im_air)
    tx_a, ty_a = gx + 128, gy - 118
    draw_revealed_counter(img, tx_a, ty_a, 118, "red", "林彪.webp", "暴露紅軍", "7塊")
    draw_arrow(draw, gx + 34, gy - 32, tx_a - 56, ty_a + 38, fill=RED, width=8, head=20)
    rounded_rect(draw, [64, cy + 14, 396, cy + 60], 8, fill=(24, 52, 96), outline=BRASS_LIGHT, width=2)
    text_center(draw, 230, cy + 37, "運作機場 3 格內非山霧", F(26, True), (255, 250, 240))

    rounded_rect(draw, [634, cy, W - 50, cy + 470], 12, fill=BLUE_BG, outline=BLUE, width=2)
    T(draw, (658, cy + 16), "限轟炸「已翻開暴露」紅軍（檢定雙骰天象）：", F(30, True), BLUE)
    draw_die(draw, 704, cy + 98, 66, 5, "red")
    text_center(draw, 760, cy + 98, "＋", F(32, True), INK)
    draw_die(draw, 816, cy + 98, 66, 5, "blue")
    T(draw, (872, cy + 78), "＋ 0級平地(＋1) ＋ 規模(±1)", F(30, True), INK)
    draw_bullets(draw, 658, cy + 154, W - 734, [
        "● 目標規模：≥ 6 塊 ＋1 ｜ 4～5 塊 0 ｜ ≤ 3 塊 −1",
        ("● 11 以上 → 打掉 2 塊 ｜ 9～10 → 打掉 1 塊", RED, F(30, True)),
        "● 8 以下 → 落空（失敗計數 ＋1）",
        ("★ 不論命中與否，結尾一律觸發【紅方奪權】！", BLUE, F(29, True)),
    ], F(29, False), INK, line_h=44, para_gap=14, max_y=cy + 464)

    # Band 2: Scout Deployment
    y0, y1 = ys[1], ys[1] + bh
    cy = draw_panel(draw, 28, y0, W - 28, y1, "二、【7-1. 偵察兵佈設／移防】（每方上限 4 枚）", GREEN, 32)
    scrop = crop_map_svg_box(6041 - 780, 3198 - 540, 6041 + 780, 3198 + 540, 560, 470)
    img.paste(scrop, (50, cy))
    rounded_rect(draw, [50, cy, 610, cy + 470], 10, fill=None, outline=GREEN, width=3)
    scx, scy = 330, cy + 235
    draw.ellipse([scx - 196, scy - 168, scx + 196, scy + 168], outline=(52, 164, 92), width=5)
    draw_q_counter(img, scx, scy, 92, "red", "己方")
    im_sr = load_marker("scout_red.png", 78)
    img.paste(im_sr, (scx - 186, scy - 122), im_sr)
    draw_arrow(draw, scx - 50, scy - 26, scx - 104, scy - 68, fill=GREEN, width=8, head=18)
    rounded_rect(draw, [62, cy + 14, 378, cy + 60], 8, fill=GREEN)
    text_center(draw, 220, cy + 37, "空地佈哨 → 保留主動權", F(26, True), (255, 252, 245))
    draw_q_counter(img, scx + 136, scy + 56, 86, "blue", intel=True)
    img.paste(im_sr, (scx + 74, scy + 22), im_sr)
    draw_arrow(draw, scx + 48, scy + 22, scx + 86, scy + 42, fill=RED, width=8, head=18)
    rounded_rect(draw, [274, cy + 412, 598, cy + 458], 8, fill=RED)
    text_center(draw, 436, cy + 435, "踩敵掛情報 → 對手奪權", F(26, True), (255, 252, 245))

    rounded_rect(draw, [634, cy, W - 50, cy + 470], 12, fill=GREEN_BG, outline=GREEN, width=2)
    draw_bullets(draw, 658, cy + 18, W - 734, [
        "● 合法距離：距己方任一問號或真身 2 格內，禁疊己方偵察兵。",
        "● 滿額移防：已滿 4 枚時可選 1 枚舊哨移防新格，規則相同！",
        ("● 常駐雙效：同格己偵查 ＋1；敵問號行軍過境自動掛情報！", GREEN, F(29, True)),
        "● 驅逐退場：敵方「明牌真身」單獨進駐該格時，將偵察兵驅逐退回預備區（日後可再派）。",
    ], F(29, False), INK, line_h=44, para_gap=14, max_y=cy + 464)

    # Band 3: Black Guerrilla Ambush
    y0, y1 = ys[2], ys[2] + bh
    cy = draw_panel(draw, 28, y0, W - 28, y1, "三、【7-2. 黑游擊隊隱密伏擊】（紅專屬免亮牌 · 結尾爭權）", BLACK_G, 32)
    rounded_rect(draw, [50, cy, 610, cy + 470], 12, fill=(238, 232, 218), outline=BLACK_G, width=2)
    text_center(draw, 330, cy + 32, "同格暗中發動（不強制暴露真身）", F(28, True), INK)
    draw_q_counter(img, 118, cy + 246, 128, "black", "游擊", "徐策.webp")
    draw_arrow(draw, 192, cy + 206, 256, cy + 150, fill=RED, width=9, head=22)
    draw_arrow(draw, 192, cy + 286, 256, cy + 342, fill=BLUE, width=9, head=22)

    draw_revealed_counter(img, 332, cy + 146, 124, "blue", "周渾元.webp", "暴露藍軍", "移2慢速")
    T(draw, (406, cy + 96), "目標甲：真身", F(27, True), RED)
    T(draw, (406, cy + 138), "12+ 打 2 塊", F(27, True), RED)
    T(draw, (406, cy + 178), "9~11 打 1 塊", F(27, False), INK)

    draw_q_counter(img, 332, cy + 346, 112, "blue", intel=True)
    T(draw, (406, cy + 296), "目標乙：情報", F(27, True), BLUE)
    T(draw, (406, cy + 338), "9+ 逼翻問號", F(27, True), BLUE)
    T(draw, (406, cy + 378), "11+真身再損1", F(26, True), RED)

    rounded_rect(draw, [634, cy, W - 50, cy + 470], 12, fill=GOLD_BG, outline=BRASS, width=2)
    T(draw, (658, cy + 16), "伏擊算式（紅藍兩骰檢定動態天象）：", F(30, True), INK)
    draw_die(draw, 704, cy + 98, 66, 4, "red")
    text_center(draw, 760, cy + 98, "＋", F(32, True), INK)
    draw_die(draw, 816, cy + 98, 66, 4, "blue")
    T(draw, (872, cy + 78), "＋ 高山(≥4級 ＋2) ＋ 慢敵(＋2)", F(30, True), RED)
    draw_bullets(draw, 658, cy + 154, W - 734, [
        "● 高山密林（4 級以上）：一律 ＋2！",
        "● 伏擊已暴露真身且敵移動力 ≤ 2 點：再 ＋2！",
        "● 總和 8 以下 → 伏擊撲空（失敗計數 ＋1）！",
        ("★ 不論命中或撲空，結尾一律進入【雙方爭權】！", AMBER, F(29, True)),
    ], F(29, False), INK, line_h=44, para_gap=14, max_y=cy + 464)

    save_fig(img, "fig13_air_scout_ambush.png")

# ==============================================================================
# 圖例十三：三區山地梯隊野戰板、四段射程與四大進階規則（fig07）
# ==============================================================================
def make_fig07():
    H = 2040
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十三｜三區山地梯隊野戰板、四段射程與四大進階規則",
        "雙方明牌同格開戰！每 1～3 塊編 1 梯隊；四段射程決定擲骰法，修正總和 ≥ 9 即命中！"
    )

    # Top Band: 3 Zones clean schematic (y = 150..692, 542px tall)
    zw, zgap = 502, 19
    zy0, zy1 = 150, 692
    z_specs = [
        ("遠區（區號 0）", (236, 242, 248), BLUE, "旗艦預設區 · 藍中央遠距 ＋1"),
        ("近區（區號 1）", (252, 246, 232), AMBER, "前衛遮蔽線 · 紅名將可穿插"),
        ("貼近區（區號 2）", (252, 236, 234), RED, "白刃肉搏 · 3 骰取高 2 決死"),
    ]
    for i, (zt, zbg, zcol, zsub) in enumerate(z_specs):
        x0 = 28 + i * (zw + zgap)
        x1 = x0 + zw
        rounded_rect(draw, [x0, zy0, x1, zy1], 14, fill=zbg, outline=zcol, width=4)
        rounded_rect(draw, [x0 + 10, zy0 + 10, x1 - 10, zy0 + 68], 10, fill=zcol)
        text_center(draw, (x0 + x1) // 2, zy0 + 39, zt, F(32, True), (255, 252, 245))
        text_center(draw, (x0 + x1) // 2, zy0 + 98, zsub, F(26, True), zcol)

    # Zone 0 content: Blue Flagship + Red R2 Reinforcement
    x0 = 28
    rounded_rect(draw, [x0 + 18, zy0 + 126, x0 + zw - 18, zy0 + 324], 12, fill=CARD, outline=BLUE, width=3)
    pr_wu = load_portrait("吳奇偉.webp", 86)
    img.paste(pr_wu, (x0 + 34, zy0 + 142), pr_wu)
    T(draw, (x0 + 136, zy0 + 142), "藍旗艦梯隊（3塊）", F(28, True), BLUE)
    for k in range(3):
        draw_cube(draw, x0 + 156 + k * 44, zy0 + 206, 32, BLUE)
    T(draw, (x0 + 34, zy0 + 260), "◆ 受近區前衛遮蔽保護！", F(27, True), BLUE)

    rounded_rect(draw, [x0 + 18, zy0 + 342, x0 + zw - 18, zy1 - 18], 12, fill=CARD, outline=RED, width=3)
    pr_dz = load_portrait("董振堂.webp", 86)
    img.paste(pr_dz, (x0 + 34, zy0 + 358), pr_dz)
    T(draw, (x0 + 136, zy0 + 358), "紅第2輪馳援（2塊）", F(28, True), RED)
    for k in range(2):
        draw_cube(draw, x0 + 156 + k * 44, zy0 + 422, 32, RED)
    T(draw, (x0 + 34, zy0 + 474), "★ 同格暴露友軍投入遠區", F(27, True), RED)

    # Zone 1 content: Blue Screen + Red Vanguard
    x1z = 28 + zw + zgap
    rounded_rect(draw, [x1z + 18, zy0 + 126, x1z + zw - 18, zy0 + 324], 12, fill=CARD, outline=BLUE, width=3)
    im_cov = load_marker("cover.png", 92)
    img.paste(im_cov, (x1z + 32, zy0 + 142), im_cov)
    T(draw, (x1z + 138, zy0 + 142), "藍前衛梯隊（3塊）", F(28, True), BLUE)
    for k in range(3):
        draw_cube(draw, x1z + 158 + k * 44, zy0 + 206, 32, BLUE)
    T(draw, (x1z + 34, zy0 + 260), "掛山地掩護（敵射 −1）", F(27, True), INK)

    rounded_rect(draw, [x1z + 18, zy0 + 342, x1z + zw - 18, zy1 - 18], 12, fill=CARD, outline=RED, width=3)
    pr_pd = load_portrait("彭德懷.webp", 86)
    img.paste(pr_pd, (x1z + 34, zy0 + 358), pr_pd)
    T(draw, (x1z + 136, zy0 + 358), "紅旗艦突擊（3塊）", F(28, True), RED)
    for k in range(3):
        draw_cube(draw, x1z + 156 + k * 44, zy0 + 422, 32, RED)
    T(draw, (x1z + 34, zy0 + 474), "★ 先鋒名將可自近區穿插！", F(27, True), RED)

    # Zone 2 content: Close combat highlights
    x2z = 28 + 2 * (zw + zgap)
    rounded_rect(draw, [x2z + 18, zy0 + 126, x2z + zw - 18, zy1 - 18], 12, fill=CARD, outline=RED, width=3)
    draw_bullets(draw, x2z + 36, zy0 + 148, zw - 72, [
        ("★ 貼近區（2＋2＝4）：", RED, F(29, True)),
        "敵我同處貼近區改擲 3 骰取較高 2 顆，最易打出 12+ 與致命重創！",
        ("★ 手榴彈穿插主場：", RED, F(29, True)),
        "未開掩護紅正規於此無視一切掩護與碉堡，10 打 1、11+ 打 2！",
        ("★ 藍中央軍於貼近區失去遠距重火器 ＋1！", BLUE, F(27, True)),
    ], F(27, False), INK, line_h=38, para_gap=10, max_y=zy1 - 24)

    # Middle Band: Full-width 4-range dice table (y = 714..1152, 438px tall)
    cy = draw_panel(draw, 28, 714, W - 28, 1152, "四段射程擲骰法（依開火方＋目標方區號相加）｜統一門檻：9~11 打 1、12+ 打 2！", RED, 31)
    ftbl = [
        ("極遠射程", "遠 ↔ 遠（和 0）", "3 骰取較低 2 顆", [(2, "red", False), (4, "blue", False), (6, "red", True)], BLUE),
        ("遠距射程", "遠 ↔ 近（和 1）", "正常擲 2 顆六面骰", [(3, "red", False), (5, "blue", False)], INK),
        ("近距射程", "近 ↔ 近／涉貼近（和 2~3）", "正常擲 2 顆六面骰", [(4, "red", False), (5, "blue", False)], INK),
        ("貼近肉搏", "貼近 ↔ 貼近（和 4）", "3 骰取較高 2 顆", [(2, "red", True), (5, "blue", False), (6, "red", False)], RED),
    ]
    fy = cy + 6
    for rname, rpair, rrule, dlist, rcol in ftbl:
        rounded_rect(draw, [50, fy, W - 50, fy + 76], 10, fill=(252, 248, 240), outline=BORDER, width=2)
        T(draw, (74, fy + 20), rname, F(31, True), rcol)
        T(draw, (254, fy + 22), rpair, F(28, False), MUTED)
        T(draw, (720, fy + 20), rrule, F(30, True), INK)
        dx0 = 1150
        for idx_d, (dv, dcol, ddrop) in enumerate(dlist):
            draw_num_die(draw, dx0 + idx_d * 86, fy + 38, 56, dv, dcol, ddrop)
        fy += 86

    # Bottom Band: 2x2 Four Advanced Rules (y = 1174..2016, 842px tall -> 408px per row!)
    advs = [
        ("① 完整火力修正算式", BLUE,
         "總和 ＝ 保留兩骰 ＋ 木塊數(1~3) ＋ 藍中央極遠／遠距(＋1) − 黑游擊(1) ＋ 旗艦將領戰術 ＋ 慢速大靶(＋1) ＋ 標定射界(＋1) ＋ 猛攻特技(＋2) − 己方掩護(1) − 目標掩護／關隘／碉堡／城防(1~2)。"),
        ("② 前衛遮蔽＆紅手榴彈穿插", RED,
         "● 近區／貼近區有存活前衛時，敵禁直擊遠區旗艦！\n● 未開掩護紅正規於貼近區（或四先鋒名將於近區），每梯隊每戰 1 次手榴彈穿插：兩骰＋敵慢速(＋1~＋2)，無視掩護 10 打 1、11+ 打 2！"),
        ("③ 致命重創＆脫離檢定", AMBER,
         "● 命中且保留雙 6 或總和 ≥ 14：額外多打 1 塊，並令敵方本戰脫離累計 −2！\n● 脫離擲兩骰（全遠區＋2、敵近迫−1、慢於敵−1、減重創罰值）≥ 9 全撤；或耗 1 迴避免骰撤出遠區！"),
        ("④ 奇襲先攻＆慢速先動機動", GREEN,
         "● 攻方移動力＞守方且木塊≤守方，擲單骰 5～6 奇襲：守方入近區、失首輪掩護、第 1 輪攻方先開火扣血！\n● 每輪「慢速方先動」換區或掛掩護；第 2 輪同格暴露友軍自動馳援；上限 3 輪（山霧 2 輪）戰後爭權！"),
    ]
    cw, ch = 760, 410
    for i, (at, acol, atxt) in enumerate(advs):
        r, c = divmod(i, 2)
        ax0 = 28 + c * (cw + 24)
        ay0 = 1174 + r * (ch + 20)
        cy = draw_panel(draw, ax0, ay0, ax0 + cw, ay0 + ch, at, acol, 31)
        draw_wrapped(draw, ax0 + 24, cy + 4, cw - 48, atxt, F(28, False), INK, line_h=40, max_y=ay0 + ch - 12)

    save_fig(img, "fig07_mountain_battle_board.png")

# ==============================================================================
# 圖例十四：遵義三區山地野戰一輪完整實戰拆解（fig14，2×2 大字格）
# ==============================================================================
def make_fig14():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十四｜遵義三區山地野戰一輪完整實戰拆解",
        "紅三軍團（彭德懷·6塊·移4）於 1708 遵義強攻中央一縱（吳奇偉·6塊·移3），逐段示範算式！"
    )

    cw, ch = 760, 896
    gx, gy = 24, 24

    # Q1: Surprise Check
    x0, y0 = 28, 152
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "步驟①｜開戰奇襲檢定（快打慢、少打多）", GREEN, 31)
    draw_revealed_counter(img, x0 + 124, cy + 94, 148, "red", "彭德懷.webp", "紅三軍團", "6塊·移4")
    text_center(draw, x0 + 250, cy + 94, "強攻", F(32, True), RED)
    draw_revealed_counter(img, x0 + 378, cy + 94, 148, "blue", "吳奇偉.webp", "中央一縱", "6塊·移3")
    draw_die(draw, x0 + 564, cy + 94, 86, 5, "red")
    text_center(draw, x0 + 670, cy + 94, "成功！", F(32, True), RED)

    rounded_rect(draw, [x0 + 22, cy + 200, x0 + cw - 22, y0 + ch - 22], 12, fill=GREEN_BG, outline=GREEN, width=2)
    draw_bullets(draw, x0 + 44, cy + 222, cw - 88, [
        ("● 符合奇襲前提：紅移 4 ＞ 藍移 3 且木塊 6 ≤ 6！", GREEN, F(29, True)),
        "● 攻方擲單骰得 5（5～6 奇襲成功！）。",
        "● 雙方各 6 塊編成「旗艦梯隊（3塊）＋ 第 2 梯隊（3塊）」。",
        ("★ 奇襲三大紅利：", RED, F(29, True)),
        "① 守方喪失首輪一切地形與碉堡掩護；② 藍軍被迫開局落入近區（1）；③ 第 1 輪改由紅軍「先開火先扣敵血」，存活藍軍才還擊！",
    ], F(28, False), INK, line_h=41, para_gap=12, max_y=y0 + ch - 28)

    # Q2: Firepower & Critical Hit
    x0, y0 = 28 + cw + gx, 152
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "步驟②｜遠距開火與致命重創實算（總和 14！）", RED, 31)
    T(draw, (x0 + 26, cy + 4), "紅旗艦（遠 0）射 藍旗艦（近 1）→ 遠距擲 2 骰：", F(28, True), INK)
    draw_die(draw, x0 + 82, cy + 96, 76, 4, "red")
    text_center(draw, x0 + 148, cy + 96, "＋", F(34, True), INK)
    draw_die(draw, x0 + 214, cy + 96, 76, 5, "blue")
    T(draw, (x0 + 264, cy + 56), "＝ 9 ＋ 木塊(3) ＋ 彭德懷(2)", F(29, True), INK)
    T(draw, (x0 + 264, cy + 104), "＝ 14！（≥12打2＋重創再打1！）", F(28, True), RED)

    im_crit = load_marker("crit_damage.png", 104)
    rounded_rect(draw, [x0 + 22, cy + 178, x0 + cw - 22, y0 + ch - 22], 12, fill=RED_BG, outline=RED, width=2)
    img.paste(im_crit, (x0 + 42, cy + 198), im_crit)
    draw_wrapped(draw, x0 + 164, cy + 202, cw - 208,
                 "★ 單發直接轟掉 3 塊，瞬間全殲藍第 1 梯隊！藍方本戰後續脫離永久累計 −2！",
                 F(29, True), RED, line_h=41)
    draw_bullets(draw, x0 + 42, cy + 344, cw - 84, [
        "● 吳奇偉旗艦自動轉交至存活的藍第 2 梯隊。",
        ("● 存活藍隊隨即還擊：", BLUE, F(29, True)),
        "藍第 2 梯隊（3塊）擲 3＋5＝8 ＋木塊 3 ＋藍遠距重火器 1 ＋吳奇偉戰術 2 ＝ 14，亦反轟重創紅軍！",
    ], F(28, False), INK, line_h=41, para_gap=14, max_y=y0 + ch - 28)

    # Q3: Red Close Assault Grenade
    x0, y0 = 28, 152 + ch + gy
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "步驟③｜紅軍正規【手榴彈近戰穿插】（無視掩護！）", AMBER, 31)
    rounded_rect(draw, [x0 + 22, cy, x0 + cw - 22, cy + 176], 12, fill=GOLD_BG, outline=BRASS, width=2)
    draw_die(draw, x0 + 82, cy + 88, 76, 5, "red")
    text_center(draw, x0 + 148, cy + 88, "＋", F(34, True), INK)
    draw_die(draw, x0 + 214, cy + 88, 76, 5, "blue")
    T(draw, (x0 + 264, cy + 40), "＝ 10 ＋ 敵慢速(移3＋1) ＝ 11！", F(28, True), RED)
    T(draw, (x0 + 264, cy + 94), "→ 11+ 直打 2 塊！（10 打 1）", F(29, True), INK)

    im_gr = load_marker("grenade_used.png", 104)
    img.paste(im_gr, (x0 + 36, cy + 206), im_gr)
    draw_wrapped(draw, x0 + 158, cy + 208, cw - 196,
                 "每支未開掩護之紅軍正規梯隊每戰限 1 次（用畢擺放【穿插已用】標記）！",
                 F(28, True), AMBER, line_h=40)
    draw_bullets(draw, x0 + 36, cy + 344, cw - 72, [
        "● 位置條件：紅正規位於貼近區（或林／彭／陳／羅率領於近區），且敵方有梯隊在近區或貼近區。",
        "● 慢速加成：敵移動力 ≤ 2 加 ＋2、移動力 3 加 ＋1。",
        ("★ 專剋周渾元築碉、婁山關關隘與永久碉堡防線——完全無視所有掩護！", RED, F(29, True)),
    ], F(28, False), INK, line_h=41, para_gap=14, max_y=y0 + ch - 22)

    # Q4: Maneuver & Breakaway
    x0, y0 = 28 + cw + gx, 152 + ch + gy
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "步驟④｜慢速先動機動、強脫檢定與迴避撤退", BLUE, 31)
    im_cov = load_marker("cover.png", 92)
    im_ev = load_marker("evasive.png", 92)
    img.paste(im_cov, (x0 + 32, cy + 4), im_cov)
    draw_wrapped(draw, x0 + 142, cy + 4, cw - 172,
                 "慢速藍方先動：退至遠區掛【山地掩護】（敵火 −1，自身下輪開火亦 −1）；紅方衝入近區壓迫！",
                 F(28, False), INK, line_h=39)

    rounded_rect(draw, [x0 + 22, cy + 166, x0 + cw - 22, cy + 464], 12, fill=RED_BG, outline=RED, width=2)
    T(draw, (x0 + 42, cy + 182), "方式甲｜擲兩骰脫離（門檻 ≥ 9）：", F(29, True), RED)
    draw_die(draw, x0 + 84, cy + 266, 68, 3, "red")
    draw_die(draw, x0 + 162, cy + 266, 68, 4, "blue")
    draw_wrapped(draw, x0 + 216, cy + 234, cw - 256,
                 "7 ＋全遠區 2 −敵壓迫 1 −慢於敵 1 −重創 2 ＝ 5（＜ 9）",
                 F(28, True), INK, line_h=39)
    draw_wrapped(draw, x0 + 42, cy + 340, cw - 84,
                 "→ 脫離失敗！被迫續戰第 2 輪（開火前雙方同格已暴露友軍自動投入遠區馳援）！",
                 F(28, True), RED, line_h=40, max_y=cy + 458)

    rounded_rect(draw, [x0 + 22, cy + 488, x0 + cw - 22, y0 + ch - 22], 12, fill=GREEN_BG, outline=GREEN, width=2)
    T(draw, (x0 + 42, cy + 506), "方式乙｜消耗 1 枚【迴避機動】（免擲骰！）", F(29, True), GREEN)
    img.paste(im_ev, (x0 + 42, cy + 566), im_ev)
    draw_wrapped(draw, x0 + 154, cy + 564, cw - 196,
                 "全在遠區或僅剩 1 梯隊 → 全隊立即安全撤出；否則先撤走 1 支遠區梯隊，餘部續戰！",
                 F(28, False), INK, line_h=40, max_y=y0 + ch - 28)

    save_fig(img, "fig14_battle_worked_walkthrough.png")

# ==============================================================================
# 圖例十五：五大機場留駐生命週期 ＋ 雙骰動態山區天象（fig15）
# ==============================================================================
def make_fig15():
    H = 2000
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十五｜五大機場攻堅留駐生命週期 ＋ 雙骰動態山區天象",
        "機場須「亮牌打贏守軍＋紅真身留駐」方停飛；戰略雙骰自然開出雙 1／雙 6 即觸發天象！"
    )

    gc1 = crop_map_svg_box(6041 - 460, 4438 - 270, 6041 + 460, 4438 + 270, 460, 212)
    im_air = load_marker("air_recon.png", 104)
    im_para = load_marker("airbase_paralyzed.png", 104)

    stages = [
        ("階段①｜紅問號進機場格 → 佯攻不翻牌！", BLUE, "s1", [
            "● 紅軍問號進格絕不自動翻牌（可演「佯攻貴陽」調動敵軍）。",
            ("● 預設 3 塊藍軍守軍尚存 → 該機場照常起降運作！", BLUE, F(29, True)),
        ]),
        ("階段②｜亮牌圍殲守軍且真身留駐 → 機場癱瘓停飛！", RED, "s2", [
            "● 紅軍主動亮牌交戰打光全部藍守軍（守軍不計戰損分數）。",
            ("● 紅明牌真身留駐且無國軍真身期間，擺放【紅控停飛】標記！", RED, F(29, True)),
        ]),
        ("階段③｜紅真身一旦撤離或蓋回問號 → 機場立刻復飛！", GREEN, "s3", [
            "● 紅軍開走或執行【1. 隱匿佈霧】蓋牌，立刻撤除停飛標記。",
            ("● 機場跑道即刻恢復起降（藍守軍不重生，紅可再亮牌接管）！", GREEN, F(29, True)),
        ]),
    ]

    sh, sgap = 296, 26
    for i, (st_t, col, key, bullets) in enumerate(stages):
        y0 = 150 + i * (sh + sgap)
        y1 = y0 + sh
        cy = draw_panel(draw, 28, y0, W - 28, y1, st_t, col, 31)
        img.paste(gc1, (50, cy - 2))
        rounded_rect(draw, [50, cy - 2, 510, cy + 210], 10, fill=None, outline=col, width=3)
        if key == "s1":
            draw_q_counter(img, 184, cy + 104, 108, "red")
            for k in range(3):
                draw_cube(draw, 336 + k * 42, cy + 104, 34, BLUE)
        elif key == "s2":
            draw_revealed_counter(img, 182, cy + 104, 134, "red", "彭德懷.webp", "紅軍佔領", "明牌留駐")
            img.paste(im_para, (336, cy + 52), im_para)
        else:
            img.paste(im_air, (118, cy + 52), im_air)
            draw_q_counter(img, 366, cy + 104, 108, "red")

        draw_bullets(draw, 540, cy + 14, W - 594, bullets, F(29, False), INK, line_h=44, para_gap=18, max_y=y1 - 12)
        if i < 2:
            draw_arrow(draw, 280, y1 + 2, 280, y1 + sgap - 2, fill=BRASS, width=10, head=18)

    # Bottom 2 Weather Cards (y = 1122..1976, 854px tall!)
    wy0, wy1 = 1122, 1976
    cw = 760
    # Left: Double-1 Fog
    cy = draw_panel(draw, 28, wy0, 28 + cw, wy1, "動態天象甲｜自然雙 1 → 【黔北濃霧停飛】", BLUE, 31)
    rounded_rect(draw, [50, cy, 28 + cw - 22, cy + 190], 12, fill=BLUE_BG, outline=BLUE, width=2)
    draw_die(draw, 134, cy + 78, 80, 1, "red")
    draw_die(draw, 232, cy + 78, 80, 1, "blue")
    text_center(draw, 183, cy + 154, "自然紅 1 ＋ 藍 1", F(28, True), BLUE)
    draw_arrow(draw, 294, cy + 95, 396, cy + 95, fill=BLUE, width=10, head=24)
    im_fog = load_marker("weather_fog.png", 142)
    img.paste(im_fog, (424, cy + 24), im_fog)
    text_center(draw, 660, cy + 76, "全線停飛", F(32, True), BLUE)
    text_center(draw, 660, cy + 124, "換邊放晴", F(28, True), MUTED)

    draw_bullets(draw, 50, cy + 216, cw - 44, [
        "● 觸發時機：任何偵查、空襲、伏擊、奪船、搶修、增援或奪權之紅藍戰略雙骰。",
        ("● 立即效果：國軍五大機場全線暫時停飛！", BLUE, F(30, True)),
        "  禁止空軍高空偵照與空襲轟炸，【表一】空援 ＋1 同步暫時歸零！",
        ("● 消散時機：待「下一次主動權易手」自動放晴復飛！", GREEN, F(29, True)),
    ], F(29, False), INK, line_h=43, para_gap=16, max_y=wy1 - 18)

    # Right: Double-6 Flood
    rx0 = W - 28 - cw
    cy = draw_panel(draw, rx0, wy0, W - 28, wy1, "動態天象乙｜自然雙 6 → 【赤水山洪暴漲】", RED, 31)
    rounded_rect(draw, [rx0 + 22, cy, W - 50, cy + 190], 12, fill=RED_BG, outline=RED, width=2)
    draw_die(draw, rx0 + 106, cy + 78, 80, 6, "red")
    draw_die(draw, rx0 + 204, cy + 78, 80, 6, "blue")
    text_center(draw, rx0 + 155, cy + 154, "自然紅 6 ＋ 藍 6", F(28, True), RED)
    draw_arrow(draw, rx0 + 266, cy + 95, rx0 + 368, cy + 95, fill=RED, width=10, head=24)
    im_flood = load_marker("weather_flood.png", 142)
    img.paste(im_flood, (rx0 + 396, cy + 24), im_flood)
    text_center(draw, rx0 + 632, cy + 76, "涉水 −1", F(32, True), RED)
    text_center(draw, rx0 + 632, cy + 124, "沖毀浮橋", F(28, True), AMBER)

    draw_bullets(draw, rx0 + 22, cy + 216, cw - 44, [
        "● 觸發時機：同左（若為偵查擲出雙 6，仍照常觸發天然雙六保底 11 必中！）。",
        ("● 效果①：下次無橋涉赤水河單骰 −1（最低 1）！", RED, F(30, True)),
        ("● 效果②：若場上有紅軍臨時浮橋，立刻沖毀 1 座！", AMBER, F(29, True)),
        "● 消散時機：完成下一次無橋赤水河涉水後即自動解除！",
    ], F(29, False), INK, line_h=43, para_gap=16, max_y=wy1 - 18)

    save_fig(img, "fig15_airbase_and_weather.png")

# ==============================================================================
# 圖例十六：新手上桌連續四動真實版圖實戰演練（fig16，2×2 上圖下大字）
# ==============================================================================
def make_fig16():
    H = 2020
    img = Image.new("RGBA", (W, H), BG)
    draw = draw_header(
        img,
        "圖例十六｜新手上桌連續四動真實版圖實戰演練",
        "拆堆佯攻交權 → 空地佈哨保權 → 空偵中計爭權 → 【9. 主動翻牌】＋【1. 隱匿佈霧】保權二連擊！"
    )

    cw, ch = 760, 906
    gx, gy = 24, 24
    msx0, msy0, msw, msh = 5160, 1920, 1820, 1660
    map_w, map_h = 716, 360

    def paste_map(x0, cy):
        mc = crop_map_svg_box(msx0, msy0, msx0 + msw, msy0 + msh, map_w, map_h)
        img.paste(mc, (x0 + 22, cy))
        rounded_rect(draw, [x0 + 22, cy, x0 + 22 + map_w, cy + map_h], 10, fill=None, outline=BRASS, width=3)
        def mp(mx, my):
            return (int(x0 + 22 + (mx - msx0) * (map_w / msw)), int(cy + (my - msy0) * (map_h / msh)))
        return mp

    # Q1: Move 1 Red split-stack feint -> Handover
    x0, y0 = 28, 152
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "第一動｜紅【2. 行軍】：拆堆佯攻 → 交權", RED, 31)
    mp = paste_map(x0, cy)
    p_tu, p_mt, p_lb = mp(5683, 2165), mp(5683, 2991), mp(6041, 3198)
    draw_q_counter(img, p_mt[0] - 18, p_mt[1], 60, "red")
    draw_arrow(draw, p_mt[0] + 24, p_mt[1] + 10, p_lb[0] - 28, p_lb[1] - 6, fill=RED, width=8, head=18)
    draw_q_counter(img, p_lb[0] - 12, p_lb[1] - 10, 60, "red", glow=BRASS_LIGHT)
    draw_q_counter(img, p_lb[0] + 18, p_lb[1] + 14, 60, "red", glow=BRASS_LIGHT)
    draw_q_counter(img, p_tu[0], p_tu[1], 60, "red", glow=(64, 180, 106))
    draw_arrow(draw, p_tu[0] - 10, p_tu[1] - 18, p_tu[0] - 64, p_tu[1] - 54, fill=GREEN, width=7, head=16)

    draw_bullets(draw, x0 + 26, cy + map_h + 18, cw - 52, [
        "① 宣告未暴露輕裝支隊 → 全體紅問號獲 6 點高速！",
        "② 茅台 3 枚只勾 2 枚（1 留守）＋同時勾選土城 1 枚。",
        "③ 茅台 2 枚成疊進魯班場；土城 1 枚異格向北佯攻！",
        ("★ 移動完畢 → 無條件移交主動權給藍方！", RED, F(29, True)),
    ], F(28, False), INK, line_h=41, para_gap=12, max_y=y0 + ch - 16)

    # Q2: Move 2 Blue Scout -> Keep!
    x0, y0 = 28 + cw + gx, 152
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "第二動｜藍【7-1. 偵察兵】：空地卡關 → 保權！", BLUE, 31)
    mp = paste_map(x0, cy)
    p_lb, p_ls, p_zy = mp(6041, 3198), mp(6399, 2991), mp(6399, 3405)
    draw_q_counter(img, p_lb[0] - 12, p_lb[1] - 10, 58, "red")
    draw_q_counter(img, p_lb[0] + 18, p_lb[1] + 14, 58, "red")
    draw_q_counter(img, p_zy[0], p_zy[1], 62, "blue")
    im_sk = load_marker("scout_kmt.png", 72)
    img.paste(im_sk, (p_ls[0] - 36, p_ls[1] - 36), im_sk)
    draw_arrow(draw, p_zy[0], p_zy[1] - 36, p_ls[0], p_ls[1] + 34, fill=BLUE, width=8, head=18)

    draw_bullets(draw, x0 + 26, cy + map_h + 18, cw - 52, [
        "● 藍方見遵義 2 格內 1707 婁山關無人駐守，先派 1 枚藍偵察兵潛伏卡關。",
        "● 因格內無紅軍問號，空地佈哨直接【保留主動權】！",
        "● 日後紅問號只要踩入婁山關即自動掛【情報】。",
        ("★ 藍方不交權，立即接著執行第三動！", BLUE, F(29, True)),
    ], F(28, False), INK, line_h=41, para_gap=12, max_y=y0 + ch - 16)

    # Q3: Move 3 Blue Air Recon hits Blank -> VforI Red steals!
    x0, y0 = 28, 152 + ch + gy
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "第三動｜藍空偵 11+ 中空白計 → 爭權遭紅搶權！", AMBER, 31)
    mp = paste_map(x0, cy)
    p_lb = mp(6041, 3198)
    draw_q_counter(img, p_lb[0] - 20, p_lb[1] - 10, 62, "red")
    draw_q_counter(img, p_lb[0] + 28, p_lb[1] + 12, 62, "red")
    draw.line([(p_lb[0] + 2, p_lb[1] - 14), (p_lb[0] + 54, p_lb[1] + 38)], fill=RED, width=7)
    im_air = load_marker("air_recon.png", 72)
    img.paste(im_air, (p_lb[0] - 106, p_lb[1] - 26), im_air)

    ty = cy + map_h + 16
    draw_die(draw, x0 + 68, ty + 34, 60, 4, "red")
    draw_die(draw, x0 + 138, ty + 34, 60, 5, "blue")
    T(draw, (x0 + 182, ty + 14), "＋2(2敵) ＝ 11 翻出【空白疑兵】！", F(29, True), RED)
    draw_bullets(draw, x0 + 26, ty + 84, cw - 52, [
        "● 紅將此空白歸入紅一儲備；翻空白不得保權，強制【爭權】！",
    ], F(28, False), INK, line_h=40, para_gap=10)
    draw_die(draw, x0 + 78, ty + 216, 66, 5, "red")
    text_center(draw, x0 + 144, ty + 216, "對", F(30, True), INK)
    draw_die(draw, x0 + 210, ty + 216, 66, 3, "blue")
    T(draw, (x0 + 260, ty + 196), "紅 5 ＞ 藍 3 → 紅搶回主動權！", F(30, True), RED)
    draw_wrapped(draw, x0 + 26, ty + 276, cw - 52,
                 "★ 空白誘餌反奪節奏！對手花了空偵卻被逼進爭權丟掉主動權。", F(28, True), AMBER, line_h=40, max_y=y0 + ch - 16)

    # Q4: Move 4 Red Active Flip (9) + Hide & Fog (1)
    x0, y0 = 28 + cw + gx, 152 + ch + gy
    cy = draw_panel(draw, x0, y0, x0 + cw, y0 + ch, "第四動｜紅【9. 主動翻牌】＋【1. 隱匿佈霧】二連擊！", GREEN, 30)
    mp = paste_map(x0, cy)
    p_tu, p_zy = mp(5683, 2165), mp(6399, 3405)
    draw_q_counter(img, p_tu[0], p_tu[1], 62, "red")
    draw_arrow(draw, p_tu[0] + 24, p_tu[1] + 26, p_zy[0] - 34, p_zy[1] - 30, fill=BLUE, width=8, head=18)
    draw_q_counter(img, p_zy[0] - 18, p_zy[1] - 8, 62, "red", glow=(64, 180, 106))
    draw_q_counter(img, p_zy[0] + 20, p_zy[1] + 16, 62, "red", glow=(64, 180, 106))

    draw_bullets(draw, x0 + 26, cy + map_h + 18, cw - 52, [
        "① 紅三在遵義暴露且儲備 0：先【9. 主動翻牌】公開翻開土城空白撤回紅三儲備（1/1）→ 保留主動權！",
        ("② 緊接【1. 隱匿佈霧】：紅三蓋回問號並帶上剛存的空白洗混 → 依舊保留主動權，無縫再出招！", GREEN, F(28, True)),
    ], F(28, False), INK, line_h=41, para_gap=16, max_y=y0 + ch - 16)

    save_fig(img, "fig16_four_action_walkthrough.png")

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
    print("ALL 16 EYE-FRIENDLY LARGE-FONT RULEBOOK FIGURES GENERATED SUCCESSFULLY!")
