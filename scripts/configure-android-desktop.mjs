#!/usr/bin/env node
/**
 * Configures the generated Tauri v2 Android project (src-tauri/gen/android)
 * for Android Desktop Mode (Android 15/16 Desktop Windowing, Samsung DeX,
 * ChromeOS / Chromebooks, and Android tablets with hardware keyboards):
 *
 * 1. Patches AndroidManifest.xml:
 *    - Marks touchscreen as optional (android.hardware.touchscreen required=false)
 *    - Enables freeform resizable desktop windows & landscape/unspecified orientation
 *    - Preserves WebView state across window resize / keyboard dock / dark mode changes
 *    - Registers ACTION_VIEW / ACTION_EDIT intent filters for .md / .markdown files
 * 2. Updates MainActivity.kt:
 *    - Wires Android PrintManager (TypecraftAndroidNative.printHtml) for Export to PDF
 *    - Forwards incoming ACTION_VIEW / ACTION_EDIT Markdown URIs into the editor
 */

import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf-8'));
const appId = tauriConf.identifier || 'com.thurrott.typecraft';
const packageParts = appId.split('.');

const androidRoot = path.join(rootDir, 'src-tauri', 'gen', 'android');
const manifestPath = path.join(androidRoot, 'app', 'src', 'main', 'AndroidManifest.xml');
const mainActivityPath = path.join(
  androidRoot,
  'app',
  'src',
  'main',
  'java',
  ...packageParts,
  'MainActivity.kt'
);

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}. Run "tauri android init" first.`);
  process.exit(1);
}

// --- 1. Patch AndroidManifest.xml ---

let manifest = fs.readFileSync(manifestPath, 'utf-8');

// Mark touchscreen optional so desktop-only Android / ChromeOS devices can install
if (!manifest.includes('android.hardware.touchscreen')) {
  manifest = manifest.replace(
    '<application',
    '    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n\n    <application'
  );
}

// Ensure resizeableActivity="true" on <application>
if (!/android:resizeableActivity\s*=/.test(manifest)) {
  manifest = manifest.replace(
    '<application',
    '<application\n        android:resizeableActivity="true"'
  );
}

// Ensure desktop-safe configChanges and unspecified orientation on MainActivity
const desktopConfigChanges =
  'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|density|fontScale';

if (/android:configChanges="[^"]*"/.test(manifest)) {
  manifest = manifest.replace(
    /android:configChanges="[^"]*"/,
    `android:configChanges="${desktopConfigChanges}"`
  );
} else {
  manifest = manifest.replace(
    'android:name=".MainActivity"',
    `android:name=".MainActivity"\n            android:configChanges="${desktopConfigChanges}"`
  );
}

if (!/android:screenOrientation=/.test(manifest)) {
  manifest = manifest.replace(
    'android:name=".MainActivity"',
    'android:name=".MainActivity"\n            android:screenOrientation="unspecified"\n            android:resizeableActivity="true"'
  );
}

// Add ChromeOS / Android Desktop freeform window hints + Markdown file intent filters
if (!manifest.includes('WindowManagerPreference:FreeformWindowSize')) {
  const desktopExtras = `
            <!-- Android Desktop / ChromeOS freeform window sizing hints -->
            <meta-data
                android:name="WindowManagerPreference:FreeformWindowSize"
                android:value="maximize" />
            <meta-data
                android:name="WindowManagerPreference:FreeformWindowOrientation"
                android:value="landscape" />

            <!-- Open Markdown documents from Android Files / DeX / ChromeOS -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <action android:name="android.intent.action.EDIT" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:mimeType="text/markdown" />
                <data android:mimeType="text/x-markdown" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <action android:name="android.intent.action.EDIT" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
                <data android:host="*" />
                <data android:pathPattern=".*\\\\.md" />
                <data android:pathPattern=".*\\\\.markdown" />
            </intent-filter>
        </activity>`;

  manifest = manifest.replace('</activity>', desktopExtras);
}

fs.writeFileSync(manifestPath, manifest, 'utf-8');
console.log(`Updated ${manifestPath} for Android Desktop Mode.`);

// --- 2. Write Desktop-Ready MainActivity.kt ---

const mainActivityDir = path.dirname(mainActivityPath);
fs.mkdirSync(mainActivityDir, { recursive: true });

const mainActivityKotlin = `package ${appId}

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

