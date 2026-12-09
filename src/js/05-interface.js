/* ---------- controle geral ---------- */
const act = () => S.panes[S.active];
const other = () => S.panes[S.active === 0 ? 1 : 0];
const linkedOn = () => S.compare && S.linked && S.panes[0].media && S.panes[1].media;
const mapOther = t => S.active === 0 ? t + S.offset : t - S.offset;

function seekAll(T) { const p = act(); p.seekProg(T); if (linkedOn()) other().seekProg(mapOther(p.T)); }
function stepAll(n) {
  const p = act(); if (!p.media) return;
  p.pause(); p.step(n);
  if (linkedOn()) { other().pause(); other().seekProg(mapOther(p.T)); }
}
function togglePlay() {
  const p = act(); if (!p.media) return;
  if (p.playing) { p.pause(); if (linkedOn()) other().pause(); return; }
  finishTraj(); p.play();
  if (linkedOn()) { other().seekProg(mapOther(p.T)); other().play(); }
}
function setActive(i) {
  if (S.active === i) return;
  S.active = i;
  S.panes.forEach(p => p.el.classList.toggle("active", p.idx === i));
  refreshAll();
}
function setTool(id) {
  finishTraj();
  S.panes.forEach(p => { if (p.pending && p.pending.type === "poly") p.finishPoly(); p.pending = null; });
  S.tool = id;
  document.querySelectorAll(".tool").forEach(b => b.classList.toggle("on", b.dataset.tool === id));
  S.panes.forEach(p => { p.canvas.style.cursor = id === "select" ? "default" : id === "text" ? "text" : "crosshair"; });
  $("#hint").innerHTML = HINT[id];
}
function onAnnChanged(p) { markDirty(p); if (p === act()) { renderSide(); renderMarks(); } }
function onPaneChanged(p) { p.refreshTag(); if (p === act()) refreshAll(); updateLinkTags(); }
function refreshAll() {
  updUndo(); renderSide(); renderMarks(); renderFps(); updateZone(); updateZoom(); renderMatch(); renderLances(); renderSlow(); renderZooms(); renderAnalysis(); renderTray(); renderLibrary(); renderFrameState(); }

/* ---------- interface: ferramentas ---------- */
const toolsEl = $("#tools");
for (const [id, nm] of TOOLS) {
  const b = document.createElement("button");
  b.className = "tool"; b.dataset.tool = id; b.title = HINT[id].replace(/<[^>]+>/g, "");
  b.innerHTML = ICON[id] + `<span>${nm}</span>`;
  b.addEventListener("click", () => setTool(id));
  toolsEl.appendChild(b);
}
toolsEl.appendChild(document.createElement("hr"));
const swWrap = document.createElement("div"); swWrap.className = "swatches";
for (const c of COLORS) {
  const b = document.createElement("button"); b.className = "sw" + (c === S.color ? " on" : ""); b.style.background = c;
  b.title = "Cor"; b.setAttribute("aria-label", "Cor " + c);
  b.addEventListener("click", () => { S.color = c; swWrap.querySelectorAll(".sw").forEach(x => x.classList.toggle("on", x === b)); });
  swWrap.appendChild(b);
}
toolsEl.appendChild(swWrap);
const wsel = document.createElement("select"); wsel.className = "wsel"; wsel.id = "widthSel"; wsel.title = "Espessura do traço";
[2, 3, 5, 8].forEach(w => { const o = document.createElement("option"); o.value = w; o.textContent = w + " px"; if (w === 3) o.selected = true; wsel.appendChild(o); });
wsel.addEventListener("change", () => S.width = +wsel.value);
toolsEl.appendChild(wsel);
const asel = document.createElement("select"); asel.className = "wsel"; asel.id = "alphaSel"; asel.title = "Opacidade das áreas preenchidas"; asel.setAttribute("aria-label", "Opacidade das áreas");
[0.15, 0.25, 0.35, 0.5, 0.65, 0.8].forEach(v => { const o = document.createElement("option"); o.value = v; o.textContent = Math.round(v * 100) + "%"; if (v === 0.35) o.selected = true; asel.appendChild(o); });
asel.addEventListener("change", () => { S.alpha = +asel.value; const p = act(); if (p.sel && AREA.has(p.sel.type)) { p.sel.alpha = S.alpha; onAnnChanged(p); } });
toolsEl.appendChild(asel);
const bsel = document.createElement("select"); bsel.className = "wsel"; bsel.id = "blurSel"; bsel.title = "Tipo de desfoque (ferramenta Desfoque)"; bsel.setAttribute("aria-label", "Tipo de desfoque");
[["blur", "Desfoque"], ["pixel", "Pixelado"]].forEach(([v, n]) => { const o = document.createElement("option"); o.value = v; o.textContent = n; bsel.appendChild(o); });
S.blurMode = "blur";
bsel.addEventListener("change", () => { S.blurMode = bsel.value; const p = act(); if (p.sel && p.sel.type === "blur") { p.sel.mode = S.blurMode; onAnnChanged(p); } });
toolsEl.appendChild(bsel);

