mod html_export;
mod pdf_export;
mod prefs;

use html_export::{generate_standalone_html, strip_markdown_ext, SAMPLE_DOCUMENT};
use prefs::{
    add_recent_document, load_prefs, normalize_path, save_prefs as persist_prefs, PartialPrefs,
    Prefs, RecentDocument, WindowBounds,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::window::Color;
use tauri::{
    AppHandle, DragDropEvent, Emitter, Manager, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_plugin_opener::OpenerExt;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PrintDocument {
    title: String,
    body_html: String,
}

struct AppState {
    is_dirty: AtomicBool,
    force_quit: AtomicBool,
    #[cfg(windows)]
    close_dialog_open: AtomicBool,
    initial_state_loaded: AtomicBool,
    pending_file: Mutex<Option<PathBuf>>,
    pending_print_doc: Mutex<Option<PrintDocument>>,
    last_normal_bounds: Mutex<Option<WindowBounds>>,
    persist_generation: AtomicU64,
}

impl AppState {
    fn new(pending_file: Option<PathBuf>) -> Self {
        Self {
            is_dirty: AtomicBool::new(false),
            force_quit: AtomicBool::new(false),
            #[cfg(windows)]
            close_dialog_open: AtomicBool::new(false),
            initial_state_loaded: AtomicBool::new(false),
            pending_file: Mutex::new(pending_file),
            pending_print_doc: Mutex::new(None),
            last_normal_bounds: Mutex::new(None),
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
    error: Option<String>,
}

// --- Helpers ---

fn extract_file_arg<I, S>(args: I) -> Option<PathBuf>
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
            return Some(normalize_path(&path));
        }
    }
    None
}

fn file_path_to_pathbuf(fp: FilePath) -> Option<PathBuf> {
    fp.into_path().ok()
}

fn is_http_url(url: &str) -> bool {
    let lower = url.trim().to_ascii_lowercase();
    lower.starts_with("http://") || lower.starts_with("https://")
}

fn theme_background_color(theme: &str) -> Color {
    match theme {
        "dark" => Color(0x1e, 0x1e, 0x24, 0xff),
        "sepia" => Color(0xf7, 0xf4, 0xeb, 0xff),
        _ => Color(0xff, 0xff, 0xff, 0xff),
    }
}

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

    // Fallback to classic MessageBoxW if Common Controls v6 is unavailable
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
    if let Some(path) = pending {
        if let Ok(content) = fs::read_to_string(&path) {
            let title = path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "Untitled.md".to_string());
            let recents = add_recent_document(&app, &path, Some(&title));
            prefs.recent_documents = recents;
            initial_file = Some(DocumentPayload {
                file_path: Some(path.to_string_lossy().to_string()),
                title,
                content,
            });
        }
    }

    InitialStateResponse {
        prefs,
        initial_file,
        sample_document: DocumentPayload {
            file_path: None,
            title: "Welcome.md".to_string(),
            content: SAMPLE_DOCUMENT.to_string(),
        },
    }
}

