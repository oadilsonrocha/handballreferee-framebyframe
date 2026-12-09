/* ---------- Ao vivo (simulação no navegador; no app de Mac a fonte é a gravação da live) ---------- */
const lvVid = $("#liveVid");
function ltime(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s2 = t - Math.floor(t / 60) * 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + (s2 < 10 ? "0" : "") + s2.toFixed(3).replace(".", ",");
}
function parseHMS(v) { const a = String(v).trim().replace(",", ".").split(":").map(Number); if (a.some(x => !isFinite(x))) return 0; return a.reduce((acc, x) => acc * 60 + x, 0); }
function liveEdge() { if (LV.real) return LV.running ? LV.real.edge : LV.endEdge; return LV.running ? Math.min(LV.dur, LV.start + (performance.now() - LV.t0) / 1000 * LV.speed) : LV.endEdge; }
function liveMsg(h) { $("#lvMsg").innerHTML = h; }
function liveFillSrc() {
  const sel = $("#liveSrc"), cur = sel.value; sel.innerHTML = "";
  const files = LIB.filter(it => !it.error).map(it => it.file);
  if (!files.length) { const o = mk("option"); o.value = ""; o.textContent = "Escolha um arquivo de vídeo (um jogo gravado, por exemplo)"; sel.appendChild(o); }
  files.forEach((f, i) => { const o = mk("option"); o.value = String(i); o.textContent = `${f.name} · ${fmt(f.size / 1048576, 0)} MB`; sel.appendChild(o); });
  if (cur && sel.querySelector(`option[value="${cur}"]`)) sel.value = cur;
  LV._files = files;
}
function liveOpen() {
  liveFillSrc();
  if (window.hrNative) {
    const u = $("#liveUrl"); u.disabled = false; u.placeholder = "https://www.youtube.com/watch?v=… (link da live)";
    $("#liveSetup .note").innerHTML = "Cole o link da live (YouTube ou outro site) e toque em <b>Iniciar transmissão</b>: o app grava a live neste Mac e você assiste com DVR, corta e manda para a edição. Sem link, dá para simular a live com um vídeo seu.";
  }
  $("#liveModal").hidden = false;
  const on = (LV.file || LV.real) && (LV.running || LV.ended);
  $("#liveSetup").hidden = !!on && !LV.newSetup; $("#liveMain").hidden = !on || !!LV.newSetup; $("#liveStop").hidden = !on;
  liveList(); liveLoop();
}
function liveClose() { if (HRWIN === "live" || HRWIN === "analise") return; $("#liveModal").hidden = true; lvVid.pause(); cancelAnimationFrame(LV.raf); LV.raf = 0; renderTray(); }
$("#liveBtn").addEventListener("click", liveOpen);
$("#liveClose").addEventListener("click", () => { if (HRWIN === "live" || HRWIN === "analise") hrOpenWin("edit"); else liveClose(); });
$("#livePick").addEventListener("click", () => $("#liveFile").click());
$("#liveFile").addEventListener("change", e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  libAdd(f); liveFillSrc(); const i = LV._files.indexOf(LIB.find(it => it.file === f)?.file); if (i >= 0) $("#liveSrc").value = String(i);
});
$("#liveGo").addEventListener("click", async () => {
  const url = window.hrNative ? $("#liveUrl").value.trim() : "";
  if (url) { liveGoReal(url); return; }
  const f = (LV._files || [])[+$("#liveSrc").value];
  if (!f) { $("#livePick").click(); return; }
  if (LV.url) URL.revokeObjectURL(LV.url);
  LV.file = f; LV.name = f.name; LV.size = f.size; LV.url = URL.createObjectURL(f);
  lvVid.src = LV.url;
  try { await new Promise((ok, bad) => { lvVid.onloadedmetadata = ok; lvVid.onerror = bad; }); }
  catch (_) { liveMsg("<b>Não abriu:</b> converta o vídeo para MP4 (H.264)."); return; }
  LV.dur = lvVid.duration; LV.speed = +$("#liveSpeed").value || 1;
  LV.start = clamp(parseHMS($("#liveStart").value), 0, Math.max(0, LV.dur - 5));
  LV.t0 = performance.now(); LV.running = true; LV.ended = false; LV.inT = null; LV.newSetup = false;
  lvVid.playbackRate = LV.speed; lvVid.currentTime = LV.start; lvVid.play().catch(() => {});
  $("#liveSetup").hidden = true; $("#liveMain").hidden = false; $("#liveStop").hidden = false; $("#liveStop").textContent = "Encerrar";
  $("#liveBtn").classList.add("on");
  liveMsg(`<b>Transmissão iniciada.</b> ${esc(f.name)} está chegando ${LV.speed > 1 ? LV.speed + "× mais rápido que o tempo real" : "em tempo real"}. Marque o início (I) e o fim (O) nos lances.`);
  liveList(); liveLoop();
});
$("#liveStop").addEventListener("click", () => {
  if (LV.running && LV.real) { window.hrNative.liveStop(LV.real.id); LV.endEdge = LV.real.edge; LV.running = false; LV.ended = true; $("#liveBtn").classList.remove("on"); $("#liveStop").textContent = "Nova transmissão"; liveMsg("<b>Gravação encerrada.</b> Ela continua disponível para rever e cortar."); liveCheck(); return; }
  if (LV.running) { LV.endEdge = liveEdge(); LV.running = false; LV.ended = true; $("#liveBtn").classList.remove("on"); $("#liveStop").textContent = "Nova transmissão"; liveMsg("<b>Transmissão encerrada.</b> A gravação continua disponível para rever e cortar."); liveCheck(); return; }
  LV.newSetup = true; lvVid.pause(); $("#liveSetup").hidden = false; $("#liveMain").hidden = true; $("#liveStop").hidden = true;
});
function liveLoop() {
  cancelAnimationFrame(LV.raf);
  const step = () => {
    if ($("#liveModal").hidden) return;
    liveUI(); LV.raf = requestAnimationFrame(step);
  };
  LV.raf = requestAnimationFrame(step);
}
function liveUI() {
  if (!LV.file && !LV.real) return;
  const edge = liveEdge(), t = lvVid.currentTime;
  // não dá para ver o que ainda não chegou: espera os dados
  if (LV.real) { /* o hls.js cuida do buffer */ }
  else if (t > edge - 0.05 && LV.running) { if (!lvVid.paused) { lvVid.pause(); LV.wait = true; } if (t > edge) lvVid.currentTime = Math.max(LV.start, edge - 0.05); }
  else if (LV.wait && edge - t > 1) { LV.wait = false; lvVid.play().catch(() => {}); }
  const span = Math.max(30, edge - LV.start), V = lvView(edge, t), pct = v => clamp((v - V.a) / (V.b - V.a) * 100, -1, 101);
  lvRuler(V);
  $("#liveRec").style.width = pct(edge) + "%";
  $("#liveHeadMk").style.left = `calc(${pct(t)}% - 1px)`;
  const im = $("#liveInMk");
  if (LV.inT != null) { im.hidden = false; im.style.left = pct(LV.inT) + "%"; im.style.width = Math.max(0, pct(t) - pct(LV.inT)) + "%"; } else im.hidden = true;
  const behind = edge - t, badge = $("#liveBadge");
  if (LV.ended) { badge.textContent = "ENCERRADA"; badge.classList.add("behind"); }
  else if (behind < 4) { badge.textContent = LV.wait ? "● AO VIVO · carregando" : "● AO VIVO"; badge.classList.remove("behind"); }
  else { badge.textContent = "−" + ltime(behind).slice(0, 8) + " do ao vivo"; badge.classList.add("behind"); }
  $("#liveCur").textContent = ltime(t);
  $("#liveInfo").textContent = LV.mode === "analise" ? `duração ${ltime(LV.dur).slice(0, 8)}` : `gravado até ${ltime(edge).slice(0, 8)}${LV.ended ? "" : " · " + (behind < 4 ? "no ao vivo" : ltime(behind).slice(0, 8) + " atrás")}`;
  const pb = $("#lvPlay"), sig = lvVid.paused && !LV.wait ? "play" : "pause";
  if (pb.dataset.s !== sig) { pb.dataset.s = sig; pb.innerHTML = sig === "play" ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>' : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'; }
  const ck = LV.cuts.map(c => c.id + (c.ready ? "r" : "p") + c.a + c.b + c.color).join() + "|" + V.a.toFixed(2) + "|" + V.b.toFixed(2);
  if (ck !== LV._ck && !LVZ.edge) {
    LV._ck = ck; const bar = $("#liveCutsBar"); bar.innerHTML = "";
    for (const c of LV.cuts) {
      const i = mk("i", c.ready ? "" : "pend"); i.style.left = pct(c.a) + "%"; i.style.width = Math.max(0.4, pct(c.b) - pct(c.a)) + "%";
      i.style.setProperty("--cc", c.color || "var(--accent)"); i.title = `${c.name}${cutLabel(c) ? " · " + cutLabel(c) : ""}: arraste as bordas para mudar o início e o fim`;
      for (const side of ["a", "b"]) { const h = mk("b", "lv-ch " + side); h.addEventListener("pointerdown", e => lvCutEdgeDrag(e, c, side)); i.appendChild(h); }
      bar.appendChild(i);
    }
  }
}
// cortes cujo fim (com a margem) ainda não chegou ficam aguardando
function liveCheck() {
  const edge = liveEdge(); let changed = false;
  for (const c of LV.cuts) if (!c.ready && (edge >= c.b - 1e-3 || !LV.running)) { c.b = Math.min(c.b, edge); c.ready = true; changed = true; if ($("#lvAuto").checked) liveSend(c); }
  if (changed) { liveList(); renderTray(); }
}
setInterval(() => { if (LV.cuts.some(c => !c.ready)) liveCheck(); }, 400);
function liveSeek(v) { const edge = liveEdge(); lvVid.currentTime = clamp(v, LV.start, Math.max(LV.start, edge - 0.05)); }
{
  const bar = $("#liveBar"); let drag = false;
  const at = e => { const r = bar.getBoundingClientRect(), V = LVZ.last || { a: LV.start, b: LV.start + Math.max(30, liveEdge() - LV.start) }; return V.a + clamp((e.clientX - r.left) / r.width, 0, 1) * (V.b - V.a); };
  bar.addEventListener("pointerdown", e => { if (!LV.file && !LV.real) return; drag = true; LVZ.drag = true; bar.setPointerCapture(e.pointerId); bar.classList.add("drag"); LV.wait = false; liveSeek(at(e)); });
  bar.addEventListener("pointermove", e => { if (drag) liveSeek(at(e)); });
  bar.addEventListener("pointerup", () => { drag = false; LVZ.drag = false; bar.classList.remove("drag"); });
  bar.addEventListener("wheel", e => {
    if (!LV.file && !LV.real) return; e.preventDefault();
    if (e.metaKey || e.ctrlKey) lvZoomBy(e.deltaY < 0 ? 120 : -120, at(e));
    else { const V = LVZ.last; if (!V) return; const d = (e.deltaX || e.deltaY) / bar.clientWidth * (V.b - V.a); LVZ.a = V.a + d; LVZ.hold = performance.now(); }
  }, { passive: false });
}
function lvToggle() { if (lvVid.paused && !LV.wait) lvVid.play().catch(() => {}); else { lvVid.pause(); LV.wait = false; } }
function lvFrame(d) { lvVid.pause(); LV.wait = false; liveSeek(lvVid.currentTime + d / 30); }
function lvJump(d) { LV.wait = false; liveSeek(lvVid.currentTime + d); }
function lvToLive() { LV.wait = false; liveSeek(liveEdge() - 2); lvVid.play().catch(() => {}); }
$("#lvPlay").addEventListener("click", lvToggle);
$("#lvPrev").addEventListener("click", () => lvFrame(-1));
$("#lvNext").addEventListener("click", () => lvFrame(1));
$("#lvBack").addEventListener("click", () => lvJump(-5));
$("#lvFwd").addEventListener("click", () => lvJump(5));
$("#lvBack1").addEventListener("click", () => lvJump(-1));
$("#lvFwd1").addEventListener("click", () => lvJump(1));
$("#lvLive").addEventListener("click", lvToLive);
function lvThumb() {
  try { const c = document.createElement("canvas"); c.width = 192; c.height = 108; const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, 192, 108);
    const k = Math.min(192 / lvVid.videoWidth, 108 / lvVid.videoHeight), w = lvVid.videoWidth * k, h = lvVid.videoHeight * k; x.drawImage(lvVid, (192 - w) / 2, (108 - h) / 2, w, h); return c.toDataURL("image/jpeg", 0.7); } catch (_) { return ""; }
}
function lvMarkIn() {
  if (!LV.file && !LV.real) return;
  LV.inT = lvVid.currentTime; LV.inThumb = lvThumb();
  $("#lvIn").classList.add("on"); const tg = $("#liveMarkTag"); tg.hidden = false; tg.textContent = "Início " + ltime(LV.inT);
  liveMsg(`<b>Início marcado</b> em ${ltime(LV.inT)}. Quando o lance terminar, marque o fim (<b>→|</b>, tecla O). Para trocar o início, marque de novo.`);
}
function lvMarkOut() {
  if (!LV.file && !LV.real) return;
  if (LV.inT == null) { liveMsg("<b>Fim:</b> marque o início (<b>|←</b>, tecla I) primeiro."); return; }
  const out = lvVid.currentTime;
  if (out <= LV.inT + 1 / 30) { liveMsg("<b>Fim:</b> o fim precisa vir depois do início. Avance o vídeo e marque o fim de novo."); return; }
  const m = +$("#lvMargin").value || 0, inT = LV.inT;
  LV.inT = null; $("#lvIn").classList.remove("on"); $("#liveMarkTag").hidden = true;
  const c = lvNewCut({ in: inT, out, mom: out, a: inT - m, b: out + m, thumb: LV.inThumb });
  liveMsg(`<b>${c.name}</b>: ${ltime(c.in)} a ${ltime(c.out)}${m ? `, com ${m} s de margem de cada lado` : ""}. ${c.ready ? "" : "Aguardando a margem final chegar da live."}`);
}
$("#lvIn").addEventListener("click", lvMarkIn);
$("#lvOut").addEventListener("click", lvMarkOut);
function liveList() {
  const ol = $("#lvList"); ol.innerHTML = "";
  $("#lvCount").textContent = LV.cuts.length ? `(${LV.cuts.length})` : "";
  $("#lvAll").disabled = !LV.cuts.some(c => c.ready && !c.sent);
  $("#lvDlAll").disabled = !LV.cuts.some(c => c.ready) || !!LV.rec;
  if (!LV.cuts.length) { const e = mk("li"); e.className = "live-empty"; e.style.display = "block"; e.textContent = "Nenhum corte ainda. Marque o início (|←) e o fim (→|) nos lances: cada corte aparece aqui e na bandeja."; ol.appendChild(e); return; }
  for (const c of LV.cuts.slice().reverse()) {
    const li = mk("li");
    li.innerHTML = `${c.thumb ? `<img alt="">` : `<span class="ph"></span>`}<div><b></b><div class="t">${ltime(c.in)} → ${ltime(c.out)}</div><div class="st ${c.ready ? "ok" : ""}">${c.ready ? `${fmt(c.b - c.a, 1)} s com margem${c.sent ? ` · na edição ${c.sent}×` : ""}${c.dl ? " · baixado" : ""}` : "aguardando a margem final…"}</div>${LV.rec && LV.rec.c === c ? `<div class="prog"><i></i></div>` : ""}</div><div class="acts"></div>`;
    if (c.thumb) $("img", li).src = c.thumb;
    $("b", li).textContent = c.name;
    if (cutLabel(c) || LV.btns.length) {
      const sel = mk("select", "lv-type"); sel.title = "Tipo do corte (botão de ação). Troque se marcou o botão errado."; sel.setAttribute("aria-label", "Tipo do corte");
      sel.style.background = c.color; sel.style.color = "#fff"; sel.style.borderColor = c.color;
      const cur = cutLabel(c), names = LV.btns.map(b => b.name); if (cur && !names.includes(cur)) names.unshift(cur);
      if (!cur) names.unshift("");
      for (const n of names) { const o = mk("option"); o.value = n; o.textContent = `${String(c.num || "").padStart(2, "0")} · ${n || "sem tipo"}`; o.style.background = "var(--panel)"; o.style.color = "var(--fg)"; if (n === cur) o.selected = true; sel.appendChild(o); }
      sel.addEventListener("change", () => {
        const b = LV.btns.find(x => x.name === sel.value); if (!b) return;
        Object.assign(c, { btnId: b.id, label: b.name, color: b.color, decision: b.decision || c.decision || "" });
        LV._ck = ""; liveList(); renderTray();
        liveMsg(`<b>${esc(c.name)}</b> agora é <b>${esc(b.name)}</b>.`);
      });
      $("b", li).replaceWith(sel);
    }
    if (c.decision) {
      const ev = mk("div", "lv-evs"); ev.title = "Avaliação da decisão: com ela, o corte vira lance na Edição";
      for (const [k, v] of Object.entries(EVAL)) { const bt = mk("button", c.eval === k ? "on" : ""); bt.type = "button"; bt.textContent = v.label; if (c.eval === k) bt.style.background = v.color; bt.addEventListener("click", () => lvSetEval(c, k)); ev.appendChild(bt); }
      $("div", li).appendChild(ev);
    }
    const acts = $(".acts", li);
    const v = mk("button", "btn"); v.type = "button"; v.textContent = "Ver"; v.title = "Rever este corte no player da live"; v.addEventListener("click", () => { LV.wait = false; liveSeek(c.a); lvVid.play().catch(() => {}); });
    const sd = mk("button", "btn primary"); sd.type = "button"; sd.textContent = LV.mode === "analise" ? (c.sent ? "Editar de novo" : "Editar") : (c.sent ? "Mandar de novo" : "Para a edição"); sd.disabled = !c.ready; sd.title = "Coloca este corte no fim da linha do tempo da Edição"; sd.addEventListener("click", () => liveSend(c));
    const x = mk("button", "btn ghost"); x.type = "button"; x.textContent = "×"; x.title = "Apagar este corte da lista (o que já foi para a edição fica lá)"; x.addEventListener("click", () => { LV.cuts.splice(LV.cuts.indexOf(c), 1); liveList(); renderTray(); });
    const dw = mk("button", "btn"); dw.type = "button"; dw.textContent = LV.rec && LV.rec.c === c ? "Gravando…" : "Baixar"; dw.disabled = !c.ready || !!LV.rec; dw.title = "Grava este corte como um arquivo de vídeo e baixa"; dw.addEventListener("click", () => liveDownload(c));
    acts.append(v, dw, sd, x); ol.appendChild(li);
  }
}
let lvQueue = Promise.resolve();
function liveSend(c) {
  if (!c.ready) { liveMsg(`<b>${esc(c.name)}:</b> ainda aguardando a margem final chegar da live.`); return lvQueue; }
  if (HRWIN === "live" || HRWIN === "analise") {   // app de Mac com janelas separadas: o corte vai para a janela de edição
    lvQueue = lvQueue.then(async () => {
      let url, name;
      if (c.rec) { const x = await nativeClip(c); if (!x) return; url = x.url; name = x.name; }
      else {   // jogo gravado no computador: o ffmpeg corta o trecho direto do arquivo
        const src = c.path || (window.hrNative.pathOf && c.file instanceof File && window.hrNative.pathOf(c.file));
        if (!src) { liveMsg("Não foi possível achar o arquivo do jogo no computador para cortar."); return; }
        name = cutFileName(c) + ".mp4";
        liveMsg(`<b>Cortando ${esc(name.replace(/\.mp4$/, ""))}…</b>`);
        const r = await window.hrNative.fileClip(src, c.a, c.b, name);
        if (!r || r.error) { liveMsg(`<b>Não foi possível cortar:</b> ${esc((r && r.error) || "erro desconhecido")}`); return; }
        url = r.url;
      }
      window.hrNative.sendCut({ url, name, meta: { num: c.num, name: c.name, label: cutLabel(c), color: c.color, decision: c.decision || "", eval: c.eval || null, mom: (c.mom != null ? c.mom : c.a) - c.a, len: Math.max(0.05, c.b - c.a), thumb: c.thumb || "" } });
      c.sent++; liveList();
      liveMsg(`<b>${esc(name.replace(/\.mp4$/, ""))}</b> foi para a janela de edição. A live continua aqui.`);
    });
    return lvQueue;
  }
  lvQueue = lvQueue.then(async () => {
    const p = act();
    const s0 = await cutSource(c); if (!s0) return;
    const mom = (c.mom != null ? c.mom : c.a) - c.a + s0.a;
    if (!p.media || p.sample || !p.media.clips) {
      const wasHidden = $("#liveModal").hidden; await p.loadFile(s0.file);
      const st = p.media; if (!st || !st.clips) return;
      const c0 = st.clips[0];
      editSeq(p, () => { if (s0.a > 1e-3) p.cuts.push({ from: 0, to: s0.a, head: c0.id }); if (s0.b < c0.duration - 1e-3) p.cuts.push({ from: s0.b, to: c0.duration, tail: c0.id }); });
      if (!wasHidden) $("#liveModal").hidden = false;
      seekAll(0);
      c.ins.push({ p, clipId: c0.id, local: mom });
    } else {
      const P0 = await pasteClip({ file: s0.file, name: s0.file.name, size: s0.file.size, a: s0.a, b: s0.b, len: s0.b - s0.a, cuts: [], slow: [], freezes: [], ann: [], zooms: [] }, p.dur, true);
      if (P0 == null) return;
      const st = p.media, cl = st.clips[st.clipAt(p.srcAt(P0 + 1e-3))];
      c.ins.push({ p, clipId: cl.id, local: mom });
    }
    lvLanceFor(c, c.ins[c.ins.length - 1]);
    c.sent++; liveList(); renderTray();
    const msg = `<b>${esc(c.name)} foi para a edição:</b> entrou no fim da linha do tempo. As pontas podem ser ajustadas arrastando as bordas do bloco na faixa Vídeo.`;
    liveMsg(msg); $("#hint").innerHTML = msg;
  });
  return lvQueue;
}
$("#lvAll").addEventListener("click", () => { for (const c of LV.cuts) if (c.ready && !c.sent) liveSend(c); });
$("#lvDlAll").addEventListener("click", async () => {
  const list = LV.cuts.filter(x => x.ready);
  if (window.hrNative && window.hrNative.zipClips && (HRWIN || LV.real || LV.path)) {   // app de Mac: um .zip com todos os cortes
    const btn = $("#lvDlAll"); btn.disabled = true;
    try {
      const items = [];
      for (const [k, c] of list.entries()) {
        liveMsg(`<b>Preparando o zip:</b> corte ${k + 1} de ${list.length}…`);
        const name = cutFileName(c) + ".mp4"; let p = "";
        if (c.rec) { const x = await nativeClip(c); if (!x) return; p = x.path; }
        else {
          const src = c.path || (window.hrNative.pathOf && c.file instanceof File && window.hrNative.pathOf(c.file));
          if (!src) { liveMsg("Não foi possível achar o arquivo do jogo para cortar."); return; }
          const r = await window.hrNative.fileClip(src, c.a, c.b, name); if (!r || r.error) { liveMsg(`<b>Não foi possível cortar:</b> ${esc((r && r.error) || "erro")}`); return; } p = r.path;
        }
        items.push({ path: p, name });
      }
      const zname = safeName(String(LV.name || "cortes").replace(/\.[a-z0-9]{2,4}$/i, "")) + ".zip";
      const r = await window.hrNative.zipClips(items, zname);
      if (r && r.saved) { list.forEach(c => { c.dl = true; }); liveMsg(`<b>Zip salvo</b> com ${items.length} corte${items.length === 1 ? "" : "s"}: ${esc(r.path)}`); liveList(); }
      else liveMsg(r && r.error ? `<b>Não foi possível criar o zip:</b> ${esc(r.error)}` : "Salvamento cancelado.");
    } finally { btn.disabled = false; liveList(); }
    return;
  }
  for (const c of list) { const ok = await liveDownload(c); if (!ok) break; }
});
/* baixar um corte: no navegador o trecho é regravado em tempo real; no app de Mac o ffmpeg corta direto do arquivo, na hora */
async function liveDownload(c) {
  if (!c.ready || LV.rec) return false;
  if (c.rec && window.hrNative) {
    const x = await nativeClip(c); if (!x) return false;
    const r = await window.hrNative.saveClip(x.path, cutFileName(c) + ".mp4");
    if (r && r.saved) { c.dl = true; liveMsg(`<b>${esc(c.name)} baixado:</b> ${esc(r.path)}`); liveList(); return true; }
    return false;
  }
  const srcPath = !c.rec && window.hrNative && window.hrNative.fileClip && (c.path || (window.hrNative.pathOf && c.file instanceof File && window.hrNative.pathOf(c.file)));
  if (srcPath) {   // no Mac: corta direto do arquivo, na hora
    const name = cutFileName(c) + ".mp4";
    const r0 = await window.hrNative.fileClip(srcPath, c.a, c.b, name);
    if (!r0 || r0.error) { liveMsg(`<b>Não foi possível cortar:</b> ${esc((r0 && r0.error) || "erro desconhecido")}`); return false; }
    const r = await window.hrNative.saveClip(r0.path, name);
    if (r && r.saved) { c.dl = true; liveMsg(`<b>${esc(c.name)} baixado:</b> ${esc(r.path)}`); liveList(); return true; }
    return false;
  }
  const mime = pickMime();
  if (!mime) { liveMsg("<b>Baixar:</b> este navegador não consegue gravar vídeo. Use o Chrome ou o Safari atualizados."); return false; }
  const url = URL.createObjectURL(c.file), v = document.createElement("video");
  v.muted = false; v.volume = 0; v.playsInline = true; v.preload = "auto"; v.src = url;
  try { await new Promise((ok, bad) => { v.onloadedmetadata = ok; v.onerror = bad; }); } catch (_) { URL.revokeObjectURL(url); liveMsg("<b>Baixar:</b> não foi possível abrir o vídeo."); return false; }
  const W = v.videoWidth || 1280, H = v.videoHeight || 720, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), stream = cv.captureStream(30);
  try { const vs = v.captureStream ? v.captureStream() : v.mozCaptureStream ? v.mozCaptureStream() : null; if (vs) vs.getAudioTracks().forEach(t => stream.addTrack(t)); } catch (_) {}
  let rec; try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8000000 }); } catch (_) { URL.revokeObjectURL(url); liveMsg("<b>Baixar:</b> não foi possível iniciar a gravação."); return false; }
  const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  LV.rec = { c }; liveList();
  liveMsg(`<b>Gravando ${esc(c.name)}…</b> leva o tempo do corte (${fmt(c.b - c.a, 1)} s). Deixe esta aba aberta e visível.`);
  v.currentTime = c.a; await new Promise(ok => v.addEventListener("seeked", ok, { once: true }));
  const done = new Promise(ok => { rec.onstop = ok; });
  rec.start(250); await v.play().catch(() => {});
  await new Promise(ok => {
    const draw = () => {
      ctx.drawImage(v, 0, 0, W, H);
      const bar = document.querySelector("#lvList .prog i"); if (bar) bar.style.width = clamp((v.currentTime - c.a) / (c.b - c.a) * 100, 0, 100) + "%";
      if (v.currentTime >= c.b || v.ended) { v.pause(); ok(); return; }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
  rec.stop(); await done; URL.revokeObjectURL(url); v.removeAttribute("src");
  const type = mime.split(";")[0], ext = type.includes("mp4") ? "mp4" : "webm", blob = new Blob(chunks, { type });
  const fname = safeName(`${c.src.replace(/\.[^.]+$/, "")} ${c.name} ${ltime(c.in).slice(0, 8).replace(/:/g, "-")}`) + "." + ext;
  LV.rec = null;
  const dl = await getDownloads();
  let ok = false;
  if (dl) { try { await dl.save({ filename: fname, data: blob }); ok = true; } catch (e) { liveMsg(e && e.code === "declined" ? "<b>Baixar:</b> cancelado." : "<b>Baixar:</b> não foi possível salvar."); } }
  else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); ok = true; }
  if (ok) { c.dl = true; liveMsg(`<b>${esc(c.name)} baixado:</b> ${esc(fname)} (${fmt(blob.size / 1048576, 1)} MB).`); }
  liveList();
  return ok;
}
function liveKey(e) {
  if (!$("#btnModal").hidden) { if (e.key === "Escape") { e.preventDefault(); bcClose(false); } return; }
  const tg = e.target; if (tg && (tg.tagName === "INPUT" && tg.type !== "checkbox" || tg.tagName === "SELECT" || tg.tagName === "TEXTAREA")) { if (e.key === "Escape") liveClose(); return; }
  const k = e.key.toLowerCase();
  if (k === "escape") { e.preventDefault(); liveClose(); return; }
  if ((!LV.file && !LV.real) || $("#liveMain").hidden) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const map = { " ": lvToggle, i: lvMarkIn, o: lvMarkOut, arrowleft: () => e.shiftKey ? lvJump(-1) : lvFrame(-1), arrowright: () => e.shiftKey ? lvJump(1) : lvFrame(1), j: () => lvJump(-5), l: () => lvJump(5), k: lvToLive };
  const fn = map[k]; if (fn) { e.preventDefault(); fn(); }
}

