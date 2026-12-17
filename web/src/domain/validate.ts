/**
 * 数据层校验器：检查来源引用、化学式与组成、分析组分、常数条件、基准守恒、
 * 实验记录与计算结果状态规则。校验只报告问题，不修改数据；注册表整体校验
 * 由 `validateRegistry` 汇总，验证脚本 `scripts/verify-data.mjs` 与单元测试调用它。
 */

import type {
  BenchmarkCase,
  CalculationResult,
  ConstantRecord,
  DomainRegistry,
  ElementRecord,
  ElementSymbol,
  ExperimentRecord,
  GuideAvailability,
  GuidedExperimentDefinition,
  ModelBoundaryRecord,
  ReagentRecord,
  ResultStatus,
  SpeciesRecord,
  Tolerance,
  VerificationStatus
} from './contracts.ts'
import { auditConservation, ELEMENT_SYMBOLS, molarMassOf, parseFormula, sameComposition } from './formula.ts'
import { VERIFIABLE_REDISTRIBUTIONS } from './provenance.ts'
import type { Citation, SourceRecord } from './provenance.ts'
import { convert, quantity } from './units.ts'
import type { Quantity, QuantityRange, Unit } from './units.ts'

export interface ValidationIssue {
  readonly path: string
  readonly message: string
}

export type { DomainRegistry }

const SOLVENT_SPECIES_ID = 'H2O(l)'
const REFERENCE_TEMPERATURE_K = 298.15
const REFERENCE_PRESSURE_BAR = 1
const VERIFICATION_STATUSES: readonly VerificationStatus[] = ['verified', 'needs-review']
const RESULT_STATUSES: readonly ResultStatus[] = [
  'verified',
  'estimated',
  'no-reaction',
  'outside-model',
  'invalid-input'
]
const PHASES = ['aq', 'l', 's', 'g'] as const

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function checkStatus(status: VerificationStatus, path: string, issues: ValidationIssue[]): void {
  if (!VERIFICATION_STATUSES.includes(status)) {
    issues.push({ path, message: `未知的数据核验状态 ${String(status)}` })
  }
}

function checkCitations(
  citations: readonly Citation[],
  sourcesById: ReadonlyMap<string, SourceRecord>,
  path: string,
  label: string,
  issues: ValidationIssue[],
  requireVerifiable: boolean
): void {
  if (!Array.isArray(citations) || citations.length === 0) {
    issues.push({ path, message: `${label}缺少来源引用` })
    return
  }
  let hasVerifiable = false
  citations.forEach((citation, index) => {
    const itemPath = `${path}[${index}]`
    if (!citation || !isNonEmptyString(citation.sourceId)) {
      issues.push({ path: itemPath, message: '来源引用缺少 sourceId' })
      return
    }
    const source = sourcesById.get(citation.sourceId)
    if (!source) {
      issues.push({ path: itemPath, message: `引用了未登记的来源 ${citation.sourceId}` })
      return
    }
    if (citation.locator !== undefined && typeof citation.locator !== 'string') {
      issues.push({ path: itemPath, message: 'citation.locator 必须是字符串' })
    }
    if (citation.note !== undefined && typeof citation.note !== 'string') {
      issues.push({ path: itemPath, message: 'citation.note 必须是字符串' })
    }
    if (VERIFIABLE_REDISTRIBUTIONS.includes(source.license.redistribution)) hasVerifiable = true
  })
  if (requireVerifiable && !hasVerifiable) {
    issues.push({
      path,
      message: `${label}标为 verified，但引用的来源没有明确的许可/引用依据（需 open-license、noncommercial-sharealike、public-domain 或 citation-only）`
    })
  }
}

/** 检查量的数值与单位是否可换算到期望单位；返回换算后的数值，失败时记录问题并返回 null。 */
function checkQuantity(
  value: Quantity | null | undefined,
  expectedUnit: Unit,
  path: string,
  issues: ValidationIssue[],
  options: { positive?: boolean; nonNegative?: boolean } = {}
): number | null {
  if (!value || !isFiniteNumber(value.value) || typeof value.unit !== 'string') {
    issues.push({ path, message: '缺少带单位的有限数值' })
    return null
  }
  let converted: Quantity
  try {
    converted = convert(value, expectedUnit)
  } catch (error) {
    issues.push({
      path,
      message: `单位无法换算为 ${expectedUnit}：${error instanceof Error ? error.message : String(error)}`
    })
    return null
  }
  if (options.positive && !(converted.value > 0)) {
    issues.push({ path, message: `数值必须为正（单位 ${expectedUnit}），收到 ${converted.value}` })
  }
  if (options.nonNegative && converted.value < 0) {
    issues.push({ path, message: `数值不能为负（单位 ${expectedUnit}），收到 ${converted.value}` })
  }
  return converted.value
}

interface Bounds {
  readonly min: number
  readonly max: number
}

function checkRange(
  range: QuantityRange | null | undefined,
  unit: Unit,
  path: string,
  issues: ValidationIssue[],
  options: { positive?: boolean } = {}
): Bounds | null {
  if (!range || !range.min || !range.max) {
    issues.push({ path, message: '缺少范围（min/max）' })
    return null
  }
  const min = checkQuantity(range.min, unit, `${path}.min`, issues, options)
  const max = checkQuantity(range.max, unit, `${path}.max`, issues, options)
  if (min === null || max === null) return null
  if (min > max) {
    issues.push({ path, message: `范围下界 ${min} 大于上界 ${max}（${unit}）` })
    return null
  }
  return { min, max }
}

function inBounds(value: number, bounds: Bounds): boolean {
  return value >= bounds.min - 1e-12 && value <= bounds.max + 1e-12
}

// ---------------------------------------------------------------------------
// 来源与元素
// ---------------------------------------------------------------------------

function validateSources(sources: readonly SourceRecord[], issues: ValidationIssue[]): Map<string, SourceRecord> {
  const byId = new Map<string, SourceRecord>()
  sources.forEach((source, index) => {
    const path = `sources[${index}](${source.id})`
    if (!isNonEmptyString(source.id)) issues.push({ path, message: '来源缺少 id' })
    else if (byId.has(source.id)) issues.push({ path, message: `来源 id 重复：${source.id}` })
    else byId.set(source.id, source)

    for (const field of ['title', 'publisher', 'version', 'url', 'accessedOn', 'kind'] as const) {
      if (!isNonEmptyString(source[field])) issues.push({ path, message: `来源缺少 ${field}` })
    }
    if (isNonEmptyString(source.url) && !/^https?:\/\//.test(source.url)) {
      issues.push({ path, message: `来源 url 必须是 http(s) 链接：${source.url}` })
    }
    if (isNonEmptyString(source.accessedOn)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(source.accessedOn) || Number.isNaN(Date.parse(source.accessedOn))) {
        issues.push({ path, message: `accessedOn 必须是 YYYY-MM-DD 日期：${source.accessedOn}` })
      }
    }

    const license = source.license
    if (!license) {
      issues.push({ path, message: '来源缺少许可证信息' })
      return
    }
    if (!isNonEmptyString(license.name)) issues.push({ path: `${path}.license`, message: '缺少许可证名称' })
    if (!isNonEmptyString(license.attribution))
      issues.push({ path: `${path}.license`, message: '缺少必须保留的署名/版权声明' })
    switch (license.redistribution) {
      case 'open-license':
        if (!isNonEmptyString(license.spdx))
          issues.push({ path: `${path}.license`, message: '开放许可需登记 SPDX 标识' })
        if (!isNonEmptyString(license.url)) issues.push({ path: `${path}.license`, message: '开放许可需登记许可链接' })
        break
      case 'public-domain':
      case 'unclear':
        break
      case 'noncommercial-sharealike':
        if (!isNonEmptyString(license.spdx)) {
          issues.push({ path: `${path}.license`, message: '非商业—相同方式共享许可需登记 SPDX 标识' })
        }
        if (!isNonEmptyString(license.url)) {
          issues.push({ path: `${path}.license`, message: '非商业—相同方式共享许可需登记许可链接' })
        }
        if (!isNonEmptyString(license.note)) {
          issues.push({
            path: `${path}.license`,
            message: 'noncommercial-sharealike 来源必须说明非商业/相同方式共享的使用边界'
          })
        }
        break
      case 'citation-only':
      case 'restricted':
        if (!isNonEmptyString(license.note)) {
          issues.push({ path: `${path}.license`, message: `${license.redistribution} 来源必须说明许可判断与使用边界` })
        }
        break
      default:
        issues.push({ path: `${path}.license`, message: `未知的再分发类型 ${String(license.redistribution)}` })
    }
  })
  return byId
}

