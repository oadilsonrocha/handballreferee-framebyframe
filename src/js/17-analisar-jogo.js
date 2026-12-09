/* ===== Analisar jogo: player com os botões de ação e a lista de cortes; salva e abre .hrfbf ===== */
const ANA = { file: "", pending: null, savedKey: "", warned: false };
const anaBase = p => String(p || "").split(/[\\/]/).pop();
function hrfileUrl(p) { return "hrfile://local" + String(p).split("/").map(encodeURIComponent).join("/"); }
function anaKey() { return LV.cuts.map(c => [c.num, c.a, c.b, c.eval, cutLabel(c)].join(":")).join("|"); }
function anaOpenUI(setup) {
  LV.mode = "analise"; $("#liveModal").classList.add("ana"); lvVid.muted = false; $("#lvAll").textContent = "Editar todos";
  const t = $("#liveTitle"); t.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = ""; });
  if (!$("#anaTitleTxt", t)) { const sp = mk("span"); sp.id = "anaTitleTxt"; t.insertBefore(sp, t.querySelector(".live-sim")); }
  $("#anaTitleTxt").textContent = "Analisar jogo";
  if (!HRWIN) $("#liveClose").textContent = "‹ Voltar";
  $("#liveModal").hidden = false; anaShowSetup(!!setup); renderLvActs(); liveList(); liveLoop();
}
function anaShowSetup(on) {
  $("#anaSetup").hidden = !on; $("#liveSetup").hidden = true; $("#liveMain").hidden = on;
  $("#lvSaveA").hidden = on; $("#lvOpenA").hidden = on;
}
async function anaLoadVideo(o) {
  if (LV.real && LV.real.hls) LV.real.hls.destroy();
  if (LV.anaHls) { LV.anaHls.destroy(); LV.anaHls = null; }
  if (LV.url && LV.url.startsWith("blob:")) URL.revokeObjectURL(LV.url);
  Object.assign(LV, { real: null, running: false, ended: true, wait: false, inT: null, man: null, cuts: [], n: 0, path: o.path || "", name: o.name, size: o.size || 0, file: o.file || { name: o.name, size: o.size || 0 } });
  LV.url = o.file ? URL.createObjectURL(o.file) : hrfileUrl(o.path);
  lvVid.removeAttribute("src");
  const hlsSrc = /\.m3u8$/i.test(o.path || "");
  let hlsDur = 0;
  if (hlsSrc && typeof Hls !== "undefined" && Hls.isSupported()) {
    const h = LV.anaHls = new Hls({ backBufferLength: Infinity }); h.loadSource(LV.url); h.attachMedia(lvVid);
    h.on(Hls.Events.LEVEL_LOADED, (_, d) => { if (d.details) hlsDur = d.details.totalduration || hlsDur; });
  } else lvVid.src = LV.url;
  try { await new Promise((ok, bad) => { lvVid.onloadedmetadata = ok; lvVid.onerror = bad; setTimeout(() => bad(new Error("tempo")), 20000); }); }
  catch (_) { liveMsg("<b>O vídeo não abriu.</b> Converta para MP4 (H.264) ou escolha outro arquivo."); anaShowSetup(true); return false; }
  LV.dur = isFinite(lvVid.duration) && lvVid.duration > 0 ? lvVid.duration : hlsDur; LV.start = 0; LV.endEdge = LV.dur;
  lvVid.playbackRate = 1; lvVid.currentTime = 0; lvVid.muted = false; lvVid.volume = 1;
  ANA.file = ""; ANA.savedKey = anaKey(); ANA.warned = false;
  anaShowSetup(false); $("#liveRec").style.width = "100%";
  liveMsg(`<b>${esc(o.name)}</b> aberto. Nos lances, toque nos botões de ação (ou nas teclas). Para um corte livre, marque o início (I) e o fim (O). Salve a análise (⌘S) para continuar depois.`);
  liveList(); renderTray(); return true;
}
function anaApply(d) {
  const byName = n => LV.btns.find(b => b.name === n);
  LV.cuts = (d.cortes || []).map(x => ({ id: uid++, file: LV.file, path: LV.path, rec: null, src: LV.name, size: LV.size, num: x.num, name: x.nome || ("Corte " + String(x.num).padStart(2, "0")), label: x.botao || "", btnId: byName(x.botao) ? byName(x.botao).id : null, color: x.cor || "#888", decision: x.decisao || "", eval: x.avaliacao || null, in: x.inicio, out: x.fim, mom: x.momento, a: x.a, b: x.b, thumb: x.miniatura || "", sent: 0, ready: true, ins: [] }));
  LV.n = Math.max(d.proximoNumero || 0, ...LV.cuts.map(c => c.num || 0), 0);
  ANA.savedKey = anaKey(); liveList(); renderTray(); LV._ck = "";
  liveMsg(`<b>Análise aberta:</b> ${esc(LV.name)}, com ${LV.cuts.length} corte${LV.cuts.length === 1 ? "" : "s"}.`);
}
function anaCheck(d) { if (!d || d.formato !== "handball-referee-analise" || !d.video) throw new Error("este arquivo não é uma análise do Handball Referee"); return d; }
async function anaOpenPath(p) {   // app de Mac: abre um .hrfbf pelo caminho
  try {
    const r = await window.hrNative.readAnalysis(p); if (!r || r.error) throw new Error((r && r.error) || "não deu para ler o arquivo");
    const d = anaCheck(JSON.parse(r.text));
    let vp = d.video.caminho;
    if (!vp || !(await window.hrNative.exists(vp))) {
      liveMsg(`<b>Não achei o vídeo</b> ${esc(d.video.nome || "")}. Mostre onde ele está agora.`);
      const pk = await window.hrNative.pickFile("video", `Onde está o vídeo “${d.video.nome || "do jogo"}”?`); if (!pk) { anaShowSetup(true); return; }
      vp = pk.path;
    }
    if (await anaLoadVideo({ path: vp, name: d.video.nome || anaBase(vp), size: d.video.tamanho })) { anaApply(d); ANA.file = p; }
  } catch (e) { anaShowSetup(true); liveMsg(`<b>Não foi possível abrir a análise:</b> ${esc(e.message || e)}`); }
}
async function anaSave() {
  if ($("#liveMain").hidden || (!LV.file && !LV.real)) return;
  let vpath = LV.path || "";
  if (LV.real && window.hrNative && window.hrNative.livePath) vpath = (await window.hrNative.livePath(LV.real.id)) || "";
  const d = { formato: "handball-referee-analise", versao: 1, tipo: LV.real ? "live" : "analise", salvoEm: new Date().toISOString(),
    video: { caminho: vpath, nome: LV.name || anaBase(vpath), tamanho: LV.size || 0 },
    proximoNumero: LV.n,
    cortes: LV.cuts.map(c => ({ num: c.num, nome: c.name, botao: cutLabel(c), cor: c.color, decisao: c.decision || "", avaliacao: c.eval || null, inicio: c.in, fim: c.out, momento: c.mom, a: c.a, b: c.b, miniatura: c.thumb || "" })) };
  const text = JSON.stringify(d, null, 1), name = safeName(String(d.video.nome || "analise").replace(/\.[^.]+$/, "")) + ".hrfbf";
  try {
    if (window.hrNative && window.hrNative.saveAnalysis) {
      const r = await window.hrNative.saveAnalysis(text, name, ANA.file || "");
      if (!r || !r.saved) { liveMsg("Salvamento cancelado."); return; }
      ANA.file = r.path; liveMsg(`<b>Análise salva:</b> ${esc(r.path)}`);
    } else {
      const blob = new Blob([text], { type: "application/json" }), dl = await getDownloads();
      if (dl) await dl.save({ filename: name, data: blob });
      else { const a = mk("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
      liveMsg(`<b>Análise salva</b> como ${esc(name)}. No navegador, ao abrir de novo, o app pede o vídeo do jogo.`);
    }
    ANA.savedKey = anaKey(); ANA.warned = false;
  } catch (e) { liveMsg(`<b>Não foi possível salvar:</b> ${esc(e.message || e)}`); }
}
$("#lvSaveA").addEventListener("click", anaSave);
$("#lvOpenA").addEventListener("click", () => {
  if (LV.cuts.length && anaKey() !== ANA.savedKey && !ANA.warned) { ANA.warned = true; liveMsg("<b>Há cortes que ainda não foram salvos.</b> Toque em <b>Salvar análise</b>, ou em <b>Abrir…</b> de novo para descartar."); return; }
  lvVid.pause(); anaShowSetup(true);
});
document.addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && (e.key === "s" || e.key === "S") && !$("#liveModal").hidden && !$("#lvSaveA").hidden) { e.preventDefault(); e.stopPropagation(); anaSave(); } }, true);
setInterval(() => { if (LV.mode !== "analise" && window.hrNative && !$("#liveModal").hidden) $("#lvSaveA").hidden = !(LV.real && !$("#liveMain").hidden); }, 800);
$("#anaVideo").addEventListener("click", async () => {
  if (window.hrNative && window.hrNative.pickFile) { const pk = await window.hrNative.pickFile("video", "Escolha o vídeo do jogo"); if (pk) { if (await anaLoadVideo({ path: pk.path, name: anaBase(pk.path), size: pk.size }) && ANA.pending) { anaApply(ANA.pending); ANA.pending = null; } } }
  else $("#anaVidIn").click();
});
$("#anaVidIn").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  if (await anaLoadVideo({ file: f, name: f.name, size: f.size }) && ANA.pending) { anaApply(ANA.pending); ANA.pending = null; }
});
$("#anaFile").addEventListener("click", async () => {
  if (window.hrNative && window.hrNative.pickFile) { const pk = await window.hrNative.pickFile("hrfbf", "Escolha a análise (.hrfbf)"); if (pk) anaOpenPath(pk.path); }
  else $("#anaHrIn").click();
});
$("#anaHrIn").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { ANA.pending = anaCheck(JSON.parse(await f.text())); liveMsg(""); $("#anaSetup .note").innerHTML = `<b>Análise carregada.</b> Agora toque em <b>Abrir jogo</b> e escolha o vídeo <b>${esc(ANA.pending.video.nome || "")}</b>.`; }
  catch (err) { $("#anaSetup .note").innerHTML = `<b>Não foi possível abrir:</b> ${esc(err.message || err)}.`; }
});
// Início do navegador (uma janela só): o cartão abre o modo de análise
if (!HRWIN) $("#hAna").addEventListener("click", () => { if ($("#app").dataset.ws === "home") setWS("edit"); anaOpenUI(!(LV.mode === "analise" && LV.file)); });
// ao voltar ao Ao vivo normal (navegador), sai do modo de análise
$("#liveBtn").addEventListener("click", () => { if (HRWIN) return; if (LV.mode === "analise") { LV.mode = "live"; lvVid.muted = true; $("#lvAll").textContent = "Todos para a edição"; $("#liveModal").classList.remove("ana"); const t = $("#anaTitleTxt"); if (t) t.textContent = "Ao vivo"; $("#anaSetup").hidden = true; $("#liveClose").textContent = "‹ Voltar à edição"; $("#lvOpenA").hidden = true; } }, true);
if (HRWIN === "analise") {
  $("#liveClose").textContent = "Abrir edição ›"; $("#liveClose").title = "Abre (ou traz para frente) a janela de edição.";
  anaOpenUI(true);
}


