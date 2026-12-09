/* ===== desfazer e refazer nos cortes do Ao vivo e de Analisar jogo ===== */
// Guarda o estado da lista de cortes a cada mudança (criar, excluir, mudar tipo, avaliação ou tempo).
const LVH = { stack: [], idx: -1, applying: false, all: new Map(), last: "" };
const LVH_FIELDS = ["num", "name", "label", "btnId", "color", "decision", "eval", "a", "b", "in", "out", "mom"];
function lvhSnap() {
  for (const c of LV.cuts) LVH.all.set(c.id, c);
  return JSON.stringify({ n: LV.n, cuts: LV.cuts.map(c => { const o = { id: c.id }; for (const f of LVH_FIELDS) o[f] = c[f] ?? null; return o; }) });
}
function lvhReset() { LVH.stack = [lvhSnap()]; LVH.idx = 0; LVH.last = LVH.stack[0]; }
function lvhWatch() {
  if (LVH.applying) return;
  const st = lvhSnap(); if (st === LVH.last) return;
  LVH.last = st;
  if (LVH.idx < 0) { lvhReset(); return; }
  LVH.stack = LVH.stack.slice(0, LVH.idx + 1); LVH.stack.push(st);
  if (LVH.stack.length > 150) LVH.stack.shift();
  LVH.idx = LVH.stack.length - 1;
}
function lvhApply(st) {
  const d = JSON.parse(st);
  LVH.applying = true;
  try {
    LV.cuts = d.cuts.map(o => { const c = LVH.all.get(o.id); if (!c) return null; for (const f of LVH_FIELDS) c[f] = o[f] ?? (f === "eval" ? null : c[f]); return c; }).filter(Boolean);
    LV.n = d.n; LV._ck = ""; liveList(); renderTray();
    LVH.last = lvhSnap();
  } finally { LVH.applying = false; }
}
function lvUndo() {
  lvhWatch();
  if (LVH.idx <= 0) { liveMsg("<b>Desfazer:</b> não há mais nada para desfazer nos cortes."); return; }
  LVH.idx--; lvhApply(LVH.stack[LVH.idx]); liveMsg("<b>Desfeito.</b> ⌘⇧Z refaz.");
}
function lvRedo() {
  lvhWatch();
  if (LVH.idx >= LVH.stack.length - 1) { liveMsg("<b>Refazer:</b> não há nada para refazer."); return; }
  LVH.idx++; lvhApply(LVH.stack[LVH.idx]); liveMsg("<b>Refeito.</b>");
}
// abrir outro vídeo ou outra análise recomeça o histórico
{ const _lv = anaLoadVideo; anaLoadVideo = async function (o) { const r = await _lv(o); lvhReset(); return r; }; }
{ const _ap = anaApply; anaApply = function (d) { _ap(d); lvhReset(); }; }
setInterval(() => { if (!$("#liveModal").hidden) lvhWatch(); }, 300);
const lvTyping = () => { const a = document.activeElement; return a && (a.isContentEditable || a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !/^(button|checkbox|radio|range|file|color)$/i.test(a.type || ""))); };
document.addEventListener("keydown", e => {
  if ($("#liveModal").hidden || !(e.metaKey || e.ctrlKey) || lvTyping()) return;
  const k = e.key.toLowerCase();
  if (k === "z" || (k === "y" && e.ctrlKey)) { e.preventDefault(); e.stopImmediatePropagation(); if (e.shiftKey || k === "y") lvRedo(); else lvUndo(); }
}, true);
// menu Editar > Desfazer / Refazer do app de Mac
window.__hrUndo = redo => {
  if (lvTyping()) return false;
  if (!$("#liveModal").hidden) { if (redo) lvRedo(); else lvUndo(); return true; }
  if (redo) histRedo(); else histUndo(); return true;
};
