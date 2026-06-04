#!/bin/bash
set -euo pipefail

# Lvimage 3.0 Headless Server Entrypoint

echo "=========================================="
echo "Lvimage 3.0 Headless Server"
echo "=========================================="
echo "Host: ${HOST:-0.0.0.0}"
echo "Port: ${PORT:-8080}"
echo "Static dir: ${STATIC_DIR:-/app/dist}"
echo "Data dir: ${DATA_DIR:-/app/data}"
echo "=========================================="

# Ensure data directory exists
mkdir -p "${DATA_DIR}"

exec /app/sam-image-server
