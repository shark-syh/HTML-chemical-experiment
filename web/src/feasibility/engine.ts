import {
  BENCHMARKS,
  ERROR_PROBES,
  INVALID_DATABASE_PROBE,
  RECOVERY_INPUT,
  benchmarkById,
  type BenchmarkDefinition,
} from './benchmarks.ts'
import type {
  AmountTarget,
  BenchmarkId,
  BenchmarkResult,
  EngineError,
  EngineErrorCode,
  ErrorProbeResult,
  ErrorSuiteResult,
  PhTarget,
  RecoveryResult,
  SelectedTable,
} from './contracts.ts'
import type { PhreeqcInstance, PhreeqcModule } from './phreeqcTypes.ts'

export type Row = Record<string, string | number | null>

export interface RawTiming {
  databaseLoadMs: number
  runMs: number
  parseMs: number
  totalMs: number
}

export interface RawDiagnostics {
  componentCount: number
  selectedRowCount: number
  selectedColumnCount: number
  databaseReturnCode: number | null
  runReturnCode: number | null
  logs: string[]
}

export interface RawRunOutcome {
  ok: boolean
  error?: EngineError
  table: SelectedTable | null
  finalRow: Row | null
  timing: RawTiming
  diagnostics: RawDiagnostics
}

const round = (value: number, digits = 6): number => Number(value.toFixed(digits))

function elapsed(start: number): number {
  return round(performance.now() - start, 3)
}

function describeException(error: unknown): string {
  if (typeof error === 'number') {
    return `PHREEQC/embind 抛出数值异常码 ${error}（预编译版本没有附带可读错误文本）`
  }
  if (error instanceof Error) return error.message
  return String(error)
}

function emptyDiagnostics(): RawDiagnostics {
  return {
    componentCount: 0,
    selectedRowCount: 0,
    selectedColumnCount: 0,
    databaseReturnCode: null,
    runReturnCode: null,
    logs: [],
  }
}

function toNumber(value: string | number | null | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return undefined
}

export function detectEmbeddedVersion(wasmBinary: Uint8Array): string {
  const text = new TextDecoder('latin1').decode(wasmBinary)
  const match = text.match(/3\.8\.6-\d{5}/)
  return match ? match[0] : 'unknown'
}

function parseTable(pq: PhreeqcInstance): SelectedTable {
  const columns: string[] = []
  const columnCount = pq.getSelectedOutputColumnCount()
  const rowCount = pq.getSelectedOutputRowCount()
  for (let c = 0; c < columnCount; c += 1) {
    columns.push(String(pq.getSelectedOutputValue(0, c) ?? `column_${c}`))
  }
  const rows: Row[] = []
  for (let r = 1; r < rowCount; r += 1) {
    const row: Row = {}
    for (let c = 0; c < columnCount; c += 1) {
      row[columns[c]] = pq.getSelectedOutputValue(r, c)
    }
    rows.push(row)
  }
  return { columns, rows }
}

/**
 * 在全新的 PHREEQC 实例上加载数据库并执行一段输入。
 * 预编译内核的已知限制：未知元素等非致命解析问题可能返回 0 和全零输出；
 * 未知相和无效数据库会抛出数值型 embind 异常。这里统一转为结构化错误。
 */
