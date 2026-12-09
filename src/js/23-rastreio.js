/* ===== desenho que segue o jogador: rastreamento por correlação nos quadros exatos do vídeo ===== */
// Cada desenho rastreado guarda "base" (os pontos como foram desenhados) e "trk" (deslocamento a cada quadro, em
// pixels do vídeo, no tempo da fonte). A cada quadro os pontos viram base + deslocamento; arrastar o desenho num
// quadro corrige a trilha dali em diante.
const TRK = { busy: false, W: 480 };
function trkOffset(a, t) {
  const k = a.trk; if (!k || !k.length) return { x: 0, y: 0 };
  if (t <= k[0].t) return { x: k[0].x, y: k[0].y };
  if (t >= k[k.length - 1].t) { const z = k[k.length - 1]; return { x: z.x, y: z.y }; }
  let lo = 0, hi = k.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m].t <= t) lo = m; else hi = m; }
  const A = k[lo], B = k[hi], u = (t - A.t) / ((B.t - A.t) || 1);
  return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u };
}
// aplica a trilha antes de desenhar; se o usuário arrastou o desenho, vira correção
function trkApply(p, t) {
  for (const a of p.ann) {
    if (!a.trk || !a.base) continue;
    if (a._last && a.pts.length === a._last.length && a.pts.some((q, i) => Math.abs(q.x - a._last[i].x) > 0.01 || Math.abs(q.y - a._last[i].y) > 0.01)) {
      const dx = a.pts[0].x - a._last[0].x, dy = a.pts[0].y - a._last[0].y, t0 = a._lastT ?? t;
      const moved = a.pts.every((q, i) => Math.abs(q.x - a._last[i].x - dx) < 0.01 && Math.abs(q.y - a._last[i].y - dy) < 0.01);
      if (moved) { for (const k of a.trk) if (k.t >= t0 - 1e-3) { k.x += dx; k.y += dy; } }
      else { const o = trkOffset(a, t0); a.base = a.pts.map(q => ({ ...q, x: q.x - o.x, y: q.y - o.y })); }   // mudou a forma: a nova forma vale para toda a trilha
    }
    const o = trkOffset(a, t);
    a.pts = a.base.map(q => ({ ...q, x: q.x + o.x, y: q.y + o.y }));
    a._last = a.pts.map(q => ({ x: q.x, y: q.y })); a._lastT = t;
  }
}
{
  const _da = Pane.prototype.drawAnnotations;
  Pane.prototype.drawAnnotations = function (ctx, f, src) { trkApply(this, src); return _da.apply(this, arguments); };
}
// ponto que o rastreio segue: o centro do desenho (círculo, destaque e lupa: o centro; seta: a ponta)
function trkAnchor(a) {
  if (["circle", "area", "spot", "lupa"].includes(a.type)) return { ...a.pts[0] };
  if (a.type === "arrow") return { ...a.pts[1] };
  const xs = a.pts.map(q => q.x), ys = a.pts.map(q => q.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}
function trkGray(cv) {
  const ctx = cv.getContext("2d", { willReadFrequently: true }), { width: w, height: h } = cv, d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  return { g, w, h };
}
function trkPatch(F, cx, cy, r) {
  const n = 2 * r + 1, out = new Float32Array(n * n); let s = 0;
  for (let y = -r, k = 0; y <= r; y++) for (let x = -r; x <= r; x++, k++) {
    const X = clamp(Math.round(cx + x), 0, F.w - 1), Y = clamp(Math.round(cy + y), 0, F.h - 1); out[k] = F.g[Y * F.w + X]; s += out[k];
  }
  const m = s / out.length; let v = 0; for (let k = 0; k < out.length; k++) { out[k] -= m; v += out[k] * out[k]; }
  return { d: out, n, norm: Math.sqrt(v) || 1 };
}
// correlação normalizada: procura o molde numa janela em volta do ponto previsto
function trkMatch(F, T, px, py, R, r) {
  let best = -2, bx = px, by = py;
  const n = 2 * r + 1, W = F.w, H = F.h, g = F.g, td = T.d;
  for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) {
    const cx = Math.round(px + dx), cy = Math.round(py + dy);
    if (cx - r < 0 || cy - r < 0 || cx + r >= W || cy + r >= H) continue;
    let s = 0, s2 = 0, sp = 0;
    for (let y = 0, k = 0; y < n; y++) { const row = (cy - r + y) * W + cx - r; for (let x = 0; x < n; x++, k++) { const v = g[row + x]; s += v; s2 += v * v; sp += v * td[k]; } }
    const N = n * n, varr = s2 - s * s / N; if (varr <= 1e-6) continue;
    const c = sp / (Math.sqrt(varr) * T.norm);
    if (c > best) { best = c; bx = cx; by = cy; }
  }
  // refinamento subpixel (parábola) não é necessário nesta escala; a média com o previsto suaviza
  return { x: bx, y: by, c: best };
}
async function trackAnn(p, a, secs = 6) {
  if (TRK.busy) return;
  const st = p.media; if (!st || !st.clips) return;
  const t0 = p.t, k = st.clipAt(t0), clip = st.clips[k];
  if (!clip || !clip.file) { nvToast("Este vídeo não pode ser rastreado (vídeo de exemplo)."); return; }
  TRK.busy = true; p.pause();
  const W = TRK.W, sc = W / st.width, H = Math.round(st.height * sc);
  const tEnd = Math.min(clip.off + clip.duration, t0 + secs);
  const base = a.base || a.pts.map(q => ({ ...q })), o0 = a.trk ? trkOffset(a, t0) : { x: 0, y: 0 };
  const anc = trkAnchor(a);
  // tamanho do molde: pelo tamanho do desenho (raio do círculo), entre 10 e 26 px na escala de análise
  const rad = ["circle", "area", "spot", "lupa"].includes(a.type) ? dist(a.pts[0], a.pts[1]) : 40;
  const r = Math.round(clamp(rad * sc * 0.8, 10, 26));
  const keep = (a.trk || []).filter(q => q.t < t0 - 1e-3);
  const out = [...keep, { t: t0, x: o0.x, y: o0.y }];
  let msgT = 0;
  try {
    const inp = await fxInput(clip.file);
    const sink = new Mediabunny.CanvasSink(inp.vt, { width: W, height: H, fit: "fill", poolSize: 2 });
    let T = null, pos = { x: anc.x * sc, y: anc.y * sc }, vel = { x: 0, y: 0 }, lost = 0, n = 0;
    for await (const fr of sink.canvases(t0 - clip.off, tEnd - clip.off + 1e-3)) {
      const F = trkGray(fr.canvas), ts = fr.timestamp + clip.off;
      if (!T) { T = trkPatch(F, pos.x, pos.y, r); continue; }
      const pred = { x: pos.x + vel.x, y: pos.y + vel.y }, R = Math.round(clamp(Math.hypot(vel.x, vel.y) * 1.5 + 8, 8, 28));
      const m = trkMatch(F, T, pred.x, pred.y, R, r);
      if (m.c < 0.35) { lost++; if (lost > 6) break; pos = pred; }
      else {
        lost = 0; vel = { x: (m.x - pos.x) * 0.7 + vel.x * 0.3, y: (m.y - pos.y) * 0.7 + vel.y * 0.3 }; pos = { x: m.x, y: m.y };
        // o molde se atualiza devagar, para acompanhar a mudança de aparência sem escorregar
        const nT = trkPatch(F, pos.x, pos.y, r); if (m.c > 0.6) { for (let i = 0; i < T.d.length; i++) T.d[i] = T.d[i] * 0.85 + nT.d[i] * 0.15; let v = 0; for (const x of T.d) v += x * x; T.norm = Math.sqrt(v) || 1; }
      }
      out.push({ t: ts, x: o0.x + (pos.x / sc - anc.x), y: o0.y + (pos.y / sc - anc.y) });
      if (++n % 8 === 0) {
        const now = performance.now(); if (now - msgT > 300) { msgT = now; nvToast(`Seguindo… ${fmt(ts - t0, 1)} s de ${fmt(tEnd - t0, 1)} s`); }
        await new Promise(res => setTimeout(res, 0));
      }
    }
  } catch (e) { console.warn("rastreio", e); nvToast("Não foi possível seguir neste vídeo: " + esc(e.message || e)); TRK.busy = false; return; }
  TRK.busy = false;
  if (out.length < 3) { nvToast("O desenho não encontrou o que seguir. Ponha o centro dele sobre o jogador e tente de novo."); return; }
  a.base = base; a.trk = out; ensureRange(p, a);
  const last = out[out.length - 1].t; a.t1 = Math.max(a.t1 ?? 0, p.progAt ? p.progAt(last) : last);
  markDirty(p); refreshAll();
  const got = out[out.length - 1].t - t0;
  nvToast(got < secs - 0.3 && last < tEnd - 0.1 ? `Seguiu por ${fmt(got, 1)} s e perdeu o jogador. Arraste o desenho onde ele está e toque em Seguir de novo.` : `O desenho segue o jogador por ${fmt(got, 1)} s. Se escapar, arraste-o no quadro certo: o resto da trilha acompanha.`);
}
function trkClear(p, a) { if (!a.trk) return; const o = trkOffset(a, p.t); a.pts = a.base.map(q => ({ ...q, x: q.x + o.x, y: q.y + o.y })); delete a.trk; delete a.base; delete a._last; markDirty(p); refreshAll(); nvToast("O desenho parou de seguir."); }

