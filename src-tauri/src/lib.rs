mod html_export;
mod pdf_export;
mod prefs;
mod themes;

use html_export::{generate_standalone_html, sample_document, strip_markdown_ext};
use prefs::{
    add_recent_document, load_prefs, normalize_path, save_prefs as persist_prefs, PartialPrefs,
    Prefs, RecentDocument,
};
use themes::CustomTheme;
#[cfg(desktop)]
use prefs::WindowBounds;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(desktop)]
use std::sync::atomic::AtomicU64;
use std::sync::Mutex;
#[cfg(desktop)]
use std::time::Duration;
use tauri::window::Color;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
#[cfg(any(desktop, target_os = "android", target_os = "ios"))]
use tauri::Emitter;
#[cfg(desktop)]
use tauri::{DragDropEvent, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::{DialogExt, FilePath};
#[cfg(target_os = "ios")]
use tauri_plugin_dialog::FileAccessMode;
use tauri_plugin_fs::{FsExt, OpenOptions};
use tauri_plugin_opener::OpenerExt;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PrintDocument {
    title: String,
    body_html: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    theme_css: Option<String>,
}

struct AppState {
    is_dirty: AtomicBool,
    force_quit: AtomicBool,
    #[cfg(windows)]
    close_dialog_open: AtomicBool,
    initial_state_loaded: AtomicBool,
    pending_file: Mutex<Option<FilePath>>,
    pending_print_doc: Mutex<Option<PrintDocument>>,
    #[cfg(desktop)]
    last_normal_bounds: Mutex<Option<WindowBounds>>,
    #[cfg(desktop)]
    persist_generation: AtomicU64,
}

impl AppState {
    fn new(pending_file: Option<FilePath>) -> Self {
        Self {
            is_dirty: AtomicBool::new(false),
            force_quit: AtomicBool::new(false),
            #[cfg(windows)]
            close_dialog_open: AtomicBool::new(false),
            initial_state_loaded: AtomicBool::new(false),
            pending_file: Mutex::new(pending_file),
            pending_print_doc: Mutex::new(None),
            #[cfg(desktop)]
            last_normal_bounds: Mutex::new(None),
            #[cfg(desktop)]
            persist_generation: AtomicU64::new(0),
        }
    }
}

// --- DTOs matching Typecraft's preload.js / app.js JSON shapes ---

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DocumentPayload {
    file_path: Option<String>,
    title: String,
    content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InitialStateResponse {
    prefs: Prefs,
    initial_file: Option<DocumentPayload>,
    sample_document: DocumentPayload,
    custom_themes: Vec<CustomTheme>,
    is_desktop: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenDialogResponse {
    canceled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    content: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    recent_documents: Option<Vec<RecentDocument>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenPathResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    content: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    recent_documents: Option<Vec<RecentDocument>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveFileRequest {
    file_path: Option<String>,
    title: Option<String>,
    content: String,
    #[serde(default)]
    force_save_as: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveFileResponse {
    canceled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    saved_as: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    recent_documents: Option<Vec<RecentDocument>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportRequest {
    title: Option<String>,
    body_html: String,
    #[serde(default)]
    theme_css: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveCustomThemeRequest {
    slug: Option<String>,
    name: String,
    base: String,
    css: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveCustomThemeResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    theme: Option<CustomTheme>,
    themes: Vec<CustomTheme>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DeleteCustomThemeResponse {
    deleted: bool,
    themes: Vec<CustomTheme>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ImportThemeResponse {
    canceled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    theme: Option<CustomTheme>,
    themes: Vec<CustomTheme>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportThemeRequest {
    name: Option<String>,
    css: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportThemeResponse {
    canceled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenThemesFolderResponse {
    opened: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportResponse {
    canceled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    opened_print_dialog: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    use_inline_print: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    print_html: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

// --- Cross-Platform File Helpers (Desktop Paths + Android content:// + iOS URLs) ---

fn percent_decode_segment(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = &input[i + 1..i + 3];
            if let Ok(val) = u8::from_str_radix(hex, 16) {
                out.push(val);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn parse_file_path(raw: &str) -> FilePath {
    if raw.contains("://") {
        if let Ok(url) = tauri::Url::parse(raw) {
            // Keep file:// URLs intact on iOS so tauri-plugin-fs invokes
            // startAccessingSecurityScopedResource() for Files / iCloud Drive documents.
            #[cfg(not(target_os = "ios"))]
            if url.scheme() == "file" {
                if let Ok(path) = url.to_file_path() {
                    return FilePath::Path(normalize_path(&path));
                }
            }
            return FilePath::Url(url);
        }
    }
    FilePath::Path(normalize_path(&PathBuf::from(raw)))
}

fn normalize_file_path(fp: FilePath) -> FilePath {
    match fp {
        FilePath::Path(p) => FilePath::Path(normalize_path(&p)),
        FilePath::Url(u) => {
            #[cfg(not(target_os = "ios"))]
            if u.scheme() == "file" {
                if let Ok(p) = u.to_file_path() {
                    return FilePath::Path(normalize_path(&p));
                }
            }
            FilePath::Url(u)
        }
    }
}

fn file_path_to_id_and_title(fp: &FilePath) -> (String, String) {
    match fp {
        FilePath::Path(p) => {
            let norm = normalize_path(p);
            let id = norm.to_string_lossy().to_string();
            let title = norm
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "Untitled.md".to_string());
            (id, title)
        }
        FilePath::Url(u) => {
            let id = u.to_string();
            let decoded = percent_decode_segment(u.path());
            let title = decoded
                .rsplit(['/', ':', '\\'])
                .find(|seg| !seg.is_empty())
                .map(String::from)
                .unwrap_or_else(|| "Untitled.md".to_string());
            (id, title)
        }
    }
}

fn read_file_text(app: &AppHandle, fp: FilePath) -> Result<String, String> {
    match fp {
        FilePath::Path(p) => std::fs::read_to_string(&p).map_err(|e| e.to_string()),
        FilePath::Url(u) => app
            .fs()
            .read_to_string(FilePath::Url(u))
            .map_err(|e| e.to_string()),
    }
}

fn write_file_bytes(app: &AppHandle, fp: FilePath, data: &[u8]) -> Result<(), String> {
    match fp {
        FilePath::Path(p) => std::fs::write(&p, data).map_err(|e| e.to_string()),
        FilePath::Url(u) => {
            let mut opts = OpenOptions::new();
            opts.write(true).create(true).truncate(true);
            let mut file = app
                .fs()
                .open(FilePath::Url(u), opts)
                .map_err(|e| e.to_string())?;
            file.write_all(data).map_err(|e| e.to_string())
        }
    }
}

#[cfg(desktop)]
fn extract_file_arg<I, S>(args: I) -> Option<FilePath>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    for arg in args.into_iter().skip(1) {
        let s = arg.as_ref().trim();
        if s.is_empty() || s.starts_with('-') {
            continue;
        }
        let path = PathBuf::from(s);
        if path.exists() && path.is_file() {
            return Some(FilePath::Path(normalize_path(&path)));
        }
    }
    None
}

fn is_allowed_external_url(url: &str) -> bool {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        return true;
    }
    if let Some(rest) = lower.strip_prefix("mailto:") {
        let addr = rest.trim_start_matches('/');
        return !addr.is_empty() && !trimmed.chars().any(|c| c.is_control());
    }
    false
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn image_mime_for_path(path: &std::path::Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "svg" => Some("image/svg+xml"),
        "bmp" => Some("image/bmp"),
        "ico" => Some("image/x-icon"),
        "avif" => Some("image/avif"),
        _ => None,
    }
}

fn resolve_image_candidate_path(doc_path: Option<&str>, src: &str) -> Option<PathBuf> {
    let trimmed = src.trim();
    if trimmed.is_empty() {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("data:")
        || lower.starts_with("blob:")
        || lower.starts_with("mailto:")
    {
        return None;
    }

    // Strip optional query/hash from local file references
    let clean_src = trimmed
        .split(['?', '#'])
        .next()
        .unwrap_or(trimmed)
        .trim();
    if clean_src.is_empty() {
        return None;
    }

    // Handle file:// URL directly
    if clean_src.to_ascii_lowercase().starts_with("file://") {
        if let Ok(url) = tauri::Url::parse(clean_src) {
            if let Ok(path) = url.to_file_path() {
                return Some(normalize_path(&path));
            }
        }
        return None;
    }

    let raw_rel = PathBuf::from(clean_src);
    if raw_rel.is_absolute() {
        return Some(normalize_path(&raw_rel));
    }

    let doc_str = doc_path?.trim();
    if doc_str.is_empty() {
        return None;
    }

    let base_dir = if doc_str.to_ascii_lowercase().starts_with("file://") {
        tauri::Url::parse(doc_str)
            .ok()
            .and_then(|u| u.to_file_path().ok())
            .and_then(|p| p.parent().map(|d| d.to_path_buf()))?
    } else if doc_str.contains("://") {
        return None;
    } else {
        PathBuf::from(doc_str).parent()?.to_path_buf()
    };

    let joined = base_dir.join(&raw_rel);
    if joined.exists() {
        return Some(normalize_path(&joined));
    }

    let decoded = percent_decode_segment(clean_src);
    if decoded != clean_src {
        let decoded_joined = base_dir.join(&decoded);
        if decoded_joined.exists() {
            return Some(normalize_path(&decoded_joined));
        }
    }

    Some(normalize_path(&joined))
}

fn theme_background_color(app: &AppHandle, theme: &str) -> Color {
    match theme {
        "dark" => Color(0x1e, 0x1e, 0x24, 0xff),
        "sepia" => Color(0xf7, 0xf4, 0xeb, 0xff),
        t if t.starts_with(themes::CUSTOM_THEME_PREFIX) => {
            if themes::resolve_theme_base(app, t) == "dark" {
                Color(0x1e, 0x1e, 0x24, 0xff)
            } else {
                Color(0xff, 0xff, 0xff, 0xff)
            }
        }
        _ => Color(0xff, 0xff, 0xff, 0xff),
    }
}

// --- Desktop-Only Window Management ---

#[cfg(desktop)]
fn is_bounds_visible(app: &AppHandle, bounds: &WindowBounds) -> bool {
    let (Some(x), Some(y)) = (bounds.x, bounds.y) else {
        return false;
    };
    let w = bounds.width.max(480) as i32;
    let h = bounds.height.max(400) as i32;

    let Ok(monitors) = app.available_monitors() else {
        return false;
    };

    monitors.iter().any(|m| {
        let scale = m.scale_factor();
        let pos = m.position().to_logical::<f64>(scale);
        let size = m.size().to_logical::<f64>(scale);
        let area_x = pos.x as i32;
        let area_y = pos.y as i32;
        let area_w = size.width as i32;
        let area_h = size.height as i32;

        x < area_x + area_w - 80
            && x + w > area_x + 80
            && y < area_y + area_h - 60
            && y + h > area_y + 40
    })
}

#[cfg(desktop)]
fn capture_normal_bounds(window: &WebviewWindow, state: &AppState) {
    let is_minimized = window.is_minimized().unwrap_or(false);
    let is_maximized = window.is_maximized().unwrap_or(false);
    if is_minimized || is_maximized {
        return;
    }
    if let (Ok(scale), Ok(size), Ok(pos)) = (
        window.scale_factor(),
        window.inner_size(),
        window.outer_position(),
    ) {
        let logical_size = size.to_logical::<f64>(scale);
        let logical_pos = pos.to_logical::<f64>(scale);
        let bounds = WindowBounds {
            x: Some(logical_pos.x.round() as i32),
            y: Some(logical_pos.y.round() as i32),
            width: (logical_size.width.round() as u32).max(480),
            height: (logical_size.height.round() as u32).max(400),
        };
        if let Ok(mut guard) = state.last_normal_bounds.lock() {
            *guard = Some(bounds);
        }
    }
}

#[cfg(desktop)]
fn flush_window_state(app: &AppHandle, window: &WebviewWindow) {
    if window.is_minimized().unwrap_or(false) {
        return;
    }
    let state = app.state::<AppState>();
    capture_normal_bounds(window, &state);

    let mut current_prefs = load_prefs(app);
    current_prefs.is_maximized = window.is_maximized().unwrap_or(false);
    if let Ok(guard) = state.last_normal_bounds.lock() {
        if let Some(ref bounds) = *guard {
            current_prefs.window_bounds = bounds.clone();
        }
    }
    persist_prefs(app, &current_prefs);
}

#[cfg(desktop)]
fn schedule_persist_window_state(app: AppHandle) {
    let state = app.state::<AppState>();
    let gen = state.persist_generation.fetch_add(1, Ordering::SeqCst) + 1;

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(200)).await;
        let state = app.state::<AppState>();
        if state.persist_generation.load(Ordering::SeqCst) != gen {
            return;
        }
        if let Some(window) = app.get_webview_window("main") {
            flush_window_state(&app, &window);
        }
    });
}

#[cfg(windows)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum UnsavedChoice {
    Save,
    DontSave,
    Cancel,
}

#[cfg(windows)]
fn prompt_unsaved_changes_native(hwnd_raw: Option<isize>) -> UnsavedChoice {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Controls::{
        TaskDialogIndirect, TASKDIALOGCONFIG, TASKDIALOG_BUTTON, TDF_ALLOW_DIALOG_CANCELLATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        MessageBoxW, IDNO, IDYES, MB_ICONQUESTION, MB_YESNOCANCEL,
    };
    use windows_core::PCWSTR;

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    let hwnd = HWND(hwnd_raw.unwrap_or(0) as *mut _);
    let title = wide("Unsaved Changes");
    let instruction = wide("Do you want to save your changes before closing Typecraft?");
    let btn_save_text = wide("Save");
    let btn_dont_save_text = wide("Don't Save");
    let btn_cancel_text = wide("Cancel");

    const ID_SAVE: i32 = 1001;
    const ID_DONT_SAVE: i32 = 1002;
    const ID_CANCEL: i32 = 1003;

    let buttons = [
        TASKDIALOG_BUTTON {
            nButtonID: ID_SAVE,
            pszButtonText: PCWSTR(btn_save_text.as_ptr()),
        },
        TASKDIALOG_BUTTON {
            nButtonID: ID_DONT_SAVE,
            pszButtonText: PCWSTR(btn_dont_save_text.as_ptr()),
        },
        TASKDIALOG_BUTTON {
            nButtonID: ID_CANCEL,
            pszButtonText: PCWSTR(btn_cancel_text.as_ptr()),
        },
    ];

    let mut config = TASKDIALOGCONFIG {
        cbSize: std::mem::size_of::<TASKDIALOGCONFIG>() as u32,
        hwndParent: hwnd,
        dwFlags: TDF_ALLOW_DIALOG_CANCELLATION,
        pszWindowTitle: PCWSTR(title.as_ptr()),
        pszMainInstruction: PCWSTR(instruction.as_ptr()),
        cButtons: buttons.len() as u32,
        pButtons: buttons.as_ptr(),
        nDefaultButton: ID_SAVE,
        ..Default::default()
    };

    let mut clicked_button: i32 = 0;
    let hr = unsafe { TaskDialogIndirect(&config, Some(&mut clicked_button), None, None) };
    let _ = &mut config;

    if hr.is_ok() {
        return match clicked_button {
            ID_SAVE => UnsavedChoice::Save,
            ID_DONT_SAVE => UnsavedChoice::DontSave,
            _ => UnsavedChoice::Cancel,
        };
    }

    let res = unsafe {
        MessageBoxW(
            Some(hwnd),
            PCWSTR(instruction.as_ptr()),
            PCWSTR(title.as_ptr()),
            MB_YESNOCANCEL | MB_ICONQUESTION,
        )
    };

    if res == IDYES {
        UnsavedChoice::Save
    } else if res == IDNO {
        UnsavedChoice::DontSave
    } else {
        UnsavedChoice::Cancel
    }
}

// --- Tauri IPC Commands ---

#[tauri::command]
fn get_initial_state(app: AppHandle, state: State<'_, AppState>) -> InitialStateResponse {
    state.initial_state_loaded.store(true, Ordering::SeqCst);
    let mut prefs = load_prefs(&app);
    let mut initial_file = None;

    let pending = state.pending_file.lock().ok().and_then(|mut g| g.take());
    if let Some(fp) = pending {
        let norm = normalize_file_path(fp);
        let (file_id, title) = file_path_to_id_and_title(&norm);
        if let Ok(content) = read_file_text(&app, norm) {
            let recents = add_recent_document(&app, &file_id, Some(&title));
            prefs.recent_documents = recents;
            initial_file = Some(DocumentPayload {
                file_path: Some(file_id),
                title,
                content,
            });
        }
    }

    let custom_themes = themes::list_themes(&app);

    InitialStateResponse {
        prefs,
        initial_file,
        sample_document: DocumentPayload {
            file_path: None,
            title: "Welcome.md".to_string(),
            content: sample_document(),
        },
        custom_themes,
        is_desktop: cfg!(desktop),
    }
}

#[tauri::command]
async fn open_dialog(
    app: AppHandle,
    #[allow(unused_variables)] window: WebviewWindow,
) -> OpenDialogResponse {
    let (tx, rx) = tokio::sync::oneshot::channel();
    #[allow(unused_mut)]
    let mut builder = app
        .dialog()
        .file()
        .set_title("Open Markdown Document")
        .add_filter("Markdown Files", &["md", "markdown", "mdown", "mkd", "txt"])
        .add_filter("All Files", &["*"]);

    #[cfg(desktop)]
    {
        builder = builder.set_parent(&window);
    }

    #[cfg(target_os = "ios")]
    {
        builder = builder.set_file_access_mode(FileAccessMode::Scoped);
    }

    builder.pick_file(move |file| {
        let _ = tx.send(file);
    });

    let Some(picked) = rx.await.ok().flatten() else {
        return OpenDialogResponse {
            canceled: true,
            file_path: None,
            title: None,
            content: None,
            recent_documents: None,
            error: None,
        };
    };

    let norm = normalize_file_path(picked);
    let (file_id, title) = file_path_to_id_and_title(&norm);
    match read_file_text(&app, norm) {
        Ok(content) => {
            let recents = add_recent_document(&app, &file_id, Some(&title));
            OpenDialogResponse {
                canceled: false,
                file_path: Some(file_id),
                title: Some(title),
                content: Some(content),
                recent_documents: Some(recents),
                error: None,
            }
        }
        Err(err) => OpenDialogResponse {
            canceled: false,
            file_path: None,
            title: None,
            content: None,
            recent_documents: None,
            error: Some(format!("Failed to read file: {err}")),
        },
    }
}

#[tauri::command]
fn open_path(app: AppHandle, file_path: String) -> OpenPathResponse {
    let fp = parse_file_path(&file_path);
    if let FilePath::Path(ref p) = fp {
        if !p.exists() {
            return OpenPathResponse {
                file_path: None,
                title: None,
                content: None,
                recent_documents: None,
                error: Some("Could not open file (file no longer exists)".to_string()),
            };
        }
    }

    let (file_id, title) = file_path_to_id_and_title(&fp);
    match read_file_text(&app, fp) {
        Ok(content) => {
            let recents = add_recent_document(&app, &file_id, Some(&title));
            OpenPathResponse {
                file_path: Some(file_id),
                title: Some(title),
                content: Some(content),
                recent_documents: Some(recents),
                error: None,
            }
        }
        Err(err) => OpenPathResponse {
            file_path: None,
            title: None,
            content: None,
            recent_documents: None,
            error: Some(format!("Failed to read file: {err}")),
        },
    }
}

#[tauri::command]
async fn save_file(
    app: AppHandle,
    #[allow(unused_variables)] window: WebviewWindow,
    payload: SaveFileRequest,
) -> SaveFileResponse {
    let mut target = payload
        .file_path
        .as_deref()
        .filter(|s| !s.is_empty())
        .map(parse_file_path);
    let mut saved_as = false;

    if target.is_none() || payload.force_save_as {
        let base_title = payload
            .title
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or("Untitled.md");
        let default_name = if base_title.to_ascii_lowercase().ends_with(".md") {
            base_title.to_string()
        } else {
            format!("{base_title}.md")
        };

        let mut builder = app
            .dialog()
            .file()
            .set_title(if payload.force_save_as {
                "Save Document As"
            } else {
                "Save Document"
            })
            .add_filter("Markdown Document", &["md"])
            .add_filter("Text File", &["txt"])
            .add_filter("All Files", &["*"]);

        #[cfg(desktop)]
        {
            builder = builder.set_parent(&window);
        }

        if let Some(FilePath::Path(ref existing)) = target {
            #[cfg(desktop)]
            if let Some(parent) = existing.parent() {
                if parent.exists() {
                    builder = builder.set_directory(parent);
                }
            }
            let file_name = existing
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or(default_name);
            builder = builder.set_file_name(file_name);
        } else {
            builder = builder.set_file_name(default_name);
        }

        let (tx, rx) = tokio::sync::oneshot::channel();
        builder.save_file(move |file| {
            let _ = tx.send(file);
        });

        let Some(chosen) = rx.await.ok().flatten() else {
            return SaveFileResponse {
                canceled: true,
                file_path: None,
                title: None,
                saved_as: None,
                recent_documents: None,
                error: None,
            };
        };

        target = Some(normalize_file_path(chosen));
        saved_as = true;
    }

    let Some(fp) = target else {
        return SaveFileResponse {
            canceled: true,
            file_path: None,
            title: None,
            saved_as: None,
            recent_documents: None,
            error: None,
        };
    };

    let (file_id, final_title) = file_path_to_id_and_title(&fp);
    match write_file_bytes(&app, fp, payload.content.as_bytes()) {
        Ok(()) => {
            let recents = add_recent_document(&app, &file_id, Some(&final_title));
            SaveFileResponse {
                canceled: false,
                file_path: Some(file_id),
                title: Some(final_title),
                saved_as: Some(saved_as),
                recent_documents: Some(recents),
                error: None,
            }
        }
        Err(err) => SaveFileResponse {
            canceled: false,
            file_path: None,
            title: None,
            saved_as: None,
            recent_documents: None,
            error: Some(format!("Failed to save file: {err}")),
        },
    }
}

#[tauri::command]
async fn export_html(
    app: AppHandle,
    #[allow(unused_variables)] window: WebviewWindow,
    payload: ExportRequest,
) -> ExportResponse {
    let base_name = strip_markdown_ext(payload.title.as_deref().unwrap_or("Document"));
    let (tx, rx) = tokio::sync::oneshot::channel();
    #[allow(unused_mut)]
    let mut builder = app
        .dialog()
        .file()
        .set_title("Export to HTML")
        .set_file_name(format!("{base_name}.html"))
        .add_filter("HTML Document", &["html", "htm"]);

    #[cfg(desktop)]
    {
        builder = builder.set_parent(&window);
    }

    builder.save_file(move |file| {
        let _ = tx.send(file);
    });

    let Some(chosen) = rx.await.ok().flatten() else {
        return ExportResponse {
            canceled: true,
            file_path: None,
            opened_print_dialog: None,
            use_inline_print: None,
            print_html: None,
            error: None,
        };
    };

    let norm = normalize_file_path(chosen);
    let (file_id, _) = file_path_to_id_and_title(&norm);
    let full_html =
        generate_standalone_html(&base_name, &payload.body_html, payload.theme_css.as_deref());
    match write_file_bytes(&app, norm, full_html.as_bytes()) {
        Ok(()) => ExportResponse {
            canceled: false,
            file_path: Some(file_id),
            opened_print_dialog: None,
            use_inline_print: None,
            print_html: None,
            error: None,
        },
        Err(err) => ExportResponse {
            canceled: false,
            file_path: None,
            opened_print_dialog: None,
            use_inline_print: None,
            print_html: None,
            error: Some(format!("Export failed: {err}")),
        },
    }
}

#[tauri::command]
async fn export_pdf(
    #[allow(unused_variables)] app: AppHandle,
    #[allow(unused_variables)] window: WebviewWindow,
    payload: ExportRequest,
) -> ExportResponse {
    let base_name = strip_markdown_ext(payload.title.as_deref().unwrap_or("Document"));

    #[cfg(windows)]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        app.dialog()
            .file()
            .set_parent(&window)
            .set_title("Export to PDF")
            .set_file_name(format!("{base_name}.pdf"))
            .add_filter("PDF Document", &["pdf"])
            .save_file(move |file| {
                let _ = tx.send(file);
            });

        let Some(path) = rx.await.ok().flatten().and_then(|fp| fp.into_path().ok()) else {
            return ExportResponse {
                canceled: true,
                file_path: None,
                opened_print_dialog: None,
                use_inline_print: None,
                print_html: None,
                error: None,
            };
        };

        let full_html = generate_standalone_html(
            &base_name,
            &payload.body_html,
            payload.theme_css.as_deref(),
        );
        match pdf_export::export_html_to_pdf(&app, path.clone(), full_html).await {
            Ok(()) => ExportResponse {
                canceled: false,
                file_path: Some(normalize_path(&path).to_string_lossy().to_string()),
                opened_print_dialog: None,
                use_inline_print: None,
                print_html: None,
                error: None,
            },
            Err(err) => ExportResponse {
                canceled: false,
                file_path: None,
                opened_print_dialog: None,
                use_inline_print: None,
                print_html: None,
                error: Some(format!("Export failed: {err}")),
            },
        }
    }

    #[cfg(all(desktop, not(windows)))]
    {
        let state = app.state::<AppState>();
        if let Ok(mut guard) = state.pending_print_doc.lock() {
            *guard = Some(PrintDocument {
                title: base_name.clone(),
                body_html: payload.body_html,
                theme_css: payload.theme_css,
            });
        }
        match pdf_export::open_print_window(&app, &base_name) {
            Ok(()) => ExportResponse {
                canceled: false,
                file_path: None,
                opened_print_dialog: Some(true),
                use_inline_print: None,
                print_html: None,
                error: None,
            },
            Err(err) => ExportResponse {
                canceled: false,
                file_path: None,
                opened_print_dialog: None,
                use_inline_print: None,
                print_html: None,
                error: Some(format!("Export failed: {err}")),
            },
        }
    }

    #[cfg(mobile)]
    {
        let full_html = generate_standalone_html(
            &base_name,
            &payload.body_html,
            payload.theme_css.as_deref(),
        );
        ExportResponse {
            canceled: false,
            file_path: None,
            opened_print_dialog: None,
            use_inline_print: Some(true),
            print_html: Some(full_html),
            error: None,
        }
    }
}

#[tauri::command]
fn get_print_document(state: State<'_, AppState>) -> Option<PrintDocument> {
    state.pending_print_doc.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
fn close_print_window(#[allow(unused_variables)] app: AppHandle) {
    #[cfg(desktop)]
    if let Some(win) = app.get_webview_window("pdf-print") {
        let _ = win.destroy();
    }
}

#[tauri::command]
fn save_prefs(app: AppHandle, partial: PartialPrefs) -> Prefs {
    let mut prefs = load_prefs(&app);
    prefs.apply_partial(partial);
    persist_prefs(&app, &prefs);
    prefs
}

#[tauri::command]
fn read_clipboard(app: AppHandle) -> String {
    app.clipboard().read_text().unwrap_or_default()
}

#[tauri::command]
fn write_clipboard(app: AppHandle, text: String) -> bool {
    app.clipboard().write_text(text).is_ok()
}

#[tauri::command]
fn open_external(app: AppHandle, url: String) {
    if is_allowed_external_url(&url) {
        let _ = app.opener().open_url(url, None::<&str>);
    }
}

#[tauri::command]
fn resolve_local_image(doc_path: Option<String>, src: String) -> Option<String> {
    const MAX_IMAGE_BYTES: u64 = 25 * 1024 * 1024;
    let candidate = resolve_image_candidate_path(doc_path.as_deref(), &src)?;
    let mime = image_mime_for_path(&candidate)?;
    let meta = std::fs::metadata(&candidate).ok()?;
    if !meta.is_file() || meta.len() > MAX_IMAGE_BYTES {
        return None;
    }
    let bytes = std::fs::read(&candidate).ok()?;
    Some(format!("data:{mime};base64,{}", encode_base64(&bytes)))
}

#[tauri::command]
fn set_dirty(state: State<'_, AppState>, dirty: bool) {
    state.is_dirty.store(dirty, Ordering::SeqCst);
}

#[tauri::command]
fn set_window_title(
    #[allow(unused_variables)] window: WebviewWindow,
    #[allow(unused_variables)] title: String,
) {
    #[cfg(desktop)]
    let _ = window.set_title(&title);
}

#[tauri::command]
fn confirm_close(
    state: State<'_, AppState>,
    #[allow(unused_variables)] window: WebviewWindow,
) {
    state.force_quit.store(true, Ordering::SeqCst);
    #[cfg(desktop)]
    let _ = window.close();
}

#[tauri::command]
fn list_custom_themes(app: AppHandle) -> Vec<CustomTheme> {
    themes::list_themes(&app)
}

#[tauri::command]
fn save_custom_theme(
    app: AppHandle,
    payload: SaveCustomThemeRequest,
) -> SaveCustomThemeResponse {
    match themes::save_theme(
        &app,
        payload.slug.as_deref(),
        &payload.name,
        &payload.base,
        &payload.css,
    ) {
        Ok(theme) => SaveCustomThemeResponse {
            theme: Some(theme),
            themes: themes::list_themes(&app),
            error: None,
        },
        Err(err) => SaveCustomThemeResponse {
            theme: None,
            themes: themes::list_themes(&app),
            error: Some(err),
        },
    }
}

#[tauri::command]
fn delete_custom_theme(app: AppHandle, id: String) -> DeleteCustomThemeResponse {
    match themes::delete_theme(&app, &id) {
        Ok(deleted) => DeleteCustomThemeResponse {
            deleted,
            themes: themes::list_themes(&app),
            error: None,
        },
        Err(err) => DeleteCustomThemeResponse {
            deleted: false,
            themes: themes::list_themes(&app),
            error: Some(err),
        },
    }
}

#[tauri::command]
async fn import_theme_dialog(
    app: AppHandle,
    #[allow(unused_variables)] window: WebviewWindow,
) -> ImportThemeResponse {
    let (tx, rx) = tokio::sync::oneshot::channel();
    #[allow(unused_mut)]
    let mut builder = app
        .dialog()
        .file()
        .set_title("Import CSS Theme")
        .add_filter("CSS Stylesheet", &["css"])
        .add_filter("All Files", &["*"]);

    #[cfg(desktop)]
    {
        builder = builder.set_parent(&window);
    }

    #[cfg(target_os = "ios")]
    {
        builder = builder.set_file_access_mode(FileAccessMode::Scoped);
    }

    builder.pick_file(move |file| {
        let _ = tx.send(file);
    });

    let Some(picked) = rx.await.ok().flatten() else {
        return ImportThemeResponse {
            canceled: true,
            theme: None,
            themes: themes::list_themes(&app),
            error: None,
        };
    };

    let norm = normalize_file_path(picked);
    let (_, filename) = file_path_to_id_and_title(&norm);
    match read_file_text(&app, norm) {
        Ok(css) => match themes::import_theme_css(&app, &filename, &css) {
            Ok(theme) => ImportThemeResponse {
                canceled: false,
                theme: Some(theme),
                themes: themes::list_themes(&app),
                error: None,
            },
            Err(err) => ImportThemeResponse {
                canceled: false,
                theme: None,
                themes: themes::list_themes(&app),
                error: Some(err),
            },
        },
        Err(err) => ImportThemeResponse {
            canceled: false,
            theme: None,
            themes: themes::list_themes(&app),
            error: Some(format!("Failed to read theme file: {err}")),
        },
    }
}

#[tauri::command]
async fn export_theme_dialog(
    app: AppHandle,
    #[allow(unused_variables)] window: WebviewWindow,
    payload: ExportThemeRequest,
) -> ExportThemeResponse {
    let slug = themes::sanitize_slug(payload.name.as_deref().unwrap_or("custom-theme"));
    let (tx, rx) = tokio::sync::oneshot::channel();
    #[allow(unused_mut)]
    let mut builder = app
        .dialog()
        .file()
        .set_title("Export Theme CSS")
        .set_file_name(format!("{slug}.css"))
        .add_filter("CSS Stylesheet", &["css"]);

    #[cfg(desktop)]
    {
        builder = builder.set_parent(&window);
    }

    builder.save_file(move |file| {
        let _ = tx.send(file);
    });

    let Some(chosen) = rx.await.ok().flatten() else {
        return ExportThemeResponse {
            canceled: true,
            file_path: None,
            error: None,
        };
    };

    let norm = normalize_file_path(chosen);
    let (file_id, _) = file_path_to_id_and_title(&norm);
    match write_file_bytes(&app, norm, payload.css.as_bytes()) {
        Ok(()) => ExportThemeResponse {
            canceled: false,
            file_path: Some(file_id),
            error: None,
        },
        Err(err) => ExportThemeResponse {
            canceled: false,
            file_path: None,
            error: Some(format!("Failed to export theme: {err}")),
        },
    }
}

#[tauri::command]
fn open_themes_folder(app: AppHandle) -> OpenThemesFolderResponse {
    let Some(dir) = themes::get_themes_dir(&app) else {
        return OpenThemesFolderResponse {
            opened: false,
            path: None,
            error: Some("Could not resolve themes directory".to_string()),
        };
    };
    if let Err(err) = std::fs::create_dir_all(&dir) {
        return OpenThemesFolderResponse {
            opened: false,
            path: Some(dir.to_string_lossy().to_string()),
            error: Some(format!("Failed to create themes directory: {err}")),
        };
    }
    let path_str = dir.to_string_lossy().to_string();

    #[cfg(desktop)]
    {
        match app.opener().open_path(&path_str, None::<&str>) {
            Ok(()) => OpenThemesFolderResponse {
                opened: true,
                path: Some(path_str),
                error: None,
            },
            Err(err) => OpenThemesFolderResponse {
                opened: false,
                path: Some(path_str),
                error: Some(format!("Could not open themes folder: {err}")),
            },
        }
    }

    #[cfg(mobile)]
    {
        OpenThemesFolderResponse {
            opened: false,
            path: Some(path_str),
            error: Some("Use Import or Export .css to manage theme files on mobile".to_string()),
        }
    }
}

// --- Application Bootstrap ---

fn is_internal_app_url(url: &tauri::Url) -> bool {
    let scheme = url.scheme();
    if scheme == "tauri" || scheme == "about" || scheme == "data" || scheme == "blob" {
        return true;
    }
    if (scheme == "http" || scheme == "https")
        && matches!(
            url.host_str(),
            Some("tauri.localhost") | Some("localhost") | Some("127.0.0.1")
        )
    {
        return true;
    }
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(desktop)]
    let pending_file = extract_file_arg(std::env::args());
    #[cfg(mobile)]
    let pending_file: Option<FilePath> = None;

    let builder = tauri::Builder::default()
        .manage(AppState::new(pending_file))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
            if let Some(fp) = extract_file_arg(args) {
                let (file_id, _) = file_path_to_id_and_title(&fp);
                let _ = window.emit("app:open-external-file", file_id);
            }
        }
    }));

    let app = builder
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                let menu = tauri::menu::Menu::default(app.handle())?;
                app.set_menu(menu)?;
            }

            let handle = app.handle().clone();
            let prefs = load_prefs(&handle);
            let bg_color = theme_background_color(&handle, &prefs.theme);

            let nav_handle = handle.clone();
            #[allow(unused_mut)]
            let mut win_builder =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .background_color(bg_color)
                    .on_navigation(move |url| {
                        if is_internal_app_url(url) {
                            true
                        } else {
                            if is_allowed_external_url(url.as_str()) {
                                let _ = nav_handle.opener().open_url(url.as_str(), None::<&str>);
                            }
                            false
                        }
                    });

            #[cfg(desktop)]
            {
                let bounds = prefs.window_bounds.clone();
                let has_visible_pos = is_bounds_visible(&handle, &bounds);

                if let Ok(mut guard) = handle.state::<AppState>().last_normal_bounds.lock() {
                    *guard = Some(bounds.clone());
                }

                win_builder = win_builder
                    .title("Typecraft")
                    .inner_size(bounds.width.max(480) as f64, bounds.height.max(400) as f64)
                    .min_inner_size(480.0, 400.0)
                    .resizable(true);

                if has_visible_pos {
                    if let (Some(x), Some(y)) = (bounds.x, bounds.y) {
                        win_builder = win_builder.position(x as f64, y as f64);
                    }
                } else {
                    win_builder = win_builder.center();
                }

                if prefs.is_maximized {
                    win_builder = win_builder.maximized(true);
                }
            }

            #[allow(unused_variables)]
            let main_window = win_builder.build()?;

            #[cfg(desktop)]
            {
                let event_handle = handle.clone();
                let event_window = main_window.clone();
                main_window.on_window_event(move |event| match event {
                    WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                        let state = event_handle.state::<AppState>();
                        capture_normal_bounds(&event_window, &state);
                        schedule_persist_window_state(event_handle.clone());
                    }
                    WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
                        if let Some(first_file) = paths.iter().find(|p| p.is_file()) {
                            let normalized = normalize_path(first_file);
                            let _ = event_window.emit(
                                "app:open-external-file",
                                normalized.to_string_lossy().to_string(),
                            );
                        }
                    }
                    WindowEvent::CloseRequested { api, .. } => {
                        flush_window_state(&event_handle, &event_window);

                        let state = event_handle.state::<AppState>();
                        if state.force_quit.load(Ordering::SeqCst)
                            || !state.is_dirty.load(Ordering::SeqCst)
                        {
                            return;
                        }

                        api.prevent_close();

                        #[cfg(windows)]
                        {
                            if state.close_dialog_open.swap(true, Ordering::SeqCst) {
                                return;
                            }

                            let hwnd_raw = event_window.hwnd().ok().map(|h| h.0 as isize);
                            let dlg_handle = event_handle.clone();
                            let dlg_window = event_window.clone();

                            std::thread::spawn(move || {
                                let choice = prompt_unsaved_changes_native(hwnd_raw);
                                let state = dlg_handle.state::<AppState>();
                                state.close_dialog_open.store(false, Ordering::SeqCst);

                                match choice {
                                    UnsavedChoice::Save => {
                                        let _ = dlg_window.emit("app:save-and-close", ());
                                    }
                                    UnsavedChoice::DontSave => {
                                        state.force_quit.store(true, Ordering::SeqCst);
                                        let _ = dlg_window.close();
                                    }
                                    UnsavedChoice::Cancel => {}
                                }
                            });
                        }

                        #[cfg(not(windows))]
                        {
                            let _ = event_window.emit("app:request-close-confirm", ());
                        }
                    }
                    _ => {}
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_initial_state,
            open_dialog,
            open_path,
            save_file,
            export_html,
            export_pdf,
            get_print_document,
            close_print_window,
            save_prefs,
            read_clipboard,
            write_clipboard,
            open_external,
            resolve_local_image,
            set_dirty,
            set_window_title,
            confirm_close,
            list_custom_themes,
            save_custom_theme,
            delete_custom_theme,
            import_theme_dialog,
            export_theme_dialog,
            open_themes_folder,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Typecraft");

    app.run(|_app_handle, _event| {
        #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
        match _event {
            tauri::RunEvent::Opened { urls } => {
                if let Some(url) = urls.into_iter().next() {
                    let fp = normalize_file_path(FilePath::Url(url));
                    let (file_id, _) = file_path_to_id_and_title(&fp);
                    let state = _app_handle.state::<AppState>();
                    if state.initial_state_loaded.load(Ordering::SeqCst) {
                        if let Some(window) = _app_handle.get_webview_window("main") {
                            #[cfg(desktop)]
                            {
                                let _ = window.unminimize();
                                let _ = window.set_focus();
                            }
                            let _ = window.emit("app:open-external-file", file_id);
                        }
                    } else if let Ok(mut guard) = state.pending_file.lock() {
                        *guard = Some(fp);
                    }
                }
            }
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => {
                if let Some(window) = _app_handle.get_webview_window("main") {
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }
            _ => {}
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_android_content_uri_title() {
        let fp = parse_file_path(
            "content://com.android.externalstorage.documents/document/primary%3ADocuments%2FMy%20Notes.md",
        );
        let (_, title) = file_path_to_id_and_title(&fp);
        assert_eq!(title, "My Notes.md");
    }

    #[test]
    fn decodes_ios_file_url_title() {
        let url = tauri::Url::parse(
            "file:///private/var/mobile/Library/Mobile%20Documents/com~apple~CloudDocs/My%20Notes.md",
        )
        .unwrap();
        let (_, title) = file_path_to_id_and_title(&FilePath::Url(url));
        assert_eq!(title, "My Notes.md");
    }

    #[test]
    fn allows_http_https_and_mailto_external_urls() {
        assert!(is_allowed_external_url("https://www.thurrott.com"));
        assert!(is_allowed_external_url("http://example.com"));
        assert!(is_allowed_external_url("mailto:paul@thurrott.com"));
        assert!(is_allowed_external_url("mailto://paul@thurrott.com"));
        assert!(!is_allowed_external_url("javascript:alert(1)"));
        assert!(!is_allowed_external_url("mailto:"));
    }

    #[test]
    fn encodes_base64_and_resolves_local_image() {
        assert_eq!(encode_base64(b"Hi"), "SGk=");
        assert_eq!(encode_base64(b"Typecraft"), "VHlwZWNyYWZ0");

        let dir = std::env::temp_dir().join("typecraft_img_test");
        let img_dir = dir.join("images");
        let _ = std::fs::create_dir_all(&img_dir);
        let doc = dir.join("chapter.md");
        let img = img_dir.join("pixel.png");
        let bytes = [137u8, 80, 78, 71, 13, 10, 26, 10];
        std::fs::write(&img, bytes).unwrap();

        let resolved = resolve_local_image(
            Some(doc.to_string_lossy().to_string()),
            "images/pixel.png".to_string(),
        );
        assert_eq!(
            resolved.as_deref(),
            Some("data:image/png;base64,iVBORw0KGgo=")
        );
        assert!(resolve_local_image(
            Some(doc.to_string_lossy().to_string()),
            "https://example.com/a.png".to_string()
        )
        .is_none());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
