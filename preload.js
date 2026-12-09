const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("hrNative", {
  platform: process.platform,
  liveStart: url => ipcRenderer.invoke("live:start", url),
  liveStop: id => ipcRenderer.invoke("live:stop", id),
  clip: (id, a, b, name) => ipcRenderer.invoke("live:clip", id, a, b, name),
  openWindow: (role, action) => ipcRenderer.send("win:open", role, action || ""),
  sendCut: d => ipcRenderer.send("cut:toEdit", d),
  pickFile: (kind, title) => ipcRenderer.invoke("ana:pick", kind, title),
  readAnalysis: p => ipcRenderer.invoke("ana:read", p),
  exists: p => ipcRenderer.invoke("ana:exists", p),
  saveAnalysis: (text, name, existing) => ipcRenderer.invoke("ana:save", text, name, existing),
  livePath: id => ipcRenderer.invoke("live:path", id),
  syncBtns: () => ipcRenderer.send("btns:changed"),
  onSyncBtns: cb => ipcRenderer.on("btns:sync", () => cb()),
  pathOf: f => { try { return webUtils.getPathForFile(f) || ""; } catch (_) { return ""; } },
  fileClip: (src, a, b, name) => ipcRenderer.invoke("file:clip", src, a, b, name),
  zipClips: (items, name) => ipcRenderer.invoke("clips:zip", items, name),
  onCut: cb => ipcRenderer.on("edit:cut", (_, d) => cb(d)),
  saveClip: (path, name) => ipcRenderer.invoke("live:save", path, name),
  saveExport: (u8, name, ext) => ipcRenderer.invoke("export:save", u8, name, ext),
  toAac: u8 => ipcRenderer.invoke("export:aac", u8),
  store: {
    all: () => ipcRenderer.sendSync("store:all"),
    set: (k, v) => ipcRenderer.send("store:set", k, v),
    del: k => ipcRenderer.send("store:set", k, null),
    onChange: fn => ipcRenderer.on("store:changed", (_, k, v) => fn(k, v)),
  },
  probe: p => ipcRenderer.invoke("media:probe", p),
  log: m => ipcRenderer.send("diag:log", String(m)),
  onStatus: fn => ipcRenderer.on("live:status", (_, st) => fn(st)),
});

setInterval(() => ipcRenderer.send("diag:beat"), 1000);
