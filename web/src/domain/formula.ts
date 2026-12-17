/**
 * 化学式解析、组成合并、摩尔质量与守恒审计的纯函数。
 *
 * 这里只做可复现的簿记运算（元素计数、电荷加和、Σ原子量），不判断反应能否发生，
 * 也不计算平衡。阶段 2 的候选反应规则和定量计算会复用这些函数。
 */

import type {
  ChargeConservationEntry,
  ConservationAudit,
  ElementAmount,
  ElementConservationEntry,
  ElementSymbol
} from './contracts.ts'
import { convert, quantity } from './units.ts'
import type { Quantity } from './units.ts'

/** 本数据层已登记原子量的元素；顺序同时用于组成列表的稳定排序。 */
export const ELEMENT_SYMBOLS: readonly ElementSymbol[] = [
  'H',
  'C',
  'N',
  'O',
  'Na',
  'Cl',
  'K',
  'Ca',
  'Cu',
  'Ag',
  'S',
  'Ba',
  'Fe'
]

const ELEMENT_SET: ReadonlySet<string> = new Set(ELEMENT_SYMBOLS)

export type ParsedFormula =
  { readonly ok: true; readonly composition: readonly ElementAmount[] } | { readonly ok: false; readonly error: string }

/**
 * 解析 ASCII 化学式：元素符号、正整数下标与括号（可嵌套），例如 `H2SO4`、`Ca(OH)2`、
 * `Cu(OH)2`、`CH3COOH`。电荷不写在化学式里，单独用 `charge` 字段记录。
 * 出现未登记元素、0 下标、未闭合括号或未知字符时返回错误。
 */
export function parseFormula(formula: string): ParsedFormula {
  let index = 0
  const stack: ElementAmount[][] = [[]]
  const fail = (message: string): ParsedFormula => ({ ok: false, error: `化学式 "${formula}"：${message}` })

  const readCount = (): number => {
    let digits = ''
    while (index < formula.length && formula[index] >= '0' && formula[index] <= '9') {
      digits += formula[index]
      index += 1
    }
    if (digits.length === 0) return 1
    const parsed = Number(digits)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : Number.NaN
  }

  while (index < formula.length) {
    const ch = formula[index]
    if (ch === '(') {
      index += 1
      stack.push([])
      continue
    }
    if (ch === ')') {
      index += 1
      if (stack.length === 1) return fail('出现多余的右括号')
      const group = stack.pop() as ElementAmount[]
      const count = readCount()
      if (Number.isNaN(count)) return fail('括号后的下标必须是正整数')
      const top = stack[stack.length - 1]
      for (const item of group) top.push({ element: item.element, count: item.count * count })
      continue
    }
    if (ch >= 'A' && ch <= 'Z') {
      let symbol = ch
      index += 1
      while (index < formula.length && formula[index] >= 'a' && formula[index] <= 'z') {
        symbol += formula[index]
        index += 1
      }
      if (!ELEMENT_SET.has(symbol)) return fail(`未登记原子量的元素 ${symbol}`)
      const count = readCount()
      if (Number.isNaN(count)) return fail('元素后的下标必须是正整数')
      stack[stack.length - 1].push({ element: symbol as ElementSymbol, count })
      continue
    }
    return fail(`无法识别的字符 "${ch}"`)
  }

  if (stack.length !== 1) return fail('括号未闭合')
  const raw = stack[0]
  if (raw.length === 0) return fail('化学式为空')

  const counts = new Map<ElementSymbol, number>()
  for (const item of raw) counts.set(item.element, (counts.get(item.element) ?? 0) + item.count)
  const composition = ELEMENT_SYMBOLS.filter(symbol => counts.has(symbol)).map(symbol => ({
    element: symbol,
    count: counts.get(symbol) as number
  }))
  return { ok: true, composition }
}

/** 合并若干“组成 × 系数”的贡献，按 ELEMENT_SYMBOLS 排序。 */
export function mergeComposition(
  parts: readonly { readonly composition: readonly ElementAmount[]; readonly coefficient: number }[]
): ElementAmount[] {
  const counts = new Map<ElementSymbol, number>()
  for (const part of parts) {
    for (const item of part.composition) {
      counts.set(item.element, (counts.get(item.element) ?? 0) + item.count * part.coefficient)
    }
  }
  return ELEMENT_SYMBOLS.filter(symbol => counts.has(symbol)).map(symbol => ({
    element: symbol,
    count: counts.get(symbol) as number
  }))
}