// botões no menu do desenho selecionado
{
  const seg = mk("span", "sep"), b = mk("button", "b trk"); b.type = "button"; b.dataset.a = "trk"; b.title = "Seguir o jogador: o desenho acompanha o movimento pelos próximos segundos (T)";
  b.innerHTML = sv('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>');
  const bx = mk("button", "b trkx"); bx.type = "button"; bx.dataset.a = "trkx"; bx.title = "Parar de seguir"; bx.innerHTML = sv('<path d="M6 6l12 12M18 6L6 18"/>');
  nvObj.insertBefore(seg, nvObj.querySelector('[data-a="del"]')); nvObj.insertBefore(b, seg); nvObj.insertBefore(bx, seg);
  nvObj.addEventListener("click", e => {
    const t = e.target.closest("[data-a]"); if (!t) return; const p = act(), a = p.sel; if (!a) return;
    if (t.dataset.a === "trk") { e.stopImmediatePropagation(); trackAnn(p, a); }
    else if (t.dataset.a === "trkx") { e.stopImmediatePropagation(); trkClear(p, a); }
  }, true);
  setInterval(() => { const p = act(), a = p && p.sel; bx.hidden = !(a && a.trk); b.classList.toggle("on", !!(a && a.trk)); b.disabled = TRK.busy; }, 300);
  document.addEventListener("keydown", e => {
    if ((e.key !== "t" && e.key !== "T") || e.metaKey || e.ctrlKey || e.altKey || !$("#liveModal").hidden) return;
    const tg = e.target; if (tg && (tg.tagName === "INPUT" && tg.type !== "range" || tg.tagName === "SELECT" || tg.tagName === "TEXTAREA")) return;
    const p = act(); if (p && p.sel && p.sel.type !== "calib") { e.preventDefault(); trackAnn(p, p.sel); }
  });
}
window.__hrTrack = (sec) => { const p = act(); if (p && p.sel) return trackAnn(p, p.sel, sec); };
window.__hrDbg = { act: () => act(), seek: T => seekAll(T), trkOffset: (a, t) => trkOffset(a, t), uid: () => uid++ };
