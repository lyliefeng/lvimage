/**
 * Lvimage 3.0 Headless Server (Node.js)
 * Project: https://github.com/lvimage/lvimage
 * A simple Express server for image generation API
 */

import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Parse command line arguments
const args = process.argv.slice(2);
let port = 8080;
let host = '0.0.0.0';
let staticDir = join(__dirname, '../../dist');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port' && args[i + 1]) port = parseInt(args[i + 1]);
  if (args[i] === '--host' && args[i + 1]) host = args[i + 1];
  if (args[i] === '--static' && args[i + 1]) staticDir = args[i + 1];
}

// In-memory state
const state = {
  tasks: [],
  models: [],
};

// ============================================================================
// Utilities
// ============================================================================

function generateId() {
  return `id-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function createSvgPreview(mode, width, height, prompt, index) {
  const modeColors = {
    txt2img: ['#1f6bff', '#7c3aed'],
    img2img: ['#10b981', '#38bdf8'],
    cover: ['#ff4d8d', '#ffb86b'],
    icon: ['#111827', '#60a5fa'],
    '3d': ['#6366f1', '#f97316'],
    gif: ['#14b8a6', '#a3e635'],
  };
  const modeLabels = {
    txt2img: 'T2I',
    img2img: 'I2I',
    cover: 'COVER',
    icon: 'ICON',
    '3d': '3D',
    gif: 'GIF',
  };
  
  const [startColor, endColor] = modeColors[mode] || ['#6366f1', '#f97316'];
  const label = modeLabels[mode] || 'IMG';
  const seed = Math.random().toString(16).substr(2, 16).toUpperCase();
  const fontSize = Math.max(28, Math.min(width, height) * 0.085);
  const seedSize = Math.max(14, Math.min(width, height) * 0.026);
  const promptSize = Math.max(16, Math.min(width, height) * 0.03);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="${startColor}"/><stop offset="1" stop-color="${endColor}"/>
      </linearGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000" flood-opacity=".28"/>
      </filter>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="24%" cy="20%" r="18%" fill="rgba(255,255,255,.22)"/>
    <circle cx="78%" cy="72%" r="22%" fill="rgba(255,255,255,.12)"/>
    <rect x="12%" y="14%" width="76%" height="72%" rx="4%" fill="rgba(6,17,31,.42)" stroke="rgba(255,255,255,.32)" filter="url(#shadow)"/>
    <text x="50%" y="45%" text-anchor="middle" fill="rgba(237,243,255,.94)" font-family="Arial" font-size="${fontSize}" font-weight="800">${label}</text>
    <text x="50%" y="55%" text-anchor="middle" fill="rgba(237,243,255,.74)" font-family="monospace" font-size="${seedSize}">LVIMAGE PREVIEW · ${seed}</text>
    <text x="50%" y="64%" text-anchor="middle" fill="rgba(237,243,255,.82)" font-family="Arial" font-size="${promptSize}">${prompt.substring(0, 36)}</text>
  </svg>`;
}

// ============================================================================
// API Handlers
// ============================================================================

async function createTask(req, res) {
  try {
    const { mode, prompt, negativePrompt, modelId, width, height, batchSize, steps, seed, style } = req.body;

    // Validation
    if (!prompt?.trim()) {
      return res.status(400).json({ error: 'Please enter a positive prompt' });
    }
    if (!modelId?.trim()) {
      return res.status(400).json({ error: 'Please select an image model' });
    }
    if (width < 128 || width > 4096 || height < 128 || height > 4096) {
      return res.status(400).json({ error: 'Width and height must be between 128 and 4096' });
    }
    if (batchSize < 1 || batchSize > 4) {
      return res.status(400).json({ error: 'Batch size must be between 1 and 4' });
    }

    const taskId = generateId();
    const createdAt = new Date().toISOString();
    const format = mode === 'gif' ? 'gif' : 'svg';

    const assets = Array.from({ length: batchSize }, (_, i) => {
      const svg = createSvgPreview(mode, width, height, prompt, i);
      return {
        id: generateId(),
        taskId,
        title: `${mode.toUpperCase()} ${i + 1}`,
        width,
        height,
        format,
        dataUrl: format === 'gif' 
          ? 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAAQABAAACAkQBACH5BAAUAAAALAAAAAABAAEAAAICTAEAOw=='
          : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
        createdAt,
      };
    });

    const task = {
      id: taskId,
      mode,
      prompt,
      negativePrompt: negativePrompt || '',
      modelId,
      width,
      height,
      batchSize,
      steps: steps || 20,
      seed: seed || 0,
      style: style || '自然',
      modeOptions: {},
      status: 'completed',
      assets,
      createdAt,
    };

    state.tasks.unshift(task);
    res.json(task);
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ error: error.message });
  }
}

