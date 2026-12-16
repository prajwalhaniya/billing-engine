#!/usr/bin/env bash
#
# Usage:
#   ./start.sh         development: backend with auto-restart + dashboard dev server
#   ./start.sh prod    production: build both, then run one server that also serves the dashboard
#
# Set DASHBOARD_PORT to change the development dashboard port (default 5173).

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$ROOT_DIR/.env"
MODE="${1:-dev}"
MIN_NODE_MAJOR=20
DASHBOARD_PORT="${DASHBOARD_PORT:-5173}"

fail() {
    echo "error: $*" >&2
    exit 1
}

read_env_value() {
    sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d '"' | tr -d "'"
}

check_requirements() {
    command -v node >/dev/null || fail "Node.js is not installed. Install Node.js $MIN_NODE_MAJOR or higher."
    command -v yarn >/dev/null || fail "Yarn is not installed. Install it with: npm install --global yarn"

    local node_major
    node_major="$(node -p 'process.versions.node.split(".")[0]')"
    [ "$node_major" -ge "$MIN_NODE_MAJOR" ] || fail "Node.js $MIN_NODE_MAJOR or higher is required. This machine has $(node -v)."

    [ -f "$ENV_FILE" ] || fail "$ENV_FILE does not exist. Run: cp .env.example .env  and set the values."
}

check_configuration() {
    (cd "$ROOT_DIR" && node --env-file="$ENV_FILE" --import tsx --input-type=module -e '
        const { loadHubConfig } = await import("./src/hub/config.ts");
        try {
            loadHubConfig(process.env);
        } catch (error) {
            console.error(error.message);
            process.exit(1);
        }
    ') || fail "Fix the values in $ENV_FILE (see .env.example), then run the script again."
}

install_dependencies() {
    if [ ! -d "$ROOT_DIR/node_modules" ]; then
        echo "Installing backend dependencies..."
        (cd "$ROOT_DIR" && yarn install --frozen-lockfile)
    fi
    if [ ! -d "$ROOT_DIR/web/node_modules" ]; then
        echo "Installing dashboard dependencies..."
        (cd "$ROOT_DIR/web" && yarn install --frozen-lockfile)
    fi
}

start_development() {
    local hub_port hub_url backend_pid dashboard_pid
    hub_port="$(read_env_value PORT)"
    hub_port="${hub_port:-3005}"
    hub_url="http://localhost:$hub_port"

    (cd "$ROOT_DIR" && exec node --env-file="$ENV_FILE" --import tsx --watch src/hub/main.ts) &
    backend_pid=$!

    (cd "$ROOT_DIR/web" && HUB_URL="$hub_url" exec node_modules/.bin/vite --host 127.0.0.1 --port "$DASHBOARD_PORT" --strictPort) &
    dashboard_pid=$!

    stop_both() {
        trap - INT TERM EXIT
        echo
        echo "Stopping backend and dashboard..."
        kill "$backend_pid" "$dashboard_pid" 2>/dev/null || true
        wait "$backend_pid" "$dashboard_pid" 2>/dev/null || true
    }
    trap 'stop_both; exit 0' INT TERM
    trap stop_both EXIT

    echo "Backend:   $hub_url"
    echo "Dashboard: http://127.0.0.1:$DASHBOARD_PORT  (press Ctrl+C to stop both)"

    while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$dashboard_pid" 2>/dev/null; do
        sleep 1
    done
    echo "error: the backend or the dashboard stopped unexpectedly. Read the output above for the reason." >&2
    exit 1
}

start_production() {
    echo "Building backend..."
    (cd "$ROOT_DIR" && yarn build)
    echo "Building dashboard..."
    (cd "$ROOT_DIR/web" && yarn build)

    echo "Starting server: $(read_env_value PUBLIC_URL)"
    cd "$ROOT_DIR"
    exec node --env-file="$ENV_FILE" dist/hub/main.js
}

check_requirements
install_dependencies
check_configuration

case "$MODE" in
    dev) start_development ;;
    prod) start_production ;;
    *) fail "Unknown mode \"$MODE\". Use: ./start.sh  or  ./start.sh prod" ;;
esac