function validateElements(
  elements: readonly ElementRecord[],
  sourcesById: ReadonlyMap<string, SourceRecord>,
  issues: ValidationIssue[]
): Map<ElementSymbol, number> {
  const weights = new Map<ElementSymbol, number>()
  elements.forEach((element, index) => {
    const path = `elements[${index}](${element.symbol})`
    if (!ELEMENT_SYMBOLS.includes(element.symbol)) {
      issues.push({ path, message: `未登记的元素符号 ${String(element.symbol)}` })
      return
    }
    if (weights.has(element.symbol)) issues.push({ path, message: `元素 ${element.symbol} 重复` })
    const weight = checkQuantity(element.atomicWeight, 'g/mol', `${path}.atomicWeight`, issues, { positive: true })
    if (weight !== null) weights.set(element.symbol, weight)
    if (!isNonEmptyString(element.name)) issues.push({ path, message: '缺少元素名称' })
    checkStatus(element.dataStatus, `${path}.dataStatus`, issues)
    checkCitations(
      element.citations,
      sourcesById,
      `${path}.citations`,
      `元素 ${element.symbol}`,
      issues,
      element.dataStatus === 'verified'
    )
  })
  for (const symbol of ELEMENT_SYMBOLS) {
    if (!weights.has(symbol)) issues.push({ path: 'elements', message: `缺少元素 ${symbol} 的原子量` })
  }
  return weights
}

// ---------------------------------------------------------------------------
// 物种与试剂
// ---------------------------------------------------------------------------

function validateComposition(
  composition: readonly { element: ElementSymbol; count: number }[],
  path: string,
  issues: ValidationIssue[]
): boolean {
  if (!Array.isArray(composition) || composition.length === 0) {
    issues.push({ path, message: '组成不能为空' })
    return false
  }
  const seen = new Set<string>()
  let valid = true
  composition.forEach((item, index) => {
    if (!ELEMENT_SYMBOLS.includes(item.element)) {
      issues.push({ path: `${path}[${index}]`, message: `未知元素 ${String(item.element)}` })
      valid = false
    }
    if (!Number.isInteger(item.count) || item.count <= 0) {
      issues.push({ path: `${path}[${index}]`, message: `${item.element} 的原子数必须是正整数` })
      valid = false
    }
    if (seen.has(item.element)) {
      issues.push({ path: `${path}[${index}]`, message: `元素 ${item.element} 在组成中重复出现` })
      valid = false
    }
    seen.add(item.element)
  })
  return valid
}

function validateFormulaAgainstComposition(
  formula: string,
  composition: readonly { element: ElementSymbol; count: number }[],
  path: string,
  issues: ValidationIssue[]
): void {
  const parsed = parseFormula(formula)
  if (!parsed.ok) {
    issues.push({ path: `${path}.formula`, message: parsed.error })
    return
  }
  if (!sameComposition(parsed.composition, composition)) {
    issues.push({
      path: `${path}.composition`,
      message: `记录的元素组成与化学式 ${formula} 不一致（化学式解析为 ${JSON.stringify(parsed.composition)}）`
    })
  }
}

function validateSpecies(
  species: readonly SpeciesRecord[],
  sourcesById: ReadonlyMap<string, SourceRecord>,
  weights: ReadonlyMap<ElementSymbol, number>,
  issues: ValidationIssue[]
): Map<string, SpeciesRecord> {
  const byId = new Map<string, SpeciesRecord>()
  const weightsComplete = ELEMENT_SYMBOLS.every(symbol => weights.has(symbol))
  species.forEach((item, index) => {
    const path = `species[${index}](${item.id})`
    if (!isNonEmptyString(item.id)) issues.push({ path, message: '物种缺少 id' })
    else if (/\s/.test(item.id)) issues.push({ path, message: `物种 id 不能包含空白：${JSON.stringify(item.id)}` })
    else if (byId.has(item.id)) issues.push({ path, message: `物种 id 重复：${item.id}` })
    else byId.set(item.id, item)

    if (!isNonEmptyString(item.name)) issues.push({ path, message: '物种缺少名称' })
    if (!isNonEmptyString(item.displayFormula)) issues.push({ path, message: '物种缺少展示用化学式' })
    if (!PHASES.includes(item.phase)) issues.push({ path, message: `未知相态 ${String(item.phase)}` })
    if (!Number.isInteger(item.charge)) issues.push({ path, message: 'charge 必须是整数（基本电荷）' })
    if (item.charge !== 0 && item.phase !== 'aq') {
      issues.push({ path, message: '带净电荷的离子在本模型中只能以水合离子（aq）存在' })
    }
    const compositionOk = validateComposition(item.composition, `${path}.composition`, issues)
    validateFormulaAgainstComposition(item.formula, item.composition, path, issues)
    if (compositionOk && weightsComplete) {
      const expected = molarMassOf(item.composition, weights)
      const declared = checkQuantity(item.molarMass, 'g/mol', `${path}.molarMass`, issues, { positive: true })
      if (declared !== null && Math.abs(declared - expected) > 0.01) {
        issues.push({
          path: `${path}.molarMass`,
          message: `记录的摩尔质量 ${declared} g/mol 与按组成计算的 ${expected.toFixed(4)} g/mol 不一致（容差 0.01）`
        })
      }
    }
    checkStatus(item.dataStatus, `${path}.dataStatus`, issues)
    checkCitations(
      item.citations,
      sourcesById,
      `${path}.citations`,
      `物种 ${item.id}`,
      issues,
      item.dataStatus === 'verified'
    )
    if (typeof item.note !== 'string') issues.push({ path: `${path}.note`, message: 'note 必须是字符串（可为空）' })
  })
  return byId
}

