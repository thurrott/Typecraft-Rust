#[cfg(windows)]
use std::path::PathBuf;
#[cfg(desktop)]
use tauri::AppHandle;

#[cfg(windows)]
pub async fn export_html_to_pdf(
    app: &AppHandle,
    output_path: PathBuf,
    full_html: String,
) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::Duration;
    use tauri::{WebviewUrl, WebviewWindowBuilder};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2PrintSettings, ICoreWebView2_7,
    };
    use webview2_com::{NavigationCompletedEventHandler, PrintToPdfCompletedHandler};
    use windows_core::{Interface, PCWSTR};

    static COUNTER: AtomicU64 = AtomicU64::new(1);
    let label = format!("pdf-export-{}", COUNTER.fetch_add(1, Ordering::Relaxed));

    let url = "about:blank"
        .parse()
        .map_err(|e| format!("Invalid URL: {e}"))?;

    let print_win = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(url))
        .title("Export PDF")
        .inner_size(820.0, 1100.0)
        .visible(false)
        .skip_taskbar(true)
        .build()
        .map_err(|e| format!("Failed to create PDF export window: {e}"))?;

    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let tx = Arc::new(Mutex::new(Some(tx)));

    let html_wide: Vec<u16> = OsStr::new(&full_html)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let path_wide: Vec<u16> = output_path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let tx_err = Arc::clone(&tx);
    let setup_res = print_win.with_webview(move |platform_webview| {
        let result: Result<(), String> = (|| unsafe {
            let core = platform_webview
                .controller()
                .CoreWebView2()
                .map_err(|e| format!("CoreWebView2 error: {e}"))?;

            let webview7: ICoreWebView2_7 = core
                .cast()
                .map_err(|e| format!("WebView2 does not support PrintToPdf: {e}"))?;

            // Configure Letter page size, 0.6in margins, and print backgrounds
            let print_settings: Option<ICoreWebView2PrintSettings> = platform_webview
                .environment()
                .cast::<ICoreWebView2Environment6>()
                .ok()
                .and_then(|env6| env6.CreatePrintSettings().ok())
                .map(|settings| {
                    let _ = settings.SetShouldPrintBackgrounds(true);
                    let _ = settings.SetPageWidth(8.5);
                    let _ = settings.SetPageHeight(11.0);
                    let _ = settings.SetMarginTop(0.6);
                    let _ = settings.SetMarginBottom(0.6);
                    let _ = settings.SetMarginLeft(0.6);
                    let _ = settings.SetMarginRight(0.6);
                    settings
                });

            let navigated = Arc::new(AtomicBool::new(false));
            let printed = Arc::new(AtomicBool::new(false));
            let navigated_cb = Arc::clone(&navigated);
            let tx_cb = Arc::clone(&tx);

            let nav_handler = NavigationCompletedEventHandler::create(Box::new(
                move |_webview, args| {
                    if !navigated_cb.load(Ordering::SeqCst) {
                        return Ok(());
                    }

                    let is_success = args
                        .as_ref()
                        .and_then(|a| {
                            let mut ok = windows_core::BOOL(0);
                            a.IsSuccess(&mut ok).ok().map(|_| ok.as_bool())
                        })
                        .unwrap_or(false);

                    // Ignore canceled about:blank navigation
                    if !is_success {
                        return Ok(());
                    }

                    if printed.swap(true, Ordering::SeqCst) {
                        return Ok(());
                    }

                    let tx_pdf = Arc::clone(&tx_cb);
                    let pdf_handler = PrintToPdfCompletedHandler::create(Box::new(
                        move |error_code, is_successful| {
                            let res = if error_code.is_ok() && is_successful {
                                Ok(())
                            } else {
                                Err(format!(
                                    "WebView2 PrintToPdf failed (hr={:?}, ok={})",
                                    error_code, is_successful
                                ))
                            };
                            if let Some(sender) = tx_pdf.lock().ok().and_then(|mut g| g.take()) {
                                let _ = sender.send(res);
                            }
                            Ok(())
                        },
                    ));

                    let call_res = webview7.PrintToPdf(
                        PCWSTR(path_wide.as_ptr()),
                        print_settings.as_ref(),
                        &pdf_handler,
                    );
                    if let Err(e) = call_res {
                        if let Some(sender) = tx_cb.lock().ok().and_then(|mut g| g.take()) {
                            let _ = sender.send(Err(format!("PrintToPdf call failed: {e}")));
                        }
                    }

                    Ok(())
                },
            ));

            let mut token = 0i64;
            core.add_NavigationCompleted(&nav_handler, &mut token)
                .map_err(|e| format!("Failed to attach NavigationCompleted handler: {e}"))?;

            navigated.store(true, Ordering::SeqCst);
            core.NavigateToString(PCWSTR(html_wide.as_ptr()))
                .map_err(|e| format!("NavigateToString failed: {e}"))?;

            Ok(())
        })();

        if let Err(err) = result {
            if let Some(sender) = tx_err.lock().ok().and_then(|mut g| g.take()) {
                let _ = sender.send(Err(err));
            }
        }
    });

    if let Err(e) = setup_res {
        let _ = print_win.destroy();
        return Err(format!("Failed to access WebView2 for PDF export: {e}"));
    }

    let wait_result = tokio::time::timeout(Duration::from_secs(30), rx).await;
    let _ = print_win.destroy();

    match wait_result {
        Ok(Ok(res)) => res,
        Ok(Err(_)) => Err("PDF export channel closed unexpectedly".to_string()),
        Err(_) => Err("PDF export timed out".to_string()),
    }
}

#[cfg(all(desktop, not(windows)))]
pub fn open_print_window(app: &AppHandle, title: &str) -> Result<(), String> {
    use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

    if let Some(existing) = app.get_webview_window("pdf-print") {
        let _ = existing.destroy();
    }

    WebviewWindowBuilder::new(app, "pdf-print", WebviewUrl::App("print.html".into()))
        .title(format!("Export to PDF — {title}"))
        .inner_size(860.0, 980.0)
        .center()
        .visible(true)
        .build()
        .map_err(|e| format!("Failed to open PDF print view: {e}"))?;

    Ok(())
}
