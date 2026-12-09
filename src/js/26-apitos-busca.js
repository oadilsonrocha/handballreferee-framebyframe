/* ===== apitos que ainda não viraram lance (sugestões) e busca de lances em todos os jogos ===== */

/* ---------- sugestões: cada apito sem lance por perto vira um item para marcar ---------- */
const APS = { key: "" };
const apBox = mk("details", "ap-box"); apBox.id = "apBox"; apBox.hidden = true; apBox.open = true;
apBox.innerHTML = `<summary>Apitos sem lance <span id="apN"></span></summary><p class="note">O som do apito foi encontrado nestes momentos e ainda não há lance marcado perto. Toque em <b>Ir</b>, confira e marque o lance; <b>Ignorar</b> tira da lista.</p><ul class="ap-list" id="apList"></ul>`;
$("#lStep1").after(apBox);
function apItems(p) {
  if (!p || !p.media || p.sample || typeof auWhistlesProg !== "function") return [];
  const ign = new Set((p.apIgn || []).map(x => Math.round(x * 10)));
  const lt = (p.lances || []).map(l => p.progAt(l.t));
  return auWhistlesProg(p).filter(w => !ign.has(Math.round(w.T * 10)) && !lt.some(T => Math.abs(T - w.T) < 2.5));
}
function apRender() {
  const p = act(), its = apItems(p);
  const key = its.map(w => w.T.toFixed(2)).join(",") + "|" + (p && p.T ? Math.round(p.T) : 0);
  if (key === APS.key) return; APS.key = key;
  apBox.hidden = !its.length; $("#apN").textContent = its.length ? `(${its.length})` : "";
  const ul = $("#apList"); ul.innerHTML = "";
  for (const w of its.slice(0, 60)) {
    const li = mk("li"); li.innerHTML = `<span class="t">${fmtTime(w.T)}</span><span class="d">${fmt(w.d, 1)} s</span><button class="mini" type="button">Ir</button><button class="mini ghost" type="button">Ignorar</button>`;
    const [go, ig] = li.querySelectorAll("button");
    go.addEventListener("click", () => { p.pause(); seekAll(Math.max(0, w.T - 0.3)); nvToast(`Apito em ${fmtTime(w.T)}. Escolha o tipo do lance (teclas 1–0) para marcar aqui.`); });
    ig.addEventListener("click", () => { (p.apIgn = p.apIgn || []).push(w.T); markDirty(p); APS.key = ""; apRender(); });
    ul.appendChild(li);
  }
}
setInterval(() => { try { apRender(); } catch (_) {} }, 1000);
{ const _ser = serialize; serialize = function (p) { const r = _ser(p); if (p.apIgn && p.apIgn.length) r.apitosIgnorados = p.apIgn; return r; }; }
{ const _ap = applyAnalysis; applyAnalysis = function (p, rec) { p.apIgn = rec && Array.isArray(rec.apitosIgnorados) ? rec.apitosIgnorados.slice() : []; return _ap.apply(this, arguments); }; }

/* ---------- índice dos jogos de Analisar jogo (para a busca) ---------- */
const IDX_KEY = "handballreferee.indice.jogos";
function idxLoad() { try { return JSON.parse(localStorage.getItem(IDX_KEY) || "{}") || {}; } catch (_) { return {}; } }
function idxPut(path, d) {
  if (!path || !d || !Array.isArray(d.cortes)) return;
  const ix = idxLoad();
  ix[path] = { nome: (d.video && d.video.nome) || anaBase(path), salvoEm: d.salvoEm || new Date().toISOString(), tipo: d.tipo || "analise",
    cortes: d.cortes.map(c => ({ num: c.num, botao: c.botao, decisao: c.decisao, avaliacao: c.avaliacao, a: c.a, b: c.b, inicio: c.inicio })) };
  try { localStorage.setItem(IDX_KEY, JSON.stringify(ix)); } catch (_) {}
}
if (typeof anaSave === "function") {
  const _as = anaSave;
  anaSave = async function () { const r = await _as.apply(this, arguments); try { if (ANA.file && typeof anaData === "function") idxPut(ANA.file, await anaData()); } catch (_) {} return r; };
  const aS = $("#lvSaveA"); if (aS) { const n = aS.cloneNode(true); aS.replaceWith(n); n.addEventListener("click", () => anaSave()); }
}
if (typeof anaOpenPath === "function" && window.hrNative && window.hrNative.readAnalysis) {
  const _op = anaOpenPath;
  anaOpenPath = async function (fp) { const r = await _op.apply(this, arguments); try { const t = await window.hrNative.readAnalysis(fp); const d = JSON.parse(t.text); if (d.tipo !== "edicao") idxPut(fp, d); } catch (_) {} return r; };
}

