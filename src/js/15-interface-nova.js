/* ===== interface 2 ===== */
(function () {
  const btn = $("#moreBtn"), menu = $("#moreMenu");
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden)); });
  document.addEventListener("click", e => { if (!menu.hidden && !menu.contains(e.target)) close(); });
  menu.addEventListener("click", e => { if (e.target.closest("button,a")) setTimeout(close, 0); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) close(); });
})();
// Início
$("#hOpen").addEventListener("click", () => act().fileIn.click());
$("#hLive").addEventListener("click", () => $("#liveBtn").click());
$("#hCompare").addEventListener("click", () => { setWS("edit"); if ($("#stage").dataset.compare !== "true") $("#compareBtn").click(); });
$("#hLib").addEventListener("click", () => setWS("library"));
if (!window.hrNative) $("#hLiveTxt").textContent = "No app de Mac, cole o link do YouTube. Aqui no navegador, a live é simulada com um vídeo seu.";
(function () {
  const card = $("#hOpen"), home = $("#home");
  const isVid = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name);
  home.addEventListener("dragover", e => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); card.classList.add("drop"); } });
  home.addEventListener("dragleave", e => { if (!home.contains(e.relatedTarget)) card.classList.remove("drop"); });
  home.addEventListener("drop", e => {
    e.preventDefault(); card.classList.remove("drop");
    const vids = [...e.dataTransfer.files].filter(isVid); if (!vids.length) return;
    act().loadFile(vids[0]); if (vids.length > 1) trayLoad(vids.slice(1));
  });
})();
function renderHomeRecent() {
  const ul = $("#homeRecent"); if (!ul) return; ul.innerHTML = "";
  const items = (Store.items || []).slice(0, 6);
  if (!items.length) { ul.innerHTML = `<li class="h-empty">${Store.loading ? "Carregando…" : "Nenhuma análise salva ainda. Elas aparecem aqui quando você toca em Salvar análise, no painel Análise da Edição."}</li>`; return; }
  for (const it of items) {
    const li = document.createElement("li");
    li.innerHTML = `<span class="t"><b></b><span></span></span><button class="btn" type="button">Continuar</button>`;
    $("b", li).textContent = it.title || it.videoName || "Sem nome";
    $(".t span", li).textContent = `${hhmm(it.savedAt)} · ${it.nLances ?? (it.lances || []).length} lances${it.videoName ? " · " + it.videoName : ""}`;
    $("button", li).addEventListener("click", () => { setWS("edit"); openAnalysis(it, it.id); });
    ul.appendChild(li);
  }
}
{ const _rs = renderSaved; renderSaved = function () { _rs(); renderHomeRecent(); }; renderHomeRecent(); }
// efeitos só com trecho (ou agulha sobre uma camada)
function fxVis() {
  const row = $("#fxRow"); if (!row) return; const p = act();
  let has = false; try { has = !!(p && p.media && (p.inPt != null || p.outPt != null || cursorZone(p))); } catch (_) {}
  if (row.classList.contains("fx-off") === has) row.classList.toggle("fx-off", !has);
}
setInterval(fxVis, 200);
// quem decidiu (segmentado ligado ao seletor antigo)
(function () {
  const seg = $("#lRoleSeg"), sel = $("#lRole");
  const sync = () => seg.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === sel.value));
  seg.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; sel.value = sel.value === b.dataset.v ? "" : b.dataset.v; sel.dispatchEvent(new Event("change", { bubbles: true })); sync(); });
  sel.addEventListener("change", sync);
  setInterval(() => { if (!$("#lStep2").hidden) sync(); }, 400);
  sync();
})();
// exportar: predefinições
const EXP_PRESETS = { wa: { fmt: "mp4", fps: "30", q: "medium" }, pres: { fmt: "mp4", fps: "orig", q: "high" }, light: { fmt: "webm", fps: "orig", q: "high" } };
function markPreset() {
  const f = $("#eFmt").value, r = $("#eFps").value, q = $("#eQual").value;
  document.querySelectorAll(".exp-p").forEach(b => { const P = EXP_PRESETS[b.dataset.p]; b.classList.toggle("on", P.fmt === f && P.fps === r && P.q === q); b.setAttribute("aria-pressed", b.classList.contains("on")); });
}
document.querySelectorAll(".exp-p").forEach(b => b.addEventListener("click", () => {
  const P = EXP_PRESETS[b.dataset.p];
  $("#eFmt").value = P.fmt; $("#eFps").value = P.fps; $("#eQual").value = P.q;
  $("#eQual").dispatchEvent(new Event("change", { bubbles: true })); markPreset();
}));
["eFmt", "eFps", "eQual"].forEach(id => $("#" + id).addEventListener("change", markPreset));
new MutationObserver(() => { if (!$("#expModal").hidden) markPreset(); }).observe($("#expModal"), { attributes: true, attributeFilter: ["hidden"] });
markPreset();

