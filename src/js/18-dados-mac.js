/* ===== app de Mac: vídeo aberto pelo caminho, salvamento automático, recuperação e arquivo .hrfbf também na Edição ===== */
const MACD = !!(HRWIN && window.hrNative && window.hrNative.store);
const REC_KEY = k => "handballreferee.recuperar." + k;
const REC_KINDS = ["edicao-A", "edicao-B", "analise", "aovivo"];
function recGet(k) { try { return JSON.parse(localStorage.getItem(REC_KEY(k)) || "null"); } catch (_) { return null; } }
function recSet(k, v) { try { localStorage.setItem(REC_KEY(k), JSON.stringify(v)); } catch (_) {} }
function recDel(k) { try { localStorage.removeItem(REC_KEY(k)); } catch (_) {} }

// caminho do vídeo de um painel (o primeiro vídeo da sequência)
function paneVideoPath(p) {
  const c = p && p.media && p.media.clips && p.media.clips[0]; if (!c) return "";
  return p.srcPath || (c.file && window.hrNative && window.hrNative.pathOf ? window.hrNative.pathOf(c.file) : "") || "";
}
async function fileFromPath(fp) {
  const r = await fetch(hrfileUrl(fp)); if (!r.ok) throw new Error("vídeo não encontrado");
  const b = await r.blob();
  return new File([b], anaBase(fp), { type: b.type || "video/mp4", lastModified: Date.now() });
}

if (MACD) {
  // o painel lembra de onde veio o vídeo (para salvar o caminho junto da análise)
  const _lf = Pane.prototype.loadFile;
  Pane.prototype.loadFile = async function (file) { this.srcPath = this._nextPath || ""; this._nextPath = ""; this.hrFile = ""; return _lf.call(this, file); };

  // a análise salva guarda o caminho do vídeo; ao continuar, o vídeo abre sozinho
  const _ser = serialize;
  serialize = function (p) { const r = _ser(p); const vp = paneVideoPath(p); if (vp) r.videoPath = vp; return r; };
  const _oa = openAnalysis;
  openAnalysis = function (rec, docId, after) {
    const p = act();
    if (rec && rec.videoPath && !rec.sample && !(p.media && !p.sample && matchesVideo(p, rec))) {
      (async () => {
        if (!(await window.hrNative.exists(rec.videoPath))) { setStatus(`Não achei o vídeo em ${rec.videoPath}. Escolha onde ele está agora.`); return _oa(rec, docId); }
        if ($("#app").dataset.ws !== "edit") setWS("edit");
        S.pendingOpen = { rec, docId: docId || null, pane: p }; p._nextPath = rec.videoPath;
        setStatus("Abrindo o vídeo da análise…");
        try { await p.loadFile(await fileFromPath(rec.videoPath)); if (after) after(p); }
        catch (e) { S.pendingOpen = null; setStatus("Não foi possível abrir o vídeo pelo caminho salvo. Escolha o arquivo."); _oa(rec, docId); }
      })();
      return;
    }
    const r = _oa(rec, docId); if (after && p.media && matchesVideo(p, rec)) after(p); return r;
  };

  // salvamento automático da Edição: cada mudança fica guardada no arquivo de dados do app
  const _md = markDirty;
  markDirty = function (p) {
    _md(p);
    clearTimeout(p._asT);
    p._asT = setTimeout(() => {
      try { if (!p.media || p.sample || !p.dirty) return; recSet("edicao-" + p.letter, { rec: serialize(p), docId: p.docId || null, at: Date.now() }); } catch (_) {}
    }, 1200);
  };
  const _sa = saveAnalysis;
  saveAnalysis = async function () { const p = act(); await _sa(); if (p && !p.dirty) { clearTimeout(p._asT); recDel("edicao-" + p.letter); } };
  const aSave = $("#aSave"); if (aSave) { const n = aSave.cloneNode(true); aSave.replaceWith(n); n.addEventListener("click", () => saveAnalysis()); }
}