function validateReagents(
  reagents: readonly ReagentRecord[],
  speciesById: ReadonlyMap<string, SpeciesRecord>,
  sourcesById: ReadonlyMap<string, SourceRecord>,
  weights: ReadonlyMap<ElementSymbol, number>,
  issues: ValidationIssue[]
): Map<string, ReagentRecord> {
  const byId = new Map<string, ReagentRecord>()
  const weightsComplete = ELEMENT_SYMBOLS.every(symbol => weights.has(symbol))

  reagents.forEach((reagent, index) => {
    const path = `reagents[${index}](${reagent.id})`
    if (!isNonEmptyString(reagent.id)) issues.push({ path, message: '试剂缺少 id' })
    else if (byId.has(reagent.id)) issues.push({ path, message: `试剂 id 重复：${reagent.id}` })
    else byId.set(reagent.id, reagent)

    if (!isNonEmptyString(reagent.name)) issues.push({ path, message: '试剂缺少名称' })
    if (!isNonEmptyString(reagent.displayFormula)) issues.push({ path, message: '试剂缺少展示用化学式' })
    if (!['aqueous-solution', 'solvent'].includes(reagent.kind)) {
      issues.push({ path, message: `未知的试剂类型 ${String(reagent.kind)}` })
    }
    if (!PHASES.includes(reagent.phase)) issues.push({ path, message: `未知相态 ${String(reagent.phase)}` })
    if (reagent.kind === 'aqueous-solution' && reagent.phase !== 'aq') {
      issues.push({ path, message: '水溶液试剂的相态必须是 aq' })
    }
    if (reagent.kind === 'solvent' && reagent.phase !== 'l') {
      issues.push({ path, message: '纯溶剂试剂的相态必须是 l' })
    }

    const compositionOk = validateComposition(reagent.composition, `${path}.composition`, issues)
    validateFormulaAgainstComposition(reagent.formula, reagent.composition, path, issues)
    if (compositionOk && weightsComplete) {
      const expected = molarMassOf(reagent.composition, weights)
      const declared = checkQuantity(reagent.molarMass, 'g/mol', `${path}.molarMass`, issues, { positive: true })
      if (declared !== null && Math.abs(declared - expected) > 0.01) {
        issues.push({
          path: `${path}.molarMass`,
          message: `记录的摩尔质量 ${declared} g/mol 与按组成计算的 ${expected.toFixed(4)} g/mol 不一致（容差 0.01）`
        })
      }
    }

    // 分析组分：元素总量与净电荷必须与试剂化学式一致。
    let analytesOk = Array.isArray(reagent.analytes) && reagent.analytes.length > 0
    if (!analytesOk) issues.push({ path: `${path}.analytes`, message: '分析组分不能为空' })
    const analyteParts: { composition: readonly { element: ElementSymbol; count: number }[]; coefficient: number }[] =
      []
    let chargeSum = 0
    let analytesResolvable = true
    reagent.analytes.forEach((analyte, analyteIndex) => {
      const analytePath = `${path}.analytes[${analyteIndex}]`
      if (!isFiniteNumber(analyte.coefficient) || analyte.coefficient <= 0) {
        issues.push({ path: analytePath, message: '分析组分系数必须为正数' })
        analytesOk = false
        return
      }
      const species = speciesById.get(analyte.speciesId)
      if (!species) {
        issues.push({ path: analytePath, message: `分析组分引用了未登记的物种 ${analyte.speciesId}` })
        analytesOk = false
        analytesResolvable = false
        return
      }
      if (reagent.kind === 'aqueous-solution' && species.phase !== 'aq') {
        issues.push({ path: analytePath, message: `水溶液的分析组分 ${analyte.speciesId} 必须是 aq 物种` })
      }
      analyteParts.push({ composition: species.composition, coefficient: analyte.coefficient })
      chargeSum += species.charge * analyte.coefficient
    })
    if (analytesResolvable && analyteParts.length > 0) {
      const totals = new Map<ElementSymbol, number>()
      for (const part of analyteParts) {
        for (const item of part.composition) {
          totals.set(item.element, (totals.get(item.element) ?? 0) + item.count * part.coefficient)
        }
      }
      for (const symbol of ELEMENT_SYMBOLS) {
        const expected = reagent.composition
          .filter(item => item.element === symbol)
          .reduce((sum, item) => sum + item.count, 0)
        const actual = totals.get(symbol) ?? 0
        if (Math.abs(expected - actual) > 1e-9) {
          issues.push({
            path: `${path}.analytes`,
            message: `分析组分的 ${symbol} 总量 ${actual} 与试剂化学式中的 ${expected} 不一致`
          })
        }
      }
      if (Math.abs(chargeSum) > 1e-9) {
        issues.push({ path: `${path}.analytes`, message: `分析组分的净电荷之和为 ${chargeSum}，中性试剂应为 0` })
      }
    }

    // 浓度、温度、压力范围。
    const defaultConcentration =
      reagent.defaultConcentration === null
        ? null
        : checkQuantity(reagent.defaultConcentration, 'mol/L', `${path}.defaultConcentration`, issues, {
            positive: true
          })
    const concentrationRange =
      reagent.concentrationRange === null
        ? null
        : checkRange(reagent.concentrationRange, 'mol/L', `${path}.concentrationRange`, issues, { positive: true })
    if (reagent.kind === 'solvent') {
      if (reagent.defaultConcentration !== null)
        issues.push({ path: `${path}.defaultConcentration`, message: '纯溶剂不应有默认浓度' })
      if (reagent.concentrationRange !== null)
        issues.push({ path: `${path}.concentrationRange`, message: '纯溶剂不应有浓度范围' })
      if (
        reagent.analytes.length !== 1 ||
        reagent.analytes[0].speciesId !== SOLVENT_SPECIES_ID ||
        reagent.analytes[0].coefficient !== 1
      ) {
        issues.push({ path: `${path}.analytes`, message: `纯溶剂的分析组分必须是 1 个 ${SOLVENT_SPECIES_ID}` })
      }
    } else {
      if (defaultConcentration === null)
        issues.push({ path: `${path}.defaultConcentration`, message: '水溶液试剂必须给出默认浓度' })
      if (concentrationRange === null)
        issues.push({ path: `${path}.concentrationRange`, message: '水溶液试剂必须给出可选用浓度范围' })
      if (
        defaultConcentration !== null &&
        concentrationRange !== null &&
        !inBounds(defaultConcentration, concentrationRange)
      ) {
        issues.push({ path: `${path}.defaultConcentration`, message: '默认浓度不在可选用浓度范围内' })
      }
    }

    const temperatureRange = checkRange(reagent.temperatureRange, 'K', `${path}.temperatureRange`, issues, {
      positive: true
    })
    if (temperatureRange && !inBounds(REFERENCE_TEMPERATURE_K, temperatureRange)) {
      issues.push({ path: `${path}.temperatureRange`, message: '温度范围必须覆盖 298.15 K 参考条件' })
    }
    const pressureRange = checkRange(reagent.pressureRange, 'bar', `${path}.pressureRange`, issues, { positive: true })
    if (pressureRange && !inBounds(REFERENCE_PRESSURE_BAR, pressureRange)) {
      issues.push({ path: `${path}.pressureRange`, message: '压力范围必须覆盖 1 bar 参考条件' })
    }
    if (!Array.isArray(reagent.assumptions) || reagent.assumptions.length === 0) {
      issues.push({ path: `${path}.assumptions`, message: '试剂数据必须写明适用假设/边界' })
    }
    reagent.assumptions.forEach((assumption, assumptionIndex) => {
      if (!isNonEmptyString(assumption))
        issues.push({ path: `${path}.assumptions[${assumptionIndex}]`, message: '假设不能为空字符串' })
    })

    // 安全信息。
    const safety = reagent.safety
    if (!safety || !isNonEmptyString(safety.summary)) issues.push({ path: `${path}.safety`, message: '缺少安全摘要' })
    if (!safety || !Array.isArray(safety.precautions) || safety.precautions.length === 0) {
      issues.push({ path: `${path}.safety`, message: '缺少安全注意事项' })
    } else {
      safety.precautions.forEach((item, precautionIndex) => {
        if (!isNonEmptyString(item))
          issues.push({ path: `${path}.safety.precautions[${precautionIndex}]`, message: '安全注意事项不能为空' })
      })
    }
    if (safety) {
      checkCitations(
        safety.citations,
        sourcesById,
        `${path}.safety.citations`,
        `试剂 ${reagent.id} 的安全信息`,
        issues,
        reagent.dataStatus === 'verified'
      )
    }

    checkStatus(reagent.dataStatus, `${path}.dataStatus`, issues)
    checkCitations(
      reagent.citations,
      sourcesById,
      `${path}.citations`,
      `试剂 ${reagent.id}`,
      issues,
      reagent.dataStatus === 'verified'
    )
    if (typeof reagent.note !== 'string') issues.push({ path: `${path}.note`, message: 'note 必须是字符串（可为空）' })
  })
  return byId
}

// ---------------------------------------------------------------------------
// 常数与模型边界
// ---------------------------------------------------------------------------

function validateConstants(
  constants: readonly ConstantRecord[],
  sourcesById: ReadonlyMap<string, SourceRecord>,
  issues: ValidationIssue[]
): void {
  const seen = new Set<string>()
  constants.forEach((constant, index) => {
    const path = `constants[${index}](${constant.id})`
    if (!isNonEmptyString(constant.id)) issues.push({ path, message: '常数缺少 id' })
    else if (seen.has(constant.id)) issues.push({ path, message: `常数 id 重复：${constant.id}` })
    else seen.add(constant.id)
    if (!isNonEmptyString(constant.symbol)) issues.push({ path, message: '常数缺少符号' })
    if (!isNonEmptyString(constant.name)) issues.push({ path, message: '常数缺少名称' })
    if (!isNonEmptyString(constant.definition)) issues.push({ path, message: '常数缺少定义式' })

    let expectedUnit: Unit
    switch (constant.kind) {
      case 'acid-dissociation':
      case 'water-autoionization':
      case 'solubility-product':
        expectedUnit = '1'
        break
      case 'henry':
        expectedUnit = 'mol/(kgw·atm)'
        break
      case 'gas-constant':
        expectedUnit = 'J/(mol·K)'
        break
      default:
        issues.push({ path, message: `未知的常数类型 ${String(constant.kind)}` })
        expectedUnit = '1'
    }
    const value = checkQuantity(constant.value, expectedUnit, `${path}.value`, issues, { positive: true })

    if (constant.kind !== 'gas-constant') {
      if (constant.temperature === null) issues.push({ path: `${path}.temperature`, message: '平衡常数必须记录温度' })
      else checkQuantity(constant.temperature, 'K', `${path}.temperature`, issues, { positive: true })
    } else if (constant.temperature !== null) {
      checkQuantity(constant.temperature, 'K', `${path}.temperature`, issues, { positive: true })
    }
    if (constant.pressure !== null) {
      checkQuantity(constant.pressure, 'bar', `${path}.pressure`, issues, { positive: true })
    }
    if (!Array.isArray(constant.assumptions) || constant.assumptions.length === 0) {
      issues.push({ path: `${path}.assumptions`, message: '常数记录必须写明适用假设' })
    }
    if (!isNonEmptyString(constant.note))
      issues.push({ path: `${path}.note`, message: '常数记录需要说明适用条件或来源差异' })

    if (!Array.isArray(constant.alternates)) {
      issues.push({ path: `${path}.alternates`, message: 'alternates 必须是数组（可为空）' })
    } else {
      const alternateValues = new Set<number>()
      constant.alternates.forEach((alternate, alternateIndex) => {
        const alternatePath = `${path}.alternates[${alternateIndex}]`
        const altValue = checkQuantity(alternate.value, expectedUnit, `${alternatePath}.value`, issues, {
          positive: true
        })
        if (altValue !== null && value !== null) {
          if (Math.abs(altValue - value) <= 1e-15 * Math.max(1, Math.abs(value))) {
            issues.push({ path: alternatePath, message: '备选值与主值相同，不应登记为冲突来源' })
          }
          if (alternateValues.has(altValue)) issues.push({ path: alternatePath, message: '备选值重复' })
          alternateValues.add(altValue)
        }
        if (!isNonEmptyString(alternate.note)) issues.push({ path: alternatePath, message: '备选值必须说明差异与取舍' })
        checkCitations(alternate.citations, sourcesById, `${alternatePath}.citations`, '备选常数', issues, true)
      })
    }

    checkStatus(constant.dataStatus, `${path}.dataStatus`, issues)
    checkCitations(
      constant.citations,
      sourcesById,
      `${path}.citations`,
      `常数 ${constant.id}`,
      issues,
      constant.dataStatus === 'verified'
    )
  })
}

