import test from 'node:test'
import assert from 'node:assert/strict'

import { convert, formatQuantity, quantity, sumQuantities, UnitError, withinRange } from '../src/domain/units.ts'
import {
  auditConservation,
  mergeComposition,
  molarMassOf,
  parseFormula,
  sameComposition
} from '../src/domain/formula.ts'
import {
  checkMassAndChargeBalance,
  validateCalculationResult,
  validateExperimentRecord
} from '../src/domain/validate.ts'

const AG = [{ element: 'Ag', count: 1 }]
const CL = [{ element: 'Cl', count: 1 }]
const AGCL = [
  { element: 'Ag', count: 1 },
  { element: 'Cl', count: 1 }
]
const H2 = [{ element: 'H', count: 2 }]
const O2 = [{ element: 'O', count: 2 }]
const H2O = [
  { element: 'H', count: 2 },
  { element: 'O', count: 1 }
]
const CITATION = { sourceId: 'openstax-chemistry-2e', locator: 'Appendix H' }

function issueText(issues) {
  return issues.map(issue => `${issue.path}: ${issue.message}`).join('\n')
}

function hasIssue(issues, pattern) {
  return issues.some(issue => pattern.test(`${issue.path}: ${issue.message}`))
}

function balancedPrecipitationAudit() {
  return auditConservation(
    [
      { composition: AG, charge: 1, amount: quantity(0.001, 'mol') },
      { composition: CL, charge: -1, amount: quantity(0.001, 'mol') }
    ],
    [{ composition: AGCL, charge: 0, amount: quantity(0.001, 'mol') }]
  )
}

// ---------------------------------------------------------------------------
// 单位
// ---------------------------------------------------------------------------

test('单位换算：同类量纲、温度仿射与非法输入', () => {
  assert.deepEqual(convert(quantity(25, '°C'), 'K'), { value: 298.15, unit: 'K' })
  assert.deepEqual(convert(quantity(298.15, 'K'), '°C'), { value: 25, unit: '°C' })
  assert.deepEqual(convert(quantity(2.5, 'mmol'), 'mol'), { value: 0.0025, unit: 'mol' })
  assert.deepEqual(convert(quantity(250, 'mL'), 'L'), { value: 0.25, unit: 'L' })
  assert.deepEqual(convert(quantity(1, 'atm'), 'bar'), { value: 1.01325, unit: 'bar' })
  assert.deepEqual(convert(quantity(101325, 'Pa'), 'atm'), { value: 1, unit: 'atm' })
  assert.deepEqual(convert(quantity(1, 'L·atm/(mol·K)'), 'J/(mol·K)'), { value: 101.325, unit: 'J/(mol·K)' })
  assert.deepEqual(convert(quantity(1, 'kJ/mol'), 'J/mol'), { value: 1000, unit: 'J/mol' })
  assert.equal(formatQuantity(quantity(0.01, 'mol/L')), '0.01 mol/L')

  assert.throws(() => quantity(Number.NaN, 'mol'), UnitError)
  assert.throws(() => quantity(Number.POSITIVE_INFINITY, 'mol'), UnitError)
  // 浓度与质量摩尔浓度之间需要密度，不得静默换算；pH 也不能当作普通无量纲数。
  assert.throws(() => convert(quantity(0.1, 'mol/L'), 'mol/kgw'), UnitError)
  assert.throws(() => convert(quantity(0.1, 'mol/kgw'), 'mol/L'), UnitError)
  assert.throws(() => convert(quantity(7, 'pH'), '1'), UnitError)
  assert.throws(() => convert(quantity(1, 'mol'), 'g'), UnitError)
  assert.throws(() => convert(quantity(1, 'mol'), 'not-a-unit'), UnitError)
})

