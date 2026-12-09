// Handball Referee - Frame by Frame · app de Mac (Electron)
const { app, BrowserWindow, ipcMain, protocol, net, dialog, shell, Menu } = require("electron");
const path = require("path"), fs = require("fs"), { spawn } = require("child_process"), { pathToFileURL } = require("url");

protocol.registerSchemesAsPrivileged([
  { scheme: "hrlive", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: "hrfile", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);
const { Readable } = require("stream");
if (process.env.HR_USERDATA) app.setPath("userData", process.env.HR_USERDATA);   // testes automáticos

const BIN = app.isPackaged ? path.join(process.resourcesPath, "bin") : path.join(__dirname, "bin");
const exe = n => path.join(BIN, process.platform === "darwin" ? n : n + "-linux");
const FFMPEG = exe("ffmpeg"), YTDLP_APP = exe("yt-dlp"), DENO = exe("deno");
// o gravador (yt-dlp) se atualiza sozinho numa pasta do app; a cópia que vem dentro do app fica de reserva
const USERBIN = () => path.join(app.getPath("userData"), "bin");
const ytd = () => { const u = path.join(USERBIN(), "yt-dlp"); return fs.existsSync(u) ? u : YTDLP_APP; };
const REC = () => path.join(app.getPath("userData"), "gravacoes");
const lives = new Map();   // id -> { dir, procs, title, url }
let win;                                   // janela em foco (para diálogos e registro)
const W = { home: null, edit: null, live: null };   // uma janela de cada tipo
let quitting = false;

// ===== dados do app em disco: uma única fonte para todas as janelas =====
// (análises salvas, botões de ação, preferências). Antes ficavam no armazenamento interno de cada janela.
const DATA = () => path.join(app.getPath("userData"), "dados");
const STORE_FILE = () => path.join(DATA(), "armazenamento.json");
let store = null, storeT = null;
function storeLoad() {
  if (store) return store;
  for (const f of [STORE_FILE(), STORE_FILE() + ".bak"]) {
    try { const v = JSON.parse(fs.readFileSync(f, "utf8")); if (v && typeof v === "object") { store = v; return store; } } catch (_) {}
  }
  return (store = {});
}
function storeFlush() {
  clearTimeout(storeT); storeT = null; if (!store) return;
  try {
    fs.mkdirSync(DATA(), { recursive: true });
    const f = STORE_FILE(), tmp = f + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(store));
    if (fs.existsSync(f)) { try { fs.copyFileSync(f, f + ".bak"); } catch (_) {} }
    fs.renameSync(tmp, f);
  } catch (e) { alog("não foi possível gravar os dados: " + e.message); }
}
const storeSave = () => { clearTimeout(storeT); storeT = setTimeout(storeFlush, 250); };
ipcMain.on("store:all", e => { e.returnValue = storeLoad(); });
ipcMain.on("store:set", (e, k, v) => {
  storeLoad(); k = String(k);
  if (v == null) delete store[k]; else store[k] = String(v);
  storeSave();
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && w.webContents !== e.sender) w.webContents.send("store:changed", k, v == null ? null : String(v));
});

// registro do app (erros da página e travamentos), para diagnosticar problemas no Mac
const APPLOG = () => path.join(app.getPath("userData"), "registro-app.txt");
function alog(msg) { try { fs.appendFileSync(APPLOG(), new Date().toISOString() + " " + String(msg).slice(0, 4000) + "\n"); } catch (_) {} }
ipcMain.on("diag:log", (_, m) => alog("[página] " + m));
const INDEX = () => path.join(__dirname, "app", "index.html");
function reloadSafe(on) { const w = BrowserWindow.getFocusedWindow() || win; if (w && !w.isDestroyed() && w.hrRole) w.loadFile(INDEX(), { query: on ? { janela: w.hrRole, seguro: "1" } : { janela: w.hrRole } }); }
const parentOf = e => (e && e.sender && BrowserWindow.fromWebContents(e.sender)) || BrowserWindow.getFocusedWindow() || win;

function status(id, state, msg) { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send("live:status", { id, state, msg }); }
const lastLine = s => String(s || "").trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || "";

