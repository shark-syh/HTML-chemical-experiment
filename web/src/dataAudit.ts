/**
 * 数据层守恒审计（阶段 1 验收修订）。
 *
 * 把注册表里“试剂化学式 → 分析组分”和“物种化学式 → 登记组成”的账目交给通用的
 * auditConservation / checkMassAndChargeBalance 检查，供界面与测试共用。这里只审计
 * 登记数据本身，不计算任何溶液平衡，也不把审计通过当作化学正确或教师复核。
 */

import type { ConservationAudit, DomainRegistry, ReagentRecord, SpeciesRecord } from './domain/contracts.ts'
import { parseFormula } from './domain/formula.ts'
import { checkMassAndChargeBalance, mol, validateRegistry, type ValidationIssue } from './domain/validate.ts'
import { registry as defaultRegistry } from './domain/data/registry.ts'

export interface ReagentAnalytesAudit {
  readonly reagentId: string
  readonly name: string
  readonly formula: string
  readonly passes: boolean
  readonly audit: ConservationAudit
}

export interface SpeciesCompositionAudit {
  readonly speciesId: string
  readonly name: string
  readonly passes: boolean
}

export interface DataAudit {
  readonly registryIssues: readonly ValidationIssue[]
  readonly species: readonly SpeciesCompositionAudit[]
  readonly speciesPassed: number
  readonly reagentAnalytes: readonly ReagentAnalytesAudit[]
  readonly reagentAnalytesPassed: number
  /** 本版本尚未接入主实验台的平衡计算；没有可审计的反应输入/输出记录。 */
  readonly reactionResultsAudited: 0
}

/**
 * 核对“1 mol 中性试剂化学式”与“按化学计量相加的分析组分”的元素与电荷账目。
 * 例：H₂SO₄ → 2 H⁺ + SO₄²⁻，电荷 +2 − 2 = 0，元素 H/S/O 各自守恒。
 */
export function auditReagentAnalytes(
  reagent: ReagentRecord,
  speciesById: ReadonlyMap<string, SpeciesRecord>
): ReagentAnalytesAudit {
  const parsed = parseFormula(reagent.formula)
  if (!parsed.ok) throw new Error(`试剂 ${reagent.id} 的化学式无法解析：${parsed.error}`)
  const before = { composition: parsed.composition, charge: 0, amount: mol(1) }
  const after = reagent.analytes.map(analyte => {
    const species = speciesById.get(analyte.speciesId)
    if (!species) throw new Error(`试剂 ${reagent.id} 的分析组分 ${analyte.speciesId} 不在物种表中`)
    return { composition: species.composition, charge: species.charge, amount: mol(analyte.coefficient) }
  })
  const { passes, audit } = checkMassAndChargeBalance([before], after)
  return { reagentId: reagent.id, name: reagent.name, formula: reagent.displayFormula, passes, audit }
}

/**
 * 核对登记物种的化学式与组成是否一致。离子电荷是独立的声明字段，不由化学式解析，
 * 因此这里把两侧电荷都置 0，只检查元素账目；电荷是否与试剂整体一致见试剂审计。
 */
export function auditSpeciesComposition(species: SpeciesRecord): SpeciesCompositionAudit {
  const parsed = parseFormula(species.formula)
  if (!parsed.ok) throw new Error(`物种 ${species.id} 的化学式无法解析：${parsed.error}`)
  const { audit } = checkMassAndChargeBalance(
    [{ composition: parsed.composition, charge: 0, amount: mol(1) }],
    [{ composition: species.composition, charge: 0, amount: mol(1) }]
  )
  return { speciesId: species.id, name: species.name, passes: audit.elements.every(entry => entry.passes) }
}

/** 对整份注册表运行结构校验与上述记帐审计，不修改数据。 */
export function runDataAudit(registry: DomainRegistry = defaultRegistry): DataAudit {
  const speciesById = new Map(registry.species.map(species => [species.id, species]))
  const species = registry.species.map(auditSpeciesComposition)
  const reagentAnalytes = registry.reagents.map(reagent => auditReagentAnalytes(reagent, speciesById))
  return {
    registryIssues: validateRegistry(registry),
    species,
    speciesPassed: species.filter(result => result.passes).length,
    reagentAnalytes,
    reagentAnalytesPassed: reagentAnalytes.filter(result => result.passes).length,
    reactionResultsAudited: 0
  }
}
