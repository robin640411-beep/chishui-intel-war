#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式劇本書 — 十三張真實版圖開局配置圖例生成器（#00 教學局 + #01～#12 戰役）
直接解析 02_線上網頁版/game_data.js 權威資料與 4966×3508 真實地形版圖，
精準繪製每一場劇本的：
  1. 四色雙面問號算子開局配置格（同格同色以角標 ×2/×3/×4 清晰標示；#00 紅一軍團繪明牌肖像）
  2. 全場開局實體標記（會合點、民團封鎖、斷橋斷渡中點、扎西整編、大搬家輜重、五大機場預設藍守軍）
  3. 六角格高光邊框與要點／突圍出口／增援點徽章（含 2D 防重疊自動排佈）
  4. 底部本場專屬四色問號清點條與圖示鍵，方便實體桌遊開盒逐枚核對！
內建逐字缺字斷言（零方框）、純繁體中文、零英文縮寫。
"""
import os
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
            raise ValueError(f"MISSING GLYPH: {repr(ch)} U+{ord(ch):04X} in {text!r}")


def T(draw, xy, txt, font, fill):
    verify_no_missing_glyphs(font, txt)
    draw.text(xy, txt, font=font, fill=fill)


def text_center(draw, cx, cy, txt, font, fill):
    verify_no_missing_glyphs(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    draw.text((cx - tw / 2 - bb[0], cy - th / 2 - bb[1]), txt, font=font, fill=fill)


def measure_text(draw, txt, font):
    verify_no_missing_glyphs(font, txt)
    bb = draw.textbbox((0, 0), txt, font=font)
    return (bb[2] - bb[0], bb[3] - bb[1])


def rounded_rect(draw, xy, radius, fill=None, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


# Palette
BG = (249, 244, 234)
DARK = (42, 30, 20)
BRASS = (182, 134, 46)
BRASS_LIGHT = (246, 214, 146)
INK = (34, 24, 16)
MUTED = (96, 82, 66)
RED = (170, 38, 30)
BLACK_G = (42, 42, 46)
BLUE = (30, 74, 132)
WHITE_EDGE = (116, 94, 68)
GREEN = (28, 124, 68)
GOLD = (212, 148, 24)
PURPLE = (112, 48, 136)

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


def draw_flat_hex(draw, cx, cy, r_px, outline, width=4, fill=None):
    pts = []
    for k in range(6):
        ang = math.radians(60 * k)
        pts.append((cx + r_px * math.cos(ang), cy + r_px * math.sin(ang)))
    if fill:
        draw.polygon(pts, fill=fill)
    draw.polygon(pts, outline=outline, width=width)


def draw_mini_q(img, cx, cy, size, color_key, count=1, has_baggage=False):
    draw = ImageDraw.Draw(img)
    styles = {
        "red":   ((178, 38, 30),  (248, 212, 140), (255, 248, 236), "★"),
        "black": ((40, 40, 44),   (222, 194, 136), (250, 244, 230), "◆"),
        "blue":  ((28, 72, 134),  (228, 204, 146), (246, 250, 255), "●"),
        "white": ((246, 238, 222),(112, 88, 62),   (36, 26, 16),    "▲"),
    }
    fill, edge, ink, emb = styles[color_key]
    r = size // 2
    rad = max(6, size // 6)
    # Drop shadow
    rounded_rect(draw, [cx - r + 3, cy - r + 4, cx + r + 3, cy + r + 4], rad, fill=(24, 16, 10, 125))
    # Outer white halo for crisp separation from terrain
    rounded_rect(draw, [cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2], rad + 2, fill=(255, 252, 245, 215))
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], rad, fill=fill, outline=edge, width=3)
    # Corner symbol
    T(draw, (cx - r + 5, cy - r + 3), emb, F(max(10, int(size * 0.24)), True), ink)
    # Question mark
    text_center(draw, cx + 1, cy + 2, "？", F(max(18, int(size * 0.56)), True, True), ink)
    # Count badge if stacked >= 2
    if count >= 2:
        bw = max(24, int(size * 0.56))
        bh = max(18, int(size * 0.40))
        bx1 = cx + r + 7
        bx0 = bx1 - bw
        by0 = cy - r - 7
        by1 = by0 + bh
        rounded_rect(draw, [bx0, by0, bx1, by1], 6, fill=(255, 208, 66), outline=(44, 24, 8), width=2)
        text_center(draw, (bx0 + bx1) // 2, (by0 + by1) // 2, f"×{count}", F(max(13, int(size * 0.30)), True), (32, 18, 4))
    # Baggage badge if carrying heavy HQ baggage
    if has_baggage:
        bsz = max(22, int(size * 0.52))
        bim = load_marker("baggage.png", bsz)
        img.paste(bim, (cx - r - 8, cy + r - bsz + 6), bim)


def draw_mini_revealed(img, cx, cy, size, color_key, portrait_file, short_name):
    draw = ImageDraw.Draw(img)
    fill = RED if color_key == "red" else BLUE
    r = size // 2
    rad = max(7, size // 6)
    rounded_rect(draw, [cx - r + 3, cy - r + 4, cx + r + 3, cy + r + 4], rad, fill=(24, 16, 10, 130))
    rounded_rect(draw, [cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3], rad + 2, fill=(255, 224, 118))
    rounded_rect(draw, [cx - r, cy - r, cx + r, cy + r], rad, fill=fill, outline=(255, 244, 210), width=3)
    psz = max(22, int(size * 0.62))
    pr = load_portrait(portrait_file, psz)
    px = cx - psz // 2
    py = cy - r + 4
    img.paste(pr, (px, py), pr)
    draw.rectangle([px, py, px + psz, py + psz], outline=BRASS_LIGHT, width=1)
    # Bottom name strip
    rounded_rect(draw, [cx - r + 2, cy + r - 18, cx + r - 2, cy + r - 2], 4, fill=(34, 22, 12))
    text_center(draw, cx, cy + r - 10, short_name, F(12, True), (255, 232, 168))
    # Top pill "明牌"
    rounded_rect(draw, [cx - 22, cy - r - 14, cx + 22, cy - r + 4], 5, fill=(255, 208, 66), outline=(44, 24, 8), width=2)
    text_center(draw, cx, cy - r - 5, "明牌", F(12, True), (32, 18, 4))


def draw_airbase_cubes_badge(draw, cx, cy, cubes_n, scale_sz):
    # Compact blue garrison badge showing exact 2 or 3 blue wooden cubes
    csz = max(11, int(scale_sz * 0.28))
    gap = 3
    total_w = cubes_n * csz + (cubes_n - 1) * gap
    pw = max(total_w + 14, 52)
    ph = csz + 18
    x0, y0 = cx - pw // 2, cy - ph // 2
    rounded_rect(draw, [x0, y0, x0 + pw, y0 + ph], 6, fill=(20, 44, 84, 235), outline=(228, 204, 146), width=2)
    sx = cx - total_w // 2
    cy_c = y0 + 5
    for i in range(cubes_n):
        rx = sx + i * (csz + gap)
        rounded_rect(draw, [rx, cy_c, rx + csz, cy_c + csz], 2, fill=(58, 134, 236), outline=(245, 250, 255), width=1)
    text_center(draw, cx, y0 + ph - 6, f"機場守軍{cubes_n}", F(11, True), (242, 248, 255))


def draw_pill(draw, cx, cy, txt, bg, fg=(255, 252, 245), edge=(255, 242, 210), fsize=14, pad_x=8, pad_y=4):
    fnt = F(fsize, True)
    tw, th = measure_text(draw, txt, fnt)
    w = tw + pad_x * 2
    h = th + pad_y * 2
    x0, y0 = int(cx - w / 2), int(cy - h / 2)
    rounded_rect(draw, [x0 + 2, y0 + 2, x0 + w + 2, y0 + h + 2], 6, fill=(24, 16, 10, 110))
    rounded_rect(draw, [x0, y0, x0 + w, y0 + h], 6, fill=bg, outline=edge, width=2)
    text_center(draw, cx, cy, txt, fnt, fg)
    return (x0, y0, x0 + w, y0 + h)


def boxes_overlap(a, b, pad=3):
    return not (a[2] + pad <= b[0] or b[2] + pad <= a[0] or a[3] + pad <= b[1] or b[3] + pad <= a[1])


def place_label_no_overlap(target_cx, target_cy, w, h, occupied_boxes, bounds):
    bx0, by0, bx1, by1 = bounds
    # Try preferred offsets (above, below, right, left, diagonals, wider steps)
    candidates = [
        (0, 0),
        (0, -h - 6), (0, h + 6),
        (w // 2 + 18, 0), (-(w // 2 + 18), 0),
        (w // 2 + 12, -h - 4), (-(w // 2 + 12), -h - 4),
        (w // 2 + 12, h + 4), (-(w // 2 + 12), h + 4),
        (0, -2 * h - 10), (0, 2 * h + 10),
        (w + 18, -h), (-(w + 18), -h),
        (w + 18, h), (-(w + 18), h),
    ]
    best = None
    best_pen = 1e9
    for dx, dy in candidates:
        cx = max(bx0 + w // 2 + 6, min(bx1 - w // 2 - 6, int(target_cx + dx)))
        cy = max(by0 + h // 2 + 6, min(by1 - h // 2 - 6, int(target_cy + dy)))
        box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
        overlaps = sum(1 for ob in occupied_boxes if boxes_overlap(box, ob, pad=2))
        if overlaps == 0:
            return cx, cy, box
        pen = overlaps * 10000 + abs(dx) + abs(dy)
        if pen < best_pen:
            best_pen = pen
            best = (cx, cy, box)
    return best


def clean_title_for_banner(sc):
    # Remove non-font middle dot U+30FB -> U+00B7
    if sc["num"] == 0:
        return "新手實戰教學", "迷霧初啼：十步演練開局配置"
    t = sc["title"].replace("・", "·")
    c = sc["code"].replace("・", "·")
    return c, t


def build_scenario_diagram(sc, hexes, leaders):
    num = sc["num"]
    st = sc["structured"]
    W, H = 1800, 1060
    img = Image.new("RGBA", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Outer brass frame
    rounded_rect(draw, [6, 6, W - 6, H - 6], 16, fill=BG, outline=BRASS, width=4)

    # Top title banner
    rounded_rect(draw, [20, 16, W - 20, 82], 10, fill=DARK, outline=BRASS, width=3)
    code_s, title_s = clean_title_for_banner(sc)
    head_txt = f"劇本 {num:02d}｜{code_s} · {title_s}"
    if len(head_txt) > 36:
        head_txt = head_txt[:35] + "…"
    T(draw, (38, 30), head_txt, F(28, True, True), (252, 228, 172))

    # Right summary badges on top banner
    init_lbl = "先手：紅方" if st.get("initialInitiative", "red") == "red" else "先手：藍方"
    unit_cnt = len(st.get("units", []))
    v_lbl = (st.get("victory") or {}).get("typeLabel", "劇本專屬勝利").replace("👑 ", "")
    margin_lbl = "十步互動教學" if num == 0 else v_lbl
    zhaxi_lbl = "已扎西整編" if st.get("zhaxiDone", True) else "未整編·含大搬家輜重"
    right_txt = f"{init_lbl}  ｜  {unit_cnt} 支縱隊  ｜  {margin_lbl}  ｜  {zhaxi_lbl}"
    tw_r, _ = measure_text(draw, right_txt, F(18, True))
    T(draw, (W - 38 - tw_r, 38), right_txt, F(18, True), (236, 222, 198))

    # Map viewport box
    box_x, box_y = 20, 92
    box_w, box_h = 1760, 846
    aspect = box_w / box_h

    # Gather all relevant hexes for bounding box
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
    if not st.get("zhaxiDone", True):
        key_hexes.add("1206")

    xs = [hexes[h]["x"] for h in key_hexes if h in hexes]
    ys = [hexes[h]["y"] for h in key_hexes if h in hexes]

    pad_x = 680.0
    pad_y = 520.0
    if num == 12:
        # Grand Campaign: show full 375-hex map!
        sx0, sy0, sx1, sy1 = 0.0, 0.0, SVG_W, SVG_H
        # Match aspect slightly by vertical crop or letterbox? 9933/7016 = 1.4158 vs 2.08
        # Wait: better to fit whole map cleanly centered inside viewport with dark frame sides!
        fit_full = True
    else:
        fit_full = False
        sx0 = max(0.0, min(xs) - pad_x)
        sx1 = min(SVG_W, max(xs) + pad_x)
        sy0 = max(0.0, min(ys) - pad_y)
        sy1 = min(SVG_H, max(ys) + pad_y)

        # Enforce comfortable minimum span so terrain stays crisp
        min_w = 3400.0
        min_h = min_w / aspect
        if (sx1 - sx0) < min_w:
            cx = (sx0 + sx1) / 2.0
            sx0, sx1 = cx - min_w / 2.0, cx + min_w / 2.0
        if (sy1 - sy0) < min_h:
            cy = (sy0 + sy1) / 2.0
            sy0, sy1 = cy - min_h / 2.0, cy + min_h / 2.0

        # Adjust span to exact viewport aspect ratio (expand shorter axis, never clip key hexes!)
        cur_w = sx1 - sx0
        cur_h = sy1 - sy0
        if cur_w / cur_h < aspect:
            need_w = cur_h * aspect
            if need_w > SVG_W:
                # If expanding width exceeds map width, keep full width and fit nicely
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
            # Shift inside [0, SVG_W] x [0, SVG_H] preserving exact width/height
            w_span, h_span = sx1 - sx0, sy1 - sy0
            if sx0 < 0:
                sx0, sx1 = 0.0, w_span
            if sx1 > SVG_W:
                sx0, sx1 = SVG_W - w_span, SVG_W
            if sy0 < 0:
                sy0, sy1 = 0.0, h_span
            if sy1 > SVG_H:
                sy0, sy1 = SVG_H - h_span, SVG_H

    if fit_full:
        # Render full 375-hex map flush-left + dedicated 2.2x Heartland Zoom Inset on the right!
        map_aspect = SVG_W / SVG_H
        draw_h = box_h - 8
        draw_w = int(round(draw_h * map_aspect))  # ~1186 px
        vx0 = box_x + 4
        vy0 = box_y + 4
        rounded_rect(draw, [box_x, box_y, box_x + box_w, box_y + box_h], 10, fill=(36, 28, 20), outline=BRASS, width=3)
        resized = MAP_IMG.resize((draw_w, draw_h), Image.LANCZOS)
        img.paste(resized, (vx0, vy0))
        draw.rectangle([vx0, vy0, vx0 + draw_w, vy0 + draw_h], outline=BRASS, width=3)
        sx0, sy0, sx1, sy1 = 0.0, 0.0, SVG_W, SVG_H
        map_bounds = (vx0, vy0, vx0 + draw_w, vy0 + draw_h)

        def m2p(mx, my):
            return (int(round(vx0 + (mx / SVG_W) * draw_w)), int(round(vy0 + (my / SVG_H) * draw_h)))

        px_per_svg = draw_w / SVG_W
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
        return (sx0 + 120 <= hx <= sx1 - 120) and (sy0 + 120 <= hy <= sy1 - 120)

    hex_r_px = HEX_R_SVG * px_per_svg
    counter_sz = 28 if fit_full else max(36, min(62, int(round(hex_r_px * 0.72))))
    marker_sz = 24 if fit_full else max(28, min(48, int(round(hex_r_px * 0.54))))

    # 1) Draw translucent flat-top hex highlight rings for objectives & special markers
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
    zhaxi_hex = "1206" if not st.get("zhaxiDone", True) else None

    for h in rv_set:
        if h in hexes:
            cx, cy = m2p(hexes[h]["x"], hexes[h]["y"])
            draw_flat_hex(odraw, cx, cy, hex_r_px * 0.96, outline=(36, 152, 82, 235), width=5, fill=(36, 152, 82, 36))
    for h in goal_set:
        if h in hexes:
            cx, cy = m2p(hexes[h]["x"], hexes[h]["y"])
            draw_flat_hex(odraw, cx, cy, hex_r_px * 0.98, outline=(228, 162, 24, 245), width=6, fill=(244, 198, 62, 42))
    for h in break_set:
        if h in hexes:
            cx, cy = m2p(hexes[h]["x"], hexes[h]["y"])
            draw_flat_hex(odraw, cx, cy, hex_r_px * 0.90, outline=(204, 34, 28, 240), width=5, fill=(214, 48, 36, 32))
    if zhaxi_hex and zhaxi_hex in hexes:
        cx, cy = m2p(hexes[zhaxi_hex]["x"], hexes[zhaxi_hex]["y"])
        draw_flat_hex(odraw, cx, cy, hex_r_px * 0.96, outline=(186, 98, 18, 240), width=5, fill=(244, 182, 64, 38))

    img = Image.alpha_composite(img, overlay)
    draw = ImageDraw.Draw(img)

    # 2) Aggregate per-hex counters & baggage
    # Track exact totals for bottom bar
    color_totals = {"red": 0, "black": 0, "blue": 0, "white": 0}
    revealed_units_on_map = []
    # per_hex_q[hid][color] = count
    per_hex_q = defaultdict(lambda: defaultdict(int))
    baggage_hex_color = set()

    for u in st.get("units", []):
        col = u["color"]
        if u.get("startRevealed"):
            revealed_units_on_map.append(u)
            # In #00, TF-R1 starts revealed on 1507 (0 hidden counters on board, 1 blank in reserve)
        else:
            seeds = u.get("seedHexes", [])
            for sh in seeds:
                per_hex_q[sh][col] += 1
                color_totals[col] += 1
            if u.get("hasBaggage") and not st.get("zhaxiDone", True):
                baggage_hex_color.add((u["realHex"], col))

    # Track occupied bounding boxes so labels never collide with counters or each other
    occupied = []

    # 3) Draw broken ferries at exact river crossing midpoint
    broken_pairs = st.get("brokenFerries", [])
    for pair in broken_pairs:
        if len(pair) == 2 and pair[0] in hexes and pair[1] in hexes:
            mx = (hexes[pair[0]]["x"] + hexes[pair[1]]["x"]) / 2.0
            my = (hexes[pair[0]]["y"] + hexes[pair[1]]["y"]) / 2.0
            px, py = m2p(mx, my)
            bsz = max(36, int(marker_sz * 1.15))
            bb_im = load_marker("broken_bridge.png", bsz)
            img.paste(bb_im, (px - bsz // 2, py - bsz // 2), bb_im)
            occupied.append((px - bsz // 2, py - bsz // 2, px + bsz // 2, py + bsz // 2))

    # 4) Draw counters & static map icons inside each active hex with clean multi-item offsets
    all_draw_hexes = set(per_hex_q.keys()) | rv_set | militia_set | set(reinf_map.keys())
    for u in revealed_units_on_map:
        all_draw_hexes.add(u["realHex"])
    if zhaxi_hex:
        all_draw_hexes.add(zhaxi_hex)
    airbases_in_view = [ab for ab in AIRBASE_GARRISONS if hex_in_view(ab)]
    all_draw_hexes |= set(airbases_in_view)

    # Sort hexes top-to-bottom so lower items layer cleanly
    sorted_hexes = sorted([h for h in all_draw_hexes if h in hexes], key=lambda h: (hexes[h]["y"], hexes[h]["x"]))
    color_order = ["red", "black", "blue", "white"]

    for hid in sorted_hexes:
        cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
        items = []  # list of (kind, payload)
        # Revealed units
        for u in revealed_units_on_map:
            if u["realHex"] == hid:
                items.append(("revealed", u))
        # Hidden `?` counters by color
        for col in color_order:
            cnt = per_hex_q[hid].get(col, 0)
            if cnt > 0:
                items.append(("q", (col, cnt, (hid, col) in baggage_hex_color)))
        # Markers in hex
        if hid in rv_set:
            items.append(("marker", "rv.png"))
        if hid in militia_set:
            items.append(("marker", "militia.png"))
        if hid == zhaxi_hex:
            items.append(("marker", "zhaxi.png"))

        # Arrange items around (cx, cy) without overlapping each other
        n = len(items)
        if n > 0:
            step = int(counter_sz * 0.96)
            if n == 1:
                offs = [(0, -4)]
            elif n == 2:
                offs = [(-step // 2 - 2, -4), (step // 2 + 2, -4)]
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
                cols_g = 3
                offs = []
                for idx in range(n):
                    rr, cc = divmod(idx, cols_g)
                    offs.append(((cc - 1) * (step - 4), (rr - 0.5) * (step - 4)))

            for (kind, payload), (dx, dy) in zip(items, offs):
                ix, iy = cx + dx, cy + dy
                if kind == "revealed":
                    u = payload
                    ld_name = (u.get("leaders") or ["林彪"])[0]
                    pfile = leaders[ld_name]["img"] if ld_name in leaders else "林彪.webp"
                    short_n = u["name"][:4]
                    sz_r = int(counter_sz * 1.08)
                    draw_mini_revealed(img, ix, iy, sz_r, u["color"], pfile, short_n)
                    occupied.append((ix - sz_r // 2 - 3, iy - sz_r // 2 - 14, ix + sz_r // 2 + 3, iy + sz_r // 2 + 3))
                elif kind == "q":
                    col, cnt, has_bag = payload
                    draw_mini_q(img, ix, iy, counter_sz, col, count=cnt, has_baggage=has_bag)
                    r = counter_sz // 2
                    occupied.append((ix - r - 4, iy - r - 8, ix + r + 8, iy + r + 4))
                elif kind == "marker":
                    mim = load_marker(payload, marker_sz)
                    # Subtle white halo circle behind marker
                    mr = marker_sz // 2
                    draw.ellipse([ix - mr - 3, iy - mr - 3, ix + mr + 3, iy + mr + 3], fill=(255, 250, 240, 225), outline=BRASS, width=2)
                    img.paste(mim, (ix - mr, iy - mr), mim)
                    occupied.append((ix - mr - 3, iy - mr - 3, ix + mr + 3, iy + mr + 3))

    # 4b) Draw Airbase default blue garrison cubes AFTER all hex counters/markers so they NEVER collide!
    for hid in sorted(airbases_in_view):
        if hid not in hexes:
            continue
        cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
        cname, g_cubes = AIRBASE_GARRISONS[hid]
        pw_g, ph_g = 62, 30
        tx, ty = cx, int(cy + hex_r_px * 0.68)
        px, py, box = place_label_no_overlap(tx, ty, pw_g, ph_g, occupied, map_bounds)
        draw_airbase_cubes_badge(draw, px, py, g_cubes, max(38, counter_sz))
        occupied.append(box)

    # 5) Draw callout pills for Goal Cities, Breakout Exits, Reinforcements, Broken Bridges, Zhaxi
    label_specs = []
    # Broken bridges label (if any)
    if broken_pairs:
        # Label first & last or each if <=3
        for idx, pair in enumerate(broken_pairs):
            if pair[0] in hexes and pair[1] in hexes:
                mx = (hexes[pair[0]]["x"] + hexes[pair[1]]["x"]) / 2.0
                my = (hexes[pair[0]]["y"] + hexes[pair[1]]["y"]) / 2.0
                px, py = m2p(mx, my)
                label_specs.append((px, py + 26, f"斷渡 {pair[0]}-{pair[1]}", (176, 30, 24), (255, 250, 242)))

    special_hexes = sorted(goal_set | break_set | set(reinf_map.keys()) | ({zhaxi_hex} if zhaxi_hex else set()))
    for hid in special_hexes:
        if hid not in hexes:
            continue
        cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
        hname = hexes[hid].get("name", "")
        short_h = hname.split("(")[0] if hname else ""
        loc = f"{hid}{short_h}" if short_h else hid
        is_g = hid in goal_set
        is_b = hid in break_set
        if is_g and is_b:
            label_specs.append((cx, int(cy - hex_r_px * 0.72), f"★雙方爭奪目標 {loc}", (168, 34, 28), (255, 236, 174)))
        elif is_g:
            label_specs.append((cx, int(cy - hex_r_px * 0.72), f"★藍目標 {loc}", (26, 78, 152), (236, 246, 255)))
        elif is_b:
            label_specs.append((cx, int(cy - hex_r_px * 0.72), f"▶紅目標 {loc}", (168, 34, 28), (255, 246, 236)))
        if hid in reinf_map:
            def _short_rn(nm):
                return "新三人團" if "三人團" in nm else nm[:4]
            rnames = "·".join(_short_rn(rf["name"]) for rf in reinf_map[hid])
            label_specs.append((cx, int(cy + hex_r_px * 0.72), f"＋增援 {rnames}({hid})", PURPLE, (252, 240, 255)))
        if hid == zhaxi_hex and not is_g and not is_b:
            label_specs.append((cx, int(cy - hex_r_px * 0.72), f"◆扎西整編 {loc}", (148, 78, 16), (255, 244, 212)))

    # Also add concise coordinate tags for RV hexes not already labeled
    for hid in sorted(rv_set):
        if hid in hexes and hid not in special_hexes:
            cx, cy = m2p(hexes[hid]["x"], hexes[hid]["y"])
            hname = hexes[hid].get("name", "").split("(")[0]
            label_specs.append((cx, int(cy - hex_r_px * 0.72), f"●會合點 {hid}{hname}", GREEN, (242, 255, 246)))

    f_pill = 13 if num == 12 else 14
    for tx, ty, txt, bg, fg in label_specs:
        tw, th = measure_text(draw, txt, F(f_pill, True))
        pw, ph = tw + 14, th + 8
        px, py, box = place_label_no_overlap(tx, ty, pw, ph, occupied, map_bounds)
        # Subtle leader line if displaced significantly
        if math.hypot(px - tx, py - ty) > 28:
            draw.line([(px, py), (tx, ty)], fill=(36, 24, 14), width=4)
            draw.line([(px, py), (tx, ty)], fill=(255, 242, 206), width=2)
        draw_pill(draw, px, py, txt, bg, fg=fg, fsize=f_pill, pad_x=7, pad_y=4)
        occupied.append(box)

    # 5b) For full-map #12 (fit_full), render a crisp 2.2x Heartland Zoom Inset on the right panel!
    if fit_full:
        in_x0 = map_bounds[2] + 12
        in_y0 = box_y + 4
        in_x1 = box_x + box_w - 4
        in_y1 = box_y + box_h - 4
        in_w = in_x1 - in_x0
        in_h = in_y1 - in_y0
        # Inset header strip
        hdr_h = 46
        rounded_rect(draw, [in_x0, in_y0, in_x1, in_y1], 10, fill=(48, 35, 23), outline=BRASS_LIGHT, width=3)
        rounded_rect(draw, [in_x0 + 4, in_y0 + 4, in_x1 - 4, in_y0 + hdr_h], 7, fill=(76, 30, 24), outline=BRASS, width=2)
        text_center(draw, (in_x0 + in_x1) // 2, in_y0 + 25, "★ 中路核心區局部放大（瀘州—赤水—遵義—貴陽）", F(18, True), (255, 236, 178))

        vp_x0, vp_y0 = in_x0 + 6, in_y0 + hdr_h + 6
        vp_w, vp_h = in_w - 12, in_h - hdr_h - 12
        # SVG crop region covering dense heartland (1205..1808, 1304..1610)
        z_aspect = vp_w / vp_h
        z_sy0, z_sy1 = 1420.0, 4760.0
        z_h = z_sy1 - z_sy0
        z_w = z_h * z_aspect
        z_cx = 5520.0
        z_sx0, z_sx1 = z_cx - z_w / 2.0, z_cx + z_w / 2.0

        # Draw golden zoom frame on main overview map + connector lines
        zx0_m, zy0_m = m2p(z_sx0, z_sy0)
        zx1_m, zy1_m = m2p(z_sx1, z_sy1)
        draw.rectangle([zx0_m, zy0_m, zx1_m, zy1_m], outline=(255, 224, 102), width=4)
        draw.line([(zx1_m, zy0_m), (in_x0, in_y0 + 18)], fill=(255, 224, 102), width=3)
        draw.line([(zx1_m, zy1_m), (in_x0, in_y1 - 18)], fill=(255, 224, 102), width=3)

        # Crop & paste zoomed terrain
        crop_z = MAP_IMG.crop((int(z_sx0 * SX), int(z_sy0 * SY), int(z_sx1 * SX), int(z_sy1 * SY))).resize((vp_w, vp_h), Image.LANCZOS)
        img.paste(crop_z, (vp_x0, vp_y0))
        draw.rectangle([vp_x0, vp_y0, vp_x0 + vp_w, vp_y0 + vp_h], outline=BRASS, width=2)

        def z2p(mx, my):
            return (
                int(round(vp_x0 + (mx - z_sx0) * (vp_w / (z_sx1 - z_sx0)))),
                int(round(vp_y0 + (my - z_sy0) * (vp_h / (z_sy1 - z_sy0)))),
            )

        z_px_per_svg = vp_w / (z_sx1 - z_sx0)
        z_hex_r = HEX_R_SVG * z_px_per_svg
        z_csz = 42
        z_msz = 34
        z_bounds = (vp_x0, vp_y0, vp_x0 + vp_w, vp_y0 + vp_h)
        z_occ = []

        # Highlight goal cities inside zoom inset
        z_ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        z_od = ImageDraw.Draw(z_ov)
        for h in goal_set:
            if h in hexes and z_sx0 + 60 <= hexes[h]["x"] <= z_sx1 - 60 and z_sy0 + 60 <= hexes[h]["y"] <= z_sy1 - 60:
                zcx, zcy = z2p(hexes[h]["x"], hexes[h]["y"])
                draw_flat_hex(z_od, zcx, zcy, z_hex_r * 0.96, outline=(228, 162, 24, 245), width=5, fill=(244, 198, 62, 42))
        img = Image.alpha_composite(img, z_ov)
        draw = ImageDraw.Draw(img)

        # Draw all counters/markers inside zoom inset
        for hid in sorted_hexes:
            hx, hy = hexes[hid]["x"], hexes[hid]["y"]
            if not (z_sx0 + 100 <= hx <= z_sx1 - 100 and z_sy0 + 100 <= hy <= z_sy1 - 100):
                continue
            zcx, zcy = z2p(hx, hy)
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
            zstep = int(z_csz * 0.96)
            if nz == 1:
                zoffs = [(0, -2)]
            elif nz == 2:
                zoffs = [(-zstep // 2 - 2, -2), (zstep // 2 + 2, -2)]
            else:
                zoffs = [(-zstep // 2 - 2, -zstep // 2 + 2), (zstep // 2 + 2, -zstep // 2 + 2), (0, zstep // 2 - 2)]
            for (kind, payload), (dx, dy) in zip(items_z, zoffs):
                ix, iy = zcx + dx, zcy + dy
                if kind == "q":
                    col, cnt, has_bag = payload
                    draw_mini_q(img, ix, iy, z_csz, col, count=cnt, has_baggage=has_bag)
                    r = z_csz // 2
                    z_occ.append((ix - r - 3, iy - r - 6, ix + r + 6, iy + r + 3))
                elif kind == "marker":
                    mim = load_marker(payload, z_msz)
                    mr = z_msz // 2
                    draw.ellipse([ix - mr - 2, iy - mr - 2, ix + mr + 2, iy + mr + 2], fill=(255, 250, 240, 225), outline=BRASS, width=2)
                    img.paste(mim, (ix - mr, iy - mr), mim)
                    z_occ.append((ix - mr - 2, iy - mr - 2, ix + mr + 2, iy + mr + 2))

        # Draw airbase garrisons & goal city pills inside zoom inset
        for ab in ("1304", "1610"):
            if ab in hexes:
                zcx, zcy = z2p(hexes[ab]["x"], hexes[ab]["y"])
                _, gc = AIRBASE_GARRISONS[ab]
                px, py, box = place_label_no_overlap(zcx, int(zcy + z_hex_r * 0.65), 62, 30, z_occ, z_bounds)
                draw_airbase_cubes_badge(draw, px, py, gc, z_csz)
                z_occ.append(box)
        for gh in sorted(goal_set):
            if gh in hexes and z_sx0 + 100 <= hexes[gh]["x"] <= z_sx1 - 100 and z_sy0 + 100 <= hexes[gh]["y"] <= z_sy1 - 100:
                zcx, zcy = z2p(hexes[gh]["x"], hexes[gh]["y"])
                gn = hexes[gh].get("name", "").split("(")[0]
                lbl = f"★{gh}{gn}"
                tw, th = measure_text(draw, lbl, F(13, True))
                px, py, box = place_label_no_overlap(zcx, int(zcy - z_hex_r * 0.72), tw + 12, th + 8, z_occ, z_bounds)
                draw_pill(draw, px, py, lbl, (156, 102, 14), fg=(255, 248, 224), fsize=13, pad_x=6, pad_y=3)
                z_occ.append(box)

    # 6) Bottom Visual Legend & Exact Opening Setup Count Bar
    rounded_rect(draw, [20, 946, W - 20, 1044], 10, fill=(254, 250, 242), outline=BRASS, width=3)
    # Row 1: Exact counter totals
    rev_note = "（另含紅一軍團 1 枚明牌開局於 1507 茅台，1 枚空白置本隊儲備）" if num == 0 else "（每色各於標示格內暗面洗混佈放；同格角標 ×N 表示於該格放置 N 枚同色問號）"
    row1 = (
        f"本場開局問號清點：  ★ 紅問號 {color_totals['red']} 枚   ·   "
        f"◆ 黑問號 {color_totals['black']} 枚   ·   "
        f"● 藍問號 {color_totals['blue']} 枚   ·   "
        f"▲ 白問號 {color_totals['white']} 枚   "
        f"（全場共 {sum(color_totals.values())} 枚）  {rev_note}"
    )
    T(draw, (38, 958), row1, F(17, True), INK)

    # Row 2: Visual symbol legend items
    lx = 38
    ly = 1008
    # Four mini counter swatches
    for ck, lbl in [("red", "紅正規"), ("black", "黑游擊"), ("blue", "藍中央"), ("white", "白軍閥／保安")]:
        draw_mini_q(img, lx + 14, ly + 8, 26, ck)
        T(draw, (lx + 32, ly - 1), lbl, F(15, True), MUTED)
        tw, _ = measure_text(draw, lbl, F(15, True))
        lx += 32 + tw + 20

    # Marker legend chips (only crisp universal ones + scenario-present ones)
    legend_markers = [
        ("rv.png", "會合點", bool(rv_set)),
        ("militia.png", "民團封鎖", bool(militia_set)),
        ("broken_bridge.png", "斷橋斷渡", bool(broken_pairs)),
        ("zhaxi.png", "扎西整編", bool(zhaxi_hex)),
        ("baggage.png", "大搬家輜重", bool(baggage_hex_color)),
    ]
    for mfile, mlbl, present in legend_markers:
        if not present:
            continue
        mim = load_marker(mfile, 26)
        img.paste(mim, (lx, ly - 5), mim)
        T(draw, (lx + 31, ly - 1), mlbl, F(15, True), INK)
        tw, _ = measure_text(draw, mlbl, F(15, True))
        lx += 31 + tw + 18

    # Mini blue garrison legend if any airbase shown
    if airbases_in_view:
        rounded_rect(draw, [lx, ly - 2, lx + 14, ly + 12], 3, fill=(58, 134, 236), outline=(28, 60, 110), width=1)
        rounded_rect(draw, [lx + 17, ly - 2, lx + 31, ly + 12], 3, fill=(58, 134, 236), outline=(28, 60, 110), width=1)
        T(draw, (lx + 37, ly - 1), "機場預設藍守軍（大城3／小城2）", F(15, True), BLUE)
        tw, _ = measure_text(draw, "機場預設藍守軍（大城3／小城2）", F(15, True))
        lx += 37 + tw + 18

    # Objective chips
    if goal_set:
        T(draw, (lx, ly - 1), "★金框：要點", F(15, True), (156, 102, 14))
        lx += 116
    if break_set:
        T(draw, (lx, ly - 1), "▶紅框：紅目標格", F(15, True), RED)
        lx += 126
    if reinf_map:
        T(draw, (lx, ly - 1), "＋紫標：增援進場格", F(15, True), PURPLE)

    rgb = img.convert("RGB")
    jpg_path = os.path.join(OUT_DIR, f"sc{num:02d}_setup.jpg")
    rgb.save(jpg_path, "JPEG", quality=92, subsampling=0, optimize=True)
    return jpg_path, color_totals


def main():
    data = load_game_data()
    hexes = data["hexes"]
    leaders = data["leaders"]
    scenarios = data["scenarios"]
    assert len(scenarios) == 13, f"Expected 13 scenarios, got {len(scenarios)}"
    for sc in scenarios:
        out_path, totals = build_scenario_diagram(sc, hexes, leaders)
        sz_kb = os.path.getsize(out_path) / 1024
        print(f"OK #{sc['num']:02d} {sc['code']:4s} -> {os.path.basename(out_path)} ({sz_kb:.0f} KB) | counters={totals}")
    print("ALL 13 SCENARIO SETUP DIAGRAMS GENERATED WITH ZERO MISSING GLYPHS!")


if __name__ == "__main__":
    main()
