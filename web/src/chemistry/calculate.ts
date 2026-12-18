/**
 * 阶段 2 定量计算服务：可复现的“试剂加入 → 带状态的结果”。
 *
 * 输入是 `CalculationRequest`（已登记试剂 id + 物质的量、水量、温度、压力），
 * 输出是 `domain/contracts.ts` 定义的 `CalculationResult`。本层只做四件事：
 * 1. 校验并归一化输入（不合法 → `invalid-input`，不调用内核）；
 * 2. 在已登记的规则表里匹配（9 条定量规则 / 明确的 no-reaction 判定）；
 *    匹配不到或超出模型边界 → `outside-model`，绝不由现象反推结论；
 * 3. 对匹配到的规则调用注入的 PHREEQC 平衡内核，读取 SELECTED_OUTPUT；
 * 4. 做骨架元素与电荷守恒审计，按规则状态与基准对照给出 `verified` 或 `estimated`。
 *
 * 本文件不直接接触 WASM、文件系统或界面：内核通过 `ChemistryKernel` 注入，
 * 因此同一段计算可以在 Node 验证脚本、测试替身或未来的浏览器 worker 中复现。
 * 不读取任何动画、颜色或界面现象，也不推断速率或时间进程。
 */

import type {
  CalculationConditions,
  CalculationModelContext,
  CalculationResult,
  Confidence,
  ConservationAudit,
  ElementAmount,
  ElementSymbol,
  ResultQuantity,
  SolutionComponent,
  Uncertainty
} from '../domain/contracts.ts'
import { auditConservation, type MaterialPortion } from '../domain/formula.ts'
import type { Citation } from '../domain/provenance.ts'
import { quantity, type Unit } from '../domain/units.ts'
import { buildKernelInput, formatKernelNumber, type NormalizedAddition } from './kernelInput.ts'
import { findExplicitOutside, findNoReaction, findRuleFor } from './rules.ts'
import {
  BOUNDARY_ID,
  BOUNDARY_VERSION,
  DATA_VERSION,
  ENGINE,
  ENGINE_VERSION,
  MAX_ANALYTICAL_IONIC_STRENGTH,
  MAX_PRECIPITATION_REACTANT_MOLALITY,
  MAX_SOLUTES,
  MAX_TOTAL_MOLALITY,
  WATER_MASS_RANGE,
  equilibriumBoundary,
  stage2Reagent,
  stage2Registry,
  stage2Species
} from './stage2Data.ts'
import type { AdditionRequest, CalculationRequest, ChemistryKernel, KernelRun, ReactionRule } from './types.ts'

/** 守恒审计绝对容差（mol）。实测内核输出舍入约 1e-9 mol 量级，留 100 倍余量。 */
export const CONSERVATION_TOLERANCE_MOL = 1e-7

/** pH 的验收对照容差（与阶段 0 基准一致：绝对 0.10）。 */
export const PH_TOLERANCE = 0.1

/** 本版只支持的温度（K）与容差；温度/压力不做外推。 */
export const REFERENCE_TEMPERATURE_K = 298.15
export const REFERENCE_PRESSURE_BAR = 1
const TEMPERATURE_EPSILON_K = 1e-6
const PRESSURE_EPSILON_BAR = 1e-9

const DEFAULT_WATER_MASS_KG = 1

/** 审核通过的定性边界（no-reaction 结论引用它，而不是平衡边界）。 */
const qualitativeBoundary =
  stage2Registry.boundaries.find(boundary => boundary.id === 'v1-qualitative-bench') ?? stage2Registry.boundaries[0]

/** 守恒审计不覆盖 H、O（溶剂水的总量不在账目内；见边界 assumptions）。 */
const AUDIT_EXCLUDED_ELEMENTS: ReadonlySet<string> = new Set(['H', 'O'])

/** SELECTED_OUTPUT 的元素总量列 → 数据层元素符号。 */
const AQ_TOTAL_COLUMNS: readonly { readonly column: string; readonly element: ElementSymbol }[] = [
  { column: 'Na', element: 'Na' },
  { column: 'K', element: 'K' },
  { column: 'Ca', element: 'Ca' },
  { column: 'Cu', element: 'Cu' },
  { column: 'Ba', element: 'Ba' },
  { column: 'Cl', element: 'Cl' },
  { column: 'C', element: 'C' },
  { column: 'S(6)', element: 'S' },
  { column: 'N(-3)', element: 'N' }
]

/** 内核未能返回可用输出（基础设施/协议错误）。不伪造任何结果状态，直接抛出。 */
export class KernelCalculationError extends Error {
  readonly diagnostics: readonly string[]
  constructor(message: string, diagnostics: readonly string[] = []) {
    super(message)
    this.name = 'KernelCalculationError'
    this.diagnostics = diagnostics
  }
}

/** 守恒审计未通过：内部不变量被破坏（例如内核输出被篡改）。不得输出数值结果。 */
export class ConservationAuditError extends Error {
  readonly audit: ConservationAudit
  readonly ruleId: string
  constructor(message: string, ruleId: string, audit: ConservationAudit) {
    super(message)
    this.name = 'ConservationAuditError'
    this.ruleId = ruleId
    this.audit = audit
  }
}

type Row = Record<string, number | string | null>

