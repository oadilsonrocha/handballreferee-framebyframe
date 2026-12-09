/* ---------- áreas de trabalho ---------- */
const WS_HINT = {
  home: "",
  library: "<b>Biblioteca:</b> adicione os vídeos do jogo e abra as análises salvas.",
  edit: "<b>Edição:</b> marque os lances no painel à direita (teclas 1 a 0), desenhe e meça com as ferramentas à esquerda, e alterne entre Eventos e Camadas embaixo do vídeo.",
  present: "<b>Apresentar:</b> reproduza a sequência de lances para a equipe de arbitragem.",
};
function setWS(ws) {
  const app = $("#app");
  if (app.dataset.ws === ws) return;
  if (app.dataset.ws === "present") prStop();
  app.dataset.ws = ws;
  document.querySelectorAll(".ws-tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.ws === ws));
  try { localStorage.setItem("handballreferee.ws", ws); } catch (_) {}
  if (ws !== "edit" && S.tool !== "select") setTool("select");
  $("#hint").innerHTML = WS_HINT[ws];
  refreshAll();
}
document.querySelectorAll(".ws-tabs button").forEach(b => b.addEventListener("click", () => setWS(b.dataset.ws)));

/* painel de lances */
const DECEDIT = { on: false };
function renderTagGrid() {
  const g = $("#tagGrid"); g.innerHTML = ""; g.classList.toggle("editing", DECEDIT.on);
  let k = 0, host = g;
  if (!DECEDIT.on) {
    const top = topDecisions(6);
    if (top.length) {
      const tc = mk("span", "tg-cap tg-topcap"); tc.textContent = "Mais usados";
      const tr = mk("div", "tg-row tg-toprow");
      for (const d of top) { const b = mk("button", "tag"); b.type = "button"; b.style.paddingLeft = "10px"; b.textContent = d; b.dataset.d = d; b.title = `Marcar “${d}” neste quadro`; b.addEventListener("click", () => pickDecision(d)); tr.appendChild(b); }
      g.append(tc, tr);
    }
    const det = mk("details", "tg-all"); det.id = "tgAll"; det.open = tgAllOpen();
    const sm = mk("summary"); sm.textContent = `Todos os tipos de lance (${DECISIONS.reduce((n, [, it]) => n + it.length, 0)})`; det.appendChild(sm);
    det.addEventListener("toggle", () => { if (!TAGQ.q.trim()) { try { localStorage.setItem("handballreferee.tgall", det.open ? "1" : "0"); } catch (_) {} } });
    host = mk("div", "tg-allbody"); det.appendChild(host); g.appendChild(det);
  }
  DECISIONS.forEach(([cap, items], gi) => {
    const c = mk("span", "tg-cap"); c.textContent = cap;
    const row = mk("div", "tg-row");
    for (const d of items) {
      const key = k < 10 ? "1234567890"[k] : null; k++;
      const b = mk("button", "tag"); b.type = "button";
      b.innerHTML = (key ? `<kbd>${key}</kbd>` : "") + esc(d);
      if (!key) b.style.paddingLeft = "10px";
      b.title = key ? `Marcar “${d}” neste quadro (tecla ${key})` : `Marcar “${d}” neste quadro`;
      b.addEventListener("click", () => { if (DECEDIT.on) { $("#hint").innerHTML = "<b>Editando o painel:</b> arraste para mover, ✎ renomeia, × exclui. Toque em <b>Concluir</b> para voltar a marcar lances."; return; } pickDecision(d); });
      if (!DEC_DEFAULT_NAMES.has(d)) b.classList.add("custom");
      b.dataset.d = d;
      if (DECEDIT.on) {
      b.draggable = true;
      b.addEventListener("dragstart", e => { DECDRAG.d = d; e.dataTransfer.setData("text/x-hr-dec", d); e.dataTransfer.effectAllowed = "move"; setTimeout(() => b.classList.add("dragging"), 0); });
      b.addEventListener("dragend", () => { DECDRAG.d = null; b.classList.remove("dragging"); clearDecDrop(); });
      if (d !== "Outro") {
        const ed = mk("span", "tag-e"); ed.textContent = "✎"; ed.title = `Renomear “${d}”`;
        ed.addEventListener("click", e => { e.stopPropagation(); decRenameUI(b, d); });
        const x = mk("span", "tag-x"); x.textContent = "×"; x.title = `Excluir “${d}” do painel`;
        x.addEventListener("click", e => { e.stopPropagation(); DECDRAG.undo = { d, layout: JSON.parse(JSON.stringify(DECISIONS)) }; removeDecision(d); });
        b.append(ed, x);
      }
      }
      row.appendChild(b);
    }
    row.dataset.g = String(gi);
    row.addEventListener("dragover", e => {
      if (!DECDRAG.d) return; e.preventDefault(); e.dataTransfer.dropEffect = "move";
      clearDecDrop(); const t = decDropTarget(row, e);
      if (t) t.classList.add("drop-before"); else row.classList.add("drop-end");
    });
    row.addEventListener("dragleave", e => { if (!row.contains(e.relatedTarget)) clearDecDrop(); });
    row.addEventListener("drop", e => {
      if (!DECDRAG.d) return; e.preventDefault();
      const t = decDropTarget(row, e), d = DECDRAG.d; clearDecDrop();
      if (t && t.dataset.d === d) return;
      moveDecision(d, gi, t ? t.dataset.d : null);
      $("#hint").innerHTML = `<b>${esc(d)}</b> agora está em ${esc(DECISIONS[gi][0])}.`;
    });
    c.addEventListener("dragover", e => { if (DECDRAG.d) { e.preventDefault(); clearDecDrop(); row.classList.add("drop-end"); } });
    c.addEventListener("drop", e => { if (!DECDRAG.d) return; e.preventDefault(); const d = DECDRAG.d; clearDecDrop(); moveDecision(d, gi, null); $("#hint").innerHTML = `<b>${esc(d)}</b> agora está em ${esc(DECISIONS[gi][0])}.`; });
    host.append(c, row);
  });
  applyTagSearch();
}
function tgAllOpen() { try { return localStorage.getItem("handballreferee.tgall") === "1"; } catch (_) { return false; } }
function topDecisions(n) {
  let use = {}; try { use = JSON.parse(localStorage.getItem("handballreferee.decUse") || "{}") || {}; } catch (_) {}
  const all = DECISIONS.flatMap(([, it]) => it).filter(d => d !== "Outro");
  const ranked = all.filter(d => use[d] > 0).sort((a, b) => use[b] - use[a]);
  for (const d of ["Passos", "Tiro de 7 metros", "Falta de ataque", "Gol válido", "Exclusão de 2 minutos", "Tiro livre"]) if (ranked.length < n && all.includes(d) && !ranked.includes(d)) ranked.push(d);
  return ranked.slice(0, n);
}
function countDecisionUse(d) { try { const u = JSON.parse(localStorage.getItem("handballreferee.decUse") || "{}") || {}; u[d] = (u[d] || 0) + 1; localStorage.setItem("handballreferee.decUse", JSON.stringify(u)); } catch (_) {} }
const normTxt = x => String(x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function applyTagSearch() {
  const g = $("#tagGrid"), q = normTxt(TAGQ.q.trim()), det = $("#tgAll");
  g.querySelectorAll(".hide-s").forEach(x => x.classList.remove("hide-s"));
  if (!q || DECEDIT.on) { if (det && !q) det.open = tgAllOpen(); return; }
  if (det) det.open = true;
  g.querySelectorAll(".tg-topcap, .tg-toprow").forEach(x => x.classList.add("hide-s"));
  g.querySelectorAll(".tg-row:not(.tg-toprow)").forEach(row => {
    let vis = 0;
    row.querySelectorAll(".tag").forEach(b => { const m = normTxt(b.dataset.d || b.textContent).includes(q); b.classList.toggle("hide-s", !m); if (m) vis++; });
    if (!vis) { row.classList.add("hide-s"); const c = row.previousElementSibling; if (c && c.classList.contains("tg-cap")) c.classList.add("hide-s"); }
  });
}
$("#tagSearch").addEventListener("input", e => { TAGQ.q = e.target.value; applyTagSearch(); });
$("#tagSearch").addEventListener("keydown", e => {
  e.stopPropagation();
  if (e.key === "Enter") { const b = [...$("#tagGrid").querySelectorAll(".tg-row:not(.tg-toprow) .tag")].find(x => !x.classList.contains("hide-s")); if (TAGQ.q.trim() && b) { e.preventDefault(); const d = b.dataset.d; e.target.value = ""; TAGQ.q = ""; applyTagSearch(); e.target.blur(); pickDecision(d); } }
  else if (e.key === "Escape") { e.target.value = ""; TAGQ.q = ""; applyTagSearch(); e.target.blur(); }
});
const DECDRAG = { d: null, undo: null };
function clearDecDrop() { document.querySelectorAll("#tagGrid .drop-before, #tagGrid .drop-end").forEach(x => x.classList.remove("drop-before", "drop-end")); }
function decDropTarget(row, e) {
  // o botão mais próximo do ponteiro; solta antes dele (ou no fim da categoria)
  const bs = [...row.querySelectorAll(".tag:not(.dragging)")];
  for (const b of bs) { const r = b.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) return b; }
  return null;
}
function decRenameUI(b, d) {
  const inp = mk("input", "inp tag-edit"); inp.value = d; inp.maxLength = 60; inp.setAttribute("aria-label", "Novo nome");
  b.replaceWith(inp);
  let done = false, ready = false;
  const fin = ok => { if (done) return; done = true; if (ok) renameDecision(d, inp.value); else renderTagGrid(); };
  const onKey = e => {
    if (document.activeElement !== inp && !inp.isConnected) { document.removeEventListener("keydown", onKey, true); return; }
    if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); document.removeEventListener("keydown", onKey, true); fin(e.key === "Enter"); }
    else if (document.activeElement === inp) e.stopImmediatePropagation();   // digitar não aciona atalhos do app
  };
  document.addEventListener("keydown", onKey, true);
  // foco depois que o clique termina, senão o navegador tira o foco do campo
  setTimeout(() => { inp.focus(); inp.select(); ready = true; }, 30);
  inp.addEventListener("blur", () => { if (ready) setTimeout(() => { if (document.activeElement !== inp) { document.removeEventListener("keydown", onKey, true); fin(true); } }, 0); });
  inp.addEventListener("mousedown", e => e.stopPropagation());
}
document.addEventListener("click", e => {
  if (e.target && e.target.id === "decUndo") { e.preventDefault(); if (DECDRAG.undo) { setDecisions(DECDRAG.undo.layout); DECDRAG.undo = null; saveDecisions(); $("#hint").innerHTML = "<b>Desfeito:</b> a opção voltou ao painel."; } }
});
renderTagGrid();
resetLanceForm();