function listTasks(req, res) {
  res.json(state.tasks);
}

function deleteTask(req, res) {
  const { taskId } = req.params;
  const index = state.tasks.findIndex(t => t.id === taskId);
  if (index === -1) {
    return res.status(404).json({ error: `Task ${taskId} not found` });
  }
  state.tasks.splice(index, 1);
  res.json({ ok: true });
}

async function polishPrompt(req, res) {
  try {
    const { prompt, modeLabel, style, task } = req.body;
    
    if (task === 'translate-to-english') {
      res.json({
        prompt: `${prompt.trim()}, ${style} style, clear subject, stable composition, layered lighting`,
        modelName: 'Local Translator',
      });
    } else {
      res.json({
        prompt: `A high-quality ${modeLabel}, ${style} style, clear subject, stable composition: ${prompt.trim()}`,
        modelName: 'Local Polish',
      });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

function listModels(req, res) {
  res.json(state.models);
}

function saveModel(req, res) {
  const model = req.body;
  const index = state.models.findIndex(m => m.id === model.id);
  if (index >= 0) {
    state.models[index] = model;
  } else {
    state.models.push(model);
  }
  res.json(model);
}

function deleteModel(req, res) {
  const { modelId } = req.params;
  const index = state.models.findIndex(m => m.id === modelId);
  if (index === -1) {
    return res.status(404).json({ error: `Model ${modelId} not found` });
  }
  state.models.splice(index, 1);
  res.json({ ok: true });
}

async function testModel(req, res) {
  const model = req.body;

  if (!model.endpoint?.trim()) {
    return res.json({ ok: false, message: '请填写 API 地址' });
  }
  if (!model.apiKey?.trim()) {
    return res.json({ ok: false, message: '请填写 API Key' });
  }
  if (model.kind === 'text' && !model.model?.trim()) {
    return res.json({ ok: false, message: '请填写文本模型 ID' });
  }
  if (model.kind === 'image' && !model.model?.trim()) {
    return res.json({ ok: false, message: '请填写图像模型 ID' });
  }

  // 真正调用上游测试连接
  const base = String(model.endpoint).replace(/\/+$/, '');
  const lowerBase = base.toLowerCase();
  let testUrl;
  if (lowerBase.endsWith('/v1/models')) {
    testUrl = base;
  } else if (lowerBase.endsWith('/models')) {
    testUrl = base;
  } else {
    // 默认拉 /v1/models（OpenAI Compatible 协议的检测点）
    testUrl = base + '/v1/models';
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(testUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${model.apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.status === 401 || response.status === 403) {
      return res.json({ ok: false, message: `鉴权失败 HTTP ${response.status}，请检查 API Key` });
    }
    if (response.status === 404) {
      // /v1/models 不存在不等于服务不可用，允许用户继续使用
      return res.json({ ok: true, message: `端点可达 (HTTP 404 /v1/models)，生成时将以实际地址调用` });
    }
    if (!response.ok) {
      const text = await response.text();
      return res.json({ ok: false, message: `HTTP ${response.status}: ${text.substring(0, 200)}` });
    }

    // 尝试解析 OpenAI 风格响应
    let modelCount = 0;
    try {
      const data = await response.json();
      if (data && Array.isArray(data.data)) {
        modelCount = data.data.length;
      }
    } catch (_) { /* 解析失败但 HTTP OK，仍视为连通 */ }

    return res.json({ ok: true, message: modelCount > 0 ? `连接成功，检测到 ${modelCount} 个模型` : '连接成功' });
  } catch (error) {
    const name = error.name || '';
    if (name === 'AbortError') {
      return res.json({ ok: false, message: '请求超时（15s），请检查网络或 BASE_URL' });
    }
    return res.json({ ok: false, message: `网络错误: ${error.message || error}` });
  }
}

// ============================================================================
// Server Setup
// ============================================================================

const app = express();

app.use(cors());
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));

// API routes
app.get('/health', (req, res) => {
  res.json({ ok: true, app: 'Lvimage 3.0 Server', version: '3.0.0' });
});

app.get('/api/tasks', listTasks);
app.post('/api/tasks', createTask);
app.delete('/api/tasks/:taskId', deleteTask);

app.post('/api/polish', polishPrompt);

app.get('/api/models', listModels);
app.post('/api/models', saveModel);
app.delete('/api/models/:modelId', deleteModel);
app.post('/api/models/test', testModel);

// 拉取远程模型列表（/v1/models）
app.post('/api/models/catalog', async (req, res) => {
  try {
    const { endpoint, apiKey, apiPath, apiProtocol, apiSecret, kind } = req.body || {};
    if (!endpoint || !apiKey) {
      return res.status(400).json({ error: '请填写 API 地址和 API Key' });
    }

    // 拼接 /v1/models 路径
    const base = endpoint.replace(/\/+$/, '');
    let url;
    const lowerBase = base.toLowerCase();
    if (lowerBase.endsWith('/v1/models')) {
      url = base;
    } else if (lowerBase.endsWith('/models')) {
      url = base;
    } else {
      url = base + '/v1/models';
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: `上游返回 HTTP ${response.status}: ${text.substring(0, 200)}` });
    }

    const data = await response.json();
    const models = (data.data || []).map((item) => {
      const id = item.id || item.model || item.name;
      const lowerId = String(id).toLowerCase();
      // 自动推断模型类型
      let modelKind = 'unknown';
      if (/tts|speech|audio|voice|eleven|kokoro|bark|cosyvoice|xtts|silero/.test(lowerId)) {
        modelKind = 'tts';
      } else if (/image|dall[- ]?e|flux|sdxl|stable[- ]?diffusion|ideogram|recraft|midjourney|kolors/.test(lowerId)) {
        modelKind = 'image';
      } else if (/gpt|chat|claude|deepseek|qwen|llama|gemini|moonshot|glm|mistral|yi-/.test(lowerId)) {
        modelKind = 'text';
      } else if (kind && kind !== 'unknown') {
        // 按用户选择的类型推断
        modelKind = kind;
      }
      return {
        id,
        name: id,
        kind: modelKind,
        source: 'remote',
      };
    });

    res.json(models);
  } catch (error) {
    console.error('Model catalog fetch error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Static file serving
if (fs.existsSync(staticDir)) {
  app.use(express.static(staticDir));
  app.get('*', (req, res) => {
    const indexPath = join(staticDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
    } else {
      res.status(404).json({ error: 'Frontend not built. Run: npm run build' });
    }
  });
} else {
  app.get('/', (req, res) => {
    res.json({ 
      message: 'Lvimage 3.0 Server',
      version: '3.0.0',
      note: 'Frontend not built. Build with: npm run build',
      api: {
        health: 'GET /health',
        tasks: 'GET/POST /api/tasks',
        models: 'GET/POST /api/models',
        polish: 'POST /api/polish',
      }
    });
  });
}

// Start server
app.listen(port, host, () => {
  console.log(`Lvimage 3.0 Server running on http://${host}:${port}`);
  console.log(`Static files: ${staticDir}`);
  console.log('API endpoints:');
  console.log('  GET  /health          - Health check');
  console.log('  GET  /api/tasks       - List tasks');
  console.log('  POST /api/tasks       - Create task');
  console.log('  DEL  /api/tasks/:id   - Delete task');
  console.log('  POST /api/polish      - Polish prompt');
  console.log('  GET  /api/models     - List models');
  console.log('  POST /api/models     - Save model');
  console.log('  DEL  /api/models/:id - Delete model');
  console.log('  POST /api/models/test - Test model');
});