interface InspectedRequest {
  readonly experimentId: string
  readonly createdAt: string
  readonly aggregated: readonly NormalizedAddition[]
  readonly invalid: readonly string[]
  readonly waterMassKg: number | null
  readonly temperatureK: number | null
  readonly pressureBar: number | null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

// ---------------------------------------------------------------------------
// 1. 输入校验与归一化
// ---------------------------------------------------------------------------

function inspectRequest(request: CalculationRequest): InspectedRequest {
  const experimentId =
    typeof request.experimentId === 'string' && request.experimentId.trim() !== ''
      ? request.experimentId.trim()
      : 'unspecified'
  const createdAt =
    typeof request.createdAt === 'string' && !Number.isNaN(Date.parse(request.createdAt))
      ? request.createdAt
      : new Date().toISOString()

  const invalid: string[] = []
  const amounts = new Map<string, number>()

  const rawAdditions: unknown = request.additions
  if (!Array.isArray(rawAdditions) || rawAdditions.length === 0) {
    invalid.push('additions 必须是非空数组：至少加入一种已登记溶质。')
  } else {
    for (const raw of rawAdditions as readonly AdditionRequest[]) {
      const reagentId = raw && typeof raw.reagentId === 'string' ? raw.reagentId : ''
      const reagent = reagentId !== '' ? stage2Reagent(reagentId) : undefined
      if (!reagent) {
        invalid.push(`未登记的试剂 id：${JSON.stringify(reagentId === '' ? null : reagentId)}。`)
        continue
      }
      if (reagent.kind === 'solvent') {
        invalid.push(`试剂 ${reagentId} 是溶剂，不能作为溶质加入；水量请用 waterMass（kg）指定。`)
        continue
      }
      const amount = raw.amount
      if (
        !amount ||
        typeof amount !== 'object' ||
        amount.unit !== 'mol' ||
        !isFiniteNumber(amount.value) ||
        amount.value <= 0
      ) {
        invalid.push(`试剂 ${reagentId} 的加入量必须是单位为 mol 的正有限数，收到 ${JSON.stringify(amount ?? null)}。`)
        continue
      }
      amounts.set(reagentId, (amounts.get(reagentId) ?? 0) + amount.value)
    }
  }

  let waterMassKg: number | null = DEFAULT_WATER_MASS_KG
  if (request.waterMass !== undefined && request.waterMass !== null) {
    if (request.waterMass.unit !== 'kg' || !isFiniteNumber(request.waterMass.value) || request.waterMass.value <= 0) {
      invalid.push(`水的质量 waterMass 必须是单位为 kg 的正有限数，收到 ${JSON.stringify(request.waterMass)}。`)
      waterMassKg = null
    } else {
      waterMassKg = request.waterMass.value
    }
  }

  let temperatureK: number | null = REFERENCE_TEMPERATURE_K
  if (request.temperature !== undefined && request.temperature !== null) {
    if (
      request.temperature.unit !== 'K' ||
      !isFiniteNumber(request.temperature.value) ||
      request.temperature.value <= 0
    ) {
      invalid.push(`温度 temperature 必须是单位为 K 的正有限数，收到 ${JSON.stringify(request.temperature)}。`)
      temperatureK = null
    } else {
      temperatureK = request.temperature.value
    }
  }

  let pressureBar: number | null = REFERENCE_PRESSURE_BAR
  if (request.pressure !== undefined && request.pressure !== null) {
    if (request.pressure.unit !== 'bar' || !isFiniteNumber(request.pressure.value) || request.pressure.value <= 0) {
      invalid.push(`压力 pressure 必须是单位为 bar 的正有限数，收到 ${JSON.stringify(request.pressure)}。`)
      pressureBar = null
    } else {
      pressureBar = request.pressure.value
    }
  }

  return {
    experimentId,
    createdAt,
    aggregated: [...amounts.entries()].map(([reagentId, amountMol]) => ({ reagentId, amountMol })),
    invalid,
    waterMassKg,
    temperatureK,
    pressureBar
  }
}

/** 分析组分总量（只供复查与 conditions，不表示平衡物种分布）；跳过溶剂水。 */
function buildTotals(aggregated: readonly NormalizedAddition[]): SolutionComponent[] {
  const totals = new Map<string, number>()
  for (const addition of aggregated) {
    const reagent = stage2Reagent(addition.reagentId)
    if (!reagent) continue
    for (const analyte of reagent.analytes) {
      if (analyte.speciesId === 'H2O(l)') continue
      totals.set(analyte.speciesId, (totals.get(analyte.speciesId) ?? 0) + analyte.coefficient * addition.amountMol)
    }
  }
  // 按物种 id 排序：结果的 conditions 不随试剂加入顺序变化，便于逐字段复现与比较。
  return [...totals.entries()]
    .filter(([, amount]) => amount > 0)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([speciesId, amount]) => ({ speciesId, amount: quantity(amount, 'mol') }))
}

function resultId(experimentId: string, aggregated: readonly NormalizedAddition[], fallback: string): string {
  if (aggregated.length === 0) return `calc-${experimentId}-${fallback}`
  const parts = aggregated.map(addition => `${addition.reagentId}-${formatKernelNumber(addition.amountMol)}`)
  return `calc-${experimentId}-${parts.join('_')}`
}

// ---------------------------------------------------------------------------
// 2. 不可用结果（invalid-input / outside-model / no-reaction）
// ---------------------------------------------------------------------------

const EQUILIBRIUM_MODEL: CalculationModelContext = {
  boundaryId: BOUNDARY_ID,
  boundaryVersion: BOUNDARY_VERSION,
  engine: ENGINE,
  engineVersion: ENGINE_VERSION,
  dataVersion: DATA_VERSION
}

const QUALITATIVE_MODEL: CalculationModelContext = {
  boundaryId: qualitativeBoundary.id,
  boundaryVersion: qualitativeBoundary.version,
  engine: 'rule-registry',
  engineVersion: null,
  dataVersion: DATA_VERSION
}

interface UnavailableInput {
  readonly id: string
  readonly experimentId: string
  readonly createdAt: string
  readonly status: 'invalid-input' | 'outside-model'
  readonly summary: string
  readonly model: CalculationModelContext
  readonly conditions: CalculationConditions
  readonly assumptions: readonly string[]
  readonly limitations: readonly string[]
  readonly citations: readonly Citation[]
  readonly diagnostics: readonly string[]
}

