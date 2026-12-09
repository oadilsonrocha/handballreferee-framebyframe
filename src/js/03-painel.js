/* ---------- painel de vídeo ---------- */
class Pane {
  constructor(idx) {
    this.idx = idx; this.letter = idx ? "B" : "A";
    this.media = null; this.ann = []; this.pending = null; this.drag = null;
    this.fpsDetected = null; this.fpsManual = null; this.fpsDone = false;
    this.view = { zoom: 1, cx: 0, cy: 0 };
    this.inPt = null; this.outPt = null; this.loop = false;
    this.name = ""; this.sample = false; this.calibDraft = null;
    this.lances = []; this.title = ""; this.docId = null; this.fileSize = 0; this.dirty = false;
    this.match = { teamA: "", teamB: "", ref1: "", ref2: "" };
    this.slow = []; this.slowDraft = { from: null, to: null };
    this.zooms = []; this.zz = null; this.baseView = null; this.viewTarget = null; this.frameV = null;
    this.freezes = []; this.reps = []; this.cuts = []; this.splits = []; this.T = 0; this.pi = 0; this.playing = false;
    this.freezes = []; this.reps = []; this.cuts = []; this.splits = []; this.T = 0; this.pi = 0; this.playing = false;
    this.cw = 1; this.ch = 1;
    this.build();
  }
  build() {
    const L = this.letter;
    const el = this.el = document.createElement("section");
    el.className = "pane"; el.dataset.idx = this.idx;
    el.innerHTML = `
      <canvas aria-label="Vídeo ${L}"></canvas>
      <div class="pane-tag"><span class="pane-letter">${L}</span><span class="pane-name"></span><span class="chip" hidden>Exemplo</span><span class="pane-offset" hidden></span></div>
      <div class="empty">
        ${sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>')}
        <strong>Arraste um vídeo para cá</strong>
        <p>MP4, MOV ou WebM. O vídeo fica no seu computador; nada é enviado para a internet.</p>
        <button class="btn primary pick" type="button">Escolher vídeo</button>
      </div>
      <div class="msg" hidden></div>
      <form class="float calib-box" hidden>
        <label for="calibIn${L}">Comprimento real da linha traçada</label>
        <div class="row"><input id="calibIn${L}" type="text" inputmode="decimal" value="1,00" autocomplete="off"><span>m</span></div>
        <div class="presets">
          <button type="button" data-v="3,00" title="Largura interna da baliza">Baliza larg. 3 m</button>
          <button type="button" data-v="2,00" title="Altura interna da baliza">Baliza alt. 2 m</button>
          <button type="button" data-v="1,00" title="Comprimento da marca de 7 m">Marca 7 m · 1 m</button>
          <button type="button" data-v="6,00" title="Da linha de gol à linha da área">Área 6 m</button>
          <button type="button" data-v="20,00" title="Largura da quadra">Quadra 20 m</button>
        </div>
        <div class="row"><button type="submit" class="btn primary">Aplicar</button><button type="button" class="btn cancel">Cancelar</button></div>
      </form>
      <form class="float ref-box" hidden>
        <div class="row" style="justify-content:space-between"><label for="refIn${L}"><b>Medida de referência</b></label><button type="button" class="mini ref-x" title="Fechar" aria-label="Fechar">×</button></div>
        <p class="note ref-txt"></p>
        <div class="row"><input id="refIn${L}" type="text" inputmode="decimal" autocomplete="off"><span>m</span></div>
        <div class="presets">
          <button type="button" data-v="3,00" title="Largura interna da baliza">Baliza larg. 3 m</button>
          <button type="button" data-v="2,00" title="Altura interna da baliza">Baliza alt. 2 m</button>
          <button type="button" data-v="1,00" title="Comprimento da marca de 7 m">Marca 7 m · 1 m</button>
          <button type="button" data-v="6,00" title="Da linha de gol à linha da área">Área 6 m</button>
          <button type="button" data-v="20,00" title="Largura da quadra">Quadra 20 m</button>
        </div>
        <div class="row"><button type="submit" class="btn primary">Usar como referência</button></div>
      </form>
      <button class="del-btn" type="button" hidden aria-label="Excluir objeto selecionado" title="Excluir objeto (Delete)">${sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>
      <input class="text-in" id="textIn${L}" hidden placeholder="Digite e tecle Enter" autocomplete="off">
      <input class="file" id="file${L}" type="file" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" hidden>`;
    this.canvas = $("canvas", el); this.ctx = this.canvas.getContext("2d");
    this.tagName = $(".pane-name", el); this.tagChip = $(".chip", el); this.tagOff = $(".pane-offset", el);
    this.emptyEl = $(".empty", el); this.msgEl = $(".msg", el);
    this.calibBox = $(".calib-box", el); this.calibIn = $("input", this.calibBox);
    this.textIn = $(".text-in", el); this.fileIn = $(".file", el);
    this.delBtn = $(".del-btn", el); this.sel = null;
    this.refBox = $(".ref-box", el); this.refIn = $("input", this.refBox); this.refTxt = $(".ref-txt", this.refBox); this.refFor = null;
    $(".ref-x", this.refBox).addEventListener("click", () => { this.refDismissed = this.sel; this.refBox.hidden = true; });
    this.refBox.querySelectorAll(".presets button").forEach(b => b.addEventListener("click", () => { this.refIn.value = b.dataset.v; this.refIn.focus(); }));
    this.refBox.addEventListener("submit", e => {
      e.preventDefault();
      const a = this.sel, m = parseFloat(this.refIn.value.replace(",", "."));
      if (!a || !(m > 0)) { this.refIn.focus(); return; }
      if (a.type === "measure") { this.ann = this.ann.filter(x => x.type !== "calib" || x === a); a.type = "calib"; }
      a.meters = m; this.refFor = null;
      onAnnChanged(this);
      $("#hint").innerHTML = `<b>Calibrado:</b> esta linha agora vale ${fmt(m, 2)} m. Todas as distâncias, áreas e velocidades passam a ser em metros.`;
    });
    this.delBtn.addEventListener("click", e => { e.stopPropagation(); const a = this.sel; this.sel = null; this.delBtn.hidden = true; if (a) this.remove(a); });

    new ResizeObserver(() => this.resize()).observe(el);
    const c = this.canvas;
    c.addEventListener("pointerdown", e => this.onDown(e));
    c.addEventListener("pointermove", e => this.onMove(e));
    c.addEventListener("pointerup", e => this.onUp(e));
    c.addEventListener("pointercancel", () => { this.drag = null; });
    c.addEventListener("wheel", e => this.onWheel(e), { passive: false });
    c.addEventListener("dblclick", () => { if (this.pending && this.pending.type === "poly") this.finishPoly(); });
    el.addEventListener("pointerdown", () => setActive(this.idx), true);
    $(".pick", el).addEventListener("click", () => this.fileIn.click());
    this.fileIn.addEventListener("change", () => { const f = this.fileIn.files[0]; this.fileIn.value = ""; if (f) this.loadFile(f); });
    el.addEventListener("dragover", e => { e.preventDefault(); el.classList.add("drop"); });
    el.addEventListener("dragleave", () => el.classList.remove("drop"));
    el.addEventListener("drop", e => { e.preventDefault(); el.classList.remove("drop"); const f = e.dataTransfer.files[0]; if (f) { setActive(this.idx); this.loadFile(f); } });

    this.calibBox.addEventListener("submit", e => {
      e.preventDefault();
      const m = parseFloat(this.calibIn.value.replace(",", "."));
      if (!(m > 0)) { this.calibIn.focus(); return; }
      this.ann = this.ann.filter(a => a.type !== "calib");
      this.add({ ...this.calibDraft, meters: m });
      this.calibDraft = null; this.calibBox.hidden = true;
    });
    $(".cancel", this.calibBox).addEventListener("click", () => { this.calibDraft = null; this.calibBox.hidden = true; });
    this.calibBox.querySelectorAll(".presets button").forEach(b => b.addEventListener("click", () => { this.calibIn.value = b.dataset.v; this.calibIn.focus(); }));

    let committed = false;
    const commitText = () => {
      if (committed) return; committed = true;
      const v = this.textIn.value.trim();
      if (v && this.textPos) this.add({ type: "text", pts: [this.textPos], text: v });
      this.textIn.hidden = true; this.textPos = null;
    };
    this.textIn.addEventListener("keydown", e => {
      if (e.key === "Enter") commitText();
      if (e.key === "Escape") { committed = true; this.textIn.hidden = true; }
      e.stopPropagation();
    });
    this.textIn.addEventListener("blur", commitText);
    this.openText = (v, sx, sy) => {
      committed = false; this.textPos = v;
      const ti = this.textIn;
      ti.style.left = clamp(sx, 4, this.cw - 170) + "px"; ti.style.top = clamp(sy - 16, 4, this.ch - 36) + "px";
      ti.value = ""; ti.hidden = false; setTimeout(() => ti.focus(), 0);
    };
  }
  get fps() { return this.fpsManual || this.fpsDetected || (this.media && this.media.fps) || 30; }
  get t() { return this.media ? this.media.currentTime : 0; }
  seq() {
    const m = this.media; if (!m) return { pieces: [], dur: 0 };
    const key = JSON.stringify([m.duration, m.clips ? m.clips.map(c => c.duration) : 0, this.fps, this.cuts, this.splits, (this.slow || []).map(z => [z.from, z.to, z.rate]), (this.freezes || []).map(f => [f.from, f.to]), (this.reps || []).map(r => [r.from, r.to, r.times])]);
    if (key !== this._seqKey) { this._seqKey = key; this._seq = buildSeq(this); if (this.T > this._seq.dur) this.T = Math.max(0, this._seq.dur - 1e-3); }
    return this._seq;
  }
  get dur() { return this.media ? this.seq().dur : 0; }
  curPiece() {
    const sq = this.seq(), P = sq.pieces; if (!P.length) return null;
    let pc = P[this.pi];
    if (!pc || this.T < pc.T0 - 1e-6 || this.T > pc.T1 + 1e-6) { this.pi = pieceIdx(sq, this.T); pc = P[this.pi]; }
    return pc;
  }
  srcAt(T) {
    const sq = this.seq(), P = sq.pieces; if (!P.length) return 0;
    const pc = P[pieceIdx(sq, T)];
    return pc.type === "hold" ? pc.s : clamp(pc.s0 + (T - pc.T0) * pc.rate, pc.s0, pc.s1);
  }
  progAt(src) {
    const P = this.seq().pieces; let next = null;
    for (const pc of P) {
      if (pc.type !== "play") continue;
      if (src >= pc.s0 - 1e-6 && src <= pc.s1 + 1e-6) return pc.T0 + clamp(src - pc.s0, 0, pc.s1 - pc.s0) / pc.rate;
      if (pc.s0 > src && (!next || pc.s0 < next.s0)) next = pc;
    }
    return next ? next.T0 : (P.length ? P[P.length - 1].T1 - 1e-3 : 0);
  }
  speed() { return X.job && X.job.p === this ? X.job.o.speed : S.rate; }
  seekProg(T) {
    if (!this.media) return;
    const sq = this.seq(); if (!sq.pieces.length) return;
    this.T = clamp(T, 0, Math.max(0, sq.dur - 1e-4));
    this.pi = pieceIdx(sq, this.T);
    const pc = sq.pieces[this.pi];
    this.seek(pc.type === "hold" ? pc.s + 0.25 / this.fps : clamp(pc.s0 + (this.T - pc.T0) * pc.rate, pc.s0, Math.max(pc.s0, pc.s1 - 1e-4)));
    if (this.playing) this.startPiece(performance.now());
  }
  startPiece(now) {
    const pc = this.curPiece(), m = this.media; if (!pc || !m) return;
    if (pc.type === "hold") { m.pause(); this.holdT0 = now - (this.T - pc.T0) * 1000 / this.speed(); }
    else { m.playbackRate = clamp(pc.rate * this.speed(), 0.0625, 16); const pr = m.play(); if (pr && pr.catch) pr.catch(() => {}); }
  }
  tickSeq(now) {
    if (!this.playing || !this.media) return;
    const pc = this.curPiece(), m = this.media; if (!pc) { this.pause(); return; }
    if (pc.type === "hold") {
      this.T = Math.min(pc.T1, pc.T0 + (now - this.holdT0) / 1000 * this.speed());
      if (this.T >= pc.T1 - 1e-6) this.advance(now);
    } else {
      if (m.el && m.el.seeking) return;
      const src = m.currentTime;
      this.T = clamp(pc.T0 + (src - pc.s0) / pc.rate, pc.T0, pc.T1);
      const nx = this.seq().pieces[this.pi + 1], cont = nx && nx.type === "play" && Math.abs(nx.s0 - pc.s1) < 1e-4 && nx.clip === pc.clip;
      if (src >= pc.s1 - (cont ? 1e-3 : 0.5 / this.fps) || m.ended) { this.T = pc.T1; this.advance(now); }
    }
    if (!X.job && this.playing && this.outPt != null && this.T >= this.outPt) {
      if (this.loop) this.seekProg(this.inPt ?? 0); else { this.pause(); this.seekProg(this.outPt - 1e-3); }
    }
  }
  advance(now) {
    const sq = this.seq(), P = sq.pieces, prev = P[this.pi];
    if (this.pi + 1 >= P.length) {
      if (this.loop && !X.job) { this.seekProg(this.inPt ?? 0); return; }
      this.pause(); this.seekProg(sq.dur - 1e-3); return;
    }
    this.pi++; const nx = P[this.pi]; this.T = nx.T0;
    if (nx.type === "play" && prev.type === "play" && Math.abs(nx.s0 - prev.s1) < 1e-4 && nx.clip === prev.clip) { this.media.playbackRate = clamp(nx.rate * this.speed(), 0.0625, 16); return; }
    this.seek(nx.type === "play" ? nx.s0 : nx.s + 0.25 / this.fps);
    this.startPiece(now);
  }
  get total() { return this.media ? Math.max(1, Math.round(this.media.duration * this.fps)) : 0; }
  get isPlaying() { return !!this.playing; }
  get frame() { return Math.floor(this.t * this.fps + 1e-4); }
  ppm() { const c = this.ann.filter(a => a.type === "calib").pop(); return c ? dist(c.pts[0], c.pts[1]) / c.meters : null; }

