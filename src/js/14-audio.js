/* ---------- áudio: forma de onda e apitos (a ideia veio do OpenCut, que desenha o volume na linha do tempo) ---------- */
function auEnsure(p) {
  const st = p.media; if (!st || !st.clips || typeof Mediabunny === "undefined" || SAFE) return;
  if (!p.fpsDone) return;   // espera a detecção de quadros terminar
  for (const c of st.clips) if (c.file && !AU.files.has(c.file)) auAnalyze(c.file);
}
// percorre o áudio do arquivo uma vez: volume por bloco de 20 ms e energia na faixa do apito (cerca de 2 a 4,5 kHz)
async function auAnalyze(file) {
  const A = { status: "run", prog: 0, rms: null, band: null, whistles: [] }; const t0 = performance.now(); dlog("áudio: analisando " + file.name);
  AU.files.set(file, A); AU.ver++;
  try {
    const input = new Mediabunny.Input({ source: new Mediabunny.BlobSource(file), formats: Mediabunny.ALL_FORMATS });
    const at = await input.getPrimaryAudioTrack();
    if (!at || !(await at.canDecode())) { A.status = "none"; AU.ver++; return; }
    const dur = await at.computeDuration(), n = Math.ceil(dur * AU.BPS) + 2;
    const rms = new Float32Array(n), band = new Float32Array(n);
    let sr = 0, b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0, lastUi = 0;
    const sink = new Mediabunny.AudioBufferSink(at);
    for await (const wb of sink.buffers()) {
      const buf = wb.buffer;
      if (buf.sampleRate !== sr) {                       // filtro passa-faixa (biquad) centrado em 3,2 kHz
        sr = buf.sampleRate; const f0 = 3200, Q = 1.1, w = 2 * Math.PI * f0 / sr, al = Math.sin(w) / (2 * Q), a0 = 1 + al;
        b0 = al / a0; b1 = 0; b2 = -al / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - al) / a0;
      }
      const nc = buf.numberOfChannels, len = buf.length, ch0 = buf.getChannelData(0), ch1 = nc > 1 ? buf.getChannelData(1) : null;
      const per = sr / AU.BPS; let idx = wb.timestamp * AU.BPS, step = 1 / per;
      for (let i = 0; i < len; i++) {
        const x = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
        const k = idx | 0; if (k >= 0 && k < n) { rms[k] += x * x; band[k] += y * y; }
        idx += step;
      }
      const now = performance.now();
      if (now - lastUi > 400) { lastUi = now; A.prog = clamp(wb.timestamp / dur, 0, 1); AU.ver++; await new Promise(r => setTimeout(r, 0)); }
    }
    const per = sr / AU.BPS;
    for (let k = 0; k < n; k++) { rms[k] = Math.sqrt(rms[k] / per); band[k] = Math.sqrt(band[k] / per); }
    A.rms = rms; A.band = band; A.whistles = auFindWhistles(rms, band); A.status = "ok"; A.prog = 1;
    dlog(`áudio: pronto em ${((performance.now() - t0) / 1000).toFixed(1)} s, ${A.whistles.length} apitos`);
  } catch (e) { console.warn("áudio", e); A.status = "none"; }
  AU.ver++;
  const p = act(); if (p.media) $("#auN") && auCount(p);
}
// apito: som agudo e forte, com quase toda a energia na faixa do apito, durando de 0,12 a 4 s
function auFindWhistles(rms, band) {
  const n = rms.length, vals = [];
  for (let k = 0; k < n; k += 5) if (band[k] > 0) vals.push(band[k]);
  vals.sort((a, b) => a - b);
  const med = vals.length ? vals[Math.floor(vals.length * 0.5)] : 0, thr = Math.max(med * 6, 0.004);
  const hit = new Uint8Array(n);
  for (let k = 0; k < n; k++) hit[k] = band[k] > thr && band[k] > rms[k] * 0.62 ? 1 : 0;
  const out = []; let k = 0;
  while (k < n) {
    if (!hit[k]) { k++; continue; }
    let e = k, gap = 0, pk = 0;
    for (let j = k; j < n; j++) { if (hit[j]) { e = j; gap = 0; pk = Math.max(pk, band[j]); } else if (++gap > 3) break; }
    const d = (e - k + 1) / AU.BPS;
    if (d >= 0.12 && d <= 4) out.push({ t0: k / AU.BPS, t1: (e + 1) / AU.BPS, pk });
    k = e + 1;
  }
  return out;
}
// apitos no tempo da sequência (cada vídeo com o seu)
function auWhistlesProg(p) {
  const st = p.media; if (!st || !st.clips) return [];
  const out = [];
  st.clips.forEach(c => {
    const A = c.file && AU.files.get(c.file); if (!A || A.status !== "ok") return;
    for (const w of A.whistles) { const s0 = c.off + w.t0; if (s0 > c.off + c.duration) continue; const T = p.progAt(s0); if (T != null && isFinite(T) && Math.abs(p.srcAt(T) - s0) < 0.25) out.push({ T, d: (w.t1 - w.t0) }); }
  });
  return out.sort((a, b) => a.T - b.T);
}
function auCount(p) {
  const el = $("#auN"); if (!el) return;
  const st = p.media, As = st && st.clips ? st.clips.map(c => c.file && AU.files.get(c.file)).filter(Boolean) : [];
  if (As.some(a => a.status === "run")) { el.textContent = Math.round(100 * As.reduce((s2, a) => s2 + a.prog, 0) / As.length) + "%"; el.title = "Analisando o áudio"; return; }
  if (!As.length || As.every(a => a.status === "none")) { el.textContent = "sem som"; el.title = ""; return; }
  const n = auWhistlesProg(p).length; el.textContent = n + " apito" + (n === 1 ? "" : "s"); el.title = "Prováveis apitos encontrados";
}
function drawWave(p) {
  const at = LY.at; if (!at) return;
  const cv = $("canvas", at), W = at.clientWidth, H = at.clientHeight, dpr = window.devicePixelRatio || 1;
  if (!W) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  auCount(p);
  const st = p.media; if (!st || !st.clips) return;
  const sq = p.seq(), w0 = LY.w0, w1 = LY.w1, mid = H / 2;
  const css = getComputedStyle(document.documentElement), base = css.getPropertyValue("--muted").trim() || "#8f9ba7";
  ctx.fillStyle = base; ctx.globalAlpha = 0.55;
  const wcol = [];
  let prevSrc = null;
  for (let x = 0; x < W; x++) {
    const T = w0 + (x + 0.5) / W * (w1 - w0);
    if (T < 0 || T > sq.dur) { prevSrc = null; continue; }
    const pc = sq.pieces[pieceIdx(sq, T)]; if (!pc || pc.type === "hold") { prevSrc = null; continue; }
    const src = pc.s0 + (T - pc.T0) * pc.rate, k = st.clipAt(src), c = st.clips[k], A = c.file && AU.files.get(c.file);
    if (!A || !A.rms) { prevSrc = null; continue; }
    const loc = src - c.off, b = Math.floor(loc * AU.BPS);
    let a0 = b, a1 = b;
    if (prevSrc != null && prevSrc.k === k && b > prevSrc.b && b - prevSrc.b < 2000) a0 = prevSrc.b + 1;
    prevSrc = { k, b };
    let v = 0, wv = 0;
    for (let i = Math.max(0, a0); i <= Math.min(A.rms.length - 1, a1); i++) { v = Math.max(v, A.rms[i]); if (A.band[i] > A.rms[i] * 0.62 && A.band[i] > 0.004) wv = Math.max(wv, A.band[i]); }
    const h = Math.min(mid - 1, Math.sqrt(v) * mid * 1.6);
    ctx.fillRect(x, mid - h, 1, h * 2);
    if (wv) wcol.push(x);
  }
  ctx.globalAlpha = 1;
  // apitos: faixa laranja e marcador
  const ws = auWhistlesProg(p); LY.auMarks = [];
  ctx.fillStyle = "rgba(255,159,67,.85)";
  for (const w of ws) {
    if (w.T + w.d < w0 || w.T > w1) continue;
    const x0 = (w.T - w0) / (w1 - w0) * W, x1 = Math.max(x0 + 3, (w.T + w.d - w0) / (w1 - w0) * W);
    ctx.globalAlpha = 0.28; ctx.fillRect(x0, 0, x1 - x0, H); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(x0 - 5, 0); ctx.lineTo(x0 + 5, 0); ctx.lineTo(x0, 7); ctx.closePath(); ctx.fill();
    LY.auMarks.push({ x0: x0 - 6, x1: x1 + 2, T: w.T });
  }
  const As = st.clips.map(c => c.file && AU.files.get(c.file)).filter(Boolean);
  if (As.some(a => a.status === "run")) { ctx.fillStyle = base; ctx.font = "11px system-ui"; ctx.fillText("Analisando o áudio…", 8, H - 6); }
}
function auHit(e) {
  const at = LY.at; if (!at || !LY.auMarks) return null;
  const r = at.getBoundingClientRect(), x = e.clientX - r.left;
  const m = LY.auMarks.find(q => x >= q.x0 && x <= q.x1);
  return m ? m.T : null;
}
function auJump(dir) {
  const p = act(), ws = auWhistlesProg(p); if (!ws.length) { $("#hint").innerHTML = "Nenhum apito encontrado ainda."; return; }
  const T = p.T, w = dir > 0 ? ws.find(x => x.T - 0.3 > T + 0.05) : [...ws].reverse().find(x => x.T - 0.3 < T - 0.35);
  if (!w) { $("#hint").innerHTML = dir > 0 ? "Este é o último apito." : "Este é o primeiro apito."; return; }
  p.pause(); seekAll(Math.max(0, w.T - 0.3));
  $("#hint").innerHTML = `<b>Apito ${ws.indexOf(w) + 1} de ${ws.length}</b> em ${fmtTime(w.T)}. Use ◀ ▶ na faixa Áudio, ou as teclas [ e ].`;
}

