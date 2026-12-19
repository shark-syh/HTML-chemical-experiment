// 测试/验证用的 PHREEQC 内核适配器：把阶段 0 的 runRawInput 包装成阶段 2 的 ChemistryKernel。
// 这是 Node 侧验证与测试使用的适配器；浏览器通过 chemistry/chemistryWorker.ts 走同样的生命周期规则。
//
// 生命周期说明（阶段 2 实测）：同一个 PHREEQC WASM 实例每运行一次都会加载数据库并占用内存，
// 连续约 20 次运行后 loadDatabaseString 以 Aborted(OOM) 失败（第 21 次）。因此适配器每运行
// MAX_RUNS_PER_INSTANCE 次就丢弃旧实例并重建；界面 Worker 也按此方式管理实例生命周期。
import { readFile } from 'node:fs/promises'
import { runRawInput } from '../../src/feasibility/engine.ts'

const vendorUrl = new URL('../../public/third_party/phreeqc/', import.meta.url)

/** 单个 WASM 实例的安全运行次数上限（实测第 21 次 OOM，保留一半余量）。 */
export const MAX_RUNS_PER_INSTANCE = 10

/**
 * 创建 PHREEQC 内核适配器，返回 `{ run(input) }` 形式的内核。
 * 内部按批次重建 WASM 实例，调用方可以长期复用同一个内核对象。
 */
export async function createPhreeqcKernel() {
  const wasmBytes = new Uint8Array(await readFile(new URL('phreeqc.wasm', vendorUrl)))
  const databaseText = (await readFile(new URL('phreeqc.dat', vendorUrl))).toString('utf8')
  const glue = await import(new URL('phreeqc.js', vendorUrl))
  let module = null
  let runsOnInstance = 0

  return {
    async run(input) {
      if (module === null || runsOnInstance >= MAX_RUNS_PER_INSTANCE) {
        module = await glue.default({ wasmBinary: wasmBytes, print() {}, printErr() {} })
        runsOnInstance = 0
      }
      runsOnInstance += 1
      const outcome = runRawInput(module, databaseText, input, { requireSelectedOutput: true })
      const diagnostics = [
        `components=${outcome.diagnostics.componentCount}`,
        `selectedRows=${outcome.diagnostics.selectedRowCount}`,
        `selectedColumns=${outcome.diagnostics.selectedColumnCount}`,
        `runReturnCode=${String(outcome.diagnostics.runReturnCode)}`,
        `runMs=${outcome.timing.runMs}`
      ]
      if (!outcome.ok) {
        return { ok: false, finalRow: null, errorMessage: outcome.error?.message ?? 'PHREEQC 运行失败', diagnostics }
      }
      return { ok: true, finalRow: outcome.finalRow, diagnostics }
    }
  }
}
