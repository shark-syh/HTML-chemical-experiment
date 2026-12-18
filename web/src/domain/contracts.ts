/**
 * 阶段 1 的领域契约：试剂、物种、常数、基准、实验记录与计算结果的类型。
 *
 * 这些类型描述“应该记录什么”，不包含任何化学计算。阶段 2 才在实验台之外实现
 * 反应规则、可复现计算与守恒审计；阶段 3 才把计算结果接入界面。当前 `web/src`
 * 的主实验台（catalog.ts / lab.ts / phenomena.ts）完全不依赖本文件。
 *
 * 几条贯穿全层的规则：
 * 1. 数值一律用 `Quantity`（见 units.ts）携带单位；数据层内部用 canonicalUnits。
 * 2. 每条数据带来源引用与 `VerificationStatus`。`verified` 仅表示“身份/数值/安全信息
 *    已按登记来源核对”，不代表已获教师复核或已接入定量模型。
 * 3. 计算结果必须带 `ResultStatus`；`estimated` 必须带假设、适用范围与可信度；
 *    超出模型范围或输入无效时不得给出伪造的定量数值。
 */

import type { Citation, SourceRecord } from './provenance.ts'
import type { Quantity, QuantityRange, Unit } from './units.ts'

// ---------------------------------------------------------------------------
// 基本化学构件
// ---------------------------------------------------------------------------

/** 本数据层已登记原子量的元素；公式里出现其他元素将被校验器拒绝。 */
export type ElementSymbol = 'H' | 'C' | 'N' | 'O' | 'Na' | 'Cl' | 'K' | 'Ca' | 'Cu' | 'Ag' | 'S' | 'Ba'

export type Phase = 'aq' | 'l' | 's' | 'g'

export interface ElementAmount {
  readonly element: ElementSymbol
  /** 每个化学式单位中的原子数（正整数）。 */
  readonly count: number
}

export interface ElementRecord {
  readonly symbol: ElementSymbol
  readonly name: string
  readonly atomicWeight: Quantity<'g/mol'>
  readonly dataStatus: VerificationStatus
  readonly citations: readonly Citation[]
  readonly note: string
}

/**
 * 数据本身的核验状态（不是计算结果的状态）：
 * - `verified`：身份、化学式、组成与数值已对照登记的来源核对，且来源许可/引用方式明确；
 * - `needs-review`：仍缺一手来源、存在相互冲突的数值或授权不清，不得在界面标为“已核验”。
 */
export type VerificationStatus = 'verified' | 'needs-review'

/** 计算结果的状态（阶段 2 起使用）：
 * - `verified`：在模型边界内、有可靠规则/数据覆盖、守恒审计通过；
 * - `estimated`：可给出候选估算，但必须带估算标签、假设、适用范围与可信度；
 * - `no-reaction`：按已核验规则判断在给定条件下不发生可观察反应；
 * - `outside-model`：物质、条件或反应类型超出模型边界，不得输出定量结果；
 * - `invalid-input`：输入不满足约束（用量、浓度、温度等），不得输出定量结果。
 */
export type ResultStatus = 'verified' | 'estimated' | 'no-reaction' | 'outside-model' | 'invalid-input'

export type Confidence = 'high' | 'medium' | 'low'

export type Uncertainty =
  | { readonly kind: 'tolerance'; readonly tolerance: Quantity }
  | { readonly kind: 'interval'; readonly min: Quantity; readonly max: Quantity }
  | { readonly kind: 'not-quantified'; readonly note: string }

// ---------------------------------------------------------------------------
// 物种与试剂
// ---------------------------------------------------------------------------

export interface SpeciesRecord {
  readonly id: string
  readonly name: string
  /** 不含电荷的 ASCII 化学式，例如 `SO4`、`CH3COOH`、`Cu(OH)2`；电荷见 `charge`。 */
  readonly formula: string
  /** 用于界面展示的化学式，例如 `SO₄²⁻`。 */
  readonly displayFormula: string
  readonly phase: Phase
  /** 净电荷，以基本电荷为单位（整数）。 */
  readonly charge: number
  readonly composition: readonly ElementAmount[]
  readonly molarMass: Quantity<'g/mol'>
  readonly dataStatus: VerificationStatus
  readonly citations: readonly Citation[]
  readonly note: string
}

export type ReagentKind = 'aqueous-solution' | 'solvent'

