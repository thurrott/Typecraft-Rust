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
    #[serde(default)]
    pub focus_mode: bool,
    #[serde(default)]
    pub typewriter_mode: bool,
    #[serde(default = "default_true")]
    pub show_formatting_toolbar: bool,
    #[serde(default)]
    pub is_maximized: bool,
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

fn default_true() -> bool {
    true
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            font: default_font(),
            focus_mode: false,
            typewriter_mode: false,
            show_formatting_toolbar: true,
            is_maximized: false,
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
    pub focus_mode: Option<bool>,
    pub typewriter_mode: Option<bool>,
    pub show_formatting_toolbar: Option<bool>,
    pub is_maximized: Option<bool>,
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
        if let Some(v) = partial.focus_mode {
            self.focus_mode = v;
        }
        if let Some(v) = partial.typewriter_mode {
            self.typewriter_mode = v;
        }
        if let Some(v) = partial.show_formatting_toolbar {
            self.show_formatting_toolbar = v;
        }
        if let Some(v) = partial.is_maximized {
            self.is_maximized = v;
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
            // On Windows, fs::rename fails if target exists in some cases; remove or fallback
            if fs::rename(&tmp_path, &prefs_path).is_err() {
                let _ = fs::copy(&tmp_path, &prefs_path);
                let _ = fs::remove_file(&tmp_path);
            }
        }
    }
}

pub fn normalize_path(path: &Path) -> PathBuf {
    // Prefer canonicalized path without the \\?\ UNC prefix on Windows for clean display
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

pub fn add_recent_document(app: &AppHandle, file_path: &Path, title: Option<&str>) -> Vec<RecentDocument> {
    let mut prefs = load_prefs(app);
    let normalized = normalize_path(file_path);
    let norm_str = normalized.to_string_lossy().to_string();
    let norm_lower = norm_str.to_lowercase();

    prefs
        .recent_documents
        .retain(|item| item.path.to_lowercase() != norm_lower);

    let name = title
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or_else(|| {
            normalized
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
            path: norm_str,
            name,
            last_opened,
        },
    );
    prefs.recent_documents.truncate(MAX_RECENTS);
    save_prefs(app, &prefs);
    prefs.recent_documents
}
