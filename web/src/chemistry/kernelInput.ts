/**
 * 把“已匹配规则的试剂加入量 + 水量”翻译为一份确定性的 PHREEQC 输入文本。
 *
 * 口径（与 docs/CALCULATION_MODEL.md 一致）：
 * - 试剂按 stage2Registry 的分析组分折算为元素总量（mol/kg 水）；
 * - H⁺/OH⁻/H₂O 不写入元素总量：初始 `pH 7 charge` 让内核用电荷平衡确定 H⁺/OH⁻，
 *   这对强酸、强碱、盐的投料都是正确的分析口径（例如 HCl 只写 Cl 总量，H⁺ 由
 *   电荷平衡产生；NaOH 只写 Na 总量，OH⁻ 由电荷平衡产生）；
 * - 固定 25 °C（temp 25）、1 bar（-pressure 0.986923 atm = 1/1.01325）；
 * - 需要 CO₂ 气相的规则使用 1.000 L 定容顶空且初始 CO₂(g)=0 mol；
 * - 需要沉淀的规则用 EQUILIBRIUM_PHASES，初始 0 mol、只允许生成。
 *
 * 本文件只生成文本，不运行内核；输入文本会写入结果的 diagnostics 摘录，便于复查。
 */

import type { DomainRegistry } from '../domain/contracts.ts'
import { stage2Reagent, stage2Species } from './stage2Data.ts'
import type { ReactionRule } from './types.ts'

/** 1 bar 换算为 atm（PHREEQC 的 -pressure 以 atm 计）。 */
export const PHREEQC_PRESSURE_ATM = 1 / 1.01325

/** 气相顶空体积（L）：阶段 0 基准 C 与阶段 2 产气规则统一使用。 */
export const GAS_HEADSPACE_LITRE = 1.0

interface MasterMapping {
  /** PHREEQC 主组分名（写入 SOLUTION 的元素总量行）。 */
  readonly master: string
  /** 数据层元素符号（用于从物种组成里取该元素的原子数）。 */
  readonly element: 'Na' | 'K' | 'Ca' | 'Cu' | 'Ba' | 'Cl' | 'C' | 'S' | 'N'
}

/**
 * 分析组分物种 → PHREEQC 主组分。不在此表的物种（H⁺、OH⁻、H₂O）不进入元素总量；
 * 其余未登记物种（Ag⁺、CH₃COO⁻、CH₃COOH 等）会抛错 → 调用方按 outside-model 处理。
 */
const MASTER_BY_SPECIES: Readonly<Record<string, MasterMapping>> = {
  'Na+(aq)': { master: 'Na', element: 'Na' },
  'K+(aq)': { master: 'K', element: 'K' },
  'Ca2+(aq)': { master: 'Ca', element: 'Ca' },
  'Cu2+(aq)': { master: 'Cu', element: 'Cu' },
  'Ba2+(aq)': { master: 'Ba', element: 'Ba' },
  'Cl-(aq)': { master: 'Cl', element: 'Cl' },
  'SO4-2(aq)': { master: 'S(6)', element: 'S' },
  'NH4+(aq)': { master: 'N(-3)', element: 'N' },
  'NH3(aq)': { master: 'N(-3)', element: 'N' },
  'NO3-(aq)': { master: 'N(5)', element: 'N' },
  'CO3-2(aq)': { master: 'C(4)', element: 'C' },
  'HCO3-(aq)': { master: 'C(4)', element: 'C' }
}

/** 不进入元素总量的分析组分（H⁺/OH⁻ 由电荷平衡确定，H₂O 为溶剂）。 */
const SKIPPED_SPECIES: ReadonlySet<string> = new Set(['H+(aq)', 'OH-(aq)', 'H2O(l)'])

/** 元素总量输出顺序（稳定、可读）。 */
const MASTER_ORDER: readonly string[] = ['Na', 'K', 'Ca', 'Cu', 'Ba', 'Cl', 'C(4)', 'S(6)', 'N(-3)', 'N(5)']

const TOTAL_COLUMNS: readonly string[] = ['C', 'S(6)', 'N(-3)', 'Na', 'Cl', 'Ca', 'K', 'Cu', 'Ba']

/** 输出列中的 molality 物种（与 SELECTED_OUTPUT -molalities 对应）。 */
export const KERNEL_MOLALITY_SPECIES: readonly string[] = [
  'H+',
  'OH-',
  'CO2',
  'HCO3-',
  'CO3-2',
  'NH4+',
  'NH3',
  'HSO4-',
  'SO4-2'
]

