/* ---------- desenho das anotações ---------- */
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function label(ctx, text, x, y, color, ui, size = 13) {
  ctx.font = `600 ${size * ui}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  const pad = 6 * ui, w = ctx.measureText(text).width + pad * 2, h = (size + 9) * ui;
  ctx.fillStyle = "rgba(6,8,10,0.8)"; rr(ctx, x, y - h / 2, w, h, 4 * ui); ctx.fill();
  ctx.fillStyle = color; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillText(text, x + pad, y + 0.5 * ui);
}
function seg(ctx, a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
/* borra (ou pixela) um retângulo do que já foi desenhado no canvas */
const BLUR_TMP = document.createElement("canvas"), BLUR_TMP2 = document.createElement("canvas");
function blurRegion(ctx, x, y, w, h, mode, alpha) {
  if (w < 2 || h < 2) return;
  const tr = ctx.getTransform(), cv = ctx.canvas;
  let X = tr.a * x + tr.c * y + tr.e, Y = tr.b * x + tr.d * y + tr.f, Wd = w * tr.a, Hd = h * tr.d;
  if (Wd < 0) { X += Wd; Wd = -Wd; } if (Hd < 0) { Y += Hd; Hd = -Hd; }
  const x0 = Math.max(0, Math.floor(X)), y0 = Math.max(0, Math.floor(Y)), x1 = Math.min(cv.width, Math.ceil(X + Wd)), y1 = Math.min(cv.height, Math.ceil(Y + Hd));
  const W = x1 - x0, H = y1 - y0; if (W < 2 || H < 2) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha == null ? 1 : alpha;
  if (mode === "pixel") {
    const blk = Math.max(6, Math.round(Math.min(W, H) / 9)), sw = Math.max(1, Math.round(W / blk)), sh = Math.max(1, Math.round(H / blk));
    BLUR_TMP.width = sw; BLUR_TMP.height = sh;
    const t = BLUR_TMP.getContext("2d"); t.imageSmoothingEnabled = true; t.drawImage(cv, x0, y0, W, H, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(BLUR_TMP, 0, 0, sw, sh, x0, y0, W, H);
  } else {
    // reduz em duas etapas e amplia com suavização: um desfoque forte, que funciona em qualquer navegador
    const s1w = Math.max(2, Math.round(W / 4)), s1h = Math.max(2, Math.round(H / 4)), s2w = Math.max(2, Math.round(W / 18)), s2h = Math.max(2, Math.round(H / 18));
    BLUR_TMP.width = s1w; BLUR_TMP.height = s1h; BLUR_TMP2.width = s2w; BLUR_TMP2.height = s2h;
    const t1 = BLUR_TMP.getContext("2d"), t2 = BLUR_TMP2.getContext("2d");
    t1.imageSmoothingEnabled = true; t1.imageSmoothingQuality = "high"; t1.drawImage(cv, x0, y0, W, H, 0, 0, s1w, s1h);
    t2.imageSmoothingEnabled = true; t2.imageSmoothingQuality = "high"; t2.drawImage(BLUR_TMP, 0, 0, s1w, s1h, 0, 0, s2w, s2h);
    t1.clearRect(0, 0, s1w, s1h); t1.drawImage(BLUR_TMP2, 0, 0, s2w, s2h, 0, 0, s1w, s1h);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(BLUR_TMP, 0, 0, s1w, s1h, x0, y0, W, H);
  }
  ctx.restore();
}
function drawAnn(ctx, a, f, pane, t) {
  const ui = f.ui || 1;
  const pts = a.pts.map(p => ({ x: f.ox + p.x * f.s, y: f.oy + p.y * f.s }));
  ctx.strokeStyle = a.color; ctx.fillStyle = a.color; ctx.lineWidth = a.width * ui; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.setLineDash([]);
  switch (a.type) {
    case "line": seg(ctx, pts[0], pts[1]); break;
    case "arrow": {
      seg(ctx, pts[0], pts[1]);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x), L = (10 + a.width * 2) * ui;
      ctx.beginPath(); ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[1].x - L * Math.cos(ang - 0.45), pts[1].y - L * Math.sin(ang - 0.45));
      ctx.lineTo(pts[1].x - L * Math.cos(ang + 0.45), pts[1].y - L * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
      break;
    }
    case "measure": case "calib": {
      if (a.type === "calib") ctx.setLineDash([7 * ui, 5 * ui]);
      seg(ctx, pts[0], pts[1]); ctx.setLineDash([]);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) + Math.PI / 2, k = 7 * ui;
      for (const p of pts) seg(ctx, { x: p.x - k * Math.cos(ang), y: p.y - k * Math.sin(ang) }, { x: p.x + k * Math.cos(ang), y: p.y + k * Math.sin(ang) });
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      const txt = a.type === "calib" ? (a.meters ? fmt(a.meters, 2) + " m · referência" : "calibração…") : pane.measureText(a);
      label(ctx, txt, mx + 10 * ui, my - 14 * ui, a.color, ui);
      break;
    }
    case "blur": {
      if (pts.length < 2) break;
      blurRegion(ctx, Math.min(pts[0].x, pts[1].x), Math.min(pts[0].y, pts[1].y), Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y), a.mode || "blur", ctx.globalAlpha);
      if (pane && ctx.canvas === pane.canvas) {   // contorno discreto só na tela de edição, nunca na exportação
        ctx.save(); ctx.globalAlpha = 0.5; ctx.setLineDash([4 * ui, 4 * ui]); ctx.lineWidth = 1 * ui; ctx.strokeStyle = "#fff";
        ctx.strokeRect(Math.min(pts[0].x, pts[1].x), Math.min(pts[0].y, pts[1].y), Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y)); ctx.restore();
      }
      break;
    }
    case "area": {
      ctx.save(); ctx.globalAlpha *= (a.alpha ?? S.alpha);
      ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, dist(pts[0], pts[1]), 0, Math.PI * 2); ctx.fill(); ctx.restore();
      break;
    }
    case "poly": {
      if (pts.length < 2) break;
      ctx.save(); ctx.globalAlpha *= (a.alpha ?? S.alpha);
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fill(); ctx.restore();
      if (a.drafting) {
        ctx.setLineDash([5 * ui, 4 * ui]); ctx.lineWidth = 1.5 * ui;
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.setLineDash([]);
        pts.slice(0, -1).forEach((p, i) => { ctx.beginPath(); ctx.arc(p.x, p.y, (i === 0 ? 6 : 3.5) * ui, 0, 7); i === 0 ? ctx.stroke() : ctx.fill(); });
      }
      break;
    }
    case "circle": {
      ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, dist(pts[0], pts[1]), 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, 2.5 * ui, 0, 7); ctx.fill();
      break;
    }
    case "angle": {
      const [A, V, B] = pts;
      seg(ctx, V, A); seg(ctx, V, B);
      const a1 = Math.atan2(A.y - V.y, A.x - V.x);
      let d = Math.atan2(B.y - V.y, B.x - V.x) - a1;
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const r = 30 * ui;
      ctx.save(); ctx.globalAlpha *= 0.25; ctx.beginPath(); ctx.moveTo(V.x, V.y); ctx.arc(V.x, V.y, r, a1, a1 + d, d < 0); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.lineWidth = Math.max(1.5, a.width * 0.6) * ui; ctx.beginPath(); ctx.arc(V.x, V.y, r, a1, a1 + d, d < 0); ctx.stroke();
      const mid = a1 + d / 2, lx = V.x + Math.cos(mid) * (r + 16 * ui), ly = V.y + Math.sin(mid) * (r + 16 * ui);
      label(ctx, fmt(Math.abs(d) * 180 / Math.PI, 1) + "°", lx - (Math.cos(mid) < 0 ? 58 * ui : 0), ly, a.color, ui, 14);
      break;
    }
    case "pencil": {
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); break;
    }
    case "text": label(ctx, a.text, pts[0].x, pts[0].y, a.color, ui, 15); break;
    case "chrono": {
      const v = pane.chronoVal(a, t);
      label(ctx, `${a.text}  ${fmt(v, 3)} s`, pts[0].x, pts[0].y, a.color, ui, 15);
      break;
    }
    case "trajectory": {
      if (!pts.length) break;
      ctx.lineWidth = Math.max(1.5, a.width * 0.7) * ui;
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.6 * ui, 0, 7); ctx.fill(); }
      const tp = a.pts;
      let cur = null, v = null;
      if (tp.length >= 2 && t >= tp[0].t && t <= tp[tp.length - 1].t) {
        let i = 0; while (i < tp.length - 2 && tp[i + 1].t < t) i++;
        const p0 = tp[i], p1 = tp[i + 1], u = (t - p0.t) / (p1.t - p0.t || 1);
        cur = { x: f.ox + (p0.x + (p1.x - p0.x) * u) * f.s, y: f.oy + (p0.y + (p1.y - p0.y) * u) * f.s };
        v = dist(p0, p1) / (p1.t - p0.t || 1);
      } else if (tp.length) {
        const p = t < tp[0].t ? 0 : tp.length - 1; cur = pts[p];
      }
      if (cur) {
        ctx.lineWidth = 2 * ui; ctx.beginPath(); ctx.arc(cur.x, cur.y, 9 * ui, 0, 7); ctx.stroke();
        if (v != null) label(ctx, pane.speedText(v), cur.x + 14 * ui, cur.y - 18 * ui, a.color, ui);
      }
      break;
    }
  }
}

/* ---------- faixa do lance ---------- */
function lanceRange(l) {
  if (l.b0 == null || l.b1 == null) { l.b0 = Math.max(0, l.t - 1.5); l.b1 = l.t + 1.5; }
  return [l.b0, l.b1];
}
function bpos(l, pos) { const o = pos && pos !== l ? pos : null; return { bx: o && o.bx != null ? o.bx : l.bx, by: o && o.by != null ? o.by : l.by, bs: o && o.bs != null ? o.bs : l.bs }; }
function bannerLayout(ctx, f, pane, l, pos) {
  const cw = f.cw || pane.cw, ch = f.ch || pane.ch, B = bpos(l, pos);
  const ui = clamp(Math.min(cw, ch) / 540, 0.5, 4) * (B.bs || 1), ev = EVAL[l.eval] || EVAL.ok;
  const line1 = l.decision;
  const line2 = [refLabel(pane, l), l.team ? teamName(pane, l.team) : "", POS_NAME[l.pos] || "", S.bannerTime ? srcLabel(pane, l.t) : ""].filter(Boolean).join(" · ");
  const line3 = l.note || "";
  const pad = 10 * ui;
  ctx.font = `600 ${17 * ui}px "IBM Plex Sans", system-ui, sans-serif`;
  const w1 = ctx.measureText(line1).width;
  ctx.font = `600 ${11.5 * ui}px "IBM Plex Mono", ui-monospace, monospace`;
  const chip = ev.label.toUpperCase(), wc = ctx.measureText(chip).width + 12 * ui;
  ctx.font = `500 ${12.5 * ui}px "IBM Plex Sans", system-ui, sans-serif`;
  const w2 = line2 ? ctx.measureText(line2).width : 0, w3 = line3 ? ctx.measureText(line3).width : 0;
  const w = Math.min(cw - 8, Math.max(w1 + wc + 12 * ui, w2, w3) + pad * 2 + 6 * ui);
  const h = (34 + (line2 ? 20 : 0) + (line3 ? 20 : 0)) * ui;
  let x, y;
  if (B.bx == null) { const m = 14 * ui; x = m; y = ch - m - h; }
  else { x = B.bx * cw; y = B.by * ch; }
  x = clamp(x, 0, Math.max(0, cw - w)); y = clamp(y, 0, Math.max(0, ch - h));
  return { ui, ev, line1, line2, line3, w1, chip, wc, w, h, x, y, pad };
}
function drawBanner(ctx, f, pane, t, forceT) {
  if (ctx === pane.ctx) pane.bannerRects = [];
  if (!pane.lances.length || !pane.media) return;
  let list;
  if (forceT != null) list = pane.lances.filter(x => x.t === forceT).map(l => ({ l, pos: l }));
  else {
    list = [];
    for (const l of pane.lances) {
      const [a, b] = lanceRange(l); if (t >= a - 1e-6 && t <= b + 1e-6) list.push({ l, pos: l });
      for (const c of l.copies || []) if (t >= c.from - 1e-6 && t <= c.to + 1e-6) list.push({ l, pos: c });
    }
  }
  const rects = [];
  for (const { l, pos } of list) {
    const L = bannerLayout(ctx, f, pane, l, pos), { ui, ev, x, y, w, h, pad } = L;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(6,8,10,0.84)"; rr(ctx, x, y, w, h, 6 * ui); ctx.fill();
    ctx.fillStyle = ev.color; ctx.fillRect(x, y, 5 * ui, h);
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const tx = x + pad + 6 * ui;
    ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.font = `600 ${17 * ui}px "IBM Plex Sans", system-ui, sans-serif`; ctx.fillStyle = "#f2f4f6";
    ctx.fillText(L.line1, tx, y + 17 * ui);
    const cx = tx + L.w1 + 12 * ui;
    ctx.strokeStyle = ev.color; ctx.lineWidth = 1.5 * ui; rr(ctx, cx, y + 8 * ui, L.wc, 18 * ui, 4 * ui); ctx.stroke();
    ctx.font = `600 ${11.5 * ui}px "IBM Plex Mono", ui-monospace, monospace`; ctx.fillStyle = ev.color;
    ctx.fillText(L.chip, cx + 6 * ui, y + 17.5 * ui);
    let ly = y + 39 * ui;
    ctx.font = `500 ${12.5 * ui}px "IBM Plex Sans", system-ui, sans-serif`;
    if (L.line2) { ctx.fillStyle = "#b9c3cc"; ctx.fillText(L.line2, tx, ly); ly += 20 * ui; }
    if (L.line3) { ctx.fillStyle = "#e7ecf0"; ctx.fillText(L.line3, tx, ly); }
    ctx.restore();
    rects.push({ l, pos, x, y, w, h });
  }
  if (ctx === pane.ctx) pane.bannerRects = rects;
}

/* ---------- trajetória ---------- */
function trajClick(p, v) {
  if (!S.traj || S.traj.pane !== p) { finishTraj(); const a = p.add({ type: "trajectory", pts: [] }); S.traj = { pane: p, ann: a }; }
  const a = S.traj.ann, t = p.t;
  const same = a.pts.find(q => Math.abs(q.t - t) < 0.5 / p.fps);
  if (same) { same.x = v.x; same.y = v.y; } else a.pts.push({ x: v.x, y: v.y, t });
  a.pts.sort((x, y) => x.t - y.t); a.t = a.pts[0].t;
  a.t0 = Math.min(a.t0 ?? p.T, p.T); a.t1 = Math.max(a.t1 ?? p.T, p.T + 1 / p.fps);
  stepAll(S.trajStep);
  onAnnChanged(p);
}
function finishTraj() {
  if (!S.traj) return;
  const { pane, ann } = S.traj; S.traj = null;
  if (ann.pts.length < 2) pane.remove(ann); else onAnnChanged(pane);
}
