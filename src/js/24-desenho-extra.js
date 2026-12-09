/* ===== Destaque (escurece o resto da imagem), Lupa e animação de entrada e saída dos desenhos ===== */
ICON.spot = sv('<circle cx="12" cy="12" r="5"/><path d="M3 3h18v18H3z" stroke-dasharray="2 2.4"/>');
ICON.lupa = sv('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M8 10.5h5M10.5 8v5"/>');
HINT.spot = "<b>Destaque:</b> arraste do centro do jogador para fora. O resto da imagem escurece; o desenho pode seguir o jogador (T).";
HINT.lupa = "<b>Lupa:</b> arraste do centro para fora. A lupa mostra aquele ponto ampliado 2×; o menu do desenho troca o aumento.";
TYPE_NAME.spot = "Destaque"; TYPE_NAME.lupa = "Lupa";
TOOLS.splice(TOOLS.findIndex(t => t[0] === "pencil"), 0, ["spot", "Destaque"], ["lupa", "Lupa"]);
TWO.add("spot"); TWO.add("lupa");
{
  const rail = $("#tools"), before = rail.querySelector('[data-tool="pencil"]');
  for (const [id, nm] of [["spot", "Destaque"], ["lupa", "Lupa"]]) {
    const b = document.createElement("button"); b.className = "tool"; b.dataset.tool = id; b.dataset.label = nm; b.setAttribute("aria-label", nm);
    b.title = HINT[id].replace(/<[^>]+>/g, ""); b.innerHTML = ICON[id] + `<span>${nm}</span>`;
    b.addEventListener("click", () => setTool(id)); rail.insertBefore(b, before);
  }
}
const LUPA_TMP = document.createElement("canvas");
const ANIM_TYPES = { "": "Sem animação", fade: "Aparecer e sumir suave", draw: "Desenhar aos poucos" };
{
  const _da = drawAnn;
  drawAnn = function (ctx, a, f, pane, t) {
    // animação "desenhar aos poucos": o desenho cresce no começo
    if (a.anim === "draw" && a._prog != null && a._prog < 1 && a.pts && a.pts.length >= 2) {
      const u = a._prog, P = a.pts;
      if (["line", "arrow", "measure", "circle", "area", "spot", "lupa"].includes(a.type)) a = { ...a, pts: [P[0], { x: P[0].x + (P[1].x - P[0].x) * u, y: P[0].y + (P[1].y - P[0].y) * u }] };
      else if (["pencil", "trajectory", "poly"].includes(a.type)) a = { ...a, pts: P.slice(0, Math.max(2, Math.ceil(P.length * u))) };
    }
    if (a.type !== "spot" && a.type !== "lupa") return _da(ctx, a, f, pane, t);
    const ui = f.ui || 1, c = { x: f.ox + a.pts[0].x * f.s, y: f.oy + a.pts[0].y * f.s }, r = Math.max(4, dist(a.pts[0], a.pts[1]) * f.s);
    const vw = pane && pane.media ? pane.media.width * f.s : ctx.canvas.width, vh = pane && pane.media ? pane.media.height * f.s : ctx.canvas.height;
    if (a.type === "spot") {
      ctx.save(); ctx.globalAlpha *= (a.dim ?? 0.62); ctx.fillStyle = "#000";
      ctx.beginPath(); ctx.rect(f.ox, f.oy, vw, vh); ctx.ellipse(c.x, c.y, r, r * 1.35, 0, 0, Math.PI * 2); ctx.fill("evenodd"); ctx.restore();
      ctx.save(); ctx.strokeStyle = a.color; ctx.lineWidth = Math.max(2, a.width * 0.8) * ui; ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 1.35, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else {
      const z = a.zoom || 2, tr = ctx.getTransform(), X = tr.a * c.x + tr.e, Y = tr.d * c.y + tr.f, R = r * tr.a, sr = R / z, cv = ctx.canvas;
      const sx = Math.max(0, X - sr), sy = Math.max(0, Y - sr), sw = Math.min(cv.width - sx, 2 * sr), sh = Math.min(cv.height - sy, 2 * sr);
      if (sw > 2 && sh > 2) {
        LUPA_TMP.width = Math.ceil(sw); LUPA_TMP.height = Math.ceil(sh); LUPA_TMP.getContext("2d").drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
        ctx.save(); ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.clip();
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = "high";
        ctx.drawImage(LUPA_TMP, 0, 0, sw, sh, X - R + (sx - (X - sr)) * z, Y - R + (sy - (Y - sr)) * z, sw * z, sh * z); ctx.restore();
      }
      ctx.save(); ctx.strokeStyle = a.color; ctx.lineWidth = Math.max(3, a.width) * ui; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      label(ctx, `${fmt(z, z % 1 ? 1 : 0)}×`, c.x + r * 0.62, c.y + r * 0.78, a.color, ui, 12);
    }
  };
  // seleção e caixa: Destaque e Lupa se comportam como uma área circular
  const asArea = fn => function () { const sw = []; for (const a of this.ann) if (a.type === "spot" || a.type === "lupa") { sw.push([a, a.type]); a.type = "area"; } try { return fn.apply(this, arguments); } finally { for (const [a, t] of sw) a.type = t; } };
  Pane.prototype.hitBody = asArea(Pane.prototype.hitBody);
  const _sb = Pane.prototype.screenBox;
  Pane.prototype.screenBox = function (a, f) { if (a.type === "spot" || a.type === "lupa") return _sb.call(this, { ...a, type: "area" }, f); return _sb.call(this, a, f); };
  // animação: entrada e saída suaves, ou o desenho se formando
  const _va = Pane.prototype.visAlpha;
  Pane.prototype.visAlpha = function (a, t) {
    const al = _va.call(this, a, t); if (!a.anim || al <= 0 || a.type === "calib" || a.t0 == null) return al;
    if (a.anim === "fade") return al * clamp(Math.min((t - a.t0) / 0.35, (a.t1 - t) / 0.35), 0, 1);
    if (a.anim === "draw") { a._prog = clamp((t - a.t0) / 0.7, 0, 1); return al * clamp((a.t1 - t) / 0.25, 0, 1); }
    return al;
  };
}
// menu do desenho: animação, aumento da lupa e escurecimento do destaque
{
  const b = mk("button", "b anim"); b.type = "button"; b.dataset.a = "anim"; b.innerHTML = sv('<path d="M4 18c3-8 6-12 16-12M16 3l4 3-4 3"/>') + "<span></span>";
  const z = mk("button", "b zoomx"); z.type = "button"; z.dataset.a = "zx"; z.innerHTML = "<span></span>";
  nvObj.insertBefore(z, nvObj.querySelector('[data-a="dup"]')); nvObj.insertBefore(b, z);
  nvObj.addEventListener("click", e => {
    const t = e.target.closest("[data-a]"); if (!t) return; const p = act(), a = p.sel; if (!a) return;
    if (t.dataset.a === "anim") { e.stopImmediatePropagation(); const ks = Object.keys(ANIM_TYPES); a.anim = ks[(ks.indexOf(a.anim || "") + 1) % ks.length] || undefined; if (!a.anim) delete a.anim; onAnnChanged(p); nvToast("Animação: " + ANIM_TYPES[a.anim || ""]); }
    if (t.dataset.a === "zx") {
      e.stopImmediatePropagation();
      if (a.type === "lupa") { const Z = [1.5, 2, 3, 4]; a.zoom = Z[(Z.indexOf(a.zoom || 2) + 1) % Z.length]; }
      else if (a.type === "spot") { const D = [0.45, 0.62, 0.8]; a.dim = D[(D.indexOf(a.dim ?? 0.62) + 1) % D.length]; }
      onAnnChanged(p);
    }
  }, true);
  setInterval(() => {
    const p = act(), a = p && p.sel; if (!a) return;
    b.title = "Animação: " + ANIM_TYPES[a.anim || ""] + " (toque para trocar)"; $("span", b).textContent = a.anim === "fade" ? "suave" : a.anim === "draw" ? "traço" : "";
    b.classList.toggle("on", !!a.anim);
    z.hidden = !(a.type === "lupa" || a.type === "spot");
    if (a.type === "lupa") { $("span", z).textContent = `${a.zoom || 2}×`; z.title = "Aumento da lupa"; }
    if (a.type === "spot") { $("span", z).textContent = `${Math.round((a.dim ?? 0.62) * 100)}%`; z.title = "Quanto o resto da imagem escurece"; }
  }, 250);
}
