export type BenchmarkId = 'acid-base' | 'precipitation' | 'gas'

export type EngineErrorCode =
  | 'EMPTY_INPUT'
  | 'INPUT_REJECTED'
  | 'ENGINE_EXCEPTION'
  | 'KERNEL_RETURN_CODE'
  | 'DATABASE_REJECTED'
  | 'OUTPUT_MISSING'
  | 'RESOURCE_FAILED'
  | 'WORKER_ERROR'
  | 'NO_SESSION'

export interface EngineError {
  code: EngineErrorCode
  message: string
  detail?: string
}

export interface SelectedTable {
  columns: string[]
  rows: Record<string, string | number | null>[]
}

export interface PhTarget {
  measured: number
  reference: number
  absoluteError: number
  tolerance: number
  pass: boolean
}

export interface AmountTarget {
  label: string
  measured: number
  reference: number
  unit: string
  relativeErrorPct: number
  tolerancePct: number
  pass: boolean
}

export interface BenchmarkResult {
  id: BenchmarkId
  ok: boolean
  error?: EngineError
  ph?: number
  pe?: number
  waterKg?: number
  totals: Record<string, number>
  molalities: Record<string, number>
  saturationIndices: Record<string, number>
  equilibriumPhases: Record<string, number>
  gas?: { co2Mol: number; pressureAtm: number; volumeL: number }
  primary?: { label: string; value: number; unit: string }
  targets: { ph?: PhTarget; amount?: AmountTarget }
  pass: boolean
  selectedOutput: SelectedTable | null
  timing: { databaseLoadMs: number; runMs: number; parseMs: number; totalMs: number }
  diagnostics: {
    componentCount: number
    selectedRowCount: number
    selectedColumnCount: number
    databaseReturnCode: number | null
    runReturnCode: number | null
    logs: string[]
  }
}

export interface ErrorProbeResult {
  id: string
  title: string
  description: string
  expectedCode: EngineErrorCode
  outcome: 'rejected' | 'wrong-code' | 'unexpected-success'
  passed: boolean
  error?: EngineError
  elapsedMs: number
}

export interface RecoveryResult {
  ok: boolean
  ph?: number
  passed: boolean
  message: string
  elapsedMs: number
}

export interface ErrorSuiteResult {
  probes: ErrorProbeResult[]
  recovery: RecoveryResult
  passed: boolean
}

export interface EngineInfo {
  engineVersion: string
  detectedVersion: string
  npmPackage: string
  npmVersion: string
  database: string
  databaseSha256: string
  wasmSha256: string
  wasmBytes: number
  databaseBytes: number
  databaseChars: number
  resourceFetchMs: number
  wasmInitMs: number
  worker: true
  sourceDisclosure: string
}

export type WorkerRequest =
  | { type: 'run-benchmarks'; runId: number }
  | { type: 'run-errors'; runId: number }

export type WorkerResponse =
  | { type: 'ready'; info: EngineInfo }
  | { type: 'fatal'; error: EngineError }
  | { type: 'benchmarks'; runId: number; results: BenchmarkResult[]; wallMs: number }
  | { type: 'errors'; runId: number; suite: ErrorSuiteResult; wallMs: number }
  | { type: 'failed'; runId: number; error: EngineError }

export interface FeasibilitySnapshot {
  status: 'loading' | 'ready' | 'running' | 'done' | 'error'
  info: EngineInfo | null
  results: BenchmarkResult[]
  errorSuite: ErrorSuiteResult | null
  wallMs: number | null
  fatalError: EngineError | null
  userAgent: string
}
