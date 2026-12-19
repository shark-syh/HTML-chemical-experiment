// 实验台记录 → 阶段 2 计算请求（纯函数，可在 Node 与浏览器中复用）。
//
// 实验台只保存操作记录（mL、mol/L、°C）；阶段 2 的 calculate() 接收物质的量（mol）与水质量（kg）。
// 这里的换算是“实验台接入模型”的显式假设，不是 PHREEQC 的输出：
//   1. 同一试剂的多次加入先合并：n = Σ(c × V)，c 为 mol/L、V 为 mL；
//   2. 水的质量按全部加入液体体积折算：m(H₂O) ≈ V总(mL) × 1.00 g/mL（忽略溶质质量、密度与混合体积变化）；
//   3. 温度 T/K = t/°C + 273.15，压力沿用实验台声明的 1 bar；
//   4. 蒸馏水只计入水量，不作为溶质；未加入溶质时没有可计算的请求。
// 换算后的结果仍由 calculate() 决定 verified / estimated / no-reaction / outside-model，这里不生成任何结论。
import type { CalculationRequest } from './chemistry/types.ts'
import type { Measure } from './catalog.ts'
import type { CalculationResult, ResultQuantity, ResultStatus } from './domain/contracts.ts'
import type { Quantity } from './domain/units.ts'
import { stateOf, type Experiment } from './lab.ts'

export const BENCH_EXPERIMENT_ID = 'workbench'

/** 实验台接入模型时额外的输入假设；与 calculate() 返回的假设/限制一并展示。 */
export const BENCH_ASSUMPTIONS = [
  '实验台按 1.00 mL 液体 ≈ 1.00 g 水把加入体积折算成水的质量；忽略溶质质量、溶液密度差异与混合体积变化。这是接入模型时的估算假设，不是实验测量。',
  '实验台只把已列入定量规则表的溶质组合送入 PHREEQC；水（H₂O）只计入水量。温度不是 25 °C、只含未登记溶质等情形会由 calculate() 返回 outside-model，不输出数值。'
] as const

const MOL_PER_LITER_SCALE = 1000
const VOLUME_SCALE = 100
/** 1000（mmol/L 计数）× 100（0.01 mL 计数）= 100000；除以 1e8 得到 mol。 */
const AMOUNT_UNITS_PER_MOL = 100_000_000
/** 体积的 0.01 mL 计数 → kg 水（1 mL ≈ 1 g）：100（每 mL）× 1000（每 kg） = 1e5。 */
const WATER_UNITS_PER_KG = 100_000

/**
 * 将当前实验台记录映射为计算请求。
 * 只依赖会影响化学平衡的输入（加入量、浓度、总量、温度、压力）；搅拌、笔记、测量请求不触发新计算。
 * 没有任何溶质时返回 null（界面显示等待加入溶质，而不是伪造结果）。
 */
export function benchCalculationRequest(experiment: Experiment): CalculationRequest | null {
  const state = stateOf(experiment)
  let volumeHundredths = 0
  const amounts = new Map<string, number>()
  for (const entry of experiment.entries) {
    if (entry.kind !== 'pour' && entry.kind !== 'drop') continue
    const units = Math.round(entry.volumeMl * VOLUME_SCALE)
    volumeHundredths += units
    if (entry.reagentId === 'h2o' || entry.molPerL === null) continue
    const concentrationUnits = Math.round(entry.molPerL * MOL_PER_LITER_SCALE)
    amounts.set(entry.reagentId, (amounts.get(entry.reagentId) ?? 0) + concentrationUnits * units)
  }
  if (amounts.size === 0) return null
  const additions = [...amounts].map(([reagentId, units]) => ({
    reagentId,
    amount: { value: units / AMOUNT_UNITS_PER_MOL, unit: 'mol' } as Quantity<'mol'>
  }))
  return {
    experimentId: BENCH_EXPERIMENT_ID,
    additions,
    waterMass: { value: volumeHundredths / WATER_UNITS_PER_KG, unit: 'kg' },
    temperature: { value: state.targetC + 273.15, unit: 'K' },
    pressure: { value: experiment.pressureBar, unit: 'bar' }
  }
}

