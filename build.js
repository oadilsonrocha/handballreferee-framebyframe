// Monta a página do app (app/) a partir do código-fonte em src/.
// Os módulos de src/js são juntados num só script, dentro de um bloco único (mesmo comportamento de antes).
const fs = require("fs"), path = require("path");
const S = p => path.join(__dirname, "src", p), A = p => path.join(__dirname, "app", p);
fs.mkdirSync(A("fonts"), { recursive: true });
const js = fs.readdirSync(S("js")).filter(f => /^\d\d-.*\.js$/.test(f)).sort();
const [globais, ...mods] = js;
let app = `// Handball Referee - Frame by Frame · app de Mac · gerado por build.js a partir de src/js (não edite aqui)\n`;
app += fs.readFileSync(S("js/" + globais), "utf8") + "(() => {\n\"use strict\";\n";
for (const f of mods) app += `\n/* ===== ${f} ===== */\n` + fs.readFileSync(S("js/" + f), "utf8");
app += "\n})();\n";
fs.writeFileSync(A("app.js"), app);
const css = ["base.css", "fontes.css", "app.css", "edicao-mac.css"].map(f => `/* ===== ${f} ===== */\n` + fs.readFileSync(S("css/" + f), "utf8")).join("\n");
fs.writeFileSync(A("app.css"), css);
for (const f of fs.readdirSync(S("fonts"))) fs.copyFileSync(S("fonts/" + f), A("fonts/" + f));
fs.copyFileSync(S("tutorial.html"), A("tutorial.html"));
for (const f of ["hls.min.js", "mediabunny.js"]) fs.copyFileSync(S("vendor/" + f), A(f));
const html = fs.readFileSync(S("cabecalho.html"), "utf8")
  + `<link rel="stylesheet" href="app.css">\n<script src="hls.min.js"></script>\n</head>\n<body>\n`
  + fs.readFileSync(S("corpo.html"), "utf8")
  + `<script src="mediabunny.js"></script>\n<script src="app.js"></script>\n</body>\n</html>\n`;
fs.writeFileSync(A("index.html"), html);
console.log(`montado: ${mods.length} módulos, app.js ${(app.length / 1024).toFixed(0)} KB, index.html ${(html.length / 1024).toFixed(0)} KB`);
