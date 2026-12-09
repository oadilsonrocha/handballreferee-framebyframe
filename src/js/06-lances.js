/* ---------- lances da arbitragem ---------- */
const lDecision = $("#lDecision"), lWho = $("#lWho"), lRole = $("#lRole"), lTeam = $("#lTeam"), lPos = $("#lPos"), lNote = $("#lNote");
function renderMatchSelects() {
  const p = act(), w = lWho.value || "1", tm = lTeam.value;
  lWho.innerHTML = `<option value="1"></option><option value="2"></option><option value="dupla">Dupla</option>`;
  lWho.options[0].textContent = refName(p, "1"); lWho.options[1].textContent = refName(p, "2");
  lWho.value = w;
  lTeam.innerHTML = `<option value="">Equipe: —</option><option value="A"></option><option value="B"></option>`;
  lTeam.options[1].textContent = teamName(p, "A"); lTeam.options[2].textContent = teamName(p, "B");
  lTeam.value = tm;
}
const MATCH_IN = { teamA: $("#mTeamA"), teamB: $("#mTeamB"), ref1: $("#mRef1"), ref2: $("#mRef2") };
for (const [k, el] of Object.entries(MATCH_IN)) {
  el.addEventListener("input", () => { const p = act(); p.match[k] = el.value; markDirty(p); renderMatchSelects(); renderLances(); });
}
function renderMatch() {
  const p = act();
  for (const [k, el] of Object.entries(MATCH_IN)) if (document.activeElement !== el) el.value = p.match[k] || "";
  renderMatchSelects();
}
function fillDecisionSelect() { lDecision.innerHTML = DECISIONS.map(([g, items]) => `<optgroup label="${esc(g)}">${items.map(i => `<option>${esc(i)}</option>`).join("")}</optgroup>`).join(""); }
fillDecisionSelect();
function setDecValue(d) { if (![...lDecision.options].some(o => o.value === d)) { const o = document.createElement("option"); o.textContent = d; lDecision.appendChild(o); } lDecision.value = d; }
function saveDecisions() {
  try { localStorage.setItem(DEC_LAYOUT_KEY, JSON.stringify(DECISIONS)); } catch (_) {}
  fillDecisionSelect(); renderTagGrid();
}
const decHas = d => DECISIONS.some(([, items]) => items.includes(d));
function addCustomDecision(d) {
  if (decHas(d)) return false;
  const g = (DECISIONS.find(([c]) => c === "Outros") || DECISIONS[DECISIONS.length - 1])[1], i = g.indexOf("Outro");
  g.splice(i < 0 ? g.length : i, 0, d); saveDecisions(); return true;
}
function removeDecision(d) {
  for (const [, items] of DECISIONS) { const i = items.indexOf(d); if (i >= 0) items.splice(i, 1); }
  saveDecisions();
  $("#hint").innerHTML = `<b>${esc(d)}</b> saiu do painel. Os lances já marcados com esse nome continuam iguais. <a href="#" id="decUndo">Desfazer</a>`;
}
function renameDecision(from, to) {
  to = to.trim().replace(/\s+/g, " ");
  if (!to || to === from) { renderTagGrid(); return; }
  if (decHas(to)) { renderTagGrid(); $("#hint").innerHTML = `<b>Renomear:</b> já existe uma opção chamada “${esc(to)}”.`; return; }
  for (const [, items] of DECISIONS) { const i = items.indexOf(from); if (i >= 0) items[i] = to; }
  // lances e botões do ao vivo com o nome antigo passam a usar o novo
  let n = 0;
  for (const p of S.panes) { for (const l of p.lances) if (l.decision === from) { l.decision = to; n++; } if (n) markDirty(p); }
  for (const b of LV.btns) if (b.decision === from) b.decision = to;
  lvSaveBtnsNow();
  for (const c of LV.cuts) if (c.decision === from) c.decision = to;
  saveDecisions(); renderLances();
  $("#hint").innerHTML = `<b>Renomeado:</b> “${esc(from)}” agora é “${esc(to)}”.${n ? ` ${n} lance${n > 1 ? "s" : ""} da análise aberta também ${n > 1 ? "foram atualizados" : "foi atualizado"}.` : ""}`;
}
function moveDecision(d, gi, beforeD) {
  const cur = DECISIONS.findIndex(([, it]) => it.includes(d)); if (cur < 0) return;
  const src = DECISIONS[cur][1]; src.splice(src.indexOf(d), 1);
  const dst = DECISIONS[gi][1], j = beforeD ? dst.indexOf(beforeD) : -1;
  dst.splice(j < 0 ? dst.length : j, 0, d);
  saveDecisions();
}
lDecision.value = "Tiro livre";
const lEval = $("#lEval");
for (const [k, v] of Object.entries(EVAL)) {
  const b = document.createElement("button"); b.type = "button"; b.dataset.ev = k; b.style.setProperty("--c", v.color);
  b.innerHTML = `<i></i>${v.label}`;
  b.title = `Marcar como ${v.label.toLowerCase()}`;
  b.addEventListener("click", () => { LF.eval = k; paintEval(); saveLance(); });
  lEval.appendChild(b);
}
function paintEval() { lEval.querySelectorAll("button").forEach(b => { b.classList.toggle("on", b.dataset.ev === LF.eval); b.setAttribute("aria-pressed", b.dataset.ev === LF.eval); }); }
paintEval();
lNote.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); if (LF.editing || LF.eval) saveLance(); else $("#hint").innerHTML = "<b>Falta a avaliação:</b> toque em Correta, Incorreta, Discutível ou Não marcada."; } });
$("#lAdd").addEventListener("click", saveLance);
$("#lCancel").addEventListener("click", () => { LF.editing = null; resetLanceForm(); renderLances(); });
$("#bannerChk").addEventListener("change", e => { S.showBanner = e.target.checked; });

