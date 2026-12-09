/* ---------- proporção do player ---------- */
function setAspect(a) {
  $("#app").dataset.aspect = a;
  document.querySelectorAll(".seg button[data-aspect]").forEach(b => b.setAttribute("aria-pressed", b.dataset.aspect === a));
  try { localStorage.setItem("handballreferee.aspect", a); } catch (_) {}
  S.panes.forEach(p => { p.clampView && p.media && p.clampView(); });
}
document.querySelectorAll(".seg button[data-aspect]").forEach(b => b.addEventListener("click", () => setAspect(b.dataset.aspect)));
(function () { let a = "h"; try { a = localStorage.getItem("handballreferee.aspect") || "h"; } catch (_) {} setAspect(a === "v" ? "v" : "h"); })();

/* ---------- guias inteligentes ---------- */
function setGuides(on) {
  S.guides = on; const b = $("#guidesBtn");
  b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
  try { localStorage.setItem("handballreferee.guides", on ? "1" : "0"); } catch (_) {}
}
$("#guidesBtn").addEventListener("click", () => { setGuides(!S.guides); $("#hint").innerHTML = S.guides ? "<b>Guias ligadas:</b> ao arrastar, os objetos se alinham ao centro e às bordas da janela, ao vídeo e aos outros objetos. Segure Alt para soltar." : "<b>Guias desligadas.</b>"; });
(function () { let g = "1"; try { g = localStorage.getItem("handballreferee.guides") ?? "1"; } catch (_) {} setGuides(g !== "0"); })();

/* ---------- caixas dos lances ---------- */
$("#bDur").addEventListener("change", e => { S.bannerDur = e.target.value === "inf" ? Infinity : +e.target.value; try { localStorage.setItem("handballreferee.boxdur", e.target.value); } catch (_) {} });
$("#bTime").addEventListener("change", e => { S.bannerTime = e.target.checked; try { localStorage.setItem("handballreferee.boxtime", e.target.checked ? "1" : "0"); } catch (_) {} });
$("#bDurAll").addEventListener("click", () => {
  const p = act(); if (!p.media || !p.lances.length) return;
  const d = p.dur;
  p.lances.forEach(l => { const T = p.progAt(l.t); l.b0 = T; l.b1 = Math.max(T + 1 / p.fps, S.bannerDur === Infinity ? d : Math.min(d, T + S.bannerDur)); });
  markDirty(p); refreshAll();
  $("#hint").innerHTML = `<b>Caixas:</b> todas visíveis por ${S.bannerDur === Infinity ? "até o fim do vídeo" : S.bannerDur + " s"} a partir do lance.`;
});
(function () {
  try {
    const d = localStorage.getItem("handballreferee.boxdur"); if (d) { $("#bDur").value = d; S.bannerDur = d === "inf" ? Infinity : +d; }
    const t = localStorage.getItem("handballreferee.boxtime"); if (t) { S.bannerTime = t === "1"; $("#bTime").checked = S.bannerTime; }
  } catch (_) {}
})();

