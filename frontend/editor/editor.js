// Typecraft Core Editor Engine
(function () {
  'use strict';

  const editorWrapper = document.getElementById('editor-wrapper');
  const sourcePane = document.getElementById('source-pane');
  const wysiwygPane = document.getElementById('wysiwyg-pane');
  const splitDivider = document.getElementById('split-divider');
  const editor = document.getElementById('editor');
  const sourceContainer = document.getElementById('source-container');
  const sourceHighlight = document.getElementById('source-highlight');
  const sourceEditor = document.getElementById('source-editor');
  let isDirty = false;
  let focusModeEnabled = false;
  let typewriterModeEnabled = false;
  let viewMode = 'wysiwyg'; // 'wysiwyg' | 'source' | 'split'
  let sourceModeEnabled = false; // kept in sync with viewMode === 'source'
  let lastActivePane = 'wysiwyg'; // 'source' | 'wysiwyg'
  let isSyncingSplit = false;
  let splitSourceToWysiwygTimer = null;
  let splitWysiwygToSourceTimer = null;
  let splitScrollLock = null;
  let splitScrollLockTimer = null;
  let pristineRawMarkdown = null;
  let hasPlaceholderTitle = false;
  let headingIdCounter = 0;
  let searchMatches = [];
  let currentSearchIndex = -1;
  let sourceFindQuery = '';
  let sourceFindMatches = [];
  let sourceFindIndex = -1;
  let savedRange = null;
  let savedSourceSelection = null;

  function isSourceVisible() {
    return viewMode === 'source' || viewMode === 'split';
  }

  function isWysiwygVisible() {
    return viewMode === 'wysiwyg' || viewMode === 'split';
  }

  function isSourceActive() {
    return viewMode === 'source' || (viewMode === 'split' && lastActivePane === 'source');
  }

  function setClass(el, cls, enabled) {
    if (!el || !el.classList) return;
    if (enabled) el.classList.add(cls);
    else el.classList.remove(cls);
  }

  function setActivePane(pane) {
    lastActivePane = pane === 'source' ? 'source' : 'wysiwyg';
    setClass(sourcePane, 'pane-active', viewMode === 'split' && lastActivePane === 'source');
    setClass(wysiwygPane, 'pane-active', viewMode === 'split' && lastActivePane === 'wysiwyg');
  }

  function syncSourceToWysiwygNow() {
    if (splitSourceToWysiwygTimer) {
      clearTimeout(splitSourceToWysiwygTimer);
      splitSourceToWysiwygTimer = null;
    }
    if (viewMode !== 'split' || isSyncingSplit || !sourceEditor || !editor) return;
    isSyncingSplit = true;
    try {
      editor.innerHTML = markdownToHtml(sourceEditor.value || '');
      hydrateLocalImages();
    } finally {
      isSyncingSplit = false;
    }
  }

  function scheduleSourceToWysiwygSync() {
    if (viewMode !== 'split' || isSyncingSplit) return;
    if (splitSourceToWysiwygTimer) clearTimeout(splitSourceToWysiwygTimer);
    splitSourceToWysiwygTimer = setTimeout(() => {
      splitSourceToWysiwygTimer = null;
      syncSourceToWysiwygNow();
    }, 25);
  }

  function syncWysiwygToSourceNow() {
    if (splitWysiwygToSourceTimer) {
      clearTimeout(splitWysiwygToSourceTimer);
      splitWysiwygToSourceTimer = null;
    }
    if (viewMode !== 'split' || isSyncingSplit || !sourceEditor || !editor) return;
    isSyncingSplit = true;
    try {
      const md = htmlToMarkdown();
      if (sourceEditor.value !== md) {
        sourceEditor.value = md;
      }
      if (sourceFindQuery) recomputeSourceFindMatches();
      renderSourceHighlight();
    } finally {
      isSyncingSplit = false;
    }
  }

  function scheduleWysiwygToSourceSync() {
    if (viewMode !== 'split' || isSyncingSplit) return;
    if (splitWysiwygToSourceTimer) clearTimeout(splitWysiwygToSourceTimer);
    splitWysiwygToSourceTimer = setTimeout(() => {
      splitWysiwygToSourceTimer = null;
      syncWysiwygToSourceNow();
    }, 25);
  }

  function flushSplitSync() {
    if (splitSourceToWysiwygTimer) {
      syncSourceToWysiwygNow();
    }
    if (splitWysiwygToSourceTimer) {
      syncWysiwygToSourceNow();
    }
  }

  // --- Utility Functions ---

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRange = sel.getRangeAt(0).cloneRange();
    } else {
      savedRange = null;
    }
  }

  function restoreSelection() {
    if (savedRange) {
      editor.focus();
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const ESCAPABLE_PUNCT_RE = /^[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]$/;
  const ALLOWED_CSS_PROPS = new Set([
    'color',
    'background-color',
    'font-size',
    'font-family',
    'text-decoration',
    'font-weight',
    'font-style',
    'text-align'
  ]);
  const SAFE_INLINE_HTML_TAGS = new Set(['span', 'font', 'u', 'a', 'img', 'sup', 'sub']);

  function isHorizontalRule(line) {
    return /^\s{0,3}(?:(\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(line);
  }

  function isAtxHeading(line) {
    const m = line.match(/^\s{0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+\s*)?$/);
    return !!(m && (m[2] !== undefined || /^\s{0,3}#{1,6}\s*$/.test(line)));
  }

  function parseStandaloneAnchorLine(line) {
    const m = line.match(/^\s*\{#([A-Za-z0-9_-]+)\}\s*$/);
    return m ? m[1] : null;
  }

  function slugifyHeading(text) {
    return String(text || '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_~^]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  function parseHtmlAttrs(attrStr) {
    const attrs = {};
    const re = /([a-zA-Z][a-zA-Z0-9_-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m;
    while ((m = re.exec(attrStr || '')) !== null) {
      const name = m[1].toLowerCase();
      const val =
        m[2] !== undefined
          ? m[2]
          : m[3] !== undefined
            ? m[3]
            : m[4] !== undefined
              ? m[4]
              : '';
      attrs[name] = val;
    }
    return attrs;
  }

  function sanitizeInlineStyle(styleStr) {
    if (!styleStr) return '';
    const kept = [];
    styleStr.split(';').forEach((decl) => {
      const colon = decl.indexOf(':');
      if (colon === -1) return;
      const prop = decl.slice(0, colon).trim().toLowerCase();
      const val = decl.slice(colon + 1).trim();
      if (!ALLOWED_CSS_PROPS.has(prop) || !val) return;
      if (/(?:url\s*\(|expression\s*\(|javascript:|@import|[<>"{}\\]|[\x00-\x1f])/i.test(val)) return;
      kept.push(`${prop}:${val}`);
    });
    return kept.join(';');
  }

  function isSafeHref(url) {
    const s = (url || '').trim();
    if (!s) return false;
    if (/^(?:javascript|vbscript|data):/i.test(s)) return false;
    return true;
  }

  function isSafeImgSrc(src) {
    const s = (src || '').trim();
    if (!s) return false;
    if (/^(?:javascript|vbscript):/i.test(s)) return false;
    if (/^data:/i.test(s) && !/^data:image\/(?:png|jpeg|jpg|gif|webp|bmp|avif);base64,/i.test(s)) return false;
    return true;
  }

  function sanitizeDimension(val) {
    const s = String(val || '').trim();
    return /^\d+(?:\.\d+)?(?:px|%)?$/i.test(s) ? s : '';
  }

  function findMatchingHtmlCloseTag(text, startIdx, tagName) {
    const lowerTag = tagName.toLowerCase();
    const tagRe = new RegExp(`<(\\/?)(${lowerTag})(?=[\\s>\\/])[^>]*>`, 'gi');
    tagRe.lastIndex = startIdx;
    let depth = 1;
    let m;
    while ((m = tagRe.exec(text)) !== null) {
      const isClose = m[1] === '/';
      const isSelfClose = m[0].endsWith('/>');
      if (isClose) {
        depth--;
        if (depth === 0) {
          return { closeStart: m.index, closeEnd: m.index + m[0].length };
        }
      } else if (!isSelfClose) {
        depth++;
      }
    }
    return null;
  }

  function splitTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    // Strip trailing unescaped pipe
    if (s.endsWith('|')) {
      let backslashes = 0;
      for (let k = s.length - 2; k >= 0 && s[k] === '\\'; k--) backslashes++;
      if (backslashes % 2 === 0) s = s.slice(0, -1);
    }
    const cells = [];
    let cur = '';
    let inTicks = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inTicks === 0 && ch === '\\' && i + 1 < s.length) {
        cur += ch + s[i + 1];
        i++;
        continue;
      }
      if (ch === '`') {
        let run = 1;
        while (i + run < s.length && s[i + run] === '`') run++;
        if (inTicks === 0) {
          inTicks = run;
        } else if (inTicks === run) {
          inTicks = 0;
        }
        cur += '`'.repeat(run);
        i += run - 1;
        continue;
      }
      if (inTicks === 0 && ch === '|') {
        cells.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }

  function parseTableSeparatorRow(line) {
    const cells = splitTableRow(line);
    if (cells.length === 0) return null;
    const aligns = [];
    for (const c of cells) {
      if (!/^:?-+:?$/.test(c)) return null;
      const left = c.startsWith(':');
      const right = c.endsWith(':');
      if (left && right) aligns.push('center');
      else if (right) aligns.push('right');
      else if (left) aligns.push('left');
      else aligns.push('');
    }
    return aligns;
  }

  function attachAnchorToBlockHtml(blockHtml, anchorId) {
    if (!anchorId || !blockHtml) return blockHtml;
    const safeId = escapeHtml(anchorId);
    // Inject id and data-anchor-id onto the first opening HTML tag
    return blockHtml.replace(/^<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/, (_, tag, attrs = '') => {
      const cleanedAttrs = attrs.replace(/\s+id="[^"]*"/g, '');
      return `<${tag} id="${safeId}" data-anchor-id="${safeId}"${cleanedAttrs}>`;
    });
  }

  function parseCodeFenceOpen(line) {
    const m = line.match(/^(\s{0,3})(`{3,}|~{3,})(.*)$/);
    if (!m) return null;
    const fence = m[2];
    const ch = fence[0];
    const info = m[3].trim();
    // CommonMark: backtick code fence info strings cannot contain backticks
    if (ch === '`' && info.includes('`')) return null;
    return {
      leadingWs: m[1],
      fence,
      char: ch,
      len: fence.length,
      rawInfo: m[3],
      lang: info
    };
  }

  function isCodeFenceClose(line, fenceChar, minLen) {
    const re = fenceChar === '~'
      ? new RegExp(`^\\s{0,3}~{${minLen},}\\s*$`)
      : new RegExp(`^\\s{0,3}\`{${minLen},}\\s*$`);
    return re.test(line);
  }

  function findClosingBackticks(str, startIdx, tickCount) {
    let i = startIdx;
    while (i < str.length) {
      if (str[i] === '`') {
        let run = 1;
        while (i + run < str.length && str[i + run] === '`') run++;
        if (run === tickCount) return i;
        i += run;
        continue;
      }
      i++;
    }
    return -1;
  }

  function findClosingBracket(str, startIdx) {
    let depth = 0;
    for (let i = startIdx; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\' && i + 1 < str.length) {
        i++;
        continue;
      }
      if (ch === '[') {
        depth++;
      } else if (ch === ']') {
        if (depth === 0) return i;
        depth--;
      }
    }
    return -1;
  }

  function findClosingParen(str, startIdx) {
    let depth = 0;
    let inQuote = null;
    for (let i = startIdx; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\' && i + 1 < str.length) {
        i++;
        continue;
      }
      if (inQuote) {
        if (ch === inQuote) inQuote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
        continue;
      }
      if (ch === '(') {
        depth++;
      } else if (ch === ')') {
        if (depth === 0) return i;
        depth--;
      }
    }
    return -1;
  }

  function unescapeMdTitle(str) {
    return str.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, '$1');
  }

  function parseLinkDestinationAndTitle(rawInner) {
    const s = (rawInner || '').trim();
    if (!s) return { url: '', title: '' };

    let url = '';
    let rest = '';

    if (s.startsWith('<')) {
      const closeAngle = s.indexOf('>', 1);
      if (closeAngle !== -1) {
        url = s.slice(1, closeAngle).trim();
        rest = s.slice(closeAngle + 1).trim();
      }
    }

    if (!url) {
      const titleMatch = s.match(/^(.*?)\s+(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')$/);
      if (titleMatch) {
        url = titleMatch[1].trim();
        const rawTitle = titleMatch[2] !== undefined ? titleMatch[2] : (titleMatch[3] || '');
        return { url, title: unescapeMdTitle(rawTitle) };
      }
      return { url: s, title: '' };
    }

    if (rest) {
      const m = rest.match(/^(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')$/);
      if (m) {
        const rawTitle = m[1] !== undefined ? m[1] : (m[2] || '');
        return { url, title: unescapeMdTitle(rawTitle) };
      }
    }
    return { url, title: '' };
  }

  function matchAutolinkAt(str, idx) {
    if (str[idx] !== '<') return null;
    const slice = str.slice(idx);
    // URL autolink: <https://...> or <http://...> or <mailto:...>
    const urlMatch = slice.match(/^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i);
    if (urlMatch) {
      return {
        raw: urlMatch[0],
        text: urlMatch[1],
        href: urlMatch[1]
      };
    }
    // Email autolink: <user@domain.tld>
    const emailMatch = slice.match(/^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)>/);
    if (emailMatch) {
      return {
        raw: emailMatch[0],
        text: emailMatch[1],
        href: `mailto:${emailMatch[1]}`
      };
    }
    return null;
  }

  function hydrateLocalImages() {
    if (!isWysiwygVisible() || !editor) return;
    if (!window.AndroidApp || typeof window.AndroidApp.resolveLocalImage !== 'function') return;
    const imgs = editor.querySelectorAll('img[data-src]');
    imgs.forEach((img) => {
      const rawSrc = img.getAttribute('data-src') || '';
      if (!rawSrc || /^(?:https?:\/\/|data:|blob:)/i.test(rawSrc)) return;
      Promise.resolve(window.AndroidApp.resolveLocalImage(rawSrc))
        .then((resolved) => {
          if (resolved && img.getAttribute('data-src') === rawSrc) {
            img.setAttribute('src', resolved);
          }
        })
        .catch(() => {});
    });
  }

  // --- Plain-Text Markdown Syntax Highlighter ---

  function highlightInlineMarkdown(raw, isTableRow = false) {
    let out = '';
    let i = 0;
    const len = raw.length;

    while (i < len) {
      const ch = raw[i];

      // Escaped character: \* or trailing hard-break backslash
      if (ch === '\\') {
        if (i + 1 < len) {
          out += `<span class="syn-punct">\\</span>${escapeHtml(raw[i + 1])}`;
          i += 2;
          continue;
        }
        out += '<span class="syn-punct">\\</span>';
        i++;
        continue;
      }

      // HTML line break <br>, Autolink <https://...> / <email>, or safe inline HTML tag
      if (ch === '<') {
        const brMatch = raw.slice(i).match(/^<br\s*\/?>/i);
        if (brMatch) {
          out += `<span class="syn-punct">${escapeHtml(brMatch[0])}</span>`;
          i += brMatch[0].length;
          continue;
        }
        const auto = matchAutolinkAt(raw, i);
        if (auto) {
          out += `<span class="syn-punct">&lt;</span><span class="syn-link-url">${escapeHtml(auto.text)}</span><span class="syn-punct">&gt;</span>`;
          i += auto.raw.length;
          continue;
        }
        const htmlTagMatch = raw.slice(i).match(/^<\/?(?:span|font|u|a|img|sup|sub)(?=[\s>\/])[^>]*>/i);
        if (htmlTagMatch) {
          out += `<span class="syn-punct">${escapeHtml(htmlTagMatch[0])}</span>`;
          i += htmlTagMatch[0].length;
          continue;
        }
      }

      // HTML non-breaking space entity: &nbsp;
      if (ch === '&' && /^&nbsp;/i.test(raw.slice(i))) {
        const ent = raw.slice(i, i + 6);
        out += `<span class="syn-punct">${escapeHtml(ent)}</span>`;
        i += 6;
        continue;
      }

      // Table pipe delimiter
      if (isTableRow && ch === '|') {
        out += '<span class="syn-punct">|</span>';
        i++;
        continue;
      }

      // Inline code: `code` or ``code with `tick` ``
      if (ch === '`') {
        let tickCount = 1;
        while (i + tickCount < len && raw[i + tickCount] === '`') tickCount++;
        const close = findClosingBackticks(raw, i + tickCount, tickCount);
        if (close !== -1) {
          const delim = '`'.repeat(tickCount);
          out += `<span class="syn-punct">${delim}</span><span class="syn-code">${escapeHtml(raw.slice(i + tickCount, close))}</span><span class="syn-punct">${delim}</span>`;
          i = close + tickCount;
          continue;
        }
        out += escapeHtml('`'.repeat(tickCount));
        i += tickCount;
        continue;
      }

      // Inline math: $formula$
      if (ch === '$' && raw[i + 1] !== '$') {
        const close = raw.indexOf('$', i + 1);
        if (close !== -1 && close > i + 1) {
          out += `<span class="syn-punct">$</span><span class="syn-math">${escapeHtml(raw.slice(i + 1, close))}</span><span class="syn-punct">$</span>`;
          i = close + 1;
          continue;
        }
      }

      // Image or Link: ![alt](url "title") or [text](url "title")
      if ((ch === '!' && raw[i + 1] === '[') || ch === '[') {
        const isImg = ch === '!';
        const labelStart = isImg ? i + 2 : i + 1;
        const labelEnd = findClosingBracket(raw, labelStart);
        if (labelEnd !== -1 && raw[labelEnd + 1] === '(') {
          const urlEnd = findClosingParen(raw, labelEnd + 2);
          if (urlEnd !== -1) {
            const label = raw.slice(labelStart, labelEnd);
            const destRaw = raw.slice(labelEnd + 2, urlEnd);
            const destTitleMatch = destRaw.match(/^(\s*.*?)(\s+)("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')(\s*)$/);
            const destHtml = destTitleMatch
              ? `<span class="syn-link-url">${escapeHtml(destTitleMatch[1])}</span>${escapeHtml(destTitleMatch[2])}<span class="syn-italic">${escapeHtml(destTitleMatch[3])}</span>${escapeHtml(destTitleMatch[4])}`
              : `<span class="syn-link-url">${escapeHtml(destRaw)}</span>`;
            out += `<span class="syn-punct">${isImg ? '![' : '['}</span><span class="syn-link-text">${escapeHtml(label)}</span><span class="syn-punct">](</span>${destHtml}<span class="syn-punct">)</span>`;
            i = urlEnd + 1;
            continue;
          }
        }
      }

      // Bold + Italic: ***text*** or ___text___
      if (
        (ch === '*' && raw[i + 1] === '*' && raw[i + 2] === '*') ||
        (ch === '_' && raw[i + 1] === '_' && raw[i + 2] === '_' && (i === 0 || !/[A-Za-z0-9]/.test(raw[i - 1])))
      ) {
        const marker = ch + ch + ch;
        const close = raw.indexOf(marker, i + 3);
        const validClose =
          close !== -1 &&
          close > i + 3 &&
          (ch === '*' || close + 3 === len || !/[A-Za-z0-9]/.test(raw[close + 3]));
        if (validClose) {
          out += `<span class="syn-punct">${marker}</span><span class="syn-bold syn-italic">${highlightInlineMarkdown(raw.slice(i + 3, close), false)}</span><span class="syn-punct">${marker}</span>`;
          i = close + 3;
          continue;
        }
      }

      // Bold: **text** or __text__
      if (
        (ch === '*' && raw[i + 1] === '*') ||
        (ch === '_' && raw[i + 1] === '_' && (i === 0 || !/[A-Za-z0-9]/.test(raw[i - 1])))
      ) {
        const marker = ch + ch;
        const close = raw.indexOf(marker, i + 2);
        const validClose =
          close !== -1 &&
          close > i + 2 &&
          (ch === '*' || close + 2 === len || !/[A-Za-z0-9]/.test(raw[close + 2]));
        if (validClose) {
          out += `<span class="syn-punct">${marker}</span><span class="syn-bold">${highlightInlineMarkdown(raw.slice(i + 2, close), false)}</span><span class="syn-punct">${marker}</span>`;
          i = close + 2;
          continue;
        }
      }

      // Strikethrough: ~~text~~
      if (ch === '~' && raw[i + 1] === '~') {
        const close = raw.indexOf('~~', i + 2);
        if (close !== -1 && close > i + 2) {
          out += `<span class="syn-punct">~~</span><span class="syn-strike">${escapeHtml(raw.slice(i + 2, close))}</span><span class="syn-punct">~~</span>`;
          i = close + 2;
          continue;
        }
      }

      // Subscript: ~text~
      if (ch === '~' && raw[i + 1] !== '~' && raw[i + 1] && !/\s/.test(raw[i + 1])) {
        const close = raw.indexOf('~', i + 1);
        if (close !== -1 && close > i + 1 && raw[close + 1] !== '~' && !/\s/.test(raw[close - 1])) {
          out += `<span class="syn-punct">~</span><span class="syn-math">${escapeHtml(raw.slice(i + 1, close))}</span><span class="syn-punct">~</span>`;
          i = close + 1;
          continue;
        }
      }

      // Superscript: ^text^
      if (ch === '^' && raw[i + 1] && !/\s/.test(raw[i + 1])) {
        const close = raw.indexOf('^', i + 1);
        if (close !== -1 && close > i + 1 && !/\s/.test(raw[close - 1])) {
          out += `<span class="syn-punct">^</span><span class="syn-math">${escapeHtml(raw.slice(i + 1, close))}</span><span class="syn-punct">^</span>`;
          i = close + 1;
          continue;
        }
      }

      // Highlight: ==text==
      if (ch === '=' && raw[i + 1] === '=') {
        const close = raw.indexOf('==', i + 2);
        if (close !== -1 && close > i + 2) {
          out += `<span class="syn-punct">==</span><span class="syn-mark">${escapeHtml(raw.slice(i + 2, close))}</span><span class="syn-punct">==</span>`;
          i = close + 2;
          continue;
        }
      }

      // Italic: *text* or _text_ (avoid intra-word underscores like foo_bar_baz)
      if (ch === '*' || (ch === '_' && (i === 0 || !/[A-Za-z0-9]/.test(raw[i - 1])))) {
        const close = raw.indexOf(ch, i + 1);
        const validClose =
          close !== -1 &&
          close > i + 1 &&
          (ch === '*' || close + 1 === len || !/[A-Za-z0-9]/.test(raw[close + 1]));
        if (validClose) {
          out += `<span class="syn-punct">${ch}</span><span class="syn-italic">${escapeHtml(raw.slice(i + 1, close))}</span><span class="syn-punct">${ch}</span>`;
          i = close + 1;
          continue;
        }
      }

      out += escapeHtml(ch);
      i++;
    }

    return out;
  }

  function applySearchHighlightsToLineHtml(lineHtml, lineStartOffset, matches, activeIdx) {
    if (!matches || matches.length === 0) return lineHtml;

    // Collect matches overlapping this line (computed in raw character offsets)
    const lineMatches = [];
    for (let m = 0; m < matches.length; m++) {
      const match = matches[m];
      if (match.end > lineStartOffset) {
        lineMatches.push({ start: match.start, end: match.end, isActive: m === activeIdx });
      }
    }
    if (lineMatches.length === 0) return lineHtml;

    let out = '';
    let htmlIdx = 0;
    let charOffset = lineStartOffset;
    const hLen = lineHtml.length;

    const getMatchAt = (pos) => {
      for (let k = 0; k < lineMatches.length; k++) {
        if (pos >= lineMatches[k].start && pos < lineMatches[k].end) {
          return lineMatches[k];
        }
      }
      return null;
    };

    let openMatch = null;
    const closeMark = () => {
      if (openMatch) {
        out += '</mark>';
        openMatch = null;
      }
    };

    while (htmlIdx < hLen) {
      if (lineHtml[htmlIdx] === '<') {
        const tagEnd = lineHtml.indexOf('>', htmlIdx);
        if (tagEnd !== -1) {
          closeMark();
          out += lineHtml.slice(htmlIdx, tagEnd + 1);
          htmlIdx = tagEnd + 1;
          continue;
        }
      }

      // Parse single source character (handling HTML entity as 1 character)
      let token = lineHtml[htmlIdx];
      let nextIdx = htmlIdx + 1;
      if (token === '&') {
        const semi = lineHtml.indexOf(';', htmlIdx);
        if (semi !== -1 && semi - htmlIdx <= 8) {
          token = lineHtml.slice(htmlIdx, semi + 1);
          nextIdx = semi + 1;
        }
      }

      const m = getMatchAt(charOffset);
      if (m !== openMatch) {
        closeMark();
        if (m) {
          out += m.isActive
            ? '<mark class="search-highlight active-match">'
            : '<mark class="search-highlight">';
          openMatch = m;
        }
      }

      out += token;
      charOffset++;
      htmlIdx = nextIdx;
    }

    closeMark();
    return out;
  }

  function getSourceActiveParagraphRange(lines) {
    if (!sourceEditor) return null;
    const pos = sourceEditor.selectionStart || 0;
    let offset = 0;
    let activeLine = 0;
    for (let i = 0; i < lines.length; i++) {
      const end = offset + lines[i].length;
      if (pos <= end) {
        activeLine = i;
        break;
      }
      offset = end + 1;
      activeLine = i;
    }
    let start = activeLine;
    let end = activeLine;
    while (start > 0 && lines[start - 1].trim() !== '') start--;
    while (end < lines.length - 1 && lines[end + 1].trim() !== '') end++;
    return { start, end, activeLine };
  }

  function renderSourceHighlight() {
    if (!isSourceVisible() || !sourceHighlight || !sourceEditor) return;
    const text = sourceEditor.value || '';
    const lines = text.split('\n');
    const paraRange = getSourceActiveParagraphRange(lines);

    let codeFenceChar = null;
    let codeFenceLen = 0;
    let inMathBlock = false;
    let offset = 0;
    const renderedLines = [];

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const trimmed = line.trim();
      let lineHtml = '';
      let lineIdAttr = '';

      if (codeFenceChar) {
        if (isCodeFenceClose(line, codeFenceChar, codeFenceLen)) {
          const fenceMatch = line.match(/^(\s{0,3})(`{3,}|~{3,})(\s*)$/);
          lineHtml = fenceMatch
            ? `${escapeHtml(fenceMatch[1])}<span class="syn-fence">${escapeHtml(fenceMatch[2])}</span>${escapeHtml(fenceMatch[3])}`
            : `<span class="syn-fence">${escapeHtml(line)}</span>`;
          codeFenceChar = null;
          codeFenceLen = 0;
        } else {
          lineHtml = `<span class="syn-code-block">${escapeHtml(line)}</span>`;
        }
      } else if (!inMathBlock && parseCodeFenceOpen(line)) {
        const fenceInfo = parseCodeFenceOpen(line);
        lineHtml =
          escapeHtml(fenceInfo.leadingWs) +
          `<span class="syn-fence">${escapeHtml(fenceInfo.fence)}</span>` +
          (fenceInfo.rawInfo ? `<span class="syn-lang">${escapeHtml(fenceInfo.rawInfo)}</span>` : '');
        codeFenceChar = fenceInfo.char;
        codeFenceLen = fenceInfo.len;
      } else if (trimmed.startsWith('$$')) {
        if (trimmed.length > 4 && trimmed.endsWith('$$')) {
          const lead = line.slice(0, line.indexOf('$$'));
          const inner = trimmed.slice(2, -2);
          lineHtml =
            escapeHtml(lead) +
            '<span class="syn-punct">$$</span>' +
            `<span class="syn-math">${escapeHtml(inner)}</span>` +
            '<span class="syn-punct">$$</span>';
        } else {
          lineHtml = `<span class="syn-math">${escapeHtml(line)}</span>`;
          inMathBlock = !inMathBlock;
        }
      } else if (inMathBlock) {
        lineHtml = `<span class="syn-math">${escapeHtml(line)}</span>`;
      } else if (parseStandaloneAnchorLine(line)) {
        const m = line.match(/^(\s*)(\{#)([A-Za-z0-9_-]+)(\})(\s*)$/);
        lineIdAttr = ` id="src-line-${idx}"`;
        lineHtml =
          escapeHtml(m[1]) +
          `<span class="syn-punct">${escapeHtml(m[2])}</span>` +
          `<span class="syn-link-url">${escapeHtml(m[3])}</span>` +
          `<span class="syn-punct">${escapeHtml(m[4])}</span>` +
          escapeHtml(m[5]);
      } else if (/^\s{0,3}(#{1,6})(?:\s+|$)/.test(line)) {
        const m = line.match(/^(\s{0,3})(#{1,6})(\s*)(.*)$/);
        lineIdAttr = ` id="src-line-${idx}"`;
        const isPlaceholderLine = hasPlaceholderTitle && idx === 0 && line === '# Untitled';
        lineHtml =
          escapeHtml(m[1]) +
          `<span class="syn-punct">${escapeHtml(m[2])}</span>` +
          escapeHtml(m[3]) +
          (isPlaceholderLine
            ? `<span class="syn-punct">${escapeHtml(m[4])}</span>`
            : `<span class="syn-heading">${highlightInlineMarkdown(m[4], false)}</span>`);
      } else if (isHorizontalRule(line)) {
        lineHtml = `<span class="syn-hr">${escapeHtml(line)}</span>`;
      } else if (/^\s*>/.test(line)) {
        const m = line.match(/^(\s*>+\s?)(.*)$/);
        lineHtml = `<span class="syn-punct">${escapeHtml(m[1])}</span><span class="syn-quote">${highlightInlineMarkdown(m[2], false)}</span>`;
      } else if (/^\s*[-\*\+]\s+\[([ xX])\]\s+/.test(line)) {
        const m = line.match(/^(\s*[-\*\+]\s+)(\[[ xX]\])(\s+)(.*)$/);
        const checked = m[2].toLowerCase() === '[x]';
        const bodyHtml = highlightInlineMarkdown(m[4], false);
        lineHtml =
          `<span class="syn-list">${escapeHtml(m[1])}${escapeHtml(m[2])}</span>` +
          escapeHtml(m[3]) +
          (checked ? `<span class="syn-task-checked">${bodyHtml}</span>` : bodyHtml);
      } else if (/^\s*[-\*\+]\s+/.test(line)) {
        const m = line.match(/^(\s*[-\*\+]\s+)(.*)$/);
        lineHtml = `<span class="syn-list">${escapeHtml(m[1])}</span>${highlightInlineMarkdown(m[2], false)}`;
      } else if (/^\s*\d+\.\s+/.test(line)) {
        const m = line.match(/^(\s*\d+\.\s+)(.*)$/);
        lineHtml = `<span class="syn-list">${escapeHtml(m[1])}</span>${highlightInlineMarkdown(m[2], false)}`;
      } else if (/^\s*\|[\s:-]+(?:\|[\s:-]+)*\|?\s*$/.test(line) && line.includes('-')) {
        lineHtml = `<span class="syn-table-sep">${escapeHtml(line)}</span>`;
      } else if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        lineHtml = highlightInlineMarkdown(line, true);
      } else {
        lineHtml = highlightInlineMarkdown(line, false);
      }

      if (sourceFindMatches.length > 0) {
        lineHtml = applySearchHighlightsToLineHtml(lineHtml, offset, sourceFindMatches, sourceFindIndex);
      }

      const isActive =
        !focusModeEnabled ||
        (paraRange && idx >= paraRange.start && idx <= paraRange.end);
      renderedLines.push(
        `<span class="src-line${isActive ? ' focus-active' : ''}"${lineIdAttr} data-line="${idx}">${lineHtml}</span>`
      );

      offset += line.length + 1;
    }

    // Trailing newline ensures the grid <pre> matches <textarea> height when text ends with \n
    sourceHighlight.innerHTML = renderedLines.join('\n') + '\n';
  }

  function updateSourceFocusClasses() {
    if (!isSourceVisible() || !focusModeEnabled || !sourceHighlight || !sourceEditor) return;
    const lines = (sourceEditor.value || '').split('\n');
    const paraRange = getSourceActiveParagraphRange(lines);
    if (!paraRange) return;
    const spans = sourceHighlight.querySelectorAll('.src-line');
    spans.forEach((span, idx) => {
      if (idx >= paraRange.start && idx <= paraRange.end) {
        span.classList.add('focus-active');
      } else {
        span.classList.remove('focus-active');
      }
    });
  }

  // --- Source Mode Editing Helpers (preserve native Undo/Redo) ---

  function replaceSourceRange(start, end, replacement, selStart, selEnd) {
    sourceEditor.focus();
    sourceEditor.setSelectionRange(start, end);
    const inserted = document.execCommand && document.execCommand('insertText', false, replacement);
    if (!inserted) {
      sourceEditor.setRangeText(replacement, start, end, 'end');
    }
    const finalStart = typeof selStart === 'number' ? selStart : start + replacement.length;
    const finalEnd = typeof selEnd === 'number' ? selEnd : finalStart;
    sourceEditor.setSelectionRange(finalStart, finalEnd);
    handleSourceChanged();
  }

  function wrapSourceSelection(marker, placeholder) {
    const val = sourceEditor.value;
    const start = sourceEditor.selectionStart;
    const end = sourceEditor.selectionEnd;
    const selected = val.slice(start, end);
    const mLen = marker.length;

    // Toggle off if already wrapped
    if (
      start >= mLen &&
      val.slice(start - mLen, start) === marker &&
      val.slice(end, end + mLen) === marker
    ) {
      replaceSourceRange(start - mLen, end + mLen, selected, start - mLen, end - mLen);
      return;
    }

    if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length >= mLen * 2) {
      const inner = selected.slice(mLen, selected.length - mLen);
      replaceSourceRange(start, end, inner, start, start + inner.length);
      return;
    }

    const body = selected || placeholder;
    const replacement = `${marker}${body}${marker}`;
    replaceSourceRange(start, end, replacement, start + mLen, start + mLen + body.length);
  }

  function getSelectedLineBounds() {
    const val = sourceEditor.value;
    const start = sourceEditor.selectionStart;
    const end = sourceEditor.selectionEnd;
    const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    let lineEnd = val.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = val.length;
    return { lineStart, lineEnd, start, end, val };
  }

  function setSourceHeading(level) {
    const { lineStart, lineEnd, val } = getSelectedLineBounds();
    const line = val.slice(lineStart, lineEnd);
    const stripped = line.replace(/^\s{0,3}#{1,6}\s+/, '');
    const prefix = level > 0 ? `${'#'.repeat(level)} ` : '';
    const replacement = `${prefix}${stripped}`;
    replaceSourceRange(lineStart, lineEnd, replacement, lineStart + replacement.length, lineStart + replacement.length);
  }

  function setSourceParagraph() {
    const val = sourceEditor.value;
    const start = sourceEditor.selectionStart;
    const end = sourceEditor.selectionEnd;

    // If inline text is selected on a single line, strip inline markdown markers first
    if (end > start && !val.slice(start, end).includes('\n')) {
      const selected = val.slice(start, end);
      const cleaned = selected
        .replace(/^\*\*\*(.+)\*\*\*$/, '$1')
        .replace(/^___(.+)___$/, '$1')
        .replace(/^\*\*(.+)\*\*$/, '$1')
        .replace(/^__(.+)__$/, '$1')
        .replace(/^~~(.+)~~$/, '$1')
        .replace(/^==(.+)==$/, '$1')
        .replace(/^\^(.+)\^$/, '$1')
        .replace(/^~(.+)~$/, '$1')
        .replace(/^\*(.+)\*$/, '$1')
        .replace(/^_(.+)_$/, '$1')
        .replace(/^`(.+)`$/, '$1')
        .replace(/^\[([^\]]+)\]\([^)]+\)$/, '$1');
      if (cleaned !== selected) {
        replaceSourceRange(start, end, cleaned, start, start + cleaned.length);
        return;
      }
    }

    const { lineStart, lineEnd } = getSelectedLineBounds();
    const block = val.slice(lineStart, lineEnd);
    const cleaned = block
      .split('\n')
      .map((l) =>
        l
          .replace(/^\s{0,3}#{1,6}\s+/, '')
          .replace(/^\s*>\s?/, '')
          .replace(/^\s*[-\*\+]\s+\[[ xX]\]\s+/, '')
          .replace(/^\s*[-\*\+]\s+/, '')
          .replace(/^\s*\d+\.\s+/, '')
      )
      .join('\n');
    replaceSourceRange(lineStart, lineEnd, cleaned, lineStart + cleaned.length, lineStart + cleaned.length);
  }

  function prefixSourceLines(prefixFn) {
    const { lineStart, lineEnd, val } = getSelectedLineBounds();
    const block = val.slice(lineStart, lineEnd);
    const updated = block
      .split('\n')
      .map((line, idx) => prefixFn(line, idx))
      .join('\n');
    replaceSourceRange(lineStart, lineEnd, updated, lineStart, lineStart + updated.length);
  }

  function insertSourceBlock(snippet, cursorRelStart, cursorRelEnd) {
    const val = sourceEditor.value;
    const start = sourceEditor.selectionStart;
    const end = sourceEditor.selectionEnd;
    const needLeadingNewline = start > 0 && val[start - 1] !== '\n' ? '\n\n' : (start > 1 && val[start - 2] !== '\n' ? '\n' : '');
    const needTrailingNewline = end < val.length && val[end] !== '\n' ? '\n\n' : '\n';
    const full = `${needLeadingNewline}${snippet}${needTrailingNewline}`;
    const cStart = typeof cursorRelStart === 'number' ? start + needLeadingNewline.length + cursorRelStart : start + full.length;
    const cEnd = typeof cursorRelEnd === 'number' ? start + needLeadingNewline.length + cursorRelEnd : cStart;
    replaceSourceRange(start, end, full, cStart, cEnd);
  }

  function handleSourceChanged() {
    isDirty = true;
    pristineRawMarkdown = null;
    if (sourceFindQuery) {
      recomputeSourceFindMatches();
    }
    renderSourceHighlight();
    if (viewMode === 'split') {
      scheduleSourceToWysiwygSync();
    }
    updateStatistics();
    updateOutline();
    updateTypewriterMode();
    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }
  }

  function recomputeSourceFindMatches() {
    sourceFindMatches = [];
    if (!sourceFindQuery || !sourceEditor) {
      sourceFindIndex = -1;
      return;
    }
    const hay = (sourceEditor.value || '').toLowerCase();
    const needle = sourceFindQuery.toLowerCase();
    if (!needle) {
      sourceFindIndex = -1;
      return;
    }
    let pos = 0;
    while (pos <= hay.length - needle.length) {
      const idx = hay.indexOf(needle, pos);
      if (idx === -1) break;
      sourceFindMatches.push({ start: idx, end: idx + needle.length });
      pos = idx + needle.length;
    }
    if (sourceFindMatches.length === 0) {
      sourceFindIndex = -1;
    } else if (sourceFindIndex >= sourceFindMatches.length) {
      sourceFindIndex = 0;
    }
  }

  function scrollSourceToActiveMatch() {
    const activeEl = sourceHighlight && sourceHighlight.querySelector('.search-highlight.active-match');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function getActiveBlock() {
    const selection = window.getSelection();
    if (!selection.rangeCount) return null;
    let node = selection.getRangeAt(0).startContainer;
    while (node && node.parentElement !== editor && node !== editor) {
      node = node.parentElement;
    }
    return node !== editor ? node : null;
  }

  // --- Inline Markdown Parser (Markdown -> HTML) ---

  function parseInlineMarkdown(text) {
    if (!text) return '';

    const stashed = [];
    const stash = (html) => {
      const idx = stashed.length;
      stashed.push(html);
      return `\u0000TC_INLINE_${idx}\u0000`;
    };

    // Single-pass scanner for escapes, multi-backtick inline code, inline math,
    // autolinks, images, links (with optional titles), and <br> tags.
    let res = '';
    let i = 0;
    const len = text.length;

    while (i < len) {
      const ch = text[i];

      // 1. Backslash escape of ASCII punctuation: \*, \#, \\, \`, \[, etc.
      if (ch === '\\' && i + 1 < len && ESCAPABLE_PUNCT_RE.test(text[i + 1])) {
        res += stash(`<span class="md-escaped">${escapeHtml(text[i + 1])}</span>`);
        i += 2;
        continue;
      }

      // 2. Inline code span: `code` or ``code with `tick` inside``
      if (ch === '`') {
        let tickCount = 1;
        while (i + tickCount < len && text[i + tickCount] === '`') tickCount++;
        const close = findClosingBackticks(text, i + tickCount, tickCount);
        if (close !== -1) {
          let codeContent = text.slice(i + tickCount, close);
          // CommonMark: strip one single leading & trailing space if both present and not all spaces
          if (
            codeContent.length >= 2 &&
            codeContent.startsWith(' ') &&
            codeContent.endsWith(' ') &&
            /[^ ]/.test(codeContent)
          ) {
            codeContent = codeContent.slice(1, -1);
          }
          res += stash(`<code>${escapeHtml(codeContent)}</code>`);
          i = close + tickCount;
          continue;
        }
        res += escapeHtml('`'.repeat(tickCount));
        i += tickCount;
        continue;
      }

      // 3. Inline math: $formula$
      if (ch === '$' && text[i + 1] !== '$') {
        const close = text.indexOf('$', i + 1);
        if (close !== -1 && close > i + 1 && !text.slice(i + 1, close).includes('\n')) {
          const mathRaw = text.slice(i + 1, close);
          const safeMath = escapeHtml(mathRaw);
          res += stash(`<span class="math-inline" data-math="${safeMath}">\\(${safeMath}\\)</span>`);
          i = close + 1;
          continue;
        }
      }

      // 4. HTML non-breaking space entity: &nbsp;
      if (ch === '&' && /^&nbsp;/i.test(text.slice(i))) {
        res += stash('<span class="md-nbsp">\u00A0</span>');
        i += 6;
        continue;
      }

      // 5. HTML line break <br>, Autolink <https://...> / <email>, or safe inline HTML tag
      if (ch === '<') {
        const brMatch = text.slice(i).match(/^<br\s*\/?>/i);
        if (brMatch) {
          res += stash('<br>');
          i += brMatch[0].length;
          continue;
        }
        const auto = matchAutolinkAt(text, i);
        if (auto) {
          res += stash(`<a href="${escapeHtml(auto.href)}" data-autolink="true" target="_blank">${escapeHtml(auto.text)}</a>`);
          i += auto.raw.length;
          continue;
        }
        const openTagMatch = text.slice(i).match(/^<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?\s*(\/?)>/);
        if (openTagMatch) {
          const tagName = openTagMatch[1].toLowerCase();
          if (SAFE_INLINE_HTML_TAGS.has(tagName)) {
            const attrs = parseHtmlAttrs(openTagMatch[2] || '');
            if (tagName === 'img') {
              const src = (attrs.src || '').trim();
              if (isSafeImgSrc(src)) {
                const alt = attrs.alt || '';
                const title = attrs.title || '';
                const width = sanitizeDimension(attrs.width);
                const height = sanitizeDimension(attrs.height);
                let htmlAttrs = `src="${escapeHtml(src)}" data-src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"`;
                if (title) htmlAttrs += ` title="${escapeHtml(title)}"`;
                if (width) htmlAttrs += ` width="${escapeHtml(width)}"`;
                if (height) htmlAttrs += ` height="${escapeHtml(height)}"`;
                if (width || height) htmlAttrs += ' data-raw-html="true"';
                res += stash(`<img ${htmlAttrs}>`);
                i += openTagMatch[0].length;
                continue;
              }
            } else if (!openTagMatch[3]) {
              const closeInfo = findMatchingHtmlCloseTag(text, i + openTagMatch[0].length, tagName);
              if (closeInfo) {
                const innerRaw = text.slice(i + openTagMatch[0].length, closeInfo.closeStart);
                const innerHtml = parseInlineMarkdown(innerRaw);
                if (tagName === 'u' || tagName === 'sup' || tagName === 'sub') {
                  res += stash(`<${tagName}>${innerHtml}</${tagName}>`);
                  i = closeInfo.closeEnd;
                  continue;
                }
                if (tagName === 'span') {
                  const safeStyle = sanitizeInlineStyle(attrs.style || '');
                  if (safeStyle) {
                    res += stash(`<span style="${escapeHtml(safeStyle)}" data-md-style="${escapeHtml(safeStyle)}">${innerHtml}</span>`);
                  } else {
                    res += stash(`<span>${innerHtml}</span>`);
                  }
                  i = closeInfo.closeEnd;
                  continue;
                }
                if (tagName === 'font') {
                  let fontAttrs = '';
                  if (attrs.size && /^[+-]?\d{1,2}$/.test(attrs.size.trim())) {
                    fontAttrs += ` size="${escapeHtml(attrs.size.trim())}"`;
                  }
                  if (attrs.color && !/[<>"{}\\]|url\s*\(|javascript:/i.test(attrs.color)) {
                    fontAttrs += ` color="${escapeHtml(attrs.color.trim())}"`;
                  }
                  if (attrs.face && !/[<>"{}\\]|url\s*\(|javascript:/i.test(attrs.face)) {
                    fontAttrs += ` face="${escapeHtml(attrs.face.trim())}"`;
                  }
                  res += stash(`<font${fontAttrs}>${innerHtml}</font>`);
                  i = closeInfo.closeEnd;
                  continue;
                }
                if (tagName === 'a') {
                  const href = (attrs.href || '').trim();
                  if (isSafeHref(href)) {
                    const target = attrs.target && /^_(?:blank|self)$/i.test(attrs.target.trim())
                      ? attrs.target.trim().toLowerCase()
                      : '';
                    const title = attrs.title || '';
                    let aAttrs = `href="${escapeHtml(href)}" data-raw-html="true"`;
                    if (target) aAttrs += ` target="${escapeHtml(target)}"`;
                    if (title) aAttrs += ` title="${escapeHtml(title)}"`;
                    res += stash(`<a ${aAttrs}>${innerHtml}</a>`);
                    i = closeInfo.closeEnd;
                    continue;
                  }
                }
              }
            }
          }
        }
      }

      // 5. Image: ![alt](url) or ![alt](url "title")
      if (ch === '!' && text[i + 1] === '[') {
        const altEnd = findClosingBracket(text, i + 2);
        if (altEnd !== -1 && text[altEnd + 1] === '(') {
          const parenEnd = findClosingParen(text, altEnd + 2);
          if (parenEnd !== -1) {
            const altText = unescapeMdTitle(text.slice(i + 2, altEnd));
            const { url, title } = parseLinkDestinationAndTitle(text.slice(altEnd + 2, parenEnd));
            if (url) {
              const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
              res += stash(`<img src="${escapeHtml(url)}" data-src="${escapeHtml(url)}" alt="${escapeHtml(altText)}"${titleAttr}>`);
              i = parenEnd + 1;
              continue;
            }
          }
        }
      }

      // 6. Link: [text](url) or [text](url "title")
      if (ch === '[') {
        const labelEnd = findClosingBracket(text, i + 1);
        if (labelEnd !== -1 && text[labelEnd + 1] === '(') {
          const parenEnd = findClosingParen(text, labelEnd + 2);
          if (parenEnd !== -1) {
            const rawLabel = text.slice(i + 1, labelEnd);
            const { url, title } = parseLinkDestinationAndTitle(text.slice(labelEnd + 2, parenEnd));
            if (url) {
              const labelHtml = parseInlineMarkdown(rawLabel);
              const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
              const targetAttr = url.startsWith('#') ? '' : ' target="_blank"';
              res += stash(`<a href="${escapeHtml(url)}"${titleAttr}${targetAttr}>${labelHtml}</a>`);
              i = parenEnd + 1;
              continue;
            }
          }
        }
      }

      res += escapeHtml(ch);
      i++;
    }

    // Bold + Italic: ***text*** or ___text___
    res = res.replace(/\*\*\*([^\*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    res = res.replace(/(^|[^A-Za-z0-9_])___([^_\n]+)___(?![A-Za-z0-9_])/g, '$1<strong><em>$2</em></strong>');

    // Bold: **text** or __text__
    res = res.replace(/\*\*([^\*\n]+)\*\*/g, '<strong>$1</strong>');
    res = res.replace(/(^|[^A-Za-z0-9_])__([^_\n]+)__(?![A-Za-z0-9_])/g, '$1<strong>$2</strong>');

    // Italic: *text* or _text_ (avoid intra-word underscores like foo_bar_baz)
    res = res.replace(/\*([^\*\n]+)\*/g, '<em>$1</em>');
    res = res.replace(/(^|[^A-Za-z0-9_])_([^_\n]+)_(?![A-Za-z0-9_])/g, '$1<em>$2</em>');

    // Strikethrough: ~~text~~
    res = res.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

    // Superscript: ^text^ and Subscript: ~text~
    res = res.replace(/\^([^\^\s\n](?:[^\^\n]*[^\^\s\n])?)\^/g, '<sup>$1</sup>');
    res = res.replace(/(^|[^~])~([^~\s\n](?:[^~\n]*[^~\s\n])?)~(?!~)/g, '$1<sub>$2</sub>');

    // Highlight: ==text==
    res = res.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

    // Restore stashed inline tokens
    res = res.replace(/\u0000TC_INLINE_(\d+)\u0000/g, (_, idx) => stashed[Number(idx)] || '');

    return res;
  }

  function isBlockStartLine(lines, idx) {
    const line = lines[idx];
    const trimmed = line.trim();
    if (!trimmed) return true;
    if (parseCodeFenceOpen(line)) return true;
    if (trimmed.startsWith('$$')) return true;
    if (
      trimmed.startsWith('|') &&
      trimmed.endsWith('|') &&
      idx + 1 < lines.length &&
      lines[idx + 1].trim().startsWith('|') &&
      lines[idx + 1].trim().endsWith('|')
    ) {
      return true;
    }
    if (parseStandaloneAnchorLine(line)) return true;
    if (isAtxHeading(line)) return true;
    if (isHorizontalRule(line)) return true;
    if (trimmed.startsWith('>')) return true;
    if (/^\s*[-\*\+]\s+\[([ xX])\]\s+/.test(line)) return true;
    if (/^\s*[-\*\+]\s+/.test(line)) return true;
    if (/^\s*\d+\.\s+/.test(line)) return true;
    return false;
  }

  function renderParagraphLines(pLines) {
    let out = '';
    for (let k = 0; k < pLines.length; k++) {
      let rawLine = pLines[k];
      const hasNext = k < pLines.length - 1;
      let forceHardBreak = false;

      if (hasNext) {
        if (/[ ]{2,}$/.test(rawLine)) {
          rawLine = rawLine.replace(/[ ]{2,}$/, '');
          forceHardBreak = true;
        } else if (/(?:^|[^\\])(?:\\\\)*\\$/.test(rawLine)) {
          rawLine = rawLine.slice(0, -1).replace(/[ \t]+$/, '');
          forceHardBreak = true;
        }
      }

      const parsed = parseInlineMarkdown(rawLine);
      out += parsed;

      if (hasNext) {
        if (/<br>\s*$/i.test(parsed)) {
          // Line already ends with an HTML <br>
          out = out.replace(/<br>\s*$/i, '<br>');
        } else if (forceHardBreak) {
          out += '<br>';
        } else {
          out += ' ';
        }
      }
    }
    return `<p>${out}</p>`;
  }

  function markdownToHtml(md) {
    if (!md || !md.trim()) return '<p><br></p>';

    // Strip UTF-8 BOM and normalize Windows CRLF / legacy CR line endings to LF
    const normalized = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');
    let html = '';
    let i = 0;
    let pendingAnchorId = null;
    const usedHeadingIds = new Set();

    const emitBlock = (blockHtml) => {
      if (pendingAnchorId) {
        html += attachAnchorToBlockHtml(blockHtml, pendingAnchorId);
        pendingAnchorId = null;
      } else {
        html += blockHtml;
      }
    };

    while (i < lines.length) {
      const line = lines[i];

      // Standalone anchor link definition: {#my-link}
      const anchorId = parseStandaloneAnchorLine(line);
      if (anchorId) {
        if (pendingAnchorId) {
          const prev = escapeHtml(pendingAnchorId);
          html += `<span id="${prev}" class="md-anchor" data-anchor-id="${prev}"></span>`;
        }
        pendingAnchorId = anchorId;
        i++;
        continue;
      }

      // Fenced Code Block: ``` or ~~~ (3 or more characters)
      const fenceOpen = parseCodeFenceOpen(line);
      if (fenceOpen) {
        const lang = fenceOpen.lang;
        const headerLabel = lang || 'code';
        let codeLines = [];
        i++;
        while (i < lines.length && !isCodeFenceClose(lines[i], fenceOpen.char, fenceOpen.len)) {
          codeLines.push(escapeHtml(lines[i]));
          i++;
        }
        i++; // skip closing fence
        emitBlock(`<pre data-lang="${escapeHtml(lang)}" data-fence="${escapeHtml(fenceOpen.fence)}"><div class="code-header"><span>${escapeHtml(headerLabel)}</span></div><code>${codeLines.join('\n')}</code></pre>`);
        continue;
      }

      // Math Block: $$
      if (line.trim().startsWith('$$')) {
        let mathLines = [];
        const singleLine = line.trim().slice(2).trim();
        if (singleLine.endsWith('$$') && singleLine.length > 2) {
          mathLines.push(singleLine.slice(0, -2).trim());
          i++;
        } else {
          i++;
          while (i < lines.length && !lines[i].trim().startsWith('$$')) {
            mathLines.push(lines[i]);
            i++;
          }
          i++; // skip closing $$
        }
        const formula = mathLines.join('\n');
        emitBlock(`<div class="math-block" data-math="${escapeHtml(formula)}">\\[${escapeHtml(formula)}\\]</div>`);
        continue;
      }

      // Table: | col1 | col2 | (supports alignment :--, --:, :-: and escaped pipes \|)
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        const tableLines = [];
        while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }

        if (tableLines.length >= 2) {
          const headerCells = splitTableRow(tableLines[0]);
          const alignments = parseTableSeparatorRow(tableLines[1]);
          const bodyLines = alignments ? tableLines.slice(2) : tableLines.slice(1);

          const alignAttrs = (colIdx) => {
            const al = alignments && alignments[colIdx] ? alignments[colIdx] : '';
            return al ? ` style="text-align: ${al}" data-align="${al}"` : '';
          };

          let tHtml = '<table><thead><tr>';
          headerCells.forEach((c, colIdx) => {
            tHtml += `<th${alignAttrs(colIdx)}>${parseInlineMarkdown(c)}</th>`;
          });
          tHtml += '</tr></thead><tbody>';

          bodyLines.forEach(r => {
            const cells = splitTableRow(r);
            tHtml += '<tr>';
            cells.forEach((c, colIdx) => {
              tHtml += `<td${alignAttrs(colIdx)}>${parseInlineMarkdown(c)}</td>`;
            });
            tHtml += '</tr>';
          });
          tHtml += '</tbody></table>';
          emitBlock(tHtml);
          continue;
        }
      }

      // Headings (ATX: # .. ######, allowing up to 3 leading spaces, optional closing #, and optional {#id})
      const hMatch = line.match(/^\s{0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+\s*)?$/);
      if (hMatch && (hMatch[2] !== undefined || /^\s{0,3}#{1,6}\s*$/.test(line))) {
        const level = hMatch[1].length;
        let text = (hMatch[2] || '').trim();
        let explicitAnchor = pendingAnchorId;
        pendingAnchorId = null;

        const inlineAnchorMatch = text.match(/^(.*?)\s*\{#([A-Za-z0-9_-]+)\}\s*$/);
        if (inlineAnchorMatch) {
          text = inlineAnchorMatch[1].trim();
          explicitAnchor = inlineAnchorMatch[2];
        }

        headingIdCounter++;
        let id = explicitAnchor;
        if (!id) {
          const slug = slugifyHeading(text);
          if (slug) {
            id = slug;
            let suffix = 2;
            while (usedHeadingIds.has(id)) {
              id = `${slug}-${suffix++}`;
            }
          } else {
            id = `heading-${headingIdCounter}`;
          }
        }
        usedHeadingIds.add(id);
        const anchorAttr = explicitAnchor ? ` data-anchor-id="${escapeHtml(explicitAnchor)}"` : '';
        html += `<h${level} id="${escapeHtml(id)}"${anchorAttr}>${parseInlineMarkdown(text)}</h${level}>`;
        i++;
        continue;
      }

      // Horizontal Rule (3 or more *, -, or _ with optional spaces)
      if (isHorizontalRule(line)) {
        emitBlock('<hr>');
        i++;
        continue;
      }

      // Blockquote (supports multi-paragraph quotes and line breaks)
      if (line.trim().startsWith('>')) {
        let bLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          bLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const innerHtml = bLines.some(l => l.trim())
          ? markdownToHtml(bLines.join('\n'))
          : '<p><br></p>';
        emitBlock(`<blockquote>${innerHtml}</blockquote>`);
        continue;
      }

      // Task List: - [ ] or - [x]
      const taskMatch = line.match(/^\s*[-\*\+]\s+\[([ xX])\]\s+(.*)$/);
      if (taskMatch) {
        let tItems = [];
        while (i < lines.length) {
          const tm = lines[i].match(/^\s*[-\*\+]\s+\[([ xX])\]\s+(.*)$/);
          if (!tm) break;
          const checked = tm[1].toLowerCase() === 'x';
          const content = parseInlineMarkdown(tm[2]);
          tItems.push(`<li class="task-item ${checked ? 'completed' : ''}"><input type="checkbox" ${checked ? 'checked' : ''}><span>${content}</span></li>`);
          i++;
        }
        emitBlock(`<ul>${tItems.join('')}</ul>`);
        continue;
      }

      // Bullet List
      if (/^\s*[-\*\+]\s+/.test(line)) {
        let uItems = [];
        while (i < lines.length && /^\s*[-\*\+]\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*[-\*\+]\s+/, '');
          uItems.push(`<li>${parseInlineMarkdown(itemText)}</li>`);
          i++;
        }
        emitBlock(`<ul>${uItems.join('')}</ul>`);
        continue;
      }

      // Numbered List
      if (/^\s*\d+\.\s+/.test(line)) {
        const firstNumMatch = line.match(/^\s*(\d+)\.\s+/);
        const startNum = firstNumMatch ? parseInt(firstNumMatch[1], 10) : 1;
        let oItems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
          oItems.push(`<li>${parseInlineMarkdown(itemText)}</li>`);
          i++;
        }
        const startAttr = startNum !== 1 ? ` start="${startNum}"` : '';
        emitBlock(`<ol${startAttr}>${oItems.join('')}</ol>`);
        continue;
      }

      // Empty line
      if (!line.trim()) {
        i++;
        continue;
      }

      // Normal paragraph (collect consecutive non-block lines; handle hard line breaks)
      const pLines = [line];
      i++;
      while (i < lines.length && !isBlockStartLine(lines, i)) {
        pLines.push(lines[i]);
        i++;
      }
      emitBlock(renderParagraphLines(pLines));
    }

    if (pendingAnchorId) {
      const safe = escapeHtml(pendingAnchorId);
      html += `<span id="${safe}" class="md-anchor" data-anchor-id="${safe}"></span>`;
    }

    return html || '<p><br></p>';
  }

  // --- HTML -> Markdown Serializer ---

  function serializeList(listNode, depth = 0) {
    const isOrdered = listNode.tagName.toLowerCase() === 'ol';
    const indent = '  '.repeat(depth);
    let index = parseInt(listNode.getAttribute('start') || '1', 10);
    if (!Number.isFinite(index)) index = 1;
    let out = '';

    listNode.childNodes.forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const cTag = child.tagName.toLowerCase();
      if (cTag === 'ul' || cTag === 'ol') {
        out += serializeList(child, depth + 1);
        return;
      }
      if (cTag !== 'li') return;

      if (child.classList.contains('task-item')) {
        const cb = child.querySelector('input[type="checkbox"]');
        const checked = cb && cb.checked ? 'x' : ' ';
        let inlineParts = '';
        let nestedParts = '';
        child.childNodes.forEach((n) => {
          if (n === cb) return;
          if (n.nodeType === Node.ELEMENT_NODE && (n.tagName.toLowerCase() === 'ul' || n.tagName.toLowerCase() === 'ol')) {
            nestedParts += serializeList(n, depth + 1);
          } else {
            inlineParts += nodeToMarkdown(n);
          }
        });
        out += `${indent}- [${checked}] ${inlineParts.trim()}\n${nestedParts}`;
        return;
      }

      let inlineParts = '';
      let nestedParts = '';
      child.childNodes.forEach((n) => {
        if (n.nodeType === Node.ELEMENT_NODE && (n.tagName.toLowerCase() === 'ul' || n.tagName.toLowerCase() === 'ol')) {
          nestedParts += serializeList(n, depth + 1);
        } else {
          inlineParts += nodeToMarkdown(n);
        }
      });

      const marker = isOrdered ? `${index++}. ` : '- ';
      out += `${indent}${marker}${inlineParts.trim()}\n${nestedParts}`;
    });

    return out;
  }

  function nodeToMarkdown(node) {
    if (!node) return '';

    // Text node
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue.replace(/\u00A0/g, ' ');
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    const anchorId = node.getAttribute('data-anchor-id');
    const anchorPrefix = anchorId && !node.classList.contains('md-anchor')
      ? `\n\n{#${anchorId}}\n`
      : '';

    if (tag === 'ul' || tag === 'ol') {
      return `${anchorPrefix ? anchorPrefix : '\n\n'}${serializeList(node, 0)}\n\n`;
    }

    // Check inner children markdown
    let innerMd = '';
    node.childNodes.forEach(child => {
      innerMd += nodeToMarkdown(child);
    });

    const wrapBlock = (body) => (anchorPrefix ? `${anchorPrefix}${body}\n\n` : `\n\n${body}\n\n`);

    switch (tag) {
      case 'h1': return wrapBlock(`# ${innerMd.trim()}`);
      case 'h2': return wrapBlock(`## ${innerMd.trim()}`);
      case 'h3': return wrapBlock(`### ${innerMd.trim()}`);
      case 'h4': return wrapBlock(`#### ${innerMd.trim()}`);
      case 'h5': return wrapBlock(`##### ${innerMd.trim()}`);
      case 'h6': return wrapBlock(`###### ${innerMd.trim()}`);
      case 'p': {
        const trimmed = innerMd.trim();
        return trimmed ? wrapBlock(trimmed) : '';
      }
      case 'strong':
      case 'b': return `**${innerMd}**`;
      case 'em':
      case 'i': return `*${innerMd}*`;
      case 'del':
      case 's': return `~~${innerMd}~~`;
      case 'sup': return `^${innerMd}^`;
      case 'sub': return `~${innerMd}~`;
      case 'u': return `<u>${innerMd}</u>`;
      case 'font': {
        let attrs = '';
        const size = node.getAttribute('size');
        const color = node.getAttribute('color');
        const face = node.getAttribute('face');
        if (size) attrs += ` size="${size}"`;
        if (color) attrs += ` color="${color}"`;
        if (face) attrs += ` face="${face}"`;
        return `<font${attrs}>${innerMd}</font>`;
      }
      case 'mark': return `==${innerMd}==`;
      case 'code': {
        if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') {
          return innerMd;
        }
        const runs = innerMd.match(/`+/g) || [];
        const maxRun = runs.reduce((m, r) => Math.max(m, r.length), 0);
        const delim = '`'.repeat(maxRun + 1);
        const needsPad =
          innerMd.startsWith('`') ||
          innerMd.endsWith('`') ||
          (innerMd.startsWith(' ') && innerMd.endsWith(' ') && /[^ ]/.test(innerMd));
        return needsPad ? `${delim} ${innerMd} ${delim}` : `${delim}${innerMd}${delim}`;
      }
      case 'pre': {
        const lang = node.getAttribute('data-lang') || '';
        const fence = node.getAttribute('data-fence') || '```';
        const code = node.querySelector('code');
        const codeText = code ? (code.innerText !== undefined ? code.innerText : code.textContent) : innerMd;
        return wrapBlock(`${fence}${lang}\n${codeText.replace(/\n+$/, '')}\n${fence}`);
      }
      case 'blockquote': {
        const normalizedInner = innerMd.replace(/\n{3,}/g, '\n\n').trim();
        const pLines = normalizedInner.split('\n').map(l => (l ? `> ${l}` : '>')).join('\n');
        return wrapBlock(pLines);
      }
      case 'hr': return wrapBlock('---');
      case 'img': {
        const src = node.getAttribute('data-src') || node.getAttribute('src') || '';
        const alt = node.getAttribute('alt') || '';
        const title = node.getAttribute('title') || '';
        const width = node.getAttribute('width') || '';
        const height = node.getAttribute('height') || '';
        if (width || height || node.getAttribute('data-raw-html') === 'true') {
          let htmlAttrs = `src="${escapeHtml(src)}"`;
          if (alt) htmlAttrs += ` alt="${escapeHtml(alt)}"`;
          if (width) htmlAttrs += ` width="${escapeHtml(width)}"`;
          if (height) htmlAttrs += ` height="${escapeHtml(height)}"`;
          if (title) htmlAttrs += ` title="${escapeHtml(title)}"`;
          return `<img ${htmlAttrs}>`;
        }
        if (title) {
          const safeTitle = title.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          return `![${alt}](${src} "${safeTitle}")`;
        }
        return `![${alt}](${src})`;
      }
      case 'a': {
        const href = node.getAttribute('href') || '';
        const title = node.getAttribute('title') || '';
        const target = node.getAttribute('target') || '';
        if (node.getAttribute('data-raw-html') === 'true') {
          let htmlAttrs = `href="${escapeHtml(href)}"`;
          if (target) htmlAttrs += ` target="${escapeHtml(target)}"`;
          if (title) htmlAttrs += ` title="${escapeHtml(title)}"`;
          return `<a ${htmlAttrs}>${innerMd}</a>`;
        }
        const isAuto = node.getAttribute('data-autolink') === 'true';
        const trimmedText = innerMd.trim();
        if (isAuto && !title && (trimmedText === href || `mailto:${trimmedText}` === href)) {
          return `<${trimmedText}>`;
        }
        if (title) {
          const safeTitle = title.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          return `[${innerMd}](${href} "${safeTitle}")`;
        }
        return `[${innerMd}](${href})`;
      }
      case 'li': {
        if (node.classList.contains('task-item')) {
          const cb = node.querySelector('input[type="checkbox"]');
          const checked = cb && cb.checked ? 'x' : ' ';
          const span = node.querySelector('span');
          const text = span ? nodeToMarkdown(span).trim() : innerMd.trim();
          return `- [${checked}] ${text}\n`;
        }
        const parentTag = node.parentElement ? node.parentElement.tagName.toLowerCase() : '';
        if (parentTag === 'ol') {
          let idx = parseInt(node.parentElement.getAttribute('start') || '1', 10);
          if (!Number.isFinite(idx)) idx = 1;
          let sib = node.previousElementSibling;
          while (sib) {
            if (sib.tagName.toLowerCase() === 'li') idx++;
            sib = sib.previousElementSibling;
          }
          return `${idx}. ${innerMd.trim()}\n`;
        }
        return `- ${innerMd.trim()}\n`;
      }
      case 'table': {
        const rows = Array.from(node.querySelectorAll('tr'));
        if (rows.length === 0) return '';
        const linesOut = [];
        const headerCells = Array.from(rows[0].querySelectorAll('th, td'));
        const formatSep = (cell) => {
          const al = (cell.getAttribute('data-align') || (cell.style && cell.style.textAlign) || '').toLowerCase();
          if (al === 'center') return ':---:';
          if (al === 'right') return '---:';
          if (al === 'left') return ':---';
          return '---';
        };
        linesOut.push('| ' + headerCells.map(c => nodeToMarkdown(c).trim()).join(' | ') + ' |');
        linesOut.push('| ' + headerCells.map(formatSep).join(' | ') + ' |');

        for (let r = 1; r < rows.length; r++) {
          const cells = Array.from(rows[r].querySelectorAll('td, th'));
          linesOut.push('| ' + cells.map(c => nodeToMarkdown(c).trim()).join(' | ') + ' |');
        }
        return wrapBlock(linesOut.join('\n'));
      }
      case 'div':
        if (node.classList.contains('math-block')) {
          const math = node.getAttribute('data-math') || innerMd.trim();
          return wrapBlock(`$$\n${math}\n$$`);
        }
        return innerMd;
      case 'span':
        if (node.classList.contains('md-anchor') && anchorId) {
          return `\n\n{#${anchorId}}\n\n`;
        }
        if (node.classList.contains('md-nbsp')) {
          return '&nbsp;';
        }
        if (node.classList.contains('md-escaped')) {
          return `\\${innerMd}`;
        }
        if (node.classList.contains('math-inline')) {
          const math = node.getAttribute('data-math') || innerMd.trim();
          return `$${math}$`;
        }
        if (node.getAttribute('data-md-style')) {
          const st = sanitizeInlineStyle(node.getAttribute('data-md-style'));
          if (st) return `<span style="${escapeHtml(st)}">${innerMd}</span>`;
        }
        return innerMd;
      case 'br': {
        if (node.closest && node.closest('pre')) {
          return '\n';
        }
        let next = node.nextSibling;
        while (next && next.nodeType === Node.TEXT_NODE && next.nodeValue === '') {
          next = next.nextSibling;
        }
        const parentTag = node.parentElement ? node.parentElement.tagName.toLowerCase() : '';
        const isBlockParent = /^(p|div|li|h[1-6]|blockquote|td|th)$/.test(parentTag);
        if (!next && isBlockParent) {
          return '';
        }
        return '  \n';
      }
      default: return innerMd;
    }
  }

  function htmlToMarkdown() {
    let md = '';
    editor.childNodes.forEach(child => {
      md += nodeToMarkdown(child);
    });
    // Normalize clean double newlines
    return md.replace(/\n{3,}/g, '\n\n').trim();
  }

  // --- Statistics & Outline Extraction ---

  function updateStatistics() {
    let text = '';
    let line = 1;
    let col = 1;

    if (isSourceActive() && sourceEditor) {
      text = sourceEditor.value || '';
      const pos = sourceEditor.selectionStart || 0;
      const preText = text.slice(0, pos);
      const lines = preText.split('\n');
      line = lines.length;
      col = lines[lines.length - 1].length + 1;
    } else {
      text = editor.innerText || '';
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const preCaretRange = range.cloneRange();
        preCaretRange.selectNodeContents(editor);
        preCaretRange.setEnd(range.endContainer, range.endOffset);
        const preText = preCaretRange.toString();
        const lines = preText.split('\n');
        line = lines.length;
        col = lines[lines.length - 1].length + 1;
      }
    }

    const trimmed = text.trim();
    const words = trimmed ? (trimmed.match(/\S+/g) || []).length : 0;
    const chars = text.length;
    const readingTime = Math.ceil(words / 200);

    if (window.AndroidApp && window.AndroidApp.onStatsUpdated) {
      window.AndroidApp.onStatsUpdated(words, chars, readingTime, line, col);
    }
  }

  function updateOutline() {
    const outline = [];

    if (isSourceVisible() && sourceEditor && (viewMode === 'source' || lastActivePane === 'source')) {
      const lines = (sourceEditor.value || '').split('\n');
      let fenceChar = null;
      let fenceLen = 0;
      for (let idx = 0; idx < lines.length; idx++) {
        const line = lines[idx];
        if (fenceChar) {
          if (isCodeFenceClose(line, fenceChar, fenceLen)) {
            fenceChar = null;
            fenceLen = 0;
          }
          continue;
        }
        const openFence = parseCodeFenceOpen(line);
        if (openFence) {
          fenceChar = openFence.char;
          fenceLen = openFence.len;
          continue;
        }
        const m = line.match(/^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+\s*)?$/);
        if (m) {
          if (hasPlaceholderTitle && idx === 0 && line === '# Untitled') continue;
          const cleanTitle = m[2]
            .replace(/\s*\{#[A-Za-z0-9_-]+\}\s*$/, '')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
            .replace(/(^|[^A-Za-z0-9_])___([^_]+)___(?![A-Za-z0-9_])/g, '$1$2')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/(^|[^A-Za-z0-9_])__([^_]+)__(?![A-Za-z0-9_])/g, '$1$2')
            .replace(/\*([^*]+)\*/g, '$1')
            .replace(/(^|[^A-Za-z0-9_])_([^_]+)_(?![A-Za-z0-9_])/g, '$1$2')
            .replace(/~~([^~]+)~~/g, '$1')
            .replace(/\^([^^]+)\^/g, '$1')
            .replace(/~([^~]+)~/g, '$1')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .trim();
          outline.push({
            id: `src-line-${idx}`,
            level: m[1].length,
            text: cleanTitle || '(Untitled heading)'
          });
        }
      }
    } else {
      const headings = editor.querySelectorAll('h1, h2, h3, h4, h5, h6');
      headings.forEach((h, idx) => {
        if (h.dataset && h.dataset.placeholderTitle === 'true') return;
        const headingText = h.innerText.trim();
        if (!headingText) return;
        if (!h.id) {
          h.id = `heading-${idx + 1}`;
        }
        outline.push({
          id: h.id,
          level: parseInt(h.tagName.substring(1)),
          text: headingText
        });
      });
    }

    if (window.AndroidApp && window.AndroidApp.onOutlineUpdated) {
      window.AndroidApp.onOutlineUpdated(JSON.stringify(outline));
    }
  }

  // --- Focus Mode & Typewriter Mode ---

  function updateFocusMode() {
    if (!focusModeEnabled) return;
    if (isSourceVisible()) {
      updateSourceFocusClasses();
    }
    if (isWysiwygVisible()) {
      const active = getActiveBlock();
      editor.childNodes.forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (child === active) {
            child.classList.add('focus-active');
          } else {
            child.classList.remove('focus-active');
          }
        }
      });
    }
  }

  function updateTypewriterMode() {
    if (!typewriterModeEnabled) return;
    if (isSourceActive() && sourceEditor && sourceHighlight) {
      const lines = (sourceEditor.value || '').split('\n');
      const para = getSourceActiveParagraphRange(lines);
      if (!para) return;
      const lineEl = sourceHighlight.querySelector(`.src-line[data-line="${para.activeLine}"]`);
      if (lineEl) {
        const rect = lineEl.getBoundingClientRect();
        if (rect.top > 0) {
          const targetY = window.innerHeight * 0.45;
          const diff = rect.top - targetY;
          if (Math.abs(diff) > 20) {
            if (viewMode === 'split' && sourcePane) {
              sourcePane.scrollBy({ top: diff, behavior: 'smooth' });
            } else {
              window.scrollBy({ top: diff, behavior: 'smooth' });
            }
          }
        }
      }
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.top > 0) {
      const targetY = window.innerHeight * 0.45;
      const diff = rect.top - targetY;
      if (Math.abs(diff) > 20) {
        if (viewMode === 'split' && wysiwygPane) {
          wysiwygPane.scrollBy({ top: diff, behavior: 'smooth' });
        } else {
          window.scrollBy({ top: diff, behavior: 'smooth' });
        }
      }
    }
  }

  function markPlaceholderTitleHeading() {
    if (!hasPlaceholderTitle || !editor) return;
    const firstH1 = editor.querySelector('h1');
    if (firstH1 && (firstH1.textContent || '').replace(/\u00A0/g, ' ').trim() === 'Untitled') {
      firstH1.dataset.placeholderTitle = 'true';
      if (!firstH1.nextElementSibling) {
        const bodyP = document.createElement('p');
        bodyP.innerHTML = '<br>';
        editor.appendChild(bodyP);
      }
    }
  }

  function findSelectedPlaceholderH1(target) {
    if (!hasPlaceholderTitle || !editor) return null;
    if (target) {
      const targetEl = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
      const fromTarget = targetEl && targetEl.closest ? targetEl.closest('h1[data-placeholder-title="true"]') : null;
      if (fromTarget) return fromTarget;
    }
    const placeholderH1 = editor.querySelector('h1[data-placeholder-title="true"]');
    if (!placeholderH1) return null;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    if (placeholderH1.contains(range.startContainer) || placeholderH1.contains(range.endContainer)) {
      return placeholderH1;
    }
    try {
      if (!range.collapsed && range.intersectsNode(placeholderH1)) {
        return placeholderH1;
      }
    } catch {
      // ignore range errors
    }
    return null;
  }

  function selectPlaceholderTitle() {
    if (!hasPlaceholderTitle) return false;
    if (isSourceActive() && sourceEditor) {
      const val = sourceEditor.value || '';
      if (/^# Untitled(?=\n|$)/.test(val)) {
        sourceEditor.focus();
        sourceEditor.setSelectionRange(2, '# Untitled'.length);
        updateStatistics();
        updateSourceFocusClasses();
        return true;
      }
      return false;
    }
    const placeholderH1 = editor && editor.querySelector('h1[data-placeholder-title="true"]');
    if (placeholderH1) {
      editor.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(placeholderH1);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch {
        // ignore selection errors
      }
      updateStatistics();
      updateFocusMode();
      return true;
    }
    return false;
  }

  function clearPlaceholderTitleInWysiwyg(h1) {
    if (!hasPlaceholderTitle || !h1) return false;
    hasPlaceholderTitle = false;
    delete h1.dataset.placeholderTitle;
    h1.innerHTML = '<br>';
    pristineRawMarkdown = null;
    try {
      const range = document.createRange();
      range.setStart(h1, 0);
      range.collapse(true);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch {
      // ignore selection errors
    }
    if (viewMode === 'split' && sourceEditor) {
      isSyncingSplit = true;
      sourceEditor.value = sourceEditor.value.replace(/^# Untitled(?=\n|$)/, '# ');
      renderSourceHighlight();
      isSyncingSplit = false;
    }
    updateStatistics();
    updateOutline();
    updateFocusMode();
    return true;
  }

  function clearPlaceholderTitleInSource() {
    if (!hasPlaceholderTitle || !sourceEditor) return false;
    const val = sourceEditor.value || '';
    if (!/^# Untitled(?=\n|$)/.test(val)) {
      hasPlaceholderTitle = false;
      return false;
    }
    const caret = sourceEditor.selectionStart;
    if (caret > '# Untitled'.length) return false;
    hasPlaceholderTitle = false;
    pristineRawMarkdown = null;
    sourceEditor.value = '# ' + val.slice('# Untitled'.length);
    sourceEditor.setSelectionRange(2, 2);
    renderSourceHighlight();
    if (viewMode === 'split') {
      isSyncingSplit = true;
      const h1 = editor.querySelector('h1[data-placeholder-title="true"]') || editor.querySelector('h1');
      if (h1) {
        delete h1.dataset.placeholderTitle;
        h1.innerHTML = '<br>';
      }
      isSyncingSplit = false;
    }
    updateStatistics();
    updateOutline();
    updateSourceFocusClasses();
    return true;
  }

  // --- Typora-Style Live Input Trigger Handlers ---

  editor.addEventListener('focus', () => {
    setActivePane('wysiwyg');
    updateStatistics();
  });

  editor.addEventListener('mousedown', () => {
    setActivePane('wysiwyg');
  });

  const maybeClearPlaceholderInWysiwyg = (target) => {
    if (!hasPlaceholderTitle) return false;
    const placeholderH1 = findSelectedPlaceholderH1(target);
    if (placeholderH1) {
      return clearPlaceholderTitleInWysiwyg(placeholderH1);
    }
    return false;
  };

  editor.addEventListener('click', (e) => {
    setActivePane('wysiwyg');
    maybeClearPlaceholderInWysiwyg(e.target);
  });

  editor.addEventListener('mouseup', (e) => {
    setActivePane('wysiwyg');
    maybeClearPlaceholderInWysiwyg(e.target);
  });

  editor.addEventListener('touchend', (e) => {
    setActivePane('wysiwyg');
    maybeClearPlaceholderInWysiwyg(e.target);
  });

  editor.addEventListener('beforeinput', (e) => {
    if (isSyncingSplit || !hasPlaceholderTitle) return;
    if (e.inputType && (e.inputType.startsWith('insert') || e.inputType.startsWith('delete'))) {
      const placeholderH1 = findSelectedPlaceholderH1(null);
      if (placeholderH1) {
        clearPlaceholderTitleInWysiwyg(placeholderH1);
        if (e.inputType.startsWith('delete')) {
          e.preventDefault();
        }
      }
    }
  });

  editor.addEventListener('input', (e) => {
    if (isSyncingSplit) return;
    setActivePane('wysiwyg');
    if (hasPlaceholderTitle) {
      const placeholderH1 = editor.querySelector('h1[data-placeholder-title="true"]');
      const stillUntitled =
        placeholderH1 &&
        (placeholderH1.textContent || '').replace(/\u00A0/g, ' ').trim() === 'Untitled';
      if (!stillUntitled) {
        hasPlaceholderTitle = false;
        editor.querySelectorAll('h1[data-placeholder-title="true"]').forEach((el) => {
          delete el.dataset.placeholderTitle;
        });
      }
    }
    isDirty = true;
    pristineRawMarkdown = null;

    // Auto-transform markdown block and inline shortcuts upon space
    if (e.inputType === 'insertText' && (e.data === ' ' || e.data === '\u00A0')) {
      if (!handleBlockTransform()) {
        handleInlineTransform();
      }
    }

    if (viewMode === 'split') {
      scheduleWysiwygToSourceSync();
    }
    updateStatistics();
    updateOutline();
    updateFocusMode();
    updateTypewriterMode();

    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }
  });

  // --- Source Mode Event Listeners ---

  if (sourceEditor) {
    sourceEditor.addEventListener('focus', () => {
      setActivePane('source');
      updateStatistics();
    });

    sourceEditor.addEventListener('mousedown', () => {
      setActivePane('source');
    });

    sourceEditor.addEventListener('beforeinput', (e) => {
      if (isSyncingSplit || !hasPlaceholderTitle) return;
      if (e.inputType && (e.inputType.startsWith('insert') || e.inputType.startsWith('delete'))) {
        if (clearPlaceholderTitleInSource() && e.inputType.startsWith('delete')) {
          e.preventDefault();
        }
      }
    });

    sourceEditor.addEventListener('input', () => {
      if (isSyncingSplit) return;
      setActivePane('source');
      if (hasPlaceholderTitle && !/^# Untitled(?=\n|$)/.test(sourceEditor.value || '')) {
        hasPlaceholderTitle = false;
      }
      handleSourceChanged();
    });

    const onSourcePointerSelect = () => {
      if (!isSourceVisible()) return;
      setActivePane('source');
      clearPlaceholderTitleInSource();
      updateStatistics();
      updateSourceFocusClasses();
      updateTypewriterMode();
    };

    const onSourceCaretMove = () => {
      if (!isSourceVisible()) return;
      setActivePane('source');
      updateStatistics();
      updateSourceFocusClasses();
      updateTypewriterMode();
    };

    sourceEditor.addEventListener('click', onSourcePointerSelect);
    sourceEditor.addEventListener('mouseup', onSourcePointerSelect);
    sourceEditor.addEventListener('touchend', onSourcePointerSelect);
    sourceEditor.addEventListener('keyup', onSourceCaretMove);
    sourceEditor.addEventListener('select', onSourceCaretMove);

    sourceEditor.addEventListener('keydown', (e) => {
      if (hasPlaceholderTitle && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') {
          if (clearPlaceholderTitleInSource() && (e.key === 'Backspace' || e.key === 'Delete')) {
            e.preventDefault();
            return;
          }
        }
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) {
          prefixSourceLines((line) => line.replace(/^(?: {1,2}|\t)/, ''));
        } else {
          const start = sourceEditor.selectionStart;
          const end = sourceEditor.selectionEnd;
          if (start === end && !sourceEditor.value.slice(start, end).includes('\n')) {
            replaceSourceRange(start, end, '  ', start + 2, start + 2);
          } else {
            prefixSourceLines((line) => `  ${line}`);
          }
        }
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === '/' && !e.shiftKey) {
          e.preventDefault();
          if (window.AndroidApp && window.AndroidApp.requestToggleSourceMode) {
            window.AndroidApp.requestToggleSourceMode();
          }
        } else if (key === '\\' && !e.shiftKey) {
          e.preventDefault();
          if (window.AndroidApp && window.AndroidApp.requestToggleSplitMode) {
            window.AndroidApp.requestToggleSplitMode();
          }
        } else if (key === 'b') {
          e.preventDefault();
          wrapSourceSelection('**', 'bold text');
        } else if (key === 'i') {
          e.preventDefault();
          wrapSourceSelection('*', 'italic text');
        } else if (e.shiftKey && key === 'x') {
          e.preventDefault();
          wrapSourceSelection('~~', 'strikethrough');
        } else if (key === 'e' && !e.shiftKey) {
          e.preventDefault();
          wrapSourceSelection('`', 'code');
        } else if (key === 'k' && !e.shiftKey) {
          e.preventDefault();
          window.editor.prepareInsertLink();
        } else if (key === 's' && !e.shiftKey) {
          e.preventDefault();
          if (window.AndroidApp && window.AndroidApp.requestSave) {
            window.AndroidApp.requestSave();
          }
        } else if (key === 'o') {
          e.preventDefault();
          if (window.AndroidApp && window.AndroidApp.requestOpen) {
            window.AndroidApp.requestOpen();
          }
        } else if (key === 'n') {
          e.preventDefault();
          if (window.AndroidApp && window.AndroidApp.requestNew) {
            window.AndroidApp.requestNew();
          }
        } else if (key === 'f') {
          e.preventDefault();
          if (window.AndroidApp && window.AndroidApp.requestFind) {
            window.AndroidApp.requestFind();
          }
        } else if (key >= '1' && key <= '6' && !e.shiftKey) {
          e.preventDefault();
          setSourceHeading(parseInt(key, 10));
        } else if (e.shiftKey && (key === '0' || e.key === ')' || e.code === 'Digit0')) {
          e.preventDefault();
          setSourceParagraph();
        }
      }
    });
  }

  function deleteTextPrefix(node, length) {
    const delRange = document.createRange();
    delRange.setStart(node, 0);
    delRange.setEnd(node, length);
    delRange.deleteContents();
    const sel = window.getSelection();
    if (sel) {
      const caret = document.createRange();
      caret.setStart(node, 0);
      caret.collapse(true);
      sel.removeAllRanges();
      sel.addRange(caret);
    }
  }

  function isAtBlockStart(node, offset) {
    const curBlock = getActiveBlock();
    if (!curBlock) return true;
    const preRange = document.createRange();
    preRange.selectNodeContents(curBlock);
    preRange.setEnd(node, offset);
    const fullPrefix = preRange.toString().replace(/\u00A0/g, ' ');
    const nodePrefix = node.nodeValue.slice(0, offset).replace(/\u00A0/g, ' ');
    return fullPrefix === nodePrefix;
  }

  function handleBlockTransform() {
    const sel = window.getSelection();
    if (!sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return false;
    if (node.parentElement && node.parentElement.closest('pre, code')) return false;

    const offset = range.startOffset;
    if (!isAtBlockStart(node, offset)) return false;

    const prefix = node.nodeValue.slice(0, offset).replace(/\u00A0/g, ' ');

    // Check heading: # .. ######
    const hMatch = prefix.match(/^(#{1,6}) $/);
    if (hMatch) {
      const level = hMatch[1].length;
      deleteTextPrefix(node, offset);
      document.execCommand('formatBlock', false, `h${level}`);
      return true;
    }

    // Check Blockquote: >
    if (/^> $/.test(prefix)) {
      deleteTextPrefix(node, offset);
      document.execCommand('formatBlock', false, 'blockquote');
      return true;
    }

    // Check Task List: - [ ] or * [ ] or + [ ]
    const taskMatch = prefix.match(/^[-\*\+] \[([ xX]?)\] $/);
    if (taskMatch) {
      const curBlock = getActiveBlock();
      if (curBlock) {
        const checked = taskMatch[1].toLowerCase() === 'x';
        const restText = node.nodeValue.slice(offset);
        const ul = document.createElement('ul');
        const li = document.createElement('li');
        li.className = `task-item${checked ? ' completed' : ''}`;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = checked;
        const span = document.createElement('span');
        span.textContent = restText || '\u00A0';
        li.appendChild(cb);
        li.appendChild(span);
        ul.appendChild(li);
        curBlock.replaceWith(ul);
        const r = document.createRange();
        r.selectNodeContents(span);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
        return true;
      }
    }

    // Check Unordered List: -, *, or +
    if (/^[-\*\+] $/.test(prefix)) {
      deleteTextPrefix(node, offset);
      document.execCommand('insertUnorderedList', false, null);
      return true;
    }

    // Check Ordered List: 1.
    if (/^1\. $/.test(prefix)) {
      deleteTextPrefix(node, offset);
      document.execCommand('insertOrderedList', false, null);
      return true;
    }

    return false;
  }

  function handleInlineTransform() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return false;
    if (node.parentElement && node.parentElement.closest('pre, code')) return false;

    const offset = range.startOffset;
    const before = node.nodeValue.slice(0, offset).replace(/\u00A0/g, ' ');
    if (!before.endsWith(' ')) return false;
    const bodyBeforeSpace = before.slice(0, -1);

    const patterns = [
      {
        regex: /`([^`\n]+)`$/,
        makeEl: (txt) => {
          const el = document.createElement('code');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /\*\*\*([^\*\s](?:[^\*\n]*[^\*\s])?)\*\*\*$/,
        makeEl: (txt) => {
          const strong = document.createElement('strong');
          const em = document.createElement('em');
          em.textContent = txt;
          strong.appendChild(em);
          return strong;
        }
      },
      {
        regex: /(?:^|[^A-Za-z0-9_])___([^_\s](?:[^_\n]*[^_\s])?)___$/,
        preserveLead: true,
        makeEl: (txt) => {
          const strong = document.createElement('strong');
          const em = document.createElement('em');
          em.textContent = txt;
          strong.appendChild(em);
          return strong;
        }
      },
      {
        regex: /\*\*([^\*\s](?:[^\*\n]*[^\*\s])?)\*\*$/,
        makeEl: (txt) => {
          const el = document.createElement('strong');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /(?:^|[^A-Za-z0-9_])__([^_\s](?:[^_\n]*[^_\s])?)__$/,
        preserveLead: true,
        makeEl: (txt) => {
          const el = document.createElement('strong');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /~~([^~\s](?:[^~\n]*[^~\s])?)~~$/,
        makeEl: (txt) => {
          const el = document.createElement('del');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /\^([^\^\s](?:[^\^\n]*[^\^\s])?)\^$/,
        makeEl: (txt) => {
          const el = document.createElement('sup');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /(?:^|[^~])~([^~\s](?:[^~\n]*[^~\s])?)~$/,
        preserveLead: true,
        makeEl: (txt) => {
          const el = document.createElement('sub');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /(?:^|[^\*])\*([^\*\s](?:[^\*\n]*[^\*\s])?)\*$/,
        preserveLead: true,
        makeEl: (txt) => {
          const el = document.createElement('em');
          el.textContent = txt;
          return el;
        }
      },
      {
        regex: /(?:^|[^A-Za-z0-9_])_([^_\s](?:[^_\n]*[^_\s])?)_$/,
        preserveLead: true,
        makeEl: (txt) => {
          const el = document.createElement('em');
          el.textContent = txt;
          return el;
        }
      }
    ];

    for (const p of patterns) {
      const m = bodyBeforeSpace.match(p.regex);
      if (!m) continue;
      let matchStart = m.index;
      if (p.preserveLead && m[0].length > 0 && !/^[*_~]/.test(m[0][0])) {
        matchStart += 1;
      }
      const formattedEl = p.makeEl(m[1]);
      const hasTextAfter = offset < node.nodeValue.length;
      const replaceRange = document.createRange();
      replaceRange.setStart(node, matchStart);
      replaceRange.setEnd(node, offset);
      replaceRange.deleteContents();

      const frag = document.createDocumentFragment();
      frag.appendChild(formattedEl);
      const trailingText = hasTextAfter ? ' ' : '\u00A0';
      const spaceNode = document.createTextNode(trailingText);
      frag.appendChild(spaceNode);
      replaceRange.insertNode(frag);

      const caret = document.createRange();
      caret.setStart(spaceNode, 1);
      caret.collapse(true);
      sel.removeAllRanges();
      sel.addRange(caret);
      return true;
    }

    return false;
  }

  // Handle Enter, Backspace, Tab in lists
  editor.addEventListener('keydown', (e) => {
    if (hasPlaceholderTitle && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') {
        const curBlock = getActiveBlock();
        if (curBlock && curBlock.tagName && curBlock.tagName.toLowerCase() === 'h1' && curBlock.dataset.placeholderTitle === 'true') {
          clearPlaceholderTitleInWysiwyg(curBlock);
          if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            return;
          }
        }
      }
    }

    // List indentation via Tab / Shift+Tab
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        document.execCommand('outdent', false, null);
      } else {
        document.execCommand('indent', false, null);
      }
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
      return;
    }

    // Enter in pre block should insert newline, not break out;
    // Enter on a horizontal rule line (---, ***, ___, -----------) converts it to <hr>
    if (e.key === 'Enter') {
      const sel = window.getSelection();
      if (sel.rangeCount) {
        const node = sel.getRangeAt(0).startContainer;
        const pre = node.parentElement ? node.parentElement.closest('pre') : null;
        if (pre) {
          e.preventDefault();
          document.execCommand('insertLineBreak');
          return;
        }
        if (!e.shiftKey) {
          const curBlock = getActiveBlock();
          if (curBlock && /^(p|div)$/i.test(curBlock.tagName)) {
            const rawText = (curBlock.textContent || '').replace(/\u00A0/g, ' ');
            if (isHorizontalRule(rawText)) {
              e.preventDefault();
              const hr = document.createElement('hr');
              const nextP = document.createElement('p');
              nextP.innerHTML = '<br>';
              curBlock.replaceWith(hr, nextP);
              const caret = document.createRange();
              caret.setStart(nextP, 0);
              caret.collapse(true);
              sel.removeAllRanges();
              sel.addRange(caret);
              isDirty = true;
              pristineRawMarkdown = null;
              if (viewMode === 'split') scheduleWysiwygToSourceSync();
              updateStatistics();
              updateOutline();
              updateFocusMode();
              if (window.AndroidApp && window.AndroidApp.onContentChanged) {
                window.AndroidApp.onContentChanged();
              }
              return;
            }
          }
        }
      }
    }

    // Desktop Keyboard Shortcuts
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === '/' && !e.shiftKey) {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestToggleSourceMode) {
          window.AndroidApp.requestToggleSourceMode();
        }
      } else if (key === '\\' && !e.shiftKey) {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestToggleSplitMode) {
          window.AndroidApp.requestToggleSplitMode();
        }
      } else if (key === 'b') {
        e.preventDefault();
        document.execCommand('bold', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === 'i') {
        e.preventDefault();
        document.execCommand('italic', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (e.shiftKey && key === 'x') {
        e.preventDefault();
        document.execCommand('strikeThrough', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === 'e' && !e.shiftKey) {
        e.preventDefault();
        window.editor.toggleInlineCode();
      } else if (key === 'k' && !e.shiftKey) {
        e.preventDefault();
        window.editor.prepareInsertLink();
      } else if (key === 's') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestSave) {
          window.AndroidApp.requestSave();
        }
      } else if (key === 'o') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestOpen) {
          window.AndroidApp.requestOpen();
        }
      } else if (key === 'n') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestNew) {
          window.AndroidApp.requestNew();
        }
      } else if (key === 'f') {
        e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.requestFind) {
          window.AndroidApp.requestFind();
        }
      } else if (key === '1') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h1');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === '2') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h2');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === '3') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h3');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === '4') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h4');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === '5') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h5');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (key === '6' && !e.shiftKey) {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h6');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      } else if (e.shiftKey && (key === '0' || e.key === ')' || e.code === 'Digit0')) {
        e.preventDefault();
        setParagraph();
      }
    }
  });

  // Font size / zoom shortcuts anywhere inside the editor iframe
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd') {
      e.preventDefault();
      if (window.AndroidApp && window.AndroidApp.requestZoomIn) {
        window.AndroidApp.requestZoomIn();
      }
    } else if (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      if (window.AndroidApp && window.AndroidApp.requestZoomOut) {
        window.AndroidApp.requestZoomOut();
      }
    } else if (!e.shiftKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0')) {
      e.preventDefault();
      if (window.AndroidApp && window.AndroidApp.requestZoomReset) {
        window.AndroidApp.requestZoomReset();
      }
    }
  });

  // Task list checkbox toggling
  editor.addEventListener('change', (e) => {
    if (e.target.matches('input[type="checkbox"]')) {
      const li = e.target.closest('li.task-item');
      if (li) {
        if (e.target.checked) {
          li.classList.add('completed');
        } else {
          li.classList.remove('completed');
        }
        isDirty = true;
        pristineRawMarkdown = null;
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
        if (window.AndroidApp && window.AndroidApp.onContentChanged) {
          window.AndroidApp.onContentChanged();
        }
      }
    }
  });

  document.addEventListener('selectionchange', () => {
    updateStatistics();
    updateFocusMode();
    updateTypewriterMode();
  });

  function unwrapElement(el) {
    if (!el || !el.parentNode || el === editor) return;
    const parent = el.parentNode;
    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el);
    }
    parent.removeChild(el);
  }

  function setParagraph() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    // 1. If text is selected, clear inline formatting (bold, italic, strike, links, code, mark, styles)
    if (!sel.isCollapsed) {
      document.execCommand('removeFormat', false, null);
      document.execCommand('unlink', false, null);

      const range = sel.getRangeAt(0);
      const isInlineCodeOrMark = (el) => {
        if (!el || el === editor || el.nodeType !== Node.ELEMENT_NODE) return false;
        const t = el.tagName.toLowerCase();
        if (t === 'code' && el.parentElement && el.parentElement.tagName.toLowerCase() === 'pre') {
          return false;
        }
        return t === 'code' || t === 'mark';
      };

      // Unwrap any enclosing inline <code> or <mark>
      let anc = range.commonAncestorContainer;
      if (anc.nodeType === Node.TEXT_NODE) anc = anc.parentElement;
      const toUnwrap = [];
      while (anc && anc !== editor) {
        if (isInlineCodeOrMark(anc)) toUnwrap.push(anc);
        anc = anc.parentElement;
      }

      // Also unwrap any <code> or <mark> inside the selection
      const root = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
      if (root) {
        Array.from(root.querySelectorAll('code, mark')).forEach((el) => {
          if (isInlineCodeOrMark(el) && range.intersectsNode(el) && !toUnwrap.includes(el)) {
            toUnwrap.push(el);
          }
        });
      }

      toUnwrap.forEach(unwrapElement);
    }

    // 2. If inside a list item or blockquote, lift cleanly back to a normal paragraph
    const selNow = window.getSelection();
    if (selNow && selNow.rangeCount > 0) {
      const node = selNow.getRangeAt(0).startContainer;
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;

      const li = el ? el.closest('li') : null;
      if (li && editor.contains(li)) {
        if (li.classList.contains('task-item')) {
          const span = li.querySelector('span');
          const p = document.createElement('p');
          p.textContent = (span ? span.textContent : li.textContent) || '';
          const ul = li.parentElement;
          if (ul && ul.children.length === 1) {
            ul.replaceWith(p);
          } else if (ul) {
            li.remove();
            ul.insertAdjacentElement('afterend', p);
          }
          const r = document.createRange();
          r.selectNodeContents(p);
          r.collapse(false);
          selNow.removeAllRanges();
          selNow.addRange(r);
        } else {
          const list = li.closest('ul, ol');
          if (list) {
            document.execCommand(list.tagName.toLowerCase() === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false, null);
          }
        }
      }

      const bq = el ? el.closest('blockquote') : null;
      if (bq && editor.contains(bq)) {
        unwrapElement(bq);
      }
    }

    // 3. Convert active block(s) (h1..h6, etc.) to a normal <p>
    document.execCommand('formatBlock', false, 'p');

    // Clean up any stray inline-style <span> that Chromium's execCommand injects when un-listing
    const activeBlock = getActiveBlock();
    if (activeBlock && activeBlock.tagName && activeBlock.tagName.toLowerCase() === 'p') {
      Array.from(activeBlock.querySelectorAll('span[style]')).forEach(unwrapElement);
    }

    isDirty = true;
    pristineRawMarkdown = null;
    if (viewMode === 'split') scheduleWysiwygToSourceSync();
    updateStatistics();
    updateOutline();
    updateFocusMode();
    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }
  }

  // --- Side-by-Side Split Divider Drag & Proportional Scroll Sync ---

  if (splitDivider && editorWrapper) {
    let isDraggingSplit = false;
    let splitPct = 50;

    const applySplitPct = (pct) => {
      splitPct = Math.max(20, Math.min(80, pct));
      document.documentElement.style.setProperty('--split-left-pct', `${splitPct.toFixed(2)}%`);
    };

    const onPointerMove = (e) => {
      if (!isDraggingSplit) return;
      const rect = editorWrapper.getBoundingClientRect();
      const isStacked = window.innerWidth <= 640;
      if (isStacked && rect.height > 0) {
        applySplitPct(((e.clientY - rect.top) / rect.height) * 100);
      } else if (rect.width > 0) {
        applySplitPct(((e.clientX - rect.left) / rect.width) * 100);
      }
    };

    const stopDrag = () => {
      if (!isDraggingSplit) return;
      isDraggingSplit = false;
      splitDivider.classList.remove('dragging');
      document.body.classList.remove('resizing-split');
    };

    splitDivider.addEventListener('pointerdown', (e) => {
      if (viewMode !== 'split') return;
      e.preventDefault();
      isDraggingSplit = true;
      splitDivider.classList.add('dragging');
      document.body.classList.add('resizing-split');
      if (splitDivider.setPointerCapture) {
        try { splitDivider.setPointerCapture(e.pointerId); } catch {}
      }
    });

    splitDivider.addEventListener('pointermove', onPointerMove);
    splitDivider.addEventListener('pointerup', stopDrag);
    splitDivider.addEventListener('pointercancel', stopDrag);
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', stopDrag);

    splitDivider.addEventListener('dblclick', () => {
      applySplitPct(50);
    });

    splitDivider.addEventListener('keydown', (e) => {
      if (viewMode !== 'split') return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        applySplitPct(splitPct - 2);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        applySplitPct(splitPct + 2);
      } else if (e.key === 'Home') {
        e.preventDefault();
        applySplitPct(50);
      }
    });
  }

  if (sourcePane && wysiwygPane) {
    const syncPaneScroll = (fromPane, toPane, lockName) => {
      if (viewMode !== 'split') return;
      if (splitScrollLock && splitScrollLock !== lockName) return;
      splitScrollLock = lockName;
      clearTimeout(splitScrollLockTimer);
      const fromMax = fromPane.scrollHeight - fromPane.clientHeight;
      const toMax = toPane.scrollHeight - toPane.clientHeight;
      if (fromMax > 0 && toMax > 0) {
        const ratio = fromPane.scrollTop / fromMax;
        toPane.scrollTop = Math.round(ratio * toMax);
      }
      splitScrollLockTimer = setTimeout(() => {
        splitScrollLock = null;
      }, 60);
    };

    sourcePane.addEventListener('scroll', () => syncPaneScroll(sourcePane, wysiwygPane, 'source'));
    wysiwygPane.addEventListener('scroll', () => syncPaneScroll(wysiwygPane, sourcePane, 'wysiwyg'));
  }

  // --- Public API for Android WebView Bridge ---

  window.editor = {
    // Set Markdown content
    setContent: function (markdown, options = {}) {
      if (splitSourceToWysiwygTimer) { clearTimeout(splitSourceToWysiwygTimer); splitSourceToWysiwygTimer = null; }
      if (splitWysiwygToSourceTimer) { clearTimeout(splitWysiwygToSourceTimer); splitWysiwygToSourceTimer = null; }
      const normalized = (markdown || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
      pristineRawMarkdown = normalized;
      hasPlaceholderTitle = !!(options && options.placeholderTitle);
      if (isSourceVisible() && sourceEditor) {
        sourceEditor.value = normalized;
        sourceFindMatches = [];
        sourceFindIndex = -1;
        if (sourceFindQuery) recomputeSourceFindMatches();
        renderSourceHighlight();
      }
      if (isWysiwygVisible()) {
        editor.innerHTML = markdownToHtml(normalized);
        markPlaceholderTitleHeading();
        hydrateLocalImages();
      }
      isDirty = false;
      updateStatistics();
      updateOutline();
      updateFocusMode();
    },

    hasPlaceholderTitle: function () {
      return hasPlaceholderTitle;
    },

    selectPlaceholderTitle: function () {
      return selectPlaceholderTitle();
    },

    refreshLocalImages: function () {
      hydrateLocalImages();
    },

    // Get current Markdown content
    getContent: function () {
      flushSplitSync();
      if (!isDirty && pristineRawMarkdown !== null) {
        return pristineRawMarkdown;
      }
      if (viewMode === 'source' && sourceEditor) {
        return sourceEditor.value;
      }
      if (viewMode === 'split' && sourceEditor) {
        return lastActivePane === 'wysiwyg' ? htmlToMarkdown() : sourceEditor.value;
      }
      return htmlToMarkdown();
    },

    // Render current document as HTML (used by Export HTML / PDF even in Source Mode)
    getRenderedHtml: function () {
      flushSplitSync();
      if (viewMode === 'source' && sourceEditor) {
        return markdownToHtml(sourceEditor.value);
      }
      return editor.innerHTML;
    },

    markdownToHtml: function (md) {
      return markdownToHtml(md);
    },

    isSourceMode: function () {
      return viewMode === 'source';
    },

    getViewMode: function () {
      return viewMode;
    },

    getActivePane: function () {
      return isSourceActive() ? 'source' : 'wysiwyg';
    },

    setViewMode: function (mode) {
      const nextMode = mode === 'source' ? 'source' : (mode === 'split' ? 'split' : 'wysiwyg');
      if (nextMode === viewMode) return;

      flushSplitSync();
      const wasDirty = isDirty;

      let md = '';
      if (!isDirty && pristineRawMarkdown !== null) {
        md = pristineRawMarkdown;
      } else if (viewMode === 'source' && sourceEditor) {
        md = sourceEditor.value;
      } else if (viewMode === 'split' && sourceEditor) {
        md = lastActivePane === 'wysiwyg' ? htmlToMarkdown() : sourceEditor.value;
      } else {
        md = htmlToMarkdown();
      }

      viewMode = nextMode;
      sourceModeEnabled = nextMode === 'source';

      const srcHost = sourcePane || sourceContainer;
      const wysHost = wysiwygPane || editor;

      if (srcHost) {
        const showSrc = isSourceVisible();
        setClass(srcHost, 'hidden', !showSrc);
        srcHost.setAttribute('aria-hidden', showSrc ? 'false' : 'true');
      }
      if (wysHost) {
        const showWys = isWysiwygVisible();
        setClass(wysHost, 'hidden', !showWys);
        wysHost.setAttribute('aria-hidden', showWys ? 'false' : 'true');
      }
      if (splitDivider) {
        setClass(splitDivider, 'hidden', nextMode !== 'split');
      }

      setClass(document.body, 'source-mode', nextMode === 'source');
      setClass(document.body, 'split-mode', nextMode === 'split');

      if (isSourceVisible() && sourceEditor) {
        sourceEditor.value = md;
        sourceEditor.setSelectionRange(0, 0);
        sourceFindMatches = [];
        sourceFindIndex = -1;
        if (sourceFindQuery) recomputeSourceFindMatches();
        renderSourceHighlight();
      }

      if (isWysiwygVisible()) {
        editor.innerHTML = markdownToHtml(md);
        markPlaceholderTitleHeading();
        hydrateLocalImages();
      }

      if (!wasDirty) {
        pristineRawMarkdown = md;
      }

      setActivePane(nextMode === 'wysiwyg' ? 'wysiwyg' : 'source');

      isDirty = wasDirty;
      updateStatistics();
      updateOutline();
      updateFocusMode();
      window.editor.focus();
    },

    setSourceMode: function (enabled) {
      this.setViewMode(enabled ? 'source' : 'wysiwyg');
    },

    focus: function () {
      if (isSourceActive() && sourceEditor) {
        sourceEditor.focus();
      } else {
        editor.focus();
      }
    },

    // Formatting commands
    toggleBold: () => {
      if (isSourceActive()) {
        wrapSourceSelection('**', 'bold text');
      } else {
        document.execCommand('bold', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      }
    },
    toggleItalic: () => {
      if (isSourceActive()) {
        wrapSourceSelection('*', 'italic text');
      } else {
        document.execCommand('italic', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      }
    },
    toggleStrike: () => {
      if (isSourceActive()) {
        wrapSourceSelection('~~', 'strikethrough');
      } else {
        document.execCommand('strikeThrough', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      }
    },
    toggleInlineCode: () => {
      if (isSourceActive()) {
        wrapSourceSelection('`', 'code');
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      const containerEl = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
      const existingCode = containerEl ? containerEl.closest('code') : null;
      if (existingCode && (!existingCode.parentElement || existingCode.parentElement.tagName.toLowerCase() !== 'pre')) {
        unwrapElement(existingCode);
      } else {
        const text = sel.isCollapsed ? 'code' : sel.toString();
        const codeEl = document.createElement('code');
        codeEl.textContent = text;
        range.deleteContents();
        range.insertNode(codeEl);
        const afterRange = document.createRange();
        if (sel.isCollapsed) {
          afterRange.selectNodeContents(codeEl);
        } else {
          afterRange.setStartAfter(codeEl);
          afterRange.collapse(true);
        }
        sel.removeAllRanges();
        sel.addRange(afterRange);
      }
      isDirty = true;
      pristineRawMarkdown = null;
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
      updateStatistics();
      if (window.AndroidApp && window.AndroidApp.onContentChanged) {
        window.AndroidApp.onContentChanged();
      }
    },
    setParagraph: () => isSourceActive() ? setSourceParagraph() : setParagraph(),
    setHeading: (level) => {
      if (isSourceActive()) {
        if (level === 0) setSourceParagraph();
        else setSourceHeading(level);
      } else {
        if (level === 0) setParagraph();
        else {
          document.execCommand('formatBlock', false, `h${level}`);
          if (viewMode === 'split') scheduleWysiwygToSourceSync();
        }
      }
    },
    insertBulletList: () => {
      if (isSourceActive()) {
        prefixSourceLines((line) => /^\s*[-\*\+]\s+/.test(line) ? line.replace(/^\s*[-\*\+]\s+/, '') : `- ${line}`);
      } else {
        document.execCommand('insertUnorderedList', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      }
    },
    insertNumberedList: () => {
      if (isSourceActive()) {
        prefixSourceLines((line, idx) => /^\s*\d+\.\s+/.test(line) ? line.replace(/^\s*\d+\.\s+/, '') : `${idx + 1}. ${line}`);
      } else {
        document.execCommand('insertOrderedList', false, null);
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      }
    },
    insertQuote: () => {
      if (isSourceActive()) {
        prefixSourceLines((line) => /^\s*>\s?/.test(line) ? line.replace(/^\s*>\s?/, '') : `> ${line}`);
      } else {
        document.execCommand('formatBlock', false, 'blockquote');
        if (viewMode === 'split') scheduleWysiwygToSourceSync();
      }
    },
    insertHorizontalRule: () => {
      if (isSourceActive()) {
        insertSourceBlock('---');
        return;
      }
      const curBlock = getActiveBlock();
      const hr = document.createElement('hr');
      const nextP = document.createElement('p');
      nextP.innerHTML = '<br>';
      if (curBlock && curBlock.parentNode === editor) {
        const isEmptyBlock = !(curBlock.textContent || '').replace(/\u00A0/g, ' ').trim();
        if (isEmptyBlock && /^(p|div)$/i.test(curBlock.tagName)) {
          curBlock.replaceWith(hr, nextP);
        } else {
          curBlock.insertAdjacentElement('afterend', hr);
          hr.insertAdjacentElement('afterend', nextP);
        }
      } else {
        editor.appendChild(hr);
        editor.appendChild(nextP);
      }
      const sel = window.getSelection();
      if (sel) {
        const caret = document.createRange();
        caret.setStart(nextP, 0);
        caret.collapse(true);
        sel.removeAllRanges();
        sel.addRange(caret);
      }
      isDirty = true;
      pristineRawMarkdown = null;
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
      updateStatistics();
      updateOutline();
      updateFocusMode();
      if (window.AndroidApp && window.AndroidApp.onContentChanged) {
        window.AndroidApp.onContentChanged();
      }
    },
    undo: () => {
      if (isSourceActive() && sourceEditor) sourceEditor.focus();
      document.execCommand('undo', false, null);
      if (isSourceActive()) {
        renderSourceHighlight();
        if (viewMode === 'split') scheduleSourceToWysiwygSync();
      } else if (viewMode === 'split') {
        scheduleWysiwygToSourceSync();
      }
    },
    redo: () => {
      if (isSourceActive() && sourceEditor) sourceEditor.focus();
      document.execCommand('redo', false, null);
      if (isSourceActive()) {
        renderSourceHighlight();
        if (viewMode === 'split') scheduleSourceToWysiwygSync();
      } else if (viewMode === 'split') {
        scheduleWysiwygToSourceSync();
      }
    },

    insertTaskList: function () {
      if (isSourceActive()) {
        prefixSourceLines((line) => /^\s*[-\*\+]\s+\[[ xX]\]\s+/.test(line) ? line.replace(/^\s*[-\*\+]\s+\[[ xX]\]\s+/, '') : `- [ ] ${line || 'Task item'}`);
        return;
      }
      const html = '<ul><li class="task-item"><input type="checkbox"><span>Task item</span></li></ul>';
      document.execCommand('insertHTML', false, html);
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
    },

    insertCodeBlock: function (lang = 'javascript') {
      if (isSourceActive()) {
        const snippet = `\`\`\`${lang}\n// Write code here\n\`\`\``;
        insertSourceBlock(snippet, lang.length + 4, lang.length + 4 + '// Write code here'.length);
        return;
      }
      const html = `<pre data-lang="${lang}"><div class="code-header"><span>${lang}</span></div><code>// Write code here\n</code></pre><p><br></p>`;
      document.execCommand('insertHTML', false, html);
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
    },

    insertTable: function (rows = 3, cols = 3) {
      if (isSourceActive()) {
        const header = '| ' + Array.from({ length: cols }, (_, c) => `Header ${c + 1}`).join(' | ') + ' |';
        const sep = '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |';
        const body = Array.from({ length: Math.max(1, rows - 1) }, (_, r) =>
          '| ' + Array.from({ length: cols }, (_, c) => `Cell ${r + 1},${c + 1}`).join(' | ') + ' |'
        ).join('\n');
        insertSourceBlock(`${header}\n${sep}\n${body}`);
        return;
      }
      let tHtml = '<table><thead><tr>';
      for (let c = 1; c <= cols; c++) {
        tHtml += `<th>Header ${c}</th>`;
      }
      tHtml += '</tr></thead><tbody>';
      for (let r = 1; r < rows; r++) {
        tHtml += '<tr>';
        for (let c = 1; c <= cols; c++) {
          tHtml += `<td>Cell ${r},${c}</td>`;
        }
        tHtml += '</tr>';
      }
      tHtml += '</tbody></table><p><br></p>';
      document.execCommand('insertHTML', false, tHtml);
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
    },

    insertMathBlock: function (formula = 'E = mc^2') {
      if (isSourceActive()) {
        const snippet = `$$\n${formula}\n$$`;
        insertSourceBlock(snippet, 3, 3 + formula.length);
        return;
      }
      const html = `<div class="math-block" data-math="${escapeHtml(formula)}">\\[${escapeHtml(formula)}\\]</div><p><br></p>`;
      document.execCommand('insertHTML', false, html);
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
    },

    prepareInsertLink: function () {
      if (isSourceActive() && sourceEditor) {
        savedSourceSelection = {
          start: sourceEditor.selectionStart,
          end: sourceEditor.selectionEnd
        };
        const selectedText = sourceEditor.value.slice(savedSourceSelection.start, savedSourceSelection.end).trim();
        if (window.AndroidApp && window.AndroidApp.requestInsertLink) {
          window.AndroidApp.requestInsertLink(selectedText);
        } else {
          const url = prompt('Enter URL:', 'https://');
          if (url) {
            window.editor.insertLink(url, selectedText || url);
          }
        }
        return;
      }
      saveSelection();
      const sel = window.getSelection();
      const selectedText = (sel && sel.rangeCount > 0) ? sel.toString().trim() : '';
      if (window.AndroidApp && window.AndroidApp.requestInsertLink) {
        window.AndroidApp.requestInsertLink(selectedText);
      } else {
        const url = prompt('Enter URL:', 'https://');
        if (url) {
          window.editor.insertLink(url, selectedText || url);
        }
      }
    },

    insertLink: function (url, text, title = '') {
      if (!url) {
        this.prepareInsertLink();
        return;
      }
      const cleanTitle = (title || '').trim();
      if (isSourceActive() && sourceEditor) {
        const start = savedSourceSelection ? savedSourceSelection.start : sourceEditor.selectionStart;
        const end = savedSourceSelection ? savedSourceSelection.end : sourceEditor.selectionEnd;
        const selected = sourceEditor.value.slice(start, end).trim();
        const displayText = text || selected || url;
        const safeTitle = cleanTitle.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const mdLink = cleanTitle
          ? `[${displayText}](${url} "${safeTitle}")`
          : `[${displayText}](${url})`;
        savedSourceSelection = null;
        replaceSourceRange(start, end, mdLink, start + mdLink.length, start + mdLink.length);
        return;
      }
      restoreSelection();
      if (!text) {
        const sel = window.getSelection();
        text = (sel && sel.rangeCount > 0) ? sel.toString().trim() : '';
      }
      const displayText = text || url;
      const titleAttr = cleanTitle ? ` title="${escapeHtml(cleanTitle)}"` : '';
      const targetAttr = url.startsWith('#') ? '' : ' target="_blank"';
      document.execCommand('insertHTML', false, `<a href="${escapeHtml(url)}"${titleAttr}${targetAttr}>${escapeHtml(displayText)}</a>&nbsp;`);
      isDirty = true;
      pristineRawMarkdown = null;
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
      if (window.AndroidApp && window.AndroidApp.onContentChanged) {
        window.AndroidApp.onContentChanged();
      }
    },

    prepareInsertImage: function () {
      if (isSourceActive() && sourceEditor) {
        savedSourceSelection = {
          start: sourceEditor.selectionStart,
          end: sourceEditor.selectionEnd
        };
        const selectedText = sourceEditor.value.slice(savedSourceSelection.start, savedSourceSelection.end).trim();
        if (window.AndroidApp && window.AndroidApp.requestInsertImage) {
          window.AndroidApp.requestInsertImage(selectedText);
        } else {
          const src = prompt('Enter Image URL or local path:', 'https://');
          if (src) {
            window.editor.insertImage(src, selectedText);
          }
        }
        return;
      }
      saveSelection();
      const sel = window.getSelection();
      const selectedText = (sel && sel.rangeCount > 0) ? sel.toString().trim() : '';
      if (window.AndroidApp && window.AndroidApp.requestInsertImage) {
        window.AndroidApp.requestInsertImage(selectedText);
      } else {
        const src = prompt('Enter Image URL or local path:', 'https://');
        if (src) {
          window.editor.insertImage(src, selectedText);
        }
      }
    },

    insertImage: function (src, alt = '', title = '') {
      if (!src) {
        this.prepareInsertImage();
        return;
      }
      const cleanSrc = src.trim();
      const cleanAlt = (alt || '').trim();
      const cleanTitle = (title || '').trim();
      if (isSourceActive() && sourceEditor) {
        const start = savedSourceSelection ? savedSourceSelection.start : sourceEditor.selectionStart;
        const end = savedSourceSelection ? savedSourceSelection.end : sourceEditor.selectionEnd;
        const safeTitle = cleanTitle.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const mdImg = cleanTitle
          ? `![${cleanAlt}](${cleanSrc} "${safeTitle}")`
          : `![${cleanAlt}](${cleanSrc})`;
        savedSourceSelection = null;
        replaceSourceRange(start, end, mdImg, start + mdImg.length, start + mdImg.length);
        return;
      }
      restoreSelection();
      const titleAttr = cleanTitle ? ` title="${escapeHtml(cleanTitle)}"` : '';
      document.execCommand(
        'insertHTML',
        false,
        `<img src="${escapeHtml(cleanSrc)}" data-src="${escapeHtml(cleanSrc)}" alt="${escapeHtml(cleanAlt)}"${titleAttr}>`
      );
      hydrateLocalImages();
      isDirty = true;
      pristineRawMarkdown = null;
      if (viewMode === 'split') scheduleWysiwygToSourceSync();
      if (window.AndroidApp && window.AndroidApp.onContentChanged) {
        window.AndroidApp.onContentChanged();
      }
    },

    // Outline navigation
    scrollToHeading: function (id) {
      if (isSourceVisible() && sourceEditor && id && id.startsWith('src-line-')) {
        const targetLine = parseInt(id.slice('src-line-'.length), 10);
        const lines = (sourceEditor.value || '').split('\n');
        let charOffset = 0;
        for (let i = 0; i < Math.min(targetLine, lines.length); i++) {
          charOffset += lines[i].length + 1;
        }
        sourceEditor.focus();
        sourceEditor.setSelectionRange(charOffset, charOffset);
        updateStatistics();
        updateSourceFocusClasses();
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          el.style.backgroundColor = 'var(--source-selection-bg)';
          setTimeout(() => {
            el.style.backgroundColor = '';
          }, 1200);
        }
        if (viewMode === 'split' && targetLine >= 0 && targetLine < lines.length) {
          const hMatch = lines[targetLine].match(/^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+\s*)?$/);
          if (hMatch) {
            const wantSlug = slugifyHeading(hMatch[1].replace(/\s*\{#[A-Za-z0-9_-]+\}\s*$/, ''));
            const inlineMatch = hMatch[1].match(/\{#([A-Za-z0-9_-]+)\}\s*$/);
            const wysTarget =
              (inlineMatch && document.getElementById(inlineMatch[1])) ||
              (wantSlug && document.getElementById(wantSlug));
            if (wysTarget) {
              wysTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
        }
        return;
      }
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.style.backgroundColor = 'var(--selection-bg)';
        setTimeout(() => {
          el.style.backgroundColor = '';
        }, 1200);
        if (viewMode === 'split' && sourceEditor) {
          const slug = id;
          const lines = (sourceEditor.value || '').split('\n');
          for (let idx = 0; idx < lines.length; idx++) {
            if (parseStandaloneAnchorLine(lines[idx]) === slug) {
              const srcLine = document.getElementById(`src-line-${idx}`);
              if (srcLine) srcLine.scrollIntoView({ behavior: 'smooth', block: 'start' });
              break;
            }
            const hm = lines[idx].match(/^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+\s*)?$/);
            if (hm && slugifyHeading(hm[1].replace(/\s*\{#[A-Za-z0-9_-]+\}\s*$/, '')) === slug.toLowerCase()) {
              const srcLine = document.getElementById(`src-line-${idx}`);
              if (srcLine) srcLine.scrollIntoView({ behavior: 'smooth', block: 'start' });
              break;
            }
          }
        }
      }
    },

    scrollToAnchor: function (anchorId) {
      const targetId = String(anchorId || '').replace(/^#/, '').trim();
      if (!targetId) return false;
      let jumped = false;

      if (isSourceVisible() && sourceEditor) {
        const lines = (sourceEditor.value || '').split('\n');
        let foundLine = -1;
        for (let idx = 0; idx < lines.length; idx++) {
          if (parseStandaloneAnchorLine(lines[idx]) === targetId) {
            foundLine = idx;
            break;
          }
          const hMatch = lines[idx].match(/^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+\s*)?$/);
          if (hMatch) {
            const inlineMatch = hMatch[1].match(/\{#([A-Za-z0-9_-]+)\}\s*$/);
            if ((inlineMatch && inlineMatch[1] === targetId) || slugifyHeading(hMatch[1]) === targetId.toLowerCase()) {
              foundLine = idx;
              break;
            }
          }
        }
        if (foundLine !== -1) {
          if (viewMode === 'source') {
            this.scrollToHeading(`src-line-${foundLine}`);
            return true;
          }
          const srcLineEl = document.getElementById(`src-line-${foundLine}`);
          if (srcLineEl) srcLineEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          jumped = true;
        }
        if (viewMode === 'source') return false;
      }

      let el = document.getElementById(targetId);
      if (!el) {
        const want = targetId.toLowerCase();
        const headings = editor.querySelectorAll('h1, h2, h3, h4, h5, h6');
        for (const h of headings) {
          if (slugifyHeading(h.textContent) === want) {
            el = h;
            break;
          }
        }
      }
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.style.backgroundColor = 'var(--selection-bg)';
        setTimeout(() => {
          el.style.backgroundColor = '';
        }, 1200);
        return true;
      }
      return jumped;
    },

    // Appearance / Themes
    setTheme: function (themeName) {
      document.body.setAttribute('data-theme', themeName);
      if (!String(themeName || '').startsWith('custom-')) {
        const existing = document.getElementById('typecraft-custom-theme');
        if (existing) existing.remove();
      }
    },

    setCustomThemeCss: function (cssText, base) {
      const effectiveBase = base === 'dark' ? 'custom-dark' : 'custom-light';
      document.body.setAttribute('data-theme', effectiveBase);
      let styleEl = document.getElementById('typecraft-custom-theme');
      if (!cssText) {
        if (styleEl) styleEl.remove();
        return;
      }
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'typecraft-custom-theme';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = cssText;
    },

    setFont: function (fontName) {
      document.body.setAttribute('data-font', fontName);
    },

    setFontSize: function (px) {
      const clamped = Math.max(12, Math.min(32, Math.round(Number(px) || 17)));
      document.documentElement.style.setProperty('--font-size', `${clamped}px`);
    },

    setFocusMode: function (enabled) {
      focusModeEnabled = enabled;
      if (enabled) {
        document.body.classList.add('focus-mode');
        updateFocusMode();
      } else {
        document.body.classList.remove('focus-mode');
        editor.querySelectorAll('.focus-active').forEach(el => el.classList.remove('focus-active'));
        if (sourceHighlight) {
          sourceHighlight.querySelectorAll('.src-line').forEach(el => el.classList.add('focus-active'));
        }
      }
    },

    setTypewriterMode: function (enabled) {
      typewriterModeEnabled = enabled;
      if (enabled) updateTypewriterMode();
    },

    // Find in page
    find: function (query, forward = true) {
      if (!query) {
        this.clearFind();
        return { count: 0, current: 0 };
      }

      if (isSourceActive() && sourceEditor) {
        const isNewQuery = query.toLowerCase() !== sourceFindQuery.toLowerCase();
        sourceFindQuery = query;
        recomputeSourceFindMatches();
        if (sourceFindMatches.length === 0) {
          renderSourceHighlight();
          return { found: false, count: 0, current: 0 };
        }
        if (isNewQuery || sourceFindIndex < 0) {
          sourceFindIndex = forward ? 0 : sourceFindMatches.length - 1;
        } else {
          sourceFindIndex = forward
            ? (sourceFindIndex + 1) % sourceFindMatches.length
            : (sourceFindIndex - 1 + sourceFindMatches.length) % sourceFindMatches.length;
        }
        const match = sourceFindMatches[sourceFindIndex];
        renderSourceHighlight();
        sourceEditor.setSelectionRange(match.start, match.end);
        scrollSourceToActiveMatch();
        updateStatistics();
        return { found: true, count: sourceFindMatches.length, current: sourceFindIndex + 1 };
      }

      // Built-in window.find for WYSIWYG
      const found = window.find(query, false, !forward, true, false, true, false);
      return { found: found };
    },

    clearFind: function () {
      if (isSourceVisible()) {
        sourceFindQuery = '';
        sourceFindMatches = [];
        sourceFindIndex = -1;
        renderSourceHighlight();
      }
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
    }
  };

  // Initial stats
  updateStatistics();
  updateOutline();
})();
