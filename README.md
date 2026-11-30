# Typecraft (Rust + Tauri v2)

Cross-platform desktop **WYSIWYG Markdown Editor** for **Windows, macOS, and Linux**, combining live seamless formatting with distraction-free typography, powered by a compiled **Rust** backend and the OS native WebView via **Tauri v2**.

## Prerequisites

- **Rust toolchain** (`rustup` / `cargo`)
- **Tauri CLI** (`npx @tauri-apps/cli@2` or `cargo install tauri-cli`) for packaging installers
- **Platform SDKs:**
  - **Windows:** Visual Studio Build Tools (C++ / Windows SDK) + Edge WebView2 Runtime (built into Windows 11)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Linux (Ubuntu/Debian):** `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf rpm`

## Running & Building Locally

```powershell
# Run in development mode
cargo run

# Build optimized standalone native executable
cargo build --release
```

### Building Installers Locally

#### Windows (ARM64 & x64 NSIS)
```powershell
rustup target add aarch64-pc-windows-msvc x86_64-pc-windows-msvc
npx @tauri-apps/cli@2 build --target aarch64-pc-windows-msvc --bundles nsis
npx @tauri-apps/cli@2 build --target x86_64-pc-windows-msvc --bundles nsis
```

#### macOS (Universal DMG for Apple Silicon + Intel — on macOS)
```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npx @tauri-apps/cli@2 build --target universal-apple-darwin --bundles dmg
```

#### Linux (`.deb`, `.rpm`, `.AppImage` — on Linux or WSL2)
```bash
npx @tauri-apps/cli@2 build --bundles deb,rpm,appimage
```

## Automated Multi-OS Builds (GitHub Actions)

The included workflow at `.github/workflows/build.yml` automatically builds installers for:
- **Windows** x64 & ARM64 (`.exe` NSIS)
- **macOS** Universal — Apple Silicon + Intel (`.dmg`, signed & notarized when Apple secrets are configured)
- **Linux** x64 (`.deb`, `.rpm`, `.AppImage`)

Push to `main`, trigger **Actions -> Build & Release Typecraft -> Run workflow**, or push a version tag (e.g. `git tag v1.0.1 && git push origin v1.0.1`) to create a draft GitHub Release with all installers attached.

## Architecture

- **`src-tauri/src/`** — Cross-platform Rust backend:
  - `lib.rs` — Tauri v2 host, single-instance lock, multi-monitor window bounds persistence, native OS drag-and-drop, macOS native menu & `RunEvent::Opened` file-open handling, unsaved-changes close confirmation (native Win32 `TaskDialogIndirect` on Windows; themed Material modal on macOS/Linux), clipboard, and IPC commands
  - `prefs.rs` — Atomic JSON preferences and recent documents persistence
  - `html_export.rs` — Standalone HTML export generator and sample Welcome document
  - `pdf_export.rs` — Silent native WebView2 `ICoreWebView2_7::PrintToPdf` on Windows; formatted print/Save-as-PDF preview window (`print.html`) on macOS and Linux
- **`frontend/`** — Zero-bundler vanilla HTML/CSS/JS UI and `contenteditable` WYSIWYG Markdown editor (`tauri-bridge.js` adapts `window.typecraftAPI` to Tauri v2 `invoke` / `listen`), embedded directly into the native binary.