/* lista de eventos */
S.evFilter = { dec: "", ev: "", ref: "" };
const fDec = $("#fDec"), fEval = $("#fEval"), fRef = $("#fRef");
function filterEvents(p) {
  const f = S.evFilter;
  return p.lances.filter(l => (!f.dec || l.decision === f.dec) && (!f.ev || (f.ev === "review" ? l.eval !== "ok" : l.eval === f.ev)) && (!f.ref || lanceWho(l) === f.ref));
}
function renderEventFilters() {
  const p = act(), decs = [...new Set(p.lances.map(l => l.decision))];
  if (!decs.includes(S.evFilter.dec)) S.evFilter.dec = "";
  fDec.innerHTML = `<option value="">Todas as decisões</option>`;
  decs.forEach(d => { const o = document.createElement("option"); o.value = d; o.textContent = d; fDec.appendChild(o); });
  fDec.value = S.evFilter.dec;
  fRef.innerHTML = `<option value="">Todos os árbitros</option><option value="1"></option><option value="2"></option><option value="dupla">Dupla</option>`;
  fRef.options[1].textContent = refName(p, "1"); fRef.options[2].textContent = refName(p, "2");
  fRef.value = S.evFilter.ref; fEval.value = S.evFilter.ev;
}
function renderEvents() {
  renderEventFilters();
  const p = act(), body = $("#evBody"), ls = filterEvents(p);
  $("#btEvCount").textContent = p.lances.length ? `(${p.lances.length})` : "";
  $("#evCount").textContent = p.lances.length ? `(${ls.length}${ls.length !== p.lances.length ? " de " + p.lances.length : ""})` : "";
  body.innerHTML = "";
  if (!ls.length) {
    body.innerHTML = `<tr><td colspan="7" class="ev-empty">${p.lances.length ? "Nenhum lance com esses filtros." : "Nenhum lance ainda. Use o painel de lances à direita para marcar as decisões."}</td></tr>`;
    return;
  }
  for (const l of ls) {
    const ev = EVAL[l.eval] || EVAL.ok, tr = document.createElement("tr");
    if (LF.editing === l) tr.className = "cur";
    tr.innerHTML = `<td class="t">${srcLabel(p, l.t)}</td><td></td><td><span class="chip-ev" style="color:${ev.color}">${ev.label}</span></td><td></td><td></td><td class="note-c"></td><td></td>`;
    tr.children[1].textContent = l.decision;
    tr.children[3].textContent = refLabel(p, l) || "—";
    tr.children[4].textContent = l.team ? teamName(p, l.team) : "—";
    tr.children[5].textContent = l.note || "";
    const x = mk("button", "mini"); x.textContent = "×"; x.title = "Excluir lance"; x.setAttribute("aria-label", "Excluir lance " + l.decision);
    x.addEventListener("click", e => { e.stopPropagation(); p.lances = p.lances.filter(y => y !== l); if (LF.editing === l) { LF.editing = null; resetLanceForm(); } markDirty(p); renderLances(); renderMarks(); });
    tr.children[6].appendChild(x);
    tr.addEventListener("click", () => { p.pause(); if (linkedOn()) other().pause(); seekAll(p.progAt(l.t)); editLance(l); renderLances(); });
    body.appendChild(tr);
  }
}
fDec.addEventListener("change", () => { S.evFilter.dec = fDec.value; renderEvents(); renderPresentList(); });
fEval.addEventListener("change", () => { S.evFilter.ev = fEval.value; renderEvents(); renderPresentList(); });
fRef.addEventListener("change", () => { S.evFilter.ref = fRef.value; renderEvents(); renderPresentList(); });
$("#fClear").addEventListener("click", () => { S.evFilter = { dec: "", ev: "", ref: "" }; renderEvents(); renderPresentList(); });
$("#evCsv").addEventListener("click", async () => {
  const p = act(), ls = filterEvents(p), hint = $("#hint");
  if (!ls.length) { hint.innerHTML = "Não há eventos para exportar com esses filtros."; return; }
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Tempo", "Quadro", "Decisão", "Avaliação", "Árbitro", "Posição", "Equipe", "Posicionamento", "Observação"].map(q).join(";")];
  for (const l of ls) {
    const w = lanceWho(l), r = lanceRole(l);
    rows.push([srcLabel(p, l.t), Math.floor(l.t * p.fps + 1e-4), l.decision, (EVAL[l.eval] || EVAL.ok).label,
      w === "dupla" ? "Dupla" : w ? refName(p, w) : "", ROLE_NAME[r] || "",
      l.team ? teamName(p, l.team) : "", POS_NAME[l.pos] || "", l.note || ""].map(q).join(";"));
  }
  const dl = await getDownloads();
  if (!dl) { hint.innerHTML = "Baixar arquivos não está disponível nesta visualização."; return; }
  try { await dl.save({ filename: safeName((p.title || "eventos") + " - eventos") + ".csv", data: "﻿" + rows.join("\r\n") }); hint.innerHTML = `<b>Planilha salva:</b> ${ls.length} eventos.`; }
  catch (e) { hint.innerHTML = e && e.code === "declined" ? "Download cancelado." : "Não foi possível baixar agora."; }
});