test('同量纲求和与范围判断', () => {
  assert.deepEqual(sumQuantities([quantity(0.5, 'mol'), quantity(500, 'mmol')], 'mol'), { value: 1, unit: 'mol' })
  assert.deepEqual(sumQuantities([], 'mol'), { value: 0, unit: 'mol' })

  const range = { min: quantity(298.15, 'K'), max: quantity(323.15, 'K') }
  assert.equal(withinRange(quantity(25, '°C'), range), true)
  assert.equal(withinRange(quantity(50, '°C'), range), true)
  assert.equal(withinRange(quantity(20, '°C'), range), false)
  assert.equal(withinRange(quantity(50.01, '°C'), range), false)
  assert.equal(withinRange(quantity(50, '°C'), range, false), false)
})

// ---------------------------------------------------------------------------
// 化学式、组成、摩尔质量
// ---------------------------------------------------------------------------

function compositionCounts(composition) {
  return Object.fromEntries(composition.map(item => [item.element, item.count]))
}

test('化学式解析：元素、下标与括号', () => {
  const sulfuric = parseFormula('H2SO4')
  assert.equal(sulfuric.ok, true)
  assert.deepEqual(compositionCounts(sulfuric.composition), { H: 2, S: 1, O: 4 })

  const calciumHydroxide = parseFormula('Ca(OH)2')
  assert.equal(calciumHydroxide.ok, true)
  assert.deepEqual(compositionCounts(calciumHydroxide.composition), { Ca: 1, O: 2, H: 2 })

  const copperHydroxide = parseFormula('Cu(OH)2')
  assert.equal(copperHydroxide.ok, true)
  assert.deepEqual(compositionCounts(copperHydroxide.composition), { Cu: 1, O: 2, H: 2 })

  const acetic = parseFormula('CH3COOH')
  assert.equal(acetic.ok, true)
  assert.deepEqual(compositionCounts(acetic.composition), { C: 2, H: 4, O: 2 })

  // 括号可嵌套
  const nested = parseFormula('Ca3(PO4)2')
  assert.equal(nested.ok, false, 'P 未登记原子量，应拒绝')

  for (const bad of ['', 'H2O)', 'Ca(OH2', 'H0', 'h2o', 'CH3OH2(', 'Xx2', 'H2O!']) {
    const parsed = parseFormula(bad)
    assert.equal(parsed.ok, false, `应拒绝非法化学式 ${JSON.stringify(bad)}`)
  }
})

test('组成合并、比较与摩尔质量', () => {
  const merged = mergeComposition([
    { composition: [{ element: 'Na', count: 1 }], coefficient: 2 },
    { composition: [{ element: 'O', count: 1 }], coefficient: 1 },
    { composition: [{ element: 'H', count: 1 }], coefficient: 2 }
  ])
  assert.deepEqual(compositionCounts(merged), { Na: 2, H: 2, O: 1 })

  assert.equal(
    sameComposition(H2O, [
      { element: 'O', count: 1 },
      { element: 'H', count: 2 }
    ]),
    true
  )
  assert.equal(sameComposition(H2O, H2), false)

  const weights = new Map([
    ['H', 1.008],
    ['O', 15.999]
  ])
  assert.equal(molarMassOf(H2O, weights), 1.008 * 2 + 15.999)
  assert.throws(() => molarMassOf(AG, weights), /缺少元素 Ag 的原子量/)
  assert.equal(molarMassOf([{ element: 'Na', count: 1 }], new Map([['Na', 22.99]])), 22.99)
})

// ---------------------------------------------------------------------------
// 守恒审计
// ---------------------------------------------------------------------------