function validateBoundaries(
  boundaries: readonly ModelBoundaryRecord[],
  guideAvailability: ReadonlyMap<string, GuideAvailability>,
  sourcesById: ReadonlyMap<string, SourceRecord>,
  issues: ValidationIssue[]
): void {
  const seen = new Set<string>()
  boundaries.forEach((boundary, index) => {
    const path = `boundaries[${index}](${boundary.id})`
    if (!isNonEmptyString(boundary.id)) issues.push({ path, message: '模型边界缺少 id' })
    else if (seen.has(boundary.id)) issues.push({ path, message: `模型边界 id 重复：${boundary.id}` })
    else seen.add(boundary.id)
    if (!isNonEmptyString(boundary.version)) issues.push({ path, message: '模型边界缺少 version' })
    if (!isNonEmptyString(boundary.stage)) issues.push({ path, message: '模型边界缺少 stage' })
    if (typeof boundary.quantitativePrediction !== 'boolean') {
      issues.push({ path, message: 'quantitativePrediction 必须是布尔值' })
    }
    if (isNonEmptyString(boundary.effectiveFrom) && Number.isNaN(Date.parse(boundary.effectiveFrom))) {
      issues.push({ path, message: 'effectiveFrom 必须是可解析日期' })
    }
    if (boundary.quantitativePrediction) {
      if (!isNonEmptyString(boundary.engine)) issues.push({ path, message: '允许定量预测时必须声明计算引擎' })
      if (boundary.temperatureRange === null) issues.push({ path, message: '允许定量预测时必须声明温度范围' })
      else checkRange(boundary.temperatureRange, 'K', `${path}.temperatureRange`, issues, { positive: true })
      if (boundary.pressureRange === null) issues.push({ path, message: '允许定量预测时必须声明压力范围' })
      else checkRange(boundary.pressureRange, 'bar', `${path}.pressureRange`, issues, { positive: true })
    } else {
      if (boundary.engine !== null) issues.push({ path, message: '不允许定量预测时 engine 必须为 null' })
      if (boundary.engineVersion !== null) issues.push({ path, message: '不允许定量预测时 engineVersion 必须为 null' })
      if (boundary.temperatureRange !== null) issues.push({ path, message: '不允许定量预测时不应给出可计算温度范围' })
      if (boundary.pressureRange !== null) issues.push({ path, message: '不允许定量预测时不应给出可计算压力范围' })
      if (boundary.supportedReactionFamilies.length !== 0) {
        issues.push({ path, message: '不允许定量预测时 supportedReactionFamilies 必须为空' })
      }
    }
    boundary.supportedGuides.forEach((guideId, guideIndex) => {
      const availability = guideAvailability.get(guideId)
      if (availability === undefined) {
        issues.push({
          path: `${path}.supportedGuides[${guideIndex}]`,
          message: `模型边界引用了未登记的引导实验 ${guideId}`
        })
      } else if (availability !== 'qualitative-bench') {
        issues.push({
          path: `${path}.supportedGuides[${guideIndex}]`,
          message: `模型边界只能列出已交付的定性引导；${guideId} 的可用状态为 ${availability}`
        })
      }
    })
    if (!Array.isArray(boundary.limitations) || boundary.limitations.length === 0) {
      issues.push({ path: `${path}.limitations`, message: '模型边界必须列出限制' })
    }
    boundary.assumptions.forEach((assumption, assumptionIndex) => {
      if (!isNonEmptyString(assumption))
        issues.push({ path: `${path}.assumptions[${assumptionIndex}]`, message: '假设不能为空字符串' })
    })
    if (boundary.citations.length > 0) {
      checkCitations(boundary.citations, sourcesById, `${path}.citations`, '模型边界', issues, false)
    }
  })
  guideAvailability.forEach((availability, guideId) => {
    if (availability !== 'qualitative-bench') return
    const declaredByQualitativeBoundary = boundaries.some(
      boundary => boundary.quantitativePrediction === false && boundary.supportedGuides.includes(guideId)
    )
    if (!declaredByQualitativeBoundary) {
      issues.push({
        path: 'boundaries',
        message: `引导实验 ${guideId} 标为 qualitative-bench，但没有声明不支持定量预测的模型边界支持它`
      })
    }
  })
}

// ---------------------------------------------------------------------------
// 基准案例
// ---------------------------------------------------------------------------

function toleranceWithin(
  measured: Quantity,
  reference: Quantity,
  tolerance: Tolerance
): { pass: boolean; detail: string } {
  try {
    if (tolerance.kind === 'absolute') {
      const m = convert(measured, reference.unit).value
      const allowed = convert(tolerance.value, reference.unit).value
      const error = m - reference.value
      return {
        pass: Math.abs(error) <= allowed + 1e-12,
        detail: `|误差|=${Math.abs(error).toPrecision(4)}，容差=${allowed}`
      }
    }
    const m = convert(measured, reference.unit).value
    const allowed = Math.abs(reference.value) * tolerance.fraction
    const error = m - reference.value
    return {
      pass: Math.abs(error) <= allowed + 1e-15,
      detail: `|误差|=${Math.abs(error).toPrecision(4)}，容差=${allowed.toPrecision(4)}`
    }
  } catch (error) {
    return { pass: false, detail: error instanceof Error ? error.message : String(error) }
  }
}