/* relatório */
function renderReport() {
  const p = act(), el = $("#report"), ls = p.lances;
  if (!ls.length) { el.innerHTML = `<p class="note">O relatório aparece quando houver lances marcados.</p>`; return; }
  const cnt = a => { const c = { ok: 0, bad: 0, doubt: 0, miss: 0 }; a.forEach(l => c[l.eval] = (c[l.eval] || 0) + 1); return c; };
  const acc = c => { const j = c.ok + c.bad + c.miss; return j ? Math.round(c.ok / j * 100) + "%" : "—"; };
  const bar = c => { const tot = c.ok + c.bad + c.doubt + c.miss || 1; return `<div class="rep-bar">${["ok", "bad", "doubt", "miss"].map(k => c[k] ? `<i style="width:${c[k] / tot * 100}%;background:${EVAL[k].color}" title="${EVAL[k].label}: ${c[k]}"></i>` : "").join("")}</div>`; };
  const c = cnt(ls);
  let h = `<div class="rep-grid"><div class="rep-kpis">
    <div class="rep-kpi"><b>${ls.length}</b><span>lances</span></div>
    <div class="rep-kpi"><b>${acc(c)}</b><span>acerto geral</span></div>
    <div class="rep-kpi"><b>${c.bad + c.miss}</b><span>erros e omissões</span></div></div>
    <div class="rep-legend">${Object.values(EVAL).map(v => `<span><i style="background:${v.color}"></i>${v.label}</span>`).join("")}</div>`;
  const refs = ["1", "2", "dupla"].map(n => [n, ls.filter(l => lanceWho(l) === n)]).filter(([, m]) => m.length);
  if (refs.length) {
    h += `<span class="rep-cap">Por árbitro</span><div class="rep-rows">`;
    for (const [n, m] of refs) { const cc = cnt(m); h += `<div class="rep-row"><span class="nm">${esc(n === "dupla" ? "Dupla" : refName(p, n))} · acerto ${acc(cc)}</span><span class="n">${m.length}</span>${bar(cc)}</div>`; }
    h += `</div>`;
  }
  const by = {}; ls.forEach(l => (by[l.decision] = by[l.decision] || []).push(l));
  h += `<span class="rep-cap">Por decisão</span><div class="rep-rows">`;
  Object.entries(by).sort((a, b) => b[1].length - a[1].length).forEach(([d, m]) => { h += `<div class="rep-row"><span class="nm">${esc(d)}</span><span class="n">${m.length}</span>${bar(cnt(m))}</div>`; });
  h += `</div>`;
  const posM = ls.filter(l => l.pos === "melhorar").length;
  if (posM) h += `<p class="note">${posM} lance${posM > 1 ? "s" : ""} com posicionamento a melhorar.</p>`;
  el.innerHTML = h + `</div>`;
}