/* ---------- interface: painéis ---------- */
const stage = $("#stage");
S.panes = [new Pane(0), new Pane(1)];
S.panes.forEach(p => stage.appendChild(p.el));
S.panes[1].el.hidden = true;
S.panes[0].el.classList.add("active");
S.panes[1].refreshTag();

/* ---------- interface: transporte ---------- */
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
const bPlay = $("#bPlay"), seekEl = $("#seek"), tcTime = $("#tcTime"), tcFrame = $("#tcFrame");
bPlay.innerHTML = PLAY;
bPlay.addEventListener("click", togglePlay);
$("#bBack1").addEventListener("click", () => stepAll(-1));
$("#bFwd1").addEventListener("click", () => stepAll(1));
$("#bBack10").addEventListener("click", () => stepAll(-10));
$("#bFwd10").addEventListener("click", () => stepAll(10));
$("#bStart").addEventListener("click", () => { const p = act(); p.pause(); if (linkedOn()) other().pause(); seekAll(0); });
$("#bEnd").addEventListener("click", () => { const p = act(); if (!p.media) return; p.pause(); if (linkedOn()) other().pause(); seekAll(p.dur - 1e-3); });
seekEl.addEventListener("pointerdown", () => { S.scrubbing = true; act().pause(); if (linkedOn()) other().pause(); });
seekEl.addEventListener("input", () => { S.scrubbing = true; seekAll(+seekEl.value); });
const endScrub = () => { S.scrubbing = false; };
seekEl.addEventListener("pointerup", endScrub); seekEl.addEventListener("change", endScrub);

$("#rate").addEventListener("change", e => { S.rate = +e.target.value; S.panes.forEach(p => { if (p.playing) p.startPiece(performance.now()); }); });
const fpsSel = $("#fpsSel");
function renderFps() {
  const p = act();
  const auto = p.fpsDetected || (p.media && p.media.fps) || null;
  const opts = [["auto", auto ? `${fmt(auto, auto % 1 ? 2 : 0)} qps · auto` : "30 qps · auto"], ...[24, 25, 30, 50, 60, 120, 240].map(v => [String(v), v + " qps"])];
  fpsSel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
  fpsSel.value = p.fpsManual ? String(p.fpsManual) : "auto";
}
fpsSel.addEventListener("change", () => { const p = act(); p.fpsManual = fpsSel.value === "auto" ? null : +fpsSel.value; renderSide(); });

