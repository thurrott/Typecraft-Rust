// Typecraft Core Editor Engine
(function () {
  'use strict';

  const editor = document.getElementById('editor');
  const sourceContainer = document.getElementById('source-container');
  const sourceHighlight = document.getElementById('source-highlight');
  const sourceEditor = document.getElementById('source-editor');
  let isDirty = false;
  let focusModeEnabled = false;
  let typewriterModeEnabled = false;
  let sourceModeEnabled = false;
  let pristineRawMarkdown = null;
  let headingIdCounter = 0;
  let searchMatches = [];
  let currentSearchIndex = -1;
  let sourceFindQuery = '';
  let sourceFindMatches = [];
  let sourceFindIndex = -1;
  let savedRange = null;
  let savedSourceSelection = null;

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

  // --- Plain-Text Markdown Syntax Highlighter ---

  function highlightInlineMarkdown(raw, isTableRow = false) {
    let out = '';
    let i = 0;
    const len = raw.length;

    while (i < len) {
      const ch = raw[i];

      // Escaped character: \*
      if (ch === '\\' && i + 1 < len) {
        out += `<span class="syn-punct">\\</span>${escapeHtml(raw[i + 1])}`;
        i += 2;
        continue;
      }

      // Table pipe delimiter
      if (isTableRow && ch === '|') {
        out += '<span class="syn-punct">|</span>';
        i++;
        continue;
      }

      // Inline code: `code`
      if (ch === '`') {
        const close = raw.indexOf('`', i + 1);
        if (close !== -1 && close > i + 1) {
          out += `<span class="syn-punct">\`</span><span class="syn-code">${escapeHtml(raw.slice(i + 1, close))}</span><span class="syn-punct">\`</span>`;
          i = close + 1;
          continue;
        }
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

      // Image or Link: ![alt](url) or [text](url)
      if ((ch === '!' && raw[i + 1] === '[') || ch === '[') {
        const isImg = ch === '!';
        const labelStart = isImg ? i + 2 : i + 1;
        const labelEnd = raw.indexOf(']', labelStart);
        if (labelEnd !== -1 && raw[labelEnd + 1] === '(') {
          const urlEnd = raw.indexOf(')', labelEnd + 2);
          if (urlEnd !== -1) {
            const label = raw.slice(labelStart, labelEnd);
            const url = raw.slice(labelEnd + 2, urlEnd);
            out += `<span class="syn-punct">${isImg ? '![' : '['}</span><span class="syn-link-text">${escapeHtml(label)}</span><span class="syn-punct">](</span><span class="syn-link-url">${escapeHtml(url)}</span><span class="syn-punct">)</span>`;
            i = urlEnd + 1;
            continue;
          }
        }
      }

      // Bold: **text** or __text__
      if ((ch === '*' && raw[i + 1] === '*') || (ch === '_' && raw[i + 1] === '_')) {
        const marker = ch + ch;
        const close = raw.indexOf(marker, i + 2);
        if (close !== -1 && close > i + 2) {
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
    if (!sourceModeEnabled || !sourceHighlight || !sourceEditor) return;
    const text = sourceEditor.value || '';
    const lines = text.split('\n');
    const paraRange = getSourceActiveParagraphRange(lines);

    let inCodeBlock = false;
    let inMathBlock = false;
    let offset = 0;
    const renderedLines = [];

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const trimmed = line.trim();
      let lineHtml = '';
      let lineIdAttr = '';

      if (trimmed.startsWith('```')) {
        const leadingWs = line.slice(0, line.indexOf('```'));
        const rest = line.slice(line.indexOf('```') + 3);
        lineHtml =
          escapeHtml(leadingWs) +
          '<span class="syn-fence">```</span>' +
          (rest ? `<span class="syn-lang">${escapeHtml(rest)}</span>` : '');
        inCodeBlock = !inCodeBlock;
      } else if (inCodeBlock) {
        lineHtml = `<span class="syn-code-block">${escapeHtml(line)}</span>`;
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
      } else if (/^\s{0,3}(#{1,6})(?:\s+|$)/.test(line)) {
        const m = line.match(/^(\s{0,3})(#{1,6})(\s*)(.*)$/);
        lineIdAttr = ` id="src-line-${idx}"`;
        lineHtml =
          escapeHtml(m[1]) +
          `<span class="syn-punct">${escapeHtml(m[2])}</span>` +
          escapeHtml(m[3]) +
          `<span class="syn-heading">${highlightInlineMarkdown(m[4], false)}</span>`;
      } else if (/^\s*(\*\s*\*\s*\*|-\s*-\s*-|_\s*_\s*_)\s*$/.test(line) && trimmed.length >= 3) {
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
    if (!sourceModeEnabled || !focusModeEnabled || !sourceHighlight || !sourceEditor) return;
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
        .replace(/^\*\*(.+)\*\*$/, '$1')
        .replace(/^__(.+)__$/, '$1')
        .replace(/^~~(.+)~~$/, '$1')
        .replace(/^==(.+)==$/, '$1')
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
    let res = escapeHtml(text);

    // Math inline: $formula$
    res = res.replace(/\$([^\$\n]+)\$/g, '<span class="math-inline" data-math="$1">\\($1\\)</span>');

    // Code inline: `code`
    res = res.replace(/`([^`\n]+)`/g, '<code>$1</code>');

    // Bold: **text** or __text__
    res = res.replace(/\*\*([^\*\n]+)\*\*/g, '<strong>$1</strong>');
    res = res.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');

    // Italic: *text* or _text_
    res = res.replace(/\*([^\*\n]+)\*/g, '<em>$1</em>');
    res = res.replace(/_([^_\n]+)_/g, '<em>$1</em>');

    // Strikethrough: ~~text~~
    res = res.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

    // Highlight: ==text==
    res = res.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

    // Links: [title](url)
    res = res.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

    return res;
  }

  function markdownToHtml(md) {
    if (!md || !md.trim()) return '<p><br></p>';

    // Strip UTF-8 BOM and normalize Windows CRLF / legacy CR line endings to LF
    const normalized = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');
    let html = '';
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Code Block: ```
      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim() || 'code';
        let codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(escapeHtml(lines[i]));
          i++;
        }
        i++; // skip closing ```
        html += `<pre data-lang="${lang}"><div class="code-header"><span>${lang}</span></div><code>${codeLines.join('\n')}</code></pre>`;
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
        html += `<div class="math-block" data-math="${escapeHtml(formula)}">\\[${escapeHtml(formula)}\\]</div>`;
        continue;
      }

      // Table: | col1 | col2 |
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        const tableLines = [];
        while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }

        if (tableLines.length >= 2) {
          const headerCells = tableLines[0].slice(1, -1).split('|').map(c => c.trim());
          // line 1 is separator |---|---|
          const bodyLines = tableLines.slice(2);

          let tHtml = '<table><thead><tr>';
          headerCells.forEach(c => {
            tHtml += `<th>${parseInlineMarkdown(c)}</th>`;
          });
          tHtml += '</tr></thead><tbody>';

          bodyLines.forEach(r => {
            const cells = r.slice(1, -1).split('|').map(c => c.trim());
            tHtml += '<tr>';
            cells.forEach(c => {
              tHtml += `<td>${parseInlineMarkdown(c)}</td>`;
            });
            tHtml += '</tr>';
          });
          tHtml += '</tbody></table>';
          html += tHtml;
          continue;
        }
      }

      // Headings (ATX: # .. ######, allowing up to 3 leading spaces and optional closing #)
      const hMatch = line.match(/^\s{0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+\s*)?$/);
      if (hMatch && (hMatch[2] !== undefined || /^\s{0,3}#{1,6}\s*$/.test(line))) {
        const level = hMatch[1].length;
        const text = (hMatch[2] || '').trim();
        headingIdCounter++;
        const id = `heading-${headingIdCounter}`;
        html += `<h${level} id="${id}">${parseInlineMarkdown(text)}</h${level}>`;
        i++;
        continue;
      }

      // Horizontal Rule
      if (/^(\*\*\*|---|___)$/.test(line.trim())) {
        html += '<hr>';
        i++;
        continue;
      }

      // Blockquote
      if (line.trim().startsWith('>')) {
        let bLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          bLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        html += `<blockquote><p>${bLines.map(parseInlineMarkdown).join('<br>')}</p></blockquote>`;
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
        html += `<ul>${tItems.join('')}</ul>`;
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
        html += `<ul>${uItems.join('')}</ul>`;
        continue;
      }

      // Numbered List
      if (/^\s*\d+\.\s+/.test(line)) {
        let oItems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
          oItems.push(`<li>${parseInlineMarkdown(itemText)}</li>`);
          i++;
        }
        html += `<ol>${oItems.join('')}</ol>`;
        continue;
      }

      // Empty line
      if (!line.trim()) {
        i++;
        continue;
      }

      // Normal paragraph
      html += `<p>${parseInlineMarkdown(line)}</p>`;
      i++;
    }

    return html || '<p><br></p>';
  }

  // --- HTML -> Markdown Serializer ---

  function nodeToMarkdown(node) {
    if (!node) return '';

    // Text node
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();

    // Check inner children markdown
    let innerMd = '';
    node.childNodes.forEach(child => {
      innerMd += nodeToMarkdown(child);
    });

    switch (tag) {
      case 'h1': return `\n\n# ${innerMd.trim()}\n\n`;
      case 'h2': return `\n\n## ${innerMd.trim()}\n\n`;
      case 'h3': return `\n\n### ${innerMd.trim()}\n\n`;
      case 'h4': return `\n\n#### ${innerMd.trim()}\n\n`;
      case 'h5': return `\n\n##### ${innerMd.trim()}\n\n`;
      case 'h6': return `\n\n###### ${innerMd.trim()}\n\n`;
      case 'p': return `\n\n${innerMd.trim()}\n\n`;
      case 'strong':
      case 'b': return `**${innerMd}**`;
      case 'em':
      case 'i': return `*${innerMd}*`;
      case 'del':
      case 's': return `~~${innerMd}~~`;
      case 'mark': return `==${innerMd}==`;
      case 'code':
        if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') {
          return innerMd;
        }
        return `\`${innerMd}\``;
      case 'pre': {
        const lang = node.getAttribute('data-lang') || '';
        const code = node.querySelector('code');
        const codeText = code ? code.innerText : innerMd;
        return `\n\n\`\`\`${lang}\n${codeText.trim()}\n\`\`\`\n\n`;
      }
      case 'blockquote': {
        const pLines = innerMd.trim().split('\n').map(l => `> ${l}`).join('\n');
        return `\n\n${pLines}\n\n`;
      }
      case 'hr': return '\n\n---\n\n';
      case 'a': {
        const href = node.getAttribute('href') || '';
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
        return `- ${innerMd.trim()}\n`;
      }
      case 'ul':
      case 'ol':
        return `\n\n${innerMd}\n\n`;
      case 'table': {
        let tableMd = '\n\n';
        const rows = Array.from(node.querySelectorAll('tr'));
        if (rows.length > 0) {
          const headerCells = Array.from(rows[0].querySelectorAll('th, td'));
          tableMd += '| ' + headerCells.map(c => nodeToMarkdown(c).trim()).join(' | ') + ' |\n';
          tableMd += '| ' + headerCells.map(() => '---').join(' | ') + ' |\n';

          for (let r = 1; r < rows.length; r++) {
            const cells = Array.from(rows[r].querySelectorAll('td'));
            tableMd += '| ' + cells.map(c => nodeToMarkdown(c).trim()).join(' | ') + ' |\n';
          }
        }
        return tableMd + '\n\n';
      }
      case 'div':
        if (node.classList.contains('math-block')) {
          const math = node.getAttribute('data-math') || innerMd.trim();
          return `\n\n$$\n${math}\n$$\n\n`;
        }
        return innerMd;
      case 'span':
        if (node.classList.contains('math-inline')) {
          const math = node.getAttribute('data-math') || innerMd.trim();
          return `$${math}$`;
        }
        return innerMd;
      case 'br': return '\n';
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

    if (sourceModeEnabled && sourceEditor) {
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

    if (sourceModeEnabled && sourceEditor) {
      const lines = (sourceEditor.value || '').split('\n');
      let inCode = false;
      for (let idx = 0; idx < lines.length; idx++) {
        const line = lines[idx];
        if (line.trim().startsWith('```')) {
          inCode = !inCode;
          continue;
        }
        if (inCode) continue;
        const m = line.match(/^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+\s*)?$/);
        if (m) {
          const cleanTitle = m[2]
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/__([^_]+)__/g, '$1')
            .replace(/\*([^*]+)\*/g, '$1')
            .replace(/~~([^~]+)~~/g, '$1')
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
        if (!h.id) {
          h.id = `heading-${idx + 1}`;
        }
        outline.push({
          id: h.id,
          level: parseInt(h.tagName.substring(1)),
          text: h.innerText.trim()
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
    if (sourceModeEnabled) {
      updateSourceFocusClasses();
      return;
    }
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

  function updateTypewriterMode() {
    if (!typewriterModeEnabled) return;
    if (sourceModeEnabled && sourceEditor && sourceHighlight) {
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
            window.scrollBy({ top: diff, behavior: 'smooth' });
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
        window.scrollBy({ top: diff, behavior: 'smooth' });
      }
    }
  }

  // --- Typora-Style Live Input Trigger Handlers ---

  editor.addEventListener('input', (e) => {
    isDirty = true;
    pristineRawMarkdown = null;
    updateStatistics();
    updateOutline();
    updateFocusMode();
    updateTypewriterMode();

    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }

    // Auto-transform markdown block shortcuts upon space
    if (e.inputType === 'insertText' && e.data === ' ') {
      handleBlockTransform();
    }
  });

  // --- Source Mode Event Listeners ---

  if (sourceEditor) {
    sourceEditor.addEventListener('input', () => {
      handleSourceChanged();
    });

    const onSourceCaretMove = () => {
      if (!sourceModeEnabled) return;
      updateStatistics();
      updateSourceFocusClasses();
      updateTypewriterMode();
    };

    sourceEditor.addEventListener('click', onSourceCaretMove);
    sourceEditor.addEventListener('keyup', onSourceCaretMove);
    sourceEditor.addEventListener('select', onSourceCaretMove);

    sourceEditor.addEventListener('keydown', (e) => {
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
        } else if (key === 'b') {
          e.preventDefault();
          wrapSourceSelection('**', 'bold text');
        } else if (key === 'i') {
          e.preventDefault();
          wrapSourceSelection('*', 'italic text');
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

  function handleBlockTransform() {
    const sel = window.getSelection();
    if (!sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return;

    const text = node.nodeValue;
    const offset = range.startOffset;

    // Check heading: # , ## , ###
    const hMatch = text.slice(0, offset).match(/^(#{1,6})\s$/);
    if (hMatch) {
      const level = hMatch[1].length;
      document.execCommand('formatBlock', false, `h${level}`);
      // Remove the prefix
      const selAfter = window.getSelection();
      if (selAfter.rangeCount) {
        const curBlock = getActiveBlock();
        if (curBlock) {
          curBlock.innerHTML = curBlock.innerHTML.replace(/^(#{1,6})(&nbsp;|\s)/, '');
        }
      }
      return;
    }

    // Check Blockquote: >
    if (/^>\s$/.test(text.slice(0, offset))) {
      document.execCommand('formatBlock', false, 'blockquote');
      const curBlock = getActiveBlock();
      if (curBlock) {
        curBlock.innerHTML = curBlock.innerHTML.replace(/^>(&nbsp;|\s)/, '');
      }
      return;
    }

    // Check Unordered List: - or *
    if (/^([-\*])\s$/.test(text.slice(0, offset))) {
      document.execCommand('insertUnorderedList', false, null);
      const curBlock = getActiveBlock();
      if (curBlock) {
        curBlock.innerHTML = curBlock.innerHTML.replace(/^([-\*])(&nbsp;|\s)/, '');
      }
      return;
    }

    // Check Ordered List: 1.
    if (/^1\.\s$/.test(text.slice(0, offset))) {
      document.execCommand('insertOrderedList', false, null);
      const curBlock = getActiveBlock();
      if (curBlock) {
        curBlock.innerHTML = curBlock.innerHTML.replace(/^1\.(&nbsp;|\s)/, '');
      }
      return;
    }

    // Check Task List: - [ ]
    if (/^-\s\[\s?\]\s$/.test(text.slice(0, offset))) {
      const curBlock = getActiveBlock();
      if (curBlock) {
        curBlock.outerHTML = '<ul><li class="task-item"><input type="checkbox"><span>&nbsp;</span></li></ul>';
      }
      return;
    }
  }

  // Handle Enter, Backspace, Tab in lists
  editor.addEventListener('keydown', (e) => {
    // List indentation via Tab / Shift+Tab
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        document.execCommand('outdent', false, null);
      } else {
        document.execCommand('indent', false, null);
      }
      return;
    }

    // Enter in pre block should insert newline, not break out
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
      } else if (key === 'b') {
        e.preventDefault();
        document.execCommand('bold', false, null);
      } else if (key === 'i') {
        e.preventDefault();
        document.execCommand('italic', false, null);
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
      } else if (key === '2') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h2');
      } else if (key === '3') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h3');
      } else if (key === '4') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h4');
      } else if (key === '5') {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h5');
      } else if (key === '6' && !e.shiftKey) {
        e.preventDefault();
        document.execCommand('formatBlock', false, 'h6');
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
    updateStatistics();
    updateOutline();
    updateFocusMode();
    if (window.AndroidApp && window.AndroidApp.onContentChanged) {
      window.AndroidApp.onContentChanged();
    }
  }

  // --- Public API for Android WebView Bridge ---

  window.editor = {
    // Set Markdown content
    setContent: function (markdown) {
      const normalized = (markdown || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
      pristineRawMarkdown = normalized;
      if (sourceModeEnabled && sourceEditor) {
        sourceEditor.value = normalized;
        sourceFindMatches = [];
        sourceFindIndex = -1;
        if (sourceFindQuery) recomputeSourceFindMatches();
        renderSourceHighlight();
      } else {
        editor.innerHTML = markdownToHtml(normalized);
      }
      isDirty = false;
      updateStatistics();
      updateOutline();
      updateFocusMode();
    },

    // Get current Markdown content
    getContent: function () {
      if (sourceModeEnabled && sourceEditor) {
        return sourceEditor.value;
      }
      if (!isDirty && pristineRawMarkdown !== null) {
        return pristineRawMarkdown;
      }
      return htmlToMarkdown();
    },

    // Render current document as HTML (used by Export HTML / PDF even in Source Mode)
    getRenderedHtml: function () {
      if (sourceModeEnabled && sourceEditor) {
        return markdownToHtml(sourceEditor.value);
      }
      return editor.innerHTML;
    },

    markdownToHtml: function (md) {
      return markdownToHtml(md);
    },

    isSourceMode: function () {
      return sourceModeEnabled;
    },

    setSourceMode: function (enabled) {
      const next = !!enabled;
      if (next === sourceModeEnabled) return;

      const wasDirty = isDirty;

      if (next) {
        const md = (!isDirty && pristineRawMarkdown !== null)
          ? pristineRawMarkdown
          : htmlToMarkdown();
        sourceModeEnabled = true;
        editor.classList.add('hidden');
        editor.setAttribute('aria-hidden', 'true');
        if (sourceContainer && sourceEditor) {
          sourceContainer.classList.remove('hidden');
          sourceContainer.setAttribute('aria-hidden', 'false');
          sourceEditor.value = md;
          sourceEditor.setSelectionRange(0, 0);
        }
        document.body.classList.add('source-mode');
        sourceFindMatches = [];
        sourceFindIndex = -1;
        if (sourceFindQuery) recomputeSourceFindMatches();
        renderSourceHighlight();
      } else {
        const md = sourceEditor ? sourceEditor.value : '';
        sourceModeEnabled = false;
        if (sourceContainer) {
          sourceContainer.classList.add('hidden');
          sourceContainer.setAttribute('aria-hidden', 'true');
        }
        editor.classList.remove('hidden');
        editor.setAttribute('aria-hidden', 'false');
        editor.innerHTML = markdownToHtml(md);
        if (!wasDirty) {
          pristineRawMarkdown = md;
        }
        document.body.classList.remove('source-mode');
      }

      isDirty = wasDirty;
      updateStatistics();
      updateOutline();
      updateFocusMode();
      window.editor.focus();
    },

    focus: function () {
      if (sourceModeEnabled && sourceEditor) {
        sourceEditor.focus();
      } else {
        editor.focus();
      }
    },

    // Formatting commands
    toggleBold: () => sourceModeEnabled ? wrapSourceSelection('**', 'bold text') : document.execCommand('bold', false, null),
    toggleItalic: () => sourceModeEnabled ? wrapSourceSelection('*', 'italic text') : document.execCommand('italic', false, null),
    toggleStrike: () => sourceModeEnabled ? wrapSourceSelection('~~', 'strikethrough') : document.execCommand('strikeThrough', false, null),
    setParagraph: () => sourceModeEnabled ? setSourceParagraph() : setParagraph(),
    setHeading: (level) => {
      if (sourceModeEnabled) {
        if (level === 0) setSourceParagraph();
        else setSourceHeading(level);
      } else {
        if (level === 0) setParagraph();
        else document.execCommand('formatBlock', false, `h${level}`);
      }
    },
    insertBulletList: () => {
      if (sourceModeEnabled) {
        prefixSourceLines((line) => /^\s*[-\*\+]\s+/.test(line) ? line.replace(/^\s*[-\*\+]\s+/, '') : `- ${line}`);
      } else {
        document.execCommand('insertUnorderedList', false, null);
      }
    },
    insertNumberedList: () => {
      if (sourceModeEnabled) {
        prefixSourceLines((line, idx) => /^\s*\d+\.\s+/.test(line) ? line.replace(/^\s*\d+\.\s+/, '') : `${idx + 1}. ${line}`);
      } else {
        document.execCommand('insertOrderedList', false, null);
      }
    },
    insertQuote: () => {
      if (sourceModeEnabled) {
        prefixSourceLines((line) => /^\s*>\s?/.test(line) ? line.replace(/^\s*>\s?/, '') : `> ${line}`);
      } else {
        document.execCommand('formatBlock', false, 'blockquote');
      }
    },
    undo: () => {
      if (sourceModeEnabled && sourceEditor) sourceEditor.focus();
      document.execCommand('undo', false, null);
      if (sourceModeEnabled) renderSourceHighlight();
    },
    redo: () => {
      if (sourceModeEnabled && sourceEditor) sourceEditor.focus();
      document.execCommand('redo', false, null);
      if (sourceModeEnabled) renderSourceHighlight();
    },

    insertTaskList: function () {
      if (sourceModeEnabled) {
        prefixSourceLines((line) => /^\s*[-\*\+]\s+\[[ xX]\]\s+/.test(line) ? line.replace(/^\s*[-\*\+]\s+\[[ xX]\]\s+/, '') : `- [ ] ${line || 'Task item'}`);
        return;
      }
      const html = '<ul><li class="task-item"><input type="checkbox"><span>Task item</span></li></ul>';
      document.execCommand('insertHTML', false, html);
    },

    insertCodeBlock: function (lang = 'javascript') {
      if (sourceModeEnabled) {
        const snippet = `\`\`\`${lang}\n// Write code here\n\`\`\``;
        insertSourceBlock(snippet, lang.length + 4, lang.length + 4 + '// Write code here'.length);
        return;
      }
      const html = `<pre data-lang="${lang}"><div class="code-header"><span>${lang}</span></div><code>// Write code here\n</code></pre><p><br></p>`;
      document.execCommand('insertHTML', false, html);
    },

    insertTable: function (rows = 3, cols = 3) {
      if (sourceModeEnabled) {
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
    },

    insertMathBlock: function (formula = 'E = mc^2') {
      if (sourceModeEnabled) {
        const snippet = `$$\n${formula}\n$$`;
        insertSourceBlock(snippet, 3, 3 + formula.length);
        return;
      }
      const html = `<div class="math-block" data-math="${escapeHtml(formula)}">\\[${escapeHtml(formula)}\\]</div><p><br></p>`;
      document.execCommand('insertHTML', false, html);
    },

    prepareInsertLink: function () {
      if (sourceModeEnabled && sourceEditor) {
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

    insertLink: function (url, text) {
      if (!url) {
        this.prepareInsertLink();
        return;
      }
      if (sourceModeEnabled && sourceEditor) {
        const start = savedSourceSelection ? savedSourceSelection.start : sourceEditor.selectionStart;
        const end = savedSourceSelection ? savedSourceSelection.end : sourceEditor.selectionEnd;
        const selected = sourceEditor.value.slice(start, end).trim();
        const displayText = text || selected || url;
        const mdLink = `[${displayText}](${url})`;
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
      document.execCommand('insertHTML', false, `<a href="${url}" target="_blank">${escapeHtml(displayText)}</a>&nbsp;`);
      isDirty = true;
      pristineRawMarkdown = null;
      if (window.AndroidApp && window.AndroidApp.onContentChanged) {
        window.AndroidApp.onContentChanged();
      }
    },

    // Outline navigation
    scrollToHeading: function (id) {
      if (sourceModeEnabled && sourceEditor && id && id.startsWith('src-line-')) {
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
        return;
      }
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.style.backgroundColor = 'var(--selection-bg)';
        setTimeout(() => {
          el.style.backgroundColor = '';
        }, 1200);
      }
    },

    // Appearance / Themes
    setTheme: function (themeName) {
      document.body.setAttribute('data-theme', themeName);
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

      if (sourceModeEnabled && sourceEditor) {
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
      if (sourceModeEnabled) {
        sourceFindQuery = '';
        sourceFindMatches = [];
        sourceFindIndex = -1;
        renderSourceHighlight();
        return;
      }
      const sel = window.getSelection();
      sel.removeAllRanges();
    }
  };

  // Initial stats
  updateStatistics();
  updateOutline();
})();
