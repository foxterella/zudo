'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PATHEXT = (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').map(s => s.toLowerCase());

/** Cross-platform PATH lookup without executing the binary. */
function findBinary(bin) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  // common extra locations not always on GUI-app PATH
  const extra = process.platform === 'darwin'
    ? ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/opt/homebrew/sbin', '/usr/local/sbin']
    : process.platform === 'linux'
      ? ['/usr/bin', '/usr/local/bin', '/snap/bin', path.join(os.homedir(), 'go', 'bin'), path.join(os.homedir(), '.local', 'bin')]
      : [];
  const all = [...new Set([...dirs, ...extra])];
  for (const d of all) {
    try {
      if (process.platform === 'win32') {
        for (const ext of ['', ...PATHEXT]) {
          const p = path.join(d, bin + ext);
          if (fs.existsSync(p)) return p;
        }
      } else {
        const p = path.join(d, bin);
        if (fs.existsSync(p)) { try { fs.accessSync(p, fs.constants.X_OK); } catch (_) {} return p; }
      }
    } catch (_) {}
  }
  return null;
}

/** Resolve a tool's binary considering aliases. Returns path or null. */
function resolveTool(tool) {
  const names = [tool.bin, ...(tool.aliases || [])];
  for (const n of names) { const p = findBinary(n); if (p) return { path: p, name: n }; }
  return null;
}

const active = new Map(); // runId -> child

/**
 * Run a command, streaming output via onData(chunk, stream).
 * Returns a promise with { code, signal, output, startedAt, endedAt }.
 */
function run(runId, cmd, args, { onData, cwd, env } = {}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let output = '';
    let child;
    try {
      child = spawn(cmd, args, {
        cwd: cwd || os.homedir(),
        env: { ...process.env, ...env },
        windowsHide: true,
        shell: false
      });
    } catch (err) {
      resolve({ code: -1, signal: null, output: `Failed to start: ${err.message}\n`, startedAt, endedAt: Date.now(), error: err.message });
      return;
    }
    active.set(runId, child);

    const push = (buf, stream) => {
      const text = buf.toString();
      output += text;
      if (onData) onData(text, stream);
    };
    child.stdout.on('data', (d) => push(d, 'stdout'));
    child.stderr.on('data', (d) => push(d, 'stderr'));
    child.on('error', (err) => push(`\n[zudo] process error: ${err.message}\n`, 'stderr'));
    child.on('close', (code, signal) => {
      active.delete(runId);
      resolve({ code, signal, output, startedAt, endedAt: Date.now() });
    });
  });
}

function kill(runId) {
  const child = active.get(runId);
  if (!child) return false;
  try {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/f', '/t']);
    else child.kill('SIGTERM');
    return true;
  } catch (_) { return false; }
}

module.exports = { findBinary, resolveTool, run, kill };