  resize() {
    const r = this.el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.cw = Math.max(1, r.width); this.ch = Math.max(1, r.height);
    this.canvas.width = Math.round(this.cw * dpr); this.canvas.height = Math.round(this.ch * dpr);
  }
  fit() {
    const m = this.media, base = Math.min(this.cw / m.width, this.ch / m.height), s = base * this.view.zoom;
    return { s, ox: this.cw / 2 - this.view.cx * s, oy: this.ch / 2 - this.view.cy * s, cw: this.cw, ch: this.ch, ui: 1 };
  }
  toVideo(e) {
    const r = this.canvas.getBoundingClientRect(), f = this.fit();
    return { x: (e.clientX - r.left - f.ox) / f.s, y: (e.clientY - r.top - f.oy) / f.s };
  }
  frameView() {
    const m = this.media; if (!m) return { zoom: 1, cx: 0, cy: 0 };
    return this.frameV ? { ...this.frameV } : { zoom: 1, cx: m.width / 2, cy: m.height / 2 };
  }
  resetView() { if (this.media) this.view = this.frameView(); }
  setZoom(z, sx, sy, v) {
    if (!this.media) return;
    z = clamp(z, 1, 8);
    if (z <= 1.001) { this.view = { zoom: 1, cx: this.media.width / 2, cy: this.media.height / 2 }; this.viewEdited(); updateZoom(); return; }
    this.view.zoom = z;
    const f = this.fit();
    this.view.cx = v.x - (sx - f.cw / 2) / f.s; this.view.cy = v.y - (sy - f.ch / 2) / f.s;
    this.clampView(); this.viewEdited(); updateZoom();
  }
  clampView() {
    const m = this.media; if (!m) return;
    const f = this.fit(), hw = f.cw / 2 / f.s, hh = f.ch / 2 / f.s;
    this.view.cx = hw * 2 >= m.width ? m.width / 2 : clamp(this.view.cx, hw, m.width - hw);
    this.view.cy = hh * 2 >= m.height ? m.height / 2 : clamp(this.view.cy, hh, m.height - hh);
  }
  flushZoomEdit() { if (this.zzDirty) { this.zzDirty = false; markDirty(this); if (this === act()) renderZooms(); } }
  viewEdited() {
    this.viewTarget = null;
    if (this.zz && this.inPt == null && this.outPt == null) {
      const z = this.zz;
      if (z.keys && z.keys.length) {
        if (Math.abs(this.T - z.from) < 0.6 / this.fps) z.view = { ...this.view };
        else { let k = zoomKeyAt(z, this.T, this.fps); if (!k) { k = { t: this.T, view: null }; z.keys.push(k); z.keys.sort((a, b) => a.t - b.t); } k.view = { ...this.view }; }
      } else z.view = { ...this.view };
      this.zzDirty = true;
    }
  }

