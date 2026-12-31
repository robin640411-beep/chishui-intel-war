#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《赤水情報戰》新手實戰教學與白箱心理博弈手冊生成器
- 同時產出：
  1. 線上響應式網頁版：02_線上網頁版/beginner_guide.html
  2. A4 高解析印刷版手冊：01_規則書與文件/赤水情報戰_新手教學與白箱攻略手冊.pdf（同步複製至 02_線上網頁版/docs/）
  3. 純繁體中文 Markdown 原文存檔：01_規則書與文件/赤水情報戰_新手教學與白箱攻略手冊.md
- 全部數據與策略結論嚴格依據 2,400 局（一代直覺白箱 1,200 局 ＋ 二代換邊心智預判 1,200 局）實測存檔與第二版修訂二規則
- 內建純繁體中文零英文縮寫檢查與零舊版木條語彙檢查
"""
import os
import re
import html
import shutil
import subprocess

ROOT = "/Users/robin/Documents/中國之命運/赤水情報戰"
WEB = os.path.join(ROOT, "02_線上網頁版")
DOCS_DIR = os.path.join(WEB, "docs")
RULE_DIR = os.path.join(ROOT, "01_規則書與文件")
os.makedirs(DOCS_DIR, exist_ok=True)

HTML_OUT = os.path.join(WEB, "beginner_guide.html")
MD_OUT = os.path.join(RULE_DIR, "赤水情報戰_新手教學與白箱攻略手冊.md")
PDF_ARCHIVE = os.path.join(RULE_DIR, "赤水情報戰_新手教學與白箱攻略手冊.pdf")
PDF_WEB = os.path.join(DOCS_DIR, "赤水情報戰_新手教學與白箱攻略手冊.pdf")

VER = "4.8"
PDF_DL_HREF = (
    "docs/%E8%B5%A4%E6%B0%B4%E6%83%85%E5%A0%B1%E6%88%B0_%E6%96%B0%E6%89%8B%E6%95%99%E5%AD%B8%E8%88%87%E7%99%BD%E7%AE%B1%E6%94%BB%E7%95%A5%E6%89%8B%E5%86%8A.pdf"
    f"?v={VER}"
)


def die(val, color="red"):
    return f'<span class="die-chip {color}">{val}</span>'


def wt(val, good=True):
    cls = "wt-pos" if good else "wt-neg"
    return f'<span class="{cls}">{val}</span>'


HTML_CONTENT = f"""<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>《赤水情報戰》新手實戰教學與白箱心理博弈手冊</title>
  <link rel="icon" type="image/png" href="assets/icon-192.png?v=1.0" />
  <style>
    :root {{
      --bg: #f6efe2;
      --paper: #fffcf6;
      --ink: #241a12;
      --muted: #625242;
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
      --amber: #9b5d08;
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
    }}
    .nav-btn:hover {{ background: rgba(244, 210, 139, 0.22); }}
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

    .web-toc-bar {{
      background: #efe4cf;
      border-bottom: 1px solid var(--border);
      padding: 8px 18px;
      display: flex;
      gap: 7px;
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
      background: rgba(255, 252, 246, 0.88);
      border: 1px solid var(--border);
    }}
    .web-toc-bar a:hover {{ background: var(--brass-soft); border-color: var(--brass); }}

    .book-wrap {{
      max-width: 980px;
      margin: 24px auto 60px;
      padding: 0 18px;
    }}

    .cover-sheet {{
      background: var(--paper);
      border: 3px solid var(--brass);
      border-radius: 16px;
      padding: 30px 34px 26px;
      box-shadow: 0 10px 30px rgba(40, 28, 16, 0.12);
      margin-bottom: 28px;
    }}
    .cover-top {{
      background: linear-gradient(135deg, #2d1e12, #4a2d19);
      color: #fbe6b8;
      border: 2px solid var(--brass);
      border-radius: 12px;
      padding: 22px 26px;
      display: flex;
      align-items: center;
      gap: 20px;
      margin-bottom: 18px;
    }}
    .cover-crest {{
      width: 86px;
      height: 86px;
      border-radius: 16px;
      border: 3px solid #f4d28b;
      flex-shrink: 0;
    }}
    .cover-title {{
      margin: 0;
      font-family: "Songti TC", "Noto Serif TC", Georgia, serif;
      font-size: 33px;
      letter-spacing: 2px;
      line-height: 1.24;
      color: #fce4ae;
    }}
    .cover-subtitle {{
      margin: 7px 0 0;
      font-size: 15.8px;
      color: #e6d5b8;
      font-weight: 500;
    }}
    .cover-version {{
      display: inline-block;
      margin-top: 9px;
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
      padding: 12px 16px;
      margin-bottom: 14px;
      font-size: 15.2px;
    }}
    .cover-highlights {{
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin: 14px 0 16px;
    }}
    .cover-hl-card {{
      background: #faf5ea;
      border: 1.5px solid var(--border);
      border-top: 4px solid var(--brass);
      border-radius: 10px;
      padding: 10px 12px;
      text-align: center;
    }}
    .cover-hl-card.red {{ border-top-color: var(--red); background: #fff9f8; }}
    .cover-hl-card.blue {{ border-top-color: var(--blue); background: #f8fbff; }}
    .cover-hl-card.green {{ border-top-color: var(--green); background: #f7fcf9; }}
    .cover-hl-num {{
      font-family: "Songti TC", "Noto Serif TC", Georgia, serif;
      font-size: 23px;
      font-weight: 800;
      color: var(--dark);
      line-height: 1.2;
    }}
    .cover-hl-card.red .cover-hl-num {{ color: var(--red); }}
    .cover-hl-card.blue .cover-hl-num {{ color: var(--blue); }}
    .cover-hl-card.green .cover-hl-num {{ color: var(--green); }}
    .cover-hl-lbl {{
      font-size: 13px;
      font-weight: 700;
      color: var(--muted);
      margin-top: 3px;
    }}
    .cover-toc-hdr {{
      font-family: "Songti TC", "Noto Serif TC", Georgia, serif;
      font-size: 17px;
      font-weight: 800;
      color: var(--dark);
      margin: 6px 0 8px;
      padding-left: 10px;
      border-left: 4px solid var(--red);
    }}
    .cover-toc-grid {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 9px 14px;
      margin-top: 6px;
    }}
    .toc-item {{
      display: flex;
      align-items: baseline;
      gap: 10px;
      padding: 6.5px 12px;
      background: #faf5ea;
      border: 1px solid var(--border);
      border-radius: 8px;
      text-decoration: none;
      color: var(--ink);
    }}
    .toc-num {{ font-weight: 800; color: var(--red); white-space: nowrap; font-size: 14.2px; }}
    .toc-title {{ font-weight: 700; font-size: 14.5px; }}

    .chapter {{
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 26px 32px;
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
      font-size: 22.5px;
      letter-spacing: 1px;
    }}
    h3 {{
      margin: 20px 0 9px;
      font-size: 18.2px;
      color: var(--red);
      border-bottom: 2px solid #eadcc2;
      padding-bottom: 4px;
    }}
    h4 {{
      margin: 14px 0 6px;
      font-size: 16.2px;
      color: var(--blue);
    }}
    p {{ margin: 8px 0 11px; }}
    ul, ol {{ margin: 6px 0 13px; padding-left: 24px; }}
    li {{ margin-bottom: 6px; }}

    .fig-box {{
      margin: 14px 0 18px;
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
      margin-top: 7px;
      font-size: 13.8px;
      color: var(--muted);
      text-align: center;
      font-weight: 700;
    }}

    .callout {{
      margin: 12px 0;
      padding: 12px 16px;
      border-radius: 10px;
      border: 1.5px solid var(--brass);
      background: var(--brass-soft);
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .callout.red {{ background: var(--red-soft); border-color: #d6857f; }}
    .callout.blue {{ background: var(--blue-soft); border-color: #8ab0da; }}
    .callout.green {{ background: var(--green-soft); border-color: #7ec29b; }}
    .callout-title {{ font-weight: 800; margin-bottom: 5px; font-size: 16px; color: var(--dark); }}
    .callout.red .callout-title {{ color: var(--red); }}
    .callout.blue .callout-title {{ color: var(--blue); }}
    .callout.green .callout-title {{ color: var(--green); }}

    .two-col {{
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
      margin: 12px 0 16px;
    }}
    .card-box {{
      border: 1.5px solid var(--border);
      border-top: 5px solid var(--brass);
      border-radius: 10px;
      padding: 12px 15px;
      background: #fffdf8;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .card-box.red {{ border-top-color: var(--red); background: #fffaf9; }}
    .card-box.blue {{ border-top-color: var(--blue); background: #f9fcff; }}
    .card-box.green {{ border-top-color: var(--green); background: #f8fdf9; }}
    .card-box h4 {{ margin-top: 0; margin-bottom: 7px; font-size: 16.5px; color: var(--dark); }}
    .card-box.red h4 {{ color: var(--red); }}
    .card-box.blue h4 {{ color: var(--blue); }}
    .card-box.green h4 {{ color: var(--green); }}

    .formula-box {{
      margin: 12px 0 16px;
      padding: 12px 16px;
      background: #2f2115;
      color: #fce8bc;
      border: 2px solid var(--brass);
      border-radius: 10px;
      font-weight: 700;
      font-size: 15.2px;
      line-height: 1.68;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .formula-box .f-label {{
      color: #f4c66a;
      font-size: 14px;
      display: block;
      margin-bottom: 3px;
    }}

    .example-box {{
      margin: 12px 0 16px;
      padding: 12px 16px;
      border-radius: 10px;
      border: 1.5px dashed #a87b28;
      background: #fcf8ee;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .example-hdr {{
      font-weight: 800;
      color: #8a5608;
      margin-bottom: 6px;
      font-size: 15.8px;
    }}

    table.rtbl {{
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 16px;
      font-size: 14.6px;
      line-height: 1.58;
    }}
    table.rtbl th {{
      background: #3a291a;
      color: #fce5b4;
      font-weight: 800;
      padding: 7.5px 10px;
      border: 1px solid #5c432c;
      text-align: left;
    }}
    table.rtbl td {{
      padding: 7px 10px;
      border: 1px solid var(--border);
      vertical-align: top;
      background: #fffdf9;
    }}
    table.rtbl tr:nth-child(even) td {{ background: #faf4e8; }}
    table.rtbl tr {{ break-inside: avoid; page-break-inside: avoid; }}
    table.rtbl thead {{ display: table-header-group; }}

    .wt-pos {{
      display: inline-block;
      padding: 1px 7px;
      border-radius: 5px;
      background: var(--green-soft);
      color: var(--green);
      border: 1px solid #82c29d;
      font-weight: 800;
      font-size: 0.92em;
      white-space: nowrap;
    }}
    .wt-neg {{
      display: inline-block;
      padding: 1px 7px;
      border-radius: 5px;
      background: var(--red-soft);
      color: var(--red);
      border: 1px solid #dd948e;
      font-weight: 800;
      font-size: 0.92em;
      white-space: nowrap;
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
      vertical-align: middle;
    }}
    .die-chip.red {{ background: #b12720; }}
    .die-chip.blue {{ background: #1e5094; }}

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
      font-size: 15.2px;
    }}

    @media (max-width: 720px) {{
      .book-wrap {{ padding: 0 10px; margin-top: 12px; }}
      .cover-sheet, .chapter {{ padding: 18px 15px; }}
      .cover-top {{ flex-direction: column; text-align: center; padding: 18px; }}
      .cover-title {{ font-size: 25px; }}
      .cover-highlights {{ grid-template-columns: repeat(2, 1fr); }}
      .cover-toc-grid, .two-col, .quick-grid {{ grid-template-columns: 1fr; }}
      table.rtbl {{ font-size: 13.2px; }}
    }}

    /* ================= A4 護眼大字印刷專用樣式 ================= */
    @page {{
      size: A4 portrait;
      margin: 11mm 10mm 13mm 10mm;
      @bottom-center {{
        content: "《赤水情報戰》新手實戰教學與白箱心理博弈手冊　｜　第 " counter(page) " 頁 ／ 共 " counter(pages) " 頁";
        font-family: "PingFang TC", "STHeiti", sans-serif;
        font-size: 9pt;
        color: #6b5946;
      }}
    }}
    @page :first {{
      @bottom-center {{ content: none; }}
    }}
    @media print {{
      body {{
        background: #ffffff;
        font-size: 10.1pt;
        line-height: 1.52;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }}
      .web-topbar, .web-toc-bar {{ display: none !important; }}
      .book-wrap {{ max-width: none; margin: 0; padding: 0; }}
      .cover-sheet {{
        box-shadow: none;
        margin: 0;
        padding: 10mm 11mm;
        height: 271mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        break-after: page;
        page-break-after: always;
      }}
      .cover-top {{ padding: 16px 20px; gap: 16px; margin-bottom: 14px; }}
      .cover-crest {{ width: 74px; height: 74px; border-radius: 14px; }}
      .cover-title {{ font-size: 21pt; letter-spacing: 1px; white-space: nowrap; }}
      .cover-subtitle {{ font-size: 10.5pt; margin-top: 6px; }}
      .cover-version {{ font-size: 9.4pt; margin-top: 8px; padding: 3px 12px; }}
      .cover-intro {{ padding: 13px 16px; margin-bottom: 12px; font-size: 10.4pt; line-height: 1.64; }}
      .cover-highlights {{ gap: 10px; margin: 10px 0 12px; }}
      .cover-hl-card {{ padding: 10px 10px; }}
      .cover-hl-num {{ font-size: 18pt; }}
      .cover-hl-lbl {{ font-size: 9.2pt; }}
      .cover-toc-hdr {{ font-size: 12.5pt; margin: 4px 0 8px; }}
      .cover-toc-grid {{ gap: 7px 12px; margin-top: 4px; }}
      .toc-item {{ padding: 7px 11px; }}
      .toc-num, .toc-title {{ font-size: 10pt; }}

      .chapter {{
        box-shadow: none;
        border: none;
        border-radius: 0;
        padding: 0;
        margin: 0;
        background: transparent;
        break-before: page;
        page-break-before: always;
      }}
      h2.chap-hdr {{ font-size: 14pt; padding: 6px 12px; margin: 0 0 7px; break-after: avoid; page-break-after: avoid; }}
      h3 {{ font-size: 11.4pt; margin: 8px 0 4px; padding-bottom: 3px; break-after: avoid; page-break-after: avoid; }}
      h4 {{ font-size: 10.4pt; margin: 6px 0 3px; break-after: avoid; page-break-after: avoid; }}
      p {{ margin: 3.5px 0 5px; }}
      ul, ol {{ margin: 3px 0 5.5px; padding-left: 20px; }}
      li {{ margin-bottom: 2.4px; }}
      .fig-box {{
        margin: 5px 0 7px;
        padding: 1.5mm;
        border: 0.5mm solid var(--brass);
        border-radius: 8px;
        break-inside: avoid;
        page-break-inside: avoid;
      }}
      .fig-box img {{
        width: 100%;
        height: auto;
        max-height: 242mm;
        object-fit: contain;
        margin: 0 auto;
        border-radius: 5px;
      }}
      .fig-cap {{ margin-top: 4px; font-size: 9.2pt; line-height: 1.35; }}
      .callout, .example-box, .formula-box {{ padding: 7px 10px; margin: 5.5px 0 7px; font-size: 9.8pt; line-height: 1.46; }}
      .callout-title, .example-hdr {{ margin-bottom: 3px; font-size: 10.4pt; }}
      .two-col {{ gap: 10px; margin: 6px 0 8px; }}
      .card-box {{ padding: 7px 10px; font-size: 9.7pt; line-height: 1.44; }}
      .card-box h4 {{ font-size: 10.5pt; margin-bottom: 4px; }}
      table.rtbl {{ font-size: 9.2pt; line-height: 1.4; margin: 4.5px 0 7px; }}
      table.rtbl th, table.rtbl td {{ padding: 3.8px 6.5px; }}
      #ch8 table.rtbl {{ font-size: 8.9pt; line-height: 1.35; margin: 4px 0 6px; }}
      #ch8 table.rtbl th, #ch8 table.rtbl td {{ padding: 3px 6px; }}
      .quick-box {{ font-size: 10pt; line-height: 1.58; padding: 10px 13px; }}
      .print-break-before {{ break-before: page; page-break-before: always; margin-top: 0 !important; }}
    }}
  </style>
</head>
<body>
  <header class="web-topbar">
    <div class="web-brand">
      <img src="assets/icon-192.png?v=1.0" alt="赤水情報戰" />
      <span>《赤水情報戰》新手實戰教學與白箱心理博弈手冊</span>
    </div>
    <div class="web-actions">
      <a class="nav-btn primary" href="index.html?v={VER}">⚔ 返回遊戲戰場</a>
      <a class="nav-btn" href="rulebook.html?v={VER}">📚 正式規則書</a>
      <a class="nav-btn" href="scenario_book.html?v={VER}">📜 劇本書＆將領</a>
      <a class="nav-btn" href="player_aid.html?v={VER}">🃏 幫助卡＆戰鬥圖</a>
      <a class="nav-btn brass" href="{PDF_DL_HREF}" download="赤水情報戰_新手教學與白箱攻略手冊.pdf">⬇ 下載印刷版手冊</a>
      <button class="nav-btn" onclick="window.print()">🖨 直接列印</button>
    </div>
  </header>

  <nav class="web-toc-bar">
    <a href="#panorama">全景·兩千四百局圖譜</a>
    <a href="#ch1">一·五分鐘上手</a>
    <a href="#ch2">二·兩千四百局白箱兵法</a>
    <a href="#ch3">三·迷霧與掃雷數學</a>
    <a href="#ch4">四·換邊讀心與反預判</a>
    <a href="#ch5">五·雙統帥斬首與名將</a>
    <a href="#ch6">六·主動權節奏大師</a>
    <a href="#ch7">七·野戰微操與零分機場</a>
    <a href="#ch8">八·十二關通關與練功法</a>
    <a href="#ch9">九·四代心理戰與以真亂假</a>
    <a href="#cheat">末頁·一頁實戰口訣卡</a>
  </nav>

  <main class="book-wrap">

    <!-- ==================== 封面與導覽 ==================== -->
    <section class="cover-sheet">
      <div>
        <div class="cover-top">
          <img class="cover-crest" src="assets/icon-192.png?v=1.0" alt="赤水情報戰徽章" />
          <div>
            <h1 class="cover-title">《赤水情報戰》新手實戰教學手冊</h1>
            <div class="cover-subtitle">四千八百局四代白箱實證・換邊讀心與「以真亂假」心理戰・紅藍致勝攻略圖鑑</div>
            <div class="cover-version">第二版大減法革新專用（內含九張直式滿寬全彩護眼大字圖例・純繁體中文版）</div>
          </div>
        </div>

        <div class="cover-intro">
          <b>寫給第一次踏入川黔滇湘迷霧的指揮官：</b><br/>
          這是一部把<b>四千八百局「零人工分數偏見、全零白紙起步、嚴格零作弊」四代白箱神經網路實戰紀錄</b>（一代直覺 1,200 局 ＋ 二代換邊讀心 1,200 局 ＋ 三代二階反反陽謀 1,200 局 ＋ 四代「以真亂假」心理戰 1,200 局，外加 <b>960 局跨四代凍結總錦標賽</b>）徹底翻譯成人類一看就能上手的<b>實戰兵法書</b>！無論您想執掌紅軍巧設迷陣，或指揮藍軍明牌合圍，照著本書九章全彩大字圖解循序練習，十分鐘內就能避開新手禁忌，直接打出「以正合、以奇勝」的宗師心理壓迫感。
        </div>

        <div class="cover-highlights">
          <div class="cover-hl-card">
            <div class="cover-hl-num">4,800 局</div>
            <div class="cover-hl-lbl">四代零作弊白箱自學</div>
          </div>
          <div class="cover-hl-card green">
            <div class="cover-hl-num">960 局</div>
            <div class="cover-hl-lbl">跨四代凍結總錦標賽</div>
          </div>
          <div class="cover-hl-card red">
            <div class="cover-hl-num">9 張全彩</div>
            <div class="cover-hl-lbl">滿寬護眼大字實戰圖例</div>
          </div>
          <div class="cover-hl-card blue">
            <div class="cover-hl-num">12 場戰役</div>
            <div class="cover-hl-lbl">紅藍雙邊通關手筋速查</div>
          </div>
        </div>
      </div>

      <div>
        <div class="cover-toc-hdr">手冊目錄導覽（共十篇・九張滿寬實戰圖例與末頁隨身速查卡）</div>
        <div class="cover-toc-grid">
          <a class="toc-item" href="#panorama"><span class="toc-num">全景導覽</span><span class="toc-title">兩千四百局白箱實測全圖譜與十種終局結構</span></a>
          <a class="toc-item" href="#ch1"><span class="toc-num">第一章</span><span class="toc-title">五分鐘上手：四色暗棋、三檔速度與五大勝局</span></a>
          <a class="toc-item" href="#ch2"><span class="toc-num">第二章</span><span class="toc-title">打開兩千四百局白箱：核心鐵律與四大禁忌</span></a>
          <a class="toc-item" href="#ch3"><span class="toc-num">第三章</span><span class="toc-title">迷霧與掃雷心理學：單格修正與全色清場</span></a>
          <a class="toc-item" href="#ch4"><span class="toc-num">第四章</span><span class="toc-title">換邊心智預判與「反讀心」四步心理博弈</span></a>
          <a class="toc-item" href="#ch5"><span class="toc-num">第五章</span><span class="toc-title">毛蔣雙統帥斬首護駕與「一骰兩用」名將榜</span></a>
          <a class="toc-item" href="#ch6"><span class="toc-num">第六章</span><span class="toc-title">非輪流主動權節奏：免骰連打與奪爭權精算</span></a>
          <a class="toc-item" href="#ch7"><span class="toc-num">第七章</span><span class="toc-title">山地野戰四千場微操與「零分機場」破局術</span></a>
          <a class="toc-item" href="#ch8"><span class="toc-num">第八章</span><span class="toc-title">十二關循序通關路線圖與白箱對戰練功法</span></a>
          <a class="toc-item" href="#ch9"><span class="toc-num">第九章</span><span class="toc-title">四代總錦標賽與「以真亂假」心理戰</span></a>
          <a class="toc-item" href="#cheat" style="grid-column: 1 / -1;"><span class="toc-num">末頁附錄</span><span class="toc-title">一頁帶上桌：四千八百局四代白箱實戰口訣速查卡</span></a>
        </div>
      </div>

      <div class="callout" style="margin: 10px 0 0; text-align: center;">
        <b>建議閱讀方式：</b>初次遊玩可先翻閱 <b>全景導覽</b> 與 <b>第一章</b> 立即開局；實戰兩盤後再精讀 <b>第二至七章</b> 與 <b>第九章</b> 掌握讀心與「以真亂假」心法，上桌時直接影印 <b>末頁速查卡</b> 放在版圖旁！
      </div>
    </section>

    <!-- ==================== 全景導覽 ==================== -->
    <section class="chapter" id="panorama">
      <h2 class="chap-hdr">全景導覽｜兩千四百局白箱神經網路實測總圖譜與十種終局</h2>
      <p>下圖彙整一代直覺白箱（1,200 局）與二代換邊讀心白箱（1,200 局）共 <b>2,400 局、93,277 動</b> 零作弊實測總成果，讓您一眼掌握本作九成四自然決勝、全部十種終局途徑，以及學會換邊讀心後的五大戲劇翻轉。</p>
      <div class="fig-box">
        <img src="assets/guide/g01_2400_panorama.png?v={VER}" alt="兩千四百局白箱神經網路實測全圖譜與十種終局結構" />
        <div class="fig-cap">圖例一：兩千四百局白箱演化全圖譜——九成四自然決勝、十種終局百花齊放與換邊讀心五大翻轉</div>
      </div>
    </section>

    <!-- ==================== 第一章 ==================== -->
    <section class="chapter" id="ch1">
      <h2 class="chap-hdr">第一章｜五分鐘上手：四色雙面暗棋、三檔速度與五大勝局</h2>

      <p>初次開啟《赤水情報戰》，不需要先背完整本正式規則書。您只要先抓穩本作最迷人的<b>三根支柱</b>：<b>會移動的四色問號暗棋</b>、<b>非輪流制主動權連打</b>，以及<b>第二版極簡大減法的純粹勝敗結構</b>，馬上就能開局！</p>

      <div class="fig-box">
        <img src="assets/rulebook/fig01_four_color_counters.png?v={VER}" alt="四色雙面問號算子構造與各色問號配額一覽" />
        <div class="fig-cap">基礎構造圖（取自正式規則書）：四色雙面問號算子正面真假對照、背面無編號問號與配額上限</div>
      </div>

      <h3 class="print-break-before">1.1 一分鐘背會：四色問號額度與「三檔移動力」速查表</h3>
      <p>地圖上所有背面朝上的方塊都只印著「問號（？）」，<b>完全不寫縱隊編號</b>——只有其中一枚藏著真實縱隊，其餘全是空白疑兵。異色絕不能互相假冒（紅色只能藏紅軍正規、黑色固定是紅軍游擊、藍色是中央軍、白色則是地方軍閥與地方保安團）。</p>

      <table class="rtbl">
        <thead>
          <tr>
            <th style="width:18%;">顏色與部隊</th>
            <th style="width:20%;">每顆木塊兵力</th>
            <th style="width:24%;">問號額度（含真身 1 枚）</th>
            <th style="width:22%;">三檔基礎移動力</th>
            <th style="width:16%;">專屬特質</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>🔴 紅軍正規</b></td>
            <td>1,000 人／塊</td>
            <td>≤5 塊 <b>3</b>｜6～10 塊 <b>2</b>｜≥11 塊 <b>1</b></td>
            <td>輕 <b>6</b> ／ 中 <b>4</b> ／ 重 <b>3</b></td>
            <td>未扎西整編鎖 2 點</td>
          </tr>
          <tr>
            <td><b>⚫ 紅軍游擊</b></td>
            <td>300 人／塊（上限 4 塊）</td>
            <td>一律固定 <b>4 枚問號</b></td>
            <td>固定 <b>6 點</b>（山峰 1 點）</td>
            <td>表三滲透＋1 無視山霧</td>
          </tr>
          <tr>
            <td><b>🔵 藍中央軍</b></td>
            <td>3,000 人／塊</td>
            <td>≤5 塊 <b>3</b>｜6～10 塊 <b>2</b>｜≥11 塊 <b>1</b></td>
            <td>輕 <b>4</b> ／ 中 <b>3</b> ／ 重 <b>2</b></td>
            <td>野戰遠距與極遠火力 ＋1</td>
          </tr>
          <tr>
            <td><b>⚪ 地方軍閥／保安團</b></td>
            <td>軍閥 2,500｜保安團 500</td>
            <td>軍閥按塊數｜<b>保安團固定 4 枚</b></td>
            <td>輕 <b>5</b> ／ 中 <b>3</b> ／ 重 <b>2</b></td>
            <td>保安團山峰 1 點、表三滲透＋1</td>
          </tr>
        </tbody>
      </table>

      <h3>1.2 三步驟行軍移動與「什麼時候才亮牌？」</h3>
      <div class="two-col">
        <div class="card-box red">
          <h4>三步驟行軍移動（結束直接移交主動權）</h4>
          <ol style="margin-bottom:0;">
            <li><b>宣告未暴露同色編隊</b>：啟動暗牌問號時，宣告場上任一支「尚未暴露」的同色縱隊（絕不可假冒已明牌的部隊），全批問號共用該宣告移動力（但每個真身走幅不可超出自己真實移動力）。</li>
            <li><b>明暗嚴格分流</b>：同一拍只能動「問號」或動「已翻開真身」，嚴禁混同啟動。</li>
            <li><b>同格同走、異格分走</b>：同一格勾選的多枚算子必須一起走完全相同路線（用來疊厚霧護盾）；不同格的算子則可各自奔向不同方向（用來分路佯動）。<b>走進敵方問號格不會自動翻牌！</b></li>
          </ol>
        </div>
        <div class="card-box blue">
          <h4>主動暴露真身的三大時機（其餘時間藏好！）</h4>
          <ol style="margin-bottom:0;">
            <li><b>發動或接受圍殲交戰</b>：只有「雙方皆為已翻開真身且位於同格」才能開打三區山地野戰；想打敵方暗牌，必須先掃雷揪出真身！</li>
            <li><b>宣告勝局或工程整編</b>：抵達目標格、重兵集結據點、扎西整編、奇襲奪船、拆分／合併、破橋修橋、築碉擴紅皆須真身亮牌。</li>
            <li><b>同色全真身暴露清場鐵律</b>：只翻開 1 支真身時，同色空白<b>全數保留</b>；唯有該色全部存活真身同時翻開，才一次清光該色所有空白問號（且絕不波及異色）！</li>
          </ol>
        </div>
      </div>

      <h3>1.3 開局第一眼必看：第二版「五大勝利原型」</h3>
      <p>第二版大減法全面砍除繁雜的零碎加分，每一場劇本都只有最純粹、最直覺的勝負目標。開局前先花十秒確認本關屬於哪幾類原型，就能立刻決定整場戰略重心：</p>
      <ul>
        <li><b>原型一·純粹戰鬥積分（木塊 ＋1、斬將 ＋2）</b>：唯有移除敵方縱隊表上的兵力木塊（＋1 分）與「一骰兩用」擊斃敵指揮將領（額外 ＋2 分）才計分；城市機場守軍屬於警備單位，擊潰不計戰損分。代表：第 04 關。</li>
        <li><b>原型二·指定縱隊抵達目標格</b>：護送指定主力真身（如紅九軍團、陳賡幹部團、毛澤東軍委）踏入目標格且無敵真身即刻獲勝！代表：第 01、02、08、11、12 關。</li>
        <li><b>原型三·重兵集結據點或雙城控制</b>：單派 1 塊小分隊溜進去不算數，必須在無敵真身的核心要點集結達標木塊數（如打鼓新場 11／12 塊、扎西 10 塊、貴陽 8 塊、昆明 9 塊、銅仁芷江 8 塊），或在終極戰同時控制遵義與貴陽！代表：第 05、06、07、10、11、12 關。</li>
        <li><b>原型四·全面破霧掌握全軍行蹤</b>：同時令敵方指定顏色全部存活真身暴露於地圖上，直接破霧奪勝！代表：第 01、03、06、08、12 關。</li>
        <li><b>原型五·攻克癱瘓機場 ＆ 最高統帥斬首</b>：清光瀘州或宜賓守軍並留駐紅真身癱瘓機場（第 03、09 關）；而在毛澤東或蔣中正親臨的戰役中，<b>只要最高統帥所在縱隊全滅（無論戰死或逃離），敵方當場宣告獲勝！</b>（第 06～12 關）</li>
      </ul>
    </section>

    <!-- ==================== 第二章 ==================== -->
    <section class="chapter" id="ch2">
      <h2 class="chap-hdr">第二章｜打開兩千四百局白箱：雙腦從「全零白紙」悟出的核心兵法</h2>

      <p>在編寫這本手冊之前，我們讓兩套<b>完全沒有寫死任何戰術分數、所有神經權重全部自「0.0000」全零白紙起步、且全程通過代理陷阱檢核零次窺視敵方問號底牌</b>的白箱神經網路雙腦，橫跨十二場正式戰役連續自我對弈了整整<b>兩千四百局</b>，提煉出以下紅藍兩軍最核心的致勝鐵律與禁忌：</p>

      <div class="fig-box">
        <img src="assets/guide/g02_whitebox_brains_dna.png?v={VER}" alt="紅藍雙腦白箱權重解剖圖" />
        <div class="fig-cap">圖例二：紅藍雙腦「白箱權重解剖」——正權重為兩千四百局致勝鐵律，負權重為避坑禁忌</div>
      </div>

      <h3>2.0 兩千四百局實測架構與成熟凍結均衡檢驗</h3>
      <ul>
        <li><b>第一輪（1,200 局・直覺白箱）</b>：56 維主戰略感測器 ＋ 16 維奪爭權 ＋ 6 維空白歸隊 ＋ 16 維山地野戰，純靠終局勝負自己摸索第二版極簡新規的物理真相（自然決勝率 <b>93.8%</b>，平均每局 <b>36.0 動</b>，2,185 場野戰，327 位名將陣亡）。</li>
        <li><b>第二輪（1,200 局・換邊心智預判白箱）</b>：兩顆全新 64 維大腦再從 0.0000 重新出發，但<b>新紅腦體內掛載「前世打過 1,200 局的舊藍腦」讀心預判藍方，新藍腦掛載「前世打過 1,200 局的舊紅腦」讀心預判紅方</b>（自然決勝率 <b>93.7%</b>，平均每局 <b>41.7 動</b>，2,191 場野戰，314 位名將陣亡，掃雷暴增 73.6%）。</li>
        <li><b>成熟凍結交叉檢驗（120 局跨十二關）</b>：將學成後的成熟讀心雙腦凍結對打（預設「靈活奇謀」溫度），自然收斂為 <b>紅勝 51.7% 對 藍勝 43.3%（和局僅 5.0%）</b>——證明本作十二關結構均衡、雙邊都大有可為！</li>
      </ul>

      <h3>2.1 紅藍雙腦共同印證的「五大普世致勝金律」</h3>
      <ol>
        <li><b>鐵律一·「目標直進」永遠勝過無目的游擊</b>：無論一代或二代、紅軍或藍軍，<code>劇本目標直進</code> 永遠霸佔全腦前兩名（一代紅 {wt("＋1.26", True)}／藍 {wt("＋1.05", True)}；二代紅 {wt("＋0.87", True)}／藍 {wt("＋0.98", True)}）。新手最常見的敗因是在地圖邊緣漫無目的兜圈子；每一拍行軍前，都先問自己：「這一步讓我離勝利條件更近了嗎？或是卡住了對手的勝利目標格？」</li>
        <li><b>鐵律二·「兵力木塊優勢差」決定圍殲成敗</b>：在兩千四百局、四千三百七十六場三區山地野戰裡，<code>攻防木塊兵力優勢差</code> 穩居最高戰鬥權重（紅 {wt("＋1.29", True)}／藍 {wt("＋0.67", True)}）。永遠用 6～8 塊以上主力集火敲打敵方 3～5 塊偏師；絕不拿 2～3 塊小隊主動硬碰重兵！</li>
        <li><b>鐵律三·該亮牌就果斷亮牌，別當「永遠躲霧的縮頭烏龜」</b>：白箱給 <code>主動暴露真身完成目標或圍殲</code> 打出顯著正分（一代紅 {wt("＋0.58", True)}、二代藍 {wt("＋0.76", True)}）。只顧躲在問號裡不進攻，反而會把目標格、渡船與主動權全部拱手讓人。</li>
        <li><b>鐵律四·盯緊敵方「1～2 塊殘血名將」拚一骰兩用斬將</b>：一代藍腦把 <code>鎖定殘兵帶將領補刀</code> 推到全腦第二高權重 {wt("＋0.82", True)}，紅腦同樣高達 {wt("＋0.45", True)}。收掉最後 1 塊不只賺木塊 ＋1 分、還可能直接賺斬將 ＋2 分並永久剝奪敵將領特技！</li>
        <li><b>鐵律五·絕不輕易浪費主動權</b>：一代藍腦給 <code>主動讓出主動權</code> 打出全場最低負權重 {wt("−0.66", False)}，二代紅腦更把 <code>保留主動權免骰連打</code> 推上 {wt("＋0.64", True)}。每一點主動權都是命脈，能先保權做鋪墊就絕不草率交權！</li>
      </ol>

      <h3>2.2 被兩千四百局無情淘汰的「四大新手假聰明禁忌」</h3>
      <div class="callout red">
        <div class="callout-title">⚠️ 新手最容易自以為高明、但白箱數據直接判死刑的四種動作</div>
        <ol style="margin-bottom:0;">
          <li><b>禁忌甲·花整個行軍拍「純派空白疑兵單飛」</b>（紅腦權重 {wt("−0.71", False)}）：因為【2. 行軍移動】結束就會立刻移交主動權！如果你花掉一整拍只把空白推出去逛街、真身原地踏步，等於免費送對手一輪連續行動去搶點或掃雷！<b>正確做法</b>：讓真身朝目標推進的同時，順手把同格或異格空白一起帶向不同方向佯動！</li>
          <li><b>禁忌乙·「二階空白釣魚」故意踩敵熱點騙掃雷</b>（紅腦權重 {wt("−0.52", False)}）：這點最反直覺！第二版砍光雜燴分後，對手掃到空白雖然要爭權，但遠不如你趁機把真身壓進目標格或痛擊敵弱點來得賺。</li>
          <li><b>禁忌丙·害怕被猜中而「過度反預判繞遠路」</b>（紅腦權重 {wt("−0.61", False)}）：川黔群山無路高山走一步要花 2 點移動力！為了躲避猜測而繞遠路，往往自己先拖垮節奏，反讓藍軍從容合圍築碉。</li>
          <li><b>禁忌丁·在敵前「盲目拆分輕騎」</b>（紅腦 {wt("−0.50", False)}／藍腦 {wt("−0.49", False)}）：雖然拆分可多領問號，但【拆分整編】會<b>強制暴露兩支真身並立刻觸發雙方爭權</b>！一旦爭權輸掉，剛拆出的脆皮小隊馬上會被敵軍空襲或圍殲送分。唯有遠離敵主力、或準備留守空機場／衝刺抵達時才拆分！</li>
        </ol>
      </div>

      <h3>2.3 透視第二層「隱藏概念神經元」：白箱學到的高階複合戰術</h3>
      <p>除了第一層直連權重，白箱第二層隱藏神經元也自動組合出兩套極具深度的「看局勢換打法」條件戰術：</p>
      <ul>
        <li><b>紅軍核心概念神經元（第 28 號，強度 1.20）</b>：在<b>對局早中期、雙方尚未全面暴露</b>時，把「兵力優勢差（+0.77）＋目標直進（+0.67）＋果斷亮牌（+0.48）」綁在一起發動閃電突襲；一旦進入<b>中後盤且敵我暴露率升高</b>（第 17 號神經元），自動切換成「謹慎蓋霧、避開無謂明牌暴露與高風險爭權」，進退極有章法！</li>
        <li><b>藍軍核心概念神經元（第 21、22 號）</b>：在<b>積分型劇本</b>中，自動把「主動亮牌攔截＋高兵優打爭權圍殲」串聯起來，全力追打紅軍主力換取木塊與斬將分；同時強烈抑制「隨意分兵拆弱自己」與「白白讓權」！</li>
      </ul>
    </section>

    <!-- ==================== 第三章 ==================== -->
    <section class="chapter" id="ch3">
      <h2 class="chap-hdr">第三章｜迷霧與掃雷心理學：單格修正速算、全色清場與空白歸隊術</h2>

      <p>《赤水情報戰》最獨特的魅力，就是把傳統戰棋的偵查全部簡化為一條直覺公式：<b>兩顆六面骰（紅藍各一）加上單格修正後總和 9 以上即翻牌（天然雙六必中）</b>。兩千四百局累計 <b>9,667 次偵查</b> 的紀錄告訴我們：懂不懂這條公式的數學與心理邊界，直接決定你是「掃雷神探」還是「撲空送權王」。</p>

      <div class="fig-box">
        <img src="assets/guide/g03_fog_and_recon_math.png?v={VER}" alt="四色問號迷霧心理學與單格偵查修正實景速算" />
        <div class="fig-cap">圖例三：真實川黔版圖實景速算——孤影極危（＋3）、三影滲透、五影鐵桶與 65.8% 空白欺敵真相</div>
      </div>

      <h3>3.1 新手必背的「單格敵霧密度」紅黃綠燈</h3>
      <div class="formula-box">
        <span class="f-label">★ 單格偵查總修正 ＝ 敵問號數修正（1枚＋3、每多1枚−1、封頂−3） ＋ 同格己方算子數（每枚＋1） ＋ 情報標記（＋2） ＋ 同格偵察兵（＋1） ＋ 表別與地形修正</span>
        翻牌分級結果：<b>11 以上</b>（揪真身保留主動權／翻空白改雙方爭權）｜<b>9～10</b>（翻開算子並觸發雙方爭權）｜<b>7～8</b>（雖未翻牌仍掛上「情報」標記，觸發對手奪權）｜<b>6 以下</b>（撲空，失敗計數 ＋1，觸發對手奪權）
      </div>
      <ul>
        <li><b>🔴 紅燈極危（單格只留 1 枚問號）</b>：基礎修正高達 <b>＋3</b>，對手只要拿兩顆骰子擲出 <b>6 點以上（高達 72.2% 機率）</b>就一發掀牌！如果還被偵察兵貼上「情報（＋2）」，擲 4 點以上幾乎必穿！<b>切記：永遠別讓攜帶重兵或最高統帥的真身當孤單 1 枚問號暴露在前線！</b></li>
        <li><b>🟡 黃燈標準（2～3 枚問號同格疊放）</b>：2 枚（＋2）仍屬偏薄，<b>3 枚同格（＋1）</b>是進攻與防禦的黃金甜蜜點——既不會把全部問號全塞死在一格而失去佯動方向，也能把對手未加修正的掃雷成功率壓低到四成左右。</li>
        <li><b>🟢 綠燈鐵桶（4～7 枚以上厚霧）</b>：藍腦在二代給 <code>向友軍靠攏疊厚霧</code> 打出高達 {wt("＋0.83", True)} 的權重！當你需要守住貴陽、遵義或保護毛澤東／蔣中正時，把兩三支同色部隊的問號合疊在一起（4 枚修正 0、5 枚 −1、7 枚起封頂 −3），對手幾乎掃不穿，只能被迫先派偵察兵或大軍壓境疊加己方算子！</li>
      </ul>

      <h3>3.2 三種偵查表怎麼選？兩千四百局揭曉最強破霧王牌！</h3>
      <table class="rtbl">
        <thead>
          <tr>
            <th style="width:20%;">偵查方式</th>
            <th style="width:24%;">啟動條件與射程</th>
            <th style="width:26%;">專屬修正特色</th>
            <th style="width:30%;">兩千四百局白箱實戰用法</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>表一·實兵／情報偵查</b><br/>（累計 5,210 次）</td>
            <td>同格有己方單位，<b>或全圖任一已掛【情報】之敵問號</b></td>
            <td>國軍五城機場三格空援 <b>＋1</b>；山霧格 <b>−1</b></td>
            <td>別硬撞無情報的厚霧！先用偵察兵（＋1 兼貼情報 ＋2）或曾希聖／薛岳遠程掛情報後，再遠距點名狙擊！</td>
          </tr>
          <tr>
            <td><b>表二·空軍高空偵照</b><br/>（累計 2,920 次）</td>
            <td>藍方專屬：運作中五大機場 <b>3 格內非山霧格</b></td>
            <td>免進敵格即可遠程掃雷；高山 4 級以上 <b>−1</b>；雙一濃霧停飛</td>
            <td>極適合掃平地與河谷的紅軍孤影（如赤水、瀘州、貴陽周邊）；遇高山與山霧區改交給保安團！</td>
          </tr>
          <tr>
            <td><b>表三·游擊／保安團滲透</b><br/>（累計 1,418 次）</td>
            <td>紅方⚫黑游擊隊、藍方⚪地方保安團（須同格）</td>
            <td><b>地形馴染 ＋1 且完全無視山霧 −1！</b></td>
            <td><b>全遊戲最被低估的破霧王牌！</b>一代藍腦權重達 {wt("＋0.62", True)}，靠白保安團專鑽山霧創下 <b>793 次紅軍全色清場</b>！</td>
          </tr>
        </tbody>
      </table>

      <h3>3.3 空白歸隊與「主動翻牌」：九成新手沒看懂的隱藏神技</h3>
      <p>在《赤水情報戰》裡，空白問號遵循嚴格守恆：當敵方掃雷撤除一枚空白，或你用<b>【9. 主動翻牌】</b>（保留主動權且免奪權爭權！）把遠處閒置的空白示牌收回時，你可以<b>自由指定這枚空白歸入哪一支尚有空位的同色存活縱隊「本隊儲備欄」</b>。兩千四百局白箱的「空白歸隊決策頭」給出了極其清楚的優先順序：</p>
      <ul>
        <li><b>優先灌給兵力最厚的主力縱隊（或最高統帥隊）</b>：二代紅腦對「兵力木塊規模」權重高達 {wt("＋0.62", True)}、藍腦亦達 {wt("＋0.26", True)}！因為主力一旦打完仗暴露，只有靠本隊儲備裡的空白才能在【1. 隱匿佈霧】時立刻帶霧藏身；絕不要把寶貴空白浪費給原本問號就不缺的高速輕騎（紅腦權重 {wt("−0.45", False)}）！</li>
        <li><b>【9. 主動翻牌】兩大妙用（兩千四百局共施放 9,938 次！）</b>：① 把留在後方已經沒用的空白收進前線主力儲備，下一拍立刻保權蓋霧；② 當友軍已經殺入敵格或即將達標時，直接主動翻開己方真身明牌留駐（免花行軍拍！），緊接著同一波主動權直接發動圍殲或亮牌宣告勝局！</li>
      </ul>

      <div class="example-box">
        <div class="example-hdr">★ 3.4 新手實戰範例：如何用「偵察兵 ＋ 保安團表三滲透」零風險拆穿山霧？</div>
        <b>盤面</b>：紅軍將 3 枚紅色問號疊放在山霧格（單格 3 枚敵問號基礎 <b>＋1</b>，山霧格 <b>−1</b>）。若藍軍直接派一般主力進格用表一掃雷，總修正只有 <b>＋1（同格己軍）＋1（敵霧）−1（山霧）＝ ＋1</b>，兩骰須擲 8 以上（僅四成機率），極易撲空送權！<br/>
        <b>白箱高手連招</b>：① 先派 1 枚<b>藍方偵察兵</b>佈設至該格（立刻為格內紅問號掛上<b>情報 ＋2</b>，且同格偵察兵再給 <b>＋1</b>）；② 接著若搶回主動權，調<b>白色地方保安團</b>進格發動<b>表三滲透</b>（表三 <b>＋1 且完全無視山霧 −1</b>！）——總修正瞬間暴漲為 <b>＋1（敵霧）＋1（同格己軍）＋2（情報）＋1（偵察兵）＋1（表三）＝ ＋6</b>！兩骰只要擲出 <b>3 點以上（97.2% 機率）</b>直接掀牌，擲 5 以上更飆上 11＋ 大成功！
      </div>
    </section>

    <!-- ==================== 第四章 ==================== -->
    <section class="chapter" id="ch4">
      <h2 class="chap-hdr">第四章｜換位讀心與「反預判」：一千二百局換邊心理博弈實證</h2>

      <p>暗棋戰棋最過癮的地方，就是「猜測對手的想法，並且預判對手的預判」。為了檢驗心理戰在《赤水情報戰》裡究竟有多大威力，我們進行了一場極具戲劇張力的<b>一千二百局「換邊心智預判」實驗</b>：把第一輪學成一千二百局的紅藍大腦凍結互換，裝進全新白紙大腦的腦海裡——讓<b>新紅軍帶著前世當過一千二百局藍軍的經驗來讀穿藍軍</b>，讓<b>新藍軍帶著前世當過一千二百局紅軍的經驗來讀穿紅軍</b>！</p>

      <div class="fig-box">
        <img src="assets/guide/g04_mindreading_warfare.png?v={VER}" alt="換邊心智預判與反讀心心理博弈實戰解剖" />
        <div class="fig-cap">圖例四：一千二百局雙向讀心實測解剖——四步讀心迴圈、八項心智預判權重與真實戰役翻盤實例</div>
      </div>

      <h3>4.1 兩萬兩千次即時預判檢驗：心理讀心真的猜得中嗎？</h3>
      <p>我們把戰場上所有合法行動歸納為八大戰略族群（如果純靠盲猜，猜中對手下一步首選的隨機基準只有 <b>12.5%</b>，猜中前三只有 <b>37.5%</b>）。在一千二百局、累計 <b>22,665 次嚴格零作弊公開預判</b>裡，雙腦交出了令人驚嘆的實測成績：</p>
      <ul>
        <li><b>紅軍讀穿藍軍（11,282 次實測）</b>：在情報戰最濃烈的 <b>第 03 關《川南星火》首位命中率飆到 60.6%（隨機的 4.8 倍！）</b>，硬生生把無預判時代慘敗的 19% 勝率翻盤成 <b>55% 勝率</b>！在雙統帥大戰 <b>第 06 關《貴陽保衛戰》首位命中率同樣高達 54.7%</b>、壓軸 <b>第 12 關達 23.7%</b>！</li>
        <li><b>藍軍讀穿紅軍（11,383 次實測）</b>：全場<b>前三命中率高達 54.1%</b>（高出隨機整整 16.6 個百分點）！在 <b>第 02 關《皎平渡》首位命中率達 44.9%（前三 72.2%）</b>，在第 07 至 11 關更是連續五關穩定鎖定紅軍兩成以上首位動向、五成六至七成八前三動向！</li>
      </ul>

      <h3>4.2 新手馬上能照抄的「三招有效讀心術」與「一招反讀心術」</h3>
      <div class="two-col">
        <div class="card-box green">
          <h4>白箱驗證必賺的「三招讀心實戰法」</h4>
          <ol style="margin-bottom:0;">
            <li><b>預判對手將衝目標或機場 → 搶先反制攔截</b>（紅 {wt("＋0.55", True)}／藍 {wt("＋0.34", True)}）：全場最強雙邊共識！只要算準對手真身離勝利格或機場只剩一拍，立刻搶權把主力卡進該格或直接先達標！</li>
            <li><b>換位圈定「最像真身」高嫌疑問號掃雷</b>（紅 {wt("＋0.19", True)}／藍 {wt("＋0.30", True)}）：別隨機瞎掃邊緣問號！問自己：「如果我是對手，為了贏這關，我的主力真身現在一定走在哪條走廊上？」集中掃雷火力與偵察兵在該走廊！</li>
            <li><b>讀到敵軍將圍殲或斬首 → 立刻護駕蓋霧</b>（紅 {wt("＋0.15", True)}）：看到對手把重兵壓到你暴露統帥或殘血名將隔壁，不要心存僥倖，當拍立刻蓋霧或撤離！</li>
          </ol>
        </div>
        <div class="card-box red">
          <h4>被對手看穿怎麼辦？學會「反讀心變拍」！</h4>
          <p style="margin-bottom:8px;">換邊實驗抓到了一個極為精采的真實心理戰現象——<b>「反讀心演化」</b>：</p>
          <ul style="margin-bottom:0;">
            <li>在<b>第 01 關《烏江一》</b>，前 25 局雙方猜中率還有 <b>10.5%</b>，但紅軍意識到固定走法容易被藍軍堵截後，後 25 局主動切換北走梵淨山與西走鎮雄的節奏，把猜中率硬生生打成 <b>0.8%</b>！</li>
            <li>在<b>第 02 關《皎平渡》</b>，猜中率也從前 25 局的 <b>27.6%</b> 被紅軍反讀心壓回 <b>9.8%</b>！</li>
            <li><b>對人實戰口訣</b>：開局偶爾選擇非典型路徑（例如在劇本 06 先威脅遵義再急轉貴陽），但<b>不要過度大繞路（−0.61）</b>，保持「隨時都能直奔任一目標」的雙威脅走位才是最高段的欺敵！</li>
          </ul>
        </div>
      </div>

      <h3>4.3 血淚警示：為什麼新藍腦「前三猜中率 54.1% 卻反而輸更多」？</h3>
      <div class="example-box">
        <div class="example-hdr">★ 兩千四百局最有價值的「人性化心理盲點」教材（給所有進階玩家與藍方指揮官！）</div>
        打開換邊新藍腦的白箱權重，我們發現它完美重演了人類棋手換邊時最常犯的<b>兩大致命心魔</b>：<br/>
        <b>心魔一·「帶入對手思維，反而忘掉己方看家本領」</b>：一代舊藍腦靠 <code>表三白地方保安團滲透（＋0.62）</code> 狂掃紅軍 490 次全色清場；但換邊新藍腦滿腦子裝著紅軍的正面對攻思維，竟然把表三滲透打成全腦最低負權重 {wt("−0.29", False)}，自廢最強破霧武功！<br/>
        <b>心魔二·「光顧著猜敵人，卻沒動手搶權與護駕」</b>：新藍腦雖然高達 54.1% 猜中紅軍前三意圖，但在奪權頭卻給 <code>預判敵將達標時搶權（−0.33）</code> 與 <code>預判敵將斬首時搶權（−0.11）</code> 打負分，對蔣中正的 <code>統帥護駕</code> 也僅 {wt("−0.03", False)}——等於<b>「腦子裡早就看出紅軍要衝來斬蔣中正了，手上卻捨不得花迴避搶主動權，也沒把蔣中正蓋回迷霧！」</b><br/>
        <b>給人類玩家的啟示</b>：讀心只是起點，<b>「讀懂危機 → 搶回主動權 → 動手護駕或攔截」</b>這三拍連起來才算真正打贏心理戰！
      </div>
    </section>

    <!-- ==================== 第五章 ==================== -->
    <section class="chapter" id="ch5">
      <h2 class="chap-hdr">第五章｜毛蔣雙統帥斬首護駕與「一骰兩用」名將保衛戰</h2>

      <p>第二版大減法最讓人熱血沸騰的兩大新規，就是<b>「毛澤東與蔣中正最高統帥覆滅即敗」</b>以及<b>「一骰兩用將領戰死（＋2 分）」</b>。兩千四百局裡共有 <b>641 位史實名將戰死沙場</b>（平均每 3.7 局就有 1 位名將陣亡！）、<b>188 局直接因雙統帥覆滅一劍封喉</b>。</p>

      <div class="fig-box">
        <img src="assets/guide/g05_commander_decapitation.png?v={VER}" alt="雙統帥斬首護駕大翻盤與一骰兩用名將陣亡榜" />
        <div class="fig-cap">圖例五：毛蔣雙統帥生死大逆轉（斬毛 55→24、斬蔣 37→72）、一骰兩用紅藍骰示範與名將高危榜</div>
      </div>

      <h3>5.1 雙統帥攻防心法：從紅軍「前世當藍軍」學懂的保帥與獵帥</h3>
      <p>在一代無預判時代，紅軍不知道藍軍多愛盯著毛澤東（軍委縱隊 7 塊）空襲圍殲，把 <code>統帥護駕</code> 放任在 {wt("−0.49", False)}，結果毛澤東慘遭覆滅 <b>55 次</b>！到了二代換邊讀心，帶著舊藍軍記憶的新紅腦一舉把 <code>統帥護駕</code> 拉升整整 0.95 分至 {wt("＋0.46", True)}，把毛澤東覆滅砍半至僅 <b>24 次</b>（第 08、10 關甚至達成 <b>0 次覆滅！</b>），同時反把 <code>統帥獵殺</code> 推到 {wt("＋0.40", True)}，狂斬蔣中正 <b>72 次</b>！</p>
      <ul>
        <li><b>紅軍護毛澤東三口訣</b>：① <b>先鋒開路，軍委殿後</b>（第 07 關由輕裝紅一、紅三開道，別拿毛澤東硬撞川軍）；② <b>遠離藍機場三格空襲圈</b>（除非有周恩來全軍蓋霧兜底）；③ <b>只要軍委暴露且藍軍逼近，奪權優先級排第一</b>（紅奪權護帥權重 {wt("＋0.33", True)}）！</li>
        <li><b>藍軍護蔣中正三口訣</b>：① <b>貴陽與昆明行營僅 6 塊，絕不能單獨扛紅一＋紅三兩隊合圍</b>；② <b>蔣中正本人手握 2 次「全軍督整」總部特技</b>（保留主動權且令全圖所有暴露藍軍一齊蓋回問號補霧！），見紅軍逼近城下立刻蓋霧移防；③ <b>利用薛岳「伯陵合圍」與五城空偵把紅主力釘死在城外</b>！</li>
      </ul>

      <h3>5.2 二十二位史實將領特技實戰階梯（2,400 局累計施放 6,680 次！）</h3>
      <p>白箱紅腦給 <code>發動將領特技</code> 高達 {wt("＋0.60", True)} 權重——因為絕大多數將領特技<b>完全保留主動權</b>，等於「免費白賺一拍超強效果」！新手不必一次背齊 22 位，先按四大戰場角色記住最關鍵的施放時機：</p>

      <table class="rtbl">
        <thead>
          <tr>
            <th style="width:19%;">戰術分類</th>
            <th style="width:27%;">紅軍代表將領</th>
            <th style="width:27%;">藍軍代表將領</th>
            <th style="width:27%;">白箱實戰黃金施放時機</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>全軍蓋霧與保命</b></td>
            <td><b>周恩來</b>（2次全軍蓋霧）<br/><b>毛澤東</b>（偵＋2／敵−2＋蓋霧）<br/><b>董振堂</b>（擋 2 塊戰損）</td>
            <td><b>蔣中正</b>（2次全軍蓋霧）<br/><b>王家烈</b>（領迴避＋原地蓋霧）<br/><b>孫渡</b>（清情報＋領迴避）</td>
            <td>主力打完硬仗暴露、或雙統帥面臨合圍空襲前<b>先保權蓋霧</b>，瞬間讓敵方鎖定全部落空！</td>
          </tr>
          <tr>
            <td><b>改骰奪權與神速</b></td>
            <td><b>朱德</b>（任意一骰改 6 點）<br/><b>林彪</b>（奪權必成／行軍＋2）<br/><b>陳賡</b>（自動奪船免奪權）</td>
            <td><b>吳奇偉</b>（任意一骰改 6 點）<br/><b>上官雲相</b>（行軍移動力＋2）</td>
            <td>留到<b>關鍵奪權、決戰野戰開火或衝線奪船</b>才開！陳賡特技是第 02 關皎平渡必勝引擎。</td>
          </tr>
          <tr>
            <td><b>遠程破密與封江</b></td>
            <td><b>曾希聖</b>（全圖指定格掛情報）<br/><b>羅炳輝</b>（破上限投疑兵＋掛情報）<br/><b>黔北支隊</b>（掛情報＋敵減速−1）</td>
            <td><b>薛岳</b>（全圖掛情報＋下次偵查＋2）<br/><b>潘佐／廖澤</b>（收繳渡船重封江）</td>
            <td>開局或準備大掃雷前先開曾希聖／薛岳，把目標格修正硬拉 ＋2～＋4，大幅減少掃空送權！</td>
          </tr>
          <tr>
            <td><b>野戰猛攻與築碉</b></td>
            <td><b>彭德懷</b>（下次偵查或開火＋2）<br/><b>徐策</b>（直損 1 塊或表三＋2）</td>
            <td><b>周渾元／何鍵</b>（首輪築碉敵−2）<br/><b>郭勛祺</b>（川境＋1／特技再＋2）</td>
            <td>彭德懷、郭勛祺配合主力開火易觸發「致命重創」；周渾元、何鍵坐鎮城關可硬扛紅軍衝鋒！</td>
          </tr>
        </tbody>
      </table>

      <h3>5.3 新手實戰範例：一次「一骰兩用斬將 ＋2 分」如何直接改寫勝負？</h3>
      <div class="example-box">
        <div class="example-hdr">★ 劇本四《遵義一》純戰鬥積分 7 分賽點：殘血名將的雙倍殺機</div>
        <b>盤面</b>：紅藍戰損目前 <b>紅 4 分對藍 5 分</b>（先達 7 分即勝）。藍軍剛在婁山關將彭德懷紅三軍團打殘至僅剩 <b>1 顆紅木塊</b>，此時吳奇偉藍軍主力再對紅三軍團開火命中 1 塊，打掉紅三軍團最後一顆木塊！<br/>
        <b>一骰兩用結算</b>：首先移除紅三軍團最後 1 塊木塊，藍方得分升至 <b>6 分</b>；接著<b>直接看剛才那次命中的紅藍骰點數</b>——若當時擲出紅骰 {die(3, "red")} 對藍骰 {die(6, "blue")}（藍骰大於紅骰），彭德懷當場壯烈戰死，藍方額外再賺 <b>＋2 斬將分</b>，直接飆至 <b>8 分（達標 7 分）一舉終結戰局！</b>反之若當時擲出 {die(5, "red")} 對 {die(4, "blue")}（平手或紅骰較大），彭德懷則成功突圍逃離，藍方僅停在 6 分，紅方保住翻盤生機！<br/>
        <b>保將檢核清單</b>：① 帶將領縱隊跌到 <b>1～2 塊</b> 時，切忌原地硬拼，立刻啟動【1. 隱匿佈霧】或【3. 合併整編】補厚；② 董振堂「殿後鐵盾」能免費幫同格紅軍擋下 2 塊戰損，常是保住毛澤東或林彪不遭斬首的最後防線！
      </div>
    </section>

    <!-- ==================== 第六章 ==================== -->
    <section class="chapter" id="ch6">
      <h2 class="chap-hdr">第六章｜非輪流【主動權】節奏大師課：免骰連打與奪權／爭權精算</h2>

      <p>許多玩慣傳統回合制戰棋的新手，剛玩《赤水情報戰》最大的震撼就是：「<b>為什麼對手剛才已經動了三次，現在居然還是他動？</b>」因為本作純正承襲《大西洋追逐戰》的<b>非輪流制主動權核心</b>——只要你執行的行動結尾屬於「保留主動權」，你就能像打連擊拳一樣連續佈局，直到執行行軍（移交）或在奪權／爭權中易手！</p>

      <div class="fig-box">
        <img src="assets/guide/g06_initiative_tempo_matrix.png?v={VER}" alt="非輪流主動權節奏控制與奪權爭權黃金決策樹" />
        <div class="fig-cap">圖例六：免骰三連擊黃金公式、奪權必搶五訊號、改領迴避三大時機與「山霧翻倍」隱藏秘技</div>
      </div>

      <h3 class="print-break-before">6.1 學會「先保權、再收尾」：每波主動權多賺兩拍！</h3>
      <p>觀察兩千四百局紀錄，高勝率大腦從不在拿到主動權的第一拍就急著【2. 行軍移動】（因為行軍完直接交權，白白斷送連打機會！）。請養成這個<b>三拍肌肉記憶</b>：</p>
      <ol>
        <li><b>先檢查保權動作</b>：場上有暴露主力想躲起來？先按<b>【1. 隱匿佈霧】</b>！後方有多餘空白要收回前線儲備，或前線真身要亮牌就位？先按<b>【9. 主動翻牌】</b>！這兩招完全免費保留主動權。</li>
        <li><b>再放特技與空地偵察兵</b>：要開曾希聖／薛岳掛情報、周恩來／蔣中正全軍蓋霧，或派偵察兵去空地伏哨（每波主動權首次空地佈哨保留主動權！）？全部趁現在一口氣放完！</li>
        <li><b>最後才打高風險或交權行動</b>：鋪墊全部完成後，再發動<b>【4. 偵查掃雷】</b>（若擲 11 以上揪出真身還能續保主動權直接接著圍殲！）、<b>【5. 圍殲交戰】</b>，或用<b>【2. 行軍移動】</b>調整陣型並把爛攤子甩給對手！</li>
      </ol>

      <h3>6.2 奪權（兩骰 ≥ 9）與爭權（各擲一骰）的兩千四百局精算</h3>
      <div class="callout blue">
        <div class="callout-title">💡 白箱發掘的「山霧迴避翻倍術」（紅 ＋0.17 ／ 藍 ＋0.30）</div>
        當對手觸發【奪權】而你決定「放棄奪權、改領 1 枚迴避機動標記」時，系統會讓你挑選要把這枚迴避交給哪一支存活縱隊保管。<b>高手秘訣：優先交給停在「山霧格」的縱隊（或經常鑽山霧的黑游擊／白保安團）！</b>因為消耗位於山霧格之縱隊持有的迴避標記時，奪權／爭權加值直接從 <b>＋1 翻倍為 ＋2</b>，關鍵時刻能把原本五五開的奪權瞬間拉成八成必勝！
      </div>
      <ul>
        <li><b>什麼時候「必搶奪權」？</b>① 失敗計數已達 <b>2 以上</b>（紅 {wt("＋0.56", True)}／藍 {wt("＋0.69", True)}，成功率破七成）；② 預判對手下一拍就要踏入目標格宣告勝局（紅 {wt("＋0.52", True)}／藍 {wt("＋0.51", True)}）；③ 己方同色只剩最後一支暗牌瀕臨全色清場（紅 {wt("＋0.50", True)}）；④ 對手主力或統帥剛暴露可立即反殺（藍 {wt("＋0.49", True)}）；⑤ 己方毛澤東／蔣中正暴露遇險（紅 {wt("＋0.33", True)}／藍 {wt("＋0.34", True)}）。</li>
        <li><b>什麼時候「放棄奪權改領迴避」？</b>失敗計數為 0 且場上無即刻危機（硬擲兩骰 ≥ 9 僅 27.8%），或積分劇本領先求穩時，穩收一枚迴避（特別放進山霧格存著）反而更划算！</li>
      </ul>
    </section>

    <!-- ==================== 第七章 ==================== -->
    <section class="chapter" id="ch7">
      <h2 class="chap-hdr">第七章｜山地野戰四千場微操與「零分機場」破局指南</h2>

      <p>一旦雙方真身在同格爆發【5. 圍殲交戰】，就會展開最多三輪的<b>三區山地野戰板</b>（遠區／近區／貼近區），每 3 顆木塊自動編成一個戰鬥梯隊（木塊數即為該梯隊火力加值 ＋1～＋3，主力梯隊再加將領戰術值）。兩千四百局累計 <b>4,376 場野戰</b>，揭示了紅藍兩軍截然相反的致勝操盤法。</p>

      <div class="fig-box">
        <img src="assets/guide/g07_mountain_battle_and_airbases.png?v={VER}" alt="三區山地野戰微操鐵律與零分機場破局術" />
        <div class="fig-cap">圖例七：四千三百七十六場三區山地野戰紅藍操盤對照，與五大史實機場 531 次攻克破局真相</div>
      </div>

      <h3>7.1 紅藍野戰板「完全相反」的黃金口訣</h3>
      <div class="two-col">
        <div class="card-box red">
          <h4>🔴 紅軍野戰操盤：壓近、手榴彈穿插、優勢不撤！</h4>
          <ul style="margin-bottom:0;">
            <li><b>善用近戰穿插手榴彈</b>（二代 {wt("＋0.24", True)}）：每梯隊每戰限用 1 次，位於貼近區（或名將在近區）即可無視藍軍碉堡與山地掩護直接爆破（兩骰 10 拔 1 塊、11 以上拔 2 塊）！</li>
            <li><b>優勢果斷續戰殲滅</b>（一代 {wt("＋0.52", True)}）：只要兵力佔優就別輕易脫離，打光對手最後一塊拚一骰兩用斬將＋2 分！</li>
            <li><b>劣勢開山地掩護減傷</b>（一代 {wt("＋0.31", True)}），遇致命重創或殘血名將時直接<b>消耗迴避安全撤離</b>（二代 {wt("＋0.18", True)}），絕不拿黑游擊隊（火力 −1）硬拼藍軍主力！</li>
          </ul>
        </div>
        <div class="card-box blue">
          <h4>🔵 藍軍野戰操盤：拉遠吃 ＋1、忌原地呆站、善用築碉！</h4>
          <ul style="margin-bottom:0;">
            <li><b>中央軍核心鐵律——向後拉開遠區！</b>：二代藍腦給 <code>藍中央軍向遠區拉開</code> 打出高達 {wt("＋0.54", True)} 的壓倒性權重！藍塊在遠距與極遠射程常態 <b>＋1 火力</b>，千萬別跟紅軍進貼近區打白刃戰！</li>
            <li><b>嚴禁原地不動挨打</b>（一代 {wt("−0.30", False)}）：不僅會被紅軍壓近，原地不動還會讓對手下輪觸發<b>「標定射界（＋1）」</b>！</li>
            <li><b>進攻看「慢速先動、快速後動」</b>：通常紅軍較快、藍軍較慢，藍軍要先預判紅軍會向前逼近，提早後撤拉開距離，必要時靠周渾元／何鍵首輪築碉 −2 扛住爆發！</li>
          </ul>
        </div>
      </div>

      <h3>7.2 破除新手最大迷思：機場守軍「不計分」，為何紅軍仍狂攻 742 次？</h3>
      <p>第二版明確規定：重慶、貴陽、昆明（各 3 塊）與瀘州、宜賓（各 2 塊）的預設藍軍警備守軍，屬於城市防務部隊，<b>擊潰不計入戰損積分</b>。許多新手以為「打機場沒分數所以不用打」，但一代紅腦歷經千局後卻從負權重一口氣逆轉出高達 {wt("＋0.55", True)} 的<b>機場純壓制權重</b>，兩千四百局累計狂攻 <b>742 次、攻克 531 次</b>（貴陽 234 次、昆明 124 次、瀘州 120 次、宜賓 41 次、重慶 12 次）！原因有三：</p>
      <ol>
        <li><b>直接一招贏下五大關卡</b>：第 03、09 關只要清光並留駐瀘州或宜賓守軍即刻宣告紅勝；第 06 關攻貴陽、第 11 關攻昆明、第 12 關雙控遵義與貴陽，全都要先拔掉機場守軍！</li>
        <li><b>徹底拔掉藍軍三格空軍天眼</b>：守軍清光且有紅軍明牌真身留駐時，該機場立刻停飛——藍軍在半徑三格內全面喪失空軍高空偵照與空襲轟炸（注意：紅真身撤離後機場會復飛，建議留一支輕裝小隊看守！）。</li>
        <li><b>先挑 2 塊守軍的軟柿子（瀘州、宜賓）下手</b>：小城守軍僅 2 塊且無將領，只要 4 塊正規紅軍或 3～4 塊黑游擊隊配合特技就能快速拿下；反之大城（3 塊＋首輪城防 −1）則須出動 6 塊以上主力強攻，切忌拿 1～2 塊小隊送頭！</li>
      </ol>

      <h3>7.3 三區山地野戰一輪完整示範（紅一主力 8 塊 強攻 藍軍中央軍 6 塊）</h3>
      <div class="example-box">
        <div class="example-hdr">★ 實戰拆解：梯隊分堆、近戰穿插、標定射界與「慢速先動、快速後動」</div>
        <b>開戰佈陣</b>：林彪紅一軍團（8 塊、移動力 4）自動分成 <b>3＋3＋2 三個梯隊</b>；吳奇偉中央軍（6 塊、移動力 3）自動分成 <b>3＋3 兩個梯隊</b>，首輪雙方預設位於近區與遠區對峙。<br/>
        <b>① 開火與近戰穿插</b>：紅方主力 3 塊梯隊加林彪戰術 <b>＋2</b>（總修正 ＋5）朝敵開火，擲出紅骰 {die(6, "red")} ＋ 藍骰 {die(6, "blue")} 觸發<b>致命重創</b>（不只拔 2 塊，再多拔 1 塊且敵脫離 −2！）；緊接著貼近／近區紅軍發動每戰一次的<b>近戰穿插手榴彈</b>，完全無視藍軍關隘掩護再爆破 1 塊！<br/>
        <b>② 機動階段（慢速先動、快速後動）</b>：藍方移動力 3 較慢須<b>先決定機動</b>——依白箱藍腦核心鐵律（{wt("＋0.54", True)}），吳奇偉果斷把梯隊<b>向後拉回遠區</b>吃中央軍遠距 ＋1 且躲避敵方下輪「標定射界（＋1）」；紅方移動力 4 較快可<b>看穿藍方動向後再後動</b>，若兵力大優則果斷跟進壓近持續絞殺，若己方受損則開山地掩護減傷或改耗迴避脫離！
      </div>
    </section>

    <!-- ==================== 第八章 ==================== -->
    <section class="chapter" id="ch8">
      <h2 class="chap-hdr">第八章｜十二場戰役循序通關路線圖 ＆ 網頁版白箱雙腦實戰練功法</h2>

      <p>《赤水情報戰》十二場正式戰役依參戰縱隊規模由小到大編排（由 3 隊循序擴展至 12 隊全圖決戰），強烈建議新手照著下方四大階段依序開荒，每一關都能練透一項核心心理戰技巧！</p>

      <div class="fig-box">
        <img src="assets/guide/g08_twelve_scenarios_roadmap.png?v={VER}" alt="新手循序通關路線圖與十二場戰役白箱數據總覽" />
        <div class="fig-cap">圖例八：新手四階段循序通關路線圖——十二場戰役先手方、勝利原型與兩千四百局實測破局口訣</div>
      </div>

      <h3>8.1 十二場戰役雙邊開局手筋與新手避坑速查表</h3>
      <table class="rtbl">
        <thead>
          <tr>
            <th style="width:13%;">關卡（先手）</th>
            <th style="width:17%;">勝利類型與節奏</th>
            <th style="width:35%;">🔴 紅方新手致勝手筋</th>
            <th style="width:35%;">🔵 藍方新手致勝手筋</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>01 烏江一</b><br/>藍方先手</td>
            <td>抵達對破霧<br/>均 22 動</td>
            <td>用羅炳輝「烏江空城計」加塞疑兵，切忌每局只奔同一點，交替威脅鎮雄與梵淨山壓低藍方預判率！</td>
            <td>把握藍先手與三處斷橋，派黔北保安團緊貼 1807／1907 表三滲透掃紅霧，翻出紅九與游擊雙真身即勝！</td>
          </tr>
          <tr>
            <td><b>02 金沙一</b><br/>紅方先手</td>
            <td>抵達對積分<br/>均 27 動</td>
            <td>陳賡幹部團直奔★皎平渡開「奇襲奪船」免奪權北渡，林彪紅一在南岸擋住孫渡並逼退潘佐！</td>
            <td>紅軍路線集中（藍讀穿高達 44.9%！），潘佐先「封江收船」拖延，孫渡火速北追集火賺滿 5 戰損分！</td>
          </tr>
          <tr>
            <td><b>03 赤水一</b><br/>藍方先手</td>
            <td>雙破霧／機場<br/>均 30 動</td>
            <td>三支黑游擊十二枚問號大擺竹海迷陣！善用表三滲透偷襲瀘州或宜賓 2 塊小機場，或抓出全部白真身！</td>
            <td>善用瀘宜雙機場三格空偵 ＋ 川南保安團表三滲透，但務必留 1 支川軍協防瀘州以免被黑游擊偷家！</td>
          </tr>
          <tr>
            <td><b>04 遵義一</b><br/>紅方先手</td>
            <td>純戰鬥 7 分<br/>均 88 動</td>
            <td>469 場血戰之關！彭德懷奇襲婁山關打王家烈（戰術 −1），務必斬殺王家烈賺 ＋2 分並避開周渾元硬殼！</td>
            <td>王家烈切忌孤守送頭，立刻後撤靠攏吳奇偉與周渾元疊厚霧，靠中央軍遠距 ＋1 狙殺紅軍殘血名將！</td>
          </tr>
          <tr>
            <td><b>05 遵義二</b><br/>藍方先手</td>
            <td>重兵集結<br/>均 33 動</td>
            <td>藍先手後成超級血戰！務必先用「苟壩新三人團」解鎖毛澤東與周恩來全軍蓋霧，再以紅一＋紅三壓進打鼓新場！</td>
            <td>把握先手優勢，周渾元與王家烈搶先靠攏 1508 打鼓新場築碉固守，拖住紅軍合兵並靠郭勛祺自古藺南壓！</td>
          </tr>
          <tr>
            <td><b>06 烏江二</b><br/>藍方先手</td>
            <td>雙統帥攻城<br/>均 16 動</td>
            <td>紅軍可同時威脅貴陽空城與蔣中正行營！抓準蔣中正僅 6 塊破綻，先清守軍再以兩大主力合圍斬首！</td>
            <td><b>切忌把蔣中正孤留在貴陽硬扛！</b>善用薛岳特技破紅霧，見紅主力南下立刻用蔣中正「全軍督整」蓋霧移防！</td>
          </tr>
          <tr>
            <td><b>07 赤水二</b><br/>紅方先手</td>
            <td>扎西整編<br/>均 15 動</td>
            <td>先讓無輜重的輕裝先鋒紅一、紅三開路，護送毛澤東進 1206 扎西立刻完成整編卸輜重，全軍速度瞬間暴升！</td>
            <td>趁紅軍未整編前僅 2 點移動力，郭勛祺與川軍全力卡死扎西通道或鎖定暴露軍委搶攻，壓縮紅軍整編空間！</td>
          </tr>
          <tr>
            <td><b>08 金沙二</b><br/>紅方先手</td>
            <td>穿霧對破霧<br/>均 24 動</td>
            <td>充分利用烏蒙山霧格（敵表一 −1、迴避加值翻倍 ＋2），護住毛澤東穩步穿霧北上巧家、會理或西昌！</td>
            <td>雲海山霧正是滇北地方保安團主場！派保安團滲透破紅霧，同時集結重兵搶佔昭通或鎮雄鎖死紅軍退路！</td>
          </tr>
          <tr>
            <td><b>09 赤水三</b><br/>紅方先手</td>
            <td>癱機場／封江<br/>均 40 動</td>
            <td>全遊戲最烈川南血戰（652 場野戰）！迅速卸輜重並奪船跨江，集中火力強拆瀘州或宜賓 2 塊小機場最穩妥！</td>
            <td>死守瀘宜雙渡口並用潘佐／廖澤封江收船；若紅軍硬攻江北，藍軍同步集結 11 塊壓入興文或赤水縣反將一軍！</td>
          </tr>
          <tr>
            <td><b>10 烏江三</b><br/>紅方先手</td>
            <td>會師湘西<br/>均 50 動</td>
            <td>東征須集結 8 塊真主力破何鍵湘西鐵壁（湖南境內 ＋1 且首輪築碉 −2）——帶齊林彪彭德懷用近戰穿插硬撕！</td>
            <td>何鍵固守銅仁芷江當鐵砧，吳奇偉與王家烈由西側夾擊並搶佔湄潭或馬鬃嶺集結 11 塊切斷紅軍退路！</td>
          </tr>
          <tr>
            <td><b>11 金沙三</b><br/>藍方先手</td>
            <td>雙統帥逼宮<br/>均 60 動</td>
            <td>昆明與金沙江雙線施壓：逼蔣中正離開昆明就北奪渡口，蔣中正死守昆明就集重兵直搗春城斬首（41 次成功）！</td>
            <td>務必護住蔣中正昆明行營安全，同時動用【焚船斷渡】斷絕金沙江通道，或於宣威、盤縣集結 12 塊鎖死滇東！</td>
          </tr>
          <tr>
            <td><b>12 遵義三</b><br/>紅方先手</td>
            <td>全圖終極戰<br/>均 61 動</td>
            <td>五路終局全開！遵義與貴陽雙城、斬蔣中正、積分 12 分與三大出口四面開花，善用周恩來 2 次全軍蓋霧掌控大局！</td>
            <td>四省七路大軍協同！川黔保安團專破紅正規霧、中央軍重兵卡遵義與打鼓新場，並隨時警覺毛澤東突圍與斬蔣奇襲！</td>
          </tr>
        </tbody>
      </table>

      <h3>8.2 怎麼用線上網頁版「四代白箱總參謀」快速從新手練成宗師？</h3>
      <p>線上網頁版（<code>https://robin640411-beep.github.io/chishui-intel-war/</code>）已全面內建由這四千八百局淬鍊而出的<b>四代獨立凍結白箱雙腦</b>，點開上方<b>「🧠 雙腦核心」</b>即可為紅藍兩側自由混搭，善用三大練功工具一週就能脫胎換骨：</p>
      <ol>
        <li><b>第一站·開「👁 觀戰解說模式」偷師白箱思考</b>：任選一場劇本切入觀戰解說、按「單步推演」，畫面上方浮動電報欄會逐拍公開電腦的<b>「白箱主因」</b>、<b>「二階讀心預判敵下拍」</b>與<b>「反推敵猜我將出何招」</b>！點開<b>「🧠 雙腦核心」</b>更能即時透視每一代大腦的偏好與迴避鐵律！</li>
        <li><b>第二站·四代電腦階梯闖關挑戰</b>：初學者先從<b>【一代直覺白箱・大膽變招】</b>練起熟悉破霧；進階切換<b>【二代一階讀心・靈活奇謀】</b>體驗換邊預判；熟手挑戰在跨代錦標賽稱王的<b>【三代反反陽謀】</b>硬扛重兵明牌壓迫；最終挑戰預設最高階<b>【四代以真亂假】</b>，親身應對逆向空城與反陰險硬掃！</li>
        <li><b>第三站·紅藍雙邊互換實戰</b>：這正是換邊實驗教給我們最深刻的一課——<b>打完三場紅軍後，務必換邊執掌三場藍軍！</b>只有親手體驗過被孤影真身偷城與被重兵明牌壓迫的兩面焦慮，你才能真正修成「以正合、以奇勝」的頂級棋感！</li>
      </ol>
    </section>

    <!-- ==================== 第九章 ==================== -->
    <section class="chapter" id="ch9">
      <h2 class="chap-hdr">第九章｜四千八百局跨四代演化、二階反反陽謀與「以真亂假」</h2>

      <p>在完成前兩代兩千四百局分析後，我們進一步把實驗推向人類心理博弈的深水區：先讓第三代白箱掛載二代讀心大腦進行<b>「我預判了你的預判」二階遞迴對決（1,200 局）</b>，再破除傳統電腦不敢把真身當假餌的心理盲區，打造結合認知欺敵心理學的第四代<b>「以真亂假」白箱（1,200 局）</b>，最後展開 <b>960 局跨四代凍結總錦標賽</b>（全部 16 組紅藍世代配對 × 60 局），親眼見證了《孫子兵法》「凡戰者，以正合，以奇勝」在數據上活生生重演！</p>

      <div class="fig-box">
        <img src="assets/guide/g09_four_gen_psych_warfare.png?v={VER}" alt="四千八百局跨四代演化總錦標賽與以真亂假心理戰實證" />
        <div class="fig-cap">圖例九：四千八百局跨四代演化、九百六十局總錦標賽勝率矩陣與「以真亂假」四大招白箱裁判</div>
      </div>

      <h3>9.1 第三代「二階反反陽謀」悟出的三大突破（為何能橫掃一代與二代？）</h3>
      <p>在 540 局與 960 局兩次跨代錦標賽裡，第三代雙腦都繳出最穩固的統治級勝率（三代紅對二代藍高達 <b>78.3%</b>、三代藍對一代紅 <b>60.0%</b> 且對二代紅 <b>53.3%～65.0%</b>），關鍵在於悟出三條二代沒看透的深層兵法：</p>
      <ol>
        <li><b>終極讀心共識：不追敵人表面熱點，直接搶推己方勝局！</b>：當對手也會聲東擊西時，三代把 <code>傻追敵表面熱點</code> 雙雙重懲至全腦谷底（紅 {wt("−0.96", False)}／藍 {wt("−0.42", False)}），同時把 <code>預判敵欲搶線時加速推進己目標</code> 推至巔峰（紅 {wt("＋0.76", True)}／藍 {wt("＋0.71", True)}），以攻代守逼對手回防！</li>
        <li><b>藍軍史上最大戰略革命——「明牌重兵陽謀鐵壁」</b>：三代藍腦徹底放棄學紅軍躲霧（<code>隱匿佈霧</code> 翻為 {wt("−0.58", False)}），改將 <code>主動翻開真身留駐</code> 狂拉至 {wt("＋0.84", True)}、<code>木塊兵力優勢差</code> 翻倍至 {wt("＋1.22", True)}，同時重拾 <code>表三滲透</code>（{wt("＋0.24", True)}）與 <code>表二空偵</code>（{wt("＋0.20", True)}）並全力 <code>反獵毛澤東</code>（{wt("＋0.42", True)}）！把二代只斬毛 24 次的劣勢一口氣拉回毛 55 對蔣 58 的對等血戰！</li>
        <li><b>「真假聯動聲東擊西」平反復活</b>：純空白單飛依然死刑（藍 {wt("−0.60", False)}），但三代藍腦給 <code>同拍真身推進＋異格空白順路塞敵預測熱點</code> 打出亮眼正分 {wt("＋0.31", True)}——免費順路誘餌遠勝浪費主動權單飛！</li>
      </ol>

      <h3>9.2 第四代「以真亂假」人類心理戰實證：勝率暴衝，卻也暗藏清場爆雷！</h3>
      <p>許多棋手都知道，當聰明對手學會「不追假熱點、厚霧才是真身、孤影多半是空白」時，人類高手最陰險的反制正是<b>「以真亂假」</b>。白箱解鎖四招合法「以真亂假」動作並全零自學千二局後，給出了極度清醒的科學答案——<b>有施展「以真亂假」的對局，紅軍勝率由 46.3% 升至 51.4%（＋5.1%），藍軍更由 38.5% 暴衝至 48.0%（＋9.5%）！</b>但四招命運截然不同：</p>

      <div class="two-col">
        <div class="card-box green">
          <h4>✅ 封神兩大絕招（立刻學進你的兵器庫！）</h4>
          <ul style="margin-bottom:0;">
            <li><b>招式甲·逆向空城直插危區</b>（紅 {wt("＋0.31", True)}／藍 {wt("＋0.07", True)}）：紅軍拿非統帥真身孤影大膽走進藍軍機場或敵高危熱點，賭聰明對手誤判為「佯攻貴陽／瀘州的假空白」而不攔截；藍軍亦可反用直插紅方目標區！</li>
            <li><b>招式乙·孤影貼點搶權一劍封喉</b>（紅奪權 {wt("＋0.78", True)}／藍 {wt("＋0.21", True)}）：一旦假扮空白的孤影真身偷偷溜進目標格一格內、而對手還在跟假厚霧糾纏，<b>立刻壓上全力搶權亮牌絕殺</b>，這招榮登全奪權頭最高分！</li>
            <li><b>藍方限定·重兵孤影釣掃雷反咬</b>（藍 {wt("＋0.02", True)}／紅 {wt("−0.24", False)}）：藍中央軍每塊三千人血厚耐打，可用單格 ＋3 誘紅偏師翻牌再反吃；紅軍每塊僅千人切忌亂釣！</li>
          </ul>
        </div>
        <div class="card-box red">
          <h4>⚠️ 兩大翻車警鐘（為何四代紅反而慘敗三代藍？）</h4>
          <ul style="margin-bottom:0;">
            <li><b>警鐘一·過度拆孤影演戲必遭全色清場</b>：單格 1 枚孤影偵查修正高達 <b>＋3</b>！四代千二局裡國軍觸發紅軍全色清場竟暴增至 <b>503 次</b>（三代僅 227 次），因此白箱對 <code>無條件逆向踩熱點</code>（紅 {wt("−0.56", False)}）與 <code>為反叛節奏硬切以真亂假</code>（紅 {wt("−0.56", False)}／藍 {wt("−0.39", False)}）皆判重罰！</li>
            <li><b>警鐘二·以奇代正反遭陽謀平推</b>：四代藍軍吃過以真亂假的虧後，演化出「表一實兵硬掃 {wt("＋0.72", True)} ＋ 直接壓制熱點 {wt("＋0.34", True)} ＋ 逆算破霧 {wt("＋0.50", True)}」反陰險套裝（對二代紅 55% 零和局創紀錄！）；而過度沉迷陰謀、丟掉正兵基本功的四代紅，一撞上直接重兵推平的三代藍竟以 <b>23.3% 對 76.7%</b> 慘敗！</li>
          </ul>
        </div>
      </div>

      <div class="example-box">
        <div class="example-hdr">★ 宗師實戰示範：劇本六《貴陽空城》如何打出「以正合、以奇勝」的逆向空城絕殺？</div>
        <b>盤面</b>：紅軍已把紅一與紅五疊成 <b>3 枚紅問號厚霧</b> 逼近貴陽北側，藍軍三代腦（或人類高手）依經驗重兵卡死北線並準備掃雷這坨高嫌疑厚霧，同時認定剛從西側單獨溜進貴陽 1610 機場格的 <b>1 枚紅軍孤影</b> 只是「佯攻貴陽的空白疑兵」而不急著奪權攔截。<br/>
        <b>以真亂假絕殺</b>：殊不知這枚孤影正是紅軍抽出的 <b>紅三軍團 6 塊真身</b>！見藍軍為了省迴避選擇放棄奪權，紅方在下一拍直接發動<b>【9. 主動翻牌】</b>亮出紅三真身並緊接<b>【5. 圍殲交戰】</b>配合彭德懷特技（＋2 火力）強拆貴陽 3 塊機場守軍，瞬間癱瘓空軍並壓進貴陽城下！<br/>
        <b>最高心法</b>：平時九成時間照三代正兵基本功穩紮穩打（疊霧護帥、直推目標、精算兵優）；唯有在對手已經對你形成固定預期、且本隊非統帥也非最後一支暗牌時，才在賽點冷不防甩出一記<b>「逆向空城」＋「孤影貼點搶權絕殺」</b>，這就是四千八百局淬鍊出的終極兵法！
      </div>
    </section>

    <!-- ==================== 末頁速查卡 ==================== -->
    <section class="chapter" id="cheat">
      <h2 class="chap-hdr">末頁附錄｜一頁帶上桌：四千八百局四代白箱實戰口訣速查卡</h2>

      <div class="quick-grid">
        <div class="quick-box">
          <h4>① 四色問號額度 ＆ 三檔移動力速查</h4>
          • <b>一般縱隊問號（含真身）</b>：≥11 塊 <b>1</b>｜6～10 塊 <b>2</b>｜≤5 塊 <b>3</b><br/>
          • <b>黑游擊隊 ＆ 白地方保安團</b>：上限 4 塊，一律固定 <b>4 枚問號</b><br/>
          • <b>基礎移動力（輕≤5／中6～10／重≥11）</b>：<br/>
          　🔴紅黑 <b>6／4／3</b>（未扎西鎖 2）<br/>
          　⚪白軍閥 <b>5／3／2</b>｜🔵藍中央 <b>4／3／2</b><br/>
          • <b>地形消耗</b>：同高非山峰 1（沿路 0.5）；高度變化或山峰 2（沿路 1）；黑游擊與白保安團山峰 <b>1</b>；過橋渡口 <b>1</b>；無橋赤水河擲單骰。
        </div>
        <div class="quick-box">
          <h4>② 單格偵查修正公式（兩骰 9 以上翻牌，雙六必中）</h4>
          • <b>敵問號數</b>：1 枚 <b>＋3</b>｜2 枚 <b>＋2</b>｜3 枚 <b>＋1</b>｜4 枚 <b>0</b>｜5 枚 <b>−1</b>｜6 枚 <b>−2</b>｜7+ 枚 <b>−3 封頂</b><br/>
          • <b>疊加加值</b>：同格每枚己方算子 <b>＋1</b>｜情報標記 <b>＋2</b>｜同格偵察兵 <b>＋1</b>｜國軍機場三格空援 <b>＋1</b><br/>
          • <b>地形與表三</b>：山霧／高山空偵 <b>−1</b>；黑游擊與白保安團表三滲透 <b>＋1 且無視山霧</b>！<br/>
          • <b>分級</b>：11+ 真身保權／翻空爭權｜9～10 翻牌爭權｜7～8 掛情報奪權｜≤6 撲空失敗＋1 奪權。
        </div>
        <div class="quick-box">
          <h4>③ 主動權四種收尾 ＆ 奪權必搶清單</h4>
          • <b>保權免骰連打</b>：隱匿佈霧、主動翻牌、絕大多數將領特技、首次空地偵察兵、掃雷 11+ 揪真身<br/>
          • <b>直接移交主動權</b>：行軍移動、整編擲骰失敗<br/>
          • <b>觸發奪權（兩骰＋失敗＋迴避 ≥ 9）</b>：掃雷 ≤8、貼敵偵察兵、空襲、工程作業、亮牌宣告<br/>
          • <b>必搶五訊號</b>：失敗計數 ≥2｜敵下拍達標｜瀕臨全色清場｜敵主力暴露可反殺｜己方毛蔣遇險（<b>山霧迴避翻倍 ＋2！</b>）。
        </div>
        <div class="quick-box">
          <h4>④ 四千八百局紅藍終極十條實戰檢核</h4>
          1. <b>先看勝利原型</b>，讀穿敵搶線時直衝己目標、不傻追假熱點。<br/>
          2. <b>絕不純派空白單飛交權</b>，要誘敵就採「同拍真假聯動」。<br/>
          3. <b>平時至少 2～3 枚疊霧護主力</b>，絕不亂留孤影送全色清場。<br/>
          4. <b>先保權佈霧開特技</b>，最後才行軍或圍殲收尾。<br/>
          5. <b>藍軍善用明牌重兵陽謀卡位</b>，配表一實兵與表三保安團雙破霧。<br/>
          6. <b>紅軍野戰貼近穿插或原地山地掩護</b>；<b>藍中央軍拉遠區吃 ＋1</b>。<br/>
          7. <b>專抓 1～2 塊殘血名將</b>拚一骰兩用斬將 ＋2 分。<br/>
          8. <b>毛蔣暴露立刻搶權蓋霧</b>，切忌光猜中卻不護駕。<br/>
          9. <b>以正合、以奇勝</b>：賽點偶施「逆向空城直插危區」，孤影貼點立刻搶權絕殺！<br/>
          10. <b>網頁四代雙腦自由切換練功</b>，紅藍換邊實戰進步最快！
        </div>
      </div>

      <div class="callout" style="margin-top:14px;text-align:center;">
        <b>《赤水情報戰》線上雙端網頁版：</b>https://robin640411-beep.github.io/chishui-intel-war/<br/>
        搭配配套文件：《正式規則書》（完整規則與 18 款標記）、《劇本書與將領圖鑑》（13 張開局實景圖與 22 位史實將領）與《玩家幫助卡與三區戰鬥圖》。
      </div>
    </section>

  </main>
</body>
</html>
"""


MD_CONTENT = f"""# 《赤水情報戰》新手實戰教學與白箱心理博弈手冊
> **版本**：第二版大減法革新專用（依據四代合計 4,800 局零作弊白箱神經網路 ＋ 960 局跨四代總錦標賽實證編纂）  
> **線上遊玩**：https://robin640411-beep.github.io/chishui-intel-war/  
> **線上彩色圖解網頁**：[點擊開啟線上圖解手冊](../02_線上網頁版/beginner_guide.html)  
> **印刷版手冊**：[點擊開啟印刷版手冊](赤水情報戰_新手教學與白箱攻略手冊.pdf)

---

## 全景概覽：兩千四百局白箱實證總圖譜

![圖例一：兩千四百局白箱神經網路實測全圖譜與十種終局結構](../02_線上網頁版/assets/guide/g01_2400_panorama.png)

- **累計實測規模**：一代直覺白箱 1,200 局 ＋ 二代換邊心智預判 1,200 局 ＝ **2,400 局完整自學**（累計 **93,277 次行動**、**4,376 場三區山地野戰**、**9,667 次偵查掃雷**、**641 位名將陣亡**、**22,665 次即時心智預判檢驗**）。
- **自然決勝率**：**93.8%**（2,250 局自然分出勝負，全部十種終局途徑皆頻繁上演）。
- **成熟雙腦平衡驗證**：兩顆練滿 1,200 局的成熟換邊讀心雙腦跨十二關對決（120 局），自然收斂為 **紅勝 51.7% 對 藍勝 43.3%（和局僅 5.0%）**。

---

## 第一章｜五分鐘上手：四色雙面暗棋、三檔速度與五大勝局

![基礎構造圖：四色雙面問號算子構造與配額](../02_線上網頁版/assets/rulebook/fig01_four_color_counters.png)

| 顏色與部隊 | 每顆木塊兵力 | 問號額度（含真身 1 枚） | 三檔基礎移動力 | 專屬特質 |
| --- | --- | --- | --- | --- |
| 🔴 紅軍正規 | 1,000 人／塊 | ≤5 塊 **3**｜6～10 塊 **2**｜≥11 塊 **1** | 輕 **6** ／ 中 **4** ／ 重 **3** | 未扎西整編鎖 2 點 |
| ⚫ 紅軍游擊 | 300 人／塊（上限 4 塊） | 一律固定 **4 枚問號** | 固定 **6 點**（山峰 1 點） | 表三滲透＋1 無視山霧 |
| 🔵 藍中央軍 | 3,000 人／塊 | ≤5 塊 **3**｜6～10 塊 **2**｜≥11 塊 **1** | 輕 **4** ／ 中 **3** ／ 重 **2** | 野戰遠距與極遠火力 ＋1 |
| ⚪ 地方軍閥／保安團 | 軍閥 2,500｜保安團 500 | 軍閥按塊數｜**保安團固定 4 枚** | 輕 **5** ／ 中 **3** ／ 重 **2** | 保安團山峰 1 點、表三滲透＋1 |

- **三步驟行軍移動（結束直接移交主動權）**：宣告未暴露同色編隊 → 明暗嚴格分流勾選 → 同格堆疊同走、異格分別前進（走進敵方問號格不自動翻牌）。
- **主動暴露真身三大時機**：① 圍殲交戰（雙方皆須明牌同格）；② 宣告勝局目標或工程整編；③ 同色全真身暴露清場（只翻一支不撤空白，全同色翻開才一次清光該色空白且不波及異色）。
- **第二版五大勝利原型**：純粹戰鬥積分（木塊＋1、斬將＋2）／指定縱隊抵達／重兵集結據點或雙城控制／全面破霧掌握全軍行蹤／攻克癱瘓川南機場與毛蔣最高統帥覆滅即勝。

---

## 第二章｜打開兩千四百局白箱：核心鐵律與四大禁忌

![圖例二：紅藍雙腦白箱權重解剖](../02_線上網頁版/assets/guide/g02_whitebox_brains_dna.png)

### 五大普世致勝金律
1. **目標直進永遠排第一**（一代紅 `＋1.26`／藍 `＋1.05`；二代紅 `＋0.87`／藍 `＋0.98`）。
2. **集中木塊兵力優勢差打殲滅戰**（一代紅 `＋1.29`／二代藍 `＋0.67`）。
3. **該亮牌破局絕不手軟**（一代紅 `＋0.58`、二代藍 `＋0.76`）。
4. **專抓 1～2 塊殘血名將拚一骰兩用斬將＋2 分**（一代藍 `＋0.82`／紅 `＋0.45`）。
5. **絕不白白讓出主動權**（一代藍讓權 `−0.66`、二代紅保權連打 `＋0.64`）。

### 被兩千四百局淘汰的四大新手假聰明禁忌
1. **純派空白單飛交權（`−0.71`）**：行軍會交權，讓真身與空白同行分路遠勝單派空白逛街。
2. **二階純空白釣魚（`−0.52`）**：砍光雜燴分後，花主動權釣魚不如直奔目標或強攻。
3. **過度反預判繞遠路（`−0.61`）**：高山無路耗 2 點移動力，過度繞道反把節奏拱手讓人。
4. **在敵前盲目拆分輕騎（紅 `−0.50`／藍 `−0.49`）**：拆分強制亮牌並觸發爭權，易遭反殺送分。

---

## 第三章｜迷霧與掃雷心理學：單格修正速算與全色清場

![圖例三：四色問號迷霧心理學與單格偵查修正實景速算](../02_線上網頁版/assets/guide/g03_fog_and_recon_math.png)

- **65.8% 空白誘餌欺敵真相**：2,400 局共 9,667 次偵查，成功翻牌 7,823 次中竟有 **5,143 次翻中空白、僅 2,680 次揪出真身**。
- **單格修正速記**：1 敵問號 **＋3**（極危，擲 6 以上逾七成二必穿！）、2 枚 **＋2**、3 枚 **＋1**、4 枚 **0**、5 枚 **−1**、6 枚 **−2**、7 枚起封頂 **−3**；加上同格己方算子每枚 **＋1**、情報標記 **＋2**、同格偵察兵 **＋1**、國軍三格空援 **＋1**。
- **表三滲透是破霧王牌**：黑游擊與白保安團享 **＋1 且無視山霧 −1**，一代藍腦憑此（`＋0.62`）共觸發 **793 次紅軍全色清場**！
- **空白歸隊心法**：優先歸入兵力最厚的主力或統帥儲備（紅 `＋0.62`／藍 `＋0.26`），勿浪費給不缺問號的高速輕騎（紅 `−0.45`）。

---

## 第四章｜換邊心智預判與「反讀心」四步心理博弈

![圖例四：換邊心智預判與反讀心心理博弈實戰解剖](../02_線上網頁版/assets/guide/g04_mindreading_warfare.png)

- **實測讀心準度**（八大戰術族群隨機首位僅 12.5%、前三 37.5%）：
  - **紅預判藍（11,282 次）**：第 03 關首位高達 **60.6%**（逆轉勝率 19%→55%）、第 06 關 **54.7%**、第 12 關 **23.7%**。
  - **藍預判紅（11,383 次）**：前三總命中率高達 **54.1%**，第 02 關首位 **44.9%**（前三 72.2%）、第 07～11 關連五關穩定鎖定逾二成首位與逾五成六前三！
- **驗證有效的三招讀心法**：① 預判敵將衝目標或機場時搶先反制（紅 `＋0.55`／藍 `＋0.34`）；② 換位鎖定「最像真身」高嫌疑問號掃雷（紅 `＋0.19`／藍 `＋0.30`）；③ 讀到殺機立刻護駕蓋霧（紅 `＋0.15`）。
- **反讀心實證**：第 01 關紅軍後 25 局主動變奏將猜中率從 **10.5% 壓至 0.8%**；第 02 關亦由 **27.6% 壓回 9.8%**。
- **新藍腦兩大心理盲點警鐘**：① 換邊後自廢看家本領「表三保安團滲透（跌至 `−0.29`）」；② 猜中紅軍動向卻沒動手搶權截胡（`−0.33`）與護駕蔣中正（`−0.03`）！

---

## 第五章｜毛蔣雙統帥斬首護駕與「一骰兩用」名將保衛戰

![圖例五：雙統帥斬首護駕大翻盤與一骰兩用名將陣亡榜](../02_線上網頁版/assets/guide/g05_commander_decapitation.png)

- **雙統帥戲劇逆轉**：二代新紅腦把 <code>統帥護駕</code> 從 `−0.49` 拉升至 `＋0.46`，毛澤東覆滅驟降 **56%（55→24 次）**；同步把 <code>統帥獵殺</code> 推至 `＋0.40`，蔣中正覆滅暴增 **95%（37→72 次）**！
- **一骰兩用將領戰死判定**：打掉敵縱隊最後 1 塊時，直接比對該對紅藍骰點數——攻擊方色骰大於防守方即擊斃指揮將領（額外 ＋2 分），平手或守方較大則逃離；但毛澤東與蔣中正縱隊全滅無論戰死或逃離，敵方皆直接獲勝！
- **2,400 局名將陣亡高危前十名**：潘佐（83）、王家烈（80）、彭德懷（75）、林彪（51）、蔣中正（43，另 66 次逃離合計覆滅 109 次）、羅炳輝（39）、徐策（36）、孫渡（36）、郭勛祺（34）、毛澤東（32，另 47 次逃離合計覆滅 79 次）。

---

## 第六章｜非輪流【主動權】節奏大師課

![圖例六：非輪流主動權節奏控制與奪權爭權黃金決策樹](../02_線上網頁版/assets/guide/g06_initiative_tempo_matrix.png)

- **免骰連打黃金三拍（紅腦 `＋0.64`）**：先執行保權動作（隱匿佈霧／主動翻牌）→ 再開將領特技與首次空地偵察兵 → 最後才打高勝率偵查、圍殲或行軍交權！
- **奪權必搶五訊號**：高失敗計數（紅 `＋0.56`／藍 `＋0.69`）、敵下拍達標（紅 `＋0.52`／藍 `＋0.51`）、瀕臨全色清場（紅 `＋0.50`）、敵主力暴露可反殺（藍 `＋0.49`）、己方毛蔣暴露遇險（紅 `＋0.33`／藍 `＋0.34`）。
- **山霧迴避翻倍秘技（紅 `＋0.17`／藍 `＋0.30`）**：改領迴避機動時，優先放給停在山霧格之縱隊，日後耗用搶權加值由 ＋1 翻倍為 ＋2！

---

## 第七章｜三區山地野戰微操（4,376 場實戰）與零分機場破局術

![圖例七：三區山地野戰微操鐵律與零分機場破局術](../02_線上網頁版/assets/guide/g07_mountain_battle_and_airbases.png)

- **紅軍野戰**：佔優壓近、決戰不輕退（`＋0.52`）、善用無視碉堡掩護的**近戰穿插手榴彈（`＋0.24`）**、劣勢開山地掩護（`＋0.31`）或董振堂免費擋 2 塊；黑游擊隊（火力 −1）切忌硬撞中央軍！
- **藍軍野戰**：中央軍核心鐵律——**向後拉開遠區吃遠距＋1（`＋0.54`）**、嚴禁原地呆站吃標定射界（`−0.30`），善用周渾元／何鍵首輪築碉 −2 扛爆發！
- **零分機場真相（742 次強攻、531 次攻克）**：貴陽 234 次、昆明 124 次、瀘州 120 次、宜賓 41 次、重慶 12 次。攻克並留駐明牌真身可切斷三格空軍天眼，更是直破第 03、06、09、11、12 關的鑰匙！

---

## 第八章｜十二場戰役循序通關路線圖與白箱對戰練功法

![圖例八：新手循序通關路線圖與十二場戰役白箱數據總覽](../02_線上網頁版/assets/guide/g08_twelve_scenarios_roadmap.png)

1. **第一階（1～3 關）**：先練烏江一、金沙一、赤水一，摸熟單格偵查修正與表三滲透破霧。
2. **第二階（4～5 關）**：打遵義一純戰鬥 7 分血戰與遵義二打鼓新場重兵絞肉機，練透山地野戰微操與一骰兩用斬將。
3. **第三階（6～10 關）**：進階毛蔣統帥迷霧、扎西整編卸輜重、烏蒙穿霧與川南機場大血戰。
4. **第四階（11～12 關）**：挑戰昆明合圍與三百七十五格全圖終極五路大決戰！
5. **網頁版練功三招**：開「觀戰解說」偷師電腦即時「白箱主因」與「二階讀心預判敵下拍」→ 於「雙腦核心」依序挑戰一代直覺、二代一階讀心、三代反反陽謀與四代以真亂假 → 紅藍互換實戰培養真正的換位直覺！

---

## 第九章｜宗師進階：四千八百局跨四代演化、二階反反陽謀與「以真亂假」心理戰

![圖例九：四千八百局跨四代演化總錦標賽與以真亂假心理戰實證](../02_線上網頁版/assets/guide/g09_four_gen_psych_warfare.png)

- **960 局 4 × 4 跨四代總錦標賽關鍵結論**：
  - **三代二階反反陽謀雙邊稱王**：三代紅對二代藍高達 **78.3%**、對一代藍 **80.0%**；三代藍對一代紅 **60.0%**、反殺過度演戲的四代紅達 **76.7%**！
  - **四代內戰史上最平衡銳利**：四代紅對四代藍交出 **53.3% 對 46.7%（零和局、均動僅 22.3 動）**，且四代藍對二代紅勝率 **55.0%** 刷新全世代紀錄！
- **三代三大陽謀突破**：① 不傻追表面假熱點（紅 `−0.96`／藍 `−0.42`），讀穿對手欲搶線時加速直推己方目標（紅 `＋0.76`／藍 `＋0.71`）；② 藍軍「明牌重兵鐵壁（`＋0.84`）」配木塊兵優（`＋1.22`）與表二／表三破霧復活，將斬毛拉回 55 對 58；③ 平反「同拍真假聯動聲東擊西（藍 `＋0.31`）」。
- **四代「以真亂假」心理戰實證（條件勝率紅 ＋5.1%／藍 ＋9.5%）**：
  - **封神兩招**：① **逆向空城直插危區**（紅 `＋0.31`／藍 `＋0.07`），真身孤影大膽闖敵機場或危區賭對手當成佯攻空白；② **孤影貼目標搶權絕殺**（紅奪權全腦最高 `＋0.78`／藍 `＋0.21`）！
  - **看兵種奇招**：**重兵孤影釣掃雷反咬**（藍 `＋0.02`／紅 `−0.24`），藍中央軍血厚耐釣、紅軍千人塊忌亂釣。
  - **兩大警鐘**：過度拆孤影演戲會因單格 ＋3 導致全色清場暴增至 **503 次**（紅 `−0.56`）；且切忌丟掉正兵基本功，否則遇陽謀重兵必敗——最高心法即是**「以正合，以奇勝」**！
"""


def audit_clean_text(raw_text, label):
    # Strip CSS/scripts/tags/URLs before checking visible text
    txt = re.sub(r"<style[\s\S]*?</style>", " ", raw_text)
    txt = re.sub(r"<script[\s\S]*?</script>", " ", txt)
    txt = re.sub(r"https?://\S+", " ", txt)
    txt = re.sub(r"\([^)]*\.(?:png|webp|html|pdf|md)\)", " ", txt)
    txt = re.sub(r"<[^>]+>", " ", txt)
    forbidden_abbr = re.findall(
        r"\b(?:AI|MP|VP|SP|SW|OC|OP|DRM|CRT|SI|VforI|IC|1d6|2d6|HQ|MCTS|LLM|API|JSON|PDF|HTML|PNG|ToM|vs|KPI|Top1|Top3)\b",
        txt,
        flags=re.IGNORECASE,
    )
    if forbidden_abbr:
        raise RuntimeError(f"FORBIDDEN ENGLISH ABBREVIATION IN {label}: {sorted(set(forbidden_abbr))}")
    forbidden_legacy = re.findall(r"(?:木條|收束點圓柱|收束點（圓柱）|接觸表|航跡總數|天候骰表)", txt)
    if forbidden_legacy:
        raise RuntimeError(f"FORBIDDEN LEGACY WOOD-STICK TERM IN {label}: {sorted(set(forbidden_legacy))}")


def main():
    audit_clean_text(HTML_CONTENT, "HTML")
    audit_clean_text(MD_CONTENT, "Markdown")

    with open(HTML_OUT, "w", encoding="utf-8") as f:
        f.write(HTML_CONTENT)
    print("Generated HTML:", HTML_OUT)

    with open(MD_OUT, "w", encoding="utf-8") as f:
        f.write(MD_CONTENT)
    print("Generated Markdown:", MD_OUT)

    if os.path.exists(PDF_ARCHIVE):
        os.remove(PDF_ARCHIVE)

    chrome_bin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    file_url = "file://" + HTML_OUT
    cmd = [
        chrome_bin,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--user-data-dir=/tmp/chishui_chrome_guide",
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