/* linha do tempo do Ao vivo / Analisar jogo: zoom e régua */
function lvWinFor(z, full) { const min = Math.min(10, full); return full * Math.pow(min / full, z / 1000); }
function lvView(edge, t) {
  const a0 = LV.start, full = Math.max(30, edge - LV.start), win = lvWinFor(LVZ.z, full);
  if (LVZ.z <= 0 || win >= full - 1e-6) { LVZ.a = a0; return (LVZ.last = { a: a0, b: a0 + full }); }
  let a = LVZ.a == null ? t - win * 0.3 : LVZ.a;
  const recent = performance.now() - LVZ.hold < 1500;
  if (!LVZ.drag && !recent && (t < a + win * 0.04 || t > a + win * 0.96)) a = t - win * 0.3;   // a agulha nunca some da tela
  a = clamp(a, a0, a0 + full - win); LVZ.a = a;
  return (LVZ.last = { a, b: a + win });
}
function lvRuler(V) {
  const el = $("#lvRuler"); if (!el) return;
  const w = el.clientWidth || 600, span = V.b - V.a, key = V.a.toFixed(2) + "|" + span.toFixed(2) + "|" + w;
  if (key === LVZ.rk) return; LVZ.rk = key;
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  const step = steps.find(x => x / span * w >= 70) || 3600, minor = step / 5;
  let h = "";
  for (let v = Math.ceil(V.a / minor) * minor; v <= V.b; v += minor) {
    const x = (v - V.a) / span * 100, big = Math.abs(v / step - Math.round(v / step)) < 1e-6;
    h += `<i class="${big ? "big" : ""}" style="left:${x}%"></i>`;
    if (big) h += `<span style="left:${x}%">${step < 1 ? ltime(v).slice(3, 10) : ltime(v).slice(0, 8)}</span>`;
  }
  el.innerHTML = h;
}
function lvZoomSet(z, center) {
  const V0 = LVZ.last; LVZ.z = clamp(Math.round(z), 0, 1000); $("#lvZoom").value = LVZ.z;
  const full = Math.max(30, liveEdge() - LV.start), win = lvWinFor(LVZ.z, full);
  $("#lvZoomV").textContent = LVZ.z <= 0 ? "tudo" : win >= 120 ? Math.round(win / 60) + " min" : Math.round(win) + " s";
  if (center != null && V0) { const f = (center - V0.a) / (V0.b - V0.a); LVZ.a = center - f * win; LVZ.hold = performance.now(); }
  else LVZ.a = null;
  LVZ.rk = ""; LV._ck = "";
}
function lvZoomBy(d, center) { lvZoomSet(LVZ.z + d, center); }
$("#lvZoom").addEventListener("input", e => lvZoomSet(+e.target.value, lvVid.currentTime));
$("#lvZoomIn").addEventListener("click", () => lvZoomBy(150, lvVid.currentTime));
$("#lvZoomOut").addEventListener("click", () => lvZoomBy(-150, lvVid.currentTime));
/* divisória entre a lista de cortes e o painel de ações */
(function () {
  const sp = $("#lvSplit"), wrap = $(".live-side .lv-acts-wrap"), side = $(".live-side");
  const apply = h => { if (h) { wrap.style.flex = `0 0 ${Math.round(h)}px`; } };
  try { apply(+localStorage.getItem("handballreferee.lvSplit") || 0); } catch (_) {}
  sp.addEventListener("pointerdown", e => {
    e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add("drag");
    const y0 = e.clientY, h0 = wrap.getBoundingClientRect().height, maxH = side.getBoundingClientRect().height - 170;
    const mv = ev => apply(clamp(h0 - (ev.clientY - y0), 120, Math.max(140, maxH)));
    const up = () => { sp.classList.remove("drag"); sp.removeEventListener("pointermove", mv); sp.removeEventListener("pointerup", up); try { localStorage.setItem("handballreferee.lvSplit", String(Math.round(wrap.getBoundingClientRect().height))); } catch (_) {} };
    sp.addEventListener("pointermove", mv); sp.addEventListener("pointerup", up);
  });
  $("#lvGrip").addEventListener("keydown", e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); const h = wrap.getBoundingClientRect().height + (e.key === "ArrowUp" ? 30 : -30); apply(clamp(h, 120, side.getBoundingClientRect().height - 170)); } });
})();


