# Typecraft (Rust + Tauri v2)

Cross-platform **WYSIWYG Markdown Editor** for **Windows, macOS, Linux, Android, and iPadOS/iOS**, combining live seamless formatting with distraction-free typography, powered by a compiled **Rust** backend and each OS's native WebView via **Tauri v2**.

## Prerequisites

- **Rust toolchain** (`rustup` / `cargo`)
- **Tauri CLI** (`npx @tauri-apps/cli@2` or `cargo install tauri-cli`)
- **Platform SDKs:**
  - **Windows:** Visual Studio Build Tools (C++ / Windows SDK) + Edge WebView2 Runtime (built into Windows 11)
  - **macOS & iPadOS/iOS:** Xcode + Command Line Tools (`xcode-select --install`)
  - **Linux (Ubuntu/Debian):** `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf rpm`
  - **Android:** JDK 17 + Android SDK & NDK (`ANDROID_HOME`, `NDK_HOME`)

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

#### Android Desktop & Mobile (`.apk` — ARM64 + x86_64)
```bash
rustup target add aarch64-linux-android x86_64-linux-android
cargo tauri android init --ci
node scripts/configure-android-desktop.mjs
cargo tauri android build --apk --target aarch64 x86_64
```

#### iPad / iPhone (on macOS with Xcode)
```bash
# Prerequisites (once per Mac)
brew install cocoapods xcodegen
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
npm install -g @tauri-apps/cli@2

# Initialize Xcode project & apply App Store / iPad multitasking / Markdown Files config
tauri ios init --ci --skip-targets-install
node scripts/configure-ios.mjs

# Run on an iPad or iPhone Simulator (or open in Xcode)
tauri ios dev
# Or build a standalone Simulator bundle:
tauri ios build --debug --target aarch64-sim --no-sign

# Build & export signed IPA for App Store Connect / TestFlight
# (Optionally set IOS_BUILD_NUMBER=2 before configure-ios.mjs or pass --build-number)
tauri ios build --export-method app-store-connect
```

## Automated Multi-OS Builds (GitHub Actions)

The included workflow at `.github/workflows/build.yml` automatically builds installers for:
- **Windows** x64 & ARM64 (`.exe` NSIS)
- **macOS** Universal — Apple Silicon + Intel (`.dmg`, signed & Apple-notarized via Apple Developer secrets)
- **Linux** x64 (`.deb`, `.rpm`, `.AppImage`)
- **Android** ARM64 (`.apk`, signed with your `ANDROID_KEYSTORE_*` secrets if configured, or a self-signed keystore for sideloading)

Push to `main`, trigger **Actions -> Build & Release Typecraft -> Run workflow**, or push a version tag (e.g. `git tag v1.0.3 && git push origin v1.0.3`) to publish a GitHub Release with all installers attached.

## Architecture

- **`src-tauri/src/`** — Cross-platform Rust backend (desktop + mobile):
  - `lib.rs` — Tauri v2 host, `tauri-plugin-fs` unified file I/O (desktop paths, Android `content://` URIs, iOS security-scoped Files URLs), desktop single-instance lock & window bounds persistence, macOS native menu & `RunEvent::Opened` file-open handling, unsaved-changes close confirmation, clipboard, and IPC commands
  - `prefs.rs` — Atomic JSON preferences and recent documents persistence
  - `html_export.rs` — Standalone HTML export generator and sample Welcome document
  - `pdf_export.rs` — Silent native WebView2 `ICoreWebView2_7::PrintToPdf` on Windows; formatted print/Save-as-PDF window (`print.html`) on macOS & Linux; inline native print on Android & iPadOS/iOS
- **`frontend/`** — Zero-bundler vanilla HTML/CSS/JS UI and `contenteditable` WYSIWYG Markdown editor (`tauri-bridge.js`, safe-area insets, and `visualViewport` software-keyboard resizing), embedded directly into the native binary.