function unavailableResult(input: UnavailableInput): CalculationResult {
  return {
    id: input.id,
    experimentId: input.experimentId,
    createdAt: input.createdAt,
    status: input.status,
    summary: input.summary,
    model: input.model,
    conditions: input.conditions,
    quantities: [
      {
        id: 'quantitative-result',
        label: '定量结果',
        value: null,
        evidence: 'unavailable',
        uncertainty: {
          kind: 'not-quantified',
          note: '本状态不给出数值；原因见摘要、假设与限制。'
        },
        basis:
          input.status === 'invalid-input'
            ? '输入校验未通过，未调用 PHREEQC 平衡内核。'
            : '输入超出模型边界或没有已登记规则，未调用 PHREEQC 平衡内核给出数值。',
        citations: []
      }
    ],
    conservation: null,
    assumptions: input.assumptions,
    limitations: input.limitations,
    confidence: null,
    citations: input.citations,
    diagnostics: input.diagnostics
  }
}

function invalidInputResult(
  inspected: InspectedRequest,
  conditions: CalculationConditions,
  reasons: readonly string[]
): CalculationResult {
  return unavailableResult({
    id: resultId(inspected.experimentId, inspected.aggregated, 'invalid-input'),
    experimentId: inspected.experimentId,
    createdAt: inspected.createdAt,
    status: 'invalid-input',
    summary: `输入无效（invalid-input）：${reasons.join(' ')} 未进行任何平衡计算，不给出定量数值。`,
    model: EQUILIBRIUM_MODEL,
    conditions,
    assumptions: ['未调用 PHREEQC 平衡内核；conditions 只记录可解析的输入，无效项以默认值占位或省略（见诊断）。'],
    limitations: [
      ...reasons,
      '本结果不包含任何定量数值或“不反应”结论；请修正输入后重新计算。',
      `模型边界 ${BOUNDARY_ID} v${BOUNDARY_VERSION}：只接受已登记的试剂 id、mol 为单位的正加入量、kg 为单位的正水质量、K 为单位的正温度与 bar 为单位的正压力。`
    ],
    citations: [],
    diagnostics: [`invalid-input: ${reasons.length} 项`, ...reasons, 'kernel: not invoked']
  })
}

function outsideModelResult(
  inspected: InspectedRequest,
  conditions: CalculationConditions,
  reasons: readonly string[],
  options: { readonly tag?: string; readonly citations?: readonly Citation[] } = {}
): CalculationResult {
  return unavailableResult({
    id: resultId(inspected.experimentId, inspected.aggregated, options.tag ?? 'outside-model'),
    experimentId: inspected.experimentId,
    createdAt: inspected.createdAt,
    status: 'outside-model',
    summary: `超出模型范围（outside-model）：${reasons.join(' ')} 本结果不给出定量数值，也不能据此断言“不反应”。`,
    model: EQUILIBRIUM_MODEL,
    conditions,
    assumptions: [
      '本结果只说明输入不在本版模型覆盖范围内，不包含任何定量数值或“不反应”结论。',
      '未调用 PHREEQC 平衡内核给出数值。'
    ],
    limitations: [
      ...reasons,
      `模型边界 ${BOUNDARY_ID} v${BOUNDARY_VERSION}：只覆盖规则表登记的 9 条定量反应以及明确的 no-reaction 判定；未登记的组合一律返回 outside-model。`,
      '本版只支持 25 °C（298.15 K）、1 bar、水量 0.01–5 kg、溶质不超过 2 种、总质量摩尔浓度 ≤ 0.5 mol/kg 水；不做温度/压力外推。'
    ],
    citations: options.citations ?? equilibriumBoundary.citations,
    diagnostics: [`outside-model: ${reasons.length} 项`, ...reasons, 'kernel: not invoked']
  })
}

// ---------------------------------------------------------------------------
// 3. 规则输出：读取 SELECTED_OUTPUT 的辅助读取器
// ---------------------------------------------------------------------------

function readColumn(row: Row, key: string): number {
  const raw = row[key]
  let value: number | undefined
  if (typeof raw === 'number') value = raw
  else if (typeof raw === 'string' && raw.trim() !== '') value = Number(raw)
  if (value === undefined || !Number.isFinite(value)) {
    throw new KernelCalculationError(`PHREEQC 输出缺少数值列或列值无效：${key}`, [
      `available columns: ${Object.keys(row).join(', ')}`
    ])
  }
  return value
}

interface Reads {
  readonly massH2O: number
  readonly amounts: ReadonlyMap<string, number>
  ph(): number
  molality(species: string): number
  /** 水相某物种的物质的量（mol）= 质量摩尔浓度 × 实际水质量。 */
  aq(species: string): number
  /** 水相元素总量的物质的量（mol）= totals 列 × 实际水质量。 */
  totalAq(column: string): number
  /** 平衡固相的物质的量（mol）。 */
  phase(name: string): number
  /** 气相某气体的物质的量（mol）。 */
  gas(name: string): number
}

function readsFor(row: Row, massH2O: number, amounts: ReadonlyMap<string, number>): Reads {
  return {
    massH2O,
    amounts,
    ph: () => readColumn(row, 'pH'),
    molality: species => readColumn(row, `m_${species}(mol/kgw)`),
    aq: species => readColumn(row, `m_${species}(mol/kgw)`) * massH2O,
    totalAq: column => readColumn(row, `${column}(mol/kgw)`) * massH2O,
    phase: name => readColumn(row, name),
    gas: name => readColumn(row, `g_${name}`)
  }
}

interface QuantityDraft {
  readonly id: string
  readonly label: string
  readonly value: number
  readonly unit: Unit
  readonly basis: string
}

function aqDraft(id: string, label: string, molecule: string, species: string, reads: Reads): QuantityDraft {
  return {
    id,
    label,
    value: reads.aq(species),
    unit: 'mol',
    basis: `水相 n(${molecule}) = SELECTED_OUTPUT 的 m_${species}(mol/kgw) 列 × mass_H2O 列`
  }
}

