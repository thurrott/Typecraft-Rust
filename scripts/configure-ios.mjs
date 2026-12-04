#!/usr/bin/env node
/**
 * Configures the generated Tauri v2 iOS/iPadOS project (src-tauri/gen/apple)
 * for Universal iPhone + iPad support and Apple App Store / TestFlight submission:
 *
 * 1. Populates Assets.xcassets/AppIcon.appiconset with opaque PNG icons (no alpha channel,
 *    required by App Store Connect) derived from src-tauri/icons/icon-ios.png.
 * 2. Writes typecraft_iOS/PrivacyInfo.xcprivacy (Apple Required Reason API manifest).
 * 3. Updates project.yml with App Store & iPad/iPhone metadata:
 *    - CFBundleDisplayName, LSApplicationCategoryType, ITSAppUsesNonExemptEncryption=false
 *    - Universal iPhone + iPad (TARGETED_DEVICE_FAMILY="1,2"), Automatic Signing
 *    - iPad multitasking (UIRequiresFullScreen=false)
 *    - Files app integration (UIFileSharingEnabled, LSSupportsOpeningDocumentsInPlace)
 *    - Markdown (.md/.markdown) document types & UTImportedTypeDeclarations
 * 4. Runs `xcodegen generate` so Info.plist and typecraft.xcodeproj stay in sync.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf-8'));
const version = tauriConf.version || '1.0.0';
const buildNumber =
  process.env.IOS_BUILD_NUMBER || tauriConf.bundle?.iOS?.bundleVersion || version;
const productName = tauriConf.productName || 'Typecraft';

const appleRoot = path.join(rootDir, 'src-tauri', 'gen', 'apple');
const projectYmlPath = path.join(appleRoot, 'project.yml');
const iosTargetDir = path.join(appleRoot, 'typecraft_iOS');
const appIconSetDir = path.join(appleRoot, 'Assets.xcassets', 'AppIcon.appiconset');
const sourceIosIcon = path.join(rootDir, 'src-tauri', 'icons', 'icon-ios.png');

if (!fs.existsSync(projectYmlPath)) {
  console.error(
    `project.yml not found at ${projectYmlPath}. Run "tauri ios init" first.`
  );
  process.exit(1);
}

// --- 1. Populate opaque iOS/iPadOS AppIcon set (no alpha channel for App Store Connect) ---

if (fs.existsSync(sourceIosIcon) && fs.existsSync(appIconSetDir)) {
  const contentsPath = path.join(appIconSetDir, 'Contents.json');
  const contents = JSON.parse(fs.readFileSync(contentsPath, 'utf-8'));

  for (const entry of contents.images || []) {
    if (!entry.filename || !entry.size || !entry.scale) continue;
    const basePt = Number.parseFloat(entry.size.split('x')[0]);
    const scale = Number.parseFloat(entry.scale.replace('x', ''));
    const px = Math.round(basePt * scale);
    const outPath = path.join(appIconSetDir, entry.filename);

    if (px === 1024) {
      fs.copyFileSync(sourceIosIcon, outPath);
    } else {
      execFileSync('sips', ['-z', String(px), String(px), sourceIosIcon, '--out', outPath], {
        stdio: 'ignore',
      });
    }
  }
  console.log('✓ Generated opaque iOS/iPadOS AppIcon set from src-tauri/icons/icon-ios.png');
} else {
  console.warn('! Skipped AppIcon generation (src-tauri/icons/icon-ios.png not found)');
}

// --- 2. Write Apple Required Reason API Privacy Manifest (PrivacyInfo.xcprivacy) ---

const privacyManifestPath = path.join(iosTargetDir, 'PrivacyInfo.xcprivacy');
const privacyManifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>NSPrivacyTracking</key>
\t<false/>
\t<key>NSPrivacyTrackingDomains</key>
\t<array/>
\t<key>NSPrivacyCollectedDataTypes</key>
\t<array/>
\t<key>NSPrivacyAccessedAPITypes</key>
\t<array>
\t\t<dict>
\t\t\t<key>NSPrivacyAccessedAPIType</key>
\t\t\t<string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
\t\t\t<key>NSPrivacyAccessedAPITypeReasons</key>
\t\t\t<array>
\t\t\t\t<string>C617.1</string>
\t\t\t</array>
\t\t</dict>
\t\t<dict>
\t\t\t<key>NSPrivacyAccessedAPIType</key>
\t\t\t<string>NSPrivacyAccessedAPICategoryUserDefaults</string>
\t\t\t<key>NSPrivacyAccessedAPITypeReasons</key>
\t\t\t<array>
\t\t\t\t<string>CA92.1</string>
\t\t\t</array>
\t\t</dict>
\t\t<dict>
\t\t\t<key>NSPrivacyAccessedAPIType</key>
\t\t\t<string>NSPrivacyAccessedAPICategorySystemBootTime</string>
\t\t\t<key>NSPrivacyAccessedAPITypeReasons</key>
\t\t\t<array>
\t\t\t\t<string>35F9.1</string>
\t\t\t</array>
\t\t</dict>
\t\t<dict>
\t\t\t<key>NSPrivacyAccessedAPIType</key>
\t\t\t<string>NSPrivacyAccessedAPICategoryDiskSpace</string>
\t\t\t<key>NSPrivacyAccessedAPITypeReasons</key>
\t\t\t<array>
\t\t\t\t<string>E174.1</string>
\t\t\t</array>
\t\t</dict>
\t</array>
</dict>
</plist>
`;

fs.writeFileSync(privacyManifestPath, privacyManifestXml, 'utf-8');
console.log('✓ Wrote typecraft_iOS/PrivacyInfo.xcprivacy');

// --- 3. Patch project.yml for App Store, iPad multitasking, and Markdown Files support ---

let projectYml = fs.readFileSync(projectYmlPath, 'utf-8');

// Replace/append App Store Info.plist properties cleanly (idempotent via marker comments)
const INFO_START = '        # BEGIN TYPECRAFT_IOS_INFO';
const INFO_END = '        # END TYPECRAFT_IOS_INFO';
const infoBlock = `${INFO_START}
        CFBundleDisplayName: ${productName}
        ITSAppUsesNonExemptEncryption: false
        LSApplicationCategoryType: public.app-category.productivity
        UIRequiresFullScreen: false
        UIApplicationSceneManifest:
          UIApplicationSupportsMultipleScenes: false
          UISceneConfigurations:
            UIWindowSceneSessionRoleApplication:
              - UISceneConfigurationName: Default Configuration
                UISceneDelegateClassName: TaoSceneDelegate
        UIFileSharingEnabled: true
        LSSupportsOpeningDocumentsInPlace: true
        CFBundleDocumentTypes:
          - CFBundleTypeName: Markdown Document
            CFBundleTypeRole: Editor
            LSHandlerRank: Default
            LSItemContentTypes:
              - net.daringfireball.markdown
          - CFBundleTypeName: Plain Text Document
            CFBundleTypeRole: Editor
            LSHandlerRank: Alternate
            LSItemContentTypes:
              - public.plain-text
        UTImportedTypeDeclarations:
          - UTTypeIdentifier: net.daringfireball.markdown
            UTTypeDescription: Markdown Document
            UTTypeConformsTo:
              - public.plain-text
            UTTypeTagSpecification:
              public.filename-extension:
                - md
                - markdown
                - mdown
                - mkd
              public.mime-type:
                - text/markdown
${INFO_END}`;

// Keep CFBundleShortVersionString and CFBundleVersion in sync with tauri.conf.json / IOS_BUILD_NUMBER
projectYml = projectYml
  .replace(/CFBundleShortVersionString: .*/, `CFBundleShortVersionString: ${version}`)
  .replace(/CFBundleVersion: .*/, `CFBundleVersion: "${buildNumber}"`);