/** 数字格式：定点 12 位小数并去掉尾零；避免科学计数法在 PHREEQC 中的兼容性风险。 */
export function formatKernelNumber(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError(`内核输入数值不是有限数：${value}`)
  const fixed = value.toFixed(12)
  const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed
  return trimmed === '' || trimmed === '-0' ? '0' : trimmed
}

function addTo(map: Map<string, number>, key: string, value: number): void {
  map.set(key, (map.get(key) ?? 0) + value)
}

/** 归一化后的一次加入（同一试剂多次加入已合并）。 */
export interface NormalizedAddition {
  readonly reagentId: string
  readonly amountMol: number
}

export interface KernelInputBuild {
  readonly input: string
  /** 写入 SOLUTION 的元素总量（mol/kg 水），按主组分名索引。 */
  readonly totalsMolPerKg: Readonly<Record<string, number>>
  /** 各试剂的质量摩尔浓度（mol/kg 水），用于诊断信息。 */
  readonly reagentMolalities: readonly { readonly reagentId: string; readonly molality: number }[]
}

/**
 * 构建内核输入；若分析组分含内核/数据层不支持的物种，抛出 `UnsupportedAnalyteError`。
 */
export class UnsupportedAnalyteError extends Error {
  readonly speciesId: string
  constructor(speciesId: string, reagentId: string) {
    super(`试剂 ${reagentId} 的分析组分 ${speciesId} 没有可用的 PHREEQC 主组分映射，本版不能定量计算。`)
    this.name = 'UnsupportedAnalyteError'
    this.speciesId = speciesId
  }
}

export function buildKernelInput(
  rule: ReactionRule,
  additions: readonly NormalizedAddition[],
  waterMassKg: number,
  registry?: DomainRegistry
): KernelInputBuild {
  const totals = new Map<string, number>()
  const reagentMolalities: { reagentId: string; molality: number }[] = []

  for (const addition of additions) {
    const reagent = registry
      ? registry.reagents.find(item => item.id === addition.reagentId)
      : stage2Reagent(addition.reagentId)
    if (!reagent) throw new Error(`未登记试剂：${addition.reagentId}`)
    reagentMolalities.push({ reagentId: reagent.id, molality: addition.amountMol / waterMassKg })
    for (const analyte of reagent.analytes) {
      if (SKIPPED_SPECIES.has(analyte.speciesId)) continue
      const mapping = MASTER_BY_SPECIES[analyte.speciesId]
      if (!mapping) throw new UnsupportedAnalyteError(analyte.speciesId, reagent.id)
      const species = stage2Species(analyte.speciesId)
      if (!species) throw new Error(`未登记物种：${analyte.speciesId}`)
      const count = species.composition
        .filter(item => item.element === mapping.element)
        .reduce((sum, item) => sum + item.count, 0)
      if (count <= 0) {
        throw new Error(`物种 ${analyte.speciesId} 的组成中不含元素 ${mapping.element}，无法映射到 ${mapping.master}`)
      }
      addTo(totals, mapping.master, (analyte.coefficient * count * addition.amountMol) / waterMassKg)
    }
  }

  const lines: string[] = [
    'SOLUTION 1',
    '    temp 25',
    '    pH 7 charge',
    '    units mol/kgw',
    `    -water ${formatKernelNumber(waterMassKg)}`,
    `    -pressure ${formatKernelNumber(PHREEQC_PRESSURE_ATM)}`
  ]
  for (const master of MASTER_ORDER) {
    const value = totals.get(master)
    if (value !== undefined && value > 0) lines.push(`    ${master} ${formatKernelNumber(value)}`)
  }

  lines.push(
    'SELECTED_OUTPUT 1',
    '    -file selected.out',
    '    -simulation false',
    '    -state true',
    '    -pH true',
    '    -water true',
    '    -charge_balance true',
    '    -percent_error true',
    `    -totals ${TOTAL_COLUMNS.join(' ')}`,
    `    -molalities ${KERNEL_MOLALITY_SPECIES.join(' ')}`,
    '    -equilibrium_phases Barite Calcite',
    '    -saturation_indices Barite Calcite',
    '    -gases CO2(g)'
  )

  if (rule.equilibriumPhases.length > 0) {
    lines.push('EQUILIBRIUM_PHASES 1')
    for (const phase of rule.equilibriumPhases) lines.push(`    ${phase} 0 0`)
  }
  if (rule.hasGasPhase) {
    lines.push(
      'GAS_PHASE 1',
      '    -fixed_volume',
      `    -volume ${formatKernelNumber(GAS_HEADSPACE_LITRE)}`,
      '    -temperature 25',
      '    CO2(g) 0.0'
    )
  }
  lines.push('END')

  return {
    input: `${lines.join('\n')}\n`,
    totalsMolPerKg: Object.fromEntries(totals),
    reagentMolalities
  }
}
