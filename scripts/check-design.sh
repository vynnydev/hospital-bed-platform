#!/usr/bin/env bash
# Each web app has its own copy of the header, theme and colours. Fails when one is different from the shell's.
set -euo pipefail
cd "$(dirname "$0")/../microfrontends"

status=0
for app in */; do
  diff -r shell/src/design "${app}src/design" || status=1
done
if [[ "$status" -ne 0 ]]; then
  echo "O visual ficou diferente entre os aplicativos. Faça a mesma mudança em todas as pastas src/design." >&2
  exit 1
fi
echo "Cabeçalho, tema e cores iguais em todos os aplicativos."