/* apresentar */
const PR = { on: false, idx: -1, end: 0, cur: null, held: false, holding: false, timer: null };
function prItems() { return filterEvents(act()).slice().sort((a, b) => a.t - b.t); }
function renderPresentList() {
  const list = $("#prList"), items = prItems();
  $("#prCount").textContent = items.length || "";
  list.innerHTML = "";
  if (!items.length) { list.innerHTML = `<li class="note">Nenhum lance para apresentar. Marque lances na Edição ou ajuste os filtros.</li>`; return; }
  items.forEach((l, i) => {
    const ev = EVAL[l.eval] || EVAL.ok, li = mk("li", "ann" + (i === PR.idx ? " cur" : ""));
    li.innerHTML = `<span class="dot" style="background:${ev.color}"></span><span class="nm"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span><span class="chip-ev" style="color:${ev.color}">${ev.label}</span></span><span class="acts"></span><span class="when">${i + 1}. ${srcLabel(act(), l.t)}</span>`;
    li.querySelector(".nm span").textContent = l.decision;
    li.addEventListener("click", () => prGo(i, true));
    list.appendChild(li);
  });
}
function prGo(i, play) {
  const p = act(); if (!p.media) return;
  const items = prItems(); if (!items.length) return;
  clearTimeout(PR.timer);
  PR.idx = clamp(i, 0, items.length - 1);
  const l = items[PR.idx], [b, a] = $("#prAround").value.split(",").map(Number);
  const Tl = p.progAt(l.t);
  PR.cur = l; PR.Tl = Tl; PR.end = Math.min(p.dur, Tl + a); PR.held = false;
  p.pause(); if (linkedOn()) other().pause();
  seekAll(Math.max(0, Tl - b));
  PR.on = !!play;
  if (play) { PR.holding = true; PR.timer = setTimeout(() => { PR.holding = false; if (PR.on) p.play(); }, 120); }
  $("#prPlay").textContent = PR.on ? "Parar" : "Reproduzir sequência";
  renderPresentList();
}
function prStop() {
  PR.on = false; PR.holding = false; clearTimeout(PR.timer);
  const p = act(); if (p.media) p.pause();
  $("#prPlay").textContent = "Reproduzir sequência";
}
function prTick() {
  if (!PR.on || PR.holding) return;
  const p = act(), m = p.media; if (!m || !PR.cur) return;
  const hold = +$("#prHold").value;
  if (hold && !PR.held && p.T >= PR.Tl) {
    PR.held = true; PR.holding = true; p.pause(); p.seekProg(PR.Tl);
    PR.timer = setTimeout(() => { PR.holding = false; if (PR.on) p.play(); }, hold * 1000);
    return;
  }
  if (p.T >= PR.end - 1e-3) {
    p.pause();
    if ($("#prAuto").checked && PR.idx < prItems().length - 1) { PR.holding = true; PR.timer = setTimeout(() => { PR.holding = false; if (PR.on) prGo(PR.idx + 1, true); }, 700); }
    else prStop();
  } else if (!p.playing) prStop();
}
$("#prPlay").addEventListener("click", () => { if (PR.on) prStop(); else prGo(PR.idx < 0 ? 0 : PR.idx, true); });
$("#prPrev").addEventListener("click", () => prGo(PR.idx - 1, PR.on));
$("#prNext").addEventListener("click", () => prGo(PR.idx + 1, PR.on));

