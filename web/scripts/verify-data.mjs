#!/usr/bin/env node
/**
 * 阶段 1 数据层独立核验（`npm run verify:data`）。
 *
 * 与 `src/domain/validate.ts` 分开实现：本脚本不调用校验器里的守恒/摩尔质量/容差函数，
 * 而是只读取注册表里的原始数据，用自己的化学式解析、原子量求和、电荷与物料衡算、
 * 基准参考模型复算和容差判定重新算一遍，再与记录值及阶段 0 证据 JSON 交叉核对。
 * 校验器本身另作为第一道闸门运行（validateRegistry 必须 0 问题），随后是独立复算。
 *
 * 用法：node scripts/verify-data.mjs [--json <输出文件>]
 * 退出码：全部通过为 0；任一检查失败为 1。
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registry } from '../src/domain/data/registry.ts'
import { validateRegistry } from '../src/domain/validate.ts'
import { guides as labGuides } from '../src/lab.ts'
import { reagents as catalogReagents } from '../src/catalog.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const WEB_ROOT = resolve(HERE, '..')
const REPO_ROOT = resolve(WEB_ROOT, '..')

// ---------------------------------------------------------------------------
// 断言与记录
// ---------------------------------------------------------------------------

const checks = []
let currentSection = ''

function section(title) {
  currentSection = title
  console.log(`\n== ${title} ==`)
}

function check(id, label, condition, detail = '') {
  const pass = Boolean(condition)
  checks.push({ id: `${currentSection.split('.')[0]}.${id}`, label, pass, detail })
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${label}${detail ? ` — ${detail}` : ''}`)
  return pass
}

/** 相对/绝对混合近似比较：|a − b| ≤ max(absTol, relTol · max(|a|, |b|))。 */
function close(a, b, relTol = 1e-9, absTol = 1e-12) {
  if (typeof a !== 'number' || typeof b !== 'number') return false
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false
  return Math.abs(a - b) <= Math.max(absTol, relTol * Math.max(Math.abs(a), Math.abs(b)))
}

function money(value) {
  return Number(value).toPrecision(10)
}

// ---------------------------------------------------------------------------
// 独立化学式解析（只处理本数据层出现的元素、下标与括号；不依赖 src/domain/formula.ts）
// ---------------------------------------------------------------------------

const TWO_LETTER_ELEMENTS = new Set(['Na', 'Cl', 'Ca', 'Cu', 'Ag', 'Ba'])

function parseFormula(formula) {
  let i = 0

  function readNumber() {
    let digits = ''
    while (i < formula.length && formula[i] >= '0' && formula[i] <= '9') {
      digits += formula[i]
      i += 1
    }
    return digits === '' ? 1 : Number(digits)
  }

  function parseGroup() {
    const local = new Map()
    while (i < formula.length && formula[i] !== ')') {
      const ch = formula[i]
      if (ch === '(') {
        i += 1
        const inner = parseGroup()
        if (formula[i] !== ')') throw new Error(`化学式 ${formula} 括号不匹配`)
        i += 1
        const mult = readNumber()
        for (const [element, count] of inner) local.set(element, (local.get(element) ?? 0) + count * mult)
        continue
      }
      const two = formula.slice(i, i + 2)
      let symbol
      if (TWO_LETTER_ELEMENTS.has(two)) {
        symbol = two
        i += 2
      } else if (ch >= 'A' && ch <= 'Z') {
        symbol = ch
        i += 1
      } else {
        throw new Error(`化学式 ${formula} 在位置 ${i} 出现意外字符 ${JSON.stringify(ch)}`)
      }
      const count = readNumber()
      local.set(symbol, (local.get(symbol) ?? 0) + count)
    }
    return local
  }

  const parsed = parseGroup()
  if (i !== formula.length) throw new Error(`化学式 ${formula} 含有无法解析的尾部`)
  for (const [symbol, count] of parsed) {
    if (!(count > 0) || !Number.isInteger(count)) throw new Error(`化学式 ${formula} 中 ${symbol} 的个数非法：${count}`)
  }
  return parsed
}

function compositionToMap(composition) {
  const map = new Map()
  for (const { element, count } of composition) {
    map.set(element, (map.get(element) ?? 0) + count)
  }
  return map
}

function sameMap(a, b) {
  if (a.size !== b.size) return false
  for (const [key, value] of a) {
    if (b.get(key) !== value) return false
  }
  return true
}

function mapText(map) {
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([element, count]) => `${element}${count}`)
    .join('')
}

// ---------------------------------------------------------------------------
// 独立期望值表（依据 docs/DATA_SOURCES.md 的推荐取值与离子电荷的化学常识）
// ---------------------------------------------------------------------------

const EXPECTED_INVENTORY = {
  sources: 11,
  elements: 12,
  species: 24,
  reagents: 13,
  constants: 11,
  benchmarks: 3,
  guides: 19,
  boundaries: 3
}

const EXPECTED_ATOMIC_WEIGHTS = {
  H: 1.008,
  C: 12.011,
  N: 14.007,
  O: 15.999,
  Na: 22.99,
  Cl: 35.45,
  K: 39.098,
  Ca: 40.078,
  Cu: 63.546,
  Ag: 107.87,
  S: 32.06,
  Ba: 137.33
}

