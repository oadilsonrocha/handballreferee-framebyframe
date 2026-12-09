/* ===== quadra em perspectiva (calibração por pontos da quadra), medidas no chão, local de cada lance e mapa ===== */
// Quadra de handebol: 40 × 20 m, origem no centro; x ao longo do comprimento (−20 a 20), y na largura (−10 a 10).
const QD = { pick: null, cal: null, mapHeat: false, mapFilter: "" };
const QPTS = [
  [-20, -10, "Canto"], [-20, 10, "Canto"], [20, -10, "Canto"], [20, 10, "Canto"],
  [0, -10, "Linha central"], [0, 10, "Linha central"],
  [-20, -1.5, "Trave"], [-20, 1.5, "Trave"], [20, -1.5, "Trave"], [20, 1.5, "Trave"],
  [-14, -1.5, "Área de 6 m"], [-14, 1.5, "Área de 6 m"], [14, -1.5, "Área de 6 m"], [14, 1.5, "Área de 6 m"],
  [-11, -1.5, "Linha de 9 m"], [-11, 1.5, "Linha de 9 m"], [11, -1.5, "Linha de 9 m"], [11, 1.5, "Linha de 9 m"],
  [-13, 0, "Marca de 7 m"], [13, 0, "Marca de 7 m"],
];
// linhas da quadra (em metros), em polilinhas
function courtLines() {
  const L = [], arc = (cx, cy, r, a0, a1) => { const o = []; for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
  L.push({ p: [[-20, -10], [20, -10], [20, 10], [-20, 10], [-20, -10]] });
  L.push({ p: [[0, -10], [0, 10]] });
  for (const s of [-1, 1]) {
    const gx = 20 * s;
    for (const [r, dash] of [[6, false], [9, true]]) {
      L.push({ p: s < 0 ? [...arc(gx, -1.5, r, -Math.PI / 2, 0), ...arc(gx, 1.5, r, 0, Math.PI / 2)] : [...arc(gx, 1.5, r, Math.PI / 2, Math.PI), ...arc(gx, -1.5, r, Math.PI, 3 * Math.PI / 2)], dash, zone: r });
    }
    L.push({ p: [[gx - 7 * s, -0.5], [gx - 7 * s, 0.5]] });
    L.push({ p: [[gx - 4 * s, -0.075], [gx - 4 * s, 0.075]] });
    L.push({ p: [[gx, -1.5], [gx + 1 * s, -1.5], [gx + 1 * s, 1.5], [gx, 1.5]], goal: true });
  }
  return L;
}
/* ---------- homografia (DLT com 4 ou mais pontos) ---------- */
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function homography(src, dst) {   // src → dst, pares {x,y}
  // normaliza para estabilidade
  const norm = P => { const mx = P.reduce((s, p) => s + p.x, 0) / P.length, my = P.reduce((s, p) => s + p.y, 0) / P.length; const d = P.reduce((s, p) => s + Math.hypot(p.x - mx, p.y - my), 0) / P.length || 1; const k = Math.SQRT2 / d; return { T: [k, 0, -k * mx, 0, k, -k * my, 0, 0, 1], P: P.map(p => ({ x: (p.x - mx) * k, y: (p.y - my) * k })) }; };
  const a = norm(src), b = norm(dst), N = Array.from({ length: 8 }, () => Array(8).fill(0)), v = Array(8).fill(0);
  a.P.forEach((p, i) => {
    const q = b.P[i];
    for (const [row, rhs] of [[[p.x, p.y, 1, 0, 0, 0, -p.x * q.x, -p.y * q.x], q.x], [[0, 0, 0, p.x, p.y, 1, -p.x * q.y, -p.y * q.y], q.y]])
      for (let r = 0; r < 8; r++) { v[r] += row[r] * rhs; for (let c = 0; c < 8; c++) N[r][c] += row[r] * row[c]; }
  });
  const h = solve(N, v); if (!h) return null;
  const Hn = [...h, 1], Tbi = inv3(b.T);
  return mul3(Tbi, mul3(Hn, a.T));
}
function mul3(A, B) { const C = Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i * 3 + j] += A[i * 3 + k] * B[k * 3 + j]; return C; }
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
function hApply(H, x, y) { const w = H[6] * x + H[7] * y + H[8]; return { x: (H[0] * x + H[1] * y + H[2]) / w, y: (H[3] * x + H[4] * y + H[5]) / w }; }
// calibração que vale no tempo t: a mais recente antes dele (ou a primeira)
function courtAt(p, t) {
  const L = p.court || []; if (!L.length) return null;
  let best = L[0]; for (const c of L) if (c.t <= t + 1e-3 && c.t >= best.t) best = c;
  if (best.t > t + 1e-3) best = L.reduce((a, c) => c.t < a.t ? c : a, L[0]);
  return best.H && best.Hi ? best : null;
}
/* ---------- desenho das linhas e zonas sobre o vídeo ---------- */
{
  const _da = Pane.prototype.drawAnnotations;
  Pane.prototype.drawAnnotations = function (ctx, f, src) {
    const c = this.courtView && courtAt(this, src);
    const onScreen = ctx.canvas === this.canvas;
    if (c && (this.courtView.zones || (this.courtView.lines && onScreen))) {
      const tp = (x, y) => { const v = hApply(c.H, x, y); return { x: f.ox + v.x * f.s, y: f.oy + v.y * f.s }; };
      const ui = f.ui || 1;
      ctx.save();
      for (const ln of courtLines()) {
        if (ln.zone && this.courtView.zones) {
          // zona da área (6 m) e zona de jogo livre (6–9 m), preenchidas no chão
          const gx = ln.p[0][0] > 0 ? 20 : -20, poly = ln.p.map(([x, y]) => tp(x, y));
          if (ln.zone === 6) { ctx.globalAlpha = 0.22; ctx.fillStyle = "#3fd7ff"; ctx.beginPath(); [...poly, tp(gx, ln.p[ln.p.length - 1][1]), tp(gx, ln.p[0][1])].forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.fill(); }
        }
      }
      if (this.courtView.lines && onScreen) {
        ctx.globalAlpha = 0.9; ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 2 * ui; ctx.lineJoin = "round";
        for (const ln of courtLines()) {
          ctx.setLineDash(ln.dash ? [8 * ui, 6 * ui] : []); ctx.beginPath();
          ln.p.forEach(([x, y], i) => { const q = tp(x, y); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
    return _da.apply(this, arguments);
  };
  // medida no chão: com a quadra calibrada, "Medir" dá a distância real no piso, mesmo em perspectiva
  const _mt = Pane.prototype.measureText;
  Pane.prototype.measureText = function (a) {
    const c = courtAt(this, this.t);
    if (!c || a.type !== "measure") return _mt.call(this, a);
    const p0 = hApply(c.Hi, a.pts[0].x, a.pts[0].y), p1 = hApply(c.Hi, a.pts[1].x, a.pts[1].y), m = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    return (m < 1 ? fmt(m * 100, 1) + " cm" : fmt(m, 2) + " m") + " no chão";
  };
}
/* ---------- quadrinha em SVG (para escolher pontos, marcar o local do lance e o mapa) ---------- */
function courtSVG(w, opt = {}) {
  const k = w / 44, h = Math.round(24 * k), X = x => (x + 22) * k, Y = y => (y + 12) * k;
  let s = `<svg class="qd-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Quadra de handebol"><rect x="0" y="0" width="${w}" height="${h}" rx="${6}" fill="#123c33"/>`;
  for (const ln of courtLines()) s += `<polyline points="${ln.p.map(([x, y]) => X(x).toFixed(1) + "," + Y(y).toFixed(1)).join(" ")}" fill="none" stroke="#e8efe9" stroke-opacity=".85" stroke-width="${ln.goal ? 1.4 : 1.1}"${ln.dash ? ' stroke-dasharray="3 2.5"' : ""}/>`;
  if (opt.points) QPTS.forEach(([x, y, n], i) => { s += `<circle class="qd-pt${opt.used && opt.used.includes(i) ? " used" : ""}" data-i="${i}" cx="${X(x)}" cy="${Y(y)}" r="${Math.max(4, k * 0.55)}"><title>${n}</title></circle>`; });
  return s + `</svg>`;
}
function courtFromSVG(e, svg) { const r = svg.getBoundingClientRect(), w = r.width, k = w / 44; return { x: clamp((e.clientX - r.left) / k - 22, -20, 20), y: clamp((e.clientY - r.top) / k - 12, -10, 10) }; }

/* ---------- seção "Quadra em perspectiva" (aba Vídeo e mais) ---------- */
const qSec = mk("section", "sec qd-sec"); qSec.dataset.in = "edit"; qSec.dataset.tab = "mais";
qSec.innerHTML = `<h2>Quadra em perspectiva</h2>
  <p class="note" id="qdNote">Marque 4 ou mais pontos da quadra no vídeo (cantos, traves, linhas de 6 e 9 m). Com a quadra calibrada, a medida fica em metros no chão, as linhas e a área aparecem por cima do vídeo e o lance pode ser marcado no mapa.</p>
  <div class="row2"><button class="btn primary" id="qdCal" type="button">Calibrar neste quadro</button><button class="btn" id="qdDone" type="button" hidden>Pronto</button><button class="btn ghost" id="qdCancel" type="button" hidden>Cancelar</button></div>
  <div class="qd-pick" id="qdPick" hidden></div>
  <div class="qd-opts" id="qdOpts" hidden>
    <label class="check"><input type="checkbox" id="qdLines" checked> Linhas da quadra (só na tela)</label>
    <label class="check"><input type="checkbox" id="qdZones"> Área de 6 m colorida (também na exportação)</label>
    <div class="row2"><button class="mini" id="qdDel" type="button">Apagar a calibração deste momento</button></div>
    <p class="note" id="qdInfo"></p>
  </div>`;
{ const side = $("#side"), ref = [...side.querySelectorAll(":scope > .sec")].find(s => /Calibração/.test(s.querySelector("h2")?.textContent || "")); ref ? ref.after(qSec) : side.appendChild(qSec); }
function qdRender() {
  const p = act(), c = p && courtAt(p, p.t), cal = QD.cal;
  $("#qdCal").hidden = !!cal; $("#qdDone").hidden = !cal; $("#qdCancel").hidden = !cal;
  $("#qdDone").disabled = !cal || cal.pairs.length < 4;
  $("#qdOpts").hidden = !!cal || !(p && p.court && p.court.length);
  if (p) { p.courtView = p.courtView || { lines: true, zones: false }; $("#qdLines").checked = p.courtView.lines; $("#qdZones").checked = p.courtView.zones; }
  if (p && p.court && p.court.length) $("#qdInfo").textContent = `${p.court.length} calibraç${p.court.length > 1 ? "ões" : "ão"}. Vale a mais recente antes da agulha${c ? ` (feita em ${fmtTime(c.t)})` : ""}. Se a câmera se mexer, calibre de novo no quadro do lance.`;
  const pick = $("#qdPick"); pick.hidden = !cal;
  if (cal) {
    const step = cal.wait ? `Agora toque, na quadra abaixo, no ponto que você marcou no vídeo.` : `Toque no vídeo num ponto da quadra (${cal.pairs.length} de pelo menos 4).`;
    pick.innerHTML = `<p class="note"><b>${step}</b></p>${courtSVG(280, { points: true, used: cal.pairs.map(q => q.i) })}<p class="note">${cal.pairs.length >= 4 ? "Com 4 pontos já dá; mais pontos deixam a calibração mais precisa." : ""}</p>`;
    pick.querySelector("svg").classList.toggle("wait", !!cal.wait);
  }
}
$("#qdCal").addEventListener("click", () => { const p = act(); if (!p.media) { nvToast("Abra um vídeo primeiro."); return; } p.pause(); QD.cal = { pane: p, t: p.t, pairs: [], wait: null }; setTool("select"); qdRender(); nvToast("Toque no vídeo num ponto conhecido da quadra."); });
$("#qdCancel").addEventListener("click", () => { QD.cal = null; qdRender(); });
$("#qdDone").addEventListener("click", () => {
  const cal = QD.cal; if (!cal || cal.pairs.length < 4) return;
  const court = cal.pairs.map(q => ({ x: QPTS[q.i][0], y: QPTS[q.i][1] })), vid = cal.pairs.map(q => q.v);
  const H = homography(court, vid), Hi = H && inv3(H);
  if (!H || !Hi) { nvToast("Não deu para calibrar com esses pontos: use pontos que não estejam todos na mesma linha."); return; }
  // erro médio de volta na quadra, em metros
  const err = cal.pairs.reduce((s, q, i) => { const b = hApply(Hi, q.v.x, q.v.y); return s + Math.hypot(b.x - court[i].x, b.y - court[i].y); }, 0) / cal.pairs.length;
  const p = cal.pane; p.court = (p.court || []).filter(c => Math.abs(c.t - cal.t) > 0.05);
  p.court.push({ t: cal.t, H, Hi, pts: cal.pairs.map(q => ({ i: q.i, v: q.v })) }); p.court.sort((a, b) => a.t - b.t);
  p.courtView = { lines: true, zones: p.courtView ? p.courtView.zones : false };
  QD.cal = null; markDirty(p); qdRender(); qdMap();
  nvToast(`Quadra calibrada (erro médio ${fmt(err, 2)} m). As linhas amarelas devem cair sobre as linhas do piso.`);
});
$("#qdPick").addEventListener("click", e => {
  const cal = QD.cal, c = e.target.closest(".qd-pt"); if (!cal || !c || !cal.wait) return;
  const i = +c.dataset.i; cal.pairs = cal.pairs.filter(q => q.i !== i); cal.pairs.push({ i, v: cal.wait }); cal.wait = null; qdRender();
});
$("#qdLines").addEventListener("change", e => { const p = act(); p.courtView = { ...(p.courtView || {}), lines: e.target.checked }; });
$("#qdZones").addEventListener("change", e => { const p = act(); p.courtView = { ...(p.courtView || {}), zones: e.target.checked }; markDirty(p); });
$("#qdDel").addEventListener("click", () => { const p = act(), c = courtAt(p, p.t); if (!c) return; p.court = p.court.filter(x => x !== c); markDirty(p); qdRender(); });
// toques no vídeo durante a calibração (e para marcar o local do lance a partir do vídeo)
$("#stage").addEventListener("pointerdown", e => {
  const p = act(); if (!p || !p.canvas || !p.canvas.contains(e.target) && e.target !== p.canvas) return;
  if (QD.cal && QD.cal.pane === p) { e.stopImmediatePropagation(); e.preventDefault(); const v = p.toVideo(e); QD.cal.wait = { x: v.x, y: v.y }; QD.calMark = { x: v.x, y: v.y }; qdRender(); return; }
  if (QD.fromVideo) { e.stopImmediatePropagation(); e.preventDefault(); const c = courtAt(p, p.t); if (c) { const v = p.toVideo(e), q = hApply(c.Hi, v.x, v.y); lqSet({ x: clamp(q.x, -20, 20), y: clamp(q.y, -10, 10) }); } QD.fromVideo = false; document.body.classList.remove("qd-aim"); }
}, true);
// marcas da calibração em andamento
{
  const _dr = Pane.prototype.draw;
  Pane.prototype.draw = function () {
    _dr.apply(this, arguments);
    const cal = QD.cal; if (!cal || cal.pane !== this || !this.media) return;
    const f = this.fit(), ctx = this.ctx;
    const mark = (v, txt, on) => { const x = f.ox + v.x * f.s, y = f.oy + v.y * f.s; ctx.save(); ctx.strokeStyle = on ? "#ffd23f" : "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.moveTo(x - 11, y); ctx.lineTo(x + 11, y); ctx.moveTo(x, y - 11); ctx.lineTo(x, y + 11); ctx.stroke(); if (txt) label(ctx, txt, x + 10, y - 14, "#ffd23f", 1, 11); ctx.restore(); };
    cal.pairs.forEach((q, k) => mark(q.v, `${k + 1} · ${QPTS[q.i][2]}`, true));
    if (cal.wait) mark(cal.wait, "?", false);
  };
}

/* ---------- local do lance: quadrinha no painel de lances ---------- */
const LQ = { val: null };
const lq = mk("div", "lq"); lq.id = "lqBox";
lq.innerHTML = `<div class="lq-h"><span>Local na quadra <small>(opcional)</small></span><button class="mini" type="button" id="lqVid" title="Toque no vídeo para marcar onde foi (precisa da quadra calibrada)">Do vídeo</button><button class="mini" type="button" id="lqClr">Limpar</button></div>${courtSVG(260)}`;
$("#lEval").after(lq);
function lqDraw() {
  const svg = $("svg", lq); svg.querySelectorAll(".lq-dot").forEach(n => n.remove());
  if (!LQ.val) return; const w = 260, k = w / 44;
  const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("class", "lq-dot"); c.setAttribute("cx", (LQ.val.x + 22) * k); c.setAttribute("cy", (LQ.val.y + 12) * k); c.setAttribute("r", 5.5); svg.appendChild(c);
}
function lqSet(v) { LQ.val = v; lqDraw(); if (LF.editing) { LF.editing.quadra = v ? { x: +v.x.toFixed(2), y: +v.y.toFixed(2) } : undefined; if (!v) delete LF.editing.quadra; markDirty(act()); qdMap(); } }
$("svg", lq).addEventListener("click", e => lqSet(courtFromSVG(e, $("svg", lq))));
$("#lqClr").addEventListener("click", () => lqSet(null));
$("#lqVid").addEventListener("click", () => { const p = act(); if (!courtAt(p, p.t)) { nvToast("Calibre a quadra primeiro (aba Vídeo e mais › Quadra em perspectiva)."); return; } QD.fromVideo = true; document.body.classList.add("qd-aim"); nvToast("Toque no vídeo, no chão, onde foi o lance."); });
{
  const _sl = saveLance;
  saveLance = function () {
    const p = act(), before = new Set(p.lances), val = LQ.val, ed = LF.editing;
    _sl.apply(this, arguments);
    const nw = p.lances.find(l => !before.has(l)) || (ed && p.lances.includes(ed) ? ed : null);
    if (nw && val) { nw.quadra = { x: +val.x.toFixed(2), y: +val.y.toFixed(2) }; markDirty(p); }
    if (nw) { LQ.val = null; lqDraw(); qdMap(); }
  };
  const _el = editLance;
  editLance = function (l) { _el.apply(this, arguments); LQ.val = l.quadra ? { ...l.quadra } : null; lqDraw(); };
}

/* ---------- mapa dos lances (aba Relatório) ---------- */
const mapSec = mk("div", "qd-map"); mapSec.id = "qdMap";
mapSec.innerHTML = `<div class="qd-map-h"><h3>Mapa dos lances</h3><select class="sel" id="qdMapF" aria-label="Filtrar o mapa"></select><label class="check"><input type="checkbox" id="qdHeat"> Calor</label></div><div class="qd-map-c"></div><p class="note" id="qdMapN"></p>`;
$("#report").after(mapSec);
function qdMap() {
  const p = act(), box = $(".qd-map-c", mapSec); if (!p) return;
  const all = (p.lances || []).filter(l => l.quadra);
  const sel = $("#qdMapF"), decs = [...new Set(all.map(l => l.decision))].sort();
  const cur = QD.mapFilter; sel.innerHTML = `<option value="">Todos os lances</option>` + ["ok", "bad", "doubt", "miss"].map(k => `<option value="ev:${k}">${EVAL[k].label}s</option>`).join("") + decs.map(d => `<option value="d:${esc(d)}">${esc(d)}</option>`).join("");
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : "";
  const ls = all.filter(l => !sel.value || (sel.value.startsWith("ev:") ? l.eval === sel.value.slice(3) : l.decision === sel.value.slice(2)));
  const w = Math.max(240, Math.min(300, box.clientWidth || 290)), k = w / 44, h = Math.round(24 * k);
  box.innerHTML = courtSVG(w);
  const svg = $("svg", box);
  if (QD.mapHeat && ls.length) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d");
    for (const l of ls) { const x = (l.quadra.x + 22) * k, y = (l.quadra.y + 12) * k, R = 5 * k; const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, "rgba(255,80,40,.55)"); gr.addColorStop(1, "rgba(255,80,40,0)"); g.fillStyle = gr; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
    const im = document.createElementNS("http://www.w3.org/2000/svg", "image"); im.setAttribute("href", cv.toDataURL()); im.setAttribute("width", w); im.setAttribute("height", h); svg.appendChild(im);
  }
  for (const l of ls) {
    const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("class", "qd-l"); c.setAttribute("cx", (l.quadra.x + 22) * k); c.setAttribute("cy", (l.quadra.y + 12) * k); c.setAttribute("r", 5);
    c.setAttribute("fill", (EVAL[l.eval] || EVAL.ok).color);
    const t = document.createElementNS("http://www.w3.org/2000/svg", "title"); t.textContent = `${l.decision} · ${(EVAL[l.eval] || EVAL.ok).label} · ${fmtTime(p.progAt(l.t))}`; c.appendChild(t);
    c.addEventListener("click", () => { p.pause(); seekAll(p.progAt(l.t)); });
    svg.appendChild(c);
  }
  $("#qdMapN").textContent = all.length ? `${ls.length} de ${all.length} lances com local. Toque num ponto para ir ao lance.` : "Os lances com local na quadra aparecem aqui. Marque o local no painel de lances (quadrinha abaixo da avaliação).";
}
$("#qdMapF").addEventListener("change", e => { QD.mapFilter = e.target.value; qdMap(); });
$("#qdHeat").addEventListener("change", e => { QD.mapHeat = e.target.checked; qdMap(); });
{ const _rl = renderLances; renderLances = function () { const r = _rl.apply(this, arguments); try { qdMap(); } catch (_) {} return r; }; }
setInterval(() => { if (!$("#qdPick").hidden || !$("#qdOpts").hidden || act().court) qdRender(); }, 700);
qdRender(); qdMap();
// a calibração vai junto com a análise salva e o desfazer
{ const _ser = serialize; serialize = function (p) { const r = _ser(p); if (p.court && p.court.length) r.court = p.court; if (p.courtView) r.courtView = p.courtView; return r; }; }
{ const _ap = applyAnalysis; applyAnalysis = function (p, rec) { p.court = rec && rec.court ? JSON.parse(JSON.stringify(rec.court)) : []; p.courtView = rec && rec.courtView ? { ...rec.courtView } : { lines: true, zones: false }; return _ap.apply(this, arguments); }; }
