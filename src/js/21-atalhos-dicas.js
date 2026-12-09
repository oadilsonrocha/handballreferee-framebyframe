/* ===== atalhos de teclado (folha com a tecla ? e teclas editáveis), nomes das ferramentas e dicas só no começo ===== */
const KEYS_STORE = "handballreferee.atalhos", DICAS_STORE = "handballreferee.dicas";
// ações que podem ganhar outra tecla; a tecla padrão continua valendo
const KEY_ACTIONS = [
  { id: "play", def: " ", nome: "Tocar / pausar", onde: "ambas" },
  { id: "back", def: "ArrowLeft", nome: "Quadro anterior", onde: "ambas" },
  { id: "fwd", def: "ArrowRight", nome: "Próximo quadro", onde: "ambas" },
  { id: "in", def: "i", nome: "Marcar início (trecho ou corte livre)", onde: "ambas" },
  { id: "out", def: "o", nome: "Marcar fim", onde: "ambas" },
  { id: "loop", def: "r", nome: "Loop do trecho", onde: "edicao" },
  { id: "split", def: "c", nome: "Dividir o vídeo na agulha", onde: "edicao" },
  { id: "save", def: "m", nome: "Salvar o lance", onde: "edicao" },
  { id: "focus", def: "f", nome: "Tela cheia de análise (foco)", onde: "edicao" },
  { id: "j5", def: "j", nome: "Voltar 5 s", onde: "aovivo" },
  { id: "l5", def: "l", nome: "Avançar 5 s", onde: "aovivo" },
  { id: "live", def: "k", nome: "Ir para o ao vivo", onde: "aovivo" },
];
// atalhos fixos, só para consulta
const KEY_FIXED = {
  edicao: [["1 … 9, 0", "Marcar um lance do painel (os dez primeiros tipos)"], ["⇧ ←  /  ⇧ →", "Voltar / avançar 10 quadros"], ["⇧ Espaço", "Tocar para trás"], ["T", "O desenho selecionado segue o jogador"], ["⌘⇧F", "Buscar lances em todos os jogos"], ["Home / End", "Início / fim do vídeo"], ["⇧ C", "Dividir com clique na faixa Vídeo"], ["[  /  ]", "Apito anterior / próximo"], ["Delete", "Apagar o desenho selecionado"], ["⌘C  ⌘X  ⌘V", "Copiar, recortar e colar trecho"], ["⌘Z  /  ⌘⇧Z", "Desfazer / refazer"], ["Esc", "Cancelar"]],
  aovivo: [["Teclas dos botões", "Cortar com um botão de ação (configure em ⚙ Configurar botões)"], ["⇧ ←  /  ⇧ →", "Voltar / avançar 1 s"], ["⌘S", "Salvar a análise (.hrfbf)"], ["⌘Z  /  ⌘⇧Z", "Desfazer / refazer nos cortes"], ["Esc", "Fechar"]],
};
function keysLoad() { try { return JSON.parse(localStorage.getItem(KEYS_STORE) || "{}") || {}; } catch (_) { return {}; } }
const keyName = k => ({ " ": "Espaço", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Enter: "Enter", Tab: "Tab" })[k] || (k.length === 1 ? k.toUpperCase() : k);
const isTyping = () => { const a = document.activeElement; return !!a && (a.isContentEditable || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || (a.tagName === "INPUT" && !/^(button|checkbox|radio|range|file|color)$/i.test(a.type || ""))); };
// tecla personalizada → vira a tecla padrão, para todas as telas reagirem igual
window.addEventListener("keydown", e => {
  if (KS.capturing || e.metaKey || e.ctrlKey || e.altKey || isTyping()) return;
  const map = keysLoad(), k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const a = KEY_ACTIONS.find(x => map[x.id] && map[x.id] === k && x.def !== k); if (!a) return;
  e.preventDefault(); e.stopImmediatePropagation();
  (e.target || document).dispatchEvent(new KeyboardEvent("keydown", { key: a.def, code: "", shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
}, true);

/* ---------- folha de atalhos ---------- */
const KS = { capturing: null, modal: null };
function keysSheet() {
  if (KS.modal) { KS.modal.hidden = false; keysRender(); return; }
  const m = mk("div", "modal ks-modal"); m.id = "ksModal";
  m.innerHTML = `<div class="modal-card ks-card" role="dialog" aria-modal="true" aria-labelledby="ksTitle">
    <div class="live-head"><h3 id="ksTitle">Atalhos de teclado</h3><button class="btn ibtn" type="button" id="ksClose" aria-label="Fechar">×</button></div>
    <p class="note">Toque numa tecla em destaque para trocar por outra. A tecla padrão continua valendo. Os atalhos são os mesmos em todas as janelas.</p>
    <div class="ks-cols"><section><h4>Edição</h4><div class="ks-list" data-ctx="edicao"></div></section><section><h4>Ao vivo e Analisar jogo</h4><div class="ks-list" data-ctx="aovivo"></div></section></div>
    <div class="row2"><button class="btn" type="button" id="ksReset">Voltar às teclas padrão</button></div></div>`;
  document.body.appendChild(m); KS.modal = m;
  m.addEventListener("click", e => { if (e.target === m || e.target.closest("#ksClose")) keysClose(); });
  $("#ksReset", m).addEventListener("click", () => { try { localStorage.removeItem(KEYS_STORE); } catch (_) {} keysRender(); });
  keysRender();
}
function keysClose() { if (KS.modal) KS.modal.hidden = true; KS.capturing = null; }
function keysRender() {
  const map = keysLoad();
  for (const box of KS.modal.querySelectorAll(".ks-list")) {
    const ctx = box.dataset.ctx; box.innerHTML = "";
    for (const a of KEY_ACTIONS.filter(x => x.onde === "ambas" || x.onde === ctx)) {
      const row = mk("div", "ks-row"), b = mk("button", "ks-key edit"); b.type = "button";
      const cur = map[a.id];
      b.innerHTML = cur ? `<kbd>${esc(keyName(cur))}</kbd><small>ou ${esc(keyName(a.def))}</small>` : `<kbd>${esc(keyName(a.def))}</kbd>`;
      b.title = "Trocar a tecla";
      b.addEventListener("click", () => {
        KS.capturing = a.id; b.innerHTML = "<kbd>…</kbd><small>tecle a nova</small>"; b.classList.add("wait");
      });
      const n = mk("span"); n.textContent = a.nome; row.append(b, n); box.appendChild(row);
    }
    for (const [k, n] of KEY_FIXED[ctx]) { const row = mk("div", "ks-row"); row.innerHTML = `<span class="ks-key"><kbd>${esc(k)}</kbd></span><span>${esc(n)}</span>`; box.appendChild(row); }
  }
}
window.addEventListener("keydown", e => {
  if (KS.modal && !KS.modal.hidden && !KS.capturing && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); keysClose(); return; }
  if (!KS.capturing) {
    if (e.key === "?" && !isTyping() && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation(); keysSheet(); }
    return;
  }
  e.preventDefault(); e.stopImmediatePropagation();
  const id = KS.capturing, a = KEY_ACTIONS.find(x => x.id === id); KS.capturing = null;
  if (e.key === "Escape") return keysRender();
  const map = keysLoad();
  if (e.key === "Backspace" || e.key === "Delete") { delete map[id]; }
  else {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (/^[0-9?]$/.test(k) || ["Shift", "Meta", "Control", "Alt"].includes(k)) { keysRender(); return; }
    const taken = KEY_ACTIONS.find(x => x.id !== id && (map[x.id] || x.def) === k && (x.onde === "ambas" || a.onde === "ambas" || x.onde === a.onde));
    if (taken) { keysRender(); const box = KS.modal.querySelector(".note"); box.textContent = `A tecla ${keyName(k)} já é de “${taken.nome}”. Escolha outra.`; return; }
    if (k === a.def) delete map[id]; else map[id] = k;
  }
  try { localStorage.setItem(KEYS_STORE, JSON.stringify(map)); } catch (_) {}
  keysRender();
}, true);
window.__hrAtalhos = keysSheet;

/* ---------- dicas só nas primeiras vezes ---------- */
function dicasLoad() { try { return JSON.parse(localStorage.getItem(DICAS_STORE) || "{}") || {}; } catch (_) { return {}; } }
function dicaConta(id) { const d = dicasLoad(); d[id] = (d[id] || 0) + 1; try { localStorage.setItem(DICAS_STORE, JSON.stringify(d)); } catch (_) {} return d[id]; }
window.__hrDicas = () => { try { localStorage.removeItem(DICAS_STORE); } catch (_) {} document.querySelectorAll("[data-dica]").forEach(el => el.hidden = false); if (typeof nvToast === "function") nvToast("As dicas vão aparecer de novo."); };
// nome de cada ferramenta ao passar o mouse; a explicação aparece nas 2 primeiras vezes que ela é escolhida
TOOLS.forEach(([id, nome]) => { const b = document.querySelector(`#tools [data-tool="${id}"]`); if (b) { b.dataset.label = TYPE_NAME[id] || nome; b.setAttribute("aria-label", TYPE_NAME[id] || nome); } });
if (typeof setTool === "function") {
  const _st = setTool;
  setTool = function (id) {
    _st(id);
    if (UI.nova && id !== "select" && HINT[id] && dicaConta("ferramenta." + id) <= 2) nvToast(HINT[id]);
  };
}
// textos de explicação fixos: têm um × para esconder de vez
document.querySelectorAll("#side .sec > p.note, #side .sec .lsub > p.note, #tagHelp").forEach((p, i) => {
  const sec = p.closest(".sec"), h = sec && sec.querySelector("h2"), id = "nota." + ((h && h.childNodes[0].textContent.trim()) || i);
  if (dicasLoad()[id]) p.hidden = true;
  p.dataset.dica = id; p.classList.add("dica");
  const x = mk("button", "dica-x"); x.type = "button"; x.textContent = "×"; x.title = "Esconder esta dica"; x.setAttribute("aria-label", "Esconder esta dica");
  x.addEventListener("click", () => { p.hidden = true; const d = dicasLoad(); d[id] = 1; try { localStorage.setItem(DICAS_STORE, JSON.stringify(d)); } catch (_) {} });
  p.appendChild(x);
});
