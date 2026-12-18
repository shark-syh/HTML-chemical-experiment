import {
  ACCESSED,
  BENCHMARKS,
  ERROR_PROBES,
  INVALID_DATABASE_PROBE,
  RECOVERY_INPUT,
  REFERENCE_CONSTANTS,
  REFERENCE_SOURCES,
  referenceAcidBasePh,
  referenceBaritePrecipitation,
  referenceCarbonateGas
} from './benchmarks.ts'
import type { FeasibilitySnapshot } from './contracts.ts'

export const EVIDENCE_SCHEMA = 'phreeqc-feasibility-evidence@1'

export interface BrowserMeta {
  language: string
  timeZone: string
  viewport: { width: number; height: number }
  pageUrl: string
  origin: string
}

export interface EvidenceDocument {
  schema: string
  exportedAt: string
  stage: 'stage-0-chemical-kernel-feasibility'
  browser: BrowserMeta & { userAgent: string }
  accessDate: string
  kernel: FeasibilitySnapshot['info']
  workerWallMs: number | null
  benchmarks: FeasibilitySnapshot['results']
  benchmarkDefinitions: typeof BENCHMARKS
  referenceSources: typeof REFERENCE_SOURCES
  referenceConstants: typeof REFERENCE_CONSTANTS
  referenceModels: {
    acidBase: { ph: number; method: string }
    barite: { residualMol: number; precipitateMol: number; method: string }
    carbonateGas: ReturnType<typeof referenceCarbonateGas> & { method: string }
  }
  errorSuite: FeasibilitySnapshot['errorSuite']
  errorProbeDefinitions: {
    inputProbes: typeof ERROR_PROBES
    invalidDatabase: { id: string; title: string; description: string; databaseText: string; expectedCode: string }
    recoveryInput: string
  }
}

/**
 * 导出的是“本次浏览器会话实际测得的快照”，不重新计算，也不静默补值。
 * 输入、参考推导、来源与原始 SELECTED_OUTPUT 一并写入，便于离线审查。
 */
export function buildEvidence(
  snapshot: FeasibilitySnapshot,
  meta: BrowserMeta,
  exportedAt = new Date().toISOString()
): EvidenceDocument {
  return {
    schema: EVIDENCE_SCHEMA,
    exportedAt,
    stage: 'stage-0-chemical-kernel-feasibility',
    browser: { ...meta, userAgent: snapshot.userAgent },
    accessDate: ACCESSED,
    kernel: snapshot.info,
    workerWallMs: snapshot.wallMs,
    benchmarks: snapshot.results,
    benchmarkDefinitions: BENCHMARKS,
    referenceSources: REFERENCE_SOURCES,
    referenceConstants: REFERENCE_CONSTANTS,
    referenceModels: {
      acidBase: {
        ph: referenceAcidBasePh(),
        method: '一元弱酸 NH4+ 理想近似：x²/(0.010−x)=Ka，取正根；忽略活度与水的自电离。'
      },
      barite: {
        ...referenceBaritePrecipitation(),
        method: '等摩尔 Ba²⁺/SO4²⁻ 理想近似：s=sqrt(Ksp)，沉淀量=0.005−s；忽略活度与离子对。'
      },
      carbonateGas: {
        ...referenceCarbonateGas(),
        method:
          '封闭 1.000 L 顶空 + 1.000 kg 水，总碳 0.100 mol：β=V/(K0RT)，c(1+β)+sqrt(Ka1·c)=0.100 二分求解；忽略活度、CO3²⁻、OH⁻ 与气体非理想性。'
      }
    },
    errorSuite: snapshot.errorSuite,
    errorProbeDefinitions: {
      inputProbes: ERROR_PROBES,
      invalidDatabase: INVALID_DATABASE_PROBE,
      recoveryInput: RECOVERY_INPUT
    }
  }
}
