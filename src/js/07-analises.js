/* ---------- salvar e reabrir análises ---------- */
const Store = { mode: "local", db: null, uid: null, items: [], loading: false, slow: false };
const LS_KEY = "quadroaquadro.analises";
function setStatus(t) { $("#aStatus").textContent = t; }
function markDirty(p) { p.dirty = true; if (p === act()) renderAnalysis(); histPush(p); }
/* ---------- desfazer e refazer ---------- */
const HIST = { applying: false, max: 120 };
function histState(p) {
  return JSON.stringify({
    ann: p.ann, lances: p.lances, slow: p.slow, zooms: p.zooms, freezes: p.freezes,
    reps: (p.reps || []).map(r => ({ id: r.id, from: r.from, to: r.to, times: r.times })),
    clipOrder: p.media && p.media.clips ? p.media.clips.map(c => c.id) : null,
    cuts: p.cuts, splits: p.splits, match: p.match, frame: p.frameV, title: p.title, fpsManual: p.fpsManual,
  });
}
function histReset(p) { clearTimeout(p._hT); p._hT = null; p.hist = { stack: [histState(p)], idx: 0 }; updUndo(); }
function histCommit(p) {
  clearTimeout(p._hT); p._hT = null;
  if (!p.hist || !p.media) return;
  const st = histState(p), h = p.hist;
  if (h.stack[h.idx] === st) return;
  h.stack = h.stack.slice(0, h.idx + 1); h.stack.push(st);
  if (h.stack.length > HIST.max) h.stack.shift();
  h.idx = h.stack.length - 1; updUndo();
}
function histPush(p) {
  if (HIST.applying || !p.hist) return;
  clearTimeout(p._hT); p._hT = setTimeout(() => histCommit(p), 300); updUndo();
}
function histApply(p, json) {
  const st = JSON.parse(json);
  HIST.applying = true;
  try {
    const stk = p.media;
    if (stk && stk.clips && Array.isArray(st.clipOrder)) {
      // vídeos que não existiam naquele momento ficam guardados fora da sequência (voltam no Refazer)
      const cur = stk.cur, all = stk.clips.concat(stk.parked || []), by = new Map(all.map(c => [c.id, c]));
      const ord = st.clipOrder.map(id => by.get(id)).filter(Boolean);
      if (ord.length) { stk.parked = all.filter(c => !ord.includes(c)); if (cur && cur.m && !ord.includes(cur)) cur.m.pause(); stk.clips = ord; }
      stk.recalc(); stk.a = Math.max(0, stk.clips.indexOf(cur));
    }
    p.ann = st.ann || []; p.lances = st.lances || []; p.slow = st.slow || []; p.zooms = st.zooms || [];
    p.freezes = st.freezes || []; p.reps = st.reps || []; p.cuts = st.cuts || []; p.splits = st.splits || [];
    p.match = st.match || p.match; p.frameV = st.frame || null; p.title = st.title ?? p.title; p.fpsManual = st.fpsManual || null;
    p.sel = null; p.selLance = null; p.pending = null; S.traj = null; p.zz = null; p.viewTarget = null; LY.vsel = null;
    if (LF.editing) { LF.editing = null; resetLanceForm(); }
    const pl = p.playing; p.playing = false; p.seekProg(Math.min(p.T, Math.max(0, p.dur - 1e-3))); p.playing = pl; if (pl) p.startPiece(performance.now());
    p.dirty = true; refreshAll();
  } finally { HIST.applying = false; }
  updUndo();
}
function histUndo() {
  const p = act(); if (!p.hist) return;
  if (p._hT) histCommit(p);
  if (p.hist.idx <= 0) { $("#hint").innerHTML = "<b>Desfazer:</b> não há mais nada para desfazer."; return; }
  p.hist.idx--; histApply(p, p.hist.stack[p.hist.idx]);
  $("#hint").innerHTML = "<b>Desfeito.</b> Use Refazer (⌘⇧Z) para voltar.";
}
function histRedo() {
  const p = act(); if (!p.hist) return;
  if (p._hT) histCommit(p);
  if (p.hist.idx >= p.hist.stack.length - 1) { $("#hint").innerHTML = "<b>Refazer:</b> não há nada para refazer."; return; }
  p.hist.idx++; histApply(p, p.hist.stack[p.hist.idx]);
  $("#hint").innerHTML = "<b>Refeito.</b>";
}
function updUndo() {
  const p = act(), h = p && p.hist, u = $("#bUndo"), r = $("#bRedo"); if (!u) return;
  u.disabled = !h || (h.idx <= 0 && !p._hT); r.disabled = !h || h.idx >= h.stack.length - 1;
}
function renderAnalysis() {
  const p = act(), ti = $("#aTitle");
  if (document.activeElement !== ti) ti.value = p.title || "";
  $("#aSave").disabled = !p.media;
  $("#aDownload").disabled = !p.media;
}
$("#aTitle").addEventListener("input", e => { const p = act(); p.title = e.target.value; p.dirty = true; });
function localLoad() { try { const v = JSON.parse(localStorage.getItem(LS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (_) { return []; } }
function localWrite(items) { try { localStorage.setItem(LS_KEY, JSON.stringify(items)); return true; } catch (_) { return false; } }
const r1 = v => Math.round(v * 10) / 10;
function serialize(p) {
  const m = p.media;
  return {
    clips: p.media && p.media.clips ? p.media.clips.map(c => ({ name: c.name, size: c.size || 0, duration: +c.duration.toFixed(3) })) : null,
    v: 1, title: (p.title || "").trim() || (p.match.teamA && p.match.teamB ? `${p.match.teamA} × ${p.match.teamB}` : p.name), videoName: p.name, videoSize: p.fileSize || 0, sample: !!p.sample,
    duration: +m.duration.toFixed(3), width: m.width, height: m.height, fpsManual: p.fpsManual || null,
    inPt: p.inPt, outPt: p.outPt,
    ann: p.ann.map(a => ({ ...a, pts: a.pts.map(q => q.t != null ? { x: r1(q.x), y: r1(q.y), t: +q.t.toFixed(4) } : { x: r1(q.x), y: r1(q.y) }) })),
    lances: p.lances.map(l => ({ ...l, ...(l.copies ? { copies: l.copies.map(c => ({ ...c })) } : {}) })),
    frame: p.frameV ? { ...p.frameV } : null, cuts: p.cuts.map(c => ({ ...c })), splits: p.splits.slice(), freezes: p.freezes.map(x => ({ ...x })), reps: p.reps.map(x => ({ id: x.id, from: x.from, to: x.to, times: x.times })), trim: p.trim ? { ...p.trim } : null, match: { ...p.match }, slow: p.slow.map(z => ({ ...z })), zooms: p.zooms.map(z => ({ ...z, view: { ...z.view } })),
    nAnn: p.ann.length, nLances: p.lances.length, savedAt: Date.now(),
  };
}
function matchesVideo(p, rec) { return !!p.media && (p.name === rec.videoName || Math.abs(p.media.duration - rec.duration) < 0.05); }
function applyAnalysis(p, rec, docId) {
  const clone = JSON.parse(JSON.stringify(rec));
  p.ann = Array.isArray(clone.ann) ? clone.ann : [];
  p.lances = Array.isArray(clone.lances) ? clone.lances : [];
  p.slow = Array.isArray(clone.slow) ? clone.slow : [];
  p.zooms = Array.isArray(clone.zooms) ? clone.zooms : []; p.zz = null; p.baseView = null; p.viewTarget = null;
  p.frameV = clone.frame || null; p.freezes = Array.isArray(clone.freezes) ? clone.freezes : []; p.reps = Array.isArray(clone.reps) ? clone.reps : [];
  p.cuts = Array.isArray(clone.cuts) ? clone.cuts : []; p.splits = Array.isArray(clone.splits) ? clone.splits : [];
  if (clone.trim) { const D = p.media.duration; if (clone.trim.from > 0) p.cuts.push({ from: 0, to: clone.trim.from, lead: true }); if (clone.trim.to < D) p.cuts.push({ from: clone.trim.to, to: D, trail: true }); }
  if (Array.isArray(clone.clips) && clone.clips.length > 1 && p.media && p.media.clips && p.media.clips.length === 1) {
    const st = p.media;
    for (const c of clone.clips.slice(1)) st.clips.push({ id: uid++, m: null, name: c.name, size: c.size, duration: c.duration });
    st.recalc(); p.refreshTag();
    const want = clone.clips.slice(1).map(c => LIB.find(x => x.name === c.name)).filter(Boolean).map(x => x.file);
    setTimeout(() => { if (want.length && p.media === st) p.addClips(want); }, 0);
    const miss = clone.clips.slice(1).filter(c => !LIB.find(x => x.name === c.name)).map(c => c.name);
    if (miss.length) setTimeout(() => setStatus("Faltam vídeos desta sequência: " + miss.join(", ") + ". Use “Adicionar vídeo à sequência” e escolha esses arquivos."), 50);
  }
  p.freezes.forEach(f => { if (f.id == null) f.id = uid++; }); p.reps.forEach(r => { if (r.id == null) r.id = uid++; });
  p.resetView();
  if (clone.match) p.match = { teamA: "", teamB: "", ref1: "", ref2: "", ...clone.match };
  let maxId = 0; [...p.ann, ...p.lances, ...p.slow, ...p.zooms, ...p.freezes, ...p.reps].forEach(x => { if (+x.id > maxId) maxId = +x.id; }); uid = Math.max(uid, maxId + 1);
  p.fpsManual = clone.fpsManual || null; p.inPt = clone.inPt ?? null; p.outPt = clone.outPt ?? null;
  p.title = clone.title || p.name; p.docId = docId || null; p.dirty = false;
  p.playing = false; p.seekProg(0);
  S.traj = null; LF.editing = null; resetLanceForm();
  if (p === act()) refreshAll();
  setStatus(`Análise “${p.title}” aberta: ${p.lances.length} lances, ${p.ann.length} anotações.`);
  histReset(p);
}
function openAnalysis(rec, docId) {
  const p = act();
  if ($("#app").dataset.ws === "library") setWS("edit");
  const li = !rec.sample && !(p.media && !p.sample && matchesVideo(p, rec)) ? LIB.find(x => x.name === rec.videoName) : null;
  if (li) { S.pendingOpen = { rec, docId, pane: p }; p.loadFile(li.file); return; }
  if (rec.sample) { p.loadSample(); applyAnalysis(p, rec, docId); return; }
  if (p.media && !p.sample && matchesVideo(p, rec)) { applyAnalysis(p, rec, docId); return; }
  S.pendingOpen = { rec, docId, pane: p };
  setStatus(`Agora escolha o vídeo “${rec.videoName}” para abrir esta análise.`);
  try { p.fileIn.click(); } catch (_) {}
}
async function saveAnalysis() {
  const p = act(); if (!p.media) return;
  const rec = serialize(p); p.title = rec.title;
  const btn = $("#aSave"); btn.disabled = true;
  try {
    if (Store.mode === "db") {
      setStatus("Salvando…");
      const col = Store.db.collection("data/users/" + Store.uid);
      const ref = p.docId ? col.doc(p.docId) : col.doc();
      try {
        await ref.set(rec);
        p.docId = ref.id; p.dirty = false;
        setStatus(`Salvo em ${hhmm(rec.savedAt)}. Fica na sua conta; só você vê.`);
      } catch (e) {
        const code = e && e.code;
        setStatus(code === "quota_exceeded" ? "O espaço de análises está cheio. Exclua análises antigas e tente de novo."
          : code === "invalid_argument" ? "Não foi possível salvar aqui: a análise é grande demais (desenhos à mão livre ocupam muito) ou sua conta não pode gravar nesta página. Use “Baixar arquivo”."
          : "Não foi possível salvar agora. Use “Baixar arquivo” para guardar uma cópia.");
      }
    } else {
      const items = localLoad();
      const id = p.docId || "a" + Date.now();
      const i = items.findIndex(x => x.id === id);
      const row = { id, ...rec };
      if (i >= 0) items[i] = row; else items.unshift(row);
      if (localWrite(items)) { p.docId = id; p.dirty = false; Store.items = items; renderSaved(); setStatus(`Salvo neste navegador em ${hhmm(rec.savedAt)}.`); }
      else setStatus("O navegador não deixou salvar aqui. Use “Baixar arquivo” para guardar uma cópia.");
    }
  } finally { btn.disabled = !act().media; renderAnalysis(); }
}
async function deleteSaved(item) {
  if (Store.mode === "db") {
    try { await Store.db.collection("data/users/" + Store.uid).doc(item.id).delete(); setStatus(`“${item.title}” excluída.`); }
    catch (_) { setStatus("Não foi possível excluir agora. Tente de novo em instantes."); }
  } else {
    const items = localLoad().filter(x => x.id !== item.id); localWrite(items); Store.items = items; renderSaved();
    setStatus(`“${item.title}” excluída.`);
  }
  S.panes.forEach(p => { if (p.docId === item.id) p.docId = null; });
}
function renderSaved() {
  const list = $("#savedList"), note = $("#savedNote");
  note.textContent = Store.mode === "db"
    ? (Store.slow ? "A lista ainda não respondeu; pode estar desatualizada." : "Guardadas na sua conta. Só você vê. O vídeo não é enviado: ao abrir, escolha o mesmo arquivo de novo.")
    : "Guardadas neste navegador. O vídeo não é enviado: ao abrir, escolha o mesmo arquivo de novo.";
  list.innerHTML = "";
  if (Store.loading && !Store.items.length) { list.innerHTML = `<li class="note">Carregando…</li>`; return; }
  if (!Store.items.length) { list.innerHTML = `<li class="note">Nenhuma análise salva ainda.</li>`; return; }
  for (const it of Store.items) {
    const li = document.createElement("li");
    li.innerHTML = `<span class="ttl"></span><span class="acts"></span><span class="meta"></span>`;
    $(".ttl", li).textContent = it.title || it.videoName || "Sem nome";
    $(".meta", li).textContent = `${hhmm(it.savedAt)} · ${it.nLances ?? (it.lances || []).length} lances · ${it.nAnn ?? (it.ann || []).length} anot.`;
    const open = document.createElement("button"); open.className = "mini"; open.textContent = "Abrir";
    open.addEventListener("click", () => openAnalysis(it, it.id));
    const del = document.createElement("button"); del.className = "mini"; del.textContent = "Excluir";
    let armed = null;
    del.addEventListener("click", () => {
      if (!armed) { del.textContent = "Confirmar"; del.classList.add("danger"); armed = setTimeout(() => { armed = null; del.textContent = "Excluir"; del.classList.remove("danger"); }, 3000); return; }
      clearTimeout(armed); deleteSaved(it);
    });
    $(".acts", li).append(open, del);
    list.appendChild(li);
  }
}
async function initStore() {
  Store.items = localLoad(); renderSaved();
  try {
    const c = window.claude; if (!c || !c.use) return;
    const [db, user] = await Promise.all([c.use("db").catch(() => null), c.use("user").catch(() => null)]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    Store.db = db; Store.uid = id; Store.mode = "db"; Store.loading = true; Store.items = []; renderSaved();
    const timer = setTimeout(() => { Store.slow = true; Store.loading = false; renderSaved(); }, 10000);
    db.collection("data/users/" + id).orderBy("savedAt", "desc").onSnapshot(snap => {
      if (!snap.metadata.fromCache) { clearTimeout(timer); Store.slow = false; }
      Store.loading = false;
      Store.items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderSaved();
    }, () => {
      clearTimeout(timer); Store.mode = "local"; Store.loading = false; Store.items = localLoad(); renderSaved();
    });
  } catch (_) { /* segue com o armazenamento do navegador */ }
}
$("#aSave").addEventListener("click", saveAnalysis);
$("#aDownload").addEventListener("click", async () => {
  const p = act(); if (!p.media) return;
  const rec = serialize(p);
  const dl = await getDownloads();
  if (!dl) { setStatus("Baixar arquivos não está disponível nesta visualização. Use “Salvar análise”."); return; }
  try { await dl.save({ filename: safeName(rec.title) + ".json", data: JSON.stringify(rec) }); setStatus("Arquivo da análise salvo. Para reabrir, use “Abrir arquivo” e depois escolha o vídeo."); }
  catch (e) { setStatus(e && e.code === "declined" ? "Download cancelado." : "Não foi possível baixar agora."); }
});
$("#aOpenFile").addEventListener("click", () => $("#aFile").click());
$("#aFile").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const rec = JSON.parse(await f.text());
    if (!rec || !Array.isArray(rec.ann)) throw new Error("formato");
    openAnalysis(rec, null);
  } catch (_) { setStatus("Esse arquivo não é uma análise do Handball Referee - Frame by Frame."); }
});