/** 安全信息只针对虚拟实验场景，不替代真实实验室的风险评估。 */
export interface SafetyInfo {
  readonly summary: string
  readonly precautions: readonly string[]
  readonly citations: readonly Citation[]
  /** 直接核对安全原始/官方材料的复核日期；不是教师或机构审核。 */
  readonly reviewedOn: string
  /** 本次直接核对覆盖的来源、物质形态与其局限；须与安全摘要一起展示。 */
  readonly reviewScope: string
}

/** 分析组分：试剂按化学式完全电离/分散时对应的物种与系数（不是平衡物种分布）。 */
export interface Analyte {
  readonly speciesId: string
  readonly coefficient: number
}

export interface ReagentRecord {
  readonly id: string
  readonly name: string
  readonly formula: string
  readonly displayFormula: string
  readonly kind: ReagentKind
  readonly phase: Phase
  readonly composition: readonly ElementAmount[]
  readonly molarMass: Quantity<'g/mol'>
  /** 分析组分；其元素总量与净电荷必须与试剂化学式一致。 */
  readonly analytes: readonly Analyte[]
  /** 实验台默认浓度；纯溶剂为 null。 */
  readonly defaultConcentration: Quantity<'mol/L'> | null
  /** 允许选用的浓度范围；纯溶剂为 null。 */
  readonly concentrationRange: QuantityRange<'mol/L'> | null
  /** 本数据记录适用的温度范围（模型边界另见 data/boundaries.ts）。 */
  readonly temperatureRange: QuantityRange<'K'>
  readonly pressureRange: QuantityRange<'bar'>
  readonly dataStatus: VerificationStatus
  readonly citations: readonly Citation[]
  readonly safety: SafetyInfo
  readonly assumptions: readonly string[]
  readonly note: string
}

// ---------------------------------------------------------------------------
// 平衡常数与模型边界
// ---------------------------------------------------------------------------

export type ConstantKind =
  'acid-dissociation' | 'water-autoionization' | 'solubility-product' | 'henry' | 'gas-constant'

/** 同一常数存在来源差异时的备选值；不得悄悄取舍。 */
export interface ConstantAlternate {
  readonly value: Quantity
  readonly note: string
  readonly citations: readonly Citation[]
}

export interface ConstantRecord {
  readonly id: string
  readonly symbol: string
  readonly name: string
  readonly kind: ConstantKind
  /** 数值与单位（canonicalUnits 或约定单位，例如 K0 用 mol/(kgw·atm)）。 */
  readonly value: Quantity
  /** 常数定义对应的条件；气体常数 R 这类普适常数可为 null。 */
  readonly temperature: Quantity<'K'> | null
  readonly pressure: Quantity<'bar'> | null
  /** 定义式/平衡式，例如 `NH4+ ⇌ H+ + NH3`。 */
  readonly definition: string
  readonly assumptions: readonly string[]
  readonly dataStatus: VerificationStatus
  readonly citations: readonly Citation[]
  readonly alternates: readonly ConstantAlternate[]
  readonly note: string
}

/**
 * 模型边界声明：说明当前版本能算什么、不能算什么。
 * v0.5.0 仍处于“仅定性观察”边界，任何定量预测都要等阶段 2 完成规则与守恒审计后
 * 才能以 `verified` / `estimated` 状态出现。
 */
export interface ModelBoundaryRecord {
  readonly id: string
  readonly version: string
  readonly stage: string
  readonly quantitativePrediction: boolean
  readonly engine: string | null
  readonly engineVersion: string | null
  readonly temperatureRange: QuantityRange<'K'> | null
  readonly pressureRange: QuantityRange<'bar'> | null
  readonly supportedReactionFamilies: readonly string[]
  readonly supportedGuides: readonly string[]
  readonly assumptions: readonly string[]
  readonly limitations: readonly string[]
  readonly effectiveFrom: string
  readonly citations: readonly Citation[]
}

// ---------------------------------------------------------------------------
// 基准案例（离线参考，不是界面预测）
// ---------------------------------------------------------------------------

export interface SolutionComponent {
  /** 分析组分对应的物种 id（不是平衡时的实际物种分布）。 */
  readonly speciesId: string
  readonly amount: Quantity<'mol'>
}

export interface GasPhaseInput {
  readonly volume: Quantity<'L'>
  readonly temperature: Quantity<'K'>
  readonly initialGas: readonly SolutionComponent[]
}

export interface EquilibriumPhaseInput {
  readonly speciesId: string
  /** 初始固相量；0 表示只允许生成、不允许凭空溶解。 */
  readonly initialAmount: Quantity<'mol'>
}