export function runRawInput(
  module: PhreeqcModule,
  databaseText: string,
  input: string,
  options: { requireSelectedOutput: boolean } = { requireSelectedOutput: true },
): RawRunOutcome {
  const started = performance.now()
  const diagnostics = emptyDiagnostics()
  const fail = (error: EngineError, table: SelectedTable | null = null, finalRow: Row | null = null): RawRunOutcome => ({
    ok: false,
    error,
    table,
    finalRow,
    timing: {
      databaseLoadMs: 0,
      runMs: 0,
      parseMs: 0,
      totalMs: elapsed(started),
    },
    diagnostics,
  })

  if (input.trim().length === 0) {
    return fail({ code: 'EMPTY_INPUT', message: '输入为空；应用层在调用内核前拒绝。' })
  }

  let pq: PhreeqcInstance
  try {
    pq = new module.Phreeqc()
  } catch (error) {
    return fail({
      code: 'ENGINE_EXCEPTION',
      message: '无法创建 PHREEQC 实例。',
      detail: describeException(error),
    })
  }

  const databaseStarted = performance.now()
  try {
    const code = pq.loadDatabaseString(databaseText)
    diagnostics.databaseReturnCode = code
  } catch (error) {
    diagnostics.logs.push(describeException(error))
    return fail({
      code: 'DATABASE_REJECTED',
      message: 'PHREEQC 数据库加载失败。',
      detail: describeException(error),
    })
  }
  const databaseLoadMs = elapsed(databaseStarted)
  if (diagnostics.databaseReturnCode !== 0) {
    return fail({
      code: 'DATABASE_REJECTED',
      message: `PHREEQC 数据库加载返回非零值 ${diagnostics.databaseReturnCode}。`,
    })
  }

  const runStarted = performance.now()
  try {
    diagnostics.runReturnCode = pq.runString(input)
  } catch (error) {
    diagnostics.logs.push(describeException(error))
    const runMs = elapsed(runStarted)
    return {
      ok: false,
      error: {
        code: 'ENGINE_EXCEPTION',
        message: 'PHREEQC 内核在计算时抛出异常。',
        detail: describeException(error),
      },
      table: null,
      finalRow: null,
      timing: { databaseLoadMs, runMs, parseMs: 0, totalMs: elapsed(started) },
      diagnostics,
    }
  }
  const runMs = elapsed(runStarted)

  if (diagnostics.runReturnCode !== 0) {
    return {
      ok: false,
      error: {
        code: 'KERNEL_RETURN_CODE',
        message: `PHREEQC runString 返回非零值 ${diagnostics.runReturnCode}。`,
      },
      table: null,
      finalRow: null,
      timing: { databaseLoadMs, runMs, parseMs: 0, totalMs: elapsed(started) },
      diagnostics,
    }
  }

  diagnostics.componentCount = pq.getComponentCount()
  diagnostics.selectedRowCount = pq.getSelectedOutputRowCount()
  diagnostics.selectedColumnCount = pq.getSelectedOutputColumnCount()

  if (options.requireSelectedOutput) {
    if (diagnostics.componentCount === 0) {
      return {
        ok: false,
        error: {
          code: 'INPUT_REJECTED',
          message: '内核返回 0 个组分；输入可能包含未知元素或关键字，残留的 SELECTED_OUTPUT 表不可信。',
          detail: `components=${diagnostics.componentCount}, selectedRows=${diagnostics.selectedRowCount}, selectedColumns=${diagnostics.selectedColumnCount}, runString=${diagnostics.runReturnCode}。该预编译内核不会为非致命解析问题返回非零错误码，也不提供可读诊断文本。`,
        },
        table: null,
        finalRow: null,
        timing: { databaseLoadMs, runMs, parseMs: 0, totalMs: elapsed(started) },
        diagnostics,
      }
    }
    if (diagnostics.selectedRowCount === 0 || diagnostics.selectedColumnCount === 0) {
      return {
        ok: false,
        error: {
          code: 'OUTPUT_MISSING',
          message: '内核没有返回 SELECTED_OUTPUT；应用层要求至少一行表头和一行结果。',
          detail: `selectedRows=${diagnostics.selectedRowCount}, selectedColumns=${diagnostics.selectedColumnCount}`,
        },
        table: null,
        finalRow: null,
        timing: { databaseLoadMs, runMs, parseMs: 0, totalMs: elapsed(started) },
        diagnostics,
      }
    }
  }

  const parseStarted = performance.now()
  const table = diagnostics.selectedRowCount > 0 && diagnostics.selectedColumnCount > 0 ? parseTable(pq) : null
  const parseMs = elapsed(parseStarted)
  let finalRow: Row | null = null
  if (table && table.rows.length > 0) {
    const reactRows = table.rows.filter((row) => row.state === 'react')
    finalRow = reactRows.length > 0 ? reactRows[reactRows.length - 1] : table.rows[table.rows.length - 1]
  }
  return {
    ok: true,
    table,
    finalRow,
    timing: { databaseLoadMs, runMs, parseMs, totalMs: elapsed(started) },
    diagnostics,
  }
}