$("#bIn").addEventListener("click", () => setIn());
$("#bOut").addEventListener("click", () => setOut());
$("#bLoop").addEventListener("click", () => toggleLoop());
$("#bSlowZone").addEventListener("click", () => {
  const p = act(), hint = $("#hint");
  if (!p.media) return;
  const rg = zoneRange(p);
  if (!rg) {
    hint.innerHTML = "<b>Câmera lenta no trecho:</b> pare no começo do trecho e toque em <b>|←</b> (início), vá até o fim e toque em <b>→|</b> (fim). Depois toque em ✓ em Lento. Ou pare a agulha dentro de um trecho que já tem câmera lenta, zoom, congelamento ou repetição: ele é usado sem marcar de novo.";
    return;
  }
  const z = { id: uid++, from: p.srcAt(rg.from), to: p.srcAt(rg.to), rate: +$("#zRate").value };
  if (z.to - z.from < 1 / p.fps) { hint.innerHTML = "<b>Câmera lenta:</b> o trecho marcado está dentro de um congelamento. Marque um trecho em que o vídeo anda."; return; }
  p.lastZone = { from: rg.from, to: rg.to };
  p.inPt = p.outPt = null; p.loop = false;
  editSeq(p, () => { p.slow = p.slow.filter(y => y.to <= z.from || y.from >= z.to); p.slow.push(z); });
  updateZone();
  hint.innerHTML = `<b>Pronto:</b> de ${fmtTime(z.from)} a ${fmtTime(z.to)} o vídeo toca em ${rateTxt(z.rate)}; o resto em ${S.rate === 1 ? "velocidade normal" : rateTxt(S.rate)}.` +
    (S.rate !== 1 ? " Para o resto tocar normal, coloque a velocidade geral em 1×." : "") + " O trecho aparece em azul na linha do tempo.";
});
function zoneRange(p, opt) {
  if (p.inPt != null && p.outPt != null) return { from: p.inPt, to: p.outPt, label: "Início/Fim" };
  return cursorZone(p, opt);
}
/* trecho sob a agulha: o menor entre o último trecho usado, câmera lenta, congelamento, passagem de repetição e zoom */
function cursorZone(p, opt) {
  if (!p.media || p.inPt != null || p.outPt != null) return null;
  const T = p.T, e = 1e-6, mn = 1 / p.fps, C = [];
  const add = (a, b, label) => { if (b - a >= mn - e && T >= a - e && T <= b + e) C.push({ from: a, to: b, label }); };
  if (p.lastZone) add(p.lastZone.from, p.lastZone.to, "último trecho");
  const SP = p.seq().pieces;
  for (const z of p.slow) {
    let cur = null;
    for (const q of SP) {
      if (q.type === "hold") continue;
      if (q.slow === z && cur && cur.rep === q.rep && cur.pass === q.pass) { cur.b = q.T1; continue; }
      if (cur) { add(cur.a, cur.b, "câmera lenta " + rateTxt(z.rate)); cur = null; }
      if (q.slow === z) cur = { a: q.T0, b: q.T1, rep: q.rep, pass: q.pass };
    }
    if (cur) add(cur.a, cur.b, "câmera lenta " + rateTxt(z.rate));
  }
  for (const q of SP) if (q.type === "hold") add(q.T0, q.T1, "congelamento");
  if (!(opt && opt.noRep)) for (const r of p.reps) { const PR = passRanges(p, r); if (PR) PR.forEach(([a, b], k) => add(a, b, `repetição ${k + 1}/${r.times}`)); }
  p.zooms.forEach((z, i) => add(z.from, z.to, `zoom ${i + 1}`));
  if (!C.length) return null;
  C.sort((x, y) => (x.to - x.from) - (y.to - y.from));
  return C[0];
}
$("#bZoomZone").addEventListener("click", () => {
  const p = act(), hint = $("#hint");
  if (!p.media) return;
  const d = p.dur;
  const rg = zoneRange(p);
  if (!rg) { hint.innerHTML = "<b>Zoom:</b> marque o trecho com <b>|←</b> e <b>→|</b> (início e fim), ajuste o zoom, arraste o vídeo com Mover para enquadrar e toque em ✓. Cada trecho vira uma camada de zoom. Ou pare a agulha dentro de um trecho que já tem câmera lenta, zoom, congelamento ou repetição: ele é usado sem marcar de novo."; return; }
  const fr = p.frameView();
  if (Math.abs(p.view.zoom - fr.zoom) < 0.005 && Math.abs(p.view.cx - fr.cx) < 1 && Math.abs(p.view.cy - fr.cy) < 1) { hint.innerHTML = `<b>Zoom (${fmtTime(rg.from)} → ${fmtTime(rg.to)}):</b> aumente o zoom (botão +, roda do mouse ou digite a porcentagem) e arraste o vídeo com Mover para enquadrar. Depois toque em ✓.`; return; }
  const view = { ...p.view };
  const z = { id: uid++, from: rg.from, to: rg.to, view };
  p.zooms.push(z);
  p.lastZone = { from: z.from, to: z.to };
  p.inPt = p.outPt = null; p.loop = false;
  const m = p.media;
  p.baseView = null;
  p.view = { ...view }; p.zz = z; p.viewTarget = null;
  p.pause(); if (linkedOn()) other().pause();
  seekAll(z.from + 0.5 / p.fps);
  S.zoomOn = true; $("#zOn").checked = true;
  updateZone(); updateZoom(); markDirty(p); renderZooms(); renderMarks();
  hint.innerHTML = `<b>Pronto:</b> de ${fmtTime(z.from)} a ${fmtTime(z.to)} fica a camada Zoom ${p.zooms.length} (${Math.round(z.view.zoom * 100)}%). Onde camadas de zoom se sobrepõem, vale a que está mais acima no painel Camadas; use ▲ ▼ para mudar a ordem.`;
});
$("#zOn").addEventListener("change", e => { S.zoomOn = e.target.checked; });
function renderZooms() {
  renderLayers();
  const p = act(), list = $("#zoomList"); list.innerHTML = "";
  if (!p.zooms.length) { list.innerHTML = `<li class="note">Nenhum trecho com zoom.</li>`; return; }
  for (const z of p.zooms.slice().sort((a, b) => a.from - b.from)) {
    const li = document.createElement("li"); li.className = "ann";
    li.innerHTML = `<span class="dot" style="background:#c58bff"></span>
      <span class="nm">Zoom ${p.zooms.indexOf(z) + 1} · ${Math.round(z.view.zoom * 100)}%${z.keys && z.keys.length ? ` · ${z.keys.length} ponto${z.keys.length > 1 ? "s" : ""}-chave` : ""}<span class="val">${fmt(z.to - z.from, 2)} s</span></span>
      <span class="acts"></span>
      <span class="when">${fmtTime(z.from)} → ${fmtTime(z.to)}</span>`;
    const x = document.createElement("button"); x.className = "mini"; x.textContent = "×"; x.title = "Excluir trecho com zoom"; x.setAttribute("aria-label", "Excluir trecho com zoom");
    x.addEventListener("click", e => { e.stopPropagation(); p.zooms = p.zooms.filter(y => y !== z); if (p.zz === z) { p.zz = null; p.viewTarget = p.frameView() || { zoom: 1, cx: p.media.width / 2, cy: p.media.height / 2 }; p.baseView = null; } markDirty(p); renderZooms(); renderMarks(); });
    $(".acts", li).append(x);
    li.addEventListener("click", () => { p.pause(); seekAll(z.from + 0.5 / p.fps); });
    list.appendChild(li);
  }
}
$("#bZoneClr").addEventListener("click", () => { const p = act(); p.inPt = p.outPt = null; p.zz = null; p.viewTarget = null; updateZone(); });
function setIn() { const p = act(); if (!p.media) return; p.lastZone = null; p.inPt = p.T; if (p.outPt != null && p.outPt <= p.inPt) p.outPt = null; updateZone(); }
function setOut() { const p = act(); if (!p.media) return; p.lastZone = null; p.outPt = p.T; if (p.inPt != null && p.inPt >= p.outPt) p.inPt = null; updateZone(); }
function toggleLoop() { const p = act(); p.loop = !p.loop; updateZone(); }
function updateZone() {
  const p = act();
  $("#bLoop").classList.toggle("on", p.loop);
  $("#bIn").classList.toggle("on", p.inPt != null);
  $("#bOut").classList.toggle("on", p.outPt != null);
  const has = p.inPt != null || p.outPt != null;
  $("#bZoneClr").hidden = !has;
  const cz = !has ? cursorZone(p) : null;
  if (has && p.media) {
    const lo = p.inPt ?? 0, hi = p.outPt ?? p.dur;
    $("#zoneInfo").textContent = `Zona ${fmtTime(lo)} → ${fmtTime(hi)} · ${fmt(hi - lo, 3)} s`;
  } else if (cz) {
    $("#zoneInfo").textContent = `Trecho sob a agulha (${cz.label}): ${fmtTime(cz.from)} → ${fmtTime(cz.to)}`;
    $("#zoneInfo").title = "Lento, Zoom, Congelar e Repetir usam esse trecho enquanto Início e Fim estiverem vazios";
  } else $("#zoneInfo").textContent = "";
  LY.czKey = cz ? cz.from + "|" + cz.to : "";
  renderMarks();
}