const TITLES = { home: "Handball Referee", edit: "Handball Referee · Edição", live: "Handball Referee · Ao vivo", analise: "Handball Referee · Analisar jogo" };
// abre (ou traz para frente) a janela de um tipo; "action" é repassado à página quando ela estiver pronta
function openWin(role, action) {
  let w = W[role];
  const run = () => { if (action) w.webContents.executeJavaScript(`window.__hrAction && window.__hrAction(${JSON.stringify(action)})`, true).catch(() => {}); };
  if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); run(); return w; }
  w = W[role] = createWin(role);
  w.webContents.once("did-finish-load", () => setTimeout(run, 150));
  return w;
}
function othersOpen(except) { return BrowserWindow.getAllWindows().some(x => x !== except && !x.isDestroyed() && x.hrRole && x.hrRole !== "home"); }
function createWin(role) {
  const small = role === "home";
  const w = win = new BrowserWindow({
    width: small ? 1120 : 1440, height: small ? 760 : 920, minWidth: small ? 720 : 900, minHeight: 560, backgroundColor: "#0f1317", title: TITLES[role],
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: false },
  });
  w.hrRole = role;
  w.on("focus", () => { win = w; });
  w.on("page-title-updated", e => e.preventDefault());
  w.loadFile(INDEX(), { query: { janela: role } });
  w.on("close", e => {
    if (role !== "live" || quitting || w.hrConfirmed) return;
    const running = [...lives.values()].some(L => !L.stopped);
    if (!running) return;
    e.preventDefault();
    const r = dialog.showMessageBoxSync(w, { type: "question", title: "Ao vivo", message: "Encerrar a gravação da live?", detail: "Fechar esta janela encerra a gravação. Os cortes já feitos continuam na pasta das gravações e na janela de edição.", buttons: ["Encerrar e fechar", "Cancelar"], defaultId: 1, cancelId: 1 });
    if (r === 0) { stopAllLives(); w.hrConfirmed = true; w.close(); }
  });
  w.on("closed", () => {
    if (W[role] === w) W[role] = null;
    if (!quitting && role !== "home" && !othersOpen(w) && !(W.home && !W.home.isDestroyed())) openWin("home");
  });
  return wireWin(w);
}
function wireWin(win) {
  alog(`início: versão ${app.getVersion()}, electron ${process.versions.electron}, ${process.platform} ${process.arch}, macOS ${process.getSystemVersion ? process.getSystemVersion() : "?"}`);
  win.webContents.on("console-message", (ev, lv, msg, ln, src) => {
    // Electron novo entrega tudo no próprio evento; o antigo, em parâmetros
    const level = typeof ev.level === "string" ? ({ warning: 2, error: 3 })[ev.level] || 0 : lv, message = ev.message ?? msg, line = ev.lineNumber ?? ln, source = ev.sourceId ?? src;
    if (level >= 2) alog(`[console ${level === 3 ? "erro" : "aviso"}] ${message} @${String(source).split("/").pop()}:${line}`);
  });
  win.webContents.on("render-process-gone", (_e, d) => { alog("página caiu: " + JSON.stringify(d)); setTimeout(() => { if (!win.isDestroyed()) win.loadFile(INDEX(), { query: { janela: win.hrRole || "edit", seguro: "1" } }); }, 500); });
  let asking = false;
  const onHang = async () => {
    alog("a janela parou de responder"); if (asking) return; asking = true;
    const r = await dialog.showMessageBox(win, { type: "warning", title: "Handball Referee", message: "O app parou de responder.", detail: "Você pode esperar mais um pouco ou recarregar em modo seguro (sem quadro exato e sem forma de onda do áudio). O ocorrido foi anotado no registro do app (menu Ajuda).", buttons: ["Esperar", "Recarregar em modo seguro"], defaultId: 1, cancelId: 0 });
    asking = false; if (r.response === 1) { alog("recarregado em modo seguro pelo usuário"); win.webContents.forcefullyCrashRenderer(); }
  };
  win.on("unresponsive", onHang); win.webContents.on("unresponsive", onHang);
  // batimento da página: se ela ficar 10 s sem dar sinal, está travada
  let beat = 0, stalled = false;
  const onBeat = e => { if (e.sender !== win.webContents) return; beat = Date.now(); if (stalled) { stalled = false; alog("a página voltou a responder"); } };
  ipcMain.on("diag:beat", onBeat); win.on("closed", () => ipcMain.removeListener("diag:beat", onBeat));
  win.webContents.on("did-start-loading", () => { beat = 0; });
  const wd = setInterval(() => { if (win.isDestroyed()) return clearInterval(wd); if (beat && !stalled && Date.now() - beat > 10000) { stalled = true; onHang(); } }, 2000);
  win.on("responsive", () => alog("a janela voltou a responder"));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) { shell.openExternal(url); return { action: "deny" }; }
    if (url.startsWith("file:") && url.includes("tutorial.html")) {
      const t = new BrowserWindow({ width: 1100, height: 860, backgroundColor: "#0f1317", title: "Tutorial" });
      t.loadURL(url); return { action: "deny" };
    }
    return { action: "allow" };
  });
  return win;
}
// Desfazer/Refazer do menu: num campo de texto desfaz o texto; fora dele, desfaz a análise (lances, cortes, desenhos)
function pageUndo(w, redo) {
  if (!w || w.isDestroyed()) return; const wc = w.webContents;
  wc.executeJavaScript(`window.__hrUndo ? window.__hrUndo(${redo}) : false`, true).then(done => { if (!done) redo ? wc.redo() : wc.undo(); }).catch(() => {});
}
function stopAllLives() { for (const L of lives.values()) { L.stopped = true; L.procs.forEach(p => { try { p.kill("SIGINT"); } catch (_) {} }); } }
ipcMain.on("win:open", (e, role, action) => {
  if (!["home", "edit", "live", "analise"].includes(role)) return;
  const from = BrowserWindow.fromWebContents(e.sender);
  openWin(role, action);
  if (from && from.hrRole === "home" && role !== "home") setTimeout(() => { if (!from.isDestroyed()) from.close(); }, 400);
});
// Analisar jogo: escolher arquivos, ler e salvar .hrfbf
const VIDEO_EXT = ["mp4", "m4v", "mov", "mkv", "webm", "avi", "ts", "mts", "m3u8"];
ipcMain.handle("ana:pick", async (e, kind, title) => {
  const filters = kind === "hrfbf" ? [{ name: "Análise do Handball Referee", extensions: ["hrfbf"] }] : [{ name: "Vídeos", extensions: VIDEO_EXT }];
  const r = await dialog.showOpenDialog(parentOf(e), { title: title || "Abrir", properties: ["openFile"], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0]; let size = 0; try { size = fs.statSync(p).size; } catch (_) {}
  return { path: p, size };
});
ipcMain.handle("ana:read", async (_, p) => { try { return { text: fs.readFileSync(p, "utf8") }; } catch (err) { return { error: String(err.message || err) }; } });
ipcMain.handle("ana:exists", async (_, p) => { try { return !!p && fs.existsSync(p); } catch (_) { return false; } });
ipcMain.handle("ana:save", async (e, text, name, existing) => {
  let out = existing;
  if (!out) {
    const r = await dialog.showSaveDialog(parentOf(e), { title: "Salvar análise", defaultPath: path.join(app.getPath("documents"), name || "analise.hrfbf"), filters: [{ name: "Análise do Handball Referee", extensions: ["hrfbf"] }] });
    if (r.canceled || !r.filePath) return { saved: false };
    out = r.filePath.endsWith(".hrfbf") ? r.filePath : r.filePath + ".hrfbf";
  }
  fs.writeFileSync(out, text);
  return { saved: true, path: out };
});
ipcMain.handle("live:path", async (_, id) => { const L = lives.get(id); const p = L ? path.join(L.dir, "live.m3u8") : path.join(REC(), String(id), "live.m3u8"); return fs.existsSync(p) ? p : ""; });
// "Baixar todos": um .zip com os cortes, com o nome da live
ipcMain.handle("clips:zip", async (e, items, zname) => {
  const r = await dialog.showSaveDialog(parentOf(e), { title: "Salvar todos os cortes", defaultPath: path.join(app.getPath("downloads"), zname || "cortes.zip"), filters: [{ name: "Arquivo zip", extensions: ["zip"] }] });
  if (r.canceled || !r.filePath) return { saved: false };
  const out = /\.zip$/i.test(r.filePath) ? r.filePath : r.filePath + ".zip";
  const tmp = fs.mkdtempSync(path.join(app.getPath("temp"), "hrzip-")), used = new Set();
  try {
    for (const it of items) {
      let n = String(it.name || path.basename(it.path)).replace(/[\/:*?"<>|]/g, "-");
      for (let k = 2; used.has(n.toLowerCase()); k++) n = String(it.name).replace(/(\.mp4)?$/i, ` (${k}).mp4`);
      used.add(n.toLowerCase());
      try { fs.linkSync(it.path, path.join(tmp, n)); } catch (_) { fs.copyFileSync(it.path, path.join(tmp, n)); }
    }
    try { fs.unlinkSync(out); } catch (_) {}
    const z = await run(fs.existsSync("/usr/bin/zip") ? "/usr/bin/zip" : "zip", ["-q", "-j", "-0", out, ...fs.readdirSync(tmp).sort().map(f => path.join(tmp, f))]);
    if (z.code !== 0) return { error: lastLine(z.err) || "o zip falhou" };
    return { saved: true, path: out };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
// botões de ação iguais em todas as janelas
ipcMain.on("btns:changed", e => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && w.webContents !== e.sender) w.webContents.send("btns:sync"); });
// .hrfbf aberto pelo Finder (dois cliques ou "Abrir com")
let pendingOpen = null;
function openHrfbf(p) {   // a análise da Edição abre na Edição; a de jogo, em Analisar jogo
  let tipo = ""; try { tipo = JSON.parse(fs.readFileSync(p, "utf8")).tipo || ""; } catch (_) {}
  if (tipo === "edicao") openWin("edit", "hrfbf:" + p); else openWin("analise", "file:" + p);
}
app.on("open-file", (e, p) => { e.preventDefault(); if (app.isReady()) openHrfbf(p); else pendingOpen = p; });
ipcMain.on("cut:toEdit", (_, d) => {
  const isNew = !(W.edit && !W.edit.isDestroyed());
  const w = openWin("edit");
  const send = () => { if (!w.isDestroyed()) w.webContents.send("edit:cut", d); };
  if (isNew) w.webContents.once("did-finish-load", () => setTimeout(send, 400)); else send();
});

// título da live (para nomear os cortes)
function getTitle(url, extra = []) {
  return new Promise(res => {
    if (/\.m3u8(\?|$)/i.test(url)) return res("Live");
    const p = spawn(ytd(), [...extra, "--no-warnings", "--skip-download", "--print", "%(title)s", url], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
    let out = ""; p.stdout.on("data", d => out += d); p.on("error", () => res("Live"));
    p.on("close", () => res(out.trim().split("\n")[0] || "Live"));
    setTimeout(() => { try { p.kill(); } catch (_) {} }, 20000);
  });
}

// formas de pedir a live ao YouTube; a primeira que entregar um formato de vídeo é usada
const FMT = "best[protocol*=m3u8]/best";
function strategies() {
  const js = fs.existsSync(DENO) ? ["--js-runtimes", "deno:" + DENO] : [];
  const node = ["--js-runtimes", "node:" + process.execPath];
  const rc = ["--remote-components", "ejs:github"];
  return [
    { name: "deno", args: [...js, ...rc] },
    { name: "deno+tv", args: [...js, ...rc, "--extractor-args", "youtube:player_client=tv,web_safari"] },
    { name: "deno+mweb", args: [...js, ...rc, "--extractor-args", "youtube:player_client=mweb,web"] },
    { name: "node", args: [...node, ...rc] },
    { name: "simples", args: [] },
  ];
}
function probe(url, st, log) {
  return new Promise(res => {
    const p = spawn(ytd(), [...st.args, "-v", "--no-playlist", "-f", FMT, "--print", "%(format_id)s|%(protocol)s|%(is_live)s", url], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
    let out = "", err = "";
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    const to = setTimeout(() => { try { p.kill("SIGKILL"); } catch (_) {} }, 60000);
    p.on("error", e => { err += String(e); });
    p.on("close", code => { clearTimeout(to); log(`\n===== tentativa ${st.name} (código ${code}) =====\n${err}\n--- saída: ${out}`); res({ ok: code === 0 && /\|/.test(out), out: out.trim(), err }); });
  });
}
function explain(errs) {
  // as linhas que explicam o problema, sem repetir
  const lines = [...new Set(errs.join("\n").split(/\r?\n/).filter(l => /^(ERROR|WARNING):/.test(l) && !/remote-components|js-runtimes|Falling back/.test(l)))];
  return lines.slice(-4).join("\n");
}
function startPipeline(id, url, dir, variant) {
  const L = lives.get(id);
  const ff = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy",
    "-f", "hls", "-hls_time", "2", "-hls_list_size", "0", "-hls_playlist_type", "event",
    "-hls_segment_filename", path.join(dir, "seg_%05d.ts"), path.join(dir, "live.m3u8")]);
  const jsArgs = variant.args;
  const yt = spawn(ytd(), [...jsArgs, "--no-part", "--no-playlist", "-f", FMT, "--hls-use-mpegts",
    "--ffmpeg-location", FFMPEG, "-o", "-", url], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
  let ytErr = "", ffErr = "";
  yt.stderr.on("data", d => { ytErr += d; L.log(String(d)); if (ytErr.length > 20000) ytErr = ytErr.slice(-10000); });
  ff.stderr.on("data", d => { ffErr += d; if (ffErr.length > 20000) ffErr = ffErr.slice(-10000); });
  yt.stdout.pipe(ff.stdin); ff.stdin.on("error", () => {});
  const run = { done: false }; L.run = run;
  L.procs = [yt, ff]; L.ytErr = () => ytErr; L.ffErr = () => ffErr;
  yt.on("close", code => { L.ytCode = code; try { ff.stdin.end(); } catch (_) {} });
  ff.on("close", () => { run.done = true; if (!L.stopped && L.live && L.run === run) status(id, "ended", lastLine(ytErr) || lastLine(ffErr)); });
  yt.on("error", e => { ytErr += String(e); });
  ff.on("error", e => { ffErr += String(e); });
}

ipcMain.handle("live:start", async (_, url) => {
  url = String(url || "").trim();
  if (!/^https?:\/\//i.test(url)) return { error: "Cole um link que comece com https://" };
  if (!fs.existsSync(ytd()) || !fs.existsSync(FFMPEG)) return { error: "Os programas de gravação não foram encontrados dentro do app." };
  const id = "L" + new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const dir = path.join(REC(), id); fs.mkdirSync(path.join(dir, "cortes"), { recursive: true });
  const logFile = path.join(dir, "registro.txt");
  const log = t => { try { fs.appendFileSync(logFile, t); } catch (_) {} };
  log(`Handball Referee ${app.getVersion()} · ${new Date().toISOString()}\nlink: ${url}\n`);
  try { const v = await run(ytd(), ["--version"]); log(`yt-dlp: ${v.out || v.err}\n`); } catch (_) {}
  // descobre qual forma de acesso funciona com esta live
  const errs = []; let st = null, info = "";
  for (const s0 of strategies()) {
    const r = await probe(url, s0, log);
    if (r.ok) { st = s0; info = r.out; break; }
    errs.push(r.err);
    if (/is not a valid URL|Unsupported URL|Private video|This live event will begin|members-only|Sign in to confirm your age/i.test(r.err)) break;
  }
  if (!st) {
    const why = explain(errs);
    let hint = "";
    if (/will begin|Premieres in/i.test(why)) hint = "A live ainda não começou. Tente de novo quando a transmissão estiver no ar.";
    else if (/Sign in|confirm you.re not a bot/i.test(why)) hint = "O YouTube pediu login (verificação de robô) para esta live.";
    else if (/Requested format is not available|Only images are available|n challenge|signature/i.test(why)) hint = "O YouTube não liberou o vídeo para o gravador. Use o menu Gravações > Atualizar o gravador (yt-dlp) e tente de novo.";
    return { error: (hint ? hint + "\n\n" : "") + (why || "A live não respondeu.") + `\n\nRegistro completo: ${logFile}` };
  }
  log(`\n>>> usando: ${st.name} · ${info}\n`);
  const title = await getTitle(url, st.args);
  lives.set(id, { dir, url, title, procs: [], log });
  const pl = path.join(dir, "live.m3u8");
  for (let variant = 0; variant < 1; variant++) {
    startPipeline(id, url, dir, st);
    const L = lives.get(id), t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      await new Promise(r => setTimeout(r, 500));
      if (fs.existsSync(pl) && /#EXTINF/.test(fs.readFileSync(pl, "utf8"))) {
        L.live = true;
        fs.writeFileSync(path.join(dir, "info.json"), JSON.stringify({ url, title, startedAt: new Date().toISOString() }, null, 2));
        return { id, title, playlist: `hrlive://rec/${id}/live.m3u8` };
      }
      if (L.run.done) break;
    }
    const err = explain([L.ytErr ? L.ytErr() : ""]) || lastLine(L.ffErr && L.ffErr());
    L.procs.forEach(p => { try { p.kill("SIGKILL"); } catch (_) {} });
    return { error: (err || "A live não começou a chegar. Confira se o link é de uma transmissão ao vivo e se há internet.") + `\n\nRegistro completo: ${logFile}` };
  }
  return { error: "A live não começou a chegar. Confira se o link é de uma transmissão ao vivo e se há internet." };
});

ipcMain.handle("live:stop", (_, id) => {
  const L = lives.get(id); if (!L) return false;
  L.stopped = true;
  const [yt] = L.procs; try { yt.kill("SIGINT"); } catch (_) {}
  setTimeout(() => L.procs.forEach(p => { try { if (p.exitCode == null) p.kill("SIGKILL"); } catch (_) {} }), 8000);
  return true;
});

let clipN = 0;
function run(bin, args) {
  return new Promise(res => { const p = spawn(bin, args); let e = "", o = ""; p.stdout.on("data", d => o += d); p.stderr.on("data", d => e += d); p.on("error", x => res({ code: -1, err: String(x), out: "" })); p.on("close", code => res({ code, err: e, out: o.trim() })); });
}
// corta [a, b] de um vídeo: busca rápida até 3 s antes e corte exato por filtro, com vídeo e áudio começando juntos no zero
// (evita os primeiros segundos congelados quando o áudio começa antes do vídeo)
async function cutVideo(input, a, b, out) {
  const pre = Math.min(3, Math.max(0, a)), s0 = Math.max(0, a - pre), d = Math.max(0.05, b - a);
  const fv = `[0:v:0]trim=start=${pre.toFixed(3)}:duration=${d.toFixed(3)},setpts=PTS-STARTPTS[v]`;
  const fa = `[0:a:0]atrim=start=${pre.toFixed(3)}:duration=${d.toFixed(3)},asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0[a]`;
  const head = ["-hide_banner", "-loglevel", "error", "-y", "-fflags", "+genpts", "-ss", s0.toFixed(3), "-i", input];
  const enc = hw => hw ? ["-c:v", "h264_videotoolbox", "-b:v", "12M", "-allow_sw", "1"] : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"];
  let last = { code: 1, err: "" };
  for (const withA of [true, false]) for (const hw of [true, false]) {
    const args = [...head, "-filter_complex", withA ? `${fv};${fa}` : fv, "-map", "[v]", ...(withA ? ["-map", "[a]", "-c:a", "aac", "-b:a", "160k"] : []), ...enc(hw), "-pix_fmt", "yuv420p", "-movflags", "+faststart", out];
    last = await run(FFMPEG, args); if (last.code === 0) return last;
  }
  return last;
}
// lê do arquivo os quadros por segundo, a duração e o tamanho da imagem (o ffmpeg responde na hora)
ipcMain.handle("media:probe", async (_, p) => {
  if (!p || !fs.existsSync(p)) return null;
  const r = await run(FFMPEG, ["-hide_banner", "-i", p]);
  const t = r.err || "", info = {};
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t); if (d) info.duration = +d[1] * 3600 + +d[2] * 60 + +d[3];
  const v = /Stream #[^\n]*Video:[^\n]*/.exec(t);
  if (v) {
    const fr = /(\d+(?:\.\d+)?) fps/.exec(v[0]) || /(\d+(?:\.\d+)?) tbr/.exec(v[0]); if (fr) info.fps = +fr[1];
    const wh = /, (\d{2,5})x(\d{2,5})/.exec(v[0]); if (wh) { info.width = +wh[1]; info.height = +wh[2]; }
  }
  return info;
});
// miniaturas para a linha do tempo: uma tira de quadros-chave numa imagem só (guardada em cache)
const THUMBS = () => path.join(app.getPath("userData"), "miniaturas"), CONV = () => path.join(app.getPath("userData"), "convertidos");
const fileKey = p => { const st = fs.statSync(p); return require("crypto").createHash("sha1").update(p + "|" + st.size + "|" + st.mtimeMs).digest("hex").slice(0, 16); };
async function probeInfo(p) {
  const r = await run(FFMPEG, ["-hide_banner", "-i", p]); const t = r.err || "", info = {};
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t); if (d) info.duration = +d[1] * 3600 + +d[2] * 60 + +d[3];
  const v = /Stream #[^\n]*Video: (\w+)[^\n]*/.exec(t); if (v) info.vcodec = v[1];
  const a = /Stream #[^\n]*Audio: (\w+)/.exec(t); if (a) info.acodec = a[1];
  return info;
}
const thumbJobs = new Map();
ipcMain.handle("media:thumbs", async (_, p, n) => {
  try {
    if (!p || !fs.existsSync(p)) return null;
    n = Math.max(8, Math.min(240, n | 0 || 60));
    const out = path.join(THUMBS(), `${fileKey(p)}-${n}.jpg`);
    if (!fs.existsSync(out)) {
      if (!thumbJobs.has(out)) thumbJobs.set(out, (async () => {
        fs.mkdirSync(THUMBS(), { recursive: true });
        const info = await probeInfo(p); const dur = info.duration || 0; if (!dur) return;
        const tmp = out + ".tmp.jpg";
        const r = await run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-skip_frame", "nokey", "-i", p, "-an", "-vf", `fps=${(n / dur).toFixed(6)},scale=160:90:force_original_aspect_ratio=decrease,pad=160:90:(ow-iw)/2:(oh-ih)/2,tile=${n}x1`, "-frames:v", "1", "-q:v", "7", tmp]);
        if (r.code === 0 && fs.existsSync(tmp)) { fs.renameSync(tmp, out); fs.writeFileSync(out + ".json", JSON.stringify({ n, dur })); }
        else alog("miniaturas: " + lastLine(r.err));
      })().finally(() => thumbJobs.delete(out)));
      await thumbJobs.get(out);
    }
    if (!fs.existsSync(out)) return null;
    const meta = JSON.parse(fs.readFileSync(out + ".json", "utf8"));
    return { url: "data:image/jpeg;base64," + fs.readFileSync(out).toString("base64"), n: meta.n, dur: meta.dur, w: 160, h: 90 };
  } catch (e) { alog("miniaturas: " + e.message); return null; }
});
// vídeo que o app não consegue abrir (.mkv, .avi, .ts, codecs raros): vira um MP4 (H.264/AAC) numa pasta do app
const convJobs = new Map();
ipcMain.handle("media:convert", async (e, p) => {
  if (!p || !fs.existsSync(p)) return { error: "arquivo não encontrado" };
  const out = path.join(CONV(), fileKey(p) + ".mp4");
  if (fs.existsSync(out)) return { path: out, cached: true };
  if (!convJobs.has(out)) convJobs.set(out, (async () => {
    fs.mkdirSync(CONV(), { recursive: true });
    const info = await probeInfo(p), dur = info.duration || 0, tmp = out + ".tmp.mp4";
    const send = pct => { try { if (!e.sender.isDestroyed()) e.sender.send("media:progress", { path: p, pct }); } catch (_) {} };
    const go = vargs => new Promise(res => {
      const args = ["-hide_banner", "-loglevel", "error", "-y", "-i", p, "-map", "0:v:0", "-map", "0:a:0?", ...vargs, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", tmp];
      const pr = spawn(FFMPEG, args); let err = "";
      pr.stdout.on("data", d => { const m = /out_time_ms=(\d+)/.exec(String(d)); if (m && dur) send(Math.min(99, Math.round(+m[1] / 1e6 / dur * 100))); });
      pr.stderr.on("data", d => { err += d; }); pr.on("error", x => res({ code: -1, err: String(x) })); pr.on("close", code => res({ code, err }));
    });
    // H.264 só troca a embalagem (rápido); o resto é convertido com o codificador do Mac
    let r = info.vcodec === "h264" ? await go(["-c:v", "copy"]) : { code: 1 };
    if (r.code !== 0) r = await go(["-c:v", "h264_videotoolbox", "-b:v", "12M", "-allow_sw", "1", "-pix_fmt", "yuv420p"]);
    if (r.code !== 0) r = await go(["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"]);
    if (r.code !== 0) { try { fs.unlinkSync(tmp); } catch (_) {} return { error: lastLine(r.err) || "não foi possível converter" }; }
    fs.renameSync(tmp, out); send(100); alog(`convertido: ${path.basename(p)} → ${path.basename(out)}`);
    return { path: out };
  })().finally(() => convJobs.delete(out)));
  return convJobs.get(out);
});
ipcMain.handle("live:clip", async (_, id, a, b, name) => {
  const L = lives.get(id); if (!L) return { error: "Gravação não encontrada." };
  const src = path.join(L.dir, "live.m3u8");
  // cópia "fechada" da lista para cortar como vídeo comum
  let pl = fs.readFileSync(src, "utf8"); if (!/#EXT-X-ENDLIST/.test(pl)) pl += "\n#EXT-X-ENDLIST\n";
  const snap = path.join(L.dir, "corte.m3u8"); fs.writeFileSync(snap, pl);
  fs.mkdirSync(path.join(L.dir, "cortes"), { recursive: true });
  let base0 = String(name || `corte_${++clipN}`).replace(/\.mp4$/i, "").replace(/[\/:*?"<>|]/g, "-").trim() || `corte_${++clipN}`;
  let out = path.join(L.dir, "cortes", base0 + ".mp4");
  for (let k = 2; fs.existsSync(out); k++) out = path.join(L.dir, "cortes", `${base0} (${k}).mp4`);
  const r = await cutVideo(snap, a, b, out);
  if (r.code !== 0) return { error: lastLine(r.err) || "falha no ffmpeg" };
  return { path: out, url: `hrlive://rec/${id}/cortes/${encodeURIComponent(path.basename(out))}` };
});

// corte de um jogo gravado no computador (Ao vivo com arquivo): fica na pasta das gravações
ipcMain.handle("file:clip", async (_, src, a, b, name) => {
  if (!src || !fs.existsSync(src)) return { error: "Arquivo do jogo não encontrado." };
  const dir = path.join(REC(), "jogos-gravados", "cortes"); fs.mkdirSync(dir, { recursive: true });
  const base0 = String(name || "corte").replace(/\.mp4$/i, "").replace(/[\/:*?"<>|]/g, "-").trim() || "corte";
  let out = path.join(dir, base0 + ".mp4");
  for (let k = 2; fs.existsSync(out); k++) out = path.join(dir, `${base0} (${k}).mp4`);
  const r = await cutVideo(src, Math.max(0, a), b, out);
  if (r.code !== 0) return { error: lastLine(r.err) || "falha no ffmpeg" };
  return { path: out, url: `hrlive://rec/jogos-gravados/cortes/${encodeURIComponent(path.basename(out))}` };
});
ipcMain.handle("export:aac", async (_, u8) => {
  const dir = path.join(app.getPath("temp"), "handball-referee"); fs.mkdirSync(dir, { recursive: true });
  const a = path.join(dir, "exp_in.mp4"), b = path.join(dir, "exp_out.mp4");
  fs.writeFileSync(a, Buffer.from(u8));
  const r = await run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-i", a, "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", b]);
  if (r.code !== 0) return null;
  const out = fs.readFileSync(b); try { fs.unlinkSync(a); fs.unlinkSync(b); } catch (_) {}
  return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
});
ipcMain.handle("export:save", async (e, u8, name, ext) => {
  const win = parentOf(e);
  const kind = ext === "webm" ? { name: "Vídeo WebM", extensions: ["webm"] } : { name: "Vídeo MP4", extensions: ["mp4"] };
  const r = await dialog.showSaveDialog(win, { title: "Salvar o vídeo exportado", defaultPath: path.join(app.getPath("downloads"), name), filters: [kind] });
  if (r.canceled || !r.filePath) return { saved: false };
  fs.writeFileSync(r.filePath, Buffer.from(u8));
  return { saved: true, path: r.filePath };
});
ipcMain.handle("live:save", async (e, file, name) => {
  const win = parentOf(e);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("downloads"), name), filters: [{ name: "Vídeo MP4", extensions: ["mp4"] }] });
  if (r.canceled || !r.filePath) return { saved: false };
  fs.copyFileSync(file, r.filePath);
  return { saved: true, path: r.filePath };
});

// arquivos baixados vêm marcados pelo macOS; libera os programas de gravação que vêm dentro do app
function unquarantine() {
  if (process.platform !== "darwin") return;
  try { spawn("/usr/bin/xattr", ["-dr", "com.apple.quarantine", BIN]).on("error", () => {}); } catch (_) {}
  for (const f of [FFMPEG, YTDLP_APP, DENO]) { try { fs.chmodSync(f, 0o755); } catch (_) {} }
}
async function ytUpdate(manual) {
  const stamp = path.join(USERBIN(), "verificado.txt");
  if (!manual) { try { if (Date.now() - fs.statSync(stamp).mtimeMs < 20 * 3600e3) return null; } catch (_) {} }
  if ([...lives.values()].some(L => !L.stopped)) return null;   // não mexe no gravador durante uma live
  fs.mkdirSync(USERBIN(), { recursive: true });
  const u = path.join(USERBIN(), "yt-dlp");
  if (!fs.existsSync(u)) { fs.copyFileSync(YTDLP_APP, u); fs.chmodSync(u, 0o755); }
  const before = await run(u, ["--version"]), r = await run(u, ["-U"]), after = await run(u, ["--version"]);
  try { fs.writeFileSync(stamp, new Date().toISOString()); } catch (_) {}
  if (after.code !== 0) { try { fs.unlinkSync(u); } catch (_) {} }   // cópia estragada: volta a usar a de dentro do app
  alog(`gravador (yt-dlp): ${before.out} → ${after.out}${r.code ? " · " + lastLine(r.err || r.out) : ""}`);
  return { before: before.out, after: after.out, ok: r.code === 0, err: lastLine(r.err) || lastLine(r.out) };
}
async function updateYtdlp() {
  const x = await ytUpdate(true);
  if (!x) return dialog.showMessageBox(win, { type: "info", title: "Gravador (yt-dlp)", message: "Termine a live antes de atualizar o gravador." });
  dialog.showMessageBox(win, { type: x.ok ? "info" : "warning", title: "Gravador (yt-dlp)",
    message: x.before === x.after ? `O gravador já está na versão mais nova (${x.after}).` : `Gravador atualizado: ${x.before} → ${x.after}.`, detail: x.ok ? "" : x.err });
}

// ===== atualização do app pelo GitHub (Releases): baixa o .zip novo e troca o app sozinho =====
const PKG = require("./package.json");
const UPD_REPO = () => process.env.HR_UPDATE_REPO || (PKG.atualizacoes && PKG.atualizacoes.repositorio) || "";
const verNum = v => String(v || "").replace(/^v/i, "").split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
async function appUpdate(manual) {
  const repo = UPD_REPO();
  const say = (type, message, detail) => manual ? dialog.showMessageBox(win, { type, title: "Atualizações", message, detail: detail || "" }) : null;
  if (!repo) return say("info", "As atualizações automáticas ainda não foram configuradas.", "Falta indicar o repositório do GitHub onde as versões novas são publicadas.");
  const stamp = path.join(DATA(), "atualizacao-verificada.txt");
  if (!manual) { try { if (Date.now() - fs.statSync(stamp).mtimeMs < 20 * 3600e3) return; } catch (_) {} }
  let rel;
  try {
    // 1º: ramo "versoes" do repositório (atualizacao.json + o .zip em partes); 2º: página Releases do GitHub
    rel = await branchRelease(repo).catch(e => { alog("atualização (ramo versoes): " + e.message); return null; });
    if (!rel) {
      const r = await net.fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { "user-agent": "HandballReferee", accept: "application/vnd.github+json" } });
      if (!r.ok) throw new Error("GitHub respondeu " + r.status);
      rel = await r.json();
    }
    fs.mkdirSync(DATA(), { recursive: true }); fs.writeFileSync(stamp, new Date().toISOString());
  } catch (e) { alog("atualização: " + e.message); return say("warning", "Não foi possível verificar se há versão nova.", e.message); }
  const tag = rel.tag_name || rel.name || "";
  if (!newer(tag, app.getVersion())) return say("info", `Você já tem a versão mais nova (${app.getVersion()}).`);
  const asset = rel.parts ? rel : (rel.assets || []).find(a => /mac.*\.zip$/i.test(a.name)) || (rel.assets || []).find(a => /\.zip$/i.test(a.name));
  if (!asset) return say("warning", `A versão ${tag} foi publicada sem o arquivo .zip do app.`);
  const ask = await dialog.showMessageBox(win, { type: "info", title: "Atualizações", message: `Versão nova disponível: ${tag.replace(/^v/i, "")}`,
    detail: `Você tem a ${app.getVersion()}. ${String(rel.body || "").slice(0, 600)}`, buttons: ["Instalar e reiniciar", "Depois"], defaultId: 0, cancelId: 1 });
  if (ask.response !== 0) return;
  if ([...lives.values()].some(L => !L.stopped)) return dialog.showMessageBox(win, { type: "info", title: "Atualizações", message: "Termine a live antes de atualizar o app." });
  try { await installUpdate(asset.parts || [asset.browser_download_url], tag, asset.sha256); }
  catch (e) { alog("atualização falhou: " + e.stack); dialog.showMessageBox(win, { type: "warning", title: "Atualizações", message: "Não foi possível instalar a versão nova.", detail: e.message }); }
}
// versões publicadas num ramo do repositório: atualizacao.json diz a versão, as partes do .zip e o sha256
async function branchRelease(repo) {
  const base = process.env.HR_UPDATE_RAW || `https://raw.githubusercontent.com/${repo}/versoes/`;   // HR_UPDATE_RAW: testes
  const raw = f => base + f;
  const r = await net.fetch(raw("atualizacao.json") + "?t=" + Date.now(), { headers: { "user-agent": "HandballReferee", "cache-control": "no-cache" } });
  if (!r.ok) throw new Error("respondeu " + r.status);
  const m = await r.json();
  if (!m || !m.versao || !Array.isArray(m.partes) || !m.partes.length) throw new Error("atualizacao.json incompleto");
  return { tag_name: m.versao, body: m.notas || "", parts: m.partes.map(raw), sha256: m.sha256 || "" };
}
async function installUpdate(urls, tag, sha256) {
  const tmp = fs.mkdtempSync(path.join(app.getPath("temp"), "hr-atualizacao-")), zip = path.join(tmp, "app.zip");
  const out = fs.createWriteStream(zip), hash = require("crypto").createHash("sha256");
  for (const url of urls) {   // baixa as partes em ordem, juntando no mesmo arquivo
    const r = await net.fetch(url, { headers: { "user-agent": "HandballReferee" } }); if (!r.ok) throw new Error("download respondeu " + r.status);
    await new Promise((ok, bad) => { const src = Readable.fromWeb(r.body); src.on("data", d => hash.update(d)); src.on("end", ok); src.on("error", bad); src.pipe(out, { end: false }); });
  }
  await new Promise(ok => out.end(ok));
  if (sha256 && hash.digest("hex") !== sha256.toLowerCase()) throw new Error("o arquivo baixado veio diferente do publicado (sha256)");
  if (process.env.HR_UPDATE_KEEP) fs.copyFileSync(zip, process.env.HR_UPDATE_KEEP);   // testes
  const bundle = path.resolve(process.execPath, "..", "..", "..");   // …/Handball Referee.app
  if (!/\.app$/.test(bundle)) throw new Error("o app não está num pacote .app (modo de desenvolvimento)");
  fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
  const x = await run("/usr/bin/ditto", ["-x", "-k", zip, path.join(tmp, "novo")]); if (x.code !== 0) throw new Error("não deu para abrir o .zip: " + lastLine(x.err));
  const found = fs.readdirSync(path.join(tmp, "novo")).find(f => f.endsWith(".app")); if (!found) throw new Error("o .zip não tem o app");
  const fresh = path.join(tmp, "novo", found);
  alog(`atualização: instalando ${tag} em ${bundle}`);
  const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const script = `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done; rm -rf ${q(bundle + ".antigo")}; mv ${q(bundle)} ${q(bundle + ".antigo")} && mv ${q(fresh)} ${q(bundle)} && rm -rf ${q(bundle + ".antigo")}; /usr/bin/xattr -dr com.apple.quarantine ${q(bundle)}; open ${q(bundle)}; rm -rf ${q(tmp)}`;
  spawn("/bin/sh", ["-c", script], { detached: true, stdio: "ignore" }).unref();
  quitting = true; stopAllLives(); storeFlush(); app.quit();
}

// ===== relatório para suporte: registro do app, registros das lives e dados do sistema num .zip =====
async function supportReport() {
  const tmp = fs.mkdtempSync(path.join(app.getPath("temp"), "hr-relatorio-")), dir = path.join(tmp, "Handball Referee - relatorio");
  fs.mkdirSync(dir);
  const info = [`Handball Referee ${app.getVersion()}`, `Electron ${process.versions.electron} · Chrome ${process.versions.chrome}`, `${process.platform} ${process.arch} · macOS ${process.getSystemVersion ? process.getSystemVersion() : "?"}`, `gravador: ${(await run(ytd(), ["--version"])).out}`, `gerado em ${new Date().toISOString()}`].join("\n");
  fs.writeFileSync(path.join(dir, "sistema.txt"), info + "\n");
  try { fs.copyFileSync(APPLOG(), path.join(dir, "registro-app.txt")); } catch (_) {}
  try {
    const lv = fs.readdirSync(REC()).filter(d => /^L\d+/.test(d)).sort().slice(-5);
    for (const d of lv) { try { fs.copyFileSync(path.join(REC(), d, "registro.txt"), path.join(dir, `live-${d}.txt`)); } catch (_) {} }
  } catch (_) {}
  const out = path.join(app.getPath("desktop"), `Handball Referee - relatorio ${new Date().toISOString().slice(0, 10)}.zip`);
  try { fs.unlinkSync(out); } catch (_) {} fs.mkdirSync(path.dirname(out), { recursive: true });
  const z = await run(fs.existsSync("/usr/bin/zip") ? "/usr/bin/zip" : "zip", ["-q", "-r", "-j", out, dir]);
  fs.rmSync(tmp, { recursive: true, force: true });
  if (z.code !== 0) return dialog.showMessageBox(win, { type: "warning", title: "Relatório", message: "Não foi possível gerar o relatório.", detail: lastLine(z.err) });
  shell.showItemInFolder(out);
  dialog.showMessageBox(win, { type: "info", title: "Relatório", message: "Relatório salvo na Mesa.", detail: "Mande este arquivo por e-mail ou WhatsApp para quem cuida do app. Ele não leva vídeos nem análises, só os registros de funcionamento." });
}
process.on("uncaughtException", e => alog("erro no app: " + (e && e.stack || e)));
process.on("unhandledRejection", e => alog("promessa no app: " + (e && e.stack || e)));

app.whenReady().then(() => {
  unquarantine();
  protocol.handle("hrlive", req => {
    const u = new URL(req.url); const rel = decodeURIComponent(u.pathname).replace(/^\/+/, "");
    const file = path.join(REC(), rel);
    if (!file.startsWith(REC()) || !fs.existsSync(file)) return new Response("not found", { status: 404 });
    const type = file.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : file.endsWith(".ts") ? "video/mp2t" : file.endsWith(".mp4") ? "video/mp4" : "application/octet-stream";
    return new Response(fs.readFileSync(file), { headers: { "content-type": type, "cache-control": "no-store", "access-control-allow-origin": "*" } });
  });
  // vídeos do computador (Analisar jogo), com suporte a avanço/retrocesso (Range)
  protocol.handle("hrfile", req => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    if (!/\.(mp4|m4v|mov|mkv|webm|avi|ts|m3u8|mts)$/i.test(p) || !fs.existsSync(p)) return new Response("not found", { status: 404 });
    const ext = path.extname(p).toLowerCase(), type = ext === ".m3u8" ? "application/vnd.apple.mpegurl" : ext === ".ts" || ext === ".mts" ? "video/mp2t" : ext === ".webm" ? "video/webm" : ext === ".mov" ? "video/quicktime" : ext === ".mkv" ? "video/x-matroska" : "video/mp4";
    const size = fs.statSync(p).size, rg = req.headers.get("range"), base = { "content-type": type, "accept-ranges": "bytes", "access-control-allow-origin": "*", "cache-control": "no-store" };
    if (ext === ".m3u8") return new Response(fs.readFileSync(p), { headers: base });
    const m = rg && /bytes=(\d*)-(\d*)/.exec(rg);
    if (m) {
      let a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? +m[2] : size - 1; b = Math.min(b, size - 1);
      if (a > b) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
      return new Response(Readable.toWeb(fs.createReadStream(p, { start: a, end: b })), { status: 206, headers: { ...base, "content-length": String(b - a + 1), "content-range": `bytes ${a}-${b}/${size}` } });
    }
    return new Response(Readable.toWeb(fs.createReadStream(p)), { headers: { ...base, "content-length": String(size) } });
  });
  const isMac = process.platform === "darwin";
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: "appMenu" }] : []),
    { label: "Editar", submenu: [
      { label: "Desfazer", accelerator: "CmdOrCtrl+Z", click: (_, w) => pageUndo(w, false) },
      { label: "Refazer", accelerator: "Shift+CmdOrCtrl+Z", click: (_, w) => pageUndo(w, true) },
      { type: "separator" }, { role: "cut", label: "Recortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Colar" }, { role: "selectAll", label: "Selecionar tudo" },
    ] },
    { label: "Visualizar", submenu: [{ role: "reload", label: "Recarregar" }, { role: "togglefullscreen", label: "Tela cheia" }, { type: "separator" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { type: "separator" }, { role: "toggleDevTools", label: "Ferramentas do desenvolvedor" }] },
    { label: "Gravações", submenu: [
      { label: "Abrir pasta das gravações ao vivo", click: () => { fs.mkdirSync(REC(), { recursive: true }); shell.openPath(REC()); } },
      { label: "Atualizar o gravador (yt-dlp)", click: updateYtdlp },
      { type: "separator" },
      { label: "Abrir pasta dos dados do app", click: () => { fs.mkdirSync(DATA(), { recursive: true }); shell.openPath(DATA()); } },
    ] },
    { role: "windowMenu" },
    { role: "help", label: "Ajuda", submenu: [
      { label: "Buscar lances em todos os jogos", accelerator: "CmdOrCtrl+Shift+F", click: (_, w) => w && w.webContents.executeJavaScript("window.__hrBusca && window.__hrBusca()", true).catch(() => {}) },
      { label: "Atalhos de teclado", accelerator: "CmdOrCtrl+/", click: (_, w) => w && w.webContents.executeJavaScript("window.__hrAtalhos && window.__hrAtalhos()", true).catch(() => {}) },
      { label: "Mostrar as dicas de novo", click: (_, w) => w && w.webContents.executeJavaScript("window.__hrDicas && window.__hrDicas()", true).catch(() => {}) },
      { type: "separator" },
      { label: "Verificar atualizações…", click: () => appUpdate(true) },
      { label: "Gerar relatório para suporte…", click: supportReport },
      { type: "separator" },
      { label: "Abrir o registro do app", click: () => { if (!fs.existsSync(APPLOG())) alog("registro criado"); shell.showItemInFolder(APPLOG()); } },
      { type: "separator" },
      { label: "Recarregar em modo seguro", click: () => reloadSafe(true) },
      { label: "Recarregar normal", click: () => reloadSafe(false) },
    ] },
  ]));
  // sessão anterior que não fechou direito (queda, falta de energia): anota no registro
  const flag = path.join(DATA(), "sessao-aberta.txt");
  try { if (fs.existsSync(flag)) alog("a sessão anterior não foi fechada normalmente (o app caiu ou o Mac desligou)"); fs.mkdirSync(DATA(), { recursive: true }); fs.writeFileSync(flag, String(process.pid)); } catch (_) {}
  app.on("will-quit", () => { try { fs.unlinkSync(flag); } catch (_) {} });
  if (app.isPackaged && !process.env.HR_USERDATA) setTimeout(() => { ytUpdate(false).catch(e => alog("gravador: " + e.message)); appUpdate(false).catch(e => alog("atualização: " + e.message)); }, 15000);
  if (pendingOpen) { openHrfbf(pendingOpen); pendingOpen = null; } else openWin("home");
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) openWin("home"); });
});
app.on("before-quit", () => { quitting = true; storeFlush(); });
app.on("window-all-closed", () => { stopAllLives(); app.quit(); });