/** 两种组成是否表示同一元素计数（与顺序无关）。 */
export function sameComposition(a: readonly ElementAmount[], b: readonly ElementAmount[]): boolean {
  const normalize = (items: readonly ElementAmount[]): string =>
    JSON.stringify(
      ELEMENT_SYMBOLS.map(symbol =>
        items.filter(item => item.element === symbol).reduce((sum, item) => sum + item.count, 0)
      )
    )
  return normalize(a) === normalize(b)
}

function findCount(composition: readonly ElementAmount[], element: ElementSymbol): number {
  return composition.filter(item => item.element === element).reduce((sum, item) => sum + item.count, 0)
}

/** 组成的摩尔质量（g/mol）；权重来自登记的原子量（见 data/elements.ts）。 */
export function molarMassOf(
  composition: readonly ElementAmount[],
  atomicWeights: ReadonlyMap<ElementSymbol, number>
): number {
  let total = 0
  for (const item of composition) {
    const weight = atomicWeights.get(item.element)
    if (weight === undefined) throw new Error(`缺少元素 ${item.element} 的原子量`)
    total += weight * item.count
  }
  return total
}

/** 一份物质的组成、净电荷与物质的量；用于守恒审计。 */
export interface MaterialPortion {
  readonly composition: readonly ElementAmount[]
  /** 每个化学式单位的净电荷（基本电荷）。 */
  readonly charge: number
  readonly amount: Quantity
}

function toMol(portion: MaterialPortion): number {
  return convert(portion.amount, 'mol').value
}

/**
 * 原子与电荷守恒审计。
 *
 * - 元素：before = Σ n_i·count，after = Σ n_j·count，允许 |Δ| ≤ tolerance；
 * - 电荷：before = Σ n_i·z_i，after = Σ n_j·z_j（以基本电荷计的物质的量，单位 mol）；
 * - `passes` 仅当所有元素与电荷都在容差内才为 true。
 *
 * 审计只检查账目，不判断反应在化学上是否合理；阶段 2 的规则还必须单独核验。
 */
export function auditConservation(
  before: readonly MaterialPortion[],
  after: readonly MaterialPortion[],
  tolerance: number | Quantity<'mol'> = 1e-9
): ConservationAudit {
  const toleranceMol = typeof tolerance === 'number' ? tolerance : convert(tolerance, 'mol').value
  if (!Number.isFinite(toleranceMol) || toleranceMol < 0) throw new RangeError('守恒容差必须是非负有限数')

  const elements = ELEMENT_SYMBOLS.filter(symbol =>
    [...before, ...after].some(portion => findCount(portion.composition, symbol) !== 0)
  )

  const elementEntries: ElementConservationEntry[] = elements.map(element => {
    const beforeMol = before.reduce((sum, portion) => sum + toMol(portion) * findCount(portion.composition, element), 0)
    const afterMol = after.reduce((sum, portion) => sum + toMol(portion) * findCount(portion.composition, element), 0)
    return {
      element,
      before: quantity(beforeMol, 'mol'),
      after: quantity(afterMol, 'mol'),
      tolerance: quantity(toleranceMol, 'mol'),
      passes: Math.abs(afterMol - beforeMol) <= toleranceMol + 1e-12
    }
  })

  const chargeBefore = before.reduce((sum, portion) => sum + toMol(portion) * portion.charge, 0)
  const chargeAfter = after.reduce((sum, portion) => sum + toMol(portion) * portion.charge, 0)
  const chargeEntry: ChargeConservationEntry = {
    before: quantity(chargeBefore, 'mol'),
    after: quantity(chargeAfter, 'mol'),
    tolerance: quantity(toleranceMol, 'mol'),
    passes: Math.abs(chargeAfter - chargeBefore) <= toleranceMol + 1e-12,
    note: '以基本电荷计的物质的量 Σ n_i·z_i，单位 mol；z_i 为每个化学式单位的净电荷'
  }

  const passes = elementEntries.every(entry => entry.passes) && chargeEntry.passes
  return {
    elements: elementEntries,
    charge: chargeEntry,
    passes,
    note: passes
      ? `原子与电荷守恒审计通过（绝对容差 ${toleranceMol} mol）`
      : `原子或电荷守恒审计未通过（绝对容差 ${toleranceMol} mol），该结果不得标为 verified`
  }
}