/* biblioteca e bandeja */
const LIB = [];
function libAdd(file) {
  let it = LIB.find(x => x.name === file.name && x.size === file.size);
  if (!it) { it = { id: uid++, file, name: file.name, size: file.size, duration: 0, thumb: "" }; LIB.push(it); makeThumb(it); }
  renderLibrary(); renderTray();
  return it;
}
function makeThumb(it) {
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto";
  const url = URL.createObjectURL(it.file);
  const done = () => { URL.revokeObjectURL(url); v.removeAttribute("src"); try { v.load(); } catch (_) {} };
  v.addEventListener("loadeddata", () => { it.duration = isFinite(v.duration) ? v.duration : 0; v.currentTime = Math.min(1, (it.duration || 2) / 3); }, { once: true });
  v.addEventListener("seeked", () => {
    try {
      const c = document.createElement("canvas"); c.width = 320; c.height = 180;
      const ctx = c.getContext("2d"); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 320, 180);
      const k = Math.min(320 / v.videoWidth, 180 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
      ctx.drawImage(v, (320 - w) / 2, (180 - h) / 2, w, h);
      it.thumb = c.toDataURL("image/jpeg", 0.75);
    } catch (_) {}
    done(); renderLibrary(); renderTray();
  }, { once: true });
  v.addEventListener("error", () => { it.error = true; done(); renderLibrary(); }, { once: true });
  v.src = url;
}
const isOpen = it => S.panes.some(p => p.media && !p.sample && (p.media.clips ? p.media.clips.some(c => c.m && c.name === it.name) : p.name === it.name && p.fileSize === it.size));
let libArmed = null;
function libOpen(it, idx, btn) {
  const p = S.panes[idx];
  if (p.media && !p.sample && p.dirty && (p.ann.length || p.lances.length) && libArmed !== it.id + ":" + idx) {
    libArmed = it.id + ":" + idx; setTimeout(() => { if (libArmed === it.id + ":" + idx) libArmed = null; }, 4000);
    $("#hint").innerHTML = "<b>Atenção:</b> a análise aberta tem alterações não salvas. Toque de novo para trocar de vídeo mesmo assim.";
    if (btn) btn.textContent = "Trocar mesmo assim";
    return;
  }
  libArmed = null;
  if (idx === 1 && !S.compare) $("#compareBtn").click();
  setActive(idx);
  if ($("#app").dataset.ws === "library") setWS("edit");
  p.loadFile(it.file);
}
function renderLibrary() {
  const g = $("#libGrid"); if (!g) return;
  g.innerHTML = "";
  if (!LIB.length) { g.innerHTML = `<p class="lib-empty">Nenhum vídeo ainda. Adicione os vídeos do jogo, como 1º e 2º tempo ou ângulos de câmera diferentes.</p>`; return; }
  for (const it of LIB) {
    const card = mk("article", "lib-card" + (isOpen(it) ? " cur" : ""));
    card.innerHTML = `${it.thumb ? `<img class="lib-thumb" alt="">` : `<div class="lib-thumb"></div>`}<div class="lib-meta"><b></b><span></span></div><div class="lib-acts"></div>`;
    if (it.thumb) $("img", card).src = it.thumb;
    $("b", card).textContent = it.name; card.title = it.name;
    $(".lib-meta span", card).textContent = it.error ? "formato não suportado neste navegador" : `${it.duration ? fmtTime(it.duration).slice(0, 5) : "—"} · ${fmt(it.size / 1048576, 1)} MB`;
    const acts = $(".lib-acts", card);
    const a = mk("button", "btn primary"); a.type = "button"; a.textContent = isOpen(it) ? "Aberto" : "Abrir"; a.addEventListener("click", () => libOpen(it, S.active, a));
    const q = mk("button", "btn"); q.type = "button"; q.textContent = "+ Sequência"; q.title = "Coloca este vídeo no fim da sequência do projeto aberto";
    q.addEventListener("click", () => { const pa = act(); if ($("#app").dataset.ws === "library") setWS("edit"); pa.addClips([it.file]); });
    if (act().media && !act().sample) acts.append(q);
    const b = mk("button", "btn"); b.type = "button"; b.textContent = "Abrir em B"; b.title = "Abrir no segundo painel para comparar"; b.addEventListener("click", () => libOpen(it, 1, b));
    const r = mk("button", "btn ghost"); r.type = "button"; r.textContent = "Remover"; r.title = "Tirar da lista da sessão"; r.addEventListener("click", () => { LIB.splice(LIB.indexOf(it), 1); renderLibrary(); renderTray(); });
    acts.append(a, b, r);
    g.appendChild(card);
  }
}
/* bandeja: vídeos carregados ficam aqui; tocar coloca na linha do tempo, arrastar escolhe a posição */
function trayUses(it) { const p = act(); return p.media && !p.sample && p.media.clips ? p.media.clips.filter(c => c.name === it.name && (!c.size || c.size === it.size)).length : 0; }
function trayUse(it) {
  const p = act();
  if (it.error) { $("#hint").innerHTML = `<b>Não abriu:</b> ${esc(it.name)}. Converta para MP4 (H.264).`; return; }
  if (!p.media || p.sample || !p.media.clips) { libOpen(it, S.active, null); return; }
  p.addClips([it.file]).then(() => { $("#hint").innerHTML = `<b>Na linha do tempo:</b> ${esc(it.name)} entrou no fim da sequência. Arraste da bandeja para a faixa Vídeo para escolher a posição.`; });
}
const TRAYSEL = { it: null };
function traySelect(x) { TRAYSEL.it = TRAYSEL.it === x ? null : x; renderTray(); }
function trayActs(x, add, del) {
  const g = mk("div", "tray-acts"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Ações do vídeo selecionado");
  const a = mk("button", "btn primary"); a.type = "button"; a.innerHTML = `${sv('<path d="M12 5v14M5 12h14"/>')}<span>Adicionar</span>`; a.title = "Coloca no fim da linha do tempo";
  a.addEventListener("click", () => { TRAYSEL.it = null; add(); renderTray(); });
  const d = mk("button", "btn danger"); d.type = "button"; d.innerHTML = `${sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}<span>Excluir</span>`; d.title = "Tira da bandeja (o que já está na linha do tempo continua)";
  d.addEventListener("click", () => { TRAYSEL.it = null; del(); renderTray(); });
  g.append(a, d); return g;
}
function renderTray() {
  const tray = $("#tray"), box = $("#trayItems"); if (!tray) return;
  box.innerHTML = "";
  if (TRAYSEL.it && !LIB.includes(TRAYSEL.it) && !LV.cuts.includes(TRAYSEL.it)) TRAYSEL.it = null;
  if (!LIB.length && !LV.cuts.length) { const e = mk("span", "tray-empty"); e.textContent = "Carregue vários vídeos aqui (ou arraste os arquivos). Toque em um para selecionar e escolher Adicionar ou Excluir."; box.appendChild(e); }
  const p = act(), proj = p.media && !p.sample && p.media.clips;
  for (const it of LIB) {
    const n = trayUses(it);
    const sel = TRAYSEL.it === it;
    const b = mk("button", "tray-item" + (n ? " cur" : "") + (sel ? " sel" : "")); b.type = "button"; b.setAttribute("aria-pressed", String(sel));
    b.title = `Toque para selecionar ${it.name}${proj ? "; arraste até a faixa Vídeo para escolher a posição" : ""}. Dois toques adicionam direto.`;
    b.innerHTML = `<img alt=""><span></span>${n ? `<b class="tray-n">${n}×</b>` : ""}`;
    if (it.thumb) $("img", b).src = it.thumb; else $("img", b).remove();
    $("span", b).textContent = it.name;
    b.addEventListener("click", () => traySelect(it));
    b.addEventListener("dblclick", () => { TRAYSEL.it = null; trayUse(it); renderTray(); });
    if (proj) {
      b.draggable = true;
      b.addEventListener("dragstart", e => { e.dataTransfer.setData("text/x-hr-lib", String(it.id)); e.dataTransfer.effectAllowed = "copy"; });
    }
    box.appendChild(b);
    if (sel) box.appendChild(trayActs(it, () => trayUse(it), () => { LIB.splice(LIB.indexOf(it), 1); renderLibrary(); $("#hint").innerHTML = `<b>Bandeja:</b> ${esc(it.name)} saiu da bandeja.`; }));
  }
  for (const c of LV.cuts) {
    if (!c.ready) continue;
    const sel = TRAYSEL.it === c;
    const b = mk("button", "tray-item tray-clip" + (sel ? " sel" : "")); b.type = "button"; b.setAttribute("aria-pressed", String(sel));
    b.title = `Corte da live: ${ltime(c.a)} a ${ltime(c.b)}. Toque para selecionar; dois toques mandam para a linha do tempo.`;
    b.innerHTML = `${c.thumb ? `<img alt="">` : ""}<span></span><b class="tray-cut">✂ ${fmt(c.b - c.a, 1)} s</b>${c.sent ? `<b class="tray-n">${c.sent}×</b>` : ""}`;
    if (c.thumb) $("img", b).src = c.thumb;
    $("span", b).textContent = cutLabel(c) ? `${c.name} - ${cutLabel(c)}` : c.name;
    b.addEventListener("click", () => traySelect(c));
    b.addEventListener("dblclick", () => { TRAYSEL.it = null; liveSend(c); renderTray(); });
    box.appendChild(b);
    if (sel) box.appendChild(trayActs(c, () => liveSend(c), () => { LV.cuts.splice(LV.cuts.indexOf(c), 1); try { liveList(); } catch (_) {} $("#hint").innerHTML = "<b>Bandeja:</b> o corte saiu da bandeja (continua na lista do Ao vivo, se ela estiver aberta)."; }));
  }
}
$("#trayAdd").addEventListener("click", () => $("#trayFile").click());
$("#trayFile").addEventListener("change", e => { const fs = [...e.target.files]; e.target.value = ""; trayLoad(fs); });
function trayLoad(fs) {
  fs = fs.filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name));
  if (!fs.length) return;
  fs.forEach(f => libAdd(f));
  $("#hint").innerHTML = `<b>Bandeja:</b> ${fs.length} vídeo${fs.length > 1 ? "s" : ""} carregado${fs.length > 1 ? "s" : ""}. Toque em um para selecionar e escolha <b>Adicionar</b> ou <b>Excluir</b>${act().media && !act().sample ? ", ou arraste até a faixa Vídeo" : ""}.`;
}
{
  const tray = $("#tray");
  tray.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); tray.classList.add("drop"); } });
  tray.addEventListener("dragleave", () => tray.classList.remove("drop"));
  tray.addEventListener("drop", e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); tray.classList.remove("drop"); trayLoad([...e.dataTransfer.files]); });
}
$("#libAdd").addEventListener("click", () => $("#libFile").click());
$("#libFile").addEventListener("change", e => { [...e.target.files].forEach(libAdd); e.target.value = ""; });
const libEl = $("#library"), dropEl = $("#libDrop");
libEl.addEventListener("dragover", e => { e.preventDefault(); dropEl.classList.add("on"); });
libEl.addEventListener("dragleave", e => { if (!libEl.contains(e.relatedTarget)) dropEl.classList.remove("on"); });
libEl.addEventListener("drop", e => { e.preventDefault(); dropEl.classList.remove("on"); [...e.dataTransfer.files].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name)).forEach(libAdd); });
(function moveSaved() {
  const col = $("#libSavedCol"), sec = $("#savedSec");
  const row = mk("div", "row2");
  const o = mk("button", "btn"); o.type = "button"; o.textContent = "Abrir arquivo de análise"; o.addEventListener("click", () => $("#aFile").click());
  row.appendChild(o);
  col.append(row, sec);
})();