function validateBenchmarks(
  benchmarks: readonly BenchmarkCase[],
  speciesById: ReadonlyMap<string, SpeciesRecord>,
  sourcesById: ReadonlyMap<string, SourceRecord>,
  issues: ValidationIssue[]
): void {
  const seenIds = new Set<string>()
  const seenCodes = new Set<string>()
  benchmarks.forEach((benchmark, index) => {
    const path = `benchmarks[${index}](${benchmark.id})`
    if (!isNonEmptyString(benchmark.id)) issues.push({ path, message: '基准缺少 id' })
    else if (seenIds.has(benchmark.id)) issues.push({ path, message: `基准 id 重复：${benchmark.id}` })
    else seenIds.add(benchmark.id)
    if (!['A', 'B', 'C', 'D'].includes(benchmark.code))
      issues.push({ path, message: `基准编号应为 A/B/C/D，收到 ${String(benchmark.code)}` })
    else if (seenCodes.has(benchmark.code)) issues.push({ path, message: `基准编号重复：${benchmark.code}` })
    else seenCodes.add(benchmark.code)
    for (const field of ['title', 'summary', 'interpretation'] as const) {
      if (!isNonEmptyString(benchmark[field])) issues.push({ path, message: `基准缺少 ${field}` })
    }
    if (!['acid-base', 'precipitation', 'gas-evolution'].includes(benchmark.reactionFamily)) {
      issues.push({ path, message: `未知反应类型 ${String(benchmark.reactionFamily)}` })
    }
    if (!['ph', 'precipitate', 'gas'].includes(benchmark.focus))
      issues.push({ path, message: `未知关注量 ${String(benchmark.focus)}` })
    if (!Array.isArray(benchmark.conditionsNotes) || benchmark.conditionsNotes.length === 0) {
      issues.push({ path: `${path}.conditionsNotes`, message: '基准必须写明条件' })
    }
    if (!Array.isArray(benchmark.assumptions) || benchmark.assumptions.length === 0) {
      issues.push({ path: `${path}.assumptions`, message: '基准必须写明理想化假设' })
    }

    // 体系输入。
    const input = benchmark.input
    checkQuantity(input.waterMass, 'kg', `${path}.input.waterMass`, issues, { positive: true })
    const temperature = checkQuantity(input.temperature, 'K', `${path}.input.temperature`, issues, { positive: true })
    checkQuantity(input.pressure, 'bar', `${path}.input.pressure`, issues, { positive: true })

    let totalCharge = 0
    const elementTotals = new Map<ElementSymbol, number>()
    let componentsOk = Array.isArray(input.components) && input.components.length > 0
    if (!componentsOk) issues.push({ path: `${path}.input.components`, message: '基准必须给出分析组分' })
    input.components.forEach((component, componentIndex) => {
      const componentPath = `${path}.input.components[${componentIndex}]`
      const amount = checkQuantity(component.amount, 'mol', `${componentPath}.amount`, issues, { positive: true })
      const species = speciesById.get(component.speciesId)
      if (!species) {
        issues.push({ path: componentPath, message: `分析组分引用了未登记的物种 ${component.speciesId}` })
        componentsOk = false
        return
      }
      if (species.phase !== 'aq') {
        issues.push({ path: componentPath, message: `分析组分 ${component.speciesId} 必须是在水溶液中的物种（aq）` })
      }
      if (amount !== null) {
        totalCharge += amount * species.charge
        for (const item of species.composition) {
          elementTotals.set(item.element, (elementTotals.get(item.element) ?? 0) + amount * item.count)
        }
      }
    })
    if (componentsOk && Math.abs(totalCharge) > 1e-9) {
      issues.push({
        path: `${path}.input.components`,
        message: `分析组分的净电荷之和为 ${totalCharge} mol 电荷，必须为 0（本模型不自动加电荷平衡离子）`
      })
    }

    if (input.gasPhase !== null) {
      const gas = input.gasPhase
      checkQuantity(gas.volume, 'L', `${path}.input.gasPhase.volume`, issues, { positive: true })
      const gasTemperature = checkQuantity(gas.temperature, 'K', `${path}.input.gasPhase.temperature`, issues, {
        positive: true
      })
      if (gasTemperature !== null && temperature !== null && Math.abs(gasTemperature - temperature) > 0.01) {
        issues.push({
          path: `${path}.input.gasPhase.temperature`,
          message: '气相温度必须与体系温度一致（容差 0.01 K）'
        })
      }
      if (!Array.isArray(gas.initialGas) || gas.initialGas.length === 0) {
        issues.push({ path: `${path}.input.gasPhase.initialGas`, message: '气相必须列出初始气体组成' })
      }
      gas.initialGas.forEach((gasItem, gasIndex) => {
        const gasPath = `${path}.input.gasPhase.initialGas[${gasIndex}]`
        const amount = checkQuantity(gasItem.amount, 'mol', `${gasPath}.amount`, issues, { nonNegative: true })
        const species = speciesById.get(gasItem.speciesId)
        if (!species) issues.push({ path: gasPath, message: `气相引用了未登记的物种 ${gasItem.speciesId}` })
        else if (species.phase !== 'g')
          issues.push({ path: gasPath, message: `气相初始物种 ${gasItem.speciesId} 必须是 g 相` })
        void amount
      })
    }
    if (!Array.isArray(input.equilibriumPhases)) {
      issues.push({ path: `${path}.input.equilibriumPhases`, message: 'equilibriumPhases 必须是数组（可为空）' })
    } else {
      input.equilibriumPhases.forEach((phase, phaseIndex) => {
        const phasePath = `${path}.input.equilibriumPhases[${phaseIndex}]`
        checkQuantity(phase.initialAmount, 'mol', `${phasePath}.initialAmount`, issues, { nonNegative: true })
        const species = speciesById.get(phase.speciesId)
        if (!species) issues.push({ path: phasePath, message: `平衡相引用了未登记的物种 ${phase.speciesId}` })
        else if (species.phase !== 's')
          issues.push({ path: phasePath, message: `平衡相 ${phase.speciesId} 必须是固相（s）` })
      })
    }

    // 参考值。
    const referenceIds = new Map<string, { value: Quantity; tolerance: Tolerance }>()
    if (benchmark.reference.ph !== null) {
      const ph = benchmark.reference.ph
      referenceIds.set(ph.id, { value: ph.value, tolerance: ph.tolerance })
      const phValue = checkQuantity(ph.value, 'pH', `${path}.reference.ph.value`, issues)
      if (phValue !== null && (phValue < 0 || phValue > 14)) {
        issues.push({ path: `${path}.reference.ph.value`, message: `pH 参考值 ${phValue} 超出 0–14 常规范围` })
      }
      if (ph.tolerance.kind !== 'absolute' || ph.tolerance.value.unit !== 'pH') {
        issues.push({ path: `${path}.reference.ph.tolerance`, message: 'pH 参考值应使用绝对容差（单位 pH），例如 0.1' })
      } else {
        checkQuantity(ph.tolerance.value, 'pH', `${path}.reference.ph.tolerance.value`, issues, { positive: true })
      }
      if (!isNonEmptyString(ph.basis) || !isNonEmptyString(ph.derivation)) {
        issues.push({ path: `${path}.reference.ph`, message: 'pH 参考值必须写明依据与推导' })
      }
      checkCitations(ph.citations, sourcesById, `${path}.reference.ph.citations`, 'pH 参考值', issues, true)
    }
    if (!Array.isArray(benchmark.reference.amounts) || benchmark.reference.amounts.length === 0) {
      issues.push({ path: `${path}.reference.amounts`, message: '基准必须至少给出一个参考量（pH 或物质的量）' })
    }
    benchmark.reference.amounts.forEach((amountRef, amountIndex) => {
      const amountPath = `${path}.reference.amounts[${amountIndex}](${amountRef.id})`
      if (!isNonEmptyString(amountRef.id)) issues.push({ path: amountPath, message: '参考量缺少 id' })
      else if (referenceIds.has(amountRef.id))
        issues.push({ path: amountPath, message: `参考量 id 重复：${amountRef.id}` })
      else referenceIds.set(amountRef.id, { value: amountRef.value, tolerance: amountRef.tolerance })
      const value = checkQuantity(amountRef.value, 'mol', `${amountPath}.value`, issues, { positive: true })
      const species = isNonEmptyString(amountRef.speciesId) ? speciesById.get(amountRef.speciesId) : undefined
      if (!isNonEmptyString(amountRef.speciesId)) {
        issues.push({ path: amountPath, message: '参考量必须用 speciesId 指明所对应的已登记物种' })
      } else if (!species) {
        issues.push({ path: amountPath, message: `参考量引用了未登记的物种 ${amountRef.speciesId}` })
      } else if (value !== null) {
        for (const item of species.composition) {
          const available = elementTotals.get(item.element) ?? 0
          if (value * item.count > available + 1e-9) {
            issues.push({
              path: amountPath,
              message: `参考量 ${amountRef.id} 含 ${item.element} ${(value * item.count).toPrecision(6)} mol，超过输入总量 ${available.toPrecision(6)} mol`
            })
          }
        }
      }
      if (amountRef.tolerance.kind === 'relative') {
        if (!(amountRef.tolerance.fraction > 0) || amountRef.tolerance.fraction >= 1) {
          issues.push({ path: `${amountPath}.tolerance`, message: '相对容差 fraction 必须在 (0, 1) 内' })
        }
      } else {
        issues.push({ path: `${amountPath}.tolerance`, message: '物质的量参考值应使用相对容差' })
      }
      if (!isNonEmptyString(amountRef.basis) || !isNonEmptyString(amountRef.derivation)) {
        issues.push({ path: amountPath, message: '参考量必须写明依据与推导' })
      }
      checkCitations(
        amountRef.citations,
        sourcesById,
        `${amountPath}.citations`,
        `参考量 ${amountRef.id}`,
        issues,
        true
      )
    })

    // 阶段 0 内核证据与前向校验。
    const measuredIds = new Set<string>()
    if (benchmark.validation.status === 'stage0-kernel-passed') {
      if (!isNonEmptyString(benchmark.validation.evidenceFile)) {
        issues.push({ path: `${path}.validation.evidenceFile`, message: '声明内核已通过必须给出证据文件' })
      }
      if (!Array.isArray(benchmark.validation.measured) || benchmark.validation.measured.length === 0) {
        issues.push({ path: `${path}.validation.measured`, message: '声明内核已通过必须给出实测值' })
      }
      benchmark.validation.measured.forEach((measured, measuredIndex) => {
        const measuredPath = `${path}.validation.measured[${measuredIndex}](${measured.id})`
        if (measuredIds.has(measured.id)) issues.push({ path: measuredPath, message: '实测值 id 重复' })
        measuredIds.add(measured.id)
        const reference = referenceIds.get(measured.id)
        if (!reference) {
          issues.push({ path: measuredPath, message: `实测值 ${measured.id} 没有对应的参考值` })
          return
        }
        const result = toleranceWithin(measured.value, reference.value, reference.tolerance)
        if (!result.pass) {
          issues.push({ path: measuredPath, message: `实测值 ${measured.id} 不在参考容差内（${result.detail}）` })
        }
      })
    } else if (benchmark.validation.status === 'not-run') {
      if (benchmark.validation.evidenceFile !== null) {
        issues.push({ path: `${path}.validation.evidenceFile`, message: '内核未运行的基准不得引用内核证据文件' })
      }
      if (benchmark.validation.measured.length !== 0) {
        issues.push({ path: `${path}.validation.measured`, message: '内核未运行的基准不得填写实测值' })
      }
    } else {
      issues.push({
        path: `${path}.validation.status`,
        message: `未知的验证状态 ${String(benchmark.validation.status)}`
      })
    }
    if (!isNonEmptyString(benchmark.validation.note))
      issues.push({ path: `${path}.validation.note`, message: '缺少验证状态说明' })

    checkStatus(benchmark.dataStatus, `${path}.dataStatus`, issues)
    checkCitations(
      benchmark.citations,
      sourcesById,
      `${path}.citations`,
      `基准 ${benchmark.id}`,
      issues,
      benchmark.dataStatus === 'verified'
    )
  })
}

