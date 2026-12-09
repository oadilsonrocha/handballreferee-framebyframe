/* ---------- exportar vídeo ---------- */
const X = { job: null, blob: null, ext: "webm", url: null };
const expModal = $("#expModal");
function readOpts() {
  const [before, after] = $("#eAround").value.split(",").map(Number);
  return { range: $("#eRange").value, filter: $("#eFilter").value, before, after, speed: +$("#eSpeed").value, quality: $("#eQual").value, fmt: $("#eFmt").value, fpsOut: $("#eFps").value, hold: +$("#eHold").value, ann: $("#eAnn").checked, banner: $("#eBanner").checked, zoom: $("#eZoom").checked, format: $("#app").dataset.aspect === "v" ? "v" : "h", fit: "fit", frame: act().frameView() };
}
function filterLances(ls, f) { return ls.filter(l => f === "all" ? true : f === "ok" ? l.eval === "ok" : l.eval !== "ok"); }
function buildSegments(p, o) {
  const raw = buildSegmentsRaw(p, o), D = p.dur;
  return raw.map(x => ({ from: Math.max(0, x.from), to: Math.min(D, x.to) })).filter(x => x.to - x.from > 0.01);
}
function buildSegmentsRaw(p, o) {
  const d = p.dur;
  if (o.range === "all") return [{ from: 0, to: d }];
  if (o.range === "zone") return [{ from: p.inPt ?? 0, to: p.outPt ?? d }];
  const segs = [];
  for (const T of filterLances(p.lances, o.filter).map(l => p.progAt(l.t)).sort((a, b) => a - b)) {
    const from = Math.max(0, T - o.before), to = Math.min(d, T + o.after), last = segs[segs.length - 1];
    if (last && from <= last.to + 0.2) last.to = Math.max(last.to, to); else segs.push({ from, to });
  }
  return segs;
}
function holdsFor(p, o, segs) {
  if (!o.hold) return [];
  const ls = o.range === "lances" ? filterLances(p.lances, o.filter) : p.lances;
  return ls.map(l => ({ T: p.progAt(l.t), l })).filter(h => segs.some(s => h.T >= s.from && h.T <= s.to)).sort((a, b) => a.T - b.T);
}
function estimate(p, o) {
  const segs = buildSegments(p, o);
  return { segs, secs: segs.reduce((s, x) => s + (x.to - x.from), 0) / o.speed + holdsFor(p, o, segs).length * o.hold };
}
function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const m of ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) {}
  }
  return null;
}
function updateExpForm() {
  if (X.job) return;
  renderExpPreview();
  const p = act(), lances = $("#eRange").value === "lances";
  expModal.querySelectorAll(".lo").forEach(el => el.hidden = !lances);
  $("#eFmtNote").textContent = ($("#app").dataset.aspect === "v" ? "9:16 vertical" : "16:9 horizontal") + " · igual ao player, com cortes, congelamentos, repetições e câmera lenta";
  const info = $("#eInfo");
  if (!p.media) { info.textContent = "Abra um vídeo primeiro."; $("#eStart").disabled = true; return; }
  const o = readOpts(), { segs, secs } = estimate(p, o);
  if (!segs.length) { info.textContent = lances ? "Nenhum lance com esse filtro. Marque lances no painel ao lado ou escolha outro trecho." : "Trecho vazio."; $("#eStart").disabled = true; return; }
  $("#eStart").disabled = false;
  info.textContent = `Duração do vídeo final: cerca de ${fmtTime(secs).slice(0, 5)} (${segs.length} trecho${segs.length > 1 ? "s" : ""}). A gravação acontece em tempo real: deixe esta aba aberta e visível até terminar. O vídeo sai sem som.`;
}
["eRange", "eFilter", "eAround", "eSpeed", "eHold", "eZoom", "eFmt", "eFps", "eQual"].forEach(id => $("#" + id).addEventListener("change", updateExpForm));
$("#bExport").addEventListener("click", () => {
  if (!X.job) { $("#eVideo").hidden = true; $("#eSave").hidden = true; $("#eProg").hidden = true; $("#eStart").textContent = "Exportar"; }
  const p = act();
  if (p.media && !p.lances.length) $("#eRange").value = (p.inPt != null || p.outPt != null) ? "zone" : "all";
  updateExpForm(); expModal.hidden = false;
});
$("#eClose").addEventListener("click", () => { if (X.job) { if (X.job.fast) X.job.cancel = true; else finishExport(true); } expModal.hidden = true; });
$("#eStart").addEventListener("click", () => { if (X.job) { if (X.job.fast) X.job.cancel = true; else finishExport(true); } else startExport(); });
// ao terminar a exportação, abre direto a janela para escolher onde salvar (sem mostrar o player)
async function saveExportNow(pre) {
  if (!X.blob) return;
  const info = $("#eInfo"), name = safeName(act().title || "lances") + "." + X.ext, head = pre ? pre + " " : "";
  $("#eVideo").hidden = true; $("#eSave").hidden = true;
  const retry = msg => { info.textContent = head + msg; $("#eSave").hidden = false; };
  try {
    if (window.hrNative && window.hrNative.saveExport) {
      const r = await window.hrNative.saveExport(new Uint8Array(await X.blob.arrayBuffer()), name, X.ext);
      if (r && r.saved) { info.textContent = head + "Vídeo salvo em " + r.path + "."; return; }
      return retry("Salvamento cancelado. Toque em “Salvar vídeo” para escolher o lugar de novo.");
    }
    const dl = await getDownloads();
    if (dl) {
      try { await dl.save({ filename: name, data: X.blob }); info.textContent = head + "Vídeo salvo."; }
      catch (e) { retry(e && e.code === "declined" ? "Salvamento cancelado. Toque em “Salvar vídeo” para tentar de novo." : "Não foi possível salvar. Toque em “Salvar vídeo” para tentar de novo."); }
      return;
    }
    const a = document.createElement("a"); a.href = X.url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    info.textContent = head + "O vídeo foi enviado para a pasta de downloads (ou o navegador pergunta onde salvar).";
    $("#eSave").hidden = false;
  } catch (e) { retry("Não foi possível salvar (" + (e && e.message ? e.message : e) + "). Toque em “Salvar vídeo” para tentar de novo."); }
}
$("#eSave").addEventListener("click", () => saveExportNow(""));
function startExport() {
  const p = act(); if (!p.media) return;
  if (fxSupported(p)) { fastExport(); return; }
  startExportRealtime();
}
function startExportRealtime() {
  const p = act(), m = p.media; if (!m) return;
  const o = readOpts(), { segs, secs } = estimate(p, o);
  if (!segs.length) return;
  const mime = pickMime(), info = $("#eInfo");
  if (!mime) { info.textContent = "Este navegador não consegue gravar vídeo. Use o Safari ou o Chrome atualizados."; return; }
  const rc = document.createElement("canvas");
  const [W, H] = outSize(m, o);
  rc.width = W; rc.height = H;
  let rec;
  try { rec = new MediaRecorder(rc.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8000000 }); }
  catch (_) { info.textContent = "Não foi possível iniciar a gravação neste navegador."; return; }
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  S.panes.forEach(q => q.pause());
  if (m.clips) m.muted = true; else if (m.el) m.el.muted = true;
  if (X.url) { URL.revokeObjectURL(X.url); X.url = null; }
  X.blob = null;
  X.job = { p, o, segs, holds: holdsFor(p, o, segs), held: new Set(), seg: 0, phase: "seek", rc, rctx: rc.getContext("2d"), rec, chunks, mime, done: 0, total: secs, started: false, seekAt: 0, lastNow: 0, holdUntil: 0, holdT: null };
  $("#eVideo").hidden = true; $("#eSave").hidden = true; $("#eProg").hidden = false; $("#eProg i").style.width = "0";
  $("#eStart").textContent = "Cancelar gravação";
  expModal.querySelectorAll("#expForm select, #expForm input").forEach(el => el.disabled = true);
  info.textContent = "Gravando… deixe esta aba aberta e visível.";
  beginSeg();
}
function beginSeg() {
  const j = X.job, s = j.segs[j.seg];
  if (j.started && j.rec.state === "recording") j.rec.pause();
  j.p.pause(); j.p.seekProg(s.from); j.phase = "seek"; j.seekAt = performance.now();
}
function baseExportView(m, o) { return o.frame ? { ...o.frame } : { zoom: 1, cx: m.width / 2, cy: m.height / 2 }; }
function outSize(m, o) {
  const big = Math.max(m.width, m.height) >= 1280;
  const L = big ? 1920 : 1280, S2 = big ? 1080 : 720;
  return o.format === "v" ? [S2, L] : [L, S2];
}
function exportLayout(m, W, H, view, fill) {
  const base = fill ? Math.max(W / m.width, H / m.height) : Math.min(W / m.width, H / m.height);
  const sc = base * view.zoom, vw = m.width * sc, vh = m.height * sc;
  let ox = W / 2 - view.cx * sc, oy = H / 2 - view.cy * sc;
  ox = vw >= W ? clamp(ox, W - vw, 0) : (W - vw) / 2;
  oy = vh >= H ? clamp(oy, H - vh, 0) : (H - vh) / 2;
  return { s: sc, ox, oy, cw: W, ch: H, ui: Math.max(1, Math.min(W, H) / 720) };
}
function renderExpPreview() {
  const c = $("#ePrev"), p = act(), m = p.media, o = readOpts();
  const [W, H] = o.format === "v" ? [81, 144] : [192, 108];
  if (c.width !== W * 2) { c.width = W * 2; c.height = H * 2; c.style.width = W + "px"; c.style.height = H + "px"; }
  const ctx = c.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, c.width, c.height);
  if (!m || !m.width) return;
  const zz = o.zoom ? zoomZoneAt(p, p.T, true) : null;
  const view = zz ? zoomViewAt(zz, p.T) : baseExportView(m, o);
  const [OW, OH] = outSize(m, o), k = c.width / OW;
  const f = exportLayout(m, OW, OH, view, o.fit === "fill");
  ctx.setTransform(k, 0, 0, k, 0, 0);
  m.drawTo(ctx, f.ox, f.oy, m.width * f.s, m.height * f.s);
  p.drawAnnotations(ctx, f, p.t, p.T, !o.ann);
  if (o.banner) drawBanner(ctx, f, p, p.T, null);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function drawExport(j) {
  const { rctx: ctx, rc, p } = j, m = p.media;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, rc.width, rc.height);
  const now = performance.now(), dt = j.lastDraw ? Math.min(0.1, (now - j.lastDraw) / 1000) : 0.016; j.lastDraw = now;
  if (!j.view) j.view = baseExportView(m, j.o);
  const zz = j.o.zoom ? zoomZoneAt(p, p.T, true) : null;
  const target = zz ? zoomViewAt(zz, p.T) : baseExportView(m, j.o);
  if (stepView(j.view, target, dt)) j.view = { ...target };
  const f = exportLayout(m, rc.width, rc.height, j.view, j.o.fit === "fill"), sc = f.s;
  m.drawTo(ctx, f.ox, f.oy, m.width * sc, m.height * sc);
  p.drawAnnotations(ctx, f, p.t, p.T, !j.o.ann);
  if (j.o.banner) drawBanner(ctx, f, p, p.T, j.phase === "hold" ? j.holdT : null);
  const cpc = p.curPiece(), cr = (cpc && cpc.type === "play" ? cpc.rate : 1) * j.o.speed;
  if (cr !== 1 || j.phase === "hold") {
    const tag = j.phase === "hold" ? "PAUSA" : rateTxt(cr);
    ctx.font = `600 ${14 * f.ui}px "IBM Plex Mono", monospace`;
    const w = ctx.measureText(tag).width + 14 * f.ui;
    ctx.fillStyle = "rgba(6,8,10,.8)"; rr(ctx, rc.width - w - 14 * f.ui, 14 * f.ui, w, 26 * f.ui, 4 * f.ui); ctx.fill();
    ctx.fillStyle = "#f3b23a"; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillText(tag, rc.width - w - 7 * f.ui, 27 * f.ui);
  }
}
function exportTick(now) {
  const j = X.job, p = j.p, m = p.media, s = j.segs[j.seg];
  if (!m) { finishExport(true); return; }
  const seeking = m.el && (m.el.seeking || m.el.readyState < 2);
  if (j.phase === "seek") {
    if (!seeking && now - j.seekAt > 120) {
      drawExport(j);
      if (!j.started) { j.rec.start(500); j.started = true; } else if (j.rec.state === "paused") j.rec.resume();
      p.playing = true; p.startPiece(now);
      j.phase = "play"; j.lastNow = now;
    }
    return;
  }
  if (seeking) { if (j.rec.state === "recording") j.rec.pause(); j.lastNow = now; return; }
  if (j.rec.state === "paused") j.rec.resume();
  drawExport(j);
  j.done += (now - j.lastNow) / 1000; j.lastNow = now;
  $("#eProg i").style.width = clamp(j.done / j.total * 100, 0, 100) + "%";
  if (j.phase === "hold") {
    if (now >= j.holdUntil) { j.phase = "play"; p.playing = true; p.startPiece(now); }
    return;
  }
  const h = j.holds.find(x => x.T >= s.from && x.T <= s.to && !j.held.has(x) && p.T >= x.T);
  if (h) { j.held.add(h); p.pause(); p.seekProg(h.T); j.phase = "hold"; j.holdT = h.l.t; j.holdUntil = now + j.o.hold * 1000; return; }
  if (p.T >= s.to - 1e-3 || !p.playing) {
    p.pause(); j.seg++;
    if (j.seg >= j.segs.length) finishExport(false); else beginSeg();
  }
}
function finishExport(cancelled) {
  const j = X.job; if (!j) return;
  X.job = null;
  const m = j.p.media;
  if (m) { j.p.pause(); m.playbackRate = S.rate; if (m.clips) m.muted = false; else if (m.el) m.el.muted = false; }
  expModal.querySelectorAll("#expForm select, #expForm input").forEach(el => el.disabled = false);
  $("#eStart").textContent = "Exportar";
  const info = $("#eInfo");
  if (cancelled || !j.started) {
    try { if (j.rec.state !== "inactive") j.rec.stop(); } catch (_) {}
    $("#eProg").hidden = true; info.textContent = "Gravação cancelada."; return;
  }
  j.rec.onstop = () => {
    const type = j.mime.split(";")[0];
    X.blob = new Blob(j.chunks, { type }); X.ext = type.includes("mp4") ? "mp4" : "webm";
    X.url = URL.createObjectURL(X.blob);
    $("#eProg").hidden = true;
    saveExportNow(`Pronto: ${fmt(X.blob.size / 1048576, 1)} MB em ${X.ext.toUpperCase()}.`);
  };
  try { if (j.rec.state === "paused") j.rec.resume(); j.rec.stop(); } catch (_) { info.textContent = "A gravação falhou. Tente de novo."; }
}