if (projectYml.includes(INFO_START) && projectYml.includes(INFO_END)) {
  const re = new RegExp(`${INFO_START}[\\s\\S]*?${INFO_END}`);
  projectYml = projectYml.replace(re, infoBlock);
} else {
  projectYml = projectYml.replace(
    /(\s+CFBundleVersion: [^\n]+)/,
    `$1\n${infoBlock}`
  );
}

// Add App Store & Universal iPhone/iPad build settings (idempotent via marker comments)
const SETTINGS_START = '        # BEGIN TYPECRAFT_IOS_SETTINGS';
const SETTINGS_END = '        # END TYPECRAFT_IOS_SETTINGS';
const settingsBlock = `${SETTINGS_START}
        TARGETED_DEVICE_FAMILY: "1,2"
        CODE_SIGN_STYLE: Automatic
        MARKETING_VERSION: "${version}"
        CURRENT_PROJECT_VERSION: "${buildNumber}"
        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon
${SETTINGS_END}`;

if (projectYml.includes(SETTINGS_START) && projectYml.includes(SETTINGS_END)) {
  const re = new RegExp(`${SETTINGS_START}[\\s\\S]*?${SETTINGS_END}`);
  projectYml = projectYml.replace(re, settingsBlock);
} else {
  projectYml = projectYml.replace(
    /(\s+EXCLUDED_ARCHS\[sdk=iphoneos\*\]: x86_64)/,
    `$1\n${settingsBlock}`
  );
}

// Ensure Xcode GUI Run Script phases can locate Homebrew (node/tauri) and Cargo/Rust
if (!projectYml.includes('export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"')) {
  projectYml = projectYml.replace(
    /(\s+- script: \|\n)/,
    '$1          export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"\n'
  );
}

fs.writeFileSync(projectYmlPath, projectYml, 'utf-8');
console.log('✓ Updated src-tauri/gen/apple/project.yml for iPhone + iPad & App Store');

// --- 4. Regenerate Xcode project and Info.plist via xcodegen ---

execFileSync('xcodegen', ['generate'], {
  cwd: appleRoot,
  stdio: 'inherit',
});
console.log('✓ Regenerated typecraft.xcodeproj and Info.plist via xcodegen');
