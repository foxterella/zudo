'use strict';
const fs = require('fs');
const path = require('path');

/**
 * Simple JSON-file persistence under the Electron userData dir.
 *  - settings.json  : app settings (API key is stored via safeStorage, see main.js)
 *  - scans/*.json   : one file per completed scan run
 *  - findings.json  : user-curated findings for reporting
 *  - targets.json   : authorized targets the user confirmed owning
 */
class Store {
  constructor(baseDir) {
    this.base = baseDir;
    this.scansDir = path.join(baseDir, 'scans');
    fs.mkdirSync(this.scansDir, { recursive: true });
    this.settingsPath = path.join(baseDir, 'settings.json');
    this.findingsPath = path.join(baseDir, 'findings.json');
    this.targetsPath = path.join(baseDir, 'targets.json');
  }

  _readJSON(p, fallback) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (_) { return fallback; }
  }
  _writeJSON(p, data) {
    fs.writeFileSync(p, JSON.stringify(data, null, 2));
  }

  getSettings() {
    return this._readJSON(this.settingsPath, {
      theme: 'dark',
      anthropicModel: 'claude-opus-5-5',
      defaultWordlist: '',
      hasApiKey: false
    });
  }
  setSettings(s) { this._writeJSON(this.settingsPath, s); return s; }

  saveScan(scan) {
    const p = path.join(this.scansDir, `${scan.id}.json`);
    this._writeJSON(p, scan);
    return scan;
  }
  listScans() {
    try {
      return fs.readdirSync(this.scansDir)
        .filter(f => f.endsWith('.json'))
        .map(f => this._readJSON(path.join(this.scansDir, f), null))
        .filter(Boolean)
        .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    } catch (_) { return []; }
  }
  getScan(id) { return this._readJSON(path.join(this.scansDir, `${id}.json`), null); }
  deleteScan(id) { try { fs.unlinkSync(path.join(this.scansDir, `${id}.json`)); return true; } catch (_) { return false; } }

  getFindings() { return this._readJSON(this.findingsPath, []); }
  setFindings(list) { this._writeJSON(this.findingsPath, list); return list; }

  getTargets() { return this._readJSON(this.targetsPath, []); }
  addTarget(t) {
    const list = this.getTargets();
    if (!list.find(x => x.target === t.target)) list.push({ ...t, confirmedAt: Date.now() });
    this._writeJSON(this.targetsPath, list);
    return list;
  }
  isAuthorized(target) {
    return !!this.getTargets().find(x => x.target === target);
  }
}

module.exports = Store;