/* mudar o início e o fim de um corte arrastando as bordas na linha do tempo */
function lvCutEdgeDrag(e, c, side) {
  e.preventDefault(); e.stopPropagation();
  const h = e.currentTarget, bar = $("#liveBar"); h.setPointerCapture(e.pointerId); h.classList.add("drag"); LVZ.drag = true; LVZ.edge = true;
  const tAt = ev => { const r = bar.getBoundingClientRect(), V = LVZ.last; return V.a + clamp((ev.clientX - r.left) / r.width, 0, 1) * (V.b - V.a); };
  const mv = ev => {
    let t = Math.round(tAt(ev) * 10) / 10;
    if (side === "a") { c.a = clamp(t, LV.start || 0, c.b - 0.5); c.in = c.a; if (c.out < c.in) c.out = c.b; }
    else { const edge = liveEdge(); c.b = clamp(t, c.a + 0.5, edge); c.out = c.b; if (c.in > c.out) c.in = c.a; }
    if (c.mom != null) c.mom = clamp(c.mom, c.a, c.b);
    const V = LVZ.last, P = x => (x - V.a) / (V.b - V.a) * 100, el = h.parentElement;
    el.style.left = P(c.a) + "%"; el.style.width = Math.max(0.4, P(c.b) - P(c.a)) + "%";
    LV.wait = false; liveSeek(side === "a" ? c.a : c.b);
  };
  const up = () => { h.removeEventListener("pointermove", mv); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); h.classList.remove("drag"); LVZ.drag = false; LVZ.edge = false; LV._ck = ""; liveList(); liveMsg(`<b>${esc(c.name)}:</b> agora de ${ltime(c.a)} a ${ltime(c.b)} (${fmt(c.b - c.a, 1)} s).`); };
  h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
}