const zPct = $("#zPct");
function updateZoom() { if (document.activeElement !== zPct) zPct.value = Math.round(act().view.zoom * 100); }
function zoomTo(pct) { const p = act(); if (!p.media) return; p.setZoom(clamp(pct, 100, 800) / 100, p.cw / 2, p.ch / 2, { x: p.view.cx, y: p.view.cy }); }
function zoomStep(d) { zoomTo(Math.round(act().view.zoom * 100) + d); }
zPct.addEventListener("change", () => { const v = parseInt(zPct.value, 10); zoomTo(isFinite(v) ? v : 100); zPct.value = Math.round(act().view.zoom * 100); act().flushZoomEdit(); });
zPct.addEventListener("keydown", e => {
  if (e.key === "Enter") { zPct.blur(); }
  if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); zoomStep((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1)); zPct.value = Math.round(act().view.zoom * 100); act().flushZoomEdit(); }
  e.stopPropagation();
});
function holdRepeat(btn, d) {
  let t1 = null, t2 = null;
  const stop = () => { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; act().flushZoomEdit(); };
  btn.addEventListener("pointerdown", e => {
    e.preventDefault(); zoomStep(d);
    t1 = setTimeout(() => { t2 = setInterval(() => zoomStep(d), 35); }, 380);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoomStep(d); act().flushZoomEdit(); } });
}
holdRepeat($("#zIn"), 1); holdRepeat($("#zOut"), -1);

