#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》新手教學與白箱攻略手冊 — 九張直式 A4 護眼大字全彩實戰圖例生成器
- 針對直式 A4 滿寬列印（186 mm = 527 pt）重新構圖：W = 1600，H = 1780～1880（H / W <= 1.18 <= 1.27）
- 硬性字級下限 assert >= 26 px（實印 >= 8.6 pt），標準內文 28～32 px（9.2～10.5 pt），主標題 42～44 px（13.8～14.5 pt）
- 內建自動換行計算高度、避頭點折行、容器邊界溢位斷言檢查、逐字型零缺字檢查與純繁體中文零英文縮寫檢查
"""
import os
import re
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

MIN_FONT_PX = 26
PT_PER_PX = (186.0 / 25.4 * 72.0) / 1600.0  # 0.32953 pt/px at 186mm printed width

_font_cache = {}
_miss_cache = {}
_all_drawn_texts = []
_current_fig_sizes = []
_figure_reports = []

NO_START_CHARS = set("。，、；：！？）」』】》）%％·")
NO_END_CHARS = set("（「『【《")

# Atomic tokens that must NEVER be split across wrapped lines (numbers, decimals, percentages, signs, short unit suffixes)
_WRAP_TOKEN_RE = re.compile(
    r"[＋−+-]?\d+(?:[.,:]\d+)*(?:[%％＋]|次|塊|分|局|動|格|種|枚|位|場)?"
    r"|\s+"
    r"|."
)


def F(size, bold=True, serif=False):
    if size < MIN_FONT_PX:
        raise ValueError(f"FONT SIZE VIOLATION: {size}px < {MIN_FONT_PX}px minimum!")
    _current_fig_sizes.append(size)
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
        if ch in " \n\t　":
            continue
        b = bytes(font.getmask(ch))
        if not b or b == miss:
            raise ValueError(f"MISSING GLYPH DETECTED: {repr(ch)} U+{ord(ch):04X} in text: {text}")


def text_size(draw, txt, font):
    bb = draw.textbbox((0, 0), txt, font=font)
    return bb[2] - bb[0], bb[3] - bb[1], bb[0], bb[1]


def T(draw, xy, txt, font, fill, max_x=None):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    tw, th, bx, by = text_size(draw, txt, font)
    if max_x is not None and xy[0] + tw > max_x + 2:
        raise ValueError(
            f"TEXT OVERFLOW X: '{txt}' ends at {xy[0] + tw:.1f} > max_x={max_x} (w={tw})"
        )
    draw.text((xy[0] - bx, xy[1] - by), txt, font=font, fill=fill)
    return xy[0] + tw, xy[1] + th


def text_center(draw, cx, cy, txt, font, fill, max_w=None):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    tw, th, bx, by = text_size(draw, txt, font)
    if max_w is not None and tw > max_w + 2:
        raise ValueError(
            f"CENTER TEXT OVERFLOW: '{txt}' width={tw} > max_w={max_w}"
        )
    draw.text((cx - tw / 2 - bx, cy - th / 2 - by), txt, font=font, fill=fill)
    return tw, th


def text_right(draw, rx, y, txt, font, fill, min_x=None):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    tw, th, bx, by = text_size(draw, txt, font)
    left_x = rx - tw
    if min_x is not None and left_x < min_x - 2:
        raise ValueError(
            f"RIGHT TEXT OVERFLOW: '{txt}' starts at {left_x:.1f} < min_x={min_x} (w={tw})"
        )
    draw.text((left_x - bx, y - by), txt, font=font, fill=fill)
    return left_x, y + th


def wrap_lines(draw, max_w, txt, font):
    lines = []
    for para in txt.split("\n"):
        if not para:
            lines.append("")
            continue
        tokens = _WRAP_TOKEN_RE.findall(para)
        cur_toks = []
        for tok in tokens:
            if not cur_toks and tok.isspace():
                continue
            test = "".join(cur_toks) + tok
            tw, _, _, _ = text_size(draw, test, font)
            if tw > max_w and cur_toks:
                if tok in NO_START_CHARS and len(cur_toks) >= 2:
                    prev = cur_toks.pop()
                    lines.append("".join(cur_toks).rstrip())
                    cur_toks = [prev, tok]
                elif cur_toks[-1] in NO_END_CHARS and len(cur_toks) >= 2:
                    prev = cur_toks.pop()
                    lines.append("".join(cur_toks).rstrip())
                    cur_toks = [prev, tok]
                else:
                    lines.append("".join(cur_toks).rstrip())
                    cur_toks = [] if tok.isspace() else [tok]
            else:
                cur_toks.append(tok)
        tail = "".join(cur_toks).rstrip()
        if tail:
            lines.append(tail)
    return lines


def measure_wrapped(draw, max_w, txt, font, line_gap=9):
    lines = wrap_lines(draw, max_w, txt, font)
    _, base_h, _, _ = text_size(draw, "國永測8", font)
    total_h = 0
    for i, ln in enumerate(lines):
        if ln:
            _, lh, _, _ = text_size(draw, ln, font)
            total_h += max(lh, base_h)
        else:
            total_h += base_h // 2
        if i < len(lines) - 1:
            total_h += line_gap
    return lines, total_h, base_h


def draw_wrapped(draw, x, y, max_w, txt, font, fill, line_gap=9, max_y=None):
    _all_drawn_texts.append(txt)
    verify_no_missing_glyphs(font, txt)
    lines, total_h, base_h = measure_wrapped(draw, max_w, txt, font, line_gap=line_gap)
    if max_y is not None and y + total_h > max_y + 2:
        raise ValueError(
            f"WRAPPED TEXT OVERFLOW Y: end={y + total_h:.1f} > max_y={max_y} | lines={len(lines)} | text={txt[:50]!r}"
        )
    cur_y = y
    for ln in lines:
        if ln:
            tw, lh, bx, by = text_size(draw, ln, font)
            if tw > max_w + 4:
                raise ValueError(f"WRAPPED LINE TOO WIDE: '{ln}' ({tw} > {max_w})")
            draw.text((x - bx, cur_y - by), ln, font=font, fill=fill)
            cur_y += max(lh, base_h) + line_gap
        else:
            cur_y += base_h // 2 + line_gap
    return cur_y - line_gap if lines else y


# Palette aligned with rulebook & scenario book
BG = (249, 244, 234)
CARD = (255, 252, 246)
CARD_ALT = (246, 239, 224)
DARK = (42, 30, 20)
DARK_ALT = (62, 46, 32)
INK = (32, 23, 15)
MUTED = (88, 73, 58)
BRASS = (182, 134, 46)
BRASS_LIGHT = (248, 218, 150)
BORDER = (208, 189, 156)
RED = (165, 36, 30)
RED_SOFT = (252, 236, 234)
BLUE = (30, 74, 132)
BLUE_SOFT = (233, 242, 252)
BLACK_G = (42, 42, 46)
GREEN = (28, 114, 64)
GREEN_SOFT = (232, 247, 237)
GOLD_SOFT = (253, 244, 220)
AMBER = (172, 102, 14)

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


def load_portrait(name, size):
    im = Image.open(os.path.join(PORTRAITS_DIR, name)).convert("RGBA")
    w, h = im.size
    m = min(w, h)
    im = im.crop(((w - m) // 2, 0, (w + m) // 2, m))
    return im.resize((size, size), Image.LANCZOS)


def rr(draw, xy, radius, fill=None, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def new_canvas(w, h, title, subtitle):
    global _current_fig_sizes
    _current_fig_sizes = []
    if w != 1600 or not (1200 <= h <= 2020) or (h / w) > 1.27:
        raise ValueError(f"CANVAS SPEC VIOLATION: {w}x{h} (ratio {h/w:.3f})")
    img = Image.new("RGBA", (w, h), BG)
    draw = ImageDraw.Draw(img)
    rr(draw, [8, 8, w - 8, h - 8], 20, fill=BG, outline=BRASS, width=4)
    rr(draw, [24, 22, w - 24, 148], 14, fill=DARK, outline=BRASS, width=3)
    T(draw, (48, 36), title, F(42, True, True), (253, 232, 178), max_x=w - 46)
    T(draw, (48, 96), subtitle, F(28, False, False), (234, 220, 196), max_x=w - 46)
    return img, draw


def draw_panel_header(draw, x0, y0, x1, h, title, fill=DARK, fg=BRASS_LIGHT, font_sz=34):
    rr(draw, [x0, y0, x1, y0 + h], 12, fill=fill, outline=BRASS, width=2)
    T(draw, (x0 + 22, y0 + (h - font_sz) // 2 - 1), title, F(font_sz, True, True), fg, max_x=x1 - 20)


def draw_counter(draw, cx, cy, sz, color_key, label="?", sub="", intel=False):
    palette = {
        "red": ((176, 36, 30), (255, 245, 232), (244, 198, 118)),
        "black": ((38, 38, 42), (246, 238, 220), (218, 176, 92)),
        "blue": ((28, 76, 138), (244, 250, 255), (190, 218, 252)),
        "white": ((248, 244, 236), (32, 42, 62), (72, 92, 128)),
    }
    bg, fg, bd = palette[color_key]
    r = sz // 2
    rr(draw, [cx - r + 4, cy - r + 5, cx + r + 4, cy + r + 5], 11, fill=(25, 18, 12, 100))
    rr(draw, [cx - r, cy - r, cx + r, cy + r], 11, fill=bg, outline=bd, width=3)
    if sub:
        text_center(draw, cx, cy - sz * 0.17, label, F(max(28, int(sz * 0.40)), True, False), fg)
        text_center(draw, cx, cy + sz * 0.25, sub, F(max(26, int(sz * 0.28)), True, False), fg)
    else:
        text_center(draw, cx, cy, label, F(max(34, int(sz * 0.56)), True, True), fg)
    if intel:
        rr(draw, [cx + r - 24, cy - r - 14, cx + r + 24, cy - r + 26], 8, fill=(240, 180, 28), outline=DARK, width=3)
        text_center(draw, cx + r, cy - r + 6, "情", F(26, True, False), DARK)


def draw_die(draw, cx, cy, size, val, color="red"):
    r = size // 2
    fill = (178, 36, 30) if color == "red" else (28, 78, 146)
    rr(draw, [cx - r, cy - r, cx + r, cy + r], max(10, size // 5), fill=fill, outline=(248, 226, 180), width=3)
    pr = max(5, size // 11)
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
    w, h = img.size
    min_px = min(_current_fig_sizes)
    max_px = max(_current_fig_sizes)
    # Typical body = median of sizes <= 32
    body_candidates = [s for s in _current_fig_sizes if s <= 32]
    med_px = sorted(body_candidates)[len(body_candidates) // 2] if body_candidates else min_px
    rec = (filename, w, h, h / w, 186.0 * h / w, min_px, min_px * PT_PER_PX, med_px, med_px * PT_PER_PX, max_px, kb)
    _figure_reports.append(rec)
    print(
        f"OK {filename:36s} {w}x{h} (H/W={h/w:.2f}, {186*h/w:.1f}mm) "
        f"min={min_px}px({min_px*PT_PER_PX:.1f}pt) body={med_px}px({med_px*PT_PER_PX:.1f}pt) {kb}KB"
    )


# ==============================================================================
# 圖例一：兩千四百局白箱演化全圖譜與十種終局結構
# ==============================================================================
def build_g01():
    W, H = 1600, 1880
    img, draw = new_canvas(
        W, H,
        "圖例一：兩千四百局白箱實測全圖譜與十種終局",
        "全零白紙起步：一代直覺 1,200 局 ＋ 二代換邊讀心 1,200 局實證"
    )

    # Band 1: 4 Big KPI Cards (166..340)
    kpis = [
        ("累計實測對局", "2,400 局", "累計九萬三千動", DARK, (253, 232, 178)),
        ("自然分出勝負", "93.8%", "逾九成自然決勝", GREEN, (255, 252, 246)),
        ("三區山地野戰", "4,376 場", "均近兩場硬仗", RED, (255, 250, 246)),
        ("一骰兩用斬將", "641 位", "每三點七局斬將", BLUE, (246, 251, 255)),
    ]
    kx = 28
    kw = 371
    for title, big, sub, bg_c, fg_c in kpis:
        rr(draw, [kx, 166, kx + kw, 342], 14, fill=bg_c, outline=BRASS, width=3)
        T(draw, (kx + 20, 182), title, F(28, True, False), BRASS_LIGHT if bg_c == DARK else (240, 244, 250), max_x=kx + kw - 18)
        T(draw, (kx + 20, 224), big, F(48, True, True), fg_c, max_x=kx + kw - 18)
        T(draw, (kx + 20, 294), sub, F(28, False, False), (238, 228, 210), max_x=kx + kw - 18)
        kx += kw + 20

    # Band 2: Full-width 10 Endings Horizontal Bar Chart (362..1052)
    p2_y0, p2_y1 = 362, 1054
    rr(draw, [28, p2_y0, W - 28, p2_y1], 14, fill=CARD, outline=BORDER, width=3)
    draw_panel_header(draw, 28, p2_y0, W - 28, 56, "全部十種終局途徑分佈（兩千四百局全數上演、零單調套路）", DARK, BRASS_LIGHT, 35)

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
        ("雙城控制（遵義貴陽）", 45, 1.9, GREEN),
    ]
    bar_x = 408
    bar_max_w = 842
    ry = p2_y0 + 74
    for name, cnt, pct, col in endings:
        T(draw, (52, ry + 8), name, F(30, True, False), INK, max_x=bar_x - 16)
        rr(draw, [bar_x, ry + 8, bar_x + bar_max_w, ry + 44], 8, fill=(238, 230, 214))
        bw = max(22, int(bar_max_w * (cnt / 620.0)))
        rr(draw, [bar_x, ry + 8, bar_x + bw, ry + 44], 8, fill=col)
        T(draw, (bar_x + bar_max_w + 18, ry + 8), f"{cnt} 局 ({pct:.1f}%)", F(28, True, False), INK, max_x=W - 44)
        ry += 60

    # Band 3: Full-width Gen 1 vs Gen 2 Five Dramatic Flips (1074..1856)
    p3_y0, p3_y1 = 1074, 1856
    rr(draw, [28, p3_y0, W - 28, p3_y1], 14, fill=CARD, outline=BORDER, width=3)
    draw_panel_header(draw, 28, p3_y0, W - 28, 56, "一代直覺 對照 二代換邊讀心：五大戲劇翻轉", DARK, BRASS_LIGHT, 35)

    # Legend strip
    ly = p3_y0 + 70
    rr(draw, [52, ly + 4, 90, ly + 30], 6, fill=(142, 128, 108))
    T(draw, (104, ly), "一代直覺白箱（1,200 局）", F(28, True, False), MUTED, max_x=640)
    rr(draw, [540, ly + 4, 578, ly + 30], 6, fill=RED)
    T(draw, (592, ly), "二代換邊讀心（1,200 局，色條標示增減方向）", F(28, True, False), RED, max_x=W - 50)

    comps = [
        ("毛澤東覆滅次數（紅軍學會護駕）", 55, 24, 80, "55 次", "24 次", "驟降 56%！", GREEN),
        ("蔣中正覆滅次數（紅摸透行營）", 37, 72, 80, "37 次", "72 次", "暴增 95%！", RED),
        ("全場偵查掃雷總次數", 3534, 6133, 6600, "3,534 次", "6,133 次", "激增 74%！", BLUE),
        ("平均單局對弈動數（心理拉鋸）", 36.0, 41.7, 50.0, "36.0 動", "41.7 動", "多 5.7 動", AMBER),
        ("後三十局不同三步開局變化", 17.0, 18.5, 22.0, "17.0 種", "18.5 種", "反制背譜", (92, 68, 138)),
    ]
    cy = p3_y0 + 114
    for title, v1, v2, vmax, s1, s2, badge, bcol in comps:
        rr(draw, [48, cy, W - 48, cy + 102], 12, fill=CARD_ALT, outline=BORDER, width=2)
        T(draw, (68, cy + 10), title, F(29, True, False), INK, max_x=690)
        rr(draw, [694, cy + 10, 888, cy + 48], 8, fill=bcol)
        text_center(draw, 791, cy + 29, badge, F(26, True, False), (255, 252, 246), max_w=186)

        # Two clean bars on the right half (x = 908..1396) + labels on far right!
        bx0 = 910
        bmax = 460
        w1 = max(24, int(bmax * (v1 / vmax)))
        w2 = max(24, int(bmax * (v2 / vmax)))

        rr(draw, [bx0, cy + 14, bx0 + bmax, cy + 44], 6, fill=(236, 228, 212))
        rr(draw, [bx0, cy + 14, bx0 + w1, cy + 44], 6, fill=(142, 128, 108))
        T(draw, (bx0 + bmax + 16, cy + 14), s1, F(27, True, False), MUTED, max_x=W - 60)

        rr(draw, [bx0, cy + 56, bx0 + bmax, cy + 86], 6, fill=(236, 228, 212))
        rr(draw, [bx0, cy + 56, bx0 + w2, cy + 86], 6, fill=bcol)
        T(draw, (bx0 + bmax + 16, cy + 56), s2, F(27, True, False), bcol, max_x=W - 60)

        # Bottom mini note on left half under title
        T(draw, (68, cy + 58), f"一代 {s1}  →  二代 {s2}", F(27, False, False), MUTED, max_x=880)
        cy += 110

    # Bottom golden conclusion box
    rr(draw, [48, p3_y1 - 104, W - 48, p3_y1 - 16], 12, fill=GOLD_SOFT, outline=BRASS, width=3)
    draw_wrapped(
        draw, 70, p3_y1 - 92, W - 140,
        "凍結驗證結論：兩顆練滿一千二百局的成熟讀心雙腦跨十二關對決（120 局），自然收斂為紅勝 51.7% 對藍勝 43.3%（和局僅 5.0%），實力高度均衡！",
        F(29, True, False), DARK, line_gap=8, max_y=p3_y1 - 20
    )
    save_png(img, "g01_2400_panorama.png")


# ==============================================================================
# 圖例二：紅藍雙腦「白箱權重解剖圖」（直式上下滿寬重排）
# ==============================================================================
def build_g02():
    W, H = 1600, 1840
    img, draw = new_canvas(
        W, H,
        "圖例二：紅藍雙腦白箱權重解剖——致勝鐵律與禁忌",
        "正權重（綠條）為兩千四百局致勝金律；負權重（紅條）為新手最易踩坑禁忌"
    )

    def draw_brain_panel(y0, y1, header, hdr_col, items, note):
        rr(draw, [28, y0, W - 28, y1], 14, fill=CARD, outline=BORDER, width=3)
        draw_panel_header(draw, 28, y0, W - 28, 54, header, hdr_col, (255, 246, 226), 35)

        zero_x = 1000
        scale = 370.0  # per 1.0 weight
        T(draw, (52, y0 + 64), "核心戰術項目（紅藍獨立白箱學習權重）", F(26, True, False), MUTED, max_x=630)
        text_center(draw, zero_x, y0 + 78, "零軸 0.00", F(26, True, False), MUTED)
        text_right(draw, W - 52, y0 + 64, "← 禁忌扣分　｜　致勝加分 →", F(26, True, False), MUTED, min_x=1120)

        draw.line([(zero_x, y0 + 96), (zero_x, y1 - 116)], fill=(150, 136, 118), width=3)

        ry = y0 + 102
        row_h = 59
        for idx, (label, val) in enumerate(items):
            if idx % 2 == 0:
                rr(draw, [44, ry, W - 44, ry + row_h - 4], 7, fill=CARD_ALT)
            T(draw, (58, ry + 11), label, F(29, True, False), INK, max_x=630)
            if val >= 0:
                bw = max(14, int(min(1.12, val) * scale))
                rr(draw, [zero_x + 4, ry + 10, zero_x + 4 + bw, ry + 44], 7, fill=GREEN)
                T(draw, (zero_x + bw + 16, ry + 11), f"＋{val:.2f}", F(28, True, False), GREEN, max_x=W - 50)
            else:
                bw = max(14, int(min(0.75, abs(val)) * scale))
                rr(draw, [zero_x - 4 - bw, ry + 10, zero_x - 4, ry + 44], 7, fill=RED)
                text_right(draw, zero_x - bw - 16, ry + 11, f"−{abs(val):.2f}", F(28, True, False), RED, min_x=634)
            ry += row_h

        rr(draw, [46, y1 - 102, W - 46, y1 - 14], 12, fill=GOLD_SOFT, outline=BRASS, width=2)
        _, th_n, _ = measure_wrapped(draw, W - 132, note, F(29, True, False), line_gap=8)
        ny_start = (y1 - 102) + max(10, ((88) - th_n) // 2)
        draw_wrapped(draw, 66, ny_start, W - 132, note, F(29, True, False), DARK, line_gap=8, max_y=y1 - 16)

    red_items = [
        ("行軍直推己方劇本目標格", +0.94),
        ("劇本目標直進（抵達或集結）", +0.87),
        ("集中兵力優勢差打圍殲戰", +0.78),
        ("行動結尾保留主動權（免骰連打）", +0.64),
        ("發動史實將領特技（蓋霧改骰）", +0.60),
        ("預判敵衝目標時搶先反制攔截", +0.55),
        ("統帥護駕保住毛澤東（一代−0.49）", +0.46),
        ("禁忌：在敵前盲目分兵拆弱小隊", -0.50),
        ("禁忌：怕被猜中過度反預判繞遠路", -0.61),
        ("禁忌：純派空白疑兵單飛浪費交權", -0.71),
    ]
    blue_items = [
        ("重兵優勢壓制圍殲暴露紅軍", +1.04),
        ("搶佔劇本目標格與反封鎖卡位", +0.98),
        ("向友軍靠攏疊厚霧防被破綻", +0.83),
        ("殘兵斬將補刀（一骰兩用＋2分）", +0.82),
        ("行軍朝紅軍目標走廊提前攔截", +0.74),
        ("表三白地方保安團山霧滲透（一代）", +0.62),
        ("佈設偵察兵貼敵掛情報配空襲", +0.49),
        ("警鐘：看懂殺機卻未護駕蔣中正", -0.26),
        ("警鐘：換邊遺忘表三滲透（二代）", -0.29),
        ("禁忌：白白主動讓出主動權（一代）", -0.66),
    ]

    draw_brain_panel(
        166, 986,
        "紅軍白箱大腦（毛澤東·林彪·彭德懷系統）", RED, red_items,
        "紅軍心法：絕不派純空白交權！善用保留主動權先蓋霧、開特技、護毛澤東，抓兵力優勢一擊破局！"
    )
    draw_brain_panel(
        1004, 1820,
        "藍軍白箱大腦（蔣中正·薛岳·地方保安團系統）", BLUE, blue_items,
        "藍軍心法：牢記表三保安團破霧＋殘兵斬將王牌；既要搶卡目標格，見殺機更須火速搶權護駕蔣中正！"
    )
    save_png(img, "g02_whitebox_brains_dna.png")


# ==============================================================================
# 圖例三：四色問號迷霧心理學與單格偵查修正實景速算圖
# ==============================================================================
def build_g03():
    W, H = 1600, 1820
    img, draw = new_canvas(
        W, H,
        "圖例三：迷霧心理學與單格偵查修正實景速算",
        "兩千四百局 9,667 次掃雷實證：65.8% 翻中空白，用數學精算破霧與防破霧"
    )

    # Band 1: Full-width Real Map Crop (Zunyi - Maotai - Loushanguan)
    mx0, my0, mw, mh = 28, 166, 1544, 620
    sx0, sy0, sx1, sy1 = 5200, 2500, 6920, 3810
    crop = crop_map_svg_box(sx0, sy0, sx1, sy1, mw, mh)
    img.paste(crop, (mx0, my0))
    draw.rectangle([mx0, my0, mx0 + mw, my0 + mh], outline=BRASS, width=4)

    def mpt(sx, sy):
        return (int(mx0 + (sx - sx0) / (sx1 - sx0) * mw), int(my0 + (sy - sy0) / (sy1 - sy0) * mh))

    # Case A: 1507 茅台 — 孤影紅問號 (1枚 = +3，極危!)
    ax, ay = mpt(5682.5, 2991.3)
    draw_counter(draw, ax, ay, 76, "red", "?", "孤影", intel=True)
    rr(draw, [ax - 220, ay - 142, ax + 220, ay - 52], 10, fill=RED, outline=(255, 232, 180), width=3)
    text_center(draw, ax, ay - 116, "危！單格僅 1 敵問號", F(28, True, False), (255, 250, 240), max_w=424)
    text_center(draw, ax, ay - 78, "基礎＋3 再掛情報＋2＝＋5", F(27, True, False), (255, 228, 158), max_w=424)

    # Case B: 1707 婁山關 — 3 枚合疊厚霧 + 藍保安團表三滲透
    bx, by = mpt(6398.5, 2991.3)
    draw_counter(draw, bx - 44, by - 16, 66, "red", "?")
    draw_counter(draw, bx - 16, by + 4, 66, "red", "?")
    draw_counter(draw, bx + 12, by + 24, 66, "red", "?")
    draw_counter(draw, bx + 78, by - 6, 72, "white", "保", "表三")
    rr(draw, [bx - 210, by - 150, bx + 260, by - 60], 10, fill=BLUE, outline=(220, 236, 255), width=3)
    text_center(draw, bx + 25, by - 124, "白保安團表三滲透 3 紅霧", F(28, True, False), (255, 252, 246), max_w=454)
    text_center(draw, bx + 25, by - 86, "敵霧＋1·同格＋1·表三＋1＝＋3", F(26, True, False), (210, 236, 255), max_w=454)

    # Case C: 1708 遵義 — 5 枚以上超厚鐵桶霧 (strictly inside map bounds!)
    cx, cy = mpt(6398.5, 3404.7)
    for idx, (dx, dy) in enumerate([(-64, -14), (-32, -5), (0, 4), (32, 13), (64, 22)]):
        draw_counter(draw, cx + dx, cy + dy, 58, "blue" if idx < 2 else "white", "?")
    cbox_y1 = min(my0 + mh - 14, cy + 138)
    cbox_y0 = cbox_y1 - 88
    rr(draw, [cx - 255, cbox_y0, cx + 255, cbox_y1], 10, fill=DARK, outline=BRASS_LIGHT, width=3)
    text_center(draw, cx, cbox_y0 + 26, "鐵桶厚霧（5 枚敵問號）", F(28, True, False), BRASS_LIGHT, max_w=494)
    text_center(draw, cx, cbox_y0 + 62, "敵霧修正 −1（7 枚起封頂 −3）", F(27, True, False), (244, 236, 220), max_w=494)

    # Band 2: Left Lookup Table + Right Modifiers & Proof (802..1434)
    b2_y0, b2_y1 = 802, 1438
    lx0, lx1 = 28, 846
    rr(draw, [lx0, b2_y0, lx1, b2_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, lx0, b2_y0, lx1, 54, "單格敵問號修正速查表（9＋翻牌）", DARK, BRASS_LIGHT, 33)

    rows = [
        ("敵問號數", "修正", "無他項修正翻牌率"),
        ("1 枚（孤影極危）", "＋3", "擲 6＋即穿（72.2%）"),
        ("2 枚（雙影標準）", "＋2", "擲 7＋即穿（58.3%）"),
        ("3 枚（三影穩霧）", "＋1", "擲 8＋即穿（41.7%）"),
        ("4 枚（四影厚陣）", "0", "擲 9＋即穿（27.8%）"),
        ("5 枚（五影重霧）", "−1", "擲 10＋即穿（16.7%）"),
        ("6 ／ 7＋ 枚封頂", "−2／−3", "擲 11 或雙六必中"),
    ]
    ty = b2_y0 + 68
    for idx, (c1, c2, c3) in enumerate(rows):
        rh = 70 if idx == 0 else 76
        bg_r = (236, 224, 200) if idx == 0 else (CARD_ALT if idx % 2 == 0 else CARD)
        rr(draw, [lx0 + 16, ty, lx1 - 16, ty + rh - 6], 7, fill=bg_r)
        T(draw, (lx0 + 28, ty + 18), c1, F(28, idx == 0 or idx == 1, False), RED if idx == 1 else (DARK if idx == 0 else INK), max_x=lx0 + 324)
        c2_col = DARK if idx == 0 else (RED if "＋3" in c2 else (BLUE if "−" in c2 else INK))
        text_center(draw, lx0 + 394, ty + (rh - 6) // 2, c2, F(29, True, False), c2_col, max_w=126)
        T(draw, (lx0 + 468, ty + 18), c3, F(27, idx == 0, False), DARK if idx == 0 else MUTED, max_x=lx1 - 24)
        ty += rh

    # Right side of Band 2: Stacked Modifiers + Key Findings
    rx0, rx1 = 868, W - 28
    rr(draw, [rx0, b2_y0, rx1, b2_y0 + 382], 14, fill=BLUE_SOFT, outline=BLUE, width=3)
    draw_panel_header(draw, rx0, b2_y0, rx1, 52, "實戰疊加修正口訣（同格越多越易穿）", BLUE, (255, 252, 246), 31)
    mods = [
        "• 同格每多 1 己方算子 → ＋1",
        "• 敵已掛「情報」標記 → ＋2",
        "• 同格有己方偵察兵 → ＋1",
        "• 國軍機場三格空援 → ＋1",
        "• 山霧格或高山空偵 → −1",
        "• 表三黑游擊／白保安團 → ＋1 無視山霧",
    ]
    my = b2_y0 + 68
    for line in mods:
        T(draw, (rx0 + 24, my), line, F(28, "表三" in line, False), BLUE if "表三" in line else INK, max_x=rx1 - 22)
        my += 50

    rr(draw, [rx0, b2_y0 + 400, rx1, b2_y1], 14, fill=RED_SOFT, outline=RED, width=3)
    draw_panel_header(draw, rx0, b2_y0 + 400, rx1, 50, "兩千四百局兩大清場與歸隊實證", RED, (255, 250, 244), 31)
    draw_wrapped(
        draw, rx0 + 24, b2_y0 + 464, rx1 - rx0 - 48,
        "• 白保安團表三滲透創 793 次紅軍清場（反手僅 122 次），紅方必保最後一支暗牌！\n"
        "• 空白歸隊優先給主力與統帥備用（＋0.62），別浪費給不缺霧的輕騎（−0.45）！",
        F(28, False, False), INK, line_gap=10, max_y=b2_y1 - 12
    )

    # Band 3: 9,667 Recon Truth Stacked Bar (1458..1796)
    b3_y0, b3_y1 = 1458, 1796
    rr(draw, [28, b3_y0, W - 28, b3_y1], 14, fill=GOLD_SOFT, outline=BRASS, width=3)
    draw_panel_header(draw, 28, b3_y0, W - 28, 54, "兩千四百局掃雷真相：全部 9,667 次偵查結果分佈", DARK, BRASS_LIGHT, 34)

    sbx, sby, sbw, sbh = 52, b3_y0 + 76, W - 104, 84
    w_blank = int(sbw * (5143 / 9667))
    w_real = int(sbw * (2680 / 9667))
    w_miss = sbw - w_blank - w_real
    rr(draw, [sbx, sby, sbx + w_blank - 4, sby + sbh], 10, fill=AMBER)
    text_center(draw, sbx + w_blank // 2, sby + sbh // 2, "翻中空白 5,143 次（53.2%）", F(30, True, False), (255, 252, 246), max_w=w_blank - 16)
    rr(draw, [sbx + w_blank + 2, sby, sbx + w_blank + w_real - 4, sby + sbh], 10, fill=RED)
    text_center(draw, sbx + w_blank + w_real // 2, sby + sbh // 2, "揪出真身 2,680", F(29, True, False), (255, 252, 246), max_w=w_real - 14)
    rr(draw, [sbx + w_blank + w_real + 2, sby, sbx + sbw, sby + sbh], 10, fill=(130, 120, 108))
    text_center(draw, sbx + w_blank + w_real + w_miss // 2, sby + sbh // 2, "撲空 1,844", F(28, True, False), (255, 252, 246), max_w=w_miss - 12)

    draw_wrapped(
        draw, 54, sby + sbh + 24, W - 108,
        "在全部 7,823 次成功翻牌中，高達 65.8% 翻中空白疑兵且會立刻觸發雙方爭權！\n"
        "新手切忌低修正硬賭撲空送權：先派偵察兵掛情報（＋2）或派保安團／黑游擊（表三＋1 無視山霧）再出手！",
        F(29, True, False), DARK, line_gap=10, max_y=b3_y1 - 14
    )
    save_png(img, "g03_fog_and_recon_math.png")


# ==============================================================================
# 圖例四：換邊心智預判與「反讀心」心理博弈實戰圖解
# ==============================================================================
def build_g04():
    W, H = 1600, 1800
    img, draw = new_canvas(
        W, H,
        "圖例四：換邊心智預判與「反讀心」心理博弈",
        "一千二百局雙向讀心（22,665 次公開預判）：必學四步、八項權重與翻盤實例"
    )

    # Band 1: 2x2 Four-Step Mind-Reading Loop (166..494)
    steps = [
        ("第一步 · 換位讀心", "站在對手視角看公開盤面：他離哪個目標格剩一步？哪位主將正暴露在外？", BLUE),
        ("第二步 · 圈定高嫌", "鎖定最符合對手目標走廊的問號格集中掃雷（紅藍雙腦一致正向驗證）！", GREEN),
        ("第三步 · 預先反制", "預判對手下拍將衝線達標，立刻搶權攔截（紅＋0.55／藍＋0.34），絕不乾等！", RED),
        ("第四步 · 反讀心變拍", "連用同套路會被看穿——劇本一紅軍主動變拍將藍方猜中率由 10.5% 壓至 0.8%！", AMBER),
    ]
    cw, ch = 760, 156
    for idx, (st_t, st_b, col) in enumerate(steps):
        col_i = idx % 2
        row_i = idx // 2
        sx = 28 + col_i * (cw + 24)
        sy = 166 + row_i * (ch + 16)
        rr(draw, [sx, sy, sx + cw, sy + ch], 14, fill=CARD, outline=col, width=3)
        rr(draw, [sx, sy, sx + cw, sy + 48], 14, fill=col)
        text_center(draw, sx + cw // 2, sy + 24, st_t, F(31, True, True), (255, 250, 242), max_w=cw - 24)
        draw_wrapped(draw, sx + 22, sy + 62, cw - 44, st_b, F(28, False, False), INK, line_gap=8, max_y=sy + ch - 10)

    # Band 2: Full-width 8 ToM Sensors Diverging Dual-Bar Chart (514..1312)
    p2_y0, p2_y1 = 514, 1312
    rr(draw, [28, p2_y0, W - 28, p2_y1], 14, fill=CARD, outline=BORDER, width=3)
    draw_panel_header(draw, 28, p2_y0, W - 28, 52, "八項心智預判感測器權重對決（新紅讀藍 對照 新藍讀紅）", DARK, BRASS_LIGHT, 34)

    ly = p2_y0 + 64
    rr(draw, [52, ly + 4, 86, ly + 28], 5, fill=RED)
    T(draw, (98, ly), "新紅腦（讀穿藍軍）", F(27, True, False), RED, max_x=420)
    rr(draw, [404, ly + 4, 438, ly + 28], 5, fill=BLUE)
    T(draw, (450, ly), "新藍腦（讀穿紅軍）", F(27, True, False), BLUE, max_x=780)
    text_right(draw, W - 52, ly, "← 實測淘汰禁忌　｜　驗證有效 →", F(27, True, False), MUTED, min_x=880)

    tom_rows = [
        ("預判敵將衝目標或機場搶先反制", +0.5536, +0.3415, "全場最強雙邊共識！"),
        ("鎖定最像真身之高嫌問號掃雷", +0.1940, +0.3037, "換位圈定真身確實有效"),
        ("預判敵將圍殲斬首時護駕隱匿", +0.1540, -0.2557, "勝負分水嶺：藍腦護駕盲點"),
        ("壓制或攔截對手預判最熱點格", +0.0247, +0.1426, "藍方堵截要道特別實用"),
        ("預判敵下拍達標時搶權（奪權頭）", +0.5170, -0.3329, "紅搶權截胡，藍錯失良機"),
        ("預判敵將大舉掃雷時疊霧補霧", -0.1793, +0.0764, "藍偶補霧，紅寧加速搶點"),
        ("二階誘敵：純空白踏敵熱點釣魚", -0.5244, -0.0284, "假聰明陷阱：浪費主動權"),
        ("反預判過度繞道避開敵熱點", -0.6072, +0.0945, "假聰明陷阱：自誤戰機"),
    ]
    zx = 1090
    sc = 450.0
    draw.line([(zx, p2_y0 + 104), (zx, p2_y1 - 18)], fill=(155, 140, 122), width=3)

    ry = p2_y0 + 108
    for idx, (name, rv, bv, desc) in enumerate(tom_rows):
        if idx % 2 == 0:
            rr(draw, [44, ry, W - 44, ry + 80], 7, fill=CARD_ALT)
        T(draw, (56, ry + 8), name, F(28, True, False), INK, max_x=668)
        T(draw, (56, ry + 44), desc, F(26, False, False), MUTED, max_x=668)

        # Red bar (top)
        if rv >= 0:
            w = max(10, int(min(0.65, rv) * sc))
            rr(draw, [zx + 4, ry + 10, zx + 4 + w, ry + 36], 5, fill=RED)
            T(draw, (zx + w + 14, ry + 9), f"＋{rv:.2f}", F(26, True, False), RED, max_x=W - 50)
        else:
            w = max(10, int(min(0.65, abs(rv)) * sc))
            rr(draw, [zx - 4 - w, ry + 10, zx - 4, ry + 36], 5, fill=(196, 80, 74))
            text_right(draw, zx - w - 14, ry + 9, f"−{abs(rv):.2f}", F(26, True, False), RED, min_x=672)

        # Blue bar (bottom)
        if bv >= 0:
            w = max(10, int(min(0.65, bv) * sc))
            rr(draw, [zx + 4, ry + 44, zx + 4 + w, ry + 70], 5, fill=BLUE)
            T(draw, (zx + w + 14, ry + 43), f"＋{bv:.2f}", F(26, True, False), BLUE, max_x=W - 50)
        else:
            w = max(10, int(min(0.65, abs(bv)) * sc))
            rr(draw, [zx - 4 - w, ry + 44, zx - 4, ry + 70], 5, fill=(92, 126, 174))
            text_right(draw, zx - w - 14, ry + 43, f"−{abs(bv):.2f}", F(26, True, False), BLUE, min_x=672)
        ry += 85

    # Band 3: 2x2 Real Campaign Proof Cards (1332..1776)
    cases = [
        ("案例一 · 劇本三《川南星火》大逆轉", RED_SOFT, RED,
         "紅軍首位預判高達 60.6%（隨機的 4.8 倍！），硬將勝率由無預判的 19% 逆轉為 55%！"),
        ("案例二 · 劇本六《貴陽保衛戰》54.7%", BLUE_SOFT, BLUE,
         "紅軍看穿貴陽行營佈局，斬首蔣中正由 7 次暴增至 18 次，打出零截斷 56% 對 44% 經典戰！"),
        ("案例三 · 藍軍前三命中高達 54.1%", GREEN_SOFT, GREEN,
         "劇本二首位 44.9%、七至十一關連五關鎖定動向，但光猜準卻忘搶權護駕仍痛失好局！"),
        ("案例四 · 劇本一二「反讀心」變奏", GOLD_SOFT, AMBER,
         "紅軍主動變換進軍節奏，將劇本一猜中率由 10.5% 壓至 0.8%，劇本二亦壓回 9.8%！"),
    ]
    cw2, ch2 = 760, 212
    for idx, (ct, cbg, cbd, cbody) in enumerate(cases):
        col_i = idx % 2
        row_i = idx // 2
        cx = 28 + col_i * (cw2 + 24)
        cy = 1332 + row_i * (ch2 + 18)
        rr(draw, [cx, cy, cx + cw2, cy + ch2], 14, fill=cbg, outline=cbd, width=3)
        T(draw, (cx + 22, cy + 20), ct, F(31, True, False), cbd, max_x=cx + cw2 - 20)
        draw_wrapped(draw, cx + 22, cy + 72, cw2 - 44, cbody, F(30, False, False), INK, line_gap=11, max_y=cy + ch2 - 14)

    save_png(img, "g04_mindreading_warfare.png")


# ==============================================================================
# 圖例五：毛蔣雙統帥斬首對決護駕與一骰兩用名將陣亡風險圖
# ==============================================================================
def build_g05():
    W, H = 1600, 1840
    img, draw = new_canvas(
        W, H,
        "圖例五：雙統帥斬首護駕與「一骰兩用」名將榜",
        "最高統帥縱隊全滅即刻分勝負（無分死逃）；一般指揮將領戰死額外 ＋2 戰損分"
    )

    # Band 1: Mao vs Chiang dramatic reversal cards with portraits (166..670)
    b1_y0, b1_y1 = 166, 670
    rr(draw, [28, b1_y0, W - 28, b1_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, 28, b1_y0, W - 28, 54, "雙統帥生死翻轉：從「斬毛 55 對 斬蔣 37」逆轉成「24 對 72」", DARK, BRASS_LIGHT, 34)

    mao_p = load_portrait("毛澤東.webp", 136)
    chiang_p = load_portrait("蔣中正.webp", 136)

    # Mao Card
    mx0, my0, mx1, my1 = 48, b1_y0 + 70, 788, b1_y1 - 18
    rr(draw, [mx0, my0, mx1, my1], 12, fill=RED_SOFT, outline=RED, width=3)
    img.paste(mao_p, (mx0 + 20, my0 + 20), mao_p)
    draw.rectangle([mx0 + 20, my0 + 20, mx0 + 156, my0 + 156], outline=RED, width=3)
    T(draw, (mx0 + 176, my0 + 20), "毛澤東（軍委 7 塊）", F(33, True, True), RED, max_x=mx1 - 16)
    T(draw, (mx0 + 176, my0 + 64), "一代無預判：覆滅 55 次", F(28, False, False), MUTED, max_x=mx1 - 16)
    T(draw, (mx0 + 176, my0 + 100), "二代讀心：僅 24 次（降 56%）", F(29, True, False), GREEN, max_x=mx1 - 16)
    T(draw, (mx0 + 176, my0 + 136), "護駕權重 −0.49 → ＋0.46", F(27, True, False), DARK, max_x=mx1 - 16)
    draw_wrapped(
        draw, mx0 + 22, my0 + 188, mx1 - mx0 - 44,
        "紅方保帥鐵律：\n"
        "• 絕不單隊闖藍機場三格空襲圈，讓林彪彭德懷開路。\n"
        "• 軍委暴露且敵逼近時，立刻搶權發動全軍蓋霧護駕！",
        F(29, False, False), INK, line_gap=12, max_y=my1 - 12
    )

    # Chiang Card
    cx0, cy0, cx1, cy1 = 812, b1_y0 + 70, W - 48, b1_y1 - 18
    rr(draw, [cx0, cy0, cx1, cy1], 12, fill=BLUE_SOFT, outline=BLUE, width=3)
    img.paste(chiang_p, (cx0 + 20, cy0 + 20), chiang_p)
    draw.rectangle([cx0 + 20, cy0 + 20, cx0 + 156, cy0 + 156], outline=BLUE, width=3)
    T(draw, (cx0 + 176, cy0 + 20), "蔣中正（行營 6 塊）", F(33, True, True), BLUE, max_x=cx1 - 16)
    T(draw, (cx0 + 176, cy0 + 64), "一代無預判：覆滅 37 次", F(28, False, False), MUTED, max_x=cx1 - 16)
    T(draw, (cx0 + 176, cy0 + 100), "二代讀心：暴增 72 次（＋95%）", F(29, True, False), RED, max_x=cx1 - 16)
    T(draw, (cx0 + 176, cy0 + 136), "藍護駕僅 −0.03（嚴重警鐘）", F(27, True, False), RED, max_x=cx1 - 16)
    draw_wrapped(
        draw, cx0 + 22, cy0 + 188, cx1 - cx0 - 44,
        "藍方護駕鐵律：\n"
        "• 行營僅 6 塊，絕不孤懸城頭硬扛紅軍兩主力合圍。\n"
        "• 見紅軍逼近立刻搶權開「全軍督整」蓋霧移防！",
        F(29, False, False), INK, line_gap=12, max_y=cy1 - 12
    )

    # Band 2: One-Die-Two-Uses visual demonstration (688..1068)
    b2_y0, b2_y1 = 688, 1068
    rr(draw, [28, b2_y0, W - 28, b2_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, 28, b2_y0, W - 28, 54, "「一骰兩用」戰死判定：拔掉最後 1 塊時直接比對該對紅藍骰", DARK, BRASS_LIGHT, 34)

    # Left: Attacker wins die -> KIA +2
    e1x0, e1y0, e1x1, e1y1 = 48, b2_y0 + 70, 788, b2_y1 - 18
    rr(draw, [e1x0, e1y0, e1x1, e1y1], 12, fill=RED_SOFT, outline=RED, width=2)
    T(draw, (e1x0 + 22, e1y0 + 16), "情況甲：攻擊方色骰 ＞ 防守方色骰", F(30, True, False), RED, max_x=e1x1 - 20)
    draw_die(draw, e1x0 + 82, e1y0 + 108, 74, 5, "red")
    text_center(draw, e1x0 + 156, e1y0 + 108, "＞", F(40, True, False), DARK)
    draw_die(draw, e1x0 + 230, e1y0 + 108, 74, 2, "blue")
    rr(draw, [e1x0 + 292, e1y0 + 66, e1x1 - 22, e1y0 + 150], 10, fill=RED)
    text_center(draw, (e1x0 + 292 + e1x1 - 22) // 2, e1y0 + 91, "指揮將領陣亡！", F(30, True, False), (255, 252, 246), max_w=410)
    text_center(draw, (e1x0 + 292 + e1x1 - 22) // 2, e1y0 + 127, "額外 ＋2 戰損積分", F(28, True, False), (255, 232, 168), max_w=410)
    draw_wrapped(
        draw, e1x0 + 22, e1y0 + 170, e1x1 - e1x0 - 44,
        "打掉敵最後 1 塊時紅 5 ＞ 藍 2：除木塊 ＋1 分外，指揮將領當場戰死再賺 ＋2 分！",
        F(28, False, False), INK, line_gap=8, max_y=e1y1 - 12
    )

    # Right: Tie or defender wins -> Escapes
    e2x0, e2y0, e2x1, e2y1 = 812, b2_y0 + 70, W - 48, b2_y1 - 18
    rr(draw, [e2x0, e2y0, e2x1, e2y1], 12, fill=BLUE_SOFT, outline=BLUE, width=2)
    T(draw, (e2x0 + 22, e2y0 + 16), "情況乙：平手 或 防守方色骰較大", F(30, True, False), BLUE, max_x=e2x1 - 20)
    draw_die(draw, e2x0 + 82, e2y0 + 108, 74, 4, "red")
    text_center(draw, e2x0 + 156, e2y0 + 108, "＝", F(40, True, False), DARK)
    draw_die(draw, e2x0 + 230, e2y0 + 108, 74, 4, "blue")
    rr(draw, [e2x0 + 292, e2y0 + 66, e2x1 - 22, e2y0 + 150], 10, fill=BLUE)
    text_center(draw, (e2x0 + 292 + e2x1 - 22) // 2, e2y0 + 91, "將領突圍逃離", F(30, True, False), (255, 252, 246), max_w=410)
    text_center(draw, (e2x0 + 292 + e2x1 - 22) // 2, e2y0 + 127, "僅計木塊，無斬將分", F(28, True, False), (210, 232, 255), max_w=410)
    draw_wrapped(
        draw, e2x0 + 22, e2y0 + 170, e2x1 - e2x0 - 44,
        "平手即算脫險。注意：毛澤東與蔣中正縱隊全滅時，無論死逃敵方皆直接宣告獲勝！",
        F(28, False, False), INK, line_gap=8, max_y=e2y1 - 12
    )

    # Band 3: 2-column Top-10 Leader KIA Risk Ranking (1086..1820)
    b3_y0, b3_y1 = 1086, 1820
    rr(draw, [28, b3_y0, W - 28, b3_y1], 14, fill=CARD, outline=BORDER, width=3)
    draw_panel_header(draw, 28, b3_y0, W - 28, 54, "兩千四百局名將陣亡高危前十榜（累計 641 位戰死）", DARK, BRASS_LIGHT, 34)

    kia_top = [
        ("潘佐", "藍·川軍", 83, BLUE, "劇本二守皎平渡首當其衝"),
        ("王家烈", "藍·黔軍", 80, BLUE, "戰術 −1 常孤守遵義婁山關"),
        ("彭德懷", "紅·三軍團", 75, RED, "紅軍最常衝鋒打硬仗主將"),
        ("林彪", "紅·一軍團", 51, RED, "核心主力遭藍軍鎖定補刀"),
        ("蔣中正", "藍·統帥", 43, BLUE, "另 66 逃，合計覆滅 109 次"),
        ("羅炳輝", "紅·九軍團", 39, RED, "單隊唱空城計，孤露即險"),
        ("徐策", "紅·游擊", 36, BLACK_G, "4 塊薄皮游擊忌扛重兵"),
        ("孫渡", "藍·滇軍", 36, BLUE, "追擊金沙江常單兵前出"),
        ("郭勛祺", "藍·川軍", 34, BLUE, "土城青槓坡與川南肉搏高危"),
        ("毛澤東", "紅·統帥", 32, RED, "另 47 逃，二代成功砍半"),
    ]
    col_w = 740
    for idx, (name, role, cnt, col, tip) in enumerate(kia_top):
        col_i = idx // 5
        row_i = idx % 5
        x0 = 48 + col_i * (col_w + 24)
        y0 = b3_y0 + 70 + row_i * 108
        rr(draw, [x0, y0, x0 + col_w, y0 + 98], 10, fill=CARD_ALT, outline=BORDER, width=2)
        pim = load_portrait(f"{name}.webp", 78)
        img.paste(pim, (x0 + 12, y0 + 10), pim)
        draw.rectangle([x0 + 12, y0 + 10, x0 + 90, y0 + 88], outline=col, width=3)

        T(draw, (x0 + 106, y0 + 10), f"{name}（{role}）", F(29, True, False), col, max_x=x0 + 440)
        # Compact bar + count on right of top line
        bx = x0 + 446
        bmax = 176
        bw = max(18, int(bmax * (cnt / 86.0)))
        rr(draw, [bx, y0 + 14, bx + bmax, y0 + 40], 6, fill=(234, 224, 206))
        rr(draw, [bx, y0 + 14, bx + bw, y0 + 40], 6, fill=col)
        text_right(draw, x0 + col_w - 16, y0 + 11, f"{cnt} 次", F(28, True, False), INK, min_x=bx + bmax + 8)

        T(draw, (x0 + 106, y0 + 54), tip, F(26, False, False), MUTED, max_x=x0 + col_w - 16)

    rr(draw, [48, b3_y1 - 102, W - 48, b3_y1 - 14], 12, fill=GOLD_SOFT, outline=BRASS, width=2)
    draw_wrapped(
        draw, 68, b3_y1 - 92, W - 136,
        "保將實戰鐵律：藍腦「殘兵名將補刀」權重高達 ＋0.82！手上有帶將領縱隊剩 1～2 塊殘血時，絕不硬拼，立刻蓋霧或後撤合併！",
        F(28, True, False), DARK, line_gap=7, max_y=b3_y1 - 18
    )
    save_png(img, "g05_commander_decapitation.png")


# ==============================================================================
# 圖例六：非輪流【主動權】免骰連打與奪權／爭權黃金決策樹
# ==============================================================================
def build_g06():
    W, H = 1600, 1800
    img, draw = new_canvas(
        W, H,
        "圖例六：非輪流主動權節奏與奪權／爭權決策樹",
        "兩千四百局 11,448 次奪權、30,823 次爭權實證：免骰連打與搶權精算"
    )

    # Band 1: Golden 3-beat Keep-Initiative Combo (166..514)
    b1_y0, b1_y1 = 166, 514
    rr(draw, [28, b1_y0, W - 28, b1_y1], 14, fill=CARD, outline=GREEN, width=3)
    draw_panel_header(draw, 28, b1_y0, W - 28, 54, "白箱紅腦王牌節奏：善用保留主動權（＋0.64）打出免骰三連擊", GREEN, (255, 252, 246), 34)

    combo = [
        ("第一拍 · 保權免骰", "隱匿佈霧 ／ 主動翻牌", "暴露主力蓋回厚霧，或收回遠處閒置空白入儲備，主動權穩握手中！", GREEN_SOFT, GREEN),
        ("第二拍 · 保權免骰", "將領特技 ／ 空地伏哨", "開曾希聖薛岳掛情報、全軍蓋霧，或派偵察兵封堵敵必經渡口！", GREEN_SOFT, GREEN),
        ("第三拍 · 高勝收官", "高把握掃雷 ／ 圍殲行軍", "掃雷 11＋揪真身續保權！最後優勢圍殲或行軍，把壓力甩給對手！", GOLD_SOFT, AMBER),
    ]
    cx = 48
    cw = 478
    for i, (t1, t2, t3, cbg, ccol) in enumerate(combo):
        rr(draw, [cx, b1_y0 + 70, cx + cw, b1_y1 - 18], 12, fill=cbg, outline=ccol, width=3)
        rr(draw, [cx + 16, b1_y0 + 84, cx + cw - 16, b1_y0 + 124], 8, fill=ccol)
        text_center(draw, cx + cw // 2, b1_y0 + 104, t1, F(28, True, False), (255, 252, 246), max_w=cw - 44)
        T(draw, (cx + 20, b1_y0 + 140), t2, F(31, True, True), DARK, max_x=cx + cw - 18)
        draw_wrapped(draw, cx + 20, b1_y0 + 188, cw - 40, t3, F(29, False, False), INK, line_gap=10, max_y=b1_y1 - 24)
        if i < 2:
            draw.polygon([(cx + cw + 7, b1_y0 + 196), (cx + cw + 28, b1_y0 + 210), (cx + cw + 7, b1_y0 + 224)], fill=GREEN)
        cx += cw + 35

    # Band 2: 5 Must-Seize Initiative Signals (532..1180)
    b2_y0, b2_y1 = 532, 1180
    rr(draw, [28, b2_y0, W - 28, b2_y1], 14, fill=CARD, outline=RED, width=3)
    draw_panel_header(draw, 28, b2_y0, W - 28, 54, "觸發【奪權】（兩骰＋失敗＋迴避 ≥ 9）：必搶五大訊號", RED, (255, 250, 244), 34)

    si_rules = [
        ("1. 失敗計數已達 2 以上", "紅＋0.56 ／ 藍＋0.69", "累計加值讓兩骰成功率衝破七成，不搶白不搶！"),
        ("2. 預判對手下拍即將達標或拆機場", "紅＋0.52 ／ 藍＋0.51", "對手腳踩目標格旁，此刻不搶下一拍直接宣告敗局！"),
        ("3. 己方同色瀕臨全色清場或破霧敗北", "紅＋0.50", "只剩最後一支同色暗牌時立刻搶權蓋霧防被掃光！"),
        ("4. 敵方主力或統帥暴露可立即反殺", "紅＋0.31 ／ 藍＋0.49", "對手剛亮牌攻城或整編，搶到主動權立刻圍殲空襲！"),
        ("5. 己方毛澤東或蔣中正暴露遇險", "紅＋0.33 ／ 藍＋0.34", "寧可砸掉迴避標記也要搶回主動權護駕蓋霧！"),
    ]
    sy = b2_y0 + 70
    for title, wt_s, body in si_rules:
        rr(draw, [48, sy, W - 48, sy + 102], 10, fill=RED_SOFT, outline=(218, 152, 146), width=2)
        T(draw, (68, sy + 12), title, F(30, True, False), DARK, max_x=1140)
        pill_w = 340 if "／" in wt_s else 170
        rr(draw, [W - 64 - pill_w, sy + 10, W - 64, sy + 50], 8, fill=RED)
        text_center(draw, W - 64 - pill_w // 2, sy + 30, wt_s, F(26, True, False), (255, 250, 242), max_w=pill_w - 14)
        T(draw, (68, sy + 58), body, F(28, False, False), INK, max_x=W - 68)
        sy += 112

    # Band 3: Left Pass/Evasive + Right VforI + Bottom 4-Ending Strip (1198..1776)
    b3_y0, b3_mid = 1198, 1590
    # Left Card
    rr(draw, [28, b3_y0, 788, b3_mid], 14, fill=BLUE_SOFT, outline=BLUE, width=3)
    draw_panel_header(draw, 28, b3_y0, 788, 52, "改領【迴避機動】三大黃金時機", BLUE, (255, 252, 246), 32)
    draw_wrapped(
        draw, 50, b3_y0 + 70, 716,
        "• 失敗計數為 0 且無即刻斬首或達標危機（硬擲兩骰 ≥ 9 僅 27.8% 勝算）。\n"
        "• 積分劇本領先求穩（藍二代 ＋0.21），存牌留到關鍵一拍保命！\n"
        "• 秘技「山霧翻倍」（紅＋0.17／藍＋0.30）：交給山霧格縱隊，日後搶權由 ＋1 翻倍為 ＋2！",
        F(29, False, False), INK, line_gap=11, max_y=b3_mid - 12
    )

    # Right Card
    rr(draw, [812, b3_y0, W - 28, b3_mid], 14, fill=GOLD_SOFT, outline=BRASS, width=3)
    draw_panel_header(draw, 812, b3_y0, W - 28, 52, "【爭權】精算口訣（30,823 次）", DARK, BRASS_LIGHT, 32)
    draw_wrapped(
        draw, 834, b3_y0 + 70, 716,
        "• 雙方各擲一骰比大小，平手由原主動方保權。\n"
        "• 多源於掃中空白、9～10 翻牌、野戰與分合整編。\n"
        "• 白箱傾向「不耗迴避純擲對決」（紅＋0.13／藍＋0.19），把迴避留給奪權衝線或山霧 ＋2！",
        F(29, False, False), INK, line_gap=11, max_y=b3_mid - 12
    )

    # Bottom 4-ending quick strip (generous 170px!)
    f_y0, f_y1 = 1608, 1776
    rr(draw, [28, f_y0, W - 28, f_y1], 14, fill=DARK, outline=BRASS, width=3)
    T(draw, (52, f_y0 + 20), "四種收尾一秒記：", F(30, True, True), BRASS_LIGHT, max_x=340)
    T(draw, (316, f_y0 + 22), "保權（佈霧／翻牌／特技／空地伏哨／掃雷 11＋揪真身）", F(28, False, False), (248, 240, 224), max_x=W - 44)
    T(draw, (52, f_y0 + 74), "交權（行軍移動）", F(28, True, False), (255, 212, 146), max_x=310)
    T(draw, (316, f_y0 + 74), "奪權（掃雷 ≤8／貼敵偵察兵／空襲／工程）", F(28, False, False), (248, 240, 224), max_x=W - 44)
    T(draw, (316, f_y0 + 122), "爭權（翻中空白／9～10 翻牌／圍殲野戰／拆分合併）", F(28, False, False), (248, 240, 224), max_x=W - 44)

    save_png(img, "g06_initiative_tempo_matrix.png")


# ==============================================================================
# 圖例七：三區山地野戰微操作與「零分機場」破局心法
# ==============================================================================
def build_g07():
    W, H = 1600, 1840
    img, draw = new_canvas(
        W, H,
        "圖例七：山地野戰微操（4,376 場）與零分機場",
        "每三塊編一梯隊：紅軍貼近穿插、藍軍拉遠 ＋1、五大機場 531 次攻克真相"
    )

    # Section 1: 3-Zone Mountain Battle (166..974)
    s1_y0, s1_y1 = 166, 974
    rr(draw, [28, s1_y0, W - 28, s1_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, 28, s1_y0, W - 28, 54, "三區山地野戰板：四千三百七十六場硬仗紅藍操盤法", DARK, BRASS_LIGHT, 34)

    zones = [
        ("遠區（遠距火網）", BLUE_SOFT, BLUE, "藍中央軍王牌區！遠距與極遠常態 ＋1，藍腦拉遠權重高達 ＋0.54。"),
        ("近區（山腰拉鋸）", GOLD_SOFT, AMBER, "雙方主力中距互射；慢速先動、快速後動搶位，名將可發動穿插。"),
        ("貼近區（白刃肉搏）", RED_SOFT, RED, "紅軍正規決殺區！擲三骰取高二，近戰穿插無視碉堡與山地掩護！"),
    ]
    zx = 48
    zw = 484
    for zt, zbg, zcol, zdesc in zones:
        rr(draw, [zx, s1_y0 + 70, zx + zw, s1_y0 + 306], 12, fill=zbg, outline=zcol, width=3)
        rr(draw, [zx, s1_y0 + 70, zx + zw, s1_y0 + 122], 12, fill=zcol)
        text_center(draw, zx + zw // 2, s1_y0 + 96, zt, F(31, True, True), (255, 252, 246), max_w=zw - 24)
        draw_wrapped(draw, zx + 20, s1_y0 + 138, zw - 40, zdesc, F(28, True, False), INK, line_gap=10, max_y=s1_y0 + 298)
        zx += zw + 26

    # Red vs Blue micro cards
    rr(draw, [48, s1_y0 + 324, 788, s1_y1 - 18], 12, fill=RED_SOFT, outline=RED, width=3)
    draw.ellipse([70, s1_y0 + 344, 96, s1_y0 + 370], fill=RED)
    T(draw, (108, s1_y0 + 340), "紅軍野戰微操鐵律", F(33, True, True), RED, max_x=760)
    draw_wrapped(
        draw, 70, s1_y0 + 394, 696,
        "• 優勢壓近不輕退（續戰 ＋0.52），善用手榴彈穿插（＋0.24）撕開藍軍碉堡！\n"
        "• 劣勢開山地掩護減傷（＋0.31），董振堂在場免費幫同格擋下 2 塊戰損！\n"
        "• 殘血名將或黑游擊忌硬扛重兵，果斷耗迴避安全脫離（＋0.18）。",
        F(30, False, False), INK, line_gap=14, max_y=s1_y1 - 24
    )

    rr(draw, [812, s1_y0 + 324, W - 48, s1_y1 - 18], 12, fill=BLUE_SOFT, outline=BLUE, width=3)
    draw.ellipse([834, s1_y0 + 344, 860, s1_y0 + 370], fill=BLUE)
    T(draw, (872, s1_y0 + 340), "藍軍野戰微操鐵律", F(33, True, True), BLUE, max_x=W - 60)
    draw_wrapped(
        draw, 834, s1_y0 + 394, 696,
        "• 核心鐵律：中央軍果斷向後拉遠一區（遠區 ＋0.54／拉遠 ＋0.28）吃遠距 ＋1！\n"
        "• 大忌諱：絕不原地呆站挨打（穩守 −0.30），以免貼臉又吃標定射界 ＋1！\n"
        "• 周渾元烏龜殼、何鍵湘西鐵壁首輪自動減敵火力 −2，是守城神技。",
        F(30, False, False), INK, line_gap=14, max_y=s1_y1 - 24
    )

    # Section 2: 5 Airbases & Zero-Score Paradox (992..1820)
    s2_y0, s2_y1 = 992, 1820
    rr(draw, [28, s2_y0, W - 28, s2_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, 28, s2_y0, W - 28, 54, "零戰損分機場：為何紅軍仍狂攻 742 次、攻克 531 次？", DARK, BRASS_LIGHT, 34)

    airbases = [
        ("1610 貴陽機場（大城 3 塊）", 234, RED, "第 06 攻城 ＋ 第 12 雙城命脈"),
        ("0515 昆明機場（大城 3 塊）", 124, (192, 66, 42), "第 11 直取春城威脅蔣中正"),
        ("1304 瀘州機場（小城 2 塊）", 120, AMBER, "第 03／09 最易攻克軟柿子"),
        ("1104 宜賓機場（小城 2 塊）", 41, BLUE, "川南雙機場癱瘓即宣告紅勝"),
        ("1602 重慶機場（大城 3 塊）", 12, MUTED, "長江北岸大後方較少強攻"),
    ]
    ay = s2_y0 + 70
    for idx, (name, cnt, col, note) in enumerate(airbases):
        if idx % 2 == 0:
            rr(draw, [44, ay, W - 44, ay + 78], 8, fill=CARD_ALT)
        T(draw, (58, ay + 6), name, F(29, True, False), INK, max_x=520)
        T(draw, (58, ay + 42), note, F(26, False, False), MUTED, max_x=520)
        bx = 536
        bmax = 796
        bw = max(24, int(bmax * (cnt / 245.0)))
        rr(draw, [bx, ay + 20, bx + bmax, ay + 56], 8, fill=(236, 228, 212))
        rr(draw, [bx, ay + 20, bx + bw, ay + 56], 8, fill=col)
        T(draw, (bx + bmax + 18, ay + 21), f"攻克 {cnt} 次", F(29, True, False), col, max_x=W - 50)
        ay += 84

    # Strategic takeaway box
    rr(draw, [48, s2_y0 + 502, W - 48, s2_y1 - 18], 12, fill=GOLD_SOFT, outline=BRASS, width=3)
    T(draw, (70, s2_y0 + 518), "白箱悟出的「零分機場」三大戰略真相", F(33, True, True), DARK, max_x=W - 70)
    draw_wrapped(
        draw, 70, s2_y0 + 568, W - 140,
        "1. 切斷三格空軍天眼：擊潰守軍並留駐 1 支明牌紅真身立刻停飛（撤離即復飛，記得派輕裝留守）。\n"
        "2. 選軟柿子先打：瀘州、宜賓僅 2 塊守軍無將領，4 塊正規或 3 塊黑游擊即可強拆拿下第 03／09 關！\n"
        "3. 藍軍護城口訣：守軍不能動且不退，敵主力逼近時務必調機動主力入城形成雙重防線！",
        F(29, False, False), INK, line_gap=13, max_y=s2_y1 - 22
    )
    save_png(img, "g07_mountain_battle_and_airbases.png")


# ==============================================================================
# 圖例八：新手循序通關路線圖——十二場戰役白箱數據總覽
# ==============================================================================
def build_g08():
    W, H = 1600, 1880
    img, draw = new_canvas(
        W, H,
        "圖例八：十二場戰役循序通關路線與破局口訣",
        "由小到大四大階段：破霧入門 → 血戰野戰 → 雙統帥迷霧 → 全圖終極決戰"
    )

    stages = [
        ("第一階 · 入門破冰（1～3 關：暗棋與破霧）", GREEN, GREEN_SOFT, [
            ("01 烏江一", "藍先", "抵達對破霧", "均22動", "42場野戰·反讀心0.8%",
             "口訣：紅九唱空城交替威脅鎮雄與梵淨山；藍靠保安團表三緊咬掃雷"),
            ("02 金沙一", "紅先", "抵達對積分", "均27動", "173場野戰·藍讀穿44.9%",
             "口訣：陳賡特技自動奪皎平渡船北渡；藍抓紅軍動向半路截殺搶分"),
            ("03 赤水一", "藍先", "雙破霧／機場", "均30動", "119場野戰·紅讀穿60.6%",
             "口訣：三黑對三白純暗戰；紅讀穿藍軍動向或突襲瀘宜 2 塊小機場"),
        ]),
        ("第二階 · 硬仗攻防（4～5 關：純血戰與重兵搶點）", AMBER, GOLD_SOFT, [
            ("04 遵義一", "紅先", "純戰鬥 7 分", "均88動", "469場野戰·87名將陣亡",
             "口訣：純粹硬仗無花哨要點！專抓殘血名將拚一骰兩用斬將 ＋2 分"),
            ("05 遵義二", "藍先", "重兵集結", "均33動", "406場野戰·79名將陣亡",
             "口訣：藍先手成超級絞肉機！雙邊重兵硬搶打鼓新場並善用三人團"),
        ]),
        ("第三階 · 統帥迷霧（6～10 關：毛蔣斬首與大轉進）", BLUE, BLUE_SOFT, [
            ("06 烏江二", "藍先", "雙統帥攻城", "均16動", "246場野戰·斬蔣25斬毛8",
             "口訣：雙統帥登場！紅直逼貴陽斬蔣，藍緊護行營切忌孤軍扛合圍"),
            ("07 赤水二", "紅先", "扎西整編", "均15動", "289場野戰·59名將陣亡",
             "口訣：先鋒輕裝開路護毛澤東，搶完扎西整編卸輜重全軍速度暴升"),
            ("08 金沙二", "紅先", "穿霧對破霧", "均24動", "218場野戰·藍前三78.2%",
             "口訣：烏蒙山霧護毛澤東奔巧家會理；藍重兵卡昭通鎮雄配保安團"),
            ("09 赤水三", "紅先", "癱機場／封江", "均40動", "652場野戰·83名將陣亡",
             "口訣：川南最烈血戰！紅奪船強拆瀘宜小機場，藍封江反壓興文赤水"),
            ("10 烏江三", "紅先", "會師湘西", "均50動", "592場野戰·83名將陣亡",
             "口訣：東征血戰！紅主力穿插破何鍵湘西鐵壁，藍反卡湄潭鎖退路"),
        ]),
        ("第四階 · 終極決戰（11～12 關：雙統帥五路合圍）", RED, RED_SOFT, [
            ("11 金沙三", "藍先", "雙統帥逼宮", "均60動", "599場野戰·斬蔣41斬毛15",
             "口訣：昆明與金沙江雙線大拉扯！雙統帥互斬高潮不斷，藍宜焚船護營"),
            ("12 遵義三", "紅先", "全圖終極戰", "均61動", "571場野戰·94名將陣亡",
             "口訣：五路終局全開花（雙城、破霧、積分、斬毛蔣），三百七十五格決戰"),
        ]),
    ]

    cy = 162
    for st_title, st_col, st_bg, rows in stages:
        row_h = 112
        box_h = 54 + len(rows) * row_h + 10
        rr(draw, [28, cy, W - 28, cy + box_h], 12, fill=CARD, outline=st_col, width=3)
        draw_panel_header(draw, 28, cy, W - 28, 48, st_title, st_col, (255, 252, 246), 31)

        ry = cy + 56
        for code, init_s, vtype, avgm, stat_tag, tip in rows:
            rr(draw, [44, ry, W - 44, ry + row_h - 8], 9, fill=st_bg, outline=BORDER, width=1)
            # Line 1: Code + Init + VType + AvgMoves + Stat pill
            T(draw, (60, ry + 11), code, F(30, True, False), DARK, max_x=232)

            ic = RED if "紅" in init_s else BLUE
            rr(draw, [238, ry + 9, 330, ry + 47], 7, fill=ic)
            text_center(draw, 284, ry + 28, init_s, F(26, True, False), (255, 252, 246), max_w=86)

            rr(draw, [344, ry + 9, 578, ry + 47], 7, fill=CARD, outline=BORDER, width=2)
            text_center(draw, 461, ry + 28, vtype, F(26, True, False), INK, max_w=224)

            T(draw, (596, ry + 13), avgm.replace("均", "均 "), F(28, True, False), MUTED, max_x=760)

            rr(draw, [988, ry + 8, W - 58, ry + 48], 7, fill=CARD, outline=st_col, width=2)
            text_center(draw, (988 + W - 58) // 2, ry + 28, stat_tag, F(27, True, False), st_col, max_w=542)

            # Line 2: Full-width clear tip
            T(draw, (60, ry + 58), tip, F(28, False, False), INK, max_x=W - 60)
            ry += row_h
        cy += box_h + 14

    if cy - 14 > H - 14:
        raise ValueError(f"G08 OVERFLOW Y: {cy - 14} > {H - 14}")
    save_png(img, "g08_twelve_scenarios_roadmap.png")


# ==============================================================================
# 圖例九：四千八百局跨四代演化、二階反反陽謀與「以真亂假」心理戰
# ==============================================================================
def build_g09():
    W, H = 1600, 1780
    img, draw = new_canvas(
        W, H,
        "圖例九：四千八百局四代演化與「以真亂假」",
        "九百六十局跨四代凍結總錦標賽 · 紅藍雙腦「以正合、以奇勝」兵法全景"
    )

    # Band 1: 2x2 Four-Generation Evolution Cards (164..376)
    gens = [
        ("一代 · 直覺白箱（56 維）", "全零白紙起步 · 表三破霧 ＋0.62", (105, 86, 68), CARD_ALT),
        ("二代 · 一階讀心（64 維）", "換邊預判敵手 · 護毛 ＋0.46 · 斬蔣 72 次", BLUE, BLUE_SOFT),
        ("三代 · 反反陽謀（70 維）", "錦標賽雙邊稱王 · 藍明牌鐵壁 ＋0.84", RED, RED_SOFT),
        ("四代 · 以真亂假（76 維）", "逆向空城心理戰 · 內戰 53:47 零和局", GREEN, GREEN_SOFT),
    ]
    gw, gh = 760, 100
    for idx, (gt, gdesc, col, soft) in enumerate(gens):
        ci, ri = idx % 2, idx // 2
        gx = 28 + ci * (gw + 24)
        gy = 164 + ri * (gh + 12)
        rr(draw, [gx, gy, gx + gw, gy + gh], 12, fill=soft, outline=col, width=3)
        rr(draw, [gx + 10, gy + 8, gx + gw - 10, gy + 50], 8, fill=col)
        text_center(draw, gx + gw // 2, gy + 29, gt, F(29, True, False), (255, 250, 242), max_w=gw - 30)
        text_center(draw, gx + gw // 2, gy + 75, gdesc, F(27, True, False), INK, max_w=gw - 30)

    # Band 2: Full-width 960-Game 4x4 Championship Matrix (392..940)
    b2_y0, b2_y1 = 392, 940
    rr(draw, [28, b2_y0, W - 28, b2_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, 28, b2_y0, W - 28, 52, "九百六十局跨四代凍結總錦標賽（紅勝率 ： 藍勝率，每格 60 局）", DARK, BRASS_LIGHT, 33)

    cols = ["藍 · 一代直覺", "藍 · 二代讀心", "藍 · 三代陽謀", "藍 · 四代心理"]
    rows = ["紅 · 一代直覺", "紅 · 二代讀心", "紅 · 三代陽謀", "紅 · 四代心理"]
    matrix = [
        [(68.3, 31.7, ""), (61.7, 38.3, ""), (40.0, 60.0, "藍反殺"), (43.3, 56.7, "零和局")],
        [(61.7, 36.7, ""), (60.0, 36.7, ""), (43.3, 53.3, "藍壓制"), (45.0, 55.0, "破二代")],
        [(80.0, 5.0, "紅碾壓"), (78.3, 11.7, "紅碾壓"), (56.7, 30.0, "三代強"), (66.7, 30.0, "陽謀勝")],
        [(56.7, 40.0, ""), (70.0, 30.0, "破二代"), (23.3, 76.7, "陽謀剋"), (53.3, 46.7, "最平衡")],
    ]

    tx0 = 48
    ty0 = b2_y0 + 64
    lbl_w = 248
    cell_w = 314
    hdr_h = 48
    cell_h = 84

    rr(draw, [tx0, ty0, tx0 + lbl_w - 6, ty0 + hdr_h], 8, fill=(72, 54, 38))
    text_center(draw, tx0 + (lbl_w - 6) // 2, ty0 + hdr_h // 2, "紅方 ＼ 藍方", F(27, True, False), (252, 238, 210), max_w=lbl_w - 14)
    for ci, cname in enumerate(cols):
        cx0 = tx0 + lbl_w + ci * cell_w
        rr(draw, [cx0, ty0, cx0 + cell_w - 6, ty0 + hdr_h], 8, fill=BLUE)
        text_center(draw, cx0 + (cell_w - 6) // 2, ty0 + hdr_h // 2, cname, F(28, True, False), (245, 250, 255), max_w=cell_w - 14)

    for ri, rname in enumerate(rows):
        ry0 = ty0 + hdr_h + 6 + ri * (cell_h + 5)
        rr(draw, [tx0, ry0, tx0 + lbl_w - 6, ry0 + cell_h], 8, fill=RED)
        text_center(draw, tx0 + (lbl_w - 6) // 2, ry0 + cell_h // 2, rname, F(28, True, False), (255, 245, 240), max_w=lbl_w - 14)
        for ci in range(4):
            rv, bv, tag = matrix[ri][ci]
            cx0 = tx0 + lbl_w + ci * cell_w
            if ri == 3 and ci == 3:
                fill_c, bd_c = GOLD_SOFT, AMBER
            elif bv > rv:
                fill_c, bd_c = ((212, 230, 252) if bv >= 60 else BLUE_SOFT), BLUE
            elif rv >= 70:
                fill_c, bd_c = (250, 214, 210), RED
            else:
                fill_c, bd_c = RED_SOFT, (210, 145, 138)
            rr(draw, [cx0, ry0, cx0 + cell_w - 6, ry0 + cell_h], 8, fill=fill_c, outline=bd_c, width=2)
            text_center(draw, cx0 + (cell_w - 6) // 2, ry0 + 27, f"{rv:.1f}% : {bv:.1f}%", F(29, True, False), INK, max_w=cell_w - 16)
            if tag:
                tag_c = BLUE if bv > rv else (AMBER if ri == 3 and ci == 3 else RED)
                text_center(draw, cx0 + (cell_w - 6) // 2, ry0 + 62, f"★ {tag}", F(26, True, False), tag_c, max_w=cell_w - 16)
            else:
                text_center(draw, cx0 + (cell_w - 6) // 2, ry0 + 62, "六十局實測", F(26, False, False), MUTED, max_w=cell_w - 16)

    rr(draw, [48, b2_y1 - 58, W - 48, b2_y1 - 12], 8, fill=CARD_ALT, outline=BORDER, width=2)
    text_center(
        draw, W // 2, b2_y1 - 35,
        "三代雙邊稱王（紅 78.3%、藍剋四代紅 76.7%）；四代內戰 53.3% : 46.7% 零和局最銳利！",
        F(27, True, False), INK, max_w=W - 116
    )

    # Band 3: "以真亂假" 4 Psychological Deception Verdicts (956..1546)
    b3_y0, b3_y1 = 956, 1546
    rr(draw, [28, b3_y0, W - 28, b3_y1], 14, fill=CARD, outline=BRASS, width=3)
    draw_panel_header(draw, 28, b3_y0, W - 28, 52, "「以真亂假」四大心理戰招式 · 千二局白箱裁判", DARK, BRASS_LIGHT, 34)

    rr(draw, [48, b3_y0 + 64, W - 48, b3_y0 + 114], 10, fill=GREEN_SOFT, outline=GREEN, width=2)
    text_center(
        draw, W // 2, b3_y0 + 89,
        "施展對局勝率齊漲：紅 46.3% → 51.4%（＋5.1%） ｜ 藍 38.5% → 48.0%（＋9.5%）",
        F(29, True, False), GREEN, max_w=W - 120
    )

    verdicts = [
        ("封神正分", GREEN, GREEN_SOFT, "甲 · 逆向空城直插危區", "紅 ＋0.31 ／ 藍 ＋0.07",
         "真身孤影大膽闖入敵機場或危區，賭聰明對手誤判為佯攻空白不攔！"),
        ("封神絕殺", GREEN, GREEN_SOFT, "乙 · 孤影貼點搶權絕殺", "紅奪權 ＋0.78 ／ 藍 ＋0.21",
         "孤影真身溜至目標一格內且敵遭厚霧牽制，立刻搶權亮牌，奪權最高分！"),
        ("看兵種用", AMBER, GOLD_SOFT, "丙 · 重兵孤影釣掃雷反咬", "藍 ＋0.02 ／ 紅 −0.24",
         "藍中央軍血厚耐打可釣紅掃雷反吃；紅軍每塊千人反易遭空襲反殺！"),
        ("過度翻車", RED, RED_SOFT, "警鐘 · 頻繁拆孤影演戲", "紅 −0.56 · 清場暴增 503 次",
         "單格孤影修正高達 ＋3，過度演戲遇表一實兵硬掃（藍＋0.72）立刻爆雷！"),
    ]
    vw, vh = 740, 196
    for idx, (badge, bcol, bsoft, vtitle, vwt, vdesc) in enumerate(verdicts):
        ci, ri = idx % 2, idx // 2
        vx = 48 + ci * (vw + 24)
        vy = b3_y0 + 126 + ri * (vh + 14)
        rr(draw, [vx, vy, vx + vw, vy + vh], 12, fill=bsoft, outline=bcol, width=3)
        rr(draw, [vx + 16, vy + 14, vx + 158, vy + 54], 8, fill=bcol)
        text_center(draw, vx + 87, vy + 34, badge, F(26, True, False), (255, 252, 246), max_w=134)
        T(draw, (vx + 174, vy + 18), vtitle, F(30, True, False), INK, max_x=vx + vw - 16)
        T(draw, (vx + 18, vy + 64), f"白箱權重：{vwt}", F(27, True, False), bcol, max_x=vx + vw - 16)
        draw_wrapped(draw, vx + 18, vy + 104, vw - 36, vdesc, F(28, False, False), INK, line_gap=9, max_y=vy + vh - 10)

    # Band 4: Sun Tzu Final Synthesis Banner (1562..1760)
    b4_y0, b4_y1 = 1562, 1760
    rr(draw, [28, b4_y0, W - 28, b4_y1], 14, fill=DARK, outline=BRASS, width=3)
    text_center(
        draw, W // 2, b4_y0 + 30,
        "四千八百局終極兵法共識：凡戰者「以正合，以奇勝」",
        F(34, True, True), BRASS_LIGHT, max_w=W - 90
    )
    rr(draw, [48, b4_y0 + 60, 788, b4_y1 - 14], 10, fill=DARK_ALT, outline=BRASS, width=2)
    draw_wrapped(
        draw, 66, b4_y0 + 72, 704,
        "【以正合 · 三代陽謀】直推己目標（紅＋0.76／藍＋0.71）、不追假點；藍明牌重兵卡位（＋0.84）配表一／表三破霧！",
        F(27, False, False), (252, 244, 228), line_gap=9, max_y=b4_y1 - 16
    )
    rr(draw, [812, b4_y0 + 60, W - 48, b4_y1 - 14], 10, fill=DARK_ALT, outline=BRASS, width=2)
    draw_wrapped(
        draw, 830, b4_y0 + 72, 704,
        "【以奇勝 · 四代心理】平時穩守正兵基本功，賽點甩出逆向空城＋孤影貼點搶權絕殺（＋0.78），奇正相生方無敵！",
        F(27, False, False), (252, 244, 228), line_gap=9, max_y=b4_y1 - 16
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
    print("\nALL 9 PORTRAIT EYE-FRIENDLY GUIDE FIGURES GENERATED WITH ZERO OVERFLOW, ZERO MISSING GLYPHS & ZERO ENGLISH ABBREVIATIONS!")
    print("SUMMARY:")
    for r in _figure_reports:
        print(f"  {r[0]}: {r[1]}x{r[2]} (H/W={r[3]:.3f}, print_H={r[4]:.1f}mm) | min={r[5]}px({r[6]:.1f}pt) | body={r[7]}px({r[8]:.1f}pt) | max={r[9]}px")


if __name__ == "__main__":
    main()