test('原子守恒：配平反应通过，未配平反应失败', () => {
  const balanced = auditConservation(
    [
      { composition: H2, charge: 0, amount: quantity(2, 'mol') },
      { composition: O2, charge: 0, amount: quantity(1, 'mol') }
    ],
    [{ composition: H2O, charge: 0, amount: quantity(2, 'mol') }]
  )
  assert.equal(balanced.passes, true)
  assert.equal(balanced.elements.length, 2)
  const hydrogen = balanced.elements.find(entry => entry.element === 'H')
  assert.equal(hydrogen.before.value, 4)
  assert.equal(hydrogen.after.value, 4)
  assert.equal(hydrogen.passes, true)
  assert.equal(balanced.charge.before.value, 0)
  assert.equal(balanced.charge.after.value, 0)

  const unbalanced = auditConservation(
    [
      { composition: H2, charge: 0, amount: quantity(1, 'mol') },
      { composition: O2, charge: 0, amount: quantity(1, 'mol') }
    ],
    [{ composition: H2O, charge: 0, amount: quantity(1, 'mol') }]
  )
  assert.equal(unbalanced.passes, false)
  assert.equal(unbalanced.elements.find(entry => entry.element === 'O').passes, false)
  assert.equal(unbalanced.elements.find(entry => entry.element === 'H').passes, true)
})

test('电荷守恒：净离子反应通过，电荷不守恒失败', () => {
  const precipitation = balancedPrecipitationAudit()
  assert.equal(precipitation.passes, true)
  assert.equal(precipitation.charge.before.value, 0)
  assert.equal(precipitation.charge.after.value, 0)
  assert.ok(precipitation.elements.some(entry => entry.element === 'Ag'))
  assert.ok(precipitation.elements.some(entry => entry.element === 'Cl'))

  // 元素账目一致，但 Ag+ → Ag 的电荷不守恒
  const chargeOnly = auditConservation(
    [{ composition: AG, charge: 1, amount: quantity(0.001, 'mol') }],
    [{ composition: AG, charge: 0, amount: quantity(0.001, 'mol') }]
  )
  assert.equal(
    chargeOnly.elements.every(entry => entry.passes),
    true
  )
  assert.equal(chargeOnly.charge.passes, false)
  assert.equal(chargeOnly.passes, false)

  // 电荷守恒但元素不守恒：Ag+ + Cl- → Ag（少了 Cl）
  const elementOnly = auditConservation(
    [
      { composition: AG, charge: 1, amount: quantity(0.001, 'mol') },
      { composition: CL, charge: -1, amount: quantity(0.001, 'mol') }
    ],
    [{ composition: AG, charge: 0, amount: quantity(0.001, 'mol') }]
  )
  assert.equal(elementOnly.charge.passes, true)
  assert.equal(elementOnly.passes, false)

  const wrapper = checkMassAndChargeBalance(
    [{ composition: AG, charge: 1, amount: quantity(0.001, 'mol') }],
    [{ composition: AG, charge: 1, amount: quantity(0.001, 'mol') }]
  )
  assert.equal(wrapper.passes, true)
})

test('守恒审计容差与输入检查', () => {
  const within = auditConservation(
    [{ composition: AG, charge: 0, amount: quantity(1, 'mol') }],
    [{ composition: AG, charge: 0, amount: quantity(1.0000000005, 'mol') }],
    1e-9
  )
  assert.equal(within.passes, true)

  const outside = auditConservation(
    [{ composition: AG, charge: 0, amount: quantity(1, 'mol') }],
    [{ composition: AG, charge: 0, amount: quantity(1.0000000005, 'mol') }],
    1e-12
  )
  assert.equal(outside.passes, false)

  assert.throws(() => auditConservation([], [], -1), RangeError)
  assert.throws(() => auditConservation([], [], Number.NaN), RangeError)
})

// ---------------------------------------------------------------------------
// 计算结果状态规则
// ---------------------------------------------------------------------------

