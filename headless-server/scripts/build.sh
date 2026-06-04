#!/bin/bash
# Build script for Lvimage headless server

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "Building Lvimage 3.0 Headless Server..."
echo ""

# 1. Build frontend
echo "[1/3] Building frontend..."
cd "$PROJECT_DIR"
npm install
npm run build

# 2. Install server dependencies
echo "[2/3] Installing server dependencies..."
cd "$PROJECT_DIR/headless-server/node"
npm install --production

# 3. Done
echo "[3/3] Build complete!"
echo ""
echo "=========================================="
echo "Lvimage 3.0 Headless Server"
echo "=========================================="
echo ""
echo "To run the server:"
echo "  cd $PROJECT_DIR/headless-server/node"
echo "  node server.js --port 8080 --static ../../dist"
echo ""
echo "Or with Docker:"
echo "  cd $PROJECT_DIR"
echo "  docker build -f headless-server/Dockerfile -t sam-image-server:latest ."
echo "  docker run -p 8080:8080 sam-image-server:latest"
echo ""
echo "API: http://localhost:8080/api/"
echo "Web: http://localhost:8080/"
echo "=========================================="