/* ---------- botões de ação do ao vivo ---------- */
const LV_BTN_KEY = "handballreferee.liveBtns";
const LV_DEF_BTNS = () => [
  { name: "7 metros", key: "1", color: "#e5484d", mode: "inst", pre: 5, post: 3, decision: "Tiro de 7 metros" },
  { name: "Falta de ataque", key: "2", color: "#f59e0b", mode: "inst", pre: 5, post: 3, decision: "Falta de ataque" },
  { name: "Falta de defesa", key: "3", color: "#3b82f6", mode: "inst", pre: 5, post: 3, decision: "Falta de defesa" },
  { name: "Exclusão 2 min", key: "4", color: "#a855f7", mode: "inst", pre: 6, post: 4, decision: "Exclusão de 2 minutos" },
  { name: "Gol", key: "5", color: "#22c55e", mode: "inst", pre: 6, post: 3, decision: "Gol válido" },
  { name: "Lance", key: "6", color: "#14b8a6", mode: "man", pre: 0, post: 0, decision: "" },
].map(b => ({ id: uid++, ...b }));
function lvLoadBtns() { try { const v = JSON.parse(localStorage.getItem(LV_BTN_KEY) || "null"); if (Array.isArray(v) && v.length) return v.map(({ bid, ...b }) => ({ ...b, id: bid != null ? bid : "b" + Math.random().toString(36).slice(2, 9) })); } catch (_) {} return LV_DEF_BTNS(); }
function lvSaveBtnsNow() { try { localStorage.setItem(LV_BTN_KEY, JSON.stringify(LV.btns.map(({ id, ...b }) => ({ ...b, bid: id })))); } catch (_) {} try { if (window.hrNative && window.hrNative.syncBtns) window.hrNative.syncBtns(); } catch (_) {} }
LV.btns = lvLoadBtns(); LV.man = null;
// grade de 6 colunas: cada botão tem g = {x, y, w, h}; os que não têm entram no primeiro espaço livre
const LVG = { cols: 12, edit: false };
function lvGridLayout() {
  for (const b of LV.btns) if (b.g && b.gc !== LVG.cols) { const k = LVG.cols / (b.gc || 6); b.g = { ...b.g, x: Math.round(b.g.x * k), w: Math.max(1, Math.round(b.g.w * k)) }; b.gc = LVG.cols; }
  for (const b of LV.btns) if (!b.g) b.gc = LVG.cols;
  const C = LVG.cols, occ = new Set(), key = (x, y) => x + ":" + y;
  const fits = (g, skip) => { if (g.x < 0 || g.y < 0 || g.w < 1 || g.h < 1 || g.x + g.w > C) return false; for (let x = g.x; x < g.x + g.w; x++) for (let y = g.y; y < g.y + g.h; y++) if (occ.has(key(x, y))) return false; return true; };
  const take = g => { for (let x = g.x; x < g.x + g.w; x++) for (let y = g.y; y < g.y + g.h; y++) occ.add(key(x, y)); };
  const placed = [];
  for (const b of LV.btns) if (b.g && fits(b.g)) { take(b.g); placed.push(b); }
  for (const b of LV.btns) if (!placed.includes(b)) {
    const w = Math.min(C, (b.g && b.g.w) || 6), h = (b.g && b.g.h) || 1;
    for (let y = 0; ; y++) { let ok = false; for (let x = 0; x + w <= C; x++) if (fits({ x, y, w, h })) { b.g = { x, y, w, h }; take(b.g); ok = true; break; } if (ok) break; }
  }
  return { fits: (g, self) => { const o = new Set(occ); for (let x = self.g.x; x < self.g.x + self.g.w; x++) for (let y = self.g.y; y < self.g.y + self.g.h; y++) o.delete(key(x, y)); if (g.x < 0 || g.y < 0 || g.w < 1 || g.h < 1 || g.x + g.w > C || g.h > 6) return false; for (let x = g.x; x < g.x + g.w; x++) for (let y = g.y; y < g.y + g.h; y++) if (o.has(key(x, y))) return false; return true; } };
}
// coloca o botão b em g e empurra para baixo os que ficarem por cima
function lvGridPlace(b, g) {
  const C = LVG.cols;
  g.w = Math.max(1, Math.min(C, g.w)); g.h = Math.max(1, Math.min(8, g.h));
  g.x = Math.max(0, Math.min(C - g.w, g.x)); g.y = Math.max(0, Math.min(40, g.y));
  b.g = g;
  const ov = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  const placed = [b];
  for (const o of LV.btns.filter(x => x !== b).sort((p, q) => p.g.y - q.g.y || p.g.x - q.g.x)) {
    let n = 0; while (placed.some(p => ov(p.g, o.g)) && n++ < 60) o.g = { ...o.g, y: o.g.y + 1 };
    placed.push(o);
  }
}
// sobe os botões para tapar os buracos que ficaram
function lvGridCompact() {
  const ov = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  const list = [...LV.btns].sort((p, q) => p.g.y - q.g.y || p.g.x - q.g.x), done = [];
  for (const b of list) { while (b.g.y > 0 && !done.some(o => ov(o.g, { ...b.g, y: b.g.y - 1 }))) b.g = { ...b.g, y: b.g.y - 1 }; done.push(b); }
}
function renderLvActs() {
  const box = $("#lvActs"); if (!box) return; box.innerHTML = "";
  const L = lvGridLayout(); box.classList.toggle("editing", LVG.edit); LVG.els = new Map();
  const used = Math.max(0, ...LV.btns.map(b => b.g ? b.g.y + b.g.h : 0));
  box.style.minHeight = LVG.edit ? `${(Math.max(used + 4, 10)) * 45}px` : "";
  for (const b of LV.btns) {
    const el = mk("button", "lv-act" + (b.mode === "man" ? " man" : "") + (LV.man && LV.man.btn === b ? " rec" : ""));
    el.type = "button"; el.style.setProperty("--c", b.color);
    el.title = b.mode === "man" ? `${b.name}: 1º toque começa o corte, 2º termina${b.key ? ` (tecla ${b.key})` : ""}` : `${b.name}: corta ${b.pre} s antes e ${b.post} s depois deste momento${b.key ? ` (tecla ${b.key})` : ""}`;
    el.innerHTML = `${b.key ? `<kbd>${esc(b.key)}</kbd>` : ""}<span></span><small>${b.mode === "man" ? (LV.man && LV.man.btn === b ? "● toque p/ fim" : "início/fim") : `−${b.pre}/+${b.post}`}</small>`;
    $("span", el).textContent = b.name;
    el.style.gridColumn = `${b.g.x + 1} / span ${b.g.w}`; el.style.gridRow = `${b.g.y + 1} / span ${b.g.h}`;
    el.addEventListener("click", () => { if (!LVG.edit) lvAction(b, el); });
    const rs = mk("i", "rs"); rs.textContent = "◢"; rs.setAttribute("aria-hidden", "true"); el.appendChild(rs);
    if (LVG.edit) lvGridDrag(el, rs, b, L, box);
    LVG.els.set(b, el);
    box.appendChild(el);
  }
}
function lvGridDrag(el, rs, b, L, box) {
  const cell = () => { const r = box.getBoundingClientRect(); return { r, cw: (r.width + 5) / LVG.cols, ch: 45 }; };
  el.addEventListener("pointerdown", e => {
    e.preventDefault(); const er = el.getBoundingClientRect(), resize = e.clientX > er.right - 24 && e.clientY > er.bottom - 24, snap = new Map(LV.btns.map(o => [o, { ...o.g }])), c0 = cell(), g0 = { ...b.g }, x0 = e.clientX, y0 = e.clientY;
    el.setPointerCapture(e.pointerId); el.classList.add("drag");
    const mv = ev => {
      const dx = Math.round((ev.clientX - x0) / c0.cw), dy = Math.round((ev.clientY - y0) / c0.ch);
      const g = resize ? { x: g0.x, y: g0.y, w: g0.w + dx, h: g0.h + dy } : { x: g0.x + dx, y: g0.y + dy, w: g0.w, h: g0.h };
      if (g.x === b.g.x && g.y === b.g.y && g.w === b.g.w && g.h === b.g.h) return;
      for (const [o, og] of snap) if (o !== b) o.g = { ...og };   // os outros voltam para onde estavam antes de empurrar
      lvGridPlace(b, g);
      for (const [o, oe] of LVG.els) { oe.style.gridColumn = `${o.g.x + 1} / span ${o.g.w}`; oe.style.gridRow = `${o.g.y + 1} / span ${o.g.h}`; }
    };
    const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.classList.remove("drag"); renderLvActs(); };
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  });
}
$("#lvGridEdit").addEventListener("click", () => {
  LVG.edit = !LVG.edit; const b = $("#lvGridEdit");
  b.classList.toggle("on", LVG.edit); b.setAttribute("aria-pressed", String(LVG.edit)); b.textContent = LVG.edit ? "Concluir" : "✎ Editar";
  $("#lvGridHelp").hidden = !LVG.edit;
  if (!LVG.edit) lvSaveBtnsNow();
  renderLvActs();
});
// mesmos botões em todas as janelas: mudou numa, muda na outra
function lvReloadBtns() { if (LVG.edit) return; LV.btns = lvLoadBtns(); renderLvActs(); try { liveList(); } catch (_) {} }
window.addEventListener("storage", e => { if (e.key === LV_BTN_KEY) lvReloadBtns(); });
if (window.hrNative && window.hrNative.onSyncBtns) window.hrNative.onSyncBtns(() => setTimeout(lvReloadBtns, 50));
// nome do corte: número + botão de ação (se o botão for renomeado depois, o nome acompanha)
function cutLabel(c) { const b = c.btnId != null && LV.btns.find(x => x.id === c.btnId); return (b && b.name) || c.label || ""; }
function cutFileName(c) { const l = cutLabel(c), ev = c.eval && EVAL[c.eval] ? EVAL[c.eval].label : ""; return safeName(`Corte ${String(c.num || 0).padStart(2, "0")}${l ? " - " + l : ""}${ev ? " - " + ev : ""}`); }
function lvNewCut(o) {
  const num = ++LV.n;
  const c = { id: uid++, file: LV.file, path: LV.path || "", rec: LV.real ? LV.real.id : null, src: LV.name, size: LV.size, num, name: "Corte " + String(num).padStart(2, "0"), sent: 0, ready: false, ins: [], ...o };
  c.a = Math.max(LV.start, c.a); c.b = Math.min(LV.dur, c.b);
  c.ready = liveEdge() >= c.b - 1e-3 || !LV.running;
  LV.cuts.push(c); liveList(); renderTray();
  if (c.ready && $("#lvAuto").checked) liveSend(c);
  return c;
}
function lvAction(b, el) {
  if ((!LV.file && !LV.real) || $("#liveMain").hidden) return;
  const t = lvVid.currentTime;
  if (el || (el = [...document.querySelectorAll("#lvActs .lv-act")][LV.btns.indexOf(b)])) { el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 220); }
  if (b.mode === "man") {
    if (!LV.man || LV.man.btn !== b) {
      LV.man = { btn: b, t, thumb: lvThumb() }; renderLvActs();
      liveMsg(`<b>${esc(b.name)}:</b> início em ${ltime(t)}. Toque de novo no botão (ou na tecla ${esc(b.key || "")}) quando o lance terminar.`);
      return;
    }
    const m0 = LV.man; LV.man = null; renderLvActs();
    if (t <= m0.t + 1 / 30) { liveMsg(`<b>${esc(b.name)}:</b> o fim precisa vir depois do início. Marque de novo.`); return; }
    const mg = +$("#lvMargin").value || 0;
    const c = lvNewCut({ in: m0.t, out: t, mom: t, a: m0.t - mg, b: t + mg, thumb: m0.thumb, label: b.name, btnId: b.id, color: b.color, decision: b.decision || "" });
    liveMsg(`<b>${esc(b.name)}</b>: ${ltime(c.in)} a ${ltime(c.out)}. ${c.decision ? "Escolha a avaliação no corte para ele virar lance na Edição." : ""}`);
    return;
  }
  const c = lvNewCut({ in: t - b.pre, out: t + b.post, mom: t, a: t - b.pre, b: t + b.post, thumb: lvThumb(), label: b.name, btnId: b.id, color: b.color, decision: b.decision || "" });
  liveMsg(`<b>${esc(b.name)}</b> em ${ltime(t)}: corte de ${ltime(c.a)} a ${ltime(c.b)}${c.ready ? "" : " (aguardando os segundos finais chegarem da live)"}. ${c.decision ? "Escolha a avaliação no corte para ele virar lance na Edição." : ""}`);
}
// avaliação do corte: vira (ou atualiza) o lance nas cópias que já estão na edição
function lvSetEval(c, k) {
  c.eval = c.eval === k ? null : k;
  for (const ins of c.ins) lvLanceFor(c, ins);
  liveList();
}
function lvLanceFor(c, ins) {
  const p = ins.p;
  if (ins.lance && p.lances.includes(ins.lance)) { if (c.eval) ins.lance.eval = c.eval; else { p.lances = p.lances.filter(x => x !== ins.lance); ins.lance = null; } }
  else if (c.eval && c.decision && p.media && p.media.clips) {
    const cl = p.media.clips.find(x => x.id === ins.clipId); if (!cl) return;
    const t = cl.off + ins.local, T = p.progAt(t), d = p.dur;
    const l = { id: uid++, t, b0: T, b1: Math.max(Math.min(d, S.bannerDur === Infinity ? d : T + S.bannerDur), T + 1 / p.fps), decision: c.decision, eval: c.eval, who: "", role: "", team: "", pos: "", note: "Corte ao vivo: " + (c.label || c.name) };
    p.lances.push(l); p.lances.sort((a, b) => a.t - b.t); ins.lance = l;
  } else return;
  markDirty(p); if (p === act()) { renderLances(); renderMarks(); }
}
document.addEventListener("keydown", e => {
  if ($("#liveModal").hidden || !$("#btnModal").hidden || e.metaKey || e.ctrlKey || e.altKey) return;
  const tg = e.target; if (tg && (tg.tagName === "INPUT" && tg.type !== "checkbox" || tg.tagName === "SELECT" || tg.tagName === "TEXTAREA")) return;
  const b = LV.btns.find(x => x.key && x.key === e.key);
  if (b && (LV.file || LV.real) && !$("#liveMain").hidden) { e.preventDefault(); e.stopImmediatePropagation(); lvAction(b); }
}, true);
/* configuração */
let BC = null;
function bcOpen() { BC = LV.btns.map(b => ({ ...b })); $("#bcDirty").hidden = true; renderBC(); $("#btnModal").hidden = false; }
function bcDirty() { $("#bcDirty").hidden = false; }
function renderBC() {
  const box = $("#bcList"); box.innerHTML = "";
  const decs = DECISIONS.flatMap(x => x[1]);
  BC.forEach((b, i) => {
    const r = mk("div", "bc-row"); r.style.setProperty("--c", b.color);
    r.innerHTML = `<select class="sel" aria-label="Modo"><option value="inst">Instantâneo</option><option value="man">Manual</option></select>
      <select class="sel" aria-label="Tecla"><option value="">—</option>${"1234567890".split("").map(k => `<option>${k}</option>`).join("")}</select>
      <input type="color" aria-label="Cor">
      <input class="inp bc-name" type="text" aria-label="Nome do botão" maxlength="24">
      <select class="sel bc-dec" aria-label="Decisão ligada"><option value="">Decisão: nenhuma</option>${decs.map(d => `<option>${esc(d)}</option>`).join("")}</select>
      <div class="bc-win"></div>
      <button class="btn ibtn ghost" type="button" aria-label="Apagar botão" title="Apagar botão">×</button>`;
    const [mode, key, col, name, dec] = r.querySelectorAll("select, input");
    mode.value = b.mode; key.value = b.key || ""; col.value = b.color; name.value = b.name; dec.value = b.decision || "";
    const win = $(".bc-win", r);
    const drawWin = () => {
      if (b.mode === "man") { win.innerHTML = `<span class="bc-man">1º toque começa, 2º termina (usa a Margem)</span>`; return; }
      win.innerHTML = `<input class="inp" type="number" min="0" max="30" step="1" aria-label="Segundos antes"><div class="bc-ruler"><i></i><b></b></div><input class="inp" type="number" min="0" max="30" step="1" aria-label="Segundos depois">`;
      const [pre, post] = win.querySelectorAll("input"), bar = $("i", win);
      pre.value = b.pre; post.value = b.post;
      const upd = () => { const M = 15; bar.style.left = (50 - clamp(b.pre, 0, M) / M * 50) + "%"; bar.style.width = (clamp(b.pre, 0, M) + clamp(b.post, 0, M)) / M * 50 + "%"; };
      pre.addEventListener("input", () => { b.pre = clamp(+pre.value || 0, 0, 30); upd(); bcDirty(); });
      post.addEventListener("input", () => { b.post = clamp(+post.value || 0, 0, 30); upd(); bcDirty(); });
      upd();
    };
    drawWin();
    mode.addEventListener("change", () => { b.mode = mode.value; if (b.mode === "inst" && !b.pre && !b.post) { b.pre = 5; b.post = 3; } drawWin(); bcDirty(); });
    key.addEventListener("change", () => { const k = key.value; if (k) BC.forEach(o => { if (o !== b && o.key === k) o.key = ""; }); b.key = k; renderBC(); bcDirty(); });
    col.addEventListener("input", () => { b.color = col.value; r.style.setProperty("--c", b.color); bcDirty(); });
    name.addEventListener("input", () => { b.name = name.value; bcDirty(); });
    dec.addEventListener("change", () => { b.decision = dec.value; if (!b.name.trim() || b.name === "Novo botão") { b.name = dec.value; name.value = dec.value; } bcDirty(); });
    $("button", r).addEventListener("click", () => { BC.splice(i, 1); renderBC(); bcDirty(); });
    box.appendChild(r);
  });
}
const bcFreeKey = () => "1234567890".split("").find(k => !BC.some(b => b.key === k)) || "";
$("#bcAddI").addEventListener("click", () => { BC.push({ id: uid++, name: "Novo botão", key: bcFreeKey(), color: "#ef4444", mode: "inst", pre: 5, post: 3, decision: "" }); renderBC(); bcDirty(); });
$("#bcAddM").addEventListener("click", () => { BC.push({ id: uid++, name: "Novo botão", key: bcFreeKey(), color: "#64748b", mode: "man", pre: 0, post: 0, decision: "" }); renderBC(); bcDirty(); });
$("#bcReset").addEventListener("click", () => { BC = LV_DEF_BTNS(); renderBC(); bcDirty(); });
function bcClose(save) {
  if (save) {
    LV.btns = BC.filter(b => b.name.trim()).map(b => ({ ...b, name: b.name.trim() }));
    lvSaveBtnsNow();
    LV.man = null; renderLvActs(); liveMsg("<b>Botões salvos.</b> Eles ficam guardados para as próximas transmissões neste navegador.");
  }
  $("#btnModal").hidden = true; BC = null;
}
$("#lvCfg").addEventListener("click", bcOpen);
$("#bcSave").addEventListener("click", () => bcClose(true));
$("#bcCancel").addEventListener("click", () => bcClose(false));
$("#bcClose").addEventListener("click", () => bcClose(false));
renderLvActs();

