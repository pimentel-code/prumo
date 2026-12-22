#!/usr/bin/env bash
# Roda TODAS as provas do Prumo.
#
#   ./testes/rodar.sh          tudo
#   ./testes/rodar.sh rapido   só as do gjs (instantâneas, sem navegador)
#
set -euo pipefail
cd "$(dirname "$0")/.."

# Executor das provas rápidas: gjs (Fedora) ou Node (CachyOS), o que existir.
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
rodar_js() {
  if command -v gjs >/dev/null; then gjs "$1"
  else { echo 'globalThis.print = (...a) => console.log(...a);'; cat "$1"; } > "$1.node.js"; node "$1.node.js"
  fi
}

echo "── interpretador: 24 frases de exemplo ──"
cat interpretador.js testes/casos.js > "$T/t1.js"
rodar_js "$T/t1.js"

echo
echo "── interpretador: frases faladas do jeito natural ──"
cat interpretador.js testes/naturais.js > "$T/t1b.js"
rodar_js "$T/t1b.js"

echo
echo "── app inteiro: 14 provas com navegador simulado ──"
cat testes/stubs.js versao-miolo.js miolo.js interpretador.js dados.js calendario.js avisos.js tutorial.js atualizacao.js esfera.js relatorio.js planilha.js perguntas.js chamada.js copias.js app.js testes/prova.js > "$T/t2.js"
rodar_js "$T/t2.js"

echo
echo "── avisos do app Android: provas com o Android simulado ──"
cat testes/stubs.js testes/stubs-android.js versao-miolo.js miolo.js interpretador.js dados.js calendario.js avisos.js tutorial.js atualizacao.js esfera.js relatorio.js planilha.js perguntas.js chamada.js copias.js app.js testes/avisos-prova.js > "$T/t3.js"
rodar_js "$T/t3.js"

echo
echo "── atualização silenciosa do miolo: provas com o Android simulado ──"
cat testes/stubs.js testes/stubs-android.js versao-miolo.js miolo.js interpretador.js dados.js calendario.js avisos.js tutorial.js atualizacao.js esfera.js relatorio.js planilha.js perguntas.js chamada.js copias.js app.js testes/miolo-prova.js > "$T/t4.js"
rodar_js "$T/t4.js"

echo
echo "── relatório e planilha: contas, Excel e PDF ──"
cat testes/stubs.js versao-miolo.js miolo.js interpretador.js dados.js calendario.js avisos.js tutorial.js atualizacao.js esfera.js relatorio.js planilha.js perguntas.js chamada.js copias.js app.js testes/relatorio-prova.js > "$T/t5.js"
mkdir -p "$T/arquivos"
PRUMO_SAIDA="$T/arquivos" rodar_js "$T/t5.js"
if [ -f "$T/arquivos/teste.xlsx" ]; then
  PY=python3; [ -x "${PRUMO_PY:-}" ] && PY=$PRUMO_PY
  "$PY" testes/validar-arquivos.py "$T/arquivos"
fi

echo
echo "── \"Ei Prumo\": motor da palavra de chamada (Java) ──"
if command -v javac >/dev/null; then
  mkdir -p "$T/ouvido"
  javac -d "$T/ouvido" android/app/src/main/java/io/github/pimentelcode/prumo/Ouvido.java testes/ouvido/ProvaOuvido.java
  java -cp "$T/ouvido" io.github.pimentelcode.prumo.ProvaOuvido .
else
  echo "(javac não instalado — prova do motor pulada)"
fi

if [ "${1:-}" = "rapido" ]; then
  echo
  echo "(provas de navegador puladas)"
  exit 0
fi

if ! command -v npx >/dev/null; then
  echo
  echo "Node não está instalado — provas de navegador puladas."
  echo "Para ligá-las:  pkexec pacman -S nodejs npm && npm install"
  exit 0
fi

echo
echo "── navegador de verdade: 10 provas em tela de iPhone e de Android ──"
npx playwright test