/* ---------- busca de lances em todos os jogos ---------- */
function buscaItens() {
  const out = [];
  for (const it of (Store.items || [])) for (const l of (it.lances || [])) out.push({ fonte: "edicao", jogo: it.title || it.videoName || "Análise", id: it.id, t: l.t, tipo: l.decision || "", av: l.eval || "", arb: l.who ? `Árbitro ${l.who}` : "", obs: l.note || "", quando: it.savedAt });
  const ix = idxLoad();
  for (const [path, j] of Object.entries(ix)) for (const c of (j.cortes || [])) out.push({ fonte: "jogo", jogo: j.nome, path, t: c.a, tipo: c.decisao || c.botao || "", botao: c.botao || "", av: c.avaliacao || "", arb: "", obs: `Corte ${String(c.num).padStart(2, "0")}${c.botao ? " · " + c.botao : ""}`, quando: Date.parse(j.salvoEm) || 0 });
  return out;
}
const BU = { modal: null };
function buscaAbrir() {
  if (!BU.modal) {
    const m = mk("div", "modal bu-modal"); m.id = "buModal";
    m.innerHTML = `<div class="modal-card bu-card" role="dialog" aria-modal="true" aria-labelledby="buTitle">
      <div class="live-head"><h3 id="buTitle">Buscar lances em todos os jogos</h3><button class="btn ibtn" type="button" id="buClose" aria-label="Fechar">×</button></div>
      <div class="bu-bar"><input class="inp" id="buQ" type="search" placeholder="Tipo, jogo, árbitro ou observação (ex.: exclusão incorreta)" autocomplete="off">
        <select class="sel" id="buAv" aria-label="Avaliação"><option value="">Todas as avaliações</option>${["ok", "bad", "doubt", "miss"].map(k => `<option value="${k}">${EVAL[k].label}</option>`).join("")}</select>
        <select class="sel" id="buTipo" aria-label="Tipo de lance"></select></div>
      <p class="note" id="buN"></p><div class="bu-res"><table class="ev-table"><thead><tr><th>Jogo</th><th>Tempo</th><th>Lance</th><th>Avaliação</th><th>Detalhe</th></tr></thead><tbody id="buBody"></tbody></table></div></div>`;
    document.body.appendChild(m); BU.modal = m;
    m.addEventListener("click", e => { if (e.target === m || e.target.closest("#buClose")) m.hidden = true; });
    ["#buQ", "#buAv", "#buTipo"].forEach(q => $(q, m).addEventListener("input", buscaRender));
    m.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); m.hidden = true; } });
  }
  BU.all = buscaItens();
  const tipos = [...new Set(BU.all.map(x => x.tipo).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt"));
  $("#buTipo").innerHTML = `<option value="">Todos os tipos</option>` + tipos.map(t => `<option>${esc(t)}</option>`).join("");
  BU.modal.hidden = false; buscaRender(); setTimeout(() => $("#buQ").focus(), 0);
}
const semAc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function buscaRender() {
  const q = semAc($("#buQ").value).split(/\s+/).filter(Boolean), av = $("#buAv").value, tp = $("#buTipo").value;
  const evW = { ok: ["correta", "certa"], bad: ["incorreta", "errada", "erro"], doubt: ["discutivel", "duvida"], miss: ["nao marcada", "omissao"] };
  const res = BU.all.filter(x => {
    if (av && x.av !== av) return false; if (tp && x.tipo !== tp) return false;
    const hay = semAc([x.jogo, x.tipo, x.botao, x.arb, x.obs, ...(evW[x.av] || [])].join(" "));
    return q.every(w => hay.includes(w));
  }).sort((a, b) => (b.quando - a.quando) || (a.t - b.t));
  const jogos = new Set(res.map(x => x.jogo + (x.path || x.id))).size;
  $("#buN").textContent = BU.all.length ? `${res.length} lance${res.length === 1 ? "" : "s"} em ${jogos} jogo${jogos === 1 ? "" : "s"}. Toque num lance para abrir o jogo naquele momento.` : "Ainda não há jogos para buscar. Os lances entram aqui quando você salva uma análise (na Edição ou em Analisar jogo).";
  const tb = $("#buBody"); tb.innerHTML = "";
  for (const x of res.slice(0, 400)) {
    const tr = mk("tr"); const ev = EVAL[x.av];
    tr.innerHTML = `<td></td><td class="mono">${fmtTime(x.t || 0)}</td><td></td><td>${ev ? `<span class="evb" style="color:${ev.color};border-color:${ev.color}">${ev.label.toUpperCase()}</span>` : "—"}</td><td></td>`;
    tr.children[0].textContent = x.jogo; tr.children[2].textContent = x.tipo || "—"; tr.children[4].textContent = [x.arb, x.obs].filter(Boolean).join(" · ") || "—";
    tr.addEventListener("click", () => { BU.modal.hidden = true; buscaIr(x); });
    tb.appendChild(tr);
  }
}
function buscaIr(x) {
  if (x.fonte === "edicao") {
    if (HRWIN === "edit") { const it = (Store.items || []).find(i => String(i.id) === String(x.id)); if (it) { setWS("edit"); openAnalysis(it, it.id, p => { p.pause(); seekAll(p.progAt(x.t)); }); } }
    else hrOpenWin("edit", `lance:${x.id}|${x.t}`);
  } else {
    if (HRWIN === "analise") anaOpenPath(x.path).then(() => { try { lvVid.pause(); liveSeek(x.t); } catch (_) {} });
    else hrOpenWin("analise", `corte:${x.path}|${x.t}`);
  }
}
{
  const _act = window.__hrAction;
  window.__hrAction = a => {
    if (a && a.startsWith("lance:")) { const [id, t] = a.slice(6).split("|"); const go = n => { const it = (Store.items || []).find(i => String(i.id) === id); if (it) { setWS("edit"); openAnalysis(it, it.id, p => { p.pause(); seekAll(p.progAt(+t)); }); } else if (n < 20) setTimeout(() => go(n + 1), 250); }; return go(0); }
    if (a && a.startsWith("corte:")) { const s = a.slice(6), k = s.lastIndexOf("|"), fp = s.slice(0, k), t = +s.slice(k + 1); return anaOpenPath(fp).then(() => { try { lvVid.pause(); liveSeek(t); } catch (_) {} }); }
    if (a === "busca") return buscaAbrir();
    return _act && _act(a);
  };
}
window.__hrBusca = buscaAbrir;
// onde a busca aparece: cartão no Início e botão na aba Lances da Edição
{
  const cards = $(".home-cards");
  if (cards) {
    const c = mk("button", "home-card"); c.type = "button"; c.id = "hBusca";
    c.innerHTML = `${sv('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>')}<b>Buscar lances</b><span>Procure em todos os jogos salvos: por tipo, avaliação, árbitro ou observação.</span>`;
    c.addEventListener("click", buscaAbrir); cards.appendChild(c);
  }
  const b = mk("button", "mini bu-open"); b.type = "button"; b.textContent = "Buscar em todos os jogos"; b.addEventListener("click", buscaAbrir);
  const ed = $("#lStep1 .row2") || $("#lStep1"); ed.appendChild(b);
}
