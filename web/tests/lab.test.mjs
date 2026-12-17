import test from 'node:test'
import assert from 'node:assert/strict'
import { searchCatalog } from '../src/catalog.ts'
import { resumeParams, fresh, guides, issue, nextStep, stateOf, validateExperiment } from '../src/lab.ts'

const drop = { at: 1, kind: 'drop', reagentId: 'hcl', molPerL: 0.1, volumeMl: 0.05 }
const empty = stateOf(fresh())

test('按名称、下标和普通数字检索，分类在搜索时保持有效', () => {
  for (const key of ['硫酸铜', 'CuSO₄', ' cu SO4 ']) {
    assert.deepEqual(searchCatalog('全部', key).map(r => r.id), ['cuso4'])
    assert.deepEqual(searchCatalog('酸', key), [])
  }
})

test('累计 400 滴恰好达到 20 mL，拒绝溢出及换入太小的容器', () => {
  const exp = fresh()
  exp.entries.push({kind:'vessel', vessel:'tube', at: 0}, ...Array(400).fill(drop))
  assert.ok(validateExperiment(exp))
  const state = stateOf(exp)
  assert.equal(state.volumeMl, 20)
  assert.match(issue(drop, state), /已满/)
  assert.match(issue({kind:'vessel', vessel:'tube'}, stateOf(fresh(true))), /容量不足/)
  exp.entries.push(drop)
  assert.equal(validateExperiment(exp), false)
})

test('拒绝空值、异常数值与超出界面精度的数据，蒸馏水不携带溶质浓度', () => {
  for (const volumeMl of [0, -1, 0.001, 0.11, NaN, Infinity, '0.1']) {
    assert.ok(issue({...drop, volumeMl}, empty))
  }
  for (const molPerL of [null, 0, -1, 1.01, 0.0234, NaN, Infinity]) {
    assert.ok(issue({...drop, molPerL}, empty))
  }
  assert.ok(issue({...drop, reagentId:'h2o'}, empty))
  assert.equal(issue({...drop, reagentId:'h2o', molPerL:null}, empty), null)
})

test('温度设定与测量请求不会改变物料记录或产生读数', () => {
  const exp = fresh(true)
  const action = {kind:'heat', targetC:50, at: 1}
  assert.ok(issue(action, empty))
  assert.ok(issue({...action, targetC:91}, stateOf(exp)))
  exp.entries.push(action, {kind:'measure', metric:'pH', at:2})
  assert.ok(validateExperiment(exp))
  assert.deepEqual(stateOf(exp), {...stateOf(fresh(true)), additions:[exp.entries[0]], targetC:50})
  exp.entries.splice(-2)
  assert.equal(stateOf(exp).targetC, 25)
})

test('所有引导都可以逐步完成，撤销后恢复到前一步，错误用量不会推进', () => {
  for (const guide of guides) {
    const exp = {...fresh(), guideId: guide.id}
    assert.equal(nextStep(guide,[{...guide.steps[0].action, volumeMl: 0.01}]), 0)
    for (const [i,step] of guide.steps.entries()) {
      assert.equal(nextStep(guide,exp.entries),i)
      assert.equal(issue(step.action, stateOf(exp)), null)
      exp.entries.push({...step.action, at: i}, {kind:'note', text:'记录', at:i})
      assert.ok(validateExperiment(exp))
    }
    assert.equal(nextStep(guide,exp.entries),guide.steps.length)
    exp.entries.splice(-2)
    assert.equal(nextStep(guide,exp.entries),guide.steps.length-1)
  }
})

test('无法识别的模型、试剂、容器和损坏的历史记录不会被恢复', () => {
  const exp = fresh(true)
  assert.ok(validateExperiment(JSON.parse(JSON.stringify(exp))))
  for (const bad of [null, {}, {...exp, model:'new'}, {...exp, selected:'absent'},
    {...exp, entries:[null]}, {...exp, entries:[{kind:'vessel', at:1, vessel:'missing'}]},
    {...exp, entries:[{...drop, reagentId:'missing'}]}, {...exp,entries:[{...drop,kind:'x'}]}]) {
    assert.equal(validateExperiment(bad), false)
  }
})

test('恢复最后一次执行的用量、浓度和测量选项，预置水量不会覆盖默认输入', () => {
  const exp = fresh(true)
  assert.equal(resumeParams(exp).pour,'10')
  exp.entries.push({...drop, volumeMl: 0.02, molPerL:0.125}, {kind:'measure',metric:'沉淀量',at:2})
  const restored = resumeParams(exp)
  assert.equal(restored.measure,'沉淀量')
  assert.equal(restored.drop,'0.02')
  assert.equal(restored.concentration,'0.125')
})
