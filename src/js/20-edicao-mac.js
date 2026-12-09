/* ===== Edição do app de Mac (1.4): vídeo grande, linha do tempo sempre à vista, painel lateral em abas ===== */
const ED = { on: HRWIN === "edit", tab: "lances" };
if (ED.on) {
  const app = $("#app"), side = $("#side");
  app.dataset.mac = "1";
  // a interface nova é a base desta tela
  try { if (!localStorage.getItem("handballreferee.mac.nova")) { localStorage.setItem("handballreferee.mac.nova", "1"); if (!UI.nova) setUI(true); } } catch (_) {}

  /* ---------- painel lateral em abas ---------- */
  const TABS = [["lances", "Lances"], ["jogo", "Jogo"], ["relatorio", "Relatório"], ["mais", "Vídeo e mais"]];
  const tabOf = { "Jogo": "jogo", "Análise": "jogo", "Análises salvas": "jogo", "Painel de lances": "lances", "Relatório": "relatorio" };
  side.querySelectorAll(":scope > .sec").forEach(sec => {
    const h = sec.querySelector("h2"); const t = h ? h.childNodes[0].textContent.trim() : "";
    sec.dataset.tab = tabOf[t] || "mais";
  });
  const bar = mk("div", "ed-stabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Painel lateral");
  bar.innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" data-st="${k}">${n}</button>`).join("");
  side.prepend(bar);
  function setSideTab(t) {
    ED.tab = t; side.dataset.tab = t;
    bar.querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.st === t));
    side.scrollTop = 0;
    try { localStorage.setItem("handballreferee.mac.aba", t); } catch (_) {}
  }
  bar.addEventListener("click", e => { const b = e.target.closest("[data-st]"); if (b) setSideTab(b.dataset.st); });
  let st0 = "lances"; try { st0 = localStorage.getItem("handballreferee.mac.aba") || "lances"; } catch (_) {}
  setSideTab(TABS.some(x => x[0] === st0) ? st0 : "lances");
  // marcar um lance (tecla 1–0) sempre mostra a aba Lances
  new MutationObserver(() => { if (!$("#lStep2").hidden && ED.tab !== "lances") setSideTab("lances"); }).observe($("#lStep2"), { attributes: true, attributeFilter: ["hidden"] });

  /* ---------- painel de baixo: Linha do tempo (padrão) e Lances; altura ajustável ---------- */
  const bt = document.querySelectorAll(".btabs button");
  bt.forEach(b => { const txt = [...b.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); if (txt) txt.textContent = b.dataset.bt === "layers" ? "Linha do tempo" : "Lances "; });
  const btabs = $(".btabs");
  if (btabs.firstElementChild.dataset.bt === "events") btabs.appendChild(btabs.firstElementChild);   // Linha do tempo primeiro
  try { if (!localStorage.getItem("handballreferee.mac.baixo")) { localStorage.setItem("handballreferee.mac.baixo", "1"); $('.btabs button[data-bt="layers"]').click(); } } catch (_) {}
  const evt = $(".ev-title"); if (evt && evt.firstChild) evt.firstChild.textContent = "Lances ";
  const DOCK = { h: 170 };
  try { DOCK.h = +localStorage.getItem("handballreferee.mac.dock") || 170; } catch (_) {}
  const setDock = h => { DOCK.h = Math.round(clamp(h, 70, Math.max(120, innerHeight * 0.6))); app.style.setProperty("--dock-h", DOCK.h + "px"); };
  setDock(DOCK.h);
  const split = mk("div", "ed-split"); split.title = "Arraste para dar mais espaço ao vídeo ou à linha do tempo. Dois cliques: esconder ou mostrar.";
  btabs.before(split);
  split.addEventListener("pointerdown", e => {
    e.preventDefault(); split.setPointerCapture(e.pointerId); app.classList.remove("dock-off");
    const y0 = e.clientY, h0 = DOCK.h;
    const mv = ev => setDock(h0 + (y0 - ev.clientY));
    const up = () => { split.removeEventListener("pointermove", mv); split.removeEventListener("pointerup", up); try { localStorage.setItem("handballreferee.mac.dock", DOCK.h); } catch (_) {} };
    split.addEventListener("pointermove", mv); split.addEventListener("pointerup", up);
  });
  split.addEventListener("dblclick", () => app.classList.toggle("dock-off"));
  addEventListener("resize", () => setDock(DOCK.h));

  /* ---------- bandeja recolhível ---------- */
  const tray = $("#tray"), tb = mk("button", "btn ed-trayb"); tb.type = "button";
  const trayCount = () => $("#trayItems").children.length;
  const setTray = on => { app.classList.toggle("tray-off", !on); tb.innerHTML = `${on ? "▾" : "▸"} Bandeja <span>${trayCount() || ""}</span>`; try { localStorage.setItem("handballreferee.mac.bandeja", on ? "1" : "0"); } catch (_) {} };
  tb.addEventListener("click", () => setTray(app.classList.contains("tray-off")));
  $(".top-actions").prepend(tb);
  let tr0 = "0"; try { tr0 = localStorage.getItem("handballreferee.mac.bandeja") || "0"; } catch (_) {}
  setTray(tr0 === "1");
  new MutationObserver(() => setTray(!app.classList.contains("tray-off"))).observe($("#trayItems"), { childList: true });

  /* ---------- modo foco = tela cheia de análise (tecla F) ---------- */
  new MutationObserver(() => {
    const on = app.classList.contains("focus");
    try { if (on && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (_) {}
  }).observe(app, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && app.classList.contains("focus")) $(".focus-x").click(); });
}
