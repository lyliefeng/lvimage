# Stage 1: Build frontend
FROM node:20-slim AS frontend-builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install --production=false

COPY . .
RUN npm run build

# Stage 2: Runtime server
FROM node:20-slim

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy package.json
COPY package.json ./

# Copy server code
COPY headless-server/node/ ./

# Install production dependencies
RUN npm install --production

# Copy frontend build from first stage
COPY --from=frontend-builder /app/dist ./dist

# Create data directory
RUN mkdir -p ./data

# Environment defaults
ENV PORT=8080
ENV HOST=0.0.0.0
ENV STATIC_DIR=/app/dist

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:8080/health').then(r => r.json()).then(d => process.exit(d.ok ? 0 : 1)).catch(() => process.exit(1))"

# Start server
CMD ["node", "server.js", "--host", "0.0.0.0", "--port", "8080"]