// ---------------------------------------------------------------------------
// 引导实验
// ---------------------------------------------------------------------------

function validateGuides(
  guides: readonly GuidedExperimentDefinition[],
  reagentIds: ReadonlySet<string>,
  sourcesById: ReadonlyMap<string, SourceRecord>,
  issues: ValidationIssue[]
): Set<string> {
  const ids = new Set<string>()
  guides.forEach((guide, index) => {
    const path = `guides[${index}](${guide.id})`
    if (!isNonEmptyString(guide.id)) issues.push({ path, message: '引导实验缺少 id' })
    else if (ids.has(guide.id)) issues.push({ path, message: `引导实验 id 重复：${guide.id}` })
    else ids.add(guide.id)
    for (const field of ['title', 'purpose', 'modelBoundary', 'note'] as const) {
      if (!isNonEmptyString(guide[field])) issues.push({ path, message: `引导实验缺少 ${field}` })
    }
    if (!['qualitative-bench', 'planned', 'outside-v1'].includes(guide.availability)) {
      issues.push({ path, message: `未知的可用状态 ${String(guide.availability)}` })
    }
    if (!Array.isArray(guide.curriculum) || guide.curriculum.length === 0) {
      issues.push({ path: `${path}.curriculum`, message: '引导实验必须给出课程/教材依据' })
    }
    if (!Array.isArray(guide.safety) || guide.safety.length === 0) {
      issues.push({ path: `${path}.safety`, message: '引导实验必须给出虚拟实验安全提示' })
    }
    guide.reagents.forEach((reagentId, reagentIndex) => {
      if (!reagentIds.has(reagentId)) {
        issues.push({ path: `${path}.reagents[${reagentIndex}]`, message: `引用了未登记的试剂 ${reagentId}` })
      }
    })
    if (!Array.isArray(guide.steps) || guide.steps.length === 0) {
      issues.push({ path: `${path}.steps`, message: '引导实验必须至少有一个操作步骤' })
    }
    const stepIds = new Set<string>()
    guide.steps.forEach((step, stepIndex) => {
      const stepPath = `${path}.steps[${stepIndex}]`
      if (!isNonEmptyString(step.id)) issues.push({ path: stepPath, message: '步骤缺少 id' })
      else if (stepIds.has(step.id)) issues.push({ path: stepPath, message: `步骤 id 重复：${step.id}` })
      else stepIds.add(step.id)
      if (!isNonEmptyString(step.instruction)) issues.push({ path: stepPath, message: '步骤缺少操作说明' })
      if (!['add-reagent', 'add-water', 'heat', 'stir', 'measure', 'observe', 'note'].includes(step.kind)) {
        issues.push({ path: stepPath, message: `未知步骤类型 ${String(step.kind)}` })
      }
      if (step.kind === 'add-reagent' && !isNonEmptyString(step.reagentId)) {
        issues.push({ path: stepPath, message: 'add-reagent 步骤必须指定 reagentId' })
      }
      if (step.reagentId !== undefined && !reagentIds.has(step.reagentId)) {
        issues.push({ path: stepPath, message: `步骤引用了未登记的试剂 ${step.reagentId}` })
      }
      if (step.amount !== undefined) {
        if (!isFiniteNumber(step.amount.value) || step.amount.value <= 0) {
          issues.push({ path: stepPath, message: '步骤用量必须是正数' })
        }
      }
      if (step.temperature !== undefined) {
        checkRange(step.temperature, 'K', `${stepPath}.temperature`, issues, { positive: true })
      }
    })
    checkCitations(guide.citations, sourcesById, `${path}.citations`, `引导实验 ${guide.id}`, issues, false)
  })
  return ids
}

// ---------------------------------------------------------------------------
// 注册表整体校验
// ---------------------------------------------------------------------------

/** 校验整个数据注册表；返回空数组表示全部通过。 */
export function validateRegistry(registry: DomainRegistry): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const sourcesById = validateSources(registry.sources, issues)
  const weights = validateElements(registry.elements, sourcesById, issues)
  const speciesById = validateSpecies(registry.species, sourcesById, weights, issues)
  const reagentsById = validateReagents(registry.reagents, speciesById, sourcesById, weights, issues)
  const reagentIds = new Set(reagentsById.keys())
  validateConstants(registry.constants, sourcesById, issues)
  validateBenchmarks(registry.benchmarks, speciesById, sourcesById, issues)
  validateGuides(registry.guides, reagentIds, sourcesById, issues)
  const guideAvailability = new Map<string, GuideAvailability>()
  registry.guides.forEach(guide => {
    if (!guideAvailability.has(guide.id)) guideAvailability.set(guide.id, guide.availability)
  })
  validateBoundaries(registry.boundaries, guideAvailability, sourcesById, issues)
  return issues
}

// ---------------------------------------------------------------------------
// 计算结果状态规则
// ---------------------------------------------------------------------------

function validateConservation(
  audit: NonNullable<CalculationResult['conservation']>,
  path: string,
  issues: ValidationIssue[]
): boolean {
  let consistent = true
  if (!Array.isArray(audit.elements) || audit.elements.length === 0) {
    issues.push({ path: `${path}.elements`, message: '守恒审计必须至少包含一个元素的账目' })
    consistent = false
  }
  const seen = new Set<string>()
  for (const [index, entry] of (audit.elements ?? []).entries()) {
    const entryPath = `${path}.elements[${index}](${entry.element})`
    if (!ELEMENT_SYMBOLS.includes(entry.element))
      issues.push({ path: entryPath, message: `未知元素 ${String(entry.element)}` })
    if (seen.has(entry.element)) issues.push({ path: entryPath, message: `元素 ${entry.element} 的账目重复` })
    seen.add(entry.element)
    const before = checkQuantity(entry.before, 'mol', `${entryPath}.before`, issues, { nonNegative: true })
    const after = checkQuantity(entry.after, 'mol', `${entryPath}.after`, issues, { nonNegative: true })
    const tolerance = checkQuantity(entry.tolerance, 'mol', `${entryPath}.tolerance`, issues, { nonNegative: true })
    if (before !== null && after !== null && tolerance !== null) {
      const expected = Math.abs(after - before) <= tolerance + 1e-12
      if (entry.passes !== expected) {
        issues.push({
          path: entryPath,
          message: `passes=${String(entry.passes)} 与账目不符（before=${before}, after=${after}, tolerance=${tolerance}）`
        })
        consistent = false
      }
    }
  }
  const charge = audit.charge
  if (!charge) {
    issues.push({ path: `${path}.charge`, message: '守恒审计缺少电荷账目' })
    consistent = false
  } else {
    const before = checkQuantity(charge.before, 'mol', `${path}.charge.before`, issues)
    const after = checkQuantity(charge.after, 'mol', `${path}.charge.after`, issues)
    const tolerance = checkQuantity(charge.tolerance, 'mol', `${path}.charge.tolerance`, issues, { nonNegative: true })
    if (before !== null && after !== null && tolerance !== null) {
      const expected = Math.abs(after - before) <= tolerance + 1e-12
      if (charge.passes !== expected) {
        issues.push({ path: `${path}.charge`, message: `charge.passes=${String(charge.passes)} 与电荷账目不符` })
        consistent = false
      }
    }
    if (!isNonEmptyString(charge.note)) issues.push({ path: `${path}.charge`, message: '电荷账目缺少单位/口径说明' })
  }
  const allPass = audit.elements.every(entry => entry.passes) && audit.charge.passes
  if (audit.passes !== allPass) {
    issues.push({ path: `${path}.passes`, message: `conservation.passes=${String(audit.passes)} 与各账目不一致` })
    consistent = false
  }
  if (!isNonEmptyString(audit.note)) issues.push({ path: `${path}.note`, message: '守恒审计缺少说明' })
  return consistent
}

