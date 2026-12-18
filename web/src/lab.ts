import { measures, reagent, reagents, tools, vessels, type Measure, type Tool, type Vessel } from './catalog.ts'
import { observe, type Phenomena } from './phenomena.ts'

export type Addition = {
  kind: 'pour' | 'drop'
  reagentId: string
  volumeMl: number
  molPerL: number | null
}
export function addition(kind: Addition['kind'], reagentId: string, params: Params): Addition {
  return {
    kind,
    reagentId,
    volumeMl: Number(params[kind]),
    molPerL: reagentId === 'h2o' ? null : Number(params.concentration)
  }
}

export type Action =
  | Addition
  | { kind: 'heat'; targetC: number }
  | { kind: 'stir' }
  | { kind: 'measure'; metric: Measure }
  | { kind: 'vessel'; vessel: Vessel }
  | { kind: 'note'; text: string }

export type Entry = Action & { at: number; preset?: boolean }
export type Experiment = {
  title: string
  entries: Entry[]
  guideId: string | null
  selected: string
  tool: Tool
  pressureBar: 1
  initialC: 25
  model: 'input-only-v1'
}
export type State = {
  vessel: Vessel
  volumeMl: number
  targetC: number
  additions: Addition[]
  phenomena: Phenomena
}

// All UI volumes are multiples of 0.01 mL. Keep the sum in integer units.
export function stateOf(experiment: Experiment): State {
  let vessel: Vessel = 'beaker'
  let targetC: number = experiment.initialC
  let hundredths = 0
  const additions: Addition[] = []
  for (const entry of experiment.entries) {
    if (entry.kind === 'vessel') vessel = entry.vessel
    if (entry.kind === 'heat') targetC = entry.targetC
    if (entry.kind === 'pour' || entry.kind === 'drop') {
      hundredths += Math.round(entry.volumeMl * 100)
      additions.push(entry)
    }
  }
  return { vessel, volumeMl: hundredths / 100, targetC, additions, phenomena: observe(experiment.entries) }
}

export function fresh(prefill = false): Experiment {
  return {
    title: '自由实验',
    selected: 'hcl',
    tool: 'pour',
    guideId: null,
    initialC: 25,
    pressureBar: 1,
    model: 'input-only-v1',
    entries: prefill
      ? [
          {
            kind: 'pour',
            reagentId: 'h2o',
            volumeMl: 100,
            molPerL: null,
            at: Date.now(),
            preset: true
          }
        ]
      : []
  }
}

function validNumber(value: number, min: number, max: number, precision: number) {
  return Number.isFinite(value) && value >= min && value <= max && Number(value.toFixed(precision)) === value
}

export function issue(action: Action, state: State): string | null {
  const { vessel, volumeMl } = state
  switch (action.kind) {
    case 'vessel':
      if (!Object.hasOwn(vessels, action.vessel)) return '请重新选择容器'
      if (vessels[action.vessel].capacityMl < volumeMl) return '新容器容量不足，请先重置实验台'
      break
    case 'pour':
    case 'drop': {
      const { reagentId, molPerL } = action
      if (!reagents.some(r => r.id === reagentId)) return '请重新选择试剂'
      if (reagentId === 'h2o' ? molPerL !== null : molPerL === null || !validNumber(molPerL, 0.001, 1, 3))
        return '请输入 0.001 至 1 mol/L 的浓度，最多三位小数'
      const max = action.kind === 'drop' ? 0.1 : 250
      if (!validNumber(action.volumeMl, 0.01, max, 2)) return '用量范围为 0.01 至 ' + max + ' mL，最多两位小数'
      const remaining = Number((vessels[vessel].capacityMl - volumeMl).toFixed(2))
      if (action.volumeMl > remaining)
        return remaining ? '容量不足，最多还能加入 ' + remaining + ' mL' : '容器已满，请更换容器或重置'
      break
    }
    case 'note':
      if (typeof action.text !== 'string' || !action.text.trim() || action.text.length > 500)
        return '请输入 1 至 500 字的笔记'
      break
    case 'heat':
    case 'measure':
    case 'stir':
      if (!volumeMl) return '请先向容器加入试剂'
      if (action.kind === 'heat' && !validNumber(action.targetC, 25, 90, 0)) return '请输入 25 至 90 之间的整数温度'
      if (action.kind === 'measure' && !measures.includes(action.metric)) return '请选择测量项目'
      break
    default:
      return '无法识别操作'
  }
  return null
}

export type Guide = {
  id: string
  title: string
  purpose: string
  steps: { label: string; action: Action }[]
}
const water: Addition = { kind: 'pour', reagentId: 'h2o', volumeMl: 50, molPerL: null }