/* ===== interface nova (opcional) ===== */
const UI = { nova: false, zoneHome: null };
(function () {
  const side = $("#side");
  $("#mTeamA").closest(".sec").classList.add("sec-jogo");
  $("#lStep1").closest(".sec").classList.add("sec-lances");
  // linha do jogo e botão "mais" no painel
  const g = mk("div", "nv-game nv-only"); g.innerHTML = `<span class="grow" id="nvGameTxt"></span><button class="mini" type="button" id="nvGameEdit" title="Editar equipes e árbitros">✎</button>`;
  side.prepend(g);
  $("#nvGameEdit").addEventListener("click", () => side.classList.toggle("show-game"));
  const more = mk("button", "nv-more nv-only"); more.type = "button"; more.id = "nvMore"; more.textContent = "Relatório, análise e mais ▾";
  side.appendChild(more);
  more.addEventListener("click", () => { const on = side.classList.toggle("show-more"); more.textContent = on ? "Esconder ▴" : "Relatório, análise e mais ▾"; });
  setInterval(() => { if (!UI.nova) return; const p = act(); if (!p) return; const m = p.match || {}; const t = `<b>${esc(m.teamA || "Equipe A")} × ${esc(m.teamB || "Equipe B")}</b> <span class="r">· ${esc(m.ref1 || "Árbitro 1")} / ${esc(m.ref2 || "Árbitro 2")}</span>`; const el = $("#nvGameTxt"); if (el.innerHTML !== t) el.innerHTML = t; }, 500);
  // ⚙ ajustes do vídeo e botão Congelar na linha de controles
  const cfg = mk("button", "btn ibtn nv-only"); cfg.type = "button"; cfg.id = "nvCfg"; cfg.title = "Ajustes do vídeo: velocidade, quadros por segundo, proporção e enquadramento"; cfg.setAttribute("aria-label", "Ajustes do vídeo");
  cfg.innerHTML = sv('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>');
  const fz = mk("button", "btn ibtn nv-only"); fz.type = "button"; fz.title = "Congelar a imagem no quadro da agulha"; fz.setAttribute("aria-label", "Congelar quadro");
  fz.innerHTML = sv('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>');
  fz.addEventListener("click", () => $("#fzAdd").click());
  const right = $(".ctl-right"); right.insertBefore(cfg, $("#bShot")); right.insertBefore(fz, cfg);
  cfg.addEventListener("click", e => { e.stopPropagation(); $("#app").classList.toggle("cfg-open"); });
  document.addEventListener("click", e => { const app = $("#app"); if (app.classList.contains("cfg-open") && !e.target.closest(".ctl-tools > .ctl-row:first-child") && e.target !== cfg) app.classList.remove("cfg-open"); });
  const zg = mk("div", "group nv-zone nv-only"); zg.id = "nvZone"; $(".tc").after(zg);
  UI.zoneHome = $("#bIn").parentElement;
  UI.zoneHome.closest(".ctl-box").classList.add("zone-home");
})();
function setUI(nova) {
  UI.nova = !!nova; const app = $("#app");
  app.dataset.ui = UI.nova ? "nova" : "classica";
  try { localStorage.setItem("handballreferee.ui", app.dataset.ui); } catch (_) {}
  $("#uiToggleTxt").textContent = UI.nova ? "Voltar à interface clássica" : "Usar a interface nova";
  const zone = ["#bIn", "#bOut", "#bLoop", "#bZoneClr"].map(q => $(q));
  zone.forEach(b => (UI.nova ? $("#nvZone") : UI.zoneHome).appendChild(b));
  app.classList.remove("cfg-open"); $("#side").classList.remove("show-game", "show-more");
  if (typeof nvObj !== "undefined") nvObj.hidden = true;
  refreshAll();
}
$("#uiToggle").addEventListener("click", () => { setUI(!UI.nova); nvToast(UI.nova ? "Interface nova ligada. Para voltar: menu ⋯." : "Interface clássica ligada."); });
// avisos rápidos no lugar do texto fixo
const nvT = mk("div", "nv-toast"); nvT.hidden = true; nvT.setAttribute("role", "status"); document.body.appendChild(nvT);
let nvTimer = null;
function nvToast(html, action) {
  nvT.innerHTML = `<span>${html}</span>`;
  if (action) { const b = mk("button"); b.type = "button"; b.textContent = action.label; b.addEventListener("click", () => { nvT.hidden = true; action.fn(); }); nvT.appendChild(b); }
  nvT.classList.toggle("top", $("#app").classList.contains("focus")); nvT.hidden = false; clearTimeout(nvTimer); nvTimer = setTimeout(() => { nvT.hidden = true; }, action ? 5000 : 3200);
}
{ let lastHint = ""; new MutationObserver(() => {
  if (!UI.nova) return; const h = $("#hint").innerHTML.trim();
  if (!h || h === lastHint || h === WS_HINT[$("#app").dataset.ws] || /^<b>(Edição|Mover|Linha|Seta|Ângulo|Medir|Círculo|Área|Polígono|Desfoque|Lápis|Texto|Trajetória|Cronômetro|Calibrar|Calibração)[:.]/.test(h)) { lastHint = h; return; }
  lastHint = h; if (/agora escolha a avaliação/.test(h)) return; if (!nvT.querySelector("button")) nvToast(h);
}).observe($("#hint"), { childList: true, subtree: true, characterData: true }); }
// menu ao lado do desenho selecionado
const nvObj = mk("div", "nv-obj"); nvObj.id = "nvObj"; nvObj.hidden = true;
nvObj.innerHTML = COLORS.slice(0, 4).map(c => `<button class="c" type="button" data-c="${c}" style="background:${c};color:${c}" aria-label="Cor"></button>`).join("") +
  `<span class="sep"></span><button class="b" type="button" data-a="w" title="Espessura">${sv('<path d="M4 7h16M4 12h16M4 17.5h16"/>')}<span></span></button>` +
  `<button class="b" type="button" data-a="dup" title="Duplicar" aria-label="Duplicar">${sv('<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>')}</button>` +
  `<button class="b del" type="button" data-a="del" title="Apagar (Delete)" aria-label="Apagar">${sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>`;