function baseVerifiedResult() {
  return {
    id: 'result-1',
    experimentId: 'experiment-1',
    createdAt: '2026-12-17T12:00:00.000Z',
    status: 'verified',
    summary: '示意：Ag+ 与 Cl- 按 1:1 生成 AgCl(s)。',
    model: {
      boundaryId: 'v1-dilute-aqueous',
      boundaryVersion: '0.1.0',
      engine: 'phreeqc',
      engineVersion: '3.8.6',
      dataVersion: '0.5.0'
    },
    conditions: {
      temperature: quantity(298.15, 'K'),
      pressure: quantity(1, 'bar'),
      waterMass: quantity(1, 'kg'),
      totals: [
        { speciesId: 'Ag+', amount: quantity(0.001, 'mol') },
        { speciesId: 'Cl-', amount: quantity(0.001, 'mol') }
      ]
    },
    quantities: [
      {
        id: 'agcl-amount',
        label: 'AgCl(s) 生成量',
        value: quantity(0.001, 'mol'),
        evidence: 'computed',
        uncertainty: { kind: 'tolerance', tolerance: quantity(0.0001, 'mol') },
        basis: '示意账目',
        citations: [CITATION]
      }
    ],
    conservation: balancedPrecipitationAudit(),
    assumptions: ['示意用理想配比'],
    limitations: ['仅用于校验器测试，不是真实实验结论'],
    confidence: null,
    citations: [CITATION],
    diagnostics: []
  }
}

test('结果规则：verified 必须守恒通过且全部为 computed 数值', () => {
  const valid = baseVerifiedResult()
  assert.deepEqual(validateCalculationResult(valid), [], issueText(validateCalculationResult(valid)))

  const missingAudit = baseVerifiedResult()
  missingAudit.conservation = null
  assert.ok(hasIssue(validateCalculationResult(missingAudit), /verified 结果必须附带守恒审计/))

  const failedAudit = baseVerifiedResult()
  failedAudit.conservation = auditConservation(
    [{ composition: AG, charge: 1, amount: quantity(0.001, 'mol') }],
    [{ composition: AG, charge: 0, amount: quantity(0.001, 'mol') }]
  )
  assert.ok(hasIssue(validateCalculationResult(failedAudit), / verified 结果/))
  assert.ok(hasIssue(validateCalculationResult(failedAudit), /不得伴随未通过|必须通过/))

  const estimatedQuantity = baseVerifiedResult()
  estimatedQuantity.quantities[0].evidence = 'estimated'
  assert.ok(hasIssue(validateCalculationResult(estimatedQuantity), /verified 结果只能包含 computed/))

  const noQuantities = baseVerifiedResult()
  noQuantities.quantities = []
  assert.ok(hasIssue(validateCalculationResult(noQuantities), /verified 结果必须至少给出一个输出量/))

  const noCitation = baseVerifiedResult()
  noCitation.citations = []
  assert.ok(hasIssue(validateCalculationResult(noCitation), /verified 结果必须给出规则\/数据来源/))

  const tampered = baseVerifiedResult()
  tampered.conservation.charge.passes = false
  assert.ok(hasIssue(validateCalculationResult(tampered), /charge\.passes=false 与电荷账目不符/))
})

test('结果规则：estimated 必须带估算标签、假设、边界与可信度', () => {
  const estimated = baseVerifiedResult()
  estimated.status = 'estimated'
  estimated.confidence = 'medium'
  estimated.quantities = [
    {
      id: 'extrapolated-ph',
      label: '外推 pH（估算）',
      value: quantity(5.7, 'pH'),
      evidence: 'estimated',
      uncertainty: { kind: 'not-quantified', note: '未做不确定度标定' },
      basis: '在已核验温度点之外外推',
      citations: [CITATION]
    }
  ]
  estimated.conservation = null
  assert.deepEqual(validateCalculationResult(estimated), [], issueText(validateCalculationResult(estimated)))

  const noConfidence = structuredClone(estimated)
  noConfidence.confidence = null
  assert.ok(hasIssue(validateCalculationResult(noConfidence), /estimated 结果必须给出可信度/))

  const noAssumptions = structuredClone(estimated)
  noAssumptions.assumptions = []
  assert.ok(hasIssue(validateCalculationResult(noAssumptions), /estimated 结果必须写明估算假设/))

  const noLimitations = structuredClone(estimated)
  noLimitations.limitations = []
  assert.ok(hasIssue(validateCalculationResult(noLimitations), /estimated 结果必须写明适用范围与限制/))

  const unlabeled = structuredClone(estimated)
  unlabeled.quantities[0].evidence = 'computed'
  assert.ok(hasIssue(validateCalculationResult(unlabeled), /至少含一个带 estimated 标签的数值/))

  const badConfidenceValue = structuredClone(estimated)
  badConfidenceValue.confidence = 'certain'
  assert.ok(hasIssue(validateCalculationResult(badConfidenceValue), /可信度 high\/medium\/low/))

  // 估算结果若附带守恒审计且不通过，不得成立
  const failedConservation = structuredClone(estimated)
  failedConservation.conservation = auditConservation(
    [{ composition: AG, charge: 1, amount: quantity(0.001, 'mol') }],
    [{ composition: AG, charge: 0, amount: quantity(0.001, 'mol') }]
  )
  assert.ok(hasIssue(validateCalculationResult(failedConservation), /estimated 结果不得伴随未通过的守恒审计/))
})

