#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》玩家幫助卡與實體三區山地野戰戰鬥圖生成器（橫式 A4 共 4 頁，可雙面印製兩張）
- 第 1 頁（幫助卡正面）：九大核心行動總表・非輪流主動權四種結尾、失敗計數與迴避表・四色編制配額・移動力與地形渡口表
- 第 2 頁（幫助卡背面）：三種統一偵查表・空軍空襲＆黑游擊伏擊＆偵察兵表・整編 10 項＆亮牌宣告門檻表・五大機場守軍、動態天象與勝利分計分總表
- 第 3 頁（實體戰鬥圖正面）：橫式 A4 滿版三區山地梯隊野戰戰鬥圖（真實山岳底紋・遠／近／貼近三區紅藍實體木塊擺放格・輪次軌・致命重創罰值軌・射程速查帶・1:1 比例校準尺）
- 第 4 頁（實體戰鬥圖背面）：開戰奇襲與遮蔽規則・3×3 四段射程擲骰矩陣（戰鬥表甲）・十項火力修正表（戰鬥表乙）・傷害與致命重創表（戰鬥表丙）・紅軍手榴彈穿插表（戰鬥表丁）・機動掩護與脫離檢定表（戰鬥表戊）
"""
import os
import re
import shutil
import subprocess
from PIL import Image, ImageEnhance

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
ASSETS = os.path.join(WEB, "assets")
RULE_DIR = os.path.join(ROOT, "01_規則書與文件")
DOCS_DIR = os.path.join(WEB, "docs")
RB_ASSETS = os.path.join(ASSETS, "rulebook")
os.makedirs(DOCS_DIR, exist_ok=True)
os.makedirs(RB_ASSETS, exist_ok=True)

HTML_OUT = os.path.join(WEB, "player_aid.html")
PDF_ARCHIVE = os.path.join(RULE_DIR, "赤水情報戰_玩家幫助卡與戰鬥圖.pdf")
PDF_WEB = os.path.join(DOCS_DIR, "赤水情報戰_玩家幫助卡與戰鬥圖.pdf")
BG_TEX_OUT = os.path.join(RB_ASSETS, "battle_board_terrain.png")

PDF_DL_HREF = "docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E7%8E%A9%E5%AE%B6%E5%B9%AB%E5%8A%A9%E5%8D%A1%E8%88%87%E6%88%B0%E9%AC%A5%E5%9C%96.pdf?v=4.8"


def build_terrain_backdrop():
    """Crop a scenic Chishui-Loushan mountain band from real map_board.webp and soften to parchment backdrop."""
    src = Image.open(os.path.join(ASSETS, "map_board.webp")).convert("RGBA")
    mw, mh = src.size
    sx, sy = mw / 9933.0, mh / 7016.0
    # Crop rich mountain region (Loushan - Zunyi - Maotai - Wumeng)
    crop = src.crop((int(4200 * sx), int(2200 * sy), int(7600 * sx), int(4600 * sy)))
    crop = crop.resize((1600, 1130), Image.LANCZOS)
    # Soften & blend with warm parchment so foreground zones/cubes pop sharply
    crop = ImageEnhance.Color(crop).enhance(0.45)
    parch = Image.new("RGBA", crop.size, (249, 243, 230, 208))
    out = Image.alpha_composite(crop, parch).convert("RGB")
    out.save(BG_TEX_OUT, "PNG", optimize=True)
    print("Generated terrain backdrop:", BG_TEX_OUT)


def die(val, color="red", dropped=False):
    cls = f"die-chip {color}" + (" dropped" if dropped else "")
    return f'<span class="{cls}">{val}</span>'


def mk(fname, alt=""):
    return f'<img class="ico-sm" src="assets/markers/{fname}?v=4.8" alt="{alt}" />'


build_terrain_backdrop()

HTML_CONTENT = f"""<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>《赤水情報戰》玩家幫助卡與三區山地野戰戰鬥圖</title>
  <link rel="icon" type="image/png" href="assets/icon-192.png?v=4.8" />
  <style>
    :root {{
      --bg: #efe6d5;
      --paper: #fffdf8;
      --ink: #1b120b;
      --muted: #4b3d30;
      --brass: #a87620;
      --brass-soft: #f9efd8;
      --border: #cbb48f;
      --red: #9f221c;
      --red-soft: #fdf0ee;
      --blue: #1a4782;
      --blue-soft: #edf4fc;
      --green: #1b693e;
      --green-soft: #ebf7ef;
      --dark: #281b10;
    }}

    * {{ box-sizing: border-box; }}
    html {{ scroll-behavior: smooth; }}
    body {{
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: "PingFang TC", "Hiragino Sans GB", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
      font-size: 14.5px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }}

    /* Web Top Navigation Bar (hidden in print) */
    .web-topbar {{
      position: sticky;
      top: 0;
      z-index: 100;
      background: rgba(34, 24, 15, 0.96);
      color: #f6e7c8;
      border-bottom: 2px solid var(--brass);
      padding: 9px 18px;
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
      font-size: 17.5px;
      color: #f8dfa3;
    }}
    .web-brand img {{
      width: 32px;
      height: 32px;
      border-radius: 7px;
      border: 1.5px solid var(--brass);
    }}
    .web-actions {{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }}
    .nav-btn {{
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 13px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      border: 1.5px solid var(--brass);
      background: rgba(255, 255, 255, 0.08);
      color: #f8ead0;
    }}
    .nav-btn:hover {{ background: rgba(244, 210, 139, 0.22); }}
    .nav-btn.primary {{ background: linear-gradient(135deg, #b82820, #8a1914); border-color: #f4d28b; color: #fff8eb; }}
    .nav-btn.brass {{ background: linear-gradient(135deg, #c99635, #9a6d1d); border-color: #ffe3a3; color: #1f1408; }}

    .web-jump {{
      background: #e9ddc7;
      border-bottom: 1px solid var(--border);
      padding: 7px 14px;
      display: flex;
      justify-content: center;
      gap: 8px;
      flex-wrap: wrap;
    }}
    .web-jump a {{
      text-decoration: none;
      color: var(--dark);
      font-weight: 700;
      font-size: 13.5px;
      padding: 4px 11px;
      border-radius: 6px;
      background: #fffdf8;
      border: 1px solid var(--border);
    }}
    .web-jump a:hover {{ background: var(--brass-soft); border-color: var(--brass); }}

    /* Sheet Wrapper (Exact Landscape A4 proportion on screen & print) */
    .sheets-wrap {{
      max-width: 1240px;
      margin: 20px auto 50px;
      padding: 0 14px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }}

    .sheet {{
      background: var(--paper);
      border: 2.5px solid var(--brass);
      border-radius: 12px;
      padding: 14px 16px 12px;
      box-shadow: 0 8px 26px rgba(38, 26, 14, 0.14);
      position: relative;
      overflow: hidden;
    }}

    .sheet-hdr {{
      background: linear-gradient(90deg, #2a1b10, #4a301a);
      color: #ffebc0;
      border-left: 6px solid var(--red);
      border-radius: 7px;
      padding: 7px 13px;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 9px;
    }}
    .sheet-hdr h1 {{
      margin: 0;
      font-family: "Songti TC", "Noto Serif TC", serif;
      font-size: 20px;
      letter-spacing: 0.8px;
      color: #ffebc0;
    }}
    .sheet-hdr .sh-sub {{
      font-size: 13px;
      color: #eedbb9;
      font-weight: 700;
      white-space: nowrap;
    }}

    /* Layout Grids */
    .grid-2 {{
      display: grid;
      grid-template-columns: 1.05fr 0.95fr;
      gap: 10px;
      align-items: start;
    }}
    .grid-2-eq {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      align-items: start;
    }}
    .grid-battle-back {{
      display: grid;
      grid-template-columns: 1.06fr 0.94fr;
      gap: 10px;
      align-items: start;
    }}
    .col-stack {{
      display: flex;
      flex-direction: column;
      gap: 8px;
    }}

    /* Table Cards */
    .card {{
      border: 1.5px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px 8px;
      background: #fffdf9;
    }}
    .card.red-top {{ border-top: 3.5px solid var(--red); }}
    .card.blue-top {{ border-top: 3.5px solid var(--blue); }}
    .card.green-top {{ border-top: 3.5px solid var(--green); }}
    .card.brass-top {{ border-top: 3.5px solid var(--brass); }}

    .card-title {{
      font-weight: 800;
      font-size: 15.2px;
      color: var(--dark);
      margin: 0 0 5px;
      padding-bottom: 3px;
      border-bottom: 1.5px solid #dfd0b2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }}
    .card-title .ct-tag {{
      font-size: 12.2px;
      font-weight: 700;
      color: var(--muted);
      white-space: nowrap;
    }}

    table.ptbl {{
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      line-height: 1.44;
    }}
    table.ptbl th {{
      background: #332315;
      color: #ffebc0;
      font-weight: 800;
      padding: 5px 6px;
      border: 1px solid #563e28;
      text-align: left;
    }}
    table.ptbl td {{
      padding: 4.5px 6px;
      border: 1px solid #cbb692;
      vertical-align: top;
      background: #ffffff;
    }}
    table.ptbl tr:nth-child(even) td {{ background: #f6eedf; }}

    .badge {{
      display: inline-block;
      padding: 1.5px 6.5px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 800;
      white-space: nowrap;
    }}
    .b-keep {{ background: var(--green-soft); color: var(--green); border: 1px solid #72b88f; }}
    .b-hand {{ background: var(--red-soft); color: var(--red); border: 1px solid #d9827b; }}
    .b-si {{ background: var(--brass-soft); color: #804f04; border: 1px solid #cfa041; }}
    .b-vfori {{ background: var(--blue-soft); color: var(--blue); border: 1px solid #7ea6d4; }}

    .ico-sm {{
      width: 19px;
      height: 19px;
      vertical-align: -4px;
      margin-right: 3px;
      object-fit: contain;
    }}

    .die-chip {{
      display: inline-block;
      width: 20px;
      height: 20px;
      line-height: 20px;
      text-align: center;
      border-radius: 4px;
      font-weight: 800;
      font-size: 12.5px;
      color: #fff;
      margin: 0 1.5px;
      vertical-align: middle;
    }}
    .die-chip.red {{ background: #b12720; }}
    .die-chip.blue {{ background: #1e5094; }}
    .die-chip.dropped {{ background: #8e887e; text-decoration: line-through; opacity: 0.82; }}

    .note-strip {{
      margin-top: 6px;
      padding: 5px 8px;
      border-radius: 6px;
      background: var(--brass-soft);
      border: 1px solid #cca85e;
      font-size: 12.6px;
      line-height: 1.45;
    }}
    .note-strip.red {{ background: var(--red-soft); border-color: #d17c75; }}
    .note-strip.blue {{ background: var(--blue-soft); border-color: #7ca5d3; }}
    .note-strip.green {{ background: var(--green-soft); border-color: #74b88f; }}

    .rule-bullets {{
      font-size: 12.8px;
      line-height: 1.46;
    }}
    .p4-bullets {{
      font-size: 12.8px;
      line-height: 1.46;
    }}

    /* Recon Ladder Strip */
    .ladder-row {{
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 4px;
      margin-bottom: 6px;
    }}
    .lad-cell {{
      border-radius: 6px;
      border: 1.5px solid var(--border);
      text-align: center;
      padding: 3.5px 2px;
      background: #fffcf5;
    }}
    .lad-n {{ font-size: 12px; font-weight: 800; color: var(--muted); }}
    .lad-v {{ font-size: 17px; font-weight: 900; line-height: 1.15; }}
    .lad-pos {{ color: var(--red); border-color: #d68e86; background: #fff5f4; }}
    .lad-zero {{ color: var(--muted); }}
    .lad-neg {{ color: var(--blue); border-color: #84aad6; background: #f0f6fd; }}

    /* ==================== PAGE 3: PHYSICAL 3-ZONE MOUNTAIN BATTLE BOARD ==================== */
    .battle-board-sheet {{
      background-image: url("assets/rulebook/battle_board_terrain.png?v=4.8");
      background-size: cover;
      background-position: center;
      padding: 12px 14px 10px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }}
    .bb-top-tracks {{
      display: grid;
      grid-template-columns: 1.08fr 1.38fr 1.04fr;
      gap: 8px;
      margin-bottom: 8px;
    }}
    .bb-track-box {{
      background: rgba(255, 253, 247, 0.95);
      border: 1.8px solid var(--brass);
      border-radius: 8px;
      padding: 5px 8px;
    }}
    .bb-track-lbl {{
      font-size: 12.6px;
      font-weight: 800;
      color: var(--dark);
      margin-bottom: 4px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }}
    .round-pills {{
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 5px;
    }}
    .r-pill {{
      border: 1.8px solid var(--brass);
      border-radius: 6px;
      background: #fff9ec;
      text-align: center;
      padding: 4px 3px;
    }}
    .r-pill.r2 {{ border-color: var(--red); background: #fff2f0; }}
    .r-pill b {{ font-size: 13.5px; display: block; color: var(--dark); }}
    .r-pill span {{ font-size: 11.8px; color: var(--muted); display: block; line-height: 1.24; font-weight: 600; }}

    .phase-pills {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 3px;
      font-size: 12px;
      font-weight: 800;
    }}
    .ph-step {{
      flex: 1;
      text-align: center;
      background: #2c1e12;
      color: #ffebc0;
      border-radius: 5px;
      padding: 5px 3px;
      line-height: 1.28;
    }}
    .ph-arr {{ color: var(--brass); font-weight: 900; font-size: 13px; }}

    .crit-tracks {{
      display: flex;
      flex-direction: column;
      gap: 4px;
    }}
    .crit-row {{
      display: grid;
      grid-template-columns: 86px repeat(4, 1fr);
      gap: 3px;
      align-items: center;
    }}
    .crit-lbl {{ font-size: 12px; font-weight: 800; white-space: nowrap; }}
    .crit-lbl.red {{ color: var(--red); }}
    .crit-lbl.blue {{ color: var(--blue); }}
    .crit-cell {{
      border: 1.5px solid #b59a70;
      border-radius: 5px;
      text-align: center;
      font-weight: 900;
      font-size: 13px;
      padding: 2px 0;
      background: #ffffff;
    }}

    /* Three Physical Battle Zones */
    .bb-zones {{
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      flex: 1;
    }}
    .bb-zone {{
      border-radius: 10px;
      border: 2.5px solid var(--brass);
      background: rgba(255, 253, 247, 0.9);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }}
    .bb-zone.z0 {{ border-color: var(--blue); }}
    .bb-zone.z1 {{ border-color: #a86c16; }}
    .bb-zone.z2 {{ border-color: var(--red); }}

    .bb-zone-hdr {{
      padding: 6px 10px;
      color: #fffaf0;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }}
    .bb-zone.z0 .bb-zone-hdr {{ background: linear-gradient(90deg, #173d6e, #285d9f); }}
    .bb-zone.z1 .bb-zone-hdr {{ background: linear-gradient(90deg, #875009, #b5731a); }}
    .bb-zone.z2 .bb-zone-hdr {{ background: linear-gradient(90deg, #891914, #b62921); }}
    .bb-zone-hdr b {{ font-size: 17px; letter-spacing: 0.8px; }}
    .bb-zone-hdr span {{ font-size: 12.4px; opacity: 0.96; font-weight: 700; }}

    .bb-side-box {{
      flex: 1;
      padding: 7px 9px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 158px;
    }}
    .bb-side-box.red-side {{
      background: rgba(253, 238, 236, 0.76);
      border-bottom: 2px dashed #b08d5d;
    }}
    .bb-side-box.blue-side {{
      background: rgba(235, 244, 253, 0.76);
    }}
    .bb-side-top {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13px;
      font-weight: 800;
    }}
    .bb-side-box.red-side .bb-side-top {{ color: var(--red); }}
    .bb-side-box.blue-side .bb-side-top {{ color: var(--blue); }}

    /* Physical Echelon Placement Slots (sized generously for real 10mm wood cubes & 16mm leader counters) */
    .ech-slots {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 7px;
      margin: 6px 0;
      flex: 1;
    }}
    .ech-slot {{
      border: 1.8px dashed rgba(90, 68, 42, 0.62);
      border-radius: 8px;
      background: rgba(255, 254, 250, 0.84);
      min-height: 86px;
      padding: 5px 6px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }}
    .ech-slot-lbl {{
      font-size: 12px;
      font-weight: 800;
      color: #4a3a2a;
      display: flex;
      justify-content: space-between;
      gap: 2px;
    }}
    .ech-cube-guides {{
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 7px;
      margin: 4px 0;
    }}
    .cube-guide {{
      width: 24px;
      height: 24px;
      border-radius: 4px;
      border: 1.5px dotted rgba(84, 65, 45, 0.62);
      background: rgba(255, 255, 255, 0.62);
    }}
    .ech-slot-foot {{
      font-size: 11.8px;
      color: var(--muted);
      text-align: center;
      font-weight: 600;
      line-height: 1.28;
    }}
    .bb-side-note {{
      font-size: 12.2px;
      line-height: 1.38;
      color: var(--ink);
      font-weight: 600;
      background: rgba(255, 253, 247, 0.9);
      border-radius: 5px;
      padding: 4px 7px;
      border: 1px solid rgba(175, 138, 76, 0.52);
    }}

    .bb-bottom-bar {{
      margin-top: 8px;
      background: rgba(40, 27, 16, 0.96);
      color: #ffebc0;
      border: 2px solid var(--brass);
      border-radius: 8px;
      padding: 6px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 12.6px;
      font-weight: 700;
      line-height: 1.38;
    }}
    .scale-ruler {{
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      flex-shrink: 0;
    }}
    .ruler-bar {{
      width: 30mm;
      height: 8px;
      background: repeating-linear-gradient(90deg, #ffebc0 0, #ffebc0 5mm, #9f221c 5mm, #9f221c 10mm);
      border: 1px solid #ffebc0;
    }}

    /* 3x3 Range Matrix on Page 4 */
    table.rmat {{
      width: 100%;
      border-collapse: collapse;
      font-size: 12.6px;
      text-align: center;
    }}
    table.rmat th {{
      background: #332315;
      color: #ffebc0;
      padding: 5px 5px;
      border: 1px solid #563e28;
    }}
    table.rmat td {{
      padding: 5px 4px;
      border: 1px solid #cbb692;
      line-height: 1.4;
    }}
    .rm-ext {{ background: #e8f2fc; }}
    .rm-lng {{ background: #f3f6e6; }}
    .rm-sht {{ background: #fff7e3; }}
    .rm-pbk {{ background: #fce6e2; }}

    @media screen and (max-width: 900px) {{
      .grid-2, .grid-2-eq, .grid-battle-back, .bb-top-tracks, .bb-zones {{
        grid-template-columns: 1fr;
      }}
    }}

    /* ================= LANDSCAPE A4 PRINT PRODUCTION STYLESHEET (4 EXACT PAGES) ================= */
    @page {{
      size: A4 landscape;
      margin: 5.5mm 6mm 6mm 6mm;
    }}
    @media print {{
      body {{
        background: #ffffff;
        font-size: 9.5pt;
        line-height: 1.34;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }}
      .web-topbar, .web-jump {{ display: none !important; }}
      .sheets-wrap {{
        max-width: none;
        margin: 0;
        padding: 0;
        gap: 0;
      }}
      .sheet {{
        width: 285mm;
        height: 198mm;
        box-shadow: none;
        border-radius: 5px;
        border-width: 1.8px;
        padding: 2.2mm 3mm 2mm;
        break-after: page;
        page-break-after: always;
        overflow: hidden;
      }}
      .sheet:last-child {{
        break-after: auto;
        page-break-after: auto;
      }}
      .sheet-hdr {{ padding: 3px 9px; margin-bottom: 4px; border-left-width: 5px; }}
      .sheet-hdr h1 {{ font-size: 12.8pt; white-space: nowrap; letter-spacing: 0.4px; }}
      .sheet-hdr .sh-sub {{ font-size: 8.6pt; }}

      #p1 .grid-2 {{ grid-template-columns: 1.09fr 0.91fr !important; gap: 5.5px; }}
      #p2 .grid-2 {{ grid-template-columns: 0.96fr 1.04fr !important; gap: 5.5px; }}
      #p1 .col-stack {{ gap: 4px; }}
      #p2 .col-stack {{ gap: 3.2px; }}
      #p1 .card {{ padding: 3.5px 5.5px 4px; border-top-width: 3px; }}
      #p2 .card {{ padding: 3px 5px 3.5px; border-top-width: 3px; }}
      #p1 .card-title {{ font-size: 10pt; margin-bottom: 2.2px; padding-bottom: 1.6px; }}
      #p2 .card-title {{ font-size: 9.8pt; margin-bottom: 2px; padding-bottom: 1.5px; }}
      #p1 table.ptbl {{ font-size: 8.5pt; line-height: 1.27; }}
      #p1 table.ptbl th {{ padding: 2px 3.2px; }}
      #p1 table.ptbl td {{ padding: 1.7px 3.2px; }}
      #p1 .note-strip {{ padding: 2.5px 5px; font-size: 8.45pt; margin-top: 2.8px; line-height: 1.27; }}
      #p1 .rule-bullets {{ font-size: 8.55pt; line-height: 1.3; }}

      #p2 table.ptbl {{ font-size: 8.45pt; line-height: 1.24; }}
      #p2 table.ptbl th {{ padding: 1.9px 3.4px; }}
      #p2 table.ptbl td {{ padding: 1.5px 3.4px; }}
      #p2 .note-strip {{ padding: 2.1px 5px; font-size: 8.4pt; line-height: 1.24; }}

      .grid-2 {{ grid-template-columns: 1.04fr 0.96fr !important; gap: 5.5px; }}
      .grid-2-eq {{ grid-template-columns: 1fr 1fr !important; gap: 5.5px; }}
      .grid-battle-back {{ grid-template-columns: 1.01fr 0.99fr !important; gap: 5.5px; }}
      .bb-top-tracks {{ grid-template-columns: 1.12fr 1.44fr 0.94fr !important; gap: 5.5px; margin-bottom: 4.5px; }}
      .bb-zones {{ grid-template-columns: repeat(3, 1fr) !important; gap: 6px; }}
      .col-stack {{ gap: 4.2px; }}
      .card {{ padding: 3.8px 5.8px 4.2px; border-top-width: 3px; }}
      .card-title {{ font-size: 10.2pt; margin-bottom: 2.2px; padding-bottom: 1.6px; }}
      .card-title .ct-tag {{ font-size: 8.35pt; }}
      table.ptbl {{ font-size: 8.7pt; line-height: 1.28; }}
      table.ptbl th {{ padding: 2.2px 3.6px; }}
      table.ptbl td {{ padding: 1.9px 3.6px; }}
      .badge {{ font-size: 8.2pt; padding: 0.4px 4px; }}
      .note-strip {{ padding: 2.4px 5.2px; font-size: 8.5pt; margin-top: 2.8px; line-height: 1.27; }}
      .p4-bullets {{ font-size: 8.6pt; line-height: 1.28; }}
      .ladder-row {{ gap: 3.5px; margin-bottom: 4px; }}
      .lad-cell {{ padding: 2px 1.5px; }}
      .lad-n {{ font-size: 8.3pt; }}
      .lad-v {{ font-size: 11.5pt; }}
      .die-chip {{ width: 14.5px; height: 14.5px; line-height: 14.5px; font-size: 8.5pt; }}
      .ico-sm {{ width: 14.5px; height: 14.5px; vertical-align: -2.6px; }}

      /* Page 3 Battle Board exact A4 fill */
      .battle-board-sheet {{ padding: 2.2mm 3mm 2mm; }}
      .battle-board-sheet .sheet-hdr {{ margin-bottom: 4px !important; }}
      .bb-track-box {{ padding: 3px 5.5px; }}
      .bb-track-lbl {{ font-size: 8.8pt; margin-bottom: 2.5px; }}
      .r-pill {{ padding: 2px 2px; }}
      .r-pill b {{ font-size: 9.5pt; }}
      .r-pill span {{ font-size: 8.2pt; line-height: 1.18; }}
      .phase-pills {{ font-size: 8.4pt; }}
      .ph-step {{ font-size: 8.4pt; padding: 2.8px 2px; line-height: 1.22; }}
      .ph-arr {{ font-size: 9.5pt; }}
      .crit-row {{ grid-template-columns: 74px repeat(4, 1fr); }}
      .crit-lbl {{ font-size: 8.5pt; white-space: nowrap; }}
      .crit-cell {{ font-size: 9.2pt; padding: 1.5px 0; }}
      .bb-zone-hdr {{ padding: 3.5px 7px; }}
      .bb-zone-hdr b {{ font-size: 12pt; }}
      .bb-zone-hdr span {{ font-size: 8.8pt; }}
      .bb-side-box {{ padding: 4px 6px; min-height: 0; }}
      .bb-side-top {{ font-size: 9pt; }}
      .ech-slots {{ gap: 4.5px; margin: 3px 0; }}
      .ech-slot {{ min-height: 36mm; padding: 3px 4px; }}
      .ech-slot-lbl {{ font-size: 8.3pt; }}
      .cube-guide {{ width: 9mm; height: 9mm; }}
      .ech-slot-foot {{ font-size: 8.2pt; line-height: 1.2; }}
      .bb-side-note {{ font-size: 8.45pt; padding: 2.5px 5px; line-height: 1.25; }}
      .bb-bottom-bar {{ margin-top: 4.5px; padding: 3.8px 9px; font-size: 8.6pt; line-height: 1.28; }}

      /* Page 4 Battle Tables */
      table.rmat {{ font-size: 8.45pt; line-height: 1.25; }}
      table.rmat th {{ padding: 2.4px 3px; }}
      table.rmat td {{ padding: 2.4px 3px; }}
    }}
  </style>
</head>
<body>

  <!-- 網站置頂導覽列（列印自動隱藏） -->
  <header class="web-topbar">
    <div class="web-brand">
      <img src="assets/icon-192.png?v=4.8" alt="赤水情報戰" />
      <span>《赤水情報戰》玩家幫助卡與實體三區山地野戰戰鬥圖（橫式四頁）</span>
    </div>
    <div class="web-actions">
      <a class="nav-btn primary" href="{PDF_DL_HREF}" download="赤水情報戰_玩家幫助卡與戰鬥圖.pdf">⬇ 下載玩家幫助卡與戰鬥圖（橫式可列印）</a>
      <a class="nav-btn" href="rulebook.html?v=4.8">📚 完整正式規則書</a>
      <a class="nav-btn" href="scenario_book.html?v=4.8">📜 劇本書＆將領圖鑑</a>
      <a class="nav-btn brass" href="index.html">⚔ 返回線上戰場遊玩</a>
    </div>
  </header>

  <nav class="web-jump" aria-label="幫助卡頁面快速跳轉">
    <a href="#p1">第 1 頁｜幫助卡正面（行動・主動權・移動地形）</a>
    <a href="#p2">第 2 頁｜幫助卡背面（偵查・空襲伏擊・整編・計分）</a>
    <a href="#p3">第 3 頁｜實體三區山地野戰戰鬥圖（桌面直接擺木塊）</a>
    <a href="#p4">第 4 頁｜三區山地野戰全套戰鬥判定表（甲至戊）</a>
  </nav>

  <main class="sheets-wrap">

    <!-- ==================== 第 1 頁：玩家幫助卡（正面） ==================== -->
    <section class="sheet" id="p1">
      <div class="sheet-hdr">
        <h1>《赤水情報戰》玩家幫助卡（正面）｜九大行動・主動權・四色編制・移動地形</h1>
        <span class="sh-sub">第 1 頁／共 4 頁 · 建議雙面列印護貝置於桌邊</span>
      </div>

      <div class="grid-2">
        <!-- 左欄：九大行動 ＋ 主動權四種結尾 -->
        <div class="col-stack">
          <div class="card red-top">
            <div class="card-title"><span>表一｜九大核心行動與主動權結尾總表</span><span class="ct-tag">握有【主動權】者任選連打</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:15%;">行動編號名稱</th><th style="width:7.5%;text-align:center;white-space:nowrap;">亮牌？</th><th style="width:55%;">核心執行規則摘要</th><th style="width:22.5%;">主動權結尾</th></tr>
              </thead>
              <tbody>
                <tr><td><b>1. 隱匿佈霧</b></td><td style="text-align:center;">蓋回</td><td>將暴露真身（含同格同色暴露友軍）蓋回問號並<b>嚴格只投放本隊儲備空白</b>洗混（紅於機場蓋牌即復飛）</td><td><span class="badge b-keep">保留主動權</span></td></tr>
                <tr><td><b>2. 行軍移動</b></td><td style="text-align:center;">分流</td><td>① 宣告編隊（限未暴露隊作問號傘）② <b>正反嚴禁混動</b>（同格不必全選）③ 同格啟動成疊同走／異格獨立走；進敵格不翻牌</td><td><span class="badge b-hand">移交主動權</span></td></tr>
                <tr><td><b>3. 整編／會合</b></td><td style="text-align:center;"><b>是</b>*</td><td>含拆分、合併、奪船、扎西、斷橋、搶修、浮橋、碉堡、擴紅與增援共 10 項（*僅增援免亮牌，詳背面表七）</td><td><span class="badge b-vfori">分合爭權</span> <span class="badge b-si">工程奪權</span><br/><span class="badge b-hand">檢定失敗交權</span></td></tr>
                <tr><td><b>4. 偵查掃雷</b></td><td style="text-align:center;">否</td><td>對同格敵問號或全圖任何已掛【情報】敵問號，依《表一》擲兩骰掃雷（≥9 翻牌，雙六必中）</td><td><span class="badge b-keep">11+真身保權</span> <span class="badge b-si">≤8奪權</span><br/><span class="badge b-vfori">翻空／9~10爭權</span></td></tr>
                <tr><td><b>5. 圍殲交戰</b></td><td style="text-align:center;"><b>是</b></td><td>限雙方皆為已暴露真身同格（紅強攻機場守軍自動亮牌），上<b>三區山地戰鬥圖</b>激戰最多 3 輪（山霧 2 輪）</td><td><span class="badge b-vfori">雙方爭權</span></td></tr>
                <tr><td><b>6. 空偵／空襲</b></td><td style="text-align:center;">否</td><td>國軍專屬・運作中五機場 3 格非山霧格：<b>6-1《表二》高空偵照</b> 或 <b>6-2 空襲轟炸暴露紅軍</b></td><td>空偵同上<br/>空襲 <span class="badge b-si">紅方奪權</span></td></tr>
                <tr><td><b>7. 斥候／滲透／伏擊</b></td><td style="text-align:center;">否</td><td><b>7-1</b> 2 格內佈哨移防（上限 4）；<b>表三</b>黑游擊／白保安同格滲透（無視山霧＋1）；<b>7-2</b> 黑游擊暗中伏擊</td><td><span class="badge b-keep">空地佈哨保權</span><br/><span class="badge b-si">踩敵奪權</span> <span class="badge b-vfori">伏擊爭權</span></td></tr>
                <tr><td><b>8. 亮牌宣告</b></td><td style="text-align:center;"><b>是</b></td><td>於劇本目標格主動亮出真身，達成指定抵達、重兵集結或控制要點勝利條件（主動亮牌不贈敵破霧勝利）</td><td><span class="badge b-si">對手奪權</span></td></tr>
                <tr><td><b>9. 主動翻牌</b></td><td style="text-align:center;white-space:nowrap;">掀1枚</td><td>公開翻開地圖任 1 枚己方問號：<b>真身</b>明牌留格；<b>空白</b>示牌驗明撤離並自由歸入任一支未滿額同色存活隊儲備</td><td><span class="badge b-keep">保留主動權（免檢定）</span></td></tr>
              </tbody>
            </table>
          </div>

          <div class="card blue-top">
            <div class="card-title"><span>表二｜非輪流【主動權】四種結尾、失敗計數與迴避機動</span><span class="ct-tag">{mk('initiative.png')} {mk('tally.png')} {mk('evasive.png')}</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:16.5%;">結尾機制</th><th style="width:49.5%;">擲骰算式與判定結果</th><th style="width:34%;">失敗計數與迴避變化</th></tr>
              </thead>
              <tbody>
                <tr><td><span class="badge b-keep">保留主動權</span><br/>（保權 100%）</td><td>免擲骰，原主動方直接繼續執行下一個行動。</td><td>皆無變動。</td></tr>
                <tr><td><span class="badge b-hand">移交主動權</span><br/>（交權 0%）</td><td>免擲骰，無條件立即換對手接管主動權！</td><td><b>失敗計數歸零</b>，不領迴避。<i>（易手即令黔北濃霧放晴，累計每滿 3 輪重整 1 次二局破密！）</i></td></tr>
                <tr><td><span class="badge b-si">奪取主動權</span><br/>（奪權・敵二選一）</td><td><b>甲、放棄奪權</b>：不骰，選 1 支存活己隊實領 <b>＋1 迴避</b>，原方保權。<br/><b>乙、發動奪權</b>：{die(5,'red')}{die(4,'blue')} 兩骰（檢定天象）＋ 失敗計數 ＋ 可耗 1 迴避（普通 <b>＋1</b>／山霧 <b>＋2</b>）<b>≥ 9</b> 搶權！</td><td>成功：<b>計數歸零</b>（易手效應）；<br/>失敗（≤8）：原方保權、<b>計數 ＋1</b>；<br/>放棄：計數不變，實領 ＋1 迴避。</td></tr>
                <tr><td><span class="badge b-vfori">爭奪主動權</span><br/>（爭權・禁棄權）</td><td>強制對拚！紅擲 {die(5,'red')} 對 藍擲 {die(4,'blue')}，非主動方加失敗計數 ＋ 可耗 1 迴避（＋1／山霧＋2）。須<b>嚴格大於</b>主動方始搶權；<b>平手原方保權！</b></td><td>易主：<b>計數歸零</b>（易手效應）；<br/>原方保權：<b>計數 ＋1</b>；<br/><b>不可改領迴避！</b></td></tr>
              </tbody>
            </table>
            <div class="note-strip blue">
              <b>失敗計數 ＋1 五時機</b>：偵查 ≤6、空襲 ≤8、游擊伏擊 ≤8、奪權失敗、爭權原方保權（凡易手即歸零）。<b>迴避三大用途</b>：① 奪權 ＋1（山霧 ＋2）；② 爭權 ＋1（山霧 ＋2）；③ 野戰脫離免骰撤出遠區梯隊／全隊！
            </div>
          </div>
        </div>

        <!-- 右欄：四色編制配額 ＋ 移動力表 ＋ 地形跨河消耗 ＋ 情報迷霧鐵律 -->
        <div class="col-stack">
          <div class="card brass-top">
            <div class="card-title"><span>表三｜四色雙面算子編制上限與問號配額表</span><span class="ct-tag">單方總限 8 支 · 異色絕不互通</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:27%;">顏色與部隊（上限）</th><th style="width:12%;text-align:center;white-space:nowrap;">每塊人數</th><th style="width:12%;text-align:center;white-space:nowrap;">塊數上限</th><th style="width:31%;">問號總額度（含真身 1）</th><th style="width:18%;">本隊空白儲備</th></tr>
              </thead>
              <tbody>
                <tr><td><b>🔴 紅軍正規</b>（限 5 支）</td><td style="text-align:center;">1,000</td><td style="text-align:center;">12</td><td>11+塊 <b>1</b>｜6~10塊 <b>2</b>｜≤5塊 <b>3</b></td><td>0 ／ 1 ／ 2 枚</td></tr>
                <tr><td><b>⚫ 紅游擊隊</b>（限 2 支）</td><td style="text-align:center;">300</td><td style="text-align:center;">4</td><td>固定 <b>4 枚</b>（1 真＋3 空）</td><td>固定 <b>3 枚</b></td></tr>
                <tr><td><b>🔵 藍中央軍</b>（限 3 支）</td><td style="text-align:center;">3,000</td><td style="text-align:center;">12</td><td>11+塊 <b>1</b>｜6~10塊 <b>2</b>｜≤5塊 <b>3</b></td><td>0 ／ 1 ／ 2 枚</td></tr>
                <tr><td><b>⚪ 地方軍閥＆保安團</b><br/>（合限 6，保安團限 1）</td><td style="text-align:center;">軍閥 2,500<br/>保安 500</td><td style="text-align:center;">軍閥 12<br/>保安 4</td><td>軍閥 <b>1 ／ 2 ／ 3 枚</b><br/><b>保安團固定 4 枚</b></td><td>軍閥 0／1／2<br/><b>保安固定 3 枚</b></td></tr>
              </tbody>
            </table>
          </div>

          <div class="card green-top">
            <div class="card-title"><span>表四｜三檔位移動力＋地形與江河耗費</span><span class="ct-tag">對齊問號 · 依真實塊數</span></div>
            <table class="ptbl" style="margin-bottom:4px;">
              <thead>
                <tr><th>部隊色系</th><th style="text-align:center;">1～5 塊</th><th style="text-align:center;">6～10 塊</th><th style="text-align:center;">11 塊以上</th><th>特殊修正</th></tr>
              </thead>
              <tbody>
                <tr><td><b>🔴 紅 ／ ⚫ 黑</b></td><td style="text-align:center;"><b>6</b></td><td style="text-align:center;"><b>4</b></td><td style="text-align:center;"><b>3</b></td><td>未整編輜重鎖 <b>2</b></td></tr>
                <tr><td><b>⚪ 白軍閥／保安</b></td><td style="text-align:center;"><b>5</b></td><td style="text-align:center;"><b>3</b></td><td style="text-align:center;"><b>2</b></td><td>保安山地 <b>1 點</b></td></tr>
                <tr><td><b>🔵 藍中央軍</b></td><td style="text-align:center;"><b>4</b></td><td style="text-align:center;"><b>3</b></td><td style="text-align:center;"><b>2</b></td><td>重裝備機動緩慢</td></tr>
              </tbody>
            </table>
            <table class="ptbl">
              <thead>
                <tr><th style="width:43%;">地形或跨河類別</th><th style="width:12%;text-align:center;">無公路</th><th style="width:12%;text-align:center;">沿公路</th><th style="width:33%;">黑游擊／白保安＆特規</th></tr>
              </thead>
              <tbody>
                <tr><td><b>同高程平地（0～3 級非山峰）</b></td><td style="text-align:center;"><b>1 點</b></td><td style="text-align:center;"><b>0.5 點</b></td><td>無路 1 ／ 沿路 <b>0.5 點</b></td></tr>
                <tr><td><b>高度變化（不分上下山）或山峰（4～7 級）</b></td><td style="text-align:center;"><b>2 點</b></td><td style="text-align:center;"><b>1 點</b></td><td><b>無路或沿路一律 1 點！</b></td></tr>
                <tr><td><b>完好橋樑 ／ 普通渡口 ／ {mk('pontoon.png')} 臨時浮橋</b></td><td colspan="3">固定耗 <b>1 點</b>（直接覆蓋地形高程消耗）</td></tr>
                <tr><td><b>★ 封江渡口</b>（長江／金沙江等大江）</td><td colspan="3">藍軍自由 1 點；紅軍須先奪船放上 {mk('boats.png')} <b>已奪渡船</b>始可 1 點通過</td></tr>
                <tr><td><b>{mk('broken_bridge.png')} 斷橋斷渡標記</b>（上限 4 處）</td><td colspan="3"><b>紅藍雙方全面禁行且禁奪船！</b>須先【工兵搶修斷橋／復渡】通車</td></tr>
                <tr><td><b>六大江無橋河段</b>（長/金沙/烏/岷/沱/嘉陵江）</td><td colspan="3"><b>雙方嚴禁無橋跨越！</b></td></tr>
                <tr><td><b>赤水河無橋河段（涉水）</b></td><td colspan="3">每組首次跨過擲 <b>1 顆六面骰</b>（山洪 −1 最低 1；林彪特技直取 6），有效移動力上限重設為<b>「宣告移動力」與「單骰點數」之較小值</b>；超支則該步遭擋！</td></tr>
              </tbody>
            </table>
          </div>

          <div class="card">
            <div class="card-title"><span>迷霧鐵律與真身單獨進駐自動效應速查</span><span class="ct-tag">不翻牌 · 全揭清場 · 清除效應</span></div>
            <div class="rule-bullets">
              • <b>主動暴露唯三時機</b>：① 滿足勝利條件、② 戰鬥、③ 整編工程（行軍進敵格<b>絕不自動翻牌</b>；路過敵偵察兵或民團格自動掛 {mk('intel.png')} 情報）。<br/>
              • <b>同色全揭清場</b>：單隊暴露絕不收空白；唯該色<b>全部存活真身同時暴露</b>才清光該色空白填回各隊儲備（<b>異色絕不受波及</b>；破霧劇本由敵促成全揭即勝！）。<br/>
              • <b>真身單獨進駐（格內無敵明牌真身）</b>：① 驅逐敵偵察兵回預備區；② 藍真身焚毀相鄰紅浮橋；③ 紅真身平毀碉堡、肅清民團，守軍清空時接管並癱瘓機場停飛（不額外計分）。
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 第 2 頁：玩家幫助卡（背面） ==================== -->
    <section class="sheet" id="p2">
      <div class="sheet-hdr">
        <h1>《赤水情報戰》玩家幫助卡（背面）｜三種偵查表・空襲伏擊・整編工程・機場天象計分</h1>
        <span class="sh-sub">第 2 頁／共 4 頁 · 所有非野戰擲骰修正與勝利分一頁查清</span>
      </div>

      <div class="grid-2">
        <!-- 左欄：三種偵查表 ＋ 空襲／黑游擊伏擊／偵察兵 -->
        <div class="col-stack">
          <div class="card red-top">
            <div class="card-title"><span>表五｜三種統一偵查表（紅藍兩骰檢定天象 · 目標 ≥ 9 · 雙六必中！）</span><span class="ct-tag">{mk('intel.png')} {mk('air_recon.png')}</span></div>
            <div class="ladder-row">
              <div class="lad-cell lad-pos"><div class="lad-n">1 敵問號</div><div class="lad-v">＋3</div></div>
              <div class="lad-cell lad-pos"><div class="lad-n">2 敵問號</div><div class="lad-v">＋2</div></div>
              <div class="lad-cell lad-pos"><div class="lad-n">3 敵問號</div><div class="lad-v">＋1</div></div>
              <div class="lad-cell lad-zero"><div class="lad-n">4 敵問號</div><div class="lad-v">0</div></div>
              <div class="lad-cell lad-neg"><div class="lad-n">5 敵問號</div><div class="lad-v">−1</div></div>
              <div class="lad-cell lad-neg"><div class="lad-n">6 敵問號</div><div class="lad-v">−2</div></div>
              <div class="lad-cell lad-neg"><div class="lad-n">7+ 封頂</div><div class="lad-v">−3</div></div>
            </div>
            <table class="ptbl" style="margin-bottom:5px;">
              <thead>
                <tr><th style="width:23.5%;">偵查表別</th><th style="width:29.5%;">合法發動條件</th><th style="width:47%;">共通 ＋ 專屬加減修正</th></tr>
              </thead>
              <tbody>
                <tr><td><b>表一：實兵／情報</b><br/>（行動 4）</td><td>同格敵問號，<b>或</b>全圖任何已掛【情報】敵問號</td><td><b>共通</b>：上列敵問號(＋3~−3) ＋ 同格己算子/真身<b>各＋1</b> ＋ 情報<b>＋2</b> ＋ 己偵察兵<b>＋1</b> ＋ 本省被動<b>＋1</b>／特技<b>＋2</b>／敵奇謀<b>−2</b>。<br/><b>專屬</b>：藍機場 3 格非霧空援 <b>＋1</b>；山霧格 <b>−1</b>。</td></tr>
                <tr><td><b>表二：空軍高空偵照</b><br/>（行動 6-1・藍專屬）</td><td>免同格；運作中五機場 3 格內非山霧格紅問號</td><td>套用上列共通（不含本省被動，不觸發軍閥雙 1）＋ <b>高山(≥4 級) −1</b>（濃霧停飛禁用）。</td></tr>
                <tr><td><b>表三：滲透偵查</b><br/>（行動 7）</td><td>黑游擊隊（紅）或白地方保安團（藍）同格</td><td>套用上列共通 ＋ 地形馴染 <b>＋1</b> 且<b>完全無視山霧 −1！</b></td></tr>
              </tbody>
            </table>
            <table class="ptbl">
              <thead>
                <tr><th style="width:14%;">修正總和</th><th style="width:15%;">結果等級</th><th style="width:47%;">盤面結算（自然 {die(6,'red')}{die(6,'blue')} 保底 11 必中；省外軍閥 {die(1,'red')}{die(1,'blue')} 視同 2 撲空！）</th><th style="width:24%;">主動權結尾</th></tr>
              </thead>
              <tbody>
                <tr><td><b>11 以上</b></td><td><b>精準識破</b></td><td>翻開：<b>真身</b>暴露並查全揭清場；<b>空白</b>撤除由持有方自由歸隊儲備</td><td>真身 <span class="badge b-keep">保權</span><br/>空白 <span class="badge b-vfori">改爭權！</span></td></tr>
                <tr><td><b>9～10</b></td><td><b>查明虛實</b></td><td>翻開查驗（真身暴露並查全揭清場；空白撤除由持有方自由歸隊儲備）</td><td><span class="badge b-vfori">雙方爭權</span></td></tr>
                <tr><td><b>7～8</b></td><td><b>截獲線索</b></td><td>不翻牌；於目標問號掛上 {mk('intel.png')} <b>情報標記</b>（偵查 ＋2 且可遠距掃雷）</td><td><span class="badge b-si">對手奪權</span></td></tr>
                <tr><td><b>6 以下</b></td><td><b>撲空失利</b></td><td>不翻牌；<b>失敗計數立即 ＋1</b>（先加計數再讓對手決定奪權！）</td><td><span class="badge b-si">對手奪權</span></td></tr>
              </tbody>
            </table>
          </div>

          <div class="card blue-top">
            <div class="card-title"><span>表六｜空軍空襲（6-2）・偵察兵（7-1）・黑游擊隊隱密伏擊（7-2）</span><span class="ct-tag">{mk('scout_red.png')} {mk('scout_kmt.png')}</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:22%;">行動項目</th><th style="width:44%;">前置條件與擲骰算式（兩骰檢定動態天象）</th><th style="width:34%;">判定結果與主動權結尾</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>6-2. 空軍空襲轟炸</b><br/>（藍專屬）</td>
                  <td>運作機場 3 格非山霧之<b>已暴露紅軍真身</b>。<br/><b>算式</b>＝兩骰 ＋ 0級平地/盆地(<b>＋1</b>) ＋ 規模(≥6塊<b>＋1</b>／4~5塊<b>0</b>／≤3塊<b>−1</b>)</td>
                  <td><b>≥11</b> 打 2 塊｜<b>9～10</b> 打 1 塊｜<b>≤8</b> 落空（計數＋1）<br/>結尾：<span class="badge b-si">紅方奪權</span></td>
                </tr>
                <tr>
                  <td><b>7-1. 偵察兵佈哨</b><br/>（每方上限 4 枚）</td>
                  <td>距己算子／真身 <b>2 格內</b>，禁疊己偵察兵；滿 4 枚時選 1 舊哨移防。常駐同格偵查 <b>＋1</b>、敵過境自動掛情報；敵明牌真身獨駐驅逐回預備區。</td>
                  <td>格內無敵問號：<span class="badge b-keep">保留主動權</span><br/>格內有敵問號：全掛情報 <span class="badge b-si">對手奪權</span></td>
                </tr>
                <tr>
                  <td><b>7-2. 黑游擊伏擊</b><br/>（紅專屬・免亮牌）</td>
                  <td>存活黑游擊同格伏擊：<b>甲、暴露藍真身</b> 或 <b>乙、掛情報藍問號</b>。<br/><b>算式</b>＝兩骰 ＋ 高山≥4級(<b>＋2</b>) ＋（僅甲：敵移≤2 加<b>＋2</b>）</td>
                  <td><b>對真身</b>：<b>≥12</b> 打 2｜<b>9~11</b> 打 1｜≤8 計數＋1<br/><b>對情報問號</b>：<b>≥9</b> 逼翻（<b>≥11</b> 真身再打 1）<br/>結尾：<span class="badge b-vfori">一律雙方爭權</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右欄：整編 10 項＆亮牌宣告門檻 ＋ 五大機場、動態天象、完整計分總表 -->
        <div class="col-stack">
          <div class="card green-top">
            <div class="card-title"><span>表七｜【3. 整編／會合】全 10 項與【8. 亮牌宣告】門檻速查</span><span class="ct-tag">{mk('boats.png')} {mk('broken_bridge.png')} {mk('pontoon.png')} {mk('fort.png')} {mk('recruited_town.png')} {mk('zhaxi.png')}</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:27%;">項目（除增援皆亮牌）</th><th style="width:53%;">條件、擲骰修正與效果</th><th style="width:20%;">結尾</th></tr>
              </thead>
              <tbody>
                <tr><td><b>3-1 拆分 ／ 3-2 合併</b></td><td><b>拆</b>：≥2 塊、總隊＜8、該色未滿編、非保安團；自由拆 1~（塊−1），新隊滿額儲備。<b>合</b>：同格同色皆亮牌自由撥塊，歸零撤編移將領。</td><td><span class="badge b-vfori">雙方爭權</span></td></tr>
                <tr><td><b>3-3 奇襲奪船</b>（紅）</td><td>相鄰完好未奪★封江渡口：兩骰（天象）＋ 先鋒(林/羅/陳)<b>＋1</b> − 民團<b>1</b> − 江防(潘/廖)<b>2</b> <b>≥ 6</b> 放【已奪渡船】！</td><td>成 <span class="badge b-si">奪權</span><br/>敗 <span class="badge b-hand">交權</span></td></tr>
                <tr><td><b>3-4 扎西整編</b>（紅）</td><td>紅軍於 1206 扎西亮牌：永久卸除全軍【大搬家輜重】恢復輕裝三檔移動力！（火燒輜重則全紅暴露換輕裝，免扣分）</td><td><span class="badge b-si">藍奪權</span></td></tr>
                <tr><td><b>3-5 破壞橋渡</b>（上限 4）</td><td>相鄰完好橋渡、無敵真身、全圖斷橋＜4：同步焚渡船放【斷橋斷渡】全面禁行！</td><td><span class="badge b-si">對手奪權</span></td></tr>
                <tr><td><b>3-6 工兵搶修斷橋</b></td><td>相鄰斷橋、無敵真身：兩骰（天象・適用改 6）<b>赤水河或陳賡 ≥ 6</b>／<b>六大江 ≥ 8</b> 撤除斷橋！</td><td>成 <span class="badge b-si">奪權</span><br/>敗 <span class="badge b-hand">交權</span></td></tr>
                <tr><td><b>3-7 臨時浮橋</b>（上限 3）</td><td><b>架設</b>（紅相鄰無橋赤水河，跨改 1 點免單骰）；<b>拆除</b>（雙方相鄰浮橋）。</td><td>架 <span class="badge b-si">奪權</span><br/>拆 <span class="badge b-keep">保權</span></td></tr>
                <tr><td><b>3-8 永久碉堡</b>（藍限 6）</td><td>無紅軍之城鎮／關隘築碉（野戰首輪守軍掩護 −1，純戰術防禦不額外計分）！</td><td><span class="badge b-si">紅奪權</span></td></tr>
                <tr><td><b>3-9 城鎮擴紅／整補</b></td><td>本局未整補且無敵軍之具名城鎮，未滿編時 <b>＋1 塊</b>（每城每局限 1 次）。</td><td><span class="badge b-si">對手奪權</span></td></tr>
                <tr><td><b>3-10 調用劇本增援</b></td><td>部隊增援擲兩骰（天象・適用改 6）：<b>≥ 7</b> 隱蔽滿額進場（免扣分）；≤6 交權可重試。指揮部事件免骰給奪權。</td><td>成 <span class="badge b-si">奪權</span><br/>敗 <span class="badge b-hand">交權</span></td></tr>
                <tr><td><b>8. 亮牌宣告（劇本目標）</b></td><td>為滿足劇本專屬地圖勝利條件（指定縱隊抵達、重兵集結木塊數、控制目標要點）於目標格主動暴露真身並檢核終局！</td><td><span class="badge b-si">對手奪權</span></td></tr>
              </tbody>
            </table>
          </div>

          <div class="card brass-top">
            <div class="card-title"><span>表八｜五大機場守軍、動態天象、極簡戰損計分與統帥斬首</span><span class="ct-tag">{mk('garrison.png')} {mk('airbase_paralyzed.png')} {mk('weather_fog.png')} {mk('weather_flood.png')}</span></div>
            <div class="note-strip" style="margin-top:0;margin-bottom:5px;">
              <b>五大機場守軍</b>：重慶／貴陽／昆明 <b>3 塊藍</b>、瀘州／宜賓 <b>2 塊藍</b>（明牌不動、首輪城防 −1、<b>不計入戰損分數</b>）。紅明牌打光守軍並<b>留駐該城</b>始癱瘓機場停飛，離城或蓋牌即復飛！<br/>
              <b>動態天象（凡戰略雙骰自然開出）</b>：{die(1,'red')}{die(1,'blue')} <b>黔北濃霧停飛</b>（至下次易手放晴）；{die(6,'red')}{die(6,'blue')} <b>赤水山洪</b>（下次涉水 −1 並沖毀 1 座浮橋）。
            </div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:29%;">極簡計分與統帥斬首鐵律</th><th style="width:15%;text-align:center;">分值／結果</th><th style="width:56%;">精確判定規則（一骰兩用免多擲骰！）</th></tr>
              </thead>
              <tbody>
                <tr><td><b>移除對方縱隊表木塊</b></td><td style="text-align:center;"><b>＋1 分／塊</b></td><td>僅計算自<b>敵方縱隊表</b>移除之木塊（機場城市守軍不計分；非積分型劇本依劇本專屬條件決勝）。</td></tr>
                <tr><td><b>一骰兩用將領戰死</b></td><td style="text-align:center;"><b>＋2 分</b></td><td>最後 1 塊移除時比對當次紅藍原骰：<b>攻方顏色骰 ＞ 守方顏色骰</b> ➔ 實際提供修正的 <b>1 位指揮將領戰死</b>；平手或守方骰大則逃走不加分（同隊餘將一律逃走）。</td></tr>
                <tr><td><b>👑 毛澤東／蔣中正覆滅</b></td><td style="text-align:center;"><b>直接獲勝！</b></td><td>凡<b>毛澤東</b>或<b>蔣中正</b>所在縱隊最後 1 塊被移除，<b>無論判定戰死或逃走，敵方當場直接獲勝！</b></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 第 3 頁：實體三區山地梯隊野戰戰鬥圖（正面） ==================== -->
    <section class="sheet battle-board-sheet" id="p3">
      <div>
        <div class="sheet-hdr" style="margin-bottom:6px;">
          <h1>《赤水情報戰》實體三區山地梯隊野戰戰鬥圖（開戰直接擺放兵力木塊與將領！）</h1>
          <span class="sh-sub">第 3 頁／共 4 頁 · 每 1～3 顆木塊編成 1 支梯隊 · 戰後雙方爭權</span>
        </div>

        <!-- 頂部三軌：輪次軌・單輪流程・致命重創脫離罰值軌 -->
        <div class="bb-top-tracks">
          <div class="bb-track-box">
            <div class="bb-track-lbl"><span>{mk('battle_round.png')} 交戰輪次軌（放標記追蹤）</span><span>山霧格第 2 輪止！</span></div>
            <div class="round-pills">
              <div class="r-pill"><b>第 1 輪</b><span>奇襲先攻<br/>首輪掩護</span></div>
              <div class="r-pill r2"><b>第 2 輪 ★</b><span>暴露友軍<br/>投入遠區</span></div>
              <div class="r-pill"><b>第 3 輪</b><span>最終輪<br/>（山霧不打）</span></div>
            </div>
          </div>

          <div class="bb-track-box">
            <div class="bb-track-lbl"><span>每輪標準執行順序（完整戰鬥表見背面第 4 頁）</span><span>{mk('cover.png')}</span></div>
            <div class="phase-pills">
              <div class="ph-step">① 雙方同步開火<br/>（奇襲首輪攻先）</div>
              <span class="ph-arr">→</span>
              <div class="ph-step">② 紅近戰穿插<br/>（手榴彈可選）</div>
              <span class="ph-arr">→</span>
              <div class="ph-step">③ 慢速先動機動<br/>＆ 掛山地掩護</div>
              <span class="ph-arr">→</span>
              <div class="ph-step">④ 脫離檢定<br/>或 消耗迴避</div>
            </div>
          </div>

          <div class="bb-track-box">
            <div class="bb-track-lbl"><span>{mk('crit_damage.png')} 致命重創累計脫離罰值軌</span><span>每中 1 次 −2</span></div>
            <div class="crit-tracks">
              <div class="crit-row"><span class="crit-lbl red">🔴 紅軍受創</span><div class="crit-cell">0</div><div class="crit-cell">−2</div><div class="crit-cell">−4</div><div class="crit-cell">−6</div></div>
              <div class="crit-row"><span class="crit-lbl blue">🔵 藍軍受創</span><div class="crit-cell">0</div><div class="crit-cell">−2</div><div class="crit-cell">−4</div><div class="crit-cell">−6</div></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 三大實體作戰區：遠區 0 | 近區 1 | 貼近區 2 -->
      <div class="bb-zones">
        <!-- 遠區（0） -->
        <div class="bb-zone z0">
          <div class="bb-zone-hdr">
            <b>遠區（區號 0）</b>
            <span>遠距對射 · 旗艦預設區</span>
          </div>
          <div class="bb-side-box red-side">
            <div class="bb-side-top"><span>🔴 紅方遠區梯隊區</span><span>正常開局 ／ 第 2 輪友軍馳援進場</span></div>
            <div class="ech-slots">
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>★ 紅旗艦梯隊</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊・將領・掩護標記</div>
              </div>
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>紅第 2／馳援梯隊</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">第 2 輪同格暴露友軍投入此區</div>
              </div>
            </div>
            <div class="bb-side-note">🛡 <b>前衛遮蔽線</b>：紅方在近區／貼近區有存活梯隊時，藍軍禁直擊本區紅旗艦！全軍皆在遠區脫離 <b>＋2</b>！</div>
          </div>
          <div class="bb-side-box blue-side">
            <div class="bb-side-top"><span>🔵 藍方遠區梯隊區</span><span>★ 藍中央極遠／遠距重火器 ＋1</span></div>
            <div class="ech-slots">
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>★ 藍旗艦梯隊</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊・將領・掩護標記</div>
              </div>
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>藍第 2／馳援梯隊</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">機場警備守軍<br/>固定駐守原區不退</div>
              </div>
            </div>
            <div class="bb-side-note">🛡 <b>前衛遮蔽線</b>：藍方在近區／貼近區有存活梯隊時，紅軍禁直擊本區藍旗艦！耗迴避可先撤走本區 1 梯隊！</div>
          </div>
        </div>

        <!-- 近區（1） -->
        <div class="bb-zone z1">
          <div class="bb-zone-hdr">
            <b>近區（區號 1）</b>
            <span>中距拉鋸 · 前衛遮蔽線</span>
          </div>
          <div class="bb-side-box red-side">
            <div class="bb-side-top"><span>🔴 紅方近區梯隊區</span><span>遭藍奇襲時紅開局落入此區</span></div>
            <div class="ech-slots">
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>紅前衛梯隊甲</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊與山地掩護標記</div>
              </div>
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>紅前衛梯隊乙</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊與山地掩護標記</div>
              </div>
            </div>
            <div class="bb-side-note">💣 <b>先鋒穿插</b>：林彪／彭德懷／陳賡／羅炳輝率領之未開掩護紅正規，於本區即可發動每戰 1 次手榴彈穿插！</div>
          </div>
          <div class="bb-side-box blue-side">
            <div class="bb-side-top"><span>🔵 藍方近區梯隊區</span><span>遭紅奇襲時藍開局落入此區</span></div>
            <div class="ech-slots">
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>藍前衛梯隊甲</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊與山地掩護標記</div>
              </div>
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>藍前衛梯隊乙</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊與山地掩護標記</div>
              </div>
            </div>
            <div class="bb-side-note">★ 藍中央軍於本區射擊紅遠區（和 1）仍享重火器 <b>＋1</b>；且藍方於本區壓迫可令紅軍脫離檢定 <b>−1</b>！</div>
          </div>
        </div>

        <!-- 貼近區（2） -->
        <div class="bb-zone z2">
          <div class="bb-zone-hdr">
            <b>貼近區（區號 2）</b>
            <span>白刃肉搏 · 3 骰取高 2</span>
          </div>
          <div class="bb-side-box red-side">
            <div class="bb-side-top"><span>🔴 紅方貼近突擊區</span><span>💣 手榴彈穿插主場（無視掩護）</span></div>
            <div class="ech-slots">
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>紅突擊梯隊甲</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">手榴彈：兩骰＋慢速 10打1／11+打2</div>
              </div>
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>紅突擊梯隊乙</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">貼近對決 3 骰取高 2 顆！</div>
              </div>
            </div>
            <div class="bb-side-note">⚔ <b>貼近肉搏</b>：敵我同處貼近區（2＋2＝4）改擲 <b>3 骰取高 2 顆</b>！紅軍貼身壓制最易打出 12+ 與致命重創！</div>
          </div>
          <div class="bb-side-box blue-side">
            <div class="bb-side-top"><span>🔵 藍方貼近肉搏區</span><span>藍失去遠距重火器 ＋1</span></div>
            <div class="ech-slots">
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>藍貼近梯隊甲</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">貼近對決 3 骰取高 2 顆！</div>
              </div>
              <div class="ech-slot">
                <div class="ech-slot-lbl"><span>藍貼近梯隊乙</span><span>最多 3 塊</span></div>
                <div class="ech-cube-guides"><div class="cube-guide"></div><div class="cube-guide"></div><div class="cube-guide"></div></div>
                <div class="ech-slot-foot">置放木塊與山地掩護標記</div>
              </div>
            </div>
            <div class="bb-side-note">⚠ <b>慢速大靶</b>：移動力 3 之部隊在近距／貼近區遭敵射擊 <b>＋1</b>（移動力 ≤2 全射程皆 ＋1）！</div>
          </div>
        </div>
      </div>

      <!-- 底邊：射程骰法速查帶 ＋ 1:1 實體校準尺 -->
      <div class="bb-bottom-bar">
        <div>
          四段射程：<b>極遠（遠↔遠）</b>3 骰取低 2 ｜ <b>遠距（遠↔近）</b>2 骰 ｜ <b>近距（近↔近／涉貼近）</b>2 骰 ｜ <b>貼近（貼近↔貼近）</b>3 骰取高 2<br/>
          ◆　<b>統一門檻：9～11 打 1 塊 ｜ 12+ 打 2 塊 ｜ 雙 6 或 14+ 致命重創再 ＋1 塊＆敵脫離 −2！</b>
        </div>
        <div class="scale-ruler">
          <span>1:1 比例尺（30 毫米）</span>
          <div class="ruler-bar"></div>
        </div>
      </div>
    </section>

    <!-- ==================== 第 4 頁：三區山地野戰完整戰鬥表（戰鬥圖背面） ==================== -->
    <section class="sheet" id="p4">
      <div class="sheet-hdr">
        <h1>《赤水情報戰》三區山地野戰全套戰鬥判定表（戰鬥圖背面）｜表甲至表戊一頁全收</h1>
        <span class="sh-sub">第 4 頁／共 4 頁 · 配合第 3 頁實體戰鬥圖直接使用</span>
      </div>

      <div class="grid-battle-back">
        <!-- 左欄：開戰奇襲準備 ＋ 戰鬥表甲（3x3 射程矩陣） ＋ 戰鬥表丙（傷害重創） ＋ 戰鬥表丁（手榴彈穿插） -->
        <div class="col-stack">
          <div class="card green-top">
            <div class="card-title"><span>開戰準備、奇襲先攻檢定與前衛遮蔽規則</span><span class="ct-tag">雙方明牌同格 · 最多 3 輪（山霧 2 輪）</span></div>
            <div class="p4-bullets">
              • <b>編梯隊與旗艦</b>：每 <b>1～3 塊</b>編 1 梯隊（例：8 塊＝3＋3＋2）。第 1 梯隊為<b>旗艦</b>（載將領戰術；覆滅自動轉移予最大存活梯隊）。<br/>
              • <b>🛡 前衛遮蔽線</b>：己方在近區／貼近區尚有存活梯隊時，敵方<b>嚴禁點名射擊</b>己方遠區旗艦！<br/>
              • <b>首輪掩護</b>：關隘 ＋1、機場城防 ＋1、國軍永久碉堡 ＋1（地形工事封頂 <b>2</b>）；周渾元／何鍵築碉首輪直設 <b>2</b>（奇襲時全數歸零！）。<br/>
              • <b>★ 奇襲先攻</b>：當 <b>攻方移動力 ＞ 守方</b> 且 <b>攻方木塊數 ≤ 守方</b>，攻方擲單骰 <b>5～6</b> 成功 ➔ ① 守方失全部首輪掩護；② 守方被迫落入<b>近區（1）</b>；③ 第 1 輪改由<b>攻方先開火扣敵血，存活守軍始還擊</b>！
            </div>
          </div>

          <div class="card red-top">
            <div class="card-title"><span>戰鬥表甲｜3×3 四段射程擲骰交叉速查矩陣</span><span class="ct-tag">免心算，直接交叉查骰法！</span></div>
            <table class="rmat">
              <thead>
                <tr><th style="width:18%;">開火 ＼ 目標</th><th style="width:27.33%;">目標在 遠區（0）</th><th style="width:27.33%;">目標在 近區（1）</th><th style="width:27.34%;">目標在 貼近區（2）</th></tr>
              </thead>
              <tbody>
                <tr>
                  <th>開火在 遠區（0）</th>
                  <td class="rm-ext"><b>極遠射程（和 0）</b><br/><b>3 骰取低 2 顆</b> {die(2,'red')}{die(4,'blue')}{die(6,'red',True)}<br/><i>藍中央重火器 ＋1</i></td>
                  <td class="rm-lng"><b>遠距射程（和 1）</b><br/><b>正常 2 顆六面骰</b> {die(3,'red')}{die(5,'blue')}<br/><i>藍中央重火器 ＋1</i></td>
                  <td class="rm-sht"><b>近距射程（和 2）</b><br/><b>正常 2 顆六面骰</b> {die(4,'red')}{die(5,'blue')}<br/><i>移 3 目標變慢速大靶 ＋1</i></td>
                </tr>
                <tr>
                  <th>開火在 近區（1）</th>
                  <td class="rm-lng"><b>遠距射程（和 1）</b><br/><b>正常 2 顆六面骰</b> {die(3,'red')}{die(5,'blue')}<br/><i>藍中央重火器 ＋1</i></td>
                  <td class="rm-sht"><b>近距射程（和 2）</b><br/><b>正常 2 顆六面骰</b> {die(4,'red')}{die(5,'blue')}<br/><i>移 3 目標變慢速大靶 ＋1</i></td>
                  <td class="rm-sht"><b>近距射程（和 3）</b><br/><b>正常 2 顆六面骰</b> {die(4,'red')}{die(5,'blue')}<br/><i>移 3 目標變慢速大靶 ＋1</i></td>
                </tr>
                <tr>
                  <th>開火在 貼近（2）</th>
                  <td class="rm-sht"><b>近距射程（和 2）</b><br/><b>正常 2 顆六面骰</b> {die(4,'red')}{die(5,'blue')}<br/><i>移 3 目標變慢速大靶 ＋1</i></td>
                  <td class="rm-sht"><b>近距射程（和 3）</b><br/><b>正常 2 顆六面骰</b> {die(4,'red')}{die(5,'blue')}<br/><i>移 3 目標變慢速大靶 ＋1</i></td>
                  <td class="rm-pbk"><b>貼近肉搏（和 4）</b><br/><b>3 骰取高 2 顆</b> {die(2,'red',True)}{die(5,'blue')}{die(6,'red')}<br/><i>白刃決死極易重創！</i></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="card red-top">
            <div class="card-title"><span>戰鬥表丙｜統一傷害與 💥 致命重創判定表</span><span class="ct-tag">四段射程皆套用同一門檻</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:28%;">火力總和 ／ 特殊條件</th><th style="width:19%;text-align:center;">木塊戰損</th><th style="width:53%;">結算與勝利分說明</th></tr>
              </thead>
              <tbody>
                <tr><td><b>8 以下</b></td><td style="text-align:center;"><b>0 塊</b></td><td>未命中。</td></tr>
                <tr><td><b>9 ～ 11</b></td><td style="text-align:center;"><b>打掉 1 塊</b></td><td>自目標梯隊移除 1 顆木塊（溢出不波及他隊）。</td></tr>
                <tr><td><b>12 以上</b></td><td style="text-align:center;"><b>打掉 2 塊</b></td><td>自目標梯隊移除 2 顆木塊。</td></tr>
                <tr><td><b>💥 致命重創</b>（命中且保留 {die(6,'red')}{die(6,'blue')} <b>或</b> 總和 ≥ 14）</td><td style="text-align:center;"><b>再 ＋1 塊！</b></td><td>額外再多打 1 塊，並於正面罰值軌記錄敵方本戰後續脫離 <b>累計 −2</b>！</td></tr>
              </tbody>
            </table>
            <div class="note-strip red">
              <b>極簡戰損與將領戰死</b>：每移除敵縱隊表 1 塊木塊 <b>＋1 分</b>（機場守軍不計分）；移除最後 1 塊時比對原紅藍骰，攻方骰大則指揮將領戰死 <b>＋2 分</b>（毛澤東／蔣中正全滅不論死逃皆敵直接獲勝）！董振堂自動擋 2 塊紅損。
            </div>
          </div>

          <div class="card brass-top">
            <div class="card-title"><span>戰鬥表丁｜💣 紅軍近戰穿插／手榴彈突擊表（可選）</span><span class="ct-tag">完全無視一切掩護與碉堡！</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:60%;">發動資格與擲骰算式（每梯隊每戰限 1 次）</th><th style="width:18%;text-align:center;">突擊總和</th><th style="width:22%;text-align:center;">無視掩護戰損</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td rowspan="3"><b>資格</b>：未開掩護之<b>紅色正規梯隊</b>，位於<b>貼近區（2）</b>（或林／彭／陳／羅率領於<b>近區 1</b>），且國軍有存活梯隊於近／貼近區。<br/><b>算式</b>＝紅藍兩骰 ＋ 敵移動力 ≤2 加 <b>＋2</b>（敵移 3 加 <b>＋1</b>）</td>
                  <td style="text-align:center;"><b>11 以上</b></td><td style="text-align:center;"><b>直打 2 塊！</b></td>
                </tr>
                <tr><td style="text-align:center;"><b>10</b></td><td style="text-align:center;"><b>直打 1 塊！</b></td></tr>
                <tr><td style="text-align:center;"><b>9 以下</b></td><td style="text-align:center;">未成突破（0 塊）</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右欄：戰鬥表乙（十項火力修正表） ＋ 戰鬥表戊（機動、山地掩護、脫離檢定與馳援） -->
        <div class="col-stack">
          <div class="card blue-top">
            <div class="card-title"><span>戰鬥表乙｜十項火力修正完全計算表</span><span class="ct-tag">總和 ＝ 保留兩骰 ＋ 下表各項加減</span></div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:25%;">火力修正項目</th><th style="width:13%;text-align:center;">加減值</th><th style="width:62%;">精確適用條件</th></tr>
              </thead>
              <tbody>
                <tr><td><b>1. 本梯隊現存木塊數</b></td><td style="text-align:center;"><b>＋1 ～ ＋3</b></td><td>開火梯隊目前有幾顆木塊就加幾點。</td></tr>
                <tr><td><b>2. 藍中央遠距重火器</b></td><td style="text-align:center;"><b>＋1</b></td><td>僅限藍中央軍，且落於<b>極遠（和 0）</b>或<b>遠距（和 1）</b>。</td></tr>
                <tr><td><b>3. 黑游擊隊輕武器</b></td><td style="text-align:center;"><b>−1</b></td><td>黑色游擊隊正面野戰開火常駐 −1。</td></tr>
                <tr><td><b>4. 旗艦將領戰術值</b></td><td style="text-align:center;"><b>0 ～ ＋2</b></td><td>僅<b>旗艦梯隊</b>加計該隊主帥戰術值。</td></tr>
                <tr><td><b>5. 白地方軍閥本省作戰</b></td><td style="text-align:center;"><b>＋1</b></td><td>僅白軍閥<b>旗艦梯隊</b>於本省作戰時（王家烈除外）。</td></tr>
                <tr><td><b>6. 慢速大靶目標</b></td><td style="text-align:center;"><b>＋1</b></td><td>敵移 <b>≤ 2</b> 全射程 ＋1；敵移 <b>3</b> 限近距（2~3）或貼近（4）。</td></tr>
                <tr><td><b>7. 標定射界</b></td><td style="text-align:center;"><b>＋1</b></td><td>第 2 輪起連射同一敵梯隊，且該目標上輪<b>未變換區域</b>。</td></tr>
                <tr><td><b>8. 將領猛攻特技</b></td><td style="text-align:center;"><b>＋2</b></td><td>已啟動猛攻特技（如橫刀立馬）套用於旗艦首發開火。</td></tr>
                <tr><td><b>9. 己方山地掩護自射</b></td><td style="text-align:center;"><b>−1</b></td><td>本開火梯隊本輪持有掩護時，自身射擊須扣 −1。</td></tr>
                <tr><td><b>10. 目標掩護／關隘／碉堡／城防</b></td><td style="text-align:center;"><b>−1 或 −2</b></td><td>扣除目標本輪掩護（山地掩護 −1、關隘／碉堡／城防 −1~−2、築碉特技 −2）。</td></tr>
              </tbody>
            </table>
            <div class="note-strip">
              <b>⚠ 省外軍閥保存實力</b>：白色地方軍閥跨省作戰，若該梯隊「保留兩骰」為自然雙 1 {die(1,'red')}{die(1,'blue')}，立即<b>取消該次射擊並擅自後撤 1 區</b>（最低退至遠區）！
            </div>
          </div>

          <div class="card green-top">
            <div class="card-title"><span>戰鬥表戊｜機動順序、山地掩護、脫離檢定與第 2 輪馳援</span><span class="ct-tag">{mk('cover.png')} {mk('evasive.png')}</span></div>
            <div class="p4-bullets" style="margin-bottom:4px;">
              • <b>開火後清掩護</b>：每輪開火（含手榴彈穿插）結算完畢，清除場上所有掩護標記；全殲或打滿輪次則立刻結束野戰。<br/>
              • <b>機動與山地掩護（慢速先動！）</b>：由<b>基礎移動力較慢方</b>先宣告（同速守方先），集體選擇 <b>推進 ＋1 區 ／ 留原區 0 ／ 拉遠 −1 區</b>，並可選掛 {mk('cover.png')} <b>山地掩護</b>（下輪敵射 −1、己自射 −1、禁近戰穿插）。機場守軍固定 0 變動！
            </div>
            <table class="ptbl">
              <thead>
                <tr><th style="width:21%;">脫離方式（守軍不退）</th><th style="width:53%;">執行規則與完整修正公式</th><th style="width:26%;">判定結果</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>甲、擲骰強行脫離</b><br/>{die(4,'red')}{die(5,'blue')} 紅藍兩骰</td>
                  <td><b>脫離總和</b>＝兩骰 ＋ 己方全存活梯隊在<b>遠區（＋2）</b> ＋ 敵有梯隊在<b>近／貼近區（−1）</b> ＋ 己移慢於敵<b>（−1）</b> ＋ 董振堂<b>（＋2）</b> − <b>本戰累計致命重創罰值</b>！</td>
                  <td><b>≥ 9</b>：全隊脫離結束！<br/><b>≤ 8</b>：失敗，續戰下輪！</td>
                </tr>
                <tr>
                  <td><b>乙、消耗 1 枚迴避</b><br/>{mk('evasive.png')}（免擲骰！）</td>
                  <td>• 僅剩 1 梯隊 <b>或</b> 全部存活梯隊皆在遠區（0） ➔ <b>全隊安全撤出結束</b>！<br/>• 尚有多梯隊分布前線、但遠區有梯隊 ➔ <b>先撤走 1 支遠區梯隊，餘隊續戰</b>！</td>
                  <td>必然成功（全撤結束或局部撤遠區 1 隊）！</td>
                </tr>
              </tbody>
            </table>
            <div class="note-strip green">
              <b>★ 第 2 輪友軍馳援</b>：進入第 2 輪開火前，雙方同格最多 <b>1 支</b>其他已暴露存活友軍自動編梯隊投入遠區參戰！<br/>
              <b>🏁 野戰結束結算</b>：離開戰鬥圖 ➔ 檢查同色全揭清場、機場癱瘓與劇本終局條件 ➔ 未終局一律進入 <b>【爭奪主動權（爭權）】</b>！
            </div>
          </div>
        </div>
      </div>
    </section>

  </main>
</body>
</html>
"""

# 1. Strict zero-English-abbreviation check!
visible_text = re.sub(r"<style[\s\S]*?</style>", " ", HTML_CONTENT)
visible_text = re.sub(r"<[^>]+>", " ", visible_text)
forbidden = re.findall(r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|vs)\b", visible_text)
if forbidden:
    raise RuntimeError(f"FORBIDDEN ENGLISH ABBREVIATION FOUND IN PLAYER AID TEXT: {set(forbidden)}")

with open(HTML_OUT, "w", encoding="utf-8") as f:
    f.write(HTML_CONTENT)
print("Generated Player Aid HTML:", HTML_OUT)

# 2. Render exact 4-page Landscape A4 PDF using Chrome Headless!
chrome_bin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
file_url = "file://" + HTML_OUT
cmd = [
    chrome_bin,
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--user-data-dir=/tmp/chishui_chrome_aid",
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
print(f"Generated Player Aid PDF: {PDF_ARCHIVE} ({sz_mb:.2f} MB)")
print(f"Copied Web Player Aid PDF: {PDF_WEB}")
