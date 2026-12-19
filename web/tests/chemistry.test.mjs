// 阶段 2「反应规则与可复现计算」自动化验证。
// 使用与阶段 0 相同的预构建 PHREEQC WASM 内核（真实内核）+ 注射替身，逐项检查：
// 规则表/模型边界自洽、9 条定量规则的守恒与契约、基准容差与化学计量、估算标注、
// no-reaction / outside-model / invalid-input 的边界，以及内核异常与守恒审计失败时的“不输出数值”。
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  BOUNDARY_ID,
  BOUNDARY_VERSION,
  CONSERVATION_TOLERANCE_MOL,
  DATA_VERSION,
  ENGINE,
  ENGINE_VERSION,
  PH_TOLERANCE,
  ConservationAuditError,
  KernelCalculationError,
  calculate,
  equilibriumBoundary,
  explicitOutsideCombinations,
  findExplicitOutside,
  findNoReaction,
  findRuleFor,
  inertPairs,
  nonReactingSingles,
  reactionRules,
  reactantKey,
  ruleById,
  stage2Registry
} from '../src/chemistry/index.ts'
import { validateCalculationResult, validateRegistry } from '../src/domain/validate.ts'
import { createPhreeqcKernel } from './helpers/phreeqc-kernel.mjs'

const kernel = await createPhreeqcKernel()
const THROWING_KERNEL = {
  async run() {
    throw new Error('本用例不应调用 PHREEQC 内核')
  }
}
const AT = '2026-12-18T00:00:00.000Z'
const QUALITATIVE_MODEL = {
  boundaryId: 'v1-qualitative-bench',
  boundaryVersion: '1.0.0',
  engine: 'rule-registry',
  engineVersion: null,
  dataVersion: DATA_VERSION
}
const EQUILIBRIUM_MODEL = {
  boundaryId: BOUNDARY_ID,
  boundaryVersion: BOUNDARY_VERSION,
  engine: ENGINE,
  engineVersion: ENGINE_VERSION,
  dataVersion: DATA_VERSION
}

