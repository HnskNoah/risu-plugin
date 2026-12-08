// ==UserScript==
// @name         RisuRealm Wishlist
// @namespace    https://realm.risuai.net/
// @version      2.2.0
// @license      MIT
// @description  给 RisuRealm 添加跨标签页原子同步心愿单（桌面+手机双端适配）：支持 Proton Drive 外链自动标注与直达筛选、作者追更检测、已入库角标、私人备注/工作流标签、打包单个 ZIP 下载与导入导出。
// @description:en RisuRealm Wishlist (Desktop & Mobile): atomic multi-tab sync, Proton Drive link badge & filter, card update checker, downloaded status, personal notes/workflow tags, single-ZIP batch download & import/export.
// @description:zh-CN 给 RisuRealm 添加跨标签页原子同步心愿单（桌面+手机双端适配）：支持 Proton Drive 外链自动标注与直达筛选、作者追更检测、已入库角标、私人备注/工作流标签、打包单个 ZIP 下载与导入导出。
// @description:ko RisuRealm 위시리스트 (PC/모바일 대응): 멀티 탭 원자적 동기화, Proton Drive 링크 배지 및 필터, 업데이트 확인, 다운로드 완료 표시, 개인 메모/태그, 단일 ZIP 일괄 다운로드 지원.
// @description:ja RisuRealm ウィッシュリスト（PC・スマホ対応）：複数タブ原子同期、Proton Drive リンク強調バッジ・絞り込み、カード更新チェック、DL済みマーク、個人メモ・タグ、単一ZIP一括保存。
// @match        https://realm.risuai.net/*
// @icon         https://realm.risuai.net/favicon.ico
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'rrw:wishlist:v1';
  const NON_COMMERCIAL_KEY = 'rrw:noncommercial:v1';
  const BROADCAST_CHANNEL_NAME = 'rrw:sync:v2';
  const LOCK_NAME = 'rrw:wishlist:write-lock';
  const TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;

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

    /* 外部卡片封面左上角状态角标组 (支持“有更新/已入库” + “🌩️ Proton”独立展示，哪怕不装 UI Plus 也能标注) */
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

    :where(.rrw-heart, .rrw-detail-button, .rrw-toolbar button, .rrw-dialog button, .rrw-dialog a, .rrw-dialog input):focus-visible {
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
      font: 600 13px/1.2 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      gap: 4px;
      justify-content: center;
      min-block-size: 32px;
      padding: 7px 12px;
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
      cursor: wait;
      opacity: 0.55;
    }

    .rrw-toolbar button[aria-pressed="true"],
    .rrw-dialog button[aria-pressed="true"] {
      background: #e11d48;
      border-color: #fb7185;
      color: #fff;
    }

    dialog.rrw-dialog {
      background: #111827;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 16px;
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.55);
      box-sizing: border-box;
      color: #f9fafb;
      color-scheme: dark;
      inset: 54px 18px auto auto;
      margin: 0;
      max-height: min(84dvh, 760px);
      max-width: min(94vw, 650px);
      min-height: 280px;
      padding: 16px;
      width: 650px;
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

    .rrw-panel-header {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: space-between;
      margin-bottom: 10px;
    }

    .rrw-panel-title {
      font: 700 17px/1.3 system-ui, -apple-system, sans-serif;
      margin: 0;
    }

    .rrw-panel-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      justify-content: flex-end;
    }

    .rrw-search-row {
      display: flex;
      gap: 8px;
      margin-bottom: 10px;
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

    .rrw-tabs {
      display: flex;
      flex: 1 1 260px;
      flex-wrap: wrap;
      gap: 6px;
      min-width: 0;
    }

    .rrw-tab {
      border-radius: 10px !important;
      flex: 1 1 auto;
      font-weight: 700 !important;
      min-width: 0;
      padding: 7px 9px !important;
    }

    .rrw-filterbar {
      display: grid;
      gap: 8px;
      margin-bottom: 10px;
    }

    .rrw-selectbar,
    .rrw-tag-modes {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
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
      max-height: 84px;
      overflow-y: auto;
      padding-block: 2px;
    }

    .rrw-tag {
      border-radius: 999px !important;
      font-size: 12px !important;
      min-block-size: 28px !important;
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
      color: rgba(255, 255, 255, 0.68);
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
        border-radius: 16px;
        bottom: max(12px, env(safe-area-inset-bottom, 0px));
        left: max(10px, env(safe-area-inset-left, 0px));
        max-width: calc(100vw - 74px);
        right: auto;
      }

      dialog.rrw-dialog {
        border-bottom-left-radius: 0;
        border-bottom-right-radius: 0;
        inset: auto 0 0 0;
        max-height: 88dvh;
        max-width: none;
        padding: 12px 12px calc(12px + env(safe-area-inset-bottom, 0px));
        width: 100%;
      }

      .rrw-panel-header {
        align-items: flex-start;
        flex-direction: column;
      }

      .rrw-panel-actions {
        justify-content: flex-start;
        width: 100%;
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
  `;

  addStyle(css);

  let state = readFreshStore();
  let filterEnabled = false;
  let nonCommercialDownload = readBool(NON_COMMERCIAL_KEY);
  let panelFilter = 'all';
  let tagFilterMode = 'any';
  let tagExpanded = false;
  let searchQuery = '';
  let statusText = '';
  let editingNotePath = '';
  let checkingUpdates = false;
  const selectedPaths = new Set();
  const selectedTags = new Set();

  let toolbar;
  let dialog;
  let dialogContent;
  let searchInputNode;
  let detailButton;
  let observerScheduled = false;
  let broadcastChannel = null;
  let writeChain = Promise.resolve();

  bootstrap();

  function bootstrap() {
    setupCrossTabSync();
    setupExternalBridgeEvents();
    renderToolbar();
    renderDetailButton();
    scanCards();
    observePage();
    patchHistory();
    window.addEventListener('popstate', scheduleScan);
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
    const cache = window.__RisuRealmMetaCache;
    return id && cache && typeof cache.get === 'function' ? cache.get(id) : null;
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

  function setupExternalBridgeEvents() {
    window.addEventListener('rrui:meta-updated', scheduleScan);
    window.addEventListener('rrw:mark-downloaded', (e) => {
      const path = e && e.detail && canonicalPath(e.detail.path);
      if (!path || !state.items[path]) return;
      markItemsDownloaded([path]);
    });

    document.addEventListener('click', (e) => {
      const link = e.target instanceof Element ? e.target.closest('a[href*="/api/v1/download/"]') : null;
      if (!link) return;
      const m = (link.getAttribute('href') || '').match(/\/api\/v1\/download\/[^/]+\/([^/?#]+)/);
      if (!m) return;
      const candidatePaths = [`/character/${m[1]}`, `/preset/${m[1]}`, `/module/${m[1]}`];
      const hit = candidatePaths.filter((p) => Boolean(state.items[p]));
      if (hit.length) markItemsDownloaded(hit);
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

      items[path] = {
        addedAt: String(item.addedAt || new Date().toISOString()),
        author: String(item.author || ''),
        changelogDate: String(item.changelogDate || ''),
        descDigest: String(item.descDigest || ''),
        downloadedAt: String(item.downloadedAt || ''),
        downloadName: String(item.downloadName || ''),
        downloadType: String(item.downloadType || ''),
        downloadUrl: String(item.downloadUrl || ''),
        hasProton: Boolean(item.hasProton || protonUrls.length > 0),
        hasUpdate: Boolean(item.hasUpdate),
        image: String(item.image || ''),
        note: String(item.note || '').slice(0, 300),
        path,
        protonUrls,
        remoteDate: Number(item.remoteDate || 0),
        seenRemoteDate: Number(item.seenRemoteDate || item.remoteDate || 0),
        tags: normalizeTags(item.tags || []),
        title: String(item.title || path.split('/').pop() || 'Untitled'),
        type: normalizeItemType(item.type, item.downloadType, path),
        updatedAt: String(item.updatedAt || item.addedAt || new Date().toISOString()),
        url: new URL(path, location.origin).href,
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
      const url = new URL(href, location.origin);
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
     2. 元数据提取（自动抓取完整简介中的 drive.proton.me 链接与更新日期）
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

  function extractDomTags(root, title, author) {
    if (!root || !root.querySelectorAll) return [];
    const tagAnchors = Array.from(root.querySelectorAll('a[href*="tag%3A"], a[href*="tag:"]'))
      .map((a) => (a.textContent || '').trim())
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
    const now = new Date().toISOString();

    return {
      addedAt: now,
      author: rawAuthor,
      changelogDate: (shared && shared.changelogDate) || '',
      descDigest,
      downloadedAt: '',
      downloadName: '',
      downloadType: '',
      downloadUrl: '',
      hasProton: protonUrls.length > 0,
      hasUpdate: false,
      image,
      note: '',
      path,
      protonUrls,
      remoteDate,
      seenRemoteDate: remoteDate,
      tags: normalizeTags([...(shared && shared.tags ? shared.tags : []), ...extractDomTags(card, title, rawAuthor)]),
      title,
      type: detectItemTypeForCard(path, shared),
      updatedAt: now,
      url: new URL(path, location.origin).href,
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
    const now = new Date().toISOString();

    return {
      addedAt: now,
      author,
      changelogDate: (shared && shared.changelogDate) || '',
      descDigest,
      downloadedAt: '',
      downloadName: download.name,
      downloadType: download.type,
      downloadUrl: download.url,
      hasProton: protonUrls.length > 0,
      hasUpdate: false,
      image,
      note: '',
      path,
      protonUrls,
      remoteDate,
      seenRemoteDate: remoteDate,
      tags: normalizeTags([...(shared && shared.tags ? shared.tags : []), ...extractDomTags(container || document.body, title, author)]),
      title,
      type: detectDetailPageType(path, download.type, shared),
      updatedAt: now,
      url: new URL(path, location.origin).href,
      userTags: [],
    };
  }

  function findDownloadLink(root) {
    const link = root && root.querySelector ? root.querySelector('a[href*="/api/v1/download/"]') : null;
    if (!link) return { name: '', type: '', url: '' };
    const url = new URL(link.getAttribute('href'), location.origin).href;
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

  function updateCard(card) {
    const path = canonicalPath(card.getAttribute('href') || card.href);
    const savedItem = state.items[path];
    const saved = Boolean(savedItem);
    const heart = card.querySelector('.rrw-heart');

    card.dataset.rrwSaved = saved ? '1' : '0';
    const liveMeta = extractMeta(card);
    if (saved) maybeEnrichSavedMeta(liveMeta);

    if (heart) {
      const symbol = saved ? '♥' : '♡';
      if (heart.textContent !== symbol) heart.textContent = symbol;
      const labelText = saved ? '从心愿单移除' : '加入心愿单';
      heart.setAttribute('aria-label', labelText);
      heart.setAttribute('title', labelText);
      heart.setAttribute('aria-pressed', String(saved));
    }

    // 封面左上角角标：有更新 / 已入库 + Proton 盘标识（当未安装 UI Plus 时独立补位显示 Proton 标识）
    const imgBox = card.querySelector('div.relative') || card;
    const hasProtonHere = Boolean(liveMeta.hasProton || (savedItem && savedItem.hasProton));
    const showStandaloneProton = hasProtonHere && !window.__RisuRealmUiPlusV22;
    const showSaveState = Boolean(savedItem && (savedItem.hasUpdate || savedItem.downloadedAt));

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
        pill.className = `rrw-card-state-pill ${savedItem.hasUpdate ? 'rrw-card-state-pill--update' : 'rrw-card-state-pill--done'}`;
        pill.textContent = savedItem.hasUpdate ? '✨ 有更新' : '✓ 已入库';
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

    const needsUpdate = mergedTags.join('\n') !== itemTags(current).join('\n')
      || mergedProton.join('\n') !== (current.protonUrls || []).join('\n')
      || (!current.image && meta.image)
      || (!current.author && meta.author)
      || (!current.downloadUrl && meta.downloadUrl)
      || (!current.changelogDate && meta.changelogDate)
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

      items[meta.path] = {
        ...latestItem,
        author: latestItem.author || meta.author,
        changelogDate: meta.changelogDate || latestItem.changelogDate || '',
        descDigest: meta.descDigest || latestItem.descDigest,
        downloadName: latestItem.downloadName || meta.downloadName,
        downloadType: latestItem.downloadType || meta.downloadType,
        downloadUrl: latestItem.downloadUrl || meta.downloadUrl,
        hasProton: freshProton.length > 0,
        hasUpdate: latestItem.hasUpdate || isNewer,
        image: latestItem.image || meta.image,
        protonUrls: freshProton,
        remoteDate: Math.max(latestItem.remoteDate || 0, meta.remoteDate || 0),
        seenRemoteDate: latestItem.seenRemoteDate || meta.remoteDate || 0,
        tags: freshTags,
        title: latestItem.title || meta.title,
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

    if (state.items[path]) {
      maybeEnrichSavedMeta(extractCurrentPageMeta());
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
     4. 一键追更检测（同时补扫历史收藏项中的 drive.proton.me 链接与上传日期）
     ========================================================================== */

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
    if (checkingUpdates) return;
    syncFromStorageIfChanged();
    const allItems = Object.values(state.items);
    if (!allItems.length) {
      statusText = '心愿单为空，无需检查更新。';
      renderPanelBody();
      return;
    }

    checkingUpdates = true;
    let updatedFound = 0;
    let protonFound = 0;
    const patches = new Map();

    for (let i = 0; i < allItems.length; i += 1) {
      const item = allItems[i];
      const id = idFromPath(item.path);
      if (!id) continue;

      statusText = `正在检查追更与 Proton 外链 (${i + 1}/${allItems.length}): ${item.title || id}`;
      renderPanelBody();

      try {
        const resp = await fetch(`/character/${id}/__data.json`);
        if (!resp.ok) continue;
        const json = await resp.json();
        const dataNode = Array.isArray(json.nodes) && json.nodes.find((n) => n && n.type === 'data' && Array.isArray(n.data));
        const root = dataNode ? unflattenSvelteTable(dataNode.data, 0) : null;
        const card = root && root.card;
        if (!card) continue;

        const remoteDate = Number(card.date || 0);
        const fullDesc = String(card.desc || '');
        const newDigest = shortDigest(fullDesc);
        const protonUrls = Array.from(new Set([...(item.protonUrls || []), ...extractProtonUrls(fullDesc)])).slice(0, 6);
        if (protonUrls.length) protonFound += 1;

        const baselineDate = item.seenRemoteDate || item.remoteDate || 0;
        const dateIncreased = baselineDate > 0 && remoteDate > baselineDate;
        const digestChanged = item.descDigest && newDigest && item.descDigest !== newDigest;
        const isUpdated = Boolean(item.hasUpdate || dateIncreased || digestChanged);
        if (isUpdated) updatedFound += 1;

        patches.set(item.path, {
          author: card.authorname || item.author,
          descDigest: newDigest || item.descDigest,
          hasProton: protonUrls.length > 0,
          hasUpdate: isUpdated,
          image: card.img ? `https://sv.risuai.xyz/resource/${card.img}` : item.image,
          protonUrls,
          remoteDate: remoteDate || item.remoteDate,
          seenRemoteDate: baselineDate || remoteDate,
          tags: normalizeTags([...(item.tags || []), ...(Array.isArray(card.tags) ? card.tags : [])]),
          title: card.name || item.title,
          type: normalizeItemType(card.type || item.type, item.downloadType, item.path),
        });
      } catch (_) {
        // Ignore single network failure
      }
    }

    checkingUpdates = false;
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

    statusText = `检查完毕：发现 ${updatedFound} 个项目有更新，共识别出 ${protonFound} 个含 Proton 盘链接项目。`;
    renderPanelBody();
  }

  /* ==========================================================================
     5. 零依赖纯前端流式 ZIP 打包器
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

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function buildStoreZipBlob(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

    files.forEach((file) => {
      const nameBytes = encoder.encode(file.name);
      const data = file.bytes;
      const sum = crc32(data);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, sum, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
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
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      localParts.push(localHeader, data);
      centralParts.push(centralHeader);
      offset += localHeader.length + data.length;
    });

    const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  /* ==========================================================================
     6. 底部工具栏与原生 <dialog> 心愿单面板 (含 Proton 盘专属分类与直达链接)
     ========================================================================== */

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
      statusText = '';
      editingNotePath = '';
    });

    const header = document.createElement('div');
    header.className = 'rrw-panel-header';
    const title = document.createElement('h1');
    title.id = 'rrw-dialog-title';
    title.className = 'rrw-panel-title';
    const actions = document.createElement('div');
    actions.className = 'rrw-panel-actions';
    header.append(title, actions);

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
      renderPanelBody();
    });
    searchRow.append(searchInputNode);

    dialogContent = document.createElement('div');
    dialogContent.className = 'rrw-dialog-body';

    dialog.append(header, searchRow, dialogContent);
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

  function renderPanelBody() {
    if (!dialog || !dialogContent) return;

    const allItems = Object.values(state.items)
      .sort((a, b) => Number(Boolean(b.hasUpdate)) - Number(Boolean(a.hasUpdate))
        || String(b.addedAt || '').localeCompare(String(a.addedAt || '')));
    const characterItems = allItems.filter((item) => wishlistGroupKey(item) === 'character');
    const presetItems = allItems.filter((item) => wishlistGroupKey(item) === 'preset');
    const moduleItems = allItems.filter((item) => wishlistGroupKey(item) === 'module');
    const protonItems = allItems.filter(itemHasProton);
    const updatedItems = allItems.filter((item) => Boolean(item.hasUpdate));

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
              : allItems;

    const activeItems = tabItems.filter((item) => matchesTagFilter(item) && matchesSearchQuery(item));
    const selectedCount = getSelectedItems().length;

    const titleNode = dialog.querySelector('#rrw-dialog-title');
    if (titleNode) titleNode.textContent = `心愿单 (${allItems.length})`;

    const actions = dialog.querySelector('.rrw-panel-actions');
    if (actions) {
      actions.innerHTML = '';

      const checkUpdBtn = actionBtn(checkingUpdates ? '检查中...' : '🔄 检查更新/外链', checkAllWishlistUpdates);
      checkUpdBtn.disabled = checkingUpdates;
      checkUpdBtn.title = '批量检查收藏卡片是否有新版本，并自动补扫历史收藏里的 drive.proton.me 链接';

      const zipDownloadBtn = actionBtn('📦 打包ZIP', () => downloadSelectedAsZip());
      zipDownloadBtn.title = '将所选卡片打包为单个 .zip 文件一次性保存（附带含 Proton 链接的 manifest.json）';

      const downloadSelectedButton = actionBtn('⬇ 逐个下载', downloadSelectedItems);

      const nonCommercialButton = actionBtn(`非商业:${nonCommercialDownload ? '开' : '关'}`, () => {
        nonCommercialDownload = !nonCommercialDownload;
        writeBool(NON_COMMERCIAL_KEY, nonCommercialDownload);
        renderPanelBody();
      });
      nonCommercialButton.title = '开启后 API 下载会附加 non_commercial=true';
      nonCommercialButton.setAttribute('aria-pressed', String(nonCommercialDownload));

      const importButton = actionBtn('导入', importWishlist);
      const exportButton = actionBtn(selectedCount ? `导出(${selectedCount})` : '导出JSON', () => {
        if (selectedCount) exportSelectedWishlist();
        else exportWishlist(allItems, 'risurealm-wishlist');
      });

      const clearButton = actionBtn('清空', () => {
        if (!allItems.length) return;
        if (confirm('确定清空 RisuRealm 心愿单吗？（所有打开的标签页会同步清空）')) {
          selectedPaths.clear();
          selectedTags.clear();
          mutateStore((items) => {
            Object.keys(items).forEach((k) => delete items[k]);
            return true;
          });
        }
      });
      const closeButton = actionBtn('关闭', closePanel);

      actions.append(checkUpdBtn, zipDownloadBtn, downloadSelectedButton, nonCommercialButton, importButton, exportButton, clearButton, closeButton);
    }

    const searchRow = dialog.querySelector('.rrw-search-row');
    if (searchRow) searchRow.hidden = allItems.length === 0;

    dialogContent.innerHTML = '';

    if (!allItems.length) {
      const empty = document.createElement('div');
      empty.className = 'rrw-empty';
      empty.textContent = '还没有加入心愿单的角色卡、预设或模块。点击卡片右上角的 ♡ 即可跨页面同步收藏。';
      dialogContent.append(empty);
      return;
    }

    dialogContent.append(createFilterBar(
      allItems,
      characterItems,
      presetItems,
      moduleItems,
      protonItems,
      updatedItems,
      tabItems,
      activeItems,
      selectedCount
    ));

    if (!activeItems.length) {
      const empty = document.createElement('div');
      empty.className = 'rrw-empty';
      empty.textContent = panelFilter === 'proton'
        ? '当前还没有识别到含 drive.proton.me 链接的收藏卡（如果是旧版收藏的卡，可点上方“🔄 检查更新/外链”一键补扫）。'
        : (searchQuery.trim() || selectedTags.size)
          ? '没有符合当前搜索或 Tag 筛选条件的项目。'
          : '该分类下暂无项目。';
      dialogContent.append(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'rrw-list';
      activeItems.forEach((item) => list.append(createWishlistRow(item)));
      dialogContent.append(list);
    }

    if (statusText) {
      const statusNode = document.createElement('div');
      statusNode.className = 'rrw-status';
      statusNode.setAttribute('role', 'status');
      statusNode.setAttribute('aria-live', 'polite');
      statusNode.textContent = statusText;
      dialogContent.append(statusNode);
    }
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
      renderPanelBody();
    });
    btn.className = 'rrw-tab';
    btn.setAttribute('aria-pressed', String(panelFilter === filter));
    return btn;
  }

  function createFilterBar(allItems, characterItems, presetItems, moduleItems, protonItems, updatedItems, tabItems, activeItems, selectedCount) {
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
    bar.append(tabs);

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

    const count = document.createElement('span');
    count.className = 'rrw-selected-count';
    count.textContent = `已选 ${selectedCount}`;

    selectBar.append(selectAllButton, clearSelectedButton, tagToggleButton, count);
    bar.append(selectBar);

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
    return Array.from(tags.values()).sort((a, b) => a.localeCompare(b));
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

  function getSelectedItems() {
    return Object.values(state.items).filter((item) => selectedPaths.has(item.path));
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

    let mediaNode;
    if (item.image) {
      const img = document.createElement('img');
      img.className = 'rrw-item-thumb';
      img.alt = '';
      img.decoding = 'async';
      img.width = 54;
      img.height = 54;
      img.src = item.image;
      mediaNode = img;
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'rrw-item-thumb-placeholder';
      placeholder.setAttribute('aria-hidden', 'true');
      placeholder.textContent = wishlistGroupLabel(item);
      mediaNode = placeholder;
    }

    const mainCol = document.createElement('div');
    mainCol.className = 'rrw-item-main';

    const link = document.createElement('a');
    link.className = 'rrw-item-link';
    link.href = item.url || new URL(item.path, location.origin).href;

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
    if (item.downloadedAt) {
      const p = document.createElement('span');
      p.className = 'rrw-mini-pill rrw-mini-pill--done';
      p.textContent = '已下载';
      p.title = `上次下载: ${item.downloadedAt.slice(0, 10)}`;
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
    const metaParts = [typeBadge];
    if (item.author) metaParts.push(`By ${item.author}`);
    if (upDateStr) metaParts.push(`📅 ${upDateStr}`);
    if (item.changelogDate && item.changelogDate !== upDateStr) metaParts.push(`📝 更:${item.changelogDate}`);
    meta.textContent = metaParts.join(' · ');

    link.append(titleRow, meta);
    mainCol.append(link);

    // 直接在心愿单行内渲染可一键新标签打开的 Proton Drive 胶囊链接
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

    rowActions.append(noteBtn, remove);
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

    form.append(inp, saveBtn);
    editor.append(quickBar, form);
    return editor;
  }

  /* ==========================================================================
     7. 导入、导出、逐个下载与单文件 ZIP 打包下载
     ========================================================================== */

  function exportWishlist(items, name) {
    syncFromStorageIfChanged();
    const exportItems = items && items.length ? items : Object.values(state.items);
    if (!exportItems.length) {
      alert('心愿单为空，暂无可导出项目。');
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'RisuRealm Wishlist',
      version: 2,
      items: Object.fromEntries(exportItems.map((item) => [item.path, item])),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const date = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `${name || 'risurealm-wishlist'}-${date}.json`);
  }

  function exportSelectedWishlist() {
    const items = getSelectedItems();
    if (!items.length) {
      alert('请先勾选要导出的项目。');
      return;
    }
    exportWishlist(items, 'risurealm-wishlist-selected');
  }

  async function fetchBestCandidateBlob(item) {
    let lastError = '没有可用下载格式';
    for (const candidate of downloadCandidates(item)) {
      try {
        const response = await fetch(candidate.url);
        if (!response.ok) {
          lastError = await downloadErrorMessage(response, candidate);
          continue;
        }
        const blob = await response.blob();
        return { blob, error: '', name: candidate.name };
      } catch (error) {
        lastError = error && error.message ? error.message : '网络错误';
      }
    }
    return { blob: null, error: lastError, name: '' };
  }

  async function downloadSelectedAsZip() {
    const items = getSelectedItems();
    if (!items.length) {
      alert('请先勾选要打包下载的项目。');
      return;
    }

    const zipFiles = [];
    const usedNames = new Set();
    const succeededPaths = [];
    const failed = [];

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      statusText = `正在拉取并打包 (${i + 1}/${items.length}): ${item.title || item.path}`;
      renderPanelBody();

      const res = await fetchBestCandidateBlob(item);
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

      const bytes = new Uint8Array(await res.blob.arrayBuffer());
      zipFiles.push({ bytes, name: fname });
      succeededPaths.push(item.path);
    }

    if (!zipFiles.length) {
      statusText = '打包失败：所选项目均未能成功下载。';
      renderPanelBody();
      if (failed.length) alert(`打包下载失败：\n${failed.join('\n')}`);
      return;
    }

    const manifest = {
      exportedAt: new Date().toISOString(),
      failed,
      items: items.filter((it) => succeededPaths.includes(it.path)),
      protonLinksSummary: items
        .filter((it) => Array.isArray(it.protonUrls) && it.protonUrls.length > 0)
        .map((it) => ({ path: it.path, protonUrls: it.protonUrls, title: it.title })),
      totalPacked: zipFiles.length,
    };
    zipFiles.push({
      bytes: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
      name: 'wishlist-manifest.json',
    });

    const zipBlob = buildStoreZipBlob(zipFiles);
    const date = new Date().toISOString().slice(0, 10);
    triggerDownload(zipBlob, `risurealm-wishlist-pack-${date}.zip`);
    markItemsDownloaded(succeededPaths);

    statusText = failed.length
      ? `ZIP 打包完成：成功打入 ${succeededPaths.length} 个文件，失败 ${failed.length} 个。`
      : `ZIP 打包完成：共 ${succeededPaths.length} 个项目已合成为单个压缩包下载。`;
    renderPanelBody();
  }

  async function downloadSelectedItems() {
    const items = getSelectedItems();
    if (!items.length) {
      alert('请先勾选要下载的项目。');
      return;
    }
    if (items.length > 6 && !confirm(`将逐个下载 ${items.length} 个文件（如需单文件免弹窗可使用“📦 打包ZIP”）。继续吗？`)) {
      return;
    }

    const failed = [];
    const succeededPaths = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      statusText = `正在下载 (${i + 1}/${items.length}): ${item.title || item.path}`;
      renderPanelBody();
      const res = await fetchBestCandidateBlob(item);
      if (!res.blob) {
        failed.push(`${item.title || item.path} - ${res.error}`);
      } else {
        triggerDownload(res.blob, res.name);
        succeededPaths.push(item.path);
      }
    }

    if (succeededPaths.length) markItemsDownloaded(succeededPaths);

    statusText = failed.length
      ? `下载完成，成功 ${succeededPaths.length} 个，失败 ${failed.length} 个。`
      : `全部 ${items.length} 个项目下载完成。`;
    renderPanelBody();

    if (failed.length) {
      alert(`以下项目下载失败：\n${failed.slice(0, 10).join('\n')}${failed.length > 10 ? '\n...' : ''}`);
    }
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

  function downloadCandidates(item) {
    const id = idFromPath(item.path);
    if (!id) return [];

    const title = safeFileName(item.title || id);
    const type = String(item.downloadType || item.type || typeFromPath(item.path)).toLowerCase();
    const candidates = [];
    const addFormat = (format, ext) => {
      candidates.push({ format, name: `${title}.${ext}`, url: `/api/v1/download/${format}/${id}` });
    };

    if (item.downloadUrl) {
      candidates.push({
        format: downloadFormatFromUrl(item.downloadUrl),
        name: item.downloadName || downloadNameFromUrl(title, item.downloadUrl),
        url: item.downloadUrl,
      });
    }
    if (type === 'charx') addFormat('charx-v3', 'charx');
    if (type === 'charx' || type === 'normal' || type === 'character') {
      addFormat('charx-v3', 'charx');
      addFormat('png-v3', 'png');
      addFormat('json-v3', 'json');
      addFormat('json-v2', 'json');
    }
    if (type === 'preset') {
      addFormat('preset-risu-v1', 'risupreset');
      addFormat('preset-st-chat', 'json');
    }
    if (type === 'module' || type === 'lorebook') {
      addFormat('module-v1', 'json');
      addFormat('lorebook-v3', 'json');
      addFormat('lorebook-v2', 'json');
    }

    const seen = new Set();
    return candidates.filter((candidate) => {
      const url = new URL(candidate.url, location.origin).href;
      const downloadUrl = withApiDownloadOptions(url);
      if (seen.has(downloadUrl)) return false;
      seen.add(downloadUrl);
      candidate.url = downloadUrl;
      return true;
    });
  }

  function withApiDownloadOptions(url) {
    const normalized = new URL(url, location.origin);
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
    if (format === 'charx-v3') return `${title}.charx`;
    if (format.startsWith('png-')) return `${title}.png`;
    if (format === 'preset-risu-v1') return `${title}.risupreset`;
    if (format) return `${title}.json`;
    return `${title}.download`;
  }

  function triggerDownload(blob, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
  }

  function safeFileName(name) {
    return String(name || 'risurealm-card').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
  }

  function importWishlist() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.hidden = true;
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) return;

      try {
        const imported = parseImportPayload(await file.text());
        const count = Object.keys(imported.items).length;
        if (!count) {
          alert('没有找到可导入的心愿单项目。');
          return;
        }
        if (!confirm(`导入 ${count} 条心愿单项目？将与所有标签页的最新列表原子合并，重复项目会保留并合并私人备注、标签与 Proton 链接。`)) {
          return;
        }

        let addedCount = 0;
        let totalCount = 0;
        await mutateStore((items) => {
          const before = Object.keys(items).length;
          Object.entries(imported.items).forEach(([path, item]) => {
            const prev = items[path];
            if (prev) {
              const mergedProton = Array.from(new Set([...(prev.protonUrls || []), ...(item.protonUrls || [])])).slice(0, 6);
              items[path] = {
                ...prev,
                ...item,
                downloadedAt: item.downloadedAt || prev.downloadedAt || '',
                hasProton: Boolean(prev.hasProton || item.hasProton || mergedProton.length > 0),
                note: item.note || prev.note || '',
                protonUrls: mergedProton,
                tags: normalizeTags([...(prev.tags || []), ...(item.tags || [])]),
                userTags: normalizeTags([...(prev.userTags || []), ...(item.userTags || [])]),
              };
            } else {
              items[path] = item;
            }
          });
          totalCount = Object.keys(items).length;
          addedCount = totalCount - before;
          return true;
        });

        statusText = `导入完成：新增 ${addedCount} 条，当前总计 ${totalCount} 条。`;
        renderPanelBody();
      } catch (error) {
        console.error('[RisuRealm Wishlist] Import failed', error);
        alert('导入失败：请选择由 RisuRealm Wishlist 导出的 JSON 文件。');
      }
    });
    document.body.append(input);
    input.click();
  }

  function parseImportPayload(text) {
    const parsed = JSON.parse(text);
    const rawItems = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? parsed.items
        : null;

    if (!rawItems || typeof rawItems !== 'object') {
      throw new Error('Invalid wishlist payload');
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

      items[normalizedPath] = {
        addedAt: String(item.addedAt || new Date().toISOString()),
        author: String(item.author || ''),
        changelogDate: String(item.changelogDate || ''),
        descDigest: String(item.descDigest || ''),
        downloadedAt: String(item.downloadedAt || ''),
        downloadName: String(item.downloadName || ''),
        downloadType: String(item.downloadType || ''),
        downloadUrl: String(item.downloadUrl || ''),
        hasProton: Boolean(item.hasProton || protonUrls.length > 0),
        hasUpdate: Boolean(item.hasUpdate),
        image: String(item.image || ''),
        note: String(item.note || ''),
        path: normalizedPath,
        protonUrls,
        remoteDate: Number(item.remoteDate || 0),
        seenRemoteDate: Number(item.seenRemoteDate || item.remoteDate || 0),
        tags: normalizeTags(item.tags || []),
        title: String(item.title || normalizedPath.split('/').pop() || 'Untitled'),
        type: normalizeItemType(item.type, item.downloadType, normalizedPath),
        updatedAt: new Date().toISOString(),
        url: new URL(normalizedPath, location.origin).href,
        userTags: normalizeTags(item.userTags || []),
      };
    });

    return { version: 2, items };
  }

  function refreshAll(options = {}) {
    if (!options.skipCardScan) {
      document.querySelectorAll('a.rrw-card').forEach(updateCard);
    }
    renderDetailButton();
    applyFilter();
    updateToolbar();
    if (dialog && dialog.open) renderPanelBody();
  }

  function applyFilter() {
    document.documentElement.classList.toggle('rrw-filtering', filterEnabled && !currentDetailPath());
  }

  function scheduleScan() {
    if (observerScheduled) return;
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
