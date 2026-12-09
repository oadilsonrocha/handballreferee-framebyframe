#!/bin/sh
# Publica uma versão do app no ramo "versoes": o app instalado busca ali as atualizações.
# Uso: build/publicar-versao.sh HandballReferee-Mac.zip "notas da versão"
set -e
ZIP="$1"; NOTAS="${2:-}"; VER=$(node -p "require('./package.json').version")
TMP=$(mktemp -d); cp "$ZIP" "$TMP/HandballReferee-Mac.zip"; cd "$TMP"
split -b 90m -d -a 3 HandballReferee-Mac.zip HandballReferee-Mac.zip.
SHA=$(sha256sum HandballReferee-Mac.zip | cut -d' ' -f1); rm HandballReferee-Mac.zip
PARTES=$(ls HandballReferee-Mac.zip.* | node -e 'console.log(JSON.stringify(require("fs").readFileSync(0,"utf8").trim().split("\n")))')
node -e 'const [v,n,p,s]=process.argv.slice(1);require("fs").writeFileSync("atualizacao.json",JSON.stringify({versao:v,notas:n,partes:JSON.parse(p),sha256:s,publicadoEm:new Date().toISOString()},null,1))' "$VER" "$NOTAS" "$PARTES" "$SHA"
echo "versão $VER · $(ls HandballReferee-Mac.zip.* | wc -l) partes · sha256 $SHA"; echo "$TMP"
