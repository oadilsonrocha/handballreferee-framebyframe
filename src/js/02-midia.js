/* ---------- sequência: o vídeo montado ---------- */
function keptRanges(p) {
  const D = p.media.duration;
  const cuts = (p.cuts || []).map(c => [clamp(c.from, 0, D), clamp(c.to, 0, D)]).filter(c => c[1] - c[0] > 1e-4).sort((a, b) => a[0] - b[0]);
  const out = []; let x = 0;
  for (const [a, b] of cuts) { if (a > x + 1e-4) out.push([x, a]); x = Math.max(x, b); }
  if (D > x + 1e-4) out.push([x, D]);
  return out;
}
function buildSeq(p) {
  const m = p.media; if (!m || !m.duration) return { pieces: [], dur: 0 };
  const minL = 0.5 / p.fps, eps = 1e-6;
  const reps = (p.reps || []).slice().sort((a, b) => a.from - b.from);
  const expanded = [];
  for (const [k0, k1] of keptRanges(p)) {
    let cur = k0;
    for (const r of reps) {
      if (r.from < cur - eps || r.to > k1 + eps || r.to - r.from < minL) continue;
      if (r.from > cur + eps) expanded.push({ s0: cur, s1: r.from });
      for (let k = 0; k < r.times; k++) expanded.push({ s0: r.from, s1: r.to, rep: r, pass: k });
      cur = r.to;
    }
    if (k1 > cur + eps) expanded.push({ s0: cur, s1: k1 });
  }
  const fr = (p.freezes || []).slice().sort((a, b) => a.from - b.from);
  const marks = new Set();
  (p.splits || []).forEach(x => marks.add(x));
  (p.slow || []).forEach(z => { marks.add(z.from); marks.add(z.to); });
  fr.forEach(f => marks.add(f.from));
  if (m.clips) m.clips.forEach((c, k) => { if (k) marks.add(c.off); });
  const pts = [...marks].sort((a, b) => a - b);
  const pieces = []; let T = 0;
  const pushPlay = (s0, s1, e) => {
    if (s1 - s0 < 1e-4) return;
    const mid = (s0 + s1) / 2, z = (p.slow || []).find(z => mid >= z.from && mid < z.to), rate = z ? z.rate : 1, d = (s1 - s0) / rate;
    pieces.push({ type: "play", s0, s1, rate, clip: m.clips ? m.clipAt(mid) : 0, slow: z || null, rep: e.rep || null, pass: e.pass || 0, T0: T, T1: T + d }); T += d;
  };
  for (const e of expanded) {
    let a = e.s0;
    for (const x of pts) {
      if (x <= a + eps || x >= e.s1 - eps) continue;
      pushPlay(a, x, e); a = x;
      for (const f of fr) if (Math.abs(f.from - x) < eps) { const d = Math.max(0.1, f.to - f.from); pieces.push({ type: "hold", s: x, dur: d, freeze: f, rep: e.rep || null, pass: e.pass || 0, T0: T, T1: T + d }); T += d; }
    }
    pushPlay(a, e.s1, e);
  }
  return { pieces, dur: T };
}
function pieceIdx(sq, T) {
  const P = sq.pieces; if (!P.length) return -1;
  for (let i = 0; i < P.length; i++) if (T < P[i].T1 - 1e-9) return i;
  return P.length - 1;
}
function srcAtSeq(sq, T) {
  const P = sq.pieces; if (!P.length) return 0;
  const pc = P[pieceIdx(sq, T)];
  return pc.type === "hold" ? pc.s : clamp(pc.s0 + (T - pc.T0) * pc.rate, pc.s0, pc.s1);
}
function mapT(v, osq, nsq, xf) {
  const P = osq.pieces, N = nsq.pieces; if (!P.length || !N.length) return v;
  if (v >= osq.dur - 1e-6) return nsq.dur;
  if (v <= 0) return 0;
  const pc = P[pieceIdx(osq, v)];
  if (pc.type === "hold") {
    const nh = N.find(q => q.type === "hold" && q.freeze === pc.freeze && q.rep === pc.rep && q.pass === pc.pass);
    if (nh) return nh.T0 + Math.min(v - pc.T0, nh.T1 - nh.T0);
  }
  const src0 = pc.type === "hold" ? pc.s : pc.s0 + (v - pc.T0) * pc.rate, src = xf ? xf(src0) : src0;
  const cands = N.filter(q => q.type === "play" && src >= q.s0 - 1e-6 && src <= q.s1 + 1e-6);
  const q = cands.find(q => q.rep === pc.rep && q.pass === pc.pass) || cands.find(q => q.pass === pc.pass && !q.rep) || cands[0];
  if (q) return q.T0 + clamp(src - q.s0, 0, q.s1 - q.s0) / q.rate;
  const nx = N.filter(q => q.type === "play" && q.s0 > src).sort((a, b) => a.T0 - b.T0)[0];
  return nx ? nx.T0 : nsq.dur;
}
function timeRefs(p) {
  const R = [];
  for (const a of p.ann) { if (a.type === "calib") continue; ensureRange(p, a); R.push([a, "t0"], [a, "t1"]); }
  for (const l of p.lances) { lanceRange(l); R.push([l, "b0"], [l, "b1"]); for (const c of l.copies || []) R.push([c, "from"], [c, "to"]); }
  for (const z of p.zooms) { R.push([z, "from"], [z, "to"]); for (const k of z.keys || []) R.push([k, "t"]); }
  if (p.inPt != null) R.push([p, "inPt"]);
  if (p.outPt != null) R.push([p, "outPt"]);
  if (p.lastZone) R.push([p.lastZone, "from"], [p.lastZone, "to"]);
  R.push([p, "T"]);
  return R;
}
function snapTimes(p) { const sq = p.seq(); return { sq: { pieces: sq.pieces.slice(), dur: sq.dur }, refs: timeRefs(p).map(([o, k]) => [o, k, o[k]]) }; }
function remapFrom(p, snap, xf) {
  const nsq = p.seq(), mn = 1 / p.fps;
  for (const [o, k, v] of snap.refs) o[k] = mapT(v, snap.sq, nsq, xf);
  for (const a of p.ann) if (a.t0 != null && a.t1 != null && a.t1 < a.t0 + mn) a.t1 = Math.min(nsq.dur, a.t0 + mn);
  for (const l of p.lances) { if (l.b1 < l.b0 + mn) l.b1 = Math.min(nsq.dur, l.b0 + mn); for (const c of l.copies || []) if (c.to < c.from + mn) c.to = Math.min(nsq.dur, c.from + mn); }
  const pl = p.playing; p.playing = false; p.seekProg(p.T); p.playing = pl;
}
function editSeq(p, fn) {
  if (!p.media) return false;
  const snap = snapTimes(p);
  if (fn() === false) return false;
  if (!p.seq().pieces.length) { $("#hint").innerHTML = "<b>Não dá:</b> o vídeo ficaria sem nenhum trecho."; return false; }
  remapFrom(p, snap); markDirty(p); refreshAll();
  return true;
}
function inPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function polyArea(pts) { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j].x + pts[i].x) * (pts[j].y - pts[i].y); return Math.abs(s / 2); }
function distSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const u = L ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + u * dx), p.y - (a.y + u * dy));
}

