// ==UserScript==
// @name         RisuRealm Wishlist
// @namespace    https://realm.risuai.net/
// @version      2.5.2
// @license      MIT
// @description  给 RisuRealm 添加跨标签页原子同步心愿单（PC默认瀑布流+手机折叠顶栏）：关注作者与新卡检测、手动/批量自定义Tag、图片下方手动标记已下载时间戳（下载/标记自动入单）、原生流式进度条可观测性、文件名自动追加 _yy_mm_dd、防封号串行分卷ZIP与多格式导入导出。
// @description:en RisuRealm Wishlist (Desktop & Mobile): atomic multi-tab sync, multi-sort (author/downloads/title/date), 1-click Date+Title+URL export, smart multi-format import/export, anti-ban paced queue & zero-OOM large CharX volume ZIP packer, Proton Drive badge & update checker.
// @description:zh-CN 给 RisuRealm 添加跨标签页原子同步心愿单（PC默认瀑布流+手机折叠顶栏）：关注作者与新卡检测、手动/批量自定义Tag、图片下方手动标记已下载时间戳（下载/标记自动入单）、原生流式进度条可观测性、文件名自动追加 _yy_mm_dd、防封号串行分卷ZIP与多格式导入导出。
// @description:ko RisuRealm 위시리스트 (PC/모바일 대응): 멀티 탭 원자적 동기화, 다중 정렬(작가/다운로드수/제목/날짜), 날짜+제목+URL 원클릭 내보내기, 스마트 가져오기/내보내기, 차단 방지 순차 다운로드 및 대용량 CharX 분할 ZIP 패키징, Proton Drive 배지.
// @description:ja RisuRealm ウィッシュリスト（PC・スマホ対応）：複数タブ原子同期、多軸ソート（作者・DL数・タイトル順・日付）、日付+タイトル+URLワンクリック出力、多形式インポート/エクスポート、BAN防止間隔制御＆大容量CharX省メモリ分割ZIP保存、Proton Drive 強調表示。
// @match        https://realm.risuai.net/*
// @icon         https://realm.risuai.net/favicon.ico
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        unsafeWindow
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'rrw:wishlist:v1';
  const NON_COMMERCIAL_KEY = 'rrw:noncommercial:v1';
  const SORT_PREF_KEY = 'rrw:sort:v1';
  const FOLLOWED_AUTHORS_KEY = 'rrw:followed_authors:v1';
  const DESKTOP_LAYOUT_KEY = 'rrw:desktop_layout:v1';
  const DL_MARKS_KEY = 'rrw:dl_marks:v1';
  const BROADCAST_CHANNEL_NAME = 'rrw:sync:v2';
  const LOCK_NAME = 'rrw:wishlist:write-lock';
  const TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // 大体积 CharX 内存安全阈值与防封号礼貌限速参数
  const MAX_ZIP_VOLUME_BYTES = 450 * 1024 * 1024; // 单卷 ZIP 上限 450 MB，超限自动刷盘分卷释放内存
  const DIRECT_SAVE_SINGLE_FILE_BYTES = 320 * 1024 * 1024; // 单文件 >= 320 MB 直接独立落盘，避免塞入 ZIP 占内存
  const BATCH_DELAY_MIN_MS = 1500;
  const BATCH_DELAY_JITTER_MS = 1000;
  const FORMAT_FALLBACK_DELAY_MS = 400;
  const UPDATE_CHECK_DELAY_MIN_MS = 320;
  const UPDATE_CHECK_JITTER_MS = 260;

  const CARD_SELECTOR = [
    'a[href^="/character/"]',
    'a[href^="/preset/"]',
    'a[href^="/module/"]',
    'a[href*="/character/"]',
    'a[href*="/preset/"]',
    'a[href*="/module/"]',
  ].join(',');
  const DETAIL_PATH_RE = /^\/(character|preset|module)\//;
  const SYSTEM_HEADING_RE = /^(Upload|Account|Download|Download CharX|Download Blocked|Options|Help|RisuRealm|Standalone|Click to preview|Click to view|Comments are disabled)/i;
  const QUICK_USER_TAGS = ['待汉化', '追更中', '缺资产包', '精翻完成'];
  const NATURAL_COLLATOR = typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
    ? new Intl.Collator(['zh-CN', 'ko', 'ja', 'en'], { numeric: true, sensitivity: 'base' })
    : null;

  const SORT_OPTIONS = [
    { defaultDir: 'desc', key: 'added', label: '收藏时间' },
    { defaultDir: 'desc', key: 'downloads', label: '下载量' },
    { defaultDir: 'asc', key: 'author', label: '作者' },
    { defaultDir: 'asc', key: 'title', label: '字母/标题' },
    { defaultDir: 'desc', key: 'date', label: '上传/更新日' },
  ];

  const css = `
    .rrw-card,
    .rrw-detail-card {
      position: relative !important;
    }

    .rrw-heart,
    .rrw-detail-button {
      align-items: center;
      appearance: none;
      backdrop-filter: blur(8px);
      background: rgba(17, 24, 39, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 999px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      color: #fff;
      cursor: pointer;
      display: inline-flex;
      font: 700 19px/1 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      height: 36px;
      justify-content: center;
      min-block-size: 36px;
      min-inline-size: 36px;
      padding: 0;
      position: absolute;
      right: 10px;
      top: 10px;
      transition: transform 140ms ease, background-color 140ms ease, border-color 140ms ease;
      user-select: none;
      width: 36px;
      z-index: 20;
    }

    @media (pointer: coarse) {
      .rrw-heart,
      .rrw-detail-button {
        height: 44px;
        min-block-size: 44px;
        min-inline-size: 44px;
        width: 44px;
      }
    }

    .rrw-heart:hover:not(:disabled),
    .rrw-detail-button:hover:not(:disabled) {
      transform: scale(1.08);
    }

    .rrw-heart[aria-pressed="true"],
    .rrw-detail-button[aria-pressed="true"] {
      background: rgba(244, 63, 94, 0.96);
      border-color: rgba(255, 255, 255, 0.72);
      color: #fff;
    }

    /* 外部卡片封面左上角状态角标组 */
    .rrw-card-corner-badges {
      align-items: flex-start;
      display: flex;
      flex-direction: column;
      gap: 4px;
      left: 6px;
      pointer-events: none;
      position: absolute;
      top: 6px;
      z-index: 19;
    }

    .rrw-card-state-pill {
      align-items: center;
      backdrop-filter: blur(6px);
      border-radius: 999px;
      color: #fff;
      display: inline-flex;
      font: 700 11px/1 system-ui, sans-serif;
      gap: 3px;
      padding: 4px 8px;
      white-space: nowrap;
    }

    .rrw-card-state-pill--done {
      background: rgba(16, 185, 129, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.35);
    }

    .rrw-card-state-pill--update {
      background: rgba(245, 158, 11, 0.95);
      border: 1px solid rgba(255, 255, 255, 0.45);
    }

    .rrw-card-state-pill--proton {
      background: rgba(109, 74, 255, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.45);
    }

    :where(.rrw-heart, .rrw-detail-button, .rrw-toolbar button, .rrw-dialog button, .rrw-dialog a, .rrw-dialog input, .rrw-dialog textarea):focus-visible {
      outline: 2px solid #f43f5e;
      outline-offset: 2px;
    }

    html.rrw-filtering a.rrw-card:not([data-rrw-saved="1"]) {
      display: none !important;
    }

    .rrw-toolbar {
      align-items: center;
      backdrop-filter: blur(10px);
      background: rgba(17, 24, 39, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 999px;
      bottom: max(16px, env(safe-area-inset-bottom, 0px));
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
      color: #fff;
      contain: layout style;
      display: flex;
      gap: 6px;
      padding: 7px;
      position: fixed;
      right: max(16px, env(safe-area-inset-right, 0px));
      z-index: 2147483640;
    }

    .rrw-update-dot {
      background: #f59e0b;
      border-radius: 999px;
      color: #111827;
      font: 800 11px/1 system-ui, sans-serif;
      margin-left: 3px;
      padding: 2px 6px;
    }

    .rrw-toolbar button,
    .rrw-dialog button {
      align-items: center;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 999px;
      color: inherit;
      cursor: pointer;
      display: inline-flex;
      font: 600 12.5px/1.2 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      gap: 4px;
      justify-content: center;
      min-block-size: 31px;
      padding: 6px 11px;
      white-space: nowrap;
    }

    @media (pointer: coarse) {
      .rrw-toolbar button,
      .rrw-dialog button {
        min-block-size: 38px;
        padding: 8px 12px;
      }
    }

    .rrw-toolbar button:hover:not(:disabled),
    .rrw-dialog button:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.18);
    }

    .rrw-dialog button:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    .rrw-toolbar button[aria-pressed="true"],
    .rrw-dialog button[aria-pressed="true"] {
      background: #e11d48;
      border-color: #fb7185;
      color: #fff;
    }

    .rrw-btn-stop {
      background: rgba(239, 68, 68, 0.28) !important;
      border-color: #f87171 !important;
      color: #fecaca !important;
      font-weight: 700 !important;
    }

    .rrw-btn-stop:hover:not(:disabled) {
      background: rgba(239, 68, 68, 0.45) !important;
    }

    .rrw-btn-accent {
      background: rgba(37, 99, 235, 0.28) !important;
      border-color: rgba(96, 165, 250, 0.55) !important;
      color: #dbeafe !important;
    }

    .rrw-btn-accent:hover:not(:disabled) {
      background: rgba(37, 99, 235, 0.44) !important;
    }

    dialog.rrw-dialog {
      background: #111827;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 16px;
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.55);
      box-sizing: border-box;
      color: #f9fafb;
      color-scheme: dark;
      inset: 46px 16px auto auto;
      margin: 0;
      max-height: min(86dvh, 800px);
      max-width: min(95vw, 700px);
      min-height: 300px;
      padding: 15px;
      width: 700px;
    }

    dialog.rrw-dialog[open] {
      display: flex;
      flex-direction: column;
    }

    dialog.rrw-dialog:modal {
      overscroll-behavior: contain;
    }

    dialog.rrw-dialog::backdrop {
      backdrop-filter: blur(3px);
      background: rgba(0, 0, 0, 0.52);
      overflow: hidden;
      overscroll-behavior: contain;
    }

    .rrw-dialog-body {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }

    dialog.rrw-dialog {
      container-name: rrw-dialog;
      container-type: inline-size;
    }

    .rrw-panel-header {
      align-items: center;
      display: flex;
      flex-shrink: 0;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    .rrw-header-main {
      align-items: center;
      display: flex;
      gap: 8px;
      justify-content: space-between;
      min-width: 0;
      width: 100%;
    }

    .rrw-header-quick {
      align-items: center;
      display: flex;
      flex-shrink: 0;
      gap: 5px;
    }

    /* 原生 <details> 可折叠工具与筛选区（遵循 Modern Web Guidance content-first & accordion） */
    details.rrw-controls-fold {
      flex-shrink: 0;
      margin-bottom: 8px;
    }

    details.rrw-controls-fold > summary.rrw-fold-summary {
      display: none;
    }

    details.rrw-controls-fold::details-content {
      contain: layout;
      interpolate-size: allow-keywords;
      overflow: clip;
    }

    details.rrw-controls-fold:not([open])::details-content {
      block-size: 0;
    }

    @media (prefers-reduced-motion: no-preference) {
      details.rrw-controls-fold::details-content {
        transition: block-size 0.22s ease, content-visibility 0.22s allow-discrete;
      }
    }

    .rrw-fold-body {
      display: flex;
      flex-direction: column;
      gap: 7px;
      padding-top: 2px;
    }

    .rrw-panel-title {
      color: #f9fafb !important;
      font: 700 17px/1.3 system-ui, -apple-system, sans-serif;
      margin: 0;
    }

    .rrw-panel-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      justify-content: flex-end;
    }

    .rrw-search-row {
      display: flex;
      gap: 8px;
      margin-bottom: 9px;
    }

    .rrw-search-input {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 10px;
      box-sizing: border-box;
      color: #fff;
      flex: 1 1 auto;
      font: 16px/1.4 system-ui, -apple-system, sans-serif;
      min-block-size: 36px;
      min-inline-size: 0;
      padding: 6px 12px;
    }

    @media (min-width: 768px) {
      .rrw-search-input {
        font-size: 13px;
      }
    }

    .rrw-search-input::placeholder {
      color: rgba(255, 255, 255, 0.5);
    }

    /* 独立全高智能导入/导出工作台（独占弹窗主体，绝不被列表压缩） */
    .rrw-io-drawer {
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 12px;
      box-sizing: border-box;
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 12px;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 12px 14px;
    }

    .rrw-io-topbar {
      align-items: center;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      flex-shrink: 0;
      gap: 8px;
      justify-content: space-between;
      padding-bottom: 9px;
    }

    .rrw-io-topbar-title {
      color: #f8fafc;
      font: 700 14px/1.3 system-ui, sans-serif;
    }

    .rrw-io-section {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      gap: 8px;
      padding: 10px 12px;
    }

    .rrw-io-label {
      color: rgba(255, 255, 255, 0.88);
      font: 700 12.5px/1.35 system-ui, sans-serif;
    }

    .rrw-io-row {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }

    .rrw-io-mode-grid {
      display: grid;
      gap: 7px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
    }

    .rrw-io-textarea {
      background: rgba(0, 0, 0, 0.34);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 8px;
      box-sizing: border-box;
      color: #f8fafc;
      field-sizing: content;
      font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      height: auto;
      max-block-size: 16lh;
      min-block-size: 5lh;
      min-height: 112px;
      padding: 9px 11px;
      resize: vertical;
      width: 100%;
    }

    @media (max-width: 640px) {
      .rrw-io-textarea {
        font-size: 16px;
      }
    }

    .rrw-io-hint {
      color: rgba(255, 255, 255, 0.56);
      font: 11.5px/1.35 system-ui, sans-serif;
    }

    .rrw-tabs {
      display: flex;
      flex: 1 1 260px;
      flex-wrap: wrap;
      gap: 5px;
      min-width: 0;
    }

    .rrw-tab {
      border-radius: 10px !important;
      flex: 1 1 auto;
      font-weight: 700 !important;
      min-width: 0;
      padding: 6px 8px !important;
    }

    .rrw-filterbar {
      display: grid;
      gap: 7px;
      margin-bottom: 9px;
    }

    .rrw-sortbar,
    .rrw-selectbar,
    .rrw-tag-modes {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .rrw-bar-label {
      color: rgba(255, 255, 255, 0.62);
      font: 600 11.5px/1.2 system-ui, sans-serif;
      margin-right: 2px;
    }

    .rrw-sort-pill {
      border-radius: 999px !important;
      font-size: 12px !important;
      min-block-size: 27px !important;
      padding: 4px 9px !important;
    }

    .rrw-selected-count {
      color: rgba(255, 255, 255, 0.72);
      font: 12px/1.4 system-ui, sans-serif;
      margin-inline-start: auto;
    }

    .rrw-tag-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-height: 82px;
      overflow-y: auto;
      padding-block: 2px;
    }

    .rrw-tag {
      border-radius: 999px !important;
      font-size: 12px !important;
      min-block-size: 27px !important;
      padding: 4px 9px !important;
    }

    .rrw-list {
      display: grid;
      flex: 1 1 auto;
      gap: 8px;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding-inline-end: 4px;
    }

    .rrw-empty {
      align-items: center;
      color: rgba(255, 255, 255, 0.68);
      display: flex;
      flex: 1 1 auto;
      font: 14px/1.5 system-ui, sans-serif;
      justify-content: center;
      padding: 24px 12px;
      text-align: center;
    }

    .rrw-item {
      align-items: center;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      color: inherit;
      display: grid;
      gap: 8px 10px;
      grid-template-columns: 28px 54px minmax(0, 1fr) auto;
      padding: 8px;
    }

    .rrw-item:has(.rrw-item-check:checked) {
      background: rgba(244, 63, 94, 0.12);
      border-color: rgba(251, 113, 133, 0.65);
    }

    .rrw-item.has-update {
      border-color: rgba(245, 158, 11, 0.68);
    }

    .rrw-check-label {
      align-items: center;
      cursor: pointer;
      display: inline-flex;
      height: 28px;
      justify-content: center;
      width: 28px;
    }

    .rrw-item-check {
      accent-color: #f43f5e;
      cursor: pointer;
      height: 17px;
      margin: 0;
      width: 17px;
    }

    .rrw-item-thumb {
      aspect-ratio: 1;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 8px;
      display: block;
      height: 54px;
      object-fit: cover;
      width: 54px;
    }

    .rrw-item-thumb-placeholder {
      align-items: center;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 8px;
      color: rgba(255, 255, 255, 0.6);
      display: flex;
      font: 700 11px/1 system-ui, sans-serif;
      height: 54px;
      justify-content: center;
      text-transform: uppercase;
      width: 54px;
    }

    .rrw-item-main {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .rrw-item-link {
      color: inherit;
      display: block;
      min-width: 0;
      text-decoration: none;
    }

    .rrw-item-link:hover .rrw-item-title {
      color: #fda4af;
      text-decoration: underline;
    }

    .rrw-item-title-row {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      min-width: 0;
    }

    .rrw-item-title,
    .rrw-item-meta,
    .rrw-item-tags {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrw-item-title {
      font: 700 14px/1.3 system-ui, sans-serif;
      max-width: 100%;
    }

    .rrw-mini-pill {
      border-radius: 999px;
      flex: 0 0 auto;
      font: 700 10px/1.2 system-ui, sans-serif;
      padding: 2px 6px;
      text-decoration: none;
    }

    .rrw-mini-pill--update {
      background: #f59e0b;
      color: #111827;
    }

    .rrw-mini-pill--done {
      background: rgba(16, 185, 129, 0.22);
      border: 1px solid rgba(52, 211, 153, 0.5);
      color: #6ee7b7;
    }

    .rrw-mini-pill--proton {
      background: rgba(109, 74, 255, 0.28);
      border: 1px solid rgba(139, 92, 246, 0.65);
      color: #ddd6fe;
    }

    .rrw-mini-pill--proton:hover {
      background: rgba(109, 74, 255, 0.45);
      text-decoration: underline;
    }

    .rrw-mini-pill--user {
      background: rgba(99, 102, 241, 0.22);
      border: 1px solid rgba(129, 140, 248, 0.45);
      color: #c7d2fe;
    }

    .rrw-proton-links-row {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .rrw-item-meta {
      color: rgba(255, 255, 255, 0.72);
      font: 12px/1.4 system-ui, sans-serif;
    }

    .rrw-item-note {
      color: #fde68a;
      font: 12px/1.35 system-ui, sans-serif;
      overflow-wrap: break-word;
    }

    .rrw-item-tags {
      color: rgba(255, 255, 255, 0.5);
      font: 11px/1.4 system-ui, sans-serif;
    }

    .rrw-row-actions {
      align-items: center;
      display: flex;
      gap: 4px;
    }

    .rrw-icon-btn {
      color: rgba(255, 255, 255, 0.82);
      font-size: 14px !important;
      height: 34px;
      min-inline-size: 34px;
      padding: 0 !important;
      width: 34px;
    }

    .rrw-note-editor {
      background: rgba(0, 0, 0, 0.26);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      grid-column: 1 / -1;
      padding: 8px 10px;
    }

    .rrw-note-quick-tags {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .rrw-note-input-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .rrw-note-input {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 8px;
      color: #fff;
      flex: 1 1 180px;
      font: 16px/1.3 system-ui, sans-serif;
      min-block-size: 34px;
      padding: 5px 10px;
    }

    .rrw-status {
      color: #fda4af;
      font: 12px/1.4 system-ui, sans-serif;
      margin-top: 6px;
      min-height: 17px;
    }

    /* 手机端底部抽屉式 Bottom-Sheet 适配 */
    @media (max-width: 640px) {
      .rrw-toolbar {
        border-radius: 14px;
        bottom: max(10px, env(safe-area-inset-bottom, 0px));
        gap: 4px;
        left: max(8px, env(safe-area-inset-left, 0px));
        max-width: calc(100vw - 68px);
        padding: 4px 5px;
        right: auto;
      }

      .rrw-toolbar button {
        font-size: 12px;
        min-block-size: 30px;
        padding: 4px 9px;
      }

      dialog.rrw-dialog {
        border-bottom-left-radius: 0;
        border-bottom-right-radius: 0;
        inset: auto 0 0 0;
        max-height: 90dvh;
        max-width: none;
        padding: 10px 10px calc(10px + env(safe-area-inset-bottom, 0px));
        width: 100%;
      }

      .rrw-panel-header {
        gap: 4px;
        margin-bottom: 5px;
      }

      .rrw-panel-title {
        font-size: 15px;
        white-space: nowrap;
      }

      .rrw-header-quick button {
        font-size: 12px;
        min-block-size: 30px;
        padding: 4px 9px;
      }

      details.rrw-controls-fold {
        margin-bottom: 5px;
      }

      details.rrw-controls-fold[open] > .rrw-fold-body {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 10px;
        max-height: 46dvh;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 8px;
      }

      .rrw-panel-actions {
        flex-wrap: wrap;
        gap: 5px;
        justify-content: flex-start;
        width: 100%;
      }

      .rrw-panel-actions button {
        flex: 0 0 auto;
        font-size: 12px;
        min-block-size: 30px;
        padding: 4px 9px;
      }

      .rrw-search-row {
        gap: 6px;
        margin-bottom: 2px;
      }

      .rrw-search-input {
        min-block-size: 34px;
        padding: 4px 10px;
      }

      .rrw-io-drawer {
        padding: 10px;
      }

      .rrw-io-mode-grid {
        grid-template-columns: 1fr;
      }

      .rrw-item {
        gap: 6px 8px;
        grid-template-columns: 26px 44px minmax(0, 1fr) auto;
      }

      .rrw-item-thumb,
      .rrw-item-thumb-placeholder {
        height: 44px;
        width: 44px;
      }
    }
    /* v2.5.1: PC 端全屏设计 + 极简顶栏 + 默认多列瀑布流（仅 >640px 生效，手机端保持原有单列列表） */
    @media (min-width: 641px) {
      dialog.rrw-dialog {
        block-size: 100dvh;
        border: 0;
        border-radius: 0;
        inline-size: 100%;
        inset: 0;
        margin: 0;
        max-block-size: 100dvh;
        max-inline-size: 100dvw;
        padding: 10px 16px;
      }

      .rrw-panel-header {
        margin-bottom: 6px;
      }

      .rrw-header-main {
        flex-wrap: nowrap;
        gap: 10px;
      }

      .rrw-header-search-slot {
        flex: 1 1 240px;
        max-width: 420px;
        min-width: 140px;
      }

      .rrw-header-search-slot .rrw-search-input {
        min-block-size: 30px;
        padding: 3px 10px;
        width: 100%;
      }

      .rrw-layout-seg {
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 999px;
        display: inline-flex;
        gap: 2px;
        padding: 2px;
      }

      .rrw-layout-seg button {
        border: 0 !important;
        border-radius: 999px !important;
        font-size: 12px !important;
        min-block-size: 26px !important;
        padding: 2px 10px !important;
      }

      .rrw-layout-seg button[aria-pressed="true"] {
        background: #2563eb !important;
        color: #fff !important;
      }

      .rrw-desktop-quickbar {
        align-items: center;
        display: flex;
        flex-shrink: 0;
        flex-wrap: wrap;
        gap: 6px 10px;
        justify-content: space-between;
        margin-bottom: 6px;
      }

      /* 严格纵向滚动的响应式卡片网格（支持原生 masonry 时自动渐进增强，彻底避免多列在定高容器内横向溢出） */
      .rrw-list.is-masonry {
        align-content: start;
        align-items: start;
        display: grid;
        gap: 14px;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        overflow-x: clip;
        overflow-y: auto;
        padding: 2px 4px 16px 2px;
        scrollbar-gutter: stable;
      }

      @supports (grid-template-rows: masonry) {
        .rrw-list.is-masonry {
          grid-template-rows: masonry;
        }
      }

      .rrw-list.is-masonry .rrw-item {
        align-items: stretch;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-bottom: 0;
        min-inline-size: 0;
        overflow: clip;
        padding: 10px;
        position: relative;
      }

      .rrw-list.is-masonry .rrw-item-main,
      .rrw-list.is-masonry .rrw-item-link {
        inline-size: 100%;
        min-inline-size: 0;
      }

      .rrw-list.is-masonry .rrw-item-title {
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        display: -webkit-box;
        line-clamp: 2;
        overflow: clip;
        overflow-wrap: anywhere;
        white-space: normal;
      }

      .rrw-list.is-masonry .rrw-item-meta {
        overflow: clip;
        overflow-wrap: anywhere;
        white-space: normal;
      }

      .rrw-list.is-masonry .rrw-item-tags {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .rrw-list.is-masonry .rrw-check-label {
        left: 10px;
        position: absolute;
        top: 10px;
        z-index: 2;
      }

      .rrw-list.is-masonry .rrw-row-actions {
        position: absolute;
        right: 10px;
        top: 10px;
        z-index: 2;
      }

      .rrw-list.is-masonry .rrw-thumb-col {
        width: 100%;
      }

      .rrw-list.is-masonry .rrw-item-thumb,
      .rrw-list.is-masonry .rrw-item-thumb-placeholder {
        aspect-ratio: 4 / 3;
        border-radius: 10px;
        height: auto;
        max-height: 220px;
        object-fit: cover;
        width: 100%;
      }

      .rrw-list.is-masonry .rrw-thumb-dl-btn {
        font-size: 11px;
        padding: 3px 8px;
        width: 100%;
      }

      .rrw-list.is-masonry .rrw-note-editor {
        margin-top: 2px;
      }
    }

    /* 图片列 + 图片下方手动“已下载”时间戳按钮 */
    .rrw-thumb-col {
      align-items: center;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .rrw-thumb-dl-btn {
      appearance: none;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(148, 163, 184, 0.34);
      border-radius: 6px;
      color: #cbd5e1;
      cursor: pointer;
      font: 600 10px/1.2 system-ui, -apple-system, sans-serif;
      max-width: 100%;
      overflow: hidden;
      padding: 2px 4px;
      text-align: center;
      text-overflow: ellipsis;
      transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
      white-space: nowrap;
      width: 62px;
    }

    .rrw-thumb-dl-btn:hover {
      background: rgba(56, 189, 248, 0.22);
      border-color: rgba(56, 189, 248, 0.55);
      color: #f8fafc;
    }

    .rrw-thumb-dl-btn[aria-pressed="true"] {
      background: rgba(16, 185, 129, 0.22);
      border-color: rgba(52, 211, 153, 0.62);
      color: #6ee7b7;
    }

    /* 批量自定义 Tag 面板与单卡自由 Tag 输入 */
    .rrw-batch-tag-bar {
      align-items: center;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(99, 102, 241, 0.4);
      border-radius: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 4px;
      padding: 7px 9px;
    }

    .rrw-batch-tag-input,
    .rrw-custom-tag-input {
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 7px;
      color: #f8fafc;
      flex: 1 1 160px;
      font-size: 12px;
      min-block-size: 30px;
      padding: 4px 8px;
    }

    .rrw-custom-tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
    }

    .rrw-user-tag-chip {
      align-items: center;
      background: rgba(129, 140, 248, 0.22);
      border: 1px solid rgba(129, 140, 248, 0.5);
      border-radius: 999px;
      color: #e0e7ff;
      display: inline-flex;
      font-size: 11px;
      gap: 4px;
      padding: 2px 7px;
    }

    .rrw-user-tag-chip button {
      appearance: none;
      background: transparent;
      border: 0;
      color: #c7d2fe;
      cursor: pointer;
      font-size: 12px;
      line-height: 1;
      padding: 0 2px;
    }

    /* 下载可观测性原生 <progress> 条 */
    .rrw-dl-progress-wrap {
      align-items: center;
      background: rgba(15, 23, 42, 0.92);
      border-top: 1px solid rgba(56, 189, 248, 0.35);
      color: #e0f2fe;
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 8px 14px;
    }

    .rrw-dl-progress-wrap[hidden] {
      display: none !important;
    }

    .rrw-dl-progress-meta {
      display: flex;
      font-size: 12px;
      gap: 8px;
      justify-content: space-between;
      width: 100%;
    }

    .rrw-dl-progress-bar {
      accent-color: #38bdf8;
      border-radius: 999px;
      height: 8px;
      width: 100%;
    }

    /* 关注作者视图与页面注入关注按钮 */
    .rrw-authors-view {
      display: flex;
      flex-direction: column;
      gap: 10px;
      height: 100%;
      overflow-y: auto;
      padding: 10px 14px 16px;
    }

    .rrw-authors-add-form {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .rrw-authors-grid {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    }

    .rrw-author-card {
      background: rgba(30, 41, 59, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px 12px;
    }

    .rrw-author-card.has-new {
      border-color: rgba(251, 191, 36, 0.65);
    }

    .rrw-author-head {
      align-items: center;
      display: flex;
      gap: 6px;
      justify-content: space-between;
    }

    .rrw-author-name {
      color: #f8fafc;
      font-size: 14px;
      font-weight: 700;
      overflow: hidden;
      text-decoration: none;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrw-author-meta {
      color: #94a3b8;
      font-size: 12px;
    }

    .rrw-author-actions {
      display: flex;
      gap: 6px;
      margin-top: 2px;
    }

    .rrw-page-follow-btn {
      align-items: center;
      appearance: none;
      background: rgba(30, 41, 59, 0.88);
      border: 1px solid rgba(251, 191, 36, 0.52);
      border-radius: 999px;
      color: #fde68a;
      cursor: pointer;
      display: inline-flex;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      gap: 4px;
      margin-left: 8px;
      padding: 4px 10px;
      vertical-align: middle;
    }

    .rrw-page-follow-btn[aria-pressed="true"] {
      background: rgba(245, 158, 11, 0.25);
      border-color: rgba(251, 191, 36, 0.9);
      color: #fef3c7;
    }

    @media (max-width: 640px) {
      .rrw-thumb-dl-btn {
        font-size: 9px;
        padding: 2px;
        width: 46px;
      }
    }
    .rrw-item-thumb-link {
      border-radius: 8px;
      cursor: pointer;
      display: block;
      line-height: 0;
      overflow: hidden;
      text-decoration: none;
      width: 100%;
    }

    .rrw-item-thumb-link:hover .rrw-item-thumb {
      filter: brightness(1.06);
    }

    .rrw-page-dl-strip {
      display: flex;
      justify-content: center;
      margin-top: 4px;
      width: 100%;
      z-index: 6;
    }

    .rrw-page-dl-btn {
      appearance: none;
      background: rgba(15, 23, 42, 0.84);
      border: 1px solid rgba(148, 163, 184, 0.45);
      border-radius: 6px;
      color: #e2e8f0;
      cursor: pointer;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      padding: 3px 8px;
      white-space: nowrap;
    }

    .rrw-page-dl-btn[aria-pressed="true"] {
      background: rgba(16, 185, 129, 0.25);
      border-color: rgba(52, 211, 153, 0.75);
      color: #6ee7b7;
    }
  `;

  addStyle(css);

  let state = readFreshStore();
  let filterEnabled = false;
  let nonCommercialDownload = readBool(NON_COMMERCIAL_KEY);
  let sortPref = readSortPref();
  let panelFilter = 'all';
  let tagFilterMode = 'any';
  let tagExpanded = false;
  let ioDrawerOpen = false;
  let mobileControlsExpanded = false;
  let desktopControlsExpanded = false;
  let importMergeMode = 'merge'; // 'merge' | 'replace'
  let pasteImportDraft = '';
  let searchQuery = '';
  let statusText = '';
  let savedListScrollTop = 0;
  let savedIoScrollTop = 0;
  let savedActionsScrollLeft = 0;
  let editingNotePath = '';
  let checkingUpdates = false;
  let isDownloading = false;
  let activeTaskAbort = null;
  let followedAuthors = readFollowedAuthors();
  let desktopLayoutMode = readDesktopLayoutMode();
  let batchTagPanelOpen = false;
  let checkingAuthors = false;
  let downloadProgressState = null;
  const selectedPaths = new Set();
  const selectedTags = new Set();

  let toolbar;
  let dialog;
  let dialogContent;
  let dialogStatusNode;
  let dialogProgressNode;
  let dialogProgressBar;
  let dialogProgressMetaLeft;
  let dialogProgressMetaRight;
  let controlsFoldNode;
  let controlsActionsNode;
  let controlsFilterSlot;
  let desktopQuickBarNode;
  let headerSearchSlot;
  let searchInputNode;
  let detailButton;
  let observerScheduled = false;
  let broadcastChannel = null;
  let writeChain = Promise.resolve();

  const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  let hydrationReady = false;

  bootstrap();

  function baseOrigin() {
    return location.origin && location.origin !== 'null' ? location.origin : 'https://realm.risuai.net';
  }

  function isSvelteHydrationPending() {
    const kitRoot = document.querySelector('body > div[style*="display: contents"]');
    if (!kitRoot) return false;
    const hasInlineBootScript = Array.from(kitRoot.children).some(
      (el) => el.tagName === 'SCRIPT' && !el.src && (el.textContent || '').includes('__sveltekit_')
    );
    if (hasInlineBootScript) return true;
    if (document.head) {
      for (let node = document.head.firstChild; node; node = node.nextSibling) {
        if (node.nodeType === 8 && /HEAD_svelte-[a-z0-9]+_START/.test(node.nodeValue || '')) {
          return true;
        }
      }
    }
    return false;
  }

  function waitForSvelteHydration(onHydrated) {
    if (!isSvelteHydrationPending()) {
      requestAnimationFrame(onHydrated);
      return;
    }
    let settled = false;
    let obs = null;
    let fallbackTimer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (obs) obs.disconnect();
      if (fallbackTimer) clearTimeout(fallbackTimer);
      requestAnimationFrame(onHydrated);
    };
    obs = new MutationObserver(() => {
      if (!isSvelteHydrationPending()) finish();
    });
    const kitRoot = document.querySelector('body > div[style*="display: contents"]');
    if (kitRoot) obs.observe(kitRoot, { childList: true });
    if (document.head) obs.observe(document.head, { childList: true });
    const armFallback = () => {
      fallbackTimer = setTimeout(finish, 4000);
    };
    if (document.readyState === 'complete') armFallback();
    else window.addEventListener('load', armFallback, { once: true });
  }

  function bootstrap() {
    syncDlMarksStorage(state && state.items);
    setupCrossTabSync();
    setupExternalBridgeEvents();
    waitForSvelteHydration(() => {
      hydrationReady = true;
      renderToolbar();
      renderDetailButton();
      renderPageFollowButtons();
      scanCards();
      observePage();
      patchHistory();
      window.addEventListener('popstate', scheduleScan);
    });
  }

  function addStyle(text) {
    if (typeof GM_addStyle === 'function') {
      GM_addStyle(text);
      return;
    }
    const style = document.createElement('style');
    style.textContent = text;
    (document.head || document.documentElement).append(style);
  }

  function lookupSharedCardMeta(path) {
    const id = idFromPath(path);
    const cache = window.__RisuRealmMetaCache || (pageWin && pageWin.__RisuRealmMetaCache);
    return id && cache && typeof cache.get === 'function' ? cache.get(id) : null;
  }

  function parseDownloadCount(str) {
    const raw = String(str || '').trim().toLowerCase().replace(/,/g, '');
    if (!raw) return 0;
    const m = raw.match(/^([\d.]+)\s*([km])?$/);
    if (!m) return Number(raw) || 0;
    const base = parseFloat(m[1]) || 0;
    if (m[2] === 'm') return Math.round(base * 1000000);
    if (m[2] === 'k') return Math.round(base * 1000);
    return Math.round(base);
  }

  function formatDownloadShort(rawStr, numVal) {
    const trimmed = String(rawStr || '').trim();
    if (trimmed) return trimmed;
    const n = Number(numVal || 0);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return String(Math.round(n));
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${n} B`;
  }
  function formatYyMmDd(input) {
    const d = input ? new Date(input) : new Date();
    if (Number.isNaN(d.getTime())) {
      const now = new Date();
      return `${String(now.getFullYear()).slice(-2)}_${String(now.getMonth() + 1).padStart(2, '0')}_${String(now.getDate()).padStart(2, '0')}`;
    }
    return `${String(d.getFullYear()).slice(-2)}_${String(d.getMonth() + 1).padStart(2, '0')}_${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatFullDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function appendDateStampToFileName(fileName, dateInput) {
    const stamp = formatYyMmDd(dateInput);
    const raw = String(fileName || 'risurealm-card.download');
    const dot = raw.lastIndexOf('.');
    const base = dot > 0 ? raw.slice(0, dot) : raw;
    const ext = dot > 0 ? raw.slice(dot) : '';
    if (/_\d{2}_\d{2}_\d{2}$/.test(base)) return raw;
    return `${base}_${stamp}${ext}`;
  }

  function readDesktopLayoutMode() {
    try {
      const gm = typeof GM_getValue === 'function' ? GM_getValue(DESKTOP_LAYOUT_KEY, null) : null;
      if (gm === 'list' || gm === 'masonry') return gm;
    } catch (_) {
      // ignore
    }
    try {
      const ls = localStorage.getItem(DESKTOP_LAYOUT_KEY);
      if (ls === 'list' || ls === 'masonry') return ls;
    } catch (_) {
      // ignore
    }
    return 'masonry'; // PC 端默认瀑布流
  }

  function writeDesktopLayoutMode(mode) {
    desktopLayoutMode = mode === 'list' ? 'list' : 'masonry';
    try {
      if (typeof GM_setValue === 'function') GM_setValue(DESKTOP_LAYOUT_KEY, desktopLayoutMode);
    } catch (_) {
      // ignore
    }
    try {
      localStorage.setItem(DESKTOP_LAYOUT_KEY, desktopLayoutMode);
    } catch (_) {
      // ignore
    }
  }

  function normalizeAuthorName(name) {
    try {
      return decodeURIComponent(String(name || '')).replace(/^@+/, '').trim();
    } catch (_) {
      return String(name || '').replace(/^@+/, '').trim();
    }
  }

  function authorKey(name) {
    return normalizeAuthorName(name).toLowerCase();
  }

  function normalizeFollowedAuthors(raw) {
    const out = {};
    if (!raw) return out;
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        return out;
      }
    }
    const entries = Array.isArray(parsed)
      ? parsed.map((entry) => [typeof entry === 'string' ? entry : (entry && entry.name), entry])
      : (parsed && typeof parsed === 'object' ? Object.entries(parsed) : []);
    entries.forEach(([k, v]) => {
      const name = normalizeAuthorName(typeof v === 'string' ? v : ((v && v.name) || k));
      if (!name) return;
      const key = authorKey(name);
      const obj = v && typeof v === 'object' ? v : {};
      out[key] = {
        followedAt: String(obj.followedAt || new Date().toISOString()),
        lastCheckedAt: String(obj.lastCheckedAt || ''),
        lastKnownCount: Number(obj.lastKnownCount || 0) || 0,
        latestPath: String(obj.latestPath || ''),
        latestTitle: String(obj.latestTitle || ''),
        name,
        newCount: Number(obj.newCount || 0) || 0,
      };
    });
    return out;
  }

  function readFollowedAuthors() {
    try {
      const gm = typeof GM_getValue === 'function' ? GM_getValue(FOLLOWED_AUTHORS_KEY, null) : null;
      if (gm !== null && gm !== undefined) return normalizeFollowedAuthors(gm);
    } catch (_) {
      // ignore
    }
    try {
      const ls = localStorage.getItem(FOLLOWED_AUTHORS_KEY);
      if (ls) return normalizeFollowedAuthors(ls);
    } catch (_) {
      // ignore
    }
    return {};
  }

  function persistFollowedAuthors(nextMap) {
    followedAuthors = normalizeFollowedAuthors(nextMap);
    const raw = JSON.stringify(followedAuthors);
    try {
      if (typeof GM_setValue === 'function') GM_setValue(FOLLOWED_AUTHORS_KEY, raw);
    } catch (_) {
      // ignore
    }
    try {
      localStorage.setItem(FOLLOWED_AUTHORS_KEY, raw);
    } catch (_) {
      // ignore
    }
    broadcastUpdate('authors');
  }

  function isAuthorFollowed(name) {
    const key = authorKey(name);
    return Boolean(key && followedAuthors[key]);
  }

  function toggleFollowAuthor(name) {
    const clean = normalizeAuthorName(name);
    if (!clean) return false;
    const key = authorKey(clean);
    const next = { ...followedAuthors };
    let nowFollowed = false;
    if (next[key]) {
      delete next[key];
      nowFollowed = false;
    } else {
      next[key] = {
        followedAt: new Date().toISOString(),
        lastCheckedAt: '',
        lastKnownCount: 0,
        latestPath: '',
        latestTitle: '',
        name: clean,
        newCount: 0,
      };
      nowFollowed = true;
    }
    persistFollowedAuthors(next);
    renderPageFollowButtons();
    if (dialog && dialog.open) renderPanelBody();
    return nowFollowed;
  }

  function syncDlMarksStorage(itemsObj) {
    try {
      const marks = {};
      Object.values(itemsObj || {}).forEach((it) => {
        if (it && it.path && it.downloadedAt) marks[it.path] = it.downloadedAt;
      });
      localStorage.setItem(DL_MARKS_KEY, JSON.stringify(marks));
    } catch (_) {
      // ignore
    }
    try {
      window.dispatchEvent(new CustomEvent('rrw:state-updated'));
      if (pageWin && pageWin !== window && typeof pageWin.dispatchEvent === 'function') {
        pageWin.dispatchEvent(new CustomEvent('rrw:state-updated'));
      }
    } catch (_) {
      // ignore
    }
  }

  function buildAutoAddMeta(path, detail) {
    const normPath = canonicalPath(path);
    const shared = lookupSharedCardMeta(normPath);
    const d = detail && typeof detail === 'object' ? detail : {};
    const pageMeta = currentDetailPath() === normPath ? extractCurrentPageMeta() : null;
    const title = d.title || (pageMeta && pageMeta.title) || (shared && shared.title) || idFromPath(normPath) || 'Untitled';
    const author = d.author || (pageMeta && pageMeta.author) || (shared && shared.author) || '';
    const image = d.image || (pageMeta && pageMeta.image) || '';
    const rawDl = String(d.download || (pageMeta && pageMeta.download) || (shared && shared.download) || '').trim();
    const dlNum = Number(d.downloadNum || 0) || parseDownloadCount(rawDl);
    const descDigest = String(d.descDigest || (pageMeta && pageMeta.descDigest) || (shared && shared.descDigest) || '');
    const protonUrls = Array.from(new Set([
      ...(pageMeta && Array.isArray(pageMeta.protonUrls) ? pageMeta.protonUrls : []),
      ...extractProtonUrls(descDigest),
    ])).slice(0, 6);
    const now = new Date().toISOString();
    return {
      addedAt: now,
      author,
      changelogDate: parseLatestChangelogDate(descDigest),
      descDigest,
      download: rawDl || formatDownloadShort('', dlNum),
      downloadedAt: d.downloadedAt || now,
      downloadName: (pageMeta && pageMeta.downloadName) || '',
      downloadNum: dlNum,
      downloadType: (pageMeta && pageMeta.downloadType) || '',
      downloadUrl: (pageMeta && pageMeta.downloadUrl) || '',
      hasProton: protonUrls.length > 0,
      hasUpdate: false,
      image,
      note: '',
      path: normPath,
      protonUrls,
      rawType: d.type || (pageMeta && pageMeta.rawType) || (shared && shared.type) || typeFromPath(normPath),
      remoteDate: Number((pageMeta && pageMeta.remoteDate) || (shared && shared.date) || 0),
      seenRemoteDate: Number((pageMeta && pageMeta.remoteDate) || (shared && shared.date) || 0),
      tags: normalizeTags((pageMeta && pageMeta.tags) || []),
      title,
      type: normalizeItemType(d.type || (pageMeta && pageMeta.type), '', normPath),
      updatedAt: now,
      url: new URL(normPath, baseOrigin()).href,
      userTags: [],
    };
  }

  function setItemDownloadedState(path, isDownloaded, detail) {
    const normPath = canonicalPath(path);
    if (!DETAIL_PATH_RE.test(normPath)) return;
    const now = (detail && detail.downloadedAt) || new Date().toISOString();
    mutateStore((items) => {
      const existing = items[normPath];
      if (isDownloaded) {
        if (existing) {
          items[normPath] = {
            ...existing,
            downloadedAt: now,
            hasUpdate: false,
            seenRemoteDate: Math.max(existing.seenRemoteDate || 0, existing.remoteDate || 0),
            updatedAt: now,
          };
        } else {
          // 手动下载或手动标记“已下载”时自动加入心愿单
          items[normPath] = buildAutoAddMeta(normPath, { ...(detail || {}), downloadedAt: now });
        }
        return true;
      }
      if (!existing || !existing.downloadedAt) return false;
      items[normPath] = {
        ...existing,
        downloadedAt: '',
        updatedAt: now,
      };
      return true;
    });
  }


  function extractProtonUrls(text) {
    if (!text) return [];
    const matches = String(text).match(/https?:\/\/[^\s<>"')\]}]+/g) || [];
    const seen = new Set();
    return matches
      .map((u) => u.replace(/[.,;!?]+$/, ''))
      .filter((u) => {
        const isProton = u.toLowerCase().includes('drive.proton.me');
        if (!isProton || seen.has(u)) return false;
        seen.add(u);
        return true;
      })
      .slice(0, 6);
  }

  function formatUploadDateShort(epochMin) {
    const n = Number(epochMin || 0);
    if (!Number.isFinite(n) || n <= 20000000) return '';
    const dt = new Date(n * 60000);
    if (Number.isNaN(dt.getTime())) return '';
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function resolveItemDisplayDate(item) {
    const upYmd = formatUploadDateShort(item && item.remoteDate);
    const logYmd = (item && item.changelogDate) || '';
    if (logYmd && (!upYmd || logYmd > upYmd)) return logYmd;
    if (upYmd) return upYmd;
    const addedYmd = String((item && item.addedAt) || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(addedYmd)) return addedYmd;
    return new Date().toISOString().slice(0, 10);
  }

  function parseLatestChangelogDate(desc) {
    if (!desc) return '';
    const text = String(desc);
    const candidates = [];
    const pushIfValid = (y, m, d) => {
      const year = y < 100 ? 2000 + y : y;
      if (year < 2023 || year > 2030 || m < 1 || m > 12 || d < 1 || d > 31) return;
      const ymd = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (new Date(`${ymd}T00:00:00`).getTime() > Date.now() + 2 * 86400000) return;
      candidates.push(ymd);
    };
    for (const m of text.matchAll(/\b(202[3-9])[./-](\d{1,2})[./-](\d{1,2})\b/g)) pushIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
    for (const m of text.matchAll(/\b(202[3-9])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\b/g)) pushIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
    for (const m of text.matchAll(/(?:^|[\s([*-])(2[4-9])[.-](0[1-9]|1[0-2])[.-](0[1-9]|[12]\d|3[01])(?=$|[\s)\]*:-])/gm)) pushIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!candidates.length) return '';
    candidates.sort();
    return candidates[candidates.length - 1];
  }

  function setupExternalBridgeEvents() {
    window.addEventListener('rrui:meta-updated', scheduleScan);
    window.addEventListener('rrui:creator-toolbar-ready', renderPageFollowButtons);
    if (pageWin && pageWin !== window && typeof pageWin.addEventListener === 'function') {
      try {
        pageWin.addEventListener('rrui:meta-updated', scheduleScan);
        pageWin.addEventListener('rrui:creator-toolbar-ready', renderPageFollowButtons);
      } catch (_) {
        // Ignore
      }
    }
    const handleMarkDownloaded = (e) => {
      const detail = e && e.detail;
      const path = detail && canonicalPath(detail.path);
      if (!path) return;
      if (state.items[path] || detail.autoAdd !== false) {
        setItemDownloadedState(path, true, detail);
      }
    };
    const handleToggleDownloaded = (e) => {
      const detail = e && e.detail;
      const path = detail && canonicalPath(detail.path);
      if (!path) return;
      const nextDownloaded = typeof detail.downloaded === 'boolean'
        ? detail.downloaded
        : !Boolean(state.items[path] && state.items[path].downloadedAt);
      setItemDownloadedState(path, nextDownloaded, detail);
    };

    window.addEventListener('rrw:mark-downloaded', handleMarkDownloaded);
    window.addEventListener('rrw:toggle-downloaded', handleToggleDownloaded);
    if (pageWin && pageWin !== window && typeof pageWin.addEventListener === 'function') {
      try {
        pageWin.addEventListener('rrw:mark-downloaded', handleMarkDownloaded);
        pageWin.addEventListener('rrw:toggle-downloaded', handleToggleDownloaded);
      } catch (_) {
        // Ignore
      }
    }

    document.addEventListener('click', (e) => {
      const link = e.target instanceof Element ? e.target.closest('a[href*="/api/v1/download/"]') : null;
      if (!link) return;
      const href = link.getAttribute('href') || '';
      const m = href.match(/\/api\/v1\/download\/([^/]+)\/([^/?#]+)/);
      if (!m) return;
      const fmt = m[1].toLowerCase();
      const id = m[2];
      const candidatePaths = [`/character/${id}`, `/preset/${id}`, `/module/${id}`];
      const hit = candidatePaths.filter((p) => Boolean(state.items[p]));
      if (hit.length) {
        markItemsDownloaded(hit);
        return;
      }
      const detailPath = currentDetailPath();
      if (detailPath && detailPath.endsWith(`/${id}`)) {
        setItemDownloadedState(detailPath, true, extractCurrentPageMeta());
      } else {
        const inferredPrefix = fmt.includes('preset') ? '/preset/' : (fmt.includes('module') || fmt.includes('lorebook') ? '/module/' : '/character/');
        setItemDownloadedState(`${inferredPrefix}${id}`, true, {});
      }
    }, true);
  }

  /* ==========================================================================
     1. 跨标签页原子读写与实时同步 (Web Locks + GM Listener + BroadcastChannel)
     ========================================================================== */

  function setupCrossTabSync() {
    if (typeof GM_addValueChangeListener === 'function') {
      try {
        GM_addValueChangeListener(STORAGE_KEY, (_key, _oldVal, newVal, remote) => {
          if (!remote) return;
          applyExternalState(normalizeStore(newVal));
        });
        GM_addValueChangeListener(NON_COMMERCIAL_KEY, (_key, _oldVal, newVal, remote) => {
          if (!remote) return;
          nonCommercialDownload = newVal === true || newVal === 'true';
          if (dialog && dialog.open) renderPanelBody();
        });
        GM_addValueChangeListener(FOLLOWED_AUTHORS_KEY, (_key, _oldVal, newVal, remote) => {
          if (!remote) return;
          followedAuthors = normalizeFollowedAuthors(newVal);
          renderPageFollowButtons();
          if (dialog && dialog.open) renderPanelBody();
        });
        GM_addValueChangeListener(SORT_PREF_KEY, (_key, _oldVal, newVal, remote) => {
          if (!remote) return;
          sortPref = normalizeSortPref(newVal);
          renderPanelBody();
        });
      } catch (_) {
        // Ignore
      }
    }

    if (typeof BroadcastChannel === 'function') {
      try {
        broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        broadcastChannel.addEventListener('message', (event) => {
          const data = event && event.data;
          if (!data || data.sender === TAB_ID) return;
          if (data.type === 'wishlist-updated') {
            syncFromStorageIfChanged();
          } else if (data.type === 'setting-updated') {
            nonCommercialDownload = readBool(NON_COMMERCIAL_KEY);
            sortPref = readSortPref();
            renderPanelBody();
          }
        });
      } catch (_) {
        broadcastChannel = null;
      }
    }

    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) {
        applyExternalState(normalizeStore(event.newValue));
      } else if (event.key === NON_COMMERCIAL_KEY) {
        nonCommercialDownload = readBool(NON_COMMERCIAL_KEY);
        renderPanelBody();
      } else if (event.key === SORT_PREF_KEY) {
        sortPref = readSortPref();
        renderPanelBody();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') syncFromStorageIfChanged();
    });
    window.addEventListener('focus', syncFromStorageIfChanged);
  }

  function broadcastUpdate(type) {
    if (!broadcastChannel) return;
    try {
      broadcastChannel.postMessage({ sender: TAB_ID, ts: Date.now(), type });
    } catch (_) {
      // Ignore
    }
  }

  function normalizeSortPref(raw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        parsed = null;
      }
    }
    const validBy = SORT_OPTIONS.some((o) => o.key === (parsed && parsed.by)) ? parsed.by : 'added';
    const validDir = parsed && (parsed.dir === 'asc' || parsed.dir === 'desc') ? parsed.dir : 'desc';
    return { by: validBy, dir: validDir };
  }

  function readSortPref() {
    try {
      if (typeof GM_getValue === 'function') {
        const val = GM_getValue(SORT_PREF_KEY, null);
        if (val != null) return normalizeSortPref(val);
      }
    } catch (_) {
      // Fall through
    }
    try {
      return normalizeSortPref(localStorage.getItem(SORT_PREF_KEY));
    } catch (_) {
      return { by: 'added', dir: 'desc' };
    }
  }

  function writeSortPref(nextPref) {
    sortPref = normalizeSortPref(nextPref);
    const raw = JSON.stringify(sortPref);
    try {
      if (typeof GM_setValue === 'function') GM_setValue(SORT_PREF_KEY, raw);
    } catch (_) {
      // Ignore
    }
    try {
      localStorage.setItem(SORT_PREF_KEY, raw);
    } catch (_) {
      // Ignore
    }
    broadcastUpdate('setting-updated');
  }

  function readRawStore() {
    try {
      if (typeof GM_getValue === 'function') {
        const gmVal = GM_getValue(STORAGE_KEY, null);
        if (gmVal != null) return gmVal;
      }
    } catch (_) {
      // Fall through
    }
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (_) {
      return null;
    }
  }

  function readFreshStore() {
    return normalizeStore(readRawStore());
  }

  function storeSignature(store) {
    const entries = Object.entries((store && store.items) || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [
        k,
        v.updatedAt || v.addedAt || '',
        (v.tags || []).length,
        (v.userTags || []).join(','),
        (v.protonUrls || []).length,
        v.note || '',
        v.downloadedAt || '',
        v.hasUpdate ? 1 : 0,
        v.remoteDate || 0,
        v.downloadNum || 0,
      ].join(':'));
    return entries.join('|');
  }

  function syncFromStorageIfChanged() {
    const latest = readFreshStore();
    if (storeSignature(latest) !== storeSignature(state)) {
      applyExternalState(latest);
    }
  }

  function applyExternalState(nextStore) {
    state = nextStore;
    Array.from(selectedPaths).forEach((path) => {
      if (!state.items[path]) selectedPaths.delete(path);
    });
    refreshAll();
  }

  function mutateStore(mutator, options = {}) {
    const runTransaction = () => {
      const latest = readFreshStore();
      const draftItems = { ...latest.items };
      const changed = mutator(draftItems, latest);
      if (changed === false) {
        if (storeSignature(latest) !== storeSignature(state)) {
          state = latest;
          refreshAll(options);
        }
        return state;
      }

      const nextState = normalizeStore({ version: 2, items: draftItems });
      state = nextState;
      persistRawStore(nextState);
      broadcastUpdate('wishlist-updated');
      refreshAll(options);
      return nextState;
    };

    writeChain = writeChain
      .then(() => {
        if (navigator.locks && typeof navigator.locks.request === 'function') {
          return navigator.locks.request(LOCK_NAME, async () => runTransaction());
        }
        return runTransaction();
      })
      .catch((error) => {
        console.error('[RisuRealm Wishlist] Failed atomic store mutation', error);
      });

    return writeChain;
  }

  function persistRawStore(storeToSave) {
    const raw = JSON.stringify(storeToSave);
    let savedToGm = false;
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(STORAGE_KEY, raw);
        savedToGm = true;
      }
    } catch (_) {
      savedToGm = false;
    }
    try {
      localStorage.setItem(STORAGE_KEY, raw);
    } catch (error) {
      if (!savedToGm) console.error('[RisuRealm Wishlist] Failed to save wishlist', error);
    }
    syncDlMarksStorage(storeToSave && storeToSave.items);
  }

  function readBool(key) {
    try {
      const value = typeof GM_getValue === 'function' ? GM_getValue(key, null) : null;
      if (value !== null && value !== undefined) return value === true || value === 'true';
    } catch (_) {
      // Fall through
    }
    try {
      return localStorage.getItem(key) === 'true';
    } catch (_) {
      return false;
    }
  }

  function writeBool(key, value) {
    const normalized = Boolean(value);
    try {
      if (typeof GM_setValue === 'function') GM_setValue(key, normalized);
    } catch (_) {
      // Ignore
    }
    try {
      localStorage.setItem(key, String(normalized));
    } catch (error) {
      console.error('[RisuRealm Wishlist] Failed to save setting', error);
    }
    broadcastUpdate('setting-updated');
  }

  function normalizeStore(raw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        parsed = null;
      }
    }

    const rawItems = parsed && typeof parsed === 'object' && parsed.items && typeof parsed.items === 'object'
      ? parsed.items
      : {};
    const items = {};

    Object.entries(rawItems).forEach(([key, item]) => {
      if (!item || typeof item !== 'object') return;
      const path = canonicalPath(item.path || key || item.url || '');
      if (!DETAIL_PATH_RE.test(path)) return;
      const protonUrls = Array.from(new Set([
        ...(Array.isArray(item.protonUrls) ? item.protonUrls : []),
        ...extractProtonUrls(item.descDigest || ''),
        ...extractProtonUrls(item.note || ''),
      ])).slice(0, 6);

      const rawDl = String(item.download || '').trim();
      const dlNum = Number(item.downloadNum || 0) || parseDownloadCount(rawDl);

      items[path] = {
        addedAt: String(item.addedAt || new Date().toISOString()),
        author: String(item.author || ''),
        changelogDate: String(item.changelogDate || ''),
        descDigest: String(item.descDigest || ''),
        download: rawDl || formatDownloadShort('', dlNum),
        downloadedAt: String(item.downloadedAt || ''),
        downloadName: String(item.downloadName || ''),
        downloadNum: dlNum,
        downloadType: String(item.downloadType || ''),
        downloadUrl: String(item.downloadUrl || ''),
        hasProton: Boolean(item.hasProton || protonUrls.length > 0),
        hasUpdate: Boolean(item.hasUpdate),
        image: String(item.image || ''),
        note: String(item.note || '').slice(0, 300),
        path,
        protonUrls,
        rawType: String(item.rawType || item.downloadType || item.type || ''),
        remoteDate: Number(item.remoteDate || 0),
        seenRemoteDate: Number(item.seenRemoteDate || item.remoteDate || 0),
        tags: normalizeTags(item.tags || []),
        title: String(item.title || path.split('/').pop() || 'Untitled'),
        type: normalizeItemType(item.type, item.downloadType, path),
        updatedAt: String(item.updatedAt || item.addedAt || new Date().toISOString()),
        url: new URL(path, baseOrigin()).href,
        userTags: normalizeTags(item.userTags || []),
      };
    });

    return { version: 2, items };
  }

  function normalizeItemType(type, downloadType, path) {
    const raw = String(downloadType || type || '').trim().toLowerCase();
    if (raw === 'preset') return 'preset';
    if (raw === 'module' || raw === 'lorebook') return 'module';
    if (raw === 'charx') return 'charx';
    if (raw === 'normal' || raw === 'character') return 'character';
    const fromPath = typeFromPath(path);
    if (fromPath === 'preset' || fromPath === 'module') return fromPath;
    return 'character';
  }

  function normalizeTags(tags) {
    const seen = new Set();
    return (Array.isArray(tags) ? tags : [])
      .map((tag) => String(tag || '').trim())
      .filter((tag) => {
        const key = tag.toLowerCase();
        if (!tag || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 60);
  }

  function tagKey(tag) {
    return String(tag || '').trim().toLowerCase();
  }

  function canonicalPath(href) {
    try {
      const url = new URL(href, baseOrigin());
      return url.pathname.replace(/\/$/, '');
    } catch (_) {
      return String(href || '');
    }
  }

  function typeFromPath(path) {
    const match = String(path || '').match(/^\/([^/]+)\//);
    return match ? match[1].toLowerCase() : 'character';
  }

  function idFromPath(path) {
    const match = String(path || '').match(/\/(?:character|preset|module)\/([^/?#]+)/);
    return match ? match[1] : '';
  }

  function currentDetailPath() {
    const path = canonicalPath(location.href);
    return DETAIL_PATH_RE.test(path) ? path : '';
  }

  function shortDigest(str) {
    return String(str || '').trim().replace(/\s+/g, ' ').slice(0, 220);
  }

  /* ==========================================================================
     2. 元数据提取（同步提取下载量、上传/更新日期与 drive.proton.me 链接）
     ========================================================================== */

  function detectActiveListMode() {
    try {
      const urlMode = (new URL(location.href).searchParams.get('mode') || '').trim().toLowerCase();
      if (urlMode === 'preset') return 'preset';
      if (urlMode === 'module' || urlMode === 'lorebook') return 'module';
      if (urlMode === 'character') return 'character';
    } catch (_) {
      // Fall through
    }
    const activePill = document.querySelector('button.rounded-full.bg-blue-500');
    if (activePill) {
      const label = (activePill.textContent || '').trim().toLowerCase();
      if (label.includes('preset')) return 'preset';
      if (label.includes('module') || label.includes('lorebook')) return 'module';
    }
    return '';
  }

  function detectItemTypeForCard(path, shared) {
    if (shared && shared.type) return normalizeItemType(shared.type, '', path);
    const pathType = typeFromPath(path);
    if (pathType === 'preset' || pathType === 'module') return pathType;
    const listMode = !currentDetailPath() ? detectActiveListMode() : '';
    return listMode || 'character';
  }

  function detectDetailPageType(path, downloadType, shared) {
    if (downloadType === 'preset') return 'preset';
    if (downloadType === 'module') return 'module';
    if (downloadType === 'charx') return 'charx';
    if (shared && shared.type) return normalizeItemType(shared.type, '', path);
    const pathType = typeFromPath(path);
    if (pathType === 'preset' || pathType === 'module') return pathType;
    return 'character';
  }

  function isCard(anchor) {
    const path = canonicalPath(anchor.getAttribute('href') || anchor.href);
    if (!DETAIL_PATH_RE.test(path)) return false;
    if (dialog && dialog.contains(anchor)) return false;

    const className = String(anchor.className || '');
    const hasCardClass = /\bborder\b/.test(className) && /\bflex\b/.test(className) && /\brounded-md\b/.test(className);
    if (!hasCardClass) return false;

    const hasHeading = Boolean(anchor.querySelector('h2, h3'));
    const hasMediaOrAuthor = Boolean(anchor.querySelector('img')) || /\bBy\s+/i.test(anchor.textContent || '');
    return hasHeading || hasMediaOrAuthor;
  }

  function extractTagNameFromAnchor(anchor) {
    if (!anchor) return '';
    try {
      const u = new URL(anchor.getAttribute('href') || anchor.href || '', baseOrigin());
      const q = (u.searchParams.get('q') || '').trim();
      if (/^tag:/i.test(q)) return q.replace(/^tag:/i, '').trim();
    } catch (_) {
      // Fallback below
    }
    const first = anchor.firstChild;
    if (first && first.nodeType === 3) return (first.nodeValue || '').trim();
    return (anchor.textContent || '').replace(/\+!$/, '').trim();
  }

  function extractDomTags(root, title, author) {
    if (!root || !root.querySelectorAll) return [];
    const tagAnchors = Array.from(root.querySelectorAll('a[href*="tag%3A"], a[href*="tag:"]'))
      .map(extractTagNameFromAnchor)
      .filter(Boolean);
    if (tagAnchors.length) return normalizeTags(tagAnchors);

    const ignored = new Set([title, author, `By ${author}`, '♡', '♥', 'No creator comments', 'Private'].filter(Boolean));
    const lines = (root.innerText || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    return normalizeTags(lines.filter((line) => isFallbackTagLine(line, ignored)));
  }

  function isFallbackTagLine(line, ignored) {
    if (ignored.has(line)) return false;
    if (line.length > 40 || /\s/.test(line)) return false;
    if (/^By\s+/i.test(line) || /^https?:\/\//i.test(line)) return false;
    if (/^[\d.,kKmM]+$/.test(line)) return false;
    if (/[()[\]{}<>`"“”]/.test(line)) return false;
    return /^[\p{L}\p{N}_+#&.'-]+$/u.test(line);
  }

  function extractDomDownloadStr(root) {
    if (!root || !root.querySelector) return '';
    const hotBadge = root.querySelector('.rrui-badge--hot');
    if (hotBadge) {
      return (hotBadge.textContent || '').replace(/^🔥\s*/, '').trim();
    }
    return '';
  }

  function extractMeta(card) {
    const path = canonicalPath(card.getAttribute('href') || card.href);
    const shared = lookupSharedCardMeta(path);
    const heading = card.querySelector('h2, h3');
    const img = card.querySelector('img');
    const image = img
      ? (img.currentSrc || img.src || img.getAttribute('src') || '')
      : (shared && shared.img ? `https://sv.risuai.xyz/resource/${shared.img}` : '');
    const alt = img ? (img.alt || '').trim() : '';
    const lines = (card.innerText || '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && line !== '♡' && line !== '♥');

    const title = (shared && shared.name)
      || (heading && heading.textContent.trim())
      || alt
      || lines.find((line) => !/^By\s+/i.test(line))
      || path.split('/').pop()
      || 'Untitled';

    const authorNode = Array.from(card.querySelectorAll('span')).find((s) => /^By\s+/i.test((s.textContent || '').trim()));
    const rawAuthor = (shared && shared.authorname)
      || ((authorNode && authorNode.textContent.trim()) || lines.find((line) => /^By\s+/i.test(line)) || '')
        .replace(/^By\s+/i, '')
        .replace(/屏蔽$/, '')
        .trim();

    const descP = card.querySelector('p');
    const fullDesc = (shared && shared.desc) || (descP && descP.textContent) || '';
    const protonUrls = (shared && Array.isArray(shared.protonUrls) && shared.protonUrls.length)
      ? shared.protonUrls
      : extractProtonUrls(fullDesc);
    const descDigest = shortDigest(fullDesc);
    const remoteDate = Number((shared && shared.date) || 0);
    const dlRaw = String((shared && shared.download) || extractDomDownloadStr(card) || '');
    const dlNum = Number((shared && shared.downloadNum) || 0) || parseDownloadCount(dlRaw);
    const now = new Date().toISOString();

    return {
      addedAt: now,
      author: rawAuthor,
      changelogDate: (shared && shared.changelogDate) || parseLatestChangelogDate(fullDesc),
      descDigest,
      download: dlRaw,
      downloadedAt: '',
      downloadName: '',
      downloadNum: dlNum,
      downloadType: '',
      downloadUrl: '',
      hasProton: protonUrls.length > 0,
      hasUpdate: false,
      image,
      note: '',
      path,
      protonUrls,
      rawType: String((shared && shared.type) || ''),
      remoteDate,
      seenRemoteDate: remoteDate,
      tags: normalizeTags([...(shared && shared.tags ? shared.tags : []), ...extractDomTags(card, title, rawAuthor)]),
      title,
      type: detectItemTypeForCard(path, shared),
      updatedAt: now,
      url: new URL(path, baseOrigin()).href,
      userTags: [],
    };
  }

  function extractCurrentPageMeta() {
    const path = currentDetailPath();
    const shared = lookupSharedCardMeta(path);
    const container = findDetailCardContainer();
    const downloadRow = findDetailActionContainer(container);
    const download = findDownloadLink(downloadRow || container || document);

    const heading = (container && container.querySelector('h1, h2'))
      || Array.from(document.querySelectorAll('h1')).find((h) => !h.closest('.bg-blue-700'));
    const titleFromHeading = heading ? (heading.textContent || '').trim() : '';
    const titleFromDocument = document.title.replace(/^RisuRealm\s*-\s*/i, '').trim();
    const lines = ((container || document.body).innerText || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const title = (shared && shared.name)
      || titleFromHeading
      || (titleFromDocument && titleFromDocument !== 'RisuRealm Standalone' ? titleFromDocument : '')
      || lines.find((line) => !SYSTEM_HEADING_RE.test(line) && !/^By\s+/i.test(line))
      || path.split('/').pop()
      || 'Untitled';

    const creatorLink = (container || document).querySelector('a[href^="/creator/"]');
    const authorLine = (shared && shared.authorname)
      || (creatorLink && creatorLink.textContent.trim())
      || lines.find((line) => /^By\s+/i.test(line))
      || '';
    const author = authorLine.replace(/^By\s+/i, '').trim();
    const image = findBestPageImage(container, title) || (shared && shared.img ? `https://sv.risuai.xyz/resource/${shared.img}` : '');
    const prose = container && container.querySelector('.prose');
    const fullDesc = (shared && shared.desc) || (prose && prose.textContent) || '';
    const protonUrls = (shared && Array.isArray(shared.protonUrls) && shared.protonUrls.length)
      ? shared.protonUrls
      : extractProtonUrls(fullDesc);
    const descDigest = shortDigest(fullDesc);
    const remoteDate = Number((shared && shared.date) || 0);
    const dlRaw = String((shared && shared.download) || extractDomDownloadStr(container || document) || '');
    const dlNum = Number((shared && shared.downloadNum) || 0) || parseDownloadCount(dlRaw);
    const now = new Date().toISOString();

    return {
      addedAt: now,
      author,
      changelogDate: (shared && shared.changelogDate) || parseLatestChangelogDate(fullDesc),
      descDigest,
      download: dlRaw,
      downloadedAt: '',
      downloadName: download.name,
      downloadNum: dlNum,
      downloadType: download.type,
      downloadUrl: download.url,
      hasProton: protonUrls.length > 0,
      hasUpdate: false,
      image,
      note: '',
      path,
      protonUrls,
      rawType: String(download.type || (shared && shared.type) || ''),
      remoteDate,
      seenRemoteDate: remoteDate,
      tags: normalizeTags([...(shared && shared.tags ? shared.tags : []), ...extractDomTags(container || document.body, title, author)]),
      title,
      type: detectDetailPageType(path, download.type, shared),
      updatedAt: now,
      url: new URL(path, baseOrigin()).href,
      userTags: [],
    };
  }

  function findDownloadLink(root) {
    const link = root && root.querySelector ? root.querySelector('a[href*="/api/v1/download/"]') : null;
    if (!link) return { name: '', type: '', url: '' };
    const url = new URL(link.getAttribute('href'), baseOrigin()).href;
    return {
      name: link.getAttribute('download') || '',
      type: downloadTypeFromUrl(url),
      url,
    };
  }

  function downloadTypeFromUrl(url) {
    if (url.includes('/charx-v3/')) return 'charx';
    if (/\/(?:png|json)-v[23]\//.test(url)) return 'normal';
    if (/\/preset-(?:risu-v1|st-chat)\//.test(url)) return 'preset';
    if (/\/(?:module-v1|lorebook-v[23])\//.test(url)) return 'module';
    return '';
  }

  function findBestPageImage(container, title) {
    const scopeImages = container ? Array.from(container.querySelectorAll('img')) : Array.from(document.images);
    const candidates = scopeImages
      .filter((img) => !img.classList.contains('cc'))
      .map((img) => ({
        alt: (img.alt || '').trim(),
        area: (img.naturalWidth || img.width || 0) * (img.naturalHeight || img.height || 0),
        src: img.currentSrc || img.src || img.getAttribute('src') || '',
      }))
      .filter((img) => img.src && !img.src.startsWith('data:') && !img.src.includes('creativecommons.org'));

    const exactAlt = candidates.find((img) => img.alt && img.alt === title);
    if (exactAlt) return exactAlt.src;
    candidates.sort((a, b) => b.area - a.area);
    return candidates[0] ? candidates[0].src : '';
  }

  /* ==========================================================================
     3. 页面卡片注入：收藏爱心 + 已入库/有更新 + Proton Drive 角标
     ========================================================================== */

  function scanCards() {
    document.querySelectorAll(CARD_SELECTOR).forEach((card) => {
      if (!(card instanceof HTMLAnchorElement)) return;
      if (!isCard(card)) {
        resetCardButton(card);
        return;
      }
      if (card.dataset.rrwReady === '1') {
        updateCard(card);
        return;
      }

      card.dataset.rrwReady = '1';
      card.classList.add('rrw-card');

      const heart = document.createElement('button');
      heart.type = 'button';
      heart.className = 'rrw-heart';
      heart.addEventListener('pointerdown', (event) => event.stopPropagation(), true);
      heart.addEventListener('click', (event) => {
        stopCardOpen(event);
        toggleCard(card);
      }, true);

      card.append(heart);
      updateCard(card);
    });

    applyFilter();
    updateToolbar();
  }

  function resetCardButton(card) {
    Array.from(card.querySelectorAll('.rrw-heart, .rrw-card-corner-badges')).forEach((child) => child.remove());
    card.classList.remove('rrw-card');
    delete card.dataset.rrwReady;
    delete card.dataset.rrwSaved;
  }

  function stopCardOpen(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  function toggleCard(card) {
    const meta = extractMeta(card);
    mutateStore((items) => {
      if (items[meta.path]) {
        delete items[meta.path];
        selectedPaths.delete(meta.path);
      } else {
        items[meta.path] = meta;
      }
      return true;
    });
  }


  function syncFallbackPageDlStrip(container, anchorImg, path, meta) {
    if ((!container && !anchorImg) || !path) return;
    // 若 ui-plus 已在同一卡片/详情区渲染了已入库条，则移除兜底条避免重复
    if (container && (container.querySelector('.rrui-img-dl-strip, .rrui-detail-dl-strip'))) {
      container.querySelectorAll('.rrw-page-dl-strip').forEach((el) => el.remove());
      return;
    }
    const item = state.items[path];
    const ts = item && item.downloadedAt ? item.downloadedAt : '';
    const parent = (anchorImg && anchorImg.parentElement) || container;
    if (!parent) return;
    let strip = parent.querySelector(':scope > .rrw-page-dl-strip');
    if (!strip) {
      strip = document.createElement('div');
      strip.className = 'rrw-page-dl-strip';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rrw-page-dl-btn';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const curPath = strip.dataset.rrwPath || path;
        const curDone = Boolean(state.items[curPath] && state.items[curPath].downloadedAt);
        setItemDownloadedState(curPath, !curDone, strip._rrwMeta || meta || {});
      });
      strip.append(btn);
      if (anchorImg) anchorImg.insertAdjacentElement('afterend', strip);
      else container.append(strip);
    }
    strip.dataset.rrwPath = path;
    strip._rrwMeta = meta;
    const btn = strip.querySelector('.rrw-page-dl-btn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(Boolean(ts)));
      btn.textContent = ts ? `✓ 已入库 ${formatYyMmDd(ts)}` : '☐ 标已入库';
      btn.title = ts
        ? `已入库/已下载时间：${formatFullDateTime(ts)}（点击取消标记）`
        : '手动标记为已入库/已下载（将自动加入心愿单并记录时间）';
    }
  }

  function updateCard(card) {
    const path = canonicalPath(card.getAttribute('href') || card.href);
    const savedItem = state.items[path];
    const saved = Boolean(savedItem);
    const heart = card.querySelector('.rrw-heart');

    card.dataset.rrwSaved = saved ? '1' : '0';
    const liveMeta = extractMeta(card);
    if (saved) maybeEnrichSavedMeta(liveMeta);
    if (path && DETAIL_PATH_RE.test(path)) {
      const cardImg = card.querySelector('img');
      syncFallbackPageDlStrip(card, cardImg, path, liveMeta);
    }

    if (heart) {
      const symbol = saved ? '♥' : '♡';
      if (heart.textContent !== symbol) heart.textContent = symbol;
      const labelText = saved ? '从心愿单移除' : '加入心愿单';
      heart.setAttribute('aria-label', labelText);
      heart.setAttribute('title', labelText);
      heart.setAttribute('aria-pressed', String(saved));
    }

    const imgBox = card.querySelector('div.relative') || card;
    const hasProtonHere = Boolean(liveMeta.hasProton || (savedItem && savedItem.hasProton));
    const showStandaloneProton = hasProtonHere && !(window.__RisuRealmUiPlusV22 || (pageWin && pageWin.__RisuRealmUiPlusV22));
    // 已入库/已下载状态已统一收敛至封面图正下方的单一可点击时间条，角标仅保留“✨ 有更新”避免冗余
    const showSaveState = Boolean(savedItem && savedItem.hasUpdate);

    let cornerWrap = imgBox.querySelector('.rrw-card-corner-badges');
    if (showSaveState || showStandaloneProton) {
      if (!cornerWrap) {
        cornerWrap = document.createElement('div');
        cornerWrap.className = 'rrw-card-corner-badges';
        imgBox.append(cornerWrap);
      }
      cornerWrap.innerHTML = '';
      if (showSaveState) {
        const pill = document.createElement('span');
        pill.className = 'rrw-card-state-pill rrw-card-state-pill--update';
        pill.textContent = '✨ 有更新';
        cornerWrap.append(pill);
      }
      if (showStandaloneProton) {
        const pPill = document.createElement('span');
        pPill.className = 'rrw-card-state-pill rrw-card-state-pill--proton';
        pPill.textContent = '🌩️ Proton';
        cornerWrap.append(pPill);
      }
    } else if (cornerWrap) {
      cornerWrap.remove();
    }
  }

  function maybeEnrichSavedMeta(meta) {
    if (!meta || !meta.path) return;
    const current = state.items[meta.path];
    if (!current) return;

    const mergedTags = normalizeTags([...(current.tags || []), ...(meta.tags || [])]);
    const mergedProton = Array.from(new Set([...(current.protonUrls || []), ...(meta.protonUrls || [])])).slice(0, 6);
    const nextType = (current.type === 'character' && (meta.type === 'preset' || meta.type === 'module' || meta.type === 'charx'))
      ? meta.type
      : current.type;
    const detectedNewDate = meta.remoteDate > 0 && current.seenRemoteDate > 0 && meta.remoteDate > current.seenRemoteDate;
    const seedDate = meta.remoteDate > 0 && !current.seenRemoteDate;
    const newDl = meta.downloadNum > 0 && meta.downloadNum !== current.downloadNum;

    const needsUpdate = mergedTags.join('\n') !== itemTags(current).join('\n')
      || mergedProton.join('\n') !== (current.protonUrls || []).join('\n')
      || (!current.image && meta.image)
      || (!current.author && meta.author)
      || (!current.downloadUrl && meta.downloadUrl)
      || (!current.changelogDate && meta.changelogDate)
      || (!current.rawType && meta.rawType)
      || newDl
      || (nextType !== current.type)
      || (detectedNewDate && (!current.hasUpdate || current.remoteDate !== meta.remoteDate))
      || seedDate;

    if (!needsUpdate) return;

    mutateStore((items) => {
      const latestItem = items[meta.path];
      if (!latestItem) return false;
      const freshTags = normalizeTags([...(latestItem.tags || []), ...(meta.tags || [])]);
      const freshProton = Array.from(new Set([...(latestItem.protonUrls || []), ...(meta.protonUrls || [])])).slice(0, 6);
      const freshType = (latestItem.type === 'character' && (meta.type === 'preset' || meta.type === 'module' || meta.type === 'charx'))
        ? meta.type
        : latestItem.type;
      const isNewer = meta.remoteDate > 0 && latestItem.seenRemoteDate > 0 && meta.remoteDate > latestItem.seenRemoteDate;
      const bestDlNum = Math.max(latestItem.downloadNum || 0, meta.downloadNum || 0);
      const bestDlStr = meta.download || latestItem.download || formatDownloadShort('', bestDlNum);

      items[meta.path] = {
        ...latestItem,
        author: latestItem.author || meta.author,
        changelogDate: meta.changelogDate || latestItem.changelogDate || '',
        descDigest: meta.descDigest || latestItem.descDigest,
        download: bestDlStr,
        downloadName: latestItem.downloadName || meta.downloadName,
        downloadNum: bestDlNum,
        downloadType: latestItem.downloadType || meta.downloadType,
        downloadUrl: latestItem.downloadUrl || meta.downloadUrl,
        hasProton: freshProton.length > 0,
        hasUpdate: latestItem.hasUpdate || isNewer,
        image: latestItem.image || meta.image,
        protonUrls: freshProton,
        rawType: meta.rawType || latestItem.rawType || '',
        remoteDate: Math.max(latestItem.remoteDate || 0, meta.remoteDate || 0),
        seenRemoteDate: latestItem.seenRemoteDate || meta.remoteDate || 0,
        tags: freshTags,
        title: (latestItem.title && latestItem.title !== idFromPath(meta.path)) ? latestItem.title : (meta.title || latestItem.title),
        type: freshType,
        updatedAt: new Date().toISOString(),
        url: latestItem.url || meta.url,
      };
      return true;
    }, { skipCardScan: true });
  }

  function markItemsDownloaded(paths) {
    const now = new Date().toISOString();
    mutateStore((items) => {
      let changed = false;
      paths.forEach((p) => {
        const it = items[p];
        if (!it) return;
        items[p] = {
          ...it,
          downloadedAt: now,
          hasUpdate: false,
          seenRemoteDate: Math.max(it.seenRemoteDate || 0, it.remoteDate || 0),
          updatedAt: now,
        };
        changed = true;
      });
      return changed;
    });
  }

  function findDetailCardContainer() {
    const path = currentDetailPath();
    if (!path) return null;

    const directCard = document.querySelector('div.container div.border.rounded-t-md');
    if (directCard) return directCard;

    const downloadAnchor = document.querySelector('a[href*="/api/v1/download/"]');
    if (downloadAnchor) {
      const container = downloadAnchor.closest('div.container');
      const firstBorderBox = container && container.querySelector(':scope > div.border');
      if (firstBorderBox) return firstBorderBox;
    }
    return null;
  }

  function findDetailActionContainer(detailCard) {
    if (detailCard && detailCard.nextElementSibling && detailCard.nextElementSibling.classList.contains('rounded-b-md')) {
      return detailCard.nextElementSibling;
    }
    return document.querySelector('div.container div.border.rounded-b-md');
  }

  function renderDetailButton() {
    const path = currentDetailPath();
    const container = findDetailCardContainer();

    if (!path || !container) {
      if (detailButton) {
        detailButton.remove();
        detailButton = null;
      }
      return;
    }

    if (!detailButton) {
      detailButton = document.createElement('button');
      detailButton.className = 'rrw-detail-button';
      detailButton.type = 'button';
      detailButton.addEventListener('click', toggleCurrentPage);
    }

    container.classList.add('rrw-detail-card');
    if (detailButton.parentElement !== container) container.append(detailButton);
    updateDetailButton();

    const pageMeta = extractCurrentPageMeta();
    if (state.items[path]) {
      maybeEnrichSavedMeta(pageMeta);
    }
    const heroImg = container.querySelector('img');
    if (heroImg) {
      syncFallbackPageDlStrip(container, heroImg, path, pageMeta);
    }
  }

  function toggleCurrentPage() {
    const meta = extractCurrentPageMeta();
    if (!meta.path) return;
    mutateStore((items) => {
      if (items[meta.path]) {
        delete items[meta.path];
        selectedPaths.delete(meta.path);
      } else {
        items[meta.path] = meta;
      }
      return true;
    });
  }


  function currentCreatorNameFromUrl() {
    const m = location.pathname.match(/^\/creator\/([^/?#]+)/);
    return m ? normalizeAuthorName(m[1]) : '';
  }

  function renderPageFollowButtons() {
    const creatorName = currentCreatorNameFromUrl();
    if (creatorName) {
      const followed = isAuthorFollowed(creatorName);
      const toolbarHost = document.querySelector('.rrui-creator-toolbar');
      const fallbackHeading = document.querySelector('div.container h1, div.container h2');
      let btn = document.querySelector('.rrw-creator-follow-btn');
      if (!btn && (toolbarHost || fallbackHeading)) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rrw-page-follow-btn rrw-creator-follow-btn';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const activeCreator = currentCreatorNameFromUrl();
          if (activeCreator) toggleFollowAuthor(activeCreator);
        });
      }
      if (btn) {
        btn.textContent = followed ? '★ 已关注作者' : '⭐ 关注作者';
        btn.setAttribute('aria-pressed', String(followed));
        // 若 ui-plus 工具栏已就绪，始终将关注按钮停靠在工具栏内（紧邻屏蔽按钮）；否则严格挂在 div.container 作者标题旁
        if (toolbarHost) {
          if (btn.parentElement !== toolbarHost) {
            btn.style.marginLeft = '0';
            toolbarHost.append(btn);
          }
        } else if (fallbackHeading && btn.parentElement !== fallbackHeading.parentElement) {
          fallbackHeading.insertAdjacentElement('afterend', btn);
        }
      }
    }

    if (currentDetailPath()) {
      const detailCard = findDetailCardContainer();
      const authorLink = (detailCard && detailCard.querySelector('a[href^="/creator/"]'))
        || document.querySelector('a[href^="/creator/"]');
      if (authorLink) {
        const m = (authorLink.getAttribute('href') || '').match(/^\/creator\/([^/?#]+)/);
        const authorName = m ? normalizeAuthorName(m[1]) : normalizeAuthorName(authorLink.textContent);
        if (authorName) {
          const followed = isAuthorFollowed(authorName);
          let btn = authorLink.parentElement && authorLink.parentElement.querySelector('.rrw-detail-follow-btn');
          if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'rrw-page-follow-btn rrw-detail-follow-btn';
            btn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFollowAuthor(authorName);
            });
            authorLink.insertAdjacentElement('afterend', btn);
          }
          btn.textContent = followed ? '★ 已关注' : '⭐ 关注';
          btn.setAttribute('aria-pressed', String(followed));
          btn.title = followed ? `取消关注作者 ${authorName}` : `关注作者 ${authorName}`;
        }
      }
    }
  }

  async function checkFollowedAuthorsUpdates() {
    if (checkingAuthors || checkingUpdates || isDownloading) return;
    const keys = Object.keys(followedAuthors);
    if (!keys.length) {
      statusText = '还没有关注的作者，可先添加作者或在作者页点击“⭐ 关注作者”。';
      renderPanelBody();
      return;
    }

    const abortCtrl = new AbortController();
    activeTaskAbort = abortCtrl;
    checkingAuthors = true;
    let updatedAuthors = 0;

    for (let i = 0; i < keys.length; i += 1) {
      if (abortCtrl.signal.aborted) break;
      const key = keys[i];
      const entry = followedAuthors[key];
      if (!entry) continue;

      if (i > 0) {
        await sleepWithAbort(650 + Math.floor(Math.random() * 450), abortCtrl.signal);
        if (abortCtrl.signal.aborted) break;
      }

      statusText = `正在串行检查关注作者 (${i + 1}/${keys.length}): ${entry.name}`;
      renderPanelBody();

      try {
        const res = await fetch(new URL(`/creator/${encodeURIComponent(entry.name)}`, baseOrigin()).href, {
          credentials: 'same-origin',
          signal: abortCtrl.signal,
        });
        if (res.ok) {
          const html = await res.text();
          const cardMatches = Array.from(html.matchAll(/href="(\/(?:character|preset|module)\/[^"?#]+)"/g));
          const uniquePaths = Array.from(new Set(cardMatches.map((m) => m[1])));
          const count = uniquePaths.length;
          const prevCount = entry.lastKnownCount || 0;
          const newCount = prevCount > 0 && count > prevCount
            ? count - prevCount
            : (entry.latestPath && uniquePaths[0] && uniquePaths[0] !== entry.latestPath ? 1 : 0);
          if (newCount > 0) updatedAuthors += 1;
          followedAuthors[key] = {
            ...entry,
            lastCheckedAt: new Date().toISOString(),
            lastKnownCount: count || prevCount,
            latestPath: uniquePaths[0] || entry.latestPath,
            newCount,
          };
        }
      } catch (err) {
        if (abortCtrl.signal.aborted || (err && err.name === 'AbortError')) break;
      }
    }

    persistFollowedAuthors(followedAuthors);
    checkingAuthors = false;
    activeTaskAbort = null;
    statusText = abortCtrl.signal.aborted
      ? '已停止作者新卡检查。'
      : `关注作者检查完成：共检查 ${keys.length} 位作者${updatedAuthors ? `，发现 ${updatedAuthors} 位有新动态` : '，暂无新增卡片'}。`;
    renderPanelBody();
  }

  function updateDetailButton() {
    if (!detailButton) return;
    const path = currentDetailPath();
    const saved = Boolean(path && state.items[path]);
    const text = saved ? '♥' : '♡';

    if (detailButton.textContent !== text) detailButton.textContent = text;
    const labelText = saved ? '从心愿单移除' : '加入心愿单';
    detailButton.setAttribute('aria-label', labelText);
    detailButton.setAttribute('title', labelText);
    detailButton.setAttribute('aria-pressed', String(saved));
  }

  /* ==========================================================================
     4. 防封号礼貌队列控制、一键追更/外链/下载量同步
     ========================================================================== */

  function sleepWithAbort(ms, signal) {
    return new Promise((resolve) => {
      if (!ms || ms <= 0 || (signal && signal.aborted)) {
        resolve();
        return;
      }
      let timer = null;
      const onAbort = () => {
        if (timer) clearTimeout(timer);
        resolve();
      };
      timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  function stopActiveBatchTask() {
    if (activeTaskAbort) {
      activeTaskAbort.abort();
    }
  }

  function unflattenSvelteTable(table, idx = 0, memo = new Map()) {
    if (!Array.isArray(table) || idx < 0 || idx >= table.length) return null;
    if (memo.has(idx)) return memo.get(idx);
    const raw = table[idx];
    if (raw === null || typeof raw !== 'object') return raw;
    if (Array.isArray(raw)) {
      const arr = [];
      memo.set(idx, arr);
      raw.forEach((r) => arr.push(typeof r === 'number' ? unflattenSvelteTable(table, r, memo) : r));
      return arr;
    }
    const obj = {};
    memo.set(idx, obj);
    Object.entries(raw).forEach(([k, r]) => {
      obj[k] = typeof r === 'number' ? unflattenSvelteTable(table, r, memo) : r;
    });
    return obj;
  }

  async function checkAllWishlistUpdates() {
    if (checkingUpdates || isDownloading) return;
    syncFromStorageIfChanged();
    const allItems = Object.values(state.items);
    if (!allItems.length) {
      statusText = '心愿单为空，无需检查更新。';
      renderPanelBody();
      return;
    }

    const abortCtrl = new AbortController();
    activeTaskAbort = abortCtrl;
    checkingUpdates = true;
    let updatedFound = 0;
    let protonFound = 0;
    const patches = new Map();

    for (let i = 0; i < allItems.length; i += 1) {
      if (abortCtrl.signal.aborted) break;
      const item = allItems[i];
      const id = idFromPath(item.path);
      if (!id) continue;

      if (i > 0) {
        const gap = UPDATE_CHECK_DELAY_MIN_MS + Math.floor(Math.random() * UPDATE_CHECK_JITTER_MS);
        await sleepWithAbort(gap, abortCtrl.signal);
        if (abortCtrl.signal.aborted) break;
      }

      statusText = `正在串行检查追更/下载量/Proton 外链 (${i + 1}/${allItems.length}): ${item.title || id}`;
      renderPanelBody();

      try {
        const resp = await fetch(`/character/${id}/__data.json`, { signal: abortCtrl.signal });
        if (resp.status === 429 || resp.status === 503) {
          const retrySec = Math.min(30, Math.max(5, Number(resp.headers.get('Retry-After')) || 8));
          statusText = `⚠️ 触发访问频率限制 (${resp.status})，暂停 ${retrySec} 秒后继续...`;
          renderPanelBody();
          await sleepWithAbort(retrySec * 1000, abortCtrl.signal);
          i -= 1;
          continue;
        }
        if (!resp.ok) continue;
        const json = await resp.json();
        const dataNode = Array.isArray(json.nodes) && json.nodes.find((n) => n && n.type === 'data' && Array.isArray(n.data));
        const root = dataNode ? unflattenSvelteTable(dataNode.data, 0) : null;
        const card = root && root.card;
        if (!card) continue;

        const remoteDate = Number(card.date || 0);
        const fullDesc = String(card.desc || '');
        const newDigest = shortDigest(fullDesc);
        const changelogDate = parseLatestChangelogDate(fullDesc) || item.changelogDate || '';
        const protonUrls = Array.from(new Set([...(item.protonUrls || []), ...extractProtonUrls(fullDesc)])).slice(0, 6);
        if (protonUrls.length) protonFound += 1;

        const dlRaw = String(card.download ?? item.download ?? '');
        const dlNum = parseDownloadCount(dlRaw) || item.downloadNum || 0;

        const baselineDate = item.seenRemoteDate || item.remoteDate || 0;
        const dateIncreased = baselineDate > 0 && remoteDate > baselineDate;
        const digestChanged = item.descDigest && newDigest && item.descDigest !== newDigest;
        const isUpdated = Boolean(item.hasUpdate || dateIncreased || digestChanged);
        if (isUpdated) updatedFound += 1;

        patches.set(item.path, {
          author: card.authorname || item.author,
          changelogDate,
          descDigest: newDigest || item.descDigest,
          download: dlRaw,
          downloadNum: dlNum,
          hasProton: protonUrls.length > 0,
          hasUpdate: isUpdated,
          image: card.img ? `https://sv.risuai.xyz/resource/${card.img}` : item.image,
          protonUrls,
          rawType: String(card.type || item.rawType || ''),
          remoteDate: remoteDate || item.remoteDate,
          seenRemoteDate: baselineDate || remoteDate,
          tags: normalizeTags([...(item.tags || []), ...(Array.isArray(card.tags) ? card.tags : [])]),
          title: card.name || item.title,
          type: normalizeItemType(card.type || item.type, item.downloadType, item.path),
        });
      } catch (err) {
        if (abortCtrl.signal.aborted || (err && err.name === 'AbortError')) break;
      }
    }

    const wasAborted = abortCtrl.signal.aborted;
    checkingUpdates = false;
    activeTaskAbort = null;

    if (patches.size) {
      await mutateStore((items) => {
        patches.forEach((patch, path) => {
          if (!items[path]) return;
          items[path] = {
            ...items[path],
            ...patch,
            updatedAt: new Date().toISOString(),
          };
        });
        return true;
      });
    }

    statusText = wasAborted
      ? `已手动停止检查：已同步前 ${patches.size} 个项目的元数据。`
      : `检查完毕：已同步下载量与日期，发现 ${updatedFound} 个有更新，${protonFound} 个含 Proton 盘链接。`;
    renderPanelBody();
  }

  /* ==========================================================================
     5. 零爆内存流式 CRC32 + Blob 引用式 Store-ZIP 分卷构建器（完美兼容数百 MB 大体积 CharX）
     ========================================================================== */

  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function updateCrc32Chunk(crcInit, chunk) {
    let crc = crcInit;
    for (let i = 0; i < chunk.length; i += 1) {
      crc = CRC32_TABLE[(crc ^ chunk[i]) & 0xFF] ^ (crc >>> 8);
    }
    return crc;
  }

  /**
   * 使用 ReadableStream 分块流式计算大 Blob 的 CRC32（内存中每次仅驻留 ~64KB 分块，绝不把几百 MB 的 CharX 读成 ArrayBuffer 撑爆 V8 堆）
   */
  async function computeBlobCrc32Stream(blob, signal) {
    let crc = 0xFFFFFFFF;
    if (blob && typeof blob.stream === 'function') {
      const reader = blob.stream().getReader();
      try {
        for (;;) {
          if (signal && signal.aborted) {
            await reader.cancel();
            throw new DOMException('Aborted', 'AbortError');
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength) {
            crc = updateCrc32Chunk(crc, value);
          }
        }
      } finally {
        reader.releaseLock();
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    const buf = new Uint8Array(await blob.arrayBuffer());
    crc = updateCrc32Chunk(crc, buf);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  /**
   * 直接将底层磁盘托管的 Blob 引用与微型头部拼装为 ZIP Blob，避免大字节拷贝
   * entries: Array<{ name: string, blob: Blob, crc: number }>
   */
  function buildStoreZipFromBlobs(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

    entries.forEach((entry) => {
      const nameBytes = encoder.encode(entry.name);
      const size = entry.blob.size >>> 0;
      const sum = entry.crc >>> 0;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, sum, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, sum, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset >>> 0, true);
      centralHeader.set(nameBytes, 46);

      localParts.push(localHeader, entry.blob);
      centralParts.push(centralHeader);
      offset += localHeader.length + size;
    });

    const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize >>> 0, true);
    ev.setUint32(16, offset >>> 0, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  /* ==========================================================================
     6. 多维排序引擎、底部工具栏与原生 <dialog> 心愿单面板
     ========================================================================== */

  function compareNaturalText(a, b) {
    const sa = String(a || '').trim();
    const sb = String(b || '').trim();
    if (NATURAL_COLLATOR) return NATURAL_COLLATOR.compare(sa, sb);
    return sa.localeCompare(sb);
  }

  function effectiveItemDateScore(item) {
    const logYmd = (item && item.changelogDate) || '';
    const logMin = /^\d{4}-\d{2}-\d{2}$/.test(logYmd)
      ? Math.floor(Date.parse(`${logYmd}T00:00:00Z`) / 60000)
      : 0;
    const upMin = Number((item && item.remoteDate) || 0);
    if (logMin || upMin) return Math.max(logMin, upMin);
    const addedMs = Date.parse((item && item.addedAt) || '');
    return Number.isFinite(addedMs) ? Math.floor(addedMs / 60000) : 0;
  }

  function sortWishlistItems(items) {
    const { by, dir } = sortPref;
    const sign = dir === 'asc' ? 1 : -1;

    return [...items].sort((a, b) => {
      if (by === 'downloads') {
        const diff = ((a.downloadNum || 0) - (b.downloadNum || 0)) * sign;
        if (diff !== 0) return diff;
        return compareNaturalText(a.title, b.title);
      }

      if (by === 'author') {
        const aEmpty = !String(a.author || '').trim();
        const bEmpty = !String(b.author || '').trim();
        // 无论正序还是逆序，无作者项统一归在最末尾，不遮挡正常作者分组
        if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
        const authorCmp = compareNaturalText(a.author, b.author) * sign;
        if (authorCmp !== 0) return authorCmp;
        // 同一作者内部按上传时间从新到旧、再按标题归组
        const dateDiff = effectiveItemDateScore(b) - effectiveItemDateScore(a);
        if (dateDiff !== 0) return dateDiff;
        return compareNaturalText(a.title, b.title);
      }

      if (by === 'title') {
        const titleCmp = compareNaturalText(a.title, b.title) * sign;
        if (titleCmp !== 0) return titleCmp;
        return compareNaturalText(a.author, b.author);
      }

      if (by === 'date') {
        const diff = (effectiveItemDateScore(a) - effectiveItemDateScore(b)) * sign;
        if (diff !== 0) return diff;
        return compareNaturalText(a.title, b.title);
      }

      // 默认 added（收藏时间）：逆序时自动将有更新项目置顶提醒
      if (dir === 'desc') {
        const updDiff = Number(Boolean(b.hasUpdate)) - Number(Boolean(a.hasUpdate));
        if (updDiff !== 0) return updDiff;
      }
      const addedCmp = String(a.addedAt || '').localeCompare(String(b.addedAt || '')) * sign;
      if (addedCmp !== 0) return addedCmp;
      return compareNaturalText(a.title, b.title);
    });
  }

  function renderToolbar() {
    if (toolbar) return;

    toolbar = document.createElement('div');
    toolbar.className = 'rrw-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', '心愿单工具栏');
    toolbar.innerHTML = `
      <button type="button" data-rrw-action="open">♡ 心愿单 <span data-rrw-count>0</span><span class="rrw-update-dot" data-rrw-updates hidden>0</span></button>
      <button type="button" data-rrw-action="filter" aria-pressed="false">只看心愿</button>
    `;
    toolbar.addEventListener('click', (event) => {
      const btn = event.target instanceof Element ? event.target.closest('button[data-rrw-action]') : null;
      if (!btn) return;
      if (btn.dataset.rrwAction === 'open') {
        openPanel();
        return;
      }
      filterEnabled = !filterEnabled;
      btn.setAttribute('aria-pressed', String(filterEnabled));
      applyFilter();
    });
    document.body.append(toolbar);
    updateToolbar();
  }

  function updateToolbar() {
    if (!toolbar) return;
    const all = Object.values(state.items);
    const countNode = toolbar.querySelector('[data-rrw-count]');
    if (countNode) countNode.textContent = String(all.length);

    const updateCount = all.filter((i) => i.hasUpdate).length;
    const updNode = toolbar.querySelector('[data-rrw-updates]');
    if (updNode) {
      updNode.hidden = updateCount === 0;
      updNode.textContent = `✨${updateCount}`;
      updNode.title = `${updateCount} 个心愿单项目检测到新版本`;
    }

    const filterButton = toolbar.querySelector('[data-rrw-action="filter"]');
    if (filterButton) filterButton.setAttribute('aria-pressed', String(filterEnabled));
  }

  function ensureDialog() {
    if (dialog && dialog.isConnected) return dialog;

    dialog = document.createElement('dialog');
    dialog.className = 'rrw-dialog';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'rrw-dialog-title');

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = e.target === dialog && isOutside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && e.target === dialog && isOutside(e)) dialog.close();
        pressedOutside = false;
      });
    }

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      editingNotePath = '';
    });

    const header = document.createElement('div');
    header.className = 'rrw-panel-header';
    const headerMain = document.createElement('div');
    headerMain.className = 'rrw-header-main';
    const title = document.createElement('h1');
    title.id = 'rrw-dialog-title';
    title.className = 'rrw-panel-title';
    headerSearchSlot = document.createElement('div');
    headerSearchSlot.className = 'rrw-header-search-slot';
    const headerQuick = document.createElement('div');
    headerQuick.className = 'rrw-header-quick';
    headerMain.append(title, headerSearchSlot, headerQuick);
    header.append(headerMain);

    desktopQuickBarNode = document.createElement('div');
    desktopQuickBarNode.className = 'rrw-desktop-quickbar';

    controlsFoldNode = document.createElement('details');
    controlsFoldNode.className = 'rrw-controls-fold';
    controlsFoldNode.open = !isCompactDialogViewport();
    const foldSummary = document.createElement('summary');
    foldSummary.className = 'rrw-fold-summary';
    foldSummary.textContent = '工具与筛选';
    const foldBody = document.createElement('div');
    foldBody.className = 'rrw-fold-body';

    controlsActionsNode = document.createElement('div');
    controlsActionsNode.className = 'rrw-panel-actions';

    const searchRow = document.createElement('search');
    searchRow.className = 'rrw-search-row';
    searchInputNode = document.createElement('input');
    searchInputNode.type = 'search';
    searchInputNode.className = 'rrw-search-input';
    searchInputNode.placeholder = '搜索标题、作者、备注、标签或 proton...';
    searchInputNode.setAttribute('aria-label', '搜索心愿单');
    searchInputNode.value = searchQuery;
    searchInputNode.addEventListener('input', () => {
      searchQuery = searchInputNode.value;
      savedListScrollTop = 0;
      renderPanelBody();
    });
    searchRow.append(searchInputNode);

    controlsFilterSlot = document.createElement('div');
    controlsFilterSlot.className = 'rrw-filter-slot';

    foldBody.append(controlsActionsNode, searchRow, controlsFilterSlot);
    controlsFoldNode.append(foldSummary, foldBody);

    dialogContent = document.createElement('div');
    dialogContent.className = 'rrw-dialog-body';

    dialogProgressNode = document.createElement('div');
    dialogProgressNode.className = 'rrw-dl-progress-wrap';
    dialogProgressNode.hidden = true;
    const progMeta = document.createElement('div');
    progMeta.className = 'rrw-dl-progress-meta';
    dialogProgressMetaLeft = document.createElement('span');
    dialogProgressMetaRight = document.createElement('span');
    progMeta.append(dialogProgressMetaLeft, dialogProgressMetaRight);
    dialogProgressBar = document.createElement('progress');
    dialogProgressBar.className = 'rrw-dl-progress-bar';
    dialogProgressBar.max = 100;
    dialogProgressBar.value = 0;
    dialogProgressNode.append(progMeta, dialogProgressBar);

    dialogStatusNode = document.createElement('div');
    dialogStatusNode.className = 'rrw-status';
    dialogStatusNode.setAttribute('role', 'status');
    dialogStatusNode.setAttribute('aria-live', 'polite');
    dialogStatusNode.hidden = true;

    dialog.append(header, desktopQuickBarNode, controlsFoldNode, dialogContent, dialogProgressNode, dialogStatusNode);
    document.body.append(dialog);
    return dialog;
  }

  function openPanel() {
    syncFromStorageIfChanged();
    const dlg = ensureDialog();
    renderPanelBody();
    if (!dlg.open) dlg.showModal();
  }

  function closePanel() {
    if (dialog && dialog.open) dialog.close();
  }

  function itemHasProton(item) {
    return Boolean(item && (item.hasProton || (Array.isArray(item.protonUrls) && item.protonUrls.length > 0)));
  }

  function getExportScopeItems(sortedAllItems, sortedActiveItems) {
    if (selectedPaths.size > 0) {
      return sortedAllItems.filter((item) => selectedPaths.has(item.path));
    }
    return sortedActiveItems.length ? sortedActiveItems : sortedAllItems;
  }

  function isCompactDialogViewport() {
    return Boolean(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
  }

  function syncStatusNode() {
    if (!dialogStatusNode) return;
    dialogStatusNode.textContent = statusText || '';
    dialogStatusNode.hidden = !statusText;
    syncProgressNode();
  }

  function syncProgressNode() {
    if (!dialogProgressNode || !dialogProgressBar) return;
    if (!downloadProgressState) {
      dialogProgressNode.hidden = true;
      return;
    }
    dialogProgressNode.hidden = false;
    dialogProgressMetaLeft.textContent = downloadProgressState.left || '';
    dialogProgressMetaRight.textContent = downloadProgressState.right || '';
    if (typeof downloadProgressState.pct === 'number' && Number.isFinite(downloadProgressState.pct)) {
      dialogProgressBar.value = Math.max(0, Math.min(100, downloadProgressState.pct));
    } else {
      dialogProgressBar.removeAttribute('value');
    }
  }

  function setDownloadProgress(left, right, pct) {
    downloadProgressState = { left, right, pct };
    syncProgressNode();
  }

  function clearDownloadProgress() {
    downloadProgressState = null;
    syncProgressNode();
  }

  function capturePanelScrollState() {
    if (!dialogContent) return;
    const listEl = dialogContent.querySelector('.rrw-list');
    if (listEl) savedListScrollTop = listEl.scrollTop;
    const ioEl = dialogContent.querySelector('.rrw-io-drawer');
    if (ioEl) savedIoScrollTop = ioEl.scrollTop;
    if (controlsActionsNode) savedActionsScrollLeft = controlsActionsNode.scrollLeft;
  }

  function renderPanelBody() {
    if (!dialog || !dialogContent) return;
    capturePanelScrollState();

    const sortedAllItems = sortWishlistItems(Object.values(state.items));
    const characterItems = sortedAllItems.filter((item) => wishlistGroupKey(item) === 'character');
    const presetItems = sortedAllItems.filter((item) => wishlistGroupKey(item) === 'preset');
    const moduleItems = sortedAllItems.filter((item) => wishlistGroupKey(item) === 'module');
    const protonItems = sortedAllItems.filter(itemHasProton);
    const updatedItems = sortedAllItems.filter((item) => Boolean(item.hasUpdate));

    const tabItems = panelFilter === 'character'
      ? characterItems
      : panelFilter === 'preset'
        ? presetItems
        : panelFilter === 'module'
          ? moduleItems
          : panelFilter === 'proton'
            ? protonItems
            : panelFilter === 'updated'
              ? updatedItems
              : sortedAllItems;

    const activeItems = tabItems.filter((item) => matchesTagFilter(item) && matchesSearchQuery(item));
    const selectedCount = Array.from(selectedPaths).filter((p) => Boolean(state.items[p])).length;
    const taskRunning = checkingUpdates || isDownloading || checkingAuthors;

    const compact = isCompactDialogViewport();
    const useMasonry = !compact && !ioDrawerOpen && panelFilter !== 'authors' && desktopLayoutMode === 'masonry';
    dialog.classList.toggle('is-desktop-masonry', useMasonry);
    const titleNode = dialog.querySelector('#rrw-dialog-title');
    if (titleNode) {
      titleNode.textContent = ioDrawerOpen
        ? '导入 / 导出中心'
        : `心愿单 (${sortedAllItems.length})`;
    }

    const headerQuick = dialog.querySelector('.rrw-header-quick');
    if (headerQuick) {
      headerQuick.innerHTML = '';

      if (taskRunning) {
        const stopQuickBtn = actionBtn('⏹ 停止', stopActiveBatchTask);
        stopQuickBtn.className = 'rrw-btn-stop';
        stopQuickBtn.title = '立即中止后续请求；若正在打包 ZIP，已拉取完成的文件仍会自动打包保存';
        headerQuick.append(stopQuickBtn);
      }

      if (!compact && !ioDrawerOpen && panelFilter !== 'authors') {
        const seg = document.createElement('div');
        seg.className = 'rrw-layout-seg';
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', '桌面端布局切换');
        const masonryBtn = actionBtn('⊞ 瀑布流', () => {
          writeDesktopLayoutMode('masonry');
          renderPanelBody();
        });
        masonryBtn.setAttribute('aria-pressed', String(desktopLayoutMode === 'masonry'));
        const listBtn = actionBtn('☰ 列表', () => {
          writeDesktopLayoutMode('list');
          renderPanelBody();
        });
        listBtn.setAttribute('aria-pressed', String(desktopLayoutMode === 'list'));
        seg.append(masonryBtn, listBtn);
        headerQuick.append(seg);
      }

      if (!ioDrawerOpen) {
        const expanded = compact ? mobileControlsExpanded : desktopControlsExpanded;
        const activeFilterMarks = (panelFilter !== 'all' ? 1 : 0) + (searchQuery.trim() ? 1 : 0) + selectedTags.size;
        const foldLabel = expanded
          ? '▲ 收起工具'
          : (compact ? (activeFilterMarks > 0 ? `⚙ 筛选(${activeFilterMarks})` : '⚙ 筛选/工具') : '⚙ 工具/排序');
        const foldBtn = actionBtn(foldLabel, () => {
          if (compact) mobileControlsExpanded = !mobileControlsExpanded;
          else desktopControlsExpanded = !desktopControlsExpanded;
          renderPanelBody();
        });
        foldBtn.setAttribute('aria-expanded', String(expanded));
        foldBtn.setAttribute('aria-pressed', String(expanded || (compact && activeFilterMarks > 0)));
        headerQuick.append(foldBtn);
      }

      const ioDrawerBtn = actionBtn(ioDrawerOpen ? '← 返回列表' : '⇄ 导入/更多', () => {
        ioDrawerOpen = !ioDrawerOpen;
        renderPanelBody();
      });
      ioDrawerBtn.setAttribute('aria-pressed', String(ioDrawerOpen));
      ioDrawerBtn.title = '打开多格式导入（JSON / TXT清单 / 粘贴网址）与复制/CSV/Markdown 导出工作台';

      const closeButton = actionBtn(compact ? '✕' : '关闭', closePanel);
      closeButton.setAttribute('aria-label', '关闭心愿单');

      headerQuick.append(ioDrawerBtn, closeButton);
    }

    if (controlsFoldNode) {
      controlsFoldNode.hidden = ioDrawerOpen;
      controlsFoldNode.open = !ioDrawerOpen && (compact ? mobileControlsExpanded : desktopControlsExpanded);
    }

    if (controlsActionsNode && !ioDrawerOpen) {
      controlsActionsNode.innerHTML = '';

      if (taskRunning && !compact) {
        const stopBtn = actionBtn('⏹ 停止任务(保留已下)', stopActiveBatchTask);
        stopBtn.className = 'rrw-btn-stop';
        stopBtn.title = '立即中止后续请求；若正在打包 ZIP，已拉取完成的文件仍会自动打包保存';
        controlsActionsNode.append(stopBtn);
      }

      const checkUpdBtn = actionBtn(checkingUpdates ? '检查中...' : '🔄 同步更新/下载量', checkAllWishlistUpdates);
      checkUpdBtn.disabled = taskRunning;
      checkUpdBtn.title = '串行礼貌间隔检查收藏卡是否有新版，并一键补全历史收藏卡的下载量、上传日期与 Proton 外链';

      const zipDownloadBtn = actionBtn('📦 打包ZIP', () => downloadSelectedAsZip(sortedAllItems));
      zipDownloadBtn.disabled = taskRunning;
      zipDownloadBtn.title = '防封号串行限速拉取（1.5~2.5s 随机间隔），流式零爆内存打包 ZIP（超 450MB 自动分卷、超大单卡自动独立直存）';

      const downloadSelectedButton = actionBtn('⬇ 逐个下载', () => downloadSelectedItems(sortedAllItems));
      downloadSelectedButton.disabled = taskRunning;
      downloadSelectedButton.title = '防封号串行限速逐个保存所选卡片';

      const exportLinksBtn = actionBtn(
        selectedCount ? `📄 日期+标题+网址(${selectedCount})` : '📄 日期+标题+网址',
        () => exportDateTitleUrlTxt(getExportScopeItems(sortedAllItems, activeItems))
      );
      exportLinksBtn.className = 'rrw-btn-accent';
      exportLinksBtn.title = '按当前排序一键导出“日期 | 标题 | 网址”纯文本清单 (.txt)，若有勾选则仅导出勾选项';

      const exportJsonBtn = actionBtn(
        selectedCount ? `📤 导出JSON(${selectedCount})` : '📤 导出JSON',
        () => {
          if (selectedCount) exportWishlist(sortedAllItems.filter((it) => selectedPaths.has(it.path)), 'risurealm-wishlist-selected');
          else exportWishlist(sortedAllItems, 'risurealm-wishlist');
        }
      );
      exportJsonBtn.title = '导出完整心愿单 JSON 备份（含私人备注、标签、Proton 外链、下载量与追更记录）';

      controlsActionsNode.append(checkUpdBtn, zipDownloadBtn, downloadSelectedButton, exportLinksBtn, exportJsonBtn);
      controlsActionsNode.scrollLeft = savedActionsScrollLeft;
    }

    const searchRow = dialog.querySelector('.rrw-search-row');
    const showSearch = !ioDrawerOpen && panelFilter !== 'authors' && sortedAllItems.length > 0;
    if (headerSearchSlot && searchInputNode) {
      headerSearchSlot.hidden = compact || !showSearch;
      if (!compact && showSearch) {
        if (searchInputNode.parentElement !== headerSearchSlot) headerSearchSlot.append(searchInputNode);
      } else if (searchRow && searchInputNode.parentElement !== searchRow) {
        searchRow.append(searchInputNode);
      }
    }
    if (searchRow) searchRow.hidden = !compact || !showSearch;

    if (desktopQuickBarNode) {
      desktopQuickBarNode.innerHTML = '';
      desktopQuickBarNode.hidden = compact || ioDrawerOpen || (sortedAllItems.length === 0 && Object.keys(followedAuthors).length === 0 && panelFilter !== 'authors');
      if (!desktopQuickBarNode.hidden) {
        const tabs = document.createElement('div');
        tabs.className = 'rrw-tabs';
        tabs.append(
          createWishlistTab('all', `全部 (${sortedAllItems.length})`),
          createWishlistTab('character', `角色 (${characterItems.length})`),
          createWishlistTab('preset', `预设 (${presetItems.length})`),
          createWishlistTab('module', `模块 (${moduleItems.length})`),
          createWishlistTab('proton', `🌩️Proton (${protonItems.length})`)
        );
        if (updatedItems.length > 0 || panelFilter === 'updated') {
          tabs.append(createWishlistTab('updated', `✨更新 (${updatedItems.length})`));
        }
        tabs.append(createWishlistTab('authors', `⭐关注作者 (${Object.keys(followedAuthors).length})`));
        desktopQuickBarNode.append(tabs);

        if (panelFilter !== 'authors') {
          const rightQuick = document.createElement('div');
          rightQuick.className = 'rrw-selectbar';
          const tagToggleBtn = actionBtn(selectedTags.size ? `Tag (${selectedTags.size})` : 'Tag 筛选', () => {
            tagExpanded = !tagExpanded;
            if (tagExpanded) desktopControlsExpanded = true;
            renderPanelBody();
          });
          tagToggleBtn.setAttribute('aria-pressed', String(tagExpanded || selectedTags.size > 0));
          const batchTagQuickBtn = actionBtn(selectedCount ? `🏷️ 批量Tag(${selectedCount})` : '🏷️ 批量Tag', () => {
            batchTagPanelOpen = !batchTagPanelOpen;
            if (batchTagPanelOpen) desktopControlsExpanded = true;
            renderPanelBody();
          });
          batchTagQuickBtn.setAttribute('aria-pressed', String(batchTagPanelOpen));
          const cnt = document.createElement('span');
          cnt.className = 'rrw-selected-count';
          cnt.textContent = `显示 ${activeItems.length} · 已选 ${selectedCount}`;
          rightQuick.append(tagToggleBtn, batchTagQuickBtn, cnt);
          desktopQuickBarNode.append(rightQuick);
        }
      }
    }

    if (controlsFilterSlot) {
      controlsFilterSlot.innerHTML = '';
      if (!ioDrawerOpen && (sortedAllItems.length > 0 || Object.keys(followedAuthors).length > 0 || panelFilter === 'authors')) {
        controlsFilterSlot.append(createFilterBar(
          sortedAllItems,
          characterItems,
          presetItems,
          moduleItems,
          protonItems,
          updatedItems,
          tabItems,
          activeItems,
          selectedCount,
          !compact
        ));
      }
    }

    dialogContent.innerHTML = '';

    if (ioDrawerOpen) {
      const ioView = createIoDrawer(sortedAllItems, activeItems, selectedCount);
      dialogContent.append(ioView);
      ioView.scrollTop = savedIoScrollTop;
      syncStatusNode();
      return;
    }

    if (panelFilter === 'authors') {
      dialogContent.append(createFollowedAuthorsView(sortedAllItems));
      syncStatusNode();
      return;
    }

    if (!sortedAllItems.length) {
      const empty = document.createElement('div');
      empty.className = 'rrw-empty';
      empty.textContent = '还没有加入心愿单的角色卡、预设或模块。点击卡片右上角的 ♡ 收藏，或点上方“⇄ 导入/更多”从文件/网址清单导入。';
      dialogContent.append(empty);
      syncStatusNode();
      return;
    }

    if (!activeItems.length) {
      const empty = document.createElement('div');
      empty.className = 'rrw-empty';
      empty.textContent = panelFilter === 'proton'
        ? '当前还没有识别到含 drive.proton.me 链接的收藏卡（如果是旧版收藏的卡，可点上方“🔄 同步更新/下载量”一键补扫）。'
        : (searchQuery.trim() || selectedTags.size)
          ? '没有符合当前搜索或 Tag 筛选条件的项目。'
          : '该分类下暂无项目。';
      dialogContent.append(empty);
    } else {
      const list = document.createElement('div');
      list.className = useMasonry ? 'rrw-list is-masonry' : 'rrw-list';
      activeItems.forEach((item) => list.append(createWishlistRow(item)));
      dialogContent.append(list);
      list.scrollTop = savedListScrollTop;
    }

    syncStatusNode();
  }

  function createIoDrawer(sortedAllItems, activeItems, selectedCount) {
    const drawer = document.createElement('section');
    drawer.className = 'rrw-io-drawer';
    drawer.setAttribute('aria-label', '导入导出与设置中心');

    const scopeItems = getExportScopeItems(sortedAllItems, activeItems);
    const scopeHint = selectedCount > 0 ? `已勾选 ${selectedCount} 项` : `当前列表 ${scopeItems.length} 项`;

    const topbar = document.createElement('div');
    topbar.className = 'rrw-io-topbar';
    const topTitle = document.createElement('span');
    topTitle.className = 'rrw-io-topbar-title';
    topTitle.textContent = `导入 / 导出工作台（当前共 ${sortedAllItems.length} 条）`;
    const backBtn = actionBtn('← 返回心愿单列表', () => {
      ioDrawerOpen = false;
      renderPanelBody();
    });
    topbar.append(topTitle, backBtn);
    drawer.append(topbar);

    // 1. 导出增强区
    const expSec = document.createElement('div');
    expSec.className = 'rrw-io-section';
    const expLbl = document.createElement('div');
    expLbl.className = 'rrw-io-label';
    expLbl.textContent = `📤 更多导出格式（范围：${scopeHint}，按当前排序输出）`;
    const expRow = document.createElement('div');
    expRow.className = 'rrw-io-row';

    const copyTxtBtn = actionBtn('📋 复制“日期+标题+网址”', async () => {
      if (!scopeItems.length) {
        statusText = '暂无可复制的项目。';
        renderPanelBody();
        return;
      }
      const text = buildDateTitleUrlLines(scopeItems);
      try {
        await navigator.clipboard.writeText(text);
        statusText = `已复制 ${scopeItems.length} 条“日期 | 标题 | 网址”到剪贴板！`;
      } catch (_) {
        statusText = '浏览器限制剪贴板写入，已直接为您触发 .txt 文件下载。';
        exportDateTitleUrlTxt(scopeItems);
      }
      renderPanelBody();
    });

    const mdBtn = actionBtn('📝 导出 Markdown (.md)', () => exportMarkdownList(scopeItems));
    const csvBtn = actionBtn('📊 导出 Excel 表格 (.csv)', () => exportCsvTable(scopeItems));

    expRow.append(copyTxtBtn, mdBtn, csvBtn);
    expSec.append(expLbl, expRow);

    // 2. 智能多格式导入区（支持 .json / .txt 日期+标题+网址 / .md / .csv 文件多选 + 粘贴导入）
    const impSec = document.createElement('div');
    impSec.className = 'rrw-io-section';
    const impLbl = document.createElement('div');
    impLbl.className = 'rrw-io-label';
    impLbl.textContent = '📥 智能导入（兼容心愿单 JSON / “日期+标题+网址” TXT / Markdown / 纯网址列表）';

    const modeGrid = document.createElement('div');
    modeGrid.className = 'rrw-io-mode-grid';

    const mergeModeBtn = actionBtn('模式：增量合并（并集·推荐）', () => {
      importMergeMode = 'merge';
      renderPanelBody();
    });
    mergeModeBtn.setAttribute('aria-pressed', String(importMergeMode === 'merge'));

    const replaceModeBtn = actionBtn('模式：覆盖替换（清空旧列表）', () => {
      importMergeMode = 'replace';
      renderPanelBody();
    });
    replaceModeBtn.setAttribute('aria-pressed', String(importMergeMode === 'replace'));
    modeGrid.append(mergeModeBtn, replaceModeBtn);

    const fileRow = document.createElement('div');
    fileRow.className = 'rrw-io-row';
    const pickFileBtn = actionBtn('📂 选择文件导入 (.json/.txt/.md/.csv)', () => triggerMultiFormatFileImport());
    pickFileBtn.className = 'rrw-btn-accent';
    fileRow.append(pickFileBtn);

    const pasteBox = document.createElement('textarea');
    pasteBox.className = 'rrw-io-textarea';
    pasteBox.placeholder = '也可直接在此粘贴“2026-12-08 | 标题 | https://realm.risuai.net/character/...”清单、多行角色卡网址或 JSON 内容...';
    pasteBox.value = pasteImportDraft;
    pasteBox.addEventListener('input', () => {
      pasteImportDraft = pasteBox.value;
    });

    const pasteActions = document.createElement('div');
    pasteActions.className = 'rrw-io-row';
    const applyPasteBtn = actionBtn('✨ 解析并导入上方文本', async () => {
      if (!pasteImportDraft.trim()) {
        statusText = '请先粘贴要导入的内容或点击“选择文件导入”。';
        renderPanelBody();
        return;
      }
      await applyFlexibleImportTexts([pasteImportDraft], '粘贴文本');
      pasteImportDraft = '';
      renderPanelBody();
    });
    applyPasteBtn.className = 'rrw-btn-accent';

    const hint = document.createElement('span');
    hint.className = 'rrw-io-hint';
    hint.textContent = '提示：从网址/TXT导入后，点一次顶栏“🔄 同步更新/下载量”即可自动补齐封面、作者、下载量与 Proton 外链。';
    pasteActions.append(applyPasteBtn, hint);

    impSec.append(impLbl, modeGrid, fileRow, pasteBox, pasteActions);

    // 3. 下载协议与危险操作区
    const cfgSec = document.createElement('div');
    cfgSec.className = 'rrw-io-row';

    const nonCommercialButton = actionBtn(`非商业协议下载: ${nonCommercialDownload ? '开' : '关'}`, () => {
      nonCommercialDownload = !nonCommercialDownload;
      writeBool(NON_COMMERCIAL_KEY, nonCommercialDownload);
      renderPanelBody();
    });
    nonCommercialButton.setAttribute('aria-pressed', String(nonCommercialDownload));
    nonCommercialButton.title = '开启后下载 API 会附带 non_commercial=true';

    const clearButton = actionBtn('🗑️ 清空整个心愿单', () => {
      if (!sortedAllItems.length) return;
      if (confirm(`确定清空全部 ${sortedAllItems.length} 条心愿单记录吗？（建议先点导出备份，所有打开标签页将同步清空）`)) {
        selectedPaths.clear();
        selectedTags.clear();
        mutateStore((items) => {
          Object.keys(items).forEach((k) => delete items[k]);
          return true;
        });
      }
    });

    cfgSec.append(nonCommercialButton, clearButton);
    drawer.append(expSec, impSec, cfgSec);
    return drawer;
  }

  function actionBtn(text, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function createWishlistTab(filter, labelText) {
    const btn = actionBtn(labelText, () => {
      panelFilter = filter;
      savedListScrollTop = 0;
      renderPanelBody();
    });
    btn.className = 'rrw-tab';
    btn.setAttribute('aria-pressed', String(panelFilter === filter));
    return btn;
  }


  function createFollowedAuthorsView(sortedAllItems) {
    const wrap = document.createElement('div');
    wrap.className = 'rrw-authors-view';

    const form = document.createElement('form');
    form.className = 'rrw-authors-add-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'rrw-batch-tag-input';
    input.placeholder = '输入作者用户名或粘贴 /creator/xxx 链接...';
    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.textContent = '＋ 关注作者';
    const checkBtn = actionBtn(checkingAuthors ? '检查中...' : '🔄 检查关注作者新卡', checkFollowedAuthorsUpdates);
    checkBtn.disabled = checkingAuthors || checkingUpdates || isDownloading;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = input.value.trim();
      if (!raw) return;
      const m = raw.match(/\/creator\/([^/?#]+)/);
      const name = normalizeAuthorName(m ? m[1] : raw);
      if (!name) return;
      if (!isAuthorFollowed(name)) {
        toggleFollowAuthor(name);
        statusText = `已关注作者：${name}`;
      } else {
        statusText = `作者 ${name} 已在关注列表中。`;
      }
      input.value = '';
      renderPanelBody();
    });
    form.append(input, addBtn, checkBtn);
    wrap.append(form);

    const list = Object.values(followedAuthors).sort((a, b) => compareNaturalText(a.name, b.name));
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'rrw-empty';
      empty.textContent = '还没有关注的作者。可以在上方输入用户名添加，或在作者主页 / 卡片详情页点击“⭐ 关注作者”。';
      wrap.append(empty);
      return wrap;
    }

    const grid = document.createElement('div');
    grid.className = 'rrw-authors-grid';
    list.forEach((author) => {
      const card = document.createElement('article');
      card.className = `rrw-author-card${author.newCount > 0 ? ' has-new' : ''}`;

      const head = document.createElement('div');
      head.className = 'rrw-author-head';
      const link = document.createElement('a');
      link.className = 'rrw-author-name';
      link.href = new URL(`/creator/${encodeURIComponent(author.name)}`, baseOrigin()).href;
      link.textContent = `@${author.name}`;
      head.append(link);
      if (author.newCount > 0) {
        const pill = document.createElement('span');
        pill.className = 'rrw-mini-pill rrw-mini-pill--update';
        pill.textContent = `+${author.newCount} 新卡`;
        head.append(pill);
      }

      const savedByAuthor = (sortedAllItems || []).filter((it) => authorKey(it.author) === authorKey(author.name)).length;
      const meta = document.createElement('div');
      meta.className = 'rrw-author-meta';
      const parts = [`心愿单已藏 ${savedByAuthor} 张`];
      if (author.lastKnownCount) parts.push(`主页约 ${author.lastKnownCount} 张`);
      if (author.followedAt) parts.push(`关注于 ${formatYyMmDd(author.followedAt)}`);
      meta.textContent = parts.join(' · ');

      const actions = document.createElement('div');
      actions.className = 'rrw-author-actions';
      const openBtn = actionBtn('打开主页', () => {
        window.open(link.href, '_blank', 'noopener,noreferrer');
      });
      const unfollowBtn = actionBtn('取消关注', () => {
        toggleFollowAuthor(author.name);
        statusText = `已取消关注：${author.name}`;
        renderPanelBody();
      });
      actions.append(openBtn, unfollowBtn);

      card.append(head, meta, actions);
      grid.append(card);
    });
    wrap.append(grid);
    return wrap;
  }

  function parseTagInputList(raw) {
    return normalizeTags(String(raw || '').split(/[,，、;；\n]+/).map((s) => s.trim()).filter(Boolean));
  }

  function applyBatchUserTags(tagsToApply, mode) {
    const cleanTags = normalizeTags(tagsToApply);
    if (!cleanTags.length) {
      statusText = '请先输入或点击至少一个 Tag。';
      renderPanelBody();
      return;
    }
    const targetPaths = Array.from(selectedPaths).filter((p) => Boolean(state.items[p]));
    if (!targetPaths.length) {
      statusText = '请先勾选要批量操作 Tag 的卡片。';
      renderPanelBody();
      return;
    }
    const now = new Date().toISOString();
    mutateStore((items) => {
      targetPaths.forEach((p) => {
        const cur = items[p];
        if (!cur) return;
        const set = new Set(cur.userTags || []);
        cleanTags.forEach((t) => {
          if (mode === 'remove') set.delete(t);
          else set.add(t);
        });
        items[p] = {
          ...cur,
          updatedAt: now,
          userTags: Array.from(set),
        };
      });
      return true;
    });
    statusText = mode === 'remove'
      ? `已从 ${targetPaths.length} 张卡片批量移除 Tag：${cleanTags.join('、')}`
      : `已为 ${targetPaths.length} 张卡片批量添加 Tag：${cleanTags.join('、')}`;
    renderPanelBody();
  }

  function createFilterBar(allItems, characterItems, presetItems, moduleItems, protonItems, updatedItems, tabItems, activeItems, selectedCount, hideTabs) {
    const bar = document.createElement('div');
    bar.className = 'rrw-filterbar';

    const tabs = document.createElement('div');
    tabs.className = 'rrw-tabs';
    tabs.append(
      createWishlistTab('all', `全部 (${allItems.length})`),
      createWishlistTab('character', `角色 (${characterItems.length})`),
      createWishlistTab('preset', `预设 (${presetItems.length})`),
      createWishlistTab('module', `模块 (${moduleItems.length})`),
      createWishlistTab('proton', `🌩️Proton (${protonItems.length})`)
    );
    if (updatedItems.length > 0 || panelFilter === 'updated') {
      tabs.append(createWishlistTab('updated', `✨更新 (${updatedItems.length})`));
    }
    tabs.append(createWishlistTab('authors', `⭐关注作者 (${Object.keys(followedAuthors).length})`));
    if (!hideTabs) bar.append(tabs);
    if (panelFilter === 'authors') return bar;

    // 多维排序栏（点击当前激活项自动翻转 ↑ / ↓ 正逆序）
    const sortBar = document.createElement('div');
    sortBar.className = 'rrw-sortbar';
    const sortLbl = document.createElement('span');
    sortLbl.className = 'rrw-bar-label';
    sortLbl.textContent = '排序:';
    sortBar.append(sortLbl);

    SORT_OPTIONS.forEach((opt) => {
      const active = sortPref.by === opt.key;
      const arrow = active ? (sortPref.dir === 'asc' ? ' ↑' : ' ↓') : '';
      const pill = actionBtn(`${opt.label}${arrow}`, () => {
        const nextDir = active
          ? (sortPref.dir === 'desc' ? 'asc' : 'desc')
          : opt.defaultDir;
        writeSortPref({ by: opt.key, dir: nextDir });
        savedListScrollTop = 0;
        if (opt.key === 'downloads' && allItems.some((it) => !it.downloadNum)) {
          statusText = '提示：部分早期收藏卡尚未记录下载量，点击上方“🔄 同步更新/下载量”即可一键补齐。';
        }
        renderPanelBody();
      });
      pill.className = 'rrw-sort-pill';
      pill.setAttribute('aria-pressed', String(active));
      pill.title = active ? '再次点击切换正序/逆序' : `按${opt.label}排序`;
      sortBar.append(pill);
    });
    bar.append(sortBar);

    const selectBar = document.createElement('div');
    selectBar.className = 'rrw-selectbar';

    const allSelected = activeItems.length > 0 && activeItems.every((item) => selectedPaths.has(item.path));
    const selectAllButton = actionBtn(allSelected ? '取消全选' : '全选当前', () => {
      activeItems.forEach((item) => {
        if (allSelected) selectedPaths.delete(item.path);
        else selectedPaths.add(item.path);
      });
      renderPanelBody();
    });

    const clearSelectedButton = actionBtn('清除选择', () => {
      selectedPaths.clear();
      renderPanelBody();
    });

    const tags = collectTags(tabItems);
    const tagToggleButton = actionBtn(selectedTags.size ? `Tag (${selectedTags.size})` : 'Tag 筛选', () => {
      tagExpanded = !tagExpanded;
      renderPanelBody();
    });
    tagToggleButton.setAttribute('aria-expanded', String(tagExpanded));
    tagToggleButton.setAttribute('aria-pressed', String(tagExpanded || selectedTags.size > 0));

    const batchTagBtn = actionBtn(selectedCount ? `🏷️ 批量Tag(${selectedCount})` : '🏷️ 批量Tag', () => {
      batchTagPanelOpen = !batchTagPanelOpen;
      renderPanelBody();
    });
    batchTagBtn.setAttribute('aria-expanded', String(batchTagPanelOpen));
    batchTagBtn.setAttribute('aria-pressed', String(batchTagPanelOpen));
    batchTagBtn.title = '为已勾选的多张卡片批量添加或移除自定义 Tag';

    const count = document.createElement('span');
    count.className = 'rrw-selected-count';
    count.textContent = `显示 ${activeItems.length} · 已选 ${selectedCount}`;

    selectBar.append(selectAllButton, clearSelectedButton, tagToggleButton, batchTagBtn, count);
    bar.append(selectBar);

    if (batchTagPanelOpen) {
      const bBar = document.createElement('div');
      bBar.className = 'rrw-batch-tag-bar';
      const bInput = document.createElement('input');
      bInput.type = 'text';
      bInput.className = 'rrw-batch-tag-input';
      bInput.placeholder = '批量输入自定义 Tag（逗号分隔，如：精选, 待汉化）...';
      const bAdd = actionBtn('＋ 批量加Tag', () => applyBatchUserTags(parseTagInputList(bInput.value), 'add'));
      const bRem = actionBtn('－ 批量删Tag', () => applyBatchUserTags(parseTagInputList(bInput.value), 'remove'));
      bBar.append(bInput, bAdd, bRem);
      QUICK_USER_TAGS.forEach((qt) => {
        const qBtn = actionBtn(`+${qt}`, () => applyBatchUserTags([qt], 'add'));
        qBtn.className = 'rrw-tag';
        bBar.append(qBtn);
      });
      bar.append(bBar);
    }

    if (!tagExpanded || !tags.length) return bar;

    const modes = document.createElement('div');
    modes.className = 'rrw-tag-modes';
    modes.append(
      createTagModeButton('any', '并集 (任一)'),
      createTagModeButton('all', '交集 (全部)'),
      actionBtn('清除 Tag', () => {
        selectedTags.clear();
        renderPanelBody();
      })
    );

    const tagList = document.createElement('div');
    tagList.className = 'rrw-tag-list';
    tags.forEach((tag) => tagList.append(createTagButton(tag)));
    bar.append(modes, tagList);
    return bar;
  }

  function createTagModeButton(mode, labelText) {
    const btn = actionBtn(labelText, () => {
      tagFilterMode = mode;
      renderPanelBody();
    });
    btn.classList.add('rrw-tag-mode');
    btn.setAttribute('aria-pressed', String(tagFilterMode === mode));
    return btn;
  }

  function createTagButton(tag) {
    const key = tagKey(tag);
    const btn = actionBtn(tag, () => {
      if (selectedTags.has(key)) selectedTags.delete(key);
      else selectedTags.add(key);
      renderPanelBody();
    });
    btn.className = 'rrw-tag';
    btn.setAttribute('aria-pressed', String(selectedTags.has(key)));
    return btn;
  }

  function allCombinedTags(item) {
    return normalizeTags([...(item.userTags || []), ...(item.tags || [])]);
  }

  function collectTags(items) {
    const tags = new Map();
    items.forEach((item) => {
      allCombinedTags(item).forEach((tag) => {
        const key = tagKey(tag);
        if (!tags.has(key)) tags.set(key, tag);
      });
    });
    return Array.from(tags.values()).sort(compareNaturalText);
  }

  function matchesTagFilter(item) {
    if (!selectedTags.size) return true;
    const tags = new Set(allCombinedTags(item).map(tagKey));
    if (tagFilterMode === 'all') return Array.from(selectedTags).every((tag) => tags.has(tag));
    return Array.from(selectedTags).some((tag) => tags.has(tag));
  }

  function matchesSearchQuery(item) {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      item.title || '',
      item.author || '',
      item.note || '',
      itemHasProton(item) ? 'proton drive.proton.me' : '',
      ...(item.protonUrls || []),
      wishlistGroupLabel(item),
      ...allCombinedTags(item),
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  }

  function itemTags(item) {
    return normalizeTags(item && item.tags);
  }

  function wishlistGroupKey(item) {
    const type = String(item.type || typeFromPath(item.path || '')).toLowerCase();
    if (type === 'preset') return 'preset';
    if (type === 'module' || type === 'lorebook') return 'module';
    return 'character';
  }

  function wishlistGroupLabel(item) {
    const key = wishlistGroupKey(item);
    if (key === 'preset') return '预设';
    if (key === 'module') return '模块';
    return item.type === 'charx' ? 'CharX' : '角色';
  }

  function createWishlistRow(item) {
    const row = document.createElement('article');
    row.className = `rrw-item${item.hasUpdate ? ' has-update' : ''}`;

    const checkLabel = document.createElement('label');
    checkLabel.className = 'rrw-check-label';
    const checkbox = document.createElement('input');
    checkbox.className = 'rrw-item-check';
    checkbox.type = 'checkbox';
    checkbox.checked = selectedPaths.has(item.path);
    checkbox.setAttribute('aria-label', `选择 ${item.title || item.path}`);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selectedPaths.add(item.path);
      else selectedPaths.delete(item.path);
      renderPanelBody();
    });
    checkLabel.append(checkbox);

    const itemHref = item.url || new URL(item.path, baseOrigin()).href;
    const thumbCol = document.createElement('div');
    thumbCol.className = 'rrw-thumb-col';
    const thumbLink = document.createElement('a');
    thumbLink.className = 'rrw-item-thumb-link';
    thumbLink.href = itemHref;
    thumbLink.target = '_blank';
    thumbLink.rel = 'noopener noreferrer';
    thumbLink.title = `打开 ${item.title || item.path}`;
    if (item.image) {
      const img = document.createElement('img');
      img.className = 'rrw-item-thumb';
      img.alt = item.title || '';
      img.decoding = 'async';
      img.width = 54;
      img.height = 54;
      img.src = item.image;
      thumbLink.append(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'rrw-item-thumb-placeholder';
      placeholder.setAttribute('aria-hidden', 'true');
      placeholder.textContent = wishlistGroupLabel(item);
      thumbLink.append(placeholder);
    }
    thumbCol.append(thumbLink);

    const dlToggleBtn = document.createElement('button');
    dlToggleBtn.type = 'button';
    dlToggleBtn.className = 'rrw-thumb-dl-btn';
    const isDl = Boolean(item.downloadedAt);
    dlToggleBtn.setAttribute('aria-pressed', String(isDl));
    dlToggleBtn.textContent = isDl ? `✓ 已入库 ${formatYyMmDd(item.downloadedAt)}` : '☐ 标已入库';
    dlToggleBtn.title = isDl
      ? `已入库/已下载（标记时间：${formatFullDateTime(item.downloadedAt)}），点击取消标记`
      : '手动标记为已入库/已下载并记录时间戳';
    dlToggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setItemDownloadedState(item.path, !isDl, item);
    });
    thumbCol.append(dlToggleBtn);
    const mediaNode = thumbCol;

    const mainCol = document.createElement('div');
    mainCol.className = 'rrw-item-main';

    const link = document.createElement('a');
    link.className = 'rrw-item-link';
    link.href = item.url || new URL(item.path, baseOrigin()).href;

    const titleRow = document.createElement('div');
    titleRow.className = 'rrw-item-title-row';

    const itemTitle = document.createElement('span');
    itemTitle.className = 'rrw-item-title';
    itemTitle.textContent = item.title || 'Untitled';
    titleRow.append(itemTitle);

    if (item.hasUpdate) {
      const p = document.createElement('span');
      p.className = 'rrw-mini-pill rrw-mini-pill--update';
      p.textContent = 'NEW';
      titleRow.append(p);
    }
    // 已下载状态与 yy_mm_dd 时间戳已统一置于封面图片正下方 (.rrw-thumb-dl-btn)
    if (itemHasProton(item) && !(item.protonUrls && item.protonUrls.length)) {
      const p = document.createElement('span');
      p.className = 'rrw-mini-pill rrw-mini-pill--proton';
      p.textContent = '🌩️ Proton 盘';
      titleRow.append(p);
    }
    (item.userTags || []).forEach((ut) => {
      const p = document.createElement('span');
      p.className = 'rrw-mini-pill rrw-mini-pill--user';
      p.textContent = ut;
      titleRow.append(p);
    });

    const meta = document.createElement('div');
    meta.className = 'rrw-item-meta';
    const typeBadge = wishlistGroupLabel(item);
    const upDateStr = formatUploadDateShort(item.remoteDate);
    const dlLabel = formatDownloadShort(item.download, item.downloadNum);
    const metaParts = [typeBadge];
    if (item.author) metaParts.push(`By ${item.author}`);
    if (dlLabel) metaParts.push(`🔥 ${dlLabel}`);
    if (upDateStr) metaParts.push(`📅 ${upDateStr}`);
    else if (item.addedAt) metaParts.push(`收藏:${item.addedAt.slice(0, 10)}`);
    if (item.changelogDate && item.changelogDate !== upDateStr) metaParts.push(`📝 更:${item.changelogDate}`);
    meta.textContent = metaParts.join(' · ');

    link.append(titleRow, meta);
    mainCol.append(link);

    if (Array.isArray(item.protonUrls) && item.protonUrls.length > 0) {
      const pRow = document.createElement('div');
      pRow.className = 'rrw-proton-links-row';
      item.protonUrls.forEach((pUrl, idx) => {
        const pa = document.createElement('a');
        pa.className = 'rrw-mini-pill rrw-mini-pill--proton';
        pa.href = pUrl;
        pa.target = '_blank';
        pa.rel = 'noopener noreferrer';
        pa.textContent = item.protonUrls.length > 1 ? `🌩️ 打开 Proton 盘 #${idx + 1}` : '🌩️ 打开 Proton 盘';
        pa.title = pUrl;
        pRow.append(pa);
      });
      mainCol.append(pRow);
    }

    if (item.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'rrw-item-note';
      noteEl.textContent = `📝 ${item.note}`;
      mainCol.append(noteEl);
    }

    const tagsText = itemTags(item).join(' · ');
    if (tagsText) {
      const tagsEl = document.createElement('div');
      tagsEl.className = 'rrw-item-tags';
      tagsEl.textContent = tagsText;
      mainCol.append(tagsEl);
    }

    const rowActions = document.createElement('div');
    rowActions.className = 'rrw-row-actions';

    if (item.hasUpdate) {
      const ackBtn = actionBtn('✓', () => {
        mutateStore((items) => {
          const cur = items[item.path];
          if (!cur) return false;
          items[item.path] = {
            ...cur,
            hasUpdate: false,
            seenRemoteDate: Math.max(cur.seenRemoteDate || 0, cur.remoteDate || 0),
            updatedAt: new Date().toISOString(),
          };
          return true;
        });
      });
      ackBtn.className = 'rrw-icon-btn';
      ackBtn.title = '标记更新已读';
      ackBtn.setAttribute('aria-label', '标记更新已读');
      rowActions.append(ackBtn);
    }

    const noteBtn = actionBtn('✎', () => {
      editingNotePath = editingNotePath === item.path ? '' : item.path;
      renderPanelBody();
    });
    noteBtn.className = 'rrw-icon-btn';
    noteBtn.title = '编辑私人备注与工作流标签';
    noteBtn.setAttribute('aria-label', noteBtn.title);
    noteBtn.setAttribute('aria-pressed', String(editingNotePath === item.path));

    const remove = actionBtn('×', () => {
      selectedPaths.delete(item.path);
      if (editingNotePath === item.path) editingNotePath = '';
      mutateStore((items) => {
        if (!items[item.path]) return false;
        delete items[item.path];
        return true;
      });
    });
    remove.className = 'rrw-icon-btn';
    remove.title = '移除';
    remove.setAttribute('aria-label', `移除 ${item.title || item.path}`);

    const singleDlBtn = actionBtn('⬇', () => downloadSingleItem(item));
    singleDlBtn.className = 'rrw-icon-btn rrw-single-dl-btn';
    singleDlBtn.disabled = isDownloading || checkingUpdates || checkingAuthors;
    singleDlBtn.title = '直接下载此卡（带实时进度条与 _yy_mm_dd 时间戳）';
    singleDlBtn.setAttribute('aria-label', `下载 ${item.title || item.path}`);

    rowActions.append(singleDlBtn, noteBtn, remove);
    row.append(checkLabel, mediaNode, mainCol, rowActions);

    if (editingNotePath === item.path) {
      row.append(createNoteEditor(item));
    }

    return row;
  }

  function createNoteEditor(item) {
    const editor = document.createElement('div');
    editor.className = 'rrw-note-editor';

    const quickBar = document.createElement('div');
    quickBar.className = 'rrw-note-quick-tags';
    const curUserTags = new Set(item.userTags || []);

    QUICK_USER_TAGS.forEach((qt) => {
      const b = actionBtn(qt, () => {
        mutateStore((items) => {
          const cur = items[item.path];
          if (!cur) return false;
          const set = new Set(cur.userTags || []);
          if (set.has(qt)) set.delete(qt);
          else set.add(qt);
          items[item.path] = {
            ...cur,
            updatedAt: new Date().toISOString(),
            userTags: Array.from(set),
          };
          return true;
        });
      });
      b.className = 'rrw-tag';
      b.setAttribute('aria-pressed', String(curUserTags.has(qt)));
      quickBar.append(b);
    });

    const toggleDoneBtn = actionBtn(item.downloadedAt ? '清除“已下载”标记' : '标记为已下载', () => {
      mutateStore((items) => {
        const cur = items[item.path];
        if (!cur) return false;
        items[item.path] = {
          ...cur,
          downloadedAt: cur.downloadedAt ? '' : new Date().toISOString(),
          hasUpdate: false,
          seenRemoteDate: Math.max(cur.seenRemoteDate || 0, cur.remoteDate || 0),
          updatedAt: new Date().toISOString(),
        };
        return true;
      });
    });
    toggleDoneBtn.className = 'rrw-tag';
    quickBar.append(toggleDoneBtn);

    const form = document.createElement('form');
    form.className = 'rrw-note-input-row';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'rrw-note-input';
    inp.placeholder = '输入私人备注（如：v1.2 已下，也可粘贴 drive.proton.me 链接）...';
    inp.value = item.note || '';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.textContent = '保存备注';

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = inp.value.trim();
      editingNotePath = '';
      mutateStore((items) => {
        const cur = items[item.path];
        if (!cur) return false;
        const extraProton = extractProtonUrls(val);
        const mergedProton = Array.from(new Set([...(cur.protonUrls || []), ...extraProton])).slice(0, 6);
        items[item.path] = {
          ...cur,
          hasProton: mergedProton.length > 0,
          note: val,
          protonUrls: mergedProton,
          updatedAt: new Date().toISOString(),
        };
        return true;
      });
    });

    const customTagRow = document.createElement('div');
    customTagRow.className = 'rrw-custom-tag-row';
    (item.userTags || []).forEach((ut) => {
      const chip = document.createElement('span');
      chip.className = 'rrw-user-tag-chip';
      const lbl = document.createElement('span');
      lbl.textContent = ut;
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '×';
      del.title = `移除标签 ${ut}`;
      del.addEventListener('click', () => {
        mutateStore((items) => {
          const cur = items[item.path];
          if (!cur) return false;
          items[item.path] = {
            ...cur,
            updatedAt: new Date().toISOString(),
            userTags: (cur.userTags || []).filter((x) => x !== ut),
          };
          return true;
        });
      });
      chip.append(lbl, del);
      customTagRow.append(chip);
    });

    const tagForm = document.createElement('form');
    tagForm.className = 'rrw-note-input-row';
    const tagInp = document.createElement('input');
    tagInp.type = 'text';
    tagInp.className = 'rrw-custom-tag-input';
    tagInp.placeholder = '添加自定义 Tag（逗号分隔，回车添加）...';
    const tagAddBtn = document.createElement('button');
    tagAddBtn.type = 'submit';
    tagAddBtn.textContent = '＋ 加Tag';
    tagForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const extra = parseTagInputList(tagInp.value);
      if (!extra.length) return;
      tagInp.value = '';
      mutateStore((items) => {
        const cur = items[item.path];
        if (!cur) return false;
        items[item.path] = {
          ...cur,
          updatedAt: new Date().toISOString(),
          userTags: normalizeTags([...(cur.userTags || []), ...extra]),
        };
        return true;
      });
    });
    tagForm.append(tagInp, tagAddBtn);

    form.append(inp, saveBtn);
    editor.append(quickBar, customTagRow, tagForm, form);
    return editor;
  }

  /* ==========================================================================
     7. 多格式导出（含一键“日期+标题+网址”TXT / JSON / Markdown / CSV）与全格式导入
     ========================================================================== */

  function sanitizeOneLine(str) {
    return String(str || '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  function buildDateTitleUrlLines(items) {
    return items
      .map((item) => {
        const dateStr = resolveItemDisplayDate(item);
        const titleStr = sanitizeOneLine(item.title || idFromPath(item.path) || 'Untitled').replace(/\|/g, '｜');
        const urlStr = item.url || new URL(item.path, baseOrigin()).href;
        return `${dateStr} | ${titleStr} | ${urlStr}`;
      })
      .join('\n');
  }

  function exportDateTitleUrlTxt(items) {
    syncFromStorageIfChanged();
    const list = items && items.length ? items : sortWishlistItems(Object.values(state.items));
    if (!list.length) {
      statusText = '心愿单为空，暂无可导出的项目。';
      renderPanelBody();
      return;
    }
    const content = `${buildDateTitleUrlLines(list)}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const date = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `risurealm-wishlist-links-${date}.txt`);
    statusText = `已按当前排序导出 ${list.length} 条“日期 + 标题 + 网址”清单 (.txt)。`;
    renderPanelBody();
  }

  function exportMarkdownList(items) {
    if (!items || !items.length) {
      statusText = '暂无可导出的项目。';
      renderPanelBody();
      return;
    }
    const lines = [
      `# RisuRealm 心愿单清单 (${new Date().toISOString().slice(0, 10)})`,
      '',
      ...items.map((item) => {
        const d = resolveItemDisplayDate(item);
        const t = sanitizeOneLine(item.title || 'Untitled').replace(/\[/g, '【').replace(/\]/g, '】');
        const u = item.url || new URL(item.path, baseOrigin()).href;
        const author = item.author ? ` — By ${sanitizeOneLine(item.author)}` : '';
        const dl = formatDownloadShort(item.download, item.downloadNum);
        const dlPart = dl ? ` (🔥 ${dl})` : '';
        const protonPart = item.protonUrls && item.protonUrls.length
          ? ` · [🌩️ Proton 盘](${item.protonUrls[0]})`
          : '';
        return `- \`${d}\` [${t}](${u})${author}${dlPart}${protonPart}`;
      }),
      '',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const date = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `risurealm-wishlist-${date}.md`);
    statusText = `已导出 ${items.length} 条 Markdown 链接清单 (.md)。`;
    renderPanelBody();
  }

  function csvCell(val) {
    const s = sanitizeOneLine(val);
    if (/[",]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function exportCsvTable(items) {
    if (!items || !items.length) {
      statusText = '暂无可导出的项目。';
      renderPanelBody();
      return;
    }
    const header = ['日期', '标题', '网址', '作者', '下载量', '下载数值', '分类', 'Proton外链', '私人备注', '工作流标签', '原站标签'];
    const rows = items.map((item) => [
      resolveItemDisplayDate(item),
      item.title || 'Untitled',
      item.url || new URL(item.path, baseOrigin()).href,
      item.author || '',
      formatDownloadShort(item.download, item.downloadNum),
      String(item.downloadNum || 0),
      wishlistGroupLabel(item),
      (item.protonUrls || []).join(' '),
      item.note || '',
      (item.userTags || []).join(' '),
      (item.tags || []).join(' '),
    ].map(csvCell).join(','));

    // 前置 UTF-8 BOM (\uFEFF)，保证 Windows Excel 直接双击打开中文/韩文零乱码
    const blob = new Blob([`\uFEFF${[header.join(','), ...rows].join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const date = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `risurealm-wishlist-${date}.csv`);
    statusText = `已导出 ${items.length} 条 Excel 兼容表格 (.csv)。`;
    renderPanelBody();
  }

  function exportWishlist(items, name) {
    syncFromStorageIfChanged();
    const exportItems = items && items.length ? items : sortWishlistItems(Object.values(state.items));
    if (!exportItems.length) {
      statusText = '心愿单为空，暂无可导出项目。';
      renderPanelBody();
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      followedAuthors,
      sortOrder: sortPref,
      source: 'RisuRealm Wishlist',
      version: 2,
      items: Object.fromEntries(exportItems.map((item) => [item.path, item])),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const date = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `${name || 'risurealm-wishlist'}-${date}.json`);
    statusText = `已导出 ${exportItems.length} 条 JSON 完整备份。`;
    renderPanelBody();
  }

  function triggerMultiFormatFileImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.json,.txt,.md,.csv,application/json,text/plain,text/markdown,text/csv';
    input.hidden = true;
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (!files.length) return;
      try {
        const texts = await Promise.all(files.map((f) => f.text()));
        await applyFlexibleImportTexts(texts, `${files.length} 个文件`);
      } catch (error) {
        console.error('[RisuRealm Wishlist] File import failed', error);
        statusText = '导入读取失败，请检查文件编码是否为 UTF-8。';
        renderPanelBody();
      }
    });
    document.body.append(input);
    input.click();
  }

  async function applyFlexibleImportTexts(textList, sourceLabel) {
    const combinedItems = {};
    const combinedAuthors = {};
    textList.forEach((rawText) => {
      try {
        const j = JSON.parse(rawText);
        if (j && j.followedAuthors) {
          Object.assign(combinedAuthors, normalizeFollowedAuthors(j.followedAuthors));
        }
      } catch (_) {
        // Not JSON
      }
      const parsed = parseFlexibleImportPayload(rawText);
      Object.entries(parsed.items).forEach(([path, item]) => {
        combinedItems[path] = combinedItems[path] ? mergeTwoWishlistItems(combinedItems[path], item) : item;
      });
    });
    if (Object.keys(combinedAuthors).length) {
      persistFollowedAuthors({ ...followedAuthors, ...combinedAuthors });
    }

    const incomingEntries = Object.entries(combinedItems);
    if (!incomingEntries.length) {
      statusText = '未识别到有效的 RisuRealm 心愿单 JSON 或角色卡/预设/模块链接。';
      renderPanelBody();
      return;
    }

    if (importMergeMode === 'replace' && Object.keys(state.items).length > 0) {
      if (!confirm(`当前为“覆盖替换”模式：将用导入的 ${incomingEntries.length} 条记录替换现有的 ${Object.keys(state.items).length} 条记录，确定继续吗？`)) {
        return;
      }
    }

    let addedCount = 0;
    let mergedCount = 0;
    let totalCount = 0;

    await mutateStore((items) => {
      if (importMergeMode === 'replace') {
        Object.keys(items).forEach((k) => delete items[k]);
      }
      incomingEntries.forEach(([path, item]) => {
        const prev = items[path];
        if (prev) {
          items[path] = mergeTwoWishlistItems(prev, item);
          mergedCount += 1;
        } else {
          items[path] = item;
          addedCount += 1;
        }
      });
      totalCount = Object.keys(items).length;
      return true;
    });

    statusText = `从${sourceLabel}导入完成：新增 ${addedCount} 条，合并更新 ${mergedCount} 条，当前共 ${totalCount} 条。`;
    renderPanelBody();
  }

  function mergeTwoWishlistItems(prev, item) {
    const mergedProton = Array.from(new Set([...(prev.protonUrls || []), ...(item.protonUrls || [])])).slice(0, 6);
    const bestDlNum = Math.max(prev.downloadNum || 0, item.downloadNum || 0);
    const bestDlStr = (item.downloadNum >= (prev.downloadNum || 0) ? item.download : prev.download) || prev.download || item.download || formatDownloadShort('', bestDlNum);
    const prevTitleIsId = !prev.title || prev.title === 'Untitled' || prev.title === idFromPath(prev.path);
    const nextTitle = (!prevTitleIsId && (!item.title || item.title === idFromPath(prev.path)))
      ? prev.title
      : (item.title || prev.title || 'Untitled');

    return {
      ...prev,
      ...item,
      addedAt: prev.addedAt || item.addedAt || new Date().toISOString(),
      author: item.author || prev.author || '',
      changelogDate: item.changelogDate || prev.changelogDate || '',
      descDigest: item.descDigest || prev.descDigest || '',
      download: bestDlStr,
      downloadedAt: item.downloadedAt || prev.downloadedAt || '',
      downloadName: item.downloadName || prev.downloadName || '',
      downloadNum: bestDlNum,
      downloadType: item.downloadType || prev.downloadType || '',
      downloadUrl: item.downloadUrl || prev.downloadUrl || '',
      hasProton: Boolean(prev.hasProton || item.hasProton || mergedProton.length > 0),
      hasUpdate: Boolean(prev.hasUpdate || item.hasUpdate),
      image: item.image || prev.image || '',
      note: item.note || prev.note || '',
      protonUrls: mergedProton,
      rawType: item.rawType || prev.rawType || '',
      remoteDate: Math.max(prev.remoteDate || 0, item.remoteDate || 0),
      seenRemoteDate: Math.max(prev.seenRemoteDate || 0, item.seenRemoteDate || 0, prev.remoteDate || 0, item.remoteDate || 0),
      tags: normalizeTags([...(prev.tags || []), ...(item.tags || [])]),
      title: nextTitle,
      type: (prev.type !== 'character' && item.type === 'character') ? prev.type : (item.type || prev.type || 'character'),
      updatedAt: new Date().toISOString(),
      userTags: normalizeTags([...(prev.userTags || []), ...(item.userTags || [])]),
    };
  }

  /**
   * 全格式智能解析器：
   * 1. 原生 JSON 备份（对象或数组）
   * 2. “日期 | 标题 | 网址” 或 TSV / CSV 导出清单
   * 3. Markdown 列表 `- `2026-12-08` [标题](https://realm.risuai.net/character/...)`
   * 4. 任意混杂文本中的 RisuRealm 卡片网址
   */
  function parseFlexibleImportPayload(text) {
    const trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed) return { version: 2, items: {} };

    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return parseJsonImportPayload(trimmed);
      } catch (_) {
        // Fall through to line parser
      }
    }

    const items = {};
    const lines = trimmed.split(/\r?\n/);

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line || /^#/.test(line)) return;

      const urlMatch = line.match(/(?:https?:\/\/realm\.risuai\.net)?(\/(?:character|preset|module)\/[A-Za-z0-9_-]+)/i);
      if (!urlMatch) return;

      const normalizedPath = canonicalPath(urlMatch[1]);
      if (!DETAIL_PATH_RE.test(normalizedPath)) return;

      const dateMatch = line.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
      const ymd = dateMatch ? dateMatch[1] : '';
      const parsedEpochMin = ymd ? Math.floor(Date.parse(`${ymd}T00:00:00Z`) / 60000) : 0;
      const addedIso = ymd ? `${ymd}T00:00:00.000Z` : new Date().toISOString();

      let title = '';
      // 优先识别 `日期 | 标题 | 网址` 格式
      if (line.includes('|')) {
        const segs = line.split('|').map((s) => s.trim()).filter(Boolean);
        const nonDateNonUrl = segs.find((s) => !/^(?:20\d{2}-\d{2}-\d{2}|https?:\/\/|\/(?:character|preset|module)\/)/i.test(s));
        if (nonDateNonUrl) title = nonDateNonUrl;
      }
      // 识别 Markdown `[标题](url)`
      if (!title) {
        const mdMatch = line.match(/\[([^\]]+)\]\((?:https?:\/\/realm\.risuai\.net)?\/(?:character|preset|module)\//i);
        if (mdMatch) title = mdMatch[1].trim();
      }
      // 识别 TSV / CSV 分列
      if (!title && (line.includes('\t') || line.includes(','))) {
        const sep = line.includes('\t') ? '\t' : ',';
        const cols = line.split(sep).map((s) => s.replace(/^"|"$/g, '').trim());
        const candidate = cols.find((s) => s && s !== '标题' && !/^(?:20\d{2}-\d{2}-\d{2}|https?:\/\/|\/(?:character|preset|module)\/)/i.test(s));
        if (candidate) title = candidate;
      }
      // 兜底去除日期与 URL 后的剩余文本
      if (!title) {
        title = line
          .replace(/https?:\/\/[^\s)]+/gi, '')
          .replace(/\/(?:character|preset|module)\/[A-Za-z0-9_-]+/gi, '')
          .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, '')
          .replace(/^[-*•|\s`]+|[-*•|\s`]+$/g, '')
          .trim();
      }

      const protonUrls = extractProtonUrls(line);
      const idFallback = idFromPath(normalizedPath) || 'Untitled';

      items[normalizedPath] = {
        addedAt: addedIso,
        author: '',
        changelogDate: '',
        descDigest: '',
        download: '',
        downloadedAt: '',
        downloadName: '',
        downloadNum: 0,
        downloadType: '',
        downloadUrl: '',
        hasProton: protonUrls.length > 0,
        hasUpdate: false,
        image: '',
        note: '',
        path: normalizedPath,
        protonUrls,
        rawType: '',
        remoteDate: parsedEpochMin > 20000000 ? parsedEpochMin : 0,
        seenRemoteDate: parsedEpochMin > 20000000 ? parsedEpochMin : 0,
        tags: [],
        title: title || idFallback,
        type: normalizeItemType('', '', normalizedPath),
        updatedAt: new Date().toISOString(),
        url: new URL(normalizedPath, baseOrigin()).href,
        userTags: [],
      };
    });

    return { version: 2, items };
  }

  function parseJsonImportPayload(text) {
    const parsed = JSON.parse(text);
    const rawItems = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? (parsed.items || parsed)
        : null;

    if (!rawItems || typeof rawItems !== 'object') {
      throw new Error('Invalid wishlist JSON');
    }

    const entries = Array.isArray(rawItems)
      ? rawItems.map((item) => [item && item.path, item])
      : Object.entries(rawItems);
    const items = {};

    entries.forEach(([path, item]) => {
      if (!item || typeof item !== 'object') return;
      const normalizedPath = canonicalPath(item.path || path || item.url || '');
      if (!DETAIL_PATH_RE.test(normalizedPath)) return;
      const protonUrls = Array.from(new Set([
        ...(Array.isArray(item.protonUrls) ? item.protonUrls : []),
        ...extractProtonUrls(item.descDigest || ''),
        ...extractProtonUrls(item.note || ''),
      ])).slice(0, 6);

      const rawDl = String(item.download || '').trim();
      const dlNum = Number(item.downloadNum || 0) || parseDownloadCount(rawDl);

      items[normalizedPath] = {
        addedAt: String(item.addedAt || new Date().toISOString()),
        author: String(item.author || ''),
        changelogDate: String(item.changelogDate || ''),
        descDigest: String(item.descDigest || ''),
        download: rawDl || formatDownloadShort('', dlNum),
        downloadedAt: String(item.downloadedAt || ''),
        downloadName: String(item.downloadName || ''),
        downloadNum: dlNum,
        downloadType: String(item.downloadType || ''),
        downloadUrl: String(item.downloadUrl || ''),
        hasProton: Boolean(item.hasProton || protonUrls.length > 0),
        hasUpdate: Boolean(item.hasUpdate),
        image: String(item.image || ''),
        note: String(item.note || ''),
        path: normalizedPath,
        protonUrls,
        rawType: String(item.rawType || item.downloadType || item.type || ''),
        remoteDate: Number(item.remoteDate || 0),
        seenRemoteDate: Number(item.seenRemoteDate || item.remoteDate || 0),
        tags: normalizeTags(item.tags || []),
        title: String(item.title || normalizedPath.split('/').pop() || 'Untitled'),
        type: normalizeItemType(item.type, item.downloadType, normalizedPath),
        updatedAt: new Date().toISOString(),
        url: new URL(normalizedPath, baseOrigin()).href,
        userTags: normalizeTags(item.userTags || []),
      };
    });

    return { version: 2, items };
  }

  /* ==========================================================================
     8. 防封号串行限速批量下载 + 大体积 CharX 流式分卷 ZIP 打包
     ========================================================================== */

  async function fetchBestCandidateBlob(item, signal, onRateLimitWait, onProgress) {
    let lastError = '没有可用下载格式';
    const cands = downloadCandidates(item);

    for (let cIdx = 0; cIdx < cands.length; cIdx += 1) {
      if (signal && signal.aborted) return { aborted: true, blob: null, error: '已手动停止', name: '', rateLimited: false };
      const candidate = cands[cIdx];

      if (cIdx > 0) {
        await sleepWithAbort(FORMAT_FALLBACK_DELAY_MS, signal);
        if (signal && signal.aborted) return { aborted: true, blob: null, error: '已手动停止', name: '', rateLimited: false };
      }

      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const response = await fetch(candidate.url, { signal });
          if (response.status === 429 || response.status === 503) {
            if (attempt < 2) {
              const headerSec = Number(response.headers.get('Retry-After'));
              const waitSec = Number.isFinite(headerSec) && headerSec > 0
                ? Math.min(45, headerSec)
                : (attempt === 0 ? 8 : 16);
              if (onRateLimitWait) onRateLimitWait(waitSec, response.status);
              await sleepWithAbort(waitSec * 1000, signal);
              if (signal && signal.aborted) return { aborted: true, blob: null, error: '已手动停止', name: '', rateLimited: false };
              continue;
            }
            return {
              aborted: false,
              blob: null,
              error: `服务器限流 (${response.status})`,
              name: '',
              rateLimited: true,
            };
          }

          if (!response.ok) {
            lastError = await downloadErrorMessage(response, candidate);
            break; // 换下一个候选格式
          }

          let blob;
          if (response.body && typeof response.body.getReader === 'function' && onProgress) {
            const total = Number(response.headers.get('content-length') || 0);
            const reader = response.body.getReader();
            const chunks = [];
            let loaded = 0;
            const startedAt = Date.now();
            let lastEmit = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                loaded += value.byteLength;
                const nowMs = Date.now();
                if (nowMs - lastEmit >= 120) {
                  lastEmit = nowMs;
                  const elapsedSec = Math.max(0.05, (nowMs - startedAt) / 1000);
                  const speedBps = loaded / elapsedSec;
                  const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : null;
                  onProgress({ format: candidate.format, loaded, name: candidate.name, pct, speedBps, total });
                }
              }
            }
            const elapsedSec = Math.max(0.05, (Date.now() - startedAt) / 1000);
            onProgress({ format: candidate.format, loaded, name: candidate.name, pct: 100, speedBps: loaded / elapsedSec, total: total || loaded });
            blob = new Blob(chunks, { type: response.headers.get('content-type') || 'application/octet-stream' });
          } else {
            blob = await response.blob();
          }
          return { aborted: false, blob, error: '', name: candidate.name, rateLimited: false };
        } catch (error) {
          if ((signal && signal.aborted) || (error && error.name === 'AbortError')) {
            return { aborted: true, blob: null, error: '已手动停止', name: '', rateLimited: false };
          }
          lastError = error && error.message ? error.message : '网络错误';
          break;
        }
      }
    }

    return { aborted: false, blob: null, error: lastError, name: '', rateLimited: false };
  }

  async function downloadSelectedAsZip(sortedAllItems) {
    if (isDownloading || checkingUpdates) return;
    const baseList = sortedAllItems || sortWishlistItems(Object.values(state.items));
    const items = baseList.filter((item) => selectedPaths.has(item.path));
    if (!items.length) {
      statusText = '请先勾选要打包下载的项目。';
      renderPanelBody();
      return;
    }

    const abortCtrl = new AbortController();
    activeTaskAbort = abortCtrl;
    isDownloading = true;

    let volumeEntries = [];
    let volumeBytes = 0;
    let volumeIndex = 1;
    let flushedVolumes = 0;
    const directSavedFiles = [];
    const usedNames = new Set();
    const succeededPaths = [];
    const failed = [];
    let stoppedByRateLimit = false;
    const dateStr = formatYyMmDd();

    const flushCurrentVolume = async (isFinalFlush) => {
      if (!volumeEntries.length) return;
      const isMultiPart = flushedVolumes > 0 || !isFinalFlush;
      const partSuffix = isMultiPart ? `-part${volumeIndex}` : '';
      const manifest = {
        directSavedLargeFiles: directSavedFiles,
        exportedAt: new Date().toISOString(),
        failed,
        items: items.filter((it) => succeededPaths.includes(it.path)),
        part: volumeIndex,
        protonLinksSummary: items
          .filter((it) => Array.isArray(it.protonUrls) && it.protonUrls.length > 0)
          .map((it) => ({ path: it.path, protonUrls: it.protonUrls, title: it.title })),
        volumeFilesCount: volumeEntries.length,
      };
      const manifestBlob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json;charset=utf-8' });
      const manifestCrc = await computeBlobCrc32Stream(manifestBlob);
      const entriesToPack = [...volumeEntries, { blob: manifestBlob, crc: manifestCrc, name: 'wishlist-manifest.json' }];

      const zipBlob = buildStoreZipFromBlobs(entriesToPack);
      triggerDownload(zipBlob, `risurealm-wishlist-pack${partSuffix}_${dateStr}.zip`);
      flushedVolumes += 1;
      volumeIndex += 1;
      // 立即清空当前卷 Blob 引用，交给浏览器垃圾回收释放大文件占用
      volumeEntries = [];
      volumeBytes = 0;
    };

    for (let i = 0; i < items.length; i += 1) {
      if (abortCtrl.signal.aborted) break;
      const item = items[i];

      // 防封号串行随机抖动限速：绝不并发轰炸接口
      if (i > 0) {
        const delayMs = BATCH_DELAY_MIN_MS + Math.floor(Math.random() * BATCH_DELAY_JITTER_MS);
        statusText = `🛡️ 防封号礼貌间隔等待 ${(delayMs / 1000).toFixed(1)}s... (已完成 ${i}/${items.length} · 当前卷 ${formatBytes(volumeBytes)})`;
        renderPanelBody();
        await sleepWithAbort(delayMs, abortCtrl.signal);
        if (abortCtrl.signal.aborted) break;
      }

      statusText = `正在串行拉取 (${i + 1}/${items.length} · 当前卷 ${formatBytes(volumeBytes)}): ${item.title || item.path}`;
      renderPanelBody();

      setDownloadProgress(`[${i + 1}/${items.length}] 准备拉取 ${item.title || item.path}`, '连接中...', null);
      const res = await fetchBestCandidateBlob(item, abortCtrl.signal, (waitSec, code) => {
        statusText = `⚠️ 触发服务器限流保护 (${code})，自动暂停 ${waitSec}s 后重试 (${i + 1}/${items.length})...`;
        setDownloadProgress(`[${i + 1}/${items.length}] 限流退避 (${code})`, `等待 ${waitSec}s`, null);
        renderPanelBody();
      }, (prog) => {
        const sizeStr = prog.total > 0 ? `${formatBytes(prog.loaded)} / ${formatBytes(prog.total)} (${prog.pct}%)` : formatBytes(prog.loaded);
        const speedStr = `${formatBytes(prog.speedBps)}/s`;
        setDownloadProgress(`[${i + 1}/${items.length}] ${prog.name} (${prog.format || 'card'})`, `${sizeStr} · ${speedStr}`, prog.pct);
      });

      if (res.aborted) break;
      if (res.rateLimited) {
        failed.push(`${item.title || item.path} - ${res.error}`);
        stoppedByRateLimit = true;
        break;
      }
      if (!res.blob) {
        failed.push(`${item.title || item.path} - ${res.error}`);
        continue;
      }

      let fname = res.name;
      if (usedNames.has(fname.toLowerCase())) {
        const dot = fname.lastIndexOf('.');
        const base = dot > 0 ? fname.slice(0, dot) : fname;
        const ext = dot > 0 ? fname.slice(dot) : '';
        fname = `${base}_${idFromPath(item.path).slice(0, 6)}${ext}`;
      }
      usedNames.add(fname.toLowerCase());

      const fileSize = res.blob.size || 0;

      // 超大单卡（>= 320 MB 的巨型 CharX）直接独立落盘保存，避免塞进 ZIP 占用分卷
      if (fileSize >= DIRECT_SAVE_SINGLE_FILE_BYTES) {
        triggerDownload(res.blob, fname);
        directSavedFiles.push({ bytes: fileSize, name: fname, path: item.path });
        succeededPaths.push(item.path);
        statusText = `📦 检测到超大文件 (${formatBytes(fileSize)})，已自动独立直存：${fname}`;
        renderPanelBody();
        continue;
      }

      // 若加入当前文件会导致单卷超过 450 MB，先将当前卷刷盘下载并释放内存！
      if (volumeEntries.length > 0 && (volumeBytes + fileSize) > MAX_ZIP_VOLUME_BYTES) {
        statusText = `📦 当前分卷已达 ${formatBytes(volumeBytes)}，正在自动导出分卷 #${volumeIndex} 并释放内存...`;
        renderPanelBody();
        await flushCurrentVolume(false);
        await sleepWithAbort(1000, abortCtrl.signal);
      }

      statusText = `正在流式校验 CRC32 (${formatBytes(fileSize)}): ${fname}`;
      renderPanelBody();
      try {
        const crc = await computeBlobCrc32Stream(res.blob, abortCtrl.signal);
        volumeEntries.push({ blob: res.blob, crc, name: fname });
        volumeBytes += fileSize;
        succeededPaths.push(item.path);
      } catch (err) {
        if (abortCtrl.signal.aborted || (err && err.name === 'AbortError')) break;
        failed.push(`${item.title || item.path} - 流式校验失败`);
      }
    }

    const wasAborted = abortCtrl.signal.aborted;

    // 即使中途手动停止或遇到限流，只要已拉取到文件就自动打包保存，绝不白费流量
    if (volumeEntries.length > 0) {
      await flushCurrentVolume(true);
    }

    isDownloading = false;
    activeTaskAbort = null;
    clearDownloadProgress();

    if (succeededPaths.length) {
      markItemsDownloaded(succeededPaths);
    }

    if (!succeededPaths.length) {
      statusText = wasAborted
        ? '已取消打包下载。'
        : `打包失败：所选项目未能下载${failed.length ? ` (${failed[0]})` : ''}。`;
      renderPanelBody();
      return;
    }

    const volDesc = flushedVolumes > 1 ? `（共自动拆分为 ${flushedVolumes} 个内存安全分卷）` : '';
    const directDesc = directSavedFiles.length ? `，另有 ${directSavedFiles.length} 个超大文件已独立直存` : '';
    if (wasAborted) {
      statusText = `⏹ 已手动停止：已为您打包保存前 ${succeededPaths.length} 个已完成项目${volDesc}${directDesc}。`;
    } else if (stoppedByRateLimit) {
      statusText = `⚠️ 触发限流保护已安全停机：已保存前 ${succeededPaths.length} 个项目${volDesc}${directDesc}，建议稍后再试剩余项。`;
    } else if (failed.length) {
      statusText = `ZIP 完成：成功保存 ${succeededPaths.length} 个${volDesc}${directDesc}，失败 ${failed.length} 个。`;
    } else {
      statusText = `ZIP 打包完成：全部 ${succeededPaths.length} 个项目已保存${volDesc}${directDesc}。`;
    }
    renderPanelBody();
  }


  async function downloadSingleItem(item) {
    if (!item || isDownloading || checkingUpdates || checkingAuthors) return;
    const abortCtrl = new AbortController();
    activeTaskAbort = abortCtrl;
    isDownloading = true;
    statusText = `正在下载：${item.title || item.path}`;
    setDownloadProgress(`准备下载 ${item.title || item.path}`, '连接中...', null);
    renderPanelBody();

    const res = await fetchBestCandidateBlob(item, abortCtrl.signal, (waitSec, code) => {
      statusText = `⚠️ 触发服务器限流 (${code})，暂停 ${waitSec}s 后重试...`;
      setDownloadProgress(`限流退避 (${code})`, `等待 ${waitSec}s`, null);
      renderPanelBody();
    }, (prog) => {
      const sizeStr = prog.total > 0 ? `${formatBytes(prog.loaded)} / ${formatBytes(prog.total)} (${prog.pct}%)` : formatBytes(prog.loaded);
      const speedStr = `${formatBytes(prog.speedBps)}/s`;
      setDownloadProgress(`${prog.name} (${prog.format || 'card'})`, `${sizeStr} · ${speedStr}`, prog.pct);
    });

    const wasAborted = abortCtrl.signal.aborted;
    isDownloading = false;
    activeTaskAbort = null;
    clearDownloadProgress();

    if (res.blob && !wasAborted) {
      triggerDownload(res.blob, res.name);
      markItemsDownloaded([item.path]);
      statusText = `已下载：${res.name}`;
    } else if (wasAborted) {
      statusText = '已取消下载。';
    } else {
      statusText = `下载失败：${item.title || item.path} (${res.error || '未知错误'})`;
    }
    renderPanelBody();
  }

  async function downloadSelectedItems(sortedAllItems) {
    if (isDownloading || checkingUpdates) return;
    const baseList = sortedAllItems || sortWishlistItems(Object.values(state.items));
    const items = baseList.filter((item) => selectedPaths.has(item.path));
    if (!items.length) {
      statusText = '请先勾选要下载的项目。';
      renderPanelBody();
      return;
    }
    if (items.length > 6 && !confirm(`将以 1.5~2.5s 防封号安全间隔逐个下载 ${items.length} 个文件（也可点“📦 打包ZIP”合成为压缩包）。继续吗？`)) {
      return;
    }

    const abortCtrl = new AbortController();
    activeTaskAbort = abortCtrl;
    isDownloading = true;

    const failed = [];
    const succeededPaths = [];

    for (let i = 0; i < items.length; i += 1) {
      if (abortCtrl.signal.aborted) break;
      const item = items[i];

      if (i > 0) {
        const delayMs = BATCH_DELAY_MIN_MS + Math.floor(Math.random() * BATCH_DELAY_JITTER_MS);
        statusText = `🛡️ 防封号礼貌间隔等待 ${(delayMs / 1000).toFixed(1)}s... (${i}/${items.length})`;
        renderPanelBody();
        await sleepWithAbort(delayMs, abortCtrl.signal);
        if (abortCtrl.signal.aborted) break;
      }

      statusText = `正在串行下载 (${i + 1}/${items.length}): ${item.title || item.path}`;
      renderPanelBody();

      setDownloadProgress(`[${i + 1}/${items.length}] 准备下载 ${item.title || item.path}`, '连接中...', null);
      const res = await fetchBestCandidateBlob(item, abortCtrl.signal, (waitSec, code) => {
        statusText = `⚠️ 触发服务器限流 (${code})，暂停 ${waitSec}s 后重试...`;
        setDownloadProgress(`[${i + 1}/${items.length}] 限流退避 (${code})`, `等待 ${waitSec}s`, null);
        renderPanelBody();
      }, (prog) => {
        const sizeStr = prog.total > 0 ? `${formatBytes(prog.loaded)} / ${formatBytes(prog.total)} (${prog.pct}%)` : formatBytes(prog.loaded);
        const speedStr = `${formatBytes(prog.speedBps)}/s`;
        setDownloadProgress(`[${i + 1}/${items.length}] ${prog.name} (${prog.format || 'card'})`, `${sizeStr} · ${speedStr}`, prog.pct);
      });

      if (res.aborted) break;
      if (res.rateLimited) {
        failed.push(`${item.title || item.path} - ${res.error}`);
        break;
      }
      if (!res.blob) {
        failed.push(`${item.title || item.path} - ${res.error}`);
      } else {
        triggerDownload(res.blob, res.name);
        succeededPaths.push(item.path);
      }
    }

    const wasAborted = abortCtrl.signal.aborted;
    isDownloading = false;
    activeTaskAbort = null;
    clearDownloadProgress();

    if (succeededPaths.length) markItemsDownloaded(succeededPaths);

    statusText = wasAborted
      ? `⏹ 已停止下载：已保存前 ${succeededPaths.length} 个文件。`
      : failed.length
        ? `下载结束：成功 ${succeededPaths.length} 个，失败 ${failed.length} 个。`
        : `全部 ${items.length} 个项目已按安全间隔下载完成。`;
    renderPanelBody();
  }

  async function downloadErrorMessage(response, candidate) {
    let message = '';
    try {
      const body = await response.clone().json();
      message = body.message || body.error || '';
    } catch (_) {
      try {
        message = (await response.text()).slice(0, 120).trim();
      } catch (_) {
        message = '';
      }
    }
    return `${candidate.format || 'download'} ${response.status}${message ? ` ${message}` : ''}`;
  }

  /**
   * 精准按卡片真实格式排定首选下载接口：
   * 若已知 rawType === 'normal'，直接首选 png-v3（彻底消除原先盲试 charx-v3 产生的 400/404 无效请求！）
   */
  function downloadCandidates(item) {
    const id = idFromPath(item.path);
    if (!id) return [];

    const title = safeFileName(item.title || id);
    const rawType = String(item.rawType || item.downloadType || '').toLowerCase();
    const type = String(item.downloadType || item.type || typeFromPath(item.path)).toLowerCase();
    const candidates = [];
    const addFormat = (format, ext) => {
      candidates.push({ format, name: appendDateStampToFileName(`${title}.${ext}`), url: `/api/v1/download/${format}/${id}` });
    };

    if (item.downloadUrl) {
      candidates.push({
        format: downloadFormatFromUrl(item.downloadUrl),
        name: appendDateStampToFileName(item.downloadName || downloadNameFromUrl(title, item.downloadUrl)),
        url: item.downloadUrl,
      });
    }

    if (type === 'preset' || rawType === 'preset') {
      addFormat('preset-risu-v1', 'risupreset');
      addFormat('preset-st-chat', 'json');
    } else if (type === 'module' || type === 'lorebook' || rawType === 'module') {
      addFormat('module-v1', 'json');
      addFormat('lorebook-v3', 'json');
      addFormat('lorebook-v2', 'json');
    } else if (rawType === 'normal') {
      // 明确为普通 PNG/JSON 角色卡时，直接请求 png-v3，避免无谓触发 charx-v3 404
      addFormat('png-v3', 'png');
      addFormat('charx-v3', 'charx');
      addFormat('json-v3', 'json');
      addFormat('json-v2', 'json');
    } else {
      // charx 或未知细分格式的角色卡
      addFormat('charx-v3', 'charx');
      addFormat('png-v3', 'png');
      addFormat('json-v3', 'json');
      addFormat('json-v2', 'json');
    }

    const seen = new Set();
    return candidates.filter((candidate) => {
      const url = new URL(candidate.url, baseOrigin()).href;
      const downloadUrl = withApiDownloadOptions(url);
      if (seen.has(downloadUrl)) return false;
      seen.add(downloadUrl);
      candidate.url = downloadUrl;
      return true;
    });
  }

  function withApiDownloadOptions(url) {
    const normalized = new URL(url, baseOrigin());
    if (normalized.pathname.includes('/api/v1/download/')) {
      normalized.searchParams.set('cors', 'true');
      if (nonCommercialDownload) normalized.searchParams.set('non_commercial', 'true');
    }
    return normalized.href;
  }

  function downloadFormatFromUrl(url) {
    const match = String(url || '').match(/\/api\/v1\/download\/([^/]+)\//);
    return match ? match[1] : '';
  }

  function downloadNameFromUrl(title, url) {
    const format = downloadFormatFromUrl(url);
    if (format === 'charx-v3') return appendDateStampToFileName(`${title}.charx`);
    if (format.startsWith('png-')) return appendDateStampToFileName(`${title}.png`);
    if (format === 'preset-risu-v1') return appendDateStampToFileName(`${title}.risupreset`);
    if (format) return appendDateStampToFileName(`${title}.json`);
    return appendDateStampToFileName(`${title}.download`);
  }

  function triggerDownload(blob, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    // 给大体积分卷/CharX 留足 30 秒浏览器落盘读取窗口再释放 ObjectURL
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  function safeFileName(name) {
    return String(name || 'risurealm-card').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
  }

  function refreshAll(options = {}) {
    if (!options.skipCardScan) {
      document.querySelectorAll('a.rrw-card').forEach(updateCard);
    }
    renderDetailButton();
    renderPageFollowButtons();
    applyFilter();
    updateToolbar();
    if (dialog && dialog.open) renderPanelBody();
  }

  function applyFilter() {
    document.documentElement.classList.toggle('rrw-filtering', filterEnabled && !currentDetailPath());
  }

  function scheduleScan() {
    if (!hydrationReady || observerScheduled) return;
    observerScheduled = true;
    requestAnimationFrame(() => {
      observerScheduled = false;
      renderDetailButton();
      scanCards();
    });
  }

  function observePage() {
    const observer = new MutationObserver((mutations) => {
      const hasExternalChange = mutations.some((m) => {
        const target = m.target;
        if (!(target instanceof Element)) return true;
        if (toolbar && toolbar.contains(target)) return false;
        if (dialog && dialog.contains(target)) return false;
        if (detailButton && detailButton.contains(target)) return false;
        return true;
      });
      if (hasExternalChange) scheduleScan();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function patchHistory() {
    ['pushState', 'replaceState'].forEach((method) => {
      const original = history[method];
      history[method] = function patchedHistoryMethod() {
        const result = original.apply(this, arguments);
        scheduleScan();
        return result;
      };
    });
  }
})();
