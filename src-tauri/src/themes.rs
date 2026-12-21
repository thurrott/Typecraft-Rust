use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub const CUSTOM_THEME_PREFIX: &str = "custom:";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomTheme {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub base: String,
    pub css: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_path: Option<String>,
}

pub fn sanitize_slug(input: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in input.trim().chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            out.push(lower);
            prev_dash = false;
        } else if (lower == '-' || lower == '_' || lower.is_whitespace())
            && !out.is_empty()
            && !prev_dash
        {
            out.push('-');
            prev_dash = true;
        }
        if out.len() >= 48 {
            break;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "custom-theme".to_string()
    } else {
        trimmed
    }
}

pub fn prettify_slug(slug: &str) -> String {
    let words: Vec<String> = slug
        .split(|c: char| c == '-' || c == '_' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => {
                    let mut s = first.to_uppercase().to_string();
                    s.push_str(&chars.as_str().to_lowercase());
                    s
                }
                None => String::new(),
            }
        })
        .collect();
    if words.is_empty() {
        "Custom Theme".to_string()
    } else {
        words.join(" ")
    }
}

fn parse_hex_color(raw: &str) -> Option<(u8, u8, u8)> {
    let hex = raw.trim().strip_prefix('#')?;
    match hex.len() {
        3 | 4 => {
            let r = u8::from_str_radix(&hex[0..1], 16).ok()? * 17;
            let g = u8::from_str_radix(&hex[1..2], 16).ok()? * 17;
            let b = u8::from_str_radix(&hex[2..3], 16).ok()? * 17;
            Some((r, g, b))
        }
        6 | 8 => {
            let r = u8::from_str_radix(&hex[0..2], 16).ok()?;
            let g = u8::from_str_radix(&hex[2..4], 16).ok()?;
            let b = u8::from_str_radix(&hex[4..6], 16).ok()?;
            Some((r, g, b))
        }
        _ => None,
    }
}

fn parse_rgb_color(raw: &str) -> Option<(u8, u8, u8)> {
    let lower = raw.trim().to_ascii_lowercase();
    let inner = lower
        .strip_prefix("rgba(")
        .or_else(|| lower.strip_prefix("rgb("))?
        .split(')')
        .next()?;
    let parts: Vec<&str> = inner
        .split(|c: char| c == ',' || c == '/' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .collect();
    if parts.len() < 3 {
        return None;
    }
    let parse_chan = |s: &str| -> Option<u8> {
        let s = s.trim();
        if let Some(pct) = s.strip_suffix('%') {
            let val: f64 = pct.parse().ok()?;
            Some(((val / 100.0) * 255.0).round().clamp(0.0, 255.0) as u8)
        } else {
            let val: f64 = s.parse().ok()?;
            Some(val.round().clamp(0.0, 255.0) as u8)
        }
    };
    Some((
        parse_chan(parts[0])?,
        parse_chan(parts[1])?,
        parse_chan(parts[2])?,
    ))
}

fn parse_css_color(raw: &str) -> Option<(u8, u8, u8)> {
    let cleaned = raw
        .trim()
        .trim_end_matches("!important")
        .trim();
    if cleaned.starts_with('#') {
        let token = cleaned
            .split(|c: char| c.is_whitespace() || c == ';' || c == ')')
            .next()
            .unwrap_or(cleaned);
        return parse_hex_color(token);
    }
    if cleaned.to_ascii_lowercase().starts_with("rgb") {
        return parse_rgb_color(cleaned);
    }
    match cleaned.to_ascii_lowercase().as_str() {
        "black" => Some((0, 0, 0)),
        "white" => Some((255, 255, 255)),
        _ => None,
    }
}

pub fn is_dark_rgb(r: u8, g: u8, b: u8) -> bool {
    let lum = 0.2126 * (r as f64) + 0.7152 * (g as f64) + 0.0722 * (b as f64);
    lum < 128.0
}

fn strip_css_comments(css: &str) -> String {
    let mut out = String::with_capacity(css.len());
    let bytes = css.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if i + 1 < bytes.len() && bytes[i] == b'/' && bytes[i + 1] == b'*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                i += 1;
            }
            if i + 1 < bytes.len() {
                i += 2;
            }
            out.push(' ');
        } else {
            let ch = css[i..].chars().next().unwrap();
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    out
}

fn find_css_property_color(css: &str, prop: &str) -> Option<(u8, u8, u8)> {
    let lower = css.to_ascii_lowercase();
    let prop_lower = prop.to_ascii_lowercase();
    let mut search_start = 0;
    while let Some(idx) = lower[search_start..].find(&prop_lower) {
        let abs_idx = search_start + idx;
        let before_ok = abs_idx == 0
            || matches!(
                lower.as_bytes()[abs_idx - 1],
                b'{' | b';' | b' ' | b'\t' | b'\n' | b'\r'
            );
        let after_prop = abs_idx + prop_lower.len();
        if before_ok {
            let rest = &css[after_prop..];
            let trimmed = rest.trim_start();
            if let Some(after_colon) = trimmed.strip_prefix(':') {
                let val = after_colon
                    .split(|c| c == ';' || c == '}')
                    .next()
                    .unwrap_or("")
                    .trim();
                if let Some(rgb) = parse_css_color(val) {
                    return Some(rgb);
                }
            }
        }
        search_start = after_prop;
    }
    None
}

