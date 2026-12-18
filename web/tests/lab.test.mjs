import test from 'node:test'
import assert from 'node:assert/strict'
import { searchCatalog } from '../src/catalog.ts'
import { resumeParams, fresh, guides, issue, nextStep, stateOf, validateExperiment } from '../src/lab.ts'
import { carbonateBalance, newEffect, observe, reactionRules } from '../src/phenomena.ts'

const drop = { at: 1, kind: 'drop', reagentId: 'hcl', molPerL: 0.1, volumeMl: 0.05 }
const empty = stateOf(fresh())

test('按名称、下标和普通数字检索，分类在搜索时保持有效', () => {
  for (const key of ['硫酸铜', 'CuSO₄', ' cu SO4 ']) {
    assert.deepEqual(
      searchCatalog('全部', key).map(r => r.id),
      ['cuso4']
    )
    assert.deepEqual(searchCatalog('酸', key), [])
  }
})

test('累计 400 滴恰好达到 20 mL，拒绝溢出及换入太小的容器', () => {
  const exp = fresh()
  exp.entries.push({ kind: 'vessel', vessel: 'tube', at: 0 }, ...Array(400).fill(drop))
  assert.ok(validateExperiment(exp))
  const state = stateOf(exp)
  assert.equal(state.volumeMl, 20)
  assert.match(issue(drop, state), /已满/)
  assert.match(issue({ kind: 'vessel', vessel: 'tube' }, stateOf(fresh(true))), /容量不足/)
  exp.entries.push(drop)
  assert.equal(validateExperiment(exp), false)
})

test('拒绝空值、异常数值与超出界面精度的数据，蒸馏水不携带溶质浓度', () => {
  for (const volumeMl of [0, -1, 0.001, 0.11, NaN, Infinity, '0.1']) {
    assert.ok(issue({ ...drop, volumeMl }, empty))
  }
  for (const molPerL of [null, 0, -1, 1.01, 0.0234, NaN, Infinity]) {
    assert.ok(issue({ ...drop, molPerL }, empty))
  }
  assert.ok(issue({ ...drop, reagentId: 'h2o' }, empty))
  assert.equal(issue({ ...drop, reagentId: 'h2o', molPerL: null }, empty), null)
})

test('温度设定与测量请求不会改变物料记录或产生读数', () => {
  const exp = fresh(true)
  const action = { kind: 'heat', targetC: 50, at: 1 }
  assert.ok(issue(action, empty))
  assert.ok(issue({ ...action, targetC: 91 }, stateOf(exp)))
  exp.entries.push(action, { kind: 'measure', metric: 'pH', at: 2 })
  assert.ok(validateExperiment(exp))
  const warmed = stateOf(exp)
  assert.equal(warmed.volumeMl, 100)
  assert.equal(warmed.targetC, 50)
  assert.equal(warmed.phenomena.effect, undefined)
  assert.equal(warmed.phenomena.status, 'outside-range')
  exp.entries.splice(-2)
  assert.equal(stateOf(exp).targetC, 25)
})

test('所有引导都可以逐步完成，撤销后恢复到前一步，错误用量不会推进', () => {
  for (const guide of guides) {
    const exp = { ...fresh(), guideId: guide.id }
    assert.equal(nextStep(guide, [{ ...guide.steps[0].action, volumeMl: 0.01 }]), 0)
    for (const [i, step] of guide.steps.entries()) {
      assert.equal(nextStep(guide, exp.entries), i)
      assert.equal(issue(step.action, stateOf(exp)), null)
      exp.entries.push({ ...step.action, at: i }, { kind: 'note', text: '记录', at: i })
      assert.ok(validateExperiment(exp))
    }
    assert.equal(nextStep(guide, exp.entries), guide.steps.length)
    exp.entries.splice(-2)
    assert.equal(nextStep(guide, exp.entries), guide.steps.length - 1)
  }
})

test('无法识别的模型、试剂、容器和损坏的历史记录不会被恢复', () => {
  const exp = fresh(true)
  assert.ok(validateExperiment(JSON.parse(JSON.stringify(exp))))
  for (const bad of [
    null,
    {},
    { ...exp, model: 'new' },
    { ...exp, selected: 'absent' },
    { ...exp, entries: [null] },
    { ...exp, entries: [{ kind: 'vessel', at: 1, vessel: 'missing' }] },
    { ...exp, entries: [{ ...drop, reagentId: 'missing' }] },
    { ...exp, entries: [{ ...drop, kind: 'x' }] }
  ]) {
    assert.equal(validateExperiment(bad), false)
  }
})