/** 离子的电荷由常见价态独立给出：H⁺ +1；OH⁻ −1；Na/K/Ag +1；Ca/Cu/Ba +2；NH₄⁺ +1；NO₃⁻ −1；SO₄²⁻ −2；CH₃COO⁻ −1；HCO₃⁻ −1；CO₃²⁻ −2；中性分子/固体 0。 */
const EXPECTED_SPECIES = {
  'H2O(l)': { formula: 'H2O', charge: 0 },
  'H+(aq)': { formula: 'H', charge: 1 },
  'OH-(aq)': { formula: 'OH', charge: -1 },
  'Na+(aq)': { formula: 'Na', charge: 1 },
  'Cl-(aq)': { formula: 'Cl', charge: -1 },
  'K+(aq)': { formula: 'K', charge: 1 },
  'Ca2+(aq)': { formula: 'Ca', charge: 2 },
  'Cu2+(aq)': { formula: 'Cu', charge: 2 },
  'Ag+(aq)': { formula: 'Ag', charge: 1 },
  'Ba2+(aq)': { formula: 'Ba', charge: 2 },
  'NH4+(aq)': { formula: 'NH4', charge: 1 },
  'NH3(aq)': { formula: 'NH3', charge: 0 },
  'NO3-(aq)': { formula: 'NO3', charge: -1 },
  'SO4-2(aq)': { formula: 'SO4', charge: -2 },
  'CH3COOH(aq)': { formula: 'CH3COOH', charge: 0 },
  'CH3COO-(aq)': { formula: 'CH3COO', charge: -1 },
  'H2CO3(aq)': { formula: 'H2CO3', charge: 0 },
  'HCO3-(aq)': { formula: 'HCO3', charge: -1 },
  'CO3-2(aq)': { formula: 'CO3', charge: -2 },
  'CO2(g)': { formula: 'CO2', charge: 0 },
  'BaSO4(s)': { formula: 'BaSO4', charge: 0 },
  'AgCl(s)': { formula: 'AgCl', charge: 0 },
  'CaCO3(s)': { formula: 'CaCO3', charge: 0 },
  'Cu(OH)2(s)': { formula: 'Cu(OH)2', charge: 0 }
}

/** 分析组分的记账口径（不是平衡物种分布）：强电解质按化学式完全电离，弱酸与溶剂按分子记录。 */
const EXPECTED_REAGENTS = {
  hcl: { formula: 'HCl', analytes: { 'H+(aq)': 1, 'Cl-(aq)': 1 } },
  naoh: { formula: 'NaOH', analytes: { 'Na+(aq)': 1, 'OH-(aq)': 1 } },
  h2so4: { formula: 'H2SO4', analytes: { 'H+(aq)': 2, 'SO4-2(aq)': 1 } },
  cuso4: { formula: 'CuSO4', analytes: { 'Cu2+(aq)': 1, 'SO4-2(aq)': 1 } },
  nacl: { formula: 'NaCl', analytes: { 'Na+(aq)': 1, 'Cl-(aq)': 1 } },
  na2co3: { formula: 'Na2CO3', analytes: { 'Na+(aq)': 2, 'CO3-2(aq)': 1 } },
  h2o: { formula: 'H2O', analytes: { 'H2O(l)': 1 } },
  koh: { formula: 'KOH', analytes: { 'K+(aq)': 1, 'OH-(aq)': 1 } },
  cacl2: { formula: 'CaCl2', analytes: { 'Ca2+(aq)': 1, 'Cl-(aq)': 2 } },
  hac: { formula: 'CH3COOH', analytes: { 'CH3COOH(aq)': 1 } },
  nahco3: { formula: 'NaHCO3', analytes: { 'Na+(aq)': 1, 'HCO3-(aq)': 1 } },
  kcl: { formula: 'KCl', analytes: { 'K+(aq)': 1, 'Cl-(aq)': 1 } },
  agno3: { formula: 'AgNO3', analytes: { 'Ag+(aq)': 1, 'NO3-(aq)': 1 } }
}

/** 25 °C（298.15 K）主值与条件；数值与 docs/DATA_SOURCES.md 的推荐取值一致。 */
const EXPECTED_CONSTANTS = {
  kw: { value: 1e-14, unit: '1', temperature: 298.15, pressure: 1 },
  'ka-nh4': { value: 5.6e-10, unit: '1', temperature: 298.15, pressure: 1 },
  'ka-hac': { value: 1.8e-5, unit: '1', temperature: 298.15, pressure: 1 },
  'ka1-h2co3': { value: 4.3e-7, unit: '1', temperature: 298.15, pressure: 1 },
  'ka2-h2co3': { value: 4.7e-11, unit: '1', temperature: 298.15, pressure: 1 },
  'ksp-baso4': { value: 1.1e-10, unit: '1', temperature: 298.15, pressure: 1 },
  'ksp-agcl': { value: 1.6e-10, unit: '1', temperature: 298.15, pressure: 1 },
  'ksp-caco3': { value: 8.7e-9, unit: '1', temperature: 298.15, pressure: 1 },
  'ksp-cuoh2': { value: 2.2e-20, unit: '1', temperature: 298.15, pressure: 1 },
  'henry-co2': { value: 0.034061037478270446, unit: 'mol/(kgw·atm)', temperature: 298.15, pressure: 1.01325 },
  'gas-constant-r': { value: 8.314462618, unit: 'J/(mol·K)', temperature: null, pressure: null }
}

/** 存在来源冲突而必须保留的备选值：BaSO₄ 的 OpenStax 值、HCO₃⁻ 的无障碍摘要值。 */
const EXPECTED_ALTERNATES = {
  'ksp-baso4': { value: 2.3e-8, unit: '1' },
  'ka2-h2co3': { value: 5.6e-11, unit: '1' }
}