nvObj.addEventListener("pointerdown", e => e.stopPropagation());
nvObj.addEventListener("mousedown", e => e.stopPropagation());
nvObj.addEventListener("click", e => {
  e.stopPropagation(); const p = act(), a = p.sel; if (!a) return;
  const c = e.target.closest("[data-c]"), b = e.target.closest("[data-a]");
  if (c) { a.color = c.dataset.c; onAnnChanged(p); }
  else if (b && b.dataset.a === "w") { const W = [2, 3, 5, 8]; a.width = W[(W.indexOf(a.width) + 1) % W.length]; onAnnChanged(p); }
  else if (b && b.dataset.a === "dup") { const d = JSON.parse(JSON.stringify(a)); d.id = uid++; (d.pts || []).forEach(q => { q.x += 24; q.y += 24; }); p.ann.push(d); p.sel = d; onAnnChanged(p); }
  else if (b && b.dataset.a === "del") { p.sel = null; p.remove(a); nvObj.hidden = true; }
});
setInterval(() => {
  if (!UI.nova) { if (!nvObj.hidden) nvObj.hidden = true; return; }
  const p = act(), btn = p && p.delBtn, a = p && p.sel;
  if (!a || !btn || btn.hidden || a.type === "calib") { if (!nvObj.hidden) nvObj.hidden = true; return; }
  const host = btn.parentElement; if (nvObj.parentElement !== host) host.appendChild(nvObj);
  const x = parseFloat(btn.style.left) || 0, y = parseFloat(btn.style.top) || 0, w = nvObj.offsetWidth || 260;
  nvObj.style.left = Math.max(6, Math.min(host.clientWidth - w - 6, x - w + 34)) + "px";
  nvObj.style.top = (y > 56 ? y - 48 : y + 40) + "px";
  nvObj.querySelectorAll(".c").forEach(c => c.classList.toggle("on", c.dataset.c === a.color));
  $("[data-a=w] span", nvObj).textContent = a.width + "";
  if (nvObj.hidden) nvObj.hidden = false;
}, 80);
// lance em três toques: tipo › avaliação › quem decidiu
const nvRole = mk("div", "nv-role"); nvRole.hidden = true;
nvRole.innerHTML = `<div class="nv-crumb"><button type="button" id="nvRoleBack" aria-label="Voltar à avaliação">‹</button><b id="nvRoleDec"></b><span>›</span><b id="nvRoleEv"></b></div>
  <button class="big" type="button" data-r="quadra">Árbitro Central<small id="nvR1"></small></button>
  <button class="big" type="button" data-r="baliza">Árbitro de Gol<small id="nvR2"></small></button>
  <button class="skip" type="button" data-r="">Pular</button>`;