/* ---------- .hrfbf também na Edição: mesmo formato das análises de jogo ---------- */
function edHrfbf(p) {
  return { formato: "handball-referee-analise", versao: 1, tipo: "edicao", salvoEm: new Date().toISOString(),
    video: { caminho: paneVideoPath(p), nome: p.name, tamanho: p.fileSize || 0 }, edicao: serialize(p) };
}
async function edOpenData(d, file) {
  const rec = d.edicao; if (!rec || !Array.isArray(rec.ann)) throw new Error("o arquivo não tem a análise da edição");
  let vp = d.video && d.video.caminho;
  if (!vp || !(await window.hrNative.exists(vp))) {
    setStatus(`Não achei o vídeo ${(d.video && d.video.nome) || ""}. Mostre onde ele está agora.`);
    const pk = await window.hrNative.pickFile("video", `Onde está o vídeo “${(d.video && d.video.nome) || "da análise"}”?`); if (!pk) return;
    vp = pk.path;
  }
  rec.videoPath = vp;
  openAnalysis(rec, null, p => { p.hrFile = file || ""; });
}
async function edOpenPath(fp) {
  try {
    const r = await window.hrNative.readAnalysis(fp); if (!r || r.error) throw new Error((r && r.error) || "não deu para ler o arquivo");
    const d = JSON.parse(r.text);
    if (d && d.formato === "handball-referee-analise" && d.tipo !== "edicao") { hrOpenWin("analise", "file:" + fp); return; }
    if (d && d.formato === "handball-referee-analise") return edOpenData(d, fp);
    if (d && Array.isArray(d.ann)) return openAnalysis(d, null);   // arquivo .json antigo
    throw new Error("este arquivo não é uma análise do Handball Referee");
  } catch (e) { setStatus("Não foi possível abrir: " + (e.message || e)); }
}
if (MACD) {
  const dl = $("#aDownload"), op = $("#aOpenFile");
  if (dl) { dl.textContent = "Salvar arquivo"; dl.title = "Salva um arquivo .hrfbf com a análise e o caminho do vídeo"; }
  if (op) op.title = "Abre um arquivo .hrfbf (da Edição ou de Analisar jogo)";
  dl && dl.addEventListener("click", async e => {
    e.stopImmediatePropagation(); const p = act(); if (!p.media) return;
    const d = edHrfbf(p), name = safeName(d.edicao.title || p.name || "analise") + ".hrfbf";
    const r = await window.hrNative.saveAnalysis(JSON.stringify(d, null, 1), name, p.hrFile || "");
    if (!r || !r.saved) { setStatus("Salvamento cancelado."); return; }
    p.hrFile = r.path; setStatus(`Arquivo salvo: ${r.path}`);
  }, true);
  op && op.addEventListener("click", async e => {
    e.stopImmediatePropagation();
    const pk = await window.hrNative.pickFile("hrfbf", "Escolha a análise (.hrfbf)"); if (pk) edOpenPath(pk.path);
  }, true);
}

/* ---------- Analisar jogo e Ao vivo: salvamento automático dos cortes ---------- */
async function anaData() {
  let vpath = LV.path || "";
  if (LV.real && window.hrNative && window.hrNative.livePath) vpath = (await window.hrNative.livePath(LV.real.id)) || "";
  return { formato: "handball-referee-analise", versao: 1, tipo: LV.real ? "live" : "analise", salvoEm: new Date().toISOString(),
    video: { caminho: vpath, nome: LV.name || anaBase(vpath), tamanho: LV.size || 0 }, proximoNumero: LV.n,
    cortes: LV.cuts.map(c => ({ num: c.num, nome: c.name, botao: cutLabel(c), cor: c.color, decisao: c.decision || "", avaliacao: c.eval || null, inicio: c.in, fim: c.out, momento: c.mom, a: c.a, b: c.b, miniatura: c.thumb || "" })) };
}
if (MACD && (HRWIN === "analise" || HRWIN === "live")) {
  const kind = HRWIN === "live" ? "aovivo" : "analise";
  let busy = false;
  setInterval(async () => {
    if (busy || $("#liveMain").hidden || (!LV.file && !LV.real)) return;
    const key = anaKey();
    if (!LV.cuts.length || key === ANA.savedKey) { if (LV.cuts.length && key === ANA.savedKey && ANA.file) recDel(kind); return; }
    if (key === ANA._autoKey) return;
    busy = true;
    try { const d = await anaData(); if (d.video.caminho) { recSet(kind, { d, file: ANA.file || "", at: Date.now() }); ANA._autoKey = key; } }
    catch (_) {} finally { busy = false; }
  }, 2000);
}
// abre na janela Analisar jogo uma análise guardada (arquivo ou recuperação)
async function anaOpenData(d, file) {
  anaCheck(d);
  let vp = d.video.caminho;
  if (!vp || !(await window.hrNative.exists(vp))) {
    liveMsg(`<b>Não achei o vídeo</b> ${esc(d.video.nome || "")}. Mostre onde ele está agora.`);
    const pk = await window.hrNative.pickFile("video", `Onde está o vídeo “${d.video.nome || "do jogo"}”?`); if (!pk) { anaShowSetup(true); return false; }
    vp = pk.path;
  }
  if (!(await anaLoadVideo({ path: vp, name: d.video.nome || anaBase(vp), size: d.video.tamanho }))) return false;
  anaApply(d); ANA.file = file || ""; return true;
}