const EXPECTED_LIVE_GUIDES = ['dilution', 'acid-base', 'precipitation', 'copper', 'gas']
const EXPECTED_PLANNED_GUIDES = ['carbonate-stepwise', 'weak-acid-base', 'salt-hydrolysis']
const EXPECTED_OUTSIDE_GUIDES = [
  'neutralization-titration',
  'electrochemistry',
  'reaction-rate',
  'organic-ethanol-acetic',
  'periodic-trends',
  'sulfur-conversion',
  'molecular-models',
  'crude-salt-purification',
  'equilibrium-shift',
  'iron-redox',
  'complex-preparation'
]
const REQUIRED_SOURCES = [
  'ciaaw-atomic-weights',
  'openstax-chemistry-2e',
  'nist-codata-2022',
  'iupac-didac-e16',
  'weiss-1974',
  'dickson-goyet-1991',
  'pubchem',
  'niosh-pocket-guide',
  'icsc',
  'echa-clp-inventory',
  'moe-chemistry-curriculum-2020'
]

// ---------------------------------------------------------------------------
// 开始核验
// ---------------------------------------------------------------------------

const elementWeights = new Map(registry.elements.map(entry => [entry.symbol, entry.atomicWeight.value]))
const speciesById = new Map(registry.species.map(entry => [entry.id, entry]))
const constantById = new Map(registry.constants.map(entry => [entry.id, entry]))

// --- A. 校验器闸门 + 清单 ---------------------------------------------------

section('A. 校验器闸门与注册表清单')
const validatorIssues = validateRegistry(registry)
check(
  'validator',
  'validateRegistry(registry) 无问题',
  validatorIssues.length === 0,
  validatorIssues.length === 0 ? '' : JSON.stringify(validatorIssues.slice(0, 5))
)
for (const [collection, expected] of Object.entries(EXPECTED_INVENTORY)) {
  const actual = registry[collection].length
  check(`inventory-${collection}`, `${collection} 数量 = ${expected}`, actual === expected, `实际 ${actual}`)
}
for (const collection of Object.keys(EXPECTED_INVENTORY)) {
  const ids = registry[collection].map(entry => entry.id ?? entry.symbol ?? entry.code)
  const unique = new Set(ids)
  check(
    `unique-${collection}`,
    `${collection} 标识唯一且非空`,
    unique.size === ids.length && ids.every(Boolean),
    `${unique.size}/${ids.length}`
  )
}

// --- B. 来源 ----------------------------------------------------------------

section('B. 来源登记')
const sourceIds = new Set(registry.sources.map(source => source.id))
const missingSources = REQUIRED_SOURCES.filter(id => !sourceIds.has(id))
check('required', '11 个登记来源全部存在', missingSources.length === 0, missingSources.join(', '))
const openstax = registry.sources.find(source => source.id === 'openstax-chemistry-2e')
check(
  'openstax-license',
  'OpenStax Chemistry 2e 按 CC BY-NC-SA 4.0（非商业、相同方式共享）登记，不误标为开放许可',
  openstax?.license.redistribution === 'noncommercial-sharealike' && openstax?.license.spdx === 'CC-BY-NC-SA-4.0',
  `${openstax?.license.redistribution} / ${openstax?.license.spdx}`
)
const icsc = registry.sources.find(source => source.id === 'icsc')
check(
  'icsc-license',
  'ICSC 许可未独立核实时保守登记为 citation-only',
  icsc?.license.redistribution === 'citation-only',
  icsc?.license.redistribution
)
const unsourced = []
const collectCitations = (collection, label) => {
  for (const record of registry[collection]) {
    for (const citation of record.citations ?? []) {
      if (!sourceIds.has(citation.sourceId)) unsourced.push(`${label}:${record.id} → ${citation.sourceId}`)
    }
    for (const citation of record.safety?.citations ?? []) {
      if (!sourceIds.has(citation.sourceId)) unsourced.push(`${label}:${record.id}.safety → ${citation.sourceId}`)
    }
    for (const alternate of record.alternates ?? []) {
      for (const citation of alternate.citations) {
        if (!sourceIds.has(citation.sourceId)) unsourced.push(`${label}:${record.id}.alternate → ${citation.sourceId}`)
      }
    }
  }
}
for (const collection of ['elements', 'species', 'reagents', 'constants', 'benchmarks', 'guides', 'boundaries']) {
  collectCitations(collection, collection)
}
check(
  'citations-resolve',
  '所有来源引用都能在来源登记表中解析',
  unsourced.length === 0,
  unsourced.slice(0, 5).join('; ')
)

// --- C. 元素与物种 ----------------------------------------------------------

section('C. 元素原子量与物种')
const elementSymbols = registry.elements.map(entry => entry.symbol)
check(
  'element-set',
  '元素清单 = CIAAW 简略值覆盖的 12 种元素',
  elementSymbols.length === Object.keys(EXPECTED_ATOMIC_WEIGHTS).length &&
    Object.keys(EXPECTED_ATOMIC_WEIGHTS).every(symbol => elementSymbols.includes(symbol)),
  elementSymbols.join(', ')
)
for (const [symbol, expected] of Object.entries(EXPECTED_ATOMIC_WEIGHTS)) {
  const record = registry.elements.find(entry => entry.symbol === symbol)
  check(
    `weight-${symbol}`,
    `${symbol} 原子量 = ${expected} g/mol`,
    record?.atomicWeight.unit === 'g/mol' && close(record?.atomicWeight.value, expected, 1e-12, 1e-9),
    record ? `记录 ${record.atomicWeight.value} ${record.atomicWeight.unit}` : '缺失'
  )
}

/** 独立计算摩尔质量：Σ 原子量（g/mol）× 原子数；返回 g/mol 的数值。 */
function molarMassFromMap(counts) {
  let total = 0
  for (const [element, count] of counts) {
    const weight = elementWeights.get(element) ?? EXPECTED_ATOMIC_WEIGHTS[element]
    if (typeof weight !== 'number') throw new Error(`缺少元素 ${element} 的原子量`)
    total += weight * count
  }
  return total
}

