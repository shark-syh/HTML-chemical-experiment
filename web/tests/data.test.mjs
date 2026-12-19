// 阶段 1 数据层验证：数据完整性、化学计量与守恒、来源/许可边界、基准与证据交叉核对、
// 引导实验与模型边界的一致性，以及校验器对篡改数据的拒绝能力。
// 这里只依赖数据文件的公开接口；期望值尽量写成独立字面量，避免“用数据校验数据”。
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { registry } from '../src/domain/data/registry.ts'
import { stage2Registry } from '../src/chemistry/stage2Data.ts'
import { guideById, liveGuideIds } from '../src/domain/data/guides.ts'
import { elementWeights } from '../src/domain/data/elements.ts'
import { molarMassOf, parseFormula, sameComposition } from '../src/domain/formula.ts'
import { validateRegistry } from '../src/domain/validate.ts'
import { quantity } from '../src/domain/units.ts'
import { reagents as catalogReagents } from '../src/catalog.ts'
import { guides as labGuides } from '../src/lab.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const EVIDENCE_PATH = resolve(HERE, '../../docs/evidence/feasibility-browser-evidence.json')
const clone = value => JSON.parse(JSON.stringify(value))
const byId = (items, id) => items.find(item => item.id === id)
const issueText = issues => issues.map(issue => `${issue.path}: ${issue.message}`).join('\n')
const relClose = (actual, expected, relative = 1e-9, abs = 1e-12) => {
  const tolerance = Math.max(abs, Math.abs(expected) * relative)
  assert.ok(Math.abs(actual - expected) <= tolerance, `期望 ${expected}，实际 ${actual}（容差 ${tolerance}）`)
}

// ---------------------------------------------------------------------------
// 注册表完整性
// ---------------------------------------------------------------------------

test('注册表整体通过校验器；各集合数量、顺序与 id 与阶段 1 清单一致', () => {
  assert.deepEqual(validateRegistry(registry), [], '正式注册表应无任何校验问题')
  assert.deepEqual(validateRegistry(clone(registry)), [], '经 JSON 序列化往返后的注册表仍应通过校验')
  assert.deepEqual(Object.keys(registry), [
    'sources',
    'elements',
    'species',
    'reagents',
    'constants',
    'benchmarks',
    'guides',
    'boundaries'
  ])
  const expectedIds = {
    sources: [
      'ciaaw-atomic-weights',
      'openstax-chemistry-2e',
      'nist-codata-2022',
      'iupac-didac-e16',
      'weiss-1974',
      'dickson-goyet-1991',
      'pubchem',
      'niosh-pocket-guide',
      'echa-clp-inventory',
      'icsc',
      'moe-chemistry-curriculum-2020'
    ],
    species: [
      'H2O(l)',
      'H+(aq)',
      'OH-(aq)',
      'Na+(aq)',
      'Cl-(aq)',
      'K+(aq)',
      'Ca2+(aq)',
      'Cu2+(aq)',
      'Ag+(aq)',
      'Ba2+(aq)',
      'NH4+(aq)',
      'NH3(aq)',
      'NO3-(aq)',
      'SO4-2(aq)',
      'CH3COOH(aq)',
      'CH3COO-(aq)',
      'H2CO3(aq)',
      'HCO3-(aq)',
      'CO3-2(aq)',
      'CO2(g)',
      'BaSO4(s)',
      'AgCl(s)',
      'CaCO3(s)',
      'Cu(OH)2(s)'
    ],
    reagents: [
      'hcl',
      'naoh',
      'h2so4',
      'cuso4',
      'nacl',
      'na2co3',
      'h2o',
      'koh',
      'cacl2',
      'hac',
      'nahco3',
      'kcl',
      'agno3'
    ],
    constants: [
      'kw',
      'ka-nh4',
      'ka-hac',
      'ka1-h2co3',
      'ka2-h2co3',
      'ksp-baso4',
      'ksp-agcl',
      'ksp-caco3',
      'ksp-cuoh2',
      'henry-co2',
      'gas-constant-r'
    ],
    benchmarks: ['acid-base', 'precipitation', 'gas-evolution'],
    guides: [
      'dilution',
      'acid-base',
      'precipitation',
      'copper',
      'gas',
      'carbonate-stepwise',
      'weak-acid-base',
      'salt-hydrolysis',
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
    ],
    boundaries: ['v1-qualitative-bench', 'phase1-data-layer', 'stage0-reference-models']
  }
  for (const [key, ids] of Object.entries(expectedIds)) {
    assert.deepEqual(
      registry[key].map(item => item.id),
      ids,
      `${key} 清单或顺序不符`
    )
    assert.equal(new Set(ids).size, ids.length, `${key} 清单中有重复 id`)
  }
  assert.equal(registry.elements.length, 12)
  assert.equal(registry.benchmarks.length, 3)
})

// ---------------------------------------------------------------------------
// 元素与原子量
// ---------------------------------------------------------------------------

