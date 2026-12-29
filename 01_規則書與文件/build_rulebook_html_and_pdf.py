#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》正式規則書與圖解手冊 — 線上閱讀網頁（rulebook.html）與印刷版手冊生成器
- 自動從 game_data.js 讀取 22 位史實將領與 13 場劇本（#00～#12），確保全線 100% 一致
- 內嵌 8 張高解析專屬圖解與 22 位將領肖像
- 純繁體中文、零英文縮寫、護眼大字（網頁 16px／印刷 ≥10.5pt）
- 支援 Chrome Headless 輸出高解析無雜訊頁碼 A4 印刷版手冊
"""
import os
import re
import json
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

# 1. Load live game_data.js via node for 100% authoritative leaders & scenarios
node_cmd = [
    "node", "-e",
    f'const fs=require("fs");globalThis.window=globalThis;'
    f'eval(fs.readFileSync("{WEB}/game_data.js","utf8"));'
    f'console.log(JSON.stringify({{leaders:globalThis.INTEL_GAME_DATA.leaders,scenarios:globalThis.INTEL_GAME_DATA.scenarios}}));'
]
raw = subprocess.check_output(node_cmd, text=True)
GDATA = json.loads(raw)
LEADERS = GDATA["leaders"]
SCENARIOS = GDATA["scenarios"]

def esc(s):
    return html.escape(str(s or ""))

def render_leader_cards(side):
    cards = []
    for name, ld in LEADERS.items():
        if ld.get("side") != side:
            continue
        tac = ld.get("tac", 0)
        tac_str = f"＋{tac}" if tac > 0 else (f"－{abs(tac)}" if tac < 0 else "0")
        uses = ld.get("uses", 1)
        prov = ld.get("prov") or ""
        prov_badge = f" · 省籍{prov}" if prov else ""
        img = ld.get("img", "")
        img_url = f"assets/portraits/{img}?v=1.0"
        cls = "leader-card red" if side == "red" else "leader-card blue"
        cards.append(f"""
        <div class="{cls}">
          <img class="leader-pic" src="{esc(img_url)}" alt="{esc(name)}" />
          <div class="leader-info">
            <div class="leader-top">
              <span class="leader-name">{esc(name)}</span>
              <span class="leader-meta">{esc(ld.get('role',''))}｜戰術 {tac_str}｜可用 {uses} 次{esc(prov_badge)}</span>
            </div>
            <div class="leader-skill"><b>【{esc(ld.get('skillName',''))}】</b>{esc(ld.get('desc',''))}</div>
          </div>
        </div>""")
    return "\n".join(cards)

def render_scenario_rows():
    rows = []
    for sc in SCENARIOS:
        num = sc["num"]
        code = sc["code"]
        title = sc["title"]
        date = sc["date"]
        scale = sc.get("scaleTag", "")
        focus = sc.get("theaterFocus", "")
        init_side = "紅方先手" if sc.get("structured", {}).get("initialInitiative") == "red" else "藍方先手"
        rows.append(f"""
        <tr>
          <td style="text-align:center;font-weight:700;white-space:nowrap;">{esc(code)}</td>
          <td><b>{esc(title)}</b><div class="sc-sub">{esc(focus)}</div></td>
          <td style="white-space:nowrap;">{esc(date)}</td>
          <td style="text-align:center;white-space:nowrap;">{esc(scale)}</td>
          <td style="text-align:center;white-space:nowrap;">{init_side}</td>
        </tr>""")
    return "\n".join(rows)

def render_css_die(val, color="red"):
    return f'<span class="die-chip {color}">{val}</span>'

PDF_DL_HREF = "docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%AD%A3%E5%BC%8F%E8%A6%8F%E5%89%87%E6%9B%B8%E8%88%87%E5%9C%96%E8%A7%A3%E6%89%8B%E5%86%8A.pdf?v=2.7"

HTML_CONTENT = f"""<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>《赤水情報戰》正式規則書與圖解手冊</title>
  <link rel="icon" type="image/png" href="assets/icon-192.png?v=1.0" />
  <style>
    :root {{
      --bg: #f6efe2;
      --paper: #fffcf6;
      --ink: #241a12;
      --muted: #655544;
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
      transition: transform 0.12s, background 0.15s;
    }}
    .nav-btn:hover {{ background: rgba(244, 210, 139, 0.2); transform: translateY(-1px); }}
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

    /* Quick Jump TOC strip on web */
    .web-toc-bar {{
      background: #efe4cf;
      border-bottom: 1px solid var(--border);
      padding: 8px 18px;
      display: flex;
      gap: 8px;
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
      background: rgba(255, 252, 246, 0.85);
      border: 1px solid var(--border);
    }}
    .web-toc-bar a:hover {{
      background: var(--brass-soft);
      border-color: var(--brass);
    }}

    /* Main Document Container */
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
      padding: 36px 38px 32px;
      box-shadow: 0 10px 30px rgba(40, 28, 16, 0.12);
      margin-bottom: 28px;
      position: relative;
      overflow: hidden;
    }}
    .cover-top {{
      background: linear-gradient(135deg, #2d1e12, #462c1a);
      color: #fbe6b8;
      border: 2px solid var(--brass);
      border-radius: 12px;
      padding: 26px 28px;
      display: flex;
      align-items: center;
      gap: 22px;
      margin-bottom: 22px;
    }}
    .cover-crest {{
      width: 92px;
      height: 92px;
      border-radius: 16px;
      border: 3px solid #f4d28b;
      flex-shrink: 0;
    }}
    .cover-title {{
      margin: 0;
      font-family: "Songti TC", "Noto Serif TC", Georgia, serif;
      font-size: 38px;
      letter-spacing: 3px;
      line-height: 1.2;
      color: #fce4ae;
    }}
    .cover-subtitle {{
      margin: 8px 0 0;
      font-size: 16.5px;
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
      padding: 14px 18px;
      margin-bottom: 20px;
      font-size: 15.5px;
    }}
    .cover-toc-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px 18px;
      margin-top: 14px;
    }}
    .toc-item {{
      display: flex;
      align-items: baseline;
      gap: 10px;
      padding: 8px 12px;
      background: #faf5ea;
      border: 1px solid var(--border);
      border-radius: 8px;
      text-decoration: none;
      color: var(--ink);
    }}
    .toc-num {{
      font-weight: 800;
      color: var(--red);
      white-space: nowrap;
      font-size: 14.5px;
    }}
    .toc-title {{
      font-weight: 700;
      font-size: 15px;
    }}

    /* Chapter Cards */
    .chapter {{
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 28px 34px;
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
      font-size: 24px;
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
      margin: 14px 0 6px;
      font-size: 16.5px;
      color: var(--blue);
    }}
    p {{ margin: 8px 0 12px; }}
    ul, ol {{ margin: 6px 0 14px; padding-left: 24px; }}
    li {{ margin-bottom: 7px; }}

    /* Figures */
    .fig-box {{
      margin: 18px 0 22px;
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

    /* Callouts */
    .callout {{
      margin: 14px 0;
      padding: 12px 16px;
      border-radius: 10px;
      border: 1.5px solid var(--brass);
      background: var(--brass-soft);
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .callout.red {{
      background: var(--red-soft);
      border-color: #d6857f;
    }}
    .callout.blue {{
      background: var(--blue-soft);
      border-color: #8ab0da;
    }}
    .callout.green {{
      background: var(--green-soft);
      border-color: #7ec29b;
    }}
    .callout-title {{
      font-weight: 800;
      margin-bottom: 4px;
      font-size: 16px;
    }}

    /* Tables */
    table.rtbl {{
      width: 100%;
      border-collapse: collapse;
      margin: 12px 0 18px;
      font-size: 14.8px;
      line-height: 1.6;
    }}
    table.rtbl th {{
      background: #3a291a;
      color: #fce5b4;
      font-weight: 800;
      padding: 9px 10px;
      border: 1px solid #5c432c;
      text-align: left;
    }}
    table.rtbl td {{
      padding: 8px 10px;
      border: 1px solid var(--border);
      vertical-align: top;
      background: #fffdf9;
    }}
    table.rtbl tr:nth-child(even) td {{
      background: #faf4e8;
    }}
    table.rtbl tr {{
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .sc-sub {{
      font-size: 13px;
      color: var(--muted);
      margin-top: 2px;
    }}

    /* Action cards */
    .action-grid {{
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
      margin: 12px 0;
    }}
    .action-card {{
      border: 1.5px solid var(--border);
      border-left: 5px solid var(--brass);
      border-radius: 10px;
      padding: 11px 15px;
      background: #fffdf8;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .action-card.move-hl {{ border-left-color: var(--red); background: #fff9f7; }}
    .action-card.flip-hl {{ border-left-color: var(--blue); background: #f8fbff; }}
    .action-hdr {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 5px;
    }}
    .action-name {{
      font-size: 17px;
      font-weight: 800;
      color: var(--dark);
    }}
    .end-tag {{
      font-size: 12.8px;
      font-weight: 800;
      padding: 2px 9px;
      border-radius: 999px;
    }}
    .end-keep {{ background: var(--green-soft); color: var(--green); border: 1px solid #82c29d; }}
    .end-handover {{ background: var(--red-soft); color: var(--red); border: 1px solid #dd948e; }}
    .end-si {{ background: var(--brass-soft); color: #8c5a0a; border: 1px solid #d7ad53; }}
    .end-vfori {{ background: var(--blue-soft); color: var(--blue); border: 1px solid #8eb3db; }}

    /* Leaders Grid */
    .leaders-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin: 12px 0 18px;
    }}
    .leader-card {{
      display: flex;
      gap: 10px;
      padding: 9px 10px;
      border-radius: 10px;
      border: 1.5px solid var(--border);
      background: #fffdf8;
      align-items: flex-start;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .leader-card.red {{ border-left: 5px solid var(--red); }}
    .leader-card.blue {{ border-left: 5px solid var(--blue); }}
    .leader-pic {{
      width: 58px;
      height: 58px;
      border-radius: 8px;
      object-fit: cover;
      object-position: top;
      border: 2px solid var(--brass);
      flex-shrink: 0;
    }}
    .leader-top {{
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      margin-bottom: 3px;
    }}
    .leader-name {{
      font-weight: 800;
      font-size: 16px;
      color: var(--dark);
    }}
    .leader-meta {{
      font-size: 12.5px;
      color: var(--muted);
      font-weight: 700;
    }}
    .leader-skill {{
      font-size: 13.5px;
      line-height: 1.5;
      color: var(--ink);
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
    }}
    .die-chip.red {{ background: #b12720; }}
    .die-chip.blue {{ background: #1e5094; }}

    /* Responsive Mobile */
    @media (max-width: 720px) {{
      .book-wrap {{ padding: 0 10px; margin-top: 12px; }}
      .cover-sheet, .chapter {{ padding: 18px 16px; }}
      .cover-top {{ flex-direction: column; text-align: center; padding: 18px; }}
      .cover-title {{ font-size: 28px; }}
      .cover-toc-grid, .leaders-grid, .quick-grid {{ grid-template-columns: 1fr; }}
      table.rtbl {{ font-size: 13.5px; }}
    }}

    /* ================= A4 PRINT PRODUCTION STYLESHEET ================= */
    @page {{
      size: A4 portrait;
      margin: 13mm 12mm 15mm 12mm;
      @bottom-center {{
        content: "《赤水情報戰》正式規則書與圖解手冊　｜　第 " counter(page) " 頁 ／ 共 " counter(pages) " 頁";
        font-family: "PingFang TC", "STHeiti", sans-serif;
        font-size: 8.5pt;
        color: #6b5946;
      }}
    }}
    @page :first {{
      @bottom-center {{ content: none; }}
    }}
    @media print {{
      body {{
        background: #ffffff;
        font-size: 10.6pt;
        line-height: 1.62;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }}
      .web-topbar, .web-toc-bar {{ display: none !important; }}
      .book-wrap {{
        max-width: none;
        margin: 0;
        padding: 0;
      }}
      .cover-sheet {{
        box-shadow: none;
        margin: 0;
        padding: 16px 20px;
        height: 266mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        break-after: page;
        page-break-after: always;
      }}
      .cover-top {{
        padding: 14px 18px;
        gap: 16px;
        margin-bottom: 10px;
      }}
      .cover-crest {{ width: 68px; height: 68px; border-radius: 12px; }}
      .cover-title {{ font-size: 25pt; letter-spacing: 2px; }}
      .cover-subtitle {{ font-size: 10.5pt; margin-top: 4px; }}
      .cover-version {{ font-size: 9pt; margin-top: 6px; padding: 2px 10px; }}
      .cover-intro {{ padding: 9px 12px; margin-bottom: 10px; font-size: 10pt; line-height: 1.52; }}
      .cover-sheet .fig-box {{ margin: 6px 0 8px; padding: 6px; }}
      .cover-sheet .fig-box img {{ max-height: 82mm; width: auto; max-width: 100%; margin: 0 auto; }}
      .cover-toc-grid {{ gap: 6px 12px; margin-top: 6px; }}
      .toc-item {{ padding: 5px 10px; }}
      .toc-num {{ font-size: 9.8pt; }}
      .toc-title {{ font-size: 9.8pt; }}
      .chapter {{
        box-shadow: none;
        border: 1px solid #d5c4a3;
        padding: 12px 16px;
        margin: 0 0 10px;
        break-before: page;
        page-break-before: always;
      }}
      #ch2 .fig-box img {{ max-height: 92mm; width: auto; max-width: 100%; margin: 0 auto; }}
      #ch3 .fig-box img {{ max-height: 92mm; width: auto; max-width: 100%; margin: 0 auto; }}
      #ch3 .callout {{ padding: 7px 11px; margin: 7px 0; font-size: 9.8pt; line-height: 1.46; }}
      #ch3 .callout-title {{ font-size: 10.4pt; margin-bottom: 2px; }}
      #ch5 .fig-box img {{ max-height: 70mm; width: auto; max-width: 100%; margin: 0 auto; }}
      #ch7 .fig-box {{ margin: 5px 0 6px; padding: 5px; }}
      #ch7 .fig-box img {{ max-height: 67mm; width: auto; max-width: 100%; margin: 0 auto; }}
      #ch2 table.rtbl, #ch5 table.rtbl {{ font-size: 9.5pt; line-height: 1.4; margin: 5px 0 8px; }}
      #ch2 table.rtbl th, #ch2 table.rtbl td, #ch5 table.rtbl th, #ch5 table.rtbl td {{ padding: 3.8px 6px; }}
      #ch7 ul {{ margin: 2px 0 5px; }}
      #ch7 li {{ font-size: 9.8pt; margin-bottom: 2px; line-height: 1.43; }}
      #ch7 h3 {{ margin: 6px 0 3px; font-size: 11.4pt; }}
      .chapter.no-break-before {{
        break-before: auto;
        page-break-before: auto;
      }}
      h2.chap-hdr {{
        font-size: 15.5pt;
        padding: 7px 12px;
        margin: 0 0 10px;
      }}
      h3 {{
        font-size: 12.2pt;
        margin: 12px 0 6px;
        break-after: avoid;
        page-break-after: avoid;
      }}
      h4 {{
        font-size: 11pt;
        margin: 9px 0 4px;
        break-after: avoid;
        page-break-after: avoid;
      }}
      p {{ margin: 5px 0 8px; }}
      ul, ol {{ margin: 4px 0 8px; }}
      li {{ margin-bottom: 4px; }}
      .fig-box {{
        margin: 10px 0 12px;
        padding: 7px;
      }}
      .fig-cap {{ font-size: 9.5pt; margin-top: 5px; }}
      table.rtbl {{ font-size: 9.8pt; line-height: 1.48; margin: 8px 0 12px; }}
      table.rtbl th, table.rtbl td {{ padding: 5.5px 7px; }}
      .action-card {{ padding: 7px 11px; }}
      .action-name {{ font-size: 11.2pt; }}
      .leader-card {{ padding: 6px 8px; }}
      .leader-pic {{ width: 44px; height: 44px; }}
      .leader-name {{ font-size: 11pt; }}
      .leader-meta {{ font-size: 8.8pt; }}
      .leader-skill {{ font-size: 9.2pt; line-height: 1.42; }}
      .quick-box {{ font-size: 9.5pt; line-height: 1.45; padding: 8px 10px; }}
      .quick-box h4 {{ font-size: 10.8pt; }}
    }}
  </style>
</head>
<body>

  <!-- 網站置頂導覽列（列印時自動隱藏） -->
  <header class="web-topbar">
    <div class="web-brand">
      <img src="assets/icon-192.png?v=1.0" alt="赤水情報戰" />
      <span>《赤水情報戰》正式規則書與圖解手冊</span>
    </div>
    <div class="web-actions">
      <a class="nav-btn primary" href="{PDF_DL_HREF}" download="赤水情報戰_正式規則書與圖解手冊.pdf">⬇ 下載正式規則書手冊（可列印保存）</a>
      <a class="nav-btn brass" href="index.html">⚔ 返回線上戰場遊玩</a>
    </div>
  </header>

  <nav class="web-toc-bar" aria-label="規則書章節快速導覽">
    <a href="#ch1">一、配件與開局</a>
    <a href="#ch2">二、地形與渡口</a>
    <a href="#ch3">三、主動權與鐵律</a>
    <a href="#ch4">四、九大行動詳解</a>
    <a href="#ch5">五、三種偵查表</a>
    <a href="#ch6">六、三區山地野戰</a>
    <a href="#ch7">七、戰略規則與標記</a>
    <a href="#ch8">八、二十二位將領圖鑑</a>
    <a href="#ch9">九、十二場戰役劇本</a>
    <a href="#ch10">封底玩家速查頁</a>
  </nav>

  <main class="book-wrap">

    <!-- ==================== 封面與目錄 ==================== -->
    <section class="cover-sheet">
      <div>
        <div class="cover-top">
          <img class="cover-crest" src="assets/icon-512.png?v=1.0" alt="赤水情報戰徽章" />
          <div>
            <h1 class="cover-title">《赤水情報戰》正式規則書</h1>
            <p class="cover-subtitle">1935 年川黔滇湘四渡赤水戰役 · 四色雙面問號算子情報戰棋完整圖解手冊</p>
            <span class="cover-version">第一版修訂十四（完整收錄三步驟行軍移動、五大機場守軍、斷橋搶修與 22 位史實將領）</span>
          </div>
        </div>

        <div class="cover-intro">
          <b>設計精髓：</b>本作保留《大西洋追逐戰》的非輪流【主動權】張力與 375 格川黔滇湘寫實地形版圖，並以<b>「四色雙面問號算子（一面無編號問號、一面真實縱隊或空白疑兵）」</b>重構整個情報博弈體驗。玩家須在「集體抱團疊出防偵查厚霧」與「抽兵分路佯動調虎離山」之間步步為營，透過佈哨、空偵、滲透與同格掃雷逐層剝開敵霧，並於奪得主動權時圍殲真身或火速化霧脫身！
        </div>

        <div class="fig-box" style="margin-top:14px;">
          <img src="assets/rulebook/fig01_four_color_counters.png?v=1.0" alt="四色雙面問號算子構造與問號配額一覽" />
          <div class="fig-cap">圖例一：四色雙面問號算子構造、反面真假對照與各色問號配額一覽</div>
        </div>
      </div>

      <div>
        <h3 style="margin-top:12px;">本書章節目錄（含八張全彩實戰圖解）</h3>
        <div class="cover-toc-grid">
          <a class="toc-item" href="#ch1"><span class="toc-num">第一章</span><span class="toc-title">遊戲概述、配件清單與開局鋪盤</span></a>
          <a class="toc-item" href="#ch2"><span class="toc-num">第二章</span><span class="toc-title">寫實地形、移動力與江河渡口</span></a>
          <a class="toc-item" href="#ch3"><span class="toc-num">第三章</span><span class="toc-title">非輪流主動權與三大核心鐵律</span></a>
          <a class="toc-item" href="#ch4"><span class="toc-num">第四章</span><span class="toc-title">九大核心行動與三步驟行軍移動</span></a>
          <a class="toc-item" href="#ch5"><span class="toc-num">第五章</span><span class="toc-title">三種偵查表與單格掃雷實戰範例</span></a>
          <a class="toc-item" href="#ch6"><span class="toc-num">第六章</span><span class="toc-title">三區山地梯隊野戰與四大進階規則</span></a>
          <a class="toc-item" href="#ch7"><span class="toc-num">第七章</span><span class="toc-title">戰略規則、機場守軍、斷橋與標記圖鑑</span></a>
          <a class="toc-item" href="#ch8"><span class="toc-num">第八章</span><span class="toc-title">二十二位史實將領肖像與特技圖鑑</span></a>
          <a class="toc-item" href="#ch9"><span class="toc-num">第九章</span><span class="toc-title">十二場史實與假想戰役劇本總覽</span></a>
          <a class="toc-item" href="#ch10"><span class="toc-num">封底附錄</span><span class="toc-title">一頁濃縮版玩家雙面速查表</span></a>
        </div>
      </div>
    </section>

    <!-- ==================== 第一章 ==================== -->
    <section class="chapter" id="ch1">
      <h2 class="chap-hdr">第一章｜遊戲概述、配件清單與開局鋪盤指南</h2>

      <h3>1.1 勝負與終局條件（無固定回合時間軸）</h3>
      <p>本作不設回合數上限，雙方憑【主動權】連續運籌帷幄，透過偵破敵方真身、觸發全色清場、野戰殲敵、攻佔五大國軍機場、啟動會合點、達成動態戰區目標或完成戰略突圍累積<b>勝利分</b>。一旦滿足下列任一條件即刻終局結算：</p>
      <ul>
        <li><b>全殲或全部退場</b>：紅方或藍方場上存活縱隊數歸零時立即終局（依最終勝利分分勝負；同分時以完成突圍方或殲敵方勝）。</li>
        <li><b>戰略大幅領先</b>：雙邊勝利分差距達 <b>8 分</b>（大型戰役總縱隊數達 9 支以上時為 <b>10 分</b>）即提早宣告勝出。</li>
      </ul>

      <h3>1.2 四色雙面算子編制與問號配額</h3>
      <p>所有未暴露部隊於地圖上皆以<b>同色無編號「？」問號面</b>朝上，外觀完全相同；<b>異色之間絕不可互相假冒</b>。每支存活縱隊依其顏色與兵力木塊數享有固定問號總額度（皆含 1 枚真實縱隊面）：</p>
      <table class="rtbl">
        <thead>
          <tr><th>陣營與顏色</th><th>部隊類型與固定編制上限</th><th>每顆木塊人數</th><th>問號總額度（含真身 1 枚）</th><th>本隊空白儲備上限</th></tr>
        </thead>
        <tbody>
          <tr><td><b>紅方 · 紅色</b></td><td>紅軍正規縱隊（最多 5 支）</td><td>1,000 人</td><td>11 塊以上：<b>1</b>｜6～10 塊：<b>2</b>｜5 塊以下：<b>3</b></td><td>0 ／ 1 ／ 2 枚</td></tr>
          <tr><td><b>紅方 · 黑色</b></td><td>紅方游擊隊（最多 2 支，每隊上限 4 塊）</td><td>300 人</td><td>不計塊數固定 <b>4 枚</b>（1 真＋3 空白）</td><td>固定 3 枚</td></tr>
          <tr><td><b>藍方 · 藍色</b></td><td>中央軍正規縱隊（最多 3 支）</td><td>3,000 人</td><td>11 塊以上：<b>1</b>｜6～10 塊：<b>2</b>｜5 塊以下：<b>3</b></td><td>0 ／ 1 ／ 2 枚</td></tr>
          <tr><td><b>藍方 · 白色</b></td><td>地方軍閥＆地方保安團（合計 6 支，保安團限 1 支）</td><td>軍閥 2,500 人<br/>保安團 500 人</td><td>軍閥按塊數（1／2／3）；<br/><b>地方保安團（上限 4 塊）固定 4 枚</b></td><td>軍閥 0／1／2 枚<br/>保安團固定 3 枚</td></tr>
        </tbody>
      </table>
      <div class="callout">
        <div class="callout-title">新手開盒鋪盤四步驟（實體與線上完全對齊）</div>
        <ol style="margin-bottom:0;">
          <li><b>鋪設地圖與固定標記</b>：依所選劇本擺放會合點、民團封鎖、開局斷橋斷渡標記（如劇本 1 之三處烏江斷橋），並於五大機場格放妥預設藍軍警備守軍木塊（重慶／貴陽／昆明各 3 塊、瀘州／宜賓各 2 塊）。</li>
          <li><b>配置四色雙面暗牌</b>：為每支開局隱蔽之縱隊取 1 枚真實算子與（額度 − 1）枚同色空白算子，蓋為問號面洗混後擺入劇本指定區域（玩家自己可暗中檢視己方真身，對手完全看不見）。</li>
          <li><b>抽取本局動態戰區任務</b>：正式劇本（#01～#12）每局雙方各隨機抽取 1 張戰區額外目標，確保每局開中盤皆有嶄新戰術變化！</li>
          <li><b>交予首握主動權方開始行動</b>：將【主動權】標記交給劇本指定的先手方，失敗計數歸零，雙面情報博弈正式展開！</li>
        </ol>
      </div>
    </section>

    <!-- ==================== 第二章 ==================== -->
    <section class="chapter" id="ch2">
      <h2 class="chap-hdr">第二章｜375 格寫實地形、移動力與江河渡口規則</h2>

      <div class="fig-box">
        <img src="assets/rulebook/fig02_terrain_and_rivers.png?v=1.0" alt="地形高程、公路、六大江渡口、赤水河與史實機場實景圖解" />
        <div class="fig-cap">圖例二：川黔滇湘寫實地形版圖實景解說（高程、公路、赤水河、六大江斷橋與機場守軍）</div>
      </div>

      <h3>2.1 部隊移動力對照表（依所宣告編隊之真實木塊數決定）</h3>
      <table class="rtbl">
        <thead>
          <tr><th>部隊色系</th><th>1～2 塊</th><th>3～4 塊</th><th>5～6 塊</th><th>7～9 塊</th><th>10 塊以上</th><th>特殊狀態說明</th></tr>
        </thead>
        <tbody>
          <tr><td><b>🔴 紅軍正規 ／ ⚫ 黑游擊</b></td><td><b>7 點</b></td><td><b>6 點</b></td><td><b>5 點</b></td><td><b>4 點</b></td><td><b>3 點</b></td><td>未整編「大搬家輜重」紅軍固定 <b>2 點</b></td></tr>
          <tr><td><b>⚪ 白地方軍閥 ／ 保安團</b></td><td><b>5 點</b></td><td><b>4 點</b></td><td><b>3 點</b></td><td><b>3 點</b></td><td><b>2 點</b></td><td>地方保安團享山地一律 <b>1 點</b>特性</td></tr>
          <tr><td><b>🔵 藍中央軍正規</b></td><td><b>4 點</b></td><td><b>4 點</b></td><td><b>3 點</b></td><td><b>2 點</b></td><td><b>2 點</b></td><td>重裝火力強但機動緩慢</td></tr>
        </tbody>
      </table>

      <h3>2.2 對稱地形與跨河移動力消耗（不分上下山）</h3>
      <table class="rtbl">
        <thead>
          <tr><th>地形或跨河類別</th><th>無公路消耗</th><th>沿公路消耗</th><th>黑游擊隊 ／ 白地方保安團</th></tr>
        </thead>
        <tbody>
          <tr><td><b>同高程平地（0～3 級且非山峰）</b></td><td>1 點</td><td><b>0.5 點</b></td><td>無路 1 點 ／ 沿公路 <b>0.5 點</b></td></tr>
          <tr><td><b>高度變化（跨高程級）或山峰（4～7 級）</b></td><td>2 點</td><td><b>1 點</b></td><td>無路或沿路一律 <b>1 點</b>（山區健步）</td></tr>
          <tr><td><b>橋樑 ／ 渡口 ／ 紅軍工兵臨時浮橋</b></td><td colspan="3">跨河固定耗 <b>1 點</b>（★ 封江渡口須由紅軍真身先奪船始可通行；遭破壞之「斷橋斷渡」全面禁行）</td></tr>
          <tr><td><b>六大江無橋河段（長江、金沙江、烏江、岷江、沱江、嘉陵江）</b></td><td colspan="3"><b>嚴禁跨越！</b>必須經由完好橋樑或渡口始能通過。</td></tr>
          <tr><td><b>赤水河無橋河段涉水</b></td><td colspan="3">允許涉水跨越：該移動單位或堆疊本輪可用移動力改以<b>擲 1 顆六面骰</b>取較小值決定（紅軍林彪特技直取 6 點；赤水山洪減 1 最低 1 點）。</td></tr>
        </tbody>
      </table>
    </section>

    <!-- ==================== 第三章 ==================== -->
    <section class="chapter" id="ch3">
      <h2 class="chap-hdr">第三章｜非輪流【主動權】系統與三大核心鐵律</h2>

      <h3>3.1 主動權四種結尾機制（務必分清：直接交權、奪權、爭權、保權）</h3>
      <p>本作無輪流回合制，握有【主動權】之一方得連續發動行動，直至觸發下列結尾機制而易手。下圖一眼分清四種機制的擲骰規則、基礎保權率與觸發時機：</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig06_initiative_four_endings.png?v=1.0" alt="非輪流主動權四種結尾機制總覽圖" />
        <div class="fig-cap">圖例六：非輪流【主動權】四種結尾機制（保權、移交、奪權、爭權）完整對照圖</div>
      </div>

      <div class="callout blue">
        <div class="callout-title">一句話快速記憶口訣</div>
        <b>「交權」必換邊歸零</b>（行軍完必交手）；<b>「奪權」敵二選一</b>（要嘛放棄換 1 枚迴避讓你連打，要嘛擲兩骰衝 9 搏翻盤）；<b>「爭權」強制單骰對拚</b>（沒得換迴避、平手原方保權，專管分兵、掃雷中計與野戰硬碰硬！）。此外，每當主動權易手時，黔北濃霧自動放晴；易手每累計滿 3 輪，紅軍中樞健在即自動重整 1 次【曾希聖・二局破密】！
      </div>

      <h3>3.2 主動暴露唯三時機、同色全揭清場與分隊空白儲備</h3>
      <p>部隊行軍走進敵方問號格<b>絕不會自動翻牌</b>。玩家僅於下列三個主動時機須翻開真身（或遭敵方掃雷強制翻開）：<b>① 滿足勝利條件時</b>（佔領要點、會合點、宣告突圍）；<b>② 戰鬥時</b>（發起【5. 圍殲交戰】限雙方真身同格）；<b>③ 整編工程時</b>（拆分合併、奪船、扎西、架浮橋、築碉、擴紅、破壞／搶修橋渡）。</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig05_reserve_wipe_flip.png?v=1.0" alt="同色全真身暴露清場、分隊空白儲備欄與主動翻牌圖解" />
        <div class="fig-cap">圖例五：單隊暴露不收空白、同色全揭清場（異色不受波及）、分隊儲備欄與【9. 主動翻牌】</div>
      </div>

      <h3>3.3 新手實戰最常見的四個心理戰關鍵</h3>
      <div class="callout green">
        <div class="callout-title">一、為什麼敵方翻出「空白疑兵」時我反而可能賺到主動權？</div>
        當對手擲出 11 以上原本想保權連打，卻一腳踩中您佈下的「空白疑兵」時，規則強制改為<b>雙方爭奪主動權（爭權）</b>——不僅沒讓對手免費連打，更有超過四成機率當場把主動權搶回手中！同時撤離地圖的空白疑兵還可由您自由歸入任一支未滿額同色存活縱隊儲備。
      </div>
      <div class="callout">
        <div class="callout-title">二、什麼是「高速宣告傘」與「計畫翻車」？</div>
        您可以把主力拆出 1 塊輕裝小隊（紅軍移動力高達 7 點）並蓋回問號，使同色所有問號行軍時都能統一宣告借用它的 7 點高速！但若對手識破並翻開這支輕裝小隊真身，地圖上剩餘的同色問號便立刻失去宣告它的資格，被迫退回慢速主力而拖慢全線節奏！
      </div>
      <div class="callout red">
        <div class="callout-title">三、為什麼單隊暴露時不會自動收回空白？</div>
        因為場上空白問號並不綁定某支特定縱隊！若您想把某支已暴露主力蓋回問號並帶上厚霧掩護，而本隊儲備目前為 0，可先運用獨立行動<b>【9. 主動翻牌】</b>把遠方閒置的空白公開示牌收回給本隊儲備，再緊接執行<b>【1. 隱匿佈霧】</b>——兩步皆保留主動權！
      </div>
      <div class="callout blue">
        <div class="callout-title">四、為什麼同色全真身暴露清場絕不波及異色？</div>
        紅方擁有「紅正規＋黑游擊」、藍方擁有「藍中央＋白地方軍閥／保安團」雙層迷霧結構。即便紅正規全部真身同時暴露導致全圖紅空白清場，黑游擊隊的 4 枚黑問號仍完好無損，持續於敵後牽制與伏擊！
      </div>
    </section>

    <!-- ==================== 第四章 ==================== -->
    <section class="chapter" id="ch4">
      <h2 class="chap-hdr">第四章｜九大核心行動詳解（含全新三步驟行軍移動）</h2>

      <h3>4.1 全新三步驟【2. 行軍移動】規則圖解</h3>
      <p>行軍移動為本作最核心的戰略調度手段，玩家與電腦皆嚴格依序執行以下三步驟：</p>
      <ol>
        <li><b>步驟一｜宣告本次移動的編隊</b>：選定一支己方存活編隊，決定本次移動之色系、移動力與山地特性。</li>
        <li><b>步驟二｜勾選欲啟動的單位（正反面嚴格分流）</b>：<b>非問號面朝上（已翻開真身）的算子，嚴禁與問號算子一起啟動！</b>
          <ul>
            <li>若宣告的是<b>已翻開明牌真身</b>：僅單獨啟動該 1 支被宣告的明牌真身，不可混帶任何問號或其他明牌隊。</li>
            <li>若宣告的是<b>尚未暴露之問號編隊</b>：可自由勾選場上<b>任意數量的同色問號（不論底牌真假、同格不必全選）</b>，全部已啟動問號統一獲得該宣告編隊之移動力，免除記牌負擔且絕不以步距洩密！（一旦輕裝高速分隊已被翻開明牌，剩餘問號便無法再宣告借用其高速！）</li>
          </ul>
        </li>
        <li><b>步驟三｜同格堆疊同走、異格分別移動、走完交權</b>：同格同時被啟動的多枚問號強制綁為<b>一個堆疊</b>同步移動；若欲拆開同格堆疊，須於步驟二刻意只勾選部分走出去、其餘留原格。不同格的已啟動問號則各自獨立走格。移動完畢立即<b>移交主動權給對手</b>！</li>
      </ol>

      <div class="fig-box">
        <img src="assets/rulebook/fig03_three_step_movement.png?v=1.0" alt="全新三步驟行軍移動：正反嚴格分流、同格堆疊同走與抽兵拆堆" />
        <div class="fig-cap">圖例三：三步驟行軍移動流程、嚴禁正反混動、同格堆疊同走與抽兵拆堆實戰示範</div>
      </div>

      <h3>4.2 完整九大行動一覽表</h3>
      <div class="action-grid">
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">1. 隱匿佈霧</span><span class="end-tag end-keep">保留主動權</span></div>
          將己方已暴露真身（及同格同色已暴露友軍）蓋回問號面，並嚴格只投放<b>存在該縱隊「本隊儲備欄」內</b>的空白問號至真身所在格（絕不從地圖上抽回空白，亦不可挪用友軍儲備；儲備為 0 時仍可孤身蓋牌）。若原在迷霧中但本隊儲備有空白，亦可同格補投。
        </div>
        <div class="action-card move-hl">
          <div class="action-hdr"><span class="action-name">2. 行軍移動</span><span class="end-tag end-handover">移交主動權</span></div>
          依三步驟流程宣告編隊 → 勾選單位（正面真身與背面問號嚴禁混動，同格不必全選）→ 同格堆疊同走／異格獨立走格。走進敵方問號格不自動翻牌；經過敵方偵察兵或民團封鎖格自動掛上「情報」標記。結束後無條件移交主動權且失敗計數歸零。
        </div>
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">3. 整編／會合（含分合、工事、斷橋與搶修）</span><span class="end-tag end-vfori">分合爭權 ／ 工程奪權</span></div>
          須主動亮出真身執行：① <b>拆分／合併縱隊</b>（受各色編制上限約束，可自由拆出 1 塊至現有減 1 塊，雙隊暴露後進入<b>爭權</b>）；② <b>奇襲奪船</b>（兩骰 ≥6 成奪權、敗交權）；③ <b>扎西整編</b>（1206 卸輜重 ＋2 分、奪權）；④ <b>破壞橋渡</b>（上限 4 處、奪權）與<b>工兵搶修</b>（赤水河／陳賡 ≥6、六大江 ≥8，成奪權、敗交權）；⑤ <b>工兵架浮橋</b>（上限 3 座、奪權；拆浮橋保權）、<b>國軍築碉堡</b>（上限 6 處、奪權）、<b>城鎮擴紅／保安團整補</b>（＋1 塊、奪權）及<b>調用劇本增援</b>（兩骰 ≥7 保權、≤6 交權）。
        </div>
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">4. 偵查掃雷</span><span class="end-tag end-si">依結果保權／爭權／奪權</span></div>
          針對同格敵方問號，或全圖任何已掛上「情報」標記之敵方問號，依《表一：實兵／情報偵查表》擲兩顆六面骰掃雷查驗虛實（詳見第五章）。
        </div>
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">5. 圍殲交戰</span><span class="end-tag end-vfori">戰後雙方爭權</span></div>
          <b>限攻守雙方皆為已翻開真實縱隊且同格</b>始可發起（紅軍強攻機場預設藍軍守軍時自動亮牌進入野戰）。進入三區山地梯隊野戰板激戰最多 3 輪，戰後雙方爭權（詳見第六章）。
        </div>
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">6. 空偵／空襲（國軍五大機場專屬）</span><span class="end-tag end-si">依偵查結果 ／ 空襲奪權</span></div>
          自運作中之重慶、貴陽、昆明、瀘州、宜賓五大機場起飛，於半徑 <b>3 格內之非山霧格</b>對敵問號發動遠距《表二：空軍高空偵照表》，或對已暴露紅軍真身發動空襲轟炸（兩骰命中削損木塊，結尾紅方奪權）。
        </div>
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">7. 偵察兵／滲透／游擊伏擊</span><span class="end-tag end-keep">空地首派保權 ／ 伏擊爭權</span></div>
          於距己方單位 2 格內佈設或移防【偵察兵】（空地首派<b>保留主動權</b>；直接踩進敵問號格立即掛情報並由對手<b>奪權</b>；敵真身單獨進格則驅逐我方偵察兵）。黑游擊隊或白地方保安團同格可發動《表三：滲透偵查表》（無視山霧 ＋1），黑游擊隊並可發動【游擊伏擊】（結尾<b>爭權</b>）。
        </div>
        <div class="action-card">
          <div class="action-hdr"><span class="action-name">8. 亮牌宣告（奪點／會合／突圍）</span><span class="end-tag end-si">對手奪權判定</span></div>
          抵達戰略要點、會合點、動態目標格或突圍格時主動亮出真身得分。宣告【戰略突圍】時對手先進行奪權：若對手奪權成功當場阻截獲 <b>＋2 勝利分</b>；若對手失敗或放棄則突圍成功領分退場。
        </div>
        <div class="action-card flip-hl">
          <div class="action-hdr"><span class="action-name">9. 主動翻牌（掀開己方算子・獨立行動）</span><span class="end-tag end-keep">保留主動權（不觸發任何檢定）</span></div>
          主動挑選地圖上任一枚己方問號向對手公開翻面：① <b>若是真實縱隊</b>，即刻明牌留駐原格（可用於緊接圍殲、坐鎮無守軍機場或提供友軍馳援）；② <b>若是空白疑兵</b>，公開展示確認為空白（防作弊）後撤離地圖，自由放入<b>任一支未滿額同色存活編隊本隊儲備</b>！完全不觸發任何移交、奪權或爭權。
        </div>
      </div>
    </section>

    <!-- ==================== 第五章 ==================== -->
    <section class="chapter" id="ch5">
      <h2 class="chap-hdr">第五章｜三種統一偵查表與單格問號掃雷法則</h2>

      <p>本作徹底取消繁複接觸表，所有偵查行動皆以<b>紅藍兩顆六面骰</b>加上單格修正值判定，<b>修正後達 9 以上即翻牌查驗虛實（擲出天然紅 6 ＋ 藍 6 雙六無視修正必中！）</b>。</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig04_recon_worked_example.png?v=1.0" alt="單格問號偵查修正階梯與實戰計算範例" />
        <div class="fig-cap">圖例四：目標格敵問號修正階梯（+3 至 −3 封頂）與魯班場實戰加總算例</div>
      </div>

      <h3>5.1 三種偵查表修正差異總表</h3>
      <table class="rtbl">
        <thead>
          <tr><th>偵查表別</th><th>發動條件</th><th>共通基礎修正</th><th>專屬地形與支援修正</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><b>表一：實兵／情報偵查</b><br/>（行動 4）</td>
            <td>同格敵方問號，或全圖任何已掛「情報」之敵方問號</td>
            <td rowspan="3">• 目標格敵問號數：<br/>1 枚 <b>＋3</b>、2 枚 <b>＋2</b>、3 枚 <b>＋1</b>、4 枚 <b>0</b>、5 枚 <b>－1</b>、6 枚 <b>－2</b>、7 枚以上 <b>－3</b><br/>• 同格每有 1 枚己方問號或真身 <b>＋1</b><br/>• 情報標記 <b>＋2</b><br/>• 同格己方偵察兵 <b>＋1</b></td>
            <td>己方空軍機場 3 格覆蓋 <b>＋1</b>；<br/>山霧格 <b>－1</b></td>
          </tr>
          <tr>
            <td><b>表二：空軍高空偵照</b><br/>（行動 6）</td>
            <td>國軍專屬；免進同格，五機場 3 格內非山霧格敵問號</td>
            <td>高山密林（4 級以上）<b>－1</b>；<br/>濃霧停飛或機場遭紅控時不可使用</td>
          </tr>
          <tr>
            <td><b>表三：游擊／保安團滲透</b><br/>（行動 7）</td>
            <td>紅方黑游擊隊或藍方白地方保安團與敵問號同格</td>
            <td>地形馴染常態 <b>＋1</b>，且<b>完全無視山霧減值</b>！</td>
          </tr>
        </tbody>
      </table>

      <h3>5.2 三表共通四級判定結果</h3>
      <table class="rtbl">
        <thead>
          <tr><th style="width:18%;">修正後總點</th><th style="width:18%;">結果名稱</th><th>盤面結算與主動權效果</th></tr>
        </thead>
        <tbody>
          <tr><td><b>11 以上</b></td><td><b>精準識破</b></td><td>翻開目標問號：若底牌為<b>真實縱隊</b>，真身暴露（首破 ＋1 分並檢查全色清場）且<b>保留主動權</b>；若翻出的是<b>空白疑兵</b>，撤除歸還敵隊儲備但中計不得連打，改由雙方<b>爭奪主動權（爭權）</b>！</td></tr>
          <tr><td><b>9～10</b></td><td><b>查明虛實</b></td><td>翻開目標問號（空白撤除歸隊；真身暴露並檢查同色全揭清場），結尾由雙方<b>爭奪主動權（爭權）</b>。</td></tr>
          <tr><td><b>7～8</b></td><td><b>截獲線索</b></td><td>不翻牌，於目標問號掛上<b>「情報」標記</b>（後續偵查 ＋2 且可遠距掃雷），結尾觸發對手<b>奪權</b>。</td></tr>
          <tr><td><b>6 以下</b></td><td><b>撲空失利</b></td><td>不翻牌，<b>失敗計數立刻 ＋1</b>，並觸發對手<b>奪權</b>。</td></tr>
        </tbody>
      </table>
    </section>

    <!-- ==================== 第六章 ==================== -->
    <section class="chapter" id="ch6">
      <h2 class="chap-hdr">第六章｜【5. 圍殲交戰】三區山地梯隊野戰與四大進階規則</h2>

      <p>假問號永遠無法交戰！唯有當攻守雙方皆為<b>已翻開真實縱隊且位於同一六角格</b>（或紅軍主動亮牌強攻五大機場預設藍軍警備守軍）時，方可發動【5. 圍殲交戰】，進入最多 <b>3 輪</b>的三區山地梯隊野戰板。戰前將雙方兵力木塊每 <b>1～3 塊</b>編成一個作戰梯隊，每輪依序執行「<b>雙方同步開火 → 慢速先動機動與掩護 → 脫離檢定</b>」，戰後雙方<b>爭奪主動權（爭權）</b>。</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig07_mountain_battle_board.png?v=1.0" alt="三區山地梯隊野戰板與四大進階規則圖解" />
        <div class="fig-cap">圖例七：三區梯隊野戰板配置、四段射程基礎命中值與四大進階野戰規則</div>
      </div>

      <h3>6.1 三階段野戰流程與戰損計分</h3>
      <ul>
        <li><b>開火階段</b>：所有存活梯隊同步對指定目標擲兩顆六面骰（遠對遠 11+、相鄰區 10+、近對近 9+、貼近白刃 8+），套用將領戰術差、標定射界（＋1）、險要關隘／永久碉堡／機場城防（首輪 －1）與山地掩護（－1）修正。每命中 1 次削損敵方 1 顆兵力木塊；若開火擲出<b>自然雙 6</b> 或修正總和 <b>≥ 14</b> 觸發「💥 致命重創」，額外多打 1 塊並使敵方本戰脫離 －2！</li>
        <li><b>機動與掩護階段</b>：採<b>慢速方先動、快速方後動</b>順序，可令梯隊向敵逼近一區、拉遠一區或就地施放「山地掩護（下輪敵方命中 －1）」。</li>
        <li><b>第 2 輪友軍馳援</b>：同格若有其他已暴露之己方存活縱隊（每方最多 1 支），於第 2 輪開火前自動投入遠區馳援！</li>
        <li><b>脫離與計分</b>：每輪末任一方可宣告脫離（兩顆六面骰達 9 以上即脫出野戰板，董振堂常駐 ＋2）；脫離失敗可消耗 1 枚迴避標記先撤出遠區 1 梯隊。單次重創敵隊 2 塊以上獲 <b>＋1 勝利分</b>，全殲敵方縱隊獲 <b>＋3 勝利分</b>（並檢查全色清場；若為吳奇偉於烏江沿線受創，將觸發史實單骰 4+ 提前砍斷烏江浮橋事件！）。</li>
      </ul>
    </section>

    <!-- ==================== 第七章 ==================== -->
    <section class="chapter" id="ch7">
      <h2 class="chap-hdr">第七章｜戰略規則、機場守軍、斷橋搶修與戰場標記圖鑑</h2>

      <div class="fig-box">
        <img src="assets/rulebook/fig08_markers_and_specials.png?v=1.0" alt="全套實體戰場標記圖鑑、五大機場守軍與斷橋搶修示範" />
        <div class="fig-cap">圖例八：16 款實體戰場插畫標記圖鑑、五大機場預設藍軍守軍與斷橋搶修示範</div>
      </div>

      <h3>7.1 五大史實機場預設藍軍守軍與留駐癱瘓規則</h3>
      <ul>
        <li><b>預設警備守軍</b>：三大省會機場——<b>重慶（1602）、貴陽（1610）、昆明（0515）</b>開局常駐 <b>3 塊藍木塊</b>；川南兩小城機場——<b>瀘州（1304）、宜賓（1104）</b>開局常駐 <b>2 塊藍木塊</b>。機場守軍明牌、不可移動、死守不退、首輪享城防掩護 －1，不佔國軍 8 支編制上限亦不產生問號。</li>
        <li><b>進格不翻牌・留駐始停飛</b>：紅軍問號進格不自動翻牌（可演「佯攻貴陽」）；欲奪城須由紅軍真身亮牌發動【5. 圍殲交戰】打贏全部守軍並清場同格國軍真身，首次控制該城獲 <b>＋3 勝利分</b>，該機場立即停飛。<b>須由至少 1 支紅軍明牌真身留駐該城</b>始維持癱瘓；一旦撤離或蓋回問號，機場即恢復起降！</li>
      </ul>

      <h3>7.2 史實「斷橋斷渡」（上限 4 處）與工兵搶修</h3>
      <ul>
        <li><b>破壞橋樑／焚毀渡口</b>：還原 1935 年土城燒浮橋、二三四渡拆橋焚渡、吳奇偉砍斷烏江浮橋與金沙江焚船史實！雙方相鄰完好橋渡且同格無敵方明牌真身時，可於【3. 整編】主動亮牌破壞該橋渡，同步焚毀已奪渡船並於橋渡座標放置「斷橋斷渡」標記徹底封斷通行（全圖上限 <b>4 處</b>），結尾觸發對手<b>奪權</b>。</li>
        <li><b>工兵搶修斷橋／復渡</b>：任一方相鄰斷橋且同格無敵明牌真身時，可主動亮牌搶修並擲兩顆六面骰（<b>赤水河橋渡或陳賡指揮 ≥ 6；其餘六大江 ≥ 8</b>）。成功即撤除斷橋恢復通行並由對手<b>奪權</b>；失敗則直接<b>移交主動權</b>，杜絕任何劇本鎖死！</li>
      </ul>

      <h3>7.3 其他保留之第五版戰略規則</h3>
      <ul>
        <li><b>紅軍工兵臨時浮橋（上限 3 座）</b>：紅真身於無橋赤水河岸亮牌架設（跨河改固定 1 點免涉水骰，對手奪權）；雙方相鄰真身可拆毀保權；國軍單獨進駐自動焚毀。</li>
        <li><b>國軍永久碉堡群（上限 6 處）</b>：國軍真身於無紅軍之城鎮或關隘築碉（每滿 2 處 ＋1 分、紅方奪權；野戰守軍額外掩護 －1，與關隘疊至 －2；紅軍單獨進駐自動平毀）。</li>
        <li><b>城鎮擴紅／保安團整補（每鎮每局限 1 次）</b>：於無敵軍之具名城鎮亮牌補 ＋1 塊兵力（上限滿編、對手奪權）。</li>
        <li><b>動態雙骰山區天象（零額外擲骰）</b>：凡戰略雙骰擲出自然 {render_css_die(1,'red')}{render_css_die(1,'blue')} <b>雙 1</b> 觸發「黔北濃霧停飛」（五機場停飛至下次主動權易手）；擲出自然 {render_css_die(6,'red')}{render_css_die(6,'blue')} <b>雙 6</b> 觸發「赤水山洪暴漲」（下次無橋涉渡赤水河移動力 －1 並沖毀 1 座臨時浮橋）。</li>
        <li><b>軍閥省外雙 1「保存實力」</b>：白色地方軍閥跨省作戰擲出自然雙 1 時，偵查直接撲空、野戰取消射擊並後撤 1 區。</li>
        <li><b>民團封鎖、劇本增援與劇本專屬事件</b>：紅過民團格掛情報且奪船 －1（紅真身進駐肅清）；劇本增援兩骰 ≥7 進場保權、≤6 交權（劇本 5 苟壩馬燈新三人團直接解鎖毛澤東與周恩來）；並保留劇本 9 火燒輜重與劇本 11 焚船斷渡規則。</li>
      </ul>
    </section>

    <!-- ==================== 第八章 ==================== -->
    <section class="chapter" id="ch8">
      <h2 class="chap-hdr">第八章｜二十二位史實將領肖像與特殊能力全圖鑑</h2>
      <p>每支縱隊皆配有專屬史實將領頭像、戰術修正與特殊能力；己方於未翻開之真身問號右上角可見將領圓形頭像（對手完全無法看見），翻開真身或進入野戰板則完整展示。除特別註明者外，將領主動特技皆<b>保留主動權</b>。</p>

      <h3>8.1 紅軍陣營十一位史實將領</h3>
      <div class="leaders-grid">
        {render_leader_cards("red")}
      </div>

      <h3>8.2 國軍陣營十一位史實將領</h3>
      <div class="leaders-grid">
        {render_leader_cards("kmt")}
      </div>
    </section>

    <!-- ==================== 第九章 ==================== -->
    <section class="chapter" id="ch9">
      <h2 class="chap-hdr">第九章｜十二場史實與假想戰役劇本總覽</h2>
      <p>全圖 375 格完全開放不畫戰役框線，內建 1 場十步互動實戰教學局（#00）與 12 場橫跨烏江、赤水河、遵義、金沙江之史實與假想劇本（#01～#12），每局自動抽取雙方動態戰區目標，支援單人對電腦、雙人同機遮牌、觀戰解說與 1／30／50／100 局快速模擬。</p>
      <table class="rtbl">
        <thead>
          <tr><th style="width:11%;text-align:center;">番號</th><th>戰役名稱與焦點戰區</th><th style="width:22%;">歷史時期</th><th style="width:13%;text-align:center;">戰役規模</th><th style="width:11%;text-align:center;">開局先手</th></tr>
        </thead>
        <tbody>
          {render_scenario_rows()}
        </tbody>
      </table>
    </section>

    <!-- ==================== 第十章（封底速查頁） ==================== -->
    <section class="chapter" id="ch10">
      <h2 class="chap-hdr">封底附錄｜一頁濃縮版玩家隨身速查頁</h2>
      <p style="margin-bottom:10px;">建議單獨列印本頁置於桌邊，所有核心數值、修正、主動權結尾與野戰射程表一頁查清！</p>
      <div class="quick-grid">
        <div class="quick-box">
          <h4>一、問號配額與儲備上限（含真身 1 枚）</h4>
          • 紅正規（限 5 支）／藍中央（限 3 支）／白軍閥：<b>11+ 塊＝1 枚（儲備 0）</b>｜<b>6～10 塊＝2 枚（儲備 1）</b>｜<b>5 塊以下＝3 枚（儲備 2）</b>。<br/>
          • <b>黑游擊隊（限 2 支，≤4 塊）</b>＆<b>白地方保安團（限 1 支，≤4 塊）</b>：固定 <b>4 枚（儲備 3）</b>。<br/>
          • 單方存活縱隊上限 <b>8 支</b>；異色絕不可互相假冒。
        </div>
        <div class="quick-box">
          <h4>二、部隊移動力與地形耗費</h4>
          • <b>紅／黑</b>：1~2 塊 <b>7</b>｜3~4 塊 <b>6</b>｜5~6 塊 <b>5</b>｜7~9 塊 <b>4</b>｜10+ 塊 <b>3</b>（輜重 2）。<br/>
          • <b>白軍閥／保安團</b>：1~2 塊 <b>5</b>｜3~4 塊 <b>4</b>｜5~9 塊 <b>3</b>｜10+ 塊 <b>2</b>。<br/>
          • <b>藍中央軍</b>：1~4 塊 <b>4</b>｜5~6 塊 <b>3</b>｜7+ 塊 <b>2</b>。<br/>
          • <b>平地</b> 1（沿路 0.5）；<b>高低差／山峰</b> 2（沿路 1；黑／保安團一律 1）；<b>橋渡浮橋</b> 1；<b>六大江無橋禁越</b>；<b>赤水無橋擲單骰</b>。
        </div>
        <div class="quick-box">
          <h4>三、三步驟行軍移動鐵律</h4>
          1. <b>宣告編隊</b>：決定色系與移動力。<br/>
          2. <b>勾選單位</b>：<b>正反面嚴禁混動</b>！明牌真身只動本隊；問號編隊自由勾選同色問號（不限數、同格不必全選）。<br/>
          3. <b>走格交權</b>：<b>同格同時啟動強制成疊同走</b>；異格各自獨立走；進敵格不翻牌；結束無條件<b>移交主動權</b>。
        </div>
        <div class="quick-box">
          <h4>四、三種偵查表與單格修正（兩骰 ≥ 9）</h4>
          • <b>單格敵問號</b>：1 枚 <b>+3</b>｜2 枚 <b>+2</b>｜3 枚 <b>+1</b>｜4 枚 <b>0</b>｜5 枚 <b>－1</b>｜6 枚 <b>－2</b>｜7+ 枚 <b>－3</b>。<br/>
          • <b>加值</b>：同格己方每枚 <b>+1</b>｜情報 <b>+2</b>｜己偵察兵 <b>+1</b>｜表一空援 <b>+1</b>｜表三馴染 <b>+1（無視山霧）</b>。<br/>
          • <b>減值</b>：表一山霧 <b>－1</b>｜表二高山(≥4 級) <b>－1</b>。<br/>
          • <b>結果</b>：<b>11+</b> 真身保權／空白爭權｜<b>9～10</b> 翻牌爭權｜<b>7～8</b> 掛情報奪權｜<b>≤6</b> 計數+1 奪權（雙六必中）。
        </div>
        <div class="quick-box">
          <h4>五、主動權四種結尾速查</h4>
          • <b>保留（100%）</b>：隱匿佈霧、9. 主動翻牌、11+ 翻真身、空地首派斥候、拆浮橋、增援成功、多數特技。<br/>
          • <b>移交（0%・歸零）</b>：行軍結束、奪船／搶修／增援失敗、主動讓權。<br/>
          • <b>奪權（72.2%）</b>：敵選放棄拿迴避 或 兩骰＋計數＋迴避 ≥9（偵查 ≤8、亮牌、空襲、破壞／搶通橋渡、架橋築碉擴紅）。<br/>
          • <b>爭權（58.3%）</b>：強制單骰對拚平手原方保權（分兵合併、偵查 9~10、11+ 翻空白、伏擊、野戰結束）。
        </div>
        <div class="quick-box">
          <h4>六、三區山地野戰與特規速查</h4>
          • <b>命中</b>：遠對遠 <b>11+</b>｜相鄰區 <b>10+</b>｜近對近 <b>9+</b>｜貼近 <b>8+</b>（致命重創：雙 6 或 ≥14 多打 1 塊且敵脫離 －2）。<br/>
          • <b>前衛遮蔽</b>：近／貼近有友軍時敵禁直擊遠區旗艦；紅正規貼近或名將近區每戰 1 次手榴彈穿插（10 打 1、11+ 打 2）。<br/>
          • <b>機場守軍</b>：重慶／貴陽／昆明 3 塊、瀘州／宜賓 2 塊；擊潰且紅真身留駐始停飛（首占 ＋3 分）。<br/>
          • <b>斷橋搶修</b>：斷橋上限 4 處；搶修赤水河／陳賡 <b>≥6</b>、六大江 <b>≥8</b>。
        </div>
      </div>
      <div class="callout" style="margin-top:14px;text-align:center;">
        <b>《赤水情報戰》線上版網址：</b>https://robin640411-beep.github.io/chishui-intel-war/<br/>
        支援桌機與手機免安裝開玩 · 十步互動新手教學 · 觀戰解說 · 百局快速模擬
      </div>
    </section>

  </main>
</body>
</html>
"""

# 2. Strict zero-English-abbreviation check on visible HTML text!
visible_text = re.sub(r"<style[\s\S]*?</style>", " ", HTML_CONTENT)
visible_text = re.sub(r"<[^>]+>", " ", visible_text)
forbidden = re.findall(r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|vs)\b", visible_text)
if forbidden:
    raise RuntimeError(f"FORBIDDEN ENGLISH ABBREVIATION FOUND IN RULEBOOK TEXT: {set(forbidden)}")

with open(HTML_OUT, "w", encoding="utf-8") as f:
    f.write(HTML_CONTENT)
print("Generated HTML:", HTML_OUT)

# 3. Render A4 PDF using local Chrome Headless!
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