/* ---------- congelar e repetir ---------- */
$("#fzAdd").addEventListener("click", () => {
  const p = act(); if (!p.media) return;
  p.pause(); if (linkedOn()) other().pause();
  const pcz = p.curPiece();
  if (pcz && pcz.type === "hold") { $("#hint").innerHTML = "<b>Congelar:</b> este quadro já está congelado. Mude o tempo arrastando a ponta da faixa laranja em Camadas."; return; }
  const t = p.t, d = +$("#fzDur").value;
  editSeq(p, () => { p.freezes = p.freezes.filter(x => Math.abs(x.from - t) > 0.5 / p.fps); p.freezes.push({ id: uid++, from: t, to: t + d }); p.freezes.sort((a, b) => a.from - b.from); });
  const hp = p.seq().pieces.find(q => q.type === "hold" && Math.abs(q.s - t) < 1e-6);
  if (hp) p.seekProg(hp.T0 + 1e-3);
  $("#hint").innerHTML = `<b>Congelado:</b> ${d} s de imagem parada entraram na faixa do vídeo (laranja, em Camadas). Você está dentro do congelamento: o que desenhar agora aparece só nele.`;
});
function repOverlayItems(p) {
  const R = [];
  for (const a of p.ann) { if (a.type === "calib") continue; ensureRange(p, a); R.push({ kind: "ann", o: a, k0: "t0", k1: "t1" }); }
  for (const z of p.zooms) R.push({ kind: "zoom", o: z, k0: "from", k1: "to" });
  for (const l of p.lances) { lanceRange(l); R.push({ kind: "lance", o: l, k0: "b0", k1: "b1" }); for (const c of l.copies || []) R.push({ kind: "lcopy", o: c, l, k0: "from", k1: "to" }); }
  for (const it of R) { it.t0 = it.o[it.k0]; it.t1 = it.o[it.k1]; }
  return R;
}
function passRanges(p, r) {
  const P = p.seq().pieces, out = [];
  for (let k = 0; k < r.times; k++) { const Q = P.filter(q => q.rep === r && q.pass === k); if (!Q.length) return null; out.push([Q[0].T0, Q[Q.length - 1].T1]); }
  return out;
}
/* copia para cada passagem da repetição tudo o que estava no trecho (zoom, desenhos, caixas) */
function dupRepOverlays(p, r, A, B, pre) {
  const PR = passRanges(p, r); if (!PR) return 0;
  const n = PR.length, L = PR[0][1] - PR[0][0], eps = 1e-6; let cnt = 0;
  for (const it of pre) {
    const { t0, t1 } = it; if (t1 <= A + eps || t0 >= B - eps) continue;
    const before = t0 < A - eps, after = t1 > B + eps;
    if (before && after) continue;                       // já cobre todas as passagens
    const ra = before ? 0 : clamp(t0 - A, 0, L), rb = after ? L : clamp(t1 - A, 0, L);
    if (rb - ra < 1e-4) continue;
    const keep = after ? n - 1 : 0;                      // o original fica na passagem que continua fora do trecho
    if (!before) it.o[it.k0] = PR[keep][0] + ra;
    if (!after) it.o[it.k1] = PR[keep][0] + rb;
    for (let k = 0; k < n; k++) {
      if (k === keep) continue;
      const a = PR[k][0] + ra, b = PR[k][0] + rb;
      if (it.kind === "ann") { const c = JSON.parse(JSON.stringify(it.o)); c.id = uid++; c.t0 = a; c.t1 = b; p.ann.splice(p.ann.indexOf(it.o) + 1, 0, c); }
      else if (it.kind === "zoom") { const c = { ...it.o, id: uid++, view: { ...it.o.view }, from: a, to: b, keys: (it.o.keys || []).map(x => ({ t: x.t - PR[keep][0] + PR[k][0], view: { ...x.view } })) }; p.zooms.splice(p.zooms.indexOf(it.o) + 1, 0, c); }
      else if (it.kind === "lance") (it.o.copies = it.o.copies || []).push({ id: uid++, from: a, to: b });
      else { const c = { ...it.o, id: uid++, from: a, to: b }; it.l.copies.push(c); }
      cnt++;
    }
  }
  return cnt;
}
$("#rpAdd").addEventListener("click", () => {
  const p = act(), hint = $("#hint"); if (!p.media) return;
  const rg = zoneRange(p, { noRep: true });
  if (rg && p.reps.some(r => { const a = p.srcAt(rg.from), b = p.srcAt(rg.to); return a < r.to - 1e-6 && b > r.from + 1e-6; })) { hint.innerHTML = "<b>Repetir:</b> esse trecho já está dentro de uma repetição. Para mais passagens, exclua a repetição (Delete no bloco verde) e repita de novo com outro número de vezes."; return; }
  if (!rg) { hint.innerHTML = "<b>Repetir trecho:</b> marque o trecho com <b>|←</b> e <b>→|</b> (início e fim), escolha quantas vezes e toque em ✓ em Repetir. Ou pare a agulha dentro de um trecho que já tem câmera lenta, zoom, congelamento ou repetição: ele é usado sem marcar de novo."; return; }
  const n = +$("#rpTimes").value;
  const sa = p.srcAt(rg.from), sb = p.srcAt(rg.to);
  if (sb - sa < 1 / p.fps) { hint.innerHTML = "<b>Repetir:</b> o trecho marcado está dentro de um congelamento. Marque um trecho em que o vídeo anda."; return; }
  p.inPt = p.outPt = null; p.loop = false; p.lastZone = null;
  const pre = repOverlayItems(p), rep = { id: uid++, from: sa, to: sb, times: n };
  editSeq(p, () => { p.reps.push(rep); });
  const nc = dupRepOverlays(p, rep, rg.from, rg.to, pre);
  if (nc) { markDirty(p); refreshAll(); }
  updateZone();
  hint.innerHTML = `<b>Repetir:</b> o trecho passa ${n} vezes seguidas, com tudo o que havia nele (zoom, desenhos, caixas, câmera lenta e congelamentos). ${nc ? "Cada passagem tem suas próprias cópias nas Camadas, que podem ser mudadas ou apagadas sem afetar as outras." : "Cada repetição aparece na faixa do vídeo (verde, em Camadas) e pode receber desenhos próprios."}`;
});

