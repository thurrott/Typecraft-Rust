use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

pub const MAX_RECENTS: usize = 15;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentDocument {
    pub path: String,
    pub name: String,
    pub last_opened: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowBounds {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub x: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub y: Option<i32>,
    pub width: u32,
    pub height: u32,
}

impl Default for WindowBounds {
    fn default() -> Self {
        Self {
            x: None,
            y: None,
            width: 1100,
            height: 780,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Prefs {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_font")]
    pub font: String,
    #[serde(default = "default_font_size")]
    pub font_size: u16,
    #[serde(default)]
    pub focus_mode: bool,
    #[serde(default)]
    pub typewriter_mode: bool,
    #[serde(default = "default_true")]
    pub show_formatting_toolbar: bool,
    #[serde(default)]
    pub source_mode: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub view_mode: Option<String>,
    #[serde(default)]
    pub is_maximized: bool,
    #[serde(default)]
    pub export_with_theme: bool,
    #[serde(default)]
    pub recent_documents: Vec<RecentDocument>,
    #[serde(default)]
    pub window_bounds: WindowBounds,
}

fn default_theme() -> String {
    "default".to_string()
}

fn default_font() -> String {
    "sans".to_string()
}

fn default_font_size() -> u16 {
    17
}

fn clamp_font_size(size: u16) -> u16 {
    size.clamp(12, 32)
}

fn default_true() -> bool {
    true
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            font: default_font(),
            font_size: default_font_size(),
            focus_mode: false,
            typewriter_mode: false,
            show_formatting_toolbar: true,
            source_mode: false,
            view_mode: Some("wysiwyg".to_string()),
            is_maximized: false,
            export_with_theme: false,
            recent_documents: Vec::new(),
            window_bounds: WindowBounds::default(),
        }
    }
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PartialPrefs {
    pub theme: Option<String>,
    pub font: Option<String>,
    pub font_size: Option<u16>,
    pub focus_mode: Option<bool>,
    pub typewriter_mode: Option<bool>,
    pub show_formatting_toolbar: Option<bool>,
    pub source_mode: Option<bool>,
    pub view_mode: Option<String>,
    pub is_maximized: Option<bool>,
    pub export_with_theme: Option<bool>,
    pub recent_documents: Option<Vec<RecentDocument>>,
    pub window_bounds: Option<WindowBounds>,
}

impl Prefs {
    pub fn apply_partial(&mut self, partial: PartialPrefs) {
        if let Some(v) = partial.theme {
            self.theme = v;
        }
        if let Some(v) = partial.font {
            self.font = v;
        }
        if let Some(v) = partial.font_size {
            self.font_size = clamp_font_size(v);
        }
        if let Some(v) = partial.focus_mode {
            self.focus_mode = v;
        }
        if let Some(v) = partial.typewriter_mode {
            self.typewriter_mode = v;
        }
        if let Some(v) = partial.show_formatting_toolbar {
            self.show_formatting_toolbar = v;
        }
        if let Some(v) = partial.source_mode {
            self.source_mode = v;
        }
        if let Some(v) = partial.view_mode {
            let normalized = match v.as_str() {
                "source" => "source",
                "split" => "split",
                _ => "wysiwyg",
            };
            self.view_mode = Some(normalized.to_string());
            self.source_mode = normalized == "source";
        }
        if let Some(v) = partial.is_maximized {
            self.is_maximized = v;
        }
        if let Some(v) = partial.export_with_theme {
            self.export_with_theme = v;
        }
        if let Some(v) = partial.recent_documents {
            self.recent_documents = v;
        }
        if let Some(v) = partial.window_bounds {
            self.window_bounds = v;
        }
    }
}

pub fn get_prefs_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join("typecraft_prefs.json"))
}

pub fn load_prefs(app: &AppHandle) -> Prefs {
    let Some(prefs_path) = get_prefs_path(app) else {
        return Prefs::default();
    };
    match fs::read_to_string(&prefs_path) {
        Ok(raw) => serde_json::from_str::<Prefs>(&raw).unwrap_or_default(),
        Err(_) => Prefs::default(),
    }
}

pub fn save_prefs(app: &AppHandle, prefs: &Prefs) {
    let Some(prefs_path) = get_prefs_path(app) else {
        return;
    };
    if let Some(parent) = prefs_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(prefs) {
        let tmp_path = prefs_path.with_extension("json.tmp");
        if fs::write(&tmp_path, json).is_ok() {
            if fs::rename(&tmp_path, &prefs_path).is_err() {
                let _ = fs::copy(&tmp_path, &prefs_path);
                let _ = fs::remove_file(&tmp_path);
            }
        }
    }
}

pub fn normalize_path(path: &Path) -> PathBuf {
    match fs::canonicalize(path) {
        Ok(canon) => {
            let s = canon.to_string_lossy();
            if let Some(stripped) = s.strip_prefix(r"\\?\") {
                PathBuf::from(stripped)
            } else {
                canon
            }
        }
        Err(_) => path.to_path_buf(),
    }
}

pub fn add_recent_document(
    app: &AppHandle,
    file_id: &str,
    title: Option<&str>,
) -> Vec<RecentDocument> {
    let mut prefs = load_prefs(app);
    let norm_lower = file_id.to_lowercase();

    prefs
        .recent_documents
        .retain(|item| item.path.to_lowercase() != norm_lower);

    let name = title
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or_else(|| {
            Path::new(file_id)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
        })
        .unwrap_or_else(|| "Untitled.md".to_string());

    let last_opened = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    prefs.recent_documents.insert(
        0,
        RecentDocument {
            path: file_id.to_string(),
            name,
            last_opened,
        },
    );
    prefs.recent_documents.truncate(MAX_RECENTS);
    save_prefs(app, &prefs);
    prefs.recent_documents
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn font_size_defaults_and_clamps() {
        let mut prefs: Prefs = serde_json::from_str(r#"{"theme":"dark"}"#).unwrap();
        assert_eq!(prefs.font_size, 17);

        prefs.apply_partial(PartialPrefs {
            font_size: Some(4),
            ..Default::default()
        });
        assert_eq!(prefs.font_size, 12);

        prefs.apply_partial(PartialPrefs {
            font_size: Some(99),
            ..Default::default()
        });
        assert_eq!(prefs.font_size, 32);

        prefs.apply_partial(PartialPrefs {
            font_size: Some(21),
            ..Default::default()
        });
        assert_eq!(prefs.font_size, 21);
    }

    #[test]
    fn view_mode_normalizes_and_syncs_source_mode() {
        let mut prefs: Prefs = serde_json::from_str(r#"{"sourceMode":true}"#).unwrap();
        assert!(prefs.source_mode);
        assert_eq!(prefs.view_mode, None);

        prefs.apply_partial(PartialPrefs {
            view_mode: Some("split".to_string()),
            ..Default::default()
        });
        assert_eq!(prefs.view_mode.as_deref(), Some("split"));
        assert!(!prefs.source_mode);

        prefs.apply_partial(PartialPrefs {
            view_mode: Some("source".to_string()),
            ..Default::default()
        });
        assert_eq!(prefs.view_mode.as_deref(), Some("source"));
        assert!(prefs.source_mode);

        prefs.apply_partial(PartialPrefs {
            view_mode: Some("invalid".to_string()),
            ..Default::default()
        });
        assert_eq!(prefs.view_mode.as_deref(), Some("wysiwyg"));
        assert!(!prefs.source_mode);
    }
}