/* painel em duas etapas: 1) decisão  2) avaliação */
function lanceStep(n) {
  $("#lStep1").hidden = n !== 1; $("#lStep2").hidden = n !== 2;
  if (n === 2) paintChips();
}
function paintChips() {
  const d = lDecision.value, other = d === "Outro";
  $("#l2Pill").textContent = d;
  $("#l2OtherWrap").hidden = !other;
}
function pickDecision(d) {
  const p = act();
  if (!p.media) { $("#hint").innerHTML = "Abra um vídeo para marcar lances."; return; }
  countDecisionUse(d);
  setDecValue(d);
  if (LF.swap) { LF.swap = false; lanceStep(2); if (d === "Outro") setTimeout(() => $("#l2Other").focus(), 0); return; }   // trocando a decisão do lance aberto
  if (!$("#lStep2").hidden) { paintChips(); return; }       // já na etapa 2: só troca a decisão
  p.pause(); if (linkedOn()) other().pause();
  LF.editing = null; LF.pend = { t: p.t, T: p.T, pane: p }; LF.eval = null; paintEval();
  lNote.value = ""; $("#l2Other").value = "";
  $("#l2When").innerHTML = `Novo lance em <b>${esc(srcLabel(p, p.t))}</b>`;
  $("#l2Cap").textContent = "Avaliação da decisão: toque para marcar";
  $("#lAdd").hidden = true;
  lanceStep(2);
  $("#hint").innerHTML = d === "Outro" ? `Digite o nome do lance (é o que aparece na caixa) e escolha a avaliação. Esc volta.` : `<b>${esc(d)}</b> em ${esc(srcLabel(p, p.t))}: agora escolha a avaliação (Correta, Incorreta, Discutível ou Não marcada). Esc volta.`;
  if (d === "Outro") setTimeout(() => $("#l2Other").focus(), 0);
}
$("#decEdit").addEventListener("click", () => {
  DECEDIT.on = !DECEDIT.on;
  const b = $("#decEdit"); b.setAttribute("aria-pressed", DECEDIT.on); b.textContent = DECEDIT.on ? "✓ Concluir" : "✎ Editar painel";
  $("#decReset").hidden = !DECEDIT.on; renderTagGrid();
  $("#hint").innerHTML = DECEDIT.on ? "<b>Editando o painel:</b> clique, segure e arraste uma decisão para outra seção ou posição. ✎ renomeia, × exclui. Toque em <b>Concluir</b> ao terminar." : "<b>Painel pronto.</b> Toque numa decisão para marcar o lance.";
});
$("#decReset").addEventListener("click", () => { DECDRAG.undo = { layout: JSON.parse(JSON.stringify(DECISIONS)) }; setDecisions(JSON.parse(JSON.stringify(DEC_DEFAULT))); saveDecisions(); $("#hint").innerHTML = `<b>Decisões padrão restauradas.</b> <a href="#" id="decUndo">Desfazer</a>`; });
$("#l2Swap").addEventListener("click", () => { LF.swap = true; lanceStep(1); $("#hint").innerHTML = "<b>Trocar decisão:</b> toque na decisão certa. O momento do lance continua o mesmo."; });
$("#l2Other").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); if (LF.editing || LF.eval) saveLance(); else $("#hint").innerHTML = "<b>Falta a avaliação:</b> toque em Correta, Incorreta, Discutível ou Não marcada."; } });
function resetLanceForm() { lNote.value = ""; $("#l2Other").value = ""; LF.pend = null; LF.swap = false; $("#lAdd").hidden = true; lanceStep(1); }
function saveLance() {
  const p = act();
  if (!p.media) { setStatus("Abra um vídeo para marcar lances."); return; }
  if (!LF.editing && !LF.pend) { pickDecision(lDecision.value); return; }
  if (!LF.eval) { $("#hint").innerHTML = "<b>Falta a avaliação:</b> toque em Correta, Incorreta, Discutível ou Não marcada."; return; }
  let dec = lDecision.value, added = false;
  if (dec === "Outro") { const typed = $("#l2Other").value.trim().replace(/\s+/g, " "); if (typed) { dec = typed; added = addCustomDecision(typed); } }
  const data = { decision: dec, eval: LF.eval, who: lWho.value, role: lRole.value, team: lTeam.value, pos: lPos.value, note: lNote.value.trim() };
  let msg;
  if (LF.editing && p.lances.includes(LF.editing)) { delete LF.editing.ref; Object.assign(LF.editing, data); msg = "<b>Lance atualizado:</b> "; }
  else {
    const q = LF.pend && LF.pend.pane === p ? LF.pend : { t: p.t, T: p.T };
    const d = p.dur, end = S.bannerDur === Infinity ? d : Math.min(d, q.T + S.bannerDur);
    p.lances.push({ id: uid++, t: q.t, b0: q.T, b1: Math.max(end, q.T + 1 / p.fps), ...data }); p.lances.sort((a, b) => a.t - b.t);
    msg = "<b>Marcado:</b> ";
  }
  $("#hint").innerHTML = msg + `${esc(data.decision)} (${(EVAL[data.eval] || EVAL.ok).label.toLowerCase()}).` + (added ? ` “${esc(dec)}” agora é uma opção fixa do painel, em Outros.` : "");
  LF.editing = null; resetLanceForm(); markDirty(p); renderLances(); renderMarks();
}
function editLance(l) {
  const p = act();
  LF.editing = l; LF.pend = null;
  setDecValue(l.decision); LF.eval = l.eval; LF.swap = false; $("#l2Other").value = ""; paintEval();
  lWho.value = lanceWho(l) || "1"; lRole.value = lanceRole(l); lTeam.value = l.team || ""; lPos.value = l.pos || ""; lNote.value = l.note || "";
  $("#l2When").innerHTML = `Editando lance em <b>${esc(srcLabel(p, l.t))}</b>`;
  $("#l2Cap").textContent = "Avaliação: toque para salvar";
  $("#lAdd").hidden = false;
  lanceStep(2);
}
function renderLances() {
  renderLayers();
  renderEvents(); renderReport(); renderPresentList();
  const p = act(), list = $("#lanceList"), ls = p.lances;
  $("#lanceCount").textContent = ls.length || "";
  const c = { ok: 0, bad: 0, doubt: 0, miss: 0 }; ls.forEach(l => c[l.eval] = (c[l.eval] || 0) + 1);
  const judged = c.ok + c.bad + c.miss;
  $("#lSummary").innerHTML = ls.length ? `
    <span><b style="color:${EVAL.ok.color}">${c.ok}</b> corretas</span>
    <span><b style="color:${EVAL.bad.color}">${c.bad}</b> incorretas</span>
    <span><b style="color:${EVAL.doubt.color}">${c.doubt}</b> discutíveis</span>
    <span><b style="color:${EVAL.miss.color}">${c.miss}</b> não marcadas</span>
    ${judged ? `<span title="Corretas ÷ (corretas + incorretas + não marcadas); discutíveis ficam fora">Acerto <b>${fmt(c.ok / judged * 100, 0)}%</b></span>` : ""}` : "";
  const per = ["1", "2"].map(n => {
    const mine = ls.filter(l => lanceWho(l) === n);
    if (!mine.length) return "";
    const ok = mine.filter(l => l.eval === "ok").length, j = mine.filter(l => l.eval !== "doubt").length;
    return `<span>${esc(refName(p, n))}: <b>${ok}</b>/${j}${j ? ` · <b>${fmt(ok / j * 100, 0)}%</b>` : ""}</span>`;
  }).filter(Boolean).join("");
  $("#lRefSummary").innerHTML = per;
  list.innerHTML = "";
  if (!ls.length) { list.innerHTML = `<li class="note">Pare o vídeo no momento da decisão, escolha o tipo e a avaliação e toque em “Marcar lance”. Cada lance vira um ponto na linha do tempo.</li>`; return; }
  for (const l of ls) {
    const ev = EVAL[l.eval] || EVAL.ok;
    const li = document.createElement("li"); li.className = "ann" + (LF.editing === l ? " editing" : "");
    const meta = [refLabel(p, l), l.team ? teamName(p, l.team) : "", l.pos === "melhorar" ? "posic. a melhorar" : ""].filter(Boolean).join(" · ");
    li.innerHTML = `<span class="dot" style="background:${ev.color}"></span>
      <span class="nm"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.decision)}</span><span class="chip-ev" style="color:${ev.color}">${ev.label}</span></span>
      <span class="acts"></span>
      <span class="when">${srcLabel(p, l.t)} · ${esc(meta)}${l.note ? "<br>" + esc(l.note) : ""}</span>`;
    const x = document.createElement("button"); x.className = "mini"; x.textContent = "×"; x.title = "Excluir lance"; x.setAttribute("aria-label", "Excluir lance " + l.decision);
    x.addEventListener("click", ev2 => { ev2.stopPropagation(); p.lances = p.lances.filter(y => y !== l); if (LF.editing === l) { LF.editing = null; resetLanceForm(); } markDirty(p); renderLances(); renderMarks(); });
    $(".acts", li).appendChild(x);
    li.addEventListener("click", () => { p.pause(); if (linkedOn()) other().pause(); seekAll(p.progAt(l.t)); editLance(l); renderLances(); });
    list.appendChild(li);
  }
}