const EXPECTED_WEIGHTS = {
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

test('12 种元素：采用 CIAAW 2024 简略原子量；铁未登记，任何含 Fe 的化学式都被拒绝', () => {
  assert.equal(registry.elements.length, 12)
  for (const [symbol, weight] of Object.entries(EXPECTED_WEIGHTS)) {
    const element = registry.elements.find(item => item.symbol === symbol)
    assert.ok(element, `缺少元素 ${symbol}`)
    assert.equal(element.atomicWeight.value, weight, `${symbol} 原子量`)
    assert.equal(element.atomicWeight.unit, 'g/mol')
    assert.equal(element.dataStatus, 'verified')
    assert.ok(
      element.citations.some(c => c.sourceId === 'ciaaw-atomic-weights'),
      `${symbol} 应引用 CIAAW`
    )
    assert.equal(elementWeights.get(symbol), weight)
  }
  // 铁属于后续“铁及其化合物/氧化还原”范围；本版不保留未使用的 Fe 占位。
  assert.equal(elementWeights.has('Fe'), false, 'elementWeights 不应包含 Fe')
  const ironFormula = parseFormula('Fe')
  assert.equal(ironFormula.ok, false, 'Fe 不应被化学式解析器接受')
  assert.match(ironFormula.ok ? '' : ironFormula.error, /Fe/)
})

// ---------------------------------------------------------------------------
// 物种
// ---------------------------------------------------------------------------

const EXPECTED_CHARGES = {
  'H2O(l)': 0,
  'H+(aq)': 1,
  'OH-(aq)': -1,
  'Na+(aq)': 1,
  'Cl-(aq)': -1,
  'K+(aq)': 1,
  'Ca2+(aq)': 2,
  'Cu2+(aq)': 2,
  'Ag+(aq)': 1,
  'Ba2+(aq)': 2,
  'NH4+(aq)': 1,
  'NH3(aq)': 0,
  'NO3-(aq)': -1,
  'SO4-2(aq)': -2,
  'CH3COOH(aq)': 0,
  'CH3COO-(aq)': -1,
  'H2CO3(aq)': 0,
  'HCO3-(aq)': -1,
  'CO3-2(aq)': -2,
  'CO2(g)': 0,
  'BaSO4(s)': 0,
  'AgCl(s)': 0,
  'CaCO3(s)': 0,
  'Cu(OH)2(s)': 0
}

test('24 个物种：化学式可解析且与组成一致，电荷、相态与摩尔质量可由独立常量复算', () => {
  assert.equal(registry.species.length, 24)
  assert.deepEqual(Object.keys(EXPECTED_CHARGES).sort(), registry.species.map(s => s.id).sort())
  for (const species of registry.species) {
    const parsed = parseFormula(species.formula)
    assert.equal(parsed.ok, true, `${species.id} 的化学式 ${species.formula} 应可解析`)
    assert.ok(sameComposition(parsed.composition, species.composition), `${species.id} 的化学式与元素组成不一致`)
    assert.equal(species.charge, EXPECTED_CHARGES[species.id], `${species.id} 的电荷`)
    assert.equal(species.molarMass.unit, 'g/mol')
    relClose(species.molarMass.value, molarMassOf(species.composition, elementWeights), 1e-9, 5e-4)
    assert.equal(species.dataStatus, 'verified', `${species.id} 应为已核验`)
    assert.ok(species.citations.length > 0, `${species.id} 缺来源引用`)
    const expectedPhase = species.id.endsWith('(s)')
      ? 's'
      : species.id.endsWith('(g)')
        ? 'g'
        : species.id.endsWith('(l)')
          ? 'l'
          : 'aq'
    assert.equal(species.phase, expectedPhase, `${species.id} 的相态`)
  }
  // 关键物种的化学式与组成（防止把 CH3COOH/CH3COO- 的氢数写错）
  const acetic = byId(registry.species, 'CH3COOH(aq)')
  assert.equal(acetic.formula, 'CH3COOH')
  assert.deepEqual(acetic.composition, [
    { element: 'H', count: 4 },
    { element: 'C', count: 2 },
    { element: 'O', count: 2 }
  ])
  const acetate = byId(registry.species, 'CH3COO-(aq)')
  assert.equal(acetate.formula, 'CH3COO')
  assert.deepEqual(acetate.composition, [
    { element: 'H', count: 3 },
    { element: 'C', count: 2 },
    { element: 'O', count: 2 }
  ])
  assert.equal(acetate.molarMass.value, 59.044)
})

// ---------------------------------------------------------------------------
// 试剂
// ---------------------------------------------------------------------------

// 分析组分 = 试剂按化学式完全电离（强酸/强碱/可溶性盐）或分子分散（弱酸、水）时的记账形式，
// 只用于元素与电荷衡算，不代表平衡物种分布。
const EXPECTED_ANALYTES = {
  hcl: ['H+(aq):1', 'Cl-(aq):1'],
  naoh: ['Na+(aq):1', 'OH-(aq):1'],
  h2so4: ['H+(aq):2', 'SO4-2(aq):1'],
  cuso4: ['Cu2+(aq):1', 'SO4-2(aq):1'],
  nacl: ['Na+(aq):1', 'Cl-(aq):1'],
  na2co3: ['Na+(aq):2', 'CO3-2(aq):1'],
  h2o: ['H2O(l):1'],
  koh: ['K+(aq):1', 'OH-(aq):1'],
  cacl2: ['Ca2+(aq):1', 'Cl-(aq):2'],
  hac: ['CH3COOH(aq):1'],
  nahco3: ['Na+(aq):1', 'HCO3-(aq):1'],
  kcl: ['K+(aq):1', 'Cl-(aq):1'],
  agno3: ['Ag+(aq):1', 'NO3-(aq):1'],
  nh4cl: ['NH4+(aq):1', 'Cl-(aq):1'],
  bacl2: ['Ba2+(aq):1', 'Cl-(aq):2']
}
const EXPECTED_REAGENT_FORMULAS = {
  hcl: 'HCl',
  naoh: 'NaOH',
  h2so4: 'H2SO4',
  cuso4: 'CuSO4',
  nacl: 'NaCl',
  na2co3: 'Na2CO3',
  h2o: 'H2O',
  koh: 'KOH',
  cacl2: 'CaCl2',
  hac: 'CH3COOH',
  nahco3: 'NaHCO3',
  kcl: 'KCl',
  agno3: 'AgNO3',
  nh4cl: 'NH4Cl',
  bacl2: 'BaCl2'
}
// 由 EXPECTED_WEIGHTS 与化学式手算/独立求和得到的摩尔质量（g/mol，保留三位小数）
const EXPECTED_REAGENT_MOLAR_MASS = {
  hcl: 36.458,
  naoh: 39.997,
  h2so4: 98.072,
  cuso4: 159.602,
  nacl: 58.44,
  na2co3: 105.988,
  h2o: 18.015,
  koh: 56.105,
  cacl2: 110.978,
  hac: 60.052,
  nahco3: 84.006,
  kcl: 74.548,
  agno3: 169.874,
  nh4cl: 53.489,
  bacl2: 208.23
}

test('15 种试剂：身份、摩尔质量与分析组分的元素/电荷/质量守恒', () => {
  assert.equal(stage2Registry.reagents.length, 15)
  for (const reagent of stage2Registry.reagents) {
    assert.equal(reagent.formula, EXPECTED_REAGENT_FORMULAS[reagent.id], `${reagent.id} 的化学式`)
    const parsed = parseFormula(reagent.formula)
    assert.equal(parsed.ok, true, `${reagent.id} 的化学式应可解析`)
    assert.ok(sameComposition(parsed.composition, reagent.composition), `${reagent.id} 的化学式与组成不一致`)
    relClose(reagent.molarMass.value, EXPECTED_REAGENT_MOLAR_MASS[reagent.id], 1e-9, 5e-4)
    assert.equal(reagent.molarMass.unit, 'g/mol')
    relClose(reagent.molarMass.value, molarMassOf(reagent.composition, elementWeights), 1e-9, 5e-4)

    // 分析组分清单：强电解质完全电离、乙酸按分子、水为溶剂
    const actualAnalytes = reagent.analytes.map(a => `${a.speciesId}:${a.coefficient}`).sort()
    assert.deepEqual(actualAnalytes, [...EXPECTED_ANALYTES[reagent.id]].sort(), `${reagent.id} 的分析组分`)
    // 由物种登记数据聚合分析组分：元素总量须等于试剂组成，净电荷须为 0，离子质量之和须等于摩尔质量
    const elementTotals = new Map()
    let netCharge = 0
    let analyteMass = 0
    for (const analyte of reagent.analytes) {
      const species = byId(stage2Registry.species, analyte.speciesId)
      assert.ok(species, `${reagent.id} 的分析组分 ${analyte.speciesId} 未登记`)
      for (const { element, count } of species.composition) {
        elementTotals.set(element, (elementTotals.get(element) ?? 0) + count * analyte.coefficient)
      }
      netCharge += species.charge * analyte.coefficient
      analyteMass += species.molarMass.value * analyte.coefficient
    }
    assert.equal(netCharge, 0, `${reagent.id} 分析组分的净电荷应为 0`)
    assert.equal(elementTotals.size, reagent.composition.length, `${reagent.id} 分析组分含额外元素`)
    for (const { element, count } of reagent.composition) {
      assert.equal(elementTotals.get(element) ?? 0, count, `${reagent.id} 分析组分的 ${element} 总量`)
    }
    relClose(analyteMass, reagent.molarMass.value, 1e-9, 5e-4)
  }
  // 三个需要写明的约定：H2SO4 按两级完全电离记账（不含 HSO4-）；乙酸按分子记账；水为纯溶剂
  assert.deepEqual(
    byId(stage2Registry.reagents, 'h2so4')
      .analytes.map(a => a.speciesId)
      .sort(),
    ['H+(aq)', 'SO4-2(aq)']
  )
  assert.deepEqual(
    byId(stage2Registry.reagents, 'hac').analytes.map(a => a.speciesId),
    ['CH3COOH(aq)']
  )
  assert.equal(byId(stage2Registry.reagents, 'h2o').kind, 'solvent')
  // 阶段 3 起实验台试剂库与阶段 2 追加试剂后的注册表一一对应：新增两试剂使用同一 id 与名称。
  assert.deepEqual(
    stage2Registry.reagents.map(reagent => [reagent.id, reagent.name]),
    catalogReagents.map(reagent => [reagent.id, reagent.name])
  )
})

test('基础 13 种试剂：条件范围、数据状态、安全摘要与引用完整；水无分析浓度', () => {
  for (const reagent of registry.reagents) {
    assert.equal(reagent.dataStatus, 'verified', `${reagent.id} 应为已核验`)
    assert.ok(reagent.citations.length > 0, `${reagent.id} 缺来源引用`)
    assert.ok(
      reagent.citations.every(c => byId(registry.sources, c.sourceId)),
      `${reagent.id} 引用了未登记来源`
    )
    // 温度与压力仅声明 25 °C、1 bar 点区间，不暗示加热可用
    assert.equal(reagent.temperatureRange.min.value, 298.15, `${reagent.id} 温度下限`)
    assert.equal(reagent.temperatureRange.max.value, 298.15, `${reagent.id} 温度上限`)
    assert.equal(reagent.temperatureRange.min.unit, 'K')
    assert.equal(reagent.pressureRange.min.value, 1, `${reagent.id} 压力下限`)
    assert.equal(reagent.pressureRange.max.value, 1, `${reagent.id} 压力上限`)
    assert.equal(reagent.pressureRange.min.unit, 'bar')
    // 安全信息：摘要 + 至少两条注意点 + 可追溯的 PubChem 依据
    assert.ok(
      typeof reagent.safety.summary === 'string' && reagent.safety.summary.length >= 20,
      `${reagent.id} 安全摘要过短`
    )
    assert.ok(reagent.safety.precautions.length >= 2, `${reagent.id} 安全注意点不足`)
    assert.ok(reagent.safety.precautions.every(item => typeof item === 'string' && item.length > 0))
    assert.ok(
      reagent.safety.citations.some(c => c.sourceId === 'pubchem'),
      `${reagent.id} 安全信息应引用 PubChem`
    )
    for (const citation of reagent.safety.citations) {
      const source = byId(registry.sources, citation.sourceId)
      assert.ok(source, `${reagent.id} 安全引用未登记：${citation.sourceId}`)
      assert.ok(
        ['pubchem', 'icsc', 'niosh-pocket-guide', 'echa-clp-inventory'].includes(source.id),
        `${reagent.id} 安全引用来源异常：${source.id}`
      )
    }
    // 2026-12-18 直接核对安全资料：每条都记录复核日期、覆盖范围与 ECHA 分类核对
    assert.equal(reagent.safety.reviewedOn, '2026-12-18', `${reagent.id} 缺安全资料复核日期`)
    assert.ok(reagent.safety.reviewScope.length >= 30, `${reagent.id} 缺安全直接核对范围`)
    assert.ok(
      reagent.safety.citations.some(c => c.sourceId === 'echa-clp-inventory'),
      `${reagent.id} 应引用 ECHA C&L 分类核对`
    )
    assert.ok(reagent.assumptions.length >= 4, `${reagent.id} 应写明适用条件与假设`)
    assert.ok(typeof reagent.note === 'string' && reagent.note.length >= 20, `${reagent.id} 缺说明`)

    if (reagent.id === 'h2o') {
      assert.equal(reagent.defaultConcentration, null, '纯溶剂不应有默认浓度')
      assert.equal(reagent.concentrationRange, null, '纯溶剂不应有浓度范围')
      assert.equal(reagent.kind, 'solvent')
      assert.equal(reagent.phase, 'l')
    } else {
      assert.equal(reagent.kind, 'aqueous-solution', `${reagent.id} 应为水溶液`)
      assert.equal(reagent.phase, 'aq')
      assert.equal(reagent.defaultConcentration.value, 0.1, `${reagent.id} 默认浓度`)
      assert.equal(reagent.defaultConcentration.unit, 'mol/L')
      assert.equal(reagent.concentrationRange.min.value, 0.001, `${reagent.id} 浓度下限`)
      assert.equal(reagent.concentrationRange.max.value, 1, `${reagent.id} 浓度上限`)
      assert.equal(reagent.concentrationRange.min.unit, 'mol/L')
      assert.equal(reagent.concentrationRange.max.unit, 'mol/L')
    }
  }
  // 直接核对的覆盖与关键口径：11 张 ICSC（INCHEM 镜像）与 6 条 NPG，NaCl/H2O 无卡
  assert.equal(registry.reagents.filter(r => r.safety.citations.some(c => c.sourceId === 'icsc')).length, 11)
  assert.equal(
    registry.reagents.filter(r => r.safety.citations.some(c => c.sourceId === 'niosh-pocket-guide')).length,
    6
  )
  for (const id of ['nacl', 'h2o']) {
    assert.ok(
      !byId(registry.reagents, id).safety.citations.some(c => ['icsc', 'niosh-pocket-guide'].includes(c.sourceId)),
      `${id} 不应声称有 ICSC 或 NPG 专页`
    )
  }
  assert.match(byId(registry.reagents, 'hcl').safety.summary, /氯化氢气体卡/)
  assert.match(byId(registry.reagents, 'cacl2').safety.summary, /严重皮肤灼伤和眼损伤/)
  assert.match(byId(registry.reagents, 'agno3').safety.summary, /吞食有害/)
  assert.doesNotMatch(byId(registry.reagents, 'agno3').safety.summary, /吞食有毒/)
  assert.match(byId(registry.reagents, 'kcl').safety.summary, /心律失常/)
})

// ---------------------------------------------------------------------------
// 来源与许可
// ---------------------------------------------------------------------------

test('来源登记：OpenStax 为非商业相同方式共享；ICSC、ECHA 保守按 citation-only；政府来源为公共领域', () => {
  assert.equal(registry.sources.length, 11)
  const expected = {
    'ciaaw-atomic-weights': 'citation-only',
    'openstax-chemistry-2e': 'noncommercial-sharealike',
    'nist-codata-2022': 'public-domain',
    'iupac-didac-e16': 'citation-only',
    'weiss-1974': 'citation-only',
    'dickson-goyet-1991': 'citation-only',
    pubchem: 'public-domain',
    'niosh-pocket-guide': 'public-domain',
    icsc: 'citation-only',
    'echa-clp-inventory': 'citation-only',
    'moe-chemistry-curriculum-2020': 'citation-only'
  }
  for (const source of registry.sources) {
    assert.equal(source.license.redistribution, expected[source.id], `${source.id} 的再分发分类`)
    assert.ok(/^https:\/\//.test(source.url), `${source.id} 应有 https 链接`)
    assert.ok(source.publisher.length > 0 && source.version.length > 0, `${source.id} 缺出版者/版本`)
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(source.accessedOn), `${source.id} 缺访问日期`)
    assert.ok(source.license.attribution.length > 0, `${source.id} 缺署名文本`)
    assert.ok(source.license.note.length > 0, `${source.id} 缺许可说明`)
  }
  const openstax = byId(registry.sources, 'openstax-chemistry-2e')
  assert.equal(openstax.license.spdx, 'CC-BY-NC-SA-4.0')
  assert.match(openstax.license.name, /CC BY-NC-SA 4\.0/)
  assert.match(openstax.license.note, /非商业|noncommercial/i)
  // ICSC 只在 PubChem 中见到 CC BY 4.0 标注、ILO 条款未能独立确认，因此不得按开放许可登记
  assert.match(byId(registry.sources, 'icsc').license.note, /CC BY 4\.0/)
  assert.match(byId(registry.sources, 'icsc').license.note, /citation-only|保守/)
  assert.match(byId(registry.sources, 'icsc').notes, /INCHEM/)
  assert.match(byId(registry.sources, 'echa-clp-inventory').license.note, /原始通知|卷宗/)
})

// ---------------------------------------------------------------------------
// 常数
// ---------------------------------------------------------------------------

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

test('11 个常数：取值、单位与条件一致；CO₂ 亨利常数可按 Weiss 1974 公式独立复算', () => {
  assert.equal(registry.constants.length, 11)
  for (const constant of registry.constants) {
    const expected = EXPECTED_CONSTANTS[constant.id]
    assert.ok(expected, `未预期的常数 ${constant.id}`)
    relClose(constant.value.value, expected.value, 1e-12, 1e-30)
    assert.equal(constant.value.unit, expected.unit, `${constant.id} 单位`)
    assert.equal(constant.dataStatus, 'verified', `${constant.id} 应为已核验`)
    assert.ok(constant.citations.length > 0, `${constant.id} 缺来源引用`)
    assert.ok(
      constant.citations.every(c => byId(registry.sources, c.sourceId)),
      `${constant.id} 引用未登记来源`
    )
    assert.ok(constant.definition.length > 0 && constant.assumptions.length > 0, `${constant.id} 缺定义/假设`)
    if (expected.temperature === null) {
      assert.ok(constant.temperature === null || constant.temperature === undefined, `${constant.id} 不应绑定温度`)
      assert.ok(constant.pressure === null || constant.pressure === undefined, `${constant.id} 不应绑定压力`)
    } else {
      assert.equal(constant.temperature.value, expected.temperature, `${constant.id} 温度`)
      assert.equal(constant.temperature.unit, 'K')
      assert.equal(constant.pressure.value, expected.pressure, `${constant.id} 压力`)
      assert.equal(constant.pressure.unit, 'bar')
    }
  }
  for (const constant of registry.constants) {
    for (const alternate of constant.alternates ?? []) {
      assert.equal(alternate.value.unit, constant.value.unit, `${constant.id} 备选值单位`)
      assert.ok(alternate.note.length > 0 && alternate.citations.length > 0, `${constant.id} 备选值须说明来源`)
      for (const citation of alternate.citations) {
        assert.ok(byId(registry.sources, citation.sourceId), `${constant.id} 备选值引用未登记来源`)
      }
    }
  }
  // 独立复算：K0(T) = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100))，T = 298.15 K
  const T = 298.15
  const k0 = Math.exp(-60.2409 + 93.4517 * (100 / T) + 23.3585 * Math.log(T / 100))
  relClose(k0, 0.034061037478270446, 1e-12)
  relClose(byId(registry.constants, 'henry-co2').value.value, k0, 1e-12)
  // R 的 J→L·atm 换算只用于基准 C 的 β；换算常数约 0.082057366 L·atm·mol⁻¹·K⁻¹
  relClose(8.314462618 / 101.325, 0.08205736607944733, 1e-12)
  assert.ok(byId(registry.constants, 'henry-co2').citations.some(c => c.sourceId === 'weiss-1974'))
  assert.ok(byId(registry.constants, 'gas-constant-r').citations.some(c => c.sourceId === 'nist-codata-2022'))
})

test('BaSO₄ 与 HCO₃⁻ 的来源冲突保留为备选值，主值不被静默替换', () => {
  const ksp = byId(registry.constants, 'ksp-baso4')
  assert.ok(
    ksp.citations.some(c => c.sourceId === 'iupac-didac-e16'),
    'Ksp(BaSO₄) 主值应来自 IUPAC E16'
  )
  assert.equal(ksp.alternates.length, 1)
  assert.equal(ksp.alternates[0].value.value, 2.3e-8, 'OpenStax 附录 J 的冲突值应保留为备选')
  assert.ok(ksp.alternates[0].citations.some(c => c.sourceId === 'openstax-chemistry-2e'))
  assert.match(ksp.alternates[0].note, /2\.3×10⁻⁸/)
  assert.match(ksp.alternates[0].note, /1\.1×10⁻¹⁰/)
  assert.match(ksp.note, /OpenStax/)
  assert.match(ksp.note, /不得悄悄替换/)

  const ka2 = byId(registry.constants, 'ka2-h2co3')
  assert.equal(ka2.value.value, 4.7e-11)
  assert.equal(ka2.alternates.length, 1)
  assert.equal(ka2.alternates[0].value.value, 5.6e-11)
  assert.ok(ka2.alternates[0].citations.some(c => c.sourceId === 'openstax-chemistry-2e'))
  assert.match(ka2.alternates[0].note, /5\.6×10⁻¹¹/)
  assert.match(ka2.alternates[0].note, /4\.7×10⁻¹¹/)
})

// ---------------------------------------------------------------------------
// 基准案例：参考模型、容差与阶段 0 证据
// ---------------------------------------------------------------------------

// 独立于 benchmarks.ts 的参考模型复算（只用常量与化学计量）
function recomputeAcidBase() {
  const ka = 5.6e-10
  const total = 0.01
  const x = (-ka + Math.sqrt(ka * ka + 4 * ka * total)) / 2
  return { ph: -Math.log10(x), ammonia: x, freeH: x, ammonium: total - x }
}
function recomputeBarite() {
  const ksp = 1.1e-10
  const total = 0.005
  const s = Math.sqrt(ksp)
  return { ph: 7, precipitate: total - s, residual: s }
}
function recomputeGas() {
  const T = 298.15
  const ka1 = 4.3e-7
  const totalCarbon = 0.1
  const k0 = Math.exp(-60.2409 + 93.4517 * (100 / T) + 23.3585 * Math.log(T / 100))
  const rLatm = 8.314462618 / 101.325
  const beta = 1 / (k0 * rLatm * T)
  let low = 0
  let high = totalCarbon
  for (let i = 0; i < 200; i += 1) {
    const mid = (low + high) / 2
    // c(1+β) + √(Ka₁·c) − C总 = 0；左侧随 c 单调递增
    if (mid * (1 + beta) + Math.sqrt(ka1 * mid) > totalCarbon) high = mid
    else low = mid
  }
  const c = (low + high) / 2
  const h = Math.sqrt(ka1 * c)
  return { ph: -Math.log10(h), gas: c * beta, aq: c, beta, k0, rLatm, h }
}

test('基准 A/B/C：参考模型可由登记常数独立复算，输入电中性且限定在 25 °C/1 bar', () => {
  const [acidBase, precipitation, gas] = registry.benchmarks
  assert.equal(acidBase.code, 'A')
  assert.equal(precipitation.code, 'B')
  assert.equal(gas.code, 'C')
  for (const benchmark of registry.benchmarks) {
    assert.equal(benchmark.input.temperature.value, 298.15, `${benchmark.id} 温度`)
    assert.equal(benchmark.input.temperature.unit, 'K')
    assert.equal(benchmark.input.pressure.value, 1, `${benchmark.id} 压力`)
    assert.equal(benchmark.input.pressure.unit, 'bar')
    assert.equal(benchmark.input.waterMass.value, 1, `${benchmark.id} 水质量`)
    assert.equal(benchmark.input.waterMass.unit, 'kg')
    assert.equal(benchmark.dataStatus, 'verified')
    assert.ok(benchmark.citations.length > 0)
    // 分析组分净电荷为 0（本模型不自动加电荷平衡离子）
    let netCharge = 0
    for (const component of benchmark.input.components) {
      const species = byId(registry.species, component.speciesId)
      assert.ok(species, `${benchmark.id} 的组分 ${component.speciesId} 未登记`)
      assert.equal(component.amount.unit, 'mol')
      netCharge += species.charge * component.amount.value
    }
    relClose(netCharge, 0, 0, 1e-12)
    assert.equal(benchmark.reference.ph.tolerance.kind, 'absolute')
    assert.equal(benchmark.reference.ph.tolerance.value.unit, 'pH')
    for (const amount of benchmark.reference.amounts) {
      assert.equal(amount.tolerance.kind, 'relative')
      assert.equal(amount.tolerance.fraction, 0.05)
      assert.equal(amount.value.unit, 'mol')
      assert.ok(byId(registry.species, amount.speciesId), `${benchmark.id} 参考量对应的物种未登记`)
    }
  }

  // A：0.010 mol NH₄Cl，一元弱酸近似 x²/(0.010 − x) = Ka(NH₄⁺)
  assert.deepEqual(
    acidBase.input.components.map(c => [c.speciesId, c.amount.value]),
    [
      ['NH4+(aq)', 0.01],
      ['Cl-(aq)', 0.01]
    ]
  )
  const a = recomputeAcidBase()
  relClose(acidBase.reference.ph.value.value, a.ph, 1e-12)
  assert.equal(acidBase.reference.ph.tolerance.value.value, 0.1)
  for (const [id, expected, speciesId] of [
    ['ammonia', a.ammonia, 'NH3(aq)'],
    ['free-h', a.freeH, 'H+(aq)'],
    ['ammonium', a.ammonium, 'NH4+(aq)']
  ]) {
    const record = acidBase.reference.amounts.find(item => item.id === id)
    assert.ok(record, `基准 A 缺参考量 ${id}`)
    assert.equal(record.speciesId, speciesId)
    relClose(record.value.value, expected, 1e-12)
  }
  // 守恒：氮总量与电荷账目（NH₄⁺ + H⁺ = Cl⁻）
  relClose(a.ammonium + a.ammonia, 0.01, 1e-12)
  relClose(a.ammonium + a.freeH, 0.01, 1e-12)

  // B：等摩尔 Ba²⁺/SO₄²⁻ 各 0.005 mol，NaCl 0.01 mol 维持离子强度；s = √Ksp
  assert.deepEqual(
    precipitation.input.components.map(c => [c.speciesId, c.amount.value]),
    [
      ['Ba2+(aq)', 0.005],
      ['SO4-2(aq)', 0.005],
      ['Na+(aq)', 0.01],
      ['Cl-(aq)', 0.01]
    ]
  )
  assert.ok(
    precipitation.input.equilibriumPhases.some(p => p.speciesId === 'BaSO4(s)'),
    '基准 B 应声明 BaSO₄ 平衡相'
  )
  const b = recomputeBarite()
  assert.equal(precipitation.reference.ph.value.value, 7)
  const barite = precipitation.reference.amounts.find(item => item.speciesId === 'BaSO4(s)')
  assert.ok(barite, '基准 B 缺 BaSO₄ 参考量')
  relClose(barite.value.value, b.precipitate, 1e-12)
  relClose(b.precipitate + b.residual, 0.005, 1e-12, 0)

  // C：NaHCO₃ + HCl 等量混合后的分析组成以电中性 H₂CO₃(aq) 池记账；1 L 顶空
  assert.deepEqual(
    gas.input.components.map(c => [c.speciesId, c.amount.value]),
    [
      ['Na+(aq)', 0.1],
      ['H2CO3(aq)', 0.1],
      ['Cl-(aq)', 0.1]
    ]
  )
  assert.equal(gas.input.gasPhase.volume.value, 1)
  assert.equal(gas.input.gasPhase.volume.unit, 'L')
  assert.equal(gas.input.gasPhase.temperature.value, 298.15)
  assert.deepEqual(
    gas.input.gasPhase.initialGas.map(g => [g.speciesId, g.amount.value]),
    [['CO2(g)', 0]]
  )
  const c = recomputeGas()
  // 参考推导把 R 写作 0.082057366 L·atm·mol⁻¹·K⁻¹（CODATA 值除以 101.325 的九位小数），
  // 与全精度换算相差约 1e-9 相对；因此 C 的复算比较用 1e-8 相对容差。
  relClose(gas.reference.ph.value.value, c.ph, 1e-8)
  const gasRecord = gas.reference.amounts.find(item => item.id === 'co2-gas')
  const aqRecord = gas.reference.amounts.find(item => item.id === 'co2-aq')
  relClose(gasRecord.value.value, c.gas, 1e-8)
  relClose(aqRecord.value.value, c.aq, 1e-8)
  relClose(gasRecord.value.value + aqRecord.value.value + c.h, 0.1, 1e-9)
  relClose(c.h, Math.sqrt(4.3e-7 * c.aq), 1e-12)
  // C 的参考量须与登记的 Weiss/CODATA 常数一致
  relClose(c.k0, byId(registry.constants, 'henry-co2').value.value, 1e-12)
  assert.ok(gas.citations.some(item => item.sourceId === 'weiss-1974'))
  assert.ok(gas.reference.ph.citations.some(item => item.sourceId === 'nist-codata-2022'))
})

test('基准 A/B/C 的阶段 0 实测值在容差内，并与证据 JSON 逐项一致', () => {
  assert.ok(existsSync(EVIDENCE_PATH), '缺少阶段 0 阶段证据 JSON')
  const evidence = JSON.parse(readFileSync(EVIDENCE_PATH, 'utf8'))
  assert.equal(evidence.schema, 'phreeqc-feasibility-evidence@1')
  assert.equal(evidence.benchmarks.length, registry.benchmarks.length)
  const evidenceById = new Map(evidence.benchmarks.map(item => [item.id, item]))

  // 证据文件中的实测字段 → 注册表 measured 项（两套命名体系不同，故显式映射）
  const evidenceValues = {
    'acid-base:ph': e => e.ph,
    'acid-base:ammonia': e => e.molalities.NH3,
    'acid-base:free-h': e => e.molalities['H+'],
    'acid-base:ammonium': e => e.molalities['NH4+'],
    'precipitation:ph': e => e.ph,
    'precipitation:barite-precipitate': e => e.equilibriumPhases.Barite,
    'gas-evolution:ph': e => e.ph,
    'gas-evolution:co2-gas': e => e.targets.amount.measured,
    'gas-evolution:co2-aq': e => e.molalities.CO2
  }
  const referenceEvidence = {
    'acid-base': e => ({ ph: e.referenceModels.acidBase.ph }),
    precipitation: e => ({ ph: 7, 'barite-precipitate': e.referenceModels.barite.precipitateMol }),
    'gas-evolution': e => ({
      ph: e.referenceModels.carbonateGas.ph,
      'co2-gas': e.referenceModels.carbonateGas.gasMol,
      'co2-aq': e.referenceModels.carbonateGas.co2MolPerKg
    })
  }
  // 证据 JSON 沿用阶段 0 的短 id「gas」，注册表用更明确的「gas-evolution」
  const evidenceId = { 'gas-evolution': 'gas' }

  for (const benchmark of registry.benchmarks) {
    const e = evidenceById.get(evidenceId[benchmark.id] ?? benchmark.id)
    assert.ok(e, `证据文件缺基准 ${benchmark.id}`)
    assert.equal(e.pass, true, `阶段 0 记录 ${benchmark.id} 未通过`)
    assert.equal(e.ok, true, `阶段 0 记录 ${benchmark.id} 未成功运行`)
    assert.equal(benchmark.validation.status, 'stage0-kernel-passed')
    assert.equal(benchmark.validation.evidenceFile, 'docs/evidence/feasibility-browser-evidence.json')
    assert.ok(existsSync(resolve(HERE, '../..', benchmark.validation.evidenceFile)), '声明的证据文件应在仓库中实际存在')

    // 参考值：注册表 ←→ 证据文件里的 referenceModels
    const refFromEvidence = referenceEvidence[benchmark.id](evidence)
    relClose(benchmark.reference.ph.value.value, refFromEvidence.ph, 1e-12)
    const expectedEvidenceKeys = {
      'acid-base': ['ph'],
      precipitation: ['ph', 'barite-precipitate'],
      'gas-evolution': ['ph', 'co2-gas', 'co2-aq']
    }
    assert.deepEqual(Object.keys(refFromEvidence).sort(), [...expectedEvidenceKeys[benchmark.id]].sort())
    for (const amount of benchmark.reference.amounts) {
      // 阶段 0 证据的 referenceModels 只登记 pH 与部分参考量；有登记时才交叉核对数值
      if (amount.id in refFromEvidence) relClose(amount.value.value, refFromEvidence[amount.id], 1e-12)
    }

    // 实测值：注册表 measured ←→ 证据文件
    const measuredIds = benchmark.validation.measured.map(item => item.id)
    assert.deepEqual(
      measuredIds,
      ['ph', ...benchmark.reference.amounts.map(item => item.id)],
      `${benchmark.id} 实测项应与参考项一一对应`
    )
    for (const measured of benchmark.validation.measured) {
      const fromEvidence = evidenceValues[`${benchmark.id}:${measured.id}`]?.(e)
      assert.equal(typeof fromEvidence, 'number', `${benchmark.id}:${measured.id} 在证据文件中无对应字段`)
      relClose(measured.value.value, fromEvidence, 1e-9, 1e-15)
    }

    // 容差判定（独立复算，不依赖校验器的结论）：pH 绝对误差 ≤ 0.1；物质的量相对误差 ≤ 5%
    const pHMeasured = benchmark.validation.measured.find(item => item.id === 'ph').value.value
    const pHReference = benchmark.reference.ph.value.value
    const pHError = Math.abs(pHMeasured - pHReference)
    assert.ok(pHError <= 0.1, `${benchmark.id} 的 pH 误差 ${pHError} 超出 0.1`)
    assert.ok(pHError > 0, `${benchmark.id} 的实测 pH 不应与参考值完全相同`)
    for (const amount of benchmark.reference.amounts) {
      const measured = benchmark.validation.measured.find(item => item.id === amount.id).value.value
      const relativeError = Math.abs(measured - amount.value.value) / amount.value.value
      assert.ok(relativeError <= 0.05, `${benchmark.id}:${amount.id} 相对误差 ${relativeError} 超出 5%`)
    }
    // 与证据文件的 targets 判定一致
    relClose(e.targets.ph.measured, pHMeasured, 1e-9, 1e-15)
    assert.equal(e.targets.ph.pass, true)
    if (e.targets.amount !== undefined) {
      const measuredAmount = benchmark.validation.measured.find(
        item => item.id === 'co2-gas' || item.id === 'barite-precipitate'
      )
      relClose(e.targets.amount.measured, measuredAmount.value.value, 1e-9, 1e-15)
      assert.equal(e.targets.amount.pass, true)
    }
  }
  // 阶段 0 参考模型与登记常数、注册表 referenceModels 的一致性由证据自身交叉核对
  relClose(evidence.referenceModels.carbonateGas.henryK0, byId(registry.constants, 'henry-co2').value.value, 1e-12)
  relClose(evidence.referenceModels.carbonateGas.beta, recomputeGas().beta, 1e-8)
})

// ---------------------------------------------------------------------------
// 引导实验与模型边界
// ---------------------------------------------------------------------------

test('19 个引导：5 个 live 与实验台一一对应，3 个 planned、11 个 outside-v1 不冒充已交付', () => {
  assert.equal(registry.guides.length, 19)
  assert.equal(labGuides.length, 5)
  assert.deepEqual(
    liveGuideIds,
    labGuides.map(guide => guide.id)
  )
  assert.deepEqual(
    registry.guides.filter(g => g.availability === 'qualitative-bench').map(g => g.id),
    liveGuideIds
  )
  assert.deepEqual(
    registry.guides.filter(g => g.availability === 'planned').map(g => g.id),
    ['carbonate-stepwise', 'weak-acid-base', 'salt-hydrolysis']
  )
  assert.equal(registry.guides.filter(g => g.availability === 'outside-v1').length, 11)
  assert.equal(guideById('gas').id, 'gas')
  assert.equal(guideById('does-not-exist'), undefined)

  const reagentIds = new Set(registry.reagents.map(reagent => reagent.id))
  for (const guide of registry.guides) {
    assert.ok(guide.title.length > 0 && guide.purpose.length > 0 && guide.note.length > 0, `${guide.id} 文本字段为空`)
    assert.ok(guide.modelBoundary.length > 0, `${guide.id} 缺少模型边界说明`)
    assert.ok(guide.curriculum.length > 0, `${guide.id} 缺课程依据`)
    assert.ok(guide.safety.length > 0, `${guide.id} 缺安全提示`)
    assert.ok(guide.steps.length > 0, `${guide.id} 缺步骤`)
    assert.ok(
      guide.citations.some(c => c.sourceId === 'moe-chemistry-curriculum-2020'),
      `${guide.id} 应引用课程标准`
    )
    for (const reagentId of guide.reagents)
      assert.ok(reagentIds.has(reagentId), `${guide.id} 引用未登记试剂 ${reagentId}`)
    const seen = new Set()
    for (const step of guide.steps) {
      assert.ok(step.instruction.length > 0, `${guide.id} 步骤说明为空`)
      assert.ok(!seen.has(step.id), `${guide.id} 步骤 id 重复：${step.id}`)
      seen.add(step.id)
      if (step.reagentId !== undefined)
        assert.ok(reagentIds.has(step.reagentId), `${guide.id} 步骤引用未登记试剂 ${step.reagentId}`)
      if (step.amount !== undefined) assert.ok(step.amount.value > 0, `${guide.id} 步骤用量应为正`)
    }
  }

  for (const guide of registry.guides.filter(g => g.availability === 'qualitative-bench')) {
    assert.equal(
      guide.modelBoundary.includes('v1-qualitative-bench'),
      true,
      `${guide.id} 应声明沿用 v1-qualitative-bench`
    )
    assert.ok(guide.steps.length >= 3, `${guide.id} 作为已交付引导应有可执行步骤`)
    assert.match(guide.modelBoundary, /不给出|只记录|不返回数值/, `${guide.id} 应明确不给定量结果`)
    const labGuide = labGuides.find(item => item.id === guide.id)
    assert.ok(labGuide, `实验台缺少引导 ${guide.id}`)
    assert.equal(labGuide.title, guide.title, `${guide.id} 标题应与实验台一致`)
  }
  for (const guide of registry.guides.filter(g => g.availability === 'planned')) {
    assert.match(guide.modelBoundary, /尚未交付/, `${guide.id} 应明示尚未交付`)
    assert.match(guide.modelBoundary, /不在当前模型边界内/, `${guide.id} 应明示不在当前边界`)
    assert.match(guide.note, /待阶段 2|待阶段2/, `${guide.id} 应注明待阶段 2`)
  }
  for (const guide of registry.guides.filter(g => g.availability === 'outside-v1')) {
    assert.match(guide.modelBoundary, /超出 V1 范围/, `${guide.id} 应明示超出 V1 范围`)
    assert.match(guide.note, /不是已交付功能/, `${guide.id} 应明示不是已交付功能`)
  }
})

test('3 个模型边界：均不声称定量预测，只有 v1-qualitative-bench 支持 5 个 live 引导', () => {
  assert.equal(registry.boundaries.length, 3)
  const [v1, phase1, stage0] = registry.boundaries
  for (const boundary of registry.boundaries) {
    assert.equal(boundary.quantitativePrediction, false, `${boundary.id} 不得声称定量预测`)
    assert.equal(boundary.engine, null, `${boundary.id} 不得绑定计算引擎`)
    assert.equal(boundary.engineVersion, null, `${boundary.id} 不得绑定引擎版本`)
    assert.equal(boundary.temperatureRange, null, `${boundary.id} 不得给出可计算温度范围`)
    assert.equal(boundary.pressureRange, null, `${boundary.id} 不得给出可计算压力范围`)
    assert.deepEqual(boundary.supportedReactionFamilies, [], `${boundary.id} 不得声明支持的反应族`)
    assert.ok(boundary.limitations.length > 0, `${boundary.id} 必须列出限制`)
    assert.ok(boundary.assumptions.length > 0, `${boundary.id} 必须列出假设`)
    assert.ok(boundary.stage.length > 0 && boundary.version.length > 0)
  }
  assert.equal(v1.id, 'v1-qualitative-bench')
  assert.deepEqual(v1.supportedGuides, liveGuideIds)
  assert.deepEqual(phase1.supportedGuides, [])
  assert.deepEqual(stage0.supportedGuides, [])
  const supported = new Set(registry.boundaries.flatMap(boundary => boundary.supportedGuides))
  assert.deepEqual([...supported].sort(), [...liveGuideIds].sort(), '只有 live 引导可被任何边界列为已支持')
  for (const guide of registry.guides) {
    if (guide.availability === 'qualitative-bench')
      assert.ok(supported.has(guide.id), `live 引导 ${guide.id} 未被任何边界支持`)
    else assert.ok(!supported.has(guide.id), `未交付引导 ${guide.id} 不应被边界列为已支持`)
  }
  // 基准页显示的参考值属于 stage0-reference-models（离线证据），不是任何引导的预测能力
  assert.equal(stage0.supportedGuides.length, 0)
  assert.ok(
    stage0.limitations.some(item => /证据|离线|基准/.test(item)),
    'stage0 边界应说明只作离线证据'
  )
  assert.equal(v1.effectiveFrom, '2026-12-17')
})

// ---------------------------------------------------------------------------
// 负向测试：校验器必须拒绝被篡改的数据
// ---------------------------------------------------------------------------

test('负向（试剂/物种）：错误摩尔质量、不守恒分析组分、缺安全信息或浓度不合法都会被拒绝', () => {
  {
    const tampered = clone(registry)
    byId(tampered.reagents, 'hcl').molarMass = quantity(36.4, 'g/mol')
    const issues = validateRegistry(tampered)
    assert.match(issueText(issues), /reagents\[0\]\(hcl\)\.molarMass/)
    assert.match(issueText(issues), /记录的摩尔质量 36\.4 g\/mol 与按组成计算的/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.reagents, 'hcl').analytes = [{ speciesId: 'H+(aq)', coefficient: 1 }]
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /分析组分的 Cl 总量 0 与试剂化学式中的 1 不一致/)
    assert.match(text, /分析组分的净电荷之和为 1，中性试剂应为 0/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.reagents, 'hcl').safety.summary = ''
    assert.match(issueText(validateRegistry(tampered)), /缺少安全摘要/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.reagents, 'h2o').defaultConcentration = quantity(0.1, 'mol/L')
    assert.match(issueText(validateRegistry(tampered)), /纯溶剂不应有默认浓度/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.reagents, 'nacl').defaultConcentration = quantity(2, 'mol/L')
    assert.match(issueText(validateRegistry(tampered)), /默认浓度不在可选用浓度范围内/)
  }
  {
    const tampered = clone(registry)
    const reagent = byId(tampered.reagents, 'hcl')
    reagent.citations = [{ sourceId: 'nope', locator: 'x' }]
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /引用了未登记的来源 nope/)
    assert.match(text, /没有明确的许可\/引用依据/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.species, 'CH3COOH(aq)').molarMass = quantity(60.1, 'g/mol')
    assert.match(issueText(validateRegistry(tampered)), /species\[14\]\(CH3COOH\(aq\)\)\.molarMass/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.species, 'CH3COOH(aq)').composition = [
      { element: 'C', count: 2 },
      { element: 'H', count: 4 },
      { element: 'O', count: 1 }
    ]
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /记录的元素组成与化学式 CH3COOH 不一致/)
    assert.match(text, /reagents\[9\]\(hac\)\.analytes/)
  }
})