$("#bZoomKey").addEventListener("click", () => {
  const p = act(), hint = $("#hint"); if (!p.media) return;
  const z = zoomZoneAt(p, p.T, true);
  if (!z) { hint.innerHTML = "<b>Ponto-chave:</b> pare a agulha dentro de uma camada de zoom (crie uma com ✓ em Zoom). Depois ajuste o enquadramento e toque em ◆ em cada momento em que ele deve mudar."; return; }
  p.pause();
  const ex = zoomKeyAt(z, p.T, p.fps);
  if (ex) { z.keys = z.keys.filter(k => k !== ex); hint.innerHTML = `<b>Ponto-chave apagado</b> em ${fmtTime(ex.t)}.`; }
  else if (Math.abs(p.T - z.from) < 0.6 / p.fps) { z.view = { ...p.view }; hint.innerHTML = "<b>Ponto inicial do zoom atualizado.</b> Ande no vídeo, ajuste o enquadramento e toque em ◆ de novo para criar o próximo ponto."; }
  else {
    (z.keys = z.keys || []).push({ t: p.T, view: { ...p.view } }); z.keys.sort((a, b) => a.t - b.t);
    hint.innerHTML = `<b>Ponto-chave criado</b> em ${fmtTime(p.T)} (${Math.round(p.view.zoom * 100)}%). O zoom vai do ponto anterior até este com transição suave. Com a agulha num ponto, mexer no zoom ou arrastar o vídeo ajusta aquele ponto; ◆ de novo apaga.`;
  }
  p.zz = null; markDirty(p); renderZooms(); renderMarks();
});
setInterval(() => { const p = act(), b = $("#bZoomKey"); if (!b || !p || !p.media) return; const z = zoomZoneAt(p, p.T, true), on = !!zoomKeyAt(z, p.T, p.fps); if (b.classList.contains("on") !== on) b.classList.toggle("on", on); b.disabled = !z; }, 250);
