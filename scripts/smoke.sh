#!/usr/bin/env bash
# Starts the bed service and the gateway, then asks two questions through both.
# In the CI, it also admits a patient in a real browser, with everything on.
# Needs a running PostgreSQL, DATABASE_URL and BED_SERVICE_URL.
set -euo pipefail
cd "$(dirname "$0")/.."

logs=$(mktemp -d)
pids=()
stop() {
  status=$?
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait "${pids[@]}" 2>/dev/null || true
  [[ "$status" -eq 0 ]] || tail -n 40 "$logs"/*.log 2>/dev/null || true
  rm -r "$logs"
}
trap stop EXIT

for port in 8000 8001; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    echo "Porta $port em uso. Pare o app antes." >&2
    exit 1
  fi
done

(cd microservices/bed-service && .venv/bin/alembic upgrade head)
(cd microservices/bed-service && exec .venv/bin/uvicorn bed_service.main:app --port 8001) >"$logs/bed-service.log" 2>&1 & pids+=($!)
(cd gateway && exec node src/main.ts) >"$logs/gateway.log" 2>&1 & pids+=($!)

ask() {
  local query=$1
  curl -sS -m 5 http://127.0.0.1:8000/api/graphql \
    -H 'content-type: application/json' -d "{\"query\":\"$query\"}" 2>/dev/null || true
}

admit_in_the_browser() {
  # It writes data, and the audit cannot be deleted: never in the database of a person.
  if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
    echo "O teste no navegador grava dados e só roda na CI."
    return
  fi
  if [[ "$1" != '{"data":{"hospitals":[]}}' ]]; then
    echo "O banco já tem dados. O teste no navegador precisa de um banco vazio." >&2
    return 1
  fi
  (cd microservices/bed-service && .venv/bin/python -m bed_service.seed)
  SMOKE_DATABASE=temporary node_modules/.bin/playwright test -c microfrontends/shell/playwright.smoke.config.ts
}

for _ in $(seq 30); do
  answer=$(ask '{ systemStatus { ready } }')
  if [[ "$answer" == *'"ready":true'* ]]; then
    # The list may be empty here. What matters is that the three parts agree on it.
    answer=$(ask '{ hospitals { id name floors { id name level } } }')
    if [[ "$answer" != '{"data":{"hospitals":['* ]]; then
      echo "O gateway não listou os hospitais: ${answer:-nenhuma resposta}" >&2
      exit 1
    fi
    echo "Gateway, serviço de leitos e banco responderam."
    admit_in_the_browser "$answer"
    exit 0
  fi
  sleep 1
done
echo "Sem resposta pronta em 30 tentativas. Última: ${answer:-nenhuma}" >&2
exit 1