test('恢复最后一次执行的用量、浓度和测量选项，预置水量不会覆盖默认输入', () => {
  const exp = fresh(true)
  assert.equal(resumeParams(exp).pour, '10')
  exp.entries.push({ ...drop, volumeMl: 0.02, molPerL: 0.125 }, { kind: 'measure', metric: '沉淀量', at: 2 })
  const restored = resumeParams(exp)
  assert.equal(restored.measure, '沉淀量')
  assert.equal(restored.drop, '0.02')
  assert.equal(restored.concentration, '0.125')
})

function dose(reagentId, volumeMl = 10, molPerL = 0.1, at = 1) {
  return { kind: 'pour', reagentId, volumeMl, molPerL, at }
}

test('不同试剂组合匹配对应的现象和净离子方程式', () => {
  const cases = [
    {
      entries: [dose('agno3'), dose('nacl')],
      id: 'silver-chloride',
      kind: 'precipitate',
      equation: 'Ag⁺ + Cl⁻ → AgCl(s)↓'
    },
    {
      entries: [dose('cuso4'), dose('naoh', 20)],
      id: 'copper-hydroxide',
      kind: 'precipitate',
      equation: 'Cu²⁺ + 2OH⁻ → Cu(OH)₂(s)↓'
    },
    {
      entries: [dose('cacl2'), dose('na2co3')],
      id: 'calcium-carbonate',
      kind: 'precipitate',
      equation: 'Ca²⁺ + CO₃²⁻ → CaCO₃(s)↓'
    },
    {
      entries: [dose('hcl'), dose('nahco3')],
      id: 'acid-bicarbonate',
      kind: 'gas',
      equation: 'H⁺ + HCO₃⁻ → CO₂(g)↑ + H₂O(l)'
    },
    {
      entries: [dose('hcl', 20), dose('na2co3')],
      id: 'acid-carbonate',
      kind: 'gas',
      equation: '2H⁺ + CO₃²⁻ → CO₂(g)↑ + H₂O(l)'
    },
    { entries: [dose('hcl'), dose('naoh')], id: 'acid-base', kind: 'neutralization', equation: 'H⁺ + OH⁻ → H₂O(l)' }
  ]
  assert.equal(reactionRules.length, 6)
  for (const sample of cases) {
    const found = observe(sample.entries).effect
    assert.equal(found?.id, sample.id)
    assert.equal(found.kind, sample.kind)
    assert.equal(found.equation, sample.equation)
    assert.ok(found.extentMol >= 0.00005)
  }
})

test('量少、过浓、过热及相互竞争的路径不绘制确定现象', () => {
  const tiny = observe([dose('hcl', 0.1), dose('nahco3', 0.1)])
  assert.equal(tiny.effect, undefined)
  assert.equal(tiny.status, 'outside-range')
  const strong = observe([dose('hcl', 10, 0.2), dose('nahco3')])
  assert.equal(strong.effect, undefined)
  assert.equal(strong.status, 'outside-range')
  const hot = observe([dose('hcl'), { kind: 'heat', targetC: 50, at: 2 }, dose('nahco3')])
  assert.equal(hot.effect, undefined)
  assert.equal(hot.status, 'outside-range')
  const competition = observe([dose('hcl'), dose('cacl2'), dose('na2co3')])
  assert.equal(competition.effect, undefined)
  assert.equal(competition.status, 'unknown')
})

test('撤销或回放操作时可从历史记录重现或移除烧杯中的现象', () => {
  const acid = dose('hcl')
  const bicarbonate = dose('nahco3', 10, 0.1, 2)
  assert.equal(observe([acid, bicarbonate]).effect.id, 'acid-bicarbonate')
  assert.equal(observe([acid]).effect, undefined)
  const mixture = dose('cuso4')
  assert.equal(observe([mixture]).solutionColor, 'copper-blue')
  assert.equal(observe([mixture, dose('naoh', 20)]).effect.id, 'copper-hydroxide')
})

// Independent elemental compositions for every species in the displayed equations.
const species = {
  'Ag⁺': { Ag: 1, charge: 1 },
  'Cl⁻': { Cl: 1, charge: -1 },
  AgCl: { Ag: 1, Cl: 1 },
  'Cu²⁺': { Cu: 1, charge: 2 },
  'OH⁻': { O: 1, H: 1, charge: -1 },
  'Cu(OH)₂': { Cu: 1, O: 2, H: 2 },
  'Ca²⁺': { Ca: 1, charge: 2 },
  'CO₃²⁻': { C: 1, O: 3, charge: -2 },
  'CaCO₃': { Ca: 1, C: 1, O: 3 },
  'H⁺': { H: 1, charge: 1 },
  'HCO₃⁻': { H: 1, C: 1, O: 3, charge: -1 },
  'H₂O': { H: 2, O: 1 },
  'CO₂': { C: 1, O: 2 }
}