function validateUncertainty(
  value: Quantity | null,
  uncertainty: CalculationResult['quantities'][number]['uncertainty'],
  path: string,
  issues: ValidationIssue[]
): void {
  if (!uncertainty || typeof uncertainty !== 'object') {
    issues.push({ path, message: '缺少不确定性说明' })
    return
  }
  if (value === null) {
    if (uncertainty.kind !== 'not-quantified' || !isNonEmptyString(uncertainty.note)) {
      issues.push({ path, message: '无可靠数值时，uncertainty 必须是带说明的 not-quantified' })
    }
    return
  }
  switch (uncertainty.kind) {
    case 'tolerance': {
      const tol = checkQuantity(uncertainty.tolerance, value.unit, `${path}.tolerance`, issues, { positive: true })
      void tol
      break
    }
    case 'interval': {
      const low = checkQuantity(uncertainty.min, value.unit, `${path}.min`, issues)
      const high = checkQuantity(uncertainty.max, value.unit, `${path}.max`, issues)
      if (low !== null && high !== null && low > high) issues.push({ path, message: '不确定性区间下界大于上界' })
      break
    }
    case 'not-quantified':
      if (!isNonEmptyString(uncertainty.note)) issues.push({ path, message: 'not-quantified 必须说明原因' })
      break
    default:
      issues.push({ path, message: `未知的不确定性类型 ${String((uncertainty as { kind?: unknown }).kind)}` })
  }
}

/**
 * 校验单个计算结果是否遵守状态规则。重点：
 * - `verified`：必须给出通过的元素+电荷守恒审计，所有输出为 computed 且非空；
 * - `estimated`：必须带假设、适用边界、可信度与至少一个 estimated 数值；
 * - `no-reaction`：不得含 estimated 数值，必须说明适用范围或假设；
 * - `outside-model` / `invalid-input`：不得输出任何数值，confidence 为 null，必须写明限制；
 * - conservation 存在且失败时，不得标为 verified / estimated / no-reaction。
 */
export function validateCalculationResult(result: CalculationResult): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const path = `result(${result.id})`
  if (!isNonEmptyString(result.id)) issues.push({ path, message: '结果缺少 id' })
  if (!isNonEmptyString(result.experimentId)) issues.push({ path, message: '结果缺少 experimentId' })
  if (isNonEmptyString(result.createdAt) && Number.isNaN(Date.parse(result.createdAt))) {
    issues.push({ path: `${path}.createdAt`, message: 'createdAt 必须是可解析时间' })
  }
  if (!RESULT_STATUSES.includes(result.status)) {
    issues.push({ path: `${path}.status`, message: `未知的结果状态 ${String(result.status)}` })
    return issues
  }
  if (!isNonEmptyString(result.summary)) issues.push({ path: `${path}.summary`, message: '结果缺少摘要' })

  // 模型上下文与条件。
  for (const field of ['boundaryId', 'boundaryVersion', 'engine', 'dataVersion'] as const) {
    if (!isNonEmptyString(result.model[field]))
      issues.push({ path: `${path}.model.${field}`, message: `缺少模型上下文 ${field}` })
  }
  if (result.model.engineVersion !== null && !isNonEmptyString(result.model.engineVersion)) {
    issues.push({ path: `${path}.model.engineVersion`, message: 'engineVersion 必须是非空字符串或 null' })
  }
  checkQuantity(result.conditions.temperature, 'K', `${path}.conditions.temperature`, issues, { positive: true })
  checkQuantity(result.conditions.pressure, 'bar', `${path}.conditions.pressure`, issues, { positive: true })
  if (result.conditions.waterMass !== null) {
    checkQuantity(result.conditions.waterMass, 'kg', `${path}.conditions.waterMass`, issues, { positive: true })
  }
  for (const [index, component] of result.conditions.totals.entries()) {
    const componentPath = `${path}.conditions.totals[${index}]`
    if (!isNonEmptyString(component.speciesId)) issues.push({ path: componentPath, message: '总量缺少 speciesId' })
    checkQuantity(component.amount, 'mol', `${componentPath}.amount`, issues, { positive: true })
  }
  // 输出量。
  const seenQuantityIds = new Set<string>()
  if (!Array.isArray(result.quantities)) {
    issues.push({ path: `${path}.quantities`, message: 'quantities 必须是数组' })
  } else {
    result.quantities.forEach((item, index) => {
      const itemPath = `${path}.quantities[${index}](${item.id})`
      if (!isNonEmptyString(item.id)) issues.push({ path: itemPath, message: '输出量缺少 id' })
      else if (seenQuantityIds.has(item.id)) issues.push({ path: itemPath, message: `输出量 id 重复：${item.id}` })
      else seenQuantityIds.add(item.id)
      if (!isNonEmptyString(item.label)) issues.push({ path: itemPath, message: '输出量缺少 label' })
      if (!isNonEmptyString(item.basis)) issues.push({ path: itemPath, message: '输出量缺少依据 basis' })
      if (!['computed', 'estimated', 'unavailable'].includes(item.evidence)) {
        issues.push({ path: itemPath, message: `未知证据类型 ${String(item.evidence)}` })
      }
      if (item.value === null) {
        if (item.evidence !== 'unavailable') {
          issues.push({ path: itemPath, message: 'value 为 null 时 evidence 必须是 unavailable' })
        }
      } else {
        if (item.evidence === 'unavailable') {
          issues.push({ path: itemPath, message: 'evidence 为 unavailable 时 value 必须为 null' })
        }
        if (!isFiniteNumber(item.value.value) || typeof item.value.unit !== 'string') {
          issues.push({ path: itemPath, message: '输出值必须是带单位的有限数' })
        } else if (item.unit !== undefined && item.unit !== item.value.unit) {
          issues.push({
            path: itemPath,
            message: `unit 字段 ${String(item.unit)} 与 value.unit ${item.value.unit} 不一致`
          })
        }
        if (item.evidence !== 'unavailable' && (!Array.isArray(item.citations) || item.citations.length === 0)) {
          issues.push({ path: itemPath, message: '有数值的输出量必须给出依据来源' })
        }
      }
      if (Array.isArray(item.citations)) {
        for (const [citationIndex, citation] of item.citations.entries()) {
          if (!citation || !isNonEmptyString(citation.sourceId)) {
            issues.push({ path: `${itemPath}.citations[${citationIndex}]`, message: '引用缺少 sourceId' })
          }
        }
      }
      validateUncertainty(item.value, item.uncertainty, `${itemPath}.uncertainty`, issues)
    })
  }

  // 守恒审计。
  let conservationPasses: boolean | null = null
  if (result.conservation !== null) {
    const consistent = validateConservation(result.conservation, `${path}.conservation`, issues)
    conservationPasses = result.conservation.passes
    if (!consistent) conservationPasses = false
  }
  if (conservationPasses === false && ['verified', 'estimated', 'no-reaction'].includes(result.status)) {
    issues.push({ path: `${path}.conservation`, message: `${result.status} 结果不得伴随未通过的守恒审计` })
  }

  // 各状态的附加规则。
  const quantities = Array.isArray(result.quantities) ? result.quantities : []
  const assumptionsOk = Array.isArray(result.assumptions) && result.assumptions.length > 0
  const limitationsOk = Array.isArray(result.limitations) && result.limitations.length > 0
  const citationsOk = Array.isArray(result.citations) && result.citations.length > 0
  if (!Array.isArray(result.assumptions))
    issues.push({ path: `${path}.assumptions`, message: 'assumptions 必须是数组' })
  if (!Array.isArray(result.limitations))
    issues.push({ path: `${path}.limitations`, message: 'limitations 必须是数组' })
  if (!Array.isArray(result.citations)) issues.push({ path: `${path}.citations`, message: 'citations 必须是数组' })
  if (!Array.isArray(result.diagnostics))
    issues.push({ path: `${path}.diagnostics`, message: 'diagnostics 必须是数组' })

  switch (result.status) {
    case 'verified': {
      if (result.conservation === null) {
        issues.push({ path: `${path}.conservation`, message: 'verified 结果必须附带守恒审计' })
      } else if (!result.conservation.passes) {
        issues.push({ path: `${path}.conservation`, message: 'verified 结果的守恒审计必须通过' })
      }
      if (quantities.length === 0)
        issues.push({ path: `${path}.quantities`, message: 'verified 结果必须至少给出一个输出量' })
      quantities.forEach((item, index) => {
        if (item.evidence !== 'computed') {
          issues.push({
            path: `${path}.quantities[${index}]`,
            message: `verified 结果只能包含 computed 数值，收到 ${item.evidence}`
          })
        }
        if (item.value === null) {
          issues.push({ path: `${path}.quantities[${index}]`, message: 'verified 结果不得包含无值输出' })
        }
      })
      if (!citationsOk) issues.push({ path: `${path}.citations`, message: 'verified 结果必须给出规则/数据来源' })
      break
    }
    case 'estimated': {
      if (!assumptionsOk) issues.push({ path: `${path}.assumptions`, message: 'estimated 结果必须写明估算假设' })
      if (!limitationsOk) issues.push({ path: `${path}.limitations`, message: 'estimated 结果必须写明适用范围与限制' })
      if (result.confidence === null || !['high', 'medium', 'low'].includes(result.confidence)) {
        issues.push({ path: `${path}.confidence`, message: 'estimated 结果必须给出可信度 high/medium/low' })
      }
      if (!quantities.some(item => item.evidence === 'estimated')) {
        issues.push({ path: `${path}.quantities`, message: 'estimated 结果必须至少含一个带 estimated 标签的数值' })
      }
      if (!citationsOk) issues.push({ path: `${path}.citations`, message: 'estimated 结果必须给出估算依据来源' })
      break
    }
    case 'no-reaction': {
      quantities.forEach((item, index) => {
        if (item.evidence === 'estimated') {
          issues.push({ path: `${path}.quantities[${index}]`, message: 'no-reaction 结果不得包含 estimated 数值' })
        }
      })
      if (!assumptionsOk && !limitationsOk) {
        issues.push({ path: `${path}.assumptions`, message: 'no-reaction 结论必须说明适用范围或假设' })
      }
      if (!citationsOk) issues.push({ path: `${path}.citations`, message: 'no-reaction 结论必须给出规则来源' })
      break
    }
    case 'outside-model':
    case 'invalid-input': {
      if (result.confidence !== null)
        issues.push({
          path: `${path}.confidence`,
          message: `${result.status} 结果不能给出可信度（confidence 必须为 null）`
        })
      quantities.forEach((item, index) => {
        if (item.value !== null || item.evidence !== 'unavailable') {
          issues.push({
            path: `${path}.quantities[${index}]`,
            message: `${result.status} 结果不得输出定量数值（必须 value=null 且 evidence=unavailable）`
          })
        }
      })
      if (!limitationsOk)
        issues.push({ path: `${path}.limitations`, message: `${result.status} 结果必须写明原因/边界` })
      if (result.status === 'outside-model' && !citationsOk) {
        // 超出模型范围的说明可以引用边界文档；不强制要求外部来源。
      }
      break
    }
  }
  return issues
}