$("#lEval").after(nvRole);
const NV = { ev: null };
function nvRoleShow(on) {
  nvRole.hidden = !on;
  ["#lEval", "#l2Cap", "#lMore"].forEach(q => { const el = $(q); if (el) el.classList.toggle("nv-hide", on); });
}
$("#lEval").addEventListener("click", e => {
  if (!UI.nova || NV.pass) return;
  const b = e.target.closest("button[data-ev]"); if (!b || LF.editing || !LF.pend) return;
  e.stopImmediatePropagation(); e.preventDefault();
  NV.ev = b.dataset.ev;
  $("#nvRoleDec").textContent = lDecision.value === "Outro" ? ($("#l2Other").value.trim() || "Outro") : lDecision.value;
  const ev = EVAL[NV.ev]; $("#nvRoleEv").textContent = ev.label; $("#nvRoleEv").style.color = ev.color;
  const p = act(), m = p.match || {};
  $("#nvR1").textContent = ""; $("#nvR2").textContent = "";
  nvRoleShow(true);
}, true);
$("#nvRoleBack").addEventListener("click", () => nvRoleShow(false));
nvRole.addEventListener("click", e => {
  const b = e.target.closest("[data-r]"); if (!b) return;
  lRole.value = b.dataset.r; lRole.dispatchEvent(new Event("change", { bubbles: true }));
  const evB = $(`#lEval button[data-ev="${NV.ev}"]`), dec = $("#nvRoleDec").textContent, ev = EVAL[NV.ev];
  nvRoleShow(false); NV.pass = true; try { evB.click(); } finally { NV.pass = false; }
  nvToast(`<i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${ev.color};margin-right:6px"></i>Lance salvo: ${esc(dec)} · ${ev.label}`, { label: "Desfazer", fn: () => histUndo() });
});
new MutationObserver(() => { if ($("#lStep2").hidden) nvRoleShow(false); }).observe($("#lStep2"), { attributes: true, attributeFilter: ["hidden"] });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !nvRole.hidden) { e.stopImmediatePropagation(); nvRoleShow(false); } }, true);
// modo foco
const focusX = mk("button", "btn focus-x"); focusX.type = "button"; focusX.innerHTML = "Sair do foco <kbd>F</kbd>"; document.body.appendChild(focusX);
const fchips = mk("div", "focus-chips"); $(".controls").appendChild(fchips);
function renderFocusChips() { fchips.innerHTML = ""; topDecisions(6).forEach((d, i) => { const b = mk("button"); b.type = "button"; b.innerHTML = `<kbd>${i + 1}</kbd>` + esc(d); b.addEventListener("click", () => pickDecision(d)); fchips.appendChild(b); }); }
function setFocus(on) {
  const app = $("#app"); if (on && !act().media) { nvToast("Abra um vídeo para usar o modo foco."); return; }
  if (on && app.dataset.ws === "home") setWS("edit");
  app.classList.toggle("focus", !!on); app.classList.remove("idle");
  if (on) { renderFocusChips(); nvToast("Modo foco. Tecla F ou o botão no canto para sair."); }
  refreshAll();
}
focusX.addEventListener("click", () => setFocus(false));
$("#focusBtn").addEventListener("click", () => setFocus(!$("#app").classList.contains("focus")));
document.addEventListener("keydown", e => {
  const tg = e.target; if (tg && (tg.tagName === "INPUT" && tg.type !== "range" || tg.tagName === "SELECT" || tg.tagName === "TEXTAREA")) return;
  if (!$("#liveModal").hidden || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "f" || e.key === "F") { e.preventDefault(); setFocus(!$("#app").classList.contains("focus")); }
});
{ let idleT = null; document.addEventListener("mousemove", () => { const app = $("#app"); if (!app.classList.contains("focus")) return; app.classList.remove("idle"); clearTimeout(idleT); idleT = setTimeout(() => { if (app.classList.contains("focus") && act().media && !act().media.paused) app.classList.add("idle"); }, 2500); }); }
// começa na interface guardada
{ let u = "classica"; try { u = localStorage.getItem("handballreferee.ui") || "classica"; } catch (_) {} setUI(u === "nova"); }