/* comparar e vincular */
$("#compareBtn").addEventListener("click", () => {
  S.compare = !S.compare;
  $("#compareBtn").classList.toggle("on", S.compare);
  stage.dataset.compare = S.compare;
  S.panes[1].el.hidden = !S.compare;
  $("#bLink").hidden = !S.compare;
  if (!S.compare) { S.linked = false; S.panes[1].pause(); setActive(0); }
  else setActive(1);
  updateLinkTags();
});
$("#bLink").addEventListener("click", () => {
  if (!S.linked && !(S.panes[0].media && S.panes[1].media)) { $("#hint").innerHTML = "<b>Vincular:</b> abra um vídeo em cada painel primeiro."; return; }
  S.linked = !S.linked;
  if (S.linked) { S.offset = S.panes[1].t - S.panes[0].t; S.panes.forEach(p => p.pause()); }
  updateLinkTags();
});
function updateLinkTags() {
  const on = S.compare && S.linked;
  $("#bLink").classList.toggle("on", on);
  $("#linkTxt").textContent = on ? "A e B vinculados" : "Vincular A e B";
  const t = S.panes[1].tagOff;
  t.hidden = !on;
  if (on) t.textContent = "Δ " + (S.offset >= 0 ? "+" : "−") + fmt(Math.abs(S.offset), 3) + " s";
  S.panes[0].tagOff.hidden = true;
}