test('结果规则：no-reaction 不得夹带估算数值，且须说明范围/来源', () => {
  const noReaction = baseVerifiedResult()
  noReaction.status = 'no-reaction'
  noReaction.quantities = []
  noReaction.conservation = null
  noReaction.confidence = null
  noReaction.assumptions = ['本判定只覆盖已审核的定性规则范围']
  noReaction.limitations = ['不覆盖未登记物质']
  assert.deepEqual(validateCalculationResult(noReaction), [], issueText(validateCalculationResult(noReaction)))

  const withEstimated = baseVerifiedResult()
  withEstimated.status = 'no-reaction'
  withEstimated.quantities[0].evidence = 'estimated'
  withEstimated.confidence = 'low'
  assert.ok(hasIssue(validateCalculationResult(withEstimated), /no-reaction 结果不得包含 estimated 数值/))

  const noExplanation = structuredClone(noReaction)
  noExplanation.assumptions = []
  noExplanation.limitations = []
  assert.ok(hasIssue(validateCalculationResult(noExplanation), /no-reaction 结论必须说明适用范围或假设/))

  const noCitations = structuredClone(noReaction)
  noCitations.citations = []
  assert.ok(hasIssue(validateCalculationResult(noCitations), /no-reaction 结论必须给出规则来源/))

  const failedAudit = structuredClone(noReaction)
  failedAudit.conservation = auditConservation(
    [{ composition: H2, charge: 0, amount: quantity(1, 'mol') }],
    [{ composition: H2O, charge: 0, amount: quantity(1, 'mol') }]
  )
  assert.ok(hasIssue(validateCalculationResult(failedAudit), /no-reaction 结果不得伴随未通过的守恒审计/))
})

test('结果规则：outside-model 与 invalid-input 不得输出定量数值', () => {
  for (const status of ['outside-model', 'invalid-input']) {
    const blocked = baseVerifiedResult()
    blocked.status = status
    blocked.confidence = null
    blocked.conservation = null
    blocked.assumptions = []
    blocked.citations = []
    blocked.quantities = [
      {
        id: 'not-computed',
        label: '未计算',
        value: null,
        evidence: 'unavailable',
        uncertainty: { kind: 'not-quantified', note: '超出模型边界，未计算' },
        basis: status === 'outside-model' ? '物质或条件超出模型边界' : '输入不满足模型前提',
        citations: []
      }
    ]
    blocked.limitations = ['本结果不提供任何定量预测']
    assert.deepEqual(
      validateCalculationResult(blocked),
      [],
      `${status}: ${issueText(validateCalculationResult(blocked))}`
    )

    const withNumber = structuredClone(blocked)
    withNumber.quantities = [
      {
        id: 'fake',
        label: '伪造数值',
        value: quantity(5.6, 'pH'),
        evidence: 'computed',
        uncertainty: { kind: 'tolerance', tolerance: quantity(0.1, 'pH') },
        basis: '不应出现',
        citations: [CITATION]
      }
    ]
    assert.ok(hasIssue(validateCalculationResult(withNumber), new RegExp(`${status} 结果不得输出定量数值`)))

    const withConfidence = structuredClone(blocked)
    withConfidence.confidence = 'low'
    assert.ok(hasIssue(validateCalculationResult(withConfidence), new RegExp(`${status} 结果不能给出可信度`)))

    const noLimitations = structuredClone(blocked)
    noLimitations.limitations = []
    assert.ok(hasIssue(validateCalculationResult(noLimitations), new RegExp(`${status} 结果必须写明原因/边界`)))
  }
})