fn find_selector_bg_color(css: &str, selector: &str) -> Option<(u8, u8, u8)> {
    let lower = css.to_ascii_lowercase();
    let sel_lower = selector.to_ascii_lowercase();
    let mut pos = 0;
    while let Some(open_brace) = lower[pos..].find('{') {
        let brace_abs = pos + open_brace;
        let header = lower[pos..brace_abs].trim();
        let close_rel = lower[brace_abs + 1..].find('}')?;
        let block = &css[brace_abs + 1..brace_abs + 1 + close_rel];

        let matches_selector = header.split(',').any(|part| {
            let p = part.trim();
            p == sel_lower
                || p.ends_with(&format!(" {sel_lower}"))
                || p == format!("html, {sel_lower}")
        });
        if matches_selector {
            if let Some(rgb) = find_css_property_color(block, "background-color")
                .or_else(|| find_css_property_color(block, "background"))
            {
                return Some(rgb);
            }
        }
        pos = brace_abs + 1 + close_rel + 1;
    }
    None
}

pub fn detect_theme_base(css: &str) -> &'static str {
    let cleaned = strip_css_comments(css);
    if let Some((r, g, b)) = find_css_property_color(&cleaned, "--bg-color")
        .or_else(|| find_selector_bg_color(&cleaned, "body"))
        .or_else(|| find_selector_bg_color(&cleaned, "html"))
        .or_else(|| find_selector_bg_color(&cleaned, "#write"))
        .or_else(|| find_selector_bg_color(&cleaned, "#editor"))
    {
        return if is_dark_rgb(r, g, b) {
            "dark"
        } else {
            "light"
        };
    }
    "light"
}

pub fn parse_theme_metadata(css: &str, slug: &str) -> (String, String) {
    let mut name: Option<String> = None;
    let mut base: Option<String> = None;

    if let Some(start) = css.find("/*") {
        if let Some(end_rel) = css[start + 2..].find("*/") {
            let comment = &css[start + 2..start + 2 + end_rel];
            if comment.contains("@typecraft-theme") {
                for line in comment.lines() {
                    let clean = line.trim().trim_start_matches('*').trim();
                    if let Some(val) = clean
                        .strip_prefix("name:")
                        .or_else(|| clean.strip_prefix("Name:"))
                    {
                        let v = val.trim();
                        if !v.is_empty() {
                            name = Some(v.to_string());
                        }
                    } else if let Some(val) = clean
                        .strip_prefix("base:")
                        .or_else(|| clean.strip_prefix("Base:"))
                    {
                        let v = val.trim().to_ascii_lowercase();
                        if v == "dark" || v == "light" {
                            base = Some(v);
                        }
                    }
                }
            }
        }
    }

    let final_name = name.unwrap_or_else(|| prettify_slug(slug));
    let final_base = base.unwrap_or_else(|| detect_theme_base(css).to_string());
    (final_name, final_base)
}

pub fn get_themes_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|dir| dir.join("themes"))
}

fn read_theme_file(path: &Path) -> Option<CustomTheme> {
    let stem = path.file_stem()?.to_string_lossy().to_string();
    let slug = sanitize_slug(&stem);
    let css = fs::read_to_string(path).ok()?;
    let (name, base) = parse_theme_metadata(&css, &slug);
    Some(CustomTheme {
        id: format!("{CUSTOM_THEME_PREFIX}{slug}"),
        slug,
        name,
        base,
        css,
        file_path: Some(path.to_string_lossy().to_string()),
    })
}

pub fn list_themes(app: &AppHandle) -> Vec<CustomTheme> {
    let Some(dir) = get_themes_dir(app) else {
        return Vec::new();
    };
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut themes = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_css = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("css"))
            .unwrap_or(false);
        if !is_css {
            continue;
        }
        if let Some(theme) = read_theme_file(&path) {
            themes.push(theme);
        }
    }
    themes.sort_by(|a, b| {
        a.name
            .to_ascii_lowercase()
            .cmp(&b.name.to_ascii_lowercase())
    });
    themes
}

fn unique_slug_in_dir(dir: &Path, desired: &str) -> String {
    let base_slug = sanitize_slug(desired);
    if !dir.join(format!("{base_slug}.css")).exists() {
        return base_slug;
    }
    for n in 2..1000 {
        let candidate = format!("{base_slug}-{n}");
        if !dir.join(format!("{candidate}.css")).exists() {
            return candidate;
        }
    }
    format!("{base_slug}-copy")
}

fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    let tmp = path.with_extension("css.tmp");
    fs::write(&tmp, content).map_err(|e| format!("Failed to write theme file: {e}"))?;
    if fs::rename(&tmp, path).is_err() {
        fs::copy(&tmp, path).map_err(|e| format!("Failed to finalize theme file: {e}"))?;
        let _ = fs::remove_file(&tmp);
    }
    Ok(())
}