test('负向（常数/基准）：缺引用、重复 id、基准电荷不守恒或伪造实测/证据都会被拒绝', () => {
  {
    const tampered = clone(registry)
    byId(tampered.constants, 'ksp-baso4').citations = []
    assert.match(issueText(validateRegistry(tampered)), /常数 ksp-baso4缺少来源引用/)
  }
  {
    const tampered = clone(registry)
    tampered.constants.push(clone(tampered.constants[0]))
    assert.match(issueText(validateRegistry(tampered)), /常数 id 重复：kw/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.benchmarks, 'gas-evolution').input.components.push({
      speciesId: 'Na+(aq)',
      amount: quantity(0.1, 'mol')
    })
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /benchmarks\[2\]\(gas-evolution\)\.input\.components/)
    assert.match(text, /净电荷之和为 0\.1 mol 电荷，必须为 0/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.benchmarks, 'acid-base').validation.measured[0].value = quantity(5.9, 'pH')
    assert.match(issueText(validateRegistry(tampered)), /实测值 ph 不在参考容差内/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.benchmarks, 'acid-base').validation.status = 'not-run'
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /内核未运行的基准不得引用内核证据文件/)
    assert.match(text, /内核未运行的基准不得填写实测值/)
  }
  {
    const tampered = clone(registry)
    byId(tampered.benchmarks, 'acid-base').validation.evidenceFile = ''
    assert.match(issueText(validateRegistry(tampered)), /声明内核已通过必须给出证据文件/)
  }
})