/** 仅用于界面 memo：相同化学输入（不含时间戳）得到相同键。 */
export function benchRequestKey(request: CalculationRequest | null): string | null {
  return request === null ? null : JSON.stringify(request)
}

export const RESULT_STATUS_LABEL: Record<ResultStatus, string> = {
  verified: '已核验 verified',
  estimated: '估算 estimated',
  'no-reaction': '未登记反应 no-reaction',
  'outside-model': '超出模型范围 outside-model',
  'invalid-input': '输入无效 invalid-input'
}

export function isQuantitativeResult(result: CalculationResult): boolean {
  return result.status === 'verified' || result.status === 'estimated'
}

function formatNumber(value: number): string {
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs >= 1e-3) return Number(value.toPrecision(4)).toString()
  return value.toExponential(2)
}

/** 把一个有数值的结果量格式化为界面文本（单位只在此处做显示格式化）。 */
export function formatResultQuantity(quantity: ResultQuantity): string {
  if (quantity.value === null) return '—'
  const value = quantity.value.value
  if (quantity.id === 'ph') return value.toFixed(2)
  const unit = quantity.unit ?? quantity.value.unit
  return unit === '1' ? formatNumber(value) : `${formatNumber(value)} ${unit}`
}

export type ReadingAvailability = 'value' | 'not-in-output' | 'unavailable'

export interface MetricReading {
  readonly text: string
  readonly detail: string
  readonly availability: ReadingAvailability
}

function unavailable(detail: string): MetricReading {
  return { text: '—', detail, availability: 'unavailable' }
}

const NON_QUANTITATIVE_DETAIL: Record<'no-reaction' | 'outside-model' | 'invalid-input', string> = {
  'no-reaction': '该组合没有登记定量规则（no-reaction 只说明未登记可观察反应），模型不报告读数。',
  'outside-model': '当前条件或组合超出本版定量模型边界，不报告读数、不估算外推。',
  'invalid-input': '输入无效，不报告读数。'
}

/**
 * 取最后一次测量工具选择的指标在当前定量结果中的读数。
 * 只有 verified / estimated 结果才有读数；无登记的定量输出时明确说明，不把“未输出”当作 0。
 */
export function readMetric(metric: Measure, result: CalculationResult | null): MetricReading {
  if (result === null) return unavailable('尚无当前状态的定量结果。')
  if (!isQuantitativeResult(result)) {
    return unavailable(NON_QUANTITATIVE_DETAIL[result.status as 'no-reaction' | 'outside-model' | 'invalid-input'])
  }
  if (metric === 'pH') {
    const ph = result.quantities.find(item => item.id === 'ph')
    if (!ph || ph.value === null) return unavailable('该结果没有 pH 输出。')
    const tolerance = ph.uncertainty.kind === 'tolerance' ? ` ± ${formatNumber(ph.uncertainty.tolerance.value)}` : ''
    return {
      text: `${formatResultQuantity(ph)}${tolerance}`,
      detail: '来自当前状态的 PHREEQC 平衡计算；容差是验收对照口径，不是实验测量误差。',
      availability: 'value'
    }
  }
  if (metric === '物质的量浓度') {
    return {
      text: '—',
      detail:
        '当前定量模型输出水相物质的量 n（mol）与 pH，不输出 mol/L 浓度或溶液体积；请查看下方定量结果中的水相 n，不能把 mol/kg 水当作 mol/L。',
      availability: 'not-in-output'
    }
  }
  if (metric === '沉淀量') {
    const solid = result.quantities.find(item => item.id.endsWith('-solid') && item.value !== null)
    if (!solid) {
      return {
        text: '—',
        detail: '该反应规则没有输出固相沉淀量；未登记不等于生成量为 0。',
        availability: 'not-in-output'
      }
    }
    return { text: formatResultQuantity(solid), detail: `${solid.label}：${solid.basis}`, availability: 'value' }
  }
  const gas = result.quantities.find(item => item.id === 'co2-gas' && item.value !== null)
  if (!gas) {
    return {
      text: '—',
      detail: '该反应规则没有输出气体量；未登记不等于生成量为 0。',
      availability: 'not-in-output'
    }
  }
  return { text: formatResultQuantity(gas), detail: `${gas.label}：${gas.basis}`, availability: 'value' }
}
