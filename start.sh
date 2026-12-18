#!/usr/bin/env bash
#
# Usage:
#   ./start.sh         development: backend + dashboard + documentation, all with live reload
#   ./start.sh prod    production: build backend and dashboard, then run one server
#
# Ports in development: PORT from .env (backend, default 3005),
# DASHBOARD_PORT (default 5173), DOCS_PORT (default 4321). Each can be overridden from the shell.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$ROOT_DIR/.env"
DOCS_DIR="$ROOT_DIR/docs"
MODE="${1:-dev}"
MIN_NODE_MAJOR=20
MIN_DOCS_NODE_VERSION="22.23.4"
DASHBOARD_PORT="${DASHBOARD_PORT:-5173}"
DOCS_PORT="${DOCS_PORT:-4321}"
RUNNING_PIDS=()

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
        const { loadServerConfig } = await import("./src/core/config.ts");
        try {
            loadServerConfig(process.env);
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

require_free_port() {
    local port="$1" label="$2" variable="$3"
    command -v lsof >/dev/null || return 0
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
        fail "Port $port ($label) is already in use. Stop the other program, or start with a different $variable, for example: $variable=$((port + 100)) ./start.sh"
    fi
}

is_node_at_least() {
    "$1" -e '
        const current = process.versions.node.split(".").map(Number);
        const minimum = process.argv[1].split(".").map(Number);
        for (let index = 0; index < 3; index++) {
            if (current[index] !== minimum[index]) process.exit(current[index] > minimum[index] ? 0 : 1);
        }
    ' "$2"
}

find_docs_node_dir() {
    local current_node
    current_node="$(command -v node)"
    if is_node_at_least "$current_node" "$MIN_DOCS_NODE_VERSION"; then
        dirname "$current_node"
        return
    fi

    local nvm_script="${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    [ -s "$nvm_script" ] || return 0
    local nvm_node
    nvm_node="$(set +eu; . "$nvm_script" >/dev/null 2>&1; nvm which "$(cat "$DOCS_DIR/.nvmrc")" 2>/dev/null)" || true
    if [ -x "$nvm_node" ] && is_node_at_least "$nvm_node" "$MIN_DOCS_NODE_VERSION"; then
        dirname "$nvm_node"
    fi
}

all_running() {
    local pid
    for pid in "$@"; do
        kill -0 "$pid" 2>/dev/null || return 1
    done
}

start_development() {
    local server_port server_url docs_node_dir
    server_port="${PORT:-$(read_env_value PORT)}"
    server_port="${server_port:-3005}"
    server_url="http://localhost:$server_port"
    docs_node_dir="$(find_docs_node_dir)"

    require_free_port "$server_port" "backend" "PORT"
    require_free_port "$DASHBOARD_PORT" "dashboard" "DASHBOARD_PORT"
    if [ -n "$docs_node_dir" ]; then
        require_free_port "$DOCS_PORT" "documentation" "DOCS_PORT"
        if [ ! -d "$DOCS_DIR/node_modules" ]; then
            echo "Installing documentation dependencies..."
            (cd "$DOCS_DIR" && PATH="$docs_node_dir:$PATH" yarn install --frozen-lockfile)
        fi
    fi

    stop_all() {
        trap - INT TERM EXIT
        echo
        echo "Stopping all processes..."
        if [ "${#RUNNING_PIDS[@]}" -gt 0 ]; then
            kill "${RUNNING_PIDS[@]}" 2>/dev/null || true
            wait "${RUNNING_PIDS[@]}" 2>/dev/null || true
        fi
    }
    trap 'stop_all; exit 0' INT TERM
    trap stop_all EXIT

    (cd "$ROOT_DIR" && PORT="$server_port" exec node --env-file="$ENV_FILE" --import tsx --watch src/core/main.ts) &
    RUNNING_PIDS+=($!)

    (cd "$ROOT_DIR/web" && SERVER_URL="$server_url" exec node_modules/.bin/vite --host 127.0.0.1 --port "$DASHBOARD_PORT" --strictPort) &
    RUNNING_PIDS+=($!)

    if [ -n "$docs_node_dir" ]; then
        (cd "$DOCS_DIR" && PATH="$docs_node_dir:$PATH" exec node_modules/.bin/astro dev --host 127.0.0.1 --port "$DOCS_PORT" --ignore-lock) &
        RUNNING_PIDS+=($!)
    fi

    echo "Backend:       $server_url"
    echo "Dashboard:     http://127.0.0.1:$DASHBOARD_PORT"
    if [ -n "$docs_node_dir" ]; then
        echo "Documentation: http://127.0.0.1:$DOCS_PORT/billing-engine/"
    else
        echo "Documentation: not started. It needs Node.js $MIN_DOCS_NODE_VERSION or higher. Install it with: nvm install $(cat "$DOCS_DIR/.nvmrc")" >&2
    fi
    echo "Press Ctrl+C to stop all."

    while all_running "${RUNNING_PIDS[@]}"; do
        sleep 1
    done
    echo "error: a process stopped unexpectedly. Read the output above for the reason." >&2
    exit 1
}

start_production() {
    echo "Building backend..."
    (cd "$ROOT_DIR" && yarn build)
    echo "Building dashboard..."
    (cd "$ROOT_DIR/web" && yarn build)

    echo "Starting server: $(read_env_value PUBLIC_URL)"
    cd "$ROOT_DIR"
    exec node --env-file="$ENV_FILE" dist/core/main.js
}

check_requirements
install_dependencies
check_configuration

case "$MODE" in
    dev) start_development ;;
    prod) start_production ;;
    *) fail "Unknown mode \"$MODE\". Use: ./start.sh  or  ./start.sh prod" ;;
esac
