// Testes automáticos do app de Mac (rodam no Linux com Electron + Playwright).
// Uso: xvfb-run -a node test/suite.js [nome...]   (sem nome = todos)
const { _electron: electron } = require("playwright");
const fs = require("fs"), path = require("path"), cp = require("child_process"), http = require("http");
const ROOT = path.join(__dirname, "..");
const ELECTRON = process.env.HR_ELECTRON || require("/tmp/claude-0/mac/node_modules/electron");
const MEDIA = process.env.HR_MEDIA || "/tmp/claude-0/srv";
const OUT = fs.mkdtempSync("/tmp/claude-0/hrtest-");
const results = [];

function server() {
  return new Promise(res => {
    const s = http.createServer((req, r) => {
      const f = path.join(MEDIA, decodeURIComponent(req.url.split("?")[0]));
      if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "content-type": f.endsWith(".ts") ? "video/mp2t" : "video/mp4" }); fs.createReadStream(f).pipe(r);
    }).listen(0, "127.0.0.1", () => res(s));
  });
}
async function launch(name, opts = {}) {
  const ud = opts.userData || path.join(OUT, "ud-" + name);
  const app = await electron.launch({ executablePath: ELECTRON, args: [ROOT, "--no-sandbox"], env: { ...process.env, ...(opts.env || {}), HR_USERDATA: ud, NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost" } });
  const errs = global.__lastErrs = [];
  const watch = p => { p.on("pageerror", e => errs.push(`${p.url().split("janela=")[1] || "?"}: ${e.message}`)); };
  app.windows().forEach(watch); app.on("window", watch);
  // diálogos do sistema respondidos pelo teste
  await app.evaluate(({ shell }) => { shell.showItemInFolder = () => {}; shell.openPath = async () => ""; shell.openExternal = async () => {}; });
  await app.evaluate(({ dialog }) => {
    global.__dlg = { open: [], save: [] }; global.__dlgLog = [];
    dialog.showOpenDialog = async (w, o) => { global.__dlgLog.push(["open", o && o.title]); const p = global.__dlg.open.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
    dialog.showSaveDialog = async (w, o) => { global.__dlgLog.push(["save", o && o.defaultPath]); const p = global.__dlg.save.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
    dialog.showMessageBox = async (w, o) => { o = o && o.message ? o : w; global.__dlgLog.push(["msg", o.message, o.detail || ""]); return { response: 0 }; }; dialog.showMessageBoxSync = () => 0;
  });
  const home = await app.firstWindow(); await home.waitForLoadState("domcontentloaded"); await home.waitForTimeout(1200);
  return { app, home, errs, ud };
}
const dlg = (app, kind, p) => app.evaluate((_, [k, v]) => global.__dlg[k].push(v), [kind, p]);
async function openRole(T, role, from) {
  const [w] = await Promise.all([T.app.waitForEvent("window"), (from || T.home).evaluate(r => window.hrNative.openWindow(r), role)]);
  await w.waitForLoadState("domcontentloaded"); await w.waitForTimeout(1500); return w;
}
// clica no botão visível com exatamente este texto
const clickText = (w, t) => w.evaluate(t => { const b = [...document.querySelectorAll("button")].find(b => b.innerText.trim() === t && b.offsetParent); if (!b) throw new Error("botão " + t + " não encontrado"); b.click(); }, t);
// marca um lance: tecla, avaliação e (na interface nova) pula a escolha do árbitro
async function marcaLance(w, tecla = "1", av = "Correta") {
  await w.keyboard.press(tecla); await w.waitForTimeout(400); await clickText(w, av); await w.waitForTimeout(300);
  await w.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "Pular" && b.offsetParent); if (b) b.click(); });
  await w.waitForTimeout(300);
}
const aba = (w, t) => w.evaluate(t => { const b = document.querySelector(`.ed-stabs [data-st="${t}"]`); if (b) b.click(); }, t);
function check(cond, msg) { if (!cond) throw new Error(msg); }

const TESTS = {
  async inicio() {
    const T = await launch("inicio");
    try {
      check(await T.home.isVisible("#hAna"), "cartão Analisar jogo não aparece");
      check(await T.home.isVisible("#hLive"), "cartão Ao vivo não aparece");
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
    } finally { await T.app.close(); }
  },
  async edicao() {
    const T = await launch("edicao");
    try {
      const w = await openRole(T, "edit");
      await w.setInputFiles("#fileA", path.join(MEDIA, "jogo.mp4"));
      await w.waitForFunction(() => !document.querySelector("#aSave").disabled, null, { timeout: 30000 });
      const t0 = Date.now(); await w.waitForFunction(() => !/Detectando/.test(document.body.innerText), null, { timeout: 15000 });
      const fpsMs = Date.now() - t0;
      await w.waitForTimeout(1500);
      await marcaLance(w);
      const n1 = await w.locator("#evBody tr").count(); check(n1 === 1, `lance não marcado (linhas: ${n1})`);
      await w.waitForTimeout(500); await w.click("#bUndo"); await w.waitForTimeout(400);
      check(/Nenhum (evento|lance)/.test(await w.locator("#evBody").innerText()), "desfazer não removeu o lance");
      await w.click("#bRedo"); await w.waitForTimeout(400);
      check(await w.locator("#evBody tr").count() === 1, "refazer não voltou o lance");
      await aba(w, "jogo"); await w.fill("#aTitle", "Teste de edição");
      await w.click("#aSave"); await w.waitForTimeout(800);
      const st = await w.innerText("#aStatus"); check(/Salv/i.test(st), "não salvou: " + st);
      await w.reload(); await w.waitForTimeout(2000); await aba(w, "jogo");
      const saved = await w.locator("#savedList li .ttl").allInnerTexts();
      check(saved.includes("Teste de edição"), "análise salva não aparece depois de recarregar: " + saved.join(","));
      await w.waitForTimeout(600);
      const disk = fs.readFileSync(path.join(T.ud, "dados", "armazenamento.json"), "utf8");
      check(disk.includes("Teste de edição"), "a análise não foi gravada no arquivo de dados do app");
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
      return { salvas: saved.length, deteccaoQps_ms: fpsMs };
    } finally { await T.app.close(); }
  },
  async tela() {
    const T = await launch("tela");
    try {
      const w = await openRole(T, "edit"); await w.setViewportSize({ width: 1440, height: 900 }); await w.waitForTimeout(500);
      await w.setInputFiles("#fileA", path.join(MEDIA, "jogo.mp4"));
      await w.waitForFunction(() => !document.querySelector("#aSave").disabled && !/Detectando/.test(document.body.innerText), null, { timeout: 30000 });
      await w.waitForTimeout(800);
      const L = await w.evaluate(() => { const v = document.querySelector(".pane video, .pane canvas"); const st = document.querySelector("#stage").getBoundingClientRect();
        return { stageW: st.width, stageH: st.height, scroll: document.scrollingElement.scrollHeight - innerHeight, timeline: !document.querySelector("#layers").hidden, abas: document.querySelectorAll(".ed-stabs button").length }; });
      check(L.scroll <= 2, "a tela ainda rola a página: " + L.scroll + " px");
      check(L.stageW >= 1440 * 0.6, "o vídeo ficou estreito: " + Math.round(L.stageW) + " px");
      check(L.timeline, "a linha do tempo não está à vista");
      check(L.abas === 4, "o painel lateral não tem as 4 abas");
      // abas do painel
      await aba(w, "relatorio"); check(await w.evaluate(() => [...document.querySelectorAll("#side > .sec")].filter(s => s.offsetParent).every(s => s.dataset.tab === "relatorio")), "a aba Relatório mostra outras seções");
      await aba(w, "lances");
      // miniaturas na faixa Vídeo e prévia na barra
      await w.waitForSelector(".ly-film", { timeout: 20000 });
      const sb = await w.locator("#seek").boundingBox(); await w.mouse.move(sb.x + sb.width * 0.5, sb.y + sb.height / 2); await w.waitForTimeout(300);
      check(await w.evaluate(() => !document.querySelector(".th-tip").hidden), "a prévia sobre a barra não apareceu");
      await w.mouse.move(10, 10);
      // tocar para trás
      await w.evaluate(() => { const r = document.querySelector("#seek"); r.value = String(+r.max * 0.2); r.dispatchEvent(new Event("input", { bubbles: true })); });
      await w.waitForTimeout(500); const t1 = await w.innerText("#tcTime");
      await w.keyboard.press("Shift+Space"); await w.waitForTimeout(1200); await w.keyboard.press("Space");
      const t2 = await w.innerText("#tcTime");
      const sec = t => { const [m, s] = t.trim().split(":"); return +m * 60 + parseFloat(s.replace(",", ".")); };
      check(sec(t2) < sec(t1) - 0.2, `não tocou para trás (${t1} → ${t2})`);
      // folha de atalhos e tecla trocada: P também toca/pausa
      await w.keyboard.press("Shift+Slash"); await w.waitForTimeout(300);
      check(await w.evaluate(() => { const m = document.querySelector("#ksModal"); return !!m && !m.hidden; }), "a folha de atalhos não abriu");
      await w.locator(".ks-list[data-ctx=edicao] .ks-key.edit").first().click(); await w.keyboard.press("p"); await w.waitForTimeout(200);
      await w.keyboard.press("Escape"); await w.waitForTimeout(200);
      const a = await w.innerText("#tcTime"); await w.keyboard.press("p"); await w.waitForTimeout(900); await w.keyboard.press("p");
      const b = await w.innerText("#tcTime"); check(sec(b) > sec(a) + 0.3, `a tecla P não tocou o vídeo (${a} → ${b})`);
      // vídeo num formato que o navegador não abre: o app converte
      await w.setInputFiles("#fileA", path.join(MEDIA, "jogo.avi"));
      await w.waitForFunction(() => /convertido/i.test(document.querySelector("#aStatus").textContent), null, { timeout: 60000 });
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
    } finally { await T.app.close(); }
  },
  async rastreio() {
    const truth = require(path.join(MEDIA, "jogador.json"));
    const T = await launch("rastreio");
    try {
      const w = await openRole(T, "edit"); await w.setViewportSize({ width: 1440, height: 900 });
      await w.setInputFiles("#fileA", path.join(MEDIA, "jogador.mp4"));
      await w.waitForFunction(() => !document.querySelector("#aSave").disabled && !/Detectando/.test(document.body.innerText), null, { timeout: 30000 }); await w.waitForTimeout(1000);
      await w.evaluate(() => window.__hrDbg.seek(1)); await w.waitForTimeout(600);
      const g = truth[30];
      // um Destaque sobre o jogador, seguido por 5 s
      await w.evaluate(async ([x, y]) => { const D = window.__hrDbg, p = D.act(); const a = { id: D.uid(), type: "spot", color: "#ffd23f", width: 3, pts: [{ x, y }, { x: x + 28, y }], t: p.t }; p.ann.push(a); p.sel = a; await window.__hrTrack(5); }, [g[1], g[2]]);
      const err = await w.evaluate(truth => { const D = window.__hrDbg, p = D.act(), a = p.ann[p.ann.length - 1]; if (!a.trk) return [999];
        return [1.5, 2.5, 3.5, 4.5, 5.9].map(t => { const o = D.trkOffset(a, t), gt = truth[Math.round(t * 30)]; return Math.hypot(a.base[0].x + o.x - gt[1], a.base[0].y + o.y - gt[2]); }); }, truth);
      check(Math.max(...err) < 15, "o desenho escapou do jogador: erros " + err.map(Math.round).join(", ") + " px");
      // arrastar no meio corrige a trilha dali em diante
      await w.evaluate(() => window.__hrDbg.seek(3)); await w.waitForTimeout(500);
      const corr = await w.evaluate(() => { const D = window.__hrDbg, p = D.act(), a = p.ann[p.ann.length - 1]; const o0 = D.trkOffset(a, 4); a.pts = a.pts.map(q => ({ ...q, x: q.x + 20 })); return new Promise(r => setTimeout(() => r(D.trkOffset(a, 4).x - o0.x), 300)); });
      check(Math.abs(corr - 20) < 1, "arrastar não corrigiu a trilha: " + corr);
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
      return { erro_max_px: Math.round(Math.max(...err)) };
    } finally { await T.app.close(); }
  },
  async quadra() {
    const P = require(path.join(MEDIA, "quadra.json"));
    const T = await launch("quadra");
    try {
      const w = await openRole(T, "edit"); await w.setViewportSize({ width: 1440, height: 900 });
      await w.setInputFiles("#fileA", path.join(MEDIA, "quadra.mp4"));
      await w.waitForFunction(() => !document.querySelector("#aSave").disabled && !/Detectando/.test(document.body.innerText), null, { timeout: 30000 }); await w.waitForTimeout(1000);
      const scr = v => w.evaluate(v => { const p = window.__hrDbg.act(), f = p.fit(), r = p.canvas.getBoundingClientRect(); return { x: r.left + f.ox + v[0] * f.s, y: r.top + f.oy + v[1] * f.s }; }, v);
      await aba(w, "mais"); await w.click("#qdCal");
      for (const [nm, i] of [["c0", 0], ["c1", 1], ["c2", 2], ["c3", 3], ["m0", 4], ["t6", 10]]) { const s = await scr(P[nm]); await w.mouse.click(s.x, s.y); await w.waitForTimeout(120); await w.click(`#qdPick .qd-pt[data-i="${i}"]`); await w.waitForTimeout(120); }
      await w.click("#qdDone"); await w.waitForTimeout(300);
      const m = await w.evaluate(([a, b]) => window.__hrDbg.act().measureText({ type: "measure", pts: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }] }), [P.c0, P.c1]);
      check(/^(19,9\d|20,0\d) m no chão$/.test(m), "medida no chão errada: " + m);
      await aba(w, "lances"); await w.keyboard.press("1"); await w.waitForTimeout(300);
      await w.click("#lqVid"); const s = await scr(P.t7); await w.mouse.click(s.x, s.y); await w.waitForTimeout(200);
      await clickText(w, "Correta"); await w.waitForTimeout(300); await w.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "Pular" && b.offsetParent); b && b.click(); }); await w.waitForTimeout(300);
      const q = await w.evaluate(() => window.__hrDbg.act().lances.map(l => l.quadra)[0]);
      check(q && Math.abs(q.x - 14) < 0.5 && Math.abs(q.y - 1.5) < 0.5, "local do lance errado: " + JSON.stringify(q));
      await aba(w, "relatorio"); check(await w.locator("#qdMap .qd-l").count() === 1, "o mapa não mostra o lance");
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
      return { medida: m };
    } finally { await T.app.close(); }
  },
  async apitos() {
    const T = await launch("apitos");
    try {
      const w = await openRole(T, "edit");
      await w.setInputFiles("#fileA", path.join(MEDIA, "apitos.mp4"));
      await w.waitForFunction(() => !document.querySelector("#apBox").hidden && document.querySelectorAll("#apList li").length >= 3, null, { timeout: 40000 });
      const ts = await w.evaluate(() => [...document.querySelectorAll("#apList .t")].map(x => x.textContent));
      check(ts.length === 3, "esperava 3 apitos: " + ts.join(", "));
      await w.locator("#apList li").nth(1).locator("button", { hasText: "Ir" }).click(); await w.waitForTimeout(500);
      await marcaLance(w); await w.waitForTimeout(1300);
      check(await w.locator("#apList li").count() === 2, "o apito com lance continuou na lista");
      // análise salva entra na busca
      await aba(w, "jogo"); await w.fill("#aTitle", "Jogo dos apitos"); await w.click("#aSave"); await w.waitForTimeout(500);
      await aba(w, "lances"); await w.click(".bu-open"); await w.waitForTimeout(300);
      await w.fill("#buQ", "apitos correta"); await w.waitForTimeout(300);
      const n = await w.locator("#buBody tr").count(); check(n === 1, "a busca achou " + n + " lances");
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
      return { apitos: ts };
    } finally { await T.app.close(); }
  },
  async recuperacao() {
    const T = await launch("recuperacao");
    let ud = T.ud;
    try {
      const w = await openRole(T, "edit");
      await w.setInputFiles("#fileA", path.join(MEDIA, "jogo.mp4"));
      await w.waitForFunction(() => !document.querySelector("#aSave").disabled && !/Detectando/.test(document.body.innerText), null, { timeout: 30000 });
      await w.evaluate(() => { document.querySelector("#aTitle").value = "Jogo recuperado"; document.querySelector("#aTitle").dispatchEvent(new Event("input")); });
      await w.waitForTimeout(1200); await marcaLance(w); await aba(w, "jogo");
      await w.waitForTimeout(2500);
      // .hrfbf da Edição
      const hr = path.join(OUT, "edicao.hrfbf"); await dlg(T.app, "save", hr);
      await w.click("#aDownload"); await w.waitForTimeout(800);
      check(fs.existsSync(hr), "o .hrfbf da Edição não foi salvo");
      const d = JSON.parse(fs.readFileSync(hr, "utf8"));
      check(d.tipo === "edicao" && d.edicao.lances.length === 1 && /jogo\.mp4$/.test(d.video.caminho), "o .hrfbf da Edição está incompleto");
      check(await w.evaluate(() => !!localStorage.getItem("handballreferee.recuperar.edicao-A")), "o salvamento automático não guardou a análise");
    } finally { await T.app.close(); }
    // o app "caiu": ao abrir de novo, o Início oferece recuperar
    const T2 = await launch("recuperacao2", { userData: ud });
    try {
      await T2.home.waitForSelector("#homeRecent li.h-rec", { timeout: 5000 });
      const [w] = await Promise.all([T2.app.waitForEvent("window"), T2.home.click("#homeRecent li.h-rec .btn.primary")]);
      await w.waitForFunction(() => document.querySelectorAll("#evBody tr").length === 1 && !/Nenhum (evento|lance)/.test(document.querySelector("#evBody").innerText), null, { timeout: 30000 });
      check(/Recuperada/.test(await w.innerText("#aStatus")), "não avisou a recuperação");
      // e o .hrfbf da Edição abre direto, com o vídeo
      await w.evaluate(p => window.__hrAction("hrfbf:" + p), path.join(OUT, "edicao.hrfbf")); await w.waitForTimeout(1500);
      check(/aberta/.test(await w.innerText("#aStatus")), "o .hrfbf da Edição não abriu: " + await w.innerText("#aStatus"));
      check(!T2.errs.length, "erros: " + T2.errs.join(" | "));
    } finally { await T2.app.close(); }
  },
  async atualizacao() {
    // um "ramo versoes" falso: atualizacao.json + o .zip em 2 partes, servidos localmente
    const dir = fs.mkdtempSync(path.join(OUT, "versoes-")), crypto = require("crypto");
    const blob = crypto.randomBytes(300000); fs.writeFileSync(path.join(dir, "p.001"), blob.subarray(0, 120000)); fs.writeFileSync(path.join(dir, "p.002"), blob.subarray(120000));
    fs.writeFileSync(path.join(dir, "atualizacao.json"), JSON.stringify({ versao: "9.9.9", notas: "teste", partes: ["p.001", "p.002"], sha256: crypto.createHash("sha256").update(blob).digest("hex") }));
    const S = await new Promise(res => { const sv = http.createServer((q, r) => { const f = path.join(dir, q.url.split("?")[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200); fs.createReadStream(f).pipe(r); }).listen(0, "127.0.0.1", () => res(sv)); });
    const keep = path.join(OUT, "baixado.zip");
    const T = await launch("atualizacao", { env: { HR_UPDATE_RAW: `http://127.0.0.1:${S.address().port}/`, HR_UPDATE_KEEP: keep } });
    try {
      await T.app.evaluate(({ Menu }) => { const h = Menu.getApplicationMenu().items.find(i => i.role === "help" || /Ajuda/.test(i.label)); h.submenu.items.find(i => /atualiza/i.test(i.label)).click(); });
      let log = [];
      for (let i = 0; i < 40; i++) { await T.home.waitForTimeout(300); log = await T.app.evaluate(() => global.__dlgLog); if (log.some(l => /Não foi possível|já tem/.test(l[1]))) break; }
      const msgs = log.filter(l => l[0] === "msg").map(l => l[1] + (l[2] ? " — " + String(l[2]).slice(0, 80) : ""));
      check(msgs.some(m => /Versão nova disponível: 9\.9\.9/.test(m)), "não achou a versão nova: " + msgs.join(" | "));
      check(msgs.some(m => /Não foi possível instalar/.test(m) && /desenvolvimento/.test(m)), "não baixou e conferiu o arquivo: " + msgs.join(" | "));
      check(fs.existsSync(keep) && Buffer.compare(fs.readFileSync(keep), blob) === 0, "as partes não foram juntadas certo");
      // relatório para suporte
      await T.app.evaluate(({ Menu, app }) => { app.setPath("desktop", process.env.HR_USERDATA + "/Mesa"); const h = Menu.getApplicationMenu().items.find(i => i.role === "help" || /Ajuda/.test(i.label)); h.submenu.items.find(i => /relatório/i.test(i.label)).click(); });
      await T.home.waitForTimeout(2500);
      const mesa = path.join(T.ud, "Mesa"), z = fs.existsSync(mesa) ? fs.readdirSync(mesa).filter(f => f.endsWith(".zip")) : [];
      check(z.length === 1, "o relatório não foi gerado");
      const inside = cp.execSync(`unzip -Z1 "${path.join(mesa, z[0])}"`).toString();
      check(/sistema\.txt/.test(inside) && /registro-app\.txt/.test(inside), "relatório incompleto: " + inside);
    } finally { await T.app.close(); S.close(); }
  },
  async dados() {
    const T = await launch("dados");
    try {
      const a = await openRole(T, "edit"), b = await openRole(T, "analise", a);
      await a.evaluate(() => localStorage.setItem("teste.sinc", "42"));
      await b.waitForTimeout(400);
      check(await b.evaluate(() => localStorage.getItem("teste.sinc")) === "42", "o dado não chegou à outra janela");
      const ev = b.evaluate(() => new Promise(r => window.addEventListener("storage", e => r(e.key + "=" + e.newValue), { once: true })));
      await a.evaluate(() => localStorage.setItem("handballreferee.liveBtns.teste", "x"));
      check(await ev === "handballreferee.liveBtns.teste=x", "a outra janela não foi avisada da mudança");
      await T.app.close();
      // reabre: os dados continuam
      const T2 = await launch("dados2", { userData: T.ud });
      try { await T2.home.waitForTimeout(300); check(await T2.home.evaluate(() => localStorage.getItem("teste.sinc")) === "42", "o dado não continuou depois de reabrir o app"); }
      finally { await T2.app.close(); }
      // versão antiga: os dados só no armazenamento interno da janela; a 1.3 leva para o arquivo do app
      for (const f of ["armazenamento.json", "armazenamento.json.bak"]) { try { fs.unlinkSync(path.join(T.ud, "dados", f)); } catch (_) {} }
      const T3 = await launch("dados3", { userData: T.ud });
      try {
        await T3.home.waitForTimeout(500);
        check(await T3.home.evaluate(() => localStorage.getItem("teste.sinc")) === "42", "os dados antigos não foram levados para o arquivo do app");
        await T3.home.waitForTimeout(500);
        check(/teste\.sinc/.test(fs.readFileSync(path.join(T.ud, "dados", "armazenamento.json"), "utf8")), "o arquivo de dados não recebeu os dados antigos");
      } finally { await T3.app.close(); }
    } finally { try { await T.app.close(); } catch (_) {} }
  },
  async analise() {
    const T = await launch("analise");
    try {
      const w = await openRole(T, "analise");
      await w.evaluate(() => localStorage.removeItem("handballreferee.liveBtns")); await w.reload(); await w.waitForTimeout(1500);
      await dlg(T.app, "open", path.join(MEDIA, "jogo.mp4"));
      await w.click("#anaVideo");
      await w.waitForFunction(() => !document.querySelector("#liveMain").hidden, null, { timeout: 20000 });
      await w.waitForTimeout(800);
      const seek = t => w.evaluate(t => { const v = document.querySelector("#liveVid"); v.pause(); v.currentTime = t; }, t);
      await seek(12); await w.waitForTimeout(500); await w.keyboard.press("4");
      await seek(30); await w.waitForTimeout(500); await w.keyboard.press("1");
      await w.waitForFunction(() => document.querySelectorAll("#lvList li").length === 2, null, { timeout: 15000 });
      // desfazer e refazer nos cortes
      await w.keyboard.press("Control+z"); await w.waitForTimeout(500);
      check(await w.locator("#lvList li").count() === 1, "desfazer não tirou o último corte");
      await w.keyboard.press("Control+Shift+z"); await w.waitForTimeout(500);
      check(await w.locator("#lvList li").count() === 2, "refazer não voltou o corte");
      // tipo do corte
      const opts = await w.evaluate(() => [...document.querySelector("#lvList .lv-type").options].map(o => o.value));
      await w.locator("#lvList .lv-type").first().selectOption(opts.find(o => /Gol/.test(o)) || opts[0]);
      await w.locator("#lvList li").nth(1).locator(".lv-evs button", { hasText: /^Correta$/ }).click();
      await w.waitForTimeout(500); await w.keyboard.press("Control+z"); await w.waitForTimeout(500);
      check(!(await w.locator("#lvList li").nth(1).innerText()).includes("Correta") || !(await w.locator("#lvList li").nth(1).locator(".lv-evs button.on, .lv-evs button[aria-pressed=true]").count()), "desfazer não tirou a avaliação");
      await w.keyboard.press("Control+Shift+z"); await w.waitForTimeout(500);
      await w.waitForTimeout(2500);
      check(await w.evaluate(() => !!localStorage.getItem("handballreferee.recuperar.analise")), "Analisar jogo: o salvamento automático não guardou os cortes");
      // salvar .hrfbf
      const hr = path.join(OUT, "teste.hrfbf"); await dlg(T.app, "save", hr);
      await w.click("#lvSaveA"); await w.waitForTimeout(800);
      check(fs.existsSync(hr), "o .hrfbf não foi salvo");
      const d = JSON.parse(fs.readFileSync(hr, "utf8")); check(d.cortes.length === 2, "o .hrfbf não tem 2 cortes");
      // baixar todos (zip)
      const zp = path.join(OUT, "cortes.zip"); await dlg(T.app, "save", zp);
      await w.click("#lvDlAll");
      await w.waitForFunction(() => /Zip salvo|Não foi/.test(document.querySelector("#lvMsg").innerText), null, { timeout: 90000 });
      const names = cp.execSync(`unzip -Z1 "${zp}"`).toString().trim().split("\n");
      check(names.length === 2 && names.some(n => /Gol\.mp4$/.test(n)) && names.some(n => /Exclusão 2 min - Correta\.mp4$/.test(n)), "zip errado: " + names.join(", "));
      // a análise salva entra na busca entre jogos
      await w.evaluate(() => window.__hrBusca()); await w.waitForTimeout(300); await w.fill("#buQ", "exclusao correta"); await w.waitForTimeout(300);
      check(await w.locator("#buBody tr").count() === 1, "a busca não achou o corte de Analisar jogo");
      await w.keyboard.press("Escape");
      // reabrir a análise
      await w.reload(); await w.waitForTimeout(1500);
      await w.evaluate(p => window.__hrAction("file:" + p), hr);
      await w.waitForFunction(() => document.querySelectorAll("#lvList li").length === 2, null, { timeout: 20000 });
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
      return { zip: names };
    } finally { await T.app.close(); }
  },
  async aovivo() {
    const S = await server(); const port = S.address().port;
    const T = await launch("aovivo");
    try {
      const w = await openRole(T, "live");
      await w.evaluate(() => localStorage.removeItem("handballreferee.liveBtns")); await w.reload(); await w.waitForTimeout(1500);
      await w.fill("#liveUrl", `http://127.0.0.1:${port}/jogo.ts`); await w.click("#liveGo");
      await w.waitForFunction(() => !document.querySelector("#liveMain").hidden, null, { timeout: 120000 });
      await w.waitForTimeout(10000);
      await w.evaluate(() => { const v = document.querySelector("#liveVid"); v.pause(); v.currentTime = 6; }); await w.waitForTimeout(600); await w.keyboard.press("4");
      await w.waitForFunction(() => document.querySelectorAll("#lvList li").length >= 1, null, { timeout: 60000 });
      await w.waitForFunction(() => !document.querySelector("#lvDlAll").disabled, null, { timeout: 90000 });
      const zp = path.join(OUT, "live.zip"); await dlg(T.app, "save", zp);
      await w.click("#lvDlAll");
      await w.waitForFunction(() => /Zip salvo|Não foi/.test(document.querySelector("#lvMsg").innerText), null, { timeout: 90000 });
      check(fs.existsSync(zp), "zip da live não foi salvo");
      check(!T.errs.length, "erros: " + T.errs.join(" | "));
    } finally { await T.app.close(); S.close(); }
  },
};

(async () => {
  const want = process.argv.slice(2), names = want.length ? want : Object.keys(TESTS);
  for (const n of names) {
    const t0 = Date.now();
    try { const info = await TESTS[n](); results.push([n, "ok", ((Date.now() - t0) / 1000).toFixed(1) + " s", info ? JSON.stringify(info) : ""]); }
    catch (e) { if (global.__lastErrs && global.__lastErrs.length) e.message += " · erros da página: " + global.__lastErrs.join(" | ");
      results.push([n, "FALHOU", ((Date.now() - t0) / 1000).toFixed(1) + " s", String(e.message || e).split("\n")[0]]); }
    console.log(results[results.length - 1].join("  "));
  }
  const bad = results.filter(r => r[1] !== "ok").length;
  console.log(bad ? `\n${bad} teste(s) falharam.` : "\nTodos os testes passaram.");
  process.exit(bad ? 1 : 0);
})();