/* ---------- clipe de exemplo (sintético) ---------- */
const PPM = 105, OX = 80, GY = 600;
const WX = m => OX + m * PPM, WY = h => GY - h * PPM;
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const HIP = { x: 0.55, h: 0.95 };
function legAt(t) {
  let th, flex;
  if (t < 0.3) { const u = ease(t / 0.3); th = -40 + 65 * u; flex = 100 * (1 - u); }
  else { const u = ease((t - 0.3) / 0.35); th = 25 + 30 * u; flex = 15 * u; }
  const r = d => d * Math.PI / 180;
  const knee = { x: HIP.x + 0.46 * Math.sin(r(th)), h: HIP.h - 0.46 * Math.cos(r(th)) };
  const sh = th - flex;
  const ankle = { x: knee.x + 0.46 * Math.sin(r(sh)), h: knee.h - 0.46 * Math.cos(r(sh)) };
  const toe = { x: ankle.x + 0.17 * Math.cos(r(sh)), h: ankle.h + 0.17 * Math.sin(r(sh)) };
  return { knee, ankle, toe };
}
function ballAt(t) {
  const R = 0.11, x0 = 1.04;
  if (t < 0.3) return { x: x0, h: R };
  let tau = t - 0.3, x = x0, vx = 8 * Math.cos(40 * Math.PI / 180), vy = 8 * Math.sin(40 * Math.PI / 180);
  const g = 9.81;
  for (let k = 0; k < 6; k++) {
    const T = 2 * vy / g;
    if (tau < T) return { x: x + vx * tau, h: R + vy * tau - 0.5 * g * tau * tau };
    tau -= T; x += vx * T; vy *= 0.55; vx *= 0.8;
    if (vy < 0.4) break;
  }
  return { x: x + vx * tau, h: R };
}
const P = (m, h) => ({ x: WX(m), y: WY(h) });