/** 离线平衡计算/基准案例的体系输入。 */
export interface EquilibriumSystemInput {
  readonly waterMass: Quantity<'kg'>
  readonly temperature: Quantity<'K'>
  readonly pressure: Quantity<'bar'>
  readonly components: readonly SolutionComponent[]
  readonly gasPhase: GasPhaseInput | null
  readonly equilibriumPhases: readonly EquilibriumPhaseInput[]
}

export type Tolerance =
  { readonly kind: 'absolute'; readonly value: Quantity } | { readonly kind: 'relative'; readonly fraction: number }

export interface BenchmarkReferenceQuantity {
  readonly id: string
  readonly label: string
  readonly value: Quantity
  readonly tolerance: Tolerance
  /** 仅 `reference.amounts` 的条目需要：该物质的量指向的物种 id（须为已登记物种）。 */
  readonly speciesId?: string
  /** 参考模型与理想化假设。 */
  readonly basis: string
  /** 可复现的推导或计算式。 */
  readonly derivation: string
  readonly citations: readonly Citation[]
}

export interface BenchmarkReference {
  readonly ph: BenchmarkReferenceQuantity | null
  readonly amounts: readonly BenchmarkReferenceQuantity[]
}

export interface BenchmarkValidation {
  /**
   * - `stage0-kernel-passed`：阶段 0 的独立 PHREEQC WASM 试件已跑通并在容差内（证据见 evidenceFile）；
   * - `not-run`：仅给出参考模型，尚未跑内核，不得写成已通过验证。
   */
  readonly status: 'stage0-kernel-passed' | 'not-run'
  readonly evidenceFile: string | null
  readonly measured: readonly { readonly id: string; readonly value: Quantity; readonly note: string }[]
  readonly note: string
}

export interface BenchmarkCase {
  readonly id: string
  readonly code: 'A' | 'B' | 'C' | 'D'
  readonly title: string
  readonly reactionFamily: 'acid-base' | 'precipitation' | 'gas-evolution'
  readonly focus: 'ph' | 'precipitate' | 'gas'
  readonly summary: string
  readonly conditionsNotes: readonly string[]
  readonly input: EquilibriumSystemInput
  readonly reference: BenchmarkReference
  readonly interpretation: string
  readonly assumptions: readonly string[]
  readonly validation: BenchmarkValidation
  readonly dataStatus: VerificationStatus
  readonly citations: readonly Citation[]
}

// ---------------------------------------------------------------------------
// 引导实验与操作记录
// ---------------------------------------------------------------------------

export type GuideAvailability =
  /** 现有实验台可以做的定性观察（只按 phenomena.ts 的已审核规则）。 */
  | 'qualitative-bench'
  /** 课程已收录、但当前 v1 实验台尚未支持的实验。 */
  | 'planned'
  /** 超出 v1 范围（例如需要未审核的数据或定量模型）。 */
  | 'outside-v1'

export type OperationStepKind = 'add-reagent' | 'add-water' | 'heat' | 'stir' | 'measure' | 'observe' | 'note'

/** 引导实验中的一个操作步骤（教学指令，不是用户实际操作记录）。 */
export interface OperationStep {
  readonly id: string
  readonly kind: OperationStepKind
  readonly instruction: string
  readonly reagentId?: string
  readonly amount?: Quantity
  readonly temperature?: QuantityRange<'K'>
}

export interface GuidedExperimentDefinition {
  readonly id: string
  readonly title: string
  readonly purpose: string
  /** 课标/教材依据（例如“必修 第一册 第一章 第二节”）。 */
  readonly curriculum: readonly string[]
  readonly reagents: readonly string[]
  readonly steps: readonly OperationStep[]
  readonly safety: readonly string[]
  readonly modelBoundary: string
  readonly availability: GuideAvailability
  readonly note: string
  readonly citations: readonly Citation[]
}

export interface VesselRecord {
  readonly id: string
  readonly kind: 'beaker' | 'flask' | 'tube'
  readonly capacity: Quantity<'L' | 'mL'>
}

interface OperationBase {
  readonly id: string
}

export interface PourOperation extends OperationBase {
  readonly kind: 'pour'
  readonly vesselId: string
  readonly reagentId: string
  readonly volume: Quantity<'L' | 'mL'>
  /** 纯溶剂为 null；溶液为所选浓度。 */
  readonly concentration: Quantity<'mol/L'> | null
  readonly temperature: Quantity<'K' | '°C'>
}

export interface DropOperation extends OperationBase {
  readonly kind: 'drop'
  readonly vesselId: string
  readonly reagentId: string
  readonly volume: Quantity<'L' | 'mL'>
  readonly concentration: Quantity<'mol/L'>
  readonly temperature: Quantity<'K' | '°C'>
}

