#!/usr/bin/env bash
# Each web app has its own copy of the header, theme and colours. Fails when one is different from the shell's.
# The shell does not talk to the gateway, so the copies of that part are compared with the bed map's.
set -euo pipefail
cd "$(dirname "$0")/../microfrontends"

status=0
for app in */; do
  diff -r shell/src/design "${app}src/design" || status=1
  [[ "$app" == shell/ ]] && continue
  for file in gateway-client.ts use-answer.ts; do
    diff "beds/src/$file" "${app}src/$file" || status=1
  done
done
if [[ "$status" -ne 0 ]]; then
  echo "As cópias ficaram diferentes entre os aplicativos. Faça a mesma mudança em todos." >&2
  exit 1
fi
echo "Cabeçalho, tema, cores e acesso ao gateway iguais em todos os aplicativos."