/* captura */
let lastShot = null;
$("#bShot").addEventListener("click", () => {
  const p = act(), m = p.media; if (!m) return;
  const c = document.createElement("canvas"); c.width = m.width; c.height = m.height;
  const ctx = c.getContext("2d");
  m.drawTo(ctx, 0, 0, m.width, m.height);
  p.drawAnnotations(ctx, { s: 1, ox: 0, oy: 0, ui: Math.max(1, m.width / 900) }, p.t);
  try { $("#shotImg").src = c.toDataURL("image/png"); } catch (_) { return; }
  lastShot = c; $("#shotMsg").textContent = ""; $("#shotModal").hidden = false;
});
$("#shotClose").addEventListener("click", () => { $("#shotModal").hidden = true; });
$("#shotModal").addEventListener("click", e => { if (e.target.id === "shotModal") $("#shotModal").hidden = true; });
$("#shotCopy").addEventListener("click", () => {
  const msg = $("#shotMsg");
  try {
    const blob = new Promise(res => lastShot.toBlob(res, "image/png"));
    navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
      .then(() => { msg.textContent = "Imagem copiada. Cole onde quiser com ⌘V."; })
      .catch(() => { msg.textContent = "Não foi possível copiar aqui. Use o botão direito na imagem para salvá-la."; });
  } catch (_) { msg.textContent = "Não foi possível copiar aqui. Use o botão direito na imagem para salvá-la."; }
});

$("#shotSave").addEventListener("click", () => {
  const msg = $("#shotMsg");
  if (!lastShot) return;
  lastShot.toBlob(async blob => {
    const dl = await getDownloads();
    if (!dl) { msg.textContent = "Salvar não está disponível nesta visualização. Clique com o botão direito na imagem e escolha “Salvar imagem como…”."; return; }
    const p = act();
    try { await dl.save({ filename: safeName(`${p.title || "quadro"} ${fmtTime(p.t).replace(/[:,]/g, "-")}`) + ".png", data: blob }); msg.textContent = "Imagem salva."; }
    catch (e) { msg.textContent = e && e.code === "declined" ? "Salvamento cancelado." : "Não foi possível salvar. Clique com o botão direito na imagem e escolha “Salvar imagem como…”."; }
  }, "image/png");
});

/* tema */
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
function applyTheme(t) {
  const light = t === "light";
  if (light) document.documentElement.setAttribute("data-app-theme", "light"); else document.documentElement.removeAttribute("data-app-theme");
  const b = $("#themeBtn");
  b.innerHTML = light ? MOON : SUN;
  b.setAttribute("aria-label", light ? "Mudar para o tema escuro" : "Mudar para o tema claro");
  b.title = light ? "Tema escuro" : "Tema claro";
}
let theme = "dark";
try { theme = localStorage.getItem("quadroaquadro.tema") || "dark"; } catch (_) {}
applyTheme(theme);
$("#themeBtn").addEventListener("click", () => {
  theme = theme === "light" ? "dark" : "light";
  applyTheme(theme);
  try { localStorage.setItem("quadroaquadro.tema", theme); } catch (_) {}
});