class MainActivity : TauriActivity() {
    private var mainWebView: WebView? = null
    private var printWebView: WebView? = null
    @Volatile
    private var pendingFileUri: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        captureIncomingFileIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val uri = captureIncomingFileIntent(intent)
        if (uri != null) {
            dispatchUriToWebView(uri)
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        mainWebView = webView
        webView.addJavascriptInterface(AndroidDesktopBridge(), "TypecraftAndroidNative")
    }

    override fun onDestroy() {
        printWebView?.destroy()
        printWebView = null
        mainWebView = null
        super.onDestroy()
    }

    private fun captureIncomingFileIntent(incoming: Intent?): String? {
        if (incoming == null) return null
        val action = incoming.action
        if (action != Intent.ACTION_VIEW && action != Intent.ACTION_EDIT) {
            return null
        }
        val uri = incoming.data ?: return null
        try {
            val takeFlags = incoming.flags and
                (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            if (takeFlags != 0) {
                contentResolver.takePersistableUriPermission(uri, takeFlags)
            }
        } catch (_: Exception) {
            // Temporary URI grants from some providers cannot be persisted; ignore cleanly
        }
        val uriStr = uri.toString()
        pendingFileUri = uriStr
        return uriStr
    }

    private fun dispatchUriToWebView(uriStr: String) {
        val wv = mainWebView ?: return
        val quoted = JSONObject.quote(uriStr)
        runOnUiThread {
            wv.evaluateJavascript(
                "window.__typecraftOpenExternalFile && window.__typecraftOpenExternalFile($quoted);",
                null
            )
        }
    }

    inner class AndroidDesktopBridge {
        @JavascriptInterface
        fun consumePendingIntentUri(): String {
            val uri = pendingFileUri ?: ""
            pendingFileUri = null
            return uri
        }

        @JavascriptInterface
        fun printHtml(title: String, fullHtml: String) {
            runOnUiThread {
                val jobName = if (title.isNotBlank()) "$title — Typecraft" else "Typecraft Document"
                printWebView?.destroy()
                val wv = WebView(this@MainActivity)
                wv.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView, url: String?) {
                        val printManager =
                            getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
                        val adapter = view.createPrintDocumentAdapter(jobName)
                        printManager.print(jobName, adapter, PrintAttributes.Builder().build())
                    }
                }
                wv.loadDataWithBaseURL(null, fullHtml, "text/html", "UTF-8", null)
                printWebView = wv
            }
        }
    }
}
`;

fs.writeFileSync(mainActivityPath, mainActivityKotlin, 'utf-8');
console.log(`Wrote Android Desktop MainActivity.kt to ${mainActivityPath}.`);

// --- 3. Verify Google Play targetSdk >= 35 & 16 KB native packaging in app/build.gradle.kts ---

const appGradlePath = path.join(androidRoot, 'app', 'build.gradle.kts');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf-8');
  let changed = false;

  const bumpSdk = (key, minVal) => {
    const re = new RegExp(`(${key}\\s*=\\s*)(\\d+)`);
    const match = gradle.match(re);
    if (match && Number(match[2]) < minVal) {
      gradle = gradle.replace(re, `$1${minVal}`);
      changed = true;
      console.log(`Bumped ${key} from ${match[2]} to ${minVal} for Google Play compliance.`);
    }
  };

  bumpSdk('compileSdk', 35);
  bumpSdk('targetSdk', 35);

  // Uncompressed JNI libs are required alongside 16 KB ELF alignment on Android 15+
  if (!gradle.includes('useLegacyPackaging')) {
    if (gradle.includes('jniLibs {')) {
      gradle = gradle.replace('jniLibs {', 'jniLibs {\n            useLegacyPackaging = false');
      changed = true;
    } else if (gradle.includes('packaging {')) {
      gradle = gradle.replace(
        'packaging {',
        'packaging {\n        jniLibs {\n            useLegacyPackaging = false\n        }'
      );
      changed = true;
    }
  }

  if (changed) {
    fs.writeFileSync(appGradlePath, gradle, 'utf-8');
    console.log(`Updated ${appGradlePath} for Google Play 16 KB & API 35 compliance.`);
  }
}

