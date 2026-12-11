// ==UserScript==
// @name         RisuRealm Suite (UI Plus + 心愿单二合一极速版)
// @namespace    https://realm.risuai.net/
// @version      3.0.0
// @license      MIT
// @description  RisuRealm UI Plus 与心愿单同源二合一重构版（5~10x 性能提升）：封面零遮挡统一操作栏、已入库按钮紧邻爱心、浏览页单Tag省略+2行折叠展开、多卡片并发下载队列、心愿单封面/标题统一同页跳转+小窗/收起与双重滚动记忆、浏览页NSFW状态记忆、关注作者与分卷ZIP。启动自动无损迁移旧双脚本数据。
// @description:en Unified RisuRealm UI Plus & Wishlist v3.0 (5-10x faster): zero cover occlusion, unified action bar, 2-line tag clamp, multi-card concurrent download queue, minimized floating wishlist + scroll memory, persistent NSFW state, author follow & multi-volume ZIP.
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
  const ALL_KEYS = [
    'rrw:wishlist:v1',
    'rrw:dl_marks:v1',
    'rrw:noncommercial:v1',
    'rrw:sort:v1',
    'rrw:followed_authors:v1',
    'rrw:desktop_layout:v1',
    'rrui:color-scheme:v2',
    'rrui:blocklist:v1',
    'rrs:nsfw_pref:v1',
  ];

  const memCache = new Map();
  const externalListeners = [];

  ALL_KEYS.forEach((k) => {
    let val = null;
    try {
      if (typeof GM_getValue === 'function') {
        const gm = GM_getValue(k, null);
        if (gm !== null && gm !== undefined) val = gm;
      }
    } catch {}
    if (val === null || val === undefined) {
      try {
        const ls = localStorage.getItem(k);
        if (ls !== null && ls !== undefined) {
          val = ls;
          if (typeof GM_setValue === 'function') {
            try { GM_setValue(k, ls); } catch {}
          }
        }
      } catch {}
    }
    if (val !== null && val !== undefined) memCache.set(k, val);
  });

  if (typeof GM_addValueChangeListener === 'function') {
    ALL_KEYS.forEach((k) => {
      try {
        GM_addValueChangeListener(k, (_name, _oldVal, newVal, remote) => {
          if (!remote) return;
          if (newVal === null || newVal === undefined) memCache.delete(k);
          else memCache.set(k, newVal);
          externalListeners.forEach((fn) => fn(k, newVal));
        });
      } catch {}
    });
  }

  window.addEventListener('storage', (e) => {
    if (!e.key || !ALL_KEYS.includes(e.key)) return;
    if (e.newValue === null) memCache.delete(e.key);
    else memCache.set(e.key, e.newValue);
    externalListeners.forEach((fn) => fn(e.key, e.newValue));
  });

  const pendingDiskWrites = new Map();
  let diskTimer = null;

  function flushDiskWrites() {
    if (diskTimer) {
      clearTimeout(diskTimer);
      diskTimer = null;
    }
    pendingDiskWrites.forEach((v, k) => {
      try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch {}
      try { localStorage.setItem(k, v); } catch {}
    });
    pendingDiskWrites.clear();
  }

  window.addEventListener('pagehide', flushDiskWrites);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushDiskWrites();
  });

  const RRS_PLATFORM = {
    mode: 'userscript',
    pageWin,
    enableMainWorldHooks: true,
    supportsSidePanel: false,
    addStyle(cssText) {
      if (typeof GM_addStyle === 'function') {
        try { GM_addStyle(cssText); return; } catch {}
      }
      const attach = () => {
        const s = document.createElement('style');
        s.dataset.rrsUi = '1';
        s.textContent = cssText;
        (document.head || document.documentElement).append(s);
      };
      if (document.head || document.documentElement) attach();
      else document.addEventListener('DOMContentLoaded', attach, { once: true });
    },
    getVal(key, fallback = null) {
      return memCache.has(key) ? memCache.get(key) : fallback;
    },
    syncMemCache(key, value) {
      if (value === null || value === undefined) memCache.delete(key);
      else memCache.set(key, value);
    },
    setBatch(entriesObj, immediate = false) {
      Object.entries(entriesObj || {}).forEach(([k, v]) => {
        memCache.set(k, v);
        pendingDiskWrites.set(k, v);
      });
      if (immediate) flushDiskWrites();
      else if (!diskTimer) diskTimer = setTimeout(flushDiskWrites, 120);
    },
    setVal(key, value, immediate = false) {
      memCache.set(key, value);
      pendingDiskWrites.set(key, value);
      if (immediate) {
        flushDiskWrites();
      } else if (!diskTimer) {
        diskTimer = setTimeout(flushDiskWrites, 120);
      }
    },
    onExternalChange(cb) {
      externalListeners.push(cb);
    },
  };

