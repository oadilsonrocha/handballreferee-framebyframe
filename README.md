# Handball Referee - Frame by Frame

Análise de vídeo quadro a quadro para arbitragem de handebol: lances, desenhos, cortes, live do YouTube com DVR e análise de jogos gravados.

Criado por **Dr. Adilson Rocha Ferreira**.

## Instalar no Mac (Apple Silicon)

Baixe o `HandballReferee-Mac.zip` da versão mais nova em [Releases](../../releases), abra o zip e arraste o app para Aplicativos. O `LEIA-ME.txt` dentro do zip explica a primeira abertura. Depois disso, o app se atualiza sozinho a partir das versões publicadas aqui.

## Código

- `src/` — código-fonte da página do app: `js/` (módulos), `css/`, `fonts/`, `vendor/` (hls.js, Mediabunny), `tutorial.html`.
- `build.js` — monta a página em `app/` a partir de `src/`.
- `main.js`, `preload.js` — processo principal do Electron (janelas, gravação de lives, cortes com ffmpeg, dados em disco, atualizações).
- `build/empacotar.mjs` — gera o `Handball Referee.app`.
- `test/suite.js` — testes automáticos (Electron + Playwright).

```
node build.js                 # monta app/
xvfb-run -a node test/suite.js   # roda os testes (Linux)
```
