/* ---------- camadas ---------- */
const LY = { open: true, win: 0, magnet: true, w0: 0, w1: 1, W: 1, key: "", drag: null, items: [], rows: [], selObj: undefined, ph: null, snap: null };
try { const v = localStorage.getItem("quadroaquadro.camadas"); if (v === "0") LY.open = false; } catch (_) {}
const g0 = it => it.kind === "ann" ? it.obj.t0 : it.kind === "lance" ? lanceRange(it.obj)[0] : it.kind === "slow" ? it.a : it.obj.from;
const g1 = it => it.kind === "ann" ? it.obj.t1 : it.kind === "lance" ? lanceRange(it.obj)[1] : it.kind === "slow" ? it.b : it.obj.to;
function s01(it, a, b) {
  if (it.kind === "ann") { it.obj.t0 = a; it.obj.t1 = b; }
  else if (it.kind === "lance") { it.obj.b0 = a; it.obj.b1 = b; }
  else if (it.kind === "slow") {
    const d = LY.drag, p = act(); if (!d || !d.snap) return;
    for (const [o, k, v] of d.snap.refs) o[k] = v;
    it.obj.from = srcAtSeq(d.snap.sq, a); it.obj.to = Math.max(it.obj.from + 1 / p.fps, srcAtSeq(d.snap.sq, b));
    remapFrom(p, d.snap); it.a = a; it.b = b;
  }
  else {
    const z = it.obj, d = LY.drag;
    if (it.kind === "zoom" && z.keys && z.keys.length && d && d.part === "move") { if (!d.k0) d.k0 = z.keys.map(k => k.t); z.keys.forEach((k, i) => { k.t = d.k0[i] + (a - d.a); }); }
    it.obj.from = a; it.obj.to = b;
  }
}
function lyItems(p) {
  const items = [];
  for (const l of p.lances) {
    lanceRange(l); const col = (EVAL[l.eval] || EVAL.ok).color, lb = "Caixa · " + l.decision + " (" + (EVAL[l.eval] || EVAL.ok).label.toLowerCase() + ")";
    items.push({ kind: "lance", obj: l, color: col, label: lb });
    for (const c of l.copies || []) items.push({ kind: "lcopy", obj: c, lance: l, color: col, label: lb + " · repetição" });
  }
  const SP = p.seq().pieces;
  for (const z of p.slow) {
    // um trecho lento pode aparecer em vários pedaços: junta os que só têm congelamentos no meio e separa cada passagem de repetição
    const runs = []; let cur = null;
    SP.forEach(q => {
      if (q.type === "hold") return;
      if (q.slow === z && cur && cur.rep === q.rep && cur.pass === q.pass) { cur.b = q.T1; return; }
      if (q.slow === z) { cur = { a: q.T0, b: q.T1, rep: q.rep, pass: q.pass }; runs.push(cur); }
      else cur = null;
    });
    runs.forEach((r, i) => items.push({ kind: "slow", obj: z, color: "#3fd7ff", label: "Câmera lenta " + rateTxt(z.rate) + (runs.length > 1 ? (r.rep && r.pass > 0 ? " · repetição " + (r.pass + 1) : " · parte " + (i + 1)) : ""), a: r.a, b: r.b }));
  }
  for (let i = p.zooms.length - 1; i >= 0; i--) { const z = p.zooms[i]; items.push({ kind: "zoom", obj: z, color: "#c58bff", label: "Zoom " + (i + 1) + " · " + Math.round(z.view.zoom * 100) + "%" }); }
  for (const a of p.ann) {
    if (a.type === "calib") continue;
    ensureRange(p, a);
    const v = annValue(p, a);
    items.push({ kind: "ann", obj: a, color: a.color, label: TYPE_NAME[a.type] + (v ? " · " + v : "") });
  }
  return items;
}
function mk(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }
function renderLayers() {
  const box = $("#layers");
  box.hidden = !LY.open; $("#bLayers").classList.toggle("on", LY.open);
  if (!LY.open || LY.drag) return;
  const p = act(), grid = $("#lyGrid");
  if (p.media && LY.winFor !== p.media) { LY.winFor = p.media; lySetWin(p.dur > 60 ? 20 : 0); }
  grid.innerHTML = ""; LY.rows = []; LY.selObj = undefined;
  LY.items = p.media ? lyItems(p) : [];
  const hl = mk("div", "ly-lab head"); hl.textContent = "Objetos (" + LY.items.length + ")";
  const ruler = mk("div", "ly-ruler"); ruler.id = "lyRuler";
  ruler.addEventListener("pointerdown", e => lyScrubStart(e, ruler));
  grid.append(hl, ruler);
  if (p.media) {
    const vl = mk("div", "ly-lab vlab");
    vl.innerHTML = `<span class="dot" style="background:var(--muted)"></span><span class="nm">Vídeo</span>`;
    vl.title = "Arraste as pontas para cortar o início e o fim. Use a tesoura para dividir e excluir partes.";
    const vt = mk("div", "ly-vt"); vt.id = "lyVT";
    vt.addEventListener("pointerdown", e => { if (e.target === vt) lyScrubStart(e, vt); });
    vt.addEventListener("dragover", e => { e.preventDefault(); vt.classList.add("drop"); });
    vt.addEventListener("dragleave", () => vt.classList.remove("drop"));
    vt.addEventListener("drop", e => {
      e.preventDefault(); e.stopPropagation(); vt.classList.remove("drop");
      const lid = e.dataTransfer.getData("text/x-hr-lib"), T = lyPointerT(e);
      const files = lid ? LIB.filter(x => String(x.id) === lid).map(x => x.file) : [...e.dataTransfer.files];
      if (files.length) addClipsAt(act(), files, T);
    });
    grid.append(vl, vt);
    LY.vt = vt;
    // faixa do áudio: volume e apitos
    const al = mk("div", "ly-lab alab");
    al.innerHTML = `<span class="dot" style="background:#ff9f43"></span><span class="nm">Áudio</span><span class="au-n" id="auN"></span><button class="x au-prev" type="button" title="Apito anterior ([)" aria-label="Apito anterior">◀</button><button class="x au-next" type="button" title="Próximo apito (])" aria-label="Próximo apito">▶</button>`;
    al.title = "Volume do som. Os trechos laranja são prováveis apitos: clique num deles (ou use ◀ ▶) para ir até lá.";
    const at = mk("div", "ly-at"); at.id = "lyAT";
    const cv = mk("canvas"); at.appendChild(cv);
    at.addEventListener("pointerdown", e => { const w = auHit(e); if (w != null) { seekAll(Math.max(0, w - 0.3)); return; } lyScrubStart(e, at); });
    at.addEventListener("pointermove", e => { at.style.cursor = auHit(e) != null ? "pointer" : ""; });
    $(".au-prev", al).addEventListener("click", () => auJump(-1));
    $(".au-next", al).addEventListener("click", () => auJump(1));
    grid.append(al, at);
    LY.at = at; auEnsure(p); LY.auKey = "";
  } else { LY.vt = null; LY.at = null; }
  LY.items.forEach((it, i) => {
    const l = mk("div", "ly-lab");
    l.innerHTML = `<span class="dot"></span><span class="nm"></span>${it.kind === "zoom" ? `<button class="x up" type="button" title="Subir (passa a valer sobre as de baixo)" aria-label="Subir camada">▲</button><button class="x dn" type="button" title="Descer" aria-label="Descer camada">▼</button>` : ""}<button class="x del" type="button" title="${it.kind === "lance" ? "Excluir o lance (sai também da lista de eventos)" : it.kind === "lcopy" ? "Excluir só esta cópia da caixa" : "Excluir"}" aria-label="Excluir">×</button>`;
    $(".dot", l).style.background = it.color; $(".nm", l).textContent = it.label; l.title = it.label;
    const trk = mk("div", "ly-trk" + (i % 2 ? " alt" : ""));
    const bar = mk("div", "ly-b"); bar.style.setProperty("--c", it.color);
    bar.innerHTML = `<i class="s" title="Arraste para mudar o início"></i><span class="ly-dur"></span><i class="e" title="Arraste para aumentar ou diminuir a duração"></i>`;
    trk.appendChild(bar); grid.append(l, trk);
    const r = { it, l, trk, bar }; LY.rows.push(r);
    l.addEventListener("click", e => { if (e.target.closest(".x")) return; lySelect(it, true); });
    $(".del", l).addEventListener("click", e => { e.stopPropagation(); lyDelete(it); });
    if (it.kind === "zoom") {
      const mv = d => e => {
        e.stopPropagation();
        const p2 = act(), a = p2.zooms, i2 = a.indexOf(it.obj), j2 = i2 + d;
        if (j2 < 0 || j2 >= a.length) return;
        [a[i2], a[j2]] = [a[j2], a[i2]];
        p2.zz = null; markDirty(p2); renderZooms(); renderMarks();
      };
      $(".up", l).addEventListener("click", mv(1)); $(".dn", l).addEventListener("click", mv(-1));
    }
    trk.addEventListener("pointerdown", e => { if (e.target === trk) lyScrubStart(e, trk); });
    bar.addEventListener("pointerdown", e => lyStart(e, r, e.target.classList.contains("s") ? "start" : e.target.classList.contains("e") ? "end" : "move"));
  });
  if (!LY.items.length) {
    const e = mk("div", "ly-empty note");
    e.textContent = p.media ? "Nenhum objeto ainda. Desenhe sobre o vídeo ou crie trechos de câmera lenta e zoom: cada um ganha uma faixa aqui." : "Abra um vídeo para ver as camadas.";
    grid.append(e);
  }
  const ov = mk("div", "ly-over"); LY.ph = mk("div", "ly-ph"); LY.snap = mk("div", "ly-snap"); LY.snap.hidden = true;
  ov.append(LY.ph, LY.snap); grid.append(ov);
  LY.ph.title = "Arraste para percorrer o vídeo";
  const phh = mk("i", "ly-phh"); phh.title = "Arraste para percorrer o vídeo"; LY.ph.appendChild(phh);
  phh.addEventListener("pointerdown", e => lyScrubStart(e, phh));
  LY.key = ""; positionLayers();
  renderVTrack();
  const hasCuts = act().cuts && act().cuts.some(x => !innerCutKeep(x));
  $("#lyRestore").hidden = !hasCuts;
  $("#lyDelPart").disabled = !LY.vsel;
}
// cortes de ponta (início/fim de cada vídeo) ficam; só os cortes do meio são restaurados
function innerCutKeep(x) { return x.head != null || x.tail != null || x.lead || x.trail; }
function clipsOf(p) { const m = p.media; return m && m.clips ? m.clips : [{ id: "0", off: 0, duration: m ? m.duration : 0, name: p.name }]; }
function pieceClip(p, pc) { const m = p.media; return pc.type === "hold" ? (m && m.clipAt ? m.clipAt(pc.s) : 0) : (pc.clip || 0); }
function clipEnds(p) {
  const P = p.seq().pieces, first = {}, last = {};
  P.forEach((pc, i) => { if (pc.type !== "play") return; const k = pieceClip(p, pc); if (first[k] == null) first[k] = i; last[k] = i; });
  return { first, last };
}
function pieceKey(pc) { return `${pc.type}|${pc.type === "hold" ? pc.freeze.id : pc.s0.toFixed(4) + "-" + pc.s1.toFixed(4)}|${pc.rep ? pc.rep.id : ""}|${pc.pass}`; }
function renderVTrack() {
  const vt = LY.vt, p = act(); if (!vt || !p.media) return;
  vt.innerHTML = ""; vt.classList.toggle("razor", LY.razor);
  const P = p.seq().pieces, CE = clipEnds(p);
  if (LY.vsel && !P.some(q => pieceKey(q) === LY.vsel)) LY.vsel = null;
  $("#lyDelPart").disabled = !LY.vsel;
  P.forEach((pc, i) => {
    const b = mk("div", "ly-vb " + (pc.type === "hold" ? "hold" : pc.rep && pc.pass > 0 ? "rep" : pc.slow ? "slow" : "play"));
    if (pc.rep && pc.pass === 0) b.classList.add("rep0");
    const k = pieceKey(pc); b.dataset.k = k; b.dataset.clip = pc.type === "hold" ? (p.media.clipAt ? p.media.clipAt(pc.s) : 0) : (pc.clip || 0); if (LY.vsel === k) b.classList.add("sel");
    b.style.left = lyPct(pc.T0) + "%"; b.style.width = Math.max(0, lyPct(pc.T1) - lyPct(pc.T0)) + "%";
    const multi = p.media.clips && p.media.clips.length > 1, ck = pc.type === "hold" ? p.media.clipAt ? p.media.clipAt(pc.s) : 0 : pc.clip || 0;
    if (multi && ck % 2) b.classList.add("alt");
    const pre = multi ? (CE.first[ck] === i ? `V${ck + 1} ${p.media.clips[ck].name} · ` : `V${ck + 1} · `) : "";
    const off = multi ? p.media.clips[ck].off : 0;
    const lab = pre + (pc.type === "hold" ? `Congelado ${fmt(pc.dur, 1)} s` : pc.rep ? `Repetição ${pc.pass + 1}/${pc.rep.times}` : pc.slow ? `Lento ${rateTxt(pc.rate)}` : `${fmtTime(pc.s0 - off).slice(0, 8)}–${fmtTime(pc.s1 - off).slice(0, 8)}`);
    b.innerHTML = `<span></span>`; b.firstChild.textContent = lab; b.title = lab + (pc.type === "hold" ? " · arraste a ponta direita para mudar o tempo" : "");
    const ckk = pieceClip(p, pc), isFirst = CE.first[ckk] === i, isLast = CE.last[ckk] === i;
    if (multi && isFirst) b.classList.add("cstart");
    if (multi && isLast) b.classList.add("cend");
    if (isFirst) b.insertAdjacentHTML("beforeend", `<i class="s" title="Arraste para cortar o início deste vídeo"></i>`);
    if ((isLast && pc.type === "play") || pc.type === "hold") b.insertAdjacentHTML("beforeend", `<i class="e" title="${pc.type === "hold" ? "Arraste para mudar o tempo congelado" : "Arraste para cortar o fim deste vídeo"}"></i>`);
    b.addEventListener("pointerdown", e => lyVDown(e, pc));
    vt.appendChild(b);
  });
  for (const x of p.splits || []) {
    const T = p.progAt(x), m = mk("div", "ly-split"); m.style.left = lyPct(T) + "%"; vt.appendChild(m);
  }
}
function lyPointerT(e) { const r = $("#lyRuler").getBoundingClientRect(); return LY.w0 + (e.clientX - r.left) / (r.width || 1) * (LY.w1 - LY.w0); }
function lyVDown(e, pc) {
  const p = act(); if (!p.media) return;
  e.preventDefault(); e.stopPropagation();
  const part = e.target.classList.contains("s") ? "s" : e.target.classList.contains("e") ? "e" : "body";
  if (LY.razor && part === "body") { lySplitAt(lyPointerT(e)); return; }
  if (part === "body") {
    LY.vsel = pieceKey(pc); p.sel = null; p.selLance = null;
    $("#lyDelPart").disabled = false;
    LY.vt.querySelectorAll(".ly-vb").forEach(x => x.classList.toggle("sel", x.dataset.k === LY.vsel));
    const st = p.media, multi = st.clips && st.clips.length > 1, ck = pc.type === "hold" ? (st.clipAt ? st.clipAt(pc.s) : 0) : (pc.clip || 0);
    const x0 = e.clientX, Tclick = lyPointerT(e); let moved = false, target = ck;
    p.pause(); if (linkedOn()) other().pause();
    const mv = ev => {
      if (!multi) return;
      if (!moved && Math.abs(ev.clientX - x0) < 6) return;
      if (!moved) { moved = true; LY.vt.querySelectorAll(".ly-vb").forEach(x => x.classList.toggle("moving", +x.dataset.clip === ck)); }
      const T = lyPointerT(ev), cs = clipCenters(p), others = cs.filter(c => c.k !== ck);
      target = others.filter(c => (c.T0 + c.T1) / 2 < T).length;
      const at = target === 0 ? Math.min(...others.map(c => c.T0)) : others[target - 1].T1;
      LY.snap.hidden = false; LY.snap.style.left = lyPct(at) + "%";
      $("#hint").innerHTML = `<b>Mover V${ck + 1}:</b> solte para colocar na posição ${target + 1}.`;
    };
    const up = () => {
      window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      LY.snap.hidden = true;
      if (moved) { LY.vt.querySelectorAll(".ly-vb.moving").forEach(x => x.classList.remove("moving")); moveClip(p, ck, target); }
      else seekAll(Tclick);
    };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    $("#hint").innerHTML = `<b>Parte selecionada:</b> ${pc.type === "hold" ? "congelamento" : pc.rep ? "repetição " + (pc.pass + 1) + " de " + pc.rep.times : "trecho do vídeo"}. Tecle Delete ou toque em “Excluir parte” para tirar da sequência.`;
    return;
  }
  p.pause(); if (linkedOn()) other().pause();
  const P = p.seq().pieces;
  LY.vdrag = { part: pc.type === "hold" ? "h" : part, pc: { ...pc }, snap: snapTimes(p), w0: LY.w0, w1: LY.w1, x0: e.clientX, ck: pieceClip(p, pc), first: P[clipEnds(p).first[pieceClip(p, pc)]] || P[0], last: P[clipEnds(p).last[pieceClip(p, pc)]] || P[P.length - 1] };
  const mv = ev => lyVMove(ev), up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); lyVEnd(); };
  window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
}
function lyVMove(e) {
  const d = LY.vdrag, p = act(); if (!d) return;
  const r = $("#lyRuler").getBoundingClientRect();
  const Tp = d.w0 + (e.clientX - r.left) / (r.width || 1) * (d.w1 - d.w0), fps = p.fps, D = p.media.duration, q = t => Math.round(t * fps) / fps;
  for (const [o, k, v] of d.snap.refs) o[k] = v;
  let edgeT = null;
  const CL = clipsOf(p), c = CL[d.ck], cs = c.off, ce = c.off + c.duration, isF = d.ck === 0, isL = d.ck === CL.length - 1;
  if (d.part === "s") {
    const f = d.first, tail = p.cuts.find(x => x.tail === c.id || (isL && x.trail)), hi = tail ? tail.from : ce;
    const src = clamp(q(f.s0 + (Tp - f.T0) * f.rate), cs, hi - 2 / fps);
    p.cuts = p.cuts.filter(x => x.head !== c.id && !(isF && x.lead)); if (src > cs + 0.5 / fps) p.cuts.push({ from: cs, to: src, head: c.id });
  } else if (d.part === "e") {
    const l = d.last, head = p.cuts.find(x => x.head === c.id || (isF && x.lead)), lo = head ? head.to : cs;
    const src = clamp(q(l.s0 + (Tp - l.T0) * l.rate), lo + 2 / fps, ce);
    p.cuts = p.cuts.filter(x => x.tail !== c.id && !(isL && x.trail)); if (src < ce - 0.5 / fps) p.cuts.push({ from: src, to: ce, tail: c.id });
  } else if (d.part === "h") {
    const f = d.pc.freeze; f.to = f.from + clamp(Math.round((d.pc.dur + (Tp - d.pc.T1)) * 10) / 10, 0.1, 30);
  }
  remapFrom(p, d.snap);
  if (d.part === "s" || d.part === "e") {
    const P2 = p.seq().pieces, CE = clipEnds(p);
    const pc2 = P2[d.part === "s" ? CE.first[d.ck] : CE.last[d.ck]];
    if (pc2) edgeT = d.part === "s" ? pc2.T0 + 1e-4 : pc2.T1 - 1e-3;
  }
  if (d.part === "h") { const hp = p.seq().pieces.find(x => x.type === "hold" && x.freeze === d.pc.freeze); if (hp) edgeT = hp.T1 - 1e-3; }
  if (edgeT != null) { p.playing = false; p.seekProg(edgeT); }
  renderVTrack(); renderMarks(); LY.rows.forEach(placeBar);
  if (d.part === "h") $("#hint").innerHTML = `<b>Congelado:</b> ${fmt(d.pc.freeze.to - d.pc.freeze.from, 1)} s`;
  else {
    const hd = p.cuts.find(x => x.head === c.id || (isF && x.lead)), tl = p.cuts.find(x => x.tail === c.id || (isL && x.trail));
    const a = (hd ? hd.to : cs) - cs, b = (tl ? tl.from : ce) - cs;
    $("#hint").innerHTML = `<b>${CL.length > 1 ? "V" + (d.ck + 1) + " · " + esc(c.name || "") : "Vídeo"}:</b> começa em ${fmtTime(a)} e termina em ${fmtTime(b)} · ${fmt(b - a, 2)} s usados de ${fmt(c.duration, 2)} s`;
  }
}
function lyVEnd() {
  const p = act(); LY.vdrag = null;
  markDirty(p); refreshAll();
}
function lySplitAt(T) {
  const p = act(), sq = p.seq(), pc = sq.pieces[pieceIdx(sq, T)];
  if (!pc || pc.type !== "play") { $("#hint").innerHTML = "<b>Cortar:</b> clique numa parte em que o vídeo anda (não dentro de um congelamento)."; return; }
  const src = Math.round(srcAtSeq(sq, T) * p.fps) / p.fps;
  if (src - pc.s0 < 1 / p.fps || pc.s1 - src < 1 / p.fps || p.splits.some(x => Math.abs(x - src) < 0.5 / p.fps)) return;
  p.splits.push(src); p.splits.sort((a, b) => a - b);
  markDirty(p); renderLayers(); renderMarks();
  $("#hint").innerHTML = `<b>Cortado em ${fmtTime(src)}:</b> agora selecione a parte que quer tirar (com a tesoura desligada) e tecle Delete ou toque em “Excluir parte”.`;
}
function lyDeletePart() {
  const p = act(), pc = p.seq().pieces.find(q => pieceKey(q) === LY.vsel); if (!pc) return;
  let fix = null;
  if (pc.rep) {
    // a passagem some: apaga o que estava só nela e puxa as passagens seguintes uma posição para trás
    const PR = passRanges(p, pc.rep);
    if (PR) {
      const k = pc.pass, n = PR.length, [a, b] = PR[k], L = b - a, S0 = PR[0][0], end = PR[n - 1][1], eps = 1e-6;
      for (const it of repOverlayItems(p)) {
        if (it.kind === "lance" || !(it.t0 >= a - eps && it.t1 <= b + eps)) continue;
        if (it.kind === "ann") p.ann = p.ann.filter(x => x !== it.o);
        else if (it.kind === "zoom") { p.zooms = p.zooms.filter(x => x !== it.o); if (p.zz === it.o) { p.zz = null; p.viewTarget = p.frameView(); p.baseView = null; } }
        else it.l.copies = it.l.copies.filter(x => x !== it.o);
      }
      for (const l of p.lances) {
        lanceRange(l);
        if (l.b0 >= a - eps && l.b1 <= b + eps) {
          const c = (l.copies || []).slice().sort((x, y) => x.from - y.from)[0];
          if (c) { l.b0 = c.from; l.b1 = c.to; l.copies = l.copies.filter(x => x !== c); }
        }
      }
      if (p.sel && !p.ann.includes(p.sel)) p.sel = null;
      // posição de cada ponta dentro das passagens, para recolocar depois da exclusão
      fix = [];
      for (const it of repOverlayItems(p)) for (const [key, isEnd] of [[it.k0, false], [it.k1, true]]) {
        const v = it.o[key]; if (v < S0 - eps || v > end + eps) continue;
        let j = Math.min(n - 1, Math.floor((v - S0 + eps) / L)), off = v - S0 - j * L;
        if (isEnd && j > 0 && off < eps) { j--; off = L; }
        if (j === k) { if (isEnd) { if (k > 0) { j = k - 1; off = L; } else off = 0; } else { off = 0; if (k === n - 1) { j = k - 1; off = L; } } }
        const nj = j > k ? j - 1 : j;
        fix.push([it.o, key, S0 + nj * L + off]);
      }
    }
  }
  const ok = editSeq(p, () => {
    if (pc.type === "hold") p.freezes = p.freezes.filter(f => f !== pc.freeze);
    else if (pc.rep) { pc.rep.times--; if (pc.rep.times <= 1) p.reps = p.reps.filter(r => r !== pc.rep); }
    else {
      const kept = keptRanges(p).reduce((s2, [a, b]) => s2 + (b - a), 0);
      if (kept - (pc.s1 - pc.s0) < 2 / p.fps) return false;
      p.cuts.push({ from: pc.s0, to: pc.s1 });
    }
  });
  if (ok && fix && fix.length) { for (const [o, key, v] of fix) o[key] = v; markDirty(p); refreshAll(); }
  LY.vsel = null; renderLayers();
  if (ok) $("#hint").innerHTML = pc.type === "hold" ? "<b>Congelamento removido.</b>" : pc.rep ? "<b>Uma repetição a menos.</b>" : `<b>Parte excluída:</b> ${fmtTime(pc.s0)} a ${fmtTime(pc.s1)} saiu da sequência. Os desenhos e caixas depois dela acompanharam o vídeo.`;
}
function lyWindow(p) {
  const d = p.media ? p.dur || 1 : 1;
  if (LY.drag || LY.scrub || LY.vdrag) return [LY.w0, LY.w1];
  if (!LY.win || LY.win >= d) return [0, d];
  const len = LY.win, t = p.T; let w0 = LY.w0, w1 = LY.w1;
  if (Math.abs(w1 - w0 - len) > 1e-6 || t < w0 + len * 0.08 || t > w1 - len * 0.08 || w1 > d + 1e-6) { w0 = clamp(t - len / 2, 0, Math.max(0, d - len)); w1 = w0 + len; }
  return [w0, w1];
}
const lyPct = t => (t - LY.w0) / (LY.w1 - LY.w0) * 100;
function placeBar(r) {
  const t0 = g0(r.it), t1 = g1(r.it), a = lyPct(t0), b = lyPct(t1);
  r.bar.style.left = a + "%"; r.bar.style.width = Math.max(0, b - a) + "%";
  r.bar.classList.toggle("tiny", (b - a) / 100 * (LY.W || 1) < 34);
  const d = $(".ly-dur", r.bar); if (d) d.textContent = fmt(Math.max(0, t1 - t0), t1 - t0 < 10 ? 1 : 0) + " s";
  r.bar.title = r.it.label + " · " + fmtTime(t0) + " → " + fmtTime(t1) + " (" + fmt(t1 - t0, 2) + " s)";
  r.bar.querySelectorAll(".kfd").forEach(x => x.remove());
  if (r.it.kind === "zoom" && r.it.obj.keys) for (const k of r.it.obj.keys) {
    if (k.t <= t0 || k.t >= t1) continue;
    const dm = mk("b", "kfd"); dm.style.left = ((k.t - t0) / Math.max(1e-6, t1 - t0) * 100) + "%";
    dm.title = `Ponto-chave do zoom em ${fmtTime(k.t)} (${Math.round(k.view.zoom * 100)}%). Clique para ir até ele; arraste para mudar o tempo.`;
    dm.addEventListener("pointerdown", e => kfDrag(e, r, k, dm));
    r.bar.appendChild(dm);
  }
}
function kfDrag(e, r, k, dm) {
  e.stopPropagation(); e.preventDefault();
  const p = act(), z = r.it.obj, x0 = e.clientX, t00 = k.t, spp = (LY.w1 - LY.w0) / (LY.W || 1); let moved = false;
  dm.setPointerCapture(e.pointerId);
  const mv = ev => {
    if (!moved && Math.abs(ev.clientX - x0) < 3) return; moved = true;
    k.t = clamp(Math.round((t00 + (ev.clientX - x0) * spp) * p.fps) / p.fps, z.from + 1 / p.fps, z.to - 1 / p.fps);
    dm.style.left = ((k.t - z.from) / Math.max(1e-6, z.to - z.from) * 100) + "%";
    $("#hint").innerHTML = `<b>Ponto-chave:</b> ${fmtTime(k.t)}`; seekAll(k.t);
  };
  const up = () => { dm.removeEventListener("pointermove", mv); dm.removeEventListener("pointerup", up); if (moved) { z.keys.sort((a, b) => a.t - b.t); markDirty(p); renderZooms(); } else { p.pause(); seekAll(k.t); } };
  dm.addEventListener("pointermove", mv); dm.addEventListener("pointerup", up);
}
function drawRuler(ruler, p) {
  ruler.innerHTML = "";
  const span = LY.w1 - LY.w0, W = LY.W || 1;
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];
  const step = steps.find(s => W / (span / s) >= 64) || 3600;
  for (let i = Math.ceil(LY.w0 / step - 1e-9); i * step <= LY.w1 + 1e-9; i++) {
    const t = Math.max(0, i * step);
    const x = lyPct(t) + "%";
    const k = mk("div", "ly-tick"); k.style.left = x;
    const lb = mk("div", "ly-tl"); lb.style.left = x;
    lb.textContent = step < 1 ? fmtTime(t).slice(0, 7) : fmtTime(t).slice(0, 5);
    ruler.append(k, lb);
  }
  if (p.inPt != null || p.outPt != null) {
    const a = lyPct(p.inPt ?? 0), b = lyPct(p.outPt ?? p.dur), z = mk("div", "ly-zone");
    z.style.left = a + "%"; z.style.width = Math.max(0, b - a) + "%"; z.title = "Trecho marcado (Início/Fim)"; ruler.appendChild(z);
  } else { const cz = cursorZone(p); if (cz) { const z = mk("div", "ly-zone ctx"), a = lyPct(cz.from), b = lyPct(cz.to); z.style.left = a + "%"; z.style.width = Math.max(0, b - a) + "%"; z.title = "Trecho sob a agulha: " + cz.label; ruler.appendChild(z); } }
  for (const l of p.lances) {
    const Tl = p.progAt(l.t);
    if (Tl < LY.w0 || Tl > LY.w1) continue;
    const d = mk("div", "ly-ln"); d.style.left = lyPct(Tl) + "%"; d.style.background = (EVAL[l.eval] || EVAL.ok).color; d.title = l.decision;
    ruler.appendChild(d);
  }
}
function positionLayers() {
  if (!LY.open) return;
  const p = act(), ruler = $("#lyRuler"); if (!ruler) return;
  const [w0, w1] = lyWindow(p), W = ruler.clientWidth;
  const key = `${w0.toFixed(4)}|${w1.toFixed(4)}|${W}|${p.lances.map(l => l.t + l.eval).join()}|${p.inPt}|${p.outPt}|${LY.czKey}|${p._seqKey}`;
  if (key !== LY.key) { LY.key = key; LY.w0 = w0; LY.w1 = w1; LY.W = W; drawRuler(ruler, p); LY.rows.forEach(placeBar); if (!LY.vdrag) renderVTrack(); }
  if (LY.at) { const ak = key + "|" + AU.ver; if (ak !== LY.auKey) { LY.auKey = ak; drawWave(p); } }
  if (LY.ph) LY.ph.style.left = lyPct(p.T) + "%";
  const s = p.sel || (p.selLance ? p.selPos || p.selLance : null) || (LY.pick && LY.items.some(it => it.obj === LY.pick) ? LY.pick : null);
  if (s !== LY.selObj) { LY.selObj = s; LY.rows.forEach(r => { const on = !!s && r.it.obj === s; r.l.classList.toggle("sel", on); r.bar.classList.toggle("sel", on); }); }
}
function lySeekAt(e, el) {
  const p = act(); if (!p.media) return;
  const r = el.getBoundingClientRect();
  const t = LY.w0 + clamp((e.clientX - r.left) / r.width, 0, 1) * (LY.w1 - LY.w0);
  p.pause(); if (linkedOn()) other().pause(); seekAll(t);
}
function lyScrubStart(e, el) {
  const p = act(); if (!p.media || !$("#lyRuler")) return;
  e.preventDefault(); e.stopPropagation();
  p.pause(); if (linkedOn()) other().pause();
  try { el.setPointerCapture(e.pointerId); } catch (_) {}
  LY.scrub = true; S.scrubbing = true; LY.ph.classList.add("drag");
  const move = ev => {
    const r = $("#lyRuler").getBoundingClientRect(), dur = p.dur, span = LY.w1 - LY.w0;
    let t = LY.w0 + (ev.clientX - r.left) / r.width * span;
    t = clamp(t, 0, dur);
    if (t < LY.w0 || t > LY.w1) {
      const sh = t < LY.w0 ? t - LY.w0 : t - LY.w1;
      LY.w0 = clamp(LY.w0 + sh, 0, Math.max(0, dur - span)); LY.w1 = LY.w0 + span; LY.key = "";
    }
    if (LY.magnet && !ev.altKey) {
      const thr = 8 * span / (r.width || 1); let best = null, bd = thr;
      const C = [];
      for (const it of LY.items) C.push(g0(it), g1(it));
      for (const l of p.lances) C.push(p.progAt(l.t));
      for (const pc of p.seq().pieces) C.push(pc.T0, pc.T1);
      for (const c of C) { const d = Math.abs(c - t); if (d < bd) { bd = d; best = c; } }
      if (best != null) { t = best; LY.snap.hidden = false; LY.snap.style.left = lyPct(best) + "%"; } else LY.snap.hidden = true;
    }
    seekAll(Math.min(t + 0.25 / p.fps, Math.max(0, dur - 0.0005)));
    positionLayers();
  };
  const up = () => {
    LY.scrub = false; S.scrubbing = false; LY.snap.hidden = true; LY.ph.classList.remove("drag");
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  move(e);
}
function lySelect(it, seek) {
  const p = act(); if (!p.media) return;
  LY.pick = it.kind === "slow" || it.kind === "zoom" ? it.obj : null;
  if (it.kind === "ann") { if (S.tool !== "select") setTool("select"); p.sel = it.obj; p.selLance = null; }
  else if (it.kind === "lance") { if (S.tool !== "select") setTool("select"); p.sel = null; p.selLance = it.obj; p.selPos = it.obj; editLance(it.obj); renderEvents(); }
  else if (it.kind === "lcopy") { if (S.tool !== "select") setTool("select"); p.sel = null; p.selLance = it.lance; p.selPos = it.obj; editLance(it.lance); renderEvents(); }
  else p.sel = null;
  if (seek) {
    const a = g0(it), b = g1(it);
    if ((it.kind !== "ann" && it.kind !== "lance" && it.kind !== "lcopy") || p.T < a || p.T > b) { p.pause(); if (linkedOn()) other().pause(); seekAll(Math.min(b, a + 0.5 / p.fps)); }
  }
}
function lyDelete(it) {
  const p = act();
  if (it.kind === "lcopy") { it.lance.copies = it.lance.copies.filter(c => c !== it.obj); if (p.selPos === it.obj) { p.selPos = null; p.selLance = null; } markDirty(p); refreshAll(); return; }
  if (it.kind === "lance") { p.lances = p.lances.filter(x => x !== it.obj); if (p.selLance === it.obj) p.selLance = null; if (LF.editing === it.obj) { LF.editing = null; resetLanceForm(); } markDirty(p); refreshAll(); return; }
  if (it.kind === "ann") p.remove(it.obj);
  else if (it.kind === "slow") { editSeq(p, () => { p.slow = p.slow.filter(z => z !== it.obj); }); }
  else {
    p.zooms = p.zooms.filter(z => z !== it.obj);
    if (p.zz === it.obj) { p.zz = null; p.viewTarget = p.frameView(); p.baseView = null; }
    markDirty(p); renderZooms(); renderMarks();
  }
}
function lyStart(e, r, part) {
  const p = act(); if (!p.media) return;
  e.preventDefault(); e.stopPropagation();
  lySelect(r.it, false);
  p.pause(); if (linkedOn()) other().pause();
  try { r.bar.setPointerCapture(e.pointerId); } catch (_) {}
  LY.drag = { r, part, x: e.clientX, a: g0(r.it), b: g1(r.it), ph: p.T, moved: false, snap: r.it.kind === "slow" ? snapTimes(p) : null };
  r.bar.onpointermove = lyMove; r.bar.onpointerup = lyEnd; r.bar.onpointercancel = lyEnd;
  const dur = p.dur;
  if (part === "start") seekAll(clamp(LY.drag.a + 0.25 / p.fps, 0, dur));
  else if (part === "end") seekAll(clamp(LY.drag.b - 0.25 / p.fps, 0, dur));
  else {
    const rr2 = r.trk.getBoundingClientRect();
    LY.drag.clickT = clamp(LY.w0 + (e.clientX - rr2.left) / rr2.width * (LY.w1 - LY.w0), 0, dur);
  }
}
function lyCands(p, skip, ph) {
  const c = [0, p.dur, ph];
  for (const pc of p.seq().pieces) c.push(pc.T0, pc.T1);
  for (const it of LY.items) if (it.obj !== skip) c.push(g0(it), g1(it));
  for (const l of p.lances) c.push(p.progAt(l.t));
  if (p.inPt != null) c.push(p.inPt);
  if (p.outPt != null) c.push(p.outPt);
  return c;
}
function lyMove(e) {
  const d = LY.drag; if (!d) return;
  if (!d.moved && Math.abs(e.clientX - d.x) < 2) return;
  d.moved = true;
  const p = act(), fps = p.fps, dur = p.dur, spp = (LY.w1 - LY.w0) / (LY.W || 1);
  const dt = (e.clientX - d.x) * spp, minL = 1 / fps, thr = 9 * spp;
  const C = LY.magnet && !e.altKey ? lyCands(p, d.r.it.obj, d.ph) : [];
  const near = t => { let best = null, bd = thr; for (const c of C) { const x = Math.abs(c - t); if (x < bd) { bd = x; best = c; } } return best; };
  const q = t => Math.round(t * fps) / fps;
  let a = d.a, b = d.b, snapAt = null;
  if (d.part === "start") { a = d.a + dt; const s = near(a); if (s != null) { a = s; snapAt = s; } else a = q(a); a = clamp(a, 0, b - minL); }
  else if (d.part === "end") { b = d.b + dt; const s = near(b); if (s != null) { b = s; snapAt = s; } else b = q(b); b = clamp(b, a + minL, dur); }
  else {
    const len = d.b - d.a; a = d.a + dt;
    const sa = near(a), sb = near(a + len);
    if (sa != null && (sb == null || Math.abs(sa - a) <= Math.abs(sb - (a + len)))) { a = sa; snapAt = sa; }
    else if (sb != null) { a = sb - len; snapAt = sb; }
    else a = q(a);
    a = clamp(a, 0, Math.max(0, dur - len)); b = a + len;
  }
  s01(d.r.it, a, b); placeBar(d.r);
  $("#hint").innerHTML = `<b>${esc(d.r.it.label)}:</b> ${fmtTime(a)} → ${fmtTime(b)} · duração ${fmt(b - a, 2)} s`;
  if (snapAt != null) { LY.snap.hidden = false; LY.snap.style.left = lyPct(snapAt) + "%"; } else LY.snap.hidden = true;
  seekAll(clamp(d.part === "end" ? b - 0.25 / fps : a + 0.25 / fps, 0, dur));
}
function lyEnd() {
  const d = LY.drag; if (!d) return;
  LY.drag = null; LY.snap.hidden = true;
  d.r.bar.onpointermove = d.r.bar.onpointerup = d.r.bar.onpointercancel = null;
  if (!d.moved) { if (d.clickT != null) seekAll(Math.min(d.clickT, act().dur - 1e-3)); return; }
  const p = act(); markDirty(p); renderMarks();
  if (d.r.it.kind === "slow") refreshAll(); else if (d.r.it.kind === "zoom") renderZooms(); else if (d.r.it.kind === "lance") { renderLances(); renderLayers(); } else renderSide();
}
$("#bLayers").addEventListener("click", () => {
  LY.open = !LY.open;
  try { localStorage.setItem("quadroaquadro.camadas", LY.open ? "1" : "0"); } catch (_) {}
  renderLayers();
});
function setRazor(on) {
  LY.razor = on; const b = $("#lyRazor"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
  if (LY.vt) LY.vt.classList.toggle("razor", on);
  $("#hint").innerHTML = on ? "<b>Tesoura ligada:</b> clique na faixa Vídeo onde quer dividir. Depois desligue a tesoura, selecione a parte e exclua." : "<b>Tesoura desligada.</b>";
}
$("#lyRazor").addEventListener("click", () => setRazor(!LY.razor));
$("#lyDelPart").addEventListener("click", lyDeletePart);
$("#lyRestore").addEventListener("click", () => { const p = act(); editSeq(p, () => { p.cuts = p.cuts.filter(innerCutKeep); p.splits = []; }); LY.vsel = null; $("#hint").innerHTML = "<b>Cortes restaurados:</b> o vídeo voltou a ter todas as partes."; });
/* zoom da linha do tempo: o controle vai do vídeo inteiro até 1 s visível (escala logarítmica) */
const LYZ_MIN = 1;
function lyZoomToWin(z, d) { if (z <= 0 || d <= LYZ_MIN) return 0; return d * Math.pow(LYZ_MIN / d, z / 1000); }
function lyWinToZoom(w, d) { if (!w || w >= d || d <= LYZ_MIN) return 0; return Math.round(Math.log(w / d) / Math.log(LYZ_MIN / d) * 1000); }
function lyZoomLabel() { const d = act().dur || 0, w = LY.win; $("#lyZoomV").textContent = !w || w >= d ? "Inteiro" : w >= 60 ? fmtTime(w).slice(0, 5) : fmt(w, w < 10 ? 1 : 0) + " s"; }
function lySetWin(w) {
  const d = act().dur || 0; LY.win = w && w < d ? w : 0;
  $("#lyZoom").value = String(lyWinToZoom(LY.win, d)); lyZoomLabel(); LY.key = ""; positionLayers();
}
$("#lyZoom").addEventListener("input", e => { const d = act().dur || 0; LY.win = lyZoomToWin(+e.target.value, d); lyZoomLabel(); LY.key = ""; positionLayers(); });
const lyZoomBy = k => { const d = act().dur || 0; if (!d) return; const cur = LY.win || d; lySetWin(clamp(cur * k, LYZ_MIN, d) >= d - 1e-6 ? 0 : clamp(cur * k, LYZ_MIN, d)); };
$("#lyZoomIn").addEventListener("click", () => lyZoomBy(0.5));
$("#lyZoomOut").addEventListener("click", () => lyZoomBy(2));
$("#layers").addEventListener("wheel", e => {
  if (!(e.ctrlKey || e.metaKey) || !act().media) return;
  e.preventDefault(); lyZoomBy(Math.exp(e.deltaY * 0.004));
}, { passive: false });
$("#lyMag").addEventListener("click", e => { LY.magnet = !LY.magnet; e.currentTarget.classList.toggle("on", LY.magnet); e.currentTarget.setAttribute("aria-pressed", LY.magnet); });
