/**
 * Lvimage 自适应运行环境检测
 * 自动检测 Tauri 桌面模式 / Web 浏览器模式 / 服务端模式
 */

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown
    lvimageE2eDirectory?: string
    lvimageServerUrl?: string
  }
}

export type LvimageRuntime = 'tauri-desktop' | 'web-server' | 'web-static' | 'browser-static'

/**
 * 探测当前运行模式
 * 优先级：Tauri 桌面 > Web 服务器 > Web 静态文件
 */
export function detectRuntime(): LvimageRuntime {
  if (typeof window === 'undefined') return 'browser-static'

  // 1. 优先检测 Tauri 桌面运行时
  if (window.__TAURI_INTERNALS__) return 'tauri-desktop'

  // 2. 检测是否为同源 Node/Express 后端托管（HEAD/POST API 都在同源）
  if (typeof window.lvimageServerUrl === 'string' || window.location.port === '3000') {
    return 'web-server'
  }

  // 3. 静态部署
  return 'web-static'
}

export function isTauriRuntime(): boolean {
  return detectRuntime() === 'tauri-desktop'
}

export function isServerMode(): boolean {
  return detectRuntime() === 'web-server'
}

/**
 * 后端服务地址
 * 桌面模式：使用 Tauri invoke（无网络）
 * 服务模式：调用同源 REST API
 * 静态模式：调用同源 REST API（需后端配合）
 */
export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return ''
  if (typeof window.lvimageServerUrl === 'string') return window.lvimageServerUrl
  // 同源部署
  return window.location.origin
}

/**
 * 通用调用：在所有环境下都可工作
 * - Tauri: 直接调用 invoke
 * - Web: 调用 fetch API
 */
export async function invokeOptional<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
  if (typeof window === 'undefined') return null

  // Tauri 模式：使用 Tauri invoke
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      return await invoke<T>(command, args)
    } catch (error) {
      console.warn(`Tauri invoke ${command} failed`, error)
      return null
    }
  }

  // Web 模式：映射到 REST API
  return await invokeRest<T>(command, args)
}

/**
 * REST API 映射：Tauri 命令 → HTTP 端点
 */
async function invokeRest<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
  const route = tauriCommandToRoute(command)
  if (!route) return null

  const baseUrl = getApiBaseUrl()
  const url = `${baseUrl}${route}`

  try {
    if (route.method === 'GET') {
      const query = new URLSearchParams(args as Record<string, string>).toString()
      const fullUrl = query ? `${url}?${query}` : url
      const response = await fetch(fullUrl, { method: 'GET' })
      if (!response.ok) return null
      return await response.json() as T
    } else {
      const response = await fetch(url, {
        method: route.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(args ?? {}),
      })
      if (!response.ok) return null
      return await response.json() as T
    }
  } catch (error) {
    console.warn(`REST call ${command} failed`, error)
    return null
  }
}

interface Route { method: 'GET' | 'POST' | 'DELETE'; path: string }

function tauriCommandToRoute(command: string): Route | null {
  const map: Record<string, Route> = {
    'create_generation_task': { method: 'POST', path: '/api/tasks' },
    'list_generation_tasks': { method: 'GET', path: '/api/tasks' },
    'delete_generation_asset': { method: 'DELETE', path: '/api/tasks/delete-asset' },
    'export_generated_asset': { method: 'POST', path: '/api/export' },
    'export_icon_bundle': { method: 'POST', path: '/api/export-icon' },
    'save_app_state': { method: 'POST', path: '/api/state' },
    'load_app_state': { method: 'GET', path: '/api/state' },
    'clear_generation_tasks': { method: 'DELETE', path: '/api/tasks' },
    'list_model_catalog': { method: 'POST', path: '/api/models/catalog' },
    'polish_prompt': { method: 'POST', path: '/api/polish' },
    'test_model_profile': { method: 'POST', path: '/api/models/test' },
  }
  return map[command] ?? null
}

/**
 * 直接在 Web 环境中调用后端测试模型（不需要经过 Tauri 命令映射）
 */
export async function testModelInWeb<T>(profile: any): Promise<{ ok: boolean; message: string }> {
  const baseUrl = getApiBaseUrl()
  try {
    const response = await fetch(`${baseUrl}/api/models/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    })
    if (!response.ok) {
      return { ok: false, message: `HTTP ${response.status}` }
    }
    return await response.json() as T
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : '请求失败' }
  }
}

export async function fetchModelCatalogInWeb<T>(profile: any): Promise<T> {
  const baseUrl = getApiBaseUrl()
  const response = await fetch(`${baseUrl}/api/models/catalog`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  })
  if (!response.ok) {
    throw new Error(`模型列表获取失败: HTTP ${response.status}`)
  }
  return await response.json() as T
}

/**
 * 目录选择：Tauri 模式使用原生 dialog，Web 模式提示用户输入
 */
export async function pickDirectory(defaultPath?: string): Promise<string | null> {
  const browserFallback = typeof window !== 'undefined' ? window.lvimageE2eDirectory : undefined
  if (!isTauriRuntime()) return browserFallback ?? null

  try {
    const { invoke } = await import('@tauri-apps/api/core')
    return await invoke<string | null>('plugin:dialog|open', {
      options: {
        title: '选择输出目录',
        directory: true,
        multiple: false,
        defaultPath: defaultPath?.trim() || undefined,
        recursive: true,
        canCreateDirectories: true,
      },
    })
  } catch (error) {
    console.warn('Tauri directory picker failed', error)
    return null
  }
}

/**
 * 获取当前运行模式描述（用于 UI 展示）
 */
export function getRuntimeLabel(): string {
  const mode = detectRuntime()
  switch (mode) {
    case 'tauri-desktop': return '桌面版 (Tauri)'
    case 'web-server': return 'Web 服务版 (Lvimage Server)'
    case 'web-static': return 'Web 静态版'
    default: return '浏览器模式'
  }
}
