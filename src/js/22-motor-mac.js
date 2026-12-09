/* ===== motor no app de Mac: tocar para trás, miniaturas na linha do tempo e vídeos em qualquer formato ===== */

/* ---------- tocar para trás, quadro a quadro exato (⇧ Espaço ou o botão ◀) ---------- */
const REV = { on: false, t: null };
function revStop() { REV.on = false; clearTimeout(REV.t); const b = $("#bRev"); if (b) b.classList.remove("on"); }
function revTick() {
  if (!REV.on) return;
  const p = act(); if (!p || !p.media || p.playing || p.T <= 1e-4) return revStop();
  stepAll(-1);
  const fps = p.fps || 30, rate = Math.max(0.1, S.rate || 1);
  REV.t = setTimeout(revTick, Math.max(1000 / (fps * rate), 33));
}
function revToggle() {
  const p = act(); if (!p || !p.media) return;
  if (REV.on) return revStop();
  if (p.playing) togglePlay();
  REV.on = true; const b = $("#bRev"); if (b) b.classList.add("on"); revTick();
}
{
  const _tp = togglePlay;
  togglePlay = function () { if (REV.on) { revStop(); return; } return _tp.apply(this, arguments); };
  const play = $("#bPlay");
  if (play) {
    const b = mk("button", "btn ibtn"); b.id = "bRev"; b.type = "button"; b.title = "Tocar para trás, quadro a quadro (⇧ Espaço)"; b.setAttribute("aria-label", "Tocar para trás");
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 5v14L6 12z"/></svg>';
    b.addEventListener("click", revToggle); play.before(b);
  }
  window.addEventListener("keydown", e => {
    if (e.key !== " " || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || !$("#liveModal").hidden || $("#app").dataset.ws !== "edit") return;
    const a = document.activeElement; if (a && (a.tagName === "INPUT" && a.type !== "range" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return;
    e.preventDefault(); e.stopImmediatePropagation(); revToggle();
  }, true);
}

/* ---------- miniaturas: prévia ao passar o mouse na barra e tira de quadros na faixa Vídeo ---------- */
const TH = { tip: null };
async function paneThumbs(p) {
  if (!MACD || !window.hrNative.thumbs || !p.media || p.sample) return;
  const fp = paneVideoPath(p); if (!fp || (p._thFor === fp)) return;
  p._thFor = fp; p.thumbs = null;
  const dur = p.media.clips ? p.media.clips[0].duration : p.dur;
  const n = Math.round(clamp(dur / 3, 24, 200));
  try {
    const r = await window.hrNative.thumbs(fp, n); if (!r || p._thFor !== fp) return;
    const img = new Image(); img.src = r.url; await img.decode().catch(() => {});
    p.thumbs = { ...r, img }; LY.key = ""; if (LY.open) renderVTrack();
  } catch (_) {}
}
function thumbAt(p, srcT, ctx, x, y, w, h) {
  const th = p.thumbs; if (!th || !th.img.complete) return false;
  const i = clamp(Math.floor(srcT / th.dur * th.n), 0, th.n - 1);
  ctx.drawImage(th.img, i * th.w, 0, th.w, th.h, x, y, w, h); return true;
}
{
  const _rv = renderVTrack;
  renderVTrack = function () {
    _rv();
    const p = act(), vt = LY.vt; if (!vt || !p || !p.media) return;
    paneThumbs(p);
    if (!p.thumbs) return;
    const P = p.seq().pieces, c0 = p.media.clips ? p.media.clips[0] : null, lim = c0 ? c0.duration : p.dur;
    vt.querySelectorAll(".ly-vb").forEach((b, i) => {
      const pc = P[i]; if (!pc) return;
      const cv = mk("canvas", "ly-film"); b.prepend(cv); b.classList.add("film");
      const draw = () => {
        const W = b.clientWidth, H = b.clientHeight; if (!W || !H) return;
        const dpr = devicePixelRatio || 1; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
        const tw = H * 16 / 9, span = pc.type === "hold" ? 0 : (pc.s1 - pc.s0);
        for (let x = 0; x < W; x += tw) {
          const s = pc.type === "hold" ? pc.s : pc.s0 + span * Math.min(1, (x + tw / 2) / W);
          if (s < lim) thumbAt(p, s, ctx, x, 0, tw, H);
        }
      };
      draw(); new ResizeObserver(draw).observe(b);
    });
  };
  // prévia sobre a barra de posição
  const seek = $("#seek");
  if (seek) {
    const tip = TH.tip = mk("div", "th-tip"); tip.hidden = true; tip.innerHTML = "<canvas width=\"192\" height=\"108\"></canvas><span></span>"; document.body.appendChild(tip);
    seek.addEventListener("pointermove", e => {
      const p = act(); if (!p || !p.media || !p.thumbs) { tip.hidden = true; return; }
      const r = seek.getBoundingClientRect(), f = clamp((e.clientX - r.left) / r.width, 0, 1), T = f * p.dur;
      const src = typeof srcAtSeq === "function" ? srcAtSeq(p.seq(), T) : T;
      const ctx = tip.firstChild.getContext("2d"); ctx.clearRect(0, 0, 192, 108);
      if (!thumbAt(p, src, ctx, 0, 0, 192, 108)) { tip.hidden = true; return; }
      tip.lastChild.textContent = fmtTime(T);
      tip.style.left = clamp(e.clientX - 98, 6, innerWidth - 202) + "px"; tip.style.top = (r.top - 136) + "px"; tip.hidden = false;
    });
    seek.addEventListener("pointerleave", () => { tip.hidden = true; });
  }
}

/* ---------- vídeos que o app não abre: o ffmpeg converte para MP4 e o vídeo abre sozinho ---------- */
if (MACD && window.hrNative.convert) {
  const _lf = Pane.prototype.loadFile;
  Pane.prototype.loadFile = async function (file) {
    const fp = (window.hrNative.pathOf && window.hrNative.pathOf(file)) || this._nextPath || "";
    const po = S.pendingOpen;
    await _lf.call(this, file);
    if (this.media || !fp || this._converting) { if (this.media) paneThumbs(this); return; }
    this._converting = true; this.emptyEl.hidden = true;
    const off = window.hrNative.onConvert(d => { if (d.path === fp) this.showMsg(`Preparando o vídeo para o app… ${d.pct}%`); });
    try {
      this.showMsg("Preparando o vídeo para o app…");
      const r = await window.hrNative.convert(fp);
      if (!r || !r.path) { this.showMsg("Não foi possível abrir nem converter este vídeo" + (r && r.error ? `: ${esc(r.error)}` : "."), true); this.emptyEl.hidden = false; return; }
      if (po && po.pane === this) S.pendingOpen = po;
      const f = await fileFromPath(r.path);
      this._nextPath = fp;   // a análise guarda o caminho do vídeo original
      await this.loadFile(f);
      if (this.media) setStatus(`Vídeo convertido para abrir no app (${anaBase(fp)}). O original não foi alterado.`);
    } catch (e) { this.showMsg("Não foi possível converter este vídeo.", true); }
    finally { try { off(); } catch (_) {} this._converting = false; }
  };
  if (typeof anaLoadVideo === "function") {
    const _al = anaLoadVideo;
    anaLoadVideo = async function (o) {
      const ok = await _al(o); if (ok || !o || !o.path) return ok;
      liveMsg("<b>Preparando o vídeo para o app…</b> isso acontece uma vez por vídeo.");
      const off = window.hrNative.onConvert(d => { if (d.path === o.path) liveMsg(`<b>Preparando o vídeo para o app…</b> ${d.pct}%`); });
      try {
        const r = await window.hrNative.convert(o.path); if (!r || !r.path) { liveMsg(`<b>Não foi possível converter este vídeo.</b> ${esc((r && r.error) || "")}`); return false; }
        const ok2 = await _al({ ...o, path: r.path });
        if (ok2) LV.path = o.path;   // cortes e análise usam o arquivo original
        return ok2;
      } finally { try { off(); } catch (_) {} }
    };
  }
}
