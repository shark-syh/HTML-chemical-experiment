// 浏览器端 PHREEQC 计算 Worker（阶段 3 接入）。
//
// - 资源只从本站 /third_party/phreeqc/ 读取，没有 CDN、遥测或远程上传；
// - 按阶段 2 实测的生命周期，同一个 WASM 实例运行 10 次后丢弃并重建（第 21 次左右会 OOM）；
// - 一次请求的异常转成结构化 failure 消息，由界面显示“不输出定量结果”，不伪造状态。
import type { ChemistryKernel, KernelRun } from './types.ts'
import type { ChemistryWorkerRequest, ChemistryWorkerResponse } from './workerMessages.ts'
import { calculate } from './calculate.ts'
import { runRawInput } from '../feasibility/engine.ts'
import type { PhreeqcModule, PhreeqcModuleFactory } from '../feasibility/phreeqcTypes.ts'

interface WorkerScope {
  postMessage(message: ChemistryWorkerResponse): void
  addEventListener(type: 'message', listener: (event: MessageEvent<ChemistryWorkerRequest>) => void): void
}

const scope = self as unknown as WorkerScope

/** 单个 WASM 实例的安全运行次数上限（阶段 2 实测第 21 次 OOM，保留一半余量）。 */
const MAX_RUNS_PER_INSTANCE = 10

const siteRoot = new URL(import.meta.env.BASE_URL, self.location.href)
const glueUrl = new URL('third_party/phreeqc/phreeqc.js', siteRoot).href
const wasmUrl = new URL('third_party/phreeqc/phreeqc.wasm', siteRoot).href
const databaseUrl = new URL('third_party/phreeqc/phreeqc.dat', siteRoot).href

let module: PhreeqcModule | null = null
let runsOnInstance = 0
let databaseText = ''
let resources: Promise<{
  wasmBytes: Uint8Array<ArrayBuffer>
  databaseText: string
  factory: PhreeqcModuleFactory
}> | null = null

async function fetchResource(url: string, label: string): Promise<ArrayBuffer> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store' })
  } catch (error) {
    throw new Error(`资源加载失败（${label}）：${url}：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!response.ok) throw new Error(`资源加载失败（${label}）：HTTP ${response.status} ${response.statusText}`)
  return response.arrayBuffer()
}

function loadResources() {
  if (!resources) {
    resources = (async () => {
      const [wasmBuffer, databaseBuffer] = await Promise.all([
        fetchResource(wasmUrl, 'PHREEQC WASM'),
        fetchResource(databaseUrl, 'phreeqc.dat')
      ])
      const wasmBytes = new Uint8Array(wasmBuffer)
      const text = new TextDecoder('utf-8').decode(databaseBuffer)
      // phreeqc.js 是 Emscripten 生成的 ES 模块，只能用动态 import；传 wasmBinary 避免重复取文件。
      const loaded: unknown = await import(/* @vite-ignore */ glueUrl)
      const factory = (typeof loaded === 'function' ? loaded : (loaded as { default?: unknown } | null)?.default) as
        PhreeqcModuleFactory | undefined
      if (typeof factory !== 'function') throw new Error('资源加载失败（phreeqc.js）：模块没有默认工厂函数。')
      return { wasmBytes: wasmBytes as Uint8Array<ArrayBuffer>, databaseText: text, factory }
    })().catch(error => {
      resources = null
      throw error
    })
  }
  return resources
}

async function kernelRun(input: string): Promise<KernelRun> {
  let outcome: ReturnType<typeof runRawInput>
  try {
    if (!module || runsOnInstance >= MAX_RUNS_PER_INSTANCE) {
      const loaded = await loadResources()
      databaseText = loaded.databaseText
      module = await loaded.factory({ wasmBinary: loaded.wasmBytes, print() {}, printErr() {} })
      runsOnInstance = 0
    }
    runsOnInstance += 1
    outcome = runRawInput(module, databaseText, input, { requireSelectedOutput: true })
  } catch (error) {
    // 内核可能已损坏（例如内存不足）：丢弃实例，下一个请求重建，避免继续用坏状态。
    module = null
    runsOnInstance = 0
    throw error
  }
  const diagnostics = [
    `worker components=${outcome.diagnostics.componentCount}`,
    `worker selectedRows=${outcome.diagnostics.selectedRowCount}`,
    `worker selectedColumns=${outcome.diagnostics.selectedColumnCount}`,
    `worker runReturnCode=${String(outcome.diagnostics.runReturnCode)}`,
    `worker runMs=${outcome.timing.runMs}`,
    `worker runsOnInstance=${runsOnInstance}/${MAX_RUNS_PER_INSTANCE}`
  ]
  if (!outcome.ok) {
    return { ok: false, finalRow: null, errorMessage: outcome.error?.message ?? 'PHREEQC 运行失败', diagnostics }
  }
  return { ok: true, finalRow: outcome.finalRow, diagnostics }
}

const kernel: ChemistryKernel = { run: input => kernelRun(input) }

scope.addEventListener('message', (event: MessageEvent<ChemistryWorkerRequest>) => {
  const request = event.data
  if (!request || request.type !== 'calculate' || typeof request.id !== 'number') return
  void (async () => {
    try {
      const result = await calculate(request.request, kernel)
      scope.postMessage({ type: 'result', id: request.id, result })
    } catch (error) {
      // 失败不附带 result：界面只显示错误，不显示部分数值或旧读数。
      scope.postMessage({
        type: 'failure',
        id: request.id,
        error: {
          name: error instanceof Error ? error.name : 'Error',
          message: error instanceof Error ? error.message : String(error)
        }
      })
    }
  })()
})