/* topo */
$("#openBtn").addEventListener("click", () => { if ($("#app").dataset.ws === "library") $("#libFile").click(); else act().fileIn.click(); });
$("#sampleBtn").addEventListener("click", () => act().loadSample());
$("#calibBtn").addEventListener("click", () => setTool("calib"));
$("#undoBtn").addEventListener("click", undo);
$("#bUndo").addEventListener("click", histUndo);
$("#bRedo").addEventListener("click", histRedo);
function undo() { const p = act(); const a = p.ann[p.ann.length - 1]; if (a) p.remove(a); }
let clearArmed = null;
$("#clearBtn").addEventListener("click", e => {
  const b = e.currentTarget, p = act();
  if (!p.ann.length) return;
  if (!clearArmed) {
    b.textContent = "Confirmar limpeza"; b.classList.add("danger");
    clearArmed = setTimeout(() => { clearArmed = null; b.textContent = "Limpar tudo"; b.classList.remove("danger"); }, 3000);
    return;
  }
  clearTimeout(clearArmed); clearArmed = null; b.textContent = "Limpar tudo"; b.classList.remove("danger");
  S.traj = null; p.ann = []; onAnnChanged(p);
});
$("#fadeSel").addEventListener("change", e => { S.newDur = e.target.value === "inf" ? Infinity : +e.target.value; });
$("#stepSel").addEventListener("change", e => { S.trajStep = +e.target.value; });