// ---------------------------------------------------------------------------
// 实验记录
// ---------------------------------------------------------------------------

/** 校验用户操作记录的结构与输入范围（不判断反应结果）。 */
export function validateExperimentRecord(
  record: ExperimentRecord,
  registry: Pick<DomainRegistry, 'reagents'>
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const path = `record(${record.id})`
  if (!isNonEmptyString(record.id)) issues.push({ path, message: '实验记录缺少 id' })
  if (!isNonEmptyString(record.title)) issues.push({ path, message: '实验记录缺少标题' })
  if (record.schemaVersion !== 1) issues.push({ path: `${path}.schemaVersion`, message: '目前只支持 schemaVersion 1' })
  if (record.createdAt && Number.isNaN(Date.parse(record.createdAt))) {
    issues.push({ path: `${path}.createdAt`, message: 'createdAt 必须是可解析时间' })
  }
  if (record.guideId !== null && !isNonEmptyString(record.guideId)) {
    issues.push({ path: `${path}.guideId`, message: 'guideId 必须是非空字符串或 null' })
  }
  const capacity = checkQuantity(record.vessel.capacity, 'L', `${path}.vessel.capacity`, issues, { positive: true })
  if (capacity !== null && capacity > 1)
    issues.push({ path: `${path}.vessel.capacity`, message: '单个容器容量不应超过 1 L' })
  const initialT = checkQuantity(record.initialTemperature, 'K', `${path}.initialTemperature`, issues, {
    positive: true
  })
  if (initialT !== null && (initialT < 273.15 || initialT > 373.15)) {
    issues.push({ path: `${path}.initialTemperature`, message: '初始温度必须在 273.15–373.15 K（水相液相范围）内' })
  }
  checkQuantity(record.ambientPressure, 'bar', `${path}.ambientPressure`, issues, { positive: true })
  const reagentsById = new Map(registry.reagents.map(reagent => [reagent.id, reagent]))
  const seenOperations = new Set<string>()
  if (!Array.isArray(record.operations) || record.operations.length === 0) {
    issues.push({ path: `${path}.operations`, message: '实验记录必须至少包含一个操作' })
  }
  record.operations.forEach((operation, index) => {
    const opPath = `${path}.operations[${index}](${operation.id})`
    if (!isNonEmptyString(operation.id)) issues.push({ path: opPath, message: '操作缺少 id' })
    else if (seenOperations.has(operation.id)) issues.push({ path: opPath, message: `操作 id 重复：${operation.id}` })
    else seenOperations.add(operation.id)

    if (operation.kind === 'pour' || operation.kind === 'drop') {
      const reagent = reagentsById.get(operation.reagentId)
      if (!reagent) {
        issues.push({ path: opPath, message: `操作引用了未登记的试剂 ${operation.reagentId}` })
        return
      }
      const volume = checkQuantity(operation.volume, 'L', `${opPath}.volume`, issues, { positive: true })
      if (volume !== null && capacity !== null && volume > capacity + 1e-12) {
        issues.push({ path: opPath, message: `用量 ${volume} L 超过容器容量 ${capacity} L` })
      }
      if (reagent.kind === 'solvent') {
        if (operation.concentration !== null) {
          issues.push({ path: `${opPath}.concentration`, message: '纯溶剂不应带浓度' })
        }
      } else {
        const concentration = checkQuantity(operation.concentration, 'mol/L', `${opPath}.concentration`, issues, {
          positive: true
        })
        if (concentration !== null && reagent.concentrationRange !== null) {
          const min = convert(reagent.concentrationRange.min, 'mol/L').value
          const max = convert(reagent.concentrationRange.max, 'mol/L').value
          if (concentration < min - 1e-12 || concentration > max + 1e-12) {
            issues.push({
              path: `${opPath}.concentration`,
              message: `浓度 ${concentration} mol/L 超出试剂 ${reagent.id} 的可选用范围 ${min}–${max} mol/L`
            })
          }
        }
      }
      const temperature = checkQuantity(operation.temperature, 'K', `${opPath}.temperature`, issues, { positive: true })
      if (temperature !== null && (temperature < 273.15 || temperature > 373.15)) {
        issues.push({ path: `${opPath}.temperature`, message: '加入温度必须在 273.15–373.15 K 内' })
      }
      if (operation.kind === 'drop') {
        if (operation.concentration === null)
          issues.push({ path: `${opPath}.concentration`, message: '滴加必须指定浓度' })
      } else if (operation.concentration === null && reagent.kind !== 'solvent') {
        issues.push({ path: `${opPath}.concentration`, message: '倾倒水溶液必须指定浓度' })
      }
    } else if (operation.kind === 'heat') {
      const target = checkQuantity(operation.targetTemperature, 'K', `${opPath}.targetTemperature`, issues, {
        positive: true
      })
      if (target !== null && (target < 273.15 || target > 373.15)) {
        issues.push({
          path: `${opPath}.targetTemperature`,
          message: '加热目标温度必须在 273.15–373.15 K（0–100 °C）内；更宽范围尚无数据覆盖'
        })
      }
    } else if (operation.kind === 'stir') {
      if (
        operation.durationSeconds !== null &&
        !(isFiniteNumber(operation.durationSeconds) && operation.durationSeconds > 0)
      ) {
        issues.push({ path: `${opPath}.durationSeconds`, message: '搅拌时长必须为正数或 null' })
      }
    } else if (operation.kind === 'measure') {
      if (!['pH', 'temperature', 'precipitate-amount', 'gas-amount'].includes(operation.target)) {
        issues.push({ path: `${opPath}.target`, message: `未知测量目标 ${String(operation.target)}` })
      }
    } else {
      issues.push({ path: opPath, message: `未知操作类型 ${String((operation as { kind?: unknown }).kind)}` })
    }
  })
  return issues
}

/** 供测试/脚本快速检查元素守恒的便捷封装：返回正误与审计对象。 */
export function checkMassAndChargeBalance(
  before: Parameters<typeof auditConservation>[0],
  after: Parameters<typeof auditConservation>[1],
  toleranceMol = 1e-9
): { readonly passes: boolean; readonly audit: ReturnType<typeof auditConservation> } {
  const audit = auditConservation(before, after, toleranceMol)
  return { passes: audit.passes, audit }
}

/** 构造一条 mol 量，便于测试和阶段 2 复用。 */
export function mol(value: number): Quantity<'mol'> {
  return quantity(value, 'mol')
}
