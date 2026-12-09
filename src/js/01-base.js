const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fmt = (v, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
function fmtTime(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = t - m * 60;
  return String(m).padStart(2, "0") + ":" + (s < 10 ? "0" : "") + s.toFixed(3).replace(".", ",");
}

/* ---------- ícones e ferramentas ---------- */
const sv = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICON = {
  select: sv('<path d="M5 3l14 8-6.5 1.8L9.5 19z"/>'),
  line: sv('<path d="M5 19L19 5"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>'),
  arrow: sv('<path d="M5 19L19 5M10 5h9v9"/>'),
  angle: sv('<path d="M4 19h16M4 19L15 6"/><path d="M10 19a6 6 0 0 0-1.8-4.3"/>'),
  measure: sv('<path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 12.5l2 2M10 9.5l2 2M13 6.5l2 2"/>'),
  circle: sv('<circle cx="12" cy="12" r="8"/>'),
  area: sv('<circle cx="12" cy="12" r="8" stroke-dasharray="3 2.6"/><circle cx="12" cy="12" r="3"/>'),
  poly: sv('<path d="M12 3l8 6-3 11H7L4 9z"/>'),
  blur: sv('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.01M12 8.5h.01M15.5 8.5h.01M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" stroke-width="2.4"/>'),
  pencil: sv('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>'),
  text: sv('<path d="M5 7V4h14v3M12 4v16M9 20h6"/>'),
  trajectory: sv('<path d="M4 19c2-5 5-8 8-9M15 9c1.5-.6 3-1 5-1.2"/><circle cx="4" cy="19" r="1.4"/>'),
  chrono: sv('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6"/>'),
  calib: sv('<path d="M4 12h16M4 8v8M20 8v8M8 10.5v3M12 10v4M16 10.5v3"/>'),
};
const TOOLS = [["select","Mover"],["line","Linha"],["arrow","Seta"],["angle","Ângulo"],["measure","Medir"],["circle","Círculo"],["area","Área"],["poly","Polígono"],["blur","Desfoque"],["pencil","Lápis"],["text","Texto"],["trajectory","Trajet."],["chrono","Cronôm."],["calib","Calibrar"]];
const TYPE_NAME = { line:"Linha", arrow:"Seta", angle:"Ângulo", measure:"Distância", circle:"Círculo", area:"Área circular", poly:"Polígono", blur:"Desfoque", pencil:"Desenho", text:"Texto", trajectory:"Trajetória", chrono:"Cronômetro", calib:"Calibração" };
const COLORS = ["#ffd23f","#3fd7ff","#ff4fa3","#7dff6a","#ff7a3d","#ffffff"];
const HINT = {
  select: "<b>Mover:</b> toque num desenho para selecioná-lo e use a lixeira vermelha para excluir. Arraste o desenho para mover ou um ponto para ajustar.",
  line: "<b>Linha:</b> clique e arraste.",
  arrow: "<b>Seta:</b> clique e arraste da origem para a ponta.",
  angle: "<b>Ângulo:</b> clique em 3 pontos: ponta do 1º segmento, vértice (articulação) e ponta do 2º.",
  measure: "<b>Medir:</b> arraste entre dois pontos. Para medir em metros, trace sobre algo de tamanho conhecido e use a caixa “Medida de referência”.",
  circle: "<b>Círculo:</b> arraste do centro para fora.",
  area: "<b>Área circular:</b> arraste do centro para fora. Preenchida, sem borda; ajuste a opacidade abaixo das cores.",
  poly: "<b>Polígono:</b> clique para colocar cada ponto. Para fechar, clique no primeiro ponto, toque duas vezes ou tecle Enter. Esc cancela.",
  blur: "<b>Desfoque:</b> arraste para marcar a área que deve ficar borrada (um rosto, uma placa). No menu abaixo das cores, escolha desfoque ou pixelado. A área vale no player, na apresentação e na exportação.",
  pencil: "<b>Lápis:</b> desenhe à mão livre.",
  text: "<b>Texto:</b> clique onde o texto deve aparecer e digite.",
  trajectory: "<b>Trajetória:</b> clique no objeto; o vídeo avança sozinho. Esc ou outra ferramenta conclui.",
  chrono: "<b>Cronômetro:</b> clique para posicionar. Ele conta a partir do quadro atual; pare-o no painel.",
  calib: "<b>Calibrar:</b> trace uma linha sobre algo de tamanho conhecido e informe a medida real.",
};
const TWO = new Set(["line","arrow","measure","circle","calib","area","blur"]);
const AREA = new Set(["area","poly"]);

const S = { tool:"select", color:COLORS[0], width:3, alpha:0.35, fade:0.5, trajStep:2, rate:1,
  compare:false, linked:false, offset:0, active:0, panes:[], traj:null, scrubbing:false,
  showBanner:true, guides:true, bannerTime:true, bannerDur:3, pendingOpen:null, slowOn:true, zoomOn:true, newDur:2 };
/* zoom com pontos-chave: o enquadramento vai de um ponto ao outro com transição suave */
function zoomViewAt(z, T) {
  if (!z.keys || !z.keys.length) return z.view;
  const P = [{ t: z.from, view: z.view }, ...z.keys.filter(k => k.t > z.from && k.t < z.to).sort((a, b) => a.t - b.t)];
  if (T <= P[0].t) return P[0].view;
  for (let i = 1; i < P.length; i++) {
    if (T <= P[i].t) {
      const a = P[i - 1], b = P[i], u = (T - a.t) / Math.max(1e-6, b.t - a.t), e = u * u * (3 - 2 * u);
      return { zoom: a.view.zoom + (b.view.zoom - a.view.zoom) * e, cx: a.view.cx + (b.view.cx - a.view.cx) * e, cy: a.view.cy + (b.view.cy - a.view.cy) * e };
    }
  }
  return P[P.length - 1].view;
}
function zoomKeyAt(z, T, fps) { return z && z.keys ? z.keys.find(k => Math.abs(k.t - T) < 0.6 / fps) : null; }
function zoomZoneAt(p, t, use = S.zoomOn) {
  if (use) for (let i = p.zooms.length - 1; i >= 0; i--) { const z = p.zooms[i]; if (t >= z.from && t < z.to) return z; }
  return null;
}
function stepView(v, target, dt) {
  const k = 1 - Math.exp(-dt / 0.09);
  v.zoom += (target.zoom - v.zoom) * k; v.cx += (target.cx - v.cx) * k; v.cy += (target.cy - v.cy) * k;
  return Math.abs(target.zoom - v.zoom) < 0.002 && Math.abs(target.cx - v.cx) < 0.5 && Math.abs(target.cy - v.cy) < 0.5;
}
function rateAt(p, t, base, use = S.slowOn) {
  if (use) for (const z of p.slow) if (t >= z.from && t < z.to) return z.rate;
  return base;
}
function refName(p, n) { return (n === "1" ? p.match.ref1 : p.match.ref2) || "Árbitro " + n; }
function teamName(p, k) { return (k === "A" ? p.match.teamA : p.match.teamB) || "Equipe " + k; }
function lanceWho(l) { return l.who != null ? l.who : (l.ref === "dupla" ? "dupla" : ""); }
function lanceRole(l) { return l.role != null ? l.role : (l.ref === "quadra" || l.ref === "baliza" ? l.ref : ""); }
function refLabel(p, l) {
  const w = lanceWho(l), r = lanceRole(l);
  const who = w === "dupla" ? "Dupla" : w ? refName(p, w) : "";
  const role = r ? ROLE_NAME[r] || "" : "";
  return who ? (role ? who + " (" + role + ")" : who) : role;
}
const LF = { eval: null, editing: null, pend: null };
const DECISIONS = [
  ["Tiros", ["Tiro livre", "Tiro de 7 metros", "Tiro de meta", "Lateral", "Gol válido", "Gol anulado"]],
  ["Faltas e violações", ["Falta de ataque", "Falta de defesa", "Passos", "Dois dribles", "Invasão da área de gol", "Jogo passivo", "Vantagem", "Substituição irregular"]],
  ["Sanções", ["Advertência (cartão amarelo)", "Exclusão de 2 minutos", "Desqualificação (cartão vermelho)", "Desqualificação com relatório (cartão azul)"]],
  ["Outros", ["Tempo técnico", "Outro"]],
];
/* o painel de decisões é editável: arrastar entre categorias, renomear, excluir, criar pelo “Outro” */
const DEC_DEFAULT = JSON.parse(JSON.stringify(DECISIONS));
const DEC_DEFAULT_NAMES = new Set(DEC_DEFAULT.flatMap(x => x[1]));
const DEC_LAYOUT_KEY = "handballreferee.decisions";
function setDecisions(layout) {
  DECISIONS.length = 0;
  for (const [g, items] of layout) DECISIONS.push([String(g), items.filter(x => typeof x === "string" && x.trim()).map(x => x.trim())]);
  if (!DECISIONS.length) DECISIONS.push(["Outros", []]);
  if (!DECISIONS.some(([, it]) => it.includes("Outro"))) DECISIONS[DECISIONS.length - 1][1].push("Outro");
}
(() => {
  try {
    const v = JSON.parse(localStorage.getItem(DEC_LAYOUT_KEY) || "null");
    if (Array.isArray(v) && v.every(x => Array.isArray(x) && Array.isArray(x[1]))) { setDecisions(v); return; }
    const old = JSON.parse(localStorage.getItem("handballreferee.customDecisions") || "[]");   // versão anterior: só as criadas em Outro
    if (Array.isArray(old) && old.length) { const g = DECISIONS[DECISIONS.length - 1][1]; g.splice(g.indexOf("Outro"), 0, ...old.filter(x => typeof x === "string" && !g.includes(x))); }
  } catch (_) {}
})();
const EVAL = {
  ok: { label: "Correta", color: "#5fd0a0" },
  bad: { label: "Incorreta", color: "#f0604f" },
  doubt: { label: "Discutível", color: "#f3b23a" },
  miss: { label: "Não marcada", color: "#a98bff" },
};
const REF_NAME = { quadra: "Árbitro Central", baliza: "Árbitro de Gol", dupla: "Dupla" };
const ROLE_NAME = { quadra: "Árbitro Central", baliza: "Árbitro de Gol" };
const POS_NAME = { bom: "Posicionamento adequado", melhorar: "Posicionamento a melhorar" };
let uid = 1;
const LV = { file: null, name: "", size: 0, url: "", dur: 0, start: 0, speed: 1, t0: 0, running: false, ended: false, endEdge: 0, inT: null, inThumb: "", cuts: [], n: 0, raf: 0, wait: false };
const STAGE_BG = getComputedStyle(document.documentElement).getPropertyValue("--stage").trim() || "#06080a";
const ACCENT = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#f3b23a";
function ensureRange(p, a) {
  if (a.t0 != null && a.t1 != null) return;
  const d = p.media ? p.dur : 0;
  if (a.type === "chrono") { a.t0 = a.t; a.t1 = d || a.t + 2; return; }
  let lo = a.t, hi = a.t;
  if (a.type === "trajectory" && a.pts.length) { lo = a.pts[0].t; hi = a.pts[a.pts.length - 1].t; }
  a.t0 = Math.max(0, lo - 0.5); a.t1 = d ? Math.min(d, hi + 0.5) : hi + 0.5;
}