class SampleClip {
  constructor() { this.width = 1280; this.height = 720; this.duration = 3; this.fps = 30; this._t = 0; this.paused = true; this.ended = false; this.playbackRate = 1; this._last = 0; }
  get currentTime() { return this._t; }
  set currentTime(v) { this._t = clamp(v, 0, this.duration); this.ended = false; }
  play() { if (this._t >= this.duration - 1e-3) this._t = 0; this.paused = false; this.ended = false; this._last = performance.now(); return Promise.resolve(); }
  pause() { this.paused = true; }
  tick(now) {
    if (this.paused) return;
    const dt = (now - this._last) / 1000; this._last = now;
    this._t += dt * this.playbackRate;
    if (this._t >= this.duration) { this._t = this.duration; this.paused = true; this.ended = true; }
  }
  drawTo(ctx, x, y, w, h) {
    const t = Math.min(Math.floor(this._t * this.fps + 1e-6), this.duration * this.fps - 1) / this.fps;
    ctx.save(); ctx.translate(x, y); ctx.scale(w / 1280, h / 720);
    ctx.beginPath(); ctx.rect(0, 0, 1280, 720); ctx.clip();
    let g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, "#25303a"); g.addColorStop(1, "#3c4954");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, GY);
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    for (let i = 0; i < 9; i++) ctx.fillRect(i * 160, 0, 2, GY);
    g = ctx.createLinearGradient(0, GY, 0, 720); g.addColorStop(0, "#9b4631"); g.addColorStop(1, "#6b2d1f");
    ctx.fillStyle = g; ctx.fillRect(0, GY, 1280, 120);
    ctx.fillStyle = "#efe9df"; ctx.fillRect(0, GY, 1280, 3);
    ctx.font = "600 17px Arial, sans-serif"; ctx.textAlign = "center";
    for (let i = 0; i <= 22; i++) {
      const x = WX(i / 2);
      ctx.fillRect(x - 1, GY + 3, 2, i % 2 ? 10 : 18);
      if (i % 2 === 0) ctx.fillText(i / 2 + " m", x, GY + 40);
    }
    // baliza de 2 m
    for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? "#f1f1ee" : "#cf3a2a"; ctx.fillRect(WX(10.6) - 6, WY((k + 1) * 0.5), 12, 0.5 * PPM); }
    ctx.fillStyle = "#1c1f22"; ctx.fillRect(WX(10.6) - 16, GY - 5, 32, 7);
    // atleta
    const L = legAt(t);
    const seg = (pts, col, wdt) => { ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); pts.forEach((p, i) => { const q = P(p.x, p.h); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke(); };
    const sh = { x: 0.45, h: 1.45 };
    seg([sh, { x: 0.28, h: 1.22 }, { x: 0.14, h: 1.33 }], "#b9b1a2", 13);
    seg([HIP, { x: 0.5, h: 0.5 }, { x: 0.48, h: 0.06 }, { x: 0.66, h: 0.03 }], "#b9b1a2", 16);
    seg([HIP, sh], "#2f6db3", 30);
    seg([HIP, L.knee, L.ankle, L.toe], "#ece3d2", 16);
    seg([sh, { x: 0.66, h: 1.22 }, { x: 0.82, h: 1.16 }], "#ece3d2", 13);
    const hd = P(0.42, 1.63); ctx.fillStyle = "#ece3d2"; ctx.beginPath(); ctx.arc(hd.x, hd.y, 12, 0, 7); ctx.fill();
    // bola
    const b = ballAt(t), bp = P(b.x, b.h), r = 0.11 * PPM;
    ctx.fillStyle = `rgba(0,0,0,${0.35 - Math.min(0.25, b.h * 0.08)})`;
    ctx.beginPath(); ctx.ellipse(bp.x, GY + 2, r * (1 + b.h * 0.15), 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#f6f5ef"; ctx.strokeStyle = "#2a2a2a"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(bp.x, bp.y, r, 0, 7); ctx.fill(); ctx.stroke();
    const rot = (b.x - 1.04) / 0.11;
    ctx.fillStyle = "#2a2a2a"; ctx.beginPath(); ctx.arc(bp.x + Math.cos(rot) * r * 0.45, bp.y + Math.sin(rot) * r * 0.45, r * 0.32, 0, 7); ctx.fill();
    // marca da câmera
    ctx.font = "600 15px Menlo, monospace"; ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("CAM A · 30 qps · 1280×720", 20, 32);
    ctx.restore();
  }
}
function sampleAnnotations() {
  const base = { color: "#ffd23f", width: 3 };
  const tA = 3 / 30, L = legAt(tA);
  const traj = [];
  for (let n = 9; n <= 39; n += 2) { const b = ballAt(n / 30); const q = P(b.x, b.h); traj.push({ x: q.x, y: q.y, t: (n + 0.5) / 30 }); }
  const land = ballAt(40 / 30);
  return [
    { ...base, id: uid++, type: "calib", color: "#3fd7ff", pts: [P(10.6, 0), P(10.6, 2)], meters: 2, t: 0.5 / 30 },
    { ...base, id: uid++, type: "angle", pts: [P(HIP.x, HIP.h), P(L.knee.x, L.knee.h), P(L.ankle.x, L.ankle.h)], t: 3.5 / 30 },
    { ...base, id: uid++, type: "trajectory", color: "#ff4fa3", pts: traj, t: traj[0].t },
    { ...base, id: uid++, type: "chrono", color: "#ffffff", pts: [{ x: 960, y: 70 }], t: 9.5 / 30, t2: 40.5 / 30, text: "Tempo de voo" },
    { ...base, id: uid++, type: "measure", color: "#7dff6a", pts: [P(1.04, 0.02), P(land.x, 0.02)], t: 40.5 / 30 },
  ];
}

