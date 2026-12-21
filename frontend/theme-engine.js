(function (global) {
  'use strict';

  const CUSTOM_THEME_PREFIX = 'custom:';

  const FONT_PRESETS = [
    { label: 'Inherit App Font', value: '' },
    { label: 'Modern Sans', value: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif' },
    { label: 'Editorial Serif', value: '"Charter", "Georgia", "Cambria", "Times New Roman", serif' },
    { label: 'Classic Georgia', value: 'Georgia, "Times New Roman", Times, serif' },
    { label: 'Humanist Sans', value: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif' },
    { label: 'Palatino Book', value: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif' },
    { label: 'Monospace', value: '"SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace' }
  ];

  const CODE_FONT_PRESETS = [
    { label: 'System Monospace', value: '' },
    { label: 'SF Mono / JetBrains Mono', value: '"SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace' },
    { label: 'Fira / Cascadia Mono', value: '"Fira Code", "Cascadia Mono", Consolas, monospace' },
    { label: 'Courier Classic', value: '"Courier New", Courier, monospace' }
  ];

  const CORE_COLOR_FIELDS = [
    { key: '--bg-color', label: 'Page Background' },
    { key: '--text-color', label: 'Body Text' },
    { key: '--text-muted', label: 'Muted Text' },
    { key: '--accent-color', label: 'Accent & Links' },
    { key: '--border-color', label: 'Borders & Rules' },
    { key: '--code-bg', label: 'Code Background' },
    { key: '--quote-bg', label: 'Quote Background' },
    { key: '--quote-bar', label: 'Quote Accent Bar' },
    { key: '--mark-bg', label: 'Highlight (==mark==)' },
    { key: '--selection-bg', label: 'Selection Highlight' }
  ];

  const SYNTAX_COLOR_FIELDS = [
    { key: '--syn-heading', label: 'Headings (#)' },
    { key: '--syn-bold', label: 'Bold (**)' },
    { key: '--syn-code', label: 'Inline Code (`)' },
    { key: '--syn-fence', label: 'Code Fences (```)' },
    { key: '--syn-link-text', label: 'Link Text' },
    { key: '--syn-math', label: 'Math ($)' },
    { key: '--syn-punct', label: 'Markdown Symbols' }
  ];

  const TYPOGRAPHY_KEYS = [
    '--font-family',
    '--heading-font-family',
    '--code-font-family',
    '--editor-max-width',
    '--line-height',
    '--font-size'
  ];

  const MANAGED_TOKEN_KEYS = [
    ...CORE_COLOR_FIELDS.map((f) => f.key),
    ...SYNTAX_COLOR_FIELDS.map((f) => f.key),
    ...TYPOGRAPHY_KEYS
  ];

  const BUILT_IN_THEMES = {
    default: {
      id: 'default',
      name: 'Light',
      base: 'light',
      builtIn: true,
      tokens: {
        '--bg-color': '#ffffff',
        '--text-color': '#24292f',
        '--text-muted': '#6e7781',
        '--border-color': '#d0d7de',
        '--accent-color': '#2563eb',
        '--code-bg': '#f6f8fa',
        '--quote-bg': '#f8fafc',
        '--quote-bar': '#3b82f6',
        '--mark-bg': '#fef08a',
        '--selection-bg': '#b4d5fe',
        '--syn-heading': '#1d4ed8',
        '--syn-bold': '#0f172a',
        '--syn-code': '#be185d',
        '--syn-fence': '#0f766e',
        '--syn-link-text': '#2563eb',
        '--syn-math': '#7c3aed',
        '--syn-punct': '#94a3b8',
        '--editor-max-width': '820px',
        '--line-height': '1.7'
      }
    },
    dark: {
      id: 'dark',
      name: 'Dark',
      base: 'dark',
      builtIn: true,
      tokens: {
        '--bg-color': '#1e1e24',
        '--text-color': '#e2e8f0',
        '--text-muted': '#94a3b8',
        '--border-color': '#334155',
        '--accent-color': '#38bdf8',
        '--code-bg': '#141417',
        '--quote-bg': '#18191e',
        '--quote-bar': '#38bdf8',
        '--mark-bg': '#854d0e',
        '--selection-bg': '#0369a1',
        '--syn-heading': '#7dd3fc',
        '--syn-bold': '#f8fafc',
        '--syn-code': '#f472b6',
        '--syn-fence': '#34d399',
        '--syn-link-text': '#60a5fa',
        '--syn-math': '#c084fc',
        '--syn-punct': '#64748b',
        '--editor-max-width': '820px',
        '--line-height': '1.7'
      }
    },
    sepia: {
      id: 'sepia',
      name: 'Warm',
      base: 'light',
      builtIn: true,
      tokens: {
        '--bg-color': '#f7f4eb',
        '--text-color': '#433e38',
        '--text-muted': '#827b72',
        '--border-color': '#e2dcce',
        '--accent-color': '#d97706',
        '--code-bg': '#eee9dc',
        '--quote-bg': '#f1ecdf',
        '--quote-bar': '#d97706',
        '--mark-bg': '#fef3c7',
        '--selection-bg': '#fed7aa',
        '--syn-heading': '#b45309',
        '--syn-bold': '#2c2620',
        '--syn-code': '#9f1239',
        '--syn-fence': '#0f766e',
        '--syn-link-text': '#c2410c',
        '--syn-math': '#7c3aed',
        '--syn-punct': '#a69c8e',
        '--editor-max-width': '820px',
        '--line-height': '1.7'
      }
    },
    monochrome: {
      id: 'monochrome',
      name: 'Monochrome',
      base: 'light',
      builtIn: true,
      tokens: {
        '--bg-color': '#ffffff',
        '--text-color': '#111111',
        '--text-muted': '#555555',
        '--border-color': '#cccccc',
        '--accent-color': '#111111',
        '--code-bg': '#f2f2f2',
        '--quote-bg': '#f9f9f9',
        '--quote-bar': '#111111',
        '--mark-bg': '#e5e5e5',
        '--selection-bg': '#dddddd',
        '--syn-heading': '#000000',
        '--syn-bold': '#000000',
        '--syn-code': '#222222',
        '--syn-fence': '#444444',
        '--syn-link-text': '#111111',
        '--syn-math': '#222222',
        '--syn-punct': '#888888',
        '--editor-max-width': '820px',
        '--line-height': '1.7'
      }
    }
  };

  function getBaseDefaults(base) {
    return base === 'dark'
      ? { ...BUILT_IN_THEMES.dark.tokens }
      : { ...BUILT_IN_THEMES.default.tokens };
  }

  function parseCssColorToRgb(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/!important$/i, '').trim();
    if (cleaned.startsWith('#')) {
      const hex = cleaned.slice(1).split(/[\s;)]/)[0];
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
      } else if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
      }
      return null;
    }
    const rgbMatch = cleaned.match(/^rgba?\(\s*([^)]+)\)/i);
    if (rgbMatch) {
      const parts = rgbMatch[1].split(/[\s,/]+/).filter(Boolean);
      if (parts.length >= 3) {
        const parseChannel = (p) => {
          if (p.endsWith('%')) return Math.round(Math.max(0, Math.min(100, parseFloat(p))) * 2.55);
          return Math.round(Math.max(0, Math.min(255, parseFloat(p))));
        };
        const r = parseChannel(parts[0]);
        const g = parseChannel(parts[1]);
        const b = parseChannel(parts[2]);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
      }
    }
    if (cleaned.toLowerCase() === 'black') return [0, 0, 0];
    if (cleaned.toLowerCase() === 'white') return [255, 255, 255];
    return null;
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function normalizeHex(raw, fallback = '#000000') {
    const rgb = parseCssColorToRgb(raw);
    return rgb ? rgbToHex(rgb[0], rgb[1], rgb[2]) : fallback;
  }

  function isDarkColor(raw) {
    const rgb = parseCssColorToRgb(raw);
    if (!rgb) return false;
    const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    return lum < 128;
  }

  function mixHex(hexA, hexB, weightA) {
    const a = parseCssColorToRgb(hexA);
    const b = parseCssColorToRgb(hexB);
    if (!a || !b) return hexA || hexB || '#888888';
    const w = Math.max(0, Math.min(1, weightA));
    return rgbToHex(
      a[0] * w + b[0] * (1 - w),
      a[1] * w + b[1] * (1 - w),
      a[2] * w + b[2] * (1 - w)
    );
  }

  function hexToRgba(hex, alpha) {
    const rgb = parseCssColorToRgb(hex);
    if (!rgb) return `rgba(37, 99, 235, ${alpha})`;
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
  }

  function stripComments(css) {
    return String(css || '').replace(/\/\*[\s\S]*?\*\//g, ' ');
  }

  function detectBaseFromCss(css) {
    const text = String(css || '');
    const headerMatch = text.match(/\/\*[\s\S]*?@typecraft-theme[\s\S]*?\*\//i);
    if (headerMatch) {
      const baseMatch = headerMatch[0].match(/^\s*\*?\s*base\s*:\s*(dark|light)\b/im);
      if (baseMatch) return baseMatch[1].toLowerCase();
    }
    const clean = stripComments(text);
    const bgVar = clean.match(/--bg-color\s*:\s*([^;}\n]+)/i);
    if (bgVar && parseCssColorToRgb(bgVar[1])) {
      return isDarkColor(bgVar[1]) ? 'dark' : 'light';
    }
    const bodyBg = clean.match(/(?:^|[}\s,])(?:html\s*,\s*)?(?:body|html|#write|#editor)\s*\{[^}]*background(?:-color)?\s*:\s*([^;}\n]+)/i);
    if (bodyBg && parseCssColorToRgb(bodyBg[1])) {
      return isDarkColor(bodyBg[1]) ? 'dark' : 'light';
    }
    return 'light';
  }

  function extractRootVars(css) {
    const vars = {};
    const clean = stripComments(css);
    const rootRe = /:root\s*\{([^}]*)\}/gi;
    let m;
    while ((m = rootRe.exec(clean)) !== null) {
      const decls = m[1];
      const propRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);?/g;
      let pm;
      while ((pm = propRe.exec(decls)) !== null) {
        vars[pm[1].trim()] = pm[2].trim();
      }
    }
    return vars;
  }

  function parseThemeCss(rawCss, fallbackName = 'Custom Theme', fallbackBase = null) {
    const text = String(rawCss || '');
    let name = fallbackName;
    let base = fallbackBase || detectBaseFromCss(text);
    let isStructured = false;

    const headerMatch = text.match(/^\s*\/\*[\s\S]*?@typecraft-theme[\s\S]*?\*\//i);
    let body = text;
    if (headerMatch) {
      isStructured = true;
      const nameMatch = headerMatch[0].match(/^\s*\*?\s*name\s*:\s*(.+)$/im);
      if (nameMatch && nameMatch[1].trim()) name = nameMatch[1].trim();
      const baseMatch = headerMatch[0].match(/^\s*\*?\s*base\s*:\s*(dark|light)\b/im);
      if (baseMatch) base = baseMatch[1].toLowerCase();
      body = text.slice(headerMatch[0].length).trimStart();
    }

    const rootVars = extractRootVars(body);
    const tokens = {};
    for (const key of MANAGED_TOKEN_KEYS) {
      if (rootVars[key] !== undefined && rootVars[key] !== '') {
        tokens[key] = rootVars[key];
      }
    }

    // Typora variable pre-population for visual editor display when not explicitly set
    if (!tokens['--accent-color'] && rootVars['--primary-color']) {
      tokens['--accent-color'] = rootVars['--primary-color'];
    }
    if (!tokens['--selection-bg'] && rootVars['--select-text-bg-color']) {
      tokens['--selection-bg'] = rootVars['--select-text-bg-color'];
    }
    if (!tokens['--text-muted'] && rootVars['--meta-content-color']) {
      tokens['--text-muted'] = rootVars['--meta-content-color'];
    }
    if (!tokens['--code-font-family'] && rootVars['--monospace']) {
      tokens['--code-font-family'] = rootVars['--monospace'];
    }

    let customCss = '';
    const marker = '/* --- Custom CSS --- */';
    const markerIdx = body.indexOf(marker);
    if (markerIdx !== -1) {
      customCss = body.slice(markerIdx + marker.length).trim();
    } else if (isStructured) {
      // Remove the first managed :root block and treat remaining CSS as customCss
      customCss = body.replace(/^\s*:root\s*\{[^}]*\}\s*/i, '').trim();
    } else {
      // Raw imported Typora / external CSS: keep entire CSS intact in customCss
      customCss = text.trim();
    }

    return {
      name,
      base: base === 'dark' ? 'dark' : 'light',
      tokens,
      customCss,
      isStructured
    };
  }

  function serializeThemeCss({ name, base, tokens = {}, customCss = '' }) {
    const safeName = String(name || 'Custom Theme').replace(/\*\//g, '').trim() || 'Custom Theme';
    const safeBase = base === 'dark' ? 'dark' : 'light';
    const lines = [
      '/* @typecraft-theme',
      ` * name: ${safeName}`,
      ` * base: ${safeBase}`,
      ' */',
      ''
    ];

    const rootLines = [];
    for (const key of MANAGED_TOKEN_KEYS) {
      const val = tokens[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        rootLines.push(`  ${key}: ${String(val).trim()};`);
      }
    }

    // Derive cohesive secondary tokens from primary tokens so tables & code blocks stay balanced
    const bg = tokens['--bg-color'];
    const text = tokens['--text-color'];
    const border = tokens['--border-color'];
    const codeBg = tokens['--code-bg'];
    const accent = tokens['--accent-color'];

    if (border || (bg && text)) {
      const derivedBorder = border || mixHex(bg, text, 0.82);
      const derivedCodeBorder = codeBg && text ? mixHex(codeBg, text, 0.86) : derivedBorder;
      rootLines.push(`  --code-border: ${derivedCodeBorder};`);
      rootLines.push(`  --table-border: ${derivedBorder};`);
    }
    if (bg && text) {
      rootLines.push(`  --table-stripe: ${mixHex(bg, text, safeBase === 'dark' ? 0.94 : 0.96)};`);
      rootLines.push(`  --table-header: ${mixHex(bg, text, safeBase === 'dark' ? 0.90 : 0.92)};`);
    }
    if (accent) {
      rootLines.push(`  --source-selection-bg: ${hexToRgba(accent, safeBase === 'dark' ? 0.28 : 0.22)};`);
    }

    if (rootLines.length > 0) {
      lines.push(':root {');
      lines.push(...rootLines);
      lines.push('}');
      lines.push('');
    }

    const trimmedCustom = String(customCss || '').trim();
    if (trimmedCustom) {
      lines.push('/* --- Custom CSS --- */');
      lines.push(trimmedCustom);
      lines.push('');
    }

    return lines.join('\n').trimEnd() + '\n';
  }

  /**
   * Rewrites CSS selectors safely outside quoted strings and comments
   * to bridge Typora selectors (#write, .md-fences, etc.) to Typecraft's DOM.
   */
  function rewriteSelectorsForTarget(css, targetMode) {
    // targetMode: 'editor' | 'export'
    const text = String(css || '');
    const out = [];
    let i = 0;
    const len = text.length;

    const mapSegment = (seg) => {
      let s = seg;
      if (targetMode === 'editor') {
        s = s.replace(/:root(?![a-zA-Z0-9_-])/g, ':root, body[data-theme^="custom-"]');
        s = s.replace(/#write(?![a-zA-Z0-9_-])/g, '#editor');
        s = s.replace(/\.md-fences(?![a-zA-Z0-9_-])/g, 'pre');
        s = s.replace(/\.md-task-list-item(?![a-zA-Z0-9_-])/g, 'li.task-item');
        s = s.replace(/\.md-math-block(?![a-zA-Z0-9_-])/g, '.math-block');
        s = s.replace(/\.md-inline-math(?![a-zA-Z0-9_-])/g, '.math-inline');
        s = s.replace(/#typora-source(?![a-zA-Z0-9_-])/g, '#source-container');
      } else {
        s = s.replace(/#write(?![a-zA-Z0-9_-])/g, 'body');
        s = s.replace(/#editor(?![a-zA-Z0-9_-])/g, 'body');
        s = s.replace(/\.md-fences(?![a-zA-Z0-9_-])/g, 'pre');
        s = s.replace(/\.md-task-list-item(?![a-zA-Z0-9_-])/g, 'li:has(> input[type="checkbox"])');
        s = s.replace(/\.md-math-block(?![a-zA-Z0-9_-])/g, '.math-block');
        s = s.replace(/\.md-inline-math(?![a-zA-Z0-9_-])/g, '.math-inline');
      }
      return s;
    };

    let chunkStart = 0;
    while (i < len) {
      const ch = text[i];
      if (ch === '/' && text[i + 1] === '*') {
        if (i > chunkStart) out.push(mapSegment(text.slice(chunkStart, i)));
        const end = text.indexOf('*/', i + 2);
        const stop = end === -1 ? len : end + 2;
        out.push(text.slice(i, stop));
        i = stop;
        chunkStart = i;
      } else if (ch === '"' || ch === "'") {
        if (i > chunkStart) out.push(mapSegment(text.slice(chunkStart, i)));
        const quote = ch;
        let j = i + 1;
        while (j < len) {
          if (text[j] === '\\') {
            j += 2;
            continue;
          }
          if (text[j] === quote) {
            j += 1;
            break;
          }
          j += 1;
        }
        out.push(text.slice(i, j));
        i = j;
        chunkStart = i;
      } else {
        i += 1;
      }
    }
    if (chunkStart < len) out.push(mapSegment(text.slice(chunkStart)));
    return out.join('');
  }

  function buildTyporaVariableBridge(rawCss) {
    const vars = extractRootVars(rawCss);
    const bridge = [];
    const mapIfMissing = (typoraVar, typecraftVar) => {
      if (vars[typoraVar] && !vars[typecraftVar]) {
        bridge.push(`  ${typecraftVar}: var(${typoraVar});`);
      }
    };
    mapIfMissing('--primary-color', '--accent-color');
    mapIfMissing('--select-text-bg-color', '--selection-bg');
    mapIfMissing('--meta-content-color', '--text-muted');
    mapIfMissing('--md-char-color', '--syn-punct');
    mapIfMissing('--window-border', '--border-color');
    mapIfMissing('--monospace', '--code-font-family');
    if (vars['--rawblock-edit-panel-bd'] && !vars['--code-bg']) {
      bridge.push('  --code-bg: var(--rawblock-edit-panel-bd);');
    }
    if (bridge.length === 0) return '';
    return `:root, body[data-theme^="custom-"] {\n${bridge.join('\n')}\n}\n`;
  }

  function compileThemeCssForEditor(rawCss, base = 'light') {
    const css = String(rawCss || '').trim();
    if (!css) return '';

    const rewritten = rewriteSelectorsForTarget(css, 'editor');
    const typoraBridge = buildTyporaVariableBridge(css);

    // If a Typora theme sets max-width directly on #write (now #editor), let #editor-wrapper accommodate it
    const hasEditorMaxWidthRule = /#editor\s*\{[^}]*max-width\s*:/i.test(stripComments(rewritten));
    const wrapperRule = hasEditorMaxWidthRule
      ? '#editor-wrapper { max-width: none; }\n'
      : '';

    const guardrails = [
      '/* Typecraft structural layout guardrails */',
      'html, body {',
      '  width: 100% !important;',
      '  height: 100% !important;',
      '  max-width: none !important;',
      '  margin: 0 !important;',
      '  padding: 0 !important;',
      '  overflow-x: hidden !important;',
      '}',
      'body.split-mode #editor-wrapper {',
      '  max-width: none !important;',
      '  width: 100% !important;',
      '  height: 100% !important;',
      '  margin: 0 !important;',
      '  padding: 0 !important;',
      '  display: flex !important;',
      '  overflow: hidden !important;',
      '}',
      'body.split-mode #editor {',
      '  max-width: none !important;',
      '  margin: 0 !important;',
      '}',
      'body.source-mode #source-container, body.split-mode #source-container {',
      '  display: grid !important;',
      '}'
    ].join('\n');

    return [
      `/* Compiled custom theme (base: ${base === 'dark' ? 'dark' : 'light'}) */`,
      rewritten,
      typoraBridge,
      wrapperRule,
      guardrails
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  function fontStackForAppFont(font) {
    if (font === 'mono') {
      return '"SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, "Courier New", monospace';
    }
    if (font === 'serif') {
      return '"Charter", "Georgia", "Cambria", "Times New Roman", serif';
    }
    return '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  }

  function buildExportThemeCss({ themeId, customTheme, font = 'sans', fontSize = 17 }) {
    const appFontStack = fontStackForAppFont(font);
    const clampedSize = Math.max(12, Math.min(32, Math.round(Number(fontSize) || 17)));

    const isCustom = Boolean(themeId && themeId.startsWith(CUSTOM_THEME_PREFIX) && customTheme);
    const baseKey = isCustom
      ? (customTheme.base === 'dark' ? 'dark' : 'default')
      : (BUILT_IN_THEMES[themeId] ? themeId : 'default');
    const baseTokens = { ...BUILT_IN_THEMES[baseKey].tokens };
    const isDark = baseKey === 'dark';

    const bg = baseTokens['--bg-color'];
    const text = baseTokens['--text-color'];
    const muted = baseTokens['--text-muted'];
    const border = baseTokens['--border-color'];
    const accent = baseTokens['--accent-color'];
    const codeBg = baseTokens['--code-bg'];
    const quoteBg = baseTokens['--quote-bg'];
    const quoteBar = baseTokens['--quote-bar'];
    const markBg = baseTokens['--mark-bg'];
    const tableHeader = mixHex(bg, text, isDark ? 0.90 : 0.92);
    const tableStripe = mixHex(bg, text, isDark ? 0.94 : 0.96);

    const baseExportCss = `
:root {
  --bg-color: ${bg};
  --text-color: ${text};
  --text-muted: ${muted};
  --border-color: ${border};
  --accent-color: ${accent};
  --code-bg: ${codeBg};
  --code-border: ${border};
  --quote-bg: ${quoteBg};
  --quote-bar: ${quoteBar};
  --table-border: ${border};
  --table-header: ${tableHeader};
  --table-stripe: ${tableStripe};
  --mark-bg: ${markBg};
  --font-family: ${appFontStack};
  --heading-font-family: inherit;
  --code-font-family: "SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace;
  --editor-max-width: 820px;
  --font-size: ${clampedSize}px;
  --line-height: 1.7;
}
html {
  background-color: var(--bg-color);
  color-scheme: ${isDark ? 'dark' : 'light'};
}
body {
  background-color: var(--bg-color);
  color: var(--text-color);
  font-family: var(--font-family);
  font-size: var(--font-size);
  line-height: var(--line-height);
  max-width: var(--editor-max-width);
}
h1, h2, h3, h4, h5, h6 {
  font-family: var(--heading-font-family);
  color: var(--text-color);
}
h1, h2 { border-bottom-color: var(--border-color); }
h6 { color: var(--text-muted); }
a { color: var(--accent-color); }
blockquote {
  border-left-color: var(--quote-bar);
  background: var(--quote-bg);
  color: var(--text-muted);
}
th, td { border-color: var(--table-border); }
th { background-color: var(--table-header); }
tr:nth-child(even) td { background-color: var(--table-stripe); }
pre {
  background: var(--code-bg);
  border-color: var(--code-border);
  font-family: var(--code-font-family);
}
code {
  background: var(--code-bg);
  font-family: var(--code-font-family);
  color: var(--text-color);
}
pre code { background: none; }
mark { background: var(--mark-bg); color: var(--text-color); }
hr { border: none; border-top: 2px solid var(--border-color); }
`.trim();

    if (!isCustom) {
      return baseExportCss;
    }

    const typoraBridge = buildTyporaVariableBridge(customTheme.css)
      .replace(':root, body[data-theme^="custom-"]', ':root');
    const customExport = rewriteSelectorsForTarget(customTheme.css, 'export');

    return [baseExportCss, typoraBridge, customExport].filter(Boolean).join('\n\n');
  }

  const api = {
    CUSTOM_THEME_PREFIX,
    FONT_PRESETS,
    CODE_FONT_PRESETS,
    CORE_COLOR_FIELDS,
    SYNTAX_COLOR_FIELDS,
    TYPOGRAPHY_KEYS,
    MANAGED_TOKEN_KEYS,
    BUILT_IN_THEMES,
    getBaseDefaults,
    parseCssColorToRgb,
    normalizeHex,
    isDarkColor,
    mixHex,
    hexToRgba,
    detectBaseFromCss,
    parseThemeCss,
    serializeThemeCss,
    compileThemeCssForEditor,
    buildExportThemeCss
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.TypecraftThemeEngine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
