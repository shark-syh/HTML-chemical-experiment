/**
 * 带单位的量（Quantity）。
 *
 * 数据层内部一律使用 `canonicalUnits` 中列出的单位保存数值：
 * - 物质的量：mol；质量：g；体积：L；温度：K；压力：bar；
 * - 物质的量浓度：mol/L；质量摩尔浓度：mol/kgw；摩尔质量：g/mol；
 * - 摩尔气体常数 / 摩尔热容：J/(mol·K)；摩尔能量：kJ/mol；亨利常数：mol/(kgw·atm)。
 *
 * 界面显示时才换算为 mL、°C、atm 等更熟悉的单位。换算只允许同一量纲之间进行；
 * 例如 mol/L 与 mol/kgw 需要溶液密度才能互换，本层不做这种隐含假设，直接报错。
 * 带 `°C` 的换算按仿射关系（K = °C + 273.15）处理，其余均为比例换算。
 */

export const CANONICAL_UNITS = [
  '1',
  'pH',
  'mol',
  'g',
  'L',
  'K',
  'bar',
  'mol/L',
  'mol/kgw',
  'g/mol',
  'J/(mol·K)',
  'kJ/mol',
  'mol/(kgw·atm)'
] as const

export type CanonicalUnit = (typeof CANONICAL_UNITS)[number]

/** 数据层与换算函数接受的单位。非 canonical 单位只用于来源值、输入与显示。 */
export type Unit = CanonicalUnit | 'mmol' | 'kg' | 'mL' | '°C' | 'atm' | 'Pa' | 'kPa' | 'J/mol' | 'L·atm/(mol·K)'

export interface Quantity<U extends Unit = Unit> {
  readonly value: number
  readonly unit: U
}

export interface QuantityRange<U extends Unit = Unit> {
  readonly min: Quantity<U>
  readonly max: Quantity<U>
}

type Dimension =
  | 'dimensionless'
  | 'pH'
  | 'amount'
  | 'mass'
  | 'volume'
  | 'temperature'
  | 'pressure'
  | 'amount-concentration'
  | 'molality'
  | 'molar-mass'
  | 'molar-heat-capacity'
  | 'molar-energy'
  | 'henry-solubility'

interface UnitSpec {
  readonly dimension: Dimension
  /** 换算到该量纲基准单位的比例因子：base = value * factor + offset。 */
  readonly factor: number
  /** 仅温度使用：基准单位为 K。 */
  readonly offset?: number
}

const UNIT_SPECS: Record<Unit, UnitSpec> = {
  '1': { dimension: 'dimensionless', factor: 1 },
  pH: { dimension: 'pH', factor: 1 },
  mol: { dimension: 'amount', factor: 1 },
  mmol: { dimension: 'amount', factor: 0.001 },
  g: { dimension: 'mass', factor: 1 },
  kg: { dimension: 'mass', factor: 1000 },
  L: { dimension: 'volume', factor: 1 },
  mL: { dimension: 'volume', factor: 0.001 },
  K: { dimension: 'temperature', factor: 1, offset: 0 },
  '°C': { dimension: 'temperature', factor: 1, offset: 273.15 },
  bar: { dimension: 'pressure', factor: 1 },
  atm: { dimension: 'pressure', factor: 1.01325 },
  Pa: { dimension: 'pressure', factor: 0.00001 },
  kPa: { dimension: 'pressure', factor: 0.01 },
  'mol/L': { dimension: 'amount-concentration', factor: 1 },
  'mol/kgw': { dimension: 'molality', factor: 1 },
  'g/mol': { dimension: 'molar-mass', factor: 1 },
  'J/(mol·K)': { dimension: 'molar-heat-capacity', factor: 1 },
  'L·atm/(mol·K)': { dimension: 'molar-heat-capacity', factor: 101.325 },
  'kJ/mol': { dimension: 'molar-energy', factor: 1 },
  'J/mol': { dimension: 'molar-energy', factor: 0.001 },
  'mol/(kgw·atm)': { dimension: 'henry-solubility', factor: 1 }
}

/** 单位不兼容、未知单位或非有限数值时抛出。 */
export class UnitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnitError'
  }
}

/** 去掉二进制浮点尾差，保留 12 位有效数字。 */
function clean(value: number): number {
  return Number.parseFloat(value.toPrecision(12))
}

function assertFinite(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new UnitError(`${label}必须是有限数，收到 ${String(value)}`)
  }
}

/** 构造一个带单位的量；非有限数值立即抛错，避免把 NaN/Infinity 带入计算。 */
export function quantity<U extends Unit>(value: number, unit: U): Quantity<U> {
  assertFinite(value, '量的数值')
  return Object.freeze({ value, unit })
}

/** 同一量纲内换算；温度支持 °C 与 K 的仿射换算。 */
export function convert<U extends Unit>(input: Quantity, unit: U): Quantity<U> {
  assertFinite(input.value, '待换算量的数值')
  const from = UNIT_SPECS[input.unit]
  const target = UNIT_SPECS[unit]
  if (!from) throw new UnitError(`未知单位：${String(input.unit)}`)
  if (!target) throw new UnitError(`未知单位：${String(unit)}`)
  if (from.dimension !== target.dimension) {
    throw new UnitError(`单位不兼容：${input.unit}（${from.dimension}）不能换算为 ${unit}（${target.dimension}）`)
  }
  const base = input.value * from.factor + (from.offset ?? 0)
  const converted = (base - (target.offset ?? 0)) / target.factor
  return Object.freeze({ value: clean(converted), unit })
}

/** 把一组同量纲的量换算到指定单位后求和；空数组返回该单位的 0。 */
export function sumQuantities(items: readonly Quantity[], unit: Unit): Quantity {
  let total = 0
  for (const item of items) total += convert(item, unit).value
  return Object.freeze({ value: clean(total), unit })
}

/** 量是否落在闭区间内；两端与目标必须同量纲。 */
export function withinRange(value: Quantity, range: QuantityRange, inclusive = true): boolean {
  const v = convert(value, range.min.unit).value
  if (convert(range.min, range.min.unit).value > convert(range.max, range.min.unit).value) return false
  const low = range.min.value
  const high = convert(range.max, range.min.unit).value
  return inclusive ? v >= low && v <= high : v > low && v < high
}

/** 温度（K 或 °C）换算为 K 数值。 */
export function kelvin(value: Quantity<'K' | '°C'>): number {
  return convert(value, 'K').value
}

/** 便于在说明与日志中显示量：`0.01 mol/L`。 */
export function formatQuantity(input: Quantity): string {
  return `${input.value} ${input.unit}`
}