/* ---------- recuperação: o que não foi salvo aparece no Início ---------- */
function recItems() {
  return REC_KINDS.map(k => ({ k, v: recGet(k) })).filter(x => x.v && (x.v.rec || x.v.d)).sort((a, b) => (b.v.at || 0) - (a.v.at || 0));
}
async function recRestore(k) {
  const v = recGet(k); if (!v) return;
  if (k.startsWith("edicao")) {
    openAnalysis(v.rec, v.docId, p => { p.dirty = true; renderAnalysis(); setStatus(`Recuperada: “${v.rec.title}”, como estava às ${hhmm(v.at)}. Salve para guardar de vez.`); });
  } else {
    if (await anaOpenData(v.d, v.file)) { ANA.savedKey = ""; liveMsg(`<b>Recuperada</b> a análise de ${esc(v.d.video.nome || "")}, como estava às ${hhmm(v.at)}, com ${v.d.cortes.length} corte${v.d.cortes.length === 1 ? "" : "s"}. Salve (⌘S) para guardar de vez.`); }
  }
}
if (MACD && HRWIN === "home") {
  const _rr = renderHomeRecent;
  renderHomeRecent = function () {
    _rr();
    const ul = $("#homeRecent"); if (!ul) return;
    for (const { k, v } of recItems().reverse()) {
      const li = document.createElement("li"); li.className = "h-rec";
      const title = k.startsWith("edicao") ? (v.rec.title || v.rec.videoName) : (v.d.video.nome || "Análise");
      const n = k.startsWith("edicao") ? (v.rec.lances || []).length : v.d.cortes.length;
      const what = `${n} ${k.startsWith("edicao") ? "lance" : "corte"}${n === 1 ? "" : "s"}`;
      li.innerHTML = `<span class="t"><b></b><span></span></span><button class="btn primary" type="button">Recuperar</button><button class="btn" type="button">Descartar</button>`;
      $("b", li).textContent = title;
      $(".t span", li).textContent = `Não salvo · ${k === "aovivo" ? "Ao vivo" : k === "analise" ? "Analisar jogo" : "Edição"} · ${hhmm(v.at)} · ${what}`;
      const [rb, db] = li.querySelectorAll("button");
      rb.addEventListener("click", () => hrOpenWin(k.startsWith("edicao") ? "edit" : "analise", "recuperar:" + k));
      db.addEventListener("click", () => { recDel(k); renderHomeRecent(); });
      const empty = $(".h-empty", ul); if (empty) empty.remove();
      ul.prepend(li);
    }
  };
  renderHomeRecent();
  window.addEventListener("storage", e => { if (e.key && e.key.startsWith("handballreferee.recuperar.")) renderHomeRecent(); });
}
if (MACD) {
  const _act = window.__hrAction;
  window.__hrAction = a => {
    if (a && a.startsWith("recuperar:")) return recRestore(a.slice(10));
    if (a && a.startsWith("hrfbf:")) { if (HRWIN === "analise") return anaOpenPath(a.slice(6)); return edOpenPath(a.slice(6)); }
    return _act && _act(a);
  };
  // um .hrfbf da Edição aberto na janela Analisar jogo vai para a Edição
  if (HRWIN === "analise") {
    const _aop = anaOpenPath;
    anaOpenPath = async function (fp) {
      try { const r = await window.hrNative.readAnalysis(fp); const d = JSON.parse(r.text); if (d && d.tipo === "edicao") { hrOpenWin("edit", "hrfbf:" + fp); liveMsg("Esta análise é da Edição: abri na janela de edição."); anaShowSetup(true); return; } } catch (_) {}
      return _aop(fp);
    };
  }
}
