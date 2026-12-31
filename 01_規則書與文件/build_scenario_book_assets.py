#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式劇本書 — 十三張真實版圖開局配置圖例生成器（#00 教學局 + #01～#12 戰役）
護眼大字強化版（直式 A4 滿寬 188mm 實印標準：1800×1280 畫布，全圖所有文字 ≥ 28～42px ≈ 8.3～12.4pt）：
  1. 頂部雙層典藏標題欄：42px 宋體主標（12.4pt）＋ 30px 先手／縱隊／勝負類型／整編狀態列（8.9pt）
  2. 地圖四色雙面問號算子放大加粗、角標 ×2/×3/×4 達 29px（8.6pt）、五大機場守軍 29px（8.6pt）
  3. 紅／藍／雙方目標、斷渡、增援與扎西標示牌全面放大至 29～30px（8.6～8.9pt），
     搭載多環防重疊與城名避讓排佈演算法＋高對比引線，確保零蓋字、不遮關鍵城名
  4. 劇本 12（四省合圍）左全圖＋右中路核心區 1.9 倍放大特寫框，內外標籤分流零互撞
  5. 底部寬敞四列護眼大字清點與圖例卡片（29～32px ≈ 8.6～9.5pt，圖示放大至 42～44px）
內建逐字缺字斷言（零方框）、零英文縮寫斷言、最小字級硬性下限斷言（≥ 28px）與 2D 零重疊核驗。
"""
import os
import re
import json
import math
import subprocess
from collections import defaultdict
from PIL import Image, ImageDraw, ImageFont

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
ASSETS = os.path.join(WEB, "assets")
MARKERS_DIR = os.path.join(ASSETS, "markers")
PORTRAITS_DIR = os.path.join(ASSETS, "portraits")
OUT_DIR = os.path.join(ASSETS, "scenarios")
os.makedirs(OUT_DIR, exist_ok=True)

FONT_SERIF = "/System/Library/Fonts/Supplemental/Songti.ttc"
FONT_SANS = "/System/Library/Fonts/STHeiti Medium.ttc"
FONT_SANS_LIGHT = "/System/Library/Fonts/STHeiti Light.ttc"

# Eye-care minimum font size on 1800px-wide canvas (printed at 188mm = 532.9pt -> 28px = 8.29pt, 29px = 8.59pt)
MIN_FONT_PX = 28

_font_cache = {}
_miss_cache = {}


def F(size, bold=True, serif=False):
    assert size >= MIN_FONT_PX, f"Font size {size}px violates eye-care floor ({MIN_FONT_PX}px)!"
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


def sanitize_text(text):
    # Replace U+30FB middle dot with font-safe U+00B7; strip bitmap emoji
    s = text.replace("・", "·").replace("👑 ", "").replace("👑", "")
    s = re.sub(r"[\U0001F000-\U0001FFFF]", "", s)
    return s


def verify_text_rules(font, text):
    # 1) Zero English letters/abbreviations on player-facing canvas
    eng = re.findall(r"[A-Za-z]+", text)
    if eng:
        raise ValueError(f"FORBIDDEN ENGLISH TEXT ON CANVAS: {eng!r} in {text!r}")
    # 2) Zero missing glyphs in target font
    fid = id(font)
    if fid not in _miss_cache:
        _miss_cache[fid] = bytes(font.getmask("\ue000"))
    miss = _miss_cache[fid]
    for ch in text:
        if ch in " \n\t":
            continue
        b = bytes(font.getmask(ch))
        if not b or b == miss:
            raise ValueError(f"MISSING GLYPH: {repr(ch)} U+{ord(ch):04X} in {text!r}")


def T(draw, xy, txt, font, fill):
    txt = sanitize_text(txt)
    verify_text_rules(font, txt)
    draw.text(xy, txt, font=font, fill=fill)


def text_center(draw, cx, cy, txt, font, fill):
    txt = sanitize_text(txt)
    verify_text_rules(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    draw.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), txt, font=font, fill=fill)


def text_vcenter(draw, x, cy, txt, font, fill):
    txt = sanitize_text(txt)
    verify_text_rules(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    th = bb[3] - bb[1]
    draw.text((x - bb[0], cy - th / 2 - bb[1]), txt, font=font, fill=fill)


def measure_text(draw, txt, font):
    txt = sanitize_text(txt)
    verify_text_rules(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    return (bb[2] - bb[0], bb[3] - bb[1])


def rounded_rect(draw, xy, radius, fill=None, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


# Palette
BG = (249, 244, 234)
DARK = (40, 28, 18)
DARK_SUB = (58, 38, 22)
BRASS = (182, 134, 46)
BRASS_LIGHT = (246, 214, 146)
INK = (30, 20, 12)
MUTED = (82, 66, 48)
RED = (172, 34, 26)
RED_SOFT = (252, 234, 230)
BLACK_G = (38, 38, 42)
BLACK_SOFT = (236, 234, 230)
BLUE = (24, 70, 132)
BLUE_SOFT = (232, 242, 254)
WHITE_EDGE = (114, 90, 62)
WHITE_SOFT = (248, 242, 228)
GREEN = (26, 122, 66)
GOLD = (164, 104, 12)
GOLD_SOFT = (254, 244, 212)
PURPLE = (112, 42, 138)

AIRBASE_GARRISONS = {
    "1602": ("重慶", 3),
    "1610": ("貴陽", 3),
    "0515": ("昆明", 3),
    "1304": ("瀘州", 2),
    "1104": ("宜賓", 2),
}

# Load map & game data
MAP_IMG = Image.open(os.path.join(ASSETS, "map_board.webp")).convert("RGBA")
MW, MH = MAP_IMG.size
SVG_W, SVG_H = 9933.0, 7016.0
SX = MW / SVG_W
SY = MH / SVG_H
HEX_R_SVG = 238.7  # exact flat-top hex radius in SVG coordinates

_marker_cache = {}
_portrait_cache = {}


def load_marker(name, size):
    key = (name, size)
    if key not in _marker_cache:
        im = Image.open(os.path.join(MARKERS_DIR, name)).convert("RGBA")
        _marker_cache[key] = im.resize((size, size), Image.LANCZOS)
    return _marker_cache[key]


def load_portrait(name, size):
    key = (name, size)
    if key not in _portrait_cache:
        im = Image.open(os.path.join(PORTRAITS_DIR, name)).convert("RGBA")
        w, h = im.size
        m = min(w, h)
        im = im.crop(((w - m) // 2, 0, (w + m) // 2, m))
        _portrait_cache[key] = im.resize((size, size), Image.LANCZOS)
    return _portrait_cache[key]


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


def draw_flat_hex(draw, cx, cy, r_px, outline, width=5, fill=None):
    pts = []
    for k in range(6):
        ang = math.radians(60 * k)
        pts.append((cx + r_px * math.cos(ang), cy + r_px * math.sin(ang)))
    if fill:
        draw.polygon(pts, fill=fill)
    draw.polygon(pts, outline=outline, width=width)


def draw_suit_pip(draw, cx, cy, r, kind, fill):
    """Draw crisp geometric suit pip (star/diamond/circle/triangle) without tiny font calls."""
    if kind == "star":
        pts = []
        for i in range(10):
            ang = math.radians(-90 + i * 36)
            rad = r if i % 2 == 0 else r * 0.44
            pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        draw.polygon(pts, fill=fill)
    elif kind == "diamond":
        pts = [(cx, cy - r), (cx + r * 0.85, cy), (cx, cy + r), (cx - r * 0.85, cy)]
        draw.polygon(pts, fill=fill)
    elif kind == "circle":
        draw.ellipse([cx - r * 0.82, cy - r * 0.82, cx + r * 0.82, cy + r * 0.82], fill=fill)
    elif kind == "triangle":
        pts = [(cx, cy - r * 0.92), (cx + r * 0.95, cy + r * 0.78), (cx - r * 0.95, cy + r * 0.78)]
        draw.polygon(pts, fill=fill)


def draw_mini_q(img, cx, cy, size, color_key, count=1, has_baggage=False, badge_font_px=29, badge_side="right"):
    """Draw a high-contrast question-mark counter with bold vector pip and eye-care stack badge."""
    draw = ImageDraw.Draw(img)
    styles = {
        "red":   ((178, 36, 28),  (250, 214, 140), (255, 248, 236), "star"),
        "black": ((38, 38, 42),   (226, 198, 138), (252, 246, 232), "diamond"),
        "blue":  ((26, 70, 134),  (230, 206, 148), (246, 250, 255), "circle"),
        "white": ((248, 240, 224),(108, 84, 58),   (34, 24, 14),    "triangle"),
    }
    fill, edge, ink, pip = styles[color_key]
    r = size // 2
    rad = max(7, size // 6)
    # Drop shadow
    rounded_rect(draw, [cx - r + 3, cy - r + 4, cx + r + 3, cy + r + 4], rad, fill=(20, 12, 6, 138))
    # Outer white halo for crisp terrain separation
    rounded_rect(draw, [cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3], rad + 2, fill=(255, 252, 246, 230))
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], rad, fill=fill, outline=edge, width=3)
    # Vector suit pip tucked cleanly into upper-left corner (never collides with ？)
    pip_r = max(4.2, size * 0.10)
    draw_suit_pip(draw, cx - r + pip_r + 5, cy - r + pip_r + 5, pip_r, pip, ink)
    # Bold serif question mark (strictly >= MIN_FONT_PX)
    q_fsize = max(MIN_FONT_PX, int(round(size * 0.58)))
    q_ox = 3 if size >= 46 else 1
    q_oy = 3 if size >= 46 else 2
    text_center(draw, cx + q_ox, cy + q_oy, "？", F(q_fsize, True, True), ink)

    bbox = [cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4]

    # Stack count badge (eye-care bold >= 28-29px!)
    if count >= 2:
        btxt = f"×{count}"
        bfnt = F(max(MIN_FONT_PX, badge_font_px), True)
        tw, th = measure_text(draw, btxt, bfnt)
        bw = tw + 14
        bh = th + 10
        if badge_side == "left":
            bx0 = cx - r - bw // 2 - 4
        else:
            bx0 = cx + r - bw // 2 + 4
        by0 = cy - r - bh // 2 - 4
        bx1 = bx0 + bw
        by1 = by0 + bh
        rounded_rect(draw, [bx0 + 2, by0 + 2, bx1 + 2, by1 + 2], 8, fill=(22, 12, 4, 150))
        rounded_rect(draw, [bx0, by0, bx1, by1], 8, fill=(255, 212, 64), outline=(38, 18, 4), width=3)
        text_center(draw, (bx0 + bx1) // 2, (by0 + by1) // 2, btxt, bfnt, (28, 14, 4))
        bbox[0] = min(bbox[0], bx0 - 2)
        bbox[1] = min(bbox[1], by0 - 2)
        bbox[2] = max(bbox[2], bx1 + 2)
        bbox[3] = max(bbox[3], by1 + 2)

    # Baggage badge if carrying heavy HQ baggage
    if has_baggage:
        bsz = max(28, int(size * 0.56))
        bim = load_marker("baggage.png", bsz)
        bx = cx - r - 10
        by = cy + r - bsz + 8
        img.paste(bim, (bx, by), bim)
        bbox[0] = min(bbox[0], bx)
        bbox[3] = max(bbox[3], by + bsz)

    return tuple(bbox)


def draw_mini_revealed(img, cx, cy, size, color_key, portrait_file, short_name):
    """Draw Tutorial #00 revealed counter with eye-care 29px top/bottom callout pills."""
    draw = ImageDraw.Draw(img)
    fill = RED if color_key == "red" else BLUE
    r = size // 2
    rad = max(8, size // 6)
    rounded_rect(draw, [cx - r + 3, cy - r + 4, cx + r + 3, cy + r + 4], rad, fill=(24, 14, 8, 145))
    rounded_rect(draw, [cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], rad + 2, fill=(255, 224, 112))
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], rad, fill=fill, outline=(255, 246, 214), width=3)
    psz = max(44, int(size * 0.80))
    pr = load_portrait(portrait_file, psz)
    px = cx - psz // 2
    py = cy - psz // 2
    img.paste(pr, (px, py), pr)
    draw.rectangle([px, py, px + psz, py + psz], outline=BRASS_LIGHT, width=2)

    # Top pill: "明牌" (29px = 8.6pt)
    f_top = F(29, True)
    tw_t, th_t = measure_text(draw, "明牌", f_top)
    pw_t, ph_t = tw_t + 16, th_t + 8
    tx0, ty0 = cx - pw_t // 2, cy - r - ph_t + 4
    rounded_rect(draw, [tx0, ty0, tx0 + pw_t, ty0 + ph_t], 8, fill=(255, 212, 66), outline=(42, 20, 4), width=3)
    text_center(draw, cx, ty0 + ph_t // 2, "明牌", f_top, (30, 16, 4))

    # Bottom pill: short_name e.g. "紅一軍團" (29px = 8.6pt)
    f_bot = F(29, True)
    tw_b, th_b = measure_text(draw, short_name, f_bot)
    pw_b, ph_b = tw_b + 16, th_b + 8
    bx0, by0 = cx - pw_b // 2, cy + r - 4
    rounded_rect(draw, [bx0, by0, bx0 + pw_b, by0 + ph_b], 8, fill=(38, 22, 12), outline=(252, 214, 128), width=3)
    text_center(draw, cx, by0 + ph_b // 2, short_name, f_bot, (255, 236, 178))

    return (
        min(cx - r - 4, tx0 - 2, bx0 - 2),
        ty0 - 2,
        max(cx + r + 4, tx0 + pw_t + 2, bx0 + pw_b + 2),
        by0 + ph_b + 2,
    )


def measure_airbase_badge(draw, cubes_n, fsize=29, compact=False):
    lbl = f"守軍{cubes_n}" if compact else f"機場守軍{cubes_n}"
    fnt = F(fsize, True)
    tw, th = measure_text(draw, lbl, fnt)
    csz = 16
    cgap = 4
    cubes_w = cubes_n * csz + (cubes_n - 1) * cgap
    pw = 10 + cubes_w + 8 + tw + 10
    ph = max(th + 12, csz + 18)
    return pw, ph, lbl, csz, cgap, cubes_w


def draw_airbase_cubes_badge(draw, cx, cy, cubes_n, fsize=29, compact=False):
    """Draw high-contrast horizontal blue garrison badge with 29px (8.6pt) bold label."""
    pw, ph, lbl, csz, cgap, cubes_w = measure_airbase_badge(draw, cubes_n, fsize=fsize, compact=compact)
    x0 = int(round(cx - pw / 2))
    y0 = int(round(cy - ph / 2))
    rounded_rect(draw, [x0 + 2, y0 + 3, x0 + pw + 2, y0 + ph + 3], 8, fill=(16, 10, 6, 145))
    rounded_rect(draw, [x0, y0, x0 + pw, y0 + ph], 8, fill=(18, 46, 92, 245), outline=(244, 218, 156), width=3)
    sx = x0 + 10
    cy_c = y0 + (ph - csz) // 2
    for i in range(cubes_n):
        rx = sx + i * (csz + cgap)
        rounded_rect(draw, [rx, cy_c, rx + csz, cy_c + csz], 3, fill=(68, 148, 248), outline=(246, 250, 255), width=2)
    text_vcenter(draw, sx + cubes_w + 8, y0 + ph // 2, lbl, F(fsize, True), (248, 252, 255))
    return (x0, y0, x0 + pw, y0 + ph)


def measure_pill(draw, txt, fsize=30, pad_x=11, pad_y=6):
    fnt = F(fsize, True)
    tw, th = measure_text(draw, txt, fnt)
    return tw + pad_x * 2, th + pad_y * 2


def draw_pill(draw, cx, cy, txt, bg, fg=(255, 252, 246), edge=(255, 240, 200), fsize=30, pad_x=11, pad_y=6):
    fnt = F(fsize, True)
    w, h = measure_pill(draw, txt, fsize=fsize, pad_x=pad_x, pad_y=pad_y)
    x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    rounded_rect(draw, [x0 + 3, y0 + 3, x0 + w + 3, y0 + h + 3], 9, fill=(20, 12, 6, 140))
    rounded_rect(draw, [x0, y0, x0 + w, y0 + h], 9, fill=bg, outline=edge, width=3)
    text_center(draw, cx, cy, txt, fnt, fg)
    return (x0, y0, x0 + w, y0 + h)


def boxes_overlap(a, b, pad=5):
    return not (a[2] + pad <= b[0] or b[2] + pad <= a[0] or a[3] + pad <= b[1] or b[3] + pad <= a[1])


def box_overlap_area(a, b, pad=5):
    ox = min(a[2] + pad, b[2]) - max(a[0], b[0] - pad)
    oy = min(a[3] + pad, b[3]) - max(a[1], b[1] - pad)
    return max(0, ox) * max(0, oy)


def seg_intersects_box(x1, y1, x2, y2, box, pad=4):
    bx0, by0, bx1, by1 = box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad
    if max(x1, x2) < bx0 or min(x1, x2) > bx1 or max(y1, y2) < by0 or min(y1, y2) > by1:
        return False
    for k in range(1, 14):
        t = k / 14.0
        px = x1 + (x2 - x1) * t
        py = y1 + (y2 - y1) * t
        if bx0 <= px <= bx1 and by0 <= py <= by1:
            return True
    return False


def place_label_no_overlap(
    anchor_x,
    anchor_y,
    w,
    h,
    hard_boxes,
    key_city_soft,
    bg_city_soft,
    bounds,
    pref_dx=0,
    pref_dy=-52,
    pad=6,
    cross_ignore_r=58,
):
    """Multi-ring radial placer: zero hard overlaps, zero leader-over-counter crossings, stays close to hex."""
    bx0, by0, bx1, by1 = bounds
    margin = 8
    min_cx = bx0 + w // 2 + margin
    max_cx = bx1 - w // 2 - margin
    min_cy = by0 + h // 2 + margin
    max_cy = by1 - h // 2 - margin

    # Filter hard_boxes that are far enough from anchor to be illegal leader crossings
    cross_boxes = []
    for hb in hard_boxes:
        hcx = (hb[0] + hb[2]) * 0.5
        hcy = (hb[1] + hb[3]) * 0.5
        if math.hypot(hcx - anchor_x, hcy - anchor_y) > cross_ignore_r:
            cross_boxes.append(hb)

    candidates = []
    candidates.append((anchor_x + pref_dx, anchor_y + pref_dy))

    # Clean axis-aligned & diagonal offsets right around the anchor
    for mult in (0.9, 1.25, 1.65, 2.1, 2.65, 3.3):
        ry = int(round((h * 0.62 + 22) * mult))
        rx = int(round((w * 0.52 + 24) * mult))
        candidates.extend([
            (anchor_x, anchor_y - ry),
            (anchor_x, anchor_y + ry),
            (anchor_x + rx, anchor_y),
            (anchor_x - rx, anchor_y),
            (anchor_x + rx * 0.78, anchor_y - ry * 0.85),
            (anchor_x - rx * 0.78, anchor_y - ry * 0.85),
            (anchor_x + rx * 0.78, anchor_y + ry * 0.85),
            (anchor_x - rx * 0.78, anchor_y + ry * 0.85),
        ])

    # Dense radial search rings up to 420px
    for rad in range(40, 430, 24):
        for deg in range(0, 360, 15):
            ang = math.radians(deg)
            candidates.append((anchor_x + rad * math.cos(ang), anchor_y + rad * math.sin(ang)))

    best = None
    best_score = 1e18

    for cand_x, cand_y in candidates:
        cx = int(round(max(min_cx, min(max_cx, cand_x))))
        cy = int(round(max(min_cy, min(max_cy, cand_y))))
        box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)

        hard_cnt = 0
        hard_area = 0
        for hb in hard_boxes:
            if boxes_overlap(box, hb, pad=pad):
                hard_cnt += 1
                hard_area += box_overlap_area(box, hb, pad=pad)

        key_soft_cnt = 0
        for sb in key_city_soft:
            if boxes_overlap(box, sb, pad=2):
                key_soft_cnt += 1

        bg_soft_cnt = 0
        for sb in bg_city_soft:
            if boxes_overlap(box, sb, pad=1):
                bg_soft_cnt += 1

        cross_cnt = 0
        if hard_cnt == 0:
            for cb in cross_boxes:
                if seg_intersects_box(cx, cy, anchor_x, anchor_y, cb):
                    cross_cnt += 1

        dist = math.hypot(cx - anchor_x, cy - anchor_y)
        pref_dist = math.hypot(cx - (anchor_x + pref_dx), cy - (anchor_y + pref_dy))
        score = (
            hard_cnt * 1_000_000
            + hard_area * 50
            + cross_cnt * 28_000
            + key_soft_cnt * 1_400
            + bg_soft_cnt * 220
            + dist * 6.5
            + pref_dist * 0.45
        )
        if score < best_score:
            best_score = score
            best = (cx, cy, box, hard_cnt, key_soft_cnt)
            if hard_cnt == 0 and cross_cnt == 0 and key_soft_cnt == 0 and bg_soft_cnt == 0 and dist < 85:
                break

    return best


def draw_leader_line(draw, px, py, ax, ay, w, h):
    """Draw a high-contrast dark-cased golden/cream leader line when label is displaced."""
    # Check if anchor is already very close to pill perimeter
    dx = ax - px
    dy = ay - py
    if abs(dx) <= w * 0.5 + 10 and abs(dy) <= h * 0.5 + 10:
        return
    draw.line([(px, py), (ax, ay)], fill=(28, 18, 10), width=6)
    draw.line([(px, py), (ax, ay)], fill=(255, 238, 186), width=3)
    draw.ellipse([ax - 6, ay - 6, ax + 6, ay + 6], fill=(255, 224, 112), outline=(30, 18, 8), width=2)


def clean_title_for_banner(sc):
    if sc["num"] == 0:
        return "新手實戰教學", "迷霧初啼：十步演練開局配置"
    t = sanitize_text(sc["title"])
    c = sanitize_text(sc["code"])
    return c, t


def draw_tally_chip(draw, x, cy, txt, bg, fg, edge, fsize=32):
    fnt = F(fsize, True)
    tw, th = measure_text(draw, txt, fnt)
    pw = tw + 24
    ph = th + 14
    y0 = int(round(cy - ph / 2))
    rounded_rect(draw, [x, y0, x + pw, y0 + ph], 9, fill=bg, outline=edge, width=3)
    text_center(draw, x + pw // 2, cy, txt, fnt, fg)
    return pw


def build_scenario_diagram(sc, hexes, leaders):
    num = sc["num"]
    st = sc["structured"]
    W, H = 1800, 1280
    img = Image.new("RGBA", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Outer brass frame
    rounded_rect(draw, [6, 6, W - 6, H - 6], 16, fill=BG, outline=BRASS, width=4)

    # ==================== 1) TOP TWO-ROW LUXURY HEADER (y=16..134) ====================
    rounded_rect(draw, [20, 16, W - 20, 134], 12, fill=DARK, outline=BRASS, width=3)
    code_s, title_s = clean_title_for_banner(sc)
    head_txt = f"劇本 {num:02d}｜{code_s} · {title_s}"
    title_fs = 42
    tw_h, _ = measure_text(draw, head_txt, F(title_fs, True, True))
    if tw_h > W - 80:
        title_fs = 40
        tw_h, _ = measure_text(draw, head_txt, F(title_fs, True, True))
    if tw_h > W - 80:
        title_fs = 38
    text_vcenter(draw, 38, 48, head_txt, F(title_fs, True, True), (254, 234, 178))

    # Subtle divider between Row 1 and Row 2
    draw.line([(36, 79), (W - 36, 79)], fill=(134, 98, 40), width=2)

    # Row 2 metadata strip (30px = 8.9pt!)
    init_is_red = st.get("initialInitiative", "red") == "red"
    init_lbl = "先手：紅方" if init_is_red else "先手：藍方"
    init_bg = (176, 36, 28) if init_is_red else (26, 74, 138)
    unit_cnt = len(st.get("units", []))
    v_lbl = sanitize_text((st.get("victory") or {}).get("typeLabel", "劇本專屬勝利"))
    margin_lbl = "十步互動教學" if num == 0 else v_lbl
    zhaxi_done = bool(st.get("zhaxiDone", True))
    zhaxi_lbl = "已扎西整編" if zhaxi_done else "未整編·含大搬家輜重"

    meta_cy = 107
    mx_cur = 38
    # First-mover colored badge
    f_meta = F(30, True)
    tw_i, th_i = measure_text(draw, init_lbl, f_meta)
    pw_i, ph_i = tw_i + 22, th_i + 10
    rounded_rect(draw, [mx_cur, meta_cy - ph_i // 2, mx_cur + pw_i, meta_cy + ph_i // 2], 7, fill=init_bg, outline=(250, 224, 168), width=2)
    text_center(draw, mx_cur + pw_i // 2, meta_cy, init_lbl, f_meta, (255, 250, 240))
    mx_cur += pw_i + 20

    meta_parts = [
        (f"{unit_cnt} 支縱隊", (246, 236, 214)),
        ("  ｜  ", (180, 146, 86)),
        (margin_lbl, (254, 224, 146)),
        ("  ｜  ", (180, 146, 86)),
        (zhaxi_lbl, (242, 230, 206) if zhaxi_done else (255, 202, 118)),
    ]
    for ptxt, pcol in meta_parts:
        text_vcenter(draw, mx_cur, meta_cy, ptxt, f_meta, pcol)
        tw_p, _ = measure_text(draw, ptxt, f_meta)
        mx_cur += tw_p

    # ==================== 2) MAP VIEWPORT (y=144..976, 1760×832) ====================
    box_x, box_y = 20, 144
    box_w, box_h = 1760, 832
    aspect = box_w / box_h

    # Gather all relevant hexes for viewport framing
    key_hexes = set()
    for u in st.get("units", []):
        if u.get("realHex"):
            key_hexes.add(u["realHex"])
        for sh in u.get("seedHexes", []):
            key_hexes.add(sh)

    def _collect_victory_hexes(v_obj):
        r_set, b_set = set(), set()
        if not v_obj:
            return r_set, b_set
        def _walk(rules, dst):
            for r in rules or []:
                if r.get("type") == "allOf":
                    _walk(r.get("clauses"), dst)
                else:
                    for h in r.get("hexes", []):
                        dst.add(h)
        _walk(v_obj.get("red"), r_set)
        _walk(v_obj.get("kmt"), b_set)
        return r_set, b_set

    v_red_hexes, v_kmt_hexes = _collect_victory_hexes(st.get("victory"))
    for h in v_red_hexes | v_kmt_hexes:
        key_hexes.add(h)
    for h in st.get("militiaHexes", []):
        key_hexes.add(h)
    for pair in st.get("brokenFerries", []):
        for h in pair:
            key_hexes.add(h)
    for rf in st.get("reinforcements", []):
        if rf.get("hex"):
            key_hexes.add(rf["hex"])
    if not zhaxi_done:
        key_hexes.add("1206")

    xs = [hexes[h]["x"] for h in key_hexes if h in hexes]
    ys = [hexes[h]["y"] for h in key_hexes if h in hexes]

    pad_x = 740.0
    pad_y = 580.0
    if num == 12:
        fit_full = True
        sx0, sy0, sx1, sy1 = 0.0, 0.0, SVG_W, SVG_H
    else:
        fit_full = False
        sx0 = max(0.0, min(xs) - pad_x)
        sx1 = min(SVG_W, max(xs) + pad_x)
        sy0 = max(0.0, min(ys) - pad_y)
        sy1 = min(SVG_H, max(ys) + pad_y)

        min_w = 3500.0
        min_h = min_w / aspect
        if (sx1 - sx0) < min_w:
            cx = (sx0 + sx1) / 2.0
            sx0, sx1 = cx - min_w / 2.0, cx + min_w / 2.0
        if (sy1 - sy0) < min_h:
            cy = (sy0 + sy1) / 2.0
            sy0, sy1 = cy - min_h / 2.0, cy + min_h / 2.0

        cur_w = sx1 - sx0
        cur_h = sy1 - sy0
        if cur_w / cur_h < aspect:
            need_w = cur_h * aspect
            if need_w > SVG_W:
                fit_full = True
                sx0, sy0, sx1, sy1 = 0.0, 0.0, SVG_W, SVG_H
            else:
                cx = (sx0 + sx1) / 2.0
                sx0, sx1 = cx - need_w / 2.0, cx + need_w / 2.0
        else:
            need_h = cur_w / aspect
            if need_h > SVG_H:
                fit_full = True
                sx0, sy0, sx1, sy1 = 0.0, 0.0, SVG_W, SVG_H
            else:
                cy = (sy0 + sy1) / 2.0
                sy0, sy1 = cy - need_h / 2.0, cy + need_h / 2.0

        if not fit_full:
            w_span, h_span = sx1 - sx0, sy1 - sy0
            if sx0 < 0:
                sx0, sx1 = 0.0, w_span
            if sx1 > SVG_W:
                sx0, sx1 = SVG_W - w_span, SVG_W
            if sy0 < 0:
                sy0, sy1 = 0.0, h_span
            if sy1 > SVG_H:
                sy0, sy1 = SVG_H - h_span, SVG_H

    # Zoom inset parameters (used when fit_full=True, i.e., sc12)
    z_sx0 = z_sy0 = z_sx1 = z_sy1 = None
    if fit_full:
        map_aspect = SVG_W / SVG_H
        draw_h = 778
        draw_w = int(round(draw_h * map_aspect))  # 1101 px
        vx0 = box_x + 6
        vy0 = box_y + 6
        rounded_rect(draw, [box_x, box_y, box_x + box_w, box_y + box_h], 10, fill=(36, 26, 18), outline=BRASS, width=3)
        resized = MAP_IMG.resize((draw_w, draw_h), Image.LANCZOS)
        img.paste(resized, (vx0, vy0))
        draw.rectangle([vx0, vy0, vx0 + draw_w, vy0 + draw_h], outline=BRASS, width=3)

        # Clean guide caption bar below left full map (29px = 8.6pt)
        cap_y0 = vy0 + draw_h + 4
        cap_y1 = box_y + box_h - 6
        rounded_rect(draw, [vx0, cap_y0, vx0 + draw_w, cap_y1], 6, fill=DARK_SUB, outline=BRASS, width=2)
        text_center(
            draw,
            vx0 + draw_w // 2,
            (cap_y0 + cap_y1) // 2,
            "左圖：375 格全圖總覽（黃框中路核心區目標與守軍詳見右圖放大）",
            F(29, True),
            (254, 232, 168),
        )

        sx0, sy0, sx1, sy1 = 0.0, 0.0, SVG_W, SVG_H
        map_bounds = (vx0, vy0, vx0 + draw_w, vy0 + draw_h)

        def m2p(mx, my):
            return (int(round(vx0 + (mx / SVG_W) * draw_w)), int(round(vy0 + (my / SVG_H) * draw_h)))

        px_per_svg = draw_w / SVG_W

        # Compute right Heartland Zoom Inset geometry upfront so left map can keep outer pills outside the golden box
        in_x0 = vx0 + draw_w + 10
        in_y0 = box_y + 6
        in_x1 = box_x + box_w - 6
        in_y1 = box_y + box_h - 6
        in_w = in_x1 - in_x0
        in_h = in_y1 - in_y0
        hdr_h = 54
        vp_x0, vp_y0 = in_x0 + 6, in_y0 + hdr_h + 6
        vp_w, vp_h = in_w - 12, in_h - hdr_h - 12
        z_aspect = vp_w / vp_h
        z_sy0, z_sy1 = 1360.0, 4860.0
        z_h = z_sy1 - z_sy0
        z_w = z_h * z_aspect
        z_cx = 5740.0
        z_sx0, z_sx1 = z_cx - z_w / 2.0, z_cx + z_w / 2.0
    else:
        rx0 = max(0, int(round(sx0 * SX)))
        ry0 = max(0, int(round(sy0 * SY)))
        rx1 = min(MW, int(round(sx1 * SX)))
        ry1 = min(MH, int(round(sy1 * SY)))
        crop = MAP_IMG.crop((rx0, ry0, rx1, ry1)).resize((box_w, box_h), Image.LANCZOS)
        img.paste(crop, (box_x, box_y))
        rounded_rect(draw, [box_x, box_y, box_x + box_w, box_y + box_h], 10, fill=None, outline=BRASS, width=4)
        map_bounds = (box_x, box_y, box_x + box_w, box_y + box_h)

        def m2p(mx, my):
            return (
                int(round(box_x + (mx - sx0) * (box_w / (sx1 - sx0)))),
                int(round(box_y + (my - sy0) * (box_h / (sy1 - sy0)))),
            )

        px_per_svg = box_w / (sx1 - sx0)

    def hex_in_view(hid):
        if hid not in hexes:
            return False
        hx, hy = hexes[hid]["x"], hexes[hid]["y"]
        return (sx0 + 140 <= hx <= sx1 - 140) and (sy0 + 140 <= hy <= sy1 - 140)

    def hex_in_zoom(hid):
        if not fit_full or hid not in hexes:
            return False
        hx, hy = hexes[hid]["x"], hexes[hid]["y"]
        return (z_sx0 + 90 <= hx <= z_sx1 - 90) and (z_sy0 + 90 <= hy <= z_sy1 - 90)

    hex_r_px = HEX_R_SVG * px_per_svg
    counter_sz = 36 if fit_full else max(48, min(68, int(round(hex_r_px * 0.78))))
    marker_sz = 28 if fit_full else max(38, min(56, int(round(hex_r_px * 0.60))))

    # 2a) Draw translucent flat-top hex highlight rings for objectives & special markers
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    rv_set = set()
    goal_set = set(v_kmt_hexes)
    break_set = set(v_red_hexes)
    militia_set = set(st.get("militiaHexes", []))
    reinf_map = defaultdict(list)
    for rf in st.get("reinforcements", []):
        if rf.get("hex"):
            reinf_map[rf["hex"]].append(rf)
    zhaxi_hex = "1206" if not zhaxi_done else None

    for h in goal_set:
        if h in hexes:
            cx, cy = m2p(hexes[h]["x"], hexes[h]["y"])
            draw_flat_hex(odraw, cx, cy, hex_r_px * 0.98, outline=(28, 92, 178, 245), width=6, fill=(58, 134, 236, 42))
    for h in break_set:
        if h in hexes:
            cx, cy = m2p(hexes[h]["x"], hexes[h]["y"])
            rad_k = 0.88 if h in goal_set else 0.96
            draw_flat_hex(odraw, cx, cy, hex_r_px * rad_k, outline=(204, 32, 26, 245), width=6, fill=(214, 48, 36, 36))
    if zhaxi_hex and zhaxi_hex in hexes:
        cx, cy = m2p(hexes[zhaxi_hex]["x"], hexes[zhaxi_hex]["y"])
        draw_flat_hex(odraw, cx, cy, hex_r_px * 0.98, outline=(196, 108, 16, 245), width=6, fill=(244, 182, 64, 40))

    img = Image.alpha_composite(img, overlay)
    draw = ImageDraw.Draw(img)

    # 2b) Aggregate per-hex counters & baggage
    color_totals = {"red": 0, "black": 0, "blue": 0, "white": 0}
    revealed_units_on_map = []
    per_hex_q = defaultdict(lambda: defaultdict(int))
    baggage_hex_color = set()

    for u in st.get("units", []):
        col = u["color"]
        if u.get("startRevealed"):
            revealed_units_on_map.append(u)
        else:
            for sh in u.get("seedHexes", []):
                per_hex_q[sh][col] += 1
                color_totals[col] += 1
            if u.get("hasBaggage") and not zhaxi_done:
                baggage_hex_color.add((u["realHex"], col))

    # Hard & soft collision boxes for overview/main map (separate key cities from background cities!)
    occupied = []
    important_hex_ids = goal_set | break_set | set(AIRBASE_GARRISONS.keys()) | set(reinf_map.keys()) | ({zhaxi_hex} if zhaxi_hex else set()) | set(per_hex_q.keys())
    key_city_soft = []
    bg_city_soft = []
    for hid, hdata in hexes.items():
        if hdata.get("name") and hex_in_view(hid):
            hcx, hcy = m2p(hdata["x"], hdata["y"])
            cbox = (
                int(hcx - hex_r_px * 0.56),
                int(hcy + hex_r_px * 0.05),
                int(hcx + hex_r_px * 0.56),
                int(hcy + hex_r_px * 0.65),
            )
            if hid in important_hex_ids:
                key_city_soft.append(cbox)
            else:
                bg_city_soft.append(cbox)

    # 2c) Draw broken ferries at exact river crossing midpoint
    broken_pairs = st.get("brokenFerries", [])
    for pair in broken_pairs:
        if len(pair) == 2 and pair[0] in hexes and pair[1] in hexes:
            mx = (hexes[pair[0]]["x"] + hexes[pair[1]]["x"]) / 2.0
            my = (hexes[pair[0]]["y"] + hexes[pair[1]]["y"]) / 2.0
            px, py = m2p(mx, my)
            bsz = max(44, int(marker_sz * 1.12))
            bb_im = load_marker("broken_bridge.png", bsz)
            img.paste(bb_im, (px - bsz // 2, py - bsz // 2), bb_im)
            occupied.append((px - bsz // 2, py - bsz // 2, px + bsz // 2, py + bsz // 2))

    # 2d) Draw counters & static map markers inside each active hex
    all_draw_hexes = set(per_hex_q.keys()) | rv_set | militia_set | set(reinf_map.keys())
    for u in revealed_units_on_map:
        all_draw_hexes.add(u["realHex"])
    if zhaxi_hex:
        all_draw_hexes.add(zhaxi_hex)
    airbases_in_view = [ab for ab in AIRBASE_GARRISONS if hex_in_view(ab)]
    all_draw_hexes |= set(airbases_in_view)

    sorted_hexes = sorted([h for h in all_draw_hexes if h in hexes], key=lambda h: (hexes[h]["y"], hexes[h]["x"]))
    color_order = ["red", "black", "blue", "white"]

    for hid in sorted_hexes:
        cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
        items = []
        for u in revealed_units_on_map:
            if u["realHex"] == hid:
                items.append(("revealed", u))
        for col in color_order:
            cnt = per_hex_q[hid].get(col, 0)
            if cnt > 0:
                items.append(("q", (col, cnt, (hid, col) in baggage_hex_color)))
        if hid in militia_set:
            items.append(("marker", "militia.png"))
        if hid == zhaxi_hex:
            items.append(("marker", "zhaxi.png"))

        n = len(items)
        if n > 0:
            step = int(counter_sz * 1.02)
            # Nudge single counter slightly up so city name in lower half of hex stays legible
            single_dy = -int(hex_r_px * 0.14) if (hexes[hid].get("name") and not fit_full) else -2
            if n == 1:
                offs = [(0, single_dy)]
            elif n == 2:
                offs = [(-step // 2 - 2, single_dy), (step // 2 + 2, single_dy)]
            elif n == 3:
                offs = [(-step // 2 - 2, -step // 2 + 2), (step // 2 + 2, -step // 2 + 2), (0, step // 2 - 2)]
            elif n == 4:
                offs = [
                    (-step // 2 - 2, -step // 2 + 2),
                    (step // 2 + 2, -step // 2 + 2),
                    (-step // 2 - 2, step // 2 - 2),
                    (step // 2 + 2, step // 2 - 2),
                ]
            else:
                offs = []
                for idx in range(n):
                    rr, cc = divmod(idx, 3)
                    offs.append(((cc - 1) * (step - 2), (rr - 0.5) * (step - 2)))

            for idx_it, ((kind, payload), (dx, dy)) in enumerate(zip(items, offs)):
                ix, iy = cx + dx, cy + dy
                if kind == "revealed":
                    u = payload
                    ld_name = (u.get("leaders") or ["林彪"])[0]
                    pfile = leaders[ld_name]["img"] if ld_name in leaders else "林彪.webp"
                    short_n = u["name"][:4]
                    sz_r = max(66, int(counter_sz * 1.12))
                    rb = draw_mini_revealed(img, ix, iy, sz_r, u["color"], pfile, short_n)
                    occupied.append(rb)
                elif kind == "q":
                    col, cnt, has_bag = payload
                    # Push sibling stack badges outward so left/right counters in the same hex never collide!
                    b_side = "left" if (n >= 2 and dx < 0) else "right"
                    qb = draw_mini_q(img, ix, iy, counter_sz, col, count=cnt, has_baggage=has_bag, badge_font_px=29, badge_side=b_side)
                    occupied.append(qb)
                elif kind == "marker":
                    mim = load_marker(payload, marker_sz)
                    mr = marker_sz // 2
                    draw.ellipse([ix - mr - 3, iy - mr - 3, ix + mr + 3, iy + mr + 3], fill=(255, 250, 240, 230), outline=BRASS, width=2)
                    img.paste(mim, (ix - mr, iy - mr), mim)
                    occupied.append((ix - mr - 3, iy - mr - 3, ix + mr + 3, iy + mr + 3))

    # For sc12 overview, register golden zoom box interior as a hard keep-out zone for outer pills
    if fit_full:
        zx0_m, zy0_m = m2p(z_sx0, z_sy0)
        zx1_m, zy1_m = m2p(z_sx1, z_sy1)
        occupied.append((zx0_m - 4, zy0_m - 4, zx1_m + 4, zy1_m + 4))

    overlap_warnings = []

    # 2e) Place Airbase default blue garrison badges (29px = 8.6pt, ZERO collision & city-aware!)
    for hid in sorted(airbases_in_view):
        if hid not in hexes:
            continue
        # On sc12, airbases inside golden zoom frame (1304, 1610) are labeled big & crisp in the right zoom inset!
        if fit_full and hex_in_zoom(hid):
            continue
        cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
        _, g_cubes = AIRBASE_GARRISONS[hid]
        ab_fs = 29
        pw_g, ph_g, _, _, _, _ = measure_airbase_badge(draw, g_cubes, fsize=ab_fs, compact=False)
        px, py, box, hc, _ = place_label_no_overlap(
            cx, cy, pw_g, ph_g, occupied, key_city_soft, bg_city_soft, map_bounds,
            pref_dx=0, pref_dy=int(hex_r_px * 0.92), pad=7, cross_ignore_r=max(48, hex_r_px * 0.95),
        )
        draw_leader_line(draw, px, py, cx, cy, pw_g, ph_g)
        draw_airbase_cubes_badge(draw, px, py, g_cubes, fsize=ab_fs, compact=False)
        occupied.append(box)
        if hc > 0:
            overlap_warnings.append(f"sc{num:02d} airbase {hid} hard_ov={hc}")

    # 2f) Place Callout Pills for Targets, Broken Ferries, Reinforcements, Zhaxi (29-30px = 8.6-8.9pt!)
    label_specs = []  # (anchor_x, anchor_y, pref_dx, pref_dy, txt, bg, fg)
    for pair in broken_pairs:
        if len(pair) == 2 and pair[0] in hexes and pair[1] in hexes:
            mx = (hexes[pair[0]]["x"] + hexes[pair[1]]["x"]) / 2.0
            my = (hexes[pair[0]]["y"] + hexes[pair[1]]["y"]) / 2.0
            ax, ay = m2p(mx, my)
            label_specs.append((ax, ay, 80, 56, f"斷渡 {pair[0]}-{pair[1]}", (176, 30, 24), (255, 250, 242)))

    special_hexes = sorted(goal_set | break_set | set(reinf_map.keys()) | ({zhaxi_hex} if zhaxi_hex else set()))
    for hid in special_hexes:
        if hid not in hexes:
            continue
        # On sc12, dense heartland targets inside golden zoom box are labeled cleanly in the right 1.9x zoom inset!
        if fit_full and hex_in_zoom(hid):
            continue
        cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
        hname = hexes[hid].get("name", "")
        short_h = hname.split("(")[0] if hname else ""
        loc = f"{hid}{short_h}" if short_h else hid
        is_g = hid in goal_set
        is_b = hid in break_set
        if is_g and is_b:
            label_specs.append((cx, cy, 0, -int(hex_r_px * 0.92), f"★雙方爭奪 {loc}", (168, 30, 24), (255, 238, 174)))
        elif is_g:
            label_specs.append((cx, cy, 0, -int(hex_r_px * 0.92), f"★藍目標 {loc}", (22, 74, 148), (242, 248, 255)))
        elif is_b:
            label_specs.append((cx, cy, 0, -int(hex_r_px * 0.92), f"▶紅目標 {loc}", (168, 30, 24), (255, 248, 238)))
        if hid in reinf_map:
            def _short_rn(nm):
                return "新三人團" if "三人團" in nm else nm[:4]
            rnames = "·".join(_short_rn(rf["name"]) for rf in reinf_map[hid])
            label_specs.append((cx, cy, 90, -int(hex_r_px * 0.85), f"＋增援 {rnames}({hid})", PURPLE, (254, 242, 255)))
        if hid == zhaxi_hex and not is_g and not is_b:
            label_specs.append((cx, cy, 0, -int(hex_r_px * 0.92), f"◆扎西整編 {loc}", (148, 76, 14), (255, 246, 214)))

    f_pill = 29 if fit_full else 30
    for ax, ay, pdx, pdy, txt, bg, fg in label_specs:
        pw, ph = measure_pill(draw, txt, fsize=f_pill, pad_x=11, pad_y=6)
        px, py, box, hc, _ = place_label_no_overlap(
            ax, ay, pw, ph, occupied, key_city_soft, bg_city_soft, map_bounds,
            pref_dx=pdx, pref_dy=pdy, pad=7, cross_ignore_r=max(48, hex_r_px * 0.95),
        )
        draw_leader_line(draw, px, py, ax, ay, pw, ph)
        draw_pill(draw, px, py, txt, bg, fg=fg, fsize=f_pill, pad_x=11, pad_y=6)
        occupied.append(box)
        if hc > 0:
            overlap_warnings.append(f"sc{num:02d} pill '{txt}' hard_ov={hc}")

    # ==================== 2g) SCENARIO 12 RIGHT HEARTLAND ZOOM INSET ====================
    if fit_full:
        # Draw golden zoom frame on main overview map + connector lines
        draw.rectangle([zx0_m, zy0_m, zx1_m, zy1_m], outline=(255, 224, 96), width=4)
        draw.line([(zx1_m, zy0_m), (in_x0, in_y0 + 22)], fill=(255, 224, 96), width=3)
        draw.line([(zx1_m, zy1_m), (in_x0, in_y1 - 22)], fill=(255, 224, 96), width=3)

        # Inset outer panel + eye-care 30px crimson header
        rounded_rect(draw, [in_x0, in_y0, in_x1, in_y1], 10, fill=(46, 33, 21), outline=BRASS_LIGHT, width=3)
        rounded_rect(draw, [in_x0 + 4, in_y0 + 4, in_x1 - 4, in_y0 + hdr_h], 7, fill=(92, 28, 22), outline=BRASS, width=2)
        text_center(
            draw,
            (in_x0 + in_x1) // 2,
            in_y0 + 4 + (hdr_h - 4) // 2,
            "★ 中路核心區放大（瀘州－遵義－貴陽）",
            F(30, True),
            (255, 238, 178),
        )

        # Crop & paste zoomed terrain
        crop_z = MAP_IMG.crop((
            int(round(z_sx0 * SX)),
            int(round(z_sy0 * SY)),
            int(round(z_sx1 * SX)),
            int(round(z_sy1 * SY)),
        )).resize((vp_w, vp_h), Image.LANCZOS)
        img.paste(crop_z, (vp_x0, vp_y0))
        draw.rectangle([vp_x0, vp_y0, vp_x0 + vp_w, vp_y0 + vp_h], outline=BRASS, width=2)

        def z2p(mx, my):
            return (
                int(round(vp_x0 + (mx - z_sx0) * (vp_w / (z_sx1 - z_sx0)))),
                int(round(vp_y0 + (my - z_sy0) * (vp_h / (z_sy1 - z_sy0)))),
            )

        z_px_per_svg = vp_w / (z_sx1 - z_sx0)
        z_hex_r = HEX_R_SVG * z_px_per_svg
        z_csz = 46
        z_msz = 38
        z_bounds = (vp_x0, vp_y0, vp_x0 + vp_w, vp_y0 + vp_h)
        z_occ = []
        z_key_city_soft = []
        z_bg_city_soft = []

        # Soft city boxes inside zoom inset
        for hid, hdata in hexes.items():
            if hdata.get("name") and hex_in_zoom(hid):
                zcx, zcy = z2p(hdata["x"], hdata["y"])
                cbox = (
                    int(zcx - z_hex_r * 0.56),
                    int(zcy + z_hex_r * 0.05),
                    int(zcx + z_hex_r * 0.56),
                    int(zcy + z_hex_r * 0.65),
                )
                if hid in important_hex_ids:
                    z_key_city_soft.append(cbox)
                else:
                    z_bg_city_soft.append(cbox)

        # Highlight ALL goal (blue) & breakout (red) hexes inside zoom inset!
        z_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        z_od = ImageDraw.Draw(z_ov)
        for h in goal_set:
            if hex_in_zoom(h):
                zcx, zcy = z2p(hexes[h]["x"], hexes[h]["y"])
                draw_flat_hex(z_od, zcx, zcy, z_hex_r * 0.98, outline=(28, 92, 178, 245), width=6, fill=(58, 134, 236, 42))
        for h in break_set:
            if hex_in_zoom(h):
                zcx, zcy = z2p(hexes[h]["x"], hexes[h]["y"])
                rad_k = 0.88 if h in goal_set else 0.96
                draw_flat_hex(z_od, zcx, zcy, z_hex_r * rad_k, outline=(204, 32, 26, 245), width=6, fill=(214, 48, 36, 36))
        img = Image.alpha_composite(img, z_ov)
        draw = ImageDraw.Draw(img)

        # Draw counters & markers inside zoom inset
        for hid in sorted_hexes:
            if not hex_in_zoom(hid):
                continue
            zcx, zcy = z2p(hexes[hid]["x"], hexes[hid]["y"])
            items_z = []
            for col in color_order:
                cnt = per_hex_q[hid].get(col, 0)
                if cnt > 0:
                    items_z.append(("q", (col, cnt, (hid, col) in baggage_hex_color)))
            if hid in militia_set:
                items_z.append(("marker", "militia.png"))
            nz = len(items_z)
            if nz == 0:
                continue
            zstep = int(z_csz * 1.00)
            sdy = -int(z_hex_r * 0.14) if hexes[hid].get("name") else -2
            if nz == 1:
                zoffs = [(0, sdy)]
            elif nz == 2:
                zoffs = [(-zstep // 2 - 2, sdy), (zstep // 2 + 2, sdy)]
            else:
                zoffs = [(-zstep // 2 - 2, -zstep // 2 + 2), (zstep // 2 + 2, -zstep // 2 + 2), (0, zstep // 2 - 2)]
            for (kind, payload), (dx, dy) in zip(items_z, zoffs):
                ix, iy = zcx + dx, zcy + dy
                if kind == "q":
                    col, cnt, has_bag = payload
                    b_side = "left" if (nz >= 2 and dx < 0) else "right"
                    qb = draw_mini_q(img, ix, iy, z_csz, col, count=cnt, has_baggage=has_bag, badge_font_px=29, badge_side=b_side)
                    z_occ.append(qb)
                elif kind == "marker":
                    mim = load_marker(payload, z_msz)
                    mr = z_msz // 2
                    draw.ellipse([ix - mr - 2, iy - mr - 2, ix + mr + 2, iy + mr + 2], fill=(255, 250, 240, 230), outline=BRASS, width=2)
                    img.paste(mim, (ix - mr, iy - mr), mim)
                    z_occ.append((ix - mr - 2, iy - mr - 2, ix + mr + 2, iy + mr + 2))

        # Draw zoom inset airbase garrisons (1304, 1610) at 29px (8.6pt)
        z_ab_prefs = {"1304": (125, -44), "1610": (-140, -10)}
        for ab in sorted(AIRBASE_GARRISONS.keys()):
            if ab in hexes and hex_in_zoom(ab):
                zcx, zcy = z2p(hexes[ab]["x"], hexes[ab]["y"])
                _, gc = AIRBASE_GARRISONS[ab]
                pw_g, ph_g, _, _, _, _ = measure_airbase_badge(draw, gc, fsize=29, compact=False)
                pdx, pdy = z_ab_prefs.get(ab, (0, 60))
                px, py, box, hc, _ = place_label_no_overlap(
                    zcx, zcy, pw_g, ph_g, z_occ, z_key_city_soft, z_bg_city_soft, z_bounds,
                    pref_dx=pdx, pref_dy=pdy, pad=7, cross_ignore_r=max(46, z_hex_r * 0.95),
                )
                draw_leader_line(draw, px, py, zcx, zcy, pw_g, ph_g)
                draw_airbase_cubes_badge(draw, px, py, gc, fsize=29, compact=False)
                z_occ.append(box)
                if hc > 0:
                    overlap_warnings.append(f"sc12 inset airbase {ab} hard_ov={hc}")

        # Draw zoom inset target & reinforcement pills dynamically at 29px (8.6pt)
        z_target_prefs = {
            "1508": (-105, 84),
            "1708": (40, -195),
            "1610": (15, 76),
        }
        z_label_specs = []
        for hid in special_hexes:
            if not hex_in_zoom(hid):
                continue
            zcx, zcy = z2p(hexes[hid]["x"], hexes[hid]["y"])
            hname = hexes[hid].get("name", "")
            short_h = hname.split("(")[0] if hname else ""
            loc = f"{hid}{short_h}" if short_h else hid
            pdx, pdy = z_target_prefs.get(hid, (0, -70))
            is_g = hid in goal_set
            is_b = hid in break_set
            if is_g and is_b:
                z_label_specs.append((zcx, zcy, pdx, pdy, f"★雙方爭奪 {loc}", (168, 30, 24), (255, 238, 174)))
            elif is_g:
                z_label_specs.append((zcx, zcy, pdx, pdy, f"★藍目標 {loc}", (22, 74, 148), (242, 248, 255)))
            elif is_b:
                z_label_specs.append((zcx, zcy, pdx, pdy, f"▶紅目標 {loc}", (168, 30, 24), (255, 248, 238)))
            if hid in reinf_map:
                def _short_rn_z(nm):
                    return "新三人團" if "三人團" in nm else nm[:4]
                rnames = "·".join(_short_rn_z(rf["name"]) for rf in reinf_map[hid])
                z_label_specs.append((zcx, zcy, -40, -64, f"＋增援 {rnames}({hid})", PURPLE, (254, 242, 255)))

        for zcx, zcy, pdx, pdy, tlbl, tbg, tfg in z_label_specs:
            pw, ph = measure_pill(draw, tlbl, fsize=29, pad_x=10, pad_y=6)
            px, py, box, hc, _ = place_label_no_overlap(
                zcx, zcy, pw, ph, z_occ, z_key_city_soft, z_bg_city_soft, z_bounds,
                pref_dx=pdx, pref_dy=pdy, pad=7, cross_ignore_r=max(46, z_hex_r * 0.95),
            )
            draw_leader_line(draw, px, py, zcx, zcy, pw, ph)
            draw_pill(draw, px, py, tlbl, tbg, fg=tfg, fsize=29, pad_x=10, pad_y=6)
            z_occ.append(box)
            if hc > 0:
                overlap_warnings.append(f"sc12 inset target '{tlbl}' hard_ov={hc}")

    # ==================== 3) EYE-CARE SPACIOUS BOTTOM TALLY & LEGEND CARD (y=986..1264) ====================
    rounded_rect(draw, [20, 986, W - 20, H - 16], 12, fill=(254, 250, 242), outline=BRASS, width=3)

    # Row 1 (y=1022): Opening Counter Count Title + 5 Large Colored Chips (32px = 9.5pt!)
    r1_cy = 1022
    cx_cur = 38
    lead_lbl = "本場開局問號清點："
    text_vcenter(draw, cx_cur, r1_cy, lead_lbl, F(32, True), INK)
    tw_l, _ = measure_text(draw, lead_lbl, F(32, True))
    cx_cur += tw_l + 8

    tally_chips = [
        (f"★ 紅問號 {color_totals['red']} 枚", RED_SOFT, RED, (192, 68, 58)),
        (f"◆ 黑問號 {color_totals['black']} 枚", BLACK_SOFT, BLACK_G, (90, 90, 96)),
        (f"● 藍問號 {color_totals['blue']} 枚", BLUE_SOFT, BLUE, (64, 114, 178)),
        (f"▲ 白問號 {color_totals['white']} 枚", WHITE_SOFT, (54, 38, 22), WHITE_EDGE),
        (f"全場共 {sum(color_totals.values())} 枚", DARK, (254, 230, 166), BRASS),
    ]
    for ctxt, cbg, cfg, cedge in tally_chips:
        pw_c = draw_tally_chip(draw, cx_cur, r1_cy, ctxt, cbg, cfg, cedge, fsize=32)
        cx_cur += pw_c + 14

    # Row 2 (y=1074): Shuffle & Stack Explanatory Note (29px = 8.6pt!)
    if num == 0:
        note_txt = "※ 另含紅一軍團 1 枚明牌開局於 1507 茅台（1 枚空白置本隊儲備）；其餘各色請暗面洗混佈放。"
    else:
        note_txt = "※ 每色各於標示格內暗面洗混佈放；同格角標「×2／×3／×4」表示於該格疊放對應數量同色問號。"
    text_vcenter(draw, 38, 1074, note_txt, F(29, True), MUTED)

    # Brass divider between Tally and Symbol Legend
    draw.line([(36, 1102), (W - 36, 1102)], fill=(214, 184, 128), width=2)

    # Row 3 (y=1144): Four Core Counter Types — 50px Icons + 31px Bold Labels (9.2pt!) in 4 even columns
    r3_cy = 1144
    core_swatches = [
        ("red",   "紅正規（主力部隊）"),
        ("black", "黑游擊（山峰 1 點）"),
        ("blue",  "藍中央（遠距 ＋1）"),
        ("white", "白軍閥／地方保安團"),
    ]
    col_w = (W - 76) // 4
    for idx, (ck, clbl) in enumerate(core_swatches):
        sx = 38 + idx * col_w
        draw_mini_q(img, sx + 26, r3_cy, 50, ck)
        text_vcenter(draw, sx + 64, r3_cy, clbl, F(31, True), INK)

    # Row 4 (y=1218): Scenario-Present Markers, Airbase Garrison & Objective Frames — 42px Icons + 30px Labels (8.9pt!)
    r4_cy = 1218
    r4_items = []
    if num == 0:
        r4_items.append(("tag", "明牌", (255, 212, 66), (30, 16, 4), (42, 20, 4), "教學開局明牌（紅一軍團）"))
    for mfile, mlbl, present in [
        ("militia.png", "民團封鎖", bool(militia_set)),
        ("broken_bridge.png", "斷橋斷渡", bool(broken_pairs)),
        ("zhaxi.png", "扎西整編", bool(zhaxi_hex)),
        ("baggage.png", "大搬家輜重", bool(baggage_hex_color)),
    ]:
        if present:
            r4_items.append(("marker", mfile, mlbl))
    if airbases_in_view:
        r4_items.append(("airbase", "機場守軍（大城3／小城2）"))
    has_both = bool(goal_set & break_set)
    has_blue_only = bool(goal_set - break_set)
    has_red_only = bool(break_set - goal_set)
    if has_both:
        r4_items.append(("tag", "★雙爭", (168, 30, 24), (255, 238, 174), (255, 236, 178), "雙方爭奪格"))
    if has_blue_only:
        r4_items.append(("tag", "★藍框", (22, 74, 148), (242, 248, 255), (220, 236, 255), "藍目標格"))
    if has_red_only:
        r4_items.append(("tag", "▶紅框", (168, 30, 24), (255, 248, 238), (255, 236, 198), "紅目標格"))
    if reinf_map:
        r4_items.append(("tag", "＋紫標", PURPLE, (254, 242, 255), (246, 224, 255), "增援進場格"))

    # Measure Row 4 chips and dynamically fit font (30px default, never < 28px) & spacing
    r4_fs = 30
    def measure_r4_item(item, fsz):
        fnt = F(fsz, True)
        kind = item[0]
        if kind == "marker":
            tw, _ = measure_text(draw, item[2], fnt)
            return 42 + 10 + tw
        if kind == "airbase":
            tw, _ = measure_text(draw, item[1], fnt)
            return 44 + 10 + tw
        if kind == "tag":
            tw_b, _ = measure_text(draw, item[1], F(max(MIN_FONT_PX, fsz - 1), True))
            tw_l, _ = measure_text(draw, item[5], fnt)
            return (tw_b + 16) + 8 + tw_l
        return 0

    avail_w = W - 76
    widths_r4 = [measure_r4_item(it, r4_fs) for it in r4_items]
    min_gap = 26
    if sum(widths_r4) + max(0, len(r4_items) - 1) * min_gap > avail_w:
        r4_fs = 28
        widths_r4 = [measure_r4_item(it, r4_fs) for it in r4_items]
        min_gap = 16
    assert sum(widths_r4) + max(0, len(r4_items) - 1) * 10 <= avail_w, (
        f"sc{num:02d} Row 4 legend overflow: {sum(widths_r4)} > {avail_w}"
    )

    gap_r4 = min(44, max(12, (avail_w - sum(widths_r4)) // max(1, len(r4_items))))
    lx = 38
    f_r4 = F(r4_fs, True)
    for item, iw in zip(r4_items, widths_r4):
        kind = item[0]
        if kind == "marker":
            _, mfile, mlbl = item
            mim = load_marker(mfile, 42)
            img.paste(mim, (lx, r4_cy - 21), mim)
            text_vcenter(draw, lx + 52, r4_cy, mlbl, f_r4, INK)
        elif kind == "airbase":
            _, albl = item
            rounded_rect(draw, [lx, r4_cy - 10, lx + 19, r4_cy + 9], 4, fill=(62, 142, 244), outline=(22, 54, 108), width=2)
            rounded_rect(draw, [lx + 23, r4_cy - 10, lx + 42, r4_cy + 9], 4, fill=(62, 142, 244), outline=(22, 54, 108), width=2)
            text_vcenter(draw, lx + 54, r4_cy, albl, f_r4, BLUE)
        elif kind == "tag":
            _, btxt, bbg, bfg, bedge, desc = item
            bfnt = F(max(MIN_FONT_PX, r4_fs - 1), True)
            tw_b, th_b = measure_text(draw, btxt, bfnt)
            bw = tw_b + 16
            bh = th_b + 10
            rounded_rect(draw, [lx, r4_cy - bh // 2, lx + bw, r4_cy + bh // 2], 7, fill=bbg, outline=bedge, width=2)
            text_center(draw, lx + bw // 2, r4_cy, btxt, bfnt, bfg)
            text_vcenter(draw, lx + bw + 8, r4_cy, desc, f_r4, INK)
        lx += iw + gap_r4

    rgb = img.convert("RGB")
    jpg_path = os.path.join(OUT_DIR, f"sc{num:02d}_setup.jpg")
    rgb.save(jpg_path, "JPEG", quality=92, subsampling=0, optimize=True)
    return jpg_path, color_totals, overlap_warnings


def main():
    data = load_game_data()
    hexes = data["hexes"]
    leaders = data["leaders"]
    scenarios = data["scenarios"]
    assert len(scenarios) == 13, f"Expected 13 scenarios, got {len(scenarios)}"
    all_warnings = []
    for sc in scenarios:
        out_path, totals, warns = build_scenario_diagram(sc, hexes, leaders)
        all_warnings.extend(warns)
        sz_kb = os.path.getsize(out_path) / 1024
        w_str = f" | WARN={warns}" if warns else " | 0-overlap"
        print(f"OK #{sc['num']:02d} {sc['code']:4s} -> {os.path.basename(out_path)} (1800x1280, {sz_kb:.0f} KB){w_str}")
    if all_warnings:
        print("OVERLAP WARNINGS:", all_warnings)
    else:
        print("ALL 13 SCENARIO SETUP DIAGRAMS GENERATED: ZERO MISSING GLYPHS, ZERO ENGLISH, ZERO HARD OVERLAPS!")


if __name__ == "__main__":
    main()