/* RisuRealm Suite v3.0.0 — Shared Single-Source Core Engine */
globalThis.bootRisuRealmSuite = function bootRisuRealmSuite(RRS_PLATFORM) {
  'use strict';

  const IS_SIDEPANEL = RRS_PLATFORM.mode === 'mv3-sidepanel';
  const pageWin = RRS_PLATFORM.pageWin || window;
  const INSTANCE_OWNER_TOKEN = `3.0.0:${RRS_PLATFORM.mode || 'core'}:${Math.random().toString(36).slice(2, 8)}`;
  let abortedByCoexistence = false;

  if (!IS_SIDEPANEL) {
    if (
      document.readyState !== 'loading'
      && document.documentElement
      && document.documentElement.dataset.risurealmSuiteActive
    ) {
      return null;
    }
    if (window.__RisuRealmSuiteV3 || (pageWin && pageWin.__RisuRealmSuiteV3)) return null;
    window.__RisuRealmSuiteV3 = '3.0.0';
    window.__RisuRealmUiPlus = true;
    window.__RisuRealmUiPlusV2 = true;
    window.__RisuRealmUiPlusV22 = true;
    try {
      pageWin.__RisuRealmSuiteV3 = '3.0.0';
      pageWin.__RisuRealmUiPlus = true;
      pageWin.__RisuRealmUiPlusV2 = true;
      pageWin.__RisuRealmUiPlusV22 = true;
    } catch {}
    if (document.readyState !== 'loading' && document.documentElement) {
      document.documentElement.dataset.risurealmSuiteActive = '3.0.0';
      document.documentElement.dataset.risurealmSuiteOwner = INSTANCE_OWNER_TOKEN;
    }
  } else {
    document.documentElement.dataset.rrsSidepanel = '1';
  }

  const STORAGE_KEY = 'rrw:wishlist:v1';
  const DL_MARKS_KEY = 'rrw:dl_marks:v1';
  const NON_COMMERCIAL_KEY = 'rrw:noncommercial:v1';
  const SORT_PREF_KEY = 'rrw:sort:v1';
  const FOLLOWED_AUTHORS_KEY = 'rrw:followed_authors:v1';
  const DESKTOP_LAYOUT_KEY = 'rrw:desktop_layout:v1';
  const THEME_STORAGE_KEY = 'rrui:color-scheme:v2';
  const BLOCKLIST_KEY = 'rrui:blocklist:v1';
  const NSFW_PREF_KEY = 'rrs:nsfw_pref:v1';
  const PANEL_SESSION_KEY = 'rrs:panel_session:v1';
  const BROWSE_SCROLL_MAP_KEY = 'rrs:browse_scroll_map:v1';

  const ASSET_MENTION_RE = /\bassets?\b|\bassert\b|에셋(?:이)?/i;
  const BROADCAST_CHANNEL_NAME = 'rrs:sync:v3';
  const TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `rrs-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const MAX_ZIP_VOLUME_BYTES = 450 * 1024 * 1024;
  const DIRECT_SAVE_SINGLE_FILE_BYTES = 320 * 1024 * 1024;
  const BATCH_DELAY_MIN_MS = 1500;
  const BATCH_DELAY_JITTER_MS = 1000;
  const FORMAT_FALLBACK_DELAY_MS = 400;
  const UPDATE_CHECK_DELAY_MIN_MS = 320;
  const UPDATE_CHECK_JITTER_MS = 260;

  const CARD_SELECTOR = 'a[href^="/character/"].border.flex, a[href^="/preset/"].border.flex, a[href^="/module/"].border.flex';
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

  function baseOrigin() {
    if (location.origin && /^https?:\/\//i.test(location.origin) && location.hostname.includes('risuai')) {
      return location.origin;
    }
    return 'https://realm.risuai.net';
  }

  const cardMetaMap = new Map();
  window.__RisuRealmMetaCache = cardMetaMap;
  try { pageWin.__RisuRealmMetaCache = cardMetaMap; } catch {}

  let activeThemeMode = null;
  let blockVersion = 1;
  let blockShowFolded = false;
  let creatorSortMode = 'default';
  let creatorFilterText = '';
  let hydrationCompleted = IS_SIDEPANEL;

  let pagerNav = null;
  let pagerForm = null;
  let scrollControls = null;
  let themeButton = null;
  let blockNavButton = null;
  let sortGroup = null;
  let nsfwQuickBtn = null;
  let queryBar = null;
  let blockedBanner = null;
  let creatorToolbar = null;
  let lightboxDialog = null;
  let blockDialog = null;
  let scheduled = false;
  let scrollScheduled = false;
  let tagMeasureScheduled = false;
  let lastSyncedUrl = '';
  let toastTimer = null;
  let lastCheckedDarkDetailKey = '';
  let nsfwLastRedirectTarget = '';
  let nsfwLastRedirectAt = 0;
  let scrollRestoreLockUntil = 0;
  let inPopstateGuardUntil = 0;
  let navGeneration = 0;
  let navFallbackTimer1 = null;
  let navFallbackTimer2 = null;

  function cancelPendingSpaFallback() {
    navGeneration += 1;
    if (navFallbackTimer1) {
      clearTimeout(navFallbackTimer1);
      navFallbackTimer1 = null;
    }
    if (navFallbackTimer2) {
      clearTimeout(navFallbackTimer2);
      navFallbackTimer2 = null;
    }
  }

  let filterEnabled = false;
  let panelFilter = 'all';
  let tagFilterMode = 'any';
  let tagExpanded = false;
  let ioDrawerOpen = false;
  let mobileControlsExpanded = false;
  let desktopControlsExpanded = false;
  let importMergeMode = 'merge';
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
  let batchTagPanelOpen = false;
  let checkingAuthors = false;
  let downloadProgressState = null;
  let panelDisplayMode = 'closed';
  let lastVisitedWishlistPath = '';
  let lastVisitedWishlistTitle = '';
  let listRenderGeneration = 0;
  let searchDebounceTimer = null;

  const selectedPaths = new Set();
  const selectedTags = new Set();
  const renderedRowMap = new Map();
  const dirtyTagClampCards = new Set();

  let toolbar = null;
  let dialog = null;
  let dialogContent = null;
  let dialogStatusNode = null;
  let dialogProgressNode = null;
  let dialogProgressBar = null;
  let dialogProgressMetaLeft = null;
  let dialogProgressMetaRight = null;
  let controlsFoldNode = null;
  let controlsActionsNode = null;
  let controlsFilterSlot = null;
  let desktopQuickBarNode = null;
  let headerSearchSlot = null;
  let searchInputNode = null;
  let miniDockNode = null;
  let collapsedPillNode = null;
  let broadcastChannel = null;
  let gridResizeObserver = null;

  let state = { version: 2, items: Object.create(null) };
  let blocklist = { authors: [], keywords: [], tags: [] };
  let blockAuthorSet = new Set();
  let blockTagSet = new Set();
  let blockKeywordsLower = [];
  let followedAuthors = {};
  let desktopLayoutMode = 'masonry';
  let nonCommercialDownload = false;
  let sortPref = { by: 'added', dir: 'desc' };
  let nsfwPref = null;

  let storeFlushTimer = null;
  let storeDirty = false;
  // Per-path dirty journal prevents external storage updates from clobbering un-flushed <150ms local edits ([P1] #4)
  const pendingItemJournal = new Map();

  const combinedCss = `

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


    .rrw-card,
    .rrw-detail-card {
      position: relative !important;
    }

    .rrw-heart,
    .rrw-detail-button {
      align-items: center;
      appearance: none;
      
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


    /* ==========================================================================
       RisuRealm Suite v3.0.0 — Unified Action Cluster, 2-Line Clamped Tags,
       Multi-Task Concurrent Download Tray, Minimized Dock & Content-Visibility
       ========================================================================== */

    .rrui-card-tools,
    .rrui-img-dl-strip,
    .rrui-detail-dl-strip,
    .rrw-page-dl-strip,
    .rrw-heart,
    .rrw-detail-button,
    .rrw-card-corner-badges {
      display: none !important;
    }

    /* SSR split sibling column sync for blocklist & wishlist filter ([P2] #8.3) */
    a.rrui-blocked-card + div.ml-4[data-rrs-owner-path] {
      display: none !important;
    }

    html.rrui-show-blocked a.rrui-blocked-card + div.ml-4[data-rrs-owner-path] {
      display: block !important;
      opacity: 0.38;
    }

    html.rrw-filtering a.rrw-card:not([data-rrw-saved="1"]) + div.ml-4[data-rrs-owner-path] {
      display: none !important;
    }

    .rrs-card-col {
      flex: 1 1 0% !important;
      margin-top: 0 !important;
      min-inline-size: 0 !important;
    }

    .rrs-detail-col {
      flex: 1 1 0% !important;
      min-inline-size: 0 !important;
    }

    /* Legacy v2.5.2 Wishlist DOM neutralization if user forgot to disable old script */
    .rrw-toolbar:not([data-rrs-ui="1"]),
    .rrw-heart:not([data-rrs-ui="1"]),
    .rrw-card-corner-badges:not([data-rrs-ui="1"]),
    .rrw-card-dl-strip:not([data-rrs-ui="1"]),
    .rrw-detail-btn:not([data-rrs-ui="1"]),
    .rrw-follow-inline:not([data-rrs-ui="1"]),
    dialog.rrw-dialog:not([data-rrs-ui="1"]) {
      display: none !important;
    }

    .rrs-card-actions {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      inline-size: 100%;
      justify-content: flex-end;
      margin: 0 0 6px 0;
      position: relative;
      z-index: 6;
    }

    .rrs-act-btn,
    .rrs-act-dlmark,
    .rrs-act-heart,
    .rrs-detail-btn,
    .rrs-detail-dlmark,
    .rrs-detail-heart {
      align-items: center;
      appearance: none;
      background: var(--rrui-surface-elevated, #f1f5f9);
      border: 1px solid var(--rrui-border-strong, #cbd5e1);
      border-radius: 999px;
      color: var(--rrui-text, #0f172a);
      cursor: pointer;
      display: inline-flex;
      font: 700 12px/1 system-ui, -apple-system, sans-serif;
      gap: 4px;
      justify-content: center;
      min-block-size: 28px;
      padding: 0 9px;
      transition: background-color 100ms ease, border-color 100ms ease, transform 100ms ease;
      user-select: none;
      white-space: nowrap;
    }

    .rrs-act-btn {
      min-inline-size: 28px;
      padding: 0;
    }

    .rrs-act-heart {
      font-size: 15px;
      min-inline-size: 30px;
      padding: 0 7px;
    }

    .rrs-act-btn[hidden],
    .rrs-detail-btn[hidden] {
      display: none !important;
    }

    @media (pointer: coarse) {
      .rrs-act-btn,
      .rrs-act-dlmark,
      .rrs-act-heart {
        min-block-size: 34px;
      }
      .rrs-act-btn {
        min-inline-size: 34px;
      }
      .rrs-act-heart {
        min-inline-size: 36px;
      }
    }

    .rrs-act-btn:hover,
    .rrs-act-dlmark:hover,
    .rrs-detail-btn:hover,
    .rrs-detail-dlmark:hover {
      background: var(--rrui-surface-muted, #e2e8f0);
      border-color: var(--rrui-primary, #2563eb);
    }

    .rrs-act-dlmark[data-downloaded="1"],
    .rrs-detail-dlmark[data-downloaded="1"] {
      background: #065f46 !important;
      border-color: #10b981 !important;
      color: #ecfdf5 !important;
    }

    .rrs-act-heart[aria-pressed="true"],
    .rrs-detail-heart[aria-pressed="true"] {
      background: #e11d48 !important;
      border-color: #fb7185 !important;
      color: #ffffff !important;
    }

    .rrs-pill-update {
      align-items: center;
      background: #d97706;
      border: 1px solid #fbbf24;
      border-radius: 999px;
      color: #ffffff;
      display: inline-flex;
      font: 700 11px/1 system-ui, sans-serif;
      min-block-size: 24px;
      padding: 0 8px;
      white-space: nowrap;
    }

    .rrs-detail-actions {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 4px 0;
    }

    .rrs-detail-btn,
    .rrs-detail-dlmark,
    .rrs-detail-heart {
      font-size: 13px;
      min-block-size: 34px;
      padding: 0 13px;
    }

    .rrs-tags-wrap {
      align-items: center;
      display: flex !important;
      flex-wrap: wrap !important;
      gap: 6px !important;
      inline-size: 100%;
      margin-top: 8px !important;
    }

    a.rrs-tag-pill {
      align-items: center;
      border: 1px solid var(--rrui-border, #cbd5e1);
      display: inline-flex !important;
      gap: 0;
      margin: 6px 6px 0 0 !important;
      max-inline-size: 100%;
      min-inline-size: 0;
      overflow: hidden;
      padding: 2px 0 2px 8px !important;
      text-decoration: none;
    }

    .rrs-tags-wrap > a.rrs-tag-pill {
      margin: 0 !important;
      max-inline-size: min(19ch, 100%);
    }

    .rrs-tag-label {
      display: block;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    a.rrs-tag-pill > .rrui-tag-actions {
      align-items: center;
      display: inline-flex;
      flex-shrink: 0;
      margin-inline-start: 5px;
    }

    .rrs-tags-wrap[data-rrs-collapsed="1"]:not([data-rrs-measuring="1"]) > a[data-rrs-tag-overflow="1"] {
      display: none !important;
    }

    .rrs-tags-more-btn {
      align-items: center;
      appearance: none;
      background: var(--rrui-surface-elevated, #f1f5f9);
      border: 1px dashed var(--rrui-border-strong, #94a3b8);
      border-radius: 999px;
      color: var(--rrui-primary, #2563eb);
      cursor: pointer;
      display: inline-flex;
      font: 700 11.5px/1.2 system-ui, sans-serif;
      margin-top: 6px;
      min-block-size: 24px;
      padding: 2px 10px;
    }

    .rrs-tags-more-btn[hidden] {
      display: none !important;
    }

    .rrs-tags-more-btn:hover {
      background: var(--rrui-surface-muted, #e2e8f0);
    }

    .rrs-tags-wrap > a:empty,
    div.grid > a.border.flex:empty {
      display: none !important;
    }

    #rrui-toast {
      background: rgba(15, 23, 42, 0.96);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 999px;
      bottom: max(74px, env(safe-area-inset-bottom, 0px));
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.4);
      color: #f8fafc;
      font: 600 12.5px/1.3 system-ui, -apple-system, sans-serif;
      inset: auto 0 max(74px, env(safe-area-inset-bottom, 0px)) 0;
      margin-inline: auto;
      max-inline-size: min(420px, calc(100dvw - 32px));
      padding: 8px 16px;
      pointer-events: none;
      position: fixed;
      text-align: center;
      inline-size: fit-content;
      z-index: 2147483646;
    }

    #rrui-toast:not(.is-open) {
      display: none !important;
    }

    .rrw-list:not(.is-masonry) .rrw-item {
      grid-template-columns: auto 72px minmax(0, 1fr) auto !important;
    }

    .rrw-list:not(.is-masonry) .rrw-thumb-col {
      align-items: stretch;
      flex-shrink: 0;
      inline-size: 72px !important;
    }

    .rrw-list:not(.is-masonry) .rrw-item-thumb,
    .rrw-list:not(.is-masonry) .rrw-item-thumb-placeholder {
      block-size: 72px !important;
      inline-size: 72px !important;
    }

    .rrw-dialog .rrw-thumb-dl-btn {
      box-sizing: border-box;
      font-size: 10.5px !important;
      inline-size: 100%;
      min-block-size: 24px !important;
      overflow: hidden;
      padding: 2px 4px !important;
      text-overflow: ellipsis;
    }

    .rrw-dialog .rrw-thumb-dl-btn[aria-pressed="true"] {
      background: #065f46 !important;
      border-color: #10b981 !important;
      color: #ecfdf5 !important;
    }

    .rrs-dl-tray {
      background: rgba(15, 23, 42, 0.97);
      border: 1px solid rgba(96, 165, 250, 0.45);
      border-radius: 14px;
      bottom: max(68px, env(safe-area-inset-bottom, 0px));
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.5);
      color: #f8fafc;
      font: 500 12.5px/1.4 system-ui, -apple-system, sans-serif;
      inset-inline-end: auto;
      inset-inline-start: 16px;
      inline-size: 340px;
      margin: 0;
      max-inline-size: calc(100dvw - 32px);
      padding: 10px 12px;
      position: fixed;
      top: auto;
      z-index: 2147483645;
    }

    .rrs-dl-tray[hidden] {
      display: none !important;
    }

    .rrs-dl-tray-head {
      align-items: center;
      border-bottom: 1px solid rgba(148, 163, 184, 0.22);
      display: flex;
      gap: 6px;
      justify-content: space-between;
      margin-bottom: 8px;
      padding-bottom: 6px;
    }

    .rrs-dl-tray-title {
      font-size: 12.5px;
      font-weight: 700;
    }

    .rrs-dl-tray-head-btns {
      display: inline-flex;
      gap: 5px;
    }

    .rrs-dl-tray-btn {
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 7px;
      color: #f8fafc;
      cursor: pointer;
      font: 600 11px/1.2 system-ui, sans-serif;
      padding: 3px 7px;
    }

    .rrs-dl-tray-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-block-size: min(44dvh, 300px);
      overflow-y: auto;
    }

    .rrs-dl-task {
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 10px;
      padding: 7px 9px;
    }

    .rrs-dl-task[data-status="done"] {
      border-color: rgba(52, 211, 153, 0.5);
    }

    .rrs-dl-task[data-status="error"],
    .rrs-dl-task[data-status="canceled"] {
      border-color: rgba(248, 113, 113, 0.5);
    }

    .rrs-dl-task-top {
      align-items: center;
      display: flex;
      gap: 6px;
      justify-content: space-between;
      margin-bottom: 4px;
    }

    .rrs-dl-task-name {
      flex: 1 1 0%;
      font-weight: 700;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrs-dl-task-meta {
      color: #94a3b8;
      font-size: 11px;
      margin-top: 3px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrs-mini-dock {
      background: #0f172a;
      block-size: min(430px, 60dvh);
      border: 1px solid rgba(244, 63, 94, 0.5);
      border-radius: 14px;
      bottom: max(68px, env(safe-area-inset-bottom, 0px));
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.55);
      color: #f8fafc;
      contain: layout style paint;
      display: flex;
      flex-direction: column;
      inline-size: min(344px, calc(100dvw - 24px));
      overflow: hidden;
      position: fixed;
      right: max(16px, env(safe-area-inset-right, 0px));
      z-index: 2147483641;
    }

    .rrs-mini-dock[hidden],
    .rrs-collapsed-pill[hidden] {
      display: none !important;
    }

    .rrs-mini-head {
      align-items: center;
      background: #1e293b;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      gap: 6px;
      justify-content: space-between;
      padding: 8px 10px;
    }

    .rrs-mini-title {
      font: 700 12.5px/1.2 system-ui, sans-serif;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrs-mini-head-btns {
      display: inline-flex;
      flex-shrink: 0;
      gap: 5px;
    }

    .rrs-mini-btn {
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 999px;
      color: #f8fafc;
      cursor: pointer;
      font: 600 11.5px/1.1 system-ui, sans-serif;
      padding: 4px 9px;
    }

    .rrs-mini-btn--primary {
      background: #e11d48;
      border-color: #fb7185;
    }

    .rrs-mini-list {
      display: flex;
      flex: 1 1 0%;
      flex-direction: column;
      gap: 6px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 8px;
    }

    .rrs-mini-row {
      align-items: center;
      background: rgba(30, 41, 59, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 10px;
      color: inherit;
      cursor: pointer;
      display: flex;
      gap: 8px;
      padding: 6px 8px;
      text-decoration: none;
    }

    .rrs-mini-row:hover {
      background: rgba(51, 65, 85, 0.92);
    }

    .rrs-mini-row.is-last-visited {
      background: rgba(225, 29, 72, 0.22);
      border-color: #fb7185;
      box-shadow: 0 0 0 1px rgba(251, 113, 133, 0.45);
    }

    .rrs-mini-thumb {
      background: #334155;
      block-size: 40px;
      border-radius: 6px;
      flex-shrink: 0;
      inline-size: 40px;
      object-fit: cover;
    }

    .rrs-mini-info {
      flex: 1 1 0%;
      min-inline-size: 0;
    }

    .rrs-mini-item-title {
      font: 700 12px/1.25 system-ui, sans-serif;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrs-mini-item-meta {
      color: #94a3b8;
      font: 500 11px/1.2 system-ui, sans-serif;
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    html[data-rrs-mini-dock="1"] .rrui-scroll-controls {
      right: 372px !important;
    }

    .rrs-collapsed-pill {
      align-items: center;
      background: #0f172a;
      border: 1px solid #fb7185;
      border-radius: 999px;
      bottom: max(66px, env(safe-area-inset-bottom, 0px));
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      color: #ffffff;
      display: inline-flex;
      gap: 6px;
      left: max(12px, env(safe-area-inset-left, 0px));
      max-inline-size: calc(100dvw - 76px);
      padding: 6px 10px 6px 13px;
      position: fixed;
      right: auto;
      z-index: 2147483641;
    }

    .rrs-collapsed-restore {
      background: transparent;
      border: 0;
      color: #ffffff;
      cursor: pointer;
      font: 700 12px/1.2 system-ui, sans-serif;
      max-inline-size: min(240px, 68dvw);
      overflow: hidden;
      padding: 0;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .rrs-collapsed-close {
      background: rgba(255, 255, 255, 0.14);
      block-size: 22px;
      border: 0;
      border-radius: 999px;
      color: #cbd5e1;
      cursor: pointer;
      font: 700 12px/1 system-ui, sans-serif;
      inline-size: 22px;
      padding: 0;
    }

    .rrw-item.is-last-visited {
      border-color: #fb7185 !important;
      box-shadow: 0 0 0 2px rgba(244, 63, 94, 0.42) !important;
    }

    .rrw-item--deferred {
      contain-intrinsic-size: auto 260px auto 190px;
      content-visibility: auto;
    }

    @supports not (content-visibility: auto) {
      .rrw-item--deferred {
        contain: layout style paint;
      }
    }

    dialog.rrw-dialog:modal {
      overscroll-behavior: contain;
    }

    dialog.rrw-dialog::backdrop {
      overflow: hidden;
      overscroll-behavior: contain;
    }

    html[data-rrs-sidepanel="1"],
    html[data-rrs-sidepanel="1"] body {
      background: #0b1120;
      block-size: 100dvh;
      color: #f8fafc;
      margin: 0;
      overflow: hidden;
      padding: 0;
    }

    html[data-rrs-sidepanel="1"] dialog.rrw-dialog {
      block-size: 100dvh !important;
      border: 0;
      border-radius: 0;
      display: flex !important;
      inline-size: 100% !important;
      inset: 0 !important;
      margin: 0 !important;
      max-block-size: 100dvh !important;
      max-inline-size: 100% !important;
      position: fixed !important;
    }
    
  `;

  function injectStyle(text) {
    RRS_PLATFORM.addStyle(text);
  }

  function showToast(msg) {
    let toast = document.getElementById('rrui-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'rrui-toast';
      toast.dataset.rrsUi = '1';
      toast.setAttribute('popover', 'manual');
      document.body.append(toast);
    }
    toast.textContent = msg;
    toast.classList.add('is-open');
    if (typeof toast.showPopover === 'function') {
      try { toast.showPopover(); } catch {}
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-open');
      if (typeof toast.hidePopover === 'function') {
        try { toast.hidePopover(); } catch {}
      }
    }, 2200);
  }

  /* Fix [P1] #5 & #7: Resolve against baseOrigin() in Side Panel, and differentiate router-intercepted SPA clicks (3500ms budget) from unhandled clicks (60ms fallback) */
  function spaNavigate(targetHref, options = {}) {
    let next;
    try {
      next = new URL(targetHref, IS_SIDEPANEL ? baseOrigin() : location.href);
    } catch {
      if (!IS_SIDEPANEL) location.href = targetHref;
      return;
    }
    if (IS_SIDEPANEL) {
      RRS_PLATFORM.navigateHostTab(next.href);
      return;
    }
    recordCurrentBrowseScroll();
    cancelPendingSpaFallback();
    if (options.forceReload || next.origin !== location.origin) {
      if (options.replace) location.replace(next.href);
      else location.href = next.href;
      return;
    }
    if (next.href === location.href) return;

    const myNavGen = navGeneration;
    const beforeHref = location.href;
    const probe = document.createElement('a');
    probe.href = next.pathname + next.search + next.hash;
    probe.dataset.rrsUi = '1';
    probe.dataset.rrsInternalNav = '1';
    if (options.replace) probe.setAttribute('data-sveltekit-replacestate', '');
    probe.style.display = 'none';

    let routerIntercepted = false;
    probe.addEventListener('click', (ev) => {
      queueMicrotask(() => {
        routerIntercepted = ev.defaultPrevented;
      });
    });

    document.body.append(probe);
    probe.click();
    probe.remove();

    navFallbackTimer1 = setTimeout(() => {
      navFallbackTimer1 = null;
      if (navGeneration !== myNavGen) return;
      if (location.href !== beforeHref) {
        cancelPendingSpaFallback();
        return;
      }
      if (!routerIntercepted) {
        if (options.replace) location.replace(next.href);
        else location.href = next.href;
        return;
      }
      // SvelteKit router intercepted click and is fetching /__data.json — give real network 3.5s before hard fallback
      navFallbackTimer2 = setTimeout(() => {
        navFallbackTimer2 = null;
        if (navGeneration !== myNavGen) return;
        if (location.href === beforeHref) {
          if (options.replace) location.replace(next.href);
          else location.href = next.href;
        }
      }, 3400);
    }, 60);
  }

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
    if (!RRS_PLATFORM.enableMainWorldHooks) return;
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, 'download');
      if (!desc || !desc.set || !desc.get) return;
      Object.defineProperty(HTMLAnchorElement.prototype, 'download', {
        configurable: true,
        enumerable: desc.enumerable,
        get() { return desc.get.call(this); },
        set(val) {
          let nextVal = val;
          if (typeof val === 'string' && /_v2\.png$/i.test(val) && /\/api\/v1\/download\/png-v3\//i.test(this.href || '')) {
            nextVal = val.replace(/_v2\.png$/i, '.png');
          }
          desc.set.call(this, nextVal);
        },
      });
    } catch {}
  }

  function storeCardMeta(card) {
    if (!card || typeof card !== 'object' || !card.id) return;
    const desc = typeof card.desc === 'string' ? card.desc : '';
    const extUrls = extractUrlsFromText(desc);
    const protonUrls = extUrls.filter((u) => u.toLowerCase().includes('drive.proton.me'));
    const uploadDateInfo = decodeRealmEpochMinutes(card.date);
    const changelogDate = parseLatestChangelogDate(desc);
    cardMetaMap.set(card.id, {
      authorname: card.authorname || '',
      changelogDate,
      date: Number(card.date || 0),
      desc,
      download: card.download || '',
      downloadNum: parseDownloadCount(card.download),
      extUrls,
      hasAsset: Boolean(card.hasAsset),
      hasAssetMention: ASSET_MENTION_RE.test(`${card.name || ''} ${desc || ''}`),
      hasEmotion: Boolean(card.hasEmotion),
      haslore: Boolean(card.haslore),
      id: card.id,
      img: card.img || '',
      license: card.license || '',
      name: card.name || '',
      originalData: Boolean(card.originalData),
      protonUrls,
      tags: Array.isArray(card.tags) ? card.tags : [],
      type: card.type || 'character',
      uploadDateInfo,
    });
  }

  function notifyMetaUpdated() {
    if (!IS_SIDEPANEL && hydrationCompleted) scheduleEnhancements();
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
      } catch {
        return u.toLowerCase().includes('drive.proton.me');
      }
    });
  }



  /* Fix [P1] #3: Zero-eval / Zero-Function CSP-safe SvelteKit SSR literal tokenizer (works natively in MV3 Isolated World!) */
  function parseSvelteInlineLiteral(src) {
    let out = '';
    let i = 0;
    const n = src.length;
    while (i < n) {
      const ch = src[i];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let strContent = '';
        i += 1;
        while (i < n && src[i] !== quote) {
          if (src[i] === '\\' && i + 1 < n) {
            const esc = src[i + 1];
            if (esc === 'x' && i + 3 < n && /^[0-9a-fA-F]{2}$/.test(src.slice(i + 2, i + 4))) {
              strContent += '\\u00' + src.slice(i + 2, i + 4);
              i += 4;
              continue;
            }
            if (quote === "'" && esc === "'") {
              strContent += "'";
              i += 2;
              continue;
            }
            if (esc === '"') {
              strContent += '\\"';
              i += 2;
              continue;
            }
            strContent += '\\' + esc;
            i += 2;
            continue;
          }
          if (src[i] === '"') strContent += '\\"';
          else if (src.charCodeAt(i) < 0x20) {
            strContent += '\\u' + src.charCodeAt(i).toString(16).padStart(4, '0');
          } else {
            strContent += src[i];
          }
          i += 1;
        }
        i += 1;
        out += '"' + strContent + '"';
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let end = i + 1;
        while (end < n && /[\w$]/.test(src[end])) end += 1;
        const ident = src.slice(i, end);
        let look = end;
        while (look < n && /\s/.test(src[look])) look += 1;
        if (src[look] === ':') {
          out += '"' + ident + '"';
          i = end;
          continue;
        }
        if (ident === 'void') {
          let vEnd = look;
          while (vEnd < n && /[\d\s]/.test(src[vEnd])) vEnd += 1;
          out += 'null';
          i = vEnd;
          continue;
        }
        if (ident === 'undefined' || ident === 'NaN' || ident === 'Infinity') {
          out += 'null';
          i = end;
          continue;
        }
        out += ident;
        i = end;
        continue;
      }
      if (ch === '-' || ch === '+') {
        let signLook = i + 1;
        while (signLook < n && /\s/.test(src[signLook])) signLook += 1;
        if (
          src.slice(signLook, signLook + 8) === 'Infinity'
          && (signLook + 8 >= n || !/[\w$]/.test(src[signLook + 8]))
        ) {
          out += 'null';
          i = signLook + 8;
          continue;
        }
      }
      if (ch === '}' || ch === ']') {
        out = out.replace(/,\s*$/, '') + ch;
        i += 1;
        continue;
      }
      out += ch;
      i += 1;
    }
    return JSON.parse(out);
  }

  function parseSsrInlineCardData() {
    const scriptTexts = new Set(Array.isArray(RRS_PLATFORM.initialSsrScripts) ? RRS_PLATFORM.initialSsrScripts : []);
    document.querySelectorAll('script:not([src])').forEach((s) => {
      if (s.textContent) scriptTexts.add(s.textContent);
    });
    scriptTexts.forEach((text) => {
      if (!text.includes('__sveltekit_') || (!text.includes('cards:') && !text.includes('card:') && !text.includes('characterResult:'))) return;
      const startIdx = text.indexOf('data: [null,');
      const usesIdx = text.lastIndexOf('form:');
      if (startIdx === -1 || usesIdx === -1 || usesIdx <= startIdx) return;

      const snippet = text.slice(startIdx + 6, usesIdx).trim().replace(/,\s*$/, '');
      try {
        const parsed = parseSvelteInlineLiteral(snippet);
        if (Array.isArray(parsed)) {
          parsed.forEach((entry) => {
            const payload = entry && entry.data;
            if (!payload) return;
            if (Array.isArray(payload.cards)) payload.cards.forEach(storeCardMeta);
            if (payload.card) storeCardMeta(payload.card);
            if (Array.isArray(payload.characterResult)) payload.characterResult.forEach(storeCardMeta);
          });
        }
      } catch {}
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
    if (!RRS_PLATFORM.enableMainWorldHooks) return;
    const origFetch = pageWin.fetch;
    if (typeof origFetch !== 'function' || origFetch.__rruiHooked) return;
    const wrapped = async function rruiFetch(input) {
      const res = await origFetch.apply(this, arguments);
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.includes('/__data.json')) {
          res.clone().json().then(ingestSvelteDataJson).catch(() => {});
        }
      } catch {}
      return res;
    };
    wrapped.__rruiHooked = true;
    try { pageWin.fetch = wrapped; } catch {}
  }

  function rebuildBlocklistIndexes() {
    blockAuthorSet = new Set(blocklist.authors.map((a) => a.toLowerCase()));
    blockTagSet = new Set(blocklist.tags.map((t) => t.toLowerCase()));
    blockKeywordsLower = blocklist.keywords.map((k) => k.toLowerCase());
    blockVersion += 1;
  }

  function normalizeBlocklist(raw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try { parsed = JSON.parse(raw); } catch { parsed = null; }
    }
    const clean = (arr) => Array.from(new Set(
      (Array.isArray(arr) ? arr : []).map((s) => String(s || '').trim()).filter(Boolean)
    )).slice(0, 500);
    return {
      authors: clean(parsed && parsed.authors),
      keywords: clean(parsed && parsed.keywords),
      tags: clean(parsed && parsed.tags),
    };
  }

  function readBlocklist() {
    return normalizeBlocklist(RRS_PLATFORM.getVal(BLOCKLIST_KEY, null));
  }

  function writeBlocklist(next) {
    blocklist = normalizeBlocklist(next);
    rebuildBlocklistIndexes();
    const encoded = JSON.stringify(blocklist);
    RRS_PLATFORM.setVal(BLOCKLIST_KEY, encoded, true);
    broadcastUpdate('kv', BLOCKLIST_KEY, encoded);
    updateBlockNavButton();
    scheduleEnhancements();
  }

  function addBlockItem(category, value) {
    const v = String(value || '').trim();
    if (!v || !blocklist[category]) return;
    if (blocklist[category].some((x) => x.toLowerCase() === v.toLowerCase())) return;
    const next = { ...blocklist, [category]: [...blocklist[category], v] };
    writeBlocklist(next);
    showToast(`已屏蔽 ${category === 'authors' ? '作者' : category === 'tags' ? 'Tag' : '关键词'}: ${v}`);
  }

  function removeBlockItem(category, value) {
    if (!blocklist[category]) return;
    const next = { ...blocklist, [category]: blocklist[category].filter((x) => x !== value) };
    writeBlocklist(next);
  }

  function readStoredTheme() {
    if (activeThemeMode === 'light' || activeThemeMode === 'dark' || activeThemeMode === 'auto') {
      return activeThemeMode;
    }
    const val = RRS_PLATFORM.getVal(THEME_STORAGE_KEY, null);
    if (val === 'light' || val === 'dark' || val === 'auto') {
      activeThemeMode = val;
      return val;
    }
    activeThemeMode = 'auto';
    return 'auto';
  }

  function resolveEffectiveScheme(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  function applyThemeState(explicitMode) {
    const mode = explicitMode || readStoredTheme();
    const scheme = resolveEffectiveScheme(mode);
    const root = document.documentElement;
    if (root) {
      root.setAttribute('data-rrui-scheme', scheme);
      root.setAttribute('data-rrui-theme-mode', mode);
      root.style.colorScheme = scheme;
    }
    syncColorSchemeMetaInHead(scheme);
    if (hydrationCompleted && !IS_SIDEPANEL && currentDetailPath()) {
      lastCheckedDarkDetailKey = '';
      syncDetailInlineDarkContrast(scheme);
    }
  }

  function syncColorSchemeMetaInHead(explicitScheme) {
    if (!document.head) return;
    const scheme = explicitScheme || resolveEffectiveScheme(readStoredTheme());
    let meta = document.head.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      document.head.append(meta);
    }
    meta.content = scheme;
  }

  function writeStoredTheme(mode) {
    activeThemeMode = mode;
    RRS_PLATFORM.setVal(THEME_STORAGE_KEY, mode, true);
    applyThemeState(mode);
    updateThemeButtonLabel();
    broadcastUpdate('kv', THEME_STORAGE_KEY, mode);
  }

  function cycleTheme() {
    const cur = readStoredTheme();
    const next = cur === 'auto' ? 'dark' : (cur === 'dark' ? 'light' : 'auto');
    writeStoredTheme(next);
  }

  function ensureTopNavControls() {
    if (IS_SIDEPANEL) return;
    const navList = document.querySelector('nav ul.flex');
    if (!navList) return;

    if (!blockNavButton || !blockNavButton.isConnected) {
      const li = document.createElement('li');
      li.className = 'rrui-nav-item';
      li.dataset.rrsUi = '1';
      blockNavButton = document.createElement('button');
      blockNavButton.type = 'button';
      blockNavButton.className = 'rrui-nav-btn';
      blockNavButton.addEventListener('click', openBlockDialog);
      li.append(blockNavButton);
      navList.append(li);
    }

    if (!themeButton || !themeButton.isConnected) {
      const li = document.createElement('li');
      li.className = 'rrui-nav-item';
      li.dataset.rrsUi = '1';
      themeButton = document.createElement('button');
      themeButton.type = 'button';
      themeButton.className = 'rrui-nav-btn';
      themeButton.addEventListener('click', cycleTheme);
      li.append(themeButton);
      navList.append(li);
    }

    updateBlockNavButton();
    updateThemeButtonLabel();
  }

  function updateBlockNavButton() {
    if (!blockNavButton) return;
    const total = blocklist.authors.length + blocklist.tags.length + blocklist.keywords.length;
    blockNavButton.textContent = total > 0 ? `🚫 屏蔽(${total})` : '🚫 屏蔽';
    blockNavButton.title = '管理屏蔽的作者、Tag 与标题关键词';
  }

  function updateThemeButtonLabel() {
    if (!themeButton) return;
    const mode = readStoredTheme();
    const eff = resolveEffectiveScheme(mode);
    const labels = {
      auto: `🌓 自动(${eff === 'dark' ? '深' : '浅'})`,
      dark: '🌙 深色',
      light: '☀️ 浅色',
    };
    themeButton.textContent = labels[mode] || labels.auto;
  }

  /* ==========================================================================
     Fix #9 & [P1] #6: Browse Page NSFW / SFW Persistent State Memory
     ========================================================================== */

  function hasNsfwCookie() {
    return /(?:^|;\s*)nsfw=true(?:;|$)/.test(document.cookie || '');
  }

  function setNsfwCookie() {
    try {
      document.cookie = 'nsfw=true; path=/; max-age=31536000; SameSite=Lax';
    } catch {}
  }

  function readNsfwPref() {
    const raw = RRS_PLATFORM.getVal(NSFW_PREF_KEY, null);
    if (raw === true || raw === 'true') return true;
    if (raw === false || raw === 'false') return false;
    return null;
  }

  function writeNsfwPref(val) {
    nsfwPref = Boolean(val);
    const encoded = nsfwPref ? 'true' : 'false';
    RRS_PLATFORM.setVal(NSFW_PREF_KEY, encoded, true);
    if (nsfwPref) setNsfwCookie();
    broadcastUpdate('kv', NSFW_PREF_KEY, encoded);
  }

  function applyRememberedNsfwToUrl(urlObj) {
    if (!(urlObj instanceof URL)) return urlObj;
    if (urlObj.pathname !== '/') return urlObj;
    if (nsfwPref === true) {
      setNsfwCookie();
      urlObj.searchParams.set('nsfw', 'true');
    } else if (nsfwPref === false) {
      urlObj.searchParams.delete('nsfw');
    }
    return urlObj;
  }

  function enforceRememberedNsfwOnBrowseRoute() {
    if (IS_SIDEPANEL || !isListPage() || Date.now() < inPopstateGuardUntil) return false;
    const cur = new URL(location.href);
    const urlHasNsfw = cur.searchParams.get('nsfw') === 'true';
    if (urlHasNsfw) {
      // Clear loop guard immediately once URL has nsfw=true so subsequent SPA returns to / always re-restore!
      nsfwLastRedirectTarget = '';
      if (nsfwPref === null) writeNsfwPref(true);
      return false;
    }
    if (nsfwPref === true) {
      const hadCookie = hasNsfwCookie();
      setNsfwCookie();
      cur.searchParams.set('nsfw', 'true');
      normalizeListQuery(cur);
      const now = Date.now();
      if (nsfwLastRedirectTarget !== cur.href || now - nsfwLastRedirectAt > 700) {
        nsfwLastRedirectTarget = cur.href;
        nsfwLastRedirectAt = now;
        spaNavigate(cur.href, { forceReload: !hadCookie, replace: true });
        return true;
      }
    }
    return false;
  }

  function enhanceSortBar() {
    if (IS_SIDEPANEL) return;
    if (!isListPage()) {
      if (sortGroup) sortGroup.remove();
      sortGroup = null;
      if (nsfwQuickBtn) nsfwQuickBtn.remove();
      nsfwQuickBtn = null;
      return;
    }

    if (enforceRememberedNsfwOnBrowseRoute()) return;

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

    if (!nsfwQuickBtn || !nsfwQuickBtn.isConnected || !nsfwQuickBtn.classList.contains('rrui-nsfw-btn')) {
      nsfwQuickBtn = document.createElement('button');
      nsfwQuickBtn.type = 'button';
      nsfwQuickBtn.className = 'rrui-nsfw-btn';
      nsfwQuickBtn.dataset.rrsUi = '1';
      nsfwQuickBtn.addEventListener('click', () => {
        const cur = new URL(location.href);
        const currentlyOn = cur.searchParams.get('nsfw') === 'true' || nsfwPref === true;
        const turningOn = !currentlyOn;
        if (turningOn) {
          if (!hasNsfwCookie() && nsfwPref !== true) {
            if (!confirm('开启 NSFW 内容显示并记住状态？（需确认您所在地区法律允许浏览成人向内容）')) return;
          }
          setNsfwCookie();
          writeNsfwPref(true);
          cur.searchParams.set('nsfw', 'true');
        } else {
          writeNsfwPref(false);
          cur.searchParams.delete('nsfw');
        }
        cur.searchParams.delete('page');
        normalizeListQuery(cur);
        nsfwLastRedirectTarget = '';
        spaNavigate(cur.href, { forceReload: true });
      });
      filterRow.insertBefore(nsfwQuickBtn, divider);
    }
    const effectiveUrlNsfw = url.searchParams.get('nsfw') === 'true';
    nsfwQuickBtn.textContent = effectiveUrlNsfw ? '🔞 NSFW: 开(已记忆)' : '🛡️ SFW';
    nsfwQuickBtn.setAttribute('aria-pressed', String(effectiveUrlNsfw));
    nsfwQuickBtn.title = effectiveUrlNsfw ? '当前显示 NSFW（状态已自动记忆），点击切回 SFW' : '当前仅显示 SFW（状态已记忆），点击开启 NSFW';

    if (!sortGroup || !sortGroup.isConnected || !sortGroup.classList.contains('rrui-sort-group')) {
      sortGroup = document.createElement('div');
      sortGroup.className = 'rrui-sort-group';
      sortGroup.dataset.rrsUi = '1';
      filterRow.insertBefore(sortGroup, divider);
    }

    const hasSortParam = url.searchParams.has('sort');
    const rawSort = url.searchParams.get('sort');
    const page = currentPage();
    const activeSort = !hasSortParam ? (page > 1 ? '' : 'recommended') : rawSort;
    const stateKey = `${activeSort}:${page}`;
    if (sortGroup.dataset.rruiSortState !== stateKey) {
      sortGroup.dataset.rruiSortState = stateKey;
      sortGroup.innerHTML = '';
      [
        { key: 'recommended', label: '推荐' },
        { key: '', label: '最新' },
        { key: 'trending', label: '趋势' },
        { key: 'downloads', label: '下载量' },
      ].forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rrui-sort-btn';
        btn.textContent = opt.label;
        btn.setAttribute('aria-pressed', String(activeSort === opt.key));
        btn.addEventListener('click', () => {
          const nextUrl = new URL(location.href);
          nextUrl.searchParams.set('sort', opt.key);
          nextUrl.searchParams.delete('page');
          applyRememberedNsfwToUrl(nextUrl);
          normalizeListQuery(nextUrl);
          spaNavigate(nextUrl.href);
        });
        sortGroup.append(btn);
      });
    }

    let extSearchGrp = filterRow.querySelector(':scope > .rrui-ext-search-group');
    if (!extSearchGrp) {
      extSearchGrp = document.createElement('div');
      extSearchGrp.className = 'rrui-ext-search-group';
      extSearchGrp.dataset.rrsUi = '1';
      [
        { kw: 'asset', label: '🔎 搜 asset' },
        { kw: 'assert', label: '🔎 搜 assert' },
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
          if (curUrl.searchParams.get('nsfw') === 'true' || nsfwPref === true) {
            nextUrl.searchParams.set('nsfw', 'true');
          }
          nextUrl.searchParams.set('q', item.kw);
          normalizeListQuery(nextUrl);
          spaNavigate(nextUrl.href);
        });
        extSearchGrp.append(b);
      });
      filterRow.insertBefore(extSearchGrp, divider);
    }
  }

  /* ==========================================================================
     Shared Formatting, Dates & Conflict-Free Store Persistence ([P1] #4)
     ========================================================================== */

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
    const valid = Number.isNaN(d.getTime()) ? new Date() : d;
    return `${String(valid.getFullYear()).slice(-2)}_${String(valid.getMonth() + 1).padStart(2, '0')}_${String(valid.getDate()).padStart(2, '0')}`;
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

  function canonicalPath(href) {
    if (!href) return '';
    try {
      const u = new URL(href, baseOrigin());
      return u.pathname.replace(/\/+$/, '');
    } catch {
      return String(href).split(/[?#]/)[0].replace(/\/+$/, '');
    }
  }

  function typeFromPath(path) {
    const m = String(path || '').match(/^\/(character|preset|module)\//);
    return m ? m[1] : 'character';
  }

  function idFromPath(path) {
    const parts = String(path || '').split('/').filter(Boolean);
    return parts.length >= 2 ? parts[1] : '';
  }

  function currentDetailPath() {
    if (IS_SIDEPANEL) return '';
    const p = location.pathname.replace(/\/$/, '');
    return DETAIL_PATH_RE.test(p) ? p : '';
  }

  function shortDigest(str) {
    return String(str || '').replace(/\s+/g, ' ').trim().slice(0, 260);
  }

  function classifyRisuTypeToken(tok) {
    const r = String(tok || '').trim().toLowerCase();
    if (!r) return '';
    if (r === 'preset' || r.startsWith('preset-')) return 'preset';
    if (r === 'module' || r === 'lorebook' || r === 'risum' || r.startsWith('module-') || r.startsWith('lorebook-')) return 'module';
    if (r === 'charx' || r.startsWith('charx-')) return 'charx';
    if (r === 'character' || r === 'normal' || r.startsWith('png-') || r.startsWith('json-')) return 'character';
    return '';
  }

  function sanitizeTrustedDownloadUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) return '';
    try {
      const u = new URL(s, baseOrigin());
      if (u.protocol !== 'https:') return '';
      if (u.origin !== 'https://realm.risuai.net' && u.origin !== 'https://sv.risuai.xyz') return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function safeFileNameWithExt(rawName) {
    const s = String(rawName || '').trim();
    if (!s) return '';
    const m = s.match(/^(.*?)(\.(?:charx|png|risupreset|risum|json))$/i);
    if (m) {
      return `${safeFileName(m[1])}${m[2].toLowerCase()}`;
    }
    return safeFileName(s);
  }

  function normalizeItemType(type, downloadType, path) {
    const fromDl = classifyRisuTypeToken(downloadType);
    const fromType = classifyRisuTypeToken(type);
    if (fromDl && fromDl !== 'character') return fromDl;
    if (fromType && fromType !== 'character') return fromType;
    if (fromDl === 'character' || fromType === 'character') {
      const fromPath = typeFromPath(path);
      return fromPath !== 'character' ? fromPath : 'character';
    }
    return typeFromPath(path);
  }

  function normalizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < tags.length; i += 1) {
      const clean = String(tags[i] || '').replace(/^#+/, '').trim();
      if (!clean || clean.length > 60) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(clean);
      if (out.length >= 40) break;
    }
    return out;
  }

  function tagKey(tag) {
    return String(tag || '').trim().toLowerCase();
  }

  function normalizeSingleWishlistItem(key, item) {
    if (!item || typeof item !== 'object') return null;
    const path = canonicalPath(item.path || key || item.url || '');
    if (!DETAIL_PATH_RE.test(path)) return null;
    const protonUrls = Array.isArray(item.protonUrls) && item.protonUrls.length
      ? item.protonUrls.slice(0, 6)
      : Array.from(new Set([
          ...extractProtonUrls(item.descDigest || ''),
          ...extractProtonUrls(item.note || ''),
        ])).slice(0, 6);
    const rawDl = String(item.download || '').trim();
    const dlNum = Number(item.downloadNum || 0) || parseDownloadCount(rawDl);
    const origin = baseOrigin();
    return {
      addedAt: String(item.addedAt || new Date().toISOString()),
      author: String(item.author || ''),
      changelogDate: String(item.changelogDate || ''),
      descDigest: String(item.descDigest || ''),
      download: rawDl || formatDownloadShort('', dlNum),
      downloadedAt: String(item.downloadedAt || ''),
      downloadName: safeFileNameWithExt(item.downloadName || ''),
      downloadNum: dlNum,
      downloadType: String(item.downloadType || ''),
      downloadUrl: sanitizeTrustedDownloadUrl(item.downloadUrl || ''),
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
      url: `${origin}${path}`,
      userTags: normalizeTags(item.userTags || []),
    };
  }

  function normalizeStore(raw, legacyDlMarksRaw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try { parsed = JSON.parse(raw); } catch { parsed = null; }
    }
    const storeVersion = Number(parsed && typeof parsed === 'object' ? parsed.version : 0) || 0;
    const rawItems = parsed && typeof parsed === 'object' && parsed.items && typeof parsed.items === 'object'
      ? parsed.items
      : {};
    const items = Object.create(null);
    Object.entries(rawItems).forEach(([k, v]) => {
      const norm = normalizeSingleWishlistItem(k, v);
      if (norm) items[norm.path] = norm;
    });
    // Only overlay standalone legacy DL_MARKS_KEY when migrating a pre-v3 store (version < 3),
    // preventing stale rrw:dl_marks:v1 snapshots from resurrecting deleted or unmarked v3 items!
    if (legacyDlMarksRaw && storeVersion < 3) {
      let dlObj = legacyDlMarksRaw;
      if (typeof dlObj === 'string') {
        try { dlObj = JSON.parse(dlObj); } catch { dlObj = null; }
      }
      if (dlObj && typeof dlObj === 'object') {
        Object.entries(dlObj).forEach(([p, ts]) => {
          const path = canonicalPath(p);
          if (!DETAIL_PATH_RE.test(path) || typeof ts !== 'string' || !ts) return;
          if (items[path]) {
            if (!items[path].downloadedAt) items[path].downloadedAt = ts;
          } else {
            const norm = normalizeSingleWishlistItem(path, { addedAt: ts, downloadedAt: ts, path, title: idFromPath(path) });
            if (norm) items[path] = norm;
          }
        });
      }
    }
    return { version: 3, items };
  }

  function applyJournalOverlay(targetItems) {
    pendingItemJournal.forEach((op, p) => {
      if (op.type === 'del') delete targetItems[p];
      else if (op.type === 'set' && op.item) targetItems[p] = op.item;
    });
  }

  function syncFromStorageIfChanged() {
    if (storeDirty) flushPendingStoreNow();
  }

  function flushPendingStoreNow() {
    if (storeFlushTimer) {
      clearTimeout(storeFlushTimer);
      storeFlushTimer = null;
    }
    if (!storeDirty) return;
    storeDirty = false;

    const journalSnapshot = [];
    pendingItemJournal.forEach((op, p) => {
      journalSnapshot.push({ item: op.item || null, path: p, type: op.type });
    });

    // Merge latest underlying storage with our pending per-item journal so concurrent cross-tab/SW writes are never clobbered
    const baseStore = normalizeStore(
      RRS_PLATFORM.getVal(STORAGE_KEY, null),
      RRS_PLATFORM.getVal(DL_MARKS_KEY, null)
    );
    if (pendingItemJournal.size > 0) {
      applyJournalOverlay(baseStore.items);
      pendingItemJournal.clear();
      state = baseStore;
    }
    state.version = 3;

    const raw = JSON.stringify(state);
    const marks = {};
    Object.values(state.items).forEach((it) => {
      if (it && it.path && it.downloadedAt) marks[it.path] = it.downloadedAt;
    });
    const marksRaw = JSON.stringify(marks);
    if (typeof RRS_PLATFORM.commitStoreJournal === 'function') {
      RRS_PLATFORM.commitStoreJournal(journalSnapshot, raw, marksRaw);
    } else if (typeof RRS_PLATFORM.setBatch === 'function') {
      RRS_PLATFORM.setBatch({ [STORAGE_KEY]: raw, [DL_MARKS_KEY]: marksRaw }, true);
    } else {
      RRS_PLATFORM.setVal(STORAGE_KEY, raw, true);
      RRS_PLATFORM.setVal(DL_MARKS_KEY, marksRaw, true);
    }
    broadcastUpdate('store_sync', STORAGE_KEY, { marksRaw, raw });
  }

  function schedulePersistStore() {
    storeDirty = true;
    if (storeFlushTimer) return;
    storeFlushTimer = setTimeout(() => {
      storeFlushTimer = null;
      flushPendingStoreNow();
    }, 150);
  }

  function mutateStore(mutator, options = {}) {
    if (options.singlePath) {
      const p = canonicalPath(options.singlePath);
      const changed = mutator(state.items, state);
      if (changed === false) return Promise.resolve(state);
      if (state.items[p]) pendingItemJournal.set(p, { item: state.items[p], type: 'set' });
      else pendingItemJournal.set(p, { type: 'del' });
      schedulePersistStore();
      if (!options.silentUi) refreshSinglePathUi(p, options);
      return Promise.resolve(state);
    }

    const prevKeys = new Set(Object.keys(state.items));
    const prevRefs = new Map(Object.entries(state.items));
    const changed = mutator(state.items, state);
    if (changed === false) return Promise.resolve(state);

    Object.entries(state.items).forEach(([p, it]) => {
      if (prevRefs.get(p) !== it) pendingItemJournal.set(p, { item: it, type: 'set' });
      prevKeys.delete(p);
    });
    prevKeys.forEach((deletedPath) => {
      pendingItemJournal.set(deletedPath, { type: 'del' });
    });

    schedulePersistStore();
    if (!options.silentUi) refreshAll(options);
    return Promise.resolve(state);
  }

  function readDesktopLayoutMode() {
    const val = RRS_PLATFORM.getVal(DESKTOP_LAYOUT_KEY, 'masonry');
    return val === 'list' ? 'list' : 'masonry';
  }

  function writeDesktopLayoutMode(mode) {
    desktopLayoutMode = mode === 'list' ? 'list' : 'masonry';
    RRS_PLATFORM.setVal(DESKTOP_LAYOUT_KEY, desktopLayoutMode, true);
    broadcastUpdate('kv', DESKTOP_LAYOUT_KEY, desktopLayoutMode);
  }

  function readBool(key) {
    const v = RRS_PLATFORM.getVal(key, false);
    return v === true || v === 'true';
  }

  function writeBool(key, value) {
    const encoded = value ? 'true' : 'false';
    RRS_PLATFORM.setVal(key, encoded, true);
    broadcastUpdate('kv', key, encoded);
  }

  function normalizeSortPref(raw) {
    let parsed = raw;
    if (typeof raw === 'string') {
      try { parsed = JSON.parse(raw); } catch { parsed = null; }
    }
    const by = parsed && SORT_OPTIONS.some((o) => o.key === parsed.by) ? parsed.by : 'added';
    const opt = SORT_OPTIONS.find((o) => o.key === by) || SORT_OPTIONS[0];
    const dir = parsed && (parsed.dir === 'asc' || parsed.dir === 'desc') ? parsed.dir : opt.defaultDir;
    return { by, dir };
  }

  function readSortPref() {
    return normalizeSortPref(RRS_PLATFORM.getVal(SORT_PREF_KEY, null));
  }

  function writeSortPref(nextPref) {
    sortPref = normalizeSortPref(nextPref);
    const encoded = JSON.stringify(sortPref);
    RRS_PLATFORM.setVal(SORT_PREF_KEY, encoded, true);
    broadcastUpdate('kv', SORT_PREF_KEY, encoded);
  }

  function normalizeAuthorName(name) {
    try {
      return decodeURIComponent(String(name || '')).replace(/^@+/, '').trim();
    } catch {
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
      try { parsed = JSON.parse(raw); } catch { return out; }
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
    return normalizeFollowedAuthors(RRS_PLATFORM.getVal(FOLLOWED_AUTHORS_KEY, null));
  }

  function persistFollowedAuthors(nextMap) {
    followedAuthors = normalizeFollowedAuthors(nextMap);
    const encoded = JSON.stringify(followedAuthors);
    RRS_PLATFORM.setVal(FOLLOWED_AUTHORS_KEY, encoded, true);
    broadcastUpdate('kv', FOLLOWED_AUTHORS_KEY, encoded);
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
    if (isPanelRenderedOpen()) renderPanelBody();
    return nowFollowed;
  }

  function broadcastUpdate(type, key = '', value = null) {
    if (!broadcastChannel) return;
    try { broadcastChannel.postMessage({ key, sender: TAB_ID, ts: Date.now(), type, value }); } catch {}
  }

  function loadInitialStateFromPlatform() {
    state = normalizeStore(
      RRS_PLATFORM.getVal(STORAGE_KEY, null),
      RRS_PLATFORM.getVal(DL_MARKS_KEY, null)
    );
    blocklist = readBlocklist();
    rebuildBlocklistIndexes();
    followedAuthors = readFollowedAuthors();
    desktopLayoutMode = readDesktopLayoutMode();
    nonCommercialDownload = readBool(NON_COMMERCIAL_KEY);
    sortPref = readSortPref();
    nsfwPref = readNsfwPref();
  }

  function applyIncomingKvChange(changedKey, newVal) {
    if (abortedByCoexistence) return;
    if (changedKey === STORAGE_KEY || changedKey === DL_MARKS_KEY) {
      if (changedKey === DL_MARKS_KEY) {
        const curRaw = RRS_PLATFORM.getVal(STORAGE_KEY, null);
        if (curRaw) {
          try {
            const curParsed = typeof curRaw === 'string' ? JSON.parse(curRaw) : curRaw;
            if (curParsed && Number(curParsed.version) >= 3) return;
          } catch {}
        }
      }
      const rawWishlist = changedKey === STORAGE_KEY ? newVal : RRS_PLATFORM.getVal(STORAGE_KEY, null);
      const rawMarks = changedKey === DL_MARKS_KEY ? newVal : RRS_PLATFORM.getVal(DL_MARKS_KEY, null);
      const merged = normalizeStore(rawWishlist, rawMarks);
      if (pendingItemJournal.size > 0) applyJournalOverlay(merged.items);
      state = merged;
      Array.from(selectedPaths).forEach((p) => { if (!state.items[p]) selectedPaths.delete(p); });
      refreshAll();
    } else if (changedKey === BLOCKLIST_KEY) {
      blocklist = normalizeBlocklist(newVal);
      rebuildBlocklistIndexes();
      updateBlockNavButton();
      scheduleEnhancements();
    } else if (changedKey === FOLLOWED_AUTHORS_KEY) {
      followedAuthors = normalizeFollowedAuthors(newVal);
      renderPageFollowButtons();
      if (isPanelRenderedOpen()) renderPanelBody();
    } else if (changedKey === THEME_STORAGE_KEY) {
      activeThemeMode = null;
      applyThemeState();
      updateThemeButtonLabel();
    } else if (changedKey === NSFW_PREF_KEY) {
      nsfwPref = readNsfwPref();
      scheduleEnhancements();
    } else if (changedKey === SORT_PREF_KEY) {
      sortPref = normalizeSortPref(newVal);
      if (isPanelRenderedOpen()) renderPanelBody();
    } else if (changedKey === DESKTOP_LAYOUT_KEY) {
      desktopLayoutMode = newVal === 'list' ? 'list' : 'masonry';
      if (isPanelRenderedOpen()) renderPanelBody();
    } else if (changedKey === NON_COMMERCIAL_KEY) {
      nonCommercialDownload = newVal === true || newVal === 'true';
      if (isPanelRenderedOpen()) renderPanelBody();
    }
  }

  function setupCrossContextSync() {
    RRS_PLATFORM.onExternalChange((changedKey, newVal) => {
      applyIncomingKvChange(changedKey, newVal);
    });

    if (typeof BroadcastChannel === 'function') {
      try {
        broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        broadcastChannel.addEventListener('message', (e) => {
          const d = e && e.data;
          if (!d || d.sender === TAB_ID) return;
          if (d.type === 'store_sync' && d.value && typeof d.value === 'object') {
            if (typeof RRS_PLATFORM.syncMemCache === 'function') {
              RRS_PLATFORM.syncMemCache(STORAGE_KEY, d.value.raw);
              RRS_PLATFORM.syncMemCache(DL_MARKS_KEY, d.value.marksRaw);
            }
            applyIncomingKvChange(STORAGE_KEY, d.value.raw);
          } else if (d.type === 'kv' && d.key) {
            if (typeof RRS_PLATFORM.syncMemCache === 'function') {
              RRS_PLATFORM.syncMemCache(d.key, d.value);
            }
            applyIncomingKvChange(d.key, d.value);
          }
        });
      } catch {
        broadcastChannel = null;
      }
    }

    window.addEventListener('pagehide', flushPendingStoreNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingStoreNow();
    });
  }

  /* ==========================================================================
     Zero-Reflow Card Metadata Extraction (0 innerText calls!)
     ========================================================================== */

  function lookupSharedCardMeta(path) {
    const id = idFromPath(path);
    return id ? (cardMetaMap.get(id) || null) : null;
  }

  function extractTagFromAnchor(anchor) {
    if (!anchor) return '';
    const cached = anchor.dataset && anchor.dataset.rrsTagName;
    if (cached && anchor.dataset.rrsTagHref === anchor.getAttribute('href')) return cached;
    try {
      const rawHref = anchor.getAttribute('href') || '';
      const u = new URL(rawHref, baseOrigin());
      const q = (u.searchParams.get('q') || '').trim();
      const m = q.match(/^!?tag:(.+)$/i);
      const val = m ? m[1].trim() : '';
      if (anchor.dataset) {
        anchor.dataset.rrsTagHref = rawHref;
        anchor.dataset.rrsTagName = val;
      }
      return val;
    } catch {
      return '';
    }
  }

  function detectActiveListMode() {
    if (IS_SIDEPANEL) return 'character';
    try {
      const m = (new URL(location.href).searchParams.get('mode') || '').toLowerCase();
      if (m === 'preset' || m === 'module' || m === 'charx') return m;
    } catch {}
    return 'character';
  }

  function detectItemTypeForCard(path, shared) {
    if (shared && shared.type) return normalizeItemType(shared.type, '', path);
    const listMode = detectActiveListMode();
    if (listMode !== 'character') return listMode;
    return typeFromPath(path);
  }

  function resolveCardScope(card) {
    if (!card) return null;
    if (!card.querySelector('h2, h3') && card.nextElementSibling && card.nextElementSibling.classList.contains('ml-4')) {
      return card.nextElementSibling;
    }
    return card;
  }

  function extractMetaFast(card) {
    const path = canonicalPath(card.getAttribute('href') || card.href);
    const shared = lookupSharedCardMeta(path);
    const scope = resolveCardScope(card);
    const heading = scope ? scope.querySelector('h2, h3') : null;
    const img = card.querySelector('img');
    const image = img
      ? (img.currentSrc || img.src || img.getAttribute('src') || '')
      : (shared && shared.img ? `https://sv.risuai.xyz/resource/${shared.img}` : '');
    const title = (shared && shared.name)
      || (heading && (heading.textContent || '').trim())
      || (img && (img.alt || '').trim())
      || idFromPath(path)
      || 'Untitled';

    let rawAuthor = (shared && shared.authorname) || '';
    if (!rawAuthor) {
      const spans = (scope || card).querySelectorAll('span');
      for (let i = 0; i < spans.length; i += 1) {
        const t = (spans[i].textContent || '').trim();
        if (/^By\s+/i.test(t)) {
          rawAuthor = t.replace(/^By\s+/i, '').replace(/屏蔽$/, '').trim();
          break;
        }
      }
    }

    const descP = (scope || card).querySelector('p');
    const fullDesc = (shared && shared.desc) || (descP && descP.textContent) || '';
    const protonUrls = (shared && Array.isArray(shared.protonUrls) && shared.protonUrls.length)
      ? shared.protonUrls
      : extractProtonUrls(fullDesc);
    const remoteDate = Number((shared && shared.date) || 0);
    const hotBadge = (scope || card).querySelector('.rrui-badge--hot');
    const dlRaw = String((shared && shared.download) || (hotBadge ? (hotBadge.textContent || '').replace(/^🔥\s*/, '').trim() : '') || '');
    const dlNum = Number((shared && shared.downloadNum) || 0) || parseDownloadCount(dlRaw);
    const domTags = [];
    const tagNodes = (scope || card).querySelectorAll('a[href*="tag%3A"], a[href*="tag:"]');
    for (let i = 0; i < tagNodes.length; i += 1) {
      const tn = extractTagFromAnchor(tagNodes[i]);
      if (tn) domTags.push(tn);
    }
    const now = new Date().toISOString();

    return {
      addedAt: now,
      author: rawAuthor,
      changelogDate: (shared && shared.changelogDate) || parseLatestChangelogDate(fullDesc),
      descDigest: shortDigest(fullDesc),
      download: dlRaw || formatDownloadShort('', dlNum),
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
      tags: normalizeTags([...(shared && shared.tags ? shared.tags : []), ...domTags]),
      title,
      type: detectItemTypeForCard(path, shared),
      updatedAt: now,
      url: `${baseOrigin()}${path}`,
      userTags: [],
    };
  }

  function findDetailCardContainer() {
    const path = currentDetailPath();
    if (!path) return null;
    return document.querySelector('div.container div.border.rounded-t-md')
      || document.querySelector('div.container > div.border')
      || null;
  }

  function extractCurrentPageMeta() {
    const path = currentDetailPath();
    if (!path) return null;
    const shared = lookupSharedCardMeta(path);
    const container = findDetailCardContainer() || document.querySelector('div.container');
    const h1 = container && container.querySelector('h1');
    const title = (h1 && !SYSTEM_HEADING_RE.test((h1.textContent || '').trim()) && (h1.textContent || '').trim())
      || (shared && shared.name)
      || idFromPath(path)
      || 'Untitled';
    const creatorLink = container && container.querySelector('a[href^="/creator/"]');
    const author = (shared && shared.authorname)
      || (creatorLink ? (creatorLink.textContent || '').replace(/^By\s+/i, '').replace(/[★⭐]\s*已?关注.*$/, '').trim() : '');
    const heroImg = container && container.querySelector('img:not(.cc)');
    const image = (heroImg && (heroImg.currentSrc || heroImg.src)) || (shared && shared.img ? `https://sv.risuai.xyz/resource/${shared.img}` : '');
    const prose = container && container.querySelector('.prose');
    const fullDesc = (shared && shared.desc) || (prose && prose.textContent) || '';
    const protonUrls = (shared && Array.isArray(shared.protonUrls) && shared.protonUrls.length)
      ? shared.protonUrls
      : extractProtonUrls(fullDesc);
    const dlLink = document.querySelector('a[href*="/api/v1/download/"]');
    const downloadUrl = (dlLink && dlLink.href) || '';
    const dlFmtMatch = downloadUrl.match(/\/api\/v1\/download\/([^/?#]+)/);
    const rawDlSegment = dlFmtMatch ? dlFmtMatch[1].toLowerCase() : '';
    const downloadType = classifyRisuTypeToken(rawDlSegment) || rawDlSegment;
    const flameP = document.querySelector('div.rounded-b-md p');
    const dlRaw = (shared && shared.download) || (flameP ? (flameP.textContent || '').trim() : '');
    const dlNum = Number((shared && shared.downloadNum) || 0) || parseDownloadCount(dlRaw);
    const domTags = [];
    if (container) {
      container.querySelectorAll('a[href*="tag%3A"], a[href*="tag:"]').forEach((a) => {
        const tn = extractTagFromAnchor(a);
        if (tn) domTags.push(tn);
      });
    }
    const remoteDate = Number((shared && shared.date) || 0);
    const now = new Date().toISOString();
    return {
      addedAt: now,
      author,
      changelogDate: (shared && shared.changelogDate) || parseLatestChangelogDate(fullDesc),
      descDigest: shortDigest(fullDesc),
      download: dlRaw || formatDownloadShort('', dlNum),
      downloadedAt: '',
      downloadName: safeFileNameWithExt((dlLink && dlLink.getAttribute('download')) || ''),
      downloadNum: dlNum,
      downloadType,
      downloadUrl,
      hasProton: protonUrls.length > 0,
      hasUpdate: false,
      image,
      note: '',
      path,
      protonUrls,
      rawType: String((shared && shared.type) || downloadType || ''),
      remoteDate,
      seenRemoteDate: remoteDate,
      tags: normalizeTags([...(shared && shared.tags ? shared.tags : []), ...domTags]),
      title,
      type: normalizeItemType((shared && shared.type) || '', downloadType, path),
      updatedAt: now,
      url: `${baseOrigin()}${path}`,
      userTags: [],
    };
  }

  /* ==========================================================================
     O(1) Single-Card Wishlist & In-Library State Mutations (< 1ms INP!)
     ========================================================================== */

  function buildAutoAddMeta(path, detail) {
    const normPath = canonicalPath(path);
    const d = detail && typeof detail === 'object' ? detail : {};
    if (d.cardEl && d.cardEl instanceof Element) {
      const cardMeta = extractMetaFast(d.cardEl);
      cardMeta.downloadedAt = d.downloadedAt || new Date().toISOString();
      return cardMeta;
    }
    if (currentDetailPath() === normPath) {
      const pm = extractCurrentPageMeta();
      if (pm) {
        pm.downloadedAt = d.downloadedAt || new Date().toISOString();
        return pm;
      }
    }
    const shared = lookupSharedCardMeta(normPath);
    const now = new Date().toISOString();
    return normalizeSingleWishlistItem(normPath, {
      addedAt: now,
      author: d.author || (shared && shared.authorname) || '',
      changelogDate: (shared && shared.changelogDate) || parseLatestChangelogDate(d.descDigest || (shared && shared.desc) || ''),
      descDigest: shortDigest(d.descDigest || (shared && shared.desc) || ''),
      download: d.download || (shared && shared.download) || '',
      downloadNum: Number(d.downloadNum || (shared && shared.downloadNum) || 0),
      downloadedAt: d.downloadedAt || now,
      image: d.image || (shared && shared.img ? `https://sv.risuai.xyz/resource/${shared.img}` : ''),
      path: normPath,
      protonUrls: (shared && shared.protonUrls) || extractProtonUrls(d.descDigest || ''),
      rawType: d.type || (shared && shared.type) || typeFromPath(normPath),
      remoteDate: Number((shared && shared.date) || 0),
      seenRemoteDate: Number((shared && shared.date) || 0),
      tags: (shared && shared.tags) || [],
      title: d.title || (shared && shared.name) || idFromPath(normPath) || 'Untitled',
      type: d.type || (shared && shared.type) || typeFromPath(normPath),
      updatedAt: now,
    });
  }

  function toggleCardWishlist(cardEl) {
    const path = canonicalPath(cardEl.getAttribute('href') || cardEl.href);
    if (!DETAIL_PATH_RE.test(path)) return;
    const existed = Boolean(state.items[path]);
    mutateStore((items) => {
      if (items[path]) {
        delete items[path];
        selectedPaths.delete(path);
      } else {
        items[path] = extractMetaFast(cardEl);
      }
      return true;
    }, { removed: existed, singlePath: path });
  }

  function toggleDetailWishlist() {
    const meta = extractCurrentPageMeta();
    if (!meta || !meta.path) return;
    const existed = Boolean(state.items[meta.path]);
    mutateStore((items) => {
      if (items[meta.path]) {
        delete items[meta.path];
        selectedPaths.delete(meta.path);
      } else {
        items[meta.path] = meta;
      }
      return true;
    }, { removed: existed, singlePath: meta.path });
  }

  function setItemDownloadedState(path, isDownloaded, detail) {
    const normPath = canonicalPath(path);
    if (!DETAIL_PATH_RE.test(normPath)) return;
    const now = (detail && detail.downloadedAt) || new Date().toISOString();
    const wasNew = !state.items[normPath] && isDownloaded;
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
          const built = buildAutoAddMeta(normPath, { ...detail, downloadedAt: now });
          if (built) items[normPath] = built;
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
    }, { addedNew: wasNew, singlePath: normPath });
  }

  function markItemsDownloaded(paths) {
    const now = new Date().toISOString();
    mutateStore((items) => {
      let changed = false;
      paths.forEach((p) => {
        const norm = canonicalPath(p);
        const it = items[norm];
        if (!it) return;
        items[norm] = {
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

  function syncCardActionButtonsDom(card, path) {
    const item = state.items[path];
    const saved = Boolean(item);
    const ts = (item && item.downloadedAt) || '';
    const hasUpdate = Boolean(item && item.hasUpdate);
    card.dataset.rrwSaved = saved ? '1' : '0';
    card.dataset.rrwReady = '1';
    card.dataset.rrsPath = path;

    const scope = resolveCardScope(card);
    if (scope && scope !== card) scope.dataset.rrwSaved = saved ? '1' : '0';
    const bar = scope && scope.querySelector('.rrs-card-actions');
    if (!bar) return;

    let updPill = bar.querySelector('.rrs-pill-update');
    if (hasUpdate) {
      if (!updPill) {
        updPill = document.createElement('span');
        updPill.className = 'rrs-pill-update';
        updPill.textContent = '✨ 有更新';
        bar.prepend(updPill);
      }
    } else if (updPill) {
      updPill.remove();
    }

    const dlMarkBtn = bar.querySelector('[data-rrs-act="dlmark"]');
    if (dlMarkBtn) {
      dlMarkBtn.dataset.downloaded = ts ? '1' : '0';
      const nextText = ts ? `✓ ${formatYyMmDd(ts)}` : '☐ 入库';
      if (dlMarkBtn.textContent !== nextText) dlMarkBtn.textContent = nextText;
      dlMarkBtn.title = ts
        ? `已入库/已下载时间：${formatFullDateTime(ts)}（点击取消标记）`
        : '手动标记为已入库/已下载（自动同步加入心愿单并记录时间）';
    }

    const heartBtn = bar.querySelector('[data-rrs-act="heart"]');
    if (heartBtn) {
      const sym = saved ? '♥' : '♡';
      if (heartBtn.textContent !== sym) heartBtn.textContent = sym;
      heartBtn.setAttribute('aria-pressed', String(saved));
      heartBtn.title = saved ? '从心愿单移除' : '加入心愿单';
    }
  }

  function syncDetailActionButtonsDom() {
    const detailPath = currentDetailPath();
    if (!detailPath) return;
    const bar = document.querySelector('.rrs-detail-actions');
    if (!bar) return;
    const item = state.items[detailPath];
    const saved = Boolean(item);
    const ts = (item && item.downloadedAt) || '';

    const dlMarkBtn = bar.querySelector('[data-rrs-detail-act="dlmark"]');
    if (dlMarkBtn) {
      dlMarkBtn.dataset.downloaded = ts ? '1' : '0';
      dlMarkBtn.textContent = ts ? `✓ 已入库 ${formatYyMmDd(ts)}` : '☐ 标已入库';
      dlMarkBtn.title = ts
        ? `已入库/已下载时间：${formatFullDateTime(ts)}（点击取消标记）`
        : '手动标记为已入库/已下载（自动加入心愿单并记录时间）';
    }

    const heartBtn = bar.querySelector('[data-rrs-detail-act="heart"]');
    if (heartBtn) {
      heartBtn.setAttribute('aria-pressed', String(saved));
      heartBtn.textContent = saved ? '♥ 已收藏' : '♡ 心愿单';
      heartBtn.title = saved ? '点击从心愿单移除' : '点击加入心愿单';
    }
  }

  function refreshSinglePathUi(path, options = {}) {
    if (!IS_SIDEPANEL) {
      document.querySelectorAll(`a.rrs-card[data-rrs-path="${CSS.escape(path)}"]`).forEach((card) => {
        syncCardActionButtonsDom(card, path);
      });
      if (currentDetailPath() === path) {
        syncDetailActionButtonsDom();
      }
      applyFilter();
      updateToolbar();
    }
    if (options.removed || options.addedNew) {
      if (isPanelRenderedOpen()) renderPanelBody();
      if (panelDisplayMode === 'minimized') renderMinimizedWishlistUi();
    } else {
      patchOrRenderWishlistItem(path);
      if (panelDisplayMode === 'minimized') renderMinimizedWishlistUi();
    }
  }

  /* ==========================================================================
     Fix #1 & [P2] #8.1: Tag Ellipsis + 2-Line Clamp (+N 展开 with 0-Tag Slot Reset)
     ========================================================================== */

  function enhanceTagAnchorNode(tagLink) {
    const tagName = extractTagFromAnchor(tagLink);
    if (!tagName) return '';

    tagLink.classList.add('rrs-tag-pill');
    tagLink.title = tagName;

    let labelSpan = tagLink.querySelector(':scope > .rrs-tag-label');
    let actions = tagLink.querySelector(':scope > .rrui-tag-actions');

    if (!labelSpan) {
      labelSpan = document.createElement('span');
      labelSpan.className = 'rrs-tag-label';
      const toMove = [];
      for (let n = tagLink.firstChild; n; n = n.nextSibling) {
        if (n !== actions) toMove.push(n);
      }
      toMove.forEach((n) => labelSpan.appendChild(n));
      tagLink.prepend(labelSpan);
    } else if ((labelSpan.textContent || '').trim() !== tagName) {
      labelSpan.textContent = tagName;
    }

    if (!actions) {
      actions = document.createElement('span');
      actions.className = 'rrui-tag-actions';
      actions.dataset.rrsUi = '1';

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

    return tagName;
  }

  function scheduleTagRowClamp(card) {
    if (card) dirtyTagClampCards.add(card);
    if (tagMeasureScheduled) return;
    tagMeasureScheduled = true;
    requestAnimationFrame(() => {
      tagMeasureScheduled = false;
      runBatchedTagRowClamp();
    });
  }

  function runBatchedTagRowClamp() {
    const targets = dirtyTagClampCards.size
      ? Array.from(dirtyTagClampCards).filter((c) => c.isConnected)
      : Array.from(document.querySelectorAll('a.rrs-card'));
    dirtyTagClampCards.clear();
    if (!targets.length) return;

    const work = [];
    for (let i = 0; i < targets.length; i += 1) {
      const card = targets[i];
      const scope = resolveCardScope(card);
      const tagWrap = scope && scope.querySelector('.rrs-tags-wrap');
      if (!tagWrap) {
        if (scope) {
          scope.querySelectorAll(':scope > .rrs-tags-more-btn').forEach((b) => { b.hidden = true; });
        }
        continue;
      }
      const anchors = Array.from(tagWrap.querySelectorAll(':scope > a.rrs-tag-pill'));
      if (!anchors.length) {
        const staleBtn = tagWrap.nextElementSibling;
        if (staleBtn && staleBtn.classList.contains('rrs-tags-more-btn')) staleBtn.hidden = true;
        tagWrap.dataset.rrsHiddenCount = '0';
        continue;
      }
      tagWrap.dataset.rrsMeasuring = '1';
      work.push({ anchors, card, tagWrap });
    }
    if (!work.length) return;

    const plans = [];
    for (let i = 0; i < work.length; i += 1) {
      const { anchors, card, tagWrap } = work[i];
      const wrapWidth = tagWrap.clientWidth;
      if (wrapWidth <= 0) {
        plans.push({ anchors, card, hiddenIdxStart: -1, skip: true, tagWrap });
        continue;
      }
      const rowTops = [];
      let hiddenIdxStart = -1;
      for (let j = 0; j < anchors.length; j += 1) {
        const top = anchors[j].offsetTop;
        let matchedRow = -1;
        for (let r = 0; r < rowTops.length; r += 1) {
          if (Math.abs(rowTops[r] - top) <= 5) {
            matchedRow = r;
            break;
          }
        }
        if (matchedRow === -1) {
          rowTops.push(top);
          matchedRow = rowTops.length - 1;
        }
        if (matchedRow >= 2) {
          hiddenIdxStart = j;
          break;
        }
      }
      plans.push({ anchors, card, hiddenIdxStart, skip: false, tagWrap });
    }

    for (let i = 0; i < plans.length; i += 1) {
      const { anchors, hiddenIdxStart, skip, tagWrap } = plans[i];
      delete tagWrap.dataset.rrsMeasuring;
      if (skip) continue;

      let hiddenCount = 0;
      for (let j = 0; j < anchors.length; j += 1) {
        const isOverflow = hiddenIdxStart !== -1 && j >= hiddenIdxStart;
        if (isOverflow) {
          anchors[j].dataset.rrsTagOverflow = '1';
          hiddenCount += 1;
        } else {
          delete anchors[j].dataset.rrsTagOverflow;
        }
      }

      tagWrap.dataset.rrsHiddenCount = String(hiddenCount);
      if (!tagWrap.dataset.rrsCollapsed) tagWrap.dataset.rrsCollapsed = '1';

      let moreBtn = tagWrap.nextElementSibling;
      if (!moreBtn || !moreBtn.classList.contains('rrs-tags-more-btn')) {
        moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'rrs-tags-more-btn';
        moreBtn.dataset.rrsUi = '1';
        tagWrap.insertAdjacentElement('afterend', moreBtn);
      }

      if (hiddenCount > 0) {
        const collapsed = tagWrap.dataset.rrsCollapsed !== '0';
        moreBtn.hidden = false;
        moreBtn.textContent = collapsed ? `+${hiddenCount} 展开` : '收起标签 ▴';
      } else {
        moreBtn.hidden = true;
      }
    }
  }

  function ensureGridResizeObserver(gridEl) {
    if (!gridEl || typeof ResizeObserver !== 'function') return;
    if (!gridResizeObserver) {
      let lastWidth = 0;
      gridResizeObserver = new ResizeObserver((entries) => {
        const w = entries[0] && Math.round(entries[0].contentRect.width);
        if (!w || Math.abs(w - lastWidth) < 4) return;
        lastWidth = w;
        document.querySelectorAll('a.rrs-card').forEach((c) => dirtyTagClampCards.add(c));
        scheduleTagRowClamp();
      });
    }
    if (gridEl.dataset.rrsRoBound !== '1') {
      gridEl.dataset.rrsRoBound = '1';
      gridResizeObserver.observe(gridEl);
    }
  }

  /* ==========================================================================
     Fixes #2 & #3: Browse Cards & Detail Page Enhancement (Zero Cover Occlusion)
     ========================================================================== */

  function friendlyHostInfo(rawUrl) {
    let host = '';
    try { host = new URL(rawUrl).hostname.toLowerCase(); } catch { return { isProton: false, label: '🔗 外链' }; }
    if (host.includes('drive.proton.me')) return { isProton: true, label: '🌩️ Proton 资产网盘' };
    if (host.includes('mega.nz')) return { isProton: false, label: '☁️ MEGA 网盘' };
    if (host.includes('drive.google.com')) return { isProton: false, label: '📁 Google Drive' };
    if (host.includes('catbox.moe')) return { isProton: false, label: '🐱 Catbox' };
    if (host.includes('arca.live')) return { isProton: false, label: '💬 Arca 发布帖' };
    if (host.includes('huggingface.co')) return { isProton: false, label: '🤗 HuggingFace' };
    if (host.includes('github.com')) return { isProton: false, label: '🐙 GitHub' };
    return { isProton: false, label: `🔗 ${host.replace(/^www\./, '')}` };
  }

  function shortLicense(lic) {
    return String(lic).replace(/\s*4\.0$/, '');
  }

  function checkCardBlocked(meta, domTitle, domAuthor, domTags) {
    if (!blockAuthorSet.size && !blockTagSet.size && !blockKeywordsLower.length) return '';
    const author = ((meta && meta.authorname) || domAuthor || '').toLowerCase();
    if (author && blockAuthorSet.has(author)) return `作者: ${(meta && meta.authorname) || domAuthor}`;

    const tags = (meta && meta.tags && meta.tags.length ? meta.tags : domTags) || [];
    for (let i = 0; i < tags.length; i += 1) {
      const tl = String(tags[i]).toLowerCase();
      if (blockTagSet.has(tl)) return `Tag: ${tags[i]}`;
    }

    if (blockKeywordsLower.length) {
      const title = (meta && meta.name) || domTitle || '';
      const desc = (meta && meta.desc) || '';
      const hay = `${title}\n${author}\n${desc}`.toLowerCase();
      for (let i = 0; i < blockKeywordsLower.length; i += 1) {
        if (hay.includes(blockKeywordsLower[i])) return `关键词: ${blockKeywordsLower[i]}`;
      }
    }
    return '';
  }

  function makeBadge(text, extraClass, titleText) {
    const span = document.createElement('span');
    span.className = `rrui-badge${extraClass ? ` ${extraClass}` : ''}`;
    span.textContent = text;
    if (titleText) span.title = titleText;
    return span;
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
      badgeRow.append(makeBadge('🎨 含Asset/에셋', 'rrui-badge--asset-ext', '标题或简介包含 asset / assert / 에셋(이) 关键词'));
    }
    if (!meta) return;

    if (upLabel) badgeRow.append(makeBadge(`📅 ${upLabel}`, 'rrui-badge--date', `服务器上传时间: ${upFull}`));
    if (logDate && logDate !== upYmd && (!upYmd || logDate > upYmd)) {
      badgeRow.append(makeBadge(`📝 更: ${logDate}`, 'rrui-badge--updated', `从作者简介识别到的更新日期: ${logDate}`));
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

  function syncExtLinksRow(container, anchorEl, position, urls) {
    let linkRow = container.querySelector(':scope > .rrui-ext-links');
    if (!urls || !urls.length) {
      if (linkRow) linkRow.remove();
      return;
    }
    const sortedUrls = [...urls].sort((a, b) => Number(b.includes('drive.proton.me')) - Number(a.includes('drive.proton.me')));
    const sig = sortedUrls.join('|');
    if (!linkRow) {
      linkRow = document.createElement('div');
      linkRow.className = 'rrui-ext-links';
      linkRow.dataset.rrsUi = '1';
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
      linkRow.append(a);
    });
  }

  function renderBlockedBanner(blockedCount) {
    const grid = document.querySelector('div.container div.grid');
    if (!grid || blockedCount <= 0) {
      if (blockedBanner) blockedBanner.remove();
      blockedBanner = null;
      return;
    }
    if (!blockedBanner || !blockedBanner.isConnected) {
      blockedBanner = document.createElement('div');
      blockedBanner.className = 'rrui-blocked-banner';
      blockedBanner.dataset.rrsUi = '1';
      const info = document.createElement('span');
      info.className = 'rrui-blocked-info';
      const btns = document.createElement('div');
      btns.style.display = 'flex';
      btns.style.gap = '6px';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'rrui-btn';
      toggleBtn.addEventListener('click', () => {
        blockShowFolded = !blockShowFolded;
        document.documentElement.classList.toggle('rrui-show-blocked', blockShowFolded);
        renderBlockedBanner(blockedCount);
      });

      const manageBtn = document.createElement('button');
      manageBtn.type = 'button';
      manageBtn.className = 'rrui-btn';
      manageBtn.textContent = '管理黑名单';
      manageBtn.addEventListener('click', openBlockDialog);

      btns.append(toggleBtn, manageBtn);
      blockedBanner.append(info, btns);
      grid.insertAdjacentElement('beforebegin', blockedBanner);
    }
    const infoEl = blockedBanner.querySelector('.rrui-blocked-info');
    const toggleEl = blockedBanner.querySelector('button.rrui-btn');
    if (infoEl) infoEl.textContent = `🚫 当前页已根据你的黑名单规则隐藏 ${blockedCount} 张卡片`;
    if (toggleEl) toggleEl.textContent = blockShowFolded ? '重新隐藏' : '临时半透明查看';
  }

  let cardActionsProto = null;
  function createCardActionsBar() {
    if (!cardActionsProto) {
      const bar = document.createElement('div');
      bar.className = 'rrs-card-actions';
      bar.dataset.rrsUi = '1';

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'rrs-act-btn';
      zoomBtn.dataset.rrsAct = 'zoom';
      zoomBtn.textContent = '🔍';
      zoomBtn.title = '查看高清完整封面原图';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'rrs-act-btn';
      dlBtn.dataset.rrsAct = 'download';
      dlBtn.textContent = '⬇';
      dlBtn.title = '免进详情页直接下载（支持多卡并发下载）';

      const dlMarkBtn = document.createElement('button');
      dlMarkBtn.type = 'button';
      dlMarkBtn.className = 'rrs-act-dlmark';
      dlMarkBtn.dataset.rrsAct = 'dlmark';
      dlMarkBtn.textContent = '☐ 入库';

      const heartBtn = document.createElement('button');
      heartBtn.type = 'button';
      heartBtn.className = 'rrs-act-heart';
      heartBtn.dataset.rrsAct = 'heart';
      heartBtn.textContent = '♡';

      bar.append(zoomBtn, dlBtn, dlMarkBtn, heartBtn);
      cardActionsProto = bar;
    }
    return cardActionsProto.cloneNode(true);
  }

  function maybeEnrichSavedMetaFast(path, card, meta, domTitle, domAuthor, domTags, imgSrc) {
    const cur = state.items[path];
    if (!cur) return;
    const remoteDate = Number((meta && meta.date) || 0);
    const detectedNewDate = remoteDate > 0 && cur.seenRemoteDate > 0 && remoteDate > cur.seenRemoteDate;
    const seedDate = remoteDate > 0 && !cur.seenRemoteDate;
    const dlNum = Number((meta && meta.downloadNum) || 0);
    const newDl = dlNum > 0 && dlNum !== cur.downloadNum;
    const needImg = !cur.image && Boolean(imgSrc);
    const needAuthor = !cur.author && Boolean((meta && meta.authorname) || domAuthor);
    if (!detectedNewDate && !seedDate && !newDl && !needImg && !needAuthor) return;

    const updated = {
      ...cur,
      author: cur.author || (meta && meta.authorname) || domAuthor || '',
      download: (meta && meta.download) || cur.download || formatDownloadShort('', Math.max(cur.downloadNum || 0, dlNum)),
      downloadNum: Math.max(cur.downloadNum || 0, dlNum),
      hasUpdate: cur.hasUpdate || detectedNewDate,
      image: cur.image || imgSrc || '',
      remoteDate: Math.max(cur.remoteDate || 0, remoteDate),
      seenRemoteDate: cur.seenRemoteDate || remoteDate || 0,
      tags: domTags && domTags.length ? normalizeTags([...(cur.tags || []), ...domTags]) : cur.tags,
      title: (cur.title && cur.title !== idFromPath(path)) ? cur.title : (domTitle || (meta && meta.name) || cur.title),
    };
    state.items[path] = updated;
    pendingItemJournal.set(path, { item: updated, type: 'set' });
    schedulePersistStore();
  }

  function enhanceCardsAndTags() {
    if (IS_SIDEPANEL) return;

    if (currentDetailPath()) {
      if (blockedBanner) blockedBanner.remove();
      blockedBanner = null;
      enhanceCreatorPage();
      enhanceDetailPage();
      renderPageFollowButtons();
      return;
    }

    const cards = document.querySelectorAll(CARD_SELECTOR);
    if (cards.length > 0) {
      ensureGridResizeObserver(cards[0].parentElement);
    }

    let blockedCount = 0;

    for (let index = 0; index < cards.length; index += 1) {
      const card = cards[index];
      if (card.parentElement && card.parentElement.classList.contains('ml-4')) continue;
      const href = card.getAttribute('href') || '';
      const path = canonicalPath(href);
      const cardId = idFromPath(path);
      if (!cardId) continue;

      const ssrSplitCol = (!card.querySelector('h2, h3') && card.nextElementSibling && card.nextElementSibling.classList.contains('ml-4'))
        ? card.nextElementSibling
        : null;
      if (ssrSplitCol) ssrSplitCol.dataset.rrsOwnerPath = path;
      if (!card.querySelector('img, h2, h3') && !ssrSplitCol) {
        card.hidden = true;
        continue;
      }

      card.classList.add('rrw-card', 'rrs-card');
      const meta = cardMetaMap.get(cardId) || null;
      const savedItem = state.items[path];
      const savedFlag = savedItem ? '1' : '0';
      const dlStamp = (savedItem && savedItem.downloadedAt) || '';
      const updFlag = (savedItem && savedItem.hasUpdate) ? '1' : '0';
      const metaVer = meta ? `${meta.download}|${meta.date}` : 'nometa';

      const prevCardId = card.dataset.rruiCardId || '';
      const cardSlotChanged = prevCardId !== cardId;
      const heading = card.querySelector('h2, h3') || (ssrSplitCol && ssrSplitCol.querySelector('h2, h3'));
      const domTitle = heading ? (heading.textContent || '').trim() : '';
      const fastSig = `${cardId}|${domTitle}|${metaVer}|${savedFlag}|${dlStamp}|${updFlag}|${blockVersion}`;

      if (!cardSlotChanged && card.dataset.rrsFastSig === fastSig) {
        if (card.classList.contains('rrui-blocked-card')) blockedCount += 1;
        continue;
      }
      card.dataset.rruiCardId = cardId;
      card.dataset.rrsFastSig = fastSig;

      const imgBox = card.querySelector('div.relative');
      if (imgBox) {
        imgBox.querySelectorAll('.rrui-card-tools, .rrui-img-dl-strip, .rrw-page-dl-strip, .rrw-card-corner-badges').forEach((n) => n.remove());
      }
      card.querySelectorAll(':scope > .rrw-heart').forEach((n) => n.remove());

      const img = imgBox ? imgBox.querySelector('img') : card.querySelector('img');
      if (img && img.dataset.rruiImgOpt !== '1') {
        img.dataset.rruiImgOpt = '1';
        img.decoding = 'async';
        if (index < 3) img.setAttribute('fetchpriority', 'high');
      }

      const contentCol = ssrSplitCol || (heading && heading.parentElement);
      if (contentCol) contentCol.classList.add('rrs-card-col');

      let domAuthor = '';
      let authorSpan = null;
      if (contentCol) {
        const spans = contentCol.querySelectorAll(':scope > span');
        for (let s = 0; s < spans.length; s += 1) {
          const st = (spans[s].textContent || '').trim();
          if (/^By\s+/i.test(st)) {
            authorSpan = spans[s];
            domAuthor = st.replace(/^By\s+/i, '').replace(/屏蔽$/, '').trim();
            break;
          }
        }
      }

      const tagWrap = contentCol && contentCol.querySelector(':scope > div.flex.flex-wrap');
      const domTags = [];
      if (tagWrap) {
        tagWrap.classList.add('rrs-tags-wrap');
        if (cardSlotChanged) tagWrap.dataset.rrsCollapsed = '1';
        const tagAnchors = tagWrap.querySelectorAll(':scope > a[href*="tag%3A"], :scope > a[href*="tag:"]');
        for (let t = 0; t < tagAnchors.length; t += 1) {
          const tn = enhanceTagAnchorNode(tagAnchors[t]);
          if (tn) domTags.push(tn);
        }
        if (!tagAnchors.length) {
          const staleBtn = tagWrap.nextElementSibling;
          if (staleBtn && staleBtn.classList.contains('rrs-tags-more-btn')) staleBtn.hidden = true;
        }
        scheduleTagRowClamp(card);
      } else if (contentCol) {
        contentCol.querySelectorAll(':scope > .rrs-tags-more-btn').forEach((b) => { b.hidden = true; });
      }

      const blockReason = checkCardBlocked(meta, domTitle, domAuthor, domTags);
      const isBlocked = Boolean(blockReason);
      card.classList.toggle('rrui-blocked-card', isBlocked);
      if (isBlocked) blockedCount += 1;

      if (contentCol) {
        let actionsBar = contentCol.querySelector(':scope > .rrs-card-actions');
        if (!actionsBar) {
          actionsBar = createCardActionsBar();
          contentCol.prepend(actionsBar);
        }
        const zoomB = actionsBar.querySelector('[data-rrs-act="zoom"]');
        const dlB = actionsBar.querySelector('[data-rrs-act="download"]');
        const rawSrc = (img && img.getAttribute('src')) || '';
        if (zoomB) zoomB.hidden = !(rawSrc && !rawSrc.endsWith('/resource/'));
        if (dlB) dlB.hidden = Boolean(meta && meta.license === 'private');
      }

      syncCardActionButtonsDom(card, path);

      if (savedItem) {
        const imgSrc = (img && (img.currentSrc || img.src)) || '';
        maybeEnrichSavedMetaFast(path, card, meta, domTitle, domAuthor, domTags, imgSrc);
      }

      const descP = contentCol && contentCol.querySelector(':scope > p');
      if (cardSlotChanged && descP) descP.classList.remove('rrui-desc-expanded');

      const fullDescText = (meta && meta.desc) || (descP && descP.textContent) || '';
      const fallbackProtonUrls = meta ? (meta.protonUrls || []) : extractProtonUrls(fullDescText);
      const fallbackAssetMention = meta ? meta.hasAssetMention : ASSET_MENTION_RE.test(`${domTitle} ${fullDescText}`);

      if (contentCol) {
        let badgeRow = contentCol.querySelector(':scope > .rrui-badge-row');
        if (meta || fallbackProtonUrls.length || fallbackAssetMention) {
          if (!badgeRow) {
            badgeRow = document.createElement('div');
            badgeRow.className = 'rrui-badge-row';
            badgeRow.dataset.rrsUi = '1';
            if (authorSpan) authorSpan.insertAdjacentElement('afterend', badgeRow);
            else if (heading) heading.insertAdjacentElement('afterend', badgeRow);
          }
          buildMetaBadges(badgeRow, meta, fallbackProtonUrls.length, fallbackAssetMention);
        } else if (badgeRow) {
          badgeRow.remove();
        }
      }

      if (contentCol && descP) {
        const needsExpand = fullDescText.length > 95 || fullDescText.includes('\n');
        let expBtn = contentCol.querySelector(':scope > .rrui-expand-desc-btn');
        if (needsExpand) {
          if (!expBtn) {
            expBtn = document.createElement('button');
            expBtn.type = 'button';
            expBtn.className = 'rrui-expand-desc-btn';
            expBtn.dataset.rrsUi = '1';
            expBtn.dataset.rrsAct = 'expand-desc';
            descP.insertAdjacentElement('afterend', expBtn);
          }
          expBtn.textContent = descP.classList.contains('rrui-desc-expanded') ? '收起简介 ▴' : '展开简介 ▾';
        } else if (expBtn) {
          descP.classList.remove('rrui-desc-expanded');
          expBtn.remove();
        }

        const urls = (meta && meta.extUrls) || extractUrlsFromText(fullDescText);
        const anchorEl = contentCol.querySelector(':scope > .rrui-expand-desc-btn') || descP;
        syncExtLinksRow(contentCol, anchorEl, 'afterend', urls);
      }
    }

    renderBlockedBanner(blockedCount);
    enhanceCreatorPage();
    renderPageFollowButtons();
    applyFilter();
  }

  function parseRgbColorStr(str) {
    if (!str) return null;
    const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)/i);
    if (!m) return null;
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
  }

  function relativeLuminance(c) {
    const chan = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * chan(c.r) + 0.7152 * chan(c.g) + 0.0722 * chan(c.b);
  }

  function syncDetailInlineDarkContrast(scheme, scopeRoot) {
    const detailPath = currentDetailPath();
    if (!detailPath) return;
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
      lastCheckedDarkDetailKey = '';
      return;
    }

    const topCard = scopeRoot || findDetailCardContainer();
    if (!topCard) return;
    const key = `${detailPath}:${(topCard.textContent || '').length}`;
    if (lastCheckedDarkDetailKey === key) return;
    lastCheckedDarkDetailKey = key;

    const candidates = topCard.querySelectorAll('[style*="color"], font[color]');
    candidates.forEach((el) => {
      if (el.closest('[data-rrs-ui]')) return;
      const cs = getComputedStyle(el);
      const fg = parseRgbColorStr(cs.color);
      if (!fg || fg.a < 0.1 || relativeLuminance(fg) >= 0.18) return;
      if (!el.dataset.rruiDarkFixed) {
        el.dataset.rruiOrigColor = el.style.getPropertyValue('color') || '';
        el.dataset.rruiOrigColorPri = el.style.getPropertyPriority('color') || '';
        el.dataset.rruiDarkFixed = '1';
      }
      el.style.setProperty('color', 'var(--rrui-text)', 'important');
    });
  }

  function enhanceDetailPage() {
    const detailPath = currentDetailPath();
    if (!detailPath) return;

    const cardId = idFromPath(detailPath);
    const meta = cardId ? cardMetaMap.get(cardId) : null;
    const topCard = findDetailCardContainer() || document.querySelector('div.container');
    if (!topCard) return;

    topCard.querySelectorAll('.rrui-detail-dl-strip, .rrw-page-dl-strip, .rrw-detail-button').forEach((n) => n.remove());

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

    topCard.querySelectorAll('a[href*="/?q=tag%3A"], a[href*="/?q=tag:"]').forEach((a) => {
      enhanceTagAnchorNode(a);
    });

    const detailTitleEl = topCard.querySelector('h1');
    const rightCol = (detailTitleEl && detailTitleEl.parentElement) || topCard;
    if (rightCol && rightCol !== topCard) rightCol.classList.add('rrs-detail-col');

    const creatorLink = topCard.querySelector('a[href^="/creator/"]');
    const authorRow = (creatorLink && creatorLink.parentElement) || detailTitleEl;
    const prose = topCard.querySelector('.prose');
    const proseText = (prose && prose.textContent) || '';

    if (authorRow) {
      let detailBar = rightCol.querySelector(':scope > .rrs-detail-actions');
      if (!detailBar) {
        detailBar = document.createElement('div');
        detailBar.className = 'rrs-detail-actions';
        detailBar.dataset.rrsUi = '1';

        const zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.className = 'rrs-detail-btn';
        zoomBtn.dataset.rrsDetailAct = 'zoom';
        zoomBtn.textContent = '🔍 查看原图';

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'rrs-detail-btn';
        dlBtn.dataset.rrsDetailAct = 'download';
        dlBtn.textContent = '⬇ 直接下载';

        const dlMarkBtn = document.createElement('button');
        dlMarkBtn.type = 'button';
        dlMarkBtn.className = 'rrs-detail-dlmark';
        dlMarkBtn.dataset.rrsDetailAct = 'dlmark';

        const heartBtn = document.createElement('button');
        heartBtn.type = 'button';
        heartBtn.className = 'rrs-detail-heart';
        heartBtn.dataset.rrsDetailAct = 'heart';

        detailBar.append(zoomBtn, dlBtn, dlMarkBtn, heartBtn);
        authorRow.insertAdjacentElement('afterend', detailBar);
      }
      const zoomB = detailBar.querySelector('[data-rrs-detail-act="zoom"]');
      if (zoomB) zoomB.hidden = !heroImg;
      syncDetailActionButtonsDom();
    }

    if (state.items[detailPath]) {
      const pageMeta = extractCurrentPageMeta();
      if (pageMeta) {
        maybeEnrichSavedMetaFast(detailPath, null, meta || {
          authorname: pageMeta.author,
          date: pageMeta.remoteDate,
          download: pageMeta.download,
          downloadNum: pageMeta.downloadNum,
          name: pageMeta.title,
        }, pageMeta.title, pageMeta.author, pageMeta.tags, pageMeta.image);
      }
    }

    const domProtonUrls = extractProtonUrls(proseText);
    const domAssetMention = ASSET_MENTION_RE.test(`${(detailTitleEl && detailTitleEl.textContent) || ''} ${proseText}`);
    const badgeAnchor = rightCol.querySelector(':scope > .rrs-detail-actions') || authorRow;
    if (badgeAnchor && (meta || domProtonUrls.length || domAssetMention)) {
      let badgeRow = rightCol.querySelector(':scope > .rrui-badge-row');
      if (!badgeRow) {
        badgeRow = document.createElement('div');
        badgeRow.className = 'rrui-badge-row';
        badgeRow.dataset.rrsUi = '1';
        badgeAnchor.insertAdjacentElement('afterend', badgeRow);
      }
      buildMetaBadges(badgeRow, meta, domProtonUrls.length, domAssetMention);
    }

    if (prose && prose.parentElement) {
      const extUrls = (meta && meta.extUrls) || extractUrlsFromText(proseText);
      syncExtLinksRow(prose.parentElement, prose, 'beforebegin', extUrls);
    }
    syncDetailInlineDarkContrast(resolveEffectiveScheme(readStoredTheme()), topCard);

    document.querySelectorAll('div.container code.border.whitespace-pre').forEach((codeEl) => {
      if (codeEl.dataset.rruiCopyReady === '1') return;
      codeEl.dataset.rruiCopyReady = '1';
      const wrap = document.createElement('div');
      wrap.className = 'rrui-copy-code-wrap';
      wrap.dataset.rrsUi = '1';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'rrui-btn';
      copyBtn.textContent = '📋 复制上方文本';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(codeEl.textContent || '');
          showToast('已复制到剪贴板');
        } catch {
          showToast('复制失败，请手动选中复制');
        }
      });
      codeEl.insertAdjacentElement('afterend', wrap);
      wrap.append(copyBtn);
    });
  }

  /* ==========================================================================
     Creator Page Toolbar + Follow Author Button
     ========================================================================== */

  function resolveCurrentCreatorName() {
    const m = location.pathname.match(/^\/creator\/([^/?#]+)/);
    return m ? normalizeAuthorName(m[1]) : '';
  }

  function isAuthorBlocked(authorName) {
    return Boolean(authorName && blockAuthorSet.has(authorName.toLowerCase()));
  }

  function syncCreatorMuteButton() {
    if (!creatorToolbar) return;
    const btn = creatorToolbar.querySelector('[data-rrui-creator-mute="1"]');
    if (!btn) return;
    const authorName = resolveCurrentCreatorName();
    const blocked = isAuthorBlocked(authorName);
    btn.textContent = blocked ? '🚫 已屏蔽此作者（点击解除）' : '🚫 屏蔽此作者';
    btn.setAttribute('aria-pressed', String(blocked));
  }

  function isCreatorPage() {
    return !IS_SIDEPANEL && /^\/creator\/[^/]+/.test(location.pathname);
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

    if (!creatorToolbar || !creatorToolbar.isConnected) {
      creatorToolbar = document.createElement('div');
      creatorToolbar.className = 'rrui-creator-toolbar';
      creatorToolbar.dataset.rrsUi = '1';
      projectsHeading.insertAdjacentElement('afterend', creatorToolbar);

      [
        { key: 'default', label: '默认顺序' },
        { key: 'latest', label: '最新上传' },
        { key: 'downloads', label: '最高下载' },
        { key: 'proton', label: '仅看含 Proton 盘' },
        { key: 'asset_mention', label: '仅看含 Asset/에셋' },
      ].forEach((m) => {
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
        if (isAuthorBlocked(authorName)) {
          removeBlockItem('authors', authorName);
          showToast(`已取消屏蔽作者 "${authorName}"`);
        } else if (confirm(`确定在列表中屏蔽作者 "${authorName}" 的作品吗？（可在顶栏 🚫 屏蔽 中随时恢复）`)) {
          addBlockItem('authors', authorName);
        }
        syncCreatorMuteButton();
      });
      creatorToolbar.append(muteAuthorBtn);
    }

    syncCreatorMuteButton();
    applyCreatorSortAndFilter(grid);
  }

  function applyCreatorSortAndFilter(grid) {
    if (!creatorToolbar || !grid) return;
    creatorToolbar.querySelectorAll('button[data-sort-key]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.sortKey === creatorSortMode));
    });
    const cards = Array.from(grid.querySelectorAll(':scope > a[href^="/character/"], :scope > a[href^="/preset/"], :scope > a[href^="/module/"]'));
    const q = creatorFilterText.trim().toLowerCase();

    cards.forEach((card) => {
      const id = idFromPath(card.getAttribute('href') || '');
      const meta = id ? cardMetaMap.get(id) : null;
      const protonOnlyFail = creatorSortMode === 'proton' && !(meta && meta.protonUrls && meta.protonUrls.length);
      const assetOnlyFail = creatorSortMode === 'asset_mention' && !(meta ? meta.hasAssetMention : ASSET_MENTION_RE.test(card.textContent || ''));
      const textFail = q && !`${(meta && meta.name) || ''} ${(meta && meta.desc) || ''} ${card.textContent || ''}`.toLowerCase().includes(q);
      card.classList.toggle('rrui-creator-filtered-out', Boolean(protonOnlyFail || assetOnlyFail || textFail));
    });

    const sorted = [...cards].sort((a, b) => {
      const mA = cardMetaMap.get(idFromPath(a.getAttribute('href') || ''));
      const mB = cardMetaMap.get(idFromPath(b.getAttribute('href') || ''));
      if (creatorSortMode === 'latest') return ((mB && mB.date) || 0) - ((mA && mA.date) || 0);
      if (creatorSortMode === 'downloads') return ((mB && mB.downloadNum) || 0) - ((mA && mA.downloadNum) || 0);
      return Number(a.dataset.rruiOrigIdx || 0) - Number(b.dataset.rruiOrigIdx || 0);
    });

    for (let i = 0; i < sorted.length; i += 1) {
      if (grid.children[i] !== sorted[i]) {
        sorted.forEach((node) => grid.append(node));
        break;
      }
    }
  }

  function renderPageFollowButtons() {
    if (IS_SIDEPANEL) return;
    const creatorName = resolveCurrentCreatorName();
    if (creatorName) {
      const followed = isAuthorFollowed(creatorName);
      const toolbarHost = creatorToolbar || document.querySelector('.rrui-creator-toolbar');
      const fallbackHeading = document.querySelector('div.container h1, div.container h2');
      let btn = document.querySelector('.rrw-creator-follow-btn');
      if (!btn && (toolbarHost || fallbackHeading)) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rrw-page-follow-btn rrw-creator-follow-btn';
        btn.dataset.rrsUi = '1';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const activeCreator = resolveCurrentCreatorName();
          if (activeCreator) toggleFollowAuthor(activeCreator);
        });
      }
      if (btn) {
        btn.textContent = followed ? '★ 已关注作者' : '⭐ 关注作者';
        btn.setAttribute('aria-pressed', String(followed));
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
      const authorLink = (detailCard && detailCard.querySelector('a[href^="/creator/"]')) || document.querySelector('a[href^="/creator/"]');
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
            btn.dataset.rrsUi = '1';
            btn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              const targetAuthor = btn.dataset.rrsAuthor || '';
              if (targetAuthor) toggleFollowAuthor(targetAuthor);
            });
            authorLink.insertAdjacentElement('afterend', btn);
          }
          btn.dataset.rrsAuthor = authorName;
          btn.textContent = followed ? '★ 已关注' : '⭐ 关注';
          btn.setAttribute('aria-pressed', String(followed));
          btn.title = followed ? `取消关注作者 ${authorName}` : `关注作者 ${authorName}`;
        }
      }
    }
  }

  /* ==========================================================================
     Multi-Tag Search Builder Bar & Search Input Enhancements ([P1] #6.2)
     ========================================================================== */

  function navigateWithQueryTokens(tokens) {
    const cleaned = tokens.map((t) => t.trim()).filter(Boolean).slice(0, 10);
    const url = new URL(`${baseOrigin()}/`);
    if (!IS_SIDEPANEL) {
      const cur = new URL(location.href);
      ['sort', 'mode', 'nsfw'].forEach((k) => {
        if (cur.searchParams.has(k)) url.searchParams.set(k, cur.searchParams.get(k) || '');
      });
    }
    applyRememberedNsfwToUrl(url);
    if (cleaned.length) url.searchParams.set('q', cleaned.join(' ').slice(0, 200));
    normalizeListQuery(url);
    spaNavigate(url.href);
  }

  function modifySearchToken(tokenToApply, mode) {
    const curQuery = !IS_SIDEPANEL ? (new URL(location.href).searchParams.get('q') || '') : '';
    const tokens = curQuery.split(/\s+/).filter(Boolean);
    const bare = tokenToApply.replace(/^!/, '');
    const lowerBare = bare.toLowerCase();
    const filtered = tokens.filter((t) => t.replace(/^!/, '').toLowerCase() !== lowerBare);
    if (mode === 'replace') navigateWithQueryTokens([bare]);
    else if (mode === 'append') { filtered.push(bare); navigateWithQueryTokens(filtered); }
    else if (mode === 'exclude') { filtered.push(`!${bare}`); navigateWithQueryTokens(filtered); }
    else if (mode === 'remove') navigateWithQueryTokens(filtered);
  }

  function renderActiveQueryBar() {
    if (IS_SIDEPANEL) return;
    const filterRow = Array.from(document.querySelectorAll('div.flex.w-full.flex-wrap.mt-2'))
      .find((row) => row.querySelector('div.border-l'));
    if (!isListPage() || !filterRow) {
      if (queryBar) queryBar.remove();
      queryBar = null;
      return;
    }
    if (!queryBar || !queryBar.isConnected) {
      queryBar = document.createElement('div');
      queryBar.className = 'rrui-query-bar';
      queryBar.dataset.rrsUi = '1';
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
      flipBtn.addEventListener('click', () => {
        navigateWithQueryTokens(tokens.map((t) => (t === tok ? (isNeg ? tok.slice(1) : `!${tok}`) : t)));
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => navigateWithQueryTokens(tokens.filter((t) => t !== tok)));
      chip.append(txt, flipBtn, delBtn);
      queryBar.append(chip);
    });

    const quick = document.createElement('div');
    quick.className = 'rrui-query-quick';
    [
      { action: () => modifySearchToken('desc:drive.proton.me', 'append'), label: '🌩️ 搜 Proton 盘卡' },
      { prefix: 'tag:', label: '+tag:' },
      { prefix: 'author:', label: '+author:' },
      { prefix: 'desc:', label: '+desc:' },
      { prefix: '!', label: '+!排除' },
    ].forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = item.label;
      b.addEventListener('click', () => {
        if (item.action) { item.action(); return; }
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

  function submitSearchPreservingNsfw(searchInput) {
    const q = (searchInput.value || '').trim();
    const nextUrl = new URL('/', location.origin);
    const cur = new URL(location.href);
    ['sort', 'mode', 'nsfw'].forEach((k) => {
      if (cur.searchParams.has(k)) nextUrl.searchParams.set(k, cur.searchParams.get(k) || '');
    });
    applyRememberedNsfwToUrl(nextUrl);
    if (q) nextUrl.searchParams.set('q', q);
    normalizeListQuery(nextUrl);
    spaNavigate(nextUrl.href);
  }

  function enhanceSearchBars() {
    if (IS_SIDEPANEL) return;
    const currentUrl = location.href;
    const urlChanged = currentUrl !== lastSyncedUrl;
    const queryFromUrl = new URL(currentUrl).searchParams.get('q') || '';

    document.querySelectorAll('input[placeholder="Search"]').forEach((searchInput) => {
      if (!(searchInput instanceof HTMLInputElement)) return;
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
          if (tagVal && (existing || e.shiftKey || nsfwPref === true)) {
            e.preventDefault();
            e.stopPropagation();
            modifySearchToken(`tag:${tagVal}`, (existing || e.shiftKey) ? 'append' : 'replace');
          }
        }, true);
      }

      const clearBtnExisting = wrapper.querySelector('.rrui-search-clear');
      if (wrapper.dataset.rruiSearchEnhanced === '1') {
        if (clearBtnExisting) clearBtnExisting.hidden = !searchInput.value;
        return;
      }
      wrapper.dataset.rruiSearchEnhanced = '1';

      // Intercept Enter on Search input & click on native search submit button when nsfwPref === true
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && nsfwPref === true) {
          e.preventDefault();
          e.stopPropagation();
          submitSearchPreservingNsfw(searchInput);
        }
      }, true);

      const submitBtn = Array.from(wrapper.children).find((el) => el.tagName === 'BUTTON' && !el.classList.contains('rrui-search-clear'));
      if (submitBtn) {
        submitBtn.addEventListener('click', (e) => {
          if (nsfwPref === true) {
            e.preventDefault();
            e.stopPropagation();
            submitSearchPreservingNsfw(searchInput);
          }
        }, true);
      }

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'rrui-search-clear';
      clearBtn.dataset.rrsUi = '1';
      clearBtn.textContent = '×';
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
          applyRememberedNsfwToUrl(url);
          normalizeListQuery(url);
          spaNavigate(url.href);
        } else {
          searchInput.focus();
        }
      });
      searchInput.addEventListener('input', () => { clearBtn.hidden = !searchInput.value; });
      wrapper.append(clearBtn);
    });

    lastSyncedUrl = currentUrl;
  }

  /* ==========================================================================
     Fix #4 & [P0] #1/#2: Multi-Task Concurrent Download Queue Manager
     ========================================================================== */

  let dlTrayEl = null;
  let dlTrayListEl = null;
  let dlTrayTitleEl = null;
  let dlTrayAutoHideTimer = null;
  let dlTaskSeq = 0;
  const activeDownloadTasks = new Map();

  function ensureDownloadTray() {
    if (dlTrayEl && dlTrayEl.isConnected) return dlTrayEl;
    dlTrayEl = document.createElement('div');
    dlTrayEl.className = 'rrs-dl-tray';
    dlTrayEl.dataset.rrsUi = '1';
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      dlTrayEl.setAttribute('popover', 'manual');
    }

    const head = document.createElement('div');
    head.className = 'rrs-dl-tray-head';
    dlTrayTitleEl = document.createElement('span');
    dlTrayTitleEl.className = 'rrs-dl-tray-title';

    const btns = document.createElement('div');
    btns.className = 'rrs-dl-tray-head-btns';
    const clearDoneBtn = document.createElement('button');
    clearDoneBtn.type = 'button';
    clearDoneBtn.className = 'rrs-dl-tray-btn';
    clearDoneBtn.textContent = '清理已完成';
    clearDoneBtn.addEventListener('click', () => {
      Array.from(activeDownloadTasks.entries()).forEach(([id, t]) => {
        if (t.status !== 'running') {
          t.rowEl.remove();
          activeDownloadTasks.delete(id);
        }
      });
      syncDownloadTrayHeader();
      if (activeDownloadTasks.size === 0) hideDownloadTray();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rrs-dl-tray-btn';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', hideDownloadTray);

    btns.append(clearDoneBtn, closeBtn);
    head.append(dlTrayTitleEl, btns);

    dlTrayListEl = document.createElement('div');
    dlTrayListEl.className = 'rrs-dl-tray-list';

    dlTrayEl.append(head, dlTrayListEl);
    document.body.append(dlTrayEl);
    return dlTrayEl;
  }

  function showDownloadTray() {
    if (dlTrayAutoHideTimer) {
      clearTimeout(dlTrayAutoHideTimer);
      dlTrayAutoHideTimer = null;
    }
    const tray = ensureDownloadTray();
    tray.hidden = false;
    if (typeof tray.showPopover === 'function') {
      try { tray.showPopover(); } catch {}
    }
  }

  function hideDownloadTray() {
    if (!dlTrayEl) return;
    if (typeof dlTrayEl.hidePopover === 'function') {
      try { dlTrayEl.hidePopover(); } catch {}
    }
    dlTrayEl.hidden = true;
  }

  function syncDownloadTrayHeader() {
    if (!dlTrayTitleEl) return;
    let running = 0;
    activeDownloadTasks.forEach((t) => { if (t.status === 'running') running += 1; });
    dlTrayTitleEl.textContent = running > 0
      ? `⬇ 并发下载中 (${running} 进行中 / 共 ${activeDownloadTasks.size})`
      : `⬇ 下载队列 (已完成 ${activeDownloadTasks.size})`;

    if (running === 0 && activeDownloadTasks.size > 0) {
      if (dlTrayAutoHideTimer) clearTimeout(dlTrayAutoHideTimer);
      dlTrayAutoHideTimer = setTimeout(() => {
        let stillRunning = 0;
        activeDownloadTasks.forEach((t) => { if (t.status === 'running') stillRunning += 1; });
        if (stillRunning === 0) hideDownloadTray();
      }, 5000);
    }
  }

  function createDownloadTaskEntry(label, onCancel) {
    showDownloadTray();
    const taskId = `dl-${Date.now()}-${++dlTaskSeq}`;
    const rowEl = document.createElement('div');
    rowEl.className = 'rrs-dl-task';
    rowEl.dataset.status = 'running';

    const top = document.createElement('div');
    top.className = 'rrs-dl-task-top';
    const nameEl = document.createElement('span');
    nameEl.className = 'rrs-dl-task-name';
    nameEl.textContent = label;

    const actBtn = document.createElement('button');
    actBtn.type = 'button';
    actBtn.className = 'rrs-dl-tray-btn';
    actBtn.textContent = '取消';

    top.append(nameEl, actBtn);

    const barEl = document.createElement('progress');
    barEl.className = 'rrui-dl-progress-bar';
    barEl.max = 100;

    const metaEl = document.createElement('div');
    metaEl.className = 'rrs-dl-task-meta';
    metaEl.textContent = '正在连接服务器...';

    rowEl.append(top, barEl, metaEl);
    dlTrayListEl.prepend(rowEl);

    const entry = { actBtn, barEl, metaEl, nameEl, onCancel, rowEl, status: 'running', taskId };
    actBtn.addEventListener('click', () => {
      if (entry.status === 'running' && typeof entry.onCancel === 'function') {
        entry.onCancel();
        updateDownloadTaskEntry(entry, { metaText: '已手动取消下载', pct: 0, status: 'canceled' });
      } else {
        rowEl.remove();
        activeDownloadTasks.delete(taskId);
        syncDownloadTrayHeader();
        if (activeDownloadTasks.size === 0) hideDownloadTray();
      }
    });

    activeDownloadTasks.set(taskId, entry);
    syncDownloadTrayHeader();
    return entry;
  }

  function updateDownloadTaskEntry(entry, { name, metaText, pct, status }) {
    if (!entry) return;
    if (name) entry.nameEl.textContent = name;
    if (metaText !== undefined) entry.metaEl.textContent = metaText;
    if (typeof pct === 'number' && Number.isFinite(pct)) {
      entry.barEl.value = Math.max(0, Math.min(100, pct));
    } else if (pct === null) {
      entry.barEl.removeAttribute('value');
    }
    if (status && status !== entry.status) {
      entry.status = status;
      entry.rowEl.dataset.status = status;
      entry.actBtn.textContent = status === 'running' ? '取消' : '×';
      syncDownloadTrayHeader();
    }
  }

  async function startConcurrentCardDownload(itemOrSpec) {
    const path = canonicalPath(itemOrSpec.path || `/character/${itemOrSpec.cardId}`);
    const cardId = itemOrSpec.cardId || idFromPath(path);
    if (!cardId) return;
    const shared = cardMetaMap.get(cardId) || null;
    const rawTitle = itemOrSpec.title || itemOrSpec.rawTitle || (shared && shared.name) || cardId;
    const safeTitle = safeFileName(rawTitle || cardId);
    const itemObj = state.items[path] || normalizeSingleWishlistItem(path, {
      author: itemOrSpec.author || (shared && shared.authorname) || '',
      descDigest: itemOrSpec.descDigest || (shared && shared.desc) || '',
      download: itemOrSpec.download || (shared && shared.download) || '',
      downloadType: itemOrSpec.downloadType || '',
      downloadUrl: itemOrSpec.downloadUrl || '',
      image: itemOrSpec.image || (shared && shared.img ? `https://sv.risuai.xyz/resource/${shared.img}` : ''),
      path,
      rawType: itemOrSpec.rawType || itemOrSpec.type || (shared && shared.type) || detectActiveListMode(),
      title: rawTitle,
      type: itemOrSpec.type || (shared && shared.type) || detectActiveListMode(),
    });

    const ctrl = new AbortController();
    const taskUi = createDownloadTaskEntry(safeTitle, () => ctrl.abort());

    // MV3 Background chrome.downloads path (stateless start + poll, never falls back to duplicate download once started!)
    if (typeof RRS_PLATFORM.startBackgroundDownload === 'function') {
      const candidates = downloadCandidates(itemObj);
      const bgRes = await RRS_PLATFORM.startBackgroundDownload({
        autoAddMeta: itemObj,
        candidates,
        cardId,
        path,
        safeTitle,
        stamp: formatYyMmDd(),
      }, (prog) => {
        if (ctrl.signal.aborted) return;
        const sizeStr = prog.total > 0
          ? `${formatBytes(prog.loaded)} / ${formatBytes(prog.total)} (${prog.pct}%)`
          : `${formatBytes(prog.loaded)}`;
        updateDownloadTaskEntry(taskUi, {
          metaText: `${prog.format || '后台下载'} · ${sizeStr}`,
          name: prog.filename || safeTitle,
          pct: prog.total > 0 ? prog.pct : null,
        });
      }, ctrl.signal);

      if (bgRes && bgRes.ok) {
        setItemDownloadedState(path, true, itemObj);
        updateDownloadTaskEntry(taskUi, {
          metaText: `✓ 后台下载完成 · 已自动入库 (${formatYyMmDd()})`,
          name: bgRes.filename || safeTitle,
          pct: 100,
          status: 'done',
        });
        return;
      }
      if (ctrl.signal.aborted || (bgRes && bgRes.canceled)) {
        updateDownloadTaskEntry(taskUi, { metaText: '已手动取消下载', pct: 0, status: 'canceled' });
        return;
      }
      if (bgRes && bgRes.started) {
        // chrome.downloads already started this transfer; do NOT start a duplicate foreground fetch!
        updateDownloadTaskEntry(taskUi, {
          metaText: bgRes.error ? `后台下载中断: ${bgRes.error}` : '已交由浏览器后台下载器接管',
          pct: bgRes.error ? 0 : 100,
          status: bgRes.error ? 'error' : 'done',
        });
        return;
      }
      // Only fall through to foreground streaming fetch when bgRes.fallback === true (before chrome.downloads started)
    }

    const res = await fetchBestCandidateBlob(itemObj, ctrl.signal, (waitSec, code) => {
      updateDownloadTaskEntry(taskUi, {
        metaText: `⚠️ 限流 (${code})，等待 ${waitSec}s 重试...`,
        pct: null,
      });
    }, (prog) => {
      const sizeStr = prog.total > 0
        ? `${formatBytes(prog.loaded)} / ${formatBytes(prog.total)} (${prog.pct}%)`
        : `${formatBytes(prog.loaded)}`;
      const speedStr = `${formatBytes(prog.speedBps)}/s`;
      updateDownloadTaskEntry(taskUi, {
        metaText: `${prog.format || 'card'} · ${sizeStr} · ${speedStr}`,
        name: prog.name || safeTitle,
        pct: prog.total > 0 ? prog.pct : null,
      });
    });

    if (ctrl.signal.aborted || res.aborted) {
      updateDownloadTaskEntry(taskUi, { metaText: '已手动取消下载', pct: 0, status: 'canceled' });
      return;
    }
    if (res.blob) {
      triggerDownload(res.blob, res.name);
      setItemDownloadedState(path, true, itemObj);
      updateDownloadTaskEntry(taskUi, {
        metaText: `✓ 完成 (${formatBytes(res.blob.size)}) · 已自动入库`,
        name: res.name,
        pct: 100,
        status: 'done',
      });
    } else {
      updateDownloadTaskEntry(taskUi, {
        metaText: `失败: ${res.error || '请进详情页检查协议限制'}`,
        pct: 0,
        status: 'error',
      });
    }
  }

  async function downloadSingleItem(item) {
    if (!item) return;
    await startConcurrentCardDownload(item);
  }

  /* ==========================================================================
     Fix #5 & [P1] #7.2: Dual Scroll Memory (with Popstate Clobber Lock) + Mini-Dock
     ========================================================================== */

  function readBrowseScrollMap() {
    try {
      const raw = sessionStorage.getItem(BROWSE_SCROLL_MAP_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function recordCurrentBrowseScroll() {
    if (IS_SIDEPANEL || currentDetailPath()) return;
    if (Date.now() < scrollRestoreLockUntil) return;
    try {
      const key = location.pathname + location.search;
      const map = readBrowseScrollMap();
      map[key] = { ts: Date.now(), y: Math.round(window.scrollY || 0) };
      const keys = Object.keys(map);
      if (keys.length > 30) delete map[keys[0]];
      sessionStorage.setItem(BROWSE_SCROLL_MAP_KEY, JSON.stringify(map));
    } catch {}
  }

  function tryRestoreBrowseScrollOnPopstate() {
    if (IS_SIDEPANEL || currentDetailPath()) return;
    const key = location.pathname + location.search;
    const map = readBrowseScrollMap();
    const entry = map[key];
    if (!entry || typeof entry.y !== 'number' || entry.y <= 0) return;

    const targetY = entry.y;
    scrollRestoreLockUntil = Date.now() + 1400;

    const attempt = (isFinal) => {
      if (currentDetailPath() || (location.pathname + location.search) !== key) {
        scrollRestoreLockUntil = 0;
        return;
      }
      window.scrollTo({ behavior: 'instant', top: targetY });
      if (Math.abs((window.scrollY || 0) - targetY) <= 20 || isFinal) {
        scrollRestoreLockUntil = 0;
      }
    };

    requestAnimationFrame(() => attempt(false));
    [60, 160, 350, 750, 1200].forEach((delay, idx, arr) => {
      setTimeout(() => attempt(idx === arr.length - 1), delay);
    });
  }

  function savePanelSessionState(modeOverride) {
    if (IS_SIDEPANEL) return;
    capturePanelScrollState();
    try {
      sessionStorage.setItem(PANEL_SESSION_KEY, JSON.stringify({
        activePath: lastVisitedWishlistPath,
        activeTitle: lastVisitedWishlistTitle,
        mode: modeOverride || panelDisplayMode,
        panelFilter,
        scrollTop: savedListScrollTop,
        searchQuery,
        selectedTags: Array.from(selectedTags),
        tagFilterMode,
      }));
    } catch {}
  }

  function restorePanelSessionOnBoot() {
    if (IS_SIDEPANEL) return;
    try {
      const raw = sessionStorage.getItem(PANEL_SESSION_KEY);
      if (!raw) return;
      const sess = JSON.parse(raw);
      if (!sess || typeof sess !== 'object') return;
      if (sess.panelFilter) panelFilter = sess.panelFilter;
      if (typeof sess.searchQuery === 'string') searchQuery = sess.searchQuery;
      if (typeof sess.scrollTop === 'number') savedListScrollTop = sess.scrollTop;
      if (sess.activePath) lastVisitedWishlistPath = sess.activePath;
      if (sess.activeTitle) lastVisitedWishlistTitle = sess.activeTitle;
      if (Array.isArray(sess.selectedTags)) {
        selectedTags.clear();
        sess.selectedTags.forEach((t) => selectedTags.add(t));
      }
      if (sess.tagFilterMode) tagFilterMode = sess.tagFilterMode;
      if (sess.mode === 'minimized') {
        panelDisplayMode = 'minimized';
        renderMinimizedWishlistUi();
      }
    } catch {}
  }

  function getActiveFilteredWishlistItems() {
    const sortedAllItems = sortWishlistItems(Object.values(state.items));
    const tabItems = panelFilter === 'character'
      ? sortedAllItems.filter((it) => wishlistGroupKey(it) === 'character')
      : panelFilter === 'preset'
        ? sortedAllItems.filter((it) => wishlistGroupKey(it) === 'preset')
        : panelFilter === 'module'
          ? sortedAllItems.filter((it) => wishlistGroupKey(it) === 'module')
          : panelFilter === 'proton'
            ? sortedAllItems.filter(itemHasProton)
            : panelFilter === 'updated'
              ? sortedAllItems.filter((it) => Boolean(it.hasUpdate))
              : sortedAllItems;
    return tabItems.filter((item) => matchesTagFilter(item) && matchesSearchQuery(item));
  }

  function hideMinimizedWishlistUi() {
    if (miniDockNode) miniDockNode.hidden = true;
    if (collapsedPillNode) collapsedPillNode.hidden = true;
    if (document.documentElement) delete document.documentElement.dataset.rrsMiniDock;
  }

  function renderMinimizedWishlistUi() {
    if (IS_SIDEPANEL) return;
    if (panelDisplayMode !== 'minimized') {
      hideMinimizedWishlistUi();
      return;
    }

    const compactMobile = isCompactDialogViewport();
    if (compactMobile) {
      if (miniDockNode) miniDockNode.hidden = true;
      if (document.documentElement) delete document.documentElement.dataset.rrsMiniDock;
      if (!collapsedPillNode || !collapsedPillNode.isConnected) {
        collapsedPillNode = document.createElement('div');
        collapsedPillNode.className = 'rrs-collapsed-pill';
        collapsedPillNode.dataset.rrsUi = '1';

        const restoreBtn = document.createElement('button');
        restoreBtn.type = 'button';
        restoreBtn.className = 'rrs-collapsed-restore';
        restoreBtn.addEventListener('click', () => openPanel({ restoreScroll: true }));

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'rrs-collapsed-close';
        closeBtn.textContent = '✕';
        closeBtn.title = '关闭收起条';
        closeBtn.addEventListener('click', () => {
          panelDisplayMode = 'closed';
          hideMinimizedWishlistUi();
          savePanelSessionState('closed');
        });

        collapsedPillNode.append(restoreBtn, closeBtn);
        document.body.append(collapsedPillNode);
      }
      const restoreB = collapsedPillNode.querySelector('.rrs-collapsed-restore');
      if (restoreB) {
        const titleHint = lastVisitedWishlistTitle ? ` · ${lastVisitedWishlistTitle}` : '';
        restoreB.textContent = `♥ 展开心愿单${titleHint}`;
      }
      collapsedPillNode.hidden = false;
      return;
    }

    if (collapsedPillNode) collapsedPillNode.hidden = true;
    if (!miniDockNode || !miniDockNode.isConnected) {
      miniDockNode = document.createElement('aside');
      miniDockNode.className = 'rrs-mini-dock';
      miniDockNode.dataset.rrsUi = '1';

      const head = document.createElement('div');
      head.className = 'rrs-mini-head';
      const titleEl = document.createElement('span');
      titleEl.className = 'rrs-mini-title';

      const headBtns = document.createElement('div');
      headBtns.className = 'rrs-mini-head-btns';

      const expandBtn = document.createElement('button');
      expandBtn.type = 'button';
      expandBtn.className = 'rrs-mini-btn rrs-mini-btn--primary';
      expandBtn.textContent = '↗ 恢复全屏';
      expandBtn.addEventListener('click', () => openPanel({ restoreScroll: true }));

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'rrs-mini-btn';
      closeBtn.textContent = '✕';
      closeBtn.title = '关闭心愿单小窗';
      closeBtn.addEventListener('click', () => {
        panelDisplayMode = 'closed';
        hideMinimizedWishlistUi();
        savePanelSessionState('closed');
      });

      headBtns.append(expandBtn, closeBtn);
      head.append(titleEl, headBtns);

      const listEl = document.createElement('div');
      listEl.className = 'rrs-mini-list';

      miniDockNode.append(head, listEl);
      document.body.append(miniDockNode);
    }

    const activeItems = getActiveFilteredWishlistItems();
    const titleNode = miniDockNode.querySelector('.rrs-mini-title');
    if (titleNode) titleNode.textContent = `♥ 心愿单小窗 (${activeItems.length})`;

    const listNode = miniDockNode.querySelector('.rrs-mini-list');
    listNode.innerHTML = '';
    let activeRowEl = null;

    activeItems.forEach((it) => {
      const row = document.createElement('a');
      row.className = `rrs-mini-row${it.path === lastVisitedWishlistPath ? ' is-last-visited' : ''}`;
      row.href = it.url || `${baseOrigin()}${it.path}`;
      row.addEventListener('click', (e) => handleWishlistItemNavigate(e, it, true));

      if (it.image) {
        const img = document.createElement('img');
        img.className = 'rrs-mini-thumb';
        img.src = it.image;
        img.alt = '';
        img.decoding = 'async';
        row.append(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'rrs-mini-thumb';
        row.append(ph);
      }

      const info = document.createElement('div');
      info.className = 'rrs-mini-info';
      const t = document.createElement('div');
      t.className = 'rrs-mini-item-title';
      t.textContent = it.title || it.path;
      const m = document.createElement('div');
      m.className = 'rrs-mini-item-meta';
      const parts = [wishlistGroupLabel(it)];
      if (it.author) parts.push(`By ${it.author}`);
      if (it.downloadedAt) parts.push(`✓ ${formatYyMmDd(it.downloadedAt)}`);
      m.textContent = parts.join(' · ');
      info.append(t, m);
      row.append(info);
      listNode.append(row);
      if (it.path === lastVisitedWishlistPath) activeRowEl = row;
    });

    miniDockNode.hidden = false;
    if (document.documentElement) document.documentElement.dataset.rrsMiniDock = '1';
    if (activeRowEl) {
      requestAnimationFrame(() => {
        activeRowEl.scrollIntoView({ block: 'nearest' });
      });
    }
  }

  function handleWishlistItemNavigate(event, item, fromMiniDock = false) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button === 1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const itemHref = item.url || `${baseOrigin()}${item.path}`;
    lastVisitedWishlistPath = item.path;
    lastVisitedWishlistTitle = item.title || item.path;

    if (IS_SIDEPANEL) {
      if (dialogContent) {
        dialogContent.querySelectorAll('.rrw-item.is-last-visited').forEach((el) => el.classList.remove('is-last-visited'));
        const row = renderedRowMap.get(item.path);
        if (row) row.classList.add('is-last-visited');
      }
      RRS_PLATFORM.navigateHostTab(itemHref);
      return;
    }

    if (!fromMiniDock) {
      capturePanelScrollState();
    }
    recordCurrentBrowseScroll();
    panelDisplayMode = 'minimized';
    savePanelSessionState('minimized');

    if (dialog && dialog.open) {
      dialog.close('minimized');
    }
    renderMinimizedWishlistUi();
    spaNavigate(itemHref);
  }

  /* ==========================================================================
     Wishlist Panel, O(1) Row Patching & Chunked Yield Rendering
     ========================================================================== */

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
          credentials: 'include',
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
        const resp = await fetch(new URL(`${canonicalPath(item.path)}/__data.json`, baseOrigin()).href, { credentials: 'include', signal: abortCtrl.signal });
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
    if (IS_SIDEPANEL || toolbar) return;
    document.querySelectorAll('.rrw-toolbar:not([data-rrs-suite="3"])').forEach((n) => n.remove());

    toolbar = document.createElement('div');
    toolbar.className = 'rrw-toolbar';
    toolbar.dataset.rrsUi = '1';
    toolbar.dataset.rrsSuite = '3';

    const sidepanelBtnHtml = RRS_PLATFORM.supportsSidePanel
      ? '<button type="button" data-rrw-action="sidepanel" title="在浏览器右侧原生侧边栏常驻打开心愿单">📑 侧边栏</button>'
      : '';

    toolbar.innerHTML = `
      <button type="button" data-rrw-action="open">♡ 心愿单 <span data-rrw-count>0</span><span class="rrw-update-dot" data-rrw-updates hidden>0</span></button>
      ${sidepanelBtnHtml}
      <button type="button" data-rrw-action="filter" aria-pressed="false">只看心愿</button>
    `;
    toolbar.addEventListener('click', (event) => {
      const btn = event.target instanceof Element ? event.target.closest('button[data-rrw-action]') : null;
      if (!btn) return;
      const act = btn.dataset.rrwAction;
      if (act === 'open') {
        openPanel({ restoreScroll: true });
        return;
      }
      if (act === 'sidepanel' && typeof RRS_PLATFORM.openNativeSidePanel === 'function') {
        RRS_PLATFORM.openNativeSidePanel();
        return;
      }
      if (act === 'filter') {
        filterEnabled = !filterEnabled;
        btn.setAttribute('aria-pressed', String(filterEnabled));
        applyFilter();
      }
    });
    document.body.append(toolbar);
    updateToolbar();
  }

  function updateToolbar() {
    if (!toolbar) return;
    const all = Object.values(state.items);
    const countNode = toolbar.querySelector('[data-rrw-count]');
    if (countNode) countNode.textContent = String(all.length);

    let updateCount = 0;
    for (let i = 0; i < all.length; i += 1) {
      if (all[i].hasUpdate) updateCount += 1;
    }
    const updNode = toolbar.querySelector('[data-rrw-updates]');
    if (updNode) {
      updNode.hidden = updateCount === 0;
      updNode.textContent = `✨${updateCount}`;
    }
    const filterButton = toolbar.querySelector('[data-rrw-action="filter"]');
    if (filterButton) filterButton.setAttribute('aria-pressed', String(filterEnabled));
  }

  function isPanelRenderedOpen() {
    if (IS_SIDEPANEL) return Boolean(dialog && dialog.isConnected);
    return Boolean(dialog && dialog.open);
  }

  function ensureDialog() {
    if (dialog && dialog.isConnected) return dialog;

    dialog = document.createElement('dialog');
    dialog.className = 'rrw-dialog';
    dialog.dataset.rrsUi = '1';
    if (!IS_SIDEPANEL) {
      dialog.setAttribute('closedby', 'any');
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        let pressedOutside = false;
        const isOutside = (e) => {
          const r = dialog.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        dialog.addEventListener('pointerdown', (e) => { pressedOutside = e.target === dialog && isOutside(e); });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && e.target === dialog && isOutside(e)) dialog.close();
          pressedOutside = false;
        });
      }
    }

    dialog.addEventListener('close', () => {
      const reason = dialog.returnValue;
      dialog.returnValue = '';
      editingNotePath = '';
      if (reason !== 'minimized') {
        panelDisplayMode = 'closed';
        savePanelSessionState('closed');
      }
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
    searchInputNode.value = searchQuery;
    searchInputNode.addEventListener('input', () => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        searchQuery = searchInputNode.value;
        savedListScrollTop = 0;
        renderPanelBody();
      }, 120);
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
    dialogStatusNode.hidden = true;

    dialog.append(header, desktopQuickBarNode, controlsFoldNode, dialogContent, dialogProgressNode, dialogStatusNode);
    document.body.append(dialog);
    return dialog;
  }

  function openPanel(opts = {}) {
    hideMinimizedWishlistUi();
    panelDisplayMode = 'modal';
    const dlg = ensureDialog();
    if (!IS_SIDEPANEL && !dlg.open) dlg.showModal();
    else if (IS_SIDEPANEL) dlg.setAttribute('open', '');
    renderPanelBody({ preserveScroll: Boolean(opts.restoreScroll) });
    savePanelSessionState('modal');
  }

  function closePanel() {
    panelDisplayMode = 'closed';
    hideMinimizedWishlistUi();
    savePanelSessionState('closed');
    if (dialog && dialog.open && !IS_SIDEPANEL) dialog.close();
  }

  function minimizePanelManual() {
    if (IS_SIDEPANEL) return;
    capturePanelScrollState();
    panelDisplayMode = 'minimized';
    savePanelSessionState('minimized');
    if (dialog && dialog.open) dialog.close('minimized');
    renderMinimizedWishlistUi();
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
    if (listEl && isPanelRenderedOpen()) savedListScrollTop = listEl.scrollTop;
    const ioEl = dialogContent.querySelector('.rrw-io-drawer');
    if (ioEl && isPanelRenderedOpen()) savedIoScrollTop = ioEl.scrollTop;
    if (controlsActionsNode && isPanelRenderedOpen()) savedActionsScrollLeft = controlsActionsNode.scrollLeft;
  }

  function updateSelectionSummaryCounters() {
    if (!dialog) return;
    const selectedCount = Array.from(selectedPaths).filter((p) => Boolean(state.items[p])).length;
    const cntEl = dialog.querySelector('.rrw-selected-count');
    if (cntEl) {
      const shownCount = renderedRowMap.size;
      cntEl.textContent = `显示 ${shownCount} · 已选 ${selectedCount}`;
    }
    const batchQuick = dialog.querySelector('[data-rrs-batch-tag-btn="1"]');
    if (batchQuick) batchQuick.textContent = selectedCount ? `🏷️ 批量Tag(${selectedCount})` : '🏷️ 批量Tag';
  }

  function patchOrRenderWishlistItem(path) {
    if (!isPanelRenderedOpen() || ioDrawerOpen || panelFilter === 'authors') return;
    const existingRow = renderedRowMap.get(path);
    const item = state.items[path];
    if (!item || !existingRow || !existingRow.isConnected) {
      renderPanelBody();
      return;
    }
    const deferred = existingRow.classList.contains('rrw-item--deferred');
    const replacement = createWishlistRow(item, deferred ? 99 : 0);
    existingRow.replaceWith(replacement);
    renderedRowMap.set(path, replacement);
    updateSelectionSummaryCounters();
  }

  async function yieldToMainThread() {
    if (typeof window !== 'undefined' && 'scheduler' in window && typeof window.scheduler.yield === 'function') {
      await window.scheduler.yield();
    } else {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  function renderPanelBody(opts = {}) {
    if (!dialog || !dialogContent) return;
    if (!opts.preserveScroll) capturePanelScrollState();
    const targetScrollTop = savedListScrollTop;
    const myGen = ++listRenderGeneration;

    const sortedAllItems = sortWishlistItems(Object.values(state.items));
    const characterItems = [];
    const presetItems = [];
    const moduleItems = [];
    const protonItems = [];
    const updatedItems = [];

    for (let i = 0; i < sortedAllItems.length; i += 1) {
      const it = sortedAllItems[i];
      const gk = wishlistGroupKey(it);
      if (gk === 'character') characterItems.push(it);
      else if (gk === 'preset') presetItems.push(it);
      else if (gk === 'module') moduleItems.push(it);
      if (itemHasProton(it)) protonItems.push(it);
      if (it.hasUpdate) updatedItems.push(it);
    }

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
      titleNode.textContent = ioDrawerOpen ? '导入 / 导出中心' : `心愿单 (${sortedAllItems.length})`;
    }

    const headerQuick = dialog.querySelector('.rrw-header-quick');
    if (headerQuick) {
      headerQuick.innerHTML = '';
      if (taskRunning) {
        const stopQuickBtn = actionBtn('⏹ 停止', stopActiveBatchTask);
        stopQuickBtn.className = 'rrw-btn-stop';
        headerQuick.append(stopQuickBtn);
      }
      if (!compact && !ioDrawerOpen && panelFilter !== 'authors') {
        const seg = document.createElement('div');
        seg.className = 'rrw-layout-seg';
        const masonryBtn = actionBtn('⊞ 瀑布流', () => { writeDesktopLayoutMode('masonry'); renderPanelBody(); });
        masonryBtn.setAttribute('aria-pressed', String(desktopLayoutMode === 'masonry'));
        const listBtn = actionBtn('☰ 列表', () => { writeDesktopLayoutMode('list'); renderPanelBody(); });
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
        foldBtn.setAttribute('aria-pressed', String(expanded || (compact && activeFilterMarks > 0)));
        headerQuick.append(foldBtn);
      }
      const ioDrawerBtn = actionBtn(ioDrawerOpen ? '← 返回列表' : '⇄ 导入/更多', () => {
        ioDrawerOpen = !ioDrawerOpen;
        renderPanelBody();
      });
      ioDrawerBtn.setAttribute('aria-pressed', String(ioDrawerOpen));
      headerQuick.append(ioDrawerBtn);

      if (!IS_SIDEPANEL) {
        const minBtn = actionBtn(compact ? '— 收起' : '↙ 小窗', minimizePanelManual);
        minBtn.title = compact ? '收起为底部快捷恢复胶囊' : '缩小为右下角非模态悬浮小窗';
        const closeButton = actionBtn(compact ? '✕' : '关闭', closePanel);
        headerQuick.append(minBtn, closeButton);
      }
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
        controlsActionsNode.append(stopBtn);
      }
      const checkUpdBtn = actionBtn(checkingUpdates ? '检查中...' : '🔄 同步更新/下载量', checkAllWishlistUpdates);
      checkUpdBtn.disabled = taskRunning;
      const zipDownloadBtn = actionBtn('📦 打包ZIP', () => downloadSelectedAsZip(sortedAllItems));
      zipDownloadBtn.disabled = taskRunning;
      const downloadSelectedButton = actionBtn('⬇ 逐个下载', () => downloadSelectedItems(sortedAllItems));
      downloadSelectedButton.disabled = taskRunning;
      const exportLinksBtn = actionBtn(
        selectedCount ? `📄 日期+标题+网址(${selectedCount})` : '📄 日期+标题+网址',
        () => exportDateTitleUrlTxt(getExportScopeItems(sortedAllItems, activeItems))
      );
      exportLinksBtn.className = 'rrw-btn-accent';
      const exportJsonBtn = actionBtn(
        selectedCount ? `📤 导出JSON(${selectedCount})` : '📤 导出JSON',
        () => {
          if (selectedCount) exportWishlist(sortedAllItems.filter((it) => selectedPaths.has(it.path)), 'risurealm-wishlist-selected');
          else exportWishlist(sortedAllItems, 'risurealm-wishlist');
        }
      );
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
          batchTagQuickBtn.dataset.rrsBatchTagBtn = '1';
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
          sortedAllItems, characterItems, presetItems, moduleItems,
          protonItems, updatedItems, tabItems, activeItems, selectedCount, !compact
        ));
      }
    }

    renderedRowMap.clear();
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
      empty.textContent = '还没有加入心愿单的角色卡、预设或模块。点击卡片右上角的 ♡ 收藏，或点上方“⇄ 导入/更多”导入。';
      dialogContent.append(empty);
      syncStatusNode();
      return;
    }

    if (!activeItems.length) {
      const empty = document.createElement('div');
      empty.className = 'rrw-empty';
      empty.textContent = (searchQuery.trim() || selectedTags.size)
        ? '没有符合当前搜索或 Tag 筛选条件的项目。'
        : '该分类下暂无项目。';
      dialogContent.append(empty);
      syncStatusNode();
      return;
    }

    const list = document.createElement('div');
    list.className = useMasonry ? 'rrw-list is-masonry' : 'rrw-list';
    list.addEventListener('scroll', () => {
      savedListScrollTop = list.scrollTop;
    }, { passive: true });
    dialogContent.append(list);

    const syncCount = targetScrollTop > 600 ? Math.min(activeItems.length, 160) : Math.min(activeItems.length, 28);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < syncCount; i += 1) {
      const row = createWishlistRow(activeItems[i], i);
      renderedRowMap.set(activeItems[i].path, row);
      frag.append(row);
    }
    list.append(frag);
    list.scrollTop = targetScrollTop;

    if (syncCount < activeItems.length) {
      (async () => {
        let idx = syncCount;
        let deadline = performance.now() + 45;
        while (idx < activeItems.length) {
          if (myGen !== listRenderGeneration || !list.isConnected) return;
          const batchFrag = document.createDocumentFragment();
          while (idx < activeItems.length && performance.now() < deadline) {
            const row = createWishlistRow(activeItems[idx], idx);
            renderedRowMap.set(activeItems[idx].path, row);
            batchFrag.append(row);
            idx += 1;
          }
          list.append(batchFrag);
          if (targetScrollTop > 0 && Math.abs(list.scrollTop - targetScrollTop) > 40) {
            list.scrollTop = targetScrollTop;
          }
          if (idx < activeItems.length) {
            await yieldToMainThread();
            deadline = performance.now() + 45;
          }
        }
        updateSelectionSummaryCounters();
      })();
    } else if (lastVisitedWishlistPath && targetScrollTop === 0) {
      const visitedEl = renderedRowMap.get(lastVisitedWishlistPath);
      if (visitedEl) {
        requestAnimationFrame(() => visitedEl.scrollIntoView({ block: 'nearest' }));
      }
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
      } catch {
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
      if (!IS_SIDEPANEL) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      link.addEventListener('click', (ev) => {
        if (IS_SIDEPANEL) {
          ev.preventDefault();
          RRS_PLATFORM.navigateHostTab(link.href);
        }
      });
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
        if (IS_SIDEPANEL) RRS_PLATFORM.navigateHostTab(link.href);
        else window.open(link.href, '_blank', 'noopener,noreferrer');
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



  function createWishlistRow(item, renderIndex = 0) {
    const isLastVisited = item.path === lastVisitedWishlistPath;
    const isDeferred = renderIndex >= 15;
    const row = document.createElement('article');
    row.className = `rrw-item${item.hasUpdate ? ' has-update' : ''}${isLastVisited ? ' is-last-visited' : ''}${isDeferred ? ' rrw-item--deferred' : ''}`;
    row.dataset.rrwPath = item.path;

    const checkLabel = document.createElement('label');
    checkLabel.className = 'rrw-check-label';
    const checkbox = document.createElement('input');
    checkbox.className = 'rrw-item-check';
    checkbox.type = 'checkbox';
    checkbox.checked = selectedPaths.has(item.path);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selectedPaths.add(item.path);
      else selectedPaths.delete(item.path);
      updateSelectionSummaryCounters();
    });
    checkLabel.append(checkbox);

    const itemHref = item.url || `${baseOrigin()}${item.path}`;
    const thumbCol = document.createElement('div');
    thumbCol.className = 'rrw-thumb-col';
    const thumbLink = document.createElement('a');
    thumbLink.className = 'rrw-item-thumb-link';
    thumbLink.href = itemHref;
    thumbLink.title = `当前页打开 ${item.title || item.path}（心愿单自动缩小/收起）`;
    thumbLink.addEventListener('click', (e) => handleWishlistItemNavigate(e, item, false));

    if (item.image) {
      const img = document.createElement('img');
      img.className = 'rrw-item-thumb';
      img.alt = item.title || '';
      img.decoding = 'async';
      if (isDeferred) img.loading = 'lazy';
      img.width = 72;
      img.height = 72;
      img.src = item.image;
      thumbLink.append(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'rrw-item-thumb-placeholder';
      placeholder.textContent = wishlistGroupLabel(item);
      thumbLink.append(placeholder);
    }
    thumbCol.append(thumbLink);

    const dlToggleBtn = document.createElement('button');
    dlToggleBtn.type = 'button';
    dlToggleBtn.className = 'rrw-thumb-dl-btn';
    const isDl = Boolean(item.downloadedAt);
    dlToggleBtn.setAttribute('aria-pressed', String(isDl));
    dlToggleBtn.textContent = isDl ? `✓ ${formatYyMmDd(item.downloadedAt)}` : '☐ 入库';
    dlToggleBtn.title = isDl
      ? `已入库/已下载（标记时间：${formatFullDateTime(item.downloadedAt)}），点击取消标记`
      : '手动标记为已入库/已下载并记录时间戳';
    dlToggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setItemDownloadedState(item.path, !isDl, item);
    });
    thumbCol.append(dlToggleBtn);

    const mainCol = document.createElement('div');
    mainCol.className = 'rrw-item-main';

    const link = document.createElement('a');
    link.className = 'rrw-item-link';
    link.href = itemHref;
    link.addEventListener('click', (e) => handleWishlistItemNavigate(e, item, false));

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
      tagsEl.title = tagsText;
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
        }, { singlePath: item.path });
      });
      ackBtn.className = 'rrw-icon-btn';
      ackBtn.title = '标记更新已读';
      rowActions.append(ackBtn);
    }

    const noteBtn = actionBtn('✎', () => {
      const prevEditing = editingNotePath;
      editingNotePath = editingNotePath === item.path ? '' : item.path;
      if (prevEditing && prevEditing !== item.path) patchOrRenderWishlistItem(prevEditing);
      patchOrRenderWishlistItem(item.path);
    });
    noteBtn.className = 'rrw-icon-btn';
    noteBtn.title = '编辑私人备注与工作流标签';
    noteBtn.setAttribute('aria-pressed', String(editingNotePath === item.path));

    const remove = actionBtn('×', () => {
      selectedPaths.delete(item.path);
      if (editingNotePath === item.path) editingNotePath = '';
      const rowNode = renderedRowMap.get(item.path);
      if (rowNode && rowNode.isConnected) {
        rowNode.remove();
        renderedRowMap.delete(item.path);
      }
      mutateStore((items) => {
        if (!items[item.path]) return false;
        delete items[item.path];
        return true;
      }, { silentUi: true, singlePath: item.path });
      if (!IS_SIDEPANEL) {
        document.querySelectorAll(`a.rrs-card[data-rrs-path="${CSS.escape(item.path)}"]`).forEach((c) => syncCardActionButtonsDom(c, item.path));
        syncDetailActionButtonsDom();
        updateToolbar();
      }
      updateSelectionSummaryCounters();
      if (Object.keys(state.items).length === 0 || renderedRowMap.size === 0) renderPanelBody();
    });
    remove.className = 'rrw-icon-btn';
    remove.title = '移除';

    const singleDlBtn = actionBtn('⬇', () => downloadSingleItem(item));
    singleDlBtn.className = 'rrw-icon-btn rrw-single-dl-btn';
    singleDlBtn.title = '并发下载此卡（独立进度队列 + _yy_mm_dd 时间戳）';

    rowActions.append(singleDlBtn, noteBtn, remove);
    row.append(checkLabel, thumbCol, mainCol, rowActions);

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
        }, { singlePath: item.path });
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
      }, { singlePath: item.path });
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
      }, { singlePath: item.path });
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
        }, { singlePath: item.path });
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
      }, { singlePath: item.path });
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
      } catch {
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
      } catch {
        // Fall through to line parser
      }
    }

    const items = {};
    const lines = trimmed.split(/\r?\n/);

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) return;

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
        downloadUrl: sanitizeTrustedDownloadUrl(item.downloadUrl || ''),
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
          const response = await fetch(candidate.url, { credentials: 'include', signal });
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
    } catch {
      try {
        message = (await response.text()).slice(0, 120).trim();
      } catch {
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

    const safeStoredDlUrl = sanitizeTrustedDownloadUrl(item.downloadUrl);
    if (safeStoredDlUrl) {
      item = { ...item, downloadUrl: safeStoredDlUrl };
      candidates.push({
        format: downloadFormatFromUrl(item.downloadUrl),
        name: appendDateStampToFileName(safeFileNameWithExt(item.downloadName) || downloadNameFromUrl(title, item.downloadUrl)),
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
    if (format.includes('risum')) return appendDateStampToFileName(`${title}.risum`);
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
    const cleaned = String(name || '')
      .replace(/[\p{Cc}\\/:*?"<>|]+/gu, '_')
      .replace(/\.{2,}/g, '_').replace(/^[.\s]+|[.\s]+$/g, '')
      .slice(0, 120);
    return cleaned || 'risurealm-card';
  }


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
    applyRememberedNsfwToUrl(url);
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



  /* ==========================================================================
     Global Delegated Event Dispatch (1 listener for all 60 cards + NSFW links!)
     ========================================================================== */

  function findOpenOptionsButton() {
    const menus = document.querySelectorAll('button.relative > div[role="menu"]');
    return menus[0] ? menus[0].parentElement : null;
  }

  function handleGlobalPointerDown(event) {
    const t = event.target instanceof Element ? event.target : null;
    if (!t) return;
    if (t.closest('.rrs-card-actions, .rrs-tags-more-btn, .rrui-tag-actions')) {
      event.stopPropagation();
    }
  }

  function handleGlobalClick(event) {
    const targetEl = event.target instanceof Element ? event.target : null;
    if (!targetEl) return;

    const cardActBtn = targetEl.closest('[data-rrs-act]');
    if (cardActBtn) {
      const splitOwner = cardActBtn.closest('div.ml-4[data-rrs-owner-path]');
      const card = cardActBtn.closest('a.rrs-card')
        || (splitOwner && splitOwner.previousElementSibling && splitOwner.previousElementSibling.matches('a.rrs-card') ? splitOwner.previousElementSibling : null);
      if (card) {
        event.preventDefault();
        event.stopPropagation();
        const act = cardActBtn.dataset.rrsAct;
        const path = canonicalPath(card.getAttribute('href') || card.href);
        const cardId = idFromPath(path);
        const meta = cardId ? cardMetaMap.get(cardId) : null;
        if (act === 'heart') {
          toggleCardWishlist(card);
        } else if (act === 'dlmark') {
          const curDone = Boolean(state.items[path] && state.items[path].downloadedAt);
          setItemDownloadedState(path, !curDone, { cardEl: card });
          showToast(!curDone ? `已标记已入库 (${formatYyMmDd()})` : '已取消已入库标记');
        } else if (act === 'zoom') {
          const img = card.querySelector('img');
          const src = img && (img.currentSrc || img.src);
          const h = (resolveCardScope(card) || card).querySelector('h2, h3');
          if (src) openLightbox(src, (h && h.textContent.trim()) || (meta && meta.name) || 'Cover');
        } else if (act === 'download') {
          const h = (resolveCardScope(card) || card).querySelector('h2, h3');
          const img = card.querySelector('img');
          startConcurrentCardDownload({
            cardId,
            image: (img && (img.currentSrc || img.src)) || '',
            path,
            rawType: (meta && meta.type) || '',
            title: (h && h.textContent.trim()) || (meta && meta.name) || cardId,
            type: (meta && meta.type) || detectActiveListMode(),
          });
        } else if (act === 'expand-desc') {
          const descP = (resolveCardScope(card) || card).querySelector('p');
          if (descP) {
            const expanded = descP.classList.toggle('rrui-desc-expanded');
            cardActBtn.textContent = expanded ? '收起简介 ▴' : '展开简介 ▾';
          }
        }
        return;
      }
    }

    const moreTagsBtn = targetEl.closest('button.rrs-tags-more-btn');
    if (moreTagsBtn) {
      event.preventDefault();
      event.stopPropagation();
      const tagWrap = moreTagsBtn.previousElementSibling;
      if (tagWrap && tagWrap.classList.contains('rrs-tags-wrap')) {
        const nextCollapsed = tagWrap.dataset.rrsCollapsed === '0' ? '1' : '0';
        tagWrap.dataset.rrsCollapsed = nextCollapsed;
        const hiddenCount = Number(tagWrap.dataset.rrsHiddenCount || 0);
        moreTagsBtn.textContent = nextCollapsed === '1' ? `+${hiddenCount} 展开` : '收起标签 ▴';
      }
      return;
    }

    const detailActBtn = targetEl.closest('[data-rrs-detail-act]');
    if (detailActBtn) {
      event.preventDefault();
      event.stopPropagation();
      const act = detailActBtn.dataset.rrsDetailAct;
      const detailPath = currentDetailPath();
      if (!detailPath) return;
      if (act === 'heart') {
        toggleDetailWishlist();
      } else if (act === 'dlmark') {
        const curDone = Boolean(state.items[detailPath] && state.items[detailPath].downloadedAt);
        setItemDownloadedState(detailPath, !curDone, extractCurrentPageMeta() || {});
        showToast(!curDone ? `已标记已入库 (${formatYyMmDd()})` : '已取消已入库标记');
      } else if (act === 'zoom') {
        const topCard = findDetailCardContainer() || document.querySelector('div.container');
        const heroImg = topCard && topCard.querySelector('img:not(.cc)');
        if (heroImg) openLightbox(heroImg.currentSrc || heroImg.src, heroImg.alt || document.title);
      } else if (act === 'download') {
        const pm = extractCurrentPageMeta() || { path: detailPath };
        startConcurrentCardDownload(pm);
      }
      return;
    }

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

    const anchor = targetEl.closest('a[href]');
    if (anchor && !anchor.dataset.rrsInternalNav && !anchor.target && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      const rawHref = anchor.getAttribute('href') || '';
      if (rawHref === '/' || rawHref.startsWith('/?')) {
        try {
          const dest = new URL(rawHref, location.origin);
          if (dest.origin === location.origin && dest.pathname === '/') {
            if (nsfwPref === true && dest.searchParams.get('nsfw') !== 'true') {
              event.preventDefault();
              event.stopPropagation();
              applyRememberedNsfwToUrl(dest);
              normalizeListQuery(dest);
              spaNavigate(dest.href);
              return;
            }
          }
        } catch {}
      }

      if (rawHref.includes('/api/v1/download/')) {
        const m = rawHref.match(/\/api\/v1\/download\/([^/]+)\/([^/?#]+)/);
        if (m) {
          const fmt = m[1].toLowerCase();
          const id = m[2];
          const curDlAttr = anchor.getAttribute('download');
          if (curDlAttr) {
            anchor.setAttribute('download', appendDateStampToFileName(curDlAttr));
          }
          const detailPath = currentDetailPath();
          const targetPath = (detailPath && detailPath.endsWith(`/${id}`))
            ? detailPath
            : `${fmt.includes('preset') ? '/preset/' : (fmt.includes('module') || fmt.includes('lorebook') ? '/module/' : '/character/')}${id}`;
          setItemDownloadedState(targetPath, true, detailPath ? (extractCurrentPageMeta() || {}) : {});
        }
      }

      if (anchor.classList.contains('rrs-card')) {
        recordCurrentBrowseScroll();
      }
    }

    const openOptionsBtn = findOpenOptionsButton();
    if (openOptionsBtn && event.target instanceof Node && !openOptionsBtn.contains(event.target)) {
      openOptionsBtn.click();
    }
  }

  function isEditableTarget(el) {
    return el instanceof Element && Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function handleGlobalKeydown(event) {
    if (IS_SIDEPANEL) return;
    if (event.key === 'Escape') {
      const openOptionsBtn = findOpenOptionsButton();
      if (openOptionsBtn) {
        event.stopPropagation();
        openOptionsBtn.click();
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
    if (event.key === 'ArrowLeft' && currentPage() > 1) {
      event.preventDefault();
      goToPage(currentPage() - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToPage(currentPage() + 1);
    }
  }

  /* ==========================================================================
     Unified Lifecycle, Single Self-Filtered MutationObserver & Hydration Gate
     ========================================================================== */

  function applyFilter() {
    if (IS_SIDEPANEL) return;
    document.documentElement.classList.toggle('rrw-filtering', filterEnabled && !currentDetailPath());
  }

  function refreshAll(options = {}) {
    if (!IS_SIDEPANEL && hydrationCompleted) {
      if (!options.skipCardScan) {
        document.querySelectorAll('a.rrs-card').forEach((card) => {
          const p = card.dataset.rrsPath || canonicalPath(card.getAttribute('href') || '');
          if (p) syncCardActionButtonsDom(card, p);
        });
      }
      syncDetailActionButtonsDom();
      renderPageFollowButtons();
      applyFilter();
      updateToolbar();
    }
    if (isPanelRenderedOpen()) renderPanelBody();
    if (panelDisplayMode === 'minimized') renderMinimizedWishlistUi();
  }

  function runEnhancements() {
    if (!hydrationCompleted || IS_SIDEPANEL) return;
    ensureTopNavControls();
    enhanceSortBar();
    renderActiveQueryBar();
    enhanceSearchBars();
    enhanceCardsAndTags();
    renderPager();
    renderToolbar();
    updateToolbar();
  }

  function scheduleEnhancements() {
    if (abortedByCoexistence || !hydrationCompleted || IS_SIDEPANEL || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      runEnhancements();
      scheduleScrollControls();
    });
  }

  function observeSingleUnifiedDom() {
    new MutationObserver((mutations) => {
      let hasExternalChange = false;
      for (let i = 0; i < mutations.length; i += 1) {
        const m = mutations[i];
        const target = m.target;
        if (!(target instanceof Element)) {
          hasExternalChange = true;
          break;
        }
        if (target.closest('[data-rrs-ui]')) continue;
        const added = m.addedNodes;
        const removed = m.removedNodes;
        if (added.length + removed.length > 0) {
          let allOurs = true;
          for (let j = 0; j < added.length; j += 1) {
            const n = added[j];
            if (!(n instanceof Element) || (!n.dataset.rrsUi && !n.closest('[data-rrs-ui]'))) {
              allOurs = false;
              break;
            }
          }
          if (allOurs) {
            for (let j = 0; j < removed.length; j += 1) {
              const n = removed[j];
              if (!(n instanceof Element) || (!n.dataset.rrsUi && !n.closest('[data-rrs-ui]'))) {
                allOurs = false;
                break;
              }
            }
          }
          if (allOurs) continue;
        }
        hasExternalChange = true;
        break;
      }
      if (hasExternalChange) scheduleEnhancements();
    }).observe(document.body, { childList: true, subtree: true });
  }

  function patchHistory() {
    ['pushState', 'replaceState'].forEach((method) => {
      const original = history[method];
      history[method] = function patchedHistoryMethod() {
        const result = original.apply(this, arguments);
        cancelPendingSpaFallback();
        scheduleEnhancements();
        return result;
      };
    });
  }

  function isSvelteHydrationPending() {
    if (document.readyState === 'loading' || !document.body) return true;
    if (document.head) {
      for (let n = document.head.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 8 && /HEAD_svelte-[a-z0-9]+_START/.test(n.nodeValue || '')) return true;
      }
    }
    const rootWrap = document.body.querySelector(':scope > div[style*="display: contents"]');
    if (rootWrap) {
      const scripts = rootWrap.querySelectorAll('script');
      for (let i = 0; i < scripts.length; i += 1) {
        if ((scripts[i].textContent || '').includes('__sveltekit_')) return true;
      }
    }
    return false;
  }

  function waitForSvelteHydration(onHydrated) {
    if (!isSvelteHydrationPending()) {
      requestAnimationFrame(() => setTimeout(onHydrated, 0));
      return;
    }
    let done = false;
    let obs = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (obs) obs.disconnect();
      requestAnimationFrame(() => setTimeout(onHydrated, 0));
    };
    obs = new MutationObserver(() => {
      if (!isSvelteHydrationPending()) finish();
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('load', () => setTimeout(finish, 600), { once: true });
    setTimeout(finish, 2500);
  }

  function onDomReady(cb) {
    if (document.readyState !== 'loading' && document.body) cb();
    else document.addEventListener('DOMContentLoaded', cb, { once: true });
  }

  /* ==========================================================================
     Boot Sequence
     ========================================================================== */

  loadInitialStateFromPlatform();
  injectStyle(combinedCss);

  if (IS_SIDEPANEL) {
    onDomReady(() => {
      applyThemeState('dark');
      setupCrossContextSync();
      openPanel();
    });
    return { ingestSvelteDataJson, isAborted: () => abortedByCoexistence, notifyRouteChanged: () => { cancelPendingSpaFallback(); scheduleEnhancements(); }, openPanel, spaNavigate };
  }

  applyThemeState();
  injectNoCorsPreconnect('https://sv.risuai.xyz');
  hookSvelteDataFetch();
  fixHardcodedV2PngDownloadFilename();

  onDomReady(() => {
    if (document.documentElement) {
      const existingOwner = document.documentElement.dataset.risurealmSuiteOwner;
      if (
        (existingOwner && existingOwner !== INSTANCE_OWNER_TOKEN)
        || (document.documentElement.dataset.risurealmSuiteActive && !existingOwner)
      ) {
        abortedByCoexistence = true;
        return;
      }
      document.documentElement.dataset.risurealmSuiteActive = '3.0.0';
      document.documentElement.dataset.risurealmSuiteOwner = INSTANCE_OWNER_TOKEN;
    }
    syncColorSchemeMetaInHead();
    parseSsrInlineCardData();
    setupCrossContextSync();

    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        applyThemeState();
        updateThemeButtonLabel();
      });
    }

    waitForSvelteHydration(() => {
      hydrationCompleted = true;
      syncColorSchemeMetaInHead();
      ensureScrollControls();
      runEnhancements();
      restorePanelSessionOnBoot();
      tryRestoreBrowseScrollOnPopstate();
      updateScrollControls();
      observeSingleUnifiedDom();
      patchHistory();

      document.addEventListener('pointerdown', handleGlobalPointerDown, true);
      document.addEventListener('click', handleGlobalClick, true);
      document.addEventListener('keydown', handleGlobalKeydown, true);

      let scrollRecordTick = false;
      window.addEventListener('scroll', () => {
        scheduleScrollControls();
        if (!scrollRecordTick) {
          scrollRecordTick = true;
          setTimeout(() => {
            scrollRecordTick = false;
            recordCurrentBrowseScroll();
          }, 180);
        }
      }, { passive: true });

      window.addEventListener('resize', () => {
        scheduleScrollControls();
        if (panelDisplayMode === 'minimized') renderMinimizedWishlistUi();
      }, { passive: true });

      window.addEventListener('popstate', () => {
        cancelPendingSpaFallback();
        inPopstateGuardUntil = Date.now() + 250;
        tryRestoreBrowseScrollOnPopstate();
        scheduleEnhancements();
      });
    });
  });

  return { ingestSvelteDataJson, isAborted: () => abortedByCoexistence, notifyRouteChanged: () => { cancelPendingSpaFallback(); scheduleEnhancements(); }, openPanel, spaNavigate };
}

  globalThis.bootRisuRealmSuite(RRS_PLATFORM);
})();
