'use strict';
/**
 * Custom in-app updater for macOS (unsigned builds).
 *
 * electron-updater's macOS path (Squirrel.Mac) refuses to self-update an app
 * that isn't code-signed. For an unsigned build we do it ourselves: download the
 * new build's .zip from the GitHub Release, extract the .app, strip the
 * quarantine flag so it can launch, then — via a tiny detached shell script —
 * swap it over the running app bundle and relaunch. One click, no manual steps.
 *
 * This operates only on the user's own machine, on their own copy of the app.
 */
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile } = require('child_process');

const REPO = 'foxterella/zudo';

function httpsGet(url, headers, cb, onErr, redirects = 0) {
  if (redirects > 6) { onErr(new Error('Too many redirects')); return; }
  https.get(url, { headers: { 'User-Agent': 'Zudo-Updater', ...headers } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume(); httpsGet(res.headers.location, headers, cb, onErr, redirects + 1); return;
    }
    if (res.statusCode !== 200) { res.resume(); onErr(new Error('HTTP ' + res.statusCode)); return; }
    cb(res);
  }).on('error', onErr);
}

function getJSON(url) {
  return new Promise((resolve, reject) => {
    httpsGet(url, { Accept: 'application/vnd.github+json' }, (res) => {
      let data = ''; res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }, reject);
  });
}

function download(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    httpsGet(url, { Accept: 'application/octet-stream' }, (res) => {
      const total = parseInt(res.headers['content-length'] || '0', 10); let got = 0;
      res.on('data', c => { got += c.length; if (total && onProgress) onProgress(Math.round(got / total * 100)); });
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve(dest)));
      file.on('error', reject);
    }, reject);
  });
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 1024 * 1024 * 16 }, (err, stdout, stderr) => err ? reject(new Error(stderr || err.message)) : resolve(stdout));
  });
}

async function checkLatest() {
  const rel = await getJSON(`https://api.github.com/repos/${REPO}/releases/latest`);
  return { version: (rel.tag_name || '').replace(/^v/, ''), assets: rel.assets || [], htmlUrl: rel.html_url };
}

function pickZip(assets) {
  const zips = (assets || []).filter(a => /\.zip$/i.test(a.name));
  if (!zips.length) return null;
  if (process.arch === 'arm64') return zips.find(a => /arm64/i.test(a.name)) || zips[0];
  return zips.find(a => !/arm64/i.test(a.name)) || zips[0];
}

async function downloadAndStage(assets, onProgress) {
  const zip = pickZip(assets);
  if (!zip) throw new Error('No macOS .zip in the latest release yet — try again once the build finishes.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zudo-upd-'));
  const zipPath = path.join(dir, zip.name);
  await download(zip.browser_download_url, zipPath, onProgress);
  await run('/usr/bin/ditto', ['-x', '-k', zipPath, dir]);          // extract the .app
  const appName = fs.readdirSync(dir).find(e => e.endsWith('.app'));
  if (!appName) throw new Error('The update archive did not contain an app bundle.');
  const stagedApp = path.join(dir, appName);
  try { await run('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', stagedApp]); } catch (_) {}
  return stagedApp;
}

/** Swap the staged app over the running bundle and relaunch, after we quit. */
function applyAndRestart(stagedApp, currentBundle) {
  const esc = (s) => s.replace(/"/g, '\\"');
  const script = `#!/bin/bash
APP_DEST="${esc(currentBundle)}"
APP_NEW="${esc(stagedApp)}"
PID=${process.pid}
for i in $(seq 1 150); do kill -0 $PID 2>/dev/null || break; sleep 0.2; done
sleep 0.5
STAGED="$APP_DEST.zudo-new"
BACKUP="$APP_DEST.zudo-old"
/bin/rm -rf "$STAGED" "$BACKUP"
if ! /usr/bin/ditto "$APP_NEW" "$STAGED"; then /usr/bin/open "$APP_DEST"; exit 1; fi
/usr/bin/xattr -dr com.apple.quarantine "$STAGED" 2>/dev/null || true
if ! /bin/mv "$APP_DEST" "$BACKUP"; then /bin/rm -rf "$STAGED"; /usr/bin/open "$APP_DEST"; exit 1; fi
if ! /bin/mv "$STAGED" "$APP_DEST"; then /bin/mv "$BACKUP" "$APP_DEST"; /usr/bin/open "$APP_DEST"; exit 1; fi
/bin/rm -rf "$BACKUP"
/usr/bin/open "$APP_DEST"
`;
  const scriptPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zudo-apply-')), 'apply-update.sh');
  fs.writeFileSync(scriptPath, script, { mode: 0o755 });
  const child = spawn('/bin/bash', [scriptPath], { detached: true, stdio: 'ignore' });
  child.unref();
}

module.exports = { checkLatest, downloadAndStage, applyAndRestart };