const mol = value => ({ value, unit: 'mol' })
const makeRequest = (pairs, overrides = {}) => ({
  experimentId: 'stage2-test',
  createdAt: AT,
  additions: pairs.map(([reagentId, value]) => ({ reagentId, amount: mol(value) })),
  ...overrides
})
const quantityValue = (result, id) => {
  const found = result.quantities.find(item => item.id === id)
  assert.ok(found, `缺少结果量 ${id}（实际：${result.quantities.map(item => item.id).join(', ')}）`)
  assert.ok(found.value, `结果量 ${id} 没有数值`)
  return found.value.value
}
const assertClose = (actual, expected, label) => {
  const tolerance = Math.max(1e-12, Math.abs(expected) * 1e-6)
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: 期望 ${expected}，实际 ${actual}（容差 ${tolerance.toExponential(2)}）`
  )
}
const assertRelative = (actual, expected, fraction, label) => {
  const difference = Math.abs(actual - expected)
  assert.ok(
    difference <= Math.abs(expected) * fraction,
    `${label}: 实际 ${actual} 与期望 ${expected} 相对偏差 ${(difference / Math.abs(expected)).toFixed(4)} 超过 ${fraction}`
  )
}

// 每条定量规则的规范输入（25 °C、1 bar、1 kg 水）与独立参考锚点。
// 基准 A（0.010 mol NH₄Cl 水解）、基准 B（0.005 mol BaSO₄ 沉淀）、基准 C（0.100 mol NaHCO₃ + 0.100 mol HCl）
// 来自 docs/evidence/feasibility-browser-evidence.json；其它锚点是本版内核在规范输入下的登记值，用于回归。
const QUANTITATIVE_CASES = [
  {
    ruleId: 'neutralization-hcl-naoh',
    additions: [
      ['hcl', 0.1],
      ['naoh', 0.05]
    ],
    auditElements: ['Na', 'Cl'],
    anchors: {
      ph: 1.39261438273048,
      'excess-strong-acid': 0.05,
      'excess-strong-base': 0,
      'h-plus-aq': 0.049037988607313066,
      'oh-minus-aq': 3.2677785052461554e-13
    }
  },
  {
    ruleId: 'neutralization-hcl-koh',
    additions: [
      ['hcl', 0.05],
      ['koh', 0.05]
    ],
    auditElements: ['Cl', 'K'],
    anchors: {
      ph: 6.989175071142759,
      'excess-strong-acid': 0,
      'excess-strong-base': 0,
      'h-plus-aq': 1.2008323749974583e-7,
      'oh-minus-aq': 1.2145253104185628e-7
    }
  },
  {
    ruleId: 'neutralization-nh4cl-naoh',
    additions: [
      ['nh4cl', 0.1],
      ['naoh', 0.05]
    ],
    auditElements: ['N', 'Na', 'Cl'],
    anchors: {
      ph: 9.381719398684005,
      'ammonium-aq': 0.050031871706078826,
      'ammonia-aq': 0.04996812882340966,
      'hydroxide-aq': 0.00003187221929429934,
      'hydrogen-aq': 5.03086541169888e-10,
      'ammonium-consumed': 0.04996812829392118
    }
  },
  {
    ruleId: 'gas-hcl-na2co3',
    additions: [
      ['hcl', 0.2],
      ['na2co3', 0.1]
    ],
    auditElements: ['C', 'Na', 'Cl'],
    anchors: {
      ph: 3.8222767798507653,
      'co2-gas': 0.05555612919305479,
      'co2-aq': 0.04417628059892471,
      'bicarbonate-aq': 0.00017902231837087627,
      'carbonate-aq': 1.343250164972117e-10,
      'hydrogen-aq': 0.00018878358350612123,
      'hydroxide-aq': 9.441526875509238e-11
    }
  },
  {
    ruleId: 'gas-hcl-nahco3',
    additions: [
      ['hcl', 0.1],
      ['nahco3', 0.1]
    ],
    auditElements: ['C', 'Na', 'Cl'],
    anchors: {
      ph: 3.8323423716377634,
      'co2-gas': 0.055185909742238325,
      'co2-aq': 0.044558883357164625,
      'bicarbonate-aq': 0.00017288491903730388,
      'carbonate-aq': 1.1260295198455888e-10,
      'hydrogen-aq': 0.00017825780163897747,
      'hydroxide-aq': 9.000419731980265e-11
    }
  },
  {
    ruleId: 'precipitation-bacl2-h2so4',
    additions: [
      ['bacl2', 0.1],
      ['h2so4', 0.1]
    ],
    auditElements: ['Cl', 'S', 'Ba'],
    anchors: {
      ph: 0.8102968146379944,
      'barium-sulfate-solid': 0.0998919175025042,
      'barium-aq': 0.00010808249829303388,
      'sulfate-aq': 0.000015541383430402218,
      'bisulfate-aq': 0.00009247244805695974,
      'hydrogen-aq': 0.19377350974189764,
      'hydroxide-aq': 9.157591912839997e-14
    }
  },
  {
    ruleId: 'hydrolysis-nh4cl',
    additions: [['nh4cl', 0.01]],
    auditElements: ['N', 'Cl'],
    anchors: {
      ph: 5.666039710411841,
      'ammonium-aq': 0.009997636336001646,
      'ammonia-aq': 0.000002363663998375262,
      'hydrogen-aq': 0.0000023622451400794376,
      'hydroxide-aq': 5.210552615077987e-9,
      'hydrolyzed-fraction': 0.00023636639983752619
    }
  },
  {
    ruleId: 'precipitation-cacl2-na2co3',
    additions: [
      ['cacl2', 0.1],
      ['na2co3', 0.1]
    ],
    auditElements: ['C', 'Na', 'Cl', 'Ca'],
    anchors: {
      ph: 9.968777950625748,
      'calcium-carbonate-solid': 0.09973408278363735,
      'calcium-aq': 0.0002659172531808402,
      'carbonate-aq': 0.0001280420966740176,
      'bicarbonate-aq': 0.00012172582319383374,
      'co2-aq': 2.1420480491658147e-8,
      'hydroxide-aq': 0.0001324130172052433,
      'hydrogen-aq': 1.3475767265571484e-10
    }
  },
  {
    ruleId: 'hydrolysis-na2co3',
    additions: [['na2co3', 0.1]],
    auditElements: ['C', 'Na'],
    anchors: {
      ph: 11.374631713396976,
      'carbonate-aq': 0.09646512669785581,
      'bicarbonate-aq': 0.0032726297222346965,
      'co2-aq': 2.1557218647934365e-8,
      'hydroxide-aq': 0.0035348948648356946,
      'hydrogen-aq': 5.392131073145265e-12,
      'hydrolyzed-fraction': 0.03272651279453344
    }
  }
]

const VERIFIED_RULE_IDS = [
  'neutralization-hcl-naoh',
  'neutralization-hcl-koh',
  'neutralization-nh4cl-naoh',
  'gas-hcl-na2co3',
  'gas-hcl-nahco3',
  'precipitation-bacl2-h2so4',
  'hydrolysis-nh4cl'
]
const ESTIMATED_RULE_IDS = ['precipitation-cacl2-na2co3', 'hydrolysis-na2co3']

test('注册表、规则表与模型边界自洽：9 条规则、审核引用、无表间冲突', () => {
  assert.deepEqual(validateRegistry(stage2Registry), [])

  // 阶段 2 的版本/边界常量与文档一致。
  assert.equal(DATA_VERSION, '0.7.0')
  assert.equal(BOUNDARY_ID, 'v1-equilibrium-0.7.0')
  assert.equal(BOUNDARY_VERSION, '1.0.0')
  assert.equal(ENGINE, 'phreeqc-wasm')
  assert.equal(ENGINE_VERSION, '3.8.6-17100')
  assert.equal(CONSERVATION_TOLERANCE_MOL, 1e-7)
  assert.equal(PH_TOLERANCE, 0.1)

  // 规则数量与状态分类固定：不得把估算规则悄悄标成已核验。
  assert.equal(reactionRules.length, 9)
  assert.deepEqual(
    reactionRules.filter(rule => rule.status === 'verified').map(rule => rule.id),
    VERIFIED_RULE_IDS
  )
  assert.deepEqual(
    reactionRules.filter(rule => rule.status === 'estimated').map(rule => rule.id),
    ESTIMATED_RULE_IDS
  )
  for (const rule of reactionRules) {
    assert.equal(ruleById(rule.id), rule)
    assert.ok(rule.assumptions.length > 0, `${rule.id} 缺假设`)
    assert.ok(rule.limitations.length > 0, `${rule.id} 缺限制`)
    assert.ok(rule.citations.length > 0, `${rule.id} 缺来源引用`)
    for (const citation of rule.citations) {
      assert.ok(
        stage2Registry.sources.some(source => source.id === citation.sourceId),
        `${rule.id} 引用未登记来源`
      )
    }
    if (rule.status === 'verified') {
      assert.equal(rule.confidence, 'high', `${rule.id} verified 应为 high 可信度`)
    } else {
      assert.equal(rule.status, 'estimated')
      assert.equal(rule.confidence, 'medium', `${rule.id} 估算规则应显式标为 medium 可信度`)
    }
    if (rule.status === 'estimated') {
      // 估算规则必须在自身的假设/限制里写明“估算”的依据，而不是只在结果里临时加标签。
      assert.ok(
        rule.assumptions.some(line => line.includes('估算')),
        `${rule.id} 估算规则 assumptions 未说明估算依据`
      )
      assert.ok(
        rule.limitations.some(line => line.includes('估算')),
        `${rule.id} 估算规则 limitations 未说明估算限制`
      )
    }
  }

  // 平衡边界：只覆盖 25 °C / 1 bar；阶段 3 接入三条引导终点，仍不把其他引导标成已量化。
  assert.equal(equilibriumBoundary.id, BOUNDARY_ID)
  assert.equal(equilibriumBoundary.version, BOUNDARY_VERSION)
  assert.equal(equilibriumBoundary.quantitativePrediction, true)
  assert.equal(equilibriumBoundary.engine, ENGINE)
  assert.equal(equilibriumBoundary.engineVersion, ENGINE_VERSION)
  assert.deepEqual(equilibriumBoundary.supportedReactionFamilies, [
    'acid-base',
    'carbonate-gas',
    'precipitation',
    'salt-hydrolysis'
  ])
  assert.deepEqual(equilibriumBoundary.supportedGuides, ['acid-base', 'gas', 'precipitation'])
  assert.equal(equilibriumBoundary.temperatureRange.min.value, 298.15)
  assert.equal(equilibriumBoundary.temperatureRange.max.value, 298.15)
  assert.equal(equilibriumBoundary.pressureRange.min.value, 1)
  assert.equal(equilibriumBoundary.pressureRange.max.value, 1)
  assert.ok(equilibriumBoundary.assumptions.length > 0)
  assert.ok(equilibriumBoundary.limitations.length > 0)
  assert.ok(equilibriumBoundary.citations.length > 0)
  assert.ok(['phreeqc-wasm', 'rule-registry'].includes(equilibriumBoundary.engine))

  // no-reaction 表：10 种单一溶质、12 对惰性混合；与规则键互斥。
  assert.equal(nonReactingSingles.length, 10)
  assert.equal(inertPairs.length, 12)
  const noReactionKeys = new Set([
    ...nonReactingSingles.map(entry => reactantKey([entry.reagentId])),
    ...inertPairs.map(entry => reactantKey(entry.reactantIds))
  ])
  assert.equal(noReactionKeys.size, 22, 'no-reaction 表存在重复键')
  const ruleKeys = new Set(reactionRules.map(rule => reactantKey(rule.reactants)))
  assert.equal(ruleKeys.size, 9, '规则表存在重复的反应物键')
  for (const key of noReactionKeys) {
    assert.ok(!ruleKeys.has(key), `反应物键 ${key} 同时出现在规则表与 no-reaction 表`)
  }
  const reagentIds = new Set(stage2Registry.reagents.map(reagent => reagent.id))
  for (const rule of reactionRules) {
    for (const reagentId of rule.reactants)
      assert.ok(reagentIds.has(reagentId), `${rule.id} 使用未登记试剂 ${reagentId}`)
    assert.equal(findNoReaction(rule.reactants), undefined, `${rule.id} 与 no-reaction 判定冲突`)
    assert.equal(findRuleFor([...rule.reactants].reverse()), rule, `${rule.id} 查找应与加入顺序无关`)
  }
  for (const entry of nonReactingSingles) {
    assert.ok(reagentIds.has(entry.reagentId), `no-reaction 单一溶质 ${entry.reagentId} 未登记`)
    assert.ok(
      entry.reason && entry.assumptions.length > 0 && entry.limitations.length > 0 && entry.citations.length > 0
    )
    assert.equal(findRuleFor([entry.reagentId]), undefined)
  }
  for (const entry of inertPairs) {
    for (const reagentId of entry.reactantIds) assert.ok(reagentIds.has(reagentId), `惰性对含未登记试剂 ${reagentId}`)
    assert.ok(
      entry.reason && entry.assumptions.length > 0 && entry.limitations.length > 0 && entry.citations.length > 0
    )
    assert.equal(findNoReaction([...entry.reactantIds].reverse())?.reason, entry.reason, '惰性对判定应与加入顺序无关')
  }

  // 明确 outside-model 的组合不得与规则/no-reaction 冲突，且每条都有理由。
  assert.equal(explicitOutsideCombinations.length, 9)
  for (const entry of explicitOutsideCombinations) {
    for (const reagentId of entry.reactantIds)
      assert.ok(reagentIds.has(reagentId), `outside 组合含未登记试剂 ${reagentId}`)
    assert.ok(entry.reason.length > 0)
    assert.equal(findRuleFor(entry.reactantIds), undefined, `${entry.reactantIds.join('+')} 不应有定量规则`)
    assert.equal(findNoReaction(entry.reactantIds), undefined, `${entry.reactantIds.join('+')} 不应是 no-reaction`)
    assert.equal(findExplicitOutside([...entry.reactantIds].reverse()), entry.reason, '显式 outside 查找应与顺序无关')
  }
})

test('9 条定量规则：状态/模型上下文/守恒审计/结果契约全部通过', async () => {
  assert.equal(QUANTITATIVE_CASES.length, reactionRules.length)
  for (const testCase of QUANTITATIVE_CASES) {
    const rule = ruleById(testCase.ruleId)
    assert.ok(rule, `缺少规则 ${testCase.ruleId}`)
    const result = await calculate(makeRequest(testCase.additions), kernel)

    // 状态与模型上下文：规则状态原样透出，估算不得冒充已核验。
    assert.equal(result.status, rule.status, testCase.ruleId)
    assert.equal(result.confidence, rule.confidence, testCase.ruleId)
    assert.equal(result.experimentId, 'stage2-test')
    assert.equal(result.createdAt, AT)
    assert.deepEqual(result.model, EQUILIBRIUM_MODEL)
    assert.equal(result.conditions.temperature.value, 298.15)
    assert.equal(result.conditions.temperature.unit, 'K')
    assert.equal(result.conditions.pressure.value, 1)
    assert.equal(result.conditions.pressure.unit, 'bar')
    assert.equal(result.conditions.waterMass.value, 1)
    assert.equal(result.conditions.waterMass.unit, 'kg')
    assert.ok(result.conditions.totals.length > 0, 'conditions.totals 应记录投料')

    // 摘要必须直接标明状态（已核验 / 估算 / 等），不能只靠界面颜色。
    const prefix = rule.status === 'verified' ? '已核验（verified）：' : '估算（estimated，中等可信度）：'
    assert.ok(result.summary.startsWith(prefix), `${testCase.ruleId} 摘要状态前缀不符：${result.summary.slice(0, 40)}`)
    assert.ok(result.summary.includes('守恒审计通过') || rule.status === 'estimated')
    assert.ok(result.assumptions.length >= 2)
    assert.ok(result.limitations.length >= 2)
    assert.ok(result.citations.length > 0)
    for (const citation of result.citations) {
      assert.ok(
        stage2Registry.sources.some(source => source.id === citation.sourceId),
        '结果引用了未登记来源'
      )
    }
    assert.equal(typeof result.summary, 'string')
    assert.ok(result.summary.includes('pH'))

    // 守恒审计：骨架元素与净电荷均在 1e-7 mol 容差内，且通过标志为真。
    const conservation = result.conservation
    assert.ok(conservation, `${testCase.ruleId} 缺守恒审计`)
    assert.equal(conservation.passes, true, `${testCase.ruleId} 守恒审计未通过`)
    assert.ok(typeof conservation.note === 'string' && conservation.note.length > 0)
    assert.deepEqual(
      conservation.elements.map(entry => entry.element).sort(),
      [...testCase.auditElements].sort(),
      `${testCase.ruleId} 审计元素集合不符`
    )
    for (const entry of conservation.elements) {
      assert.equal(entry.passes, true, `${testCase.ruleId} 元素 ${entry.element} 守恒未通过`)
      assert.equal(entry.tolerance.value, CONSERVATION_TOLERANCE_MOL)
      assert.equal(entry.tolerance.unit, 'mol')
      const delta = Math.abs(entry.after.value - entry.before.value)
      assert.ok(delta <= CONSERVATION_TOLERANCE_MOL, `${testCase.ruleId} 元素 ${entry.element} Δ=${delta}`)
    }
    assert.equal(conservation.charge.before.value, 0)
    assert.equal(conservation.charge.before.unit, 'mol')
    assert.ok(
      Math.abs(conservation.charge.after.value) <= CONSERVATION_TOLERANCE_MOL,
      `${testCase.ruleId} 净电荷残差超容差：${conservation.charge.after.value}`
    )
    assert.equal(conservation.charge.passes, true)
    assert.equal(conservation.charge.tolerance.value, CONSERVATION_TOLERANCE_MOL)

    // 结果量：全部有有限数值、单位一致、依据/来源齐备；证据类型与状态匹配。
    assert.ok(result.quantities.length >= 5, `${testCase.ruleId} 结果量过少`)
    const expectedEvidence = rule.status === 'verified' ? 'computed' : 'estimated'
    for (const quantity of result.quantities) {
      assert.ok(quantity.value, `${testCase.ruleId}.${quantity.id} 缺少数值`)
      assert.ok(Number.isFinite(quantity.value.value), `${testCase.ruleId}.${quantity.id} 数值非有限`)
      assert.equal(quantity.evidence, expectedEvidence, `${testCase.ruleId}.${quantity.id} 证据类型不符`)
      assert.equal(quantity.unit, quantity.value.unit, `${testCase.ruleId}.${quantity.id} 单位不一致`)
      assert.ok(quantity.basis.length > 0)
      assert.ok(quantity.citations.length > 0)
      if (quantity.id === 'ph') {
        assert.equal(quantity.value.unit, '1')
        if (rule.status === 'verified') {
          // 已核验规则：pH 给出阶段 0 验收口径的绝对容差（±0.1）。
          assert.equal(quantity.uncertainty.kind, 'tolerance')
          assert.equal(quantity.uncertainty.tolerance.value, PH_TOLERANCE)
          assert.equal(quantity.uncertainty.tolerance.unit, '1')
        } else {
          // 估算规则：不给定量不确定度，只给说明；估算值不得伪装成有标定容差的已核验结果。
          assert.equal(quantity.uncertainty.kind, 'not-quantified')
          assert.ok(quantity.uncertainty.note.includes('估算'))
        }
      } else {
        assert.equal(quantity.uncertainty.kind, 'not-quantified')
        assert.ok(quantity.uncertainty.note.length > 0)
      }
    }

    // 结果契约校验器通过（与阶段 1 数据层同一套 validateCalculationResult）。
    assert.deepEqual(validateCalculationResult(result), [], `${testCase.ruleId} 结果契约校验未通过`)

    assert.ok(result.diagnostics.some(line => line === `rule: ${rule.id} (${rule.status})`))
    assert.ok(result.diagnostics.some(line => line.startsWith('conservation: pass;')))
  }
})

test('数值锚点与基准容差：基准 A/C、阶段 0 口径与化学计量闭合', async () => {
  const results = new Map()
  for (const testCase of QUANTITATIVE_CASES) {
    results.set(testCase.ruleId, await calculate(makeRequest(testCase.additions), kernel))
  }
  const value = (ruleId, id) => quantityValue(results.get(ruleId), id)

  // 1) 回归锚点（25 °C、1 bar、1 kg 水、规范输入）。
  for (const testCase of QUANTITATIVE_CASES) {
    for (const [id, expected] of Object.entries(testCase.anchors)) {
      assertClose(value(testCase.ruleId, id), expected, `${testCase.ruleId}.${id}`)
    }
  }

  // 2) 基准 A（0.010 mol NH₄Cl / 1 kg 水）：pH 绝对差 ≤ 0.10，物质的量相对差 ≤ 5%。
  const benchmarkA = {
    ph: 5.625957372912866,
    'ammonium-aq': 0.009997633848070194,
    'ammonia-aq': 2.3636640130239695e-6,
    'hydrogen-aq': 2.362245153177312e-6
  }
  assert.ok(Math.abs(value('hydrolysis-nh4cl', 'ph') - benchmarkA.ph) <= PH_TOLERANCE)
  assertRelative(value('hydrolysis-nh4cl', 'ammonium-aq'), benchmarkA['ammonium-aq'], 0.05, 'A NH4+')
  assertRelative(value('hydrolysis-nh4cl', 'ammonia-aq'), benchmarkA['ammonia-aq'], 0.05, 'A NH3')
  assertRelative(value('hydrolysis-nh4cl', 'hydrogen-aq'), benchmarkA['hydrogen-aq'], 0.05, 'A H+')
  // 质量守恒闭合：n(NH₄⁺) + n(NH₃) = 初投 0.010 mol；水解分数 = n(NH₃)/0.010。
  const nh4 = value('hydrolysis-nh4cl', 'ammonium-aq')
  const nh3 = value('hydrolysis-nh4cl', 'ammonia-aq')
  assert.ok(Math.abs(nh4 + nh3 - 0.01) <= 1e-9)
  assertClose(value('hydrolysis-nh4cl', 'hydrolyzed-fraction'), nh3 / 0.01, 'NH4Cl 水解分数')
  // 弱酸水解：生成等量的 H⁺ 与 NH₃（OH⁻ 来自水，量级 ~5e-9）。
  assert.ok(Math.abs(value('hydrolysis-nh4cl', 'hydrogen-aq') - nh3) <= 1e-8)

  // 3) 基准 C（0.100 mol NaHCO₃ + 0.100 mol HCl / 1 kg，定容顶空模型）：pH ≤ 0.10，物质的量 ≤ 5%。
  const benchmarkC = {
    ph: 3.8547830108734598,
    'co2-gas': 0.05446973527613802,
    'co2-aq': 0.045390558102744075
  }
  for (const ruleId of ['gas-hcl-nahco3', 'gas-hcl-na2co3']) {
    assert.ok(Math.abs(value(ruleId, 'ph') - benchmarkC.ph) <= PH_TOLERANCE, `${ruleId} pH 超出基准 C 容差`)
    assertRelative(value(ruleId, 'co2-gas'), benchmarkC['co2-gas'], 0.05, `${ruleId} 气相 CO2`)
    assertRelative(value(ruleId, 'co2-aq'), benchmarkC['co2-aq'], 0.05, `${ruleId} 溶解态 CO2`)
    // CO₂ 总量 = 气相 + 溶解态，应为初始碳的约 99%（其余是少量 HCO₃⁻/CO₃²⁻）。
    const total = value(ruleId, 'co2-gas') + value(ruleId, 'co2-aq')
    assert.ok(total > 0.099 && total < 0.1, `${ruleId} CO2 总量 ${total} 应接近 0.1 mol`)
    assert.ok(total <= 0.1 + 1e-9, 'CO2 总量不得超过初始碳')
    // 气相占 CO₂ 总量的约 56%（顶空 1 L、25 °C），液相占约 44%。
    const gasFraction = value(ruleId, 'co2-gas') / total
    assert.ok(gasFraction > 0.55 && gasFraction < 0.56, `${ruleId} 气相分数 ${gasFraction}`)
  }
  // Na₂CO₃ 路线与 NaHCO₃ 路线终态同族；Na₂CO₃ 消耗 2 当量 H⁺，剩余 H⁺ 应接近 0。
  assert.ok(value('gas-hcl-na2co3', 'hydrogen-aq') > 1e-4 && value('gas-hcl-na2co3', 'hydrogen-aq') < 3e-4)
  assert.ok(value('gas-hcl-na2co3', 'bicarbonate-aq') > 1e-4)

  // 4) 强酸强碱中和：1:2 投料（0.10 mol HCl + 0.05 mol NaOH）→ 过量强酸 0.05 mol；pH ≈ 1.39。
  assertClose(value('neutralization-hcl-naoh', 'excess-strong-acid'), 0.05, 'HCl+NaOH 过量酸')
  assert.ok(value('neutralization-hcl-naoh', 'excess-strong-base') <= 1e-12)
  assert.ok(value('neutralization-hcl-naoh', 'ph') > 1.25 && value('neutralization-hcl-naoh', 'ph') < 1.55)
  assert.ok(
    value('neutralization-hcl-naoh', 'h-plus-aq') > 0.049 && value('neutralization-hcl-naoh', 'h-plus-aq') < 0.0491
  )
  // 1:1 投料（0.05 + 0.05）→ 无过量强酸/强碱，中性附近；H⁺ 与 OH⁻ 均约 1.2e-7 mol。
  assert.ok(value('neutralization-hcl-koh', 'excess-strong-acid') <= 1e-12)
  assert.ok(value('neutralization-hcl-koh', 'excess-strong-base') <= 1e-12)
  assert.ok(Math.abs(value('neutralization-hcl-koh', 'ph') - 7) <= PH_TOLERANCE)
  assert.ok(
    Math.abs(value('neutralization-hcl-koh', 'h-plus-aq') - value('neutralization-hcl-koh', 'oh-minus-aq')) < 2e-9
  )

  // 5) NH₄Cl + NaOH（0.10 + 0.05）：OH⁻ 几乎定量消耗 NH₄⁺ → 生成 NH₃·H₂O 约 0.05 mol，弱碱性 pH ≈ 9.38。
  const ammoniumLeft = value('neutralization-nh4cl-naoh', 'ammonium-aq')
  const ammoniumFormed = value('neutralization-nh4cl-naoh', 'ammonia-aq')
  const ammoniumConsumed = value('neutralization-nh4cl-naoh', 'ammonium-consumed')
  assert.ok(Math.abs(ammoniumLeft + ammoniumFormed - 0.1) <= 1e-7, 'N 总量应闭合为 0.10 mol')
  assert.ok(Math.abs(ammoniumConsumed - (0.1 - ammoniumLeft)) <= 1e-7, 'ammonium-consumed 应等于初投 NH₄⁺ 减去剩余量')
  assert.ok(Math.abs(ammoniumConsumed - ammoniumFormed) <= 1e-7, '生成的 NH₃ 应约等于消耗的 NH₄⁺')
  assert.ok(Math.abs(ammoniumLeft - 0.05) < 0.001 && Math.abs(ammoniumFormed - 0.05) < 0.001)
  assert.ok(value('neutralization-nh4cl-naoh', 'ph') > 9.2 && value('neutralization-nh4cl-naoh', 'ph') < 9.55)
  assert.ok(
    value('neutralization-nh4cl-naoh', 'hydroxide-aq') > 3e-5 &&
      value('neutralization-nh4cl-naoh', 'hydroxide-aq') < 3.5e-5
  )

  // 6) BaCl₂ + H₂SO₄（各 0.10）：BaSO₄ 沉淀约 0.0999 mol（Ksp 很小、近完全），酸度强（pH ≈ 0.81）。
  const sulfateSolid = value('precipitation-bacl2-h2so4', 'barium-sulfate-solid')
  assert.ok(sulfateSolid > 0.0998 && sulfateSolid < 0.1)
  assert.ok(Math.abs(sulfateSolid + value('precipitation-bacl2-h2so4', 'barium-aq') - 0.1) <= 1e-7, 'Ba 总量应闭合')
  const dissolvedSulfur =
    value('precipitation-bacl2-h2so4', 'sulfate-aq') + value('precipitation-bacl2-h2so4', 'bisulfate-aq')
  assert.ok(Math.abs(sulfateSolid + dissolvedSulfur - 0.1) <= 1e-7, 'S 总量应闭合')
  assert.ok(dissolvedSulfur > 1e-4)
  assert.ok(value('precipitation-bacl2-h2so4', 'ph') > 0.7 && value('precipitation-bacl2-h2so4', 'ph') < 0.95)
  assert.ok(
    value('precipitation-bacl2-h2so4', 'hydrogen-aq') > 0.19 && value('precipitation-bacl2-h2so4', 'hydrogen-aq') < 0.2
  )

  // 7) 估算规则 CaCl₂ + Na₂CO₃：CaCO₃ 沉淀约 0.0997 mol，溶液仍呈弱碱性（CO₃²⁻ 水解）。
  const calcite = value('precipitation-cacl2-na2co3', 'calcium-carbonate-solid')
  assert.ok(Math.abs(calcite + value('precipitation-cacl2-na2co3', 'calcium-aq') - 0.1) <= 1e-7, 'Ca 总量应闭合')
  assert.ok(calcite > 0.099 && calcite < 0.1)
  assert.ok(value('precipitation-cacl2-na2co3', 'ph') > 9.5 && value('precipitation-cacl2-na2co3', 'ph') < 10.5)
  // 8) 估算规则 Na₂CO₃ 水解：约 3.27% 的 CO₃²⁻ 转为 HCO₃⁻，pH ≈ 11.37。
  const carbonateLeft = value('hydrolysis-na2co3', 'carbonate-aq')
  const bicarbonate = value('hydrolysis-na2co3', 'bicarbonate-aq')
  assert.ok(carbonateLeft > 0.096 && carbonateLeft < 0.097)
  // 已质子化分数按定义 = (n(HCO₃⁻) + n(CO₂(aq))) / n(投料 Na₂CO₃)（见 calculate.ts 中 hydrolysis-na2co3 的 basis）。
  assert.ok(
    Math.abs(
      (bicarbonate + value('hydrolysis-na2co3', 'co2-aq')) / 0.1 - value('hydrolysis-na2co3', 'hydrolyzed-fraction')
    ) <= 1e-9
  )
  assert.ok(value('hydrolysis-na2co3', 'ph') > 11.2 && value('hydrolysis-na2co3', 'ph') < 11.5)
})

test('估算结果：显式标注为 estimated/medium，并附带假设、限制与“不得当作已核验基准”', async () => {
  for (const ruleId of ESTIMATED_RULE_IDS) {
    const rule = ruleById(ruleId)
    assert.equal(rule.status, 'estimated')
    assert.equal(rule.confidence, 'medium')
    const testCase = QUANTITATIVE_CASES.find(item => item.ruleId === ruleId)
    const result = await calculate(makeRequest(testCase.additions), kernel)
    assert.equal(result.status, 'estimated')
    assert.equal(result.confidence, 'medium')
    assert.ok(result.summary.startsWith('估算（estimated，中等可信度）：'))
    assert.ok(result.summary.includes('估算'))
    assert.ok(result.assumptions.some(line => line.includes('估算等级说明')))
    assert.ok(result.limitations.some(line => line.includes('估算结果不得当作已核验基准')))
    for (const quantity of result.quantities) {
      assert.equal(quantity.evidence, 'estimated', `${ruleId}.${quantity.id} 应标为 estimated`)
      assert.equal(quantity.uncertainty.kind, 'not-quantified')
      assert.ok(quantity.uncertainty.note.includes('估算值'))
      assert.ok(quantity.basis.includes('估算'))
    }
    assert.deepEqual(validateCalculationResult(result), [])
  }
  // 反向：已核验规则的任何结果量都不得带 estimated 证据。
  for (const ruleId of VERIFIED_RULE_IDS) {
    const testCase = QUANTITATIVE_CASES.find(item => item.ruleId === ruleId)
    const result = await calculate(makeRequest(testCase.additions), kernel)
    assert.equal(result.status, 'verified')
    assert.ok(result.quantities.every(quantity => quantity.evidence === 'computed'))
    assert.ok(result.summary.startsWith('已核验（verified）：'))
  }
})

test('no-reaction：只用于已登记的惰性溶质/组合，不调用内核，不给数值', async () => {
  const singles = ['nacl', 'naoh', 'kcl', 'hcl']
  for (const reagentId of singles) {
    const result = await calculate(makeRequest([[reagentId, 0.1]]), THROWING_KERNEL)
    assert.equal(result.status, 'no-reaction', reagentId)
    assert.equal(result.confidence, null)
    assert.deepEqual(result.quantities, [])
    assert.equal(result.conservation, null)
    assert.deepEqual(result.model, QUALITATIVE_MODEL)
    assert.ok(result.summary.startsWith('未观察到已登记的可观察反应（no-reaction）：'))
    assert.ok(result.summary.includes('不给出 pH'))
    assert.ok(result.assumptions.length > 0 && result.limitations.length > 0 && result.citations.length > 0)
    assert.ok(result.diagnostics.some(line => line.includes('kernel: not invoked')))
    assert.deepEqual(validateCalculationResult(result), [], `${reagentId} no-reaction 契约校验未通过`)
  }

  const pairs = [
    ['nacl', 'hcl'],
    ['nacl', 'kcl'],
    ['naoh', 'bacl2'],
    ['hcl', 'bacl2']
  ]
  for (const [a, b] of pairs) {
    for (const order of [
      [a, b],
      [b, a]
    ]) {
      const result = await calculate(
        makeRequest([
          [order[0], 0.1],
          [order[1], 0.05]
        ]),
        THROWING_KERNEL
      )
      assert.equal(result.status, 'no-reaction', `${order[0]}+${order[1]}`)
      assert.deepEqual(result.quantities, [])
      assert.equal(result.conservation, null)
      assert.equal(result.confidence, null)
      assert.equal(result.model.boundaryId, 'v1-qualitative-bench')
      assert.equal(result.model.engine, 'rule-registry')
      assert.equal(result.model.engineVersion, null)
      assert.deepEqual(validateCalculationResult(result), [])
    }
  }

  // 同一试剂重复加入先合并：0.05 + 0.05 mol 的单一 hcl 仍按 0.10 mol 的单一溶质判定。
  const merged = await calculate(
    makeRequest([
      ['hcl', 0.05],
      ['hcl', 0.05]
    ]),
    THROWING_KERNEL
  )
  assert.equal(merged.status, 'no-reaction')
  assert.ok(merged.id.includes('hcl-0.1'))
})

test('outside-model：不给数值、不调用内核、也不据此断言“不反应”', async () => {
  const cases = [
    {
      name: 'AgNO₃+NaCl：定性有 AgCl 但内核无银数据',
      request: makeRequest([
        ['agno3', 0.1],
        ['nacl', 0.1]
      ]),
      includes: ['AgCl', 'phreeqc.dat', '不给定量结果']
    },
    {
      name: '乙酸+NaOH：缺少乙酸盐物种',
      request: makeRequest([
        ['hac', 0.1],
        ['naoh', 0.1]
      ]),
      includes: ['乙酸盐', 'phreeqc.dat', '不给定量结果']
    },
    {
      name: 'H₂SO₄+NaOH：本轮未登记',
      request: makeRequest([
        ['h2so4', 0.1],
        ['naoh', 0.1]
      ]),
      includes: ['本轮未登记']
    },
    {
      name: 'CuSO₄+NaOH：内核无 Cu(OH)₂(s)',
      request: makeRequest([
        ['cuso4', 0.1],
        ['naoh', 0.2]
      ]),
      includes: ['Cu(OH)₂', 'phreeqc.dat']
    },
    {
      name: '未登记组合 CaCl₂+H₂SO₄',
      request: makeRequest([
        ['cacl2', 0.1],
        ['h2so4', 0.1]
      ]),
      includes: ['没有已登记的定量规则或 no-reaction 判定', '不能断言“不反应”']
    },
    {
      name: '温度 300 K 超出 25 °C 边界（不外推）',
      request: makeRequest(
        [
          ['hcl', 0.1],
          ['naoh', 0.05]
        ],
        { temperature: { value: 300, unit: 'K' } }
      ),
      includes: ['温度 300 K 不在本版模型范围']
    },
    {
      name: '压力 2 bar 超出 1 bar 边界',
      request: makeRequest(
        [
          ['hcl', 0.1],
          ['naoh', 0.05]
        ],
        { pressure: { value: 2, unit: 'bar' } }
      ),
      includes: ['压力 2 bar 不在本版模型范围']
    },
    {
      name: '水量 20 kg 超出 0.01–5 kg',
      request: makeRequest(
        [
          ['hcl', 0.1],
          ['naoh', 0.05]
        ],
        { waterMass: { value: 20, unit: 'kg' } }
      ),
      includes: ['水的质量 20 kg 超出模型范围 0.01–5 kg']
    },
    {
      name: '三种溶质超过上限 2 种',
      request: makeRequest([
        ['nacl', 0.1],
        ['kcl', 0.1],
        ['hcl', 0.1]
      ]),
      includes: ['溶质种类 3 种超过本版上限 2 种']
    },
    {
      name: '总质量摩尔浓度 0.6 mol/kg 超过 0.5',
      request: makeRequest([['nacl', 0.6]]),
      includes: ['总试剂质量摩尔浓度 0.6 mol/kg 水超过上限 0.5 mol/kg 水']
    },
    {
      name: '沉淀反应物 0.2 mol/kg 超过 0.1 上限',
      request: makeRequest([
        ['bacl2', 0.2],
        ['h2so4', 0.2]
      ]),
      includes: ['沉淀规则 precipitation-bacl2-h2so4 要求每种反应物的质量摩尔浓度 ≤ 0.1 mol/kg 水']
    }
  ]

  for (const testCase of cases) {
    const result = await calculate(testCase.request, THROWING_KERNEL)
    assert.equal(result.status, 'outside-model', testCase.name)
    assert.equal(result.confidence, null, testCase.name)
    assert.equal(result.conservation, null, testCase.name)
    assert.equal(result.summary.startsWith('超出模型范围（outside-model）：'), true, testCase.name)
    for (const expected of testCase.includes) {
      assert.ok(result.summary.includes(expected), `${testCase.name} 摘要缺少“${expected}”：${result.summary}`)
    }
    // 无论 invalid-input 还是 outside-model：不得出现任何数值量，只有唯一的“定量结果=null”占位。
    assert.equal(result.quantities.length, 1, testCase.name)
    assert.equal(result.quantities[0].id, 'quantitative-result')
    assert.equal(result.quantities[0].value, null)
    assert.equal(result.quantities[0].evidence, 'unavailable')
    assert.ok(result.quantities[0].citations.length === 0)
    assert.ok(result.limitations.length > 0, testCase.name)
    assert.ok(result.assumptions.length > 0, testCase.name)
    assert.ok(
      result.diagnostics.some(line => line === 'kernel: not invoked'),
      testCase.name
    )
    assert.deepEqual(validateCalculationResult(result), [], `${testCase.name} 契约校验未通过`)
    assert.deepEqual(result.model, EQUILIBRIUM_MODEL)
  }
})

test('invalid-input：单位/范围/未知试剂等输入错误返回结构化无效结果，不调用内核', async () => {
  const cases = [
    {
      name: '单位 mL',
      request: { additions: [{ reagentId: 'hcl', amount: { value: 100, unit: 'mL' } }] },
      includes: '单位为 mol'
    },
    {
      name: '未知试剂',
      request: { additions: [{ reagentId: 'hno3', amount: mol(0.1) }] },
      includes: '未登记的试剂 id'
    },
    { name: '空 additions', request: { additions: [] }, includes: 'additions 必须是非空数组' },
    { name: '零加入量', request: { additions: [{ reagentId: 'hcl', amount: mol(0) }] }, includes: '正有限数' },
    { name: '负加入量', request: { additions: [{ reagentId: 'hcl', amount: mol(-0.1) }] }, includes: '正有限数' },
    { name: '水量单位 g', request: { waterMass: { value: 1000, unit: 'g' } }, includes: '单位为 kg' },
    { name: '以 h2o 作溶质', request: { additions: [{ reagentId: 'h2o', amount: mol(0.5) }] }, includes: 'h2o 是溶剂' },
    { name: '温度单位 °C', request: { temperature: { value: 25, unit: '°C' } }, includes: '单位为 K' }
  ]
  for (const testCase of cases) {
    const request = { experimentId: 'invalid-test', createdAt: AT, ...testCase.request }
    const result = await calculate(request, THROWING_KERNEL)
    assert.equal(result.status, 'invalid-input', testCase.name)
    assert.equal(result.confidence, null)
    assert.equal(result.conservation, null)
    assert.ok(result.summary.startsWith('输入无效（invalid-input）：'), testCase.name)
    assert.ok(result.summary.includes(testCase.includes), `${testCase.name} 摘要：${result.summary}`)
    assert.equal(result.quantities.length, 1)
    assert.equal(result.quantities[0].value, null)
    assert.equal(result.quantities[0].evidence, 'unavailable')
    assert.ok(result.limitations.length > 0 && result.assumptions.length > 0)
    assert.ok(result.diagnostics.some(line => line === 'kernel: not invoked'))
    assert.deepEqual(validateCalculationResult(result), [], `${testCase.name} 契约校验未通过`)
  }
})

test('内核异常与守恒审计失败：抛出错误、不输出任何数值结果', async () => {
  const validRequest = makeRequest([
    ['hcl', 0.1],
    ['naoh', 0.05]
  ])

  // (a) 内核抛异常 → KernelCalculationError（附 PHREEQC 输入诊断）。
  await assert.rejects(
    () =>
      calculate(validRequest, {
        async run() {
          throw new Error('模拟内核崩溃')
        }
      }),
    error => {
      assert.ok(error instanceof KernelCalculationError)
      assert.ok(error.message.includes('PHREEQC 内核调用抛出异常（规则 neutralization-hcl-naoh）'))
      assert.ok(error.message.includes('模拟内核崩溃'))
      assert.ok(error.diagnostics.some(line => line.startsWith('PHREEQC input:')))
      return true
    }
  )

  // (b) 内核返回失败 → KernelCalculationError，不伪造结果。
  await assert.rejects(
    () =>
      calculate(validRequest, {
        async run() {
          return { ok: false, finalRow: null, errorMessage: '模拟求解失败', diagnostics: ['kernel diagnostic: 模拟'] }
        }
      }),
    error => {
      assert.ok(error instanceof KernelCalculationError)
      assert.ok(error.message.includes('PHREEQC 内核未给出可用的最终结果（规则 neutralization-hcl-naoh）'))
      assert.ok(error.message.includes('模拟求解失败'))
      assert.ok(error.diagnostics.some(line => line.includes('kernel diagnostic: 模拟')))
      return true
    }
  )

  // (c) 真实内核输出被篡改（Na 总量列归零）→ ConservationAuditError；即使状态本是 verified 也不得输出数值。
  await assert.rejects(
    () =>
      calculate(validRequest, {
        async run(input) {
          const run = await kernel.run(input)
          return { ...run, finalRow: { ...run.finalRow, 'Na(mol/kgw)': 0 } }
        }
      }),
    error => {
      assert.ok(error instanceof ConservationAuditError)
      assert.equal(error.ruleId, 'neutralization-hcl-naoh')
      assert.equal(error.audit.passes, false)
      const sodium = error.audit.elements.find(entry => entry.element === 'Na')
      assert.ok(sodium && sodium.passes === false)
      assert.equal(sodium.before.value, 0.05)
      assert.equal(sodium.after.value, 0)
      assert.ok(error.message.includes('守恒审计未通过'))
      assert.ok(error.message.includes('不得输出定量结果'))
      return true
    }
  )

  // (d) 缺少审计列 → KernelCalculationError（缺列信息），不输出数值。
  await assert.rejects(
    () =>
      calculate(validRequest, {
        async run(input) {
          const run = await kernel.run(input)
          const finalRow = { ...run.finalRow }
          delete finalRow['Na(mol/kgw)']
          return { ...run, finalRow }
        }
      }),
    error => {
      assert.ok(error instanceof KernelCalculationError)
      assert.ok(error.message.includes('缺少数值列或列值无效：Na(mol/kgw)'))
      return true
    }
  )

  // (e) mass_H2O 非正 → KernelCalculationError。
  await assert.rejects(
    () =>
      calculate(validRequest, {
        async run(input) {
          const run = await kernel.run(input)
          return { ...run, finalRow: { ...run.finalRow, mass_H2O: 0 } }
        }
      }),
    error => {
      assert.ok(error instanceof KernelCalculationError)
      assert.ok(error.message.includes('mass_H2O 不是正数'))
      return true
    }
  )

  // (f) 输入校验/边界判定先于内核：invalid-input 不会因内核抛错而变成异常。
  const invalid = await calculate(makeRequest([['hcl', 0.1]], { temperature: { value: 25, unit: '°C' } }), {
    async run() {
      throw new Error('不应调用')
    }
  })
  assert.equal(invalid.status, 'invalid-input')
})

test('可复现：相同输入重复计算，除诊断计时字符串外结果完全一致', async () => {
  const stripTiming = result => {
    const copy = { ...result, diagnostics: result.diagnostics.filter(line => !line.includes('runMs=')) }
    return copy
  }
  for (const ruleId of [
    'neutralization-nh4cl-naoh',
    'gas-hcl-na2co3',
    'precipitation-cacl2-na2co3',
    'hydrolysis-na2co3'
  ]) {
    const testCase = QUANTITATIVE_CASES.find(item => item.ruleId === ruleId)
    const first = await calculate(makeRequest(testCase.additions), kernel)
    const second = await calculate(makeRequest(testCase.additions), kernel)
    assert.deepEqual(stripTiming(first), stripTiming(second), `${ruleId} 重复计算结果不一致`)
    assert.ok(
      first.diagnostics.some(line => line.includes('runMs=')),
      '诊断应保留内核计时信息'
    )
  }
  // 同一试剂以不同顺序加入 → 规范化后结果一致（除 id 中的投料顺序外）。
  const a = await calculate(
    makeRequest([
      ['hcl', 0.1],
      ['naoh', 0.05]
    ]),
    kernel
  )
  const b = await calculate(
    makeRequest([
      ['naoh', 0.05],
      ['hcl', 0.1]
    ]),
    kernel
  )
  assert.deepEqual(stripTiming(a).conditions, stripTiming(b).conditions)
  assert.deepEqual(stripTiming(a).quantities, stripTiming(b).quantities)
  assert.deepEqual(stripTiming(a).conservation, stripTiming(b).conservation)
  assert.equal(a.status, b.status)
})