export interface HeatOperation extends OperationBase {
  readonly kind: 'heat'
  readonly vesselId: string
  readonly targetTemperature: Quantity<'K' | '°C'>
}

export interface StirOperation extends OperationBase {
  readonly kind: 'stir'
  readonly vesselId: string
  readonly durationSeconds: number | null
}

export interface MeasureOperation extends OperationBase {
  readonly kind: 'measure'
  readonly vesselId: string
  readonly target: 'pH' | 'temperature' | 'precipitate-amount' | 'gas-amount'
}

/** 可复现的用户操作记录：只记录输入与实际进行的操作，不记录推测的“观察结果”。 */
export type ExperimentOperation = PourOperation | DropOperation | HeatOperation | StirOperation | MeasureOperation

export interface ExperimentRecord {
  readonly schemaVersion: 1
  readonly id: string
  readonly title: string
  readonly guideId: string | null
  readonly createdAt: string
  readonly vessel: VesselRecord
  readonly initialTemperature: Quantity<'K'>
  readonly ambientPressure: Quantity<'bar'>
  readonly operations: readonly ExperimentOperation[]
  readonly notes: readonly string[]
}

// ---------------------------------------------------------------------------
// 计算结果与守恒审计
// ---------------------------------------------------------------------------

export type Evidence = 'computed' | 'estimated' | 'unavailable'

export interface ResultQuantity {
  readonly id: string
  readonly label: string
  /** `evidence === 'unavailable'` 时必须为 null；不得为超范围/无效输入编造数值。 */
  readonly value: Quantity | null
  readonly evidence: Evidence
  readonly uncertainty: Uncertainty
  /** 该数值的依据（规则 id、公式或“无可靠数据”的原因）。 */
  readonly basis: string
  readonly citations: readonly Citation[]
  /** 仅有值时给出单位，便于校验；可为 null（无值时）。 */
  readonly unit?: Unit
}

export interface ElementConservationEntry {
  readonly element: ElementSymbol
  readonly before: Quantity<'mol'>
  readonly after: Quantity<'mol'>
  readonly tolerance: Quantity<'mol'>
  readonly passes: boolean
}

export interface ChargeConservationEntry {
  /** 以基本电荷计的物质的量：Σ n_i·z_i，单位写作 mol（mol 电荷）。 */
  readonly before: Quantity<'mol'>
  readonly after: Quantity<'mol'>
  readonly tolerance: Quantity<'mol'>
  readonly passes: boolean
  readonly note: string
}

export interface ConservationAudit {
  readonly elements: readonly ElementConservationEntry[]
  readonly charge: ChargeConservationEntry
  readonly passes: boolean
  readonly note: string
}

export interface CalculationModelContext {
  readonly boundaryId: string
  readonly boundaryVersion: string
  readonly engine: string
  readonly engineVersion: string | null
  readonly dataVersion: string
}

export interface CalculationConditions {
  readonly temperature: Quantity<'K'>
  readonly pressure: Quantity<'bar'>
  readonly waterMass: Quantity<'kg'> | null
  /** 输入的分析组分总量；用于复查。 */
  readonly totals: readonly SolutionComponent[]
}

export interface CalculationResult {
  readonly id: string
  readonly experimentId: string
  readonly createdAt: string
  readonly status: ResultStatus
  readonly summary: string
  readonly model: CalculationModelContext
  readonly conditions: CalculationConditions
  readonly quantities: readonly ResultQuantity[]
  readonly conservation: ConservationAudit | null
  /** 估算或解释结论所依赖的假设；验证结果也应写明理想化假设。 */
  readonly assumptions: readonly string[]
  /** 适用边界与未覆盖范围。 */
  readonly limitations: readonly string[]
  /** 估算结果必填；verified 可给出；outside-model / invalid-input 必须为 null。 */
  readonly confidence: Confidence | null
  readonly citations: readonly Citation[]
  readonly diagnostics: readonly string[]
}

// ---------------------------------------------------------------------------
// 注册表（单一入口 data/registry.ts 的类型）
// ---------------------------------------------------------------------------

export interface DomainRegistry {
  readonly sources: readonly SourceRecord[]
  readonly elements: readonly ElementRecord[]
  readonly species: readonly SpeciesRecord[]
  readonly reagents: readonly ReagentRecord[]
  readonly constants: readonly ConstantRecord[]
  readonly benchmarks: readonly BenchmarkCase[]
  readonly guides: readonly GuidedExperimentDefinition[]
  readonly boundaries: readonly ModelBoundaryRecord[]
}