/* ---------- vários vídeos em sequência ---------- */
function reorderClips(p, newOrder) {
  const st = p.media; if (!st || !st.clips) return;
  const old = st.clips.slice(); if (newOrder.every((v, i) => v === i)) return;
  const oldOff = old.map(c => c.off), oldDur = old.map(c => c.duration);
  const kOf = t => { for (let k = 0; k < old.length; k++) if (t < oldOff[k] + oldDur[k] - 1e-9) return k; return old.length - 1; };
  const snap = snapTimes(p);
  const bounds = old.slice(1).map(c => c.off);
  const splitR = arr => { const out = []; for (const r of arr) { let a = r.from; for (const b of bounds) if (b > a + 1e-6 && b < r.to - 1e-6) { out.push({ ...r, from: a, to: b }); a = b; } out.push({ ...r, from: a, to: r.to }); } return out; };
  p.cuts = splitR(p.cuts).map(c => ({ from: c.from, to: c.to, ...(c.head != null ? { head: c.head } : {}), ...(c.tail != null ? { tail: c.tail } : {}) }));
  p.slow = splitR(p.slow).map((z, i, a) => (i && a[i - 1].id === z.id) ? { ...z, id: uid++ } : z);
  const dropped = p.reps.filter(r => kOf(r.from) !== kOf(r.to - 1e-6));
  p.reps = p.reps.filter(r => !dropped.includes(r));
  const cur = st.cur;
  st.clips = newOrder.map(i => old[i]); st.recalc(); st.a = Math.max(0, st.clips.indexOf(cur));
  const xf = (t, end) => { const k = kOf(end ? t - 1e-6 : t); return old[k].off + (t - oldOff[k]); };
  p.cuts.forEach(c => { c.to = xf(c.to, true); c.from = xf(c.from); });
  p.slow.forEach(z => { z.to = xf(z.to, true); z.from = xf(z.from); });
  p.reps.forEach(r => { r.to = xf(r.to, true); r.from = xf(r.from); });
  p.freezes.forEach(f => { const d = f.to - f.from; f.from = xf(f.from); f.to = f.from + d; });
  p.splits = p.splits.map(x => xf(x));
  p.lances.forEach(l => { l.t = xf(l.t); });
  p.ann.forEach(a => { if (a.t != null) a.t = xf(a.t); if (a.t2 != null) a.t2 = xf(a.t2); (a.pts || []).forEach(q => { if (q.t != null) q.t = xf(q.t); }); });
  remapFrom(p, snap, t => xf(t));
  markDirty(p); refreshAll();
  $("#hint").innerHTML = "<b>Ordem alterada:</b> " + st.clips.map((c, i) => `V${i + 1} ${esc(c.name)}`).join(" · ") + ". Lances, desenhos, cortes e congelamentos foram junto com cada vídeo." + (dropped.length ? " Repetições que atravessavam dois vídeos foram removidas." : "");
}
/* ---------- copiar, recortar e colar trechos do vídeo ---------- */
const CB = { data: null };
function copyRange(p) {
  const st = p.media;
  if (!st || !st.clips || p.sample) return { err: "abra um vídeo seu (o vídeo de exemplo não pode ser copiado)." };
  const P = p.seq().pieces, pc = LY.vsel ? P.find(q => pieceKey(q) === LY.vsel) : null;
  let sa, sb, A, B;
  if (pc) {
    if (pc.type === "hold") return { err: "um congelamento não pode ser copiado sozinho. Selecione uma parte em que o vídeo anda, ou marque Início e Fim em volta dele." };
    sa = pc.s0; sb = pc.s1; A = pc.T0; B = pc.T1;
  } else if (p.inPt != null && p.outPt != null) { A = p.inPt; B = p.outPt; sa = p.srcAt(A); sb = p.srcAt(B); }
  else return { err: "selecione uma parte na faixa Vídeo (clique nela) ou marque o trecho com Início e Fim." };
  if (sb - sa < 1 / p.fps) return { err: "o trecho está dentro de um congelamento. Marque um trecho em que o vídeo anda." };
  const k = st.clipAt(sa);
  if (st.clipAt(sb - 1e-6) !== k) return { err: "o trecho passa de um vídeo para outro. Copie um vídeo de cada vez." };
  const c = st.clips[k]; if (!c.file) return { err: "este vídeo está ausente. Adicione o arquivo primeiro." };
  return { pc, k, c, sa, sb, A, B };
}
function copyClip(silent) {
  const p = act(), r = copyRange(p);
  if (r.err) { $("#hint").innerHTML = "<b>Copiar:</b> " + r.err; return null; }
  const { c, sa, sb, A, B } = r, eps = 1e-6, rel = v => v - sa;
  const ov = (a, b) => a < B - eps && b > A + eps;
  const d = {
    file: c.file, name: c.name, size: c.size, a: sa - c.off, b: sb - c.off, len: B - A,
    cuts: p.cuts.filter(x => x.head == null && x.tail == null && !x.lead && !x.trail && x.from < sb && x.to > sa).map(x => ({ from: rel(Math.max(x.from, sa)), to: rel(Math.min(x.to, sb)) })),
    slow: p.slow.filter(z => z.from < sb && z.to > sa).map(z => ({ from: rel(Math.max(z.from, sa)), to: rel(Math.min(z.to, sb)), rate: z.rate })),
    freezes: p.freezes.filter(f => f.from >= sa - eps && f.from < sb - eps).map(f => ({ from: rel(f.from), dur: f.to - f.from })),
    ann: p.ann.filter(a => a.type !== "calib" && (ensureRange(p, a), ov(a.t0, a.t1))).map(a => { const o = JSON.parse(JSON.stringify(a)); o.t0 = Math.max(a.t0, A) - A; o.t1 = Math.min(a.t1, B) - A; o.srel = sa; return o; }),
    zooms: p.zooms.filter(z => ov(z.from, z.to)).map(z => ({ from: Math.max(z.from, A) - A, to: Math.min(z.to, B) - A, view: { ...zoomViewAt(z, Math.max(z.from, A)) }, keys: (z.keys || []).filter(k => k.t > A && k.t < B).map(k => ({ t: k.t - A, view: { ...k.view } })) })),
  };
  CB.data = d; $("#lyPaste").disabled = false;
  if (!silent) $("#hint").innerHTML = `<b>Copiado:</b> ${esc(c.name)} de ${fmtTime(d.a)} a ${fmtTime(d.b)} (${fmt(d.len, 2)} s na sequência, com desenhos, zoom, câmera lenta e congelamentos). Ponha a agulha onde quer e toque em Colar (⌘V / Ctrl+V).`;
  return r;
}
function cutClip() {
  const p = act(), r = copyClip(true); if (!r) return;
  const { pc, sa, sb, A, B } = r, eps = 1e-6, inside = (a, b) => a >= A - eps && b <= B + eps;
  // o que estava só dentro do trecho foi copiado: sai junto com ele
  p.ann = p.ann.filter(a => a.type === "calib" || !inside(a.t0, a.t1));
  p.zooms = p.zooms.filter(z => !inside(z.from, z.to)); if (p.zz && !p.zooms.includes(p.zz)) { p.zz = null; p.viewTarget = p.frameView(); p.baseView = null; }
  p.sel = null;
  if (pc && pc.rep) { lyDeletePart(); }
  else {
    const ok = editSeq(p, () => {
      const kept = keptRanges(p).reduce((s2, [a, b]) => s2 + (b - a), 0);
      if (kept - (sb - sa) < 2 / p.fps) return false;
      p.cuts.push({ from: sa, to: sb });
      p.freezes = p.freezes.filter(f => !(f.from >= sa - eps && f.from < sb - eps));
    });
    if (!ok) { $("#hint").innerHTML = "<b>Recortar:</b> não dá para tirar o vídeo inteiro da sequência."; return; }
  }
  LY.vsel = null; renderLayers();
  $("#hint").innerHTML = `<b>Recortado:</b> ${fmt(r.B - r.A, 2)} s saíram da sequência e estão copiados. Ponha a agulha onde quer e toque em Colar (⌘V / Ctrl+V).`;
}
async function pasteClip(dIn, Tin, quiet) {
  const p = act(), d = dIn || CB.data, st = p.media, hint = $("#hint");
  if (!d) { hint.innerHTML = "<b>Colar:</b> copie ou recorte um trecho primeiro."; return; }
  if (!st || !st.clips || p.sample) { hint.innerHTML = "<b>Colar:</b> abra um vídeo seu primeiro."; return; }
  p.pause(); if (linkedOn()) other().pause();
  const fps = p.fps, eps = 1e-6, T = Tin != null ? Tin : p.T, P = p.seq().pieces;
  // onde entra: antes, depois ou no meio do vídeo em que a agulha está
  let k, loc, split = false;
  if (T >= p.dur - 0.5 / fps) { k = st.clips.length - 1; loc = null; }
  else {
    const src = p.srcAt(T); k = st.clipAt(src); loc = src - st.clips[k].off;
    const mine = P.filter(q => q.type === "play" && q.clip === k);
    const k0 = mine.length ? mine[0].s0 - st.clips[k].off : 0, k1 = mine.length ? mine[mine.length - 1].s1 - st.clips[k].off : st.clips[k].duration;
    if (loc <= k0 + 0.5 / fps) loc = "before";
    else if (loc >= k1 - 0.5 / fps) loc = null;
    else split = true;
  }
  const c = st.clips[k];
  if (split && !c.file) { hint.innerHTML = "<b>Colar:</b> para colar no meio deste vídeo, o arquivo dele precisa estar aberto. Ponha a agulha no começo ou no fim do vídeo."; return; }
  p.showMsg("Colando trecho…");
  const mk2 = async file => { const m = new VideoMedia(file); await m.ready; m.playbackRate = st.playbackRate; if (m.el) m.el.muted = st.muted; return m; };
  let mP, mS;
  try { mP = await mk2(d.file); if (split) mS = await mk2(c.file); }
  catch (_) { p.showMsg(""); hint.innerHTML = "<b>Colar:</b> não foi possível abrir o vídeo do trecho copiado."; return; }
  p.showMsg("");
  if (p.media !== st) { mP.dispose(); if (mS) mS.dispose(); return; }
  const snap = snapTimes(p), old = st.clips.slice(), oldOff = old.map(x => x.off), oldDur = old.map(x => x.duration);
  const X = split ? oldOff[k] + loc : null;
  const pc = { id: uid++, m: mP, name: d.name, size: d.size, file: d.file, duration: mP.duration || (d.b + 0.01) };
  const sc = split ? { id: uid++, m: mS, name: c.name, size: c.size, file: c.file, duration: c.duration } : null;
  const pos = loc === "before" ? k : k + 1;
  const nl = old.slice(); nl.splice(pos, 0, ...(sc ? [pc, sc] : [pc]));
  // divide no ponto X o que atravessa o corte
  if (split) {
    const cutR = arr => { const out = []; for (const r of arr) { if (r.from < X - eps && r.to > X + eps) { out.push({ ...r, to: X }); out.push({ ...r, from: X, id: r.id != null ? uid++ : undefined }); } else out.push(r); } return out; };
    p.cuts = cutR(p.cuts).map(x => { const y = { from: x.from, to: x.to }; if (x.head != null) y.head = x.head; if (x.tail != null) y.tail = x.tail; if (x.lead) y.lead = true; if (x.trail) y.trail = true; return y; });
    p.slow = cutR(p.slow);
    p.reps = p.reps.filter(r => !(r.from < X - eps && r.to > X + eps));
  }
  const kOf = (t, end) => { const u = end ? t - 1e-9 : t; for (let j = 0; j < old.length; j++) if (u < oldOff[j] + oldDur[j] - 1e-9) return j; return old.length - 1; };
  st.clips = nl; st.recalc();
  const xf = (t, end) => {
    const j = kOf(t, end), local = t - oldOff[j];
    if (split && j === k && (end ? local > loc + eps : local >= loc - eps)) return sc.off + local;
    return old[j].off + local;
  };
  for (const x of p.cuts) { const isTail = x.tail === c.id; x.to = xf(x.to, true); x.from = xf(x.from); if (split && isTail) x.tail = sc.id; }
  p.slow.forEach(z => { z.to = xf(z.to, true); z.from = xf(z.from); });
  p.reps.forEach(r => { r.to = xf(r.to, true); r.from = xf(r.from); });
  p.freezes.forEach(f => { const du = f.to - f.from; f.from = xf(f.from); f.to = f.from + du; });
  p.splits = p.splits.map(x => xf(x));
  p.lances.forEach(l => { l.t = xf(l.t); });
  p.ann.forEach(a => { if (a.t != null) a.t = xf(a.t); if (a.t2 != null) a.t2 = xf(a.t2); (a.pts || []).forEach(q => { if (q.t != null) q.t = xf(q.t); }); });
  // cortes que limitam as partes novas
  if (split) {
    p.cuts.push({ from: oldOff[k] + loc, to: oldOff[k] + c.duration, tail: c.id });
    p.cuts.push({ from: sc.off, to: sc.off + loc, head: sc.id });
  }
  if (d.a > 1e-4) p.cuts.push({ from: pc.off, to: pc.off + d.a, head: pc.id });
  if (d.b < pc.duration - 1e-4) p.cuts.push({ from: pc.off + d.b, to: pc.off + pc.duration, tail: pc.id });
  const s0 = pc.off + d.a;
  for (const x of d.cuts) p.cuts.push({ from: s0 + x.from, to: s0 + x.to });
  remapFrom(p, snap, t => xf(t));
  // efeitos do trecho copiado
  const snap2 = snapTimes(p);
  for (const z of d.slow) p.slow.push({ id: uid++, from: s0 + z.from, to: s0 + z.to, rate: z.rate });
  for (const f of d.freezes) p.freezes.push({ id: uid++, from: s0 + f.from, to: s0 + f.from + f.dur });
  p.freezes.sort((a, b) => a.from - b.from);
  remapFrom(p, snap2);
  const P0 = p.progAt(s0);
  for (const a of d.ann) {
    const o = JSON.parse(JSON.stringify(a)), ds = s0 - a.srel; delete o.srel;
    o.id = uid++; o.t0 = P0 + a.t0; o.t1 = P0 + a.t1;
    if (o.t != null) o.t += ds; if (o.t2 != null) o.t2 += ds; (o.pts || []).forEach(q => { if (q.t != null) q.t += ds; });
    p.ann.push(o);
  }
  for (const z of d.zooms) p.zooms.push({ id: uid++, from: P0 + z.from, to: P0 + z.to, view: { ...z.view }, ...(z.keys && z.keys.length ? { keys: z.keys.map(k => ({ t: P0 + k.t, view: { ...k.view } })) } : {}) });
  LY.vsel = null; markDirty(p); refreshAll(); p.refreshTag && p.refreshTag();
  if (quiet) return P0;
  seekAll(P0 + 0.5 / fps);
  hint.innerHTML = `<b>Colado:</b> ${fmt(d.len, 2)} s de ${esc(d.name)} entraram em ${fmtTime(P0)}${split ? ", no meio do vídeo, que foi dividido em dois" : ""}. Use Desfazer (⌘Z) para voltar.`;
}
$("#lyCopy").addEventListener("click", () => copyClip());
$("#lyCut").addEventListener("click", cutClip);
$("#lyPaste").addEventListener("click", () => pasteClip());
/* coloca vídeos na sequência na posição do tempo T (entre os vídeos mais próximos) */
async function addClipsAt(p, files, T) {
  const st = p.media;
  if (!st || p.sample || !st.clips) { await p.addClips(files); return; }
  const cs = clipCenters(p), target = cs.filter(c => (c.T0 + c.T1) / 2 < T).length, n = st.clips.length;
  await p.addClips(files);
  if (p.media !== st) return;
  const added = st.clips.length - n; if (added <= 0 || target >= n) return;
  const order = [...Array(n).keys()]; order.splice(target, 0, ...Array.from({ length: added }, (_, i) => n + i));
  reorderClips(p, order);
  $("#hint").innerHTML = `<b>Na linha do tempo:</b> ${files.map(f => esc(f.name)).join(", ")} entrou na posição ${target + 1}.`;
}
async function duplicateClip(p, k) {
  const st = p.media, c = st.clips[k];
  if (!c.file) { $("#hint").innerHTML = "<b>Duplicar:</b> este vídeo está ausente. Adicione o arquivo primeiro."; return; }
  const n = st.clips.length;
  await p.addClips([c.file]);
  if (p.media !== st || st.clips.length !== n + 1) return;
  const order = [...Array(n).keys()]; order.splice(k + 1, 0, n);
  reorderClips(p, order);
  $("#hint").innerHTML = `<b>Duplicado:</b> ${esc(c.name)} agora aparece de novo logo depois (V${k + 2}). Arraste os blocos na faixa Vídeo para mudar a ordem.`;
}
function moveClip(p, k, to) {
  const n = p.media.clips.length; to = clamp(to, 0, n - 1); if (to === k) return;
  const order = [...Array(n).keys()]; order.splice(k, 1); order.splice(to, 0, k);
  reorderClips(p, order);
}
function clipCenters(p) {
  const st = p.media, P = p.seq().pieces;
  return st.clips.map((c, k) => {
    const mine = P.filter(q => (q.type === "hold" ? st.clipAt(q.s) : q.clip) === k);
    if (!mine.length) { const T = p.progAt(c.off); return { k, T0: T, T1: T }; }
    return { k, T0: Math.min(...mine.map(q => q.T0)), T1: Math.max(...mine.map(q => q.T1)) };
  });
}
function renderClipList(p) {
  const ul = $("#clipList"); if (!ul) return; ul.innerHTML = "";
  const m = p.media; $("#clipAdd").disabled = !m || p.sample;
  if (!m || !m.clips) return;
  const n = m.clips.length;
  m.clips.forEach((c, k) => {
    const li = mk("li", "ann");
    li.innerHTML = `<span class="dot" style="background:${k % 2 ? "#8a96a4" : "#4a5563"}"></span><span class="nm"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span></span><span class="acts"></span><span class="when"></span>`;
    li.querySelector(".nm span").textContent = `V${k + 1} · ${c.name}`;
    li.querySelector(".when").textContent = (c.m ? "" : "ausente · ") + fmtTime(c.duration) + " · começa em " + fmtTime(c.off);
    const btn = (txt, title, fn, dis) => { const b = mk("button", "mini"); b.type = "button"; b.textContent = txt; b.title = title; b.disabled = !!dis; b.addEventListener("click", e => { e.stopPropagation(); fn(); }); return b; };
    $(".acts", li).append(
      btn("▲", "Passar para antes", () => moveClip(p, k, k - 1), k === 0),
      btn("▼", "Passar para depois", () => moveClip(p, k, k + 1), k === n - 1),
      btn("Duplicar", "Coloca este mesmo vídeo de novo, logo depois", () => duplicateClip(p, k), !c.file),
      ...(n > 1 ? [btn("Tirar", "Tira este vídeo da sequência (Restaurar partes devolve)", () => editSeq(p, () => { p.cuts.push({ from: c.off, to: c.off + c.duration }); }))] : []));
    li.addEventListener("click", () => { p.pause(); seekAll(p.progAt(c.off) + 1e-3); });
    ul.appendChild(li);
  });
}
const clipFile = $("#clipFile");
const pickClips = () => { const p = act(); if (!p.media || p.sample) { $("#hint").innerHTML = "<b>Sequência:</b> abra primeiro o primeiro vídeo do projeto; depois adicione os próximos."; return; } clipFile.click(); };
$("#clipAdd").addEventListener("click", pickClips);
$("#lyAddClip").addEventListener("click", pickClips);
clipFile.addEventListener("change", () => { const fs = [...clipFile.files]; clipFile.value = ""; if (fs.length) act().addClips(fs); });

