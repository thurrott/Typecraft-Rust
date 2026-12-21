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

{intro}

---

## 🚀 Live Markdown Features

As you type Markdown syntax, elements transform into rendered typography in real time.

### 1. Interactive Task Lists
- [x] Hardware keyboard shortcut integration
- [x] Fluid WYSIWYG inline formatting
- [ ] Write chapter 1 of my new book
- [ ] Review document outline in sidebar

### 2. Live Markdown Tables

| Shortcut | Action | Description |
|---|---|---|
| `{mod_key}+B` | Bold | Emphasize selected text |
| `{mod_key}+I` | Italic | Italicize text |
| `{mod_key}+1..6` | Heading | Convert to H1 through H6 |
| `{mod_key}+S` | Save | Save document |
| `{mod_key}+F` | Find | Search text inside document |

### 3. LaTeX Math Expressions

Block equations render beautifully:

$$
f(x) = \int_{{-\infty}}^{{\infty}} \hat{{f}}(\xi)\,e^{{2 \pi i \xi x}}\,d\xi
$$

Inline equations like $E = mc^2$ and $a^2 + b^2 = c^2$ flow with your paragraphs.

### 4. Code Blocks with Syntax

```kotlin
fun calculateReadingTime(words: Int): Int {{
    val wordsPerMinute = 200
    return Math.ceil(words.toDouble() / wordsPerMinute).toInt()
}}
```

> "Simplicity is about subtracting the obvious and adding the meaningful."  
> — John Maeda, *The Laws of Simplicity*

---

## ⌨️ Keyboard Shortcuts

Typecraft supports full keyboard workflows on desktop and hardware keyboards:
- **{mod_key} + B**: Bold
- **{mod_key} + I**: Italic
- **{mod_key} + K**: Insert link
- **{mod_key} + 1..6**: Set Heading 1 to 6
- **{mod_key} + Shift + 0**: Normal text paragraph
- **{mod_key} + + / - / 0**: Increase, decrease, or reset font size
- **{mod_key} + S**: Save file
- **{mod_key} + O**: Open document
- **{mod_key} + N**: New document
- **{mod_key} + /**: Toggle Source Code mode
- **{mod_key} + \**: Toggle Side-by-Side mode (Source + WYSIWYG)
- **Tab / Shift+Tab**: Indent or outdent lists
- **Focus Mode**: Access from the menu to dim all inactive paragraphs!"#
    )
}

pub fn generate_standalone_html(title: &str, body_html: &str) -> String {
    let raw_title = if title.is_empty() { "Document" } else { title };
    let safe_title = raw_title
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;");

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
  li:has(> input[type="checkbox"]) {{ list-style: none; }}
  img {{ max-width: 100%; height: auto; }}
  @media print {{
    body {{ max-width: 100%; margin: 0; padding: 0; }}
  }}
</style>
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
        let html = generate_standalone_html("A <B> & \"C\"", "<h1>Hello</h1>");
        assert!(html.contains("<title>A &lt;B&gt; &amp; &quot;C&quot;</title>"));
        assert!(html.contains("<h1>Hello</h1>"));
        assert!(html.starts_with("<!DOCTYPE html>"));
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

