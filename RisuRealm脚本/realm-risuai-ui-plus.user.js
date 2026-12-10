// ==UserScript==
// @name         RisuRealm UI Plus
// @namespace    https://realm.risuai.net/
// @version      2.5.2
// @license      MIT
// @description  全方位现代化增强 RisuRealm（桌面+手机双端适配）：SvelteKit 水合零冲突、高对比度深浅色主题、极速图片预载、上传日期与简介更新日志双显、Proton Drive 等外置网盘醒目标注、列表展开全文、直达排序栏、一键解锁 NSFW、多Tag组合搜索、创作者主页排序与本地屏蔽器。
// @description:en Modernize RisuRealm (Desktop & Mobile): hydration-safe SPA enhancements, high-contrast light/dark theme, fast image preconnect, upload & changelog dates, Proton Drive link badges, inline full description toggle, 1-tap sort & NSFW unlock, multi-tag search builder, creator sorter & local blocker.
// @description:zh-CN 全方位现代化增强 RisuRealm（桌面+手机双端适配）：SvelteKit 水合零冲突、高对比度深浅色主题、极速图片预载、上传日期与简介更新日志双显、Proton Drive 等外置网盘醒目标注、列表展开全文、直达排序栏、一键解锁 NSFW、多Tag组合搜索、创作者主页排序与本地屏蔽器。
// @description:ko RisuRealm 현대화 (PC/모바일 완벽 대응): SvelteKit 호환, 고대비 라이트/다크 모드, 빠른 이미지 로딩, 업로드/업데이트 날짜 표시, Proton Drive 링크 배지, 설명 펼치기, 원클릭 정렬 및 NSFW 토글, 다중 태그 검색, 제작자 페이지 정렬 및 로컬 차단.
// @description:ja RisuRealm フルモダン化（PC・スマホ対応）：SvelteKit ハイドレーション安全対応、高コントラスト明暗テーマ、高速画像読み込み、投稿日・更新日表示、Proton Drive リンク強調バッジ、説明文展開、ワンタップ並び替え・NSFW切替、複数タグ検索、作者ページ並び替え、ミュート機能。
// @match        https://realm.risuai.net/*
// @icon         https://realm.risuai.net/favicon.ico
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        unsafeWindow
// ==/UserScript==