/* ---------- vídeo real ---------- */
class VideoMedia {
  constructor(file) {
    const el = this.el = document.createElement("video");
    el.playsInline = true; el.preload = "auto"; el.muted = false;
    try { el.preservesPitch = false; el.webkitPreservesPitch = false; el.mozPreservesPitch = false; } catch (_) {}
    el.setAttribute("playsinline", "");
    this.url = URL.createObjectURL(file); this.file = file; this.xGen = 0; this.xChain = Promise.resolve();
    const holder = document.getElementById("vholder"); if (holder) holder.appendChild(el);
    this.ready = new Promise((res, rej) => {
      const ok = () => { if (el.videoWidth) res(); };
      el.addEventListener("loadeddata", ok);
      el.addEventListener("canplay", ok);
      el.addEventListener("error", () => rej(el.error));
      setTimeout(() => (el.videoWidth ? res() : rej(new Error("timeout"))), 15000);
    });
    el.addEventListener("seeked", () => {
      this.snap();
      if (this.pendingT != null) { const v = this.pendingT; this.pendingT = null; el.currentTime = v; }
    });
    el.src = this.url;
    el.load();
  }
  get width() { return this.el.videoWidth; }
  get height() { return this.el.videoHeight; }
  get duration() { const d = this.el.duration; return isFinite(d) ? d : 0; }
  get currentTime() { return this.pendingT ?? this.el.currentTime; }
  set currentTime(v) {
    const el = this.el;
    this.want = v; if (el.paused) this.reqExact(v);
    if (el.seeking) { this.pendingT = v; return; }
    this.pendingT = null;
    if (Math.abs(el.currentTime - v) > 1e-4) el.currentTime = v;
  }
  get paused() { return this.el.paused; }
  get ended() { return this.el.ended; }
  set playbackRate(v) { this.el.playbackRate = v; }
  get playbackRate() { return this.el.playbackRate; }
  play() { return this.el.play(); }
  pause() { this.el.pause(); this.want = this.el.currentTime; this.reqExact(this.want); }
  /* quadro exato com o vídeo parado: decodifica o quadro certo direto do arquivo (como o OpenCut faz no player)
     e anda para frente sem voltar ao quadro-chave a cada passo */
  reqExact(v) {
    if (!this.exactOn || SAFE || !this.file || typeof Mediabunny === "undefined" || !window.VideoDecoder) return;
    const gen = ++this.xGen;
    this.xChain = this.xChain.then(() => gen === this.xGen ? this.fetchExact(v, gen) : null).catch(e => { this.xFail = (this.xFail || 0) + 1; if (this.xFail > 3) this.file = null; console.warn("quadro exato", e); });
  }
  async fetchExact(v, gen) {
    if (!this.xs) {
      const inp = await fxInput(this.file);
      this.xs = new Mediabunny.CanvasSink(inp.vt, { poolSize: 4 });
    }
    const eps = 1e-4;
    if (!this.xIt || v < this.xCur.timestamp - eps || v > this.xCur.timestamp + 2) {
      if (this.xIt) { try { await this.xIt.return(); } catch (_) {} }
      this.xIt = this.xs.canvases(Math.max(0, v)); this.xNext = null;
      const r = await this.xIt.next(); if (r.done) { this.xIt = null; return; }
      this.xCur = r.value;
    }
    for (;;) {
      if (gen !== this.xGen && this.xNext) break;
      if (!this.xNext) { const r = await this.xIt.next(); if (r.done) break; this.xNext = r.value; }
      if (this.xNext.timestamp <= v + eps) { this.xCur = this.xNext; this.xNext = null; } else break;
    }
    if (gen !== this.xGen) return;
    const src = this.xCur.canvas;
    if (!this.xCv) this.xCv = document.createElement("canvas");
    if (this.xCv.width !== src.width || this.xCv.height !== src.height) { this.xCv.width = src.width; this.xCv.height = src.height; }
    this.xCv.getContext("2d").drawImage(src, 0, 0);
    this.xT = v; this.xFrameT = this.xCur.timestamp;
  }
  snap() {
    const el = this.el, vw = el.videoWidth, vh = el.videoHeight;
    if (!vw || el.readyState < 2) return;
    if (!this.cache) this.cache = document.createElement("canvas");
    if (this.cache.width !== vw || this.cache.height !== vh) { this.cache.width = vw; this.cache.height = vh; }
    try { this.cache.getContext("2d").drawImage(el, 0, 0, vw, vh); this.cacheT = el.currentTime; this.cacheW = vw; } catch (_) {}
  }
  drawTo(ctx, x, y, w, h) {
    const el = this.el;
    if (el.paused && this.xCv && this.xT != null && Math.abs(this.xT - this.want) < 1e-4) { ctx.drawImage(this.xCv, x, y, w, h); return true; }
    if (el.readyState >= 2 && !el.seeking && this.pendingT == null) {
      const vw = el.videoWidth, vh = el.videoHeight;
      if (vw && (this.cacheT !== el.currentTime || this.cacheW !== vw)) {
        if (!this.cache) this.cache = document.createElement("canvas");
        if (this.cache.width !== vw || this.cache.height !== vh) { this.cache.width = vw; this.cache.height = vh; }
        try { this.cache.getContext("2d").drawImage(el, 0, 0, vw, vh); this.cacheT = el.currentTime; this.cacheW = vw; } catch (_) {}
      }
      ctx.drawImage(el, x, y, w, h); return true;
    }
    if (this.cache && this.cacheT != null) { ctx.drawImage(this.cache, x, y, w, h); return true; }
    return false;
  }
  dispose() { this.el.pause(); this.el.removeAttribute("src"); this.el.load(); this.el.remove(); URL.revokeObjectURL(this.url); }
  detectFps() {
    const el = this.el;
    if (!("requestVideoFrameCallback" in el)) return Promise.resolve(null);
    return new Promise(res => {
      const diffs = []; let last = null, done = false;
      const finish = () => {
        if (done) return; done = true;
        el.pause(); el.playbackRate = S.rate; el.muted = false; el.currentTime = 0;
        if (diffs.length < 3) return res(null);
        diffs.sort((a, b) => a - b);
        res(1 / diffs[Math.floor(diffs.length * 0.2)]);
      };
      const cb = (now, meta) => {
        if (done) return;
        if (last != null) { const d = meta.mediaTime - last; if (d > 0.001 && d < 0.5) diffs.push(d); }
        last = meta.mediaTime;
        if (diffs.length >= 14) finish(); else el.requestVideoFrameCallback(cb);
      };
      el.muted = true; el.playbackRate = 0.25;
      el.requestVideoFrameCallback(cb);
      el.play().catch(() => finish());
      setTimeout(finish, 2500);
    });
  }
}
class ClipStack {
  constructor(m, name, size, file) { this.clips = [{ id: uid++, m, name, size, file, duration: m.duration }]; this.a = 0; this._rate = 1; this._muted = false; this.recalc(); }
  recalc() { let o = 0; for (const c of this.clips) { c.off = o; o += c.duration; } this._dur = o; }
  get duration() { return this._dur; }
  get width() { return this.clips[0].m.width; }
  get height() { return this.clips[0].m.height; }
  get cur() { return this.clips[this.a]; }
  get el() { const c = this.cur; return c.m ? c.m.el : null; }
  clipAt(t) { let k = this.clips.findIndex(c => t < c.off + c.duration - 1e-6); return k < 0 ? this.clips.length - 1 : k; }
  get currentTime() { const c = this.cur; return c.off + (c.m ? c.m.currentTime : (c.t || 0)); }
  set currentTime(t) {
    t = clamp(t, 0, this._dur); const k = this.clipAt(t);
    if (k !== this.a) { const was = !this.paused; this.pauseCur(); this.a = k; this.applyProps(); if (was) this.play(); }
    const c = this.cur, lt = clamp(t - c.off, 0, Math.max(0, c.duration - 0.0005));
    if (c.m) c.m.currentTime = lt; else { c.t = lt; c.ended = false; }
  }
  get paused() { const c = this.cur; return c.m ? c.m.paused : !c.playing; }
  get ended() { const c = this.cur; return c.m ? c.m.ended : !!c.ended; }
  set playbackRate(v) { this._rate = v; const c = this.cur; if (c.m) c.m.playbackRate = v; }
  get playbackRate() { return this._rate; }
  set muted(v) { this._muted = v; for (const c of this.clips) if (c.m && c.m.el) c.m.el.muted = v; }
  get muted() { return this._muted; }
  applyProps() { const c = this.cur; if (c.m) { c.m.playbackRate = this._rate; if (c.m.el) c.m.el.muted = this._muted; } }
  play() { const c = this.cur; if (c.m) { c.m.playbackRate = this._rate; return c.m.play(); } c.playing = true; c.last = performance.now(); return Promise.resolve(); }
  pause() { this.pauseCur(); }
  pauseCur() { const c = this.cur; if (c.m) c.m.pause(); else c.playing = false; }
  tick(now) {
    const c = this.cur; if (c.m || !c.playing) return;
    c.t = (c.t || 0) + (now - (c.last || now)) / 1000 * this._rate; c.last = now;
    if (c.t >= c.duration) { c.t = c.duration; c.playing = false; c.ended = true; }
  }
  drawTo(ctx, x, y, w, h) {
    const c = this.cur;
    if (!c.m) {
      ctx.fillStyle = "#0b0e11"; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#8f9ba7"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 ${Math.max(12, h / 22)}px "IBM Plex Sans", system-ui, sans-serif`;
      ctx.fillText("Vídeo ausente: " + c.name, x + w / 2, y + h / 2 - h / 30);
      ctx.font = `500 ${Math.max(10, h / 30)}px "IBM Plex Sans", system-ui, sans-serif`;
      ctx.fillText("Adicione este arquivo à sequência para vê-lo", x + w / 2, y + h / 2 + h / 30);
      return;
    }
    const drawM = (mm) => {
      const W0 = this.width, H0 = this.height, vw = mm.width, vh = mm.height;
      if (!vw || (vw === W0 && vh === H0)) return mm.drawTo(ctx, x, y, w, h);
      const k = Math.min(W0 / vw, H0 / vh), dw = vw * k / W0 * w, dh = vh * k / H0 * h;
      ctx.fillStyle = "#000"; ctx.fillRect(x, y, w, h);
      return mm.drawTo(ctx, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    };
    if (drawM(c.m)) { this.lastGood = c.m; return; }
    if (this.lastGood && this.lastGood !== c.m) drawM(this.lastGood);
  }
  dispose() { for (const c of this.clips) if (c.m) c.m.dispose(); }
  detectFps() { return this.clips[0].m.detectFps(); }
}
function slowSpan(p, z) {
  const P = p.seq().pieces.filter(q => q.type === "play" && q.slow === z); if (!P.length) return null;
  const f = P[0], same = P.filter(q => q.rep === f.rep && q.pass === f.pass);
  return [f.T0, same[same.length - 1].T1];
}
function clipFrame(p) {
  const m = p.media; if (!m || !m.clips || m.clips.length < 2) return p.frame;
  const k = m.clipAt(p.t); return Math.floor((p.t - m.clips[k].off) * p.fps + 1e-4);
}
function srcLabel(p, t) {
  const m = p && p.media;
  if (!m || !m.clips || m.clips.length < 2) return fmtTime(t);
  const k = m.clipAt(t); return `V${k + 1} ${fmtTime(t - m.clips[k].off)}`;
}
const COMMON_FPS = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 90, 100, 119.88, 120, 240];
function snapFps(f) {
  if (!f) return null;
  let best = null, err = 1;
  for (const c of COMMON_FPS) { const e = Math.abs(f - c) / c; if (e < err) { err = e; best = c; } }
  return err < 0.04 ? best : Math.round(f);
}