export const guides: Guide[] = [
  {
    id: 'dilution',
    title: '溶液的稀释',
    purpose: '记录稀释前后的加液量，练习使用浓度测量工具。',
    steps: [
      {
        label: '加入 10 mL 氯化钠溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'nacl', volumeMl: 10, molPerL: 0.1 }
      },
      { label: '加入 50 mL 蒸馏水', action: water },
      { label: '搅拌溶液', action: { kind: 'stir' } },
      { label: '请求测量物质的量浓度', action: { kind: 'measure', metric: '物质的量浓度' } }
    ]
  },
  {
    id: 'acid-base',
    title: '酸碱中和',
    purpose: '逐滴加碱，观察中和反应的净离子式，记录两次 pH 测量请求。',
    steps: [
      { label: '加入 10 mL 盐酸（0.1 mol/L）', action: { kind: 'pour', reagentId: 'hcl', volumeMl: 10, molPerL: 0.1 } },
      { label: '请求测量初始 pH', action: { kind: 'measure', metric: 'pH' } },
      {
        label: '滴加 0.05 mL 氢氧化钠溶液（0.1 mol/L）',
        action: { kind: 'drop', reagentId: 'naoh', volumeMl: 0.05, molPerL: 0.1 }
      },
      { label: '搅拌溶液', action: { kind: 'stir' } },
      { label: '再次请求测量 pH', action: { kind: 'measure', metric: 'pH' } }
    ]
  },
  {
    id: 'precipitation',
    title: '沉淀反应',
    purpose: '混合两种盐溶液，观察白色沉淀和搅拌后的变化。',
    steps: [
      {
        label: '加入 20 mL 氯化钙溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'cacl2', volumeMl: 20, molPerL: 0.1 }
      },
      {
        label: '加入 10 mL 碳酸钠溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'na2co3', volumeMl: 10, molPerL: 0.1 }
      },
      { label: '搅拌溶液', action: { kind: 'stir' } },
      { label: '请求测量沉淀量', action: { kind: 'measure', metric: '沉淀量' } }
    ]
  },
  {
    id: 'copper',
    title: '蓝色沉淀',
    purpose: '观察硫酸铜溶液的颜色，加入碱后搅动杯中的沉淀。',
    steps: [
      {
        label: '加入 30 mL 硫酸铜溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'cuso4', volumeMl: 30, molPerL: 0.1 }
      },
      {
        label: '加入 60 mL 氢氧化钠溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'naoh', volumeMl: 60, molPerL: 0.1 }
      },
      { label: '在烧杯中划动搅拌，观察沉淀', action: { kind: 'stir' } }
    ]
  },
  {
    id: 'gas',
    title: '碳酸氢钠与酸',
    purpose: '观察杯中的二氧化碳气泡，查看净离子方程式。',
    steps: [
      {
        label: '加入 10 mL 盐酸溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'hcl', volumeMl: 10, molPerL: 0.1 }
      },
      {
        label: '加入 10 mL 碳酸氢钠溶液（0.1 mol/L）',
        action: { kind: 'pour', reagentId: 'nahco3', volumeMl: 10, molPerL: 0.1 }
      },
      { label: '搅拌溶液', action: { kind: 'stir' } },
      { label: '记录二氧化碳生成量测量请求', action: { kind: 'measure', metric: '气体量' } }
    ]
  }
]

export function nextStep(guide: Guide, entries: Entry[]) {
  let step = 0
  for (const entry of entries) {
    const expected = guide.steps[step]?.action
    if (!expected) break
    if (Object.entries(expected).every(([key, value]) => entry[key as keyof Entry] === value)) step++
  }
  return step
}

// Older, corrupt or modified local entries must not become valid readings.
export function validateExperiment(value: unknown): value is Experiment {
  if (!value || typeof value !== 'object') return false
  const e = value as Experiment
  if (
    e.model !== 'input-only-v1' ||
    e.pressureBar !== 1 ||
    e.initialC !== 25 ||
    typeof e.title !== 'string' ||
    !e.title.trim() ||
    e.title.length > 40 ||
    typeof e.tool !== 'string' ||
    !Object.hasOwn(tools, e.tool) ||
    !reagents.some(r => r.id === e.selected) ||
    !(e.guideId === null || guides.some(g => g.id === e.guideId)) ||
    !Array.isArray(e.entries)
  )
    return false
  const state = stateOf(fresh())
  for (const entry of e.entries) {
    if (
      !entry ||
      !Number.isSafeInteger(entry.at) ||
      entry.at < 0 ||
      entry.at > 8.64e15 ||
      (entry.preset !== undefined && typeof entry.preset !== 'boolean') ||
      issue(entry, state)
    )
      return false
    if (entry.kind === 'pour' || entry.kind === 'drop')
      state.volumeMl = Number((state.volumeMl + entry.volumeMl).toFixed(2))
    if (entry.kind === 'vessel') state.vessel = entry.vessel
  }
  return true
}

export function describe(entry: Entry) {
  switch (entry.kind) {
    case 'pour':
    case 'drop':
      return (entry.preset ? '预置' : tools[entry.kind]) + ' ' + entry.volumeMl + ' mL ' + reagent(entry.reagentId).name
    case 'stir':
      return '搅拌溶液'
    case 'heat':
      return '设定目标温度 ' + entry.targetC + ' °C'
    case 'measure':
      return '请求测量 ' + entry.metric
    case 'note':
      return '我的笔记'
    case 'vessel':
      return '换用 ' + vessels[entry.vessel].capacityMl + ' mL ' + vessels[entry.vessel].name
  }
}

export type Params = {
  pour: string
  drop: string
  concentration: string
  heat: string
  measure: Measure
}
export const defaults: Params = { pour: '10', drop: '0.05', concentration: '0.1', heat: '50', measure: 'pH' }

// Restore the last applied controls. Unsubmitted edits are local to the form.
export function resumeParams(exp: Experiment): Params {
  const params = { ...defaults }
  for (const entry of exp.entries) {
    if (entry.kind === 'heat') params.heat = String(entry.targetC)
    if (entry.kind === 'measure') params.measure = entry.metric
    if (entry.kind === 'pour' || entry.kind === 'drop') {
      if (!entry.preset) params[entry.kind] = String(entry.volumeMl)
      if (entry.molPerL !== null) params.concentration = String(entry.molPerL)
    }
  }
  return params
}