test('结果规则：数值、证据标签与不确定性必须自洽', () => {
  const unavailableWithValue = baseVerifiedResult()
  unavailableWithValue.status = 'outside-model'
  unavailableWithValue.conservation = null
  unavailableWithValue.limitations = ['超出边界']
  unavailableWithValue.quantities = [
    {
      id: 'x',
      label: 'x',
      value: quantity(1, 'mol'),
      evidence: 'unavailable',
      uncertainty: { kind: 'not-quantified', note: '无值' },
      basis: '无',
      citations: []
    }
  ]
  assert.ok(hasIssue(validateCalculationResult(unavailableWithValue), /evidence 为 unavailable 时 value 必须为 null/))

  const computedWithoutValue = baseVerifiedResult()
  computedWithoutValue.quantities[0].value = null
  assert.ok(hasIssue(validateCalculationResult(computedWithoutValue), /value 为 null 时 evidence 必须是 unavailable/))

  const nullValueButTolerance = baseVerifiedResult()
  nullValueButTolerance.status = 'outside-model'
  nullValueButTolerance.conservation = null
  nullValueButTolerance.quantities[0].value = null
  nullValueButTolerance.quantities[0].evidence = 'unavailable'
  nullValueButTolerance.quantities[0].uncertainty = { kind: 'tolerance', tolerance: quantity(0.1, 'mol') }
  nullValueButTolerance.limitations = ['超出边界']
  assert.ok(hasIssue(validateCalculationResult(nullValueButTolerance), /uncertainty 必须是带说明的 not-quantified/))

  const incompatibleTolerance = baseVerifiedResult()
  incompatibleTolerance.quantities[0].uncertainty = { kind: 'tolerance', tolerance: quantity(0.1, 'pH') }
  // pH 容差不能用于 mol 量：应报单位不兼容
  assert.ok(hasIssue(validateCalculationResult(incompatibleTolerance), /单位无法换算|单位不兼容/))

  const invertedInterval = baseVerifiedResult()
  invertedInterval.quantities[0].uncertainty = {
    kind: 'interval',
    min: quantity(0.002, 'mol'),
    max: quantity(0.001, 'mol')
  }
  assert.ok(hasIssue(validateCalculationResult(invertedInterval), /不确定性区间下界大于上界/))

  const missingBasis = baseVerifiedResult()
  missingBasis.quantities[0].basis = '  '
  assert.ok(hasIssue(validateCalculationResult(missingBasis), /输出量缺少依据 basis/))

  const duplicateQuantity = baseVerifiedResult()
  duplicateQuantity.quantities.push({ ...structuredClone(duplicateQuantity.quantities[0]) })
  assert.ok(hasIssue(validateCalculationResult(duplicateQuantity), /输出量 id 重复/))
})

// ---------------------------------------------------------------------------
// 实验记录
// ---------------------------------------------------------------------------

const RECORD_REGISTRY = {
  reagents: [
    {
      id: 'hcl',
      kind: 'aqueous-solution',
      concentrationRange: { min: quantity(0.1, 'mol/L'), max: quantity(1, 'mol/L') }
    },
    { id: 'h2o', kind: 'solvent', concentrationRange: null }
  ]
}