/* ---------- teclado ---------- */
document.addEventListener("keyup", e => { if (e.key === " " && e.target && e.target.tagName === "BUTTON") e.preventDefault(); }, true);
document.addEventListener("keydown", e => {
  if (!$("#liveModal").hidden) { liveKey(e); return; }
  const tg = e.target;
  if (tg && (tg.tagName === "INPUT" && tg.type !== "range" || tg.tagName === "SELECT" || tg.tagName === "TEXTAREA")) return;
  const k = e.key;
  if (/^[0-9]$/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey && $("#app").dataset.ws === "edit") {
    const d = DECISIONS.flatMap(x => x[1])[k === "0" ? 9 : +k - 1];
    if (d && !DECEDIT.on) { e.preventDefault(); pickDecision(d); }
    return;
  }
  if (k === " ") { e.preventDefault(); if (tg && tg.tagName === "BUTTON") tg.blur(); if (!e.repeat) togglePlay(); }
  else if (k === "ArrowRight") { e.preventDefault(); stepAll(e.shiftKey ? 10 : 1); }
  else if (k === "ArrowLeft") { e.preventDefault(); stepAll(e.shiftKey ? -10 : -1); }
  else if (k === "Home") { e.preventDefault(); $("#bStart").click(); }
  else if (k === "End") { e.preventDefault(); $("#bEnd").click(); }
  else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && /^[cxv]$/i.test(k) && $("#app").dataset.ws === "edit" && act().media && !(window.getSelection && String(window.getSelection()).length)) {
    e.preventDefault(); const kk = k.toLowerCase(); if (kk === "c") copyClip(); else if (kk === "x") cutClip(); else pasteClip();
  }
  else if ((k === "[" || k === "]") && !e.metaKey && !e.ctrlKey && $("#app").dataset.ws === "edit" && act().media) { e.preventDefault(); auJump(k === "]" ? 1 : -1); }
  else if ((k === "z" || k === "Z") && (e.metaKey || e.ctrlKey) && e.shiftKey) { e.preventDefault(); histRedo(); }
  else if ((k === "z" || k === "Z") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); histUndo(); }
  else if ((k === "y" || k === "Y") && e.ctrlKey) { e.preventDefault(); histRedo(); }
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && k === "C") { if (LY.open) { e.preventDefault(); setRazor(!LY.razor); } }   // Shift+C: tesoura de clique
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && k === "c") {   // C: corta onde a agulha está
    const p = act(); if (!p.media || p.sample) return;
    e.preventDefault(); if (p.playing) togglePlay();
    const before = p.splits.length; lySplitAt(p.T);
    if (p.splits.length === before && !/^<b>Dividir:/.test($("#hint").innerHTML)) $("#hint").innerHTML = "<b>Dividir:</b> já existe uma divisão aqui ou a agulha está na ponta do vídeo.";
    else if (p.splits.length > before) $("#hint").innerHTML = `<b>Dividido na agulha (${fmtTime(p.splits.find(x => Math.abs(x - (Math.round(srcAtSeq(p.seq(), p.T) * p.fps) / p.fps)) < 1e-6) ?? 0)}):</b> selecione a parte que quer tirar e tecle Delete ou toque em “Excluir parte”.`;
  }
  else if ((k === "Delete" || k === "Backspace") && LY.vsel && LY.open && !act().sel && !act().selLance) { e.preventDefault(); lyDeletePart(); }
  else if (k === "Delete" || k === "Backspace") { e.preventDefault(); const p = act(); if (p.sel && S.tool === "select") { const a = p.sel; p.sel = null; p.remove(a); } else undo(); }
  else if (k === "Enter" && S.panes.some(p => p.pending && p.pending.type === "poly")) { e.preventDefault(); S.panes.forEach(p => { if (p.pending && p.pending.type === "poly") p.finishPoly(); }); }
  else if (k === "Escape" && LF.swap) { LF.swap = false; lanceStep(2); }
  else if (k === "Escape" && !$("#lStep2").hidden) { LF.editing = null; resetLanceForm(); renderLances(); $("#hint").innerHTML = "Lance não marcado."; }
  else if (k === "Escape") {
    S.panes.forEach(p => { p.pending = null; p.sel = null; if (p.calibDraft) { p.calibDraft = null; p.calibBox.hidden = true; } });
    finishTraj(); $("#shotModal").hidden = true; if (!X.job) expModal.hidden = true;
  }
  else if (!e.metaKey && !e.ctrlKey && (k === "i" || k === "I")) setIn();
  else if (!e.metaKey && !e.ctrlKey && (k === "o" || k === "O")) setOut();
  else if (!e.metaKey && !e.ctrlKey && (k === "r" || k === "R")) toggleLoop();
  else if (!e.metaKey && !e.ctrlKey && (k === "m" || k === "M")) { e.preventDefault(); saveLance(); }
});

