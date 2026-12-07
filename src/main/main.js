'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch (_) { /* not installed in dev */ }

const { CATEGORIES, TOOLS, platformKey, host } = require('./tools');
const runner = require('./runner');
const Store = require('./store');
const report = require('./report');
const ai = require('./ai');
const installer = require('./installer');

const isDev = process.argv.includes('--dev');
let win = null;
let store = null;

// ---- secure API key storage (encrypted at rest) ----
function keyPath() { return path.join(app.getPath('userData'), 'anthropic.key'); }
function saveApiKey(k) {
  try {
    if (!k) { try { fs.unlinkSync(keyPath()); } catch (_) {} return true; }
    const data = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(k)
      : Buffer.from('plain:' + k, 'utf8');
    fs.writeFileSync(keyPath(), data);
    return true;
  } catch (_) { return false; }
}
function loadApiKey() {
  try {
    const buf = fs.readFileSync(keyPath());
    if (buf.slice(0, 6).toString() === 'plain:') return buf.slice(6).toString('utf8');
    return safeStorage.decryptString(buf);
  } catch (_) { return null; }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 980, minHeight: 680,
    backgroundColor: '#0b0f17',
    title: 'Zudo',
    icon: path.join(__dirname, '..', '..', 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  if (isDev) win.webContents.openDevTools({ mode: 'detach' });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  createWindow();
  setupAutoUpdate();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

// ---- auto-update (electron-updater → GitHub Releases) ----
// Flow: check on launch → when a new version exists, NOTIFY the user (no silent
// install). The user clicks "Update".
//   • Windows: the app downloads the update, then the user clicks "Restart & install".
//   • macOS: unsigned apps can't self-install, so "Update" opens the Releases page to
//     download the new .dmg. (Once the app is code-signed, set MAC_AUTO_INSTALL below
//     to enable in-app install on macOS too.)
const RELEASES_URL = 'https://github.com/foxterella/zudo/releases/latest';
const IS_MAC = process.platform === 'darwin';
const MAC_AUTO_INSTALL = false; // flip to true after the macOS app is code-signed + notarized
const MAC_MANUAL = IS_MAC && !MAC_AUTO_INSTALL;

let updateState = { status: 'idle', info: null, error: null, progress: 0 };
function sendUpdate() { try { if (win && !win.isDestroyed()) win.webContents.send('update:status', fullUpdateState()); } catch (_) {} }
function fullUpdateState() { return { ...updateState, version: app.getVersion(), supported: !!autoUpdater && app.isPackaged, manual: MAC_MANUAL }; }
function setupAutoUpdate() {
  if (!autoUpdater || !app.isPackaged) return; // updater only runs in a packaged build
  autoUpdater.autoDownload = false;            // never download/install without the user clicking
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('checking-for-update', () => { updateState = { status: 'checking', progress: 0 }; sendUpdate(); });
  autoUpdater.on('update-available', (info) => { updateState = { status: 'available', info: { version: info.version }, progress: 0 }; sendUpdate(); });
  autoUpdater.on('update-not-available', () => { updateState = { status: 'current', progress: 0 }; sendUpdate(); });
  autoUpdater.on('download-progress', (p) => { updateState = { status: 'downloading', progress: Math.round(p.percent) }; sendUpdate(); });
  autoUpdater.on('update-downloaded', (info) => { updateState = { status: 'ready', info: { version: info.version }, progress: 100 }; sendUpdate(); });
  autoUpdater.on('error', (err) => { updateState = { status: 'error', error: String(err && err.message || err) }; sendUpdate(); });
  // check shortly after launch, then every 6 hours
  setTimeout(() => { autoUpdater.checkForUpdates().catch(() => {}); }, 4000);
  setInterval(() => { autoUpdater.checkForUpdates().catch(() => {}); }, 6 * 60 * 60 * 1000);
}
ipcMain.handle('update:state', () => fullUpdateState());
ipcMain.handle('update:check', async () => {
  if (!autoUpdater || !app.isPackaged) return { ok: false, error: 'Updates run only in the installed app.' };
  try { await autoUpdater.checkForUpdates(); return { ok: true }; }
  catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
// The "Update" button: download (Windows) or open the Releases page (unsigned macOS).
ipcMain.handle('update:download', async () => {
  if (MAC_MANUAL) { shell.openExternal(RELEASES_URL); return { ok: true, opened: true }; }
  if (!autoUpdater || !app.isPackaged) return { ok: false, error: 'Updates run only in the installed app.' };
  try { await autoUpdater.downloadUpdate(); return { ok: true }; }
  catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
// The "Restart & install" button (Windows / signed macOS).
ipcMain.handle('update:install', () => {
  if (!autoUpdater || updateState.status !== 'ready') return { ok: false };
  setImmediate(() => autoUpdater.quitAndInstall());
  return { ok: true };
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ---------------- IPC ----------------

ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  platform: process.platform,
  platformKey: platformKey(),
  userData: app.getPath('userData')
}));

ipcMain.handle('catalog', () => {
  const tools = TOOLS.map(t => {
    const resolved = runner.resolveTool(t);
    return {
      id: t.id, name: t.name, category: t.category, desc: t.desc, risk: t.risk,
      docs: t.docs, options: t.options || [], requiresFlags: !!t.requiresFlags,
      install: (t.install && t.install[platformKey()]) || '',
      installed: !!resolved, binaryPath: resolved ? resolved.path : null
    };
  });
  return { categories: CATEGORIES, tools };
});

ipcMain.handle('tools:recheck', () => {
  return TOOLS.map(t => ({ id: t.id, installed: !!runner.resolveTool(t) }));
});

// ---- setup wizard / installer ----
ipcMain.handle('setup:state', () => {
  const s = store.getSettings();
  const { managers, platform, plan } = installer.buildPlan();
  return { firstRun: !s.setupComplete, managers, platform, plan };
});
ipcMain.handle('setup:complete', () => {
  const s = store.getSettings();
  store.setSettings({ ...s, setupComplete: true });
  return { ok: true };
});

let installRun = 0;
ipcMain.handle('setup:install', async (e, { ids }) => {
  const sender = e.sender;
  const runId = ++installRun;
  const list = Array.isArray(ids) ? ids : [];
  const results = [];
  for (let i = 0; i < list.length; i++) {
    const id = list[i];
    const tool = TOOLS.find(t => t.id === id);
    sender.send('setup:progress', { runId, id, index: i, total: list.length, status: 'installing', name: tool ? tool.name : id });
    let r;
    try {
      r = await installer.installTool(id, (text) => sender.send('setup:log', { runId, id, text }));
    } catch (err) {
      r = { ok: false, error: String(err && err.message || err) };
    }
    const status = r.ok ? (r.skipped ? 'skipped' : 'done') : (r.manual ? 'manual' : 'failed');
    results.push({ id, ...r, status });
    sender.send('setup:progress', { runId, id, index: i, total: list.length, status, name: tool ? tool.name : id, note: r.note, extra: r.extra, manual: r.manual });
  }
  sender.send('setup:finished', { runId, results });
  return { ok: true, runId, results };
});

// --- authorization gate ---
ipcMain.handle('auth:list', () => store.getTargets());
ipcMain.handle('auth:confirm', (_e, target) => {
  const t = (target || '').trim();
  if (!t) return { ok: false, error: 'Empty target' };
  store.addTarget({ target: t });
  return { ok: true, targets: store.getTargets() };
});
ipcMain.handle('auth:check', (_e, target) => ({ authorized: store.isAuthorized((target || '').trim()) }));

// --- run a scan (streams output over 'scan:data', resolves on finish) ---
let runSeq = 0;
ipcMain.handle('scan:run', async (e, { toolId, target, options }) => {
  const tool = TOOLS.find(t => t.id === toolId);
  if (!tool) return { ok: false, error: 'Unknown tool' };
  target = (target || '').trim();
  if (!target) return { ok: false, error: 'Target required' };
  if (!store.isAuthorized(target)) return { ok: false, error: 'NOT_AUTHORIZED' };

  const resolved = runner.resolveTool(tool);
  if (!resolved) return { ok: false, error: 'TOOL_NOT_INSTALLED' };

  if (tool.requiresFlags && !((options && options.extraFlags) || '').trim()) {
    return { ok: false, error: 'This tool needs additional flags (see its docs) in the Extra flags field.' };
  }

  let built;
  try { built = tool.build(target, options || {}); }
  catch (err) { return { ok: false, error: 'Failed to build command: ' + err.message }; }

  const runId = `${Date.now()}-${++runSeq}`;
  const commandLine = [resolved.name, ...built.args].join(' ');
  const sender = e.sender;
  sender.send('scan:started', { runId, toolId, toolName: tool.name, target, commandLine });

  // use the resolved absolute path so the tool runs under the packaged app's minimal PATH
  const result = await runner.run(runId, resolved.path || built.cmd, built.args, {
    onData: (chunk, streamName) => sender.send('scan:data', { runId, chunk, stream: streamName })
  });

  const scan = {
    id: runId, toolId, toolName: tool.name, category: tool.category,
    target, commandLine, risk: tool.risk,
    code: result.code, signal: result.signal,
    output: result.output, startedAt: result.startedAt, endedAt: result.endedAt
  };
  store.saveScan(scan);
  sender.send('scan:done', { runId, code: result.code, signal: result.signal, endedAt: result.endedAt });
  return { ok: true, runId };
});

ipcMain.handle('scan:kill', (_e, runId) => ({ ok: runner.kill(runId) }));

// --- scans history ---
ipcMain.handle('scans:list', () => store.listScans().map(s => ({
  id: s.id, toolName: s.toolName, category: s.category, target: s.target,
  code: s.code, startedAt: s.startedAt, endedAt: s.endedAt, risk: s.risk,
  size: (s.output || '').length
})));
ipcMain.handle('scans:get', (_e, id) => store.getScan(id));
ipcMain.handle('scans:delete', (_e, id) => ({ ok: store.deleteScan(id) }));

// --- findings ---
ipcMain.handle('findings:get', () => store.getFindings());
ipcMain.handle('findings:set', (_e, list) => store.setFindings(list || []));

// --- settings ---
ipcMain.handle('settings:get', () => {
  const s = store.getSettings();
  s.hasApiKey = !!loadApiKey();
  return s;
});
ipcMain.handle('settings:set', (_e, s) => {
  const cur = store.getSettings();
  const merged = { ...cur, ...s };
  delete merged.hasApiKey;
  store.setSettings(merged);
  return { ...merged, hasApiKey: !!loadApiKey() };
});
ipcMain.handle('settings:setApiKey', (_e, key) => ({ ok: saveApiKey(key), hasApiKey: !!(key && saveApiKey(key)) || !!loadApiKey() }));
ipcMain.handle('settings:hasApiKey', () => ({ hasApiKey: !!loadApiKey() }));

// --- AI ---
ipcMain.handle('ai:test', async (_e, { model }) => {
  const apiKey = loadApiKey();
  if (!apiKey) return { ok: false, error: 'NO_API_KEY' };
  try { const r = await ai.testKey({ apiKey, model }); return { ok: true, text: r.text }; }
  catch (err) { return { ok: false, error: friendlyAiError(err) }; }
});

let chatSeq = 0;
ipcMain.handle('ai:chat', async (e, { messages, context, model }) => {
  const apiKey = loadApiKey();
  if (!apiKey) return { ok: false, error: 'NO_API_KEY' };
  const chatId = `chat-${++chatSeq}`;
  const sender = e.sender;
  try {
    const res = await ai.chatStream({ apiKey, model, messages, context },
      (delta) => sender.send('ai:delta', { chatId, delta }));
    sender.send('ai:done', { chatId });
    return { ok: true, chatId, text: res.text };
  } catch (err) {
    return { ok: false, error: friendlyAiError(err) };
  }
});

ipcMain.handle('ai:analyzeScan', async (_e, { scanId, model }) => {
  const apiKey = loadApiKey();
  if (!apiKey) return { ok: false, error: 'NO_API_KEY' };
  const scan = store.getScan(scanId);
  if (!scan) return { ok: false, error: 'Scan not found' };
  try { const text = await ai.analyzeScan({ apiKey, model, scan }); return { ok: true, text }; }
  catch (err) { return { ok: false, error: friendlyAiError(err) }; }
});

function friendlyAiError(err) {
  const msg = (err && err.message) || String(err);
  if (err && err.status === 401) return 'Invalid API key. Check it in Settings.';
  if (err && err.status === 429) return 'Rate limited by the Anthropic API. Try again shortly.';
  if (/ENOTFOUND|ECONNREFUSED|network/i.test(msg)) return 'Network error reaching the Anthropic API.';
  return msg;
}

// --- reports ---
ipcMain.handle('report:build', (_e, { meta, format }) => {
  const findings = store.getFindings();
  const scans = store.listScans();
  if (format === 'md') return { format, content: report.buildMarkdown({ meta, findings, scans }) };
  return { format: 'html', content: report.buildHTML({ meta, findings, scans }) };
});

ipcMain.handle('report:export', async (_e, { meta, format }) => {
  const findings = store.getFindings();
  const scans = store.listScans();
  const safeName = (meta.title || 'zudo-report').replace(/[^\w.-]+/g, '-').toLowerCase();
  const ext = format === 'md' ? 'md' : format === 'html' ? 'html' : 'pdf';
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Save report',
    defaultPath: path.join(app.getPath('documents'), `${safeName}.${ext}`),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };

  try {
    if (format === 'md') {
      fs.writeFileSync(filePath, report.buildMarkdown({ meta, findings, scans }));
    } else if (format === 'html') {
      fs.writeFileSync(filePath, report.buildHTML({ meta, findings, scans }));
    } else {
      // PDF via an offscreen window
      const html = report.buildHTML({ meta, findings, scans });
      const pdfWin = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
      await pdfWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      const data = await pdfWin.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'default' } });
      fs.writeFileSync(filePath, data);
      pdfWin.destroy();
    }
    return { ok: true, filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('open:external', (_e, url) => { shell.openExternal(url); return true; });
ipcMain.handle('open:path', (_e, p) => { shell.showItemInFolder(p); return true; });