pub fn save_theme(
    app: &AppHandle,
    existing_slug: Option<&str>,
    name: &str,
    base: &str,
    css: &str,
) -> Result<CustomTheme, String> {
    let dir = get_themes_dir(app).ok_or_else(|| "Could not resolve themes directory".to_string())?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create themes directory: {e}"))?;

    let target_slug = match existing_slug.map(str::trim).filter(|s| !s.is_empty()) {
        Some(s) => sanitize_slug(s),
        None => unique_slug_in_dir(&dir, name),
    };

    let target_path = dir.join(format!("{target_slug}.css"));
    write_atomic(&target_path, css)?;

    let (parsed_name, parsed_base) = parse_theme_metadata(css, &target_slug);
    let final_name = if name.trim().is_empty() {
        parsed_name
    } else {
        name.trim().to_string()
    };
    let final_base = match base.trim().to_ascii_lowercase().as_str() {
        "dark" => "dark".to_string(),
        "light" => "light".to_string(),
        _ => parsed_base,
    };

    Ok(CustomTheme {
        id: format!("{CUSTOM_THEME_PREFIX}{target_slug}"),
        slug: target_slug,
        name: final_name,
        base: final_base,
        css: css.to_string(),
        file_path: Some(target_path.to_string_lossy().to_string()),
    })
}

pub fn import_theme_css(
    app: &AppHandle,
    filename: &str,
    css: &str,
) -> Result<CustomTheme, String> {
    let dir = get_themes_dir(app).ok_or_else(|| "Could not resolve themes directory".to_string())?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create themes directory: {e}"))?;

    let stem = Path::new(filename)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("imported-theme");
    let (parsed_name, parsed_base) = parse_theme_metadata(css, &sanitize_slug(stem));
    let slug = unique_slug_in_dir(&dir, stem);
    let target_path = dir.join(format!("{slug}.css"));
    write_atomic(&target_path, css)?;

    Ok(CustomTheme {
        id: format!("{CUSTOM_THEME_PREFIX}{slug}"),
        slug,
        name: parsed_name,
        base: parsed_base,
        css: css.to_string(),
        file_path: Some(target_path.to_string_lossy().to_string()),
    })
}

pub fn delete_theme(app: &AppHandle, id_or_slug: &str) -> Result<bool, String> {
    let dir = get_themes_dir(app).ok_or_else(|| "Could not resolve themes directory".to_string())?;
    let raw = id_or_slug
        .strip_prefix(CUSTOM_THEME_PREFIX)
        .unwrap_or(id_or_slug);
    let slug = sanitize_slug(raw);
    let target = dir.join(format!("{slug}.css"));
    if !target.exists() {
        return Ok(false);
    }
    fs::remove_file(&target).map_err(|e| format!("Failed to delete theme: {e}"))?;
    Ok(true)
}

pub fn resolve_theme_base(app: &AppHandle, theme_id: &str) -> String {
    if theme_id == "dark" {
        return "dark".to_string();
    }
    if let Some(slug) = theme_id.strip_prefix(CUSTOM_THEME_PREFIX) {
        if let Some(dir) = get_themes_dir(app) {
            let path = dir.join(format!("{}.css", sanitize_slug(slug)));
            if let Some(theme) = read_theme_file(&path) {
                return theme.base;
            }
        }
    }
    "light".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_and_prettifies_slugs() {
        assert_eq!(sanitize_slug("Editorial Slate!"), "editorial-slate");
        assert_eq!(sanitize_slug("  My___Dark   Theme  "), "my-dark-theme");
        assert_eq!(sanitize_slug("!!!"), "custom-theme");
        assert_eq!(prettify_slug("drake-dark"), "Drake Dark");
        assert_eq!(prettify_slug("newsprint"), "Newsprint");
    }

    #[test]
    fn parses_typecraft_theme_header() {
        let css = r#"/* @typecraft-theme
 * name: Midnight Ink
 * base: dark
 */
:root { --bg-color: #111827; }"#;
        let (name, base) = parse_theme_metadata(css, "midnight-ink");
        assert_eq!(name, "Midnight Ink");
        assert_eq!(base, "dark");
    }

    #[test]
    fn auto_detects_typora_theme_light_and_dark_bases() {
        let typora_dark = r#"
        :root {
            --bg-color: #1e1e24;
            --text-color: #e2e8f0;
        }
        #write { max-width: 860px; }
        "#;
        let (name_dark, base_dark) = parse_theme_metadata(typora_dark, "night-owl");
        assert_eq!(name_dark, "Night Owl");
        assert_eq!(base_dark, "dark");

        let typora_light = r#"
        body {
            background-color: #f3f2ee;
            color: #1f0909;
        }
        "#;
        let (name_light, base_light) = parse_theme_metadata(typora_light, "newsprint");
        assert_eq!(name_light, "Newsprint");
        assert_eq!(base_light, "light");

        let rgb_dark = "body { background: rgb(18, 20, 26); }";
        assert_eq!(detect_theme_base(rgb_dark), "dark");
    }
}
