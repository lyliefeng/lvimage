# Lvimage 3.0 Headless Server 部署指南

无头 WebUI 服务器，支持 API 调用和浏览器访问。

## 快速开始

### Docker 部署（推荐）

```bash
cd /path/to/sam-image-app
docker build -f headless-server/Dockerfile -t sam-image-server:latest .
docker run -p 8080:8080 -v $(pwd)/data:/app/data sam-image-server:latest
```

访问 http://localhost:8080

### 直接部署

```bash
# 1. 安装依赖
npm install

# 2. 构建前端
npm run build

# 3. 启动服务器
node headless-server/node/server.js --port 8080 --static ./dist
```

## 命令参数

```bash
node headless-server/node/server.js --port 8080 --host 0.0.0.0 --static ./dist --data-dir ./data
```

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `--port` | `8080` | 端口 |
| `--host` | `0.0.0.0` | 监听地址 |
| `--static` | `./dist` | 前端静态目录 |
| `--data-dir` | `./data` | 数据目录 |

## API 文档

```
GET  /health          # 健康检查
GET  /api/tasks       # 列出所有任务
POST /api/tasks       # 创建任务
DEL  /api/tasks/:id   # 删除任务
POST /api/polish      # 提示词润色
GET  /api/models      # 列出模型
POST /api/models      # 保存模型
DEL  /api/models/:id  # 删除模型
POST /api/models/test # 测试模型连接
```

## 环境变量

```bash
export PORT=8080
export HOST=0.0.0.0
export STATIC_DIR=./dist
export DATA_DIR=./data
```

## Docker Compose 一键部署

创建 `docker-compose.yml`：

```yaml
version: "3.8"

services:
  lvimage:
    build:
      context: .
      dockerfile: headless-server/Dockerfile
    ports:
      - "8080:8080"
    volumes:
      - ./data:/app/data
    restart: unless-stopped
    environment:
      - PORT=8080
```

启动：
```bash
docker compose up -d
```

## Systemd 服务（Linux 服务器）

```ini
# /etc/systemd/system/lvimage.service
[Unit]
Description=Lvimage 3.0 Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/lvimage
ExecStart=/usr/bin/node headless-server/node/server.js --port 8080
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable lvimage
sudo systemctl start lvimage
```

## Nginx 反向代理

```nginx
server {
    listen 80;
    server_name your-domain.com;

    client_max_body_size 20M;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
