import type { EngineError, EngineInfo, WorkerRequest, WorkerResponse } from './contracts.ts'
import { detectEmbeddedVersion, runBenchmarks, runErrorSuite } from './engine.ts'
import type { PhreeqcModule, PhreeqcModuleFactory } from './phreeqcTypes.ts'

interface WorkerScope {
  postMessage(message: WorkerResponse): void
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerRequest>) => void): void
}

const scope = self as unknown as WorkerScope

/**
 * 资源全部从本站 /third_party/phreeqc/ 读取；没有任何 CDN 或遥测请求。
 * Vite 以 base: '/' 提供本站根路径，因此 Worker 打包产物也能定位到 public 目录。
 */
const siteRoot = new URL(import.meta.env.BASE_URL, self.location.href)
const glueUrl = new URL('third_party/phreeqc/phreeqc.js', siteRoot).href
const wasmUrl = new URL('third_party/phreeqc/phreeqc.wasm', siteRoot).href
const databaseUrl = new URL('third_party/phreeqc/phreeqc.dat', siteRoot).href

let module: PhreeqcModule | null = null
let databaseText = ''
let engineLogs: string[] = []

function describeUnknown(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function progress(message: EngineError): void {
  scope.postMessage({ type: 'fatal', error: message })
}

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

async function fetchResource(url: string, label: string): Promise<ArrayBuffer> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store' })
  } catch (error) {
    throw new Error(`RESOURCE_FAILED:${label}: ${url}: ${describeUnknown(error)}`)
  }
  if (!response.ok) {
    throw new Error(`RESOURCE_FAILED:${label}: HTTP ${response.status} ${response.statusText} (${url})`)
  }
  return response.arrayBuffer()
}

async function initialise(): Promise<void> {
  const resourceStarted = performance.now()
  const [wasmBuffer, databaseBuffer] = await Promise.all([
    fetchResource(wasmUrl, 'PHREEQC WASM'),
    fetchResource(databaseUrl, 'phreeqc.dat'),
  ])
  const resourceFetchMs = performance.now() - resourceStarted
  const wasmBytes = new Uint8Array(wasmBuffer)
  databaseText = new TextDecoder('utf-8').decode(databaseBuffer)
  engineLogs = []

  const wasmInitStarted = performance.now()
  // phreeqc.js 是 Emscripten 生成的 ES 模块（使用 import.meta.url 与 export default），
  // 不能当经典脚本 importScripts；必须用动态 import。传 wasmBinary 可避免它自行再取文件。
  const loaded: unknown = await import(/* @vite-ignore */ glueUrl)
  const factory = (
    typeof loaded === 'function' ? loaded : (loaded as { default?: unknown } | null)?.default
  ) as PhreeqcModuleFactory | undefined
  if (typeof factory !== 'function') {
    throw new Error('RESOURCE_FAILED:phreeqc.js: 加载到的模块没有默认工厂函数。')
  }
  module = await factory({
    wasmBinary: wasmBytes,
    print: (text: string) => {
      engineLogs.push(text)
      if (engineLogs.length > 200) engineLogs.shift()
    },
    printErr: (text: string) => {
      engineLogs.push(text)
      if (engineLogs.length > 200) engineLogs.shift()
    },
  })
  const wasmInitMs = performance.now() - wasmInitStarted

  const detectedVersion = detectEmbeddedVersion(wasmBytes)
  const [wasmSha256, databaseSha256] = await Promise.all([sha256Hex(wasmBytes), sha256Hex(new Uint8Array(databaseBuffer))])
  const info: EngineInfo = {
    engineVersion: detectedVersion,
    detectedVersion,
    npmPackage: 'phreeqc',
    npmVersion: '0.1.0-alpha.1',
    database: 'phreeqc.dat（USGS 3.8.6-17100 官方源码包；按内核自报版本选取）',
    databaseSha256,
    wasmSha256,
    wasmBytes: wasmBytes.byteLength,
    databaseBytes: databaseBuffer.byteLength,
    databaseChars: databaseText.length,
    resourceFetchMs: Number(resourceFetchMs.toFixed(3)),
    wasmInitMs: Number(wasmInitMs.toFixed(3)),
    worker: true,
    sourceDisclosure:
      'WebAssembly 二进制来自 npm phreeqc@0.1.0-alpha.1 的预编译 Emscripten 构建（包许可 MIT；运行时自报 IPhreeqc 3.8.6-17100）。它不是 USGS 官方发布的 WebAssembly 构建；本轮未独立重编，也未核验该预编译产物与官方源码的逐字节对应关系。热力学数据库取自 USGS 官方 phreeqc-3.8.6-17100 源码包。完整来源、许可与限制见 docs/PHREEQC_FEASIBILITY.md。',
  }
  scope.postMessage({ type: 'ready', info })
}

scope.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  if (!request || typeof request !== 'object' || typeof request.runId !== 'number') return
  if (!module) {
    scope.postMessage({
      type: 'failed',
      runId: request.runId,
      error: { code: 'NO_SESSION', message: 'PHREEQC Worker 尚未完成初始化，请等待内核就绪后重试。' },
    })
    return
  }
  const loadedModule = module
  if (request.type === 'run-benchmarks') {
    const started = performance.now()
    try {
      const results = runBenchmarks(loadedModule, databaseText)
      scope.postMessage({
        type: 'benchmarks',
        runId: request.runId,
        results,
        wallMs: Number((performance.now() - started).toFixed(3)),
      })
    } catch (error) {
      scope.postMessage({
        type: 'failed',
        runId: request.runId,
        error: {
          code: 'WORKER_ERROR',
          message: '计算基准时发生未预期的 Worker 异常。',
          detail: `${describeUnknown(error)}${engineLogs.length > 0 ? `；内核日志（尾部）：${engineLogs.slice(-5).join(' | ')}` : ''}`,
        },
      })
    }
    return
  }
  if (request.type === 'run-errors') {
    const started = performance.now()
    try {
      const suite = runErrorSuite(loadedModule, databaseText)
      scope.postMessage({
        type: 'errors',
        runId: request.runId,
        suite,
        wallMs: Number((performance.now() - started).toFixed(3)),
      })
    } catch (error) {
      scope.postMessage({
        type: 'failed',
        runId: request.runId,
        error: {
          code: 'WORKER_ERROR',
          message: '运行错误探针时发生未预期的 Worker 异常。',
          detail: `${describeUnknown(error)}${engineLogs.length > 0 ? `；内核日志（尾部）：${engineLogs.slice(-5).join(' | ')}` : ''}`,
        },
      })
    }
  }
})

initialise().catch((error: unknown) => {
  const text = describeUnknown(error)
  const message = text.startsWith('RESOURCE_FAILED:') ? text.slice('RESOURCE_FAILED:'.length).trim() : text
  progress({
    code: 'RESOURCE_FAILED',
    message: 'PHREEQC 资源加载或 WebAssembly 初始化失败；试件未运行。',
    detail: message,
  })
})