/* ---------- painel lateral ---------- */
function annValue(p, a) {
  switch (a.type) {
    case "angle": return fmt(p.angleOf(a), 1) + "°";
    case "measure": return p.measureText(a);
    case "calib": return fmt(a.meters, 2) + " m";
    case "trajectory": { const s = p.trajStats(a); return `${a.pts.length} pts · máx ${p.speedText(s.max)}`; }
    case "chrono": return a.t2 == null ? "contando" : fmt(a.t2 - a.t, 3) + " s";
    case "text": return a.text;
    case "area": case "poly": {
      const px2 = a.type === "area" ? Math.PI * dist(a.pts[0], a.pts[1]) ** 2 : polyArea(a.pts), ppm = p.ppm();
      return (ppm ? fmt(px2 / ppm / ppm, 2) + " m²" : Math.round(px2) + " px²") + " · " + Math.round((a.alpha ?? 0.35) * 100) + "%";
    }
    default: return "";
  }
}
function renderSide() {
  renderLayers();
  const p = act(), m = p.media;
  $("#paneLetter").textContent = S.compare ? p.letter : "";
  const info = $("#vidInfo");
  if (!m) info.innerHTML = `<dt>Arquivo</dt><dd>nenhum</dd>`;
  else info.innerHTML = `
    <dt>Arquivo</dt><dd>${esc(p.name)}${m.clips && m.clips.length > 1 ? ` + ${m.clips.length - 1}` : ""}</dd>
    <dt>Resolução</dt><dd>${m.width}×${m.height}</dd>
    <dt>Duração</dt><dd>${fmtTime(m.duration)}${p.dur && Math.abs(p.dur - m.duration) > 0.01 ? ` · sequência ${fmtTime(p.dur)}` : ""}</dd>
    <dt>Quadros</dt><dd>${p.total} a ${fmt(p.fps, p.fps % 1 ? 2 : 0)} qps</dd>`;
  renderClipList(p);
  const ppm = p.ppm(), cn = $("#calibNote");
  if (ppm) { cn.className = "note ok"; cn.textContent = `1 m = ${fmt(ppm, 1)} px. Distâncias e velocidades em metros valem para o mesmo plano da referência.`; }
  else { cn.className = "note"; cn.textContent = "Sem calibração. As medidas aparecem em pixels. Trace uma linha sobre algo de tamanho conhecido para medir em metros."; }
  $("#annCount").textContent = p.ann.length ? p.ann.length : "";
  const list = $("#annList"); list.innerHTML = "";
  if (!p.ann.length) { list.innerHTML = `<li class="note">Nenhuma anotação neste vídeo. Escolha uma ferramenta à esquerda e desenhe sobre a imagem.</li>`; return; }
  for (const a of p.ann) {
    const li = document.createElement("li"); li.className = "ann";
    li.innerHTML = `<span class="dot" style="background:${a.color}"></span>
      <span class="nm">${TYPE_NAME[a.type]}<span class="val">${esc(annValue(p, a))}</span></span>
      <span class="acts"></span>
      <span class="when">${a.type === "calib" ? "sempre visível" : (ensureRange(p, a), fmtTime(a.t0) + " → " + fmtTime(a.t1))}</span>`;
    const acts = $(".acts", li);
    if (a.type === "chrono" && a.t2 == null) {
      const s = document.createElement("button"); s.className = "mini"; s.textContent = "Parar aqui";
      s.addEventListener("click", ev => { ev.stopPropagation(); a.t2 = Math.max(p.t, a.t); onAnnChanged(p); });
      acts.appendChild(s);
    }
    const x = document.createElement("button"); x.className = "mini"; x.textContent = "×"; x.title = "Excluir"; x.setAttribute("aria-label", "Excluir " + TYPE_NAME[a.type]);
    x.addEventListener("click", ev => { ev.stopPropagation(); p.remove(a); });
    acts.appendChild(x);
    li.addEventListener("click", () => { p.pause(); if (linkedOn()) other().pause(); seekAll(a.t0 ?? p.progAt(a.t)); });
    list.appendChild(li);
  }
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function renderMarks() {
  const p = act(), m = p.media, wrap = $("#marks"); wrap.innerHTML = "";
  if (!m || !m.duration) return;
  const D = p.dur || 1, pct = t => clamp(t / D * 100, 0, 100) + "%";
  const seg = (cls, a, b, title) => { const e = document.createElement("div"); e.className = cls; e.style.left = pct(a); e.style.width = `calc(${pct(b)} - ${pct(a)})`; if (title) e.title = title; wrap.appendChild(e); };
  if (p.inPt != null || p.outPt != null) seg("zone", p.inPt ?? 0, p.outPt ?? D);
  else { const cz = cursorZone(p); if (cz) seg("czone", cz.from, cz.to, "Trecho sob a agulha: " + cz.label); }
  for (const pc of p.seq().pieces) {
    if (pc.type === "hold") seg("fzz", pc.T0, pc.T1, "Congelado " + fmt(pc.dur, 1) + " s");
    else if (pc.rep && pc.pass > 0) seg("rpz", pc.T0, pc.T1, `Repetição ${pc.pass + 1}/${pc.rep.times}`);
    if (pc.type === "play" && pc.slow) seg("sz", pc.T0, pc.T1, "Lento " + rateTxt(pc.rate));
  }
  for (const a of p.ann) {
    if (a.type === "calib") continue;
    ensureRange(p, a);
    const k = document.createElement("div"); k.className = "kf"; k.style.left = pct(a.t0); k.style.background = a.color;
    wrap.appendChild(k);
  }
  for (const z of p.zooms) seg("zz", z.from, z.to);
  if (S.showBanner) for (const l of p.lances) { const [a, b] = lanceRange(l); const e = document.createElement("div"); e.className = "bxz"; e.style.left = pct(a); e.style.width = `calc(${pct(b)} - ${pct(a)})`; e.style.background = (EVAL[l.eval] || EVAL.ok).color; e.title = "Caixa · " + l.decision; wrap.appendChild(e);
    for (const c of l.copies || []) { const e2 = e.cloneNode(); e2.style.left = pct(c.from); e2.style.width = `calc(${pct(c.to)} - ${pct(c.from)})`; e2.title = "Caixa · " + l.decision + " (repetição)"; wrap.appendChild(e2); } }
  for (const l of p.lances) {
    const k = document.createElement("div"); k.className = "lm"; k.style.left = pct(p.progAt(l.t)); k.style.background = (EVAL[l.eval] || EVAL.ok).color;
    wrap.appendChild(k);
  }
}

/* ---------- capacidades da página ---------- */
let dlPromise = null;
function getDownloads() {
  if (!dlPromise) dlPromise = (window.claude && window.claude.use) ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
  return dlPromise;
}
function safeName(s) { return (String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 90)) || "analise"; }
function hhmm(ts) { const d = new Date(ts); return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
