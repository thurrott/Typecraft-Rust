pub fn sample_document() -> String {
    #[cfg(target_os = "ios")]
    let intro = "A distraction-free **WYSIWYG Markdown Editor** for iPad and iPhone, bringing together live seamless formatting and clean, focused typography.";
    #[cfg(target_os = "macos")]
    let intro = "A distraction-free **WYSIWYG Markdown Editor** for macOS, bringing together live seamless formatting and clean, focused typography.";
    #[cfg(target_os = "windows")]
    let intro = "A desktop-class **WYSIWYG Markdown Editor** for Windows, bringing together live seamless formatting and clean, focused typography.";
    #[cfg(target_os = "android")]
    let intro = "A distraction-free **WYSIWYG Markdown Editor** for Android, bringing together live seamless formatting and clean, focused typography.";
    #[cfg(not(any(
        target_os = "ios",
        target_os = "macos",
        target_os = "windows",
        target_os = "android"
    )))]
    let intro = "A desktop-class **WYSIWYG Markdown Editor**, bringing together live seamless formatting and clean, focused typography.";

    #[cfg(any(target_os = "macos", target_os = "ios"))]
    let mod_key = "Cmd";
    #[cfg(not(any(target_os = "macos", target_os = "ios")))]
    let mod_key = "Ctrl";

    format!(
        r#"# Welcome to Typecraft

{intro} Switch between **WYSIWYG**, **Side-by-Side**, and **Source Code** views at any time—or jump straight to [Keyboard Shortcuts](#shortcuts).

---

## View Modes

Click the **View Mode** button in the top toolbar or the mode pill in the status bar to cycle through all three editing views:

1. **WYSIWYG Mode** — live typography where Markdown block and inline syntax transform as you type.
2. **Side-by-Side Mode (`{mod_key}+\`)** — syntax-highlighted Source Code on the left and live editable WYSIWYG on the right, with a draggable divider and synchronized scrolling.
3. **Source Code Mode (`{mod_key}+/`)** — distraction-free plain-text Markdown with live syntax highlighting.

---

## Markdown Features

### Emphasis, Code & Inline Formatting

Typecraft supports standard and extended inline syntax: **bold**, *italic*, ***bold and italic***, ~~strikethrough~~, ==highlighted text==, `inline code` (including ``multi-backtick `code` spans``), superscripts like x^2^, subscripts like H~2~O, and escaped symbols like \*literal asterisks\*.

You can also use safe inline HTML when Markdown falls short: <u>underlined text</u>, <span style="color:#2563eb">colored text</span>, <span style="font-size:20px">custom text sizes</span>, and `&nbsp;` indentation:

&nbsp;&nbsp;&nbsp;Indented paragraph line using non-breaking spaces.

### Links & Images

- **Hyperlinks with tooltips:** [Typecraft on GitHub](https://github.com/thurrott/Typecraft-Rust "Open the Typecraft repository")
- **Autolinks:** <https://www.thurrott.com>
- **Email & anchor links:** `mailto:` links and internal [anchor jumps](#shortcuts) (`{mod_key}+Click` to follow)
- **Web & local images:** insert online images or relative paths (`![Alt text](images/photo.jpg "Title")`), plus `<img width="...">` sizing

### Interactive Task Lists

- [x] WYSIWYG, Side-by-Side, and Source Code modes
- [x] Full Common, Advanced, and extended Markdown syntax
- [x] Light, Dark, Warm, and Monochrome themes
- [ ] Write the next chapter of my book
- [ ] Export finished document to HTML or PDF

### Aligned Markdown Tables

| Feature | Alignment | Shortcut / Syntax |
| :--- | :---: | ---: |
| Bold | Left | `{mod_key}+B` |
| Italic | Center | `{mod_key}+I` |
| Strikethrough | Center | `{mod_key}+Shift+X` |
| Inline Code | Right | `{mod_key}+E` |
| Insert Link | Right | `{mod_key}+K` |

### Code Blocks & LaTeX Math

Fenced code blocks work with both triple backticks (`` ``` ``) and triple tildes (`~~~`):

```rust
fn reading_time_minutes(words: usize) -> usize {{
    words.div_ceil(200)
}}
```

Block equations and inline equations like $E = mc^2$ and $a^2 + b^2 = c^2$ flow naturally with your writing:

$$
f(x) = \int_{{-\infty}}^{{\infty}} \hat{{f}}(\xi)\,e^{{2 \pi i \xi x}}\,d\xi
$$

### Blockquotes & Line Breaks

> "Simplicity is about subtracting the obvious and adding the meaningful."  
> — John Maeda, *The Laws of Simplicity*
>
> Multi-paragraph blockquotes and hard line breaks (two trailing spaces, trailing `\`, or `<br>`) all render and save cleanly.

---

## Themes, Focus & Export

Open the `⋯` menu to customize your workspace:

- **Themes:** Light, Dark, Warm, and Monochrome, plus a built-in Theme Editor and Typora-compatible `.css` custom themes (with optional themed HTML/PDF export)
- **Typography:** Modern Sans, Monospace / Duospace, and Editorial Serif
- **Text Size:** Scale comfortably with `{mod_key}++`, `{mod_key}+-`, and `{mod_key}+0`
- **Writing Aids:** Focus Mode (dims inactive paragraphs), Typewriter Mode, Document Outline sidebar, and Find (`{mod_key}+F`)
- **Export & Sharing:** Copy Clean HTML (`{mod_key}+Shift+C`), Export to standalone HTML, or Export to PDF

---

{{#shortcuts}}
## Keyboard Shortcuts

- **{mod_key} + B**: Bold
- **{mod_key} + I**: Italic
- **{mod_key} + Shift + X**: Strikethrough
- **{mod_key} + E**: Inline code
- **{mod_key} + K**: Insert link
- **{mod_key} + 1..6**: Set Heading 1 to 6
- **{mod_key} + Shift + 0**: Normal paragraph / clear formatting
- **{mod_key} + Shift + C**: Copy selected clean HTML
- **{mod_key} + + / - / 0**: Increase, decrease, or reset text size
- **{mod_key} + \\**: Toggle Side-by-Side mode (Source + WYSIWYG)
- **{mod_key} + /**: Toggle Source Code mode
- **{mod_key} + S / {mod_key} + Shift + S**: Save / Save As
- **{mod_key} + O / {mod_key} + N / {mod_key} + F**: Open / New / Find
- **Tab / Shift + Tab**: Indent or outdent lists"#
    )
}

fn sanitize_style_block(css: &str) -> String {
    let mut out = String::with_capacity(css.len());
    let lower = css.to_ascii_lowercase();
    let mut i = 0;
    while let Some(rel) = lower[i..].find("</style") {
        let abs = i + rel;
        out.push_str(&css[i..abs]);
        out.push_str("<\\/style");
        i = abs + 7;
    }
    out.push_str(&css[i..]);
    out
}

pub fn generate_standalone_html(
    title: &str,
    body_html: &str,
    theme_css: Option<&str>,
) -> String {
    let raw_title = if title.is_empty() { "Document" } else { title };
    let safe_title = raw_title
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;");

    let extra_theme_style = theme_css
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|css| {
            let safe_css = sanitize_style_block(css);
            format!(
                "\n<style id=\"typecraft-export-theme\">\n{safe_css}\n  @media print {{\n    html, body {{\n      -webkit-print-color-adjust: exact;\n      print-color-adjust: exact;\n    }}\n  }}\n</style>"
            )
        })
        .unwrap_or_default();

    format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{safe_title}</title>
<style>
  body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    line-height: 1.65;
    color: #24292f;
    max-width: 820px;
    margin: 40px auto;
    padding: 0 24px;
  }}
  h1, h2, h3, h4, h5, h6 {{
    font-weight: 700;
    margin-top: 1.5em;
    margin-bottom: 0.5em;
    line-height: 1.25;
  }}
  h1 {{ font-size: 2em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.3em; }}
  h2 {{ font-size: 1.5em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.25em; }}
  p {{ margin: 0.8em 0; }}
  blockquote {{
    border-left: 4px solid #3b82f6;
    padding: 0.4em 1em;
    background: #f8fafc;
    color: #6e7781;
    margin: 1em 0;
  }}
  table {{
    border-collapse: collapse;
    width: 100%;
    margin: 1.2em 0;
  }}
  th, td {{
    border: 1px solid #d0d7de;
    padding: 8px 12px;
    text-align: left;
  }}
  th {{ background-color: #f1f5f9; }}
  pre {{
    background: #f6f8fa;
    border: 1px solid #d0d7de;
    padding: 14px;
    border-radius: 6px;
    overflow-x: auto;
    font-family: monospace;
  }}
  pre code {{
    background: none;
    padding: 0;
    font-size: inherit;
  }}
  code {{
    background: #f6f8fa;
    padding: 2px 4px;
    border-radius: 4px;
    font-size: 0.9em;
  }}
  mark {{ background: #fef08a; padding: 0 2px; border-radius: 2px; }}
  li:has(> input[type="checkbox"]) {{ list-style: none; }}
  img {{ max-width: 100%; height: auto; }}
  @media print {{
    body {{ max-width: 100%; margin: 0; padding: 0; }}
  }}
</style>{extra_theme_style}
</head>
<body>
{body_html}
</body>
</html>
"#
    )
}

pub fn strip_markdown_ext(title: &str) -> String {
    let base = if title.is_empty() { "Document" } else { title };
    let lower = base.to_ascii_lowercase();
    for ext in [".markdown", ".md", ".txt"] {
        if lower.ends_with(ext) && base.len() > ext.len() {
            return base[..base.len() - ext.len()].to_string();
        }
    }
    base.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_markdown_extensions() {
        assert_eq!(strip_markdown_ext("Notes.md"), "Notes");
        assert_eq!(strip_markdown_ext("README.MARKDOWN"), "README");
        assert_eq!(strip_markdown_ext("draft.txt"), "draft");
        assert_eq!(strip_markdown_ext("plain"), "plain");
        assert_eq!(strip_markdown_ext(""), "Document");
    }

    #[test]
    fn escapes_html_title_and_embeds_body() {
        let html = generate_standalone_html("A <B> & \"C\"", "<h1>Hello</h1>", None);
        assert!(html.contains("<title>A &lt;B&gt; &amp; &quot;C&quot;</title>"));
        assert!(html.contains("<h1>Hello</h1>"));
        assert!(html.starts_with("<!DOCTYPE html>"));
        assert!(!html.contains("typecraft-export-theme"));
    }

    #[test]
    fn embeds_optional_theme_css_safely() {
        let html = generate_standalone_html(
            "Themed",
            "<p>Hi</p>",
            Some("body { background: #1e1e24; } </style><script>alert(1)</script>"),
        );
        assert!(html.contains("typecraft-export-theme"));
        assert!(html.contains("body { background: #1e1e24; }"));
        assert!(!html.contains("</style><script>"));
        assert!(html.contains("print-color-adjust: exact"));
    }

    #[test]
    fn sample_document_is_platform_appropriate() {
        let doc = sample_document();
        assert!(doc.starts_with("# Welcome to Typecraft"));
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        {
            assert!(doc.contains("`Cmd+B`"));
            assert!(!doc.contains("Windows"));
        }
        #[cfg(not(any(target_os = "macos", target_os = "ios")))]
        {
            assert!(doc.contains("`Ctrl+B`"));
        }
    }
}

