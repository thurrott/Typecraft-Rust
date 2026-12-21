// Tauri v2 bridge implementing the exact window.typecraftAPI contract used by app.js
(function () {
  'use strict';

  const tauri = window.__TAURI__;
  if (!tauri || !tauri.core || !tauri.event) {
    console.error('Tauri global API (__TAURI__) is unavailable.');
    return;
  }

  const { invoke } = tauri.core;
  const { listen } = tauri.event;

  window.typecraftAPI = {
    getInitialState: () => invoke('get_initial_state'),
    openDialog: () => invoke('open_dialog'),
    openPath: (filePath) => invoke('open_path', { filePath }),
    saveFile: (payload) => invoke('save_file', { payload }),
    exportHtml: (payload) => invoke('export_html', { payload }),
    exportPdf: (payload) => invoke('export_pdf', { payload }),
    savePrefs: (partial) => invoke('save_prefs', { partial }),
    listCustomThemes: () => invoke('list_custom_themes'),
    saveCustomTheme: (payload) => invoke('save_custom_theme', { payload }),
    deleteCustomTheme: (id) => invoke('delete_custom_theme', { id }),
    importThemeDialog: () => invoke('import_theme_dialog'),
    exportThemeDialog: (payload) => invoke('export_theme_dialog', { payload }),
    openThemesFolder: () => invoke('open_themes_folder'),
    readClipboard: () => invoke('read_clipboard'),
    writeClipboard: (text) => invoke('write_clipboard', { text: String(text || '') }),
    openExternal: (url) => invoke('open_external', { url }),
    resolveLocalImage: (docPath, src) =>
      invoke('resolve_local_image', { docPath: docPath || null, src: String(src || '') }),
    setDirty: (dirty) => {
      invoke('set_dirty', { dirty: !!dirty }).catch(() => {});
    },
    setWindowTitle: (title) => {
      invoke('set_window_title', { title: String(title || 'Typecraft') }).catch(() => {});
    },
    confirmClose: () => {
      invoke('confirm_close').catch(() => {});
    },
    // Native OS drag-and-drop is handled via Tauri WindowEvent::DragDrop -> app:open-external-file
    getPathForFile: () => null,
    onOpenExternalFile: (cb) => {
      listen('app:open-external-file', (event) => {
        if (event && typeof event.payload === 'string') {
          cb(event.payload);
        }
      });
    },
    onSaveAndClose: (cb) => {
      listen('app:save-and-close', () => {
        cb();
      });
    },
    onRequestCloseConfirm: (cb) => {
      listen('app:request-close-confirm', () => {
        cb();
      });
    }
  };
})();