  showMsg(text, err) { this.msgEl.textContent = text; this.msgEl.className = "msg" + (err ? " err" : ""); this.msgEl.hidden = !text; }
  clearMedia() {
    if (this.media && this.media.dispose) this.media.dispose();
    this.media = null; this.ann = []; this.pending = null; this.calibDraft = null; this.calibBox.hidden = true;
    this.inPt = this.outPt = null; this.loop = false; this.fpsDetected = null; this.fpsManual = null; this.fpsDone = false;
    this.lances = []; this.title = ""; this.docId = null; this.fileSize = 0; this.dirty = false;
    this.slow = []; this.slowDraft = { from: null, to: null }; this.sel = null;
    this.zooms = []; this.zz = null; this.baseView = null; this.viewTarget = null; this.frameV = null;
    if (S.traj && S.traj.pane === this) S.traj = null;
    if (LF.editing) LF.editing = null;
  }
  loadSample() {
    this.clearMedia();
    this.media = new SampleClip(); this.media.playbackRate = S.rate;
    this.name = "Exemplo: medição de movimento"; this.sample = true; this.title = "Exemplo de medição";
    this.ann = sampleAnnotations(); this.resetView();
    this.slow = [{ id: uid++, from: 0.2, to: 0.5, rate: 0.25 }];
    this.zooms = [{ id: uid++, from: 0.15, to: 0.6, view: { zoom: 2.2, cx: 330, cy: 470 } }];
    this.T = 0; this.pi = 0; this.playing = false; this.seekProg(3.5 / 30); this.showMsg("");
    this.refreshTag(); onPaneChanged(this); histReset(this);
  }
  async loadFile(file) {
    this.clearMedia(); this.refreshTag();
    if ($("#app").dataset.ws === "home") setWS("edit");
    this.emptyEl.hidden = true; this.showMsg("Abrindo vídeo…");
    dlog(`abrindo vídeo: ${file.name} (${(file.size / 1048576).toFixed(0)} MB, ${file.type || "?"})`);
    libAdd(file);
    const m = new VideoMedia(file);
    try { await m.ready; }
    catch (err) {
      m.dispose();
      this.emptyEl.hidden = false;
      this.showMsg("Este navegador não conseguiu abrir o arquivo. MP4 (H.264) funciona em todos; vídeos .mov do iPhone abrem melhor no Safari.", true);
      onPaneChanged(this); return;
    }
    this.media = new ClipStack(m, file.name, file.size, file); this.media.playbackRate = S.rate;
    this.name = file.name; this.sample = false; this.fileSize = file.size; this.resetView();
    this.title = file.name.replace(/\.[^.]+$/, "");
    this.showMsg("Detectando quadros por segundo…");
    this.refreshTag(); onPaneChanged(this); histReset(this);
    const stk = this.media;
    // app de Mac: o ffmpeg lê os quadros por segundo direto do arquivo, na hora
    let f = null;
    const fpath = window.hrNative && window.hrNative.probe && window.hrNative.pathOf ? window.hrNative.pathOf(file) : "";
    if (fpath) { try { const pr = await window.hrNative.probe(fpath); if (pr && pr.fps > 1 && pr.fps < 1000) f = pr.fps; } catch (_) {} if (this.media !== stk) return; }
    if (!f) f = await Promise.race([m.detectFps().catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]);
    if (this.media !== stk) return;
    if (!f && typeof Mediabunny !== "undefined" && !SAFE) {   // plano B: lê o ritmo dos quadros direto do arquivo
      try { const inp = await Promise.race([fxInput(file), new Promise((_, j) => setTimeout(() => j(new Error("t")), 4000))]); const st = await Promise.race([inp.vt.computePacketStats(120), new Promise((_, j) => setTimeout(() => j(new Error("t")), 3000))]); f = st && st.averagePacketRate; } catch (_) {}
      if (this.media !== stk) return;
    }
    this.fpsDetected = snapFps(f); this.fpsDone = true; dlog(`quadros por segundo: ${f ? f.toFixed(2) : "não detectado"}; ${m.width}x${m.height}, ${m.duration.toFixed(0)} s`);
    m.exactOn = true;
    this.showMsg("");
    { const Tk = this.T > 0 && this.T < this.dur ? this.T : 0; this.T = 0; this.pi = 0; this.playing = false; this.seekProg(Tk); }   // mantém a agulha se o usuário já andou no vídeo
    const po = S.pendingOpen;
    if (po && po.pane === this) {
      S.pendingOpen = null;
      const warn = !matchesVideo(this, po.rec);
      applyAnalysis(this, po.rec, po.docId);
      if (warn) setStatus(`Atenção: este vídeo não parece ser o original (“${po.rec.videoName}”). As marcações podem ficar fora de lugar.`);
    }
    // o histórico já começou quando o vídeo abriu; só recomeça se nada foi feito enquanto os quadros eram detectados
    onPaneChanged(this); if (po && po.pane === this) { /* applyAnalysis já recomeçou o histórico */ } else if (!this.hist || (this.hist.stack.length <= 1 && !this._hT)) histReset(this); else histCommit(this);
    if (LY.open && this === act()) renderLayers();
  }
  async addClips(files) {
    files = [...files].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name));
    if (!files.length) return;
    if (!this.media || this.sample || !(this.media instanceof ClipStack)) { const [f0, ...rest] = files; await this.loadFile(f0); if (rest.length) await this.addClips(rest); return; }
    const st = this.media; let added = 0, filled = 0;
    for (const file of files) {
      this.showMsg("Adicionando " + file.name + "…");
      const m = new VideoMedia(file);
      try { await m.ready; } catch (_) { m.dispose(); this.showMsg(""); $("#hint").innerHTML = `<b>Não abriu:</b> ${esc(file.name)}. Converta para MP4 (H.264) e tente de novo.`; continue; }
      if (this.media !== st) { m.dispose(); return; }
      libAdd(file); m.exactOn = true;
      m.playbackRate = st.playbackRate; if (m.el) m.el.muted = st.muted;
      const ph = st.clips.find(c => !c.m && c.name === file.name);
      if (ph) { ph.m = m; ph.file = file; ph.size = file.size; ph.duration = m.duration || ph.duration; filled++; }
      else { st.clips.push({ id: uid++, m, name: file.name, size: file.size, file, duration: m.duration }); added++; }
      st.recalc();
    }
    this.showMsg("");
    this.refreshTag(); markDirty(this); refreshAll();
    $("#hint").innerHTML = `<b>Sequência:</b> ${added ? added + " vídeo" + (added > 1 ? "s" : "") + " adicionado" + (added > 1 ? "s" : "") + " no fim" : ""}${added && filled ? " e " : ""}${filled ? filled + " vídeo" + (filled > 1 ? "s" : "") + " ausente" + (filled > 1 ? "s" : "") + " encontrado" + (filled > 1 ? "s" : "") : ""}. Agora são ${st.clips.length} vídeos em sequência, total de ${fmtTime(st.duration)}.`;
  }
  refreshTag() {
    this.emptyEl.hidden = !!this.media;
    this.tagName.textContent = (this.name || "Sem vídeo") + (this.media && this.media.clips && this.media.clips.length > 1 ? ` + ${this.media.clips.length - 1} vídeo${this.media.clips.length > 2 ? "s" : ""}` : "");
    this.tagChip.hidden = !this.sample;
  }

  seek(t) { if (this.media) this.media.currentTime = clamp(t, 0, Math.max(0, this.media.duration - 0.0005)); }
  step(n) {
    if (!this.media) return;
    const pc = this.curPiece(); if (!pc) return;
    const dt = pc.type === "play" ? (1 / this.fps) / pc.rate : 1 / this.fps;
    this.seekProg(this.T + n * dt);
  }
  play() {
    const m = this.media; if (!m) return;
    const D = this.dur, lo = this.inPt ?? 0, hi = this.outPt ?? D;
    if (this.T >= hi - 1e-3 || (this.loop && this.T < lo)) this.seekProg(lo);
    this.playing = true; this.curPiece();
    this.startPiece(performance.now());
  }
  pause() { this.playing = false; if (this.media) this.media.pause(); }

  add(a) {
    const d = this.dur, t = this.t, T = this.T;
    const t1 = a.type === "chrono" || S.newDur === Infinity ? d : Math.min(d, T + S.newDur);
    const full = { id: uid++, color: S.color, width: S.width, t, t0: T, t1: a.type === "trajectory" ? T : Math.max(t1, T + 1 / this.fps), ...(AREA.has(a.type) ? { alpha: S.alpha } : {}), ...(a.type === "blur" ? { mode: S.blurMode || "blur" } : {}), ...a };
    this.ann.push(full);
    if (full.type !== "trajectory") {
      setActive(this.idx);
      if (S.tool !== "select") setTool("select");
      this.sel = full;
      $("#hint").innerHTML = "<b>Editando:</b> arraste o objeto para mudar a posição ou os pontos para mudar o tamanho. A lixeira exclui. Escolha outra ferramenta para desenhar de novo.";
    }
    onAnnChanged(this); return full;
  }
  remove(a) {
    this.ann = this.ann.filter(x => x !== a);
    if (this.sel === a) this.sel = null;
    if (S.traj && S.traj.ann === a) S.traj = null;
    onAnnChanged(this);
  }

  visAlpha(a, t) {
    if (a.type === "calib") return 1;
    if (S.traj && S.traj.ann === a) return 1;
    ensureRange(this, a);
    return t >= a.t0 - 1e-6 && t <= a.t1 + 1e-6 ? 1 : 0;
  }

  measureText(a) {
    const d = dist(a.pts[0], a.pts[1]), ppm = this.ppm();
    if (!ppm) return Math.round(d) + " px";
    const m = d / ppm;
    return m < 1 ? fmt(m * 100, 1) + " cm" : fmt(m, 2) + " m";
  }
  angleOf(a) {
    const [A, V, B] = a.pts;
    let d = Math.atan2(B.y - V.y, B.x - V.x) - Math.atan2(A.y - V.y, A.x - V.x);
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d) * 180 / Math.PI;
  }
  speedText(v) {
    const ppm = this.ppm();
    if (!ppm) return Math.round(v) + " px/s";
    const ms = v / ppm;
    return fmt(ms, 1) + " m/s · " + fmt(ms * 3.6, 1) + " km/h";
  }
  trajStats(a) {
    let max = 0, len = 0;
    for (let i = 1; i < a.pts.length; i++) {
      const d = dist(a.pts[i], a.pts[i - 1]), dt = a.pts[i].t - a.pts[i - 1].t;
      len += d; if (dt > 0) max = Math.max(max, d / dt);
    }
    return { max, len };
  }
  chronoVal(a, t) {
    const end = a.t2 == null ? t : Math.min(t, a.t2);
    return Math.max(0, end - a.t);
  }

  /* ---- desenho ---- */
  draw() {
    const ctx = this.ctx, dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = STAGE_BG; ctx.fillRect(0, 0, this.cw, this.ch);
    if (!this.media || !this.media.width) return;
    const f = this.fit();
    this.media.drawTo(ctx, f.ox, f.oy, this.media.width * f.s, this.media.height * f.s);
    this.drawAnnotations(ctx, f, this.t);
    if (S.showBanner) drawBanner(ctx, f, this, this.T, null);
    const cpc = this.curPiece();
    const tag0 = cpc ? (cpc.type === "hold" ? "CONGELADO" : cpc.rep ? `REPETIÇÃO ${cpc.pass + 1}/${cpc.rep.times}` : "") : "";
    if (tag0) {
      ctx.font = '600 13px "IBM Plex Mono", monospace'; const tag = tag0, w = ctx.measureText(tag).width + 16;
      ctx.fillStyle = "rgba(6,8,10,.8)"; rr(ctx, this.cw - w - 12, 12, w, 26, 5); ctx.fill();
      ctx.fillStyle = cpc.type === "hold" ? "#ff9f43" : "#a6e22e"; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillText(tag, this.cw - w - 4, 25.5);
    }
    if (this.calibDraft) drawAnn(ctx, { ...this.calibDraft, meters: null }, f, this, this.t);
    this.drawPending(ctx, f);
    if (S.tool === "select" && S.active === this.idx) this.drawHandles(ctx, f);
    this.drawSelection(ctx, f);
    this.drawGuides(ctx);
    if (this.selLance && S.tool === "select" && this.bannerRects) {
      const r = this.bannerRects.find(q => q.pos === (this.selPos || this.selLance)) || this.bannerRects.find(q => q.l === this.selLance);
      if (r) {
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5;
        ctx.strokeRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8); ctx.setLineDash([]);
        ctx.fillStyle = ACCENT; ctx.fillRect(r.x + r.w - 2, r.y + r.h - 2, 10, 10); ctx.restore();
      }
    }
  }
  labelWidth(a) {
    const ctx = this.ctx;
    ctx.font = `600 15px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
    const txt = a.type === "text" ? a.text : `${a.text}  ${fmt(this.chronoVal(a, this.t), 3)} s`;
    return ctx.measureText(txt).width + 12;
  }
  screenBox(a, f) {
    const pts = a.pts.map(p => ({ x: f.ox + p.x * f.s, y: f.oy + p.y * f.s }));
    if (!pts.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    if (a.type === "circle" || a.type === "area") { const r = dist(pts[0], pts[1]); x0 = pts[0].x - r; x1 = pts[0].x + r; y0 = pts[0].y - r; y1 = pts[0].y + r; }
    if (a.type === "text" || a.type === "chrono") { x1 = pts[0].x + this.labelWidth(a); y0 = pts[0].y - 12; y1 = pts[0].y + 12; }
    return { x0, y0, x1, y1 };
  }
  drawSelection(ctx, f) {
    const a = this.sel, btn = this.delBtn;
    const show = a && S.tool === "select" && S.active === this.idx && this.ann.includes(a) && this.visAlpha(a, this.T) >= 0.05;
    const b = show ? this.screenBox(a, f) : null;
    const rb = this.refBox, wantRef = !!b && (a.type === "measure" || a.type === "calib") && this.refDismissed !== a;
    if (!wantRef) { if (!rb.hidden) rb.hidden = true; this.refFor = null; }
    else if (this.refFor !== a || rb.hidden) {
      this.refFor = a; rb.hidden = false;
      if (a.type === "calib") { this.refIn.value = fmt(a.meters, 2); this.refTxt.textContent = "Esta é a referência atual. Mude o valor para recalibrar."; $("button[type=submit]", rb).textContent = "Atualizar referência"; }
      else {
        const cal = !!this.ppm();
        this.refIn.value = "1,00";
        this.refTxt.textContent = cal ? `Esta linha mede ${this.measureText(a)}. Para recalibrar com ela, informe o tamanho real.` : `Esta linha mede ${this.measureText(a)}. Informe o tamanho real dela para medir tudo em metros.`;
        $("button[type=submit]", rb).textContent = "Usar como referência";
      }
      $(".presets", rb).hidden = a.type === "measure" && !!this.ppm();
    }
    if (!b) { if (!btn.hidden) btn.hidden = true; return; }
    const pad = 8;
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2); ctx.restore();
    const bx = clamp(b.x1 + pad - 16, 4, this.cw - 36), by = clamp(b.y0 - pad - 16, 4, this.ch - 36);
    const l = bx + "px", t = by + "px";
    if (btn.style.left !== l) btn.style.left = l;
    if (btn.style.top !== t) btn.style.top = t;
    if (btn.hidden) btn.hidden = false;
  }
  guideTargets(exA, exL, f) {
    const xs = [], ys = [], m = this.media;
    const add = (arr, v, kind) => { if (isFinite(v)) arr.push({ v, kind }); };
    add(xs, 0, "edge"); add(xs, this.cw / 2, "center"); add(xs, this.cw, "edge");
    add(ys, 0, "edge"); add(ys, this.ch / 2, "center"); add(ys, this.ch, "edge");
    if (m) {
      const vx = f.ox, vy = f.oy, vw = m.width * f.s, vh = m.height * f.s;
      [vx, vx + vw / 2, vx + vw].forEach(v => add(xs, v, "video")); [vy, vy + vh / 2, vy + vh].forEach(v => add(ys, v, "video"));
    }
    for (const a of this.ann) {
      if (a === exA || this.visAlpha(a, this.T) < 0.05) continue;
      const b = this.screenBox(a, f); if (!b) continue;
      [b.x0, (b.x0 + b.x1) / 2, b.x1].forEach(v => add(xs, v, "obj")); [b.y0, (b.y0 + b.y1) / 2, b.y1].forEach(v => add(ys, v, "obj"));
    }
    for (const r of this.bannerRects || []) {
      if (r.pos === exL || r.l === exL && r.pos === r.l) continue;
      [r.x, r.x + r.w / 2, r.x + r.w].forEach(v => add(xs, v, "obj")); [r.y, r.y + r.h / 2, r.y + r.h].forEach(v => add(ys, v, "obj"));
    }
    return { xs, ys };
  }
  snapAxis(vals, targets) {
    let best = null;
    for (const v of vals) for (const t of targets) {
      const d = t.v - v;
      if (Math.abs(d) <= 6 && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: t.v, kind: t.kind };
    }
    return best;
  }
  snapBox(box, T, e) {
    this.guideLines = [];
    if (!S.guides || (e && e.altKey) || !box) return { dx: 0, dy: 0 };
    const sx = this.snapAxis([box.x0, (box.x0 + box.x1) / 2, box.x1], T.xs);
    const sy = this.snapAxis([box.y0, (box.y0 + box.y1) / 2, box.y1], T.ys);
    if (sx) this.guideLines.push({ x: sx.at, kind: sx.kind });
    if (sy) this.guideLines.push({ y: sy.at, kind: sy.kind });
    return { dx: sx ? sx.d : 0, dy: sy ? sy.d : 0 };
  }
  drawGuides(ctx) {
    if (!this.guideLines || !this.guideLines.length) return;
    ctx.save(); ctx.globalAlpha = 1;
    for (const g of this.guideLines) {
      const col = g.kind === "video" ? "#3fd7ff" : g.kind === "obj" ? "#7dff6a" : "#ff4fa3";
      const path = () => {
        ctx.beginPath();
        if (g.x != null) { const x = Math.round(g.x) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, this.ch); }
        else { const y = Math.round(g.y) + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.cw, y); }
      };
      ctx.setLineDash([]); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,0.5)"; path(); ctx.stroke();
      ctx.setLineDash(g.kind === "obj" ? [6, 4] : []); ctx.lineWidth = 2; ctx.strokeStyle = col; path(); ctx.stroke();
    }
    ctx.restore();
  }
  hitBody(e) {
    const r = this.canvas.getBoundingClientRect(), f = this.fit();
    const P = { x: e.clientX - r.left, y: e.clientY - r.top };
    let best = null, bd = 10;
    for (let k = this.ann.length - 1; k >= 0; k--) {
      const a = this.ann[k];
      if (this.visAlpha(a, this.T) < 0.05 || !a.pts.length) continue;
      const pts = a.pts.map(p => ({ x: f.ox + p.x * f.s, y: f.oy + p.y * f.s }));
      let d = Infinity;
      if (a.type === "circle") d = Math.abs(dist(P, pts[0]) - dist(pts[0], pts[1]));
      else if (a.type === "area") d = Math.max(0, dist(P, pts[0]) - dist(pts[0], pts[1]));
      else if (a.type === "poly" && inPoly(P, pts)) d = 0;
      else if (a.type === "blur" && pts.length > 1 && P.x >= Math.min(pts[0].x, pts[1].x) && P.x <= Math.max(pts[0].x, pts[1].x) && P.y >= Math.min(pts[0].y, pts[1].y) && P.y <= Math.max(pts[0].y, pts[1].y)) d = 0;
      else if (a.type === "text" || a.type === "chrono") {
        const w = this.labelWidth(a);
        if (P.x >= pts[0].x - 4 && P.x <= pts[0].x + w + 4 && Math.abs(P.y - pts[0].y) <= 14) d = 0;
      } else {
        const segs = a.type === "angle" ? [[pts[1], pts[0]], [pts[1], pts[2]]] : pts.slice(1).map((p, i) => [pts[i], p]);
        if (a.type === "poly") segs.push([pts[pts.length - 1], pts[0]]);
        for (const [s0, s1] of segs) d = Math.min(d, distSeg(P, s0, s1));
        if (pts.length === 1) d = dist(P, pts[0]);
      }
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  drawAnnotations(ctx, f, src, T = this.T, onlyBlur) {
    // desfoques primeiro: eles borram a imagem, e os desenhos ficam por cima
    const list = onlyBlur ? this.ann.filter(a => a.type === "blur") : this.ann.some(a => a.type === "blur") ? [...this.ann.filter(a => a.type === "blur"), ...this.ann.filter(a => a.type !== "blur")] : this.ann;
    for (const a of list) {
      const al = this.visAlpha(a, T);
      if (al <= 0.01) continue;
      ctx.globalAlpha = al; drawAnn(ctx, a, f, this, src); ctx.globalAlpha = 1;
    }
  }
  drawPending(ctx, f) {
    const p = this.pending; if (!p) return;
    let a = null;
    if (TWO.has(p.type)) a = { type: p.type === "calib" ? "line" : p.type, pts: [p.pts[0], p.cur] };
    else if (p.type === "pencil") a = { type: "pencil", pts: p.pts };
    else if (p.type === "poly") a = { type: "poly", pts: [...p.pts, p.cur], drafting: true };
    else if (p.type === "angle") a = p.pts.length === 1 ? { type: "line", pts: [p.pts[0], p.cur] } : { type: "angle", pts: [p.pts[0], p.pts[1], p.cur] };
    if (!a) return;
    ctx.globalAlpha = 0.85;
    drawAnn(ctx, { color: S.color, width: S.width, t: this.t, ...a }, f, this, this.t);
    ctx.globalAlpha = 1;
  }
  drawHandles(ctx, f) {
    for (const a of this.ann) {
      if (a.type === "pencil" || this.visAlpha(a, this.T) < 0.05) continue;
      for (const p of a.pts) {
        const x = f.ox + p.x * f.s, y = f.oy + p.y * f.s;
        ctx.beginPath(); ctx.arc(x, y, a.type === "trajectory" ? 3.5 : 5, 0, 7);
        ctx.fillStyle = "rgba(6,8,10,.8)"; ctx.fill(); ctx.strokeStyle = a.color; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
  }
  hitHandle(e) {
    const r = this.canvas.getBoundingClientRect(), f = this.fit();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    for (let k = this.ann.length - 1; k >= 0; k--) {
      const a = this.ann[k];
      if (a.type === "pencil" || this.visAlpha(a, this.T) < 0.05) continue;
      for (let i = 0; i < a.pts.length; i++) {
        const p = a.pts[i];
        if (Math.hypot(f.ox + p.x * f.s - sx, f.oy + p.y * f.s - sy) < 12) return { a, i };
      }
    }
    return null;
  }

  /* ---- interação ---- */
  onDown(e) {
    if (!this.media) return;
    if (!this.textIn.hidden) { this.textIn.blur(); return; }
    e.preventDefault();
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const v = this.toVideo(e), tool = S.tool;
    if (tool === "select" && S.showBanner && this.bannerRects && this.bannerRects.length) {
      const r = this.canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      for (let k = this.bannerRects.length - 1; k >= 0; k--) {
        const b = this.bannerRects[k];
        const corner = (this.selPos || this.selLance) === b.pos && px >= b.x + b.w - 8 && px <= b.x + b.w + 12 && py >= b.y + b.h - 8 && py <= b.y + b.h + 12;
        if (corner || (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)) {
          this.sel = null; this.selLance = b.l; this.selPos = b.pos;
          this.drag = corner ? { kind: "bres", l: b.l, pos: b.pos, sx: px, w0: b.w, s0: bpos(b.l, b.pos).bs || 1, moved: false }
                             : { kind: "bmove", l: b.l, pos: b.pos, dx: px - b.x, dy: py - b.y, moved: false };
          editLance(b.l); renderLances();
          return;
        }
      }
    }
    if (tool === "select") {
      this.selLance = null; this.selPos = null;
      const h = this.hitHandle(e);
      if (h) { this.sel = h.a; this.drag = { kind: "handle", ...h }; return; }
      const b = this.hitBody(e);
      if (b && AREA.has(b.type)) { const as = document.getElementById("alphaSel"); if (as) as.value = String(b.alpha ?? S.alpha); }
      if (b) { this.sel = b; this.drag = { kind: "move", a: b, start: v, orig: b.pts.map(q => ({ ...q })), moved: false }; return; }
      this.sel = null;
      if (this.view.zoom > 1) this.drag = { kind: "pan", sx: e.clientX, sy: e.clientY, cx: this.view.cx, cy: this.view.cy };
      return;
    }
    if (this.calibDraft) return;
    if (TWO.has(tool)) {
      if (this.pending && this.pending.type === tool) { this.finishTwo(v); return; }
      this.pending = { type: tool, pts: [v], cur: v, dx: e.clientX, dy: e.clientY };
      return;
    }
    if (tool === "pencil") { this.pending = { type: "pencil", pts: [v] }; return; }
    if (tool === "poly") {
      if (!this.pending || this.pending.type !== "poly") { this.pending = { type: "poly", pts: [v], cur: v }; return; }
      const pp = this.pending, s = this.fit().s;
      if (pp.pts.length >= 3 && dist(pp.pts[0], v) * s < 14) { this.finishPoly(); return; }
      const last = pp.pts[pp.pts.length - 1];
      if (dist(last, v) * s < 4) return;
      pp.pts.push(v); return;
    }
    if (tool === "angle") {
      if (!this.pending || this.pending.type !== "angle") this.pending = { type: "angle", pts: [v], cur: v };
      else {
        this.pending.pts.push(v);
        if (this.pending.pts.length === 3) { const pts = this.pending.pts; this.pending = null; this.add({ type: "angle", pts }); }
      }
      return;
    }
    if (tool === "text") { const r = this.canvas.getBoundingClientRect(); this.openText(v, e.clientX - r.left, e.clientY - r.top); return; }
    if (tool === "chrono") { this.add({ type: "chrono", pts: [v], t2: null, text: "Cronômetro" }); return; }
    if (tool === "trajectory") { trajClick(this, v); return; }
  }
  onMove(e) {
    if (!this.media) return;
    const v = this.toVideo(e);
    if (this.drag) {
      if (this.drag.kind === "bmove" || this.drag.kind === "bres") {
        const d = this.drag, r = this.canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
        d.moved = true;
        if (d.kind === "bmove") {
          const rect = (this.bannerRects || []).find(q => q.pos === d.pos), w = rect ? rect.w : 0, h = rect ? rect.h : 0;
          let x = px - d.dx, y = py - d.dy;
          const sn = this.snapBox({ x0: x, y0: y, x1: x + w, y1: y + h }, this.guideTargets(null, d.pos, this.fit()), e);
          x += sn.dx; y += sn.dy;
          d.pos.bx = clamp(x / this.cw, 0, 0.98); d.pos.by = clamp(y / this.ch, 0, 0.98);
        }
        else {
          if (d.pos.bx == null) { const b = this.bannerRects.find(q => q.pos === d.pos); if (b) { d.pos.bx = b.x / this.cw; d.pos.by = b.y / this.ch; } }
          d.pos.bs = clamp(d.s0 * (d.w0 + (px - d.sx)) / d.w0, 0.4, 3);
        }
        return;
      }
      if (this.drag.kind === "handle") {
        const p = this.drag.a.pts[this.drag.i], f = this.fit();
        const sx0 = f.ox + v.x * f.s, sy0 = f.oy + v.y * f.s;
        const sn = this.snapBox({ x0: sx0, y0: sy0, x1: sx0, y1: sy0 }, this.guideTargets(this.drag.a, null, f), e);
        p.x = v.x + sn.dx / f.s; p.y = v.y + sn.dy / f.s;
      }
      else if (this.drag.kind === "move") {
        const d = this.drag, dx = v.x - d.start.x, dy = v.y - d.start.y;
        if (!d.moved && Math.hypot(dx, dy) * this.fit().s < 3) return;
        d.moved = true;
        const f = this.fit();
        const box = this.screenBox({ ...d.a, pts: d.orig.map(q => ({ x: q.x + dx, y: q.y + dy, t: q.t })) }, f);
        const sn = this.snapBox(box, this.guideTargets(d.a, null, f), e);
        const ddx = dx + sn.dx / f.s, ddy = dy + sn.dy / f.s;
        d.a.pts.forEach((q, i) => { q.x = d.orig[i].x + ddx; q.y = d.orig[i].y + ddy; });
      }
      else {
        let f = this.fit();
        this.view.cx = this.drag.cx - (e.clientX - this.drag.sx) / f.s; this.view.cy = this.drag.cy - (e.clientY - this.drag.sy) / f.s; this.clampView();
        f = this.fit();
        const m = this.media, vw = m.width * f.s, vh = m.height * f.s;
        const T = { xs: [{ v: 0, kind: "edge" }, { v: this.cw / 2, kind: "center" }, { v: this.cw, kind: "edge" }], ys: [{ v: 0, kind: "edge" }, { v: this.ch / 2, kind: "center" }, { v: this.ch, kind: "edge" }] };
        const sn = this.snapBox({ x0: f.ox, y0: f.oy, x1: f.ox + vw, y1: f.oy + vh }, T, e);
        this.view.cx -= sn.dx / f.s; this.view.cy -= sn.dy / f.s; this.clampView();
        this.viewEdited();
      }
      return;
    }
    if (this.pending) {
      if (this.pending.type === "pencil") { if (e.buttons) this.pending.pts.push(v); }
      else this.pending.cur = v;
      return;
    }
    if (S.tool === "select" && this.bannerRects && this.bannerRects.some(b => { const r = this.canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; return px >= b.x && px <= b.x + b.w + 12 && py >= b.y && py <= b.y + b.h + 12; })) { this.canvas.style.cursor = "move"; return; }
    if (S.tool === "select") this.canvas.style.cursor = this.hitHandle(e) ? "grab" : this.hitBody(e) ? "pointer" : (this.view.zoom > 1 ? "move" : "default");
  }
  onUp(e) {
    this.guideLines = [];
    if (this.drag) {
      const d = this.drag; this.drag = null;
      if (d.kind === "bmove" || d.kind === "bres") { if (d.moved) markDirty(this); return; }
      if (d.kind !== "pan" && (d.kind === "handle" || d.moved)) onAnnChanged(this); this.flushZoomEdit(); return;
    }
    const p = this.pending; if (!p) return;
    if (p.type === "pencil") { this.pending = null; if (p.pts.length > 2) this.add({ type: "pencil", pts: p.pts }); return; }
    if (TWO.has(p.type) && Math.hypot(e.clientX - p.dx, e.clientY - p.dy) > 6) this.finishTwo(this.toVideo(e));
  }
  finishPoly() {
    const p = this.pending; this.pending = null;
    if (!p || p.type !== "poly" || p.pts.length < 3) return;
    this.add({ type: "poly", pts: p.pts });
  }
  finishTwo(v) {
    const p = this.pending; this.pending = null;
    if (dist(p.pts[0], v) * this.fit().s < 4) return;
    const pts = [p.pts[0], v];
    if (p.type === "calib") {
      this.calibDraft = { type: "calib", pts, color: S.color, width: S.width, t: this.t };
      this.calibBox.hidden = false; this.calibIn.value = "1,00";
      setTimeout(() => { this.calibIn.focus(); this.calibIn.select(); }, 0);
      return;
    }
    this.add({ type: p.type, pts });
  }
  onWheel(e) {
    if (!this.media) return;
    e.preventDefault();
    const r = this.canvas.getBoundingClientRect();
    this.setZoom(this.view.zoom * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top, this.toVideo(e));
    clearTimeout(this.wheelT); this.wheelT = setTimeout(() => this.flushZoomEdit(), 250);
  }
}