function phaseDraft(id: string, label: string, solid: string, phase: string, reads: Reads): QuantityDraft {
  return {
    id,
    label,
    value: reads.phase(phase),
    unit: 'mol',
    basis: `平衡固相 ${solid}（PHREEQC 相名 ${phase}）= SELECTED_OUTPUT 的 ${phase} 列；EQUILIBRIUM_PHASES 初始 0 mol、只允许生成`
  }
}

function phDraft(reads: Reads): QuantityDraft {
  return {
    id: 'ph',
    label: 'pH',
    value: reads.ph(),
    unit: '1',
    basis: 'pH = −log₁₀ a(H⁺)，直接读取 SELECTED_OUTPUT 的 pH 列（Davies 活度系数）'
  }
}

function amountOf(reads: Reads, reagentId: string): number {
  return reads.amounts.get(reagentId) ?? 0
}

/** 每条规则的输出量清单（显式、可核对；顺序固定）。 */
function draftQuantities(rule: ReactionRule, reads: Reads): QuantityDraft[] {
  const ph = phDraft(reads)
  switch (rule.id) {
    case 'neutralization-hcl-naoh':
    case 'neutralization-hcl-koh': {
      const baseId = rule.id === 'neutralization-hcl-naoh' ? 'naoh' : 'koh'
      const baseName = baseId === 'naoh' ? 'NaOH' : 'KOH'
      const acid = amountOf(reads, 'hcl')
      const base = amountOf(reads, baseId)
      return [
        ph,
        {
          id: 'excess-strong-acid',
          label: '过量强酸（按投料计量）',
          value: Math.max(0, acid - base),
          unit: 'mol',
          basis: `按投料物质的量计算：max(0, n(HCl) − n(${baseName}))；强酸强碱按 1:1 中和，不来自内核列`
        },
        {
          id: 'excess-strong-base',
          label: '过量强碱（按投料计量）',
          value: Math.max(0, base - acid),
          unit: 'mol',
          basis: `按投料物质的量计算：max(0, n(${baseName}) − n(HCl))；不来自内核列`
        },
        aqDraft('h-plus-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads),
        aqDraft('oh-minus-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads)
      ]
    }
    case 'neutralization-nh4cl-naoh': {
      const nh4cl = amountOf(reads, 'nh4cl')
      const nh4Aq = reads.aq('NH4+')
      return [
        ph,
        aqDraft('ammonium-aq', '水相 n(NH₄⁺)', 'NH₄⁺', 'NH4+', reads),
        aqDraft('ammonia-aq', '水相 n(NH₃)', 'NH₃', 'NH3', reads),
        aqDraft('hydroxide-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads),
        aqDraft('hydrogen-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads),
        {
          id: 'ammonium-consumed',
          label: '已转化的 NH₄⁺',
          value: Math.max(0, nh4cl - nh4Aq),
          unit: 'mol',
          basis:
            'n(投料 NH₄Cl) − 水相 n(NH₄⁺)；水相 n(NH₄⁺) = m_NH4+(mol/kgw) × mass_H2O。按氮元素 N(−3) 守恒，包含转化为 NH₃ 的部分'
        }
      ]
    }
    case 'gas-hcl-na2co3':
    case 'gas-hcl-nahco3': {
      return [
        ph,
        {
          id: 'co2-gas',
          label: '气相 n(CO₂)',
          value: reads.gas('CO2(g)'),
          unit: 'mol',
          basis: '气相 CO₂ 的物质的量 = SELECTED_OUTPUT 的 g_CO2(g) 列（1.000 L 定容顶空，初始 0 mol，25 °C）'
        },
        aqDraft('co2-aq', '水相 n(CO₂(aq))', 'CO₂(aq)', 'CO2', reads),
        aqDraft('bicarbonate-aq', '水相 n(HCO₃⁻)', 'HCO₃⁻', 'HCO3-', reads),
        aqDraft('carbonate-aq', '水相 n(CO₃²⁻)', 'CO₃²⁻', 'CO3-2', reads),
        aqDraft('hydrogen-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads),
        aqDraft('hydroxide-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads)
      ]
    }
    case 'precipitation-bacl2-h2so4': {
      return [
        ph,
        phaseDraft('barium-sulfate-solid', '生成 n(BaSO₄(s))', 'BaSO₄(s)', 'Barite', reads),
        {
          id: 'barium-aq',
          label: '水相总 n(Ba)',
          value: reads.totalAq('Ba'),
          unit: 'mol',
          basis: '水相总钡 = SELECTED_OUTPUT 的 Ba(mol/kgw) 列 × mass_H2O 列（含游离 Ba²⁺ 与内核已含的络合物）'
        },
        aqDraft('sulfate-aq', '水相 n(SO₄²⁻)', 'SO₄²⁻', 'SO4-2', reads),
        aqDraft('bisulfate-aq', '水相 n(HSO₄⁻)', 'HSO₄⁻', 'HSO4-', reads),
        aqDraft('hydrogen-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads),
        aqDraft('hydroxide-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads)
      ]
    }
    case 'hydrolysis-nh4cl': {
      const added = amountOf(reads, 'nh4cl')
      const nh3 = reads.aq('NH3')
      return [
        ph,
        aqDraft('ammonium-aq', '水相 n(NH₄⁺)', 'NH₄⁺', 'NH4+', reads),
        aqDraft('ammonia-aq', '水相 n(NH₃)', 'NH₃', 'NH3', reads),
        aqDraft('hydrogen-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads),
        aqDraft('hydroxide-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads),
        {
          id: 'hydrolyzed-fraction',
          label: 'NH₄⁺ 水解分数',
          value: added > 0 ? nh3 / added : 0,
          unit: '1',
          basis: '水解分数 = 水相 n(NH₃) / n(投料 NH₄Cl)；水相 n(NH₃) = m_NH3(mol/kgw) × mass_H2O'
        }
      ]
    }
    case 'hydrolysis-na2co3': {
      const added = amountOf(reads, 'na2co3')
      const bicarbonate = reads.aq('HCO3-')
      const dissolvedCo2 = reads.aq('CO2')
      return [
        ph,
        aqDraft('carbonate-aq', '水相 n(CO₃²⁻)', 'CO₃²⁻', 'CO3-2', reads),
        aqDraft('bicarbonate-aq', '水相 n(HCO₃⁻)', 'HCO₃⁻', 'HCO3-', reads),
        aqDraft('co2-aq', '水相 n(CO₂(aq))', 'CO₂(aq)', 'CO2', reads),
        aqDraft('hydroxide-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads),
        aqDraft('hydrogen-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads),
        {
          id: 'hydrolyzed-fraction',
          label: '已质子化的碳酸根分数',
          value: added > 0 ? (bicarbonate + dissolvedCo2) / added : 0,
          unit: '1',
          basis: '已质子化分数 = (水相 n(HCO₃⁻) + n(CO₂(aq))) / n(投料 Na₂CO₃)；各水相量由对应 m_ 列 × mass_H2O 得到'
        }
      ]
    }
    case 'precipitation-cacl2-na2co3': {
      return [
        ph,
        phaseDraft('calcium-carbonate-solid', '生成 n(CaCO₃(s))', 'CaCO₃(s)', 'Calcite', reads),
        {
          id: 'calcium-aq',
          label: '水相总 n(Ca)',
          value: reads.totalAq('Ca'),
          unit: 'mol',
          basis: '水相总钙 = SELECTED_OUTPUT 的 Ca(mol/kgw) 列 × mass_H2O 列（含游离 Ca²⁺ 与内核已含的络合物）'
        },
        aqDraft('carbonate-aq', '水相 n(CO₃²⁻)', 'CO₃²⁻', 'CO3-2', reads),
        aqDraft('bicarbonate-aq', '水相 n(HCO₃⁻)', 'HCO₃⁻', 'HCO3-', reads),
        aqDraft('co2-aq', '水相 n(CO₂(aq))', 'CO₂(aq)', 'CO2', reads),
        aqDraft('hydroxide-aq', '水相 n(OH⁻)', 'OH⁻', 'OH-', reads),
        aqDraft('hydrogen-aq', '水相 n(H⁺)', 'H⁺', 'H+', reads)
      ]
    }
    default:
      throw new KernelCalculationError(`规则 ${rule.id} 没有登记任何输出量清单，不能生成定量结果。`)
  }
}

function formatPH(value: number): string {
  return value.toFixed(2)
}

function formatMol(value: number): string {
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs >= 1e-3) return Number(value.toPrecision(4)).toString()
  return value.toExponential(2)
}

function summarize(
  rule: ReactionRule,
  status: 'verified' | 'estimated',
  confidence: Confidence,
  drafts: readonly QuantityDraft[],
  auditPasses: boolean
): string {
  const value = (id: string): number => drafts.find(draft => draft.id === id)?.value ?? 0
  let detail: string
  switch (rule.id) {
    case 'neutralization-hcl-naoh':
    case 'neutralization-hcl-koh': {
      const excessAcid = value('excess-strong-acid')
      const excessBase = value('excess-strong-base')
      const excess =
        excessAcid > 0
          ? `HCl 过量约 ${formatMol(excessAcid)} mol`
          : excessBase > 0
            ? `碱过量约 ${formatMol(excessBase)} mol`
            : '两种反应物投料等物质的量（按 1:1 恰好完全中和）'
      detail = `${excess}；水相 n(H⁺) = ${formatMol(value('h-plus-aq'))} mol、n(OH⁻) = ${formatMol(value('oh-minus-aq'))} mol`
      break
    }
    case 'neutralization-nh4cl-naoh': {
      detail = `水相 n(NH₄⁺) = ${formatMol(value('ammonium-aq'))} mol、n(NH₃) = ${formatMol(value('ammonia-aq'))} mol、已转化的 NH₄⁺ = ${formatMol(value('ammonium-consumed'))} mol、n(OH⁻) = ${formatMol(value('hydroxide-aq'))} mol`
      break
    }
    case 'gas-hcl-na2co3':
    case 'gas-hcl-nahco3': {
      detail = `气相 n(CO₂) = ${formatMol(value('co2-gas'))} mol、水相 n(CO₂(aq)) = ${formatMol(value('co2-aq'))} mol、n(HCO₃⁻) = ${formatMol(value('bicarbonate-aq'))} mol、n(CO₃²⁻) = ${formatMol(value('carbonate-aq'))} mol`
      break
    }
    case 'precipitation-bacl2-h2so4': {
      detail = `生成 BaSO₄(s) = ${formatMol(value('barium-sulfate-solid'))} mol、水相总 Ba = ${formatMol(value('barium-aq'))} mol、游离 SO₄²⁻ = ${formatMol(value('sulfate-aq'))} mol、HSO₄⁻ = ${formatMol(value('bisulfate-aq'))} mol`
      break
    }
    case 'hydrolysis-nh4cl': {
      detail = `水相 n(NH₃) = ${formatMol(value('ammonia-aq'))} mol、n(NH₄⁺) = ${formatMol(value('ammonium-aq'))} mol、水解分数 = ${formatMol(value('hydrolyzed-fraction'))}`
      break
    }
    case 'hydrolysis-na2co3': {
      detail = `水相 n(OH⁻) = ${formatMol(value('hydroxide-aq'))} mol、n(HCO₃⁻) = ${formatMol(value('bicarbonate-aq'))} mol、n(CO₃²⁻) = ${formatMol(value('carbonate-aq'))} mol、已质子化分数 = ${formatMol(value('hydrolyzed-fraction'))}`
      break
    }
    case 'precipitation-cacl2-na2co3': {
      detail = `生成 CaCO₃(s) = ${formatMol(value('calcium-carbonate-solid'))} mol、水相总 Ca = ${formatMol(value('calcium-aq'))} mol、n(CO₃²⁻) = ${formatMol(value('carbonate-aq'))} mol、n(HCO₃⁻) = ${formatMol(value('bicarbonate-aq'))} mol`
      break
    }
    default:
      detail = ''
  }
  const head =
    status === 'verified'
      ? '已核验（verified）'
      : `估算（estimated，${confidence === 'high' ? '高' : confidence === 'medium' ? '中等' : '低'}可信度）`
  const auditText = auditPasses
    ? `守恒审计通过（骨架元素与净电荷，绝对容差 ${CONSERVATION_TOLERANCE_MOL} mol）。`
    : '守恒审计未通过（不应出现：本结果不会以数值形式输出）。'
  return `${head}：${rule.summary} 25 °C、1 bar 平衡计算结果：pH = ${formatPH(value('ph'))}；${detail}。${auditText}`
}

function toResultQuantities(
  rule: ReactionRule,
  status: 'verified' | 'estimated',
  drafts: readonly QuantityDraft[]
): ResultQuantity[] {
  return drafts.map(draft => {
    const evidence: 'computed' | 'estimated' = status === 'verified' ? 'computed' : 'estimated'
    let uncertainty: Uncertainty
    if (status === 'verified' && draft.id === 'ph') {
      uncertainty = { kind: 'tolerance', tolerance: quantity(PH_TOLERANCE, '1') }
    } else if (status === 'verified') {
      uncertainty = {
        kind: 'not-quantified',
        note: '模型计算值，非实验测量；与基准对照的相对 5% 验收容差只用于验收，不作为实验不确定度。'
      }
    } else {
      uncertainty = {
        kind: 'not-quantified',
        note: '估算值：数据/基准覆盖不足，未给定量不确定度；须连同假设、限制与可信度一起使用。'
      }
    }
    const prefix =
      status === 'verified'
        ? `PHREEQC ${ENGINE_VERSION} / phreeqc.dat 平衡计算（规则 ${rule.id}；25 °C、1 bar）；`
        : `估算（规则 ${rule.id}；${rule.confidence ?? 'medium'} 可信度）：PHREEQC ${ENGINE_VERSION} / phreeqc.dat 平衡计算，规则数据/基准覆盖不足；`
    const phNote =
      status === 'verified' && draft.id === 'ph'
        ? '；不确定度以与阶段 0 参考模型/基准的验收容差（绝对 0.10 pH）表示，不是实验测量误差'
        : ''
    return {
      id: draft.id,
      label: draft.label,
      value: quantity(draft.value, draft.unit),
      evidence,
      uncertainty,
      basis: `${prefix}${draft.basis}${phNote}`,
      citations: rule.citations,
      unit: draft.unit
    }
  })
}

// ---------------------------------------------------------------------------
// 4. 守恒审计
// ---------------------------------------------------------------------------

function skeletonOf(composition: readonly ElementAmount[]): ElementAmount[] {
  return composition.filter(item => !AUDIT_EXCLUDED_ELEMENTS.has(item.element))
}

function buildConservationAudit(
  row: Row,
  massH2O: number,
  aggregated: readonly NormalizedAddition[]
): ConservationAudit {
  const before: MaterialPortion[] = aggregated.map(addition => {
    const reagent = stage2Reagent(addition.reagentId)
    if (!reagent) {
      throw new KernelCalculationError(`内部错误：规则匹配到的试剂 ${addition.reagentId} 不在阶段 2 注册表中。`)
    }
    return {
      composition: skeletonOf(reagent.composition),
      charge: 0,
      amount: quantity(addition.amountMol, 'mol')
    }
  })

  const after: MaterialPortion[] = []
  for (const { column, element } of AQ_TOTAL_COLUMNS) {
    const amountMol = readColumn(row, `${column}(mol/kgw)`) * massH2O
    if (Math.abs(amountMol) > 0) {
      after.push({ composition: [{ element, count: 1 }], charge: 0, amount: quantity(amountMol, 'mol') })
    }
  }
  const barite = readColumn(row, 'Barite')
  if (barite > 0) {
    after.push({
      composition: [
        { element: 'Ba', count: 1 },
        { element: 'S', count: 1 }
      ],
      charge: 0,
      amount: quantity(barite, 'mol')
    })
  }
  const calcite = readColumn(row, 'Calcite')
  if (calcite > 0) {
    after.push({
      composition: [
        { element: 'Ca', count: 1 },
        { element: 'C', count: 1 }
      ],
      charge: 0,
      amount: quantity(calcite, 'mol')
    })
  }
  const gasCO2 = readColumn(row, 'g_CO2(g)')
  if (gasCO2 > 0) {
    after.push({ composition: [{ element: 'C', count: 1 }], charge: 0, amount: quantity(gasCO2, 'mol') })
  }
  // after 侧电荷：内核电荷平衡残差 charge(eq)（eq/kg 水）× 实际水质量。
  // before 侧全部是电中性试剂，净电荷为 0。
  const residualChargeMol = readColumn(row, 'charge(eq)') * massH2O
  after.push({ composition: [], charge: 1, amount: quantity(residualChargeMol, 'mol') })

  return auditConservation(before, after, CONSERVATION_TOLERANCE_MOL)
}

// ---------------------------------------------------------------------------
// 5. 主入口
// ---------------------------------------------------------------------------

/**
 * 计算一次试剂加入的平衡结果。
 *
 * @param request 已登记试剂与物质的量、可选水量/温度/压力
 * @param kernel  注入的平衡内核（Node 验证用 PHREEQC WASM 适配器；测试可用替身）
 * @throws KernelCalculationError 内核失败、输出缺列或内部规则/输出清单不一致（不伪造状态）
 * @throws ConservationAuditError 守恒审计未通过（不会输出 verified / estimated 数值）
 */
export async function calculate(request: CalculationRequest, kernel: ChemistryKernel): Promise<CalculationResult> {
  const inspected = inspectRequest(request)
  const { experimentId, createdAt, aggregated, invalid } = inspected
  const waterMassKg = inspected.waterMassKg
  const temperatureK = inspected.temperatureK
  const pressureBar = inspected.pressureBar

  const conditions: CalculationConditions = {
    temperature: quantity(temperatureK ?? REFERENCE_TEMPERATURE_K, 'K'),
    pressure: quantity(pressureBar ?? REFERENCE_PRESSURE_BAR, 'bar'),
    waterMass: waterMassKg === null ? null : quantity(waterMassKg, 'kg'),
    totals: buildTotals(aggregated)
  }

  // (1) 输入不合法：不调用内核。
  if (invalid.length > 0) return invalidInputResult(inspected, conditions, invalid)

  // 到这里输入数值都合法：waterMassKg / temperatureK / pressureBar 均非 null。
  const waterKg = waterMassKg as number
  const temperatureValue = temperatureK as number
  const pressureValue = pressureBar as number

  // (2) 条件/规模边界（outside-model）。
  const outsideReasons: string[] = []
  if (Math.abs(temperatureValue - REFERENCE_TEMPERATURE_K) > TEMPERATURE_EPSILON_K) {
    outsideReasons.push(
      `温度 ${temperatureValue} K 不在本版模型范围：只支持 25 °C（298.15 K），不做温度外推或温度相关数据插值。`
    )
  }
  if (Math.abs(pressureValue - REFERENCE_PRESSURE_BAR) > PRESSURE_EPSILON_BAR) {
    outsideReasons.push(`压力 ${pressureValue} bar 不在本版模型范围：只支持 1 bar，不做压力外推。`)
  }
  if (waterKg < WATER_MASS_RANGE.min.value || waterKg > WATER_MASS_RANGE.max.value) {
    outsideReasons.push(
      `水的质量 ${waterKg} kg 超出模型范围 ${WATER_MASS_RANGE.min.value}–${WATER_MASS_RANGE.max.value} kg。`
    )
  }
  if (aggregated.length > MAX_SOLUTES) {
    outsideReasons.push(`溶质种类 ${aggregated.length} 种超过本版上限 ${MAX_SOLUTES} 种（同一试剂多次加入先合并）。`)
  }
  const totalMol = aggregated.reduce((sum, addition) => sum + addition.amountMol, 0)
  const totalMolality = totalMol / waterKg
  if (totalMolality > MAX_TOTAL_MOLALITY) {
    outsideReasons.push(
      `总试剂质量摩尔浓度 ${formatMol(totalMolality)} mol/kg 水超过上限 ${MAX_TOTAL_MOLALITY} mol/kg 水。`
    )
  }
  if (outsideReasons.length > 0) return outsideModelResult(inspected, conditions, outsideReasons)

  const reagentIds = aggregated.map(addition => addition.reagentId)
  const rule = findRuleFor(reagentIds)

  if (rule) {
    // 规则特定的浓度边界。
    if (rule.family === 'precipitation') {
      for (const addition of aggregated) {
        const molality = addition.amountMol / waterKg
        if (molality > MAX_PRECIPITATION_REACTANT_MOLALITY) {
          outsideReasons.push(
            `沉淀规则 ${rule.id} 要求每种反应物的质量摩尔浓度 ≤ ${MAX_PRECIPITATION_REACTANT_MOLALITY} mol/kg 水；${addition.reagentId} 为 ${formatMol(molality)} mol/kg 水。`
          )
        }
      }
    } else {
      // 非沉淀规则：按分析组分估算离子强度 I = 0.5·Σ(c_i·z_i²)。
      let ionicStrength = 0
      for (const addition of aggregated) {
        const reagent = stage2Reagent(addition.reagentId)
        if (!reagent) continue
        const molality = addition.amountMol / waterKg
        for (const analyte of reagent.analytes) {
          if (analyte.speciesId === 'H2O(l)') continue
          const species = stage2Species(analyte.speciesId)
          if (!species) continue
          ionicStrength += 0.5 * molality * analyte.coefficient * species.charge * species.charge
        }
      }
      if (ionicStrength > MAX_ANALYTICAL_IONIC_STRENGTH) {
        outsideReasons.push(
          `按分析组分估算的离子强度 I = ${formatMol(ionicStrength)} mol/kg 水超过非沉淀规则上限 ${MAX_ANALYTICAL_IONIC_STRENGTH} mol/kg 水。`
        )
      }
    }
    if (outsideReasons.length > 0) return outsideModelResult(inspected, conditions, outsideReasons)

    // (3) 构建输入并调用注入的内核。
    let built: ReturnType<typeof buildKernelInput>
    try {
      built = buildKernelInput(rule, aggregated, waterKg)
    } catch (error) {
      outsideReasons.push(
        `规则 ${rule.id} 的分析组分无法映射到 PHREEQC 主组分：${error instanceof Error ? error.message : String(error)}`
      )
      return outsideModelResult(inspected, conditions, outsideReasons)
    }

    let run: KernelRun | undefined
    try {
      run = await kernel.run(built.input)
    } catch (error) {
      throw new KernelCalculationError(
        `PHREEQC 内核调用抛出异常（规则 ${rule.id}）：${error instanceof Error ? error.message : String(error)}`,
        runDiagnostics(undefined, built.input)
      )
    }
    if (!run.ok || !run.finalRow) {
      throw new KernelCalculationError(
        `PHREEQC 内核未给出可用的最终结果（规则 ${rule.id}）：${run.errorMessage ?? '未提供错误信息'}`,
        runDiagnostics(run, built.input)
      )
    }

    const row: Row = run.finalRow
    const massH2O = readColumn(row, 'mass_H2O')
    if (!(massH2O > 0)) {
      throw new KernelCalculationError(`PHREEQC 输出的 mass_H2O 不是正数：${massH2O}`, runDiagnostics(run, built.input))
    }

    // (4) 守恒审计：未通过则不输出任何数值结果。
    const audit = buildConservationAudit(row, massH2O, aggregated)
    if (!audit.passes) {
      throw new ConservationAuditError(
        `规则 ${rule.id} 的守恒审计未通过（容差 ${CONSERVATION_TOLERANCE_MOL} mol）；不得输出定量结果。`,
        rule.id,
        audit
      )
    }

    const amounts = new Map(aggregated.map(addition => [addition.reagentId, addition.amountMol]))
    const reads = readsFor(row, massH2O, amounts)
    const drafts = draftQuantities(rule, reads)
    for (const draft of drafts) {
      if (!Number.isFinite(draft.value)) {
        throw new KernelCalculationError(`规则 ${rule.id} 的输出量 ${draft.id} 不是有限数：${draft.value}`)
      }
    }

    const status = rule.status
    const confidence: Confidence = status === 'estimated' ? (rule.confidence ?? 'medium') : (rule.confidence ?? 'high')
    const quantitative = 'quantitativePrediction' in equilibriumBoundary && equilibriumBoundary.quantitativePrediction
    if (!quantitative) {
      throw new KernelCalculationError(
        '模型边界 v1-equilibrium-0.7.0 未声明 quantitativePrediction=true，不能输出定量结果。'
      )
    }

    const maxElementDelta = audit.elements.reduce(
      (max, entry) => Math.max(max, Math.abs(entry.after.value - entry.before.value)),
      0
    )
    const assumptions = [
      ...rule.assumptions,
      '守恒审计口径：before 为加入的试剂（按化学式，仅骨架元素、净电荷为 0）；after 为水相元素总量（内核 totals 列 × 实际水质量）+ 生成的固相 + 气相 CO₂；after 侧电荷取内核电荷平衡残差 charge(eq) × 实际水质量；H、O 不列入审计。',
      `模型上下文：边界 ${BOUNDARY_ID} v${BOUNDARY_VERSION}；数据版本 ${DATA_VERSION}；内核 ${ENGINE} ${ENGINE_VERSION}（phreeqc.dat）。`
    ]
    if (status === 'estimated') {
      assumptions.push(
        `估算等级说明：规则 ${rule.id} 的数据/基准覆盖不足（见规则 assumptions 与 docs/DATA_SOURCES.md 的常数差异说明），因此整体证据类型标为 estimated，可信度 ${confidence}。`
      )
    }
    const limitations = [...rule.limitations]
    if (status === 'estimated') {
      limitations.push('估算结果不得当作已核验基准；使用或展示时必须同时给出假设、适用范围与可信度。')
    }

    const diagnostics = [
      ...runDiagnostics(run, built.input),
      `rule: ${rule.id} (${status})`,
      `mass_H2O/kg: ${massH2O}`,
      `charge(eq): ${String(row['charge(eq)'])}`,
      `conservation: pass; max |Δelement| = ${maxElementDelta.toExponential(2)} mol; tolerance = ${CONSERVATION_TOLERANCE_MOL} mol`
    ]

    return {
      id: resultId(experimentId, aggregated, 'rule'),
      experimentId,
      createdAt,
      status,
      summary: summarize(rule, status, confidence, drafts, audit.passes),
      model: EQUILIBRIUM_MODEL,
      conditions,
      quantities: toResultQuantities(rule, status, drafts),
      conservation: audit,
      assumptions,
      limitations,
      confidence,
      citations: rule.citations,
      diagnostics
    }
  }

  // (5) 没有定量规则：明确的 no-reaction 判定 → no-reaction；其余 → outside-model。
  if (aggregated.length <= 2) {
    const noReaction = findNoReaction(reagentIds)
    if (noReaction) {
      return {
        id: resultId(experimentId, aggregated, 'no-reaction'),
        experimentId,
        createdAt,
        status: 'no-reaction',
        summary: `未观察到已登记的可观察反应（no-reaction）：${noReaction.reason} 本判定不给出 pH、物质的量等定量数值。`,
        model: QUALITATIVE_MODEL,
        conditions,
        quantities: [],
        conservation: null,
        assumptions: noReaction.assumptions,
        limitations: noReaction.limitations,
        confidence: null,
        citations: noReaction.citations,
        diagnostics: [
          `rule: none (no-reaction)`,
          `reagents: ${reagentIds.join(', ')}`,
          'kernel: not invoked（no-reaction 是已登记的定性判定，不做平衡计算）'
        ]
      }
    }
  }

  const explicit = findExplicitOutside(reagentIds)
  if (explicit) {
    return outsideModelResult(inspected, conditions, [explicit], { tag: 'explicit-outside' })
  }
  return outsideModelResult(inspected, conditions, [
    `试剂组合 ${reagentIds.join(' + ')} 没有已登记的定量规则或 no-reaction 判定，超出本版模型范围；未登记的组合不能断言“不反应”。`
  ])
}

function runDiagnostics(run: KernelRun | undefined, input: string): string[] {
  const lines: string[] = []
  if (run) {
    lines.push(`kernel: ok=${run.ok}${run.errorMessage ? `; error=${run.errorMessage}` : ''}`)
    for (const item of run.diagnostics) lines.push(`kernel diagnostic: ${item}`)
  }
  lines.push('PHREEQC input:')
  for (const line of input.split('\n')) {
    if (line !== '') lines.push(`  ${line}`)
  }
  return lines
}
