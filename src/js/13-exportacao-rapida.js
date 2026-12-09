/* ---------- exportação rápida com Mediabunny (a mesma base do editor OpenCut): lê, decodifica e codifica direto, sem tocar o vídeo ---------- */
const FX = { inputs: new Map() };
function fxSupported(p) {
  const m = p.media;
  if (!window.VideoEncoder || !window.VideoDecoder || typeof Mediabunny === "undefined" || !window.OfflineAudioContext) return false;
  if (!m || !m.clips || p.sample) return false;
  return m.clips.every(c => c.file);
}
async function fxInput(file) {
  if (FX.inputs.has(file)) return FX.inputs.get(file);
  const job = (async () => {
    const input = new Mediabunny.Input({ source: new Mediabunny.BlobSource(file), formats: Mediabunny.ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack();
    if (!vt || !(await vt.canDecode())) throw new Error("vídeo que o navegador não decodifica");
    const okA = at ? await at.canDecode() : false;
    return { file, input, vt, at: okA ? at : null, vsink: new Mediabunny.CanvasSink(vt, { poolSize: 3 }), asink: okA ? new Mediabunny.AudioBufferSink(at) : null };
  })();
  FX.inputs.set(file, job);
  try { return await job; } catch (e) { FX.inputs.delete(file); throw e; }
}
// plano da exportação: um item por quadro de saída
function fxPlan(p, o, fps) {
  const sq = p.seq(), st = p.media, segs = buildSegments(p, o), holds = holdsFor(p, o, segs), held = new Set(), F = [];
  for (const s of segs) {
    for (let T = s.from; T < s.to - 1e-6; T += o.speed / fps) {
      const h = holds.find(x => !held.has(x) && x.T <= T + 1e-6 && x.T >= s.from && x.T <= s.to);
      if (h) { held.add(h); const fr = fxAt(p, sq, st, h.T); for (let i = 0; i < Math.round(o.hold * fps); i++) F.push({ ...fr, rate: 0, T: h.T, hold: h.l.t }); }
      F.push(fxAt(p, sq, st, T));
    }
  }
  return F;
}
function fxAt(p, sq, st, T) {
  const pc = sq.pieces[pieceIdx(sq, T)];
  const src = pc.type === "hold" ? pc.s + 0.25 / p.fps : clamp(pc.s0 + (T - pc.T0) * pc.rate, pc.s0, Math.max(pc.s0, pc.s1 - 1e-4));
  const k = st.clipAt(src);
  return { T, src, k, local: src - st.clips[k].off, rate: pc.type === "play" ? pc.rate : 0, hold: null };
}
function fxDraw(ctx, W, H, p, o, view, img, fr) {
  const m = p.media; ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const f = exportLayout(m, W, H, view, o.fit === "fill"), sc = f.s;
  if (img) {
    // mesmo enquadramento do player (vídeos de outra proporção ficam inteiros, com faixas)
    const W0 = m.width, H0 = m.height, x = f.ox, y = f.oy, w = W0 * sc, h = H0 * sc, vw = img.width, vh = img.height;
    let dx = x, dy = y, dw = w, dh = h;
    if (Math.abs(vw / vh - W0 / H0) > 0.01) { const k = Math.min(W0 / vw, H0 / vh); dw = vw * k / W0 * w; dh = vh * k / H0 * h; dx = x + (w - dw) / 2; dy = y + (h - dh) / 2; }
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  p.drawAnnotations(ctx, f, fr.src, fr.T, !o.ann);   // desfoques sempre entram, mesmo sem os desenhos
  if (o.banner) drawBanner(ctx, f, p, fr.T, fr.hold);
  const cr = fr.rate * o.speed;
  if (fr.hold != null || (cr && cr !== 1)) {
    const tag = fr.hold != null ? "PAUSA" : rateTxt(cr);
    ctx.font = `600 ${14 * f.ui}px "IBM Plex Mono", monospace`;
    const w = ctx.measureText(tag).width + 14 * f.ui;
    ctx.fillStyle = "rgba(6,8,10,.8)"; rr(ctx, W - w - 14 * f.ui, 14 * f.ui, w, 26 * f.ui, 4 * f.ui); ctx.fill();
    ctx.fillStyle = "#f3b23a"; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillText(tag, W - w - 7 * f.ui, 27 * f.ui);
  }
}
const fxSleep = ms => new Promise(r => setTimeout(r, ms));
// áudio: trechos contínuos no tempo de saída; a câmera lenta toca o som desacelerado (mais grave), congelamentos e pausas ficam em silêncio
function fxAudioRuns(plan, o, fps) {
  const runs = []; let cur = null;
  plan.forEach((fr, i) => {
    const r = fr.rate * o.speed, ok = fr.hold == null && r > 0;
    if (ok && cur && cur.k === fr.k && Math.abs(cur.r - r) < 1e-6 && Math.abs(fr.local - (cur.l0 + (i - cur.i0) * r / fps)) < 1.5 / fps) { cur.n++; return; }
    cur = ok ? { k: fr.k, i0: i, l0: fr.local, r, n: 1 } : null; if (cur) runs.push(cur);
  });
  // pedaços de no máximo 30 s de saída, para não ocupar memória demais
  const out = [];
  for (const r of runs) for (let j = 0; j < r.n; j += 30 * fps) { const n = Math.min(30 * fps, r.n - j); out.push({ k: r.k, i0: r.i0 + j, l0: r.l0 + j * r.r / fps, r: r.r, n }); }
  return out;
}
async function fxRenderRun(src, run, fps, rate, chans) {
  const outDur = run.n / fps, srcDur = outDur * run.r, a = run.l0, b = a + srcDur + 0.05;
  const parts = [];
  for await (const wb of src.asink.buffers(Math.max(0, a - 0.05), b)) parts.push(wb);
  const len = Math.max(1, Math.round(outDur * rate));
  const off = new OfflineAudioContext(chans, len, rate);
  if (parts.length) {
    const sr = parts[0].buffer.sampleRate, t0 = parts[0].timestamp, end = parts[parts.length - 1].timestamp + parts[parts.length - 1].duration;
    const total = Math.max(1, Math.round((end - t0) * sr)), nc = Math.max(...parts.map(x => x.buffer.numberOfChannels));
    const buf = off.createBuffer(Math.min(chans, nc) || 1, total, sr);
    for (const x of parts) {
      const at = Math.round((x.timestamp - t0) * sr);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = x.buffer.getChannelData(Math.min(c, x.buffer.numberOfChannels - 1));
        buf.getChannelData(c).set(d.subarray(0, Math.max(0, Math.min(d.length, total - at))), Math.max(0, at));
      }
    }
    const node = off.createBufferSource(); node.buffer = buf; node.playbackRate.value = run.r;
    node.connect(off.destination); node.start(0, Math.max(0, a - t0));
  }
  return off.startRendering();
}
async function fastExport() {
  const p = act(), m = p.media, o = readOpts(), info = $("#eInfo");
  const fps = o.fpsOut && o.fpsOut !== "orig" ? +o.fpsOut : clamp(Math.round(p.fps) || 30, 24, 60);
  const webm = o.fmt === "webm";
  const [W, H] = outSize(m, o);
  const job = X.job = { fast: true, cancel: false };
  $("#eVideo").hidden = true; $("#eSave").hidden = true; $("#eProg").hidden = false; $("#eProg i").style.width = "0";
  $("#eStart").textContent = "Cancelar exportação";
  expModal.querySelectorAll("#expForm select, #expForm input").forEach(el => el.disabled = true);
  S.panes.forEach(q => q.pause());
  if (X.url) { URL.revokeObjectURL(X.url); X.url = null; }
  X.blob = null;
  const t0 = performance.now();
  let output = null;
  const done = (msg) => {
    X.job = null;
    expModal.querySelectorAll("#expForm select, #expForm input").forEach(el => el.disabled = false);
    $("#eStart").textContent = "Exportar"; if (msg) { $("#eProg").hidden = true; info.textContent = msg; }
  };
  const cancelled = async () => { try { if (output) await output.cancel(); } catch (_) {} done("Exportação cancelada."); };
  try {
    info.textContent = "Preparando os vídeos…";
    const srcs = [];
    for (const c of m.clips) srcs.push(await fxInput(c.file));
    const plan = fxPlan(p, o, fps); if (!plan.length) { done("Nada para exportar."); return; }
    const q = { media: Mediabunny.QUALITY_MEDIUM, high: Mediabunny.QUALITY_HIGH, very_high: Mediabunny.QUALITY_VERY_HIGH }[o.quality] || Mediabunny.QUALITY_HIGH;
    let vcodec = webm ? "vp9" : "avc";
    if (webm && !(await Mediabunny.canEncodeVideo("vp9", { width: W, height: H, bitrate: q }).catch(() => false))) vcodec = "vp8";
    let hw = "prefer-hardware";
    if (!(await Mediabunny.canEncodeVideo(vcodec, { width: W, height: H, bitrate: q, hardwareAcceleration: hw }).catch(() => false))) hw = "no-preference";
    if (!(await Mediabunny.canEncodeVideo(vcodec, { width: W, height: H, bitrate: q }).catch(() => false))) throw new Error("codificador de vídeo " + (webm ? "WebM" : "H.264") + " indisponível");
    const withAudio = srcs.some(s => s.at);
    const aRate = 48000, aCh = 2;
    const aCodec = !withAudio ? null : (!webm && await Mediabunny.canEncodeAudio("aac", { numberOfChannels: aCh, sampleRate: aRate }).catch(() => false)) ? "aac" : (await Mediabunny.canEncodeAudio("opus", { numberOfChannels: aCh, sampleRate: aRate }).catch(() => false)) ? "opus" : null;
    output = new Mediabunny.Output({ format: webm ? new Mediabunny.WebMOutputFormat() : new Mediabunny.Mp4OutputFormat({ fastStart: "in-memory" }), target: new Mediabunny.BufferTarget() });
    const rc = document.createElement("canvas"); rc.width = W; rc.height = H; job.rc = rc;
    const ctx = rc.getContext("2d", { alpha: false });
    const vsrc = new Mediabunny.CanvasSource(rc, { codec: vcodec, bitrate: q, keyFrameInterval: 2, latencyMode: "quality", hardwareAcceleration: hw });
    output.addVideoTrack(vsrc, { frameRate: fps });
    const asrc = aCodec ? new Mediabunny.AudioBufferSource({ codec: aCodec, bitrate: Mediabunny.QUALITY_HIGH }) : null;
    if (asrc) output.addAudioTrack(asrc);
    await output.start();
    const total = plan.length * (asrc ? 1.12 : 1);
    // 1) áudio (rápido: o navegador mistura fora de tempo real)
    if (asrc) {
      info.textContent = "Exportando o áudio…";
      const runs = fxAudioRuns(plan, o, fps);
      let cursor = 0;
      const silence = async n => { while (n > 0) { const len = Math.min(n, aRate * 10); await asrc.add(new AudioBuffer({ length: len, sampleRate: aRate, numberOfChannels: aCh })); n -= len; } };
      for (const r of runs) {
        if (job.cancel) return cancelled();
        const start = Math.round(r.i0 / fps * aRate); if (start > cursor) { await silence(start - cursor); cursor = start; }
        const s = srcs[r.k];
        if (s.asink) { const ab = await fxRenderRun(s, r, fps, aRate, aCh); await asrc.add(ab); cursor += ab.length; }
        else { const n = Math.round(r.n / fps * aRate); await silence(n); cursor += n; }
        $("#eProg i").style.width = clamp((r.i0 + r.n) * 0.12 / total * 100, 0, 100) + "%";
      }
      const end = Math.round(plan.length / fps * aRate); if (end > cursor) await silence(end - cursor);
      asrc.close();
    }
    // 2) vídeo: cada trecho contínuo de um clipe é decodificado em ordem, uma vez só
    info.textContent = "Exportando o vídeo…";
    let view = baseExportView(m, o), lastUi = 0, i = 0;
    const tv0 = performance.now();
    while (i < plan.length) {
      let j = i + 1; while (j < plan.length && plan[j].k === plan[i].k && plan[j].local >= plan[j - 1].local - 1e-6) j++;
      const sink = srcs[plan[i].k].vsink, times = plan.slice(i, j).map(fr => Math.max(0, fr.local));
      let idx = i, last = null;
      for await (const wc of sink.canvasesAtTimestamps(times)) {
        if (job.cancel) return cancelled();
        const fr = plan[idx];
        if (wc) last = wc.canvas;
        const zz = o.zoom ? zoomZoneAt(p, fr.T, true) : null, tvw = zz ? zoomViewAt(zz, fr.T) : baseExportView(m, o);
        if (stepView(view, tvw, 1 / fps)) view = { ...tvw };
        fxDraw(ctx, W, H, p, o, view, last, fr);
        await vsrc.add(idx / fps, 1 / fps);
        idx++;
        const now = performance.now();
        if (now - lastUi > 150) {
          lastUi = now; const el = (now - tv0) / 1000, outS = idx / fps;
          $("#eProg i").style.width = clamp((plan.length * (total - plan.length) / plan.length + idx) / total * 100, 0, 100) + "%";
          info.textContent = `Exportando o vídeo… ${fmtTime(outS).slice(0, 5)} de ${fmtTime(plan.length / fps).slice(0, 5)} · ${fmt(outS / Math.max(0.01, el), 1)}× o tempo real`;
        }
      }
      i = j;
    }
    vsrc.close();
    await output.finalize();
    let outBuf = output.target.buffer;
    // no app de Mac: se o navegador só codificou Opus, o ffmpeg converte o áudio para AAC (abre no QuickTime e no iPhone)
    if (!webm && aCodec === "opus" && window.hrNative && window.hrNative.toAac) {
      info.textContent = "Ajustando o áudio para AAC…";
      try { const r = await window.hrNative.toAac(new Uint8Array(outBuf)); if (r && r.byteLength) outBuf = r; } catch (_) {}
    }
    X.blob = new Blob([outBuf], { type: webm ? "video/webm" : "video/mp4" }); X.ext = webm ? "webm" : "mp4";
    X.url = URL.createObjectURL(X.blob);
    const secs = (performance.now() - t0) / 1000, outS = plan.length / fps;
    $("#eProg").hidden = true;
    done("");
    saveExportNow(`Pronto em ${fmt(secs, 0)} s (${fmt(outS / secs, 1)}× o tempo real): ${fmt(X.blob.size / 1048576, 1)} MB em ${webm ? "WebM" : "MP4"}, ${fps} qps${aCodec ? ", com áudio" : withAudio ? ", sem áudio (este navegador não codifica áudio)" : ""}.`);
  } catch (e) {
    console.error(e);
    try { if (output) await output.cancel(); } catch (_) {}
    done("");
    info.textContent = `A exportação rápida não funcionou com este vídeo (${e && e.message ? e.message : e}). Usando a exportação em tempo real…`;
    setTimeout(() => startExportRealtime(), 50);
  }
}