/* ---------- laço de renderização ---------- */
let lastSig = "", lastFrameAt = 0;
function applyZoomZones(q, dt) {
  const m = q.media; if (!m || !m.width) return;
  const z = zoomZoneAt(q, q.T);
  const panning = q.drag && q.drag.kind === "pan";
  if (z !== q.zz && !panning) {
    if (z) q.viewTarget = { ...zoomViewAt(z, q.T) };
    else q.viewTarget = q.frameView();
    q.zz = z;
  } else if (z && z.keys && z.keys.length && !panning) {
    const v = zoomViewAt(z, q.T);
    if (!q.viewTarget || Math.abs(v.zoom - q.view.zoom) > 1e-4 || Math.abs(v.cx - q.view.cx) > 0.05 || Math.abs(v.cy - q.view.cy) > 0.05) q.viewTarget = { ...v };
  }
  if (q.viewTarget) {
    if (stepView(q.view, q.viewTarget, dt)) { q.view = { ...q.viewTarget }; q.viewTarget = null; }
    if (q === act()) updateZoom();
  }
}
function loop(now) {
  prTick();
  const dt = lastFrameAt ? Math.min(0.1, (now - lastFrameAt) / 1000) : 0.016; lastFrameAt = now;
  for (const q of S.panes) if (!q.el.hidden) applyZoomZones(q, dt);
  for (const p of S.panes) {
    if (p.el.hidden) continue;
    if (p.media) { if (p.media.tick) p.media.tick(now); p.tickSeq(now); }
    p.draw();
  }
  if (X.job) {
    if (!X.job.fast) exportTick(now);
    if (X.job && X.job.rc) { const c = $("#ePrev"); c.getContext("2d").drawImage(X.job.rc, 0, 0, c.width, c.height); }
  }
  else if (linkedOn()) {
    const a = act(), b = other();
    if (a.playing && b.playing) {
      const exp = mapOther(a.T);
      if (Math.abs(b.T - exp) > 0.15) b.seekProg(exp);
    }
  }
  const p = act(), m = p.media;
  const t = m ? p.T : 0, d = m ? p.dur : 0, playing = !!(m && p.playing);
  if (!S.scrubbing) { if (+seekEl.max !== (d || 1)) seekEl.max = d || 1; seekEl.value = t; }
  positionLayers();
  if (m && !p.playing && p.inPt == null && p.outPt == null) { const cz = cursorZone(p), ck = cz ? cz.from + "|" + cz.to : ""; if (ck !== LY.czKey) updateZone(); }
  else if (LY.czKey && (p.inPt != null || p.outPt != null || !m)) updateZone();
  const cpz = m ? p.curPiece() : null, slowR = cpz && cpz.type === "play" && cpz.rate !== 1 ? cpz.rate : 0;
  const sig = `${t.toFixed(4)}|${playing}|${p.fps}|${d}|${slowR}|${p.frame}|${cpz && cpz.type}|${p.media && p.media.clips ? p.media.clips.length : 1}`;
  if (sig !== lastSig) {
    lastSig = sig;
    tcTime.textContent = fmtTime(t);
    tcFrame.textContent = m ? `vídeo ${srcLabel(p, p.t)} · q ${String(clipFrame(p)).padStart(3, "0")}${cpz && cpz.type === "hold" ? " · congelado" : slowR ? " · lento " + rateTxt(slowR) : ""}` : "sem vídeo";
    if (bPlay.dataset.state !== String(!!playing)) { bPlay.dataset.state = String(!!playing); bPlay.innerHTML = playing ? PAUSE : PLAY; bPlay.setAttribute("aria-label", playing ? "Pausar" : "Reproduzir"); }
  }
  requestAnimationFrame(loop);
}

setTool("select");
initStore();
(function () { let w = "edit"; try { w = localStorage.getItem("handballreferee.ws") || "edit"; } catch (_) {} w = HRWIN === "edit" ? "edit" : "home"; $("#app").dataset.ws = ""; setWS(w); })();   // o app abre no Início (no Mac, cada janela abre no seu modo)
(function () {
  let bt = "events"; try { bt = localStorage.getItem("handballreferee.bottom") || "events"; } catch (_) {}
  const setBT = t => {
    document.querySelectorAll(".btabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.bt === t));
    $("#events").hidden = t !== "events";
    LY.open = t === "layers"; renderLayers();
    try { localStorage.setItem("handballreferee.bottom", t); } catch (_) {}
  };
  document.querySelectorAll(".btabs button").forEach(b => b.addEventListener("click", () => setBT(b.dataset.bt)));
  setBT(bt === "layers" ? "layers" : "events");
})();
S.panes[0].loadSample();
requestAnimationFrame(loop);