/* ao vivo: a moldura segue o tamanho do vídeo e corta faixas pretas que já venham na transmissão */
const LVFIT = { cur: "0,0,0,0", pend: null, cv: null };
function lvFit() {
  const v = lvVid, wrap = v.parentElement;
  if (!v.videoWidth || $("#liveModal").hidden || !wrap.offsetParent) return;
  const W = v.videoWidth, H = v.videoHeight;
  let key = "0,0,0,0";
  try {
    const cw = 160, ch = Math.max(20, Math.round(160 * H / W));
    const cv = LVFIT.cv || (LVFIT.cv = document.createElement("canvas")); cv.width = cw; cv.height = ch;
    const g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(v, 0, 0, cw, ch);
    const d = g.getImageData(0, 0, cw, ch).data;
    const L = (x, y) => { const i = (y * cw + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
    const rowDark = y => { for (let x = 0; x < cw; x++) if (L(x, y) > 26) return false; return true; };
    const colDark = x => { for (let y = 0; y < ch; y++) if (L(x, y) > 26) return false; return true; };
    let t = 0, b = ch - 1, l = 0, r = cw - 1;
    while (t < ch / 2 && rowDark(t)) t++; while (b > ch / 2 && rowDark(b)) b--;
    while (l < cw / 2 && colDark(l)) l++; while (r > cw / 2 && colDark(r)) r--;
    if (b - t > ch * 0.35 && r - l > cw * 0.35) {
      const pc = (n, tot) => Math.max(0, Math.floor(n / tot * 1000) / 10);
      key = [pc(t, ch), pc(cw - 1 - r, cw), pc(ch - 1 - b, ch), pc(l, cw)].join(",");
    }
  } catch (_) { key = LVFIT.cur; }
  if (key !== LVFIT.cur) { if (LVFIT.pend !== key) { LVFIT.pend = key; key = LVFIT.cur; } else { LVFIT.cur = key; LVFIT.pend = null; } }
  const [t, r, b, l] = LVFIT.cur.split(",").map(Number);
  const any = t + r + b + l > 0.5;
  v.style.objectViewBox = any ? `inset(${t}% ${r}% ${b}% ${l}%)` : "";
  const ar = (W * (1 - (l + r) / 100)) / (H * (1 - (t + b) / 100));
  const maxW = wrap.parentElement.clientWidth, maxH = Math.max(180, window.innerHeight - 250);
  const w = Math.min(maxW, maxH * ar);
  wrap.style.width = Math.round(w) + "px"; wrap.style.height = Math.round(w / ar) + "px";
}
lvVid.addEventListener("loadedmetadata", () => { LVFIT.cur = "0,0,0,0"; LVFIT.pend = null; lvFit(); });
lvVid.addEventListener("resize", lvFit);
window.addEventListener("resize", lvFit);
setInterval(lvFit, 2500);
new MutationObserver(() => setTimeout(lvFit, 60)).observe($("#liveModal"), { attributes: true, attributeFilter: ["hidden"] });