function baseRecord() {
  return {
    schemaVersion: 1,
    id: 'exp-1',
    title: '盐酸稀释',
    guideId: 'dilution',
    createdAt: '2026-12-17T12:00:00.000Z',
    vessel: { id: 'beaker', kind: 'beaker', capacity: quantity(250, 'mL') },
    initialTemperature: quantity(25, '°C'),
    ambientPressure: quantity(1, 'bar'),
    operations: [
      {
        id: 'op-1',
        kind: 'pour',
        vesselId: 'beaker',
        reagentId: 'hcl',
        volume: quantity(50, 'mL'),
        concentration: quantity(0.1, 'mol/L'),
        temperature: quantity(25, '°C')
      },
      {
        id: 'op-2',
        kind: 'pour',
        vesselId: 'beaker',
        reagentId: 'h2o',
        volume: quantity(100, 'mL'),
        concentration: null,
        temperature: quantity(25, '°C')
      },
      { id: 'op-3', kind: 'heat', vesselId: 'beaker', targetTemperature: quantity(60, '°C') },
      { id: 'op-4', kind: 'stir', vesselId: 'beaker', durationSeconds: 30 },
      { id: 'op-5', kind: 'measure', vesselId: 'beaker', target: 'pH' }
    ],
    notes: []
  }
}

test('实验记录：合法操作序列通过，输入越界与未知引用被拒绝', () => {
  const valid = baseRecord()
  assert.deepEqual(
    validateExperimentRecord(valid, RECORD_REGISTRY),
    [],
    issueText(validateExperimentRecord(valid, RECORD_REGISTRY))
  )

  const unknownReagent = baseRecord()
  unknownReagent.operations[0].reagentId = 'hno3'
  assert.ok(hasIssue(validateExperimentRecord(unknownReagent, RECORD_REGISTRY), /未登记的试剂 hno3/))

  const tooMuch = baseRecord()
  tooMuch.operations[0].volume = quantity(300, 'mL')
  assert.ok(hasIssue(validateExperimentRecord(tooMuch, RECORD_REGISTRY), /超过容器容量/))

  const tooHot = baseRecord()
  tooHot.operations[2].targetTemperature = quantity(120, '°C')
  assert.ok(hasIssue(validateExperimentRecord(tooHot, RECORD_REGISTRY), /加热目标温度必须在 273\.15–373\.15 K/))

  const tooConcentrated = baseRecord()
  tooConcentrated.operations[0].concentration = quantity(2, 'mol/L')
  assert.ok(hasIssue(validateExperimentRecord(tooConcentrated, RECORD_REGISTRY), /超出试剂 hcl 的可选用范围/))

  const solventWithConcentration = baseRecord()
  solventWithConcentration.operations[1].concentration = quantity(0.1, 'mol/L')
  assert.ok(hasIssue(validateExperimentRecord(solventWithConcentration, RECORD_REGISTRY), /纯溶剂不应带浓度/))

  const duplicateOperation = baseRecord()
  duplicateOperation.operations[1].id = 'op-1'
  assert.ok(hasIssue(validateExperimentRecord(duplicateOperation, RECORD_REGISTRY), /操作 id 重复/))

  const badMeasure = baseRecord()
  badMeasure.operations[4].target = 'colour'
  assert.ok(hasIssue(validateExperimentRecord(badMeasure, RECORD_REGISTRY), /未知测量目标/))

  const negativeVolume = baseRecord()
  negativeVolume.operations[0].volume = quantity(0, 'mL')
  assert.ok(hasIssue(validateExperimentRecord(negativeVolume, RECORD_REGISTRY), /数值必须为正/))

  const emptyOperations = baseRecord()
  emptyOperations.operations = []
  assert.ok(hasIssue(validateExperimentRecord(emptyOperations, RECORD_REGISTRY), /至少包含一个操作/))

  const coldStart = baseRecord()
  coldStart.initialTemperature = quantity(200, 'K')
  assert.ok(hasIssue(validateExperimentRecord(coldStart, RECORD_REGISTRY), /初始温度必须在 273\.15–373\.15 K/))
})
