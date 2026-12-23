(function () {
  'use strict';

  const api = window.typecraftAPI;
  const ThemeEngine = window.TypecraftThemeEngine;

  // DOM References
  const editorFrame = document.getElementById('editorFrame');
  const toolbarTitle = document.getElementById('toolbarTitle');
  const tvStats = document.getElementById('tvStats');
  const tvEditorMode = document.getElementById('tvEditorMode');
  const tvCursorPos = document.getElementById('tvCursorPos');
  const tvSaveStatus = document.getElementById('tvSaveStatus');

  const btnMenu = document.getElementById('btnMenu');
  const actionNew = document.getElementById('actionNew');
  const actionOpen = document.getElementById('actionOpen');
  const actionSave = document.getElementById('actionSave');
  const actionSearch = document.getElementById('actionSearch');
  const actionOutline = document.getElementById('actionOutline');
  const actionViewMode = document.getElementById('actionViewMode');
  const actionOverflow = document.getElementById('actionOverflow');
  const overflowMenu = document.getElementById('overflowMenu');

  const menuWysiwygMode = document.getElementById('menuWysiwygMode');
  const menuSplitMode = document.getElementById('menuSplitMode');
  const menuSplitModeShortcut = document.getElementById('menuSplitModeShortcut');
  const menuSourceMode = document.getElementById('menuSourceMode');
  const menuSourceModeShortcut = document.getElementById('menuSourceModeShortcut');
  const menuFocusMode = document.getElementById('menuFocusMode');
  const menuTypewriterMode = document.getElementById('menuTypewriterMode');
  const menuFormattingToolbar = document.getElementById('menuFormattingToolbar');
  const formattingToolbar = document.getElementById('formattingToolbar');
  const btnFontDecrease = document.getElementById('btnFontDecrease');
  const btnFontReset = document.getElementById('btnFontReset');
  const btnFontIncrease = document.getElementById('btnFontIncrease');
  const btnP = document.getElementById('btnP');
  const btnStrike = document.getElementById('btnStrike');
  const btnInlineCode = document.getElementById('btnInlineCode');
  const menuSaveAs = document.getElementById('menuSaveAs');
  const menuExportHtml = document.getElementById('menuExportHtml');
  const menuExportPdf = document.getElementById('menuExportPdf');
  const menuExportWithTheme = document.getElementById('menuExportWithTheme');
  const menuAbout = document.getElementById('menuAbout');
  const customThemeMenuSection = document.getElementById('customThemeMenuSection');
  const customThemeMenuList = document.getElementById('customThemeMenuList');
  const menuCustomizeThemes = document.getElementById('menuCustomizeThemes');

  // Theme Editor Drawer References
  const themeEditorDrawer = document.getElementById('themeEditorDrawer');
  const themeEditorBadge = document.getElementById('themeEditorBadge');
  const btnThemePeek = document.getElementById('btnThemePeek');
  const btnCloseThemeEditor = document.getElementById('btnCloseThemeEditor');
  const themeEditorSelect = document.getElementById('themeEditorSelect');
  const themeEditorCustomGroup = document.getElementById('themeEditorCustomGroup');
  const btnThemeNew = document.getElementById('btnThemeNew');
  const btnThemeDuplicate = document.getElementById('btnThemeDuplicate');
  const btnThemeImport = document.getElementById('btnThemeImport');
  const btnThemeExport = document.getElementById('btnThemeExport');
  const btnThemeOpenFolder = document.getElementById('btnThemeOpenFolder');
  const btnThemeDelete = document.getElementById('btnThemeDelete');
  const themeNameInput = document.getElementById('themeNameInput');
  const btnThemeBaseLight = document.getElementById('btnThemeBaseLight');
  const btnThemeBaseDark = document.getElementById('btnThemeBaseDark');
  const themeCoreColorList = document.getElementById('themeCoreColorList');
  const themeSyntaxColorList = document.getElementById('themeSyntaxColorList');
  const themeBodyFontSelect = document.getElementById('themeBodyFontSelect');
  const themeBodyFontCustom = document.getElementById('themeBodyFontCustom');
  const themeHeadingFontSelect = document.getElementById('themeHeadingFontSelect');
  const themeHeadingFontCustom = document.getElementById('themeHeadingFontCustom');
  const themeCodeFontSelect = document.getElementById('themeCodeFontSelect');
  const themeCodeFontCustom = document.getElementById('themeCodeFontCustom');
  const themeMaxWidthRange = document.getElementById('themeMaxWidthRange');
  const themeMaxWidthValue = document.getElementById('themeMaxWidthValue');
  const chkThemeFullWidth = document.getElementById('chkThemeFullWidth');
  const themeLineHeightRange = document.getElementById('themeLineHeightRange');
  const themeLineHeightValue = document.getElementById('themeLineHeightValue');
  const chkThemeUseAppFontSize = document.getElementById('chkThemeUseAppFontSize');
  const themeFontSizeRange = document.getElementById('themeFontSizeRange');
  const themeFontSizeValue = document.getElementById('themeFontSizeValue');
  const themeCustomCssInput = document.getElementById('themeCustomCssInput');
  const chkThemeExportWithTheme = document.getElementById('chkThemeExportWithTheme');
  const themeEditorStatus = document.getElementById('themeEditorStatus');
  const btnThemeRevert = document.getElementById('btnThemeRevert');
  const btnThemeSave = document.getElementById('btnThemeSave');

  const searchBar = document.getElementById('searchBar');
  const etSearch = document.getElementById('etSearch');
  const btnSearchPrev = document.getElementById('btnSearchPrev');
  const btnSearchNext = document.getElementById('btnSearchNext');
  const btnSearchClose = document.getElementById('btnSearchClose');

  const sidebarDrawer = document.getElementById('sidebarDrawer');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const btnDrawerNewFile = document.getElementById('btnDrawerNewFile');
  const rvOutline = document.getElementById('rvOutline');
  const tvEmptyOutline = document.getElementById('tvEmptyOutline');
  const rvRecentFiles = document.getElementById('rvRecentFiles');
  const tvEmptyRecents = document.getElementById('tvEmptyRecents');

  const linkDialogOverlay = document.getElementById('linkDialogOverlay');
  const etLinkText = document.getElementById('etLinkText');
  const etLinkUrl = document.getElementById('etLinkUrl');
  const etLinkTitle = document.getElementById('etLinkTitle');
  const btnLinkCancel = document.getElementById('btnLinkCancel');
  const btnLinkInsert = document.getElementById('btnLinkInsert');

  const imageDialogOverlay = document.getElementById('imageDialogOverlay');
  const etImageSrc = document.getElementById('etImageSrc');
  const etImageAlt = document.getElementById('etImageAlt');
  const etImageTitle = document.getElementById('etImageTitle');
  const btnImageCancel = document.getElementById('btnImageCancel');
  const btnImageInsert = document.getElementById('btnImageInsert');

  const unsavedDialogOverlay = document.getElementById('unsavedDialogOverlay');
  const btnUnsavedDontSave = document.getElementById('btnUnsavedDontSave');
  const btnUnsavedCancel = document.getElementById('btnUnsavedCancel');
  const btnUnsavedSave = document.getElementById('btnUnsavedSave');

  const toastEl = document.getElementById('toast');

  // Application State
  let currentDoc = {
    filePath: null,
    title: 'Welcome.md',
    content: '',
    isDirty: false
  };

  const DEFAULT_FONT_SIZE = 17;
  const MIN_FONT_SIZE = 12;
  const MAX_FONT_SIZE = 32;
  const FONT_SIZE_STEP = 1;

  let state = {
    theme: 'default',
    font: 'sans',
    fontSize: DEFAULT_FONT_SIZE,
    focusMode: false,
    typewriterMode: false,
    showFormattingToolbar: true,
    viewMode: 'wysiwyg',
    sourceMode: false,
    exportWithTheme: false,
    customThemes: [],
    isDesktop: true,
    recentDocuments: []
  };

  let themeEditor = {
    isOpen: false,
    activeTab: 'colors',
    selectedId: 'default',
    isNew: false,
    isBuiltIn: true,
    isDirty: false,
    draft: {
      slug: null,
      name: 'Light',
      base: 'light',
      tokens: {},
      customCss: '',
      isStructured: true,
      visualTouched: false
    },
    previewTimer: null
  };

  let isEditorReady = false;
  let pendingContent = null;
  let autoSaveTimer = null;
  let toastTimer = null;

  // --- Helpers ---

  function getEditorApi() {
    try {
      return editorFrame.contentWindow && editorFrame.contentWindow.editor;
    } catch {
      return null;
    }
  }

  function showToast(message, duration = 2600) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, duration);
  }

  function getDisplayDocumentTitle() {
    if (currentDoc.filePath || currentDoc.title) {
      return currentDoc.title || 'New Document';
    }
    const topH1 = getTopH1Text();
    return topH1 || 'New Document';
  }

  function updateTitleAndStatus() {
    const dirtySuffix = currentDoc.isDirty ? ' *' : '';
    const displayTitle = `${getDisplayDocumentTitle()}${dirtySuffix}`;
    toolbarTitle.textContent = displayTitle;
    tvSaveStatus.textContent = currentDoc.isDirty ? 'Unsaved' : 'Saved';
    api.setDirty(currentDoc.isDirty);
    api.setWindowTitle(`${displayTitle} — Typecraft`);
  }

  function loadDocument(doc) {
    clearTimeout(autoSaveTimer);
    const isNewDoc = !!doc.isNewDocument;
    currentDoc = {
      filePath: doc.filePath || null,
      title: isNewDoc ? '' : (doc.title || 'Untitled.md'),
      content: doc.content || '',
      isDirty: false,
      isNewDocument: isNewDoc
    };
    if (isEditorReady) {
      const ed = getEditorApi();
      if (ed) ed.setContent(currentDoc.content, { placeholderTitle: isNewDoc });
    } else {
      pendingContent = currentDoc.content;
    }
    updateTitleAndStatus();
  }

  // --- Theme / Font / Modes ---

  function getCustomThemeById(themeId) {
    if (!themeId || !ThemeEngine || !themeId.startsWith(ThemeEngine.CUSTOM_THEME_PREFIX)) {
      return null;
    }
    return state.customThemes.find((t) => t.id === themeId) || null;
  }

  function applyShellChromeAndEditor(themeId, customOverride = null) {
    const ed = getEditorApi();
    if (customOverride) {
      const isDark = customOverride.base === 'dark';
      // App chrome stays strictly Light or Dark matching the custom theme's base
      document.body.setAttribute('data-ui-theme', isDark ? 'dark' : 'default');
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      if (ed) {
        const compiled = ThemeEngine
          ? ThemeEngine.compileThemeCssForEditor(customOverride.css, customOverride.base)
          : customOverride.css;
        if (ed.setCustomThemeCss) {
          ed.setCustomThemeCss(compiled, customOverride.base);
        } else {
          ed.setTheme(isDark ? 'dark' : 'default');
        }
        if (editorFrame.contentDocument && editorFrame.contentDocument.documentElement) {
          editorFrame.contentDocument.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
        }
      }
      return;
    }

    const builtInId = (ThemeEngine && ThemeEngine.BUILT_IN_THEMES[themeId]) ? themeId : 'default';
    const isDark = builtInId === 'dark';
    document.body.setAttribute('data-ui-theme', builtInId);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    if (ed) {
      ed.setTheme(builtInId);
      if (editorFrame.contentDocument && editorFrame.contentDocument.documentElement) {
        editorFrame.contentDocument.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      }
    }
  }

  function applyTheme(themeName, persist = true) {
    let targetId = themeName || 'default';
    let customTheme = getCustomThemeById(targetId);

    if (ThemeEngine && targetId.startsWith(ThemeEngine.CUSTOM_THEME_PREFIX) && !customTheme) {
      targetId = 'default';
    }

    state.theme = targetId;
    applyShellChromeAndEditor(targetId, customTheme);

    document.querySelectorAll('#submenuTheme .radio-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.theme === state.theme);
    });

    if (persist) api.savePrefs({ theme: state.theme });
  }

  function applyExportWithTheme(enabled, persist = true) {
    state.exportWithTheme = !!enabled;
    if (menuExportWithTheme) {
      menuExportWithTheme.setAttribute('aria-checked', String(state.exportWithTheme));
    }
    if (chkThemeExportWithTheme) {
      chkThemeExportWithTheme.checked = state.exportWithTheme;
    }
    if (persist) api.savePrefs({ exportWithTheme: state.exportWithTheme });
  }

  function renderCustomThemeMenu() {
    if (customThemeMenuList && customThemeMenuSection) {
      customThemeMenuList.innerHTML = '';
      if (state.customThemes.length === 0) {
        customThemeMenuSection.classList.add('hidden');
      } else {
        customThemeMenuSection.classList.remove('hidden');
        state.customThemes.forEach((theme) => {
          const btn = document.createElement('button');
          btn.className = 'menu-item radio-item';
          btn.dataset.theme = theme.id;
          btn.setAttribute('role', 'menuitemradio');
          btn.classList.toggle('selected', state.theme === theme.id);
          const nameSpan = document.createElement('span');
          nameSpan.textContent = theme.name;
          const dotSpan = document.createElement('span');
          dotSpan.className = 'radio-dot';
          btn.appendChild(nameSpan);
          btn.appendChild(dotSpan);
          btn.addEventListener('click', () => {
            applyTheme(theme.id);
            closeOverflowMenu();
          });
          customThemeMenuList.appendChild(btn);
        });
      }
    }

    if (themeEditorCustomGroup) {
      themeEditorCustomGroup.innerHTML = '';
      if (state.customThemes.length === 0) {
        const opt = document.createElement('option');
        opt.disabled = true;
        opt.textContent = '(No custom themes yet)';
        themeEditorCustomGroup.appendChild(opt);
      } else {
        state.customThemes.forEach((theme) => {
          const opt = document.createElement('option');
          opt.value = theme.id;
          opt.textContent = theme.name;
          themeEditorCustomGroup.appendChild(opt);
        });
      }
    }

    document.querySelectorAll('#submenuTheme .radio-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.theme === state.theme);
    });
  }

  async function refreshCustomThemesFromDisk(silent = true) {
    if (!api.listCustomThemes) return;
    try {
      const themes = await api.listCustomThemes();
      if (!Array.isArray(themes)) return;
      state.customThemes = themes;
      renderCustomThemeMenu();
      // If active theme is custom, re-apply in case it was edited externally on disk
      if (!themeEditor.isDirty && ThemeEngine && state.theme.startsWith(ThemeEngine.CUSTOM_THEME_PREFIX)) {
        applyTheme(state.theme, false);
      }
    } catch {
      if (!silent) showToast('Failed to reload themes');
    }
  }

  function applyFont(fontName, persist = true) {
    state.font = fontName || 'sans';
    const ed = getEditorApi();
    if (ed) ed.setFont(state.font);

    document.querySelectorAll('#submenuFont .radio-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.font === state.font);
    });

    if (persist) api.savePrefs({ font: state.font });
  }

  function applyFontSize(sizePx, persist = true, showFeedback = false) {
    const parsed = Number(sizePx);
    const clamped = Math.max(
      MIN_FONT_SIZE,
      Math.min(MAX_FONT_SIZE, Number.isFinite(parsed) ? Math.round(parsed) : DEFAULT_FONT_SIZE)
    );
    state.fontSize = clamped;
    const pct = Math.round((clamped / DEFAULT_FONT_SIZE) * 100);

    const ed = getEditorApi();
    if (ed && ed.setFontSize) ed.setFontSize(state.fontSize);

    if (btnFontReset) btnFontReset.textContent = `${pct}%`;
    if (btnFontDecrease) btnFontDecrease.disabled = state.fontSize <= MIN_FONT_SIZE;
    if (btnFontIncrease) btnFontIncrease.disabled = state.fontSize >= MAX_FONT_SIZE;

    if (persist) api.savePrefs({ fontSize: state.fontSize });
    if (showFeedback) {
      const label = state.fontSize === DEFAULT_FONT_SIZE
        ? `Text Size: Default (${pct}%)`
        : `Text Size: ${pct}% (${state.fontSize}px)`;
      showToast(label, 1400);
    }
  }

  function changeFontSize(delta) {
    applyFontSize(state.fontSize + delta, true, true);
  }

  function resetFontSize() {
    applyFontSize(DEFAULT_FONT_SIZE, true, true);
  }

  function applyFocusMode(enabled, persist = true) {
    state.focusMode = !!enabled;
    menuFocusMode.setAttribute('aria-checked', String(state.focusMode));
    const ed = getEditorApi();
    if (ed) ed.setFocusMode(state.focusMode);
    if (persist) api.savePrefs({ focusMode: state.focusMode });
  }

  function applyTypewriterMode(enabled, persist = true) {
    state.typewriterMode = !!enabled;
    menuTypewriterMode.setAttribute('aria-checked', String(state.typewriterMode));
    const ed = getEditorApi();
    if (ed) ed.setTypewriterMode(state.typewriterMode);
    if (persist) api.savePrefs({ typewriterMode: state.typewriterMode });
  }

  function applyFormattingToolbar(visible, persist = true) {
    state.showFormattingToolbar = visible !== false;
    formattingToolbar.classList.toggle('hidden', !state.showFormattingToolbar);
    menuFormattingToolbar.setAttribute('aria-checked', String(state.showFormattingToolbar));
    if (persist) api.savePrefs({ showFormattingToolbar: state.showFormattingToolbar });
  }

  const VIEW_MODE_META = {
    wysiwyg: {
      label: 'WYSIWYG',
      fullName: 'WYSIWYG Mode',
      nextLabel: 'Side-by-Side',
      iconPath: 'M14,2H6c-1.1,0 -2,0.9 -2,2v16c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2V8l-6,-6zm2,16H8v-2h8v2zm0,-4H8v-2h8v2zm-3,-5V3.5L18.5,9H13z'
    },
    split: {
      label: 'Side-by-Side',
      fullName: 'Side-by-Side Mode',
      nextLabel: 'Source Code',
      iconPath: 'M3,5v14c0,1.1 0.9,2 2,2h14c1.1,0 2,-0.9 2,-2V5c0,-1.1 -0.9,-2 -2,-2H5c-1.1,0 -2,0.9 -2,2zm2,0h6v14H5V5zm8,0h6v14h-6V5z'
    },
    source: {
      label: 'Source',
      fullName: 'Source Code Mode',
      nextLabel: 'WYSIWYG',
      iconPath: 'M9.4,16.6L4.8,12l4.6,-4.6L8,6l-6,6 6,6 1.4,-1.4zm5.2,0l4.6,-4.6 -4.6,-4.6L16,6l6,6 -6,6 -1.4,-1.4z'
    }
  };

  function applyViewMode(mode, persist = true, showFeedback = false) {
    const normalized = mode === 'source' ? 'source' : (mode === 'split' ? 'split' : 'wysiwyg');
    const meta = VIEW_MODE_META[normalized];
    state.viewMode = normalized;
    state.sourceMode = normalized === 'source';

    if (actionViewMode) {
      actionViewMode.classList.toggle('active', normalized !== 'wysiwyg');
      actionViewMode.title = `View Mode: ${meta.label} — Click for ${meta.nextLabel}`;
      actionViewMode.setAttribute('aria-label', `View Mode: ${meta.label} (click for ${meta.nextLabel})`);
      const pathEl = actionViewMode.querySelector('path');
      if (pathEl) pathEl.setAttribute('d', meta.iconPath);
    }

    document.querySelectorAll('#overflowMenu [data-view-mode]').forEach((btn) => {
      const isSelected = btn.dataset.viewMode === normalized;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });

    if (tvEditorMode) {
      tvEditorMode.textContent = meta.label;
      tvEditorMode.classList.toggle('source-active', normalized !== 'wysiwyg');
    }

    const ed = getEditorApi();
    if (ed && ed.setViewMode) {
      ed.setViewMode(normalized);
    } else if (ed && ed.setSourceMode) {
      ed.setSourceMode(normalized === 'source');
    }

    if (persist) {
      api.savePrefs({ viewMode: normalized, sourceMode: normalized === 'source' });
    }
    if (showFeedback) {
      showToast(meta.fullName, 1800);
    }
  }

  function cycleViewMode() {
    const order = ['wysiwyg', 'split', 'source'];
    const idx = order.indexOf(state.viewMode);
    const next = order[(idx + 1) % order.length];
    applyViewMode(next, true, true);
  }

  // --- Outline & Recent Files Rendering ---

  function renderOutline(items) {
    rvOutline.innerHTML = '';
    if (!items || items.length === 0) {
      tvEmptyOutline.classList.remove('hidden');
      return;
    }
    tvEmptyOutline.classList.add('hidden');
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'outline-item';
      const level = Math.max(1, item.level || 1);
      const indentPx = 16 + (level - 1) * 14;
      btn.style.paddingLeft = `${indentPx}px`;
      btn.style.fontWeight = level === 1 ? '600' : '400';
      btn.textContent = item.text || '(Untitled heading)';
      btn.title = item.text || '';
      btn.addEventListener('click', () => {
        const ed = getEditorApi();
        if (ed) ed.scrollToHeading(item.id);
        closeDrawer();
      });
      rvOutline.appendChild(btn);
    });
  }

  function renderRecentFiles(recents) {
    state.recentDocuments = recents || [];
    rvRecentFiles.innerHTML = '';
    if (state.recentDocuments.length === 0) {
      tvEmptyRecents.classList.remove('hidden');
      return;
    }
    tvEmptyRecents.classList.add('hidden');
    state.recentDocuments.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'recent-item';
      const nameDiv = document.createElement('div');
      nameDiv.className = 'recent-item-name';
      nameDiv.textContent = item.name;
      const pathDiv = document.createElement('div');
      pathDiv.className = 'recent-item-path';
      pathDiv.textContent = item.path;
      pathDiv.title = item.path;
      btn.appendChild(nameDiv);
      btn.appendChild(pathDiv);
      btn.addEventListener('click', async () => {
        await openFileByPath(item.path);
        closeDrawer();
      });
      rvRecentFiles.appendChild(btn);
    });
  }

  // --- File Operations ---

  function createNewDocument() {
    loadDocument({
      filePath: null,
      title: '',
      content: '# Untitled\n\n',
      isNewDocument: true
    });
    focusEditor();
    const selectTitle = () => {
      const ed = getEditorApi();
      if (ed && ed.hasPlaceholderTitle && ed.hasPlaceholderTitle() && ed.selectPlaceholderTitle) {
        ed.selectPlaceholderTitle();
      }
    };
    selectTitle();
    requestAnimationFrame(selectTitle);
  }

  async function openDocumentPicker() {
    const res = await api.openDialog();
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
      return;
    }
    renderRecentFiles(res.recentDocuments);
    loadDocument({
      filePath: res.filePath,
      title: res.title,
      content: res.content
    });
    focusEditor();
  }

  async function openFileByPath(filePath) {
    const res = await api.openPath(filePath);
    if (!res || res.error) {
      showToast((res && res.error) || 'Could not open file');
      return;
    }
    renderRecentFiles(res.recentDocuments);
    loadDocument({
      filePath: res.filePath,
      title: res.title,
      content: res.content
    });
    focusEditor();
  }

  function sanitizeWindowsFileName(raw) {
    if (!raw) return '';
    let name = String(raw)
      .replace(/\u00A0/g, ' ')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[<>:"/\\|?*\x00-\x1F]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '');
    if (name.length > 100) {
      name = name.slice(0, 100).replace(/[.\s]+$/g, '');
    }
    if (!name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) {
      return '';
    }
    return name;
  }

  function getTopH1Text() {
    const ed = getEditorApi();
    if (ed && ed.hasPlaceholderTitle && ed.hasPlaceholderTitle()) {
      return '';
    }

    if (
      (state.viewMode === 'source' || (state.viewMode === 'split' && ed && ed.getActivePane && ed.getActivePane() === 'source')) &&
      ed &&
      ed.getContent
    ) {
      const lines = String(ed.getContent() || '').split('\n');
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        const m = line.match(/^#\s+(.+?)\s*#*$/);
        return m ? m[1].trim() : '';
      }
      return '';
    }

    const edDoc = editorFrame.contentDocument;
    const editorEl = edDoc && edDoc.getElementById('editor');
    if (!editorEl) return '';

    for (const child of editorEl.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.nodeValue.replace(/\u00A0/g, ' ').trim()) {
          return '';
        }
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const text = (child.textContent || '').replace(/\u00A0/g, ' ').trim();
      if (!text) continue;

      const tag = child.tagName.toLowerCase();
      if (tag === 'h1') {
        if (child.dataset && child.dataset.placeholderTitle === 'true') return '';
        return text;
      }
      // First non-empty block at the top is not an H1
      return '';
    }
    return '';
  }

  function getTopH1FileName() {
    const topText = getTopH1Text();
    if (!topText) return null;
    const safe = sanitizeWindowsFileName(topText);
    return safe ? `${safe}.md` : null;
  }

  async function saveCurrentDocument({ forceSaveAs = false, silent = false } = {}) {
    const ed = getEditorApi();
    if (!ed) return false;
    const markdown = ed.getContent();
    const suggestedTitle = !currentDoc.filePath
      ? (getTopH1FileName() || currentDoc.title)
      : currentDoc.title;

    const res = await api.saveFile({
      filePath: currentDoc.filePath,
      title: suggestedTitle,
      content: markdown,
      forceSaveAs
    });

    if (!res || res.canceled) return false;
    if (res.error) {
      showToast(res.error);
      return false;
    }

    currentDoc.filePath = res.filePath;
    currentDoc.title = res.title;
    currentDoc.content = markdown;
    currentDoc.isDirty = false;
    currentDoc.isNewDocument = false;
    updateTitleAndStatus();
    if (ed.refreshLocalImages) ed.refreshLocalImages();
    if (res.recentDocuments) {
      renderRecentFiles(res.recentDocuments);
    }
    if (!silent) {
      showToast(res.savedAs ? `Saved as ${res.title}` : `Saved ${res.title}`);
    }
    return true;
  }

  function scheduleAutoSave() {
    clearTimeout(autoSaveTimer);
    if (!currentDoc.filePath) return;
    autoSaveTimer = setTimeout(() => {
      if (currentDoc.isDirty && currentDoc.filePath) {
        saveCurrentDocument({ silent: true });
      }
    }, 2500);
  }

  // --- Clean Semantic HTML Serializer (no divs, spans, classes, ids, or inline styles) ---

  const BLOCK_TAGS = new Set([
    'address', 'article', 'aside', 'blockquote', 'dd', 'details', 'dialog',
    'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li',
    'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul'
  ]);

  function escapeHtmlText(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeHtmlAttr(str) {
    return escapeHtmlText(str).replace(/"/g, '&quot;');
  }

  function stripTrailingBrs(html) {
    return html.replace(/(?:\s*<br>\s*)+$/i, '').trim();
  }

  function serializeInlineNode(node, opts = {}) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtmlText(node.nodeValue.replace(/\u00A0/g, ' '));
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (tag === 'input' || tag === 'script' || tag === 'style') return '';
    if (tag === 'br') return '<br>';
    if (tag === 'img') {
      const src = opts.embedResolvedImages
        ? (node.getAttribute('src') || node.getAttribute('data-src') || '')
        : (node.getAttribute('data-src') || node.getAttribute('src') || '');
      if (!src) return '';
      const alt = node.getAttribute('alt') || '';
      const title = node.getAttribute('title') || '';
      const width = node.getAttribute('width') || '';
      const height = node.getAttribute('height') || '';
      let attrs = `src="${escapeHtmlAttr(src)}"`;
      if (alt) attrs += ` alt="${escapeHtmlAttr(alt)}"`;
      if (width) attrs += ` width="${escapeHtmlAttr(width)}"`;
      if (height) attrs += ` height="${escapeHtmlAttr(height)}"`;
      if (title) attrs += ` title="${escapeHtmlAttr(title)}"`;
      return `<img ${attrs}>`;
    }

    if (tag === 'span') {
      if (node.classList.contains('md-nbsp')) return '&nbsp;';
      if (node.classList.contains('md-anchor')) {
        const anchorId = (node.getAttribute('data-anchor-id') || '').trim();
        return anchorId ? `<span id="${escapeHtmlAttr(anchorId)}"></span>` : '';
      }
    }

    let inner = '';
    node.childNodes.forEach((child) => {
      inner += serializeInlineNode(child, opts);
    });

    switch (tag) {
      case 'strong':
      case 'b':
        return inner ? `<strong>${inner}</strong>` : '';
      case 'em':
      case 'i':
        return inner ? `<em>${inner}</em>` : '';
      case 'del':
      case 's':
      case 'strike':
        return inner ? `<del>${inner}</del>` : '';
      case 'u':
        return inner ? `<u>${inner}</u>` : '';
      case 'mark':
        return inner ? `<mark>${inner}</mark>` : '';
      case 'code':
        return inner ? `<code>${inner}</code>` : '';
      case 'sub':
        return inner ? `<sub>${inner}</sub>` : '';
      case 'sup':
        return inner ? `<sup>${inner}</sup>` : '';
      case 'font': {
        if (!inner) return '';
        let attrs = '';
        const size = (node.getAttribute('size') || '').trim();
        const color = (node.getAttribute('color') || '').trim();
        const face = (node.getAttribute('face') || '').trim();
        if (size) attrs += ` size="${escapeHtmlAttr(size)}"`;
        if (color) attrs += ` color="${escapeHtmlAttr(color)}"`;
        if (face) attrs += ` face="${escapeHtmlAttr(face)}"`;
        return attrs ? `<font${attrs}>${inner}</font>` : inner;
      }
      case 'span': {
        const mdStyle = (node.getAttribute('data-md-style') || '').trim();
        if (mdStyle && inner) {
          return `<span style="${escapeHtmlAttr(mdStyle)}">${inner}</span>`;
        }
        return inner;
      }
      case 'a': {
        const href = (node.getAttribute('href') || '').trim();
        if (!href) return inner;
        const title = (node.getAttribute('title') || '').trim();
        const target = node.getAttribute('data-raw-html') === 'true'
          ? (node.getAttribute('target') || '').trim()
          : '';
        const targetAttr = target ? ` target="${escapeHtmlAttr(target)}"` : '';
        const titleAttr = title ? ` title="${escapeHtmlAttr(title)}"` : '';
        return `<a href="${escapeHtmlAttr(href)}"${targetAttr}${titleAttr}>${inner || escapeHtmlText(href)}</a>`;
      }
      default:
        // Unwrap div, etc. cleanly without emitting wrapper tags
        return inner;
    }
  }

  function serializeInlineChildren(el, opts = {}) {
    let out = '';
    el.childNodes.forEach((child) => {
      out += serializeInlineNode(child, opts);
    });
    return stripTrailingBrs(out);
  }

  function hasBlockChild(el) {
    for (const child of el.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(child.tagName.toLowerCase())) {
        return true;
      }
    }
    return false;
  }

  function serializeListItem(li, indent, opts = {}) {
    const checkbox = li.querySelector(':scope > input[type="checkbox"]');
    const inlineParts = [];
    const nestedBlocks = [];

    li.childNodes.forEach((child) => {
      if (child === checkbox) return;
      if (child.nodeType === Node.ELEMENT_NODE) {
        const ctag = child.tagName.toLowerCase();
        if (ctag === 'ul' || ctag === 'ol') {
          const nested = serializeBlockElement(child, indent + '  ', opts);
          if (nested) nestedBlocks.push(nested);
          return;
        }
      }
      inlineParts.push(serializeInlineNode(child, opts));
    });

    let inlineHtml = stripTrailingBrs(inlineParts.join(''));
    if (checkbox) {
      const cbTag = checkbox.checked
        ? '<input type="checkbox" checked disabled>'
        : '<input type="checkbox" disabled>';
      inlineHtml = inlineHtml ? `${cbTag} ${inlineHtml}` : cbTag;
    }

    if (!inlineHtml && nestedBlocks.length === 0) return '';
    if (nestedBlocks.length === 0) {
      return `${indent}<li>${inlineHtml}</li>`;
    }
    const innerLines = [];
    if (inlineHtml) innerLines.push(`${indent}  ${inlineHtml}`);
    innerLines.push(...nestedBlocks);
    return `${indent}<li>\n${innerLines.join('\n')}\n${indent}</li>`;
  }

  function serializeTable(table, indent, opts = {}) {
    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length === 0) return '';

    const headRows = [];
    const bodyRows = [];

    allRows.forEach((tr, idx) => {
      const parentTag = tr.parentElement ? tr.parentElement.tagName.toLowerCase() : '';
      const hasTh = tr.querySelector('th') !== null;
      if (parentTag === 'thead' || (idx === 0 && hasTh)) {
        headRows.push(tr);
      } else {
        bodyRows.push(tr);
      }
    });

    const formatRow = (tr, rowIndent, defaultCellTag) => {
      const cells = Array.from(tr.querySelectorAll(':scope > th, :scope > td'));
      if (cells.length === 0) return '';
      const cellLines = cells.map((cell) => {
        const tag = cell.tagName.toLowerCase() === 'th' ? 'th' : defaultCellTag;
        const align = (cell.getAttribute('data-align') || (cell.style && cell.style.textAlign) || '').trim().toLowerCase();
        const alignAttr = /^(?:left|center|right)$/.test(align) ? ` style="text-align: ${align}"` : '';
        return `${rowIndent}  <${tag}${alignAttr}>${serializeInlineChildren(cell, opts)}</${tag}>`;
      });
      return `${rowIndent}<tr>\n${cellLines.join('\n')}\n${rowIndent}</tr>`;
    };

    const anchorId = (table.getAttribute('data-anchor-id') || '').trim();
    const tableIdAttr = anchorId ? ` id="${escapeHtmlAttr(anchorId)}"` : '';
    const parts = [`${indent}<table${tableIdAttr}>`];
    if (headRows.length > 0) {
      const rowsHtml = headRows.map((tr) => formatRow(tr, indent + '    ', 'th')).filter(Boolean);
      if (rowsHtml.length > 0) {
        parts.push(`${indent}  <thead>\n${rowsHtml.join('\n')}\n${indent}  </thead>`);
      }
    }
    if (bodyRows.length > 0) {
      const rowsHtml = bodyRows.map((tr) => formatRow(tr, indent + '    ', 'td')).filter(Boolean);
      if (rowsHtml.length > 0) {
        parts.push(`${indent}  <tbody>\n${rowsHtml.join('\n')}\n${indent}  </tbody>`);
      }
    }
    parts.push(`${indent}</table>`);
    return parts.join('\n');
  }

  function serializeBlockElement(el, indent, opts = {}) {
    const tag = el.tagName.toLowerCase();

    if (tag === 'script' || tag === 'style' || el.classList.contains('code-header')) {
      return '';
    }

    const explicitAnchor = (el.getAttribute('data-anchor-id') || '').trim();
    const idAttr = explicitAnchor ? ` id="${escapeHtmlAttr(explicitAnchor)}"` : '';

    if (/^h[1-6]$/.test(tag)) {
      const inner = serializeInlineChildren(el, opts);
      return inner ? `${indent}<${tag}${idAttr}>${inner}</${tag}>` : '';
    }

    if (tag === 'p') {
      const inner = serializeInlineChildren(el, opts);
      return inner ? `${indent}<p${idAttr}>${inner}</p>` : '';
    }

    if (tag === 'hr') {
      return `${indent}<hr${idAttr}>`;
    }

    if (tag === 'pre') {
      const codeEl = el.querySelector('code');
      let rawCode = '';
      if (codeEl) {
        rawCode = codeEl.textContent || '';
      } else {
        const clone = el.cloneNode(true);
        clone.querySelectorAll('.code-header').forEach((n) => n.remove());
        rawCode = clone.textContent || '';
      }
      rawCode = rawCode.replace(/\u00A0/g, ' ').replace(/\n+$/, '');
      return `${indent}<pre${idAttr}><code>${escapeHtmlText(rawCode)}</code></pre>`;
    }

    if (tag === 'blockquote') {
      const innerBlocks = serializeContainerBlocks(el, indent + '  ', opts);
      if (!innerBlocks) return '';
      return `${indent}<blockquote${idAttr}>\n${innerBlocks}\n${indent}</blockquote>`;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = [];
      el.childNodes.forEach((child) => {
        if (child.nodeType === Node.ELEMENT_NODE && child.tagName.toLowerCase() === 'li') {
          const liHtml = serializeListItem(child, indent + '  ', opts);
          if (liHtml) items.push(liHtml);
        }
      });
      if (items.length === 0) return '';
      return `${indent}<${tag}${idAttr}>\n${items.join('\n')}\n${indent}</${tag}>`;
    }

    if (tag === 'table') {
      return serializeTable(el, indent, opts);
    }

    // Math block div -> clean paragraph without div/class/data attributes
    if (el.classList.contains('math-block')) {
      const text = (el.textContent || '').trim();
      return text ? `${indent}<p>${escapeHtmlText(text)}</p>` : '';
    }

    // Any div / section / article / wrapper: never emit extraneous wrapper tags
    if (hasBlockChild(el)) {
      return serializeContainerBlocks(el, indent, opts);
    }

    const inline = serializeInlineChildren(el, opts);
    return inline ? `${indent}<p>${inline}</p>` : '';
  }

  function serializeContainerBlocks(container, indent = '', opts = {}) {
    const blocks = [];
    let inlineBuffer = '';

    const flushInline = () => {
      const cleaned = stripTrailingBrs(inlineBuffer);
      if (cleaned) {
        blocks.push(`${indent}<p>${cleaned}</p>`);
      }
      inlineBuffer = '';
    };

    container.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(child.tagName.toLowerCase())) {
        flushInline();
        const blockHtml = serializeBlockElement(child, indent, opts);
        if (blockHtml) blocks.push(blockHtml);
      } else {
        inlineBuffer += serializeInlineNode(child, opts);
      }
    });

    flushInline();
    return blocks.join('\n');
  }

  async function hydrateTempImages(container) {
    if (!api.resolveLocalImage || !currentDoc.filePath) return;
    const imgs = Array.from(container.querySelectorAll('img[data-src]'));
    await Promise.all(
      imgs.map(async (img) => {
        const rawSrc = img.getAttribute('data-src') || '';
        if (!rawSrc || /^(?:https?:\/\/|data:|blob:)/i.test(rawSrc)) return;
        try {
          const resolved = await api.resolveLocalImage(currentDoc.filePath, rawSrc);
          if (resolved) img.setAttribute('src', resolved);
        } catch {
          // ignore local image lookup errors
        }
      })
    );
  }

  async function getCleanExportHtml(opts = {}) {
    const edDoc = editorFrame.contentDocument;
    if (!edDoc) return '';
    const ed = getEditorApi();
    if (state.viewMode === 'source' && ed && ed.getRenderedHtml) {
      const temp = edDoc.createElement('div');
      temp.innerHTML = ed.getRenderedHtml();
      if (opts.embedResolvedImages) {
        await hydrateTempImages(temp);
      }
      return serializeContainerBlocks(temp, '', opts);
    }
    if (state.viewMode === 'split' && ed && ed.getRenderedHtml) {
      // Ensure any pending debounced split sync is flushed into #editor
      ed.getRenderedHtml();
    }
    const editorEl = edDoc.getElementById('editor');
    if (!editorEl) return '';
    return serializeContainerBlocks(editorEl, '', opts);
  }

  function getCleanSelectedHtml() {
    const edWin = editorFrame.contentWindow;
    const edDoc = editorFrame.contentDocument;
    if (!edWin || !edDoc) return '';

    const ed = getEditorApi();
    const useSourceSel =
      state.viewMode === 'source' ||
      (state.viewMode === 'split' && ed && ed.getActivePane && ed.getActivePane() === 'source');

    if (useSourceSel) {
      const srcEl = edDoc.getElementById('source-editor');
      if (srcEl && ed && ed.markdownToHtml) {
        const selectedMd = srcEl.value.slice(srcEl.selectionStart, srcEl.selectionEnd);
        if (selectedMd.trim()) {
          const temp = edDoc.createElement('div');
          temp.innerHTML = ed.markdownToHtml(selectedMd);
          return serializeContainerBlocks(temp, '');
        }
      }
      if (state.viewMode === 'source') return '';
    }

    const editorEl = edDoc.getElementById('editor');
    if (!editorEl) return '';

    const sel = edWin.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return '';

    const range = sel.getRangeAt(0);
    if (!editorEl.contains(range.commonAncestorContainer)) return '';

    const fragment = range.cloneContents();
    const STRUCTURAL_TAGS = new Set([...BLOCK_TAGS, 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']);
    const INLINE_SEMANTIC_TAGS = new Set(['strong', 'b', 'em', 'i', 'del', 's', 'strike', 'u', 'mark', 'code', 'a', 'sub', 'sup']);

    let fragHasBlocks = false;
    for (const child of fragment.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && STRUCTURAL_TAGS.has(child.tagName.toLowerCase())) {
        fragHasBlocks = true;
        break;
      }
    }

    const wrapInTag = (node, tagName, copyAttrsFrom) => {
      const wrapper = edDoc.createElement(tagName);
      if (copyAttrsFrom && tagName === 'a') {
        const href = copyAttrsFrom.getAttribute('href');
        if (href) wrapper.setAttribute('href', href);
        const title = copyAttrsFrom.getAttribute('title');
        if (title) wrapper.setAttribute('title', title);
      }
      wrapper.appendChild(node);
      return wrapper;
    };

    let cur = range.commonAncestorContainer;
    if (cur.nodeType === Node.TEXT_NODE) cur = cur.parentElement;

    const ancestors = [];
    let p = cur;
    while (p && p !== editorEl) {
      if (p.nodeType === Node.ELEMENT_NODE) ancestors.push(p);
      p = p.parentElement;
    }

    // Selection inside a code block
    const preAncestor = ancestors.find((el) => el.tagName.toLowerCase() === 'pre');
    if (preAncestor) {
      const temp = edDoc.createElement('div');
      temp.appendChild(fragment);
      temp.querySelectorAll('.code-header').forEach((n) => n.remove());
      const rawCode = (temp.textContent || '').replace(/\u00A0/g, ' ').replace(/\n+$/, '');
      return rawCode ? `<pre><code>${escapeHtmlText(rawCode)}</code></pre>` : '';
    }

    let wrapped = fragment;

    if (!fragHasBlocks) {
      let nearestBlock = null;
      for (const anc of ancestors) {
        const tag = anc.tagName.toLowerCase();
        if (STRUCTURAL_TAGS.has(tag)) {
          nearestBlock = anc;
          break;
        }
        if (INLINE_SEMANTIC_TAGS.has(tag)) {
          wrapped = wrapInTag(wrapped, tag, anc);
        }
      }

      const tempInline = edDoc.createElement('div');
      tempInline.appendChild(wrapped);
      const cleanInlineHtml = serializeInlineChildren(tempInline);
      if (!cleanInlineHtml) return '';

      if (nearestBlock) {
        const btag = nearestBlock.tagName.toLowerCase();
        const selText = range.toString().replace(/\u00A0/g, ' ').trim();
        const blockText = (nearestBlock.textContent || '').replace(/\u00A0/g, ' ').trim();
        const coversWholeBlock = selText.length > 0 && selText === blockText;

        if (/^h[1-6]$/.test(btag)) {
          return `<${btag}>${cleanInlineHtml}</${btag}>`;
        }
        if (btag === 'blockquote') {
          return `<blockquote>\n  <p>${cleanInlineHtml}</p>\n</blockquote>`;
        }
        if (btag === 'li' && coversWholeBlock) {
          const listParent = nearestBlock.parentElement;
          const listTag = listParent && listParent.tagName.toLowerCase() === 'ol' ? 'ol' : 'ul';
          const cb = nearestBlock.querySelector(':scope > input[type="checkbox"]');
          if (cb) {
            const cbTag = cb.checked
              ? '<input type="checkbox" checked disabled>'
              : '<input type="checkbox" disabled>';
            return `<${listTag}>\n  <li>${cbTag} ${cleanInlineHtml}</li>\n</${listTag}>`;
          }
          return `<${listTag}>\n  <li>${cleanInlineHtml}</li>\n</${listTag}>`;
        }
        if ((btag === 'p' || btag === 'div') && coversWholeBlock) {
          if (nearestBlock.parentElement && nearestBlock.parentElement.tagName.toLowerCase() === 'blockquote') {
            return `<blockquote>\n  <p>${cleanInlineHtml}</p>\n</blockquote>`;
          }
          return `<p>${cleanInlineHtml}</p>`;
        }
      }

      return cleanInlineHtml;
    }

    // Multi-block or structural selection
    const container = edDoc.createElement('div');
    const commonTag = cur && cur.nodeType === Node.ELEMENT_NODE ? cur.tagName.toLowerCase() : '';
    if (commonTag === 'ul' || commonTag === 'ol' || commonTag === 'blockquote' || commonTag === 'table') {
      container.appendChild(wrapInTag(wrapped, commonTag));
    } else if (commonTag === 'tbody' || commonTag === 'thead' || commonTag === 'tfoot' || commonTag === 'tr') {
      const tbl = edDoc.createElement('table');
      if (commonTag === 'tr') {
        const tr = edDoc.createElement('tr');
        tr.appendChild(wrapped);
        tbl.appendChild(tr);
      } else {
        tbl.appendChild(wrapInTag(wrapped, commonTag));
      }
      container.appendChild(tbl);
    } else {
      container.appendChild(wrapped);
    }

    return serializeContainerBlocks(container, '');
  }

  async function copySelectedCleanHtml() {
    const cleanHtml = getCleanSelectedHtml();
    if (!cleanHtml) {
      showToast('No text selected');
      return;
    }
    await api.writeClipboard(cleanHtml);
    showToast('Copied clean HTML to clipboard');
  }

  function getActiveExportThemeCss() {
    if (!state.exportWithTheme || !ThemeEngine) return null;
    if (themeEditor.isOpen && themeEditor.isDirty) {
      return ThemeEngine.buildExportThemeCss({
        themeId: `${ThemeEngine.CUSTOM_THEME_PREFIX}preview`,
        customTheme: { base: themeEditor.draft.base, css: buildThemeDraftCss() },
        font: state.font,
        fontSize: state.fontSize
      });
    }
    return ThemeEngine.buildExportThemeCss({
      themeId: state.theme,
      customTheme: getCustomThemeById(state.theme),
      font: state.font,
      fontSize: state.fontSize
    });
  }

  async function exportHtml() {
    const bodyHtml = await getCleanExportHtml({ embedResolvedImages: false });
    const themeCss = getActiveExportThemeCss();
    const res = await api.exportHtml({ title: getDisplayDocumentTitle(), bodyHtml, themeCss });
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
    } else {
      showToast('Exported HTML successfully');
    }
  }

  async function exportPdf() {
    const bodyHtml = await getCleanExportHtml({ embedResolvedImages: true });
    const themeCss = getActiveExportThemeCss();
    const exportTitle = getDisplayDocumentTitle();
    const res = await api.exportPdf({ title: exportTitle, bodyHtml, themeCss });
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
    } else if (res.useInlinePrint) {
      if (window.TypecraftAndroidNative && window.TypecraftAndroidNative.printHtml && res.printHtml) {
        window.TypecraftAndroidNative.printHtml(exportTitle, res.printHtml);
        showToast('Opened Android Print dialog — choose Save as PDF', 3500);
      } else if (editorFrame.contentWindow && editorFrame.contentWindow.print) {
        editorFrame.contentWindow.print();
      } else {
        window.print();
      }
    } else if (res.openedPrintDialog) {
      showToast('Opened print dialog — choose Save as PDF', 3500);
    } else {
      showToast('Exported PDF successfully');
    }
  }

  // --- Theme Editor Controller ---

  function populateFontSelect(selectEl, presets, inheritLabel = null) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    presets.forEach((preset, idx) => {
      const opt = document.createElement('option');
      opt.value = preset.value;
      opt.textContent = idx === 0 && inheritLabel ? inheritLabel : preset.label;
      selectEl.appendChild(opt);
    });
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = 'Custom font-family...';
    selectEl.appendChild(customOpt);
  }

  function buildColorRow(field) {
    const row = document.createElement('div');
    row.className = 'theme-color-row';
    row.dataset.tokenKey = field.key;

    const label = document.createElement('label');
    label.className = 'theme-color-label';
    label.textContent = field.label;

    const inputs = document.createElement('div');
    inputs.className = 'theme-color-inputs';

    const swatch = document.createElement('input');
    swatch.type = 'color';
    swatch.className = 'theme-color-swatch';
    swatch.dataset.tokenKey = field.key;
    swatch.setAttribute('aria-label', `${field.label} color picker`);

    const hex = document.createElement('input');
    hex.type = 'text';
    hex.className = 'theme-color-hex';
    hex.dataset.tokenKey = field.key;
    hex.spellcheck = false;
    hex.autocomplete = 'off';
    hex.setAttribute('aria-label', `${field.label} hex value`);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'theme-reset-btn';
    resetBtn.title = `Reset ${field.label}`;
    resetBtn.setAttribute('aria-label', `Reset ${field.label}`);
    resetBtn.textContent = '↺';

    swatch.addEventListener('input', () => {
      hex.value = swatch.value.toLowerCase();
      updateDraftToken(field.key, swatch.value.toLowerCase());
    });

    hex.addEventListener('input', () => {
      const val = hex.value.trim();
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val)) {
        swatch.value = ThemeEngine.normalizeHex(val, swatch.value);
        updateDraftToken(field.key, val.toLowerCase());
      }
    });

    hex.addEventListener('blur', () => {
      const val = hex.value.trim();
      if (!val) {
        delete themeEditor.draft.tokens[field.key];
        markThemeDraftDirty(true);
        syncThemeEditorControls();
        scheduleThemeDraftPreview(true);
        return;
      }
      const norm = ThemeEngine.normalizeHex(val, null);
      if (norm) {
        hex.value = norm;
        swatch.value = norm;
        updateDraftToken(field.key, norm);
      } else {
        syncThemeEditorControls();
      }
    });

    resetBtn.addEventListener('click', () => {
      const defaults = ThemeEngine.getBaseDefaults(themeEditor.draft.base);
      if (themeEditor.draft.isStructured) {
        if (defaults[field.key]) {
          themeEditor.draft.tokens[field.key] = defaults[field.key];
        } else {
          delete themeEditor.draft.tokens[field.key];
        }
      } else {
        delete themeEditor.draft.tokens[field.key];
      }
      markThemeDraftDirty(true);
      syncThemeEditorControls();
      scheduleThemeDraftPreview(true);
    });

    inputs.appendChild(swatch);
    inputs.appendChild(hex);
    inputs.appendChild(resetBtn);
    row.appendChild(label);
    row.appendChild(inputs);
    return row;
  }

  function initThemeEditorFields() {
    if (!ThemeEngine) return;
    if (themeCoreColorList && themeCoreColorList.children.length === 0) {
      ThemeEngine.CORE_COLOR_FIELDS.forEach((field) => {
        themeCoreColorList.appendChild(buildColorRow(field));
      });
    }
    if (themeSyntaxColorList && themeSyntaxColorList.children.length === 0) {
      ThemeEngine.SYNTAX_COLOR_FIELDS.forEach((field) => {
        themeSyntaxColorList.appendChild(buildColorRow(field));
      });
    }
    populateFontSelect(themeBodyFontSelect, ThemeEngine.FONT_PRESETS, 'Inherit App Font');
    populateFontSelect(themeHeadingFontSelect, ThemeEngine.FONT_PRESETS, 'Same as Body Font');
    populateFontSelect(themeCodeFontSelect, ThemeEngine.CODE_FONT_PRESETS, 'System Monospace');
  }

  function buildThemeDraftCss() {
    const d = themeEditor.draft;
    if (!ThemeEngine) return d.customCss || '';

    // For imported unstructured Typora CSS, preserve the original CSS verbatim unless visual tokens were modified
    if (!d.isStructured) {
      const raw = String(d.customCss || '').trim();
      const hasVisualOverrides = d.visualTouched && Object.keys(d.tokens || {}).length > 0;
      const header = [
        '/* @typecraft-theme',
        ` * name: ${String(d.name || 'Custom Theme').replace(/\*\//g, '').trim() || 'Custom Theme'}`,
        ` * base: ${d.base === 'dark' ? 'dark' : 'light'}`,
        ' */'
      ].join('\n');
      const strippedRaw = raw.replace(/^\s*\/\*[\s\S]*?@typecraft-theme[\s\S]*?\*\/\s*/i, '');
      if (!hasVisualOverrides) {
        return `${header}\n\n${strippedRaw}\n`;
      }
      const overrideLines = [];
      for (const key of ThemeEngine.MANAGED_TOKEN_KEYS) {
        const val = d.tokens[key];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          overrideLines.push(`  ${key}: ${String(val).trim()};`);
        }
      }
      const overrideBlock = overrideLines.length > 0
        ? `\n\n/* Visual Editor Overrides */\n:root {\n${overrideLines.join('\n')}\n}\n`
        : '\n';
      return `${header}\n\n${strippedRaw}${overrideBlock}`;
    }

    return ThemeEngine.serializeThemeCss({
      name: d.name,
      base: d.base,
      tokens: d.tokens,
      customCss: d.customCss
    });
  }

  function markThemeDraftDirty(visualChange = false) {
    themeEditor.isDirty = true;
    if (visualChange) {
      themeEditor.draft.visualTouched = true;
    }
    if (themeEditor.isBuiltIn && !themeEditor.isNew) {
      const builtIn = ThemeEngine && ThemeEngine.BUILT_IN_THEMES[themeEditor.selectedId];
      if (builtIn && themeEditor.draft.name === builtIn.name) {
        themeEditor.draft.name = `${builtIn.name} Custom`;
        if (themeNameInput) themeNameInput.value = themeEditor.draft.name;
      }
    }
    updateThemeEditorChrome();
  }

  function updateDraftToken(key, value) {
    if (value === undefined || value === null || String(value).trim() === '') {
      delete themeEditor.draft.tokens[key];
    } else {
      themeEditor.draft.tokens[key] = String(value).trim();
    }
    markThemeDraftDirty(true);
    scheduleThemeDraftPreview(false);
  }

  function scheduleThemeDraftPreview(immediate = false) {
    clearTimeout(themeEditor.previewTimer);
    const applyPreview = () => {
      if (!themeEditor.isOpen) return;
      const css = buildThemeDraftCss();
      applyShellChromeAndEditor(themeEditor.selectedId, {
        base: themeEditor.draft.base,
        css
      });
    };
    if (immediate) {
      applyPreview();
    } else {
      themeEditor.previewTimer = setTimeout(applyPreview, 60);
    }
  }

  function syncFontControl(selectEl, customInputEl, presets, tokenValue) {
    if (!selectEl || !customInputEl) return;
    const val = String(tokenValue || '').trim();
    const matched = presets.find((p) => p.value === val);
    if (matched) {
      selectEl.value = matched.value;
      customInputEl.classList.add('hidden');
      customInputEl.value = '';
    } else {
      selectEl.value = '__custom__';
      customInputEl.classList.remove('hidden');
      customInputEl.value = val;
    }
  }

  function syncThemeEditorControls() {
    if (!ThemeEngine) return;
    const d = themeEditor.draft;
    const baseDefaults = ThemeEngine.getBaseDefaults(d.base);

    if (themeNameInput) themeNameInput.value = d.name || '';
    if (btnThemeBaseLight) btnThemeBaseLight.classList.toggle('active', d.base !== 'dark');
    if (btnThemeBaseDark) btnThemeBaseDark.classList.toggle('active', d.base === 'dark');

    // Sync color rows
    document.querySelectorAll('#themeEditorDrawer .theme-color-row').forEach((row) => {
      const key = row.dataset.tokenKey;
      const rawVal = d.tokens[key] || baseDefaults[key] || '#000000';
      const hexVal = ThemeEngine.normalizeHex(rawVal, '#000000');
      const swatch = row.querySelector('.theme-color-swatch');
      const hex = row.querySelector('.theme-color-hex');
      if (swatch) swatch.value = hexVal;
      if (hex && document.activeElement !== hex) hex.value = hexVal;
    });

    // Sync font controls
    syncFontControl(themeBodyFontSelect, themeBodyFontCustom, ThemeEngine.FONT_PRESETS, d.tokens['--font-family'] || '');
    const headingVal = d.tokens['--heading-font-family'] === 'inherit' ? '' : (d.tokens['--heading-font-family'] || '');
    syncFontControl(themeHeadingFontSelect, themeHeadingFontCustom, ThemeEngine.FONT_PRESETS, headingVal);
    syncFontControl(themeCodeFontSelect, themeCodeFontCustom, ThemeEngine.CODE_FONT_PRESETS, d.tokens['--code-font-family'] || '');

    // Max width
    const widthVal = String(d.tokens['--editor-max-width'] || '820px').trim();
    const isFull = widthVal === 'none' || widthVal === '100%';
    if (chkThemeFullWidth) chkThemeFullWidth.checked = isFull;
    if (themeMaxWidthRange) {
      const numWidth = parseInt(widthVal, 10);
      themeMaxWidthRange.value = String(Number.isFinite(numWidth) ? Math.max(580, Math.min(1200, numWidth)) : 820);
      themeMaxWidthRange.disabled = isFull;
    }
    if (themeMaxWidthValue) {
      themeMaxWidthValue.textContent = isFull ? 'Full' : `${themeMaxWidthRange ? themeMaxWidthRange.value : 820}px`;
    }

    // Line height
    const lhNum = parseFloat(d.tokens['--line-height'] || '1.7');
    const clampedLh = Number.isFinite(lhNum) ? Math.max(1.3, Math.min(2.2, lhNum)) : 1.7;
    if (themeLineHeightRange) themeLineHeightRange.value = String(clampedLh);
    if (themeLineHeightValue) themeLineHeightValue.textContent = clampedLh.toFixed(2);

    // Base font size override
    const fsVal = d.tokens['--font-size'];
    const useAppSize = !fsVal;
    if (chkThemeUseAppFontSize) chkThemeUseAppFontSize.checked = useAppSize;
    if (themeFontSizeRange) {
      const fsNum = parseInt(fsVal, 10);
      themeFontSizeRange.value = String(Number.isFinite(fsNum) ? Math.max(12, Math.min(28, fsNum)) : state.fontSize);
      themeFontSizeRange.disabled = useAppSize;
    }
    if (themeFontSizeValue) {
      themeFontSizeValue.textContent = useAppSize ? 'App default' : `${themeFontSizeRange.value}px`;
    }

    // Custom CSS textarea
    if (themeCustomCssInput && document.activeElement !== themeCustomCssInput) {
      themeCustomCssInput.value = d.customCss || '';
    }

    updateThemeEditorChrome();
  }

  function updateThemeEditorChrome() {
    if (themeEditorBadge) {
      if (themeEditor.isNew) {
        themeEditorBadge.textContent = 'New';
        themeEditorBadge.classList.remove('hidden');
      } else if (themeEditor.isBuiltIn) {
        themeEditorBadge.textContent = 'Built-in';
        themeEditorBadge.classList.remove('hidden');
      } else {
        themeEditorBadge.textContent = 'Custom';
        themeEditorBadge.classList.remove('hidden');
      }
    }

    if (btnThemeDelete) {
      btnThemeDelete.disabled = themeEditor.isBuiltIn || themeEditor.isNew;
    }

    if (btnThemeOpenFolder) {
      btnThemeOpenFolder.classList.toggle('hidden', !state.isDesktop);
    }

    if (btnThemeSave) {
      btnThemeSave.textContent = (themeEditor.isBuiltIn && !themeEditor.isNew) ? 'Save Copy' : 'Save';
      btnThemeSave.disabled = !themeEditor.isDirty && !themeEditor.isNew;
    }

    if (btnThemeRevert) {
      btnThemeRevert.disabled = !themeEditor.isDirty && !themeEditor.isNew;
    }

    if (themeEditorStatus) {
      if (themeEditor.isNew) {
        themeEditorStatus.textContent = 'Unsaved new theme';
      } else if (themeEditor.isBuiltIn) {
        themeEditorStatus.textContent = themeEditor.isDirty
          ? 'Modified built-in — click Save Copy'
          : 'Built-in theme (read-only)';
      } else if (themeEditor.isDirty) {
        themeEditorStatus.textContent = 'Unsaved changes';
      } else {
        themeEditorStatus.textContent = 'Saved';
      }
    }
  }

  function setThemeEditorTab(tabName) {
    themeEditor.activeTab = tabName;
    document.querySelectorAll('#themeEditorDrawer .theme-tab').forEach((btn) => {
      const active = btn.dataset.themeTab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    const panels = {
      colors: document.getElementById('themeTabColors'),
      typography: document.getElementById('themeTabTypography'),
      css: document.getElementById('themeTabCss')
    };
    Object.entries(panels).forEach(([name, el]) => {
      if (el) el.classList.toggle('hidden', name !== tabName);
    });
  }

  function loadThemeIntoEditor(themeId) {
    if (!ThemeEngine) return;
    const custom = getCustomThemeById(themeId);
    if (custom) {
      const parsed = ThemeEngine.parseThemeCss(custom.css, custom.name, custom.base);
      themeEditor.selectedId = custom.id;
      themeEditor.isNew = false;
      themeEditor.isBuiltIn = false;
      themeEditor.isDirty = false;
      themeEditor.draft = {
        slug: custom.slug,
        name: parsed.name || custom.name,
        base: parsed.base || custom.base,
        tokens: parsed.isStructured ? { ...ThemeEngine.getBaseDefaults(parsed.base), ...parsed.tokens } : { ...parsed.tokens },
        customCss: parsed.customCss,
        isStructured: parsed.isStructured,
        visualTouched: false
      };
      if (themeEditorSelect) themeEditorSelect.value = custom.id;
      applyTheme(custom.id, true);
      syncThemeEditorControls();
      return;
    }

    const builtInId = ThemeEngine.BUILT_IN_THEMES[themeId] ? themeId : 'default';
    const builtIn = ThemeEngine.BUILT_IN_THEMES[builtInId];
    themeEditor.selectedId = builtIn.id;
    themeEditor.isNew = false;
    themeEditor.isBuiltIn = true;
    themeEditor.isDirty = false;
    themeEditor.draft = {
      slug: null,
      name: builtIn.name,
      base: builtIn.base,
      tokens: { ...builtIn.tokens },
      customCss: '',
      isStructured: true,
      visualTouched: false
    };
    if (themeEditorSelect) themeEditorSelect.value = builtIn.id;
    applyTheme(builtIn.id, true);
    syncThemeEditorControls();
  }

  function startNewCustomTheme(fromCurrentDraft = false) {
    if (!ThemeEngine) return;
    const base = fromCurrentDraft ? themeEditor.draft.base : (themeEditor.draft.base || 'light');
    const sourceName = fromCurrentDraft ? (themeEditor.draft.name || 'Theme') : 'My Custom Theme';
    const nextName = fromCurrentDraft ? `${sourceName} Copy` : 'My Custom Theme';
    const tokens = fromCurrentDraft
      ? { ...themeEditor.draft.tokens }
      : { ...ThemeEngine.getBaseDefaults(base) };
    const customCss = fromCurrentDraft ? (themeEditor.draft.customCss || '') : '';
    const isStructured = fromCurrentDraft ? themeEditor.draft.isStructured : true;

    themeEditor.selectedId = '__new__';
    themeEditor.isNew = true;
    themeEditor.isBuiltIn = false;
    themeEditor.isDirty = true;
    themeEditor.draft = {
      slug: null,
      name: nextName,
      base,
      tokens,
      customCss,
      isStructured,
      visualTouched: fromCurrentDraft ? themeEditor.draft.visualTouched : false
    };
    syncThemeEditorControls();
    scheduleThemeDraftPreview(true);
    if (themeNameInput) {
      themeNameInput.focus();
      themeNameInput.select();
    }
  }

  async function saveThemeEditorDraft() {
    if (!api.saveCustomTheme) return;
    const d = themeEditor.draft;
    const desiredName = (d.name || '').trim() || 'Custom Theme';
    d.name = desiredName;
    const css = buildThemeDraftCss();
    const existingSlug = (themeEditor.isBuiltIn || themeEditor.isNew) ? null : d.slug;

    const res = await api.saveCustomTheme({
      slug: existingSlug,
      name: desiredName,
      base: d.base,
      css
    });

    if (!res || res.error || !res.theme) {
      showToast((res && res.error) || 'Failed to save theme');
      return;
    }

    state.customThemes = Array.isArray(res.themes) ? res.themes : state.customThemes;
    renderCustomThemeMenu();
    loadThemeIntoEditor(res.theme.id);
    showToast(`Saved theme "${res.theme.name}"`);
  }

  async function openThemeEditor(initialThemeId = null) {
    closeOverflowMenu();
    closeDrawer();
    initThemeEditorFields();
    await refreshCustomThemesFromDisk(true);
    themeEditor.isOpen = true;
    if (themeEditorDrawer) {
      themeEditorDrawer.classList.remove('closed');
      themeEditorDrawer.classList.remove('peeking');
      themeEditorDrawer.setAttribute('aria-hidden', 'false');
    }
    document.body.classList.add('theme-editor-open');
    loadThemeIntoEditor(initialThemeId || state.theme);
  }

  function closeThemeEditor() {
    if (!themeEditor.isOpen) return;
    const wasDirty = themeEditor.isDirty || themeEditor.isNew;
    themeEditor.isOpen = false;
    themeEditor.isDirty = false;
    themeEditor.isNew = false;
    clearTimeout(themeEditor.previewTimer);
    if (themeEditorDrawer) {
      themeEditorDrawer.classList.add('closed');
      themeEditorDrawer.classList.remove('peeking');
      themeEditorDrawer.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('theme-editor-open');
    if (wasDirty) {
      applyTheme(state.theme, false);
    }
  }

  // --- Drawer Controls ---

  function openDrawer() {
    sidebarDrawer.classList.remove('closed');
    drawerBackdrop.classList.remove('hidden');
  }

  function closeDrawer() {
    sidebarDrawer.classList.add('closed');
    drawerBackdrop.classList.add('hidden');
  }

  function toggleDrawer() {
    if (sidebarDrawer.classList.contains('closed')) {
      openDrawer();
    } else {
      closeDrawer();
    }
  }

  // --- Overflow Menu Controls ---

  function closeOverflowMenu() {
    overflowMenu.classList.add('hidden');
    actionOverflow.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.menu-submenu-trigger').forEach((el) => el.classList.remove('open'));
  }

  function toggleOverflowMenu() {
    const isHidden = overflowMenu.classList.contains('hidden');
    if (isHidden) {
      overflowMenu.classList.remove('hidden');
      actionOverflow.setAttribute('aria-expanded', 'true');
    } else {
      closeOverflowMenu();
    }
  }

  // --- Search Bar Controls ---

  function toggleSearchBar(forceOpen) {
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : searchBar.classList.contains('hidden');
    if (shouldOpen) {
      searchBar.classList.remove('hidden');
      etSearch.focus();
      etSearch.select();
    } else {
      searchBar.classList.add('hidden');
      etSearch.value = '';
      const ed = getEditorApi();
      if (ed) ed.clearFind();
      focusEditor();
    }
  }

  function performFind(forward) {
    const query = etSearch.value;
    const ed = getEditorApi();
    if (!ed) return;
    if (!query) {
      ed.clearFind();
      return;
    }
    ed.find(query, forward);
  }

  // --- Insert Link Dialog ---

  async function showInsertLinkDialog(prefilledText) {
    etLinkText.value = prefilledText || '';
    if (etLinkTitle) etLinkTitle.value = '';
    let initialUrl = 'https://';
    try {
      const clipText = (await api.readClipboard()).trim();
      if (/^(?:https?:\/\/|mailto:)/i.test(clipText)) {
        initialUrl = clipText;
      }
    } catch {
      // ignore clipboard errors
    }
    etLinkUrl.value = initialUrl;
    linkDialogOverlay.classList.remove('hidden');
    etLinkUrl.focus();
    etLinkUrl.select();
  }

  function closeInsertLinkDialog() {
    linkDialogOverlay.classList.add('hidden');
    focusEditor();
  }

  function confirmInsertLink() {
    let url = etLinkUrl.value.trim();
    const text = etLinkText.value.trim();
    const title = etLinkTitle ? etLinkTitle.value.trim() : '';
    if (!url || url === 'https://' || url === 'http://') {
      closeInsertLinkDialog();
      return;
    }
    if (url.startsWith('#')) {
      // Internal anchor link — keep as-is
    } else if (/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(url)) {
      url = `mailto:${url}`;
    } else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
      url = `https://${url}`;
    }
    linkDialogOverlay.classList.add('hidden');
    editorFrame.focus();
    const ed = getEditorApi();
    if (ed) {
      ed.insertLink(url, text, title);
    }
  }

  // --- Insert Image Dialog ---

  async function showInsertImageDialog(prefilledAlt) {
    if (!imageDialogOverlay) return;
    etImageAlt.value = prefilledAlt || '';
    etImageTitle.value = '';
    let initialSrc = '';
    try {
      const clipText = (await api.readClipboard()).trim();
      if (/^https?:\/\//i.test(clipText)) {
        initialSrc = clipText;
      }
    } catch {
      // ignore clipboard errors
    }
    etImageSrc.value = initialSrc;
    imageDialogOverlay.classList.remove('hidden');
    etImageSrc.focus();
    etImageSrc.select();
  }

  function closeInsertImageDialog() {
    if (!imageDialogOverlay) return;
    imageDialogOverlay.classList.add('hidden');
    focusEditor();
  }

  function confirmInsertImage() {
    const src = etImageSrc ? etImageSrc.value.trim() : '';
    const alt = etImageAlt ? etImageAlt.value.trim() : '';
    const title = etImageTitle ? etImageTitle.value.trim() : '';
    if (!src) {
      closeInsertImageDialog();
      return;
    }
    imageDialogOverlay.classList.add('hidden');
    editorFrame.focus();
    const ed = getEditorApi();
    if (ed) {
      ed.insertImage(src, alt, title);
    }
  }

  function focusEditor() {
    try {
      editorFrame.focus();
      const ed = getEditorApi();
      if (ed && ed.focus) {
        ed.focus();
        return;
      }
      const edDoc = editorFrame.contentDocument;
      const el = edDoc && edDoc.getElementById(state.viewMode === 'source' ? 'source-editor' : 'editor');
      if (el) el.focus();
    } catch {
      // ignore
    }
  }

  // --- Wire AndroidApp Bridge inside the Editor Iframe ---

  function attachEditorBridge() {
    const win = editorFrame.contentWindow;
    const doc = editorFrame.contentDocument;
    if (!win || !doc || !win.editor) return;
    if (win.__typecraftBridgeAttached) return;
    win.__typecraftBridgeAttached = true;

    win.AndroidApp = {
      onStatsUpdated(words, chars, readTimeMinutes, line, col) {
        tvStats.textContent = `${words} words  \u2022  ${chars} chars  \u2022  ${readTimeMinutes} min read`;
        tvCursorPos.textContent = `Ln ${line}, Col ${col}`;
      },

      onOutlineUpdated(jsonString) {
        try {
          const items = JSON.parse(jsonString);
          renderOutline(items);
        } catch (err) {
          console.error('Outline parse error:', err);
        }
      },

      onContentChanged() {
        const wasDirty = currentDoc.isDirty;
        if (!wasDirty) {
          currentDoc.isDirty = true;
        }
        if (!wasDirty || (!currentDoc.filePath && !currentDoc.title)) {
          updateTitleAndStatus();
        }
        scheduleAutoSave();
      },

      requestSave() {
        saveCurrentDocument();
      },

      requestOpen() {
        openDocumentPicker();
      },

      requestNew() {
        createNewDocument();
      },

      requestFind() {
        toggleSearchBar(true);
      },

      requestInsertLink(selectedText) {
        showInsertLinkDialog(selectedText);
      },

      requestInsertImage(selectedAlt) {
        showInsertImageDialog(selectedAlt);
      },

      resolveLocalImage(src) {
        if (!api.resolveLocalImage) return Promise.resolve(null);
        return api.resolveLocalImage(currentDoc.filePath, src);
      },

      requestToggleSourceMode() {
        applyViewMode(state.viewMode === 'source' ? 'wysiwyg' : 'source', true, true);
      },

      requestToggleSplitMode() {
        applyViewMode(state.viewMode === 'split' ? 'wysiwyg' : 'split', true, true);
      },

      requestZoomIn() {
        changeFontSize(FONT_SIZE_STEP);
      },

      requestZoomOut() {
        changeFontSize(-FONT_SIZE_STEP);
      },

      requestZoomReset() {
        resetFontSize();
      }
    };

    // Forward global shortcuts inside the iframe (Ctrl+Shift+S, Ctrl+Shift+C, Escape) and block accidental reload
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) {
        e.preventDefault();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCurrentDocument({ forceSaveAs: true });
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectedCleanHtml();
      } else if (e.key === 'Escape') {
        if (!searchBar.classList.contains('hidden')) {
          toggleSearchBar(false);
        }
        closeOverflowMenu();
        closeDrawer();
      }
    });

    // Close overflow menu when clicking inside editor
    doc.addEventListener('mousedown', () => {
      closeOverflowMenu();
    });

    // Open links with Ctrl/Cmd+Click (external URLs, mailto:, or internal #anchor links)
    doc.addEventListener('click', (e) => {
      const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (anchor && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        const href = (anchor.getAttribute('href') || '').trim();
        if (href.startsWith('#')) {
          const ed = getEditorApi();
          if (ed && ed.scrollToAnchor) {
            ed.scrollToAnchor(href.slice(1));
          }
        } else if (href && /^(?:https?:\/\/|mailto:)/i.test(href)) {
          api.openExternal(href);
        }
      }
    });

    // Support drag-and-drop .md files onto the editor iframe
    doc.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    doc.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        const filePath = api.getPathForFile(file);
        if (filePath) openFileByPath(filePath);
      }
    });

    isEditorReady = true;

    // Apply saved theme, font, font size, focus/typewriter/source modes
    applyTheme(state.theme, false);
    applyFont(state.font, false);
    applyFontSize(state.fontSize, false);
    applyFocusMode(state.focusMode, false);
    applyTypewriterMode(state.typewriterMode, false);
    applyViewMode(state.viewMode, false);

    // Load pending document content
    if (pendingContent !== null && win.editor) {
      win.editor.setContent(pendingContent, { placeholderTitle: !!currentDoc.isNewDocument });
      pendingContent = null;
    }
  }

  editorFrame.addEventListener('load', attachEditorBridge);

  // --- Toolbar & Menu Event Listeners ---

  btnMenu.addEventListener('click', toggleDrawer);
  actionOutline.addEventListener('click', toggleDrawer);
  drawerBackdrop.addEventListener('click', closeDrawer);

  actionNew.addEventListener('click', createNewDocument);
  btnDrawerNewFile.addEventListener('click', () => {
    createNewDocument();
    closeDrawer();
  });
  actionOpen.addEventListener('click', openDocumentPicker);
  actionSave.addEventListener('click', () => saveCurrentDocument());
  actionSearch.addEventListener('click', () => toggleSearchBar());

  if (actionViewMode) {
    actionViewMode.addEventListener('mousedown', (e) => e.preventDefault());
    actionViewMode.addEventListener('click', () => {
      cycleViewMode();
    });
  }

  if (tvEditorMode) {
    tvEditorMode.addEventListener('click', () => {
      cycleViewMode();
    });
  }

  document.querySelectorAll('#overflowMenu [data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyViewMode(btn.dataset.viewMode, true, true);
      closeOverflowMenu();
    });
  });

  actionOverflow.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleOverflowMenu();
  });

  document.addEventListener('click', (e) => {
    if (!overflowMenu.contains(e.target) && !actionOverflow.contains(e.target)) {
      closeOverflowMenu();
    }
  });

  // Submenu click support in addition to hover
  document.querySelectorAll('.menu-submenu-trigger > .menu-item').forEach((triggerBtn) => {
    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parent = triggerBtn.parentElement;
      const wasOpen = parent.classList.contains('open');
      document.querySelectorAll('.menu-submenu-trigger').forEach((el) => el.classList.remove('open'));
      if (!wasOpen) parent.classList.add('open');
    });
  });

  menuFocusMode.addEventListener('click', () => {
    applyFocusMode(!state.focusMode);
    closeOverflowMenu();
  });

  menuTypewriterMode.addEventListener('click', () => {
    applyTypewriterMode(!state.typewriterMode);
    closeOverflowMenu();
  });

  menuFormattingToolbar.addEventListener('click', () => {
    applyFormattingToolbar(!state.showFormattingToolbar);
    closeOverflowMenu();
  });

  document.querySelectorAll('#submenuTheme > .radio-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.theme);
      closeOverflowMenu();
    });
  });

  if (menuCustomizeThemes) {
    menuCustomizeThemes.addEventListener('click', () => {
      openThemeEditor(state.theme);
    });
  }

  if (menuExportWithTheme) {
    menuExportWithTheme.addEventListener('click', () => {
      applyExportWithTheme(!state.exportWithTheme);
      closeOverflowMenu();
      showToast(
        state.exportWithTheme
          ? 'Exports will use the active theme'
          : 'Exports will use the default print style'
      );
    });
  }

  // --- Theme Editor Drawer Listeners ---

  if (btnCloseThemeEditor) {
    btnCloseThemeEditor.addEventListener('click', closeThemeEditor);
  }

  if (btnThemePeek && themeEditorDrawer) {
    const startPeek = () => themeEditorDrawer.classList.add('peeking');
    const endPeek = () => themeEditorDrawer.classList.remove('peeking');
    btnThemePeek.addEventListener('pointerdown', startPeek);
    window.addEventListener('pointerup', endPeek);
    window.addEventListener('pointercancel', endPeek);
  }

  if (themeEditorSelect) {
    themeEditorSelect.addEventListener('change', () => {
      loadThemeIntoEditor(themeEditorSelect.value);
    });
  }

  document.querySelectorAll('#themeEditorDrawer .theme-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      setThemeEditorTab(tabBtn.dataset.themeTab);
    });
  });

  if (btnThemeNew) {
    btnThemeNew.addEventListener('click', () => startNewCustomTheme(false));
  }

  if (btnThemeDuplicate) {
    btnThemeDuplicate.addEventListener('click', () => startNewCustomTheme(true));
  }

  if (btnThemeImport) {
    btnThemeImport.addEventListener('click', async () => {
      if (!api.importThemeDialog) return;
      const res = await api.importThemeDialog();
      if (!res || res.canceled) return;
      if (res.error || !res.theme) {
        showToast((res && res.error) || 'Failed to import CSS theme');
        return;
      }
      state.customThemes = Array.isArray(res.themes) ? res.themes : state.customThemes;
      renderCustomThemeMenu();
      loadThemeIntoEditor(res.theme.id);
      showToast(`Imported theme "${res.theme.name}"`);
    });
  }

  if (btnThemeExport) {
    btnThemeExport.addEventListener('click', async () => {
      if (!api.exportThemeDialog) return;
      const css = buildThemeDraftCss();
      const res = await api.exportThemeDialog({
        name: themeEditor.draft.name || 'custom-theme',
        css
      });
      if (!res || res.canceled) return;
      if (res.error) {
        showToast(res.error);
      } else {
        showToast('Exported theme CSS');
      }
    });
  }

  if (btnThemeOpenFolder) {
    btnThemeOpenFolder.addEventListener('click', async () => {
      if (!api.openThemesFolder) return;
      const res = await api.openThemesFolder();
      if (res && res.opened) {
        showToast('Opened themes folder — drop .css files here', 3200);
      } else if (res && res.error) {
        showToast(res.error, 3200);
      }
    });
  }

  if (btnThemeDelete) {
    btnThemeDelete.addEventListener('click', async () => {
      if (themeEditor.isBuiltIn || themeEditor.isNew || !api.deleteCustomTheme) return;
      const targetId = themeEditor.selectedId;
      const targetName = themeEditor.draft.name || 'theme';
      const res = await api.deleteCustomTheme(targetId);
      if (!res || res.error) {
        showToast((res && res.error) || 'Failed to delete theme');
        return;
      }
      state.customThemes = Array.isArray(res.themes) ? res.themes : [];
      renderCustomThemeMenu();
      const nextId = state.customThemes.length > 0 ? state.customThemes[0].id : 'default';
      loadThemeIntoEditor(nextId);
      showToast(`Deleted theme "${targetName}"`);
    });
  }

  if (themeNameInput) {
    themeNameInput.addEventListener('input', () => {
      themeEditor.draft.name = themeNameInput.value;
      markThemeDraftDirty(false);
    });
  }

  [btnThemeBaseLight, btnThemeBaseDark].filter(Boolean).forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextBase = btn.dataset.base === 'dark' ? 'dark' : 'light';
      if (themeEditor.draft.base === nextBase) return;
      themeEditor.draft.base = nextBase;
      markThemeDraftDirty(false);
      syncThemeEditorControls();
      scheduleThemeDraftPreview(true);
    });
  });

  function bindFontControls(selectEl, customEl, tokenKey, clearWhenEmpty = true) {
    if (!selectEl || !customEl) return;
    selectEl.addEventListener('change', () => {
      if (selectEl.value === '__custom__') {
        customEl.classList.remove('hidden');
        customEl.focus();
        return;
      }
      customEl.classList.add('hidden');
      updateDraftToken(tokenKey, selectEl.value || (clearWhenEmpty ? '' : 'inherit'));
    });
    customEl.addEventListener('input', () => {
      updateDraftToken(tokenKey, customEl.value.trim());
    });
  }

  bindFontControls(themeBodyFontSelect, themeBodyFontCustom, '--font-family');
  bindFontControls(themeHeadingFontSelect, themeHeadingFontCustom, '--heading-font-family');
  bindFontControls(themeCodeFontSelect, themeCodeFontCustom, '--code-font-family');

  if (themeMaxWidthRange) {
    themeMaxWidthRange.addEventListener('input', () => {
      const val = `${themeMaxWidthRange.value}px`;
      if (themeMaxWidthValue) themeMaxWidthValue.textContent = val;
      updateDraftToken('--editor-max-width', val);
    });
  }

  if (chkThemeFullWidth) {
    chkThemeFullWidth.addEventListener('change', () => {
      const full = chkThemeFullWidth.checked;
      if (themeMaxWidthRange) themeMaxWidthRange.disabled = full;
      const val = full ? 'none' : `${themeMaxWidthRange ? themeMaxWidthRange.value : 820}px`;
      if (themeMaxWidthValue) themeMaxWidthValue.textContent = full ? 'Full' : val;
      updateDraftToken('--editor-max-width', val);
    });
  }

  if (themeLineHeightRange) {
    themeLineHeightRange.addEventListener('input', () => {
      const val = Number(themeLineHeightRange.value).toFixed(2);
      if (themeLineHeightValue) themeLineHeightValue.textContent = val;
      updateDraftToken('--line-height', val);
    });
  }

  if (chkThemeUseAppFontSize) {
    chkThemeUseAppFontSize.addEventListener('change', () => {
      const useApp = chkThemeUseAppFontSize.checked;
      if (themeFontSizeRange) themeFontSizeRange.disabled = useApp;
      if (useApp) {
        if (themeFontSizeValue) themeFontSizeValue.textContent = 'App default';
        updateDraftToken('--font-size', '');
      } else {
        const val = `${themeFontSizeRange ? themeFontSizeRange.value : state.fontSize}px`;
        if (themeFontSizeValue) themeFontSizeValue.textContent = val;
        updateDraftToken('--font-size', val);
      }
    });
  }

  if (themeFontSizeRange) {
    themeFontSizeRange.addEventListener('input', () => {
      const val = `${themeFontSizeRange.value}px`;
      if (themeFontSizeValue) themeFontSizeValue.textContent = val;
      updateDraftToken('--font-size', val);
    });
  }

  if (themeCustomCssInput) {
    themeCustomCssInput.addEventListener('input', () => {
      themeEditor.draft.customCss = themeCustomCssInput.value;
      markThemeDraftDirty(false);
      scheduleThemeDraftPreview(false);
    });
    themeCustomCssInput.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = themeCustomCssInput.selectionStart;
        const end = themeCustomCssInput.selectionEnd;
        const val = themeCustomCssInput.value;
        themeCustomCssInput.value = val.slice(0, start) + '  ' + val.slice(end);
        themeCustomCssInput.selectionStart = themeCustomCssInput.selectionEnd = start + 2;
        themeEditor.draft.customCss = themeCustomCssInput.value;
        markThemeDraftDirty(false);
        scheduleThemeDraftPreview(false);
      }
    });
  }

  if (chkThemeExportWithTheme) {
    chkThemeExportWithTheme.addEventListener('change', () => {
      applyExportWithTheme(chkThemeExportWithTheme.checked);
    });
  }

  if (btnThemeRevert) {
    btnThemeRevert.addEventListener('click', () => {
      const restoreId = themeEditor.isNew ? state.theme : themeEditor.selectedId;
      loadThemeIntoEditor(restoreId);
      showToast('Reverted theme changes', 1600);
    });
  }

  if (btnThemeSave) {
    btnThemeSave.addEventListener('click', () => {
      saveThemeEditorDraft();
    });
  }

  // Pick up .css files dropped into the themes folder while user was in Finder/Explorer
  window.addEventListener('focus', () => {
    refreshCustomThemesFromDisk(true);
  });

  document.querySelectorAll('#submenuFont .radio-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFont(btn.dataset.font);
      closeOverflowMenu();
    });
  });

  if (btnFontDecrease) {
    btnFontDecrease.addEventListener('click', (e) => {
      e.stopPropagation();
      changeFontSize(-FONT_SIZE_STEP);
    });
  }

  if (btnFontReset) {
    btnFontReset.addEventListener('click', (e) => {
      e.stopPropagation();
      resetFontSize();
    });
  }

  if (btnFontIncrease) {
    btnFontIncrease.addEventListener('click', (e) => {
      e.stopPropagation();
      changeFontSize(FONT_SIZE_STEP);
    });
  }

  menuSaveAs.addEventListener('click', () => {
    closeOverflowMenu();
    saveCurrentDocument({ forceSaveAs: true });
  });

  menuExportHtml.addEventListener('click', () => {
    closeOverflowMenu();
    exportHtml();
  });

  menuExportPdf.addEventListener('click', () => {
    closeOverflowMenu();
    exportPdf();
  });

  menuAbout.addEventListener('click', () => {
    closeOverflowMenu();
    showToast('Typecraft 1.0.12 - Cross-Platform Markdown Editor', 3500);
  });

  // --- Formatting Toolbar Listeners (prevent stealing editor focus/selection!) ---

  const formattingActions = [
    ['btnP', (ed) => ed.setParagraph()],
    ['btnH1', (ed) => ed.setHeading(1)],
    ['btnH2', (ed) => ed.setHeading(2)],
    ['btnH3', (ed) => ed.setHeading(3)],
    ['btnBold', (ed) => ed.toggleBold()],
    ['btnItalic', (ed) => ed.toggleItalic()],
    ['btnStrike', (ed) => ed.toggleStrike()],
    ['btnInlineCode', (ed) => ed.toggleInlineCode()],
    ['btnLink', (ed) => ed.prepareInsertLink()],
    ['btnImage', (ed) => ed.prepareInsertImage()],
    ['btnCode', (ed) => ed.insertCodeBlock('kotlin')],
    ['btnTable', (ed) => ed.insertTable(3, 3)],
    ['btnTaskList', (ed) => ed.insertTaskList()],
    ['btnBulletList', (ed) => ed.insertBulletList()],
    ['btnNumberedList', (ed) => ed.insertNumberedList()],
    ['btnQuote', (ed) => ed.insertQuote()],
    ['btnHorizontalRule', (ed) => ed.insertHorizontalRule()],
    ['btnMath', (ed) => ed.insertMathBlock()],
    ['btnUndo', (ed) => ed.undo()],
    ['btnRedo', (ed) => ed.redo()]
  ];

  formattingActions.forEach(([id, fn]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    // Prevent losing focus/selection inside the iframe when clicking toolbar buttons
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      const ed = getEditorApi();
      if (!ed) return;
      if (id !== 'btnLink' && id !== 'btnImage' && document.activeElement !== editorFrame) {
        focusEditor();
      }
      fn(ed);
    });
  });

  // --- Search Bar Listeners ---

  etSearch.addEventListener('input', () => {
    performFind(true);
  });

  etSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      performFind(!e.shiftKey);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      toggleSearchBar(false);
    }
  });

  btnSearchPrev.addEventListener('click', () => performFind(false));
  btnSearchNext.addEventListener('click', () => performFind(true));
  btnSearchClose.addEventListener('click', () => toggleSearchBar(false));

  // --- Insert Link Dialog Listeners ---

  btnLinkCancel.addEventListener('click', closeInsertLinkDialog);
  btnLinkInsert.addEventListener('click', confirmInsertLink);
  linkDialogOverlay.addEventListener('click', (e) => {
    if (e.target === linkDialogOverlay) closeInsertLinkDialog();
  });

  [etLinkText, etLinkUrl, etLinkTitle].filter(Boolean).forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmInsertLink();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeInsertLinkDialog();
      }
    });
  });

  // --- Insert Image Dialog Listeners ---

  if (btnImageCancel) btnImageCancel.addEventListener('click', closeInsertImageDialog);
  if (btnImageInsert) btnImageInsert.addEventListener('click', confirmInsertImage);
  if (imageDialogOverlay) {
    imageDialogOverlay.addEventListener('click', (e) => {
      if (e.target === imageDialogOverlay) closeInsertImageDialog();
    });
  }

  [etImageSrc, etImageAlt, etImageTitle].filter(Boolean).forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmInsertImage();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeInsertImageDialog();
      }
    });
  });

  // --- Shell-level Keyboard Shortcuts ---

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) {
      e.preventDefault();
      return;
    }

    if (unsavedDialogOverlay && !unsavedDialogOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        unsavedDialogOverlay.classList.add('hidden');
        focusEditor();
      }
      return;
    }

    if (!linkDialogOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') closeInsertLinkDialog();
      return;
    }

    if (imageDialogOverlay && !imageDialogOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') closeInsertImageDialog();
      return;
    }

    if (e.key === 'Escape') {
      if (!overflowMenu.classList.contains('hidden')) {
        closeOverflowMenu();
      } else if (themeEditor.isOpen) {
        closeThemeEditor();
      } else if (!sidebarDrawer.classList.contains('closed')) {
        closeDrawer();
      } else if (!searchBar.classList.contains('hidden')) {
        toggleSearchBar(false);
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      const inThemeDrawer = themeEditor.isOpen && themeEditorDrawer && themeEditorDrawer.contains(document.activeElement);
      if (inThemeDrawer && key === 's' && !e.shiftKey) {
        e.preventDefault();
        if (themeEditor.isDirty || themeEditor.isNew) {
          saveThemeEditorDraft();
        }
        return;
      }
      if (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        changeFontSize(FONT_SIZE_STEP);
      } else if (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        changeFontSize(-FONT_SIZE_STEP);
      } else if (!e.shiftKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0')) {
        e.preventDefault();
        resetFontSize();
      } else if (key === '/' && !e.shiftKey) {
        e.preventDefault();
        applyViewMode(state.viewMode === 'source' ? 'wysiwyg' : 'source', true, true);
      } else if (key === '\\' && !e.shiftKey) {
        e.preventDefault();
        applyViewMode(state.viewMode === 'split' ? 'wysiwyg' : 'split', true, true);
      } else if (key === 's' && e.shiftKey) {
        e.preventDefault();
        saveCurrentDocument({ forceSaveAs: true });
      } else if (key === 'c' && e.shiftKey) {
        e.preventDefault();
        copySelectedCleanHtml();
      } else if (key === 's') {
        e.preventDefault();
        saveCurrentDocument();
      } else if (key === 'o') {
        e.preventDefault();
        openDocumentPicker();
      } else if (key === 'n') {
        e.preventDefault();
        createNewDocument();
      } else if (key === 'f') {
        e.preventDefault();
        toggleSearchBar(true);
      }
    }
  });

  // Drag-and-drop on shell window
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      const filePath = api.getPathForFile(file);
      if (filePath) openFileByPath(filePath);
    }
  });

  // External open / close hooks from main process & Android intents
  window.__typecraftOpenExternalFile = (filePath) => {
    if (filePath) openFileByPath(filePath);
  };

  api.onOpenExternalFile((filePath) => {
    openFileByPath(filePath);
  });

  api.onSaveAndClose(async () => {
    const saved = await saveCurrentDocument();
    if (saved) {
      api.confirmClose();
    }
  });

  // Cross-platform Unsaved Changes dialog listeners (macOS / Linux)
  if (unsavedDialogOverlay) {
    const closeUnsavedDialog = () => {
      unsavedDialogOverlay.classList.add('hidden');
      focusEditor();
    };

    btnUnsavedCancel.addEventListener('click', closeUnsavedDialog);
    btnUnsavedDontSave.addEventListener('click', () => {
      unsavedDialogOverlay.classList.add('hidden');
      api.confirmClose();
    });
    btnUnsavedSave.addEventListener('click', async () => {
      unsavedDialogOverlay.classList.add('hidden');
      const saved = await saveCurrentDocument();
      if (saved) {
        api.confirmClose();
      }
    });
    unsavedDialogOverlay.addEventListener('click', (e) => {
      if (e.target === unsavedDialogOverlay) closeUnsavedDialog();
    });

    if (api.onRequestCloseConfirm) {
      api.onRequestCloseConfirm(() => {
        unsavedDialogOverlay.classList.remove('hidden');
        btnUnsavedSave.focus();
      });
    }
  }

  // --- Bootstrap ---

  async function init() {
    let initial = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        initial = await api.getInitialState();
        if (initial) break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 80 * (attempt + 1)));
      }
    }
    if (!initial) {
      throw lastErr || new Error('Failed to load initial state');
    }

    const prefs = initial.prefs || {};
    state.customThemes = Array.isArray(initial.customThemes) ? initial.customThemes : [];
    state.isDesktop = initial.isDesktop !== false;
    state.theme = prefs.theme || 'default';
    state.font = prefs.font || 'sans';
    state.fontSize = typeof prefs.fontSize === 'number' ? prefs.fontSize : DEFAULT_FONT_SIZE;
    state.focusMode = !!prefs.focusMode;
    state.typewriterMode = !!prefs.typewriterMode;
    state.showFormattingToolbar = prefs.showFormattingToolbar !== false;
    state.exportWithTheme = !!prefs.exportWithTheme;
    state.viewMode =
      prefs.viewMode === 'source' || prefs.viewMode === 'split' || prefs.viewMode === 'wysiwyg'
        ? prefs.viewMode
        : (prefs.sourceMode ? 'source' : 'wysiwyg');
    state.sourceMode = state.viewMode === 'source';

    // Platform-appropriate shortcut hints
    const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
    const modPrefix = isApple ? '⌘' : 'Ctrl+';
    const sourceShortcutLabel = `${modPrefix}/`;
    const splitShortcutLabel = `${modPrefix}\\`;
    if (menuSourceModeShortcut) menuSourceModeShortcut.textContent = sourceShortcutLabel;
    if (menuSplitModeShortcut) menuSplitModeShortcut.textContent = splitShortcutLabel;
    if (tvEditorMode) tvEditorMode.title = `Cycle View Mode: WYSIWYG / Side-by-Side (${splitShortcutLabel}) / Source Code (${sourceShortcutLabel})`;
    if (btnFontDecrease) btnFontDecrease.title = `Decrease Text Size (${modPrefix}-)`;
    if (btnFontReset) btnFontReset.title = `Reset Text Size (${modPrefix}0)`;
    if (btnFontIncrease) btnFontIncrease.title = `Increase Text Size (${modPrefix}+)`;
    if (btnP) btnP.title = `Paragraph / Clear Formatting (${isApple ? '⌘⇧0' : 'Ctrl+Shift+0'})`;
    if (btnStrike) btnStrike.title = `Strikethrough (${isApple ? '⌘⇧X' : 'Ctrl+Shift+X'})`;
    if (btnInlineCode) btnInlineCode.title = `Inline Code (${modPrefix}E)`;

    renderRecentFiles(prefs.recentDocuments || []);
    renderCustomThemeMenu();
    applyTheme(state.theme, false);
    applyExportWithTheme(state.exportWithTheme, false);
    applyFont(state.font, false);
    applyFontSize(state.fontSize, false);
    applyFocusMode(state.focusMode, false);
    applyTypewriterMode(state.typewriterMode, false);
    applyFormattingToolbar(state.showFormattingToolbar, false);
    applyViewMode(state.viewMode, false);

    if (initial.initialFile) {
      loadDocument(initial.initialFile);
    } else {
      loadDocument(initial.sampleDocument);
    }

    // If iframe already finished loading editor.html before init() resolved
    if (editorFrame.contentWindow && editorFrame.contentWindow.editor && !isEditorReady) {
      attachEditorBridge();
    }

    // Check if Android launched Typecraft from a .md file intent
    if (window.TypecraftAndroidNative && window.TypecraftAndroidNative.consumePendingIntentUri) {
      try {
        const pendingUri = window.TypecraftAndroidNative.consumePendingIntentUri();
        if (pendingUri) {
          await openFileByPath(pendingUri);
        }
      } catch {
        // ignore Android bridge errors
      }
    }
  }

  // Keep app layout above on-screen software keyboard and adapt cleanly on fold/unfold/rotation
  if (window.visualViewport) {
    const appRoot = document.getElementById('app-root');
    const syncViewportHeight = () => {
      if (!appRoot) return;
      const vvHeight = window.visualViewport.height;
      const layoutHeight = window.innerHeight;
      if (vvHeight > 0 && layoutHeight > 0 && layoutHeight - vvHeight > 80) {
        appRoot.style.height = `${vvHeight}px`;
      } else {
        appRoot.style.height = '';
      }
    };
    window.visualViewport.addEventListener('resize', syncViewportHeight);
    window.addEventListener('resize', syncViewportHeight);
    window.addEventListener('orientationchange', syncViewportHeight);
  }

  const startApp = () => {
    init().catch((err) => {
      console.error('Typecraft init failed:', err);
    });
  };

  if (document.readyState === 'complete') {
    startApp();
  } else {
    window.addEventListener('load', startApp, { once: true });
  }
})();