#[tauri::command]
async fn open_dialog(app: AppHandle, window: WebviewWindow) -> OpenDialogResponse {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_parent(&window)
        .set_title("Open Markdown Document")
        .add_filter("Markdown Files", &["md", "markdown", "mdown", "mkd", "txt"])
        .add_filter("All Files", &["*"])
        .pick_file(move |file| {
            let _ = tx.send(file);
        });

    let Some(picked) = rx.await.ok().flatten().and_then(file_path_to_pathbuf) else {
        return OpenDialogResponse {
            canceled: true,
            file_path: None,
            title: None,
            content: None,
            recent_documents: None,
            error: None,
        };
    };

    let resolved = normalize_path(&picked);
    match fs::read_to_string(&resolved) {
        Ok(content) => {
            let title = resolved
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "Untitled.md".to_string());
            let recents = add_recent_document(&app, &resolved, Some(&title));
            OpenDialogResponse {
                canceled: false,
                file_path: Some(resolved.to_string_lossy().to_string()),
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
    let path = PathBuf::from(&file_path);
    if !path.exists() {
        return OpenPathResponse {
            file_path: None,
            title: None,
            content: None,
            recent_documents: None,
            error: Some("Could not open file (file no longer exists)".to_string()),
        };
    }

    let resolved = normalize_path(&path);
    match fs::read_to_string(&resolved) {
        Ok(content) => {
            let title = resolved
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "Untitled.md".to_string());
            let recents = add_recent_document(&app, &resolved, Some(&title));
            OpenPathResponse {
                file_path: Some(resolved.to_string_lossy().to_string()),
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
    window: WebviewWindow,
    payload: SaveFileRequest,
) -> SaveFileResponse {
    let mut target_path = payload
        .file_path
        .as_deref()
        .filter(|s| !s.is_empty())
        .map(PathBuf::from);
    let mut saved_as = false;

    if target_path.is_none() || payload.force_save_as {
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
            .set_parent(&window)
            .set_title(if payload.force_save_as {
                "Save Document As"
            } else {
                "Save Document"
            })
            .add_filter("Markdown Document", &["md"])
            .add_filter("Text File", &["txt"])
            .add_filter("All Files", &["*"]);

        if let Some(ref existing) = target_path {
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

        let Some(chosen) = rx.await.ok().flatten().and_then(file_path_to_pathbuf) else {
            return SaveFileResponse {
                canceled: true,
                file_path: None,
                title: None,
                saved_as: None,
                recent_documents: None,
                error: None,
            };
        };

        target_path = Some(chosen);
        saved_as = true;
    }

    let Some(path) = target_path else {
        return SaveFileResponse {
            canceled: true,
            file_path: None,
            title: None,
            saved_as: None,
            recent_documents: None,
            error: None,
        };
    };

    match fs::write(&path, payload.content.as_bytes()) {
        Ok(()) => {
            let normalized = normalize_path(&path);
            let final_title = normalized
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "Untitled.md".to_string());
            let recents = add_recent_document(&app, &normalized, Some(&final_title));
            SaveFileResponse {
                canceled: false,
                file_path: Some(normalized.to_string_lossy().to_string()),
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
    window: WebviewWindow,
    payload: ExportRequest,
) -> ExportResponse {
    let base_name = strip_markdown_ext(payload.title.as_deref().unwrap_or("Document"));
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_parent(&window)
        .set_title("Export to HTML")
        .set_file_name(format!("{base_name}.html"))
        .add_filter("HTML Document", &["html", "htm"])
        .save_file(move |file| {
            let _ = tx.send(file);
        });

    let Some(path) = rx.await.ok().flatten().and_then(file_path_to_pathbuf) else {
        return ExportResponse {
            canceled: true,
            file_path: None,
            opened_print_dialog: None,
            error: None,
        };
    };

    let full_html = generate_standalone_html(&base_name, &payload.body_html);
    match fs::write(&path, full_html.as_bytes()) {
        Ok(()) => ExportResponse {
            canceled: false,
            file_path: Some(normalize_path(&path).to_string_lossy().to_string()),
            opened_print_dialog: None,
            error: None,
        },
        Err(err) => ExportResponse {
            canceled: false,
            file_path: None,
            opened_print_dialog: None,
            error: Some(format!("Export failed: {err}")),
        },
    }
}

#[tauri::command]
async fn export_pdf(
    app: AppHandle,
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

        let Some(path) = rx.await.ok().flatten().and_then(file_path_to_pathbuf) else {
            return ExportResponse {
                canceled: true,
                file_path: None,
                opened_print_dialog: None,
                error: None,
            };
        };

        let full_html = generate_standalone_html(&base_name, &payload.body_html);
        match pdf_export::export_html_to_pdf(&app, path.clone(), full_html).await {
            Ok(()) => ExportResponse {
                canceled: false,
                file_path: Some(normalize_path(&path).to_string_lossy().to_string()),
                opened_print_dialog: None,
                error: None,
            },
            Err(err) => ExportResponse {
                canceled: false,
                file_path: None,
                opened_print_dialog: None,
                error: Some(format!("Export failed: {err}")),
            },
        }
    }

    #[cfg(not(windows))]
    {
        let state = app.state::<AppState>();
        if let Ok(mut guard) = state.pending_print_doc.lock() {
            *guard = Some(PrintDocument {
                title: base_name.clone(),
                body_html: payload.body_html,
            });
        }
        match pdf_export::open_print_window(&app, &base_name) {
            Ok(()) => ExportResponse {
                canceled: false,
                file_path: None,
                opened_print_dialog: Some(true),
                error: None,
            },
            Err(err) => ExportResponse {
                canceled: false,
                file_path: None,
                opened_print_dialog: None,
                error: Some(format!("Export failed: {err}")),
            },
        }
    }
}

#[tauri::command]
fn get_print_document(state: State<'_, AppState>) -> Option<PrintDocument> {
    state.pending_print_doc.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
fn close_print_window(app: AppHandle) {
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
    if is_http_url(&url) {
        let _ = app.opener().open_url(url, None::<&str>);
    }
}

#[tauri::command]
fn set_dirty(state: State<'_, AppState>, dirty: bool) {
    state.is_dirty.store(dirty, Ordering::SeqCst);
}

#[tauri::command]
fn set_window_title(window: WebviewWindow, title: String) {
    let _ = window.set_title(&title);
}

#[tauri::command]
fn confirm_close(state: State<'_, AppState>, window: WebviewWindow) {
    state.force_quit.store(true, Ordering::SeqCst);
    let _ = window.close();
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
    let pending_file = extract_file_arg(std::env::args());

    let app = tauri::Builder::default()
        .manage(AppState::new(pending_file))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
                if let Some(file_path) = extract_file_arg(args) {
                    let _ = window.emit(
                        "app:open-external-file",
                        file_path.to_string_lossy().to_string(),
                    );
                }
            }
        }))
        .setup(|app| {
            // Attach default native macOS menu bar so Cmd+C/V/X/A/Z work in WKWebView
            #[cfg(target_os = "macos")]
            {
                let menu = tauri::menu::Menu::default(app.handle())?;
                app.set_menu(menu)?;
            }

            let handle = app.handle().clone();
            let prefs = load_prefs(&handle);
            let bounds = prefs.window_bounds.clone();
            let has_visible_pos = is_bounds_visible(&handle, &bounds);
            let bg_color = theme_background_color(&prefs.theme);

            if let Ok(mut guard) = handle.state::<AppState>().last_normal_bounds.lock() {
                *guard = Some(bounds.clone());
            }

            let nav_handle = handle.clone();
            let mut builder =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("Typecraft")
                    .inner_size(bounds.width.max(480) as f64, bounds.height.max(400) as f64)
                    .min_inner_size(480.0, 400.0)
                    .background_color(bg_color)
                    .resizable(true)
                    .on_navigation(move |url| {
                        if is_internal_app_url(url) {
                            true
                        } else {
                            if is_http_url(url.as_str()) {
                                let _ = nav_handle.opener().open_url(url.as_str(), None::<&str>);
                            }
                            false
                        }
                    });

            if has_visible_pos {
                if let (Some(x), Some(y)) = (bounds.x, bounds.y) {
                    builder = builder.position(x as f64, y as f64);
                }
            } else {
                builder = builder.center();
            }

            if prefs.is_maximized {
                builder = builder.maximized(true);
            }

            let main_window = builder.build()?;

            let event_handle = handle.clone();
            let event_window = main_window.clone();
            main_window.on_window_event(move |event| match event {
                WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                    let state = event_handle.state::<AppState>();
                    capture_normal_bounds(&event_window, &state);
                    schedule_persist_window_state(event_handle.clone());
                }
                WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
                    if let Some(first_file) = paths.iter().find(|p| Path::new(p).is_file()) {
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
            set_dirty,
            set_window_title,
            confirm_close,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Typecraft");

    app.run(|_app_handle, _event| {
        #[cfg(target_os = "macos")]
        match _event {
            tauri::RunEvent::Opened { urls } => {
                if let Some(path) = urls
                    .into_iter()
                    .filter_map(|u| u.to_file_path().ok())
                    .find(|p| p.is_file())
                {
                    let normalized = normalize_path(&path);
                    let state = _app_handle.state::<AppState>();
                    if state.initial_state_loaded.load(Ordering::SeqCst) {
                        if let Some(window) = _app_handle.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                            let _ = window.emit(
                                "app:open-external-file",
                                normalized.to_string_lossy().to_string(),
                            );
                        }
                    } else if let Ok(mut guard) = state.pending_file.lock() {
                        *guard = Some(normalized);
                    }
                }
            }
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
