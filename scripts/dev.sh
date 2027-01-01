#!/usr/bin/env bash
# Starts the database, the services, the gateway and the web app. Ctrl+C stops everything.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || cp .env.example .env
if ! command -v node >/dev/null; then
  echo "Node não encontrado. Rode antes: nvm use" >&2
  exit 1
fi
# The first folder has all the web apps, installed together.
for folder in . gateway; do
  [ -d "$folder/node_modules" ] || npm --prefix "$folder" ci
done

compose=(docker compose --env-file .env -f infra/compose.yaml)
pids=()
stop() {
  trap - EXIT INT TERM
  # Each program runs in its own process group, so its children stop too.
  for pid in "${pids[@]}"; do kill -- "-$pid" 2>/dev/null || true; done
  # A program that ignores the request for 10 seconds is killed.
  (sleep 10; for pid in "${pids[@]}"; do kill -KILL -- "-$pid" 2>/dev/null || true; done) & local timer=$!
  wait "${pids[@]}" 2>/dev/null || true
  kill "$timer" 2>/dev/null || true
  "${compose[@]}" down
}
trap stop EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

"${compose[@]}" up -d --wait
uv run --directory microservices/bed-service alembic upgrade head
(cd microservices/bed-service && .venv/bin/python -m bed_service.seed)

# The shell opens the built map, so the map is built before the shell starts.
npm run build -w microfrontends/beds

set -m
# Without "uv run": it would repeat the stop signal, and uvicorn can hang when it gets two.
(cd microservices/bed-service && exec .venv/bin/uvicorn bed_service.main:app --port 8001 --reload --reload-dir src) & pids+=($!)
npm --prefix gateway run dev & pids+=($!)
npm run build:watch -w microfrontends/beds & pids+=($!)
npm run dev -w microfrontends/shell & pids+=($!)
set +m

echo "Abra http://localhost:5173 (Ctrl+C para parar tudo)"
wait -n
echo "Um dos programas parou. Encerrando os outros." >&2
exit 1