/* ---------- câmera lenta por trecho ---------- */
const rateTxt = r => fmt(r, r % 1 === 0 ? 0 : Math.abs(r * 10 - Math.round(r * 10)) < 1e-9 ? 1 : 2) + "×";
function renderSlow() {
  renderLayers();
  const p = act(), d = p.slowDraft;
  $("#sFrom").textContent = "Início: " + (d.from != null ? fmtTime(d.from) : "—");
  $("#sTo").textContent = "Fim: " + (d.to != null ? fmtTime(d.to) : "—");
  $("#sFrom").classList.toggle("on", d.from != null);
  $("#sTo").classList.toggle("on", d.to != null);
  const list = $("#slowList"); list.innerHTML = "";
  if (!p.slow.length) { list.innerHTML = `<li class="note">Nenhum trecho. Pare no começo do lance e toque em “Início”, avance até o fim e toque em “Fim”, escolha a velocidade e adicione.</li>`; return; }
  for (const z of p.slow.slice().sort((a, b) => a.from - b.from)) {
    const li = document.createElement("li"); li.className = "ann";
    li.innerHTML = `<span class="dot" style="background:#3fd7ff"></span>
      <span class="nm">Trecho lento<span class="val">${fmt(z.to - z.from, 2)} s</span></span>
      <span class="acts"></span>
      <span class="when">${(sp => sp ? fmtTime(sp[0]) + " → " + fmtTime(sp[1]) : fmtTime(z.from) + " → " + fmtTime(z.to))(slowSpan(p, z))}</span>`;
    const sel = document.createElement("select"); sel.className = "mini"; sel.setAttribute("aria-label", "Velocidade do trecho");
    [0.1, 0.25, 0.5, 0.75].forEach(r => { const o = document.createElement("option"); o.value = r; o.textContent = rateTxt(r); if (r === z.rate) o.selected = true; sel.appendChild(o); });
    sel.addEventListener("click", e => e.stopPropagation());
    sel.addEventListener("change", () => { editSeq(p, () => { z.rate = +sel.value; }); });
    const x = document.createElement("button"); x.className = "mini"; x.textContent = "×"; x.title = "Excluir trecho"; x.setAttribute("aria-label", "Excluir trecho");
    x.addEventListener("click", e => { e.stopPropagation(); editSeq(p, () => { p.slow = p.slow.filter(y => y !== z); }); });
    $(".acts", li).append(sel, x);
    li.addEventListener("click", () => { p.pause(); seekAll(p.progAt(z.from) + 1e-3); });
    list.appendChild(li);
  }
}
$("#sFrom").addEventListener("click", () => { const p = act(); if (!p.media) return; p.slowDraft.from = p.t; if (p.slowDraft.to != null && p.slowDraft.to <= p.t) p.slowDraft.to = null; $("#sNote").textContent = ""; renderSlow(); });
$("#sTo").addEventListener("click", () => { const p = act(); if (!p.media) return; p.slowDraft.to = p.t; if (p.slowDraft.from != null && p.slowDraft.from >= p.t) p.slowDraft.from = null; $("#sNote").textContent = ""; renderSlow(); });
$("#sFromZone").addEventListener("click", () => {
  const p = act(); if (!p.media) return;
  if (p.inPt == null && p.outPt == null) { $("#sNote").textContent = "Nenhuma zona marcada. Use os botões Início e Fim da barra de reprodução, ou os de cima."; return; }
  p.slowDraft = { from: p.srcAt(p.inPt ?? 0), to: p.srcAt(p.outPt ?? p.dur) }; $("#sNote").textContent = ""; renderSlow();
});
$("#sAdd").addEventListener("click", () => {
  const p = act(), d = p.slowDraft, note = $("#sNote");
  if (!p.media) { note.textContent = "Abra um vídeo primeiro."; return; }
  if (d.from == null || d.to == null) { note.textContent = "Marque o início e o fim do trecho."; return; }
  if (d.to - d.from < 1 / p.fps) { note.textContent = "O fim precisa vir depois do início."; return; }
  const z = { id: uid++, from: d.from, to: d.to, rate: +$("#sRate").value };
  p.slowDraft = { from: null, to: null };
  editSeq(p, () => { p.slow = p.slow.filter(y => y.to <= z.from || y.from >= z.to); p.slow.push(z); });
  note.textContent = `Trecho adicionado: ${fmt(z.to - z.from, 2)} s em ${rateTxt(z.rate)}.`;
});

function scaledDur(p, from, to, base, use) {
  const cuts = [from, to];
  if (use) p.slow.forEach(z => { if (z.from > from && z.from < to) cuts.push(z.from); if (z.to > from && z.to < to) cuts.push(z.to); });
  cuts.sort((a, b) => a - b);
  let s = 0;
  for (let i = 1; i < cuts.length; i++) s += (cuts[i] - cuts[i - 1]) / rateAt(p, (cuts[i] + cuts[i - 1]) / 2, base, use);
  return s;
}