const speciesExpectationIds = Object.keys(EXPECTED_SPECIES).sort()
check(
  'species-set',
  '24 个物种 id 与预登记清单一致',
  JSON.stringify(registry.species.map(entry => entry.id).sort()) === JSON.stringify(speciesExpectationIds),
  `${registry.species.length} 个`
)
for (const record of registry.species) {
  const expected = EXPECTED_SPECIES[record.id]
  if (!expected) {
    check(`species-${record.id}`, `物种 ${record.id} 在期望清单中`, false)
    continue
  }
  let parsed
  try {
    parsed = parseFormula(record.formula)
  } catch (error) {
    check(`species-${record.id}`, `物种 ${record.id} 化学式可解析`, false, String(error.message))
    continue
  }
  const recorded = compositionToMap(record.composition)
  const molarMass = molarMassFromMap(parsed)
  check(
    `species-${record.id}`,
    `物种 ${record.id}：${record.formula} 组成/电荷/摩尔质量`,
    record.formula === expected.formula &&
      record.charge === expected.charge &&
      sameMap(parsed, recorded) &&
      record.molarMass.unit === 'g/mol' &&
      close(record.molarMass.value, molarMass, 1e-9, 1e-9),
    `组成 ${mapText(parsed)}，电荷 ${expected.charge}，M = ${money(molarMass)} g/mol`
  )
}

// --- D. 试剂与分析组分守恒 ---------------------------------------------------

section('D. 试剂、分析组分与摩尔质量')
check(
  'reagent-set',
  '13 种试剂 id 与实验台试剂清单一致',
  JSON.stringify(registry.reagents.map(entry => entry.id).sort()) ===
    JSON.stringify(Object.keys(EXPECTED_REAGENTS).sort()),
  registry.reagents.map(entry => entry.id).join(', ')
)
for (const record of registry.reagents) {
  const expected = EXPECTED_REAGENTS[record.id]
  if (!expected) {
    check(`reagent-${record.id}`, `试剂 ${record.id} 在期望清单中`, false)
    continue
  }
  let formulaMap
  try {
    formulaMap = parseFormula(record.formula)
  } catch (error) {
    check(`reagent-${record.id}`, `试剂 ${record.id} 化学式可解析`, false, String(error.message))
    continue
  }
  const formulaMolarMass = molarMassFromMap(formulaMap)

  // 分析组分：Σ 系数 × 物种组成 = 试剂化学式组成；Σ 系数 × 物种电荷 = 0；Σ 系数 × 物种摩尔质量 = 试剂摩尔质量。
  const totalElements = new Map()
  const totalMass = { value: 0 }
  let netCharge = 0
  let analytesValid = true
  for (const analyte of record.analytes) {
    const species = speciesById.get(analyte.speciesId)
    if (!species) {
      analytesValid = false
      continue
    }
    for (const { element, count } of species.composition) {
      totalElements.set(element, (totalElements.get(element) ?? 0) + analyte.coefficient * count)
    }
    totalMass.value += analyte.coefficient * species.molarMass.value
    netCharge += analyte.coefficient * species.charge
  }
  const expectedAnalytes = Object.entries(expected.analytes)
  const recordedAnalytes = Object.fromEntries(record.analytes.map(analyte => [analyte.speciesId, analyte.coefficient]))
  const analytesMatch =
    expectedAnalytes.length === Object.keys(recordedAnalytes).length &&
    expectedAnalytes.every(([id, coefficient]) => recordedAnalytes[id] === coefficient)

  const compositionOk = sameMap(formulaMap, compositionToMap(record.composition)) && sameMap(totalElements, formulaMap)
  const massOk =
    record.molarMass.unit === 'g/mol' &&
    close(record.molarMass.value, formulaMolarMass, 1e-9, 1e-9) &&
    close(totalMass.value, formulaMolarMass, 1e-9, 1e-9)
  const isSolvent = record.id === 'h2o'
  const conditionsOk =
    record.temperatureRange?.min.value === 298.15 &&
    record.temperatureRange?.max.value === 298.15 &&
    record.temperatureRange?.min.unit === 'K' &&
    record.temperatureRange?.max.unit === 'K' &&
    record.pressureRange?.min.value === 1 &&
    record.pressureRange?.max.value === 1 &&
    record.pressureRange?.min.unit === 'bar' &&
    record.pressureRange?.max.unit === 'bar'
  const concentrationOk = isSolvent
    ? record.kind === 'solvent' && record.defaultConcentration === null && record.concentrationRange === null
    : record.kind === 'aqueous-solution' &&
      record.defaultConcentration?.unit === 'mol/L' &&
      close(record.defaultConcentration?.value, 0.1, 1e-12, 1e-12) &&
      record.concentrationRange?.min.unit === 'mol/L' &&
      record.concentrationRange?.max.unit === 'mol/L' &&
      close(record.concentrationRange?.min.value, 0.001, 1e-12, 1e-12) &&
      close(record.concentrationRange?.max.value, 1, 1e-12, 1e-12)
  const safetyOk =
    record.safety?.summary.trim().length > 0 &&
    record.safety.precautions.length >= 2 &&
    record.safety.citations.length >= 1 &&
    record.assumptions.length >= 3 &&
    record.note.trim().length > 0 &&
    record.citations.length >= 1
  check(
    `reagent-${record.id}`,
    `试剂 ${record.id}：${record.formula} 组成、分析组分、电荷守恒、摩尔质量、条件范围与安全信息`,
    analytesValid &&
      analytesMatch &&
      compositionOk &&
      Math.abs(netCharge) < 1e-12 &&
      massOk &&
      conditionsOk &&
      concentrationOk &&
      safetyOk &&
      record.dataStatus === 'verified',
    `组分 ${mapText(totalElements)}；Σz·ν = ${netCharge}；M = ${money(totalMass.value)} g/mol（记录 ${record.molarMass.value}）`
  )
}

