#!/usr/bin/env bash
# Builds the images one at a time, runs them with an empty database and checks how they behave.
# Removes its containers at the end. The images stay, to make the next run faster.
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -f infra/compose.images.yaml)
fail() { echo "Falhou: $1" >&2; exit 1; }
stop() {
  status=$?
  [[ "$status" -eq 0 ]] || "${compose[@]}" logs --tail 30 >&2 || true
  "${compose[@]}" down --timeout 10 >/dev/null 2>&1 || true
}

if (exec 3<>/dev/tcp/127.0.0.1/8000) 2>/dev/null; then
  fail "porta 8000 em uso. Pare o app antes"
fi
trap stop EXIT

"${compose[@]}" build bed-service
"${compose[@]}" build gateway

for app in bed-service gateway; do
  image="bed-platform/$app:local"
  user=$(docker run --rm --network none --entrypoint id "$image" -u)
  [[ "$user" != 0 ]] || fail "$app roda como root"
  env=$(docker image inspect "$image" --format '{{json .Config.Env}}')
  [[ "$env" != *DATABASE_URL* && "$env" != *PASSWORD* ]] || fail "$app tem segredo na imagem"
  echo "ok: $app roda com o usuário $user"
done

"${compose[@]}" up -d --no-build --wait bed-service gateway

ask() {
  local query=$1
  curl -sS -m 10 http://127.0.0.1:8000/api/graphql \
    -H 'content-type: application/json' -d "{\"query\":\"$query\"}" || true
}
answer=$(ask '{ systemStatus { ready } }')
[[ "$answer" == *'"ready":true'* ]] || fail "sistema não está pronto: $answer"
answer=$(ask '{ hospitals { name floors { name } } }')
[[ "$answer" == *'"Hospital Modelo"'* ]] || fail "o hospital fictício não apareceu: $answer"
echo "ok: gateway, serviço de leitos e banco responderam"

again=$("${compose[@]}" run --rm --no-deps -T migrate 2>&1) || fail "a segunda migração deu erro: $again"
[[ "$again" != *"Running upgrade"* ]] || fail "a segunda migração mudou o banco"
again=$("${compose[@]}" run --rm --no-deps -T seed 2>&1) || fail "a segunda carga deu erro: $again"
[[ "$again" == *"já existe"* ]] || fail "a segunda carga mudou o banco: $again"
echo "ok: repetir a migração e a carga não muda nada"

"${compose[@]}" stop postgres
answer=$(ask '{ systemStatus { ready } }')
[[ "$answer" == *'"ready":false'* ]] || fail "sem banco, o sistema deveria avisar: $answer"
"${compose[@]}" exec -T bed-service python -c \
  "from urllib.request import urlopen; urlopen('http://127.0.0.1:8001/health/live', timeout=2)" \
  || fail "sem banco, o serviço de leitos deveria continuar vivo"
echo "ok: sem banco, os serviços continuam vivos e avisam"

"${compose[@]}" stop --timeout 10 gateway bed-service
for app in bed-service gateway; do
  code=$(docker inspect "$("${compose[@]}" ps -aq "$app")" --format '{{.State.ExitCode}}')
  # 137 means it ignored the request to stop and had to be killed.
  [[ "$code" == 0 || "$code" == 143 ]] || fail "$app não parou direito: código $code"
done
echo "ok: os dois serviços param quando pedido"