function baseResult(id: BenchmarkId): Omit<BenchmarkResult, 'ok' | 'error' | 'selectedOutput' | 'timing' | 'diagnostics'> {
  return {
    id,
    totals: {},
    molalities: {},
    saturationIndices: {},
    equilibriumPhases: {},
    targets: {},
    pass: false,
  }
}

function readSpecies(row: Row): Pick<BenchmarkResult, 'totals' | 'molalities' | 'saturationIndices' | 'equilibriumPhases'> {
  const totals: Record<string, number> = {}
  const molalities: Record<string, number> = {}
  const saturationIndices: Record<string, number> = {}
  const equilibriumPhases: Record<string, number> = {}
  for (const [key, raw] of Object.entries(row)) {
    const value = toNumber(raw)
    if (value === undefined) continue
    if (key.startsWith('m_') && key.endsWith('(mol/kgw)')) {
      molalities[key.slice(2, -9)] = value
    } else if (key.endsWith('(mol/kgw)')) {
      totals[key.slice(0, -9)] = value
    } else if (key.startsWith('si_')) {
      saturationIndices[key.slice(3)] = value
    } else if (key.startsWith('d_')) {
      equilibriumPhases[key.slice(2)] = value
    }
  }
  return { totals, molalities, saturationIndices, equilibriumPhases }
}

function failedBenchmark(
  def: BenchmarkDefinition,
  raw: RawRunOutcome,
  error: EngineError,
): BenchmarkResult {
  return {
    ...baseResult(def.id),
    ok: false,
    error,
    selectedOutput: raw.table,
    timing: raw.timing,
    diagnostics: raw.diagnostics,
  }
}

function missingOutput(def: BenchmarkDefinition, raw: RawRunOutcome, field: string): BenchmarkResult {
  return failedBenchmark(def, raw, {
    code: 'OUTPUT_MISSING',
    message: `SELECTED_OUTPUT 缺少基准 ${def.code} 必需的数值列：${field}。`,
    detail: raw.table ? `columns=${raw.table.columns.join(', ')}` : '没有可用的 SELECTED_OUTPUT 表。',
  })
}

export function runBenchmark(module: PhreeqcModule, databaseText: string, def: BenchmarkDefinition): BenchmarkResult {
  const raw = runRawInput(module, databaseText, def.input, { requireSelectedOutput: true })
  if (!raw.ok || !raw.table || !raw.finalRow) {
    return failedBenchmark(def, raw, raw.error ?? { code: 'OUTPUT_MISSING', message: '内核未返回结果。' })
  }
  const row = raw.finalRow
  const ph = toNumber(row.pH)
  if (ph === undefined) return missingOutput(def, raw, 'pH')

  const parsed = readSpecies(row)
  const result: BenchmarkResult = {
    ...baseResult(def.id),
    ...parsed,
    ok: true,
    ph,
    pe: toNumber(row.pe),
    waterKg: toNumber(row.mass_H2O),
    selectedOutput: raw.table,
    timing: raw.timing,
    diagnostics: raw.diagnostics,
  }

  const phTarget: PhTarget = {
    measured: ph,
    reference: def.reference.ph.value,
    absoluteError: round(ph - def.reference.ph.value, 9),
    tolerance: def.tolerance.phAbs,
    pass: Math.abs(ph - def.reference.ph.value) <= def.tolerance.phAbs,
  }
  result.targets.ph = phTarget

  if (def.focus === 'ph') {
    result.primary = { label: 'pH', value: ph, unit: '' }
  } else {
    const amountValue = def.focus === 'precipitate' ? toNumber(row.Barite) : toNumber(row['g_CO2(g)'])
    if (amountValue === undefined || !def.reference.amount) {
      return missingOutput(def, raw, def.focus === 'precipitate' ? 'Barite' : 'g_CO2(g)')
    }
    const referenceAmount = def.reference.amount
    const relativeErrorPct = ((amountValue - referenceAmount.value) / referenceAmount.value) * 100
    const amountTarget: AmountTarget = {
      label: referenceAmount.label,
      measured: amountValue,
      reference: referenceAmount.value,
      unit: referenceAmount.unit,
      relativeErrorPct: round(relativeErrorPct, 6),
      tolerancePct: def.tolerance.amountRelative * 100,
      pass: Math.abs(relativeErrorPct) <= def.tolerance.amountRelative * 100,
    }
    result.targets.amount = amountTarget
    result.primary = { label: referenceAmount.label, value: amountValue, unit: referenceAmount.unit }
  }

  if (def.focus === 'gas') {
    const co2Mol = toNumber(row['g_CO2(g)'])
    const pressureAtm = toNumber(row.pressure)
    const volumeL = toNumber(row.volume)
    if (co2Mol !== undefined && pressureAtm !== undefined && volumeL !== undefined) {
      result.gas = { co2Mol, pressureAtm, volumeL }
    }
  }

  result.pass = phTarget.pass && (result.targets.amount ? result.targets.amount.pass : true)
  return result
}