(function () {
  'use strict';

  const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  if (window.__RisuRealmUiPlusV22 || pageWin.__RisuRealmUiPlusV22) return;
  window.__RisuRealmUiPlus = true;
  window.__RisuRealmUiPlusV2 = true;
  window.__RisuRealmUiPlusV22 = true;
  try {
    pageWin.__RisuRealmUiPlus = true;
    pageWin.__RisuRealmUiPlusV2 = true;
    pageWin.__RisuRealmUiPlusV22 = true;
  } catch (_) {
    // Ignore cross-sandbox write restriction if any
  }

  const THEME_STORAGE_KEY = 'rrui:color-scheme:v2';
  let activeThemeMode = null;
  const BLOCKLIST_KEY = 'rrui:blocklist:v1';
  const NON_COMMERCIAL_KEY = 'rrw:noncommercial:v1';
  const WISHLIST_STORE_KEY = 'rrw:wishlist:v1';
  const DL_MARKS_KEY = 'rrw:dl_marks:v1';
  const ASSET_MENTION_RE = /\bassets?\b|\bassert\b|에셋(?:이)?/i;
  const BROADCAST_NAME = 'rrui:sync:v22';
  const TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `rrui-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // 共享给 Wishlist 脚本的元数据缓存（零额外 API 请求透出完整简介、Proton 链接与时间戳）
  const cardMetaMap = new Map();
  window.__RisuRealmMetaCache = cardMetaMap;
  try {
    pageWin.__RisuRealmMetaCache = cardMetaMap;
  } catch (_) {
    // Ignore
  }

  // 在 document-start 阶段仅操作 <html> 属性、<head> 样式/预连接与 fetch 钩子，绝不触碰 <body> 内 SSR 水合树
  applyThemeState();
  injectNoCorsPreconnect('https://sv.risuai.xyz');
  hookSvelteDataFetch();
  fixHardcodedV2PngDownloadFilename();

  let blocklist = readBlocklist();
  let blockShowFolded = false;
  let blockChannel = null;
  let creatorSortMode = 'default';
  let creatorFilterText = '';
  let hydrationCompleted = false;

  const css = `
    /* ==========================================================================
       1. 高对比度确定性双主题系统 (html[data-rrui-scheme="light" | "dark"])
       彻底解决 document-start 阶段 <head> 未生成导致的浅色/深色错位与黑字难辨问题
       ========================================================================== */
    :root,
    html[data-rrui-scheme="light"] {
      color-scheme: light;
      --rrui-canvas: #f8fafc;
      --rrui-surface: #ffffff;
      --rrui-surface-elevated: #f1f5f9;
      --rrui-surface-muted: #e2e8f0;
      --rrui-text: #0f172a;
      --rrui-text-secondary: #334155;
      --rrui-text-muted: #475569;
      --rrui-border: #cbd5e1;
      --rrui-pill-bg: #e2e8f0;
      --rrui-pill-text: #0f172a;
      --rrui-accent: #e11d48;
      --rrui-accent-border: #fb7185;
      --rrui-primary: #2563eb;
      --rrui-primary-soft: rgba(37, 99, 235, 0.12);
      --rrui-focus: #2563eb;
      --rrui-header-bg: #1d4ed8;
      --rrui-footer-bg: #1d4ed8;

      --rrui-nsfw-fg: #be123c;
      --rrui-badge-hot-fg: #9a3412;
      --rrui-badge-date-fg: #1e293b;
      --rrui-badge-updated-fg: #92400e;
      --rrui-badge-proton-fg: #4c1d95;
      --rrui-badge-charx-fg: #6b21a8;
      --rrui-badge-lore-fg: #065f46;
      --rrui-badge-asset-fg: #1e40af;
      --rrui-ext-fg: #0369a1;
      --rrui-ext-proton-fg: #4c1d95;

      accent-color: var(--rrui-accent);
      scroll-padding-bottom: calc(5.25rem + env(safe-area-inset-bottom, 0px));
    }

    html[data-rrui-scheme="dark"] {
      color-scheme: dark;
      --rrui-canvas: #0b0f19;
      --rrui-surface: #111827;
      --rrui-surface-elevated: #172033;
      --rrui-surface-muted: #1f2937;
      --rrui-text: #f8fafc;
      --rrui-text-secondary: #cbd5e1;
      --rrui-text-muted: #94a3b8;
      --rrui-border: #374151;
      --rrui-pill-bg: #1f2937;
      --rrui-pill-text: #f1f5f9;
      --rrui-accent: #e11d48;
      --rrui-accent-border: #fb7185;
      --rrui-primary: #3b82f6;
      --rrui-primary-soft: rgba(59, 130, 246, 0.22);
      --rrui-focus: #60a5fa;
      --rrui-header-bg: #1e3a8a;
      --rrui-footer-bg: #1e40af;

      --rrui-nsfw-fg: #fda4af;
      --rrui-badge-hot-fg: #fdba74;
      --rrui-badge-date-fg: #e2e8f0;
      --rrui-badge-updated-fg: #fcd34d;
      --rrui-badge-proton-fg: #ddd6fe;
      --rrui-badge-charx-fg: #e9d5ff;
      --rrui-badge-lore-fg: #6ee7b7;
      --rrui-badge-asset-fg: #93c5fd;
      --rrui-ext-fg: #7dd3fc;
      --rrui-ext-proton-fg: #ede9fe;
    }

    html[data-rrui-scheme] body {
      background-color: var(--rrui-canvas);
      color: var(--rrui-text);
      overflow-wrap: break-word;
    }

    html[data-rrui-scheme] .bg-blue-700 {
      background-color: var(--rrui-header-bg) !important;
    }

    html[data-rrui-scheme] footer.bg-blue-500 {
      background-color: var(--rrui-footer-bg) !important;
    }

    /* 明确高于 Tailwind 单类 (0,1,0) 的选择器权重，且严格排除深色独立模态框与心愿单浮层 */
    html[data-rrui-scheme] body :is(.border, .border-b, .border-l, .border-gray-300, .border-gray-500):not(dialog *, .rrw-toolbar *) {
      border-color: var(--rrui-border);
    }

    html[data-rrui-scheme] body :is(a[href^="/character/"].border.flex, div.container div.border.rounded-t-md, div.container div.border.rounded-b-md, div.container div.border.rounded-md, div.container code.border.whitespace-pre):not(dialog *) {
      background-color: var(--rrui-surface);
      color: var(--rrui-text);
    }

    html[data-rrui-scheme] body :is(input[type="text"], input[type="search"], input:not([type]), textarea, select):not(.rrw-search-input, .rrw-note-input, .rrui-page-input, .rrui-dark-input, dialog *) {
      background-color: var(--rrui-surface);
      border-color: var(--rrui-border);
      color: var(--rrui-text);
      font-size: 16px; /* 防止 iOS Safari 点击输入框自动放大页面 */
    }

    @media (min-width: 768px) {
      html[data-rrui-scheme] body :is(input[type="text"], input[type="search"], input:not([type])):not(.rrw-search-input, .rrw-note-input, .rrui-page-input, .rrui-dark-input, dialog *) {
        font-size: 14px;
      }
    }

    html[data-rrui-scheme] body .bg-white:not(.bg-blue-700 button, dialog *) {
      background-color: var(--rrui-surface);
      color: var(--rrui-text);
    }

    html[data-rrui-scheme="dark"] body .bg-blue-700 button.bg-white {
      background-color: #172554;
      border-color: rgba(147, 197, 253, 0.35);
      color: #93c5fd;
    }

    html[data-rrui-scheme] body :is(.bg-gray-100, .bg-gray-200):not(dialog *) {
      background-color: var(--rrui-pill-bg);
      color: var(--rrui-pill-text);
    }

    html[data-rrui-scheme] body :is(.text-gray-800, .text-gray-900, .text-gray-950, .text-black, .text-slate-800, .text-slate-900, .text-zinc-800, .text-zinc-900, .text-neutral-800, .text-neutral-900, .text-stone-800, .text-stone-900):not(dialog *) {
      color: var(--rrui-text);
    }

    html[data-rrui-scheme] body :is(.text-gray-500, .text-gray-600, .text-gray-700, .text-slate-500, .text-slate-600, .text-slate-700):not(dialog *) {
      color: var(--rrui-text-secondary);
    }

    html[data-rrui-scheme] body .hover\\:bg-gray-100:not(dialog *):hover {
      background-color: var(--rrui-surface-muted);
      color: var(--rrui-text);
    }

    html[data-rrui-scheme] body :is(.hover\\:text-gray-900, .hover\\:text-black):not(dialog *):hover {
      color: var(--rrui-text);
    }

    /* 保证蓝/红/绿/灰实心状态胶囊始终维持纯白高对比文字 */
    html[data-rrui-scheme] body :is(.bg-blue-500, .bg-blue-700, .bg-red-500, .bg-red-700, .bg-green-700, .bg-gray-500, .bg-indigo-500).text-white {
      color: #ffffff;
    }

    html[data-rrui-scheme="light"] body .prose {
      --tw-prose-body: #1e293b;
      --tw-prose-headings: #0f172a;
      --tw-prose-lead: #334155;
      --tw-prose-links: #1d4ed8;
      --tw-prose-bold: #0f172a;
      --tw-prose-counters: #475569;
      --tw-prose-bullets: #64748b;
      --tw-prose-hr: #cbd5e1;
      --tw-prose-quotes: #0f172a;
      --tw-prose-quote-borders: #cbd5e1;
      --tw-prose-captions: #475569;
      --tw-prose-code: #0f172a;
      --tw-prose-th-borders: #cbd5e1;
      --tw-prose-td-borders: #e2e8f0;
      color: #1e293b;
    }

    html[data-rrui-scheme="dark"] body .prose {
      --tw-prose-body: #e2e8f0;
      --tw-prose-headings: #f8fafc;
      --tw-prose-lead: #cbd5e1;
      --tw-prose-links: #93c5fd;
      --tw-prose-bold: #f8fafc;
      --tw-prose-counters: #94a3b8;
      --tw-prose-bullets: #64748b;
      --tw-prose-hr: #334155;
      --tw-prose-quotes: #f1f5f9;
      --tw-prose-quote-borders: #475569;
      --tw-prose-captions: #94a3b8;
      --tw-prose-kbd: #f8fafc;
      --tw-prose-code: #f1f5f9;
      --tw-prose-pre-code: #e2e8f0;
      --tw-prose-pre-bg: #0f172a;
      --tw-prose-th-borders: #475569;
      --tw-prose-td-borders: #334155;
      color: #e2e8f0;
    }

    /* RisuRealm 详情页使用 <p class="... prose">{@html ...}</p>，SSR 时内部块级标签会被 HTML5 解析器弹出为 .prose 的兄弟节点 */
    html[data-rrui-scheme="dark"] body div.container div.border.rounded-t-md .my-4.flex.flex-col :where(p, li, blockquote, th, td, dt, dd, figcaption, summary):not(.rrui-badge-row, .rrui-badge-row *, .rrui-ext-links-row, .rrui-ext-links-row *, .rrui-mute-author-btn, .text-gray-500) {
      color: #e2e8f0;
    }

    html[data-rrui-scheme="dark"] body div.container div.border.rounded-t-md .my-4.flex.flex-col :where(h2, h3, h4, h5, h6, strong, b, th):not(.rrui-badge-row *, .rrui-ext-links-row *) {
      color: #f8fafc;
    }

    html[data-rrui-scheme="dark"] body div.container div.border.rounded-t-md .my-4.flex.flex-col a:not([href^="/creator/"], .rrui-ext-link, .rrui-badge-row *) {
      color: #93c5fd;
    }

    html[data-rrui-scheme="dark"] body div.container div.border.rounded-t-md .my-4.flex.flex-col :where(pre, code) {
      background-color: #0f172a;
      color: #e2e8f0;
    }

    html[data-rrui-scheme="light"] body div.container div.border.rounded-t-md .my-4.flex.flex-col :where(p, li, blockquote, th, td, dt, dd, figcaption, summary):not(.rrui-badge-row, .rrui-badge-row *, .rrui-ext-links-row, .rrui-ext-links-row *, .rrui-mute-author-btn, .text-gray-500) {
      color: #1e293b;
    }

    html[data-rrui-scheme="light"] body div.container div.border.rounded-t-md .my-4.flex.flex-col :where(h2, h3, h4, h5, h6, strong, b, th):not(.rrui-badge-row *, .rrui-ext-links-row *) {
      color: #0f172a;
    }

    html[data-rrui-scheme="light"] body div.container div.border.rounded-t-md .my-4.flex.flex-col a:not([href^="/creator/"], .rrui-ext-link, .rrui-badge-row *) {
      color: #1d4ed8;
    }

    /* ==========================================================================
       2. 排版防溢出、移动端响应式重构与无障碍焦点
       ========================================================================== */
    img,
    video,
    canvas,
    svg {
      max-inline-size: 100%;
    }

    body :where(p, li) {
      overflow-wrap: break-word;
      text-wrap: pretty;
    }

    body :where(h1, h2, h3) {
      color: var(--rrui-text);
      overflow-wrap: break-word;
      text-wrap: balance;
    }

    .bg-blue-700 h1 {
      color: #ffffff !important;
    }

    body :where(h1.break-all, h2.break-all, span.break-all) {
      overflow-wrap: anywhere;
      word-break: normal !important;
    }

    body :where(a, code, pre) {
      overflow-wrap: anywhere;
    }

    body :where(pre, code) {
      white-space: pre-wrap;
    }

    body :where(.flex > *, .grid > *) {
      min-inline-size: 0;
    }

    @media (max-width: 640px) {
      div.container > div.border.rounded-t-md.flex {
        align-items: center;
        flex-direction: column;
      }

      div.container > div.border.rounded-t-md.flex > div.ml-4 {
        margin-left: 0 !important;
        width: 100%;
      }

      .bg-blue-700 > .container {
        flex-wrap: wrap;
        gap: 6px;
        padding-inline: 10px;
      }

      .bg-blue-700 h1 {
        font-size: 1.25rem !important;
        margin-left: 0 !important;
      }

      .bg-blue-700 nav {
        margin-right: 0 !important;
      }

      .bg-blue-700 nav ul {
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }

      .bg-blue-700 nav ul > li + li {
        margin-left: 0 !important;
      }
    }

    :where(a, button, input, select, textarea, [tabindex]):focus-visible {
      outline: 2px solid var(--rrui-focus) !important;
      outline-offset: 2px !important;
    }

    .rrui-skip-link {
      background: #111827;
      border: 2px solid #60a5fa;
      border-radius: 8px;
      color: #fff;
      font: 600 13px/1.2 system-ui, sans-serif;
      left: 12px;
      padding: 8px 14px;
      position: fixed;
      text-decoration: none;
      top: 12px;
      z-index: 2147483647;
    }

    .rrui-skip-link:not(:focus-visible, :active) {
      border: 0 !important;
      clip-path: inset(50%) !important;
      height: 1px !important;
      margin: -1px !important;
      overflow: hidden !important;
      padding: 0 !important;
      position: absolute !important;
      white-space: nowrap !important;
      width: 1px !important;
    }

    /* ==========================================================================
       3. 顶栏按钮 (主题 + 屏蔽器) 与搜索增强条
       ========================================================================== */
    .rrui-nav-btn {
      align-items: center;
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 999px;
      color: #fff;
      cursor: pointer;
      display: inline-flex;
      font: 600 12px/1 system-ui, -apple-system, sans-serif;
      gap: 4px;
      min-block-size: 30px;
      padding: 4px 10px;
      white-space: nowrap;
    }

    .rrui-nav-btn:hover {
      background: rgba(255, 255, 255, 0.26);
    }

    @media (pointer: coarse) {
      .rrui-nav-btn {
        min-block-size: 36px;
        padding: 6px 11px;
      }
    }

    .rrui-search-clear {
      align-items: center;
      background: transparent;
      border: 0;
      border-radius: 999px;
      color: var(--rrui-text-secondary);
      cursor: pointer;
      display: inline-flex;
      font: 700 16px/1 system-ui, sans-serif;
      height: 28px;
      justify-content: center;
      padding: 0;
      position: absolute;
      right: 64px;
      top: 50%;
      transform: translateY(-50%);
      width: 28px;
      z-index: 5;
    }

    .rrui-search-clear:hover {
      background: var(--rrui-surface-muted);
      color: var(--rrui-text);
    }

    .rrui-search-clear[hidden] {
      display: none !important;
    }

    .rrui-query-bar {
      align-items: center;
      background: var(--rrui-surface-elevated);
      border: 1px solid var(--rrui-border);
      border-radius: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 8px 8px 2px;
      padding: 7px 10px;
    }

    .rrui-query-bar[hidden] {
      display: none !important;
    }

    .rrui-query-label {
      color: var(--rrui-text-secondary);
      font: 600 12px/1.2 system-ui, sans-serif;
      margin-right: 2px;
    }

    .rrui-query-chip {
      align-items: center;
      background: var(--rrui-primary-soft);
      border: 1px solid rgba(59, 130, 246, 0.38);
      border-radius: 999px;
      color: var(--rrui-text);
      display: inline-flex;
      font: 600 12px/1.2 system-ui, sans-serif;
      gap: 4px;
      padding: 3px 8px;
    }

    .rrui-query-chip.is-negated {
      background: rgba(244, 63, 94, 0.14);
      border-color: rgba(244, 63, 94, 0.42);
    }

    .rrui-query-chip button {
      align-items: center;
      background: transparent;
      border: 0;
      border-radius: 999px;
      color: inherit;
      cursor: pointer;
      display: inline-flex;
      font: 700 12px/1 system-ui, sans-serif;
      height: 20px;
      justify-content: center;
      opacity: 0.85;
      padding: 0 3px;
    }

    .rrui-query-chip button:hover {
      background: rgba(127, 127, 127, 0.22);
      opacity: 1;
    }

    .rrui-query-quick {
      align-items: center;
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-inline-start: auto;
    }

    .rrui-query-quick button {
      background: var(--rrui-pill-bg);
      border: 1px solid var(--rrui-border);
      border-radius: 999px;
      color: var(--rrui-pill-text);
      cursor: pointer;
      font: 600 11px/1.2 system-ui, sans-serif;
      min-block-size: 26px;
      padding: 3px 9px;
    }

    .rrui-query-quick button:hover {
      background: var(--rrui-surface);
    }

    /* ==========================================================================
       4. 一键直达排序按钮组 + 一键免跳转 NSFW 切换开关 + 创作者主页排序栏
       ========================================================================== */
    .rrui-native-sort-hidden {
      display: none !important;
    }

    .rrui-sort-group {
      align-items: center;
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-left: 8px;
    }

    .rrui-sort-btn {
      background: var(--rrui-surface);
      border: 1px solid var(--rrui-border);
      border-radius: 8px;
      color: var(--rrui-text);
      cursor: pointer;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      min-block-size: 32px;
      padding: 6px 10px;
      transition: background-color 120ms ease, border-color 120ms ease;
    }

    @media (pointer: coarse) {
      .rrui-sort-btn {
        min-block-size: 36px;
        padding: 7px 11px;
      }
    }

    .rrui-sort-btn:hover {
      background: var(--rrui-surface-muted);
    }

    .rrui-sort-btn[aria-pressed="true"] {
      background: var(--rrui-primary);
      border-color: var(--rrui-primary);
      color: #fff;
    }

    .rrui-nsfw-btn {
      background: var(--rrui-surface);
      border: 1px solid var(--rrui-border);
      border-radius: 8px;
      color: var(--rrui-text);
      cursor: pointer;
      font: 700 12px/1.2 system-ui, sans-serif;
      margin-left: 8px;
      min-block-size: 32px;
      padding: 6px 10px;
    }

    @media (pointer: coarse) {
      .rrui-nsfw-btn {
        min-block-size: 36px;
      }
    }

    .rrui-nsfw-btn[aria-pressed="true"] {
      background: rgba(225, 29, 72, 0.14);
      border-color: #fb7185;
      color: var(--rrui-nsfw-fg);
    }

    .rrui-creator-toolbar {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
    }

    .rrui-creator-search {
      background: var(--rrui-surface);
      border: 1px solid var(--rrui-border);
      border-radius: 8px;
      color: var(--rrui-text);
      flex: 1 1 180px;
      font: 14px/1.3 system-ui, sans-serif;
      max-width: 280px;
      min-block-size: 34px;
      padding: 5px 10px;
    }

    /* ==========================================================================
       5. 列表卡片隐藏元数据徽章 (含上传日 + 更新日志日 + Proton Drive 醒目标注)
       ========================================================================== */
    .rrui-badge-row {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: 6px;
    }

    .rrui-badge-row:empty {
      display: none;
    }

    .rrui-badge {
      align-items: center;
      background: var(--rrui-surface-muted);
      border: 1px solid var(--rrui-border);
      border-radius: 6px;
      color: var(--rrui-text-secondary);
      display: inline-flex;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      gap: 3px;
      padding: 2px 6px;
      white-space: nowrap;
    }

    .rrui-badge--hot {
      background: rgba(249, 115, 22, 0.14);
      border-color: rgba(249, 115, 22, 0.38);
      color: var(--rrui-badge-hot-fg);
    }

    .rrui-badge--date {
      background: rgba(100, 116, 139, 0.13);
      border-color: rgba(100, 116, 139, 0.35);
      color: var(--rrui-badge-date-fg);
    }

    .rrui-badge--updated {
      background: rgba(245, 158, 11, 0.16);
      border-color: rgba(245, 158, 11, 0.45);
      color: var(--rrui-badge-updated-fg);
    }

    .rrui-badge--proton {
      background: rgba(109, 74, 255, 0.16);
      border-color: rgba(109, 74, 255, 0.5);
      color: var(--rrui-badge-proton-fg);
      font-weight: 700;
    }

    .rrui-badge--charx {
      background: rgba(168, 85, 247, 0.14);
      border-color: rgba(168, 85, 247, 0.38);
      color: var(--rrui-badge-charx-fg);
    }

    .rrui-badge--lore {
      background: rgba(16, 185, 129, 0.14);
      border-color: rgba(16, 185, 129, 0.38);
      color: var(--rrui-badge-lore-fg);
    }

    .rrui-badge--asset {
      background: rgba(59, 130, 246, 0.14);
      border-color: rgba(59, 130, 246, 0.38);
      color: var(--rrui-badge-asset-fg);
    }

    /* 封面左下角快捷操作组 (看原图 + 免进详情页一键下载) */
    .rrui-card-tools {
      display: flex;
      gap: 5px;
      left: 6px;
      position: absolute;
      top: 6px;
      z-index: 18;
    }

    .rrui-card-tool-btn {
      align-items: center;
      appearance: none;
      backdrop-filter: blur(6px);
      background: rgba(17, 24, 39, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-radius: 999px;
      color: #fff;
      cursor: pointer;
      display: inline-flex;
      font: 700 13px/1 system-ui, sans-serif;
      height: 30px;
      justify-content: center;
      padding: 0;
      transition: transform 120ms ease, background-color 120ms ease;
      width: 30px;
    }

    .rrui-card-tool-btn[hidden] {
      display: none !important;
    }

    @media (pointer: coarse) {
      .rrui-card-tool-btn {
        height: 36px;
        width: 36px;
      }
    }

    .rrui-card-tool-btn:hover {
      background: rgba(37, 99, 235, 0.92);
      transform: scale(1.06);
    }

    /* 列表卡片简介展开全文 */
    p.rrui-desc-expanded {
      -webkit-line-clamp: unset !important;
      display: block !important;
      max-height: 280px;
      overflow-y: auto !important;
    }

    .rrui-expand-desc-btn {
      background: transparent;
      border: 0;
      color: var(--rrui-primary);
      cursor: pointer;
      font: 600 11px/1.3 system-ui, sans-serif;
      margin-top: 3px;
      padding: 2px 4px;
      position: relative;
      z-index: 3;
    }

    .rrui-expand-desc-btn:hover {
      text-decoration: underline;
    }

    /* Proton Drive 与其他外置网盘醒目可点直达胶囊 */
    .rrui-ext-links {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
      position: relative;
      z-index: 3;
    }

    .rrui-ext-link {
      align-items: center;
      background: rgba(14, 165, 233, 0.14);
      border: 1px solid rgba(14, 165, 233, 0.4);
      border-radius: 999px;
      color: var(--rrui-ext-fg);
      cursor: pointer;
      display: inline-flex;
      font: 600 11px/1.2 system-ui, sans-serif;
      gap: 4px;
      padding: 3px 9px;
      text-decoration: none;
    }

    .rrui-ext-link--proton {
      background: rgba(109, 74, 255, 0.18);
      border: 1px solid rgba(109, 74, 255, 0.55);
      box-shadow: 0 2px 8px rgba(109, 74, 255, 0.14);
      color: var(--rrui-ext-proton-fg);
      font-weight: 700;
    }

    .rrui-ext-link:hover {
      filter: brightness(1.06);
      text-decoration: underline;
    }

    /* Tag 胶囊内联 + (追加搜索) / ! (排除) 微型动作组（绝不移动或重挂载 Svelte 原生 <a> 节点） */
    a.rrui-tag-enhanced {
      align-items: center;
      border: 1px solid var(--rrui-border);
      display: inline-flex !important;
      gap: 0;
      overflow: hidden;
      padding: 3px 0 3px 9px !important;
      text-decoration: none;
    }

    .rrui-tag-actions {
      align-items: center;
      display: inline-flex;
      margin-left: 6px;
    }

    .rrui-tag-mini-btn {
      align-items: center;
      background: transparent;
      border: 0;
      border-left: 1px solid var(--rrui-border);
      color: var(--rrui-text-secondary);
      cursor: pointer;
      display: inline-flex;
      font: 700 12px/1 system-ui, sans-serif;
      justify-content: center;
      min-block-size: 22px;
      min-inline-size: 21px;
      padding: 0 5px;
    }

    @media (pointer: coarse) {
      .rrui-tag-mini-btn {
        min-block-size: 28px;
        min-inline-size: 27px;
      }
    }

    .rrui-tag-mini-btn:hover {
      background: var(--rrui-surface);
      color: var(--rrui-text);
    }

    .rrui-mute-author-btn {
      background: transparent;
      border: 1px solid var(--rrui-border);
      border-radius: 999px;
      color: var(--rrui-text-secondary);
      cursor: pointer;
      font: 600 11px/1 system-ui, sans-serif;
      margin-left: 6px;
      padding: 2px 7px;
      position: relative;
      vertical-align: middle;
      z-index: 3;
    }

    .rrui-mute-author-btn:hover {
      border-color: #f43f5e;
      color: #f43f5e;
    }

    a.rrui-blocked-card,
    a.rrui-creator-filtered-out {
      display: none !important;
    }

    html.rrui-show-blocked a.rrui-blocked-card:not(.rrui-creator-filtered-out) {
      display: flex !important;
      filter: grayscale(0.85);
      opacity: 0.48;
      outline: 1px dashed #f43f5e;
    }

    .rrui-blocked-banner {
      align-items: center;
      background: var(--rrui-surface-elevated);
      border: 1px dashed var(--rrui-border);
      border-radius: 10px;
      color: var(--rrui-text-secondary);
      display: flex;
      flex-wrap: wrap;
      font: 600 12px/1.4 system-ui, sans-serif;
      gap: 8px;
      justify-content: space-between;
      margin: 8px 8px 0;
      padding: 6px 12px;
    }

    .rrui-blocked-banner[hidden] {
      display: none !important;
    }

    .rrui-blocked-banner button {
      background: var(--rrui-pill-bg);
      border: 1px solid var(--rrui-border);
      border-radius: 999px;
      color: var(--rrui-pill-text);
      cursor: pointer;
      font: 600 12px/1.2 system-ui, sans-serif;
      min-block-size: 28px;
      padding: 4px 10px;
    }

    .rrui-btn {
      align-items: center;
      background: var(--rrui-pill-bg);
      border: 1px solid var(--rrui-border);
      border-radius: 8px;
      color: var(--rrui-pill-text);
      cursor: pointer;
      display: inline-flex;
      font: 600 12px/1.2 system-ui, sans-serif;
      gap: 4px;
      min-block-size: 32px;
      padding: 5px 11px;
      text-decoration: none;
    }

    dialog.rrui-modal .rrui-btn:not(.rrui-btn--primary) {
      background: rgba(255, 255, 255, 0.1);
      border-color: rgba(255, 255, 255, 0.22);
      color: #f8fafc;
    }

    dialog.rrui-modal .rrui-btn:not(.rrui-btn--primary):hover {
      background: rgba(255, 255, 255, 0.18);
    }

    @media (pointer: coarse) {
      .rrui-btn {
        min-block-size: 38px;
        padding: 7px 12px;
      }
    }

    .rrui-btn--primary {
      background: var(--rrui-primary);
      border-color: var(--rrui-primary);
      color: #fff;
    }

    .rrui-copy-code-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 6px;
    }

    /* ==========================================================================
       6. 原生 <dialog> 灯箱 (封面原图查看) & 黑名单管理模态框
       ========================================================================== */
    dialog.rrui-modal {
      background: #111827;
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 16px;
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.6);
      box-sizing: border-box;
      color: #f9fafb;
      color-scheme: dark;
      margin: auto;
      max-height: min(88dvh, 760px);
      max-width: min(94vw, 560px);
      padding: 16px;
      width: 560px;
    }

    dialog.rrui-modal[open] {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    dialog.rrui-modal--lightbox {
      align-items: center;
      background: rgba(11, 15, 25, 0.96);
      max-height: 92dvh;
      max-width: min(95vw, 860px);
      width: fit-content;
    }

    dialog.rrui-modal:modal {
      overscroll-behavior: contain;
    }

    dialog.rrui-modal::backdrop {
      backdrop-filter: blur(4px);
      background: rgba(0, 0, 0, 0.68);
      overflow: hidden;
      overscroll-behavior: contain;
    }

    .rrui-lightbox-img {
      border-radius: 10px;
      max-height: calc(92dvh - 88px);
      max-width: 100%;
      object-fit: contain;
    }

    .rrui-modal-bar {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: space-between;
      width: 100%;
    }

    .rrui-modal-title {
      color: #f9fafb !important;
      font: 700 16px/1.3 system-ui, sans-serif;
      margin: 0;
    }

    .rrui-dark-input {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 8px;
      box-sizing: border-box;
      color: #fff;
      flex: 1 1 160px;
      font: 16px/1.3 system-ui, sans-serif;
      min-block-size: 36px;
      padding: 6px 10px;
    }

    .rrui-block-section {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .rrui-block-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-height: 110px;
      overflow-y: auto;
    }

    .rrui-block-chip {
      align-items: center;
      background: rgba(244, 63, 94, 0.18);
      border: 1px solid rgba(251, 113, 133, 0.42);
      border-radius: 999px;
      color: #fecdd3;
      display: inline-flex;
      font: 600 12px/1.2 system-ui, sans-serif;
      gap: 5px;
      padding: 4px 10px;
    }

    .rrui-block-chip button {
      background: transparent;
      border: 0;
      color: #fff;
      cursor: pointer;
      font: 700 13px/1 system-ui, sans-serif;
      padding: 0 2px;
    }

    /* ==========================================================================
       7. 增强分页栏 & 右侧悬浮回顶/到底按钮 (桌面 + 手机底部安全区适配)
       ========================================================================== */
    .rrp-pager,
    .rrp-scroll-controls,
    .rrui-native-hidden {
      display: none !important;
    }

    nav.rrui-pager-nav {
      contain: layout style;
      margin: 18px auto 14px;
      max-width: min(100%, 760px);
      padding: 0 10px;
    }

    .rrui-pager-form {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      justify-content: center;
    }

    .rrui-pager-form button,
    .rrui-pager-form input.rrui-page-input {
      background: var(--rrui-pill-bg);
      border: 1px solid var(--rrui-border);
      border-radius: 999px;
      box-sizing: border-box;
      color: var(--rrui-pill-text);
      flex: 0 0 auto;
      font: 600 13px/1.2 system-ui, -apple-system, sans-serif;
      min-block-size: 36px;
      white-space: nowrap;
    }

    @media (pointer: coarse) {
      .rrui-pager-form button,
      .rrui-pager-form input.rrui-page-input {
        min-block-size: 42px;
      }
    }

    .rrui-pager-form button {
      cursor: pointer;
      min-inline-size: 36px;
      padding: 0 12px;
    }

    .rrui-pager-form button:hover:not(:disabled) {
      background: var(--rrui-surface-muted);
    }

    .rrui-pager-form button:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }

    .rrui-pager-form button[aria-current="page"] {
      background: var(--rrui-accent);
      border-color: var(--rrui-accent-border);
      color: #fff;
      cursor: default;
      opacity: 1;
    }

    .rrui-pager-form input.rrui-page-input {
      background: var(--rrui-surface);
      field-sizing: content;
      font-size: 16px;
      max-width: 120px;
      min-width: 48px;
      padding: 0 12px;
      text-align: center;
    }

    .rrui-pager-form input.rrui-page-input::-webkit-inner-spin-button,
    .rrui-pager-form input.rrui-page-input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    .rrui-page-label {
      color: var(--rrui-text-secondary);
      font: 600 13px/1.2 system-ui, sans-serif;
    }

    .rrui-jump-row {
      align-items: center;
      display: flex;
      flex: 0 0 100%;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
      margin-top: 2px;
    }

    .rrui-scroll-controls {
      bottom: calc(82px + env(safe-area-inset-bottom, 0px));
      contain: layout style;
      display: flex;
      flex-direction: column;
      gap: 8px;
      position: fixed;
      right: max(16px, env(safe-area-inset-right, 0px));
      z-index: 9999;
    }

    .rrui-scroll-controls button {
      align-items: center;
      background: var(--rrui-surface);
      border: 1px solid var(--rrui-border);
      border-radius: 999px;
      box-shadow: 0 8px 22px rgba(15, 23, 42, 0.22);
      color: var(--rrui-text);
      cursor: pointer;
      display: flex;
      font: 800 18px/1 system-ui, sans-serif;
      height: 44px;
      justify-content: center;
      min-block-size: 44px;
      min-inline-size: 44px;
      padding: 0;
      width: 44px;
    }

    .rrui-scroll-controls button[hidden],
    .rrui-scroll-controls[hidden] {
      display: none !important;
    }

    @media (max-width: 640px) {
      .rrui-scroll-controls {
        bottom: calc(14px + env(safe-area-inset-bottom, 0px));
        right: max(10px, env(safe-area-inset-right, 0px));
      }
    }

    .rrui-toast {
      backdrop-filter: blur(8px);
      background: rgba(17, 24, 39, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 999px;
      bottom: calc(74px + env(safe-area-inset-bottom, 0px));
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      color: #fff;
      font: 600 13px/1.3 system-ui, sans-serif;
      left: 50%;
      max-width: 88vw;
      padding: 8px 16px;
      pointer-events: none;
      position: fixed;
      text-align: center;
      transform: translateX(-50%);
      z-index: 2147483647;
    }

    .rrui-badge--asset-ext {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.42);
      color: var(--rrui-badge-lore-fg);
      font-weight: 700;
    }

    .rrui-ext-search-group {
      align-items: center;
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-left: 4px;
    }

    .rrui-ext-search-btn {
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.38);
      border-radius: 999px;
      color: var(--rrui-badge-lore-fg);
      cursor: pointer;
      font: 700 11.5px/1.2 system-ui, sans-serif;
      min-block-size: 26px;
      padding: 3px 9px;
      white-space: nowrap;
    }

    .rrui-ext-search-btn:hover {
      background: rgba(16, 185, 129, 0.24);
    }

    /* 图片正下方手动已入库标记与时间戳（常规文档流，绝不覆盖封面或与按钮重叠） */
    .rrui-img-dl-strip {
      align-items: center;
      background: rgba(15, 23, 42, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 6px;
      box-sizing: border-box;
      display: flex;
      justify-content: center;
      margin-top: 4px;
      padding: 3px 5px;
      position: static;
      width: 100%;
    }

    .rrui-detail-dl-strip {
      align-items: center;
      display: flex;
      flex-basis: 100%;
      justify-content: flex-start;
      margin-top: 8px;
      width: 100%;
    }

    .rrui-detail-dl-strip .rrui-img-dl-btn {
      background: rgba(15, 23, 42, 0.88);
      border-color: rgba(148, 163, 184, 0.5);
      color: #f8fafc;
      padding: 4px 10px;
    }

    .rrui-detail-dl-strip .rrui-img-dl-btn[data-downloaded="1"] {
      background: #065f46;
      border-color: #10b981;
      color: #ecfdf5;
    }

    .rrui-img-dl-btn {
      align-items: center;
      background: rgba(30, 41, 59, 0.86);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 999px;
      color: #e2e8f0;
      cursor: pointer;
      display: inline-flex;
      font: 700 11px/1.2 system-ui, sans-serif;
      gap: 3px;
      justify-content: center;
      max-width: 100%;
      min-block-size: 22px;
      padding: 2px 7px;
      white-space: nowrap;
    }

    .rrui-img-dl-btn:hover {
      background: rgba(51, 65, 85, 0.95);
    }

    .rrui-img-dl-btn[data-downloaded="1"] {
      background: rgba(16, 185, 129, 0.24);
      border-color: rgba(52, 211, 153, 0.65);
      color: #a7f3d0;
    }

    /* 下载可观测性实时进度浮层（popover="manual" + 原生 <progress>） */
    .rrui-dl-progress-pop {
      background: rgba(15, 23, 42, 0.96);
      border: 1px solid rgba(96, 165, 250, 0.45);
      border-radius: 14px;
      bottom: max(72px, calc(env(safe-area-inset-bottom, 0px) + 64px));
      box-shadow: 0 18px 46px rgba(0, 0, 0, 0.45);
      color: #f8fafc;
      font: 12.5px/1.4 system-ui, sans-serif;
      inset: auto max(14px, env(safe-area-inset-right, 0px)) max(72px, calc(env(safe-area-inset-bottom, 0px) + 64px)) auto;
      margin: 0;
      max-width: min(360px, calc(100dvw - 24px));
      padding: 11px 13px;
      position: fixed;
      width: 340px;
      z-index: 2147483646;
    }

    .rrui-dl-progress-head {
      align-items: center;
      display: flex;
      gap: 8px;
      justify-content: space-between;
      margin-bottom: 6px;
    }

    .rrui-dl-progress-title {
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrui-dl-progress-meta {
      color: #cbd5e1;
      font-size: 11.5px;
      margin-top: 5px;
      word-break: break-word;
    }

    progress.rrui-dl-progress-bar {
      accent-color: #38bdf8;
      appearance: none;
      background: rgba(148, 163, 184, 0.22);
      border: 0 solid;
      border-radius: 999px;
      display: block;
      height: 8px;
      overflow: clip;
      width: 100%;
    }

    progress.rrui-dl-progress-bar::-webkit-progress-bar {
      background: rgba(148, 163, 184, 0.22);
    }

    progress.rrui-dl-progress-bar::-webkit-progress-value {
      background: linear-gradient(90deg, #38bdf8, #34d399);
      border-radius: 999px;
    }

    progress.rrui-dl-progress-bar::-moz-progress-bar {
      background: linear-gradient(90deg, #38bdf8, #34d399);
      border-radius: 999px;
    }

    .rrui-dl-progress-actions {
      display: flex;
      gap: 6px;
      margin-top: 7px;
      justify-content: flex-end;
    }

    .rrui-dl-progress-actions button {
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 8px;
      color: #f8fafc;
      cursor: pointer;
      font: 600 11.5px/1.2 system-ui, sans-serif;
      padding: 3px 9px;
    }
  `;

  let pagerNav;
  let pagerForm;
  let scrollControls;
  let themeButton;
  let blockNavButton;
  let skipLink;
  let sortGroup;
  let nsfwQuickBtn;
  let queryBar;
  let blockedBanner;
  let creatorToolbar;
  let lightboxDialog;
  let blockDialog;
  let scheduled = false;
  let scrollScheduled = false;
  let lastSyncedUrl = '';
  let toastTimer = null;

  injectStyle(css);

  onDomReady(() => {
    // 1. 只读提取内联 SSR 卡片元数据（赶在 Svelte 4 水合移除内联 <script> 前读取，绝不修改任何 DOM）
    syncColorSchemeMetaInHead();
    parseSsrInlineCardData();
    setupCrossTabSync();

    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        applyThemeState();
        updateThemeButtonLabel();
      });
    }

    // 2. 严格等待 SvelteKit 异步模块加载与 Svelte 4 水合挂载彻底完成后，再挂载 UI 增强节点
    waitForSvelteHydration(() => {
      hydrationCompleted = true;
      syncColorSchemeMetaInHead();
      ensureSkipLink();
      ensureScrollControls();
      runEnhancements();
      updateScrollControls();
      observe();
      patchHistory();

      document.addEventListener('click', handleGlobalClick, true);
      document.addEventListener('keydown', handleGlobalKeydown, true);
      window.addEventListener('scroll', scheduleScrollControls, { passive: true });
      window.addEventListener('resize', scheduleScrollControls, { passive: true });
      window.addEventListener('popstate', scheduleEnhancements);
      window.addEventListener('rrw:state-updated', scheduleEnhancements);
    });
  });

  function onDomReady(callback) {
    if (document.readyState !== 'loading' && document.body) {
      callback();
      return;
    }
    document.addEventListener('DOMContentLoaded', callback, { once: true });
  }

  /**
   * 检测 SvelteKit SSR 水合是否仍在进行中：
   * RisuRealm 的 SSR HTML 在 `body > div[style*="display: contents"]` 末尾包含内联 `__sveltekit_*` 启动 `<script>`，
   * 在 `document.head` 中包含 `<!-- HEAD_svelte-..._START -->` 注释锚点。
   * Svelte 4 执行 `new S.root({ target, hydrate: true })` 时会在同步 `l()` 阶段认领原始 DOM 并移除该内联 `<script>` 与注释节点。
   * 在它们被移除前严禁向 `<body>` 水合树插入任何节点，否则 Svelte 按标签顺序 `claim_element` 会误认领插件节点并卸载原站卡片网格！
   */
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

  function injectStyle(text) {
    if (typeof GM_addStyle === 'function') {
      try {
        GM_addStyle(text);
        return;
      } catch (_) {
        // Fallback below
      }
    }
    const style = document.createElement('style');
    style.textContent = text;
    (document.head || document.documentElement).append(style);
  }

  function showToast(msg) {
    if (!document.body) return;
    let node = document.querySelector('.rrui-toast');
    if (!node) {
      node = document.createElement('div');
      node.className = 'rrui-toast';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      document.body.append(node);
    }
    node.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (node) node.remove();
    }, 2200);
  }

  /**
   * 优先通过 SvelteKit 原生路由拦截做无刷新 SPA 跳转；若需携带新 Cookie（如 NSFW 开关）或未被拦截则安全回退至 location.href
   */
  function spaNavigate(targetHref, options = {}) {
    if (options.forceReload || !document.body || !hydrationCompleted) {
      location.href = targetHref;
      return;
    }
    try {
      const targetUrl = new URL(targetHref, location.origin);
      if (targetUrl.href === location.href) return;
      const a = document.createElement('a');
      a.href = targetUrl.pathname + targetUrl.search + targetUrl.hash;
      a.style.display = 'none';
      document.body.append(a);
      const evt = new MouseEvent('click', {
        bubbles: true,
        button: 0,
        buttons: 1,
        cancelable: true,
        view: window,
      });
      a.dispatchEvent(evt);
      a.remove();
      if (!evt.defaultPrevented) {
        location.href = targetUrl.href;
      }
    } catch (_) {
      location.href = targetHref;
    }
  }

  /* ==========================================================================
     1. 极速预连接 (修复连接池不匹配) & 原站硬编码下载文件名修复
     ========================================================================== */

  function injectNoCorsPreconnect(origin) {
    const attach = () => {
      if (!document.head || document.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) return;
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = origin;
      document.head.append(link);
    };
    if (document.head) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true });
  }

  function fixHardcodedV2PngDownloadFilename() {
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function patchedAnchorClick() {
      try {
        if (this.download === 'charactercard.png' && /^\/(character|preset|module)\//.test(location.pathname)) {
          const titleFromDoc = document.title.replace(/^RisuRealm\s*-\s*/i, '').trim();
          const safe = String(titleFromDoc || 'charactercard').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
          if (safe && safe !== 'RisuRealm Standalone') {
            this.download = `${safe}_v2.png`;
          }
        }
      } catch (_) {
        // Ignore
      }
      return origClick.apply(this, arguments);
    };
  }

  /* ==========================================================================
     2. SSR 内联数据提取 + SvelteKit __data.json 解包 + 日期/Proton 链接解析
     ========================================================================== */

  function storeCardMeta(card) {
    if (!card || typeof card !== 'object' || !card.id) return;
    const prev = cardMetaMap.get(card.id) || {};
    const desc = card.desc ?? prev.desc ?? '';
    const rawDate = Number(card.date ?? prev.date ?? 0);
    cardMetaMap.set(card.id, {
      authorname: card.authorname ?? prev.authorname ?? '',
      changelogDate: parseLatestChangelogDate(desc),
      creator: card.creator ?? prev.creator ?? '',
      date: rawDate,
      desc,
      download: String(card.download ?? prev.download ?? ''),
      downloadNum: parseDownloadCount(card.download ?? prev.download ?? ''),
      extUrls: extractUrlsFromText(desc),
      hasAsset: Boolean(card.hasAsset ?? prev.hasAsset),
      hasEmotion: Boolean(card.hasEmotion ?? prev.hasEmotion),
      haslore: Boolean(card.haslore ?? prev.haslore),
      hidden: Number(card.hidden ?? prev.hidden ?? 0),
      id: String(card.id),
      img: card.img ?? prev.img ?? '',
      license: card.license ?? prev.license ?? '',
      name: card.name ?? prev.name ?? '',
      original: card.original ?? prev.original ?? '',
      protonUrls: extractProtonUrls(desc),
      hasAssetMention: ASSET_MENTION_RE.test(`${card.name || ''} ${desc || ''}`),
      tags: Array.isArray(card.tags) ? card.tags : (prev.tags || []),
      type: card.type ?? prev.type ?? 'normal',
      uploadDateInfo: decodeRealmEpochMinutes(rawDate),
    });
  }

  function notifyMetaUpdated() {
    window.dispatchEvent(new CustomEvent('rrui:meta-updated'));
    if (pageWin && pageWin !== window && typeof pageWin.dispatchEvent === 'function') {
      try {
        pageWin.dispatchEvent(new CustomEvent('rrui:meta-updated'));
      } catch (_) {
        // Ignore
      }
    }
  }

  function decodeRealmEpochMinutes(epochMin) {
    const n = Number(epochMin || 0);
    if (!Number.isFinite(n) || n <= 20000000) return null;
    const ms = n * 60000;
    const dt = new Date(ms);
    if (Number.isNaN(dt.getTime())) return null;

    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mi = String(dt.getMinutes()).padStart(2, '0');
    const ymd = `${yyyy}-${mm}-${dd}`;
    const full = `${ymd} ${hh}:${mi}`;

    const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
    let shortLabel = ymd;
    if (diffMin < 60) {
      shortLabel = diffMin <= 1 ? '刚刚' : `${diffMin}分钟前`;
    } else if (diffMin < 1440) {
      shortLabel = `${Math.floor(diffMin / 60)}小时前`;
    } else if (diffMin < 4320) {
      shortLabel = `${Math.floor(diffMin / 1440)}天前 (${mm}-${dd})`;
    }

    return { full, ms, shortLabel, ymd };
  }

  function parseLatestChangelogDate(desc) {
    if (!desc) return '';
    const text = String(desc);
    const candidates = [];

    const pushIfValid = (y, m, d) => {
      const year = y < 100 ? 2000 + y : y;
      if (year < 2023 || year > 2030) return;
      if (m < 1 || m > 12 || d < 1 || d > 31) return;
      const ymd = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (new Date(`${ymd}T00:00:00`).getTime() > Date.now() + 2 * 86400000) return;
      candidates.push(ymd);
    };

    for (const m of text.matchAll(/\b(202[3-9])[./-](\d{1,2})[./-](\d{1,2})\b/g)) {
      pushIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    for (const m of text.matchAll(/\b(202[3-9])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\b/g)) {
      pushIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    for (const m of text.matchAll(/(?:^|[\s([*-])(2[4-9])[.-](0[1-9]|1[0-2])[.-](0[1-9]|[12]\d|3[01])(?=$|[\s)\]*:-])/gm)) {
      pushIfValid(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    for (const m of text.matchAll(/\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\/(202[3-9])\b/g)) {
      pushIfValid(Number(m[3]), Number(m[2]), Number(m[1]));
    }

    if (!candidates.length) return '';
    candidates.sort();
    return candidates[candidates.length - 1];
  }

  function parseDownloadCount(str) {
    const raw = String(str || '').trim().toLowerCase().replace(/,/g, '');
    if (!raw) return 0;
    const m = raw.match(/^([\d.]+)\s*([km])?$/);
    if (!m) return Number(raw) || 0;
    const base = parseFloat(m[1]) || 0;
    if (m[2] === 'm') return base * 1000000;
    if (m[2] === 'k') return base * 1000;
    return base;
  }

  function extractUrlsFromText(text) {
    if (!text) return [];
    const matches = String(text).match(/https?:\/\/[^\s<>"')\]}]+/g) || [];
    const seen = new Set();
    return matches
      .map((u) => u.replace(/[.,;!?]+$/, ''))
      .filter((u) => {
        if (u.includes('creativecommons.org') || u.includes('sv.risuai.xyz')) return false;
        if (seen.has(u)) return false;
        seen.add(u);
        return true;
      })
      .slice(0, 6);
  }

  function extractProtonUrls(text) {
    return extractUrlsFromText(text).filter((u) => {
      try {
        return new URL(u).hostname.toLowerCase().endsWith('drive.proton.me');
      } catch (_) {
        return u.toLowerCase().includes('drive.proton.me');
      }
    });
  }

  function parseSsrInlineCardData() {
    document.querySelectorAll('script:not([src])').forEach((script) => {
      const text = script.textContent || '';
      if (!text.includes('__sveltekit_') || (!text.includes('cards:') && !text.includes('card:') && !text.includes('characterResult:'))) return;
      const startIdx = text.indexOf('data: [null,');
      const usesIdx = text.lastIndexOf('form:');
      if (startIdx === -1 || usesIdx === -1 || usesIdx <= startIdx) return;

      const snippet = text.slice(startIdx + 6, usesIdx).trim().replace(/,\s*$/, '');
      try {
        // eslint-disable-next-line no-new-func
        const parsed = Function(`"use strict"; return (${snippet});`)();
        if (Array.isArray(parsed)) {
          parsed.forEach((entry) => {
            const payload = entry && entry.data;
            if (!payload) return;
            if (Array.isArray(payload.cards)) payload.cards.forEach(storeCardMeta);
            if (payload.card) storeCardMeta(payload.card);
            if (Array.isArray(payload.characterResult)) payload.characterResult.forEach(storeCardMeta);
          });
        }
      } catch (_) {
        // Ignore non-matching inline script
      }
    });
    if (cardMetaMap.size) {
      notifyMetaUpdated();
    }
  }

  function unflattenSvelteData(table, index = 0, memo = new Map()) {
    if (!Array.isArray(table) || index < 0 || index >= table.length) return null;
    if (memo.has(index)) return memo.get(index);
    const raw = table[index];
    if (raw === null || typeof raw !== 'object') return raw;
    if (Array.isArray(raw)) {
      const arr = [];
      memo.set(index, arr);
      raw.forEach((ref) => {
        arr.push(typeof ref === 'number' ? unflattenSvelteData(table, ref, memo) : ref);
      });
      return arr;
    }
    const obj = {};
    memo.set(index, obj);
    Object.entries(raw).forEach(([k, ref]) => {
      obj[k] = typeof ref === 'number' ? unflattenSvelteData(table, ref, memo) : ref;
    });
    return obj;
  }

  function ingestSvelteDataJson(json) {
    if (!json || !Array.isArray(json.nodes)) return;
    json.nodes.forEach((node) => {
      if (!node || node.type !== 'data' || !Array.isArray(node.data)) return;
      const root = unflattenSvelteData(node.data, 0);
      if (!root || typeof root !== 'object') return;
      if (Array.isArray(root.cards)) root.cards.forEach(storeCardMeta);
      if (root.card) storeCardMeta(root.card);
      if (Array.isArray(root.characterResult)) root.characterResult.forEach(storeCardMeta);
    });
    notifyMetaUpdated();
    if (hydrationCompleted) scheduleEnhancements();
  }

  function hookSvelteDataFetch() {
    [pageWin, window].forEach((win) => {
      if (!win || !win.fetch || win.fetch.__rruiHooked) return;
      const origFetch = win.fetch;
      const wrappedFetch = async function (...args) {
        const response = await origFetch.apply(this, args);
        try {
          const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
          if (reqUrl.includes('__data.json')) {
            response.clone().json().then(ingestSvelteDataJson).catch(() => {});
          }
        } catch (_) {
          // Ignore
        }
        return response;
      };
      wrappedFetch.__rruiHooked = true;
      try {
        win.fetch = wrappedFetch;
      } catch (_) {
        // Ignore read-only fetch
      }
    });
  }

  /* ==========================================================================
     3. 跨标签页同步：三态主题 + 本地黑名单屏蔽器 (作者 / Tag / 关键词)
     ========================================================================== */

  function setupCrossTabSync() {
    if (typeof GM_addValueChangeListener === 'function') {
      try {
        GM_addValueChangeListener(THEME_STORAGE_KEY, (_k, _o, newVal, remote) => {
          if (!remote) return;
          activeThemeMode = newVal === 'light' || newVal === 'dark' ? newVal : 'system';
          applyThemeState(activeThemeMode);
          updateThemeButtonLabel();
        });
        GM_addValueChangeListener(BLOCKLIST_KEY, (_k, _o, newVal, remote) => {
          if (!remote) return;
          blocklist = normalizeBlocklist(newVal);
          updateBlockNavButton();
          if (hydrationCompleted) scheduleEnhancements();
          if (blockDialog && blockDialog.open) renderBlockDialogBody();
        });
      } catch (_) {
        // Ignore
      }
    }

    if (typeof BroadcastChannel === 'function') {
      try {
        blockChannel = new BroadcastChannel(BROADCAST_NAME);
        blockChannel.addEventListener('message', (event) => {
          const data = event && event.data;
          if (!data || data.sender === TAB_ID) return;
          if (data.type === 'blocklist') {
            blocklist = readBlocklist();
            updateBlockNavButton();
            if (hydrationCompleted) scheduleEnhancements();
            if (blockDialog && blockDialog.open) renderBlockDialogBody();
          } else if (data.type === 'theme') {
            applyThemeState();
            updateThemeButtonLabel();
          }
        });
      } catch (_) {
        blockChannel = null;
      }
    }

    window.addEventListener('storage', (event) => {
      if (event.key === THEME_STORAGE_KEY) {
        applyThemeState();
        updateThemeButtonLabel();
      } else if (event.key === BLOCKLIST_KEY) {
        blocklist = readBlocklist();
        updateBlockNavButton();
        if (hydrationCompleted) scheduleEnhancements();
        if (blockDialog && blockDialog.open) renderBlockDialogBody();
      }
    });
  }

  function broadcastSync(type) {
    if (!blockChannel) return;
    try {
      blockChannel.postMessage({ sender: TAB_ID, ts: Date.now(), type });
    } catch (_) {
      // Ignore
    }
  }

  function normalizeBlocklist(raw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        parsed = null;
      }
    }
    const clean = (arr) => Array.from(new Set(
      (Array.isArray(arr) ? arr : [])
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    ));
    return {
      authors: clean(parsed && parsed.authors),
      keywords: clean(parsed && parsed.keywords),
      tags: clean(parsed && parsed.tags),
    };
  }

  function readBlocklist() {
    try {
      if (typeof GM_getValue === 'function') {
        const val = GM_getValue(BLOCKLIST_KEY, null);
        if (val != null) return normalizeBlocklist(val);
      }
    } catch (_) {
      // Fall through
    }
    try {
      return normalizeBlocklist(localStorage.getItem(BLOCKLIST_KEY));
    } catch (_) {
      return { authors: [], keywords: [], tags: [] };
    }
  }

  function writeBlocklist(next) {
    blocklist = normalizeBlocklist(next);
    const raw = JSON.stringify(blocklist);
    try {
      if (typeof GM_setValue === 'function') GM_setValue(BLOCKLIST_KEY, raw);
    } catch (_) {
      // Ignore
    }
    try {
      localStorage.setItem(BLOCKLIST_KEY, raw);
    } catch (_) {
      // Ignore
    }
    broadcastSync('blocklist');
    updateBlockNavButton();
    if (hydrationCompleted) scheduleEnhancements();
    if (blockDialog && blockDialog.open) renderBlockDialogBody();
  }

  function addBlockItem(category, value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) return;
    const latest = readBlocklist();
    const list = latest[category] || [];
    if (list.some((x) => x.toLowerCase() === trimmed.toLowerCase())) return;
    latest[category] = [...list, trimmed];
    writeBlocklist(latest);
    showToast(`已加入屏蔽：${trimmed}`);
  }

  function removeBlockItem(category, value) {
    const latest = readBlocklist();
    latest[category] = (latest[category] || []).filter((x) => x.toLowerCase() !== String(value).toLowerCase());
    writeBlocklist(latest);
  }

  function readStoredTheme() {
    try {
      if (typeof GM_getValue === 'function') {
        const gmVal = GM_getValue(THEME_STORAGE_KEY, null);
        if (gmVal === 'light' || gmVal === 'dark' || gmVal === 'system') {
          activeThemeMode = gmVal;
          return gmVal;
        }
      }
    } catch (_) {
      // Fall through
    }
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (val === 'light' || val === 'dark') {
        activeThemeMode = val;
        return val;
      }
    } catch (_) {
      if (activeThemeMode === 'light' || activeThemeMode === 'dark') return activeThemeMode;
    }
    return activeThemeMode || 'system';
  }

  function resolveEffectiveScheme(mode) {
    if (mode === 'light') return 'light';
    if (mode === 'dark') return 'dark';
    const sysDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    return sysDark ? 'dark' : 'light';
  }

  function applyThemeState(explicitMode) {
    const mode = explicitMode || readStoredTheme();
    activeThemeMode = mode;
    const scheme = resolveEffectiveScheme(mode);
    const root = document.documentElement;
    if (root) {
      root.setAttribute('data-rrui-theme', mode);
      root.setAttribute('data-rrui-scheme', scheme);
    }
    syncColorSchemeMetaInHead(scheme);
    syncDetailInlineDarkContrast(scheme);
  }

  function syncColorSchemeMetaInHead(explicitScheme) {
    if (!document.head) return;
    const scheme = explicitScheme || resolveEffectiveScheme(readStoredTheme());
    document.querySelectorAll('html > meta[name="color-scheme"]').forEach((m) => m.remove());
    let meta = document.head.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      document.head.prepend(meta);
    }
    if (meta.content !== scheme) meta.content = scheme;
  }

  function writeStoredTheme(mode) {
    activeThemeMode = mode;
    try {
      if (typeof GM_setValue === 'function') GM_setValue(THEME_STORAGE_KEY, mode);
    } catch (_) {
      // Ignore
    }
    try {
      if (mode === 'light' || mode === 'dark') localStorage.setItem(THEME_STORAGE_KEY, mode);
      else localStorage.removeItem(THEME_STORAGE_KEY);
    } catch (_) {
      // Ignore
    }
    applyThemeState(mode);
    updateThemeButtonLabel();
    broadcastSync('theme');
  }

  function cycleTheme() {
    const current = readStoredTheme();
    const next = current === 'system' ? 'dark' : current === 'dark' ? 'light' : 'system';
    writeStoredTheme(next);
  }

  function ensureTopNavControls() {
    const navList = document.querySelector('.bg-blue-700 nav ul');
    if (!navList) return;

    if (!blockNavButton || !blockNavButton.isConnected) {
      const liBlock = document.createElement('li');
      liBlock.style.display = 'flex';
      liBlock.style.alignItems = 'center';
      blockNavButton = document.createElement('button');
      blockNavButton.type = 'button';
      blockNavButton.className = 'rrui-nav-btn';
      blockNavButton.addEventListener('click', openBlockDialog);
      liBlock.append(blockNavButton);
      navList.append(liBlock);
    }
    updateBlockNavButton();

    if (!themeButton || !themeButton.isConnected) {
      const liTheme = document.createElement('li');
      liTheme.style.display = 'flex';
      liTheme.style.alignItems = 'center';
      themeButton = document.createElement('button');
      themeButton.type = 'button';
      themeButton.className = 'rrui-nav-btn';
      themeButton.addEventListener('click', cycleTheme);
      liTheme.append(themeButton);
      navList.append(liTheme);
    }
    updateThemeButtonLabel();
  }

  function updateBlockNavButton() {
    if (!blockNavButton) return;
    const total = blocklist.authors.length + blocklist.tags.length + blocklist.keywords.length;
    const text = total > 0 ? `🚫 屏蔽(${total})` : '🚫 屏蔽';
    if (blockNavButton.textContent !== text) blockNavButton.textContent = text;
    blockNavButton.title = '管理作者 / Tag / 关键词本地屏蔽规则';
    blockNavButton.setAttribute('aria-label', blockNavButton.title);
  }

  function updateThemeButtonLabel() {
    if (!themeButton) return;
    const mode = readStoredTheme();
    const sysDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    let text = '';
    let labelText = '';
    if (mode === 'dark') {
      text = '🌙 深色';
      labelText = '主题：深色（点击切换为浅色）';
    } else if (mode === 'light') {
      text = '☀️ 浅色';
      labelText = '主题：浅色（点击切换为跟随系统）';
    } else {
      text = `🖥️ 自动(${sysDark ? '深' : '浅'})`;
      labelText = `主题：跟随系统，当前${sysDark ? '深色' : '浅色'}（点击锁定深色）`;
    }
    if (themeButton.textContent !== text) themeButton.textContent = text;
    themeButton.setAttribute('aria-label', labelText);
    themeButton.title = labelText;
  }

  /* ==========================================================================
     4. 一键直达排序栏 + 免进 Account 解锁 NSFW 按钮 + 创作者主页即时排序栏
     ========================================================================== */

  function hasNsfwCookie() {
    return /(?:^|;\s*)nsfw=true(?:;|$)/.test(document.cookie || '');
  }

  function enhanceSortBar() {
    if (!isListPage()) {
      if (sortGroup) sortGroup.remove();
      sortGroup = null;
      if (nsfwQuickBtn) nsfwQuickBtn.remove();
      nsfwQuickBtn = null;
      return;
    }

    const filterRow = Array.from(document.querySelectorAll('div.flex.w-full.flex-wrap.mt-2'))
      .find((row) => row.querySelector('div.border-l'));
    if (!filterRow) return;

    const divider = filterRow.querySelector('div.border-l');
    const nativeNsfwBtn = Array.from(filterRow.children).find((el) => (
      el.tagName === 'BUTTON'
      && el !== nsfwQuickBtn
      && ['NSFW', 'SFW'].includes((el.textContent || '').trim())
    ));
    const nativeSortBtn = Array.from(filterRow.children).find((el) => (
      el.tagName === 'BUTTON'
      && el !== nativeNsfwBtn
      && el !== nsfwQuickBtn
      && (el.compareDocumentPosition(divider) & Node.DOCUMENT_POSITION_FOLLOWING)
    ));

    if (nativeSortBtn) nativeSortBtn.classList.add('rrui-native-sort-hidden');
    if (nativeNsfwBtn) nativeNsfwBtn.classList.add('rrui-native-sort-hidden');

    const url = new URL(location.href);
    const nsfwActive = url.searchParams.get('nsfw') === 'true';

    if (!nsfwQuickBtn || !nsfwQuickBtn.isConnected || !nsfwQuickBtn.classList.contains('rrui-nsfw-btn')) {
      nsfwQuickBtn = document.createElement('button');
      nsfwQuickBtn.type = 'button';
      nsfwQuickBtn.className = 'rrui-nsfw-btn';
      nsfwQuickBtn.addEventListener('click', () => {
        const cur = new URL(location.href);
        const turningOn = cur.searchParams.get('nsfw') !== 'true';
        if (turningOn) {
          if (!hasNsfwCookie()) {
            if (!confirm('开启 NSFW 内容显示？（需确认您所在地区法律允许浏览成人向内容）')) return;
          }
          document.cookie = 'nsfw=true; path=/; max-age=31536000; SameSite=Lax';
          cur.searchParams.set('nsfw', 'true');
        } else {
          cur.searchParams.delete('nsfw');
        }
        cur.searchParams.delete('page');
        normalizeListQuery(cur);
        spaNavigate(cur.href, { forceReload: true });
      });
      filterRow.insertBefore(nsfwQuickBtn, divider);
    }
    nsfwQuickBtn.textContent = nsfwActive ? '🔞 NSFW: 开' : '🛡️ SFW';
    nsfwQuickBtn.setAttribute('aria-pressed', String(nsfwActive));
    nsfwQuickBtn.title = nsfwActive ? '当前显示 NSFW 内容，点击切回 SFW' : '当前仅显示 SFW，点击一键开启 NSFW';

    if (!sortGroup || !sortGroup.isConnected || !sortGroup.classList.contains('rrui-sort-group')) {
      sortGroup = document.createElement('div');
      sortGroup.className = 'rrui-sort-group';
      sortGroup.setAttribute('role', 'group');
      sortGroup.setAttribute('aria-label', '排序方式');
      filterRow.insertBefore(sortGroup, divider);
    }

    const hasSortParam = url.searchParams.has('sort');
    const rawSort = url.searchParams.get('sort');
    const page = currentPage();
    const activeSort = !hasSortParam ? (page > 1 ? '' : 'recommended') : rawSort;

    const stateKey = `${activeSort}:${page}`;
    if (sortGroup.dataset.rruiSortState === stateKey) return;
    sortGroup.dataset.rruiSortState = stateKey;

    sortGroup.innerHTML = '';
    const options = [
      { key: 'recommended', label: '推荐' },
      { key: '', label: '最新' },
      { key: 'trending', label: '趋势' },
      { key: 'downloads', label: '下载量' },
    ];

    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rrui-sort-btn';
      btn.textContent = opt.label;
      btn.setAttribute('aria-pressed', String(activeSort === opt.key));
      btn.addEventListener('click', () => {
        const nextUrl = new URL(location.href);
        nextUrl.searchParams.set('sort', opt.key);
        nextUrl.searchParams.delete('page');
        normalizeListQuery(nextUrl);
        spaNavigate(nextUrl.href);
      });
      sortGroup.append(btn);
    });

    let extSearchGrp = filterRow.querySelector(':scope > .rrui-ext-search-group');
    if (!extSearchGrp) {
      extSearchGrp = document.createElement('div');
      extSearchGrp.className = 'rrui-ext-search-group';
      extSearchGrp.setAttribute('role', 'group');
      extSearchGrp.setAttribute('aria-label', '外置资产快捷搜索');
      [
        { kw: 'asset', label: '🔎 搜 asset' },
        { kw: '에셋이', label: '🔎 搜 에셋이' },
      ].forEach((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rrui-ext-search-btn';
        b.textContent = item.label;
        b.title = `外置搜索包含 "${item.kw}" 的卡片`;
        b.addEventListener('click', () => {
          const nextUrl = new URL('/', location.origin);
          const curUrl = new URL(location.href);
          if (curUrl.searchParams.get('nsfw') === 'true') nextUrl.searchParams.set('nsfw', 'true');
          nextUrl.searchParams.set('q', item.kw);
          spaNavigate(nextUrl.href);
        });
        extSearchGrp.append(b);
      });
      filterRow.insertBefore(extSearchGrp, divider);
    }
  }


  function formatYyMmDd(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yy}_${mm}_${dd}`;
  }

  function formatFullDateTime(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
  }

  function readSharedDownloadedMap() {
    const map = Object.create(null);
    const mergeFrom = (raw) => {
      if (!raw) return;
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const items = (parsed && parsed.items && typeof parsed.items === 'object') ? parsed.items : parsed;
        if (!items || typeof items !== 'object') return;
        Object.entries(items).forEach(([p, val]) => {
          const ts = typeof val === 'string' ? val : (val && val.downloadedAt) || '';
          if (ts) map[p] = ts;
        });
      } catch (_) {}
    };
    try {
      if (typeof GM_getValue === 'function') {
        mergeFrom(GM_getValue(WISHLIST_STORE_KEY, null));
        mergeFrom(GM_getValue(DL_MARKS_KEY, null));
      }
    } catch (_) {}
    try {
      mergeFrom(localStorage.getItem(WISHLIST_STORE_KEY));
      mergeFrom(localStorage.getItem(DL_MARKS_KEY));
    } catch (_) {}
    return map;
  }

  function writeLocalDownloadMark(path, isoTs) {
    let cur = {};
    try {
      const raw = typeof GM_getValue === 'function' ? GM_getValue(DL_MARKS_KEY, null) : localStorage.getItem(DL_MARKS_KEY);
      cur = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
    } catch (_) { cur = {}; }
    if (!cur || typeof cur !== 'object') cur = {};
    if (isoTs) cur[path] = isoTs;
    else delete cur[path];
    const encoded = JSON.stringify(cur);
    try { if (typeof GM_setValue === 'function') GM_setValue(DL_MARKS_KEY, encoded); } catch (_) {}
    try { localStorage.setItem(DL_MARKS_KEY, encoded); } catch (_) {}
  }

  function syncImgDownloadedStrip(container, path, cardPayload, isDetail, anchorImg) {
    if ((!container && !anchorImg) || !path) return;
    const dlMap = readSharedDownloadedMap();
    const ts = dlMap[path] || '';
    const cls = isDetail ? 'rrui-detail-dl-strip' : 'rrui-img-dl-strip';
    const hostParent = (anchorImg && anchorImg.parentElement) || container;
    let strip = hostParent && hostParent.querySelector(`:scope > .${cls}`);

    if (!strip) {
      strip = document.createElement('div');
      strip.className = cls;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rrui-img-dl-btn';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const curPath = strip.dataset.rruiPath || path;
        const latestMap = readSharedDownloadedMap();
        const currentlyDone = Boolean(latestMap[curPath]);
        const nextIso = currentlyDone ? '' : new Date().toISOString();
        writeLocalDownloadMark(curPath, nextIso);
        const payload = strip._rruiCardPayload || cardPayload || {};
        const toggleEvt = () => new CustomEvent('rrw:toggle-downloaded', {
          detail: {
            ...payload,
            downloaded: !currentlyDone,
            downloadedAt: nextIso,
            path: curPath,
          },
        });
        window.dispatchEvent(toggleEvt());
        if (pageWin && pageWin !== window && typeof pageWin.dispatchEvent === 'function') {
          try { pageWin.dispatchEvent(toggleEvt()); } catch (_) {}
        }
        syncImgDownloadedStrip(container, curPath, payload, isDetail, anchorImg);
        showToast(nextIso ? `已标记已入库 (${formatYyMmDd(nextIso)}) 并同步心愿单` : '已清除该卡的已入库标记');
      });
      strip.append(btn);
      if (anchorImg) {
        anchorImg.insertAdjacentElement('afterend', strip);
      } else if (container) {
        container.append(strip);
      }
    }

    strip.dataset.rruiPath = path;
    strip._rruiCardPayload = cardPayload;
    const btn = strip.querySelector('.rrui-img-dl-btn');
    if (btn) {
      btn.dataset.downloaded = ts ? '1' : '0';
      btn.textContent = ts ? `✓ 已入库 ${formatYyMmDd(ts)}` : '☐ 标已入库';
      btn.title = ts
        ? `已入库/已下载时间：${formatFullDateTime(ts)}（点击取消标记）`
        : '手动标记为已入库/已下载（将自动同步加入心愿单并记录时间）';
    }
  }

  function resolveCurrentCreatorName() {
    const m = location.pathname.match(/^\/creator\/([^/?#]+)/);
    if (m && m[1]) {
      try { return decodeURIComponent(m[1]).trim(); } catch (_) { return m[1].trim(); }
    }
    const h = document.querySelector('div.container h1, div.container h2');
    return h ? (h.textContent || '').trim() : '';
  }

  function isAuthorBlocked(authorName) {
    const key = String(authorName || '').trim().toLowerCase();
    if (!key) return false;
    return ((blocklist && blocklist.authors) || []).some((a) => String(a || '').trim().toLowerCase() === key);
  }

  function syncCreatorMuteButton() {
    if (!creatorToolbar) return;
    const btn = creatorToolbar.querySelector('button[data-rrui-creator-mute="1"]');
    if (!btn) return;
    const authorName = resolveCurrentCreatorName();
    const blocked = isAuthorBlocked(authorName);
    btn.textContent = blocked ? '✓ 已屏蔽此作者(点击取消)' : '🚫 屏蔽此作者';
    btn.setAttribute('aria-pressed', String(blocked));
  }

  function isCreatorPage() {
    return /^\/creator\/[^/]+/.test(location.pathname);
  }

  function enhanceCreatorPage() {
    if (!isCreatorPage()) {
      if (creatorToolbar) creatorToolbar.remove();
      creatorToolbar = null;
      return;
    }

    const grid = document.querySelector('div.container div.grid');
    const projectsHeading = grid && grid.previousElementSibling;
    if (!grid || !projectsHeading) return;

    Array.from(grid.children).forEach((el, idx) => {
      if (!el.dataset.rruiOrigIdx) el.dataset.rruiOrigIdx = String(idx);
    });

    if (!creatorToolbar || !creatorToolbar.isConnected || !creatorToolbar.classList.contains('rrui-creator-toolbar')) {
      creatorToolbar = document.createElement('div');
      creatorToolbar.className = 'rrui-creator-toolbar';
      projectsHeading.insertAdjacentElement('afterend', creatorToolbar);

      const modes = [
        { key: 'default', label: '默认顺序' },
        { key: 'latest', label: '最新上传' },
        { key: 'downloads', label: '最高下载' },
        { key: 'proton', label: '仅看含 Proton 盘' },
        { key: 'asset_mention', label: '仅看含 Asset/에셋' },
      ];

      modes.forEach((m) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rrui-sort-btn';
        b.dataset.sortKey = m.key;
        b.textContent = m.label;
        b.addEventListener('click', () => {
          creatorSortMode = m.key;
          applyCreatorSortAndFilter(grid);
        });
        creatorToolbar.append(b);
      });

      const inp = document.createElement('input');
      inp.type = 'search';
      inp.className = 'rrui-creator-search';
      inp.placeholder = '过滤该作者的作品名 / Tag...';
      inp.value = creatorFilterText;
      inp.addEventListener('input', () => {
        creatorFilterText = inp.value;
        applyCreatorSortAndFilter(grid);
      });
      creatorToolbar.append(inp);

      const muteAuthorBtn = document.createElement('button');
      muteAuthorBtn.type = 'button';
      muteAuthorBtn.className = 'rrui-mute-author-btn';
      muteAuthorBtn.dataset.rruiCreatorMute = '1';
      muteAuthorBtn.addEventListener('click', () => {
        const authorName = resolveCurrentCreatorName();
        if (!authorName) return;
        const alreadyBlocked = isAuthorBlocked(authorName);
        if (alreadyBlocked) {
          removeBlockItem('authors', authorName);
          showToast(`已取消屏蔽作者 "${authorName}"`);
        } else if (confirm(`确定在列表中屏蔽作者 "${authorName}" 的作品吗？（可在顶栏 🚫 屏蔽 中随时恢复）`)) {
          addBlockItem('authors', authorName);
        }
        syncCreatorMuteButton();
      });
      creatorToolbar.append(muteAuthorBtn);
      window.dispatchEvent(new CustomEvent('rrui:creator-toolbar-ready'));
      if (pageWin && pageWin !== window && typeof pageWin.dispatchEvent === 'function') {
        try { pageWin.dispatchEvent(new CustomEvent('rrui:creator-toolbar-ready')); } catch (_) {}
      }
    }

    syncCreatorMuteButton();
    applyCreatorSortAndFilter(grid);
  }

  function applyCreatorSortAndFilter(grid) {
    if (!creatorToolbar || !grid) return;
    creatorToolbar.querySelectorAll('button[data-sort-key]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.sortKey === creatorSortMode));
    });

    const cards = Array.from(grid.querySelectorAll(':scope > a[href^="/character/"]'));
    const q = creatorFilterText.trim().toLowerCase();

    cards.forEach((card) => {
      const m = (card.getAttribute('href') || '').match(/\/character\/([^/?#]+)/);
      const meta = m ? cardMetaMap.get(m[1]) : null;
      const protonOnlyFail = creatorSortMode === 'proton' && !(meta && meta.protonUrls && meta.protonUrls.length);
      const assetOnlyFail = creatorSortMode === 'asset_mention' && !(meta ? meta.hasAssetMention : ASSET_MENTION_RE.test(card.textContent || ''));
      const textFail = q && !`${(meta && meta.name) || ''} ${(meta && meta.desc) || ''} ${card.textContent || ''}`.toLowerCase().includes(q);
      card.classList.toggle('rrui-creator-filtered-out', Boolean(protonOnlyFail || assetOnlyFail || textFail));
    });

    const sorted = [...cards].sort((a, b) => {
      const idA = ((a.getAttribute('href') || '').match(/\/character\/([^/?#]+)/) || [])[1] || '';
      const idB = ((b.getAttribute('href') || '').match(/\/character\/([^/?#]+)/) || [])[1] || '';
      const mA = cardMetaMap.get(idA);
      const mB = cardMetaMap.get(idB);
      if (creatorSortMode === 'latest') {
        return ((mB && mB.date) || 0) - ((mA && mA.date) || 0);
      }
      if (creatorSortMode === 'downloads') {
        return ((mB && mB.downloadNum) || 0) - ((mA && mA.downloadNum) || 0);
      }
      return Number(a.dataset.rruiOrigIdx || 0) - Number(b.dataset.rruiOrigIdx || 0);
    });

    let orderDiff = false;
    for (let i = 0; i < sorted.length; i += 1) {
      if (grid.children[i] !== sorted[i]) {
        orderDiff = true;
        break;
      }
    }
    if (orderDiff) sorted.forEach((node) => grid.append(node));
  }

  /* ==========================================================================
     5. 多标签组合搜索构建栏 (手机/桌面均可一键追加、取反、移除 Tag)
     ========================================================================== */

  function navigateWithQueryTokens(tokens) {
    const cleaned = tokens.map((t) => t.trim()).filter(Boolean).slice(0, 10);
    const url = new URL(`${location.origin}/`);
    const cur = new URL(location.href);
    ['sort', 'mode', 'nsfw'].forEach((k) => {
      if (cur.searchParams.has(k)) url.searchParams.set(k, cur.searchParams.get(k) || '');
    });
    if (cleaned.length) {
      url.searchParams.set('q', cleaned.join(' ').slice(0, 200));
    }
    normalizeListQuery(url);
    spaNavigate(url.href);
  }

  function modifySearchToken(tokenToApply, mode) {
    const curQuery = new URL(location.href).searchParams.get('q') || '';
    const tokens = curQuery.split(/\s+/).filter(Boolean);
    const bare = tokenToApply.replace(/^!/, '');
    const lowerBare = bare.toLowerCase();

    const filtered = tokens.filter((t) => t.replace(/^!/, '').toLowerCase() !== lowerBare);
    if (mode === 'replace') navigateWithQueryTokens([bare]);
    else if (mode === 'append') {
      filtered.push(bare);
      navigateWithQueryTokens(filtered);
    } else if (mode === 'exclude') {
      filtered.push(`!${bare}`);
      navigateWithQueryTokens(filtered);
    } else if (mode === 'remove') {
      navigateWithQueryTokens(filtered);
    }
  }

  function renderActiveQueryBar() {
    const filterRow = Array.from(document.querySelectorAll('div.flex.w-full.flex-wrap.mt-2'))
      .find((row) => row.querySelector('div.border-l'));
    if (!isListPage() || !filterRow) {
      if (queryBar && queryBar.classList.contains('rrui-query-bar')) queryBar.remove();
      queryBar = null;
      return;
    }

    if (!queryBar || !queryBar.isConnected || !queryBar.classList.contains('rrui-query-bar')) {
      queryBar = document.createElement('div');
      queryBar.className = 'rrui-query-bar';
      filterRow.insertAdjacentElement('afterend', queryBar);
    }

    const q = (new URL(location.href).searchParams.get('q') || '').trim();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    if (queryBar.dataset.rruiQuery === q) return;
    queryBar.dataset.rruiQuery = q;

    queryBar.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'rrui-query-label';
    label.textContent = tokens.length ? '当前组合搜索:' : '高级搜索快捷词:';
    queryBar.append(label);

    tokens.forEach((tok) => {
      const isNeg = tok.startsWith('!');
      const chip = document.createElement('span');
      chip.className = `rrui-query-chip${isNeg ? ' is-negated' : ''}`;
      const txt = document.createElement('span');
      txt.textContent = tok;

      const flipBtn = document.createElement('button');
      flipBtn.type = 'button';
      flipBtn.textContent = isNeg ? '包含' : '!';
      flipBtn.title = isNeg ? '切换为包含此条件' : '切换为排除此条件 (!)';
      flipBtn.addEventListener('click', () => {
        const next = tokens.map((t) => (t === tok ? (isNeg ? tok.slice(1) : `!${tok}`) : t));
        navigateWithQueryTokens(next);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = '×';
      delBtn.title = '移除此搜索词';
      delBtn.addEventListener('click', () => {
        navigateWithQueryTokens(tokens.filter((t) => t !== tok));
      });

      chip.append(txt, flipBtn, delBtn);
      queryBar.append(chip);
    });

    const quick = document.createElement('div');
    quick.className = 'rrui-query-quick';
    [
      { action: () => modifySearchToken('desc:drive.proton.me', 'append'), label: '🌩️ 搜 Proton 盘卡', title: '搜索简介中带有 drive.proton.me 链接的卡片' },
      { prefix: 'tag:', label: '+tag:' },
      { prefix: 'author:', label: '+author:' },
      { prefix: 'desc:', label: '+desc:' },
      { prefix: '!', label: '+!排除' },
    ].forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = item.label;
      if (item.title) b.title = item.title;
      b.addEventListener('click', () => {
        if (item.action) {
          item.action();
          return;
        }
        const visibleInput = Array.from(document.querySelectorAll('input[placeholder="Search"]'))
          .find((el) => el.offsetParent !== null) || document.querySelector('input[placeholder="Search"]');
        if (!visibleInput) return;
        const cur = visibleInput.value.trim();
        visibleInput.value = cur ? `${cur} ${item.prefix}` : item.prefix;
        visibleInput.dispatchEvent(new Event('input', { bubbles: true }));
        visibleInput.focus();
      });
      quick.append(b);
    });

    if (tokens.length > 0) {
      const clearAll = document.createElement('button');
      clearAll.type = 'button';
      clearAll.textContent = '清空条件';
      clearAll.addEventListener('click', () => navigateWithQueryTokens([]));
      quick.append(clearAll);
    }

    queryBar.append(quick);
  }

  /* ==========================================================================
     6. 卡片增强：上传日/更新日志日双显、Proton Drive 醒目标注、展开全文与图片零延迟优化
     完美兼容 Svelte 4 非 Key 列表在 SPA 筛选/翻页时的原地节点复用 (u[f].p)
     ========================================================================== */

  function extractTagFromAnchor(anchor) {
    if (!anchor) return '';
    try {
      const u = new URL(anchor.getAttribute('href') || anchor.href || '', location.origin);
      const q = (u.searchParams.get('q') || '').trim();
      if (/^tag:/i.test(q)) return q.replace(/^tag:/i, '').trim();
    } catch (_) {
      // Fallback below
    }
    const first = anchor.firstChild;
    if (first && first.nodeType === 3) return (first.nodeValue || '').trim();
    return (anchor.textContent || '').replace(/\+!$/, '').trim();
  }

  function friendlyHostInfo(rawUrl) {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
      if (host.endsWith('drive.proton.me')) {
        return { isProton: true, label: '🌩️ Proton Drive 外链' };
      }
      if (host.includes('drive.google.com')) return { isProton: false, label: '🔗 Google Drive 外链' };
      if (host.includes('mega.nz')) return { isProton: false, label: '🔗 MEGA 外链' };
      if (host.includes('github.com')) return { isProton: false, label: '🔗 GitHub 链接' };
      return { isProton: false, label: `🔗 ${host}` };
    } catch (_) {
      const isP = String(rawUrl).toLowerCase().includes('drive.proton.me');
      return { isProton: isP, label: isP ? '🌩️ Proton Drive 外链' : '🔗 外部链接' };
    }
  }

  function shortLicense(lic) {
    if (!lic) return '';
    if (lic === 'private') return '🔒 Private';
    return String(lic).replace(/\s*4\.0$/, '');
  }

  function checkCardBlocked(meta, domTitle, domAuthor, domTags) {
    const author = (meta && meta.authorname) || domAuthor || '';
    const title = (meta && meta.name) || domTitle || '';
    const desc = (meta && meta.desc) || '';
    const tags = (meta && meta.tags && meta.tags.length ? meta.tags : domTags) || [];

    if (author && blocklist.authors.some((a) => a.toLowerCase() === author.toLowerCase())) {
      return `作者: ${author}`;
    }
    const lowerTags = new Set(tags.map((t) => String(t).toLowerCase()));
    const hitTag = blocklist.tags.find((t) => lowerTags.has(t.toLowerCase()));
    if (hitTag) return `Tag: ${hitTag}`;

    const hay = `${title}\n${author}\n${desc}`.toLowerCase();
    const hitKw = blocklist.keywords.find((kw) => hay.includes(kw.toLowerCase()));
    if (hitKw) return `关键词: ${hitKw}`;
    return '';
  }

  function buildMetaBadges(badgeRow, meta, fallbackProtonCount = 0, fallbackAssetMention = false) {
    const protonCount = meta ? (meta.protonUrls ? meta.protonUrls.length : 0) : fallbackProtonCount;
    const upYmd = (meta && meta.uploadDateInfo && meta.uploadDateInfo.ymd) || '';
    const upLabel = (meta && meta.uploadDateInfo && meta.uploadDateInfo.shortLabel) || '';
    const upFull = (meta && meta.uploadDateInfo && meta.uploadDateInfo.full) || '';
    const logDate = (meta && meta.changelogDate) || '';
    const assetMention = Boolean((meta && meta.hasAssetMention) || fallbackAssetMention);
    const sig = `${meta ? `${meta.id}|${meta.download}|${upLabel}|${logDate}|${protonCount}|${assetMention}|${meta.type}|${meta.haslore}|${meta.hasAsset}|${meta.hasEmotion}|${meta.license}` : `dom:${protonCount}:${assetMention}`}`;

    if (badgeRow.dataset.rruiSig === sig) return;
    badgeRow.dataset.rruiSig = sig;
    badgeRow.innerHTML = '';

    if (protonCount > 0) {
      badgeRow.append(makeBadge(
        protonCount > 1 ? `🌩️ Proton 盘 ×${protonCount}` : '🌩️ 含 Proton 盘',
        'rrui-badge--proton',
        '简介中包含 drive.proton.me 外置资产模块链接'
      ));
    }
    if (assetMention) {
      badgeRow.append(makeBadge(
        '🎨 含Asset/에셋',
        'rrui-badge--asset-ext',
        '标题或简介包含 asset / assert / 에셋(이) 关键词'
      ));
    }

    if (!meta) return;

    if (upLabel) {
      badgeRow.append(makeBadge(`📅 ${upLabel}`, 'rrui-badge--date', `服务器上传时间: ${upFull}`));
    }
    if (logDate && logDate !== upYmd && (!upYmd || logDate > upYmd)) {
      badgeRow.append(makeBadge(`📝 更: ${logDate}`, 'rrui-badge--updated', `从作者简介识别到的更新日期: ${logDate}（上传于 ${upYmd || '未知'}）`));
    }

    if (meta.download) badgeRow.append(makeBadge(`🔥 ${meta.download}`, 'rrui-badge--hot', '累计下载热度'));
    if (meta.type === 'charx') badgeRow.append(makeBadge('📦 CharX', 'rrui-badge--charx', 'CharX 多资产角色卡格式'));
    else if (meta.type === 'preset') badgeRow.append(makeBadge('⚙️ Preset', '', '预设文件'));
    else if (meta.type === 'module') badgeRow.append(makeBadge('🧩 Module', '', '模块 / 世界书'));

    if (meta.haslore) badgeRow.append(makeBadge('📖 世界书', 'rrui-badge--lore', '内置 Lorebook 世界书'));
    if (meta.hasAsset) badgeRow.append(makeBadge('🖼️ 资产', 'rrui-badge--asset', '内置插画/背景资产标记'));
    if (meta.hasEmotion) badgeRow.append(makeBadge('😊 表情', 'rrui-badge--asset', '内置表情差分标记'));
    if (meta.license) badgeRow.append(makeBadge(shortLicense(meta.license), '', `授权协议: ${meta.license}`));
  }

  function enhanceTagAnchorsInPlace() {
    // 绝不将 <a> 移出原父容器（防止破坏 Svelte 4 {#each tags} 的锚点引用），直接在 <a> 末尾内联追加动作组，并在点击时实时从 href 解析当前 Tag
    document.querySelectorAll('a[href*="/?q=tag%3A"], a[href*="/?q=tag:"]').forEach((tagLink) => {
      const tagName = extractTagFromAnchor(tagLink);
      if (!tagName) return;

      tagLink.classList.add('rrui-tag-enhanced');
      let actions = tagLink.querySelector(':scope > .rrui-tag-actions');
      if (!actions) {
        actions = document.createElement('span');
        actions.className = 'rrui-tag-actions';

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'rrui-tag-mini-btn';
        addBtn.dataset.rruiTagOp = 'append';
        addBtn.textContent = '+';

        const excBtn = document.createElement('button');
        excBtn.type = 'button';
        excBtn.className = 'rrui-tag-mini-btn';
        excBtn.dataset.rruiTagOp = 'exclude';
        excBtn.textContent = '!';

        actions.append(addBtn, excBtn);
        tagLink.append(actions);
      }

      const [addB, excB] = actions.children;
      if (addB) {
        addB.title = `追加 tag:${tagName} 到当前搜索`;
        addB.setAttribute('aria-label', addB.title);
      }
      if (excB) {
        excB.title = `排除 !tag:${tagName}`;
        excB.setAttribute('aria-label', excB.title);
      }
    });
  }

  function readLiveCardContext(card) {
    const href = card.getAttribute('href') || '';
    const idMatch = href.match(/\/character\/([^/?#]+)/);
    const cardId = idMatch ? idMatch[1] : '';
    const meta = cardId ? cardMetaMap.get(cardId) : null;
    const heading = card.querySelector('h2, h3');
    const domTitle = heading ? (heading.textContent || '').trim() : '';
    const authorSpan = Array.from(card.querySelectorAll('span')).find((s) => /^By\s+/i.test((s.textContent || '').trim()));
    const domAuthor = authorSpan
      ? (authorSpan.textContent || '').replace(/^By\s+/i, '').replace(/屏蔽$/, '').trim()
      : '';
    const imgBox = card.querySelector('div.relative');
    const img = imgBox ? imgBox.querySelector('img') : card.querySelector('img');
    return { authorSpan, cardId, domAuthor, domTitle, heading, img, imgBox, meta };
  }

  function syncExtLinksRow(container, anchorEl, position, urls) {
    let linkRow = container.querySelector(':scope > .rrui-ext-links');
    if (!urls.length) {
      if (linkRow) linkRow.remove();
      return;
    }
    const sortedUrls = [...urls].sort((a, b) => Number(b.includes('drive.proton.me')) - Number(a.includes('drive.proton.me')));
    const sig = sortedUrls.join('|');
    if (!linkRow) {
      linkRow = document.createElement('div');
      linkRow.className = 'rrui-ext-links';
      anchorEl.insertAdjacentElement(position, linkRow);
    } else if (position === 'afterend' && anchorEl.nextElementSibling !== linkRow) {
      anchorEl.insertAdjacentElement('afterend', linkRow);
    }
    if (linkRow.dataset.rruiUrls === sig) return;
    linkRow.dataset.rruiUrls = sig;
    linkRow.innerHTML = '';

    sortedUrls.forEach((u) => {
      const info = friendlyHostInfo(u);
      const a = document.createElement('a');
      a.className = `rrui-ext-link${info.isProton ? ' rrui-ext-link--proton' : ''}`;
      a.href = u;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = info.label;
      a.title = u;
      a.addEventListener('click', (e) => e.stopPropagation());
      linkRow.append(a);
    });
  }

  function enhanceCardsAndTags() {
    enhanceTagAnchorsInPlace();

    if (currentDetailPath()) {
      if (blockedBanner && blockedBanner.classList.contains('rrui-blocked-banner')) blockedBanner.remove();
      blockedBanner = null;
      enhanceCreatorPage();
      enhanceDetailPage();
      return;
    }

    const cards = Array.from(document.querySelectorAll('a[href^="/character/"].border.flex'));
    let blockedCount = 0;

    cards.forEach((card, index) => {
      const { authorSpan, cardId, domAuthor, domTitle, heading, img, imgBox, meta } = readLiveCardContext(card);
      const domTags = Array.from(card.querySelectorAll('a[href*="tag%3A"], a[href*="tag:"]'))
        .map(extractTagFromAnchor)
        .filter(Boolean);

      // 当 Svelte 原地复用卡片槽位切换到新卡时，重置展开状态
      const prevCardId = card.dataset.rruiCardId || '';
      const cardSlotChanged = prevCardId !== cardId;
      card.dataset.rruiCardId = cardId;

      // 1. 黑名单规则检查
      const blockReason = checkCardBlocked(meta, domTitle, domAuthor, domTags);
      card.classList.toggle('rrui-blocked-card', Boolean(blockReason));
      if (blockReason) blockedCount += 1;

      // 2. 图片全速并发预载（无 lazy、无 content-visibility: auto，仅 async 解码防卡顿）
      if (img && img.dataset.rruiImgOpt !== '1') {
        img.dataset.rruiImgOpt = '1';
        img.decoding = 'async';
        if (index < 3) img.setAttribute('fetchpriority', 'high');
      }

      if (imgBox) {
        let tools = imgBox.querySelector(':scope > .rrui-card-tools');
        if (!tools) {
          tools = document.createElement('div');
          tools.className = 'rrui-card-tools';

          const zoomBtn = document.createElement('button');
          zoomBtn.type = 'button';
          zoomBtn.className = 'rrui-card-tool-btn';
          zoomBtn.dataset.rruiTool = 'zoom';
          zoomBtn.textContent = '🔍';
          zoomBtn.title = '查看高清完整封面原图';
          zoomBtn.setAttribute('aria-label', zoomBtn.title);
          zoomBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const ctx = readLiveCardContext(card);
            const src = ctx.img && (ctx.img.currentSrc || ctx.img.src);
            if (src) openLightbox(src, ctx.domTitle || (ctx.meta && ctx.meta.name) || 'Cover');
          });

          const dlBtn = document.createElement('button');
          dlBtn.type = 'button';
          dlBtn.className = 'rrui-card-tool-btn';
          dlBtn.dataset.rruiTool = 'download';
          dlBtn.textContent = '⬇';
          dlBtn.title = '免进详情页直接下载';
          dlBtn.setAttribute('aria-label', dlBtn.title);
          dlBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const ctx = readLiveCardContext(card);
            if (ctx.cardId) {
              quickDownloadCard(ctx.cardId, ctx.domTitle || (ctx.meta && ctx.meta.name) || ctx.cardId, ctx.meta);
            }
          });

          tools.append(zoomBtn, dlBtn);
          imgBox.append(tools);
        }

        const zoomB = tools.querySelector('[data-rrui-tool="zoom"]');
        const dlB = tools.querySelector('[data-rrui-tool="download"]');
        const rawSrc = (img && img.getAttribute('src')) || '';
        const hasValidImg = Boolean(rawSrc && !rawSrc.endsWith('/resource/'));
        if (zoomB) zoomB.hidden = !hasValidImg;
        if (dlB) dlB.hidden = !cardId || Boolean(meta && meta.license === 'private');
      }

      // 3. 封面图片正下方手动标记已入库/已下载 + 时间戳（兼容无 div.relative 的卡片结构）
      if ((imgBox || img) && cardId) {
        const cardPath = `/character/${cardId}`;
        syncImgDownloadedStrip(imgBox || null, cardPath, {
          author: (meta && meta.authorname) || domAuthor || '',
          descDigest: (meta && meta.desc) || '',
          download: (meta && meta.download) || '',
          image: (img && (img.currentSrc || img.src)) || '',
          path: cardPath,
          title: domTitle || (meta && meta.name) || cardId,
          type: (meta && meta.type) || 'character',
        }, false, img || null);
      }

      const contentCol = heading && heading.parentElement;
      const descP = contentCol && contentCol.querySelector('p');
      if (cardSlotChanged && descP) descP.classList.remove('rrui-desc-expanded');

      const fullDescText = (meta && meta.desc) || (descP && descP.textContent) || '';
      const fallbackProtonUrls = meta ? (meta.protonUrls || []) : extractProtonUrls(fullDescText);
      const fallbackAssetMention = ASSET_MENTION_RE.test(`${domTitle || ''} ${fullDescText}`);

      // 4. 元数据徽章（若新卡无元数据则清空旧残留）
      if (contentCol) {
        let badgeRow = contentCol.querySelector(':scope > .rrui-badge-row');
        if (meta || fallbackProtonUrls.length || fallbackAssetMention) {
          if (!badgeRow) {
            badgeRow = document.createElement('div');
            badgeRow.className = 'rrui-badge-row';
            if (authorSpan && authorSpan.parentElement === contentCol) authorSpan.insertAdjacentElement('afterend', badgeRow);
            else heading.insertAdjacentElement('afterend', badgeRow);
          }
          buildMetaBadges(badgeRow, meta, fallbackProtonUrls.length, fallbackAssetMention);
        } else if (badgeRow) {
          badgeRow.remove();
        }
      }

      // 5. 列表简介展开全文按钮（随卡片原地复用动态显隐）
      if (contentCol && descP) {
        const lineCount = fullDescText.split('\n').filter(Boolean).length;
        const needsExpand = fullDescText.length > 95 || lineCount > 2;
        let expBtn = contentCol.querySelector(':scope > .rrui-expand-desc-btn');
        if (needsExpand) {
          if (!expBtn) {
            expBtn = document.createElement('button');
            expBtn.type = 'button';
            expBtn.className = 'rrui-expand-desc-btn';
            expBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              const expanded = descP.classList.toggle('rrui-desc-expanded');
              expBtn.textContent = expanded ? '收起简介 ▴' : '展开简介 ▾';
            });
            descP.insertAdjacentElement('afterend', expBtn);
          }
          expBtn.textContent = descP.classList.contains('rrui-desc-expanded') ? '收起简介 ▴' : '展开简介 ▾';
        } else if (expBtn) {
          descP.classList.remove('rrui-desc-expanded');
          expBtn.remove();
        }

        // 6. 提取 Proton Drive（紫色高亮置顶）及其他外置网盘直达胶囊（随卡片切换实时同步）
        const urls = (meta && meta.extUrls) || extractUrlsFromText(fullDescText);
        const anchorEl = contentCol.querySelector(':scope > .rrui-expand-desc-btn') || descP;
        syncExtLinksRow(contentCol, anchorEl, 'afterend', urls);
      }
    });

    renderBlockedBanner(blockedCount);
    enhanceCreatorPage();
  }

  function makeBadge(text, extraClass, titleText) {
    const span = document.createElement('span');
    span.className = `rrui-badge${extraClass ? ` ${extraClass}` : ''}`;
    span.textContent = text;
    if (titleText) span.title = titleText;
    return span;
  }

  function renderBlockedBanner(blockedCount) {
    const gridWrap = document.querySelector('div.flex.w-full.mt-2:has(> div.grid)');
    if (!gridWrap || !isListPage()) {
      if (blockedBanner && blockedBanner.classList.contains('rrui-blocked-banner')) blockedBanner.remove();
      blockedBanner = null;
      return;
    }

    if (!blockedBanner || !blockedBanner.isConnected || !blockedBanner.classList.contains('rrui-blocked-banner')) {
      blockedBanner = document.createElement('div');
      blockedBanner.className = 'rrui-blocked-banner';
      gridWrap.insertAdjacentElement('beforebegin', blockedBanner);
    }

    document.documentElement.classList.toggle('rrui-show-blocked', blockShowFolded);
    blockedBanner.hidden = blockedCount === 0;
    if (blockedCount === 0) return;

    blockedBanner.innerHTML = '';
    const msg = document.createElement('span');
    msg.textContent = `已按本地屏蔽规则隐藏本页 ${blockedCount} 张卡片`;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = blockShowFolded ? '重新隐藏' : '临时透视';
    toggleBtn.addEventListener('click', () => {
      blockShowFolded = !blockShowFolded;
      renderBlockedBanner(blockedCount);
    });

    const manageBtn = document.createElement('button');
    manageBtn.type = 'button';
    manageBtn.textContent = '管理规则';
    manageBtn.addEventListener('click', openBlockDialog);

    actions.append(toggleBtn, manageBtn);
    blockedBanner.append(msg, actions);
  }

  async function quickDownloadCard(cardId, rawTitle, meta) {
    const safeName = String(rawTitle || cardId).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
    const mode = (!currentDetailPath() && new URL(location.href).searchParams.get('mode')) || '';
    const type = String((meta && meta.type) || mode || 'character').toLowerCase();

    let nonComm = false;
    try {
      const v = typeof GM_getValue === 'function' ? GM_getValue(NON_COMMERCIAL_KEY, null) : localStorage.getItem(NON_COMMERCIAL_KEY);
      nonComm = v === true || v === 'true';
    } catch (_) {
      nonComm = false;
    }

    const candidates = [];
    const pushFmt = (fmt, ext) => {
      const u = new URL(`/api/v1/download/${fmt}/${cardId}`, location.origin);
      u.searchParams.set('cors', 'true');
      if (nonComm) u.searchParams.set('non_commercial', 'true');
      candidates.push({ ext, fmt, url: u.href });
    };

    if (type === 'preset') {
      pushFmt('preset-risu-v1', 'risupreset');
      pushFmt('preset-st-chat', 'json');
    } else if (type === 'module') {
      pushFmt('module-v1', 'json');
      pushFmt('lorebook-v3', 'json');
    } else if (type === 'charx') {
      pushFmt('charx-v3', 'charx');
      pushFmt('png-v3', 'png');
      pushFmt('json-v3', 'json');
    } else {
      pushFmt('png-v3', 'png');
      pushFmt('charx-v3', 'charx');
      pushFmt('json-v3', 'json');
    }

    const dateStamp = formatYyMmDd();
    const ctrl = new AbortController();
    const ui = showDownloadProgressOverlay(`下载：${safeName}`, '正在连接服务器探测可用格式...', null, () => ctrl.abort());

    for (let i = 0; i < candidates.length; i += 1) {
      const c = candidates[i];
      if (ctrl.signal.aborted) {
        updateDownloadProgressOverlay(ui, `已取消：${safeName}`, '用户手动中止下载', 0, true);
        return;
      }
      try {
        updateDownloadProgressOverlay(ui, `下载：${safeName}`, `尝试格式 ${c.fmt} (${i + 1}/${candidates.length})...`, null);
        const resp = await fetch(c.url, { signal: ctrl.signal });
        if (!resp.ok) continue;

        const totalBytes = Number(resp.headers.get('content-length') || 0);
        let blob;
        if (resp.body && typeof resp.body.getReader === 'function') {
          const reader = resp.body.getReader();
          const chunks = [];
          let received = 0;
          const startedAt = performance.now();
          let lastUiTick = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.byteLength;
            const now = performance.now();
            if (now - lastUiTick > 100 || (totalBytes > 0 && received >= totalBytes)) {
              lastUiTick = now;
              const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
              const speedMb = (received / 1048576 / elapsedSec).toFixed(2);
              const recMb = (received / 1048576).toFixed(2);
              if (totalBytes > 0) {
                const totMb = (totalBytes / 1048576).toFixed(2);
                const pct = Math.min(100, Math.round((received / totalBytes) * 100));
                updateDownloadProgressOverlay(ui, `下载：${safeName}`, `${c.fmt} · ${recMb} / ${totMb} MB (${pct}%) · ${speedMb} MB/s`, pct / 100);
              } else {
                updateDownloadProgressOverlay(ui, `下载：${safeName}`, `${c.fmt} · 已接收 ${recMb} MB · ${speedMb} MB/s`, null);
              }
            }
          }
          blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'application/octet-stream' });
        } else {
          blob = await resp.blob();
        }

        const outFilename = `${safeName}_${dateStamp}.${c.ext}`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = outFilename;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);

        const cardPath = `/character/${cardId}`;
        const nowIso = new Date().toISOString();
        writeLocalDownloadMark(cardPath, nowIso);
        window.dispatchEvent(new CustomEvent('rrw:mark-downloaded', {
          detail: {
            author: (meta && meta.authorname) || '',
            autoAdd: true,
            descDigest: (meta && meta.desc) || '',
            download: (meta && meta.download) || '',
            downloadedAt: nowIso,
            path: cardPath,
            title: rawTitle || (meta && meta.name) || cardId,
            type: (meta && meta.type) || type || 'character',
          },
        }));
        updateDownloadProgressOverlay(ui, `下载完成：${outFilename}`, `格式 ${c.fmt} · ${(blob.size / 1048576).toFixed(2)} MB · 已自动标已下并入单`, 1, true);
        scheduleEnhancements();
        return;
      } catch (err) {
        if (ctrl.signal.aborted) {
          updateDownloadProgressOverlay(ui, `已取消：${safeName}`, '用户手动中止下载', 0, true);
          return;
        }
      }
    }
    updateDownloadProgressOverlay(ui, `下载失败：${safeName}`, '所有格式均不可直下，请点进详情页查看协议或格式限制', 0, true);
  }

  let dlProgressPop = null;
  let dlProgressHideTimer = null;

  function showDownloadProgressOverlay(titleText, metaText, ratio, onCancel) {
    if (dlProgressHideTimer) {
      clearTimeout(dlProgressHideTimer);
      dlProgressHideTimer = null;
    }
    if (!dlProgressPop || !dlProgressPop.isConnected) {
      dlProgressPop = document.createElement('div');
      dlProgressPop.className = 'rrui-dl-progress-pop';
      dlProgressPop.setAttribute('role', 'region');
      dlProgressPop.setAttribute('aria-label', '下载进度');
      if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
        dlProgressPop.setAttribute('popover', 'manual');
      }
      document.body.append(dlProgressPop);
    }
    dlProgressPop.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'rrui-dl-progress-head';
    const titleEl = document.createElement('div');
    titleEl.className = 'rrui-dl-progress-title';
    titleEl.textContent = titleText;
    head.append(titleEl);

    const bar = document.createElement('progress');
    bar.className = 'rrui-dl-progress-bar';
    bar.max = 1;
    if (typeof ratio === 'number') bar.value = ratio;
    else bar.removeAttribute('value');

    const metaEl = document.createElement('div');
    metaEl.className = 'rrui-dl-progress-meta';
    metaEl.textContent = metaText;

    const actions = document.createElement('div');
    actions.className = 'rrui-dl-progress-actions';
    if (typeof onCancel === 'function') {
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = '取消';
      cancelBtn.addEventListener('click', () => onCancel());
      actions.append(cancelBtn);
    }
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', () => hideDownloadProgressOverlay());
    actions.append(closeBtn);

    dlProgressPop.append(head, bar, metaEl, actions);
    dlProgressPop.hidden = false;
    if (typeof dlProgressPop.showPopover === 'function') {
      try { dlProgressPop.showPopover(); } catch (_) {}
    }
    return { bar, metaEl, titleEl };
  }

  function updateDownloadProgressOverlay(ui, titleText, metaText, ratio, autoHide = false) {
    if (!ui) return;
    ui.titleEl.textContent = titleText;
    ui.metaEl.textContent = metaText;
    if (typeof ratio === 'number') ui.bar.value = Math.max(0, Math.min(1, ratio));
    else ui.bar.removeAttribute('value');
    if (autoHide) {
      dlProgressHideTimer = setTimeout(() => hideDownloadProgressOverlay(), 4500);
    }
  }

  function hideDownloadProgressOverlay() {
    if (!dlProgressPop) return;
    if (typeof dlProgressPop.hidePopover === 'function') {
      try { dlProgressPop.hidePopover(); } catch (_) {}
    }
    dlProgressPop.hidden = true;
  }

  /* ==========================================================================
     7. 详情页增强：上传日/更新日志日 + Proton Drive 胶囊 + 高清封面灯箱 + 预览块复制
     （绝不替换 .prose 内部 Svelte {@html} 管理的子节点，保证 SPA 切换零残留）
     ========================================================================== */


  function parseRgbColorStr(str) {
    if (!str) return null;
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
  }

  function relativeLuminance(c) {
    const srgb = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  }

  function syncDetailInlineDarkContrast(scheme, scopeRoot) {
    if (scheme !== 'dark') {
      document.querySelectorAll('[data-rrui-dark-fixed="1"]').forEach((el) => {
        const orig = el.dataset.rruiOrigColor || '';
        const origPri = el.dataset.rruiOrigColorPri || '';
        if (orig) el.style.setProperty('color', orig, origPri);
        else el.style.removeProperty('color');
        delete el.dataset.rruiDarkFixed;
        delete el.dataset.rruiOrigColor;
        delete el.dataset.rruiOrigColorPri;
      });
      return;
    }

    const topCard = scopeRoot || document.querySelector('div.container div.border.rounded-t-md');
    if (!topCard) return;
    const descHost = topCard.querySelector('.my-4.flex.flex-col') || topCard;
    const candidates = descHost.querySelectorAll('.prose, .prose *, [style*="color"], font[color], p, h1, h2, h3, h4, span, a, li, blockquote, code, pre, td, th, summary');
    candidates.forEach((el) => {
      if (el.closest('.rrui-badge-row, .rrui-ext-links-row, .rrui-mute-author-btn')) return;
      const cs = getComputedStyle(el);
      const fg = parseRgbColorStr(cs.color);
      if (!fg || fg.a < 0.1 || relativeLuminance(fg) >= 0.16) return;

      let bg = null;
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const parsed = parseRgbColorStr(getComputedStyle(cur).backgroundColor);
        if (parsed && parsed.a > 0.2) {
          bg = parsed;
          break;
        }
        cur = cur.parentElement;
      }
      if (!bg) bg = { r: 17, g: 24, b: 39, a: 1 };
      if (relativeLuminance(bg) < 0.18) {
        if (!el.dataset.rruiDarkFixed) {
          el.dataset.rruiOrigColor = el.style.getPropertyValue('color') || '';
          el.dataset.rruiOrigColorPri = el.style.getPropertyPriority('color') || '';
          el.dataset.rruiDarkFixed = '1';
        }
        el.style.setProperty('color', 'var(--rrui-text)', 'important');
      }
    });
  }

  function currentDetailPath() {
    const p = location.pathname.replace(/\/$/, '');
    return /^\/(character|preset|module)\//.test(p) ? p : '';
  }

  function enhanceDetailPage() {
    const detailPath = currentDetailPath();
    if (!detailPath) return;

    const idMatch = detailPath.match(/\/(?:character|preset|module)\/([^/?#]+)/);
    const cardId = idMatch ? idMatch[1] : '';
    const meta = cardId ? cardMetaMap.get(cardId) : null;

    const topCard = document.querySelector('div.container div.border.rounded-t-md')
      || document.querySelector('div.container > div.border')
      || document.querySelector('div.container');
    if (topCard) {
      const heroImg = topCard.querySelector('img:not(.cc)');
      if (heroImg && heroImg.dataset.rruiImgOpt !== '1') {
        heroImg.dataset.rruiImgOpt = '1';
        heroImg.setAttribute('fetchpriority', 'high');
        heroImg.decoding = 'async';
        heroImg.style.cursor = 'zoom-in';
        heroImg.title = '点击查看完整未裁切封面原图';
        heroImg.addEventListener('click', () => {
          openLightbox(heroImg.currentSrc || heroImg.src, heroImg.alt || document.title);
        });
      }

      const heroWrap = heroImg && heroImg.parentElement;
      const detailTitleEl = topCard.querySelector('h1');
      const creatorLink = topCard.querySelector('a[href^="/creator/"]');
      const authorRow = (creatorLink && creatorLink.parentElement) || detailTitleEl;
      const prose = topCard.querySelector('.prose');
      const proseText = (prose && prose.textContent) || '';

      if ((heroImg || heroWrap) && detailPath) {
        syncImgDownloadedStrip(heroWrap, detailPath, {
          author: ((creatorLink && creatorLink.textContent) || '').replace(/^By\s+/i, '').trim(),
          descDigest: proseText.slice(0, 260),
          download: (meta && meta.download) || '',
          image: (heroImg && (heroImg.currentSrc || heroImg.src)) || '',
          path: detailPath,
          title: (detailTitleEl && detailTitleEl.textContent.trim()) || (meta && meta.name) || cardId,
          type: (meta && meta.type) || 'character',
        }, true, heroImg || null);
      }

      const domProtonUrls = extractProtonUrls(proseText);
      const domAssetMention = ASSET_MENTION_RE.test(`${(detailTitleEl && detailTitleEl.textContent) || ''} ${proseText}`);
      if (authorRow && (meta || domProtonUrls.length || domAssetMention)) {
        let badgeRow = authorRow.parentElement.querySelector(':scope > .rrui-badge-row');
        if (!badgeRow) {
          badgeRow = document.createElement('div');
          badgeRow.className = 'rrui-badge-row';
          authorRow.insertAdjacentElement('afterend', badgeRow);
        }
        buildMetaBadges(badgeRow, meta, domProtonUrls.length, domAssetMention);
      }

      if (prose && prose.parentElement) {
        const extUrls = (meta && meta.extUrls) || extractUrlsFromText(prose.textContent || '');
        syncExtLinksRow(prose.parentElement, prose, 'beforebegin', extUrls);
      }
      syncDetailInlineDarkContrast(resolveEffectiveScheme(readStoredTheme()), topCard);
    }

    document.querySelectorAll('div.container code.border.whitespace-pre').forEach((codeEl) => {
      if (codeEl.dataset.rruiCopyReady === '1') return;
      codeEl.dataset.rruiCopyReady = '1';
      const wrap = document.createElement('div');
      wrap.className = 'rrui-copy-code-wrap';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'rrui-btn';
      copyBtn.textContent = '📋 复制上方文本';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(codeEl.textContent || '');
          showToast('已复制到剪贴板');
        } catch (_) {
          showToast('复制失败，请手动选中复制');
        }
      });
      codeEl.insertAdjacentElement('afterend', wrap);
      wrap.append(copyBtn);
    });
  }

  /* ==========================================================================
     8. 原生 <dialog> 封面大图灯箱 & 黑名单规则管理面板
     ========================================================================== */

  function attachDialogLightDismissFallback(dlg) {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dlg.addEventListener('pointerdown', (e) => {
      pressedOutside = e.target === dlg && isOutside(e);
    });
    dlg.addEventListener('pointerup', (e) => {
      if (pressedOutside && e.target === dlg && isOutside(e)) dlg.close();
      pressedOutside = false;
    });
  }

  function openLightbox(src, titleText) {
    if (!src) return;
    if (!lightboxDialog || !lightboxDialog.isConnected) {
      lightboxDialog = document.createElement('dialog');
      lightboxDialog.className = 'rrui-modal rrui-modal--lightbox';
      lightboxDialog.setAttribute('closedby', 'any');
      lightboxDialog.setAttribute('aria-label', '封面原图预览');
      attachDialogLightDismissFallback(lightboxDialog);
      document.body.append(lightboxDialog);
    }

    lightboxDialog.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'rrui-modal-bar';

    const title = document.createElement('h1');
    title.className = 'rrui-modal-title';
    title.textContent = titleText || '封面原图';

    const btnGroup = document.createElement('div');
    btnGroup.style.display = 'flex';
    btnGroup.style.gap = '6px';

    const openRaw = document.createElement('a');
    openRaw.className = 'rrui-btn';
    openRaw.href = src;
    openRaw.target = '_blank';
    openRaw.rel = 'noopener noreferrer';
    openRaw.textContent = '新标签打开原图';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rrui-btn';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', () => lightboxDialog.close());

    btnGroup.append(openRaw, closeBtn);
    bar.append(title, btnGroup);

    const img = document.createElement('img');
    img.className = 'rrui-lightbox-img';
    img.src = src;
    img.alt = titleText || '';

    lightboxDialog.append(bar, img);
    if (!lightboxDialog.open) lightboxDialog.showModal();
  }

  function openBlockDialog() {
    blocklist = readBlocklist();
    if (!blockDialog || !blockDialog.isConnected) {
      blockDialog = document.createElement('dialog');
      blockDialog.className = 'rrui-modal';
      blockDialog.setAttribute('closedby', 'any');
      blockDialog.setAttribute('aria-labelledby', 'rrui-block-modal-title');
      attachDialogLightDismissFallback(blockDialog);
      document.body.append(blockDialog);
    }
    renderBlockDialogBody();
    if (!blockDialog.open) blockDialog.showModal();
  }

  function renderBlockDialogBody() {
    if (!blockDialog) return;
    blockDialog.innerHTML = '';

    const bar = document.createElement('div');
    bar.className = 'rrui-modal-bar';
    const title = document.createElement('h1');
    title.id = 'rrui-block-modal-title';
    title.className = 'rrui-modal-title';
    title.textContent = '🚫 本地黑名单屏蔽器（多标签页实时同步）';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rrui-btn';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', () => blockDialog.close());
    bar.append(title, closeBtn);
    blockDialog.append(bar);

    const sections = [
      { cat: 'authors', label: '屏蔽作者 (精确匹配 author)', placeholder: '输入作者名...' },
      { cat: 'tags', label: '屏蔽 Tag (命中任一即隐藏)', placeholder: '输入 Tag，如 NTR 或 male...' },
      { cat: 'keywords', label: '屏蔽标题/简介关键词 (不分大小写)', placeholder: '输入要屏蔽的词...' },
    ];

    sections.forEach((sec) => {
      const wrap = document.createElement('div');
      wrap.className = 'rrui-block-section';

      const lbl = document.createElement('div');
      lbl.style.font = '600 13px/1.3 system-ui, sans-serif';
      lbl.textContent = `${sec.label} (${(blocklist[sec.cat] || []).length})`;

      const formRow = document.createElement('form');
      formRow.style.display = 'flex';
      formRow.style.gap = '6px';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'rrui-dark-input';
      inp.placeholder = sec.placeholder;
      const addB = document.createElement('button');
      addB.type = 'submit';
      addB.className = 'rrui-btn rrui-btn--primary';
      addB.textContent = '添加';
      formRow.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!inp.value.trim()) return;
        addBlockItem(sec.cat, inp.value.trim());
        inp.value = '';
      });
      formRow.append(inp, addB);

      const chips = document.createElement('div');
      chips.className = 'rrui-block-chips';
      (blocklist[sec.cat] || []).forEach((val) => {
        const chip = document.createElement('span');
        chip.className = 'rrui-block-chip';
        chip.textContent = val;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.textContent = '×';
        rm.title = `移除 ${val}`;
        rm.addEventListener('click', () => removeBlockItem(sec.cat, val));
        chip.append(rm);
        chips.append(chip);
      });

      wrap.append(lbl, formRow, chips);
      blockDialog.append(wrap);
    });
  }

  /* ==========================================================================
     9. 无障碍地标、搜索框同步、下拉菜单关闭、键盘翻页与增强分页栏
     ========================================================================== */

  function ensureSkipLink() {
    if (skipLink && skipLink.isConnected) return;
    skipLink = document.createElement('a');
    skipLink.href = '#rrui-main-content';
    skipLink.className = 'rrui-skip-link';
    skipLink.textContent = '跳至主要内容';
    document.body.prepend(skipLink);
  }

  function enhanceLandmarksAndA11y() {
    const topBar = document.querySelector('div.bg-blue-700');
    if (topBar && !topBar.hasAttribute('role')) topBar.setAttribute('role', 'banner');
    const nav = topBar && topBar.querySelector('nav');
    if (nav && !nav.hasAttribute('aria-label')) nav.setAttribute('aria-label', '主导航');

    const mainWrap = document.querySelector('div.w-full.relative.flex-1');
    if (mainWrap) {
      if (!mainWrap.id) mainWrap.id = 'rrui-main-content';
      if (!mainWrap.hasAttribute('role')) mainWrap.setAttribute('role', 'main');
    }

    document.querySelectorAll('svg.lucide-icon').forEach((svg) => {
      if (!svg.hasAttribute('aria-hidden') && !svg.hasAttribute('aria-label')) {
        svg.setAttribute('aria-hidden', 'true');
      }
      const parentBtn = svg.closest('button');
      if (parentBtn && !(parentBtn.textContent || '').trim() && !parentBtn.hasAttribute('aria-label')) {
        if (svg.classList.contains('lucide-search')) parentBtn.setAttribute('aria-label', '搜索');
        else if (svg.classList.contains('lucide-arrow-left')) parentBtn.setAttribute('aria-label', '上一页');
        else if (svg.classList.contains('lucide-arrow-right')) parentBtn.setAttribute('aria-label', '下一页');
      }
    });

    document.querySelectorAll('[role="menu"][aria-labelledby="options-menu"]').forEach((menu) => {
      menu.removeAttribute('aria-labelledby');
      if (!menu.hasAttribute('aria-label')) {
        menu.setAttribute('aria-label', menu.closest('.group') ? '搜索标签建议' : '下载与操作选项');
      }
    });
  }

  function enhanceSearchBars() {
    const currentUrl = location.href;
    const urlChanged = currentUrl !== lastSyncedUrl;
    const queryFromUrl = new URL(currentUrl).searchParams.get('q') || '';

    document.querySelectorAll('input[placeholder="Search"]').forEach((searchInput) => {
      if (!(searchInput instanceof HTMLInputElement)) return;
      if (!searchInput.hasAttribute('aria-label')) {
        searchInput.setAttribute('aria-label', '搜索角色卡、预设或标签');
      }

      if (urlChanged && document.activeElement !== searchInput && searchInput.value !== queryFromUrl) {
        searchInput.value = queryFromUrl;
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      const wrapper = searchInput.parentElement;
      if (!wrapper) return;

      const dropdown = wrapper.querySelector('[role="menu"]');
      if (dropdown && !dropdown.dataset.rruiMenuHooked) {
        dropdown.dataset.rruiMenuHooked = '1';
        dropdown.addEventListener('click', (e) => {
          const item = e.target instanceof Element ? e.target.closest('button[role="menuitem"]') : null;
          if (!item) return;
          const tagVal = (item.textContent || '').trim();
          const existing = (new URL(location.href).searchParams.get('q') || '').trim();
          if (tagVal && (existing || e.shiftKey)) {
            e.preventDefault();
            e.stopPropagation();
            modifySearchToken(`tag:${tagVal}`, 'append');
          }
        }, true);
      }

      if (wrapper.dataset.rruiSearchEnhanced === '1') {
        updateClearButtonVisibility(searchInput);
        return;
      }
      wrapper.dataset.rruiSearchEnhanced = '1';

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'rrui-search-clear';
      clearBtn.textContent = '×';
      clearBtn.title = '清空搜索';
      clearBtn.setAttribute('aria-label', '清空搜索条件');
      clearBtn.hidden = !searchInput.value;

      clearBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        searchInput.value = '';
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        clearBtn.hidden = true;
        const url = new URL(location.href);
        if (url.searchParams.has('q')) {
          url.searchParams.delete('q');
          url.searchParams.delete('page');
          normalizeListQuery(url);
          spaNavigate(url.href);
        } else {
          searchInput.focus();
        }
      });

      searchInput.addEventListener('input', () => {
        clearBtn.hidden = !searchInput.value;
      });

      wrapper.append(clearBtn);
    });

    lastSyncedUrl = currentUrl;
  }

  function updateClearButtonVisibility(searchInput) {
    const clearBtn = searchInput.parentElement && searchInput.parentElement.querySelector('.rrui-search-clear');
    if (clearBtn) clearBtn.hidden = !searchInput.value;
  }

  function findOpenOptionsButton() {
    const menus = Array.from(document.querySelectorAll('button.relative > div[role="menu"]'));
    return menus[0] ? menus[0].parentElement : null;
  }

  function handleGlobalClick(event) {
    // 1. 代理处理 Tag 胶囊内部的 + / ! 按钮与 Shift/Alt 快捷组合键（动态从当前 <a> href 提取 Tag 名）
    const targetEl = event.target instanceof Element ? event.target : null;
    if (targetEl) {
      const miniBtn = targetEl.closest('button.rrui-tag-mini-btn');
      if (miniBtn) {
        const tagAnchor = miniBtn.closest('a[href*="/?q=tag%3A"], a[href*="/?q=tag:"]');
        const tagName = extractTagFromAnchor(tagAnchor);
        if (tagName) {
          event.preventDefault();
          event.stopPropagation();
          modifySearchToken(`tag:${tagName}`, miniBtn.dataset.rruiTagOp === 'exclude' ? 'exclude' : 'append');
          return;
        }
      }

      const tagAnchor = targetEl.closest('a[href*="/?q=tag%3A"], a[href*="/?q=tag:"]');
      if (tagAnchor && (event.shiftKey || event.altKey)) {
        const tagName = extractTagFromAnchor(tagAnchor);
        if (tagName) {
          event.preventDefault();
          event.stopPropagation();
          modifySearchToken(`tag:${tagName}`, event.altKey ? 'exclude' : 'append');
          return;
        }
      }
    }

    // 2. 点击菜单外部自动收起详情页 Options 下拉框
    const openOptionsBtn = findOpenOptionsButton();
    if (openOptionsBtn && event.target instanceof Node && !openOptionsBtn.contains(event.target)) {
      openOptionsBtn.click();
    }
  }

  function isEditableTarget(el) {
    if (!(el instanceof Element)) return false;
    return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function handleGlobalKeydown(event) {
    if (event.key === 'Escape') {
      const openOptionsBtn = findOpenOptionsButton();
      if (openOptionsBtn) {
        event.stopPropagation();
        openOptionsBtn.click();
        openOptionsBtn.focus();
      }
      return;
    }

    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (isEditableTarget(event.target)) return;

    if (event.key === '/') {
      const visibleSearch = Array.from(document.querySelectorAll('input[placeholder="Search"]'))
        .find((el) => el.offsetParent !== null);
      if (visibleSearch) {
        event.preventDefault();
        visibleSearch.focus();
        visibleSearch.select();
      }
      return;
    }

    if (!isListPage()) return;
    if (event.key === 'ArrowLeft') {
      const p = currentPage();
      if (p > 1) {
        event.preventDefault();
        goToPage(p - 1);
      }
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToPage(currentPage() + 1);
    }
  }

  function renderPager() {
    const nativePager = findNativePager();
    if (!nativePager || !isListPage()) {
      if (pagerNav && pagerNav.classList.contains('rrui-pager-nav')) pagerNav.remove();
      pagerNav = null;
      pagerForm = null;
      document.querySelectorAll('.rrui-native-hidden').forEach((node) => node.classList.remove('rrui-native-hidden'));
      return;
    }

    nativePager.classList.add('rrui-native-hidden');
    if (!pagerNav || !pagerNav.isConnected || !pagerNav.classList.contains('rrui-pager-nav')) {
      pagerNav = document.createElement('nav');
      pagerNav.className = 'rrui-pager-nav';
      pagerNav.setAttribute('aria-label', '分页导航');

      pagerForm = document.createElement('form');
      pagerForm.className = 'rrui-pager-form';
      pagerForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const inputNode = pagerForm.querySelector('input.rrui-page-input');
        goToPage(Number(inputNode && inputNode.value));
      });
      pagerNav.append(pagerForm);
      nativePager.insertAdjacentElement('afterend', pagerNav);
    } else if (pagerNav.previousElementSibling !== nativePager) {
      nativePager.insertAdjacentElement('afterend', pagerNav);
    }

    const page = currentPage();
    const stateKey = `${page}:${location.search}`;
    if (pagerNav.dataset.rruiState === stateKey) return;
    pagerNav.dataset.rruiState = stateKey;

    pagerForm.innerHTML = '';
    pagerForm.append(
      pagerButton('首页', () => goToPage(1), page <= 1, '第 1 页'),
      pagerButton('-10', () => goToPage(page - 10), page <= 1, '向前 10 页'),
      pagerButton('上一页', () => goToPage(page - 1), page <= 1, '上一页'),
      ...pageButtons(page),
      pagerButton('下一页', () => goToPage(page + 1), false, '下一页'),
      pagerButton('+10', () => goToPage(page + 10), false, '向后 10 页'),
      jumpRow(page)
    );
  }

  function pageButtons(page) {
    const nodes = [];
    const start = Math.max(1, page - 2);
    const end = page + 2;

    if (start > 1) nodes.push(labelNode('…', true));

    for (let n = start; n <= end; n += 1) {
      const isCurrent = n === page;
      const node = pagerButton(String(n), () => {
        if (!isCurrent) goToPage(n);
      }, false, `第 ${n} 页`);
      if (isCurrent) node.setAttribute('aria-current', 'page');
      nodes.push(node);
    }

    nodes.push(labelNode('…', true));
    return nodes;
  }

  function jumpRow(page) {
    const node = document.createElement('div');
    node.className = 'rrui-jump-row';
    const pageInput = createPageInput(page);
    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.textContent = '跳转';
    node.append(labelNode('第'), pageInput, labelNode('页'), submitBtn);
    return node;
  }

  function findNativePager() {
    return Array.from(document.querySelectorAll('div.mt-4.w-full.flex.justify-center.items-center'))
      .find((node) => node.querySelectorAll('button').length >= 2 && /^\d+$/.test((node.textContent || '').trim()));
  }

  function isListPage() {
    return location.pathname === '/' || location.pathname === '';
  }

  function currentPage() {
    const page = Number(new URL(location.href).searchParams.get('page') || 1);
    return Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  }

  function goToPage(page) {
    if (!Number.isFinite(page)) return;
    const nextPage = Math.max(1, Math.floor(page));
    const url = new URL(location.href);
    if (!url.searchParams.has('sort') || url.searchParams.get('sort') === 'recommended') {
      url.searchParams.set('sort', '');
    }
    url.searchParams.set('page', String(nextPage));
    normalizeListQuery(url);
    spaNavigate(url.href);
  }

  function normalizeListQuery(url) {
    const page = Number(url.searchParams.get('page') || 1);
    if ((url.searchParams.get('sort') || '') === 'recommended' && Number.isFinite(page) && page > 1) {
      url.searchParams.set('sort', '');
    }

    const original = new URLSearchParams(url.search);
    const ordered = new URLSearchParams();
    ['sort', 'mode', 'page', 'nsfw', 'q'].forEach((key) => {
      if (original.has(key)) ordered.set(key, original.get(key) || '');
    });
    original.forEach((value, key) => {
      if (!['sort', 'mode', 'page', 'nsfw', 'q'].includes(key)) ordered.append(key, value);
    });
    url.search = ordered.toString();
  }

  function pagerButton(text, onClick, disabled, ariaLabel) {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = text;
    node.disabled = Boolean(disabled);
    if (ariaLabel) node.setAttribute('aria-label', ariaLabel);
    node.addEventListener('click', onClick);
    return node;
  }

  function createPageInput(page) {
    const node = document.createElement('input');
    node.type = 'number';
    node.className = 'rrui-page-input';
    node.min = '1';
    node.step = '1';
    node.inputMode = 'numeric';
    node.value = String(page);
    node.setAttribute('aria-label', '跳转页码');
    if (typeof CSS === 'undefined' || !CSS.supports('field-sizing', 'content')) {
      resizePageInputFallback(node);
      node.addEventListener('input', () => resizePageInputFallback(node));
    }
    return node;
  }

  function resizePageInputFallback(node) {
    const digits = Math.max(1, String(node.value || '').length);
    node.style.width = `${Math.min(120, Math.max(48, 28 + digits * 9))}px`;
  }

  function labelNode(text, ariaHidden) {
    const node = document.createElement('span');
    node.className = 'rrui-page-label';
    node.textContent = text;
    if (ariaHidden) node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function ensureScrollControls() {
    if (scrollControls && scrollControls.isConnected) return;
    scrollControls = document.createElement('div');
    scrollControls.className = 'rrui-scroll-controls';
    scrollControls.append(
      createScrollButton('↑', '回到顶部', () => scrollToEdge('top')),
      createScrollButton('↓', '回到底部', () => scrollToEdge('bottom'))
    );
    document.body.append(scrollControls);
  }

  function createScrollButton(text, titleText, onClick) {
    const node = pagerButton(text, onClick, false, titleText);
    node.title = titleText;
    return node;
  }

  function scrollToEdge(edge) {
    const height = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      top: edge === 'top' ? 0 : height,
    });
  }

  function scheduleScrollControls() {
    if (scrollScheduled) return;
    scrollScheduled = true;
    requestAnimationFrame(() => {
      scrollScheduled = false;
      updateScrollControls();
    });
  }

  function updateScrollControls() {
    if (!scrollControls) return;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const up = scrollControls.children[0];
    const down = scrollControls.children[1];

    const hideAll = maxScroll <= 8;
    const hideUp = scrollTop <= 8;
    const hideDown = scrollTop >= maxScroll - 8;

    if ((hideAll || hideUp) && document.activeElement === up) blurHiddenScrollButton();
    else if ((hideAll || hideDown) && document.activeElement === down) blurHiddenScrollButton();

    scrollControls.hidden = hideAll;
    up.hidden = hideUp;
    down.hidden = hideDown;
  }

  function blurHiddenScrollButton() {
    const main = document.getElementById('rrui-main-content');
    if (main) {
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }

  function runEnhancements() {
    if (!hydrationCompleted) return;
    ensureTopNavControls();
    enhanceLandmarksAndA11y();
    enhanceSortBar();
    renderActiveQueryBar();
    enhanceSearchBars();
    enhanceCardsAndTags();
    renderPager();
  }

  function scheduleEnhancements() {
    if (!hydrationCompleted || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      runEnhancements();
      scheduleScrollControls();
    });
  }

  function observe() {
    new MutationObserver((mutations) => {
      const hasRelevantChange = mutations.some((m) => {
        const target = m.target;
        if (!(target instanceof Element)) return true;
        if (pagerNav && pagerNav.contains(target)) return false;
        if (scrollControls && scrollControls.contains(target)) return false;
        if (sortGroup && sortGroup.contains(target)) return false;
        if (queryBar && queryBar.contains(target)) return false;
        if (blockedBanner && blockedBanner.contains(target)) return false;
        if (creatorToolbar && creatorToolbar.contains(target)) return false;
        if (lightboxDialog && lightboxDialog.contains(target)) return false;
        if (blockDialog && blockDialog.contains(target)) return false;
        return true;
      });
      if (hasRelevantChange) scheduleEnhancements();
    }).observe(document.body, { childList: true, subtree: true });
  }

  function patchHistory() {
    // 只读监听 SvelteKit 路由变更，绝不篡改 SvelteKit 传入 history.pushState/replaceState 的 URL 对象参数
    ['pushState', 'replaceState'].forEach((method) => {
      const original = history[method];
      history[method] = function patchedHistoryMethod() {
        const result = original.apply(this, arguments);
        scheduleEnhancements();
        return result;
      };
    });
  }
})();