test('负向（来源/引导/边界）：许可说明缺失、未登记引用或引导与边界矛盾都会被拒绝', () => {
  {
    const tampered = clone(registry)
    delete byId(tampered.sources, 'openstax-chemistry-2e').license.note
    assert.match(
      issueText(validateRegistry(tampered)),
      /noncommercial-sharealike 来源必须说明非商业\/相同方式共享的使用边界/
    )
  }
  {
    const tampered = clone(registry)
    tampered.guides[0].citations = [{ sourceId: 'nope' }]
    assert.match(issueText(validateRegistry(tampered)), /引用了未登记的来源 nope/)
  }
  {
    // 边界不能把尚未交付的 planned 引导列为已支持
    const tampered = clone(registry)
    byId(tampered.boundaries, 'v1-qualitative-bench').supportedGuides.push('carbonate-stepwise')
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /v1-qualitative-bench\)\.supportedGuides\[5\]/)
    assert.match(text, /模型边界只能列出已交付的定性引导；carbonate-stepwise 的可用状态为 planned/)
  }
  {
    // 已交付的 live 引导不能悄悄改成 planned 而边界仍宣称支持它
    const tampered = clone(registry)
    byId(tampered.guides, 'gas').availability = 'planned'
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /模型边界只能列出已交付的定性引导；gas 的可用状态为 planned/)
  }
  {
    // 没有边界支持的“已交付”引导是非法的（不会凭空变成可演示）
    const tampered = clone(registry)
    byId(tampered.guides, 'carbonate-stepwise').availability = 'qualitative-bench'
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /引导实验 carbonate-stepwise 标为 qualitative-bench，但没有声明不支持定量预测的模型边界支持它/)
  }
  {
    // 从唯一支持它的边界中移除 live 引导，同样应被拒绝
    const tampered = clone(registry)
    const v1 = byId(tampered.boundaries, 'v1-qualitative-bench')
    v1.supportedGuides = v1.supportedGuides.filter(id => id !== 'gas')
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /引导实验 gas 标为 qualitative-bench，但没有声明不支持定量预测的模型边界支持它/)
  }
  {
    // 边界声明定量预测时必须给出引擎与可计算范围；不得只改布尔值
    const tampered = clone(registry)
    byId(tampered.boundaries, 'v1-qualitative-bench').quantitativePrediction = true
    const text = issueText(validateRegistry(tampered))
    assert.match(text, /允许定量预测时必须声明计算引擎/)
    assert.match(text, /允许定量预测时必须声明温度范围/)
  }
})