export function runBenchmarks(module: PhreeqcModule, databaseText: string): BenchmarkResult[] {
  return BENCHMARKS.map((def) => runBenchmark(module, databaseText, def))
}

function probeOutcome(
  id: string,
  title: string,
  description: string,
  expectedCode: EngineErrorCode,
  raw: RawRunOutcome,
): ErrorProbeResult {
  const actualCode = raw.error?.code
  const passed = !raw.ok && actualCode === expectedCode
  return {
    id,
    title,
    description,
    expectedCode,
    outcome: raw.ok ? 'unexpected-success' : passed ? 'rejected' : 'wrong-code',
    passed,
    error: raw.error,
    elapsedMs: raw.timing.totalMs,
  }
}

export function probeInvalidDatabase(module: PhreeqcModule): ErrorProbeResult {
  const started = performance.now()
  let error: EngineError | undefined
  try {
    const pq = new module.Phreeqc()
    pq.loadDatabaseString(INVALID_DATABASE_PROBE.databaseText)
    error = undefined
  } catch (caught) {
    error = {
      code: 'DATABASE_REJECTED',
      message: 'loadDatabaseString 拒绝了无效数据库文本。',
      detail: describeException(caught),
    }
  }
  const passed = error?.code === INVALID_DATABASE_PROBE.expectedCode
  return {
    id: INVALID_DATABASE_PROBE.id,
    title: INVALID_DATABASE_PROBE.title,
    description: INVALID_DATABASE_PROBE.description,
    expectedCode: INVALID_DATABASE_PROBE.expectedCode,
    outcome: error ? (passed ? 'rejected' : 'wrong-code') : 'unexpected-success',
    passed,
    error: error ?? { code: 'WORKER_ERROR', message: '无效数据库意外加载成功。' },
    elapsedMs: elapsed(started),
  }
}

export function runErrorSuite(module: PhreeqcModule, databaseText: string): ErrorSuiteResult {
  const probes: ErrorProbeResult[] = []
  for (const probe of ERROR_PROBES) {
    const raw = runRawInput(module, databaseText, probe.input, { requireSelectedOutput: true })
    probes.push(probeOutcome(probe.id, probe.title, probe.description, probe.expectedCode, raw))
  }
  probes.push(probeInvalidDatabase(module))

  const recoveryStarted = performance.now()
  const raw = runRawInput(module, databaseText, RECOVERY_INPUT, { requireSelectedOutput: true })
  const ph = raw.finalRow ? toNumber(raw.finalRow.pH) : undefined
  const recoveryPassed = raw.ok && ph !== undefined && Math.abs(ph - 7) <= 0.1
  const recovery: RecoveryResult = {
    ok: raw.ok,
    ph,
    passed: recoveryPassed,
    message: raw.ok
      ? recoveryPassed
        ? '在全部错误探针之后，新的 PHREEQC 实例仍能返回正常的 NaCl 溶液结果；Worker 未终止。'
        : `恢复输入返回了异常 pH：${String(ph)}。`
      : `恢复输入失败：${raw.error?.message ?? '未知错误'}`,
    elapsedMs: elapsed(recoveryStarted),
  }
  return {
    probes,
    recovery,
    passed: probes.every((probe) => probe.passed) && recovery.passed,
  }
}

export function benchmarkDefinition(id: BenchmarkId): BenchmarkDefinition {
  return benchmarkById(id)
}
