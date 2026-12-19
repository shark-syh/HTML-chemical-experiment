// 本机存档回归测试：阶段 3 的保存流程会把当时的计算快照一并写入。
// 这里用最小 localStorage 替身检查读取/写入校验，防止边界版本号等字段类型写错
// 导致保存成功后列表读取失败（刷新后提示无法读取本机存档）。
import assert from 'node:assert/strict'
import test from 'node:test'

import { fresh } from '../src/lab.ts'
import { listSnapshots, saveSnapshot } from '../src/storage.ts'

function installLocalStorage() {
  const data = new Map()
  globalThis.localStorage = {
    getItem(key) {
      return data.has(key) ? data.get(key) : null
    },
    setItem(key, value) {
      data.set(key, String(value))
    },
    removeItem(key) {
      data.delete(key)
    },
    clear() {
      data.clear()
    }
  }
  return data
}

// 只覆盖 isStoredCalculation 读取的字段；完整计算契约由 chemistry.test.mjs 验证。
const CALCULATION = {
  id: 'calc-stage3-storage-test',
  status: 'verified',
  summary: '已核验：强酸与强碱中和（测试替身）',
  model: {
    boundaryId: 'v1-equilibrium-0.7.0',
    boundaryVersion: '0.7.0'
  }
}

test('保存带计算结果的快照后，列表读取不会因边界版本号是字符串而失败', () => {
  installLocalStorage()
  const experiment = fresh(true)
  assert.equal(saveSnapshot(experiment, CALCULATION), true)
  const items = listSnapshots()
  assert.ok(Array.isArray(items), '保存后应能读回存档列表')
  assert.equal(items.length, 1)
  assert.equal(items[0].experiment.title, experiment.title)
  assert.equal(items[0].calculation?.model.boundaryVersion, '0.7.0')
})

test('无计算结果时不写入 calculation 字段，旧格式仍可读取', () => {
  installLocalStorage()
  assert.equal(saveSnapshot(fresh(true)), true)
  const items = listSnapshots()
  assert.ok(Array.isArray(items))
  assert.equal(Object.hasOwn(items[0], 'calculation'), false)
})

test('边界版本号不是字符串的损坏计算快照会被识别为不可读', () => {
  const data = installLocalStorage()
  saveSnapshot(fresh(true), CALCULATION)
  const raw = JSON.parse(data.get('chemistry.notebook.v1'))
  raw[0].calculation.model.boundaryVersion = 0.7
  data.set('chemistry.notebook.v1', JSON.stringify(raw))
  assert.equal(listSnapshots(), null)
})

test('已有存档损坏时保存不会覆盖原数据', () => {
  const data = installLocalStorage()
  data.set('chemistry.notebook.v1', '{broken')
  assert.equal(saveSnapshot(fresh(true), CALCULATION), false)
  assert.equal(data.get('chemistry.notebook.v1'), '{broken')
})
