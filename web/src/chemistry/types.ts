/**
 * 阶段 2「反应规则与可复现计算」的输入/输出类型。
 *
 * 本层独立于界面：调用者给出“加入了哪些已登记试剂、各多少摩尔、
 * 多少水、什么温度/压力”，返回带状态、守恒审计、模型边界与来源引用的
 * `CalculationResult`（契约见 domain/contracts.ts）。阶段 3 起由浏览器 Worker 调用，
 * 界面只展示返回值，不读取动画，也不在界面层重算化学。
 *
 * 单位口径：试剂的加入量用物质的量（mol）给出，水用质量（kg），温度 K，压力 bar；
 * 内核使用质量摩尔浓度（mol/kg 水），所以不使用“体积摩尔浓度 × 体积”的换算。
 */

import type { Confidence, ElementSymbol } from '../domain/contracts.ts'
import type { Citation } from '../domain/provenance.ts'
import type { Quantity } from '../domain/units.ts'

/** 阶段 2 已登记的反应族（与模型边界的 supportedReactionFamilies 对应）。 */
export type ReactionFamily = 'acid-base' | 'carbonate-gas' | 'precipitation' | 'salt-hydrolysis'

/** 一次试剂加入请求。`reagentId` 必须已在阶段 2 组合注册表中登记。 */
export interface AdditionRequest {
  readonly reagentId: string
  readonly amount: Quantity<'mol'>
}

/** 一次可复现计算的全部输入。 */
export interface CalculationRequest {
  /** 用户/实验记录标识；只用于标记来源，不参与计算。 */
  readonly experimentId: string
  readonly additions: readonly AdditionRequest[]
  /** 水的质量；省略时为 1 kg。 */
  readonly waterMass?: Quantity<'kg'>
  /** 热力学温度；省略时为 298.15 K（25 °C）。本版只支持该点。 */
  readonly temperature?: Quantity<'K'>
  /** 压力；省略时为 1 bar。本版只支持该点。 */
  readonly pressure?: Quantity<'bar'>
  /** 结果生成时间（ISO 8601）；省略时用当前时钟。便于测试固定时间。 */
  readonly createdAt?: string
}

/** 一条已登记反应的规则记录（可检查、可引用；不是运行时根据现象猜测的产物）。 */
export interface ReactionRule {
  readonly id: string
  readonly family: ReactionFamily
  readonly title: string
  /** 化学方程式（用于展示与核对）。 */
  readonly equation: string
  /** 参与该规则的试剂 id（无序；按集合匹配输入）。 */
  readonly reactants: readonly string[]
  /** 规则在基准/守恒意义上是否已被核验：`verified` 或 `estimated`。 */
  readonly status: 'verified' | 'estimated'
  readonly confidence: Confidence | null
  /** 是否需要 CO₂ 定容气相（1.000 L 顶空、初始 0 mol）。 */
  readonly hasGasPhase: boolean
  /** 需要允许生成（初始 0 mol）的平衡固相（phreeqc.dat 相名）。 */
  readonly equilibriumPhases: readonly string[]
  /** 一句话说明反应与定量输出。 */
  readonly summary: string
  readonly assumptions: readonly string[]
  readonly limitations: readonly string[]
  readonly citations: readonly Citation[]
}

/** 内核一次运行的结果（最小接口，便于用测试替身或远端内核替换）。 */
export interface KernelRun {
  readonly ok: boolean
  readonly finalRow: Record<string, number | string | null> | null
  readonly errorMessage?: string
  readonly diagnostics: readonly string[]
}

/** 注入的平衡内核：接收一份 PHREEQC 输入文本，返回最后一行 selected output。 */
export interface ChemistryKernel {
  run(input: string): Promise<KernelRun>
}

/** 内核元素总量列 → 数据层元素符号的映射（只列本层用到的）。 */
export type KernelElementKey = 'Na' | 'K' | 'Ca' | 'Cu' | 'Ba' | 'Cl' | 'C(4)' | 'S(6)' | 'N(-3)' | 'H' | 'O'

/** 守恒审计里“元素总量列”对应的元素符号。 */
export type AuditedElement = Exclude<ElementSymbol, 'H' | 'O'>
