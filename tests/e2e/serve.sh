#!/usr/bin/env bash
# Runs the application, its queue workers, and the WebSocket server for the end-to-end tests, on a
# database that this script empties. Their logs go to $E2E_LOG.
set -euo pipefail
cd "$(dirname "$0")/../.."

name=${E2E_DATABASE_URL%%\?*}
name=${name##*/}
if [[ $name != *_e2e ]]; then
    echo "refusing to empty the database '$name': its name must end in _e2e" >&2
    exit 1
fi
if [[ -f public/hot ]]; then
    echo "public/hot exists: stop 'npm run dev' so the tests use the built assets" >&2
    exit 1
fi

export DATABASE_URL=$E2E_DATABASE_URL
export APP_KEY="base64:$(openssl rand -base64 32)"

npm run build
go build -o storage/framework/e2e-app .
storage/framework/e2e-app migrate:fresh --seed --force

: > "$E2E_LOG"
trap 'kill 0' EXIT INT TERM
storage/framework/e2e-app reverb:start >> "$E2E_LOG" 2>&1 &
storage/framework/e2e-app queue:work --queue=broadcasts,mail,default --sleep=1 >> "$E2E_LOG" 2>&1 &
storage/framework/e2e-app queue:work --queue=ai --sleep=1 >> "$E2E_LOG" 2>&1 &
storage/framework/e2e-app serve --port "$E2E_PORT" >> "$E2E_LOG" 2>&1 &
wait
