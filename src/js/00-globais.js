// app de Mac: os dados (análises, botões, preferências) ficam num arquivo do app, iguais em todas as janelas.
// O armazenamento interno da janela vira só uma cópia; na primeira vez, o que já estava nele é levado para o arquivo.
(function () {
  const st = window.hrNative && window.hrNative.store; if (!st) return;
  let data; try { data = st.all() || {}; } catch (_) { return; }
  const proto = Storage.prototype, ls = window.localStorage, og = { get: proto.getItem, set: proto.setItem, rem: proto.removeItem };
  const has = k => Object.prototype.hasOwnProperty.call(data, k);
  if (!has("__migrado")) {
    try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (!has(k)) { data[k] = og.get.call(ls, k); st.set(k, data[k]); } } } catch (_) {}
    data.__migrado = "1"; st.set("__migrado", "1");
  }
  proto.getItem = function (k) { if (this !== ls) return og.get.call(this, k); k = String(k); return has(k) ? data[k] : null; };
  proto.setItem = function (k, v) { if (this !== ls) return og.set.call(this, k, v); k = String(k); v = String(v); data[k] = v; st.set(k, v); try { og.set.call(this, k, v); } catch (_) {} };
  proto.removeItem = function (k) { if (this !== ls) return og.rem.call(this, k); k = String(k); delete data[k]; st.del(k); try { og.rem.call(this, k); } catch (_) {} };
  st.onChange((k, v) => {
    const old = has(k) ? data[k] : null; if (v == null) delete data[k]; else data[k] = v;
    try { if (v == null) og.rem.call(ls, k); else og.set.call(ls, k, v); } catch (_) {}
    try { window.dispatchEvent(new StorageEvent("storage", { key: k, oldValue: old, newValue: v })); } catch (_) {}
  });
})();
// declarado no início: partes da interface usam isto já na carga (ex.: aba Camadas lembrada)
function dlog(m) { try { if (window.hrNative && window.hrNative.log) window.hrNative.log(m); } catch (_) {} }
if (window.hrNative && window.hrNative.log) {
  window.addEventListener("error", e => window.hrNative.log("erro: " + (e.message || e) + " @" + (e.filename || "").split("/").pop() + ":" + e.lineno));
  window.addEventListener("unhandledrejection", e => window.hrNative.log("promessa: " + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
}
const AU = { files: new Map(), ver: 0, BPS: 50 };
const TAGQ = { q: "" };   // busca do painel de lances
const LVZ = { z: 0, a: null, last: null, drag: false, hold: 0, rk: "" };   // zoom da linha do tempo do Ao vivo / Analisar jogo
// app de Mac com janelas separadas: ?janela=home | edit | live
const HRWIN = (() => { try { return window.hrNative && window.hrNative.openWindow ? (new URLSearchParams(location.search).get("janela") || "") : ""; } catch (_) { return ""; } })();
function hrOpenWin(role, action) { if (HRWIN && window.hrNative.openWindow) window.hrNative.openWindow(role, action || ""); }
// modo seguro (app de Mac): desliga o quadro exato e a forma de onda, que usam o decodificador do sistema
const SAFE = (() => { try { return new URLSearchParams(location.search).has("seguro") || localStorage.getItem("handballreferee.safe") === "1"; } catch (_) { return false; } })();
if (SAFE) setTimeout(() => { try { $("#hint").innerHTML = "<b>Modo seguro:</b> quadro exato e forma de onda do áudio desligados. Para voltar ao normal: menu Ajuda &gt; Recarregar normal."; } catch (_) {} }, 800);
