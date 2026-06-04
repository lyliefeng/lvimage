#!/bin/bash
# Run script for Lvimage headless server

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
SERVER_DIR="$PROJECT_DIR/headless-server/node"

cd "$SERVER_DIR"

# Default options
HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8080}"
STATIC_DIR="${STATIC_DIR:-../../dist}"

# Check if frontend is built
if [ ! -d "$STATIC_DIR" ]; then
    echo "Error: Frontend not built. Run: npm run build"
    exit 1
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install --production
fi

echo "Starting Lvimage 3.0 Headless Server..."
echo "  Host: $HOST"
echo "  Port: $PORT"
echo "  Static: $STATIC_DIR"
echo ""

exec node server.js \
    --host "$HOST" \
    --port "$PORT" \
    --static "$STATIC_DIR"