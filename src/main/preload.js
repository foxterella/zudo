'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = {};
function on(channel, cb) {
  const wrapped = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, wrapped);
  (listeners[channel] = listeners[channel] || []).push(wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('zudo', {
  info: () => ipcRenderer.invoke('app:info'),
  catalog: () => ipcRenderer.invoke('catalog'),
  recheckTools: () => ipcRenderer.invoke('tools:recheck'),

  auth: {
    list: () => ipcRenderer.invoke('auth:list'),
    confirm: (t) => ipcRenderer.invoke('auth:confirm', t),
    check: (t) => ipcRenderer.invoke('auth:check', t)
  },

  scan: {
    run: (args) => ipcRenderer.invoke('scan:run', args),
    kill: (id) => ipcRenderer.invoke('scan:kill', id),
    onStarted: (cb) => on('scan:started', cb),
    onData: (cb) => on('scan:data', cb),
    onDone: (cb) => on('scan:done', cb)
  },

  scans: {
    list: () => ipcRenderer.invoke('scans:list'),
    get: (id) => ipcRenderer.invoke('scans:get', id),
    del: (id) => ipcRenderer.invoke('scans:delete', id)
  },

  findings: {
    get: () => ipcRenderer.invoke('findings:get'),
    set: (list) => ipcRenderer.invoke('findings:set', list)
  },

  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (s) => ipcRenderer.invoke('settings:set', s),
    setApiKey: (k) => ipcRenderer.invoke('settings:setApiKey', k),
    hasApiKey: () => ipcRenderer.invoke('settings:hasApiKey')
  },

  ai: {
    test: (args) => ipcRenderer.invoke('ai:test', args || {}),
    chat: (args) => ipcRenderer.invoke('ai:chat', args),
    analyzeScan: (args) => ipcRenderer.invoke('ai:analyzeScan', args),
    onDelta: (cb) => on('ai:delta', cb),
    onDone: (cb) => on('ai:done', cb)
  },

  report: {
    build: (args) => ipcRenderer.invoke('report:build', args),
    export: (args) => ipcRenderer.invoke('report:export', args)
  },

  update: {
    state: () => ipcRenderer.invoke('update:state'),
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (cb) => on('update:status', cb)
  },

  setup: {
    state: () => ipcRenderer.invoke('setup:state'),
    install: (ids) => ipcRenderer.invoke('setup:install', { ids }),
    complete: () => ipcRenderer.invoke('setup:complete'),
    onProgress: (cb) => on('setup:progress', cb),
    onLog: (cb) => on('setup:log', cb),
    onFinished: (cb) => on('setup:finished', cb)
  },

  openExternal: (url) => ipcRenderer.invoke('open:external', url),
  showInFolder: (p) => ipcRenderer.invoke('open:path', p)
});