/* ---------- quadro do vídeo ---------- */
function fillZoom(p) {
  const m = p.media, ar = $("#app").dataset.aspect === "v" ? 9 / 16 : 16 / 9, vr = m.width / m.height;
  return Math.max(ar / vr, vr / ar);
}
function applyFrame(p, f, msg) {
  p.frameV = f; p.zz = null; p.viewTarget = null; p.view = p.frameView(); p.clampView();
  if (p.frameV) p.frameV = { ...p.view };
  markDirty(p); updateZoom(); renderFrameState();
  $("#hint").innerHTML = msg;
}
$("#frFit").addEventListener("click", () => { const p = act(); if (!p.media) return; applyFrame(p, null, "<b>Quadro:</b> vídeo inteiro. Se a proporção for diferente da janela, aparecem faixas pretas."); });
$("#frFill").addEventListener("click", () => {
  const p = act(), m = p.media; if (!m) return;
  applyFrame(p, { zoom: fillZoom(p), cx: m.width / 2, cy: m.height / 2 }, "<b>Quadro:</b> preenchendo a janela. Para mudar a posição, arraste a imagem com Mover e toque em “Fixar o atual”.");
});
$("#frSet").addEventListener("click", () => {
  const p = act(); if (!p.media) return;
  if (p.zz) { $("#hint").innerHTML = "<b>Quadro:</b> saia do trecho com zoom antes de fixar o enquadramento do vídeo."; return; }
  applyFrame(p, { ...p.view }, `<b>Quadro fixado:</b> ${Math.round(p.view.zoom * 100)}%. É o enquadramento usado fora das camadas de zoom e na exportação.`);
});
function renderFrameState() {
  const p = act(), f = p.frameV, m = p.media;
  let lbl = "inteiro";
  if (f && m) lbl = Math.abs(f.zoom - fillZoom(p)) < 0.01 && Math.abs(f.cx - m.width / 2) < 1 && Math.abs(f.cy - m.height / 2) < 1 ? "preenchido" : Math.round(f.zoom * 100) + "%";
  $("#frameLbl").textContent = lbl === "inteiro" || lbl === "preenchido" ? "" : "· " + lbl;
  $("#frFit").classList.toggle("on", !f); $("#frFill").classList.toggle("on", lbl === "preenchido");

}