function totals(side) {
  const result = { charge: 0 }
  for (const term of side.split(' + ')) {
    const [, coefficient, ion] = term.replace(/\([slg]\)[↑↓]?$/, '').match(/^(\d*)(.+)$/u)
    assert.ok(Object.hasOwn(species, ion), ion)
    for (const [element, count] of Object.entries(species[ion])) {
      result[element] = (result[element] ?? 0) + count * Number(coefficient || 1)
    }
  }
  return result
}

test('逐个加总所有净离子式两侧的原子和电荷，包含碳酸根第一次质子化', () => {
  const first = observe([dose('na2co3'), dose('hcl', 1)]).effect
  for (const rule of [...reactionRules, first]) {
    const sides = rule.equation.split(' → ')
    assert.equal(sides.length, 2)
    assert.deepEqual(totals(sides[0]), totals(sides[1]), rule.equation)
    assert.ok(rule.sources.length > 0)
  }
})

test('每个反应物分别限量，原液用量可换算到同一个计量基准', () => {
  for (const rule of reactionRules) {
    const pair = Object.entries(rule.reactants)
    for (const limit of [0, 1]) {
      const entries = pair.map(([id, n], index) => dose(id, (index === limit ? 4 : 10) * n))
      const { effect } = observe(entries)
      assert.equal(effect.id, rule.id)
      assert.ok(Math.abs(effect.extentMol - 0.0004) < 1e-12, rule.id)
    }
  }
  const copper = [dose('cuso4', 10), dose('naoh', 10)]
  assert.equal(observe(copper).solutionColor, 'copper-blue')
  assert.equal(observe([...copper, dose('naoh', 10)]).solutionColor, 'clear')
  assert.equal(observe([dose('cuso4', 10, 0.02)]).solutionColor, 'clear')
})

test('碳酸钠逐步加酸按两阶段分配，反向加料按酸余量处理', () => {
  const base = dose('na2co3')
  const acid = dose('hcl')
  const first = observe([base, acid])
  assert.equal(first.effect.kind, 'protonation')
  assert.equal(observe([base, drop]).effect.kind, 'protonation')
  assert.equal(observe([acid, base]).effect.extentMol, 0.0005)
  const partial = observe([base, acid, dose('hcl', 2)])
  assert.ok(Math.abs(partial.effect.extentMol - 0.0002) < 1e-12)
  assert.equal(newEffect(first, partial), 'gas')
  const entries = []
  let carbon = 0,
    protons = 0
  for (const entry of [base, drop, acid, base, acid, dose('hcl', 30), base, base, acid, acid]) {
    entries.push(entry)
    const amount = (entry.molPerL * entry.volumeMl) / 1000
    if (entry.reagentId === 'hcl') protons += amount
    else carbon += amount
    const pool = carbonateBalance(entries)
    assert.ok(Object.values(pool).every(value => value >= 0))
    assert.ok(Math.abs(carbon - pool.carbonate - pool.bicarbonate - pool.gas) < 1e-12)
    assert.ok(Math.abs(protons - pool.acid - pool.bicarbonate - 2 * pool.gas) < 1e-12)
  }
})

test('一滴一滴累计到演示门槛，过量试剂、加水与记录不重复触发气泡', () => {
  const entries = [dose('nahco3', 0.5), ...Array(9).fill(drop)]
  assert.equal(observe(entries).effect, undefined)
  const gas = observe([...entries, drop])
  assert.equal(newEffect(observe(entries), gas), 'gas')
  for (const extra of [drop, dose('h2o', 10, null), { kind: 'stir' }, { kind: 'note' }, { kind: 'measure' }]) {
    assert.equal(newEffect(gas, observe([...entries, drop, extra])), undefined)
  }
})

test('加入未覆盖的第三种溶质、温度回调或浓度平均后也不能保留错误的沉淀', () => {
  const initial = [dose('cacl2'), dose('na2co3')]
  for (const change of [
    [dose('hcl')],
    [dose('kcl')],
    [dose('cacl2', 10, 0.13), dose('cacl2', 10, 0.07)],
    [
      { kind: 'heat', targetC: 60 },
      { kind: 'heat', targetC: 25 }
    ]
  ]) {
    assert.equal(observe([...initial, ...change]).effect, undefined)
  }
  assert.equal(observe([dose('cuso4'), dose('hac')]).solutionColor, 'clear')
  assert.equal(observe([dose('cuso4'), dose('hac')]).status, 'unknown')
  assert.equal(observe([dose('cacl2', 10, 0.08), dose('na2co3', 10, 0.12)]).effect.kind, 'precipitate')
})
