(function () {
  'use strict';

  const api = window.typecraftAPI;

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
  const menuAbout = document.getElementById('menuAbout');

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
    recentDocuments: []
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

  function updateTitleAndStatus() {
    const dirtySuffix = currentDoc.isDirty ? ' *' : '';
    const displayTitle = `${currentDoc.title}${dirtySuffix}`;
    toolbarTitle.textContent = displayTitle;
    tvSaveStatus.textContent = currentDoc.isDirty ? 'Unsaved' : 'Saved';
    api.setDirty(currentDoc.isDirty);
    api.setWindowTitle(`${displayTitle} — Typecraft`);
  }

  function loadDocument(doc) {
    clearTimeout(autoSaveTimer);
    currentDoc = {
      filePath: doc.filePath || null,
      title: doc.title || 'Untitled.md',
      content: doc.content || '',
      isDirty: false
    };
    updateTitleAndStatus();
    if (isEditorReady) {
      const ed = getEditorApi();
      if (ed) ed.setContent(currentDoc.content);
    } else {
      pendingContent = currentDoc.content;
    }
  }

  // --- Theme / Font / Modes ---

  function applyTheme(themeName, persist = true) {
    state.theme = themeName || 'default';
    document.body.setAttribute('data-ui-theme', state.theme);
    document.documentElement.style.colorScheme = state.theme === 'dark' ? 'dark' : 'light';
    const ed = getEditorApi();
    if (ed) {
      ed.setTheme(state.theme);
      if (editorFrame.contentDocument && editorFrame.contentDocument.documentElement) {
        editorFrame.contentDocument.documentElement.style.colorScheme = state.theme === 'dark' ? 'dark' : 'light';
      }
    }

    document.querySelectorAll('#submenuTheme .radio-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.theme === state.theme);
    });

    if (persist) api.savePrefs({ theme: state.theme });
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
      title: 'Untitled.md',
      content: '# Untitled\n\n'
    });
    focusEditor();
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

  function getTopH1FileName() {
    const edDoc = editorFrame.contentDocument;
    const editorEl = edDoc && edDoc.getElementById('editor');
    if (!editorEl) return null;

    for (const child of editorEl.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.nodeValue.replace(/\u00A0/g, ' ').trim()) {
          return null;
        }
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const text = (child.textContent || '').replace(/\u00A0/g, ' ').trim();
      if (!text) continue;

      const tag = child.tagName.toLowerCase();
      if (tag === 'h1') {
        const safe = sanitizeWindowsFileName(text);
        return safe ? `${safe}.md` : null;
      }
      // First non-empty block at the top is not an H1
      return null;
    }
    return null;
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

  async function exportHtml() {
    const bodyHtml = await getCleanExportHtml({ embedResolvedImages: false });
    const res = await api.exportHtml({ title: currentDoc.title, bodyHtml });
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
    } else {
      showToast('Exported HTML successfully');
    }
  }

  async function exportPdf() {
    const bodyHtml = await getCleanExportHtml({ embedResolvedImages: true });
    const res = await api.exportPdf({ title: currentDoc.title, bodyHtml });
    if (!res || res.canceled) return;
    if (res.error) {
      showToast(res.error);
    } else if (res.useInlinePrint) {
      if (window.TypecraftAndroidNative && window.TypecraftAndroidNative.printHtml && res.printHtml) {
        window.TypecraftAndroidNative.printHtml(currentDoc.title, res.printHtml);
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
        if (!currentDoc.isDirty) {
          currentDoc.isDirty = true;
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
      win.editor.setContent(pendingContent);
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

  document.querySelectorAll('#submenuTheme .radio-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.theme);
      closeOverflowMenu();
    });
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
    showToast('Typecraft 1.0.10 - Cross-Platform Markdown Editor', 3500);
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
      } else if (!sidebarDrawer.classList.contains('closed')) {
        closeDrawer();
      } else if (!searchBar.classList.contains('hidden')) {
        toggleSearchBar(false);
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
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
    state.theme = prefs.theme || 'default';
    state.font = prefs.font || 'sans';
    state.fontSize = typeof prefs.fontSize === 'number' ? prefs.fontSize : DEFAULT_FONT_SIZE;
    state.focusMode = !!prefs.focusMode;
    state.typewriterMode = !!prefs.typewriterMode;
    state.showFormattingToolbar = prefs.showFormattingToolbar !== false;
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
    applyTheme(state.theme, false);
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
