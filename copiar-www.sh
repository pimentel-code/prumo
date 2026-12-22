#!/usr/bin/env bash
# Copia os arquivos do app para www/, que é o que vai dentro do APK.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf www && mkdir -p www
cp index.html versao-miolo.js miolo.js estilo.css interpretador.js dados.js calendario.js avisos.js tutorial.js atualizacao.js esfera.js relatorio.js planilha.js perguntas.js chamada.js copias.js app.js manifest.webmanifest sw.js www/
cp -r icones www/
