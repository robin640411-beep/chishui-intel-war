#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》缺失戰場與野戰標記統一畫風生成器
輸出規格：160×160 RGBA（4倍超取樣 640×640 Lanczos 降採樣）
嚴格對齊既有標記（broken_bridge.png / boats.png / air_recon.png / cover.png）之外框、金環圓徽、深色底牌、宋體標題、銅金分隔線與黑體副標。
嚴守純繁體中文、零英文縮寫、零缺字規範。
"""

import math
import os
import re
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = "/Users/robin/Documents/中國之命運/赤水情報戰"
OUT_DIR = os.path.join(BASE_DIR, "02_線上網頁版", "assets", "markers")
SCRATCH_PREVIEW = "/Users/robin/.gemini/antigravity/brain/0e162de2-4290-4e93-a646-f239ae87fb55/scratch/markers_review.png"

FONT_SONGTI_BOLD = "/System/Library/Fonts/Supplemental/Songti.ttc"   # index 2 = Songti TC Bold
FONT_HEITI_MED = "/System/Library/Fonts/STHeiti Medium.ttc"          # index 0 = Heiti TC Medium

S = 4          # 4x supersampling
W = 160 * S    # 640
H = 160 * S    # 640
CX = 80 * S    # 320
CY = 50 * S    # 200
MR = 35 * S    # 140

OUTLINE_DARK = (26, 18, 12, 255)
GOLD_RING = (236, 206, 146, 255)
GOLD_SUB = (232, 198, 128, 255)
GOLD_DIV = (188, 152, 96, 215)
WHITE_TEXT = (252, 248, 240, 255)
OUTER_BORDER = (62, 52, 39, 255)
RIVER_BLUE = (34, 114, 194, 255)
RIVER_WHITE = (246, 250, 255, 255)

FORBIDDEN_LATIN_RE = re.compile(r"[A-Za-z]")


def load_title_font(size_px):
    return ImageFont.truetype(FONT_SONGTI_BOLD, size_px, index=2)


def load_sub_font(size_px):
    return ImageFont.truetype(FONT_HEITI_MED, size_px, index=0)


def assert_pure_trad_chinese(title, sub):
    for label, txt in (("標題", title), ("副標", sub)):
        if FORBIDDEN_LATIN_RE.search(txt):
            raise ValueError(f"{label}含禁用的英文字母：{txt}")


def check_glyphs(font_path, font_idx, text):
    """確認字型對每個字元皆有真實字形（不落入缺字方框）。"""
    f = ImageFont.truetype(font_path, 48, index=font_idx)
    for ch in text:
        if ch.isspace():
            continue
        mask = f.getmask(ch)
        if mask.size[0] == 0 or mask.size[1] == 0:
            raise ValueError(f"字型 {font_path}[{font_idx}] 缺少字元：{repr(ch)}")


def draw_star(draw, cx, cy, r_outer, r_inner, fill, outline=None, width=4, rot_deg=-90):
    pts = []
    for i in range(10):
        ang = math.radians(rot_deg + i * 36)
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill, outline=outline)
    if outline and width > 1:
        draw.line(pts + [pts[0]], fill=outline, width=width, joint="curve")


def draw_wave(draw, x0, x1, y_base, amp, periods, color, width):
    pts = []
    steps = 80
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        y = y_base + math.sin(t * periods * 2 * math.pi) * amp
        pts.append((x, y))
    draw.line(pts, fill=color, width=width, joint="curve")


def draw_mini_die(draw, cx, cy, sz, val, fill_col, pip_col=(252, 248, 240, 255)):
    h = sz / 2
    draw.rounded_rectangle(
        [cx - h, cy - h, cx + h, cy + h],
        radius=sz * 0.22,
        fill=fill_col,
        outline=OUTLINE_DARK,
        width=6,
    )
    draw.rounded_rectangle(
        [cx - h + 4, cy - h + 4, cx + h - 4, cy + h - 4],
        radius=sz * 0.16,
        outline=(255, 242, 210, 150),
        width=3,
    )
    pr = sz * 0.12 if val == 1 else sz * 0.095
    off = sz * 0.26
    if val == 1:
        coords = [(0, 0)]
    elif val == 6:
        coords = [(-off, -off), (-off, 0), (-off, off), (off, -off), (off, 0), (off, off)]
    else:
        coords = [(0, 0)]
    for dx, dy in coords:
        draw.ellipse([cx + dx - pr, cy + dy - pr, cx + dx + pr, cy + dy + pr], fill=pip_col)


def draw_centered_text(draw, cx, cy, text, font, fill, stroke_width=0):
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = cx - tw / 2 - bbox[0]
    ty = cy - th / 2 - bbox[1]
    if stroke_width > 0:
        draw.text((tx, ty), text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=fill)
    else:
        draw.text((tx, ty), text, font=font, fill=fill)


def make_marker_base(upper_rgb, medal_rgb, plaque_rgb, title, sub, icon_fn, clip_to_medal=True):
    assert_pure_trad_chinese(title, sub)
    check_glyphs(FONT_SONGTI_BOLD, 2, title)
    check_glyphs(FONT_HEITI_MED, 0, sub)

    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    # 1. Outer square card with crisp dark border & subtle light inner rim (matches broken_bridge.png)
    draw.rounded_rectangle(
        [4, 4, W - 5, H - 5],
        radius=16,
        fill=upper_rgb + (255,),
        outline=OUTER_BORDER,
        width=10,
    )
    # Soft inner highlight bevel
    bevel_col = (
        min(255, upper_rgb[0] + 62),
        min(255, upper_rgb[1] + 56),
        min(255, upper_rgb[2] + 48),
        195,
    )
    draw.rounded_rectangle(
        [15, 15, W - 16, H - 16],
        radius=10,
        outline=bevel_col,
        width=4,
    )

    # 2. Circular medallion background
    draw.ellipse([CX - MR, CY - MR, CX + MR, CY + MR], fill=medal_rgb + (255,))

    # 3. Draw custom military emblem into its own layer (clipped cleanly to medallion if requested)
    icon_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    idraw = ImageDraw.Draw(icon_layer, "RGBA")
    icon_fn(idraw, CX, CY, MR)

    if clip_to_medal:
        mask = Image.new("L", (W, H), 0)
        mdraw = ImageDraw.Draw(mask)
        mdraw.ellipse([CX - MR + 3, CY - MR + 3, CX + MR - 3, CY + MR - 3], fill=255)
        clipped = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        clipped.paste(icon_layer, (0, 0), mask)
        img = Image.alpha_composite(img, clipped)
    else:
        img = Image.alpha_composite(img, icon_layer)

    draw = ImageDraw.Draw(img, "RGBA")

    # 4. Crisp pale-gold circular medallion ring on top of clipped edge
    draw.ellipse([CX - MR, CY - MR, CX + MR, CY + MR], outline=GOLD_RING, width=9)

    # 5. Lower dark title plaque (matches y=97..153 at 1x -> 388..612 at 4x)
    plaque_border = (
        min(255, plaque_rgb[0] + 125),
        min(255, plaque_rgb[1] + 108),
        min(255, plaque_rgb[2] + 86),
        220,
    )
    draw.rounded_rectangle(
        [24, 388, W - 25, 612],
        radius=20,
        fill=plaque_rgb + (255,),
        outline=plaque_border,
        width=5,
    )

    # 6. Bold Songti TC title (matched exact height & stroke weight of broken_bridge.png / boats.png)
    t_size = 66 if len(title) <= 4 else 58
    t_font = load_title_font(t_size)
    draw_centered_text(draw, CX, 446, title, t_font, WHITE_TEXT, stroke_width=2)

    # 7. Thin antique brass divider line (y=124 at 1x -> 496 at 4x)
    draw.line([(72, 496), (W - 72, 496)], fill=GOLD_DIV, width=4)

    # 8. Clean Heiti TC subtitle
    s_size = 44 if len(sub) <= 5 else 40
    s_font = load_sub_font(s_size)
    draw_centered_text(draw, CX, 550, sub, s_font, GOLD_SUB)

    return img.resize((160, 160), Image.Resampling.LANCZOS)


# ==============================================================================
# 12 款全新缺失標記專屬矢量插畫繪製函式
# ==============================================================================

def icon_pontoon(d, cx, cy, r):
    """1. 工兵浮橋：三艘木舟串聯浮橋＋木板橋面護欄＋紅星工兵旗＋雙層赤水波浪"""
    # Red star pennant at left bridgehead
    px = cx - 86
    d.line([(px, cy - 92), (px, cy - 4)], fill=OUTLINE_DARK, width=10)
    d.line([(px, cy - 90), (px, cy - 6)], fill=(235, 208, 152, 255), width=5)
    flag = [(px + 3, cy - 92), (px + 78, cy - 68), (px + 3, cy - 44)]
    d.polygon(flag, fill=(214, 38, 30, 255), outline=(248, 232, 186, 255))
    d.line(flag + [flag[0]], fill=(248, 232, 186, 255), width=5)
    draw_star(d, px + 26, cy - 68, 15, 6, (252, 214, 92, 255))

    # Stone/earth bank abutments left & right
    d.polygon([(cx - 145, cy - 10), (cx - 98, cy - 10), (cx - 110, cy + 56), (cx - 145, cy + 56)],
              fill=(136, 122, 108, 255), outline=OUTLINE_DARK)
    d.polygon([(cx + 98, cy - 10), (cx + 145, cy - 10), (cx + 145, cy + 56), (cx + 110, cy + 56)],
              fill=(136, 122, 108, 255), outline=OUTLINE_DARK)

    # Three linked wooden pontoon boats supporting the deck
    boat_xs = [cx - 64, cx, cx + 64]
    for bx in boat_xs:
        hull = [
            (bx - 28, cy + 16),
            (bx + 28, cy + 16),
            (bx + 20, cy + 52),
            (bx - 20, cy + 52),
        ]
        d.polygon(hull, fill=(224, 178, 104, 255), outline=OUTLINE_DARK)
        d.line(hull + [hull[0]], fill=OUTLINE_DARK, width=6)
        d.line([(bx - 16, cy + 32), (bx + 16, cy + 32)], fill=(122, 74, 30, 255), width=5)

    # Bridge railing & vertical posts
    rail_y = cy - 26
    d.line([(cx - 112, rail_y), (cx + 112, rail_y)], fill=(238, 198, 126, 255), width=7)
    for post_x in (-96, -48, 0, 48, 96):
        d.line([(cx + post_x, rail_y - 4), (cx + post_x, cy + 6)], fill=(238, 198, 126, 255), width=6)

    # Main timber bridge plank deck spanning wall-to-wall
    d.rounded_rectangle(
        [cx - 134, cy - 4, cx + 134, cy + 20],
        radius=6,
        fill=(242, 206, 138, 255),
        outline=OUTLINE_DARK,
        width=6,
    )
    # Plank seams across the deck
    for sx in range(cx - 108, cx + 112, 24):
        d.line([(sx, cy - 1), (sx, cy + 17)], fill=(134, 82, 34, 255), width=4)

    # Iconic twin river waves (matching boats.png & broken_bridge.png!)
    draw_wave(d, cx - 144, cx + 144, cy + 64, 12, 2.5, RIVER_BLUE, 18)
    draw_wave(d, cx - 144, cx + 144, cy + 92, 11, 2.5, RIVER_WHITE, 14)


def icon_garrison(d, cx, cy, r):
    """2. 機場守軍：城垛堡壘＋微縮空軍翼徽＋三顆醒目藍軍守軍木塊"""
    # Subtle golden airfield wings arching behind parapet
    wing_l = [(cx - 10, cy - 66), (cx - 98, cy - 86), (cx - 84, cy - 60), (cx - 10, cy - 48)]
    wing_r = [(cx + 10, cy - 66), (cx + 98, cy - 86), (cx + 84, cy - 60), (cx + 10, cy - 48)]
    d.polygon(wing_l, fill=(236, 202, 126, 235), outline=OUTLINE_DARK)
    d.polygon(wing_r, fill=(236, 202, 126, 235), outline=OUTLINE_DARK)
    d.ellipse([cx - 22, cy - 82, cx + 22, cy - 38], fill=(34, 102, 198, 255), outline=(250, 244, 224, 255), width=5)
    d.ellipse([cx - 9, cy - 69, cx + 9, cy - 51], fill=(250, 248, 240, 255))

    # Stone crenelated fortress parapet
    wall_top = cy - 36
    wall_bot = cy + 30
    d.rectangle([cx - 96, wall_top + 18, cx + 96, wall_bot], fill=(228, 222, 208, 255), outline=OUTLINE_DARK, width=6)
    for bx in (-96, -54, -12, 30, 72):
        d.rectangle([cx + bx, wall_top, cx + bx + 24, wall_top + 22], fill=(228, 222, 208, 255), outline=OUTLINE_DARK, width=5)
    # Dark firing slits
    d.rounded_rectangle([cx - 66, wall_top + 34, cx - 22, wall_top + 50], radius=4, fill=(32, 36, 44, 255))
    d.rounded_rectangle([cx + 22, wall_top + 34, cx + 66, wall_top + 50], radius=4, fill=(32, 36, 44, 255))

    # Three iconic crisp 3D blue wooden garrison cubes in front
    cube_sz = 54
    for ox in (-66, 0, 66):
        x0 = cx + ox - cube_sz // 2
        y0 = cy + 38
        d.rounded_rectangle([x0, y0, x0 + cube_sz, y0 + cube_sz], radius=10,
                            fill=(36, 118, 228, 255), outline=(235, 245, 255, 255), width=5)
        d.rounded_rectangle([x0 + 8, y0 + 7, x0 + cube_sz - 8, y0 + 21], radius=5,
                            fill=(152, 208, 255, 195))


def icon_airbase_paralyzed(d, cx, cy, r):
    """3. 紅控停飛：右上傾角白雙翼機遭正交紅金禁止斜線封殺＋紅軍五角星"""
    # Grounded vintage biplane angled +38 deg (pointing up-right, perpendicular to red slash!)
    ang = math.radians(38)
    ca, sa = math.cos(ang), math.sin(ang)

    def rot(px, py):
        return (cx + px * ca - py * sa, cy + 4 + px * sa + py * ca)

    # Wings
    wing = [rot(-86, -24), rot(86, -24), rot(94, -8), rot(86, 8), rot(-86, 8), rot(-94, -8)]
    d.polygon(wing, fill=(214, 220, 228, 245), outline=OUTLINE_DARK)
    d.line(wing + [wing[0]], fill=OUTLINE_DARK, width=6)

    # Fuselage
    body = [rot(0, -82), rot(14, -64), rot(12, 48), rot(6, 74), rot(-6, 74), rot(-12, 48), rot(-14, -64)]
    d.polygon(body, fill=(228, 232, 238, 250), outline=OUTLINE_DARK)
    d.line(body + [body[0]], fill=OUTLINE_DARK, width=6)

    # Tailplane
    tail = [rot(-38, 52), rot(38, 52), rot(34, 68), rot(-34, 68)]
    d.polygon(tail, fill=(214, 220, 228, 245), outline=OUTLINE_DARK)
    d.line(tail + [tail[0]], fill=OUTLINE_DARK, width=5)

    # Wing roundels
    for wx in (-56, 56):
        rx, ry = rot(wx, -8)
        d.ellipse([rx - 14, ry - 14, rx + 14, ry + 14], fill=(42, 92, 168, 255), outline=OUTLINE_DARK, width=3)
        d.ellipse([rx - 6, ry - 6, rx + 6, ry + 6], fill=(240, 244, 248, 255))

    # Bold prohibition ring & diagonal slash (grounded!)
    pr = 96
    d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], outline=(248, 220, 152, 255), width=20)
    d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], outline=(218, 38, 30, 255), width=13)
    d.line([(cx - 66, cy - 66), (cx + 66, cy + 66)], fill=(248, 220, 152, 255), width=22)
    d.line([(cx - 66, cy - 66), (cx + 66, cy + 66)], fill=(218, 38, 30, 255), width=13)

    # Red Army star badge at top-right signifying Red control
    sx, sy = cx + 68, cy - 68
    d.ellipse([sx - 30, sy - 30, sx + 30, sy + 30], fill=(176, 26, 22, 255), outline=GOLD_RING, width=5)
    draw_star(d, sx, sy, 21, 9, (254, 220, 112, 255))


def icon_recruited_town(d, cx, cy, r):
    """4. 城鎮已補：川黔傳統飛簷城樓剪影＋醒目赤金勾選印戳"""
    # Town arched base wall
    d.rectangle([cx - 84, cy - 6, cx + 84, cy + 68], fill=(224, 206, 170, 255), outline=OUTLINE_DARK, width=6)
    # Dark arched town gate
    d.chord([cx - 28, cy + 16, cx + 28, cy + 72], 180, 360, fill=(44, 34, 24, 255))
    d.rectangle([cx - 28, cy + 44, cx + 28, cy + 68], fill=(44, 34, 24, 255))

    # Upper pavilion room
    d.rectangle([cx - 56, cy - 48, cx + 56, cy - 6], fill=(236, 220, 184, 255), outline=OUTLINE_DARK, width=5)
    # Lower eaves roof
    roof1 = [(cx - 104, cy - 2), (cx - 72, cy - 22), (cx + 72, cy - 22), (cx + 104, cy - 2)]
    d.polygon(roof1, fill=(68, 52, 38, 255), outline=OUTLINE_DARK)
    d.line(roof1 + [roof1[0]], fill=OUTLINE_DARK, width=5)
    # Upper upturned eaves roof
    roof2 = [(cx - 86, cy - 44), (cx - 42, cy - 76), (cx + 42, cy - 76), (cx + 86, cy - 44)]
    d.polygon(roof2, fill=(58, 44, 32, 255), outline=OUTLINE_DARK)
    d.line(roof2 + [roof2[0]], fill=OUTLINE_DARK, width=5)
    d.line([(cx - 46, cy - 78), (cx + 46, cy - 78)], fill=(236, 204, 134, 255), width=6)

    # Bold crimson-gold checkmark stamp seal at lower-right
    sx, sy = cx + 44, cy + 36
    d.ellipse([sx - 44, sy - 44, sx + 44, sy + 44], fill=(184, 42, 30, 255), outline=(250, 222, 148, 255), width=7)
    check_pts = [(sx - 22, sy + 2), (sx - 6, sy + 18), (sx + 24, sy - 18)]
    d.line(check_pts, fill=(255, 248, 230, 255), width=13, joint="curve")


def icon_weather_fog(d, cx, cy, r):
    """5. 黔北濃霧：雙骰自然雙1＋黔北喀斯特群峰＋層疊銀白濃霧雲帶"""
    # Twin dark karst peaks
    p1 = [(cx - 122, cy + 92), (cx - 42, cy - 24), (cx + 32, cy + 92)]
    p2 = [(cx - 20, cy + 92), (cx + 56, cy - 10), (cx + 126, cy + 92)]
    d.polygon(p1, fill=(52, 86, 82, 255), outline=OUTLINE_DARK)
    d.line(p1 + [p1[0]], fill=OUTLINE_DARK, width=6)
    d.polygon(p2, fill=(64, 102, 96, 255), outline=OUTLINE_DARK)
    d.line(p2 + [p2[0]], fill=OUTLINE_DARK, width=6)

    # Layered swirling fog cloud banks across mountains
    for (fx, fy, fw, fh, col) in [
        (cx - 106, cy + 8, 138, 36, (214, 226, 234, 240)),
        (cx - 24, cy + 28, 140, 38, (238, 244, 248, 248)),
        (cx - 98, cy + 56, 178, 34, (226, 236, 242, 245)),
    ]:
        d.rounded_rectangle([fx, fy, fx + fw, fy + fh], radius=fh // 2, fill=col, outline=(74, 96, 112, 255), width=5)

    # Double-1 crimson & cobalt dice in upper sky!
    draw_mini_die(d, cx - 40, cy - 64, 58, 1, (196, 40, 32, 255))
    draw_mini_die(d, cx + 40, cy - 64, 58, 1, (36, 100, 192, 255))


def icon_weather_flood(d, cx, cy, r):
    """6. 赤水山洪：雙骰自然雙6＋峽谷赤壁＋翻湧狂瀾巨浪"""
    # Steep red-ochre canyon banks left & right
    d.polygon([(cx - 146, cy - 8), (cx - 88, cy + 12), (cx - 104, cy + 120), (cx - 146, cy + 120)],
              fill=(132, 66, 38, 255), outline=OUTLINE_DARK)
    d.polygon([(cx + 146, cy - 8), (cx + 88, cy + 12), (cx + 104, cy + 120), (cx + 146, cy + 120)],
              fill=(132, 66, 38, 255), outline=OUTLINE_DARK)

    # Surging flood wave layers
    wave_body = [
        (cx - 140, cy + 120),
        (cx - 140, cy + 32),
        (cx - 80, cy + 8),
        (cx - 32, cy + 30),
        (cx + 16, cy - 4),
        (cx + 72, cy + 22),
        (cx + 140, cy + 6),
        (cx + 140, cy + 120),
    ]
    d.polygon(wave_body, fill=(32, 128, 204, 255))
    draw_wave(d, cx - 144, cx + 144, cy + 24, 18, 2.2, (148, 218, 252, 255), 14)
    draw_wave(d, cx - 144, cx + 144, cy + 56, 16, 2.4, RIVER_WHITE, 16)
    draw_wave(d, cx - 144, cx + 144, cy + 88, 12, 2.5, (20, 88, 152, 255), 14)

    # Double-6 crimson & cobalt dice in upper sky!
    draw_mini_die(d, cx - 40, cy - 64, 58, 6, (196, 40, 32, 255))
    draw_mini_die(d, cx + 40, cy - 64, 58, 6, (36, 100, 192, 255))


def icon_battle_round(d, cx, cy, r):
    """7. 交戰輪次：交叉刺刀＋三段式野戰輪次戰術錶盤"""
    # Crossed bayonets behind dial
    for sign in (-1, 1):
        d.line([(cx - sign * 96, cy + 82), (cx + sign * 96, cy - 82)], fill=(216, 222, 228, 255), width=14)
        d.line([(cx - sign * 96, cy + 82), (cx - sign * 58, cy + 50)], fill=(128, 76, 36, 255), width=18)

    # Chronometer brass dial
    dr = 74
    d.ellipse([cx - dr, cy - dr, cx + dr, cy + dr], fill=(246, 236, 210, 255), outline=OUTLINE_DARK, width=7)
    d.ellipse([cx - dr + 8, cy - dr + 8, cx + dr - 8, cy + dr - 8], outline=(168, 126, 56, 255), width=5)

    # 3 round sector divider lines (120 degrees apart so 1 sits at top 12 o'clock)
    for deg in (-30, 90, 210):
        ang = math.radians(deg)
        d.line([(cx, cy), (cx + math.cos(ang) * (dr - 10), cy + math.sin(ang) * (dr - 10))],
               fill=(136, 102, 52, 220), width=5)

    # Sector numerals 1 (top), 2 (lower-right), 3 (lower-left)
    nf = load_title_font(44)
    for deg, lbl, col in [
        (-90, "1", (184, 34, 26, 255)),
        (30,  "2", (36, 86, 152, 255)),
        (150, "3", (48, 36, 22, 255)),
    ]:
        ang = math.radians(deg)
        draw_centered_text(d, cx + math.cos(ang) * 40, cy + math.sin(ang) * 40, lbl, nf, col, stroke_width=1)

    # Center pivot
    d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=(184, 34, 26, 255), outline=OUTLINE_DARK, width=4)


def icon_crit_damage(d, cx, cy, r):
    """8. 致命重創：三層銳利爆裂星芒＋醒目『−2』重創徽章"""
    def burst(ro, ri, n, rot_deg, fill, outline=None, lw=6):
        pts = []
        for i in range(n * 2):
            ang = math.radians(rot_deg + i * (180 / n))
            rad = ro if i % 2 == 0 else ri
            pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
        d.polygon(pts, fill=fill, outline=outline)
        if outline:
            d.line(pts + [pts[0]], fill=outline, width=lw)

    burst(116, 66, 10, -90, (238, 66, 28, 255), OUTLINE_DARK, 7)
    burst(88, 52, 10, -72, (252, 168, 42, 255))
    burst(62, 46, 10, -90, (255, 242, 178, 255))

    # Bold "-2" inside shockburst
    nf = load_title_font(78)
    draw_centered_text(d, cx, cy - 2, "−2", nf, (132, 16, 12, 255))


def icon_target_lock(d, cx, cy, r):
    """9. 標定射界：同心砲兵測距準星＋四角瞄準括號＋『＋1』紅金靶心"""
    # Concentric rangefinder rings
    d.ellipse([cx - 92, cy - 92, cx + 92, cy + 92], outline=(244, 236, 218, 245), width=7)
    d.ellipse([cx - 56, cy - 56, cx + 56, cy + 56], outline=(236, 200, 122, 225), width=5)

    # Crosshair lines with center gap
    for (x0, y0, x1, y1) in [
        (cx - 114, cy, cx - 44, cy),
        (cx + 44, cy, cx + 114, cy),
        (cx, cy - 114, cx, cy - 44),
        (cx, cy + 44, cx, cy + 114),
    ]:
        d.line([(x0, y0), (x1, y1)], fill=(252, 246, 234, 255), width=8)

    # Four gold corner bracket ticks
    bk = 84
    bl = 26
    for sx in (-1, 1):
        for sy in (-1, 1):
            d.line([(cx + sx * bk, cy + sy * (bk - bl)), (cx + sx * bk, cy + sy * bk), (cx + sx * (bk - bl), cy + sy * bk)],
                   fill=GOLD_RING, width=8)

    # Center crimson-gold "+1" bullseye
    d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(184, 34, 24, 255), outline=GOLD_RING, width=6)
    nf = load_title_font(54)
    draw_centered_text(d, cx, cy - 2, "+1", nf, WHITE_TEXT, stroke_width=2)


def icon_grenade_used(d, cx, cy, r):
    """10. 穿插已用：1935史實木柄手榴彈（右上傾角）＋正交紅金『已消耗』斜線"""
    ang = math.radians(38)
    ca, sa = math.cos(ang), math.sin(ang)

    def rot(px, py):
        return (cx + px * ca - py * sa, cy + px * sa + py * ca)

    # Wooden handle
    handle = [rot(-15, 2), rot(15, 2), rot(19, 92), rot(-19, 92)]
    d.polygon(handle, fill=(228, 178, 108, 255), outline=OUTLINE_DARK)
    d.line(handle + [handle[0]], fill=OUTLINE_DARK, width=6)

    # Bottom brass cap
    cap = [rot(-20, 82), rot(20, 82), rot(18, 98), rot(-18, 98)]
    d.polygon(cap, fill=(196, 162, 92, 255), outline=OUTLINE_DARK)
    d.line(cap + [cap[0]], fill=OUTLINE_DARK, width=5)

    # Cylindrical steel grenade head
    head = [rot(-36, -84), rot(36, -84), rot(36, 4), rot(-36, 4)]
    d.polygon(head, fill=(134, 152, 122, 255), outline=OUTLINE_DARK)
    d.line(head + [head[0]], fill=OUTLINE_DARK, width=6)
    # Metal ribs on warhead
    for hy in (-58, -32):
        d.line([rot(-34, hy), rot(34, hy)], fill=(58, 68, 54, 255), width=6)
    # Top highlight band
    d.line([rot(-24, -74), rot(24, -74)], fill=(208, 222, 196, 235), width=6)

    # Crisp spent slash ring
    pr = 96
    d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], outline=(242, 208, 144, 240), width=16)
    d.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], outline=(206, 40, 32, 255), width=10)
    d.line([(cx - 66, cy - 66), (cx + 66, cy + 66)], fill=(242, 208, 144, 245), width=20)
    d.line([(cx - 66, cy - 66), (cx + 66, cy + 66)], fill=(206, 40, 32, 255), width=11)


def icon_leader_kia(d, cx, cy, r):
    """11. 將領陣亡：軍官大盤帽與折斷指揮刀剪影＋莊重金邊十架徽"""
    # Subtle memorial cross behind
    d.rectangle([cx - 12, cy - 96, cx + 12, cy + 88], fill=(184, 152, 92, 170))
    d.rectangle([cx - 64, cy - 52, cx + 64, cy - 28], fill=(184, 152, 92, 170))

    # Officer peaked cap crown (1935 style)
    crown = [
        (cx - 72, cy - 8),
        (cx - 86, cy - 42),
        (cx - 26, cy - 62),
        (cx + 26, cy - 62),
        (cx + 86, cy - 42),
        (cx + 72, cy - 8),
    ]
    d.polygon(crown, fill=(116, 114, 108, 255), outline=OUTLINE_DARK)
    d.line(crown + [crown[0]], fill=OUTLINE_DARK, width=6)
    # Cap band
    d.rectangle([cx - 68, cy - 12, cx + 68, cy + 12], fill=(64, 62, 58, 255), outline=OUTLINE_DARK, width=5)
    # Visor brim
    d.chord([cx - 72, cy - 4, cx + 72, cy + 36], 0, 180, fill=(38, 36, 34, 255), outline=OUTLINE_DARK, width=5)
    # Small gold cap star
    draw_star(d, cx, cy - 34, 16, 7, (238, 204, 128, 255), OUTLINE_DARK, 3)

    # Broken officer saber below cap
    # Left half with hilt
    d.line([(cx - 84, cy + 68), (cx - 10, cy + 46)], fill=(214, 218, 224, 255), width=11)
    d.line([(cx - 94, cy + 72), (cx - 72, cy + 65)], fill=(198, 156, 76, 255), width=14)
    d.line([(cx - 78, cy + 52), (cx - 66, cy + 84)], fill=(198, 156, 76, 255), width=8)
    # Right snapped tip angled downward
    d.line([(cx + 12, cy + 46), (cx + 88, cy + 72)], fill=(214, 218, 224, 255), width=11)
    # Gold fracture flash between halves
    d.line([(cx - 2, cy + 34), (cx + 4, cy + 60)], fill=(238, 92, 68, 255), width=6)


def icon_skill_used(d, cx, cy, r):
    """12. 特技已用：軍令卷軸＋金色統帥星＋已發動朱紅印章"""
    # Unrolled parchment dispatch scroll
    d.rounded_rectangle([cx - 72, cy - 66, cx + 72, cy + 58], radius=12,
                        fill=(242, 228, 194, 255), outline=OUTLINE_DARK, width=6)
    # Top & bottom brass scroll rollers
    d.rounded_rectangle([cx - 88, cy - 78, cx + 88, cy - 54], radius=10,
                        fill=(216, 174, 96, 255), outline=OUTLINE_DARK, width=5)
    d.rounded_rectangle([cx - 88, cy + 46, cx + 88, cy + 70], radius=10,
                        fill=(216, 174, 96, 255), outline=OUTLINE_DARK, width=5)

    # Command star & subtle ink lines on scroll
    draw_star(d, cx - 26, cy - 22, 28, 12, (216, 156, 38, 255), OUTLINE_DARK, 4)
    d.line([(cx + 14, cy - 32), (cx + 54, cy - 32)], fill=(122, 98, 66, 220), width=6)
    d.line([(cx + 14, cy - 12), (cx + 50, cy - 12)], fill=(122, 98, 66, 220), width=6)
    d.line([(cx - 52, cy + 16), (cx + 18, cy + 16)], fill=(122, 98, 66, 220), width=6)

    # Bold crimson circular seal with checkmark at lower-right
    sx, sy = cx + 44, cy + 28
    d.ellipse([sx - 40, sy - 40, sx + 40, sy + 40], fill=(184, 38, 32, 255), outline=(250, 222, 148, 255), width=6)
    d.line([(sx - 20, sy + 2), (sx - 5, sy + 16), (sx + 22, sy - 16)], fill=WHITE_TEXT, width=11, joint="curve")


# ==============================================================================
# 主生成表（12 款缺失標記）
# ==============================================================================

MARKERS_TO_BUILD = [
    ("pontoon.png",           (162, 66, 30),  (86, 34, 14),  (48, 20, 10), "工兵浮橋", "赤水跨河1點",  icon_pontoon),
    ("garrison.png",          (38, 76, 128),  (20, 42, 74),  (16, 26, 42), "機場守軍", "城防−1不動",  icon_garrison),
    ("airbase_paralyzed.png", (138, 34, 30),  (54, 18, 22),  (44, 14, 12), "紅控停飛", "機場已癱瘓",  icon_airbase_paralyzed),
    ("recruited_town.png",    (76, 106, 68),  (38, 56, 34),  (24, 34, 20), "城鎮已補", "每局僅一次",  icon_recruited_town),
    ("weather_fog.png",       (74, 102, 122), (36, 52, 66),  (22, 32, 40), "黔北濃霧", "空軍暫停飛",  icon_weather_fog),
    ("weather_flood.png",     (28, 94, 122),  (14, 48, 66),  (12, 30, 42), "赤水山洪", "涉水−1沖橋",  icon_weather_flood),
    ("battle_round.png",      (138, 98, 42),  (66, 46, 18),  (42, 30, 12), "交戰輪次", "野戰1至3輪",  icon_battle_round),
    ("crit_damage.png",       (154, 34, 26),  (72, 16, 12),  (48, 12, 10), "致命重創", "脫離累計−2",  icon_crit_damage),
    ("target_lock.png",       (148, 78, 28),  (72, 36, 12),  (46, 24, 10), "標定射界", "連射目標＋1", icon_target_lock),
    ("grenade_used.png",      (108, 44, 38),  (52, 20, 18),  (36, 16, 14), "穿插已用", "每梯隊限1次", icon_grenade_used),
    ("leader_kia.png",        (68, 64, 60),   (32, 30, 28),  (22, 21, 20), "將領陣亡", "戰死加2分",   icon_leader_kia),
    ("skill_used.png",        (78, 58, 108),  (38, 28, 56),  (24, 18, 36), "特技已用", "將領技能計次", icon_skill_used),
]


def build_all():
    os.makedirs(OUT_DIR, exist_ok=True)
    generated = []
    for fname, up, md, pl, title, sub, fn in MARKERS_TO_BUILD:
        im = make_marker_base(up, md, pl, title, sub, fn, clip_to_medal=True)
        out_path = os.path.join(OUT_DIR, fname)
        im.save(out_path, "PNG", optimize=True)
        generated.append((fname, title, im))
        print(f"Generated: {out_path} ({im.size}, {im.mode}, {os.path.getsize(out_path)}B)")

    # Build a side-by-side comparison contact sheet (4 reference existing + 12 new = 4x4 grid)
    os.makedirs(os.path.dirname(SCRATCH_PREVIEW), exist_ok=True)
    refs = ["broken_bridge.png", "boats.png", "air_recon.png", "cover.png"]
    items = []
    for rf in refs:
        items.append((f"既有參考：{rf[:-4]}", Image.open(os.path.join(OUT_DIR, rf)).convert("RGBA")))
    for fname, title, im in generated:
        items.append((f"新增：{title}", im))

    cols, rows = 4, 4
    cell_w, cell_h = 220, 236
    pad = 24
    sheet = Image.new("RGBA", (pad * 2 + cols * cell_w, pad * 2 + rows * cell_h + 44), (242, 235, 222, 255))
    sd = ImageDraw.Draw(sheet)
    hdr_f = load_title_font(26)
    lbl_f = load_sub_font(16)
    draw_centered_text(sd, sheet.width // 2, 28, "既有標記（第一排）對照 12 款新生成標記（第二至四排）目視驗收表", hdr_f, (38, 28, 18, 255))
    for i, (label, im) in enumerate(items):
        r, c = divmod(i, cols)
        x0 = pad + c * cell_w
        y0 = pad + 44 + r * cell_h
        sd.rounded_rectangle([x0 + 8, y0 + 6, x0 + cell_w - 8, y0 + cell_h - 6], radius=12,
                             fill=(255, 252, 246, 255), outline=(198, 182, 152, 255), width=2)
        sheet.paste(im, (x0 + (cell_w - 160) // 2, y0 + 18), im)
        draw_centered_text(sd, x0 + cell_w // 2, y0 + 204, label, lbl_f, (56, 44, 32, 255))
    sheet.convert("RGB").save(SCRATCH_PREVIEW, "PNG")
    print(f"Saved preview sheet: {SCRATCH_PREVIEW}")


# ==============================================================================
# 刷新 6 枚沿用自舊作的既有標記底牌文字（完整保留原版上半部插畫與外框）
# ==============================================================================

LEGACY_REFRESH_SPEC = [
    # (filename, new_title_or_None, new_subtitle)
    ("fort.png",      "永久碉堡", "首輪掩護−1"),
    ("zhaxi.png",     None,       "卸除輜重"),
    ("baggage.png",   None,       "移動鎖2點"),
    ("intel.png",     None,       "偵查＋2遠距"),
    ("scout_red.png", None,       "過境掛情報"),
    ("scout_kmt.png", None,       "過境掛情報"),
]

SCRATCH_LEGACY_PREVIEW = "/Users/robin/.gemini/antigravity/brain/0e162de2-4290-4e93-a646-f239ae87fb55/scratch/legacy_refresh_review.png"


def refresh_legacy_markers():
    """僅於原版深色底牌安全內框重繪高解析文字，保留原版圓徽插畫、外框、圓角與銅金分隔線。"""
    items = []
    for fname, new_title, new_sub in LEGACY_REFRESH_SPEC:
        assert_pure_trad_chinese(new_title or "標記", new_sub)
        if new_title:
            check_glyphs(FONT_SONGTI_BOLD, 2, new_title)
        check_glyphs(FONT_HEITI_MED, 0, new_sub)

        fpath = os.path.join(OUT_DIR, fname)
        orig = Image.open(fpath).convert("RGBA")
        # Sample exact uniform plaque background from safe left margin inside plaque
        bg = orig.getpixel((26, 138))

        # Safety check: verify safe patch box corners match plaque bg (never clips rounded corners!)
        sub_box = (24, 127, 136, 148)
        for sx, sy in [(sub_box[0], sub_box[1]), (sub_box[2], sub_box[1]), (sub_box[0], sub_box[3]), (sub_box[2], sub_box[3])]:
            p = orig.getpixel((sx, sy))
            if sum(abs(p[i] - bg[i]) for i in range(3)) > 15:
                raise RuntimeError(f"{fname} 安全字區角點 ({sx},{sy})={p} 與底色 {bg} 不符！")

        updated = orig.copy()
        # Render supersampled 4x text patch for subtitle (and title if updating)
        if new_title:
            tit_box = (16, 100, 144, 122)
            pw = (tit_box[2] - tit_box[0]) * S
            ph = (tit_box[3] - tit_box[1]) * S
            t_patch = Image.new("RGBA", (pw, ph), bg)
            td = ImageDraw.Draw(t_patch, "RGBA")
            tf = load_title_font(66)
            draw_centered_text(td, pw / 2, ph / 2, new_title, tf, WHITE_TEXT, stroke_width=2)
            updated.paste(t_patch.resize((tit_box[2] - tit_box[0], tit_box[3] - tit_box[1]), Image.Resampling.LANCZOS),
                          (tit_box[0], tit_box[1]))

        spw = (sub_box[2] - sub_box[0]) * S
        sph = (sub_box[3] - sub_box[1]) * S
        s_patch = Image.new("RGBA", (spw, sph), bg)
        sd = ImageDraw.Draw(s_patch, "RGBA")
        sf = load_sub_font(44 if len(new_sub) <= 5 else 40)
        draw_centered_text(sd, spw / 2, sph / 2 - 2, new_sub, sf, GOLD_SUB)
        updated.paste(s_patch.resize((sub_box[2] - sub_box[0], sub_box[3] - sub_box[1]), Image.Resampling.LANCZOS),
                      (sub_box[0], sub_box[1]))

        updated.save(fpath, "PNG", optimize=True)
        items.append((fname, new_title or "保留原題", new_sub, updated))
        print(f"Refreshed legacy marker: {fpath} -> title={new_title or '(unchanged)'}, sub={new_sub}")

    # Render 2x3 review sheet
    cols, rows = 3, 2
    cell_w, cell_h = 220, 236
    pad = 24
    sheet = Image.new("RGBA", (pad * 2 + cols * cell_w, pad * 2 + rows * cell_h + 44), (242, 235, 222, 255))
    sd = ImageDraw.Draw(sheet)
    draw_centered_text(sd, sheet.width // 2, 28, "6 枚既有標記底牌文字刷新目視驗收表", load_title_font(24), (38, 28, 18, 255))
    lbl_f = load_sub_font(15)
    for i, (fname, nt, ns, im) in enumerate(items):
        r, c = divmod(i, cols)
        x0 = pad + c * cell_w
        y0 = pad + 44 + r * cell_h
        sd.rounded_rectangle([x0 + 8, y0 + 6, x0 + cell_w - 8, y0 + cell_h - 6], radius=12,
                             fill=(255, 252, 246, 255), outline=(198, 182, 152, 255), width=2)
        sheet.paste(im, (x0 + (cell_w - 160) // 2, y0 + 18), im)
        draw_centered_text(sd, x0 + cell_w // 2, y0 + 204, f"{fname[:-4]}｜{ns}", lbl_f, (56, 44, 32, 255))
    sheet.convert("RGB").save(SCRATCH_LEGACY_PREVIEW, "PNG")
    print(f"Saved legacy refresh preview: {SCRATCH_LEGACY_PREVIEW}")


if __name__ == "__main__":
    build_all()
    refresh_legacy_markers()