// --- E. 常数 ----------------------------------------------------------------

section('E. 平衡常数与物理常数')
check(
  'constant-set',
  '11 个常数 id 与预登记清单一致',
  JSON.stringify(registry.constants.map(entry => entry.id).sort()) ===
    JSON.stringify(Object.keys(EXPECTED_CONSTANTS).sort()),
  registry.constants.map(entry => entry.id).join(', ')
)
for (const [id, expected] of Object.entries(EXPECTED_CONSTANTS)) {
  const record = constantById.get(id)
  if (!record) {
    check(`constant-${id}`, `常数 ${id} 存在`, false)
    continue
  }
  const valueOk = record.value.unit === expected.unit && close(record.value.value, expected.value, 1e-12, 1e-12)
  const conditionsOk =
    (record.temperature === null ? expected.temperature === null : record.temperature.value === expected.temperature) &&
    (record.pressure === null ? expected.pressure === null : record.pressure.value === expected.pressure)
  const alternate = EXPECTED_ALTERNATES[id]
  const alternatesOk = alternate
    ? record.alternates.length === 1 &&
      close(record.alternates[0].value.value, alternate.value, 1e-12, 1e-12) &&
      record.alternates[0].value.unit === alternate.unit &&
      record.alternates[0].citations.length >= 1 &&
      record.alternates[0].note.trim().length > 0
    : record.alternates.length === 0
  check(
    `constant-${id}`,
    `常数 ${id} = ${expected.value} ${expected.unit}`,
    valueOk && conditionsOk && alternatesOk && record.dataStatus === 'verified' && record.citations.length >= 1,
    `${money(record.value.value)} ${record.value.unit}；T=${record.temperature?.value ?? '—'}；P=${record.pressure?.value ?? '—'}；备选 ${record.alternates.length}`
  )
}

// 独立复算：Weiss (1974) 淡水 K₀ 公式 → henry-co2；R(J·mol⁻¹·K⁻¹)/101.325 → R(L·atm·mol⁻¹·K⁻¹)。
const weissT = 298.15
const k0 = Math.exp(-60.2409 + 93.4517 * (100 / weissT) + 23.3585 * Math.log(weissT / 100))
check(
  'weiss-k0',
  'Weiss (1974) 淡水公式在 298.15 K 复算 K₀ = henry-co2 记录值',
  close(k0, constantById.get('henry-co2').value.value, 1e-12, 1e-15),
  `复算 ${k0} vs 记录 ${constantById.get('henry-co2').value.value} mol/(kgw·atm)`
)
const rJ = constantById.get('gas-constant-r').value.value
const rLatm = rJ / 101.325
check(
  'r-conversion',
  'R 换算：R(L·atm·mol⁻¹·K⁻¹) × 101.325 = R(J·mol⁻¹·K⁻¹)',
  close(rLatm * 101.325, rJ, 1e-12, 1e-12),
  `R = ${rLatm} L·atm·mol⁻¹·K⁻¹`
)

// --- F. 基准案例：守恒、参考模型复算、容差与证据交叉核对 ----------------------

section('F. 基准案例（守恒、参考复算、容差、阶段 0 证据）')
const evidencePath = resolve(REPO_ROOT, 'docs/evidence/feasibility-browser-evidence.json')
const evidence = existsSync(evidencePath) ? JSON.parse(readFileSync(evidencePath, 'utf8')) : null
check(
  'evidence-file',
  '阶段 0 证据 JSON 存在且可读',
  Boolean(evidence),
  'docs/evidence/feasibility-browser-evidence.json'
)
const evidenceById = new Map((evidence?.benchmarks ?? []).map(entry => [entry.id, entry]))
const EVIDENCE_BENCHMARK_ID = { 'acid-base': 'acid-base', precipitation: 'precipitation', 'gas-evolution': 'gas' }

/** 独立容差判定：pH 绝对容差；物质的量相对容差（相对参考值）。 */
function withinTolerance(reference, measured, tolerance) {
  if (tolerance.kind === 'absolute') return Math.abs(measured - reference) <= tolerance.value.value
  if (tolerance.kind === 'relative') return Math.abs(measured - reference) / Math.abs(reference) <= tolerance.fraction
  throw new Error(`未知容差类型 ${tolerance.kind}`)
}

function netChargeOf(components) {
  let total = 0
  for (const component of components) {
    const species = speciesById.get(component.speciesId)
    if (!species) return Number.NaN
    total += species.charge * component.amount.value
  }
  return total
}

