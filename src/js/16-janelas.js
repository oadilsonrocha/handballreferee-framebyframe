/* ===== janelas separadas (app de Mac) ===== */
if (HRWIN) {
  document.documentElement.dataset.janela = HRWIN;
  // Início: cada opção abre a sua janela
  const hOpen = $("#hOpen"), hLive = $("#hLive"), hCmp = $("#hCompare");
  const swap = (el, fn) => { const n = el.cloneNode(true); el.replaceWith(n); n.addEventListener("click", fn); return n; };
  swap(hOpen, () => hrOpenWin("edit", "open"));
  swap(hLive, () => hrOpenWin("live"));
  swap(hCmp, () => hrOpenWin("edit", "compare"));
  swap($("#hAna"), () => hrOpenWin("analise"));
  swap($("#hLib"), () => hrOpenWin("edit", "library"));
  $("#hOpen span").textContent = "Abre a janela de edição e escolhe o vídeo.";
  $("#home").addEventListener("drop", e => { e.preventDefault(); e.stopImmediatePropagation(); $("#hOpen").classList.remove("drop"); hrOpenWin("edit", "open"); }, true);
  // Início, Ao vivo e "Continuar" levam às outras janelas
  if (HRWIN !== "home") {
    const t = document.querySelector('.ws-tabs button[data-ws="home"]');
    if (t) swap(t, () => hrOpenWin("home"));
    swap($("#liveBtn"), () => hrOpenWin("live"));
  }
  if (HRWIN === "home") {
    const _rr = renderHomeRecent;
    renderHomeRecent = function () { _rr(); $("#homeRecent").querySelectorAll("li").forEach((li, i) => { const b = $("button", li); const it = (Store.items || [])[i]; if (b && it) swap(b, () => hrOpenWin("edit", "analysis:" + it.id)); }); };
    renderHomeRecent();
  }
  if (HRWIN === "live") {
    $("#liveClose").textContent = "Abrir edição ›"; $("#liveClose").title = "Abre (ou traz para frente) a janela de edição. A live continua nesta janela.";
    liveOpen();
    ["#liveSrc", "#liveStart", "#liveSpeed"].forEach(q => { const el = $(q); const box = el && (q === "#liveSrc" ? el.closest(".live-row") : el.closest("label")); if (box) box.hidden = true; });
    const sim = $(".live-sim"); if (sim) sim.hidden = true;
    $("#liveSetup .note").innerHTML = "Cole o link da live (YouTube) e toque em <b>Iniciar transmissão</b>. O app grava a live neste Mac; cada corte pode ir para a janela de edição sem parar a transmissão. Para um jogo já gravado, use <b>Analisar jogo</b> na tela de Início.";
  }
  // pedidos vindos de outras janelas
  window.__hrAction = act0 => {
    if (!act0) return;
    if (act0 === "open") { setWS("edit"); act().fileIn.click(); }
    else if (act0 === "compare") { setWS("edit"); if ($("#stage").dataset.compare !== "true") $("#compareBtn").click(); act().fileIn.click(); }
    else if (act0 === "library") setWS("library");
    else if (act0.startsWith("file:") && HRWIN === "analise") anaOpenPath(act0.slice(5));
    else if (act0.startsWith("analysis:")) { const id = act0.slice(9); const go = n => { const it = (Store.items || []).find(x => String(x.id) === id); if (it) { setWS("edit"); openAnalysis(it, it.id); } else if (n < 20) setTimeout(() => go(n + 1), 250); }; go(0); }
  };
  if (window.hrNative.onCut) window.hrNative.onCut(async d => {
    try {
      const blob = await (await fetch(d.url)).blob();
      const file = new File([blob], d.name, { type: "video/mp4", lastModified: Date.now() });
      const m = d.meta || {};
      const c = { id: uid++, file, rec: null, src: "", size: file.size, num: m.num, name: m.name || "Corte", label: m.label, color: m.color, decision: m.decision, eval: m.eval, a: 0, b: m.len, in: 0, out: m.len, mom: m.mom, thumb: m.thumb, sent: 0, ready: true, ins: [] };
      LV.cuts.push(c);
      if ($("#app").dataset.ws !== "edit") setWS("edit");
      await liveSend(c);
      const li = LIB.findIndex(x => x.file === file); if (li >= 0) { LIB.splice(li, 1); renderLibrary(); }   // fica só como corte (✂) na bandeja
      renderTray();
    } catch (e) { $("#hint").innerHTML = "<b>Não foi possível receber o corte:</b> " + esc(e && e.message || e); }
  });
}