/* ---------- ao vivo de verdade (app de Mac): gravação no Mac via yt-dlp + ffmpeg, tocada com hls.js ---------- */
async function nativeClip(c) {
  if (c.x && c.x.a === c.a && c.x.b === c.b && c.x.name === cutFileName(c) + ".mp4") return c.x;
  liveMsg(`<b>Cortando ${esc(c.name)}…</b> (${fmt(c.b - c.a, 1)} s, com corte exato no quadro)`);
  const name = cutFileName(c) + ".mp4";
  const r = await window.hrNative.clip(c.rec, c.a, c.b, name);
  if (!r || r.error) { liveMsg(`<b>Não foi possível cortar:</b> ${esc((r && r.error) || "erro desconhecido")}`); return null; }
  const blob = await (await fetch(r.url)).blob();
  c.x = { a: c.a, b: c.b, path: r.path, url: r.url, name, file: new File([blob], name, { type: "video/mp4", lastModified: Date.now() }) };
  return c.x;
}
// de onde vem o vídeo de um corte: o arquivo (simulação) ou o trecho cortado da gravação (live real)
async function cutSource(c) {
  if (!c.rec) return { file: c.file, a: c.a, b: c.b };
  const x = await nativeClip(c); if (!x) return null;
  return { file: x.file, a: 0, b: c.b - c.a };
}
async function liveGoReal(url) {
  const N = window.hrNative;
  if (typeof Hls === "undefined" || !Hls.isSupported()) { liveMsg("O player de live não carregou."); return; }
  $("#liveGo").disabled = true; $("#liveGo").textContent = "Conectando…";
  const msgEl = $("#liveSetup .note"), old = msgEl.innerHTML;
  msgEl.innerHTML = "<b>Conectando à live…</b> o app está buscando a transmissão e começando a gravar. Pode levar alguns segundos.";
  const r = await N.liveStart(url);
  $("#liveGo").disabled = false; $("#liveGo").textContent = "Iniciar transmissão";
  if (!r || r.error) { msgEl.innerHTML = `<b>Não foi possível gravar a live:</b><br><span style="user-select:text;white-space:pre-wrap">${esc((r && r.error) || "erro desconhecido")}</span><br><br>${old}`; return; }
  if (LV.real && LV.real.hls) LV.real.hls.destroy();
  if (LV.url) { URL.revokeObjectURL(LV.url); LV.url = ""; }
  LV.file = null; LV.name = r.title || "Live"; LV.size = 0; LV.start = 0; LV.dur = 1e9; LV.speed = 1;
  LV.running = true; LV.ended = false; LV.inT = null; LV.newSetup = false; LV.wait = false;
  const hls = new Hls({ backBufferLength: Infinity, liveSyncDurationCount: 2, maxBufferLength: 20, liveDurationInfinity: false, lowLatencyMode: false });
  LV.real = { id: r.id, hls, edge: 0 };
  hls.on(Hls.Events.LEVEL_UPDATED, (_, d) => { const det = d.details; if (det) { LV.real.edge = det.edge || det.totalduration || LV.real.edge; if (det.live === false && LV.running) { LV.endEdge = LV.real.edge; } } });
  hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) { if (d.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad(); else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError(); } });
  hls.loadSource(r.playlist); hls.attachMedia(lvVid);
  lvVid.playbackRate = 1; lvVid.muted = false;
  hls.once(Hls.Events.MANIFEST_PARSED, () => lvVid.play().catch(() => {}));
  $("#liveSetup").hidden = true; $("#liveMain").hidden = false; $("#liveStop").hidden = false; $("#liveStop").textContent = "Encerrar";
  $("#liveBtn").classList.add("on");
  liveMsg(`<b>Gravando:</b> ${esc(LV.name)}. Marque os lances com os botões de ação ou com o início (I) e o fim (O).`);
  liveList(); liveLoop();
}
if (window.hrNative) {
  window.hrNative.onStatus(st => {
    if (!LV.real || st.id !== LV.real.id) return;
    if (st.state === "ended") { if (LV.running) { LV.endEdge = LV.real.edge; LV.running = false; LV.ended = true; $("#liveBtn").classList.remove("on"); $("#liveStop").textContent = "Nova transmissão"; liveCheck(); } liveMsg(`<b>A gravação parou.</b> ${esc(st.msg || "A live terminou ou a conexão caiu.")} O que já foi gravado continua disponível para rever e cortar.`); }
    else if (st.state === "warn") liveMsg(`<b>Aviso da gravação:</b> ${esc(st.msg)}`);
  });
}