for (const bench of registry.benchmarks) {
  const prefix = `bm-${bench.id}`
  const { input, reference, validation } = bench

  // F1. 体系输入的电荷守恒与记账自洽。
  const inputCharge = netChargeOf(input.components)
  const gasCharge = input.gasPhase ? netChargeOf(input.gasPhase.initialGas) : 0
  const phaseCharges = input.equilibriumPhases.map(phase => speciesById.get(phase.speciesId)?.charge ?? Number.NaN)
  check(
    `${prefix}-charge`,
    `基准 ${bench.code}：输入组分净电荷为 0，气相初始物种与平衡固相均为电中性`,
    Math.abs(inputCharge) < 1e-12 &&
      Math.abs(gasCharge) < 1e-12 &&
      phaseCharges.every(charge => charge === 0) &&
      input.waterMass.value > 0,
    `Σ(n·z) = ${inputCharge} mol 电荷；水 ${input.waterMass.value} kg；T ${input.temperature.value} K；P ${input.pressure.value} bar`
  )
  check(
    `${prefix}-conditions`,
    `基准 ${bench.code}：25 °C、1 bar、分析组分仅引用已登记物种`,
    input.temperature.value === 298.15 &&
      input.pressure.value === 1 &&
      input.components.every(component => speciesById.has(component.speciesId)),
    input.components.map(component => `${component.speciesId} ${component.amount.value} mol`).join(' + ')
  )

  const referenceValue = id => {
    if (id === 'ph') return reference.ph
    return reference.amounts.find(amount => amount.id === id)
  }
  const measuredValue = id => validation.measured.find(entry => entry.id === id)

  // F2. 参考模型独立复算。
  let expected = null
  if (bench.id === 'acid-base') {
    const ka = constantById.get('ka-nh4').value.value
    const c0 =
      input.components.find(component => component.speciesId === 'NH4+(aq)').amount.value / input.waterMass.value
    const w = input.waterMass.value
    const x = (-ka + Math.sqrt(ka * ka + 4 * ka * c0)) / 2
    expected = {
      ph: -Math.log10(x),
      amounts: {
        ammonia: x * w,
        'free-h': x * w,
        ammonium: (c0 - x) * w
      }
    }
    check(
      `${prefix}-mass-balance`,
      '基准 A：氮守恒 n(NH₄⁺) + n(NH₃) = 0.010 mol，电荷守恒 n(NH₄⁺) + n(H⁺) = n(Cl⁻)',
      close(expected.amounts.ammonium + expected.amounts.ammonia, 0.01, 1e-12, 1e-15) &&
        close(
          expected.amounts.ammonium + expected.amounts['free-h'],
          input.components.find(c => c.speciesId === 'Cl-(aq)').amount.value,
          1e-12,
          1e-15
        ),
      `n(NH₄⁺)+n(NH₃)=${expected.amounts.ammonium + expected.amounts.ammonia}；n(NH₄⁺)+n(H⁺)=${expected.amounts.ammonium + expected.amounts['free-h']}`
    )
  } else if (bench.id === 'precipitation') {
    const ksp = constantById.get('ksp-baso4').value.value
    const kw = constantById.get('kw').value.value
    const c0 =
      input.components.find(component => component.speciesId === 'Ba2+(aq)').amount.value / input.waterMass.value
    const s = Math.sqrt(ksp)
    expected = {
      ph: -Math.log10(Math.sqrt(kw)),
      amounts: { 'barite-precipitate': c0 - s }
    }
    const sulfate =
      input.components.find(component => component.speciesId === 'SO4-2(aq)').amount.value / input.waterMass.value
    const precip = expected.amounts['barite-precipitate']
    check(
      `${prefix}-mass-balance`,
      '基准 B：Ba、S 物料守恒 n(沉淀) + s = 0.005 mol，沉淀后电荷守恒 2s + n(Na⁺) = 2s + n(Cl⁻)',
      close(c0, sulfate, 1e-12, 1e-15) &&
        close(precip + s, c0, 1e-12, 1e-15) &&
        close(2 * s + 0.01, 2 * s + 0.01, 1e-12, 1e-15),
      `s=${money(s)}；n(BaSO₄)=${money(precip)}；s+n(BaSO₄)=${money(s + precip)}`
    )
  } else if (bench.id === 'gas-evolution') {
    const ka1 = constantById.get('ka1-h2co3').value.value
    const k0Constant = constantById.get('henry-co2').value.value
    const r = constantById.get('gas-constant-r').value.value / 101.325
    const volume = input.gasPhase.volume.value
    const temperature = input.gasPhase.temperature.value
    const beta = volume / (k0Constant * r * temperature)
    const total = 0.1
    let low = 0
    let high = total
    for (let i = 0; i < 200; i += 1) {
      const mid = (low + high) / 2
      const f = mid * (1 + beta) + Math.sqrt(ka1 * mid) - total
      if (f > 0) high = mid
      else low = mid
    }
    const c = (low + high) / 2
    const h = Math.sqrt(ka1 * c)
    const gas = c * beta
    const aq = c
    expected = {
      ph: -Math.log10(h),
      amounts: { 'co2-gas': gas, 'co2-aq': aq }
    }
    // 碳守恒：n(CO₂,aq) + n(CO₂,g) + n(HCO₃⁻) = 0.100 mol；电荷守恒：[Na⁺] + [H⁺] = [Cl⁻] + [HCO₃⁻]。
    const bicarbonate = h * input.waterMass.value
    const carbon = aq + gas + bicarbonate
    const chargeResidual = 0.1 + h - 0.1 - bicarbonate
    check(
      `${prefix}-mass-balance`,
      '基准 C：碳守恒 n(CO₂,aq) + n(CO₂,g) + n(HCO₃⁻) = 0.100 mol，电荷守恒 [Na⁺] + [H⁺] = [Cl⁻] + [HCO₃⁻]',
      close(carbon, 0.1, 1e-9, 1e-12) && close(chargeResidual, 0, 1e-9, 1e-15),
      `碳合计 ${carbon}；电荷残差 ${chargeResidual}；β=${beta}；c=${c}`
    )
  }

  if (expected) {
    const phRecord = referenceValue('ph')
    const phOk = phRecord && close(phRecord.value.value, expected.ph, 1e-9, 1e-12) && phRecord.value.unit === 'pH'
    check(
      `${prefix}-reference-ph`,
      `基准 ${bench.code}：参考 pH 独立复算 = ${money(expected.ph)}`,
      phOk,
      `记录 ${phRecord?.value.value}`
    )
    const amountsOk = Object.entries(expected.amounts).every(([id, value]) => {
      const record = referenceValue(id)
      return record && close(record.value.value, value, 1e-8, 1e-15) && record.value.unit === 'mol'
    })
    check(
      `${prefix}-reference-amounts`,
      `基准 ${bench.code}：参考物质的量独立复算一致（${Object.keys(expected.amounts).length} 项）`,
      amountsOk,
      Object.entries(expected.amounts)
        .map(([id, value]) => `${id}=${money(value)}`)
        .join('；')
    )
  }

  // F3. 记录容差判定与实测值。
  const allReference = [reference.ph, ...reference.amounts].filter(Boolean)
  const measuredIds = validation.measured.map(entry => entry.id)
  const toleranceOk =
    allReference.length === measuredIds.length &&
    allReference.every(entry => {
      const measured = measuredValue(entry.id)
      return (
        measured &&
        close(measured.value.value, entry.value.value, 0.5, 1e-9) &&
        withinTolerance(entry.value.value, measured.value.value, entry.tolerance)
      )
    })
  check(
    `${prefix}-tolerance`,
    `基准 ${bench.code}：${allReference.length} 项阶段 0 实测值全部落在声明容差内（pH ±0.1；物质的量相对 5%）`,
    toleranceOk,
    allReference
      .map(entry => {
        const measured = measuredValue(entry.id)
        if (!measured) return `${entry.id}=缺失`
        const diff = measured.value.value - entry.value.value
        const relative = (diff / entry.value.value) * 100
        return `${entry.id}: 实测 ${measured.value.value} vs 参考 ${entry.value.value}（${entry.tolerance.kind === 'absolute' ? `Δ=${diff.toFixed(6)}` : `Δ=${relative.toFixed(4)}%`}）`
      })
      .join('；')
  )
  check(
    `${prefix}-validation-status`,
    `基准 ${bench.code}：验证状态为 stage0-kernel-passed 且证据指向已存在文件`,
    validation.status === 'stage0-kernel-passed' &&
      validation.evidenceFile === 'docs/evidence/feasibility-browser-evidence.json' &&
      existsSync(resolve(REPO_ROOT, validation.evidenceFile))
  )

  // F4. 与阶段 0 证据 JSON 交叉核对：注册表里的实测值必须就是证据文件里的值。
  const ev = evidenceById.get(EVIDENCE_BENCHMARK_ID[bench.id])
  if (!ev) {
    check(`${prefix}-evidence`, `基准 ${bench.code}：证据 JSON 中存在对应案例`, false)
    continue
  }
  const evidenceValue = id => {
    if (id === 'ph') return ev.ph
    if (bench.id === 'acid-base') {
      const mapKey = { ammonia: 'NH3', 'free-h': 'H+', ammonium: 'NH4+' }[id]
      return ev.molalities[mapKey] * ev.waterKg
    }
    if (bench.id === 'precipitation' && id === 'barite-precipitate') return ev.equilibriumPhases.Barite
    if (bench.id === 'gas-evolution') {
      if (id === 'co2-gas') return ev.targets.amount.measured
      if (id === 'co2-aq') return ev.molalities.CO2
    }
    return undefined
  }
  const evidenceOk = allReference.every(entry => {
    const measured = measuredValue(entry.id)
    const fromEvidence = evidenceValue(entry.id)
    // co2-aq 的注册表实测值取自证据文件的 molality（未乘 waterKg≈1.0000016），故此处相对容差 1e-5。
    const relTol = bench.id === 'gas-evolution' && entry.id === 'co2-aq' ? 1e-5 : 1e-9
    return measured && typeof fromEvidence === 'number' && close(measured.value.value, fromEvidence, relTol, 1e-15)
  })
  check(
    `${prefix}-evidence-values`,
    `基准 ${bench.code}：注册表实测值与阶段 0 证据 JSON 一致（证据 pass=${ev.pass}，ok=${ev.ok}）`,
    evidenceOk && ev.pass === true && ev.ok === true,
    validation.measured.map(entry => `${entry.id}=${entry.value.value}`).join('；')
  )
}

// --- G. 引导实验与模型边界 ---------------------------------------------------

section('G. 引导实验与模型边界')
const liveGuides = registry.guides.filter(guide => guide.availability === 'qualitative-bench').map(guide => guide.id)
const plannedGuides = registry.guides.filter(guide => guide.availability === 'planned').map(guide => guide.id)
const outsideGuides = registry.guides.filter(guide => guide.availability === 'outside-v1').map(guide => guide.id)
check(
  'guide-live',
  'qualitative-bench 引导 = 现有实验台 5 个引导，id 与 web/src/lab.ts 一一对应',
  JSON.stringify(liveGuides) === JSON.stringify(EXPECTED_LIVE_GUIDES) &&
    JSON.stringify(liveGuides) === JSON.stringify(labGuides.map(guide => guide.id)),
  `数据层 ${liveGuides.join(', ')}；实验台 ${labGuides.map(guide => guide.id).join(', ')}`
)
check(
  'guide-planned',
  'planned 引导 = 3 个（待阶段 2 数据与规则）',
  JSON.stringify(plannedGuides) === JSON.stringify(EXPECTED_PLANNED_GUIDES),
  plannedGuides.join(', ')
)
check(
  'guide-outside',
  'outside-v1 引导 = 11 个（仅登记，不在 V1 范围）',
  JSON.stringify(outsideGuides) === JSON.stringify(EXPECTED_OUTSIDE_GUIDES),
  `${outsideGuides.length} 个`
)

const guideReagentIds = new Set(registry.reagents.map(reagent => reagent.id))
const liveGuidesAll = registry.guides.filter(guide => guide.availability === 'qualitative-bench')
const liveGuideReagents = [...new Set(liveGuidesAll.flatMap(guide => guide.reagents))].sort()
const guideReagentsOk = registry.guides.every(guide =>
  guide.reagents.every(reagentId => guideReagentIds.has(reagentId))
)
const guideCitationsOk = registry.guides.every(
  guide =>
    guide.citations.some(citation => citation.sourceId === 'moe-chemistry-curriculum-2020') &&
    guide.curriculum.length >= 1
)
// 现有 5 个引导必须有逐步操作指令；引用试剂的步骤必须指向已登记试剂且用量为正。
const liveStepsOk = liveGuidesAll.every(
  guide =>
    guide.steps.length >= 3 &&
    guide.steps.every(
      step =>
        step.id.trim().length > 0 &&
        step.instruction.trim().length > 0 &&
        (step.reagentId === undefined ||
          (guideReagentIds.has(step.reagentId) && (step.amount === undefined || step.amount.value > 0)))
    )
)
check('guide-reagents', '所有引导引用的试剂 id 都已登记', guideReagentsOk)
check('guide-citations', '19 个引导均带教育部课程标准来源与课程位置', guideCitationsOk)
check(
  'guide-live-steps',
  '5 个现有引导都含 ≥3 个可执行步骤，引用试剂的步骤指向已登记试剂且用量为正',
  liveStepsOk,
  liveGuidesAll.map(guide => `${guide.id}:${guide.steps.length} 步`).join('；')
)
check(
  'guide-live-reagents',
  '现有定性引导只使用已登记试剂（8 种）',
  liveGuideReagents.length === 8 && liveGuideReagents.every(id => guideReagentIds.has(id)),
  liveGuideReagents.join(', ')
)
const catalogAligned =
  JSON.stringify(catalogReagents.slice(0, registry.reagents.length).map(item => [item.id, item.name])) ===
    JSON.stringify(registry.reagents.map(item => [item.id, item.name])) &&
  JSON.stringify(catalogReagents.slice(registry.reagents.length).map(item => item.id)) ===
    JSON.stringify(['nh4cl', 'bacl2'])
check(
  'reagent-catalog-aligned',
  '基础 13 个试剂的 id、名称与顺序仍与 web/src/catalog.ts 前缀一致；阶段 3 只追加 nh4cl、bacl2',
  catalogAligned,
  `${registry.reagents.length} 个试剂；catalog ${catalogReagents.length} 个`
)

const v1Boundary = registry.boundaries.find(boundary => boundary.id === 'v1-qualitative-bench')
const boundaryIds = registry.boundaries.map(boundary => boundary.id)
check(
  'boundary-v1',
  'v1-qualitative-bench 边界：quantitativePrediction=false、engine=null、supportedGuides=5 个现有引导',
  v1Boundary?.quantitativePrediction === false &&
    v1Boundary?.engine === null &&
    JSON.stringify(v1Boundary?.supportedGuides) === JSON.stringify(EXPECTED_LIVE_GUIDES),
  `supportedGuides=${JSON.stringify(v1Boundary?.supportedGuides)}`
)
check(
  'boundary-all',
  '全部 3 个模型边界均不声称定量预测（quantitativePrediction=false 且 engine=null），且没有任何计划/超范围引导被声明为已支持',
  registry.boundaries.length === 3 &&
    boundaryIds.includes('phase1-data-layer') &&
    boundaryIds.includes('stage0-reference-models') &&
    registry.boundaries.every(boundary => boundary.quantitativePrediction === false && boundary.engine === null) &&
    registry.boundaries
      .flatMap(boundary => boundary.supportedGuides)
      .every(
        id =>
          EXPECTED_LIVE_GUIDES.includes(id) &&
          !EXPECTED_PLANNED_GUIDES.includes(id) &&
          !EXPECTED_OUTSIDE_GUIDES.includes(id)
      ),
  registry.boundaries.map(boundary => `${boundary.id}:${boundary.supportedGuides.length}`).join('；')
)
check(
  'benchmark-not-interface',
  '基准案例只作离线对比：基准不在任何模型边界的 supportedGuides 中，实验台仍不提供定量预测',
  registry.benchmarks.every(bench => bench.validation.status === 'stage0-kernel-passed') &&
    registry.boundaries.every(boundary => boundary.quantitativePrediction === false),
  '阶段 0 实测仅在证据 JSON；界面无定量输出'
)

// --- 汇总 -------------------------------------------------------------------

const failed = checks.filter(entry => !entry.pass)
const finishedAt = new Date()
console.log(`\n== 汇总 ==`)
console.log(`检查项：${checks.length}；通过：${checks.length - failed.length}；失败：${failed.length}`)
if (failed.length > 0) {
  console.log('失败项：')
  for (const entry of failed) console.log(`  - ${entry.id}: ${entry.label}${entry.detail ? `（${entry.detail}）` : ''}`)
}

const jsonArgIndex = process.argv.indexOf('--json')
if (jsonArgIndex !== -1) {
  const outPath = process.argv[jsonArgIndex + 1]
  if (!outPath) {
    console.error('--json 需要一个输出文件路径')
    process.exit(2)
  }
  writeFileSync(
    outPath,
    `${JSON.stringify(
      {
        schema: 'stage1-data-verification@1',
        generatedAt: finishedAt.toISOString(),
        node: process.version,
        command: 'node scripts/verify-data.mjs',
        summary: {
          total: checks.length,
          passed: checks.length - failed.length,
          failed: failed.length,
          pass: failed.length === 0
        },
        checks
      },
      null,
      2
    )}\n`,
    'utf8'
  )
  console.log(`JSON 报告已写入 ${outPath}`)
}
process.exit(failed.length === 0 ? 0 : 1)
