/**
 * 元素标准原子量（阶段 1 数据层）。
 *
 * 采用 IUPAC CIAAW 2024 简略标准原子量（abridged，5 位有效数字）——面向教育场景
 * 的官方精简口径。原子量是“相对原子质量”，数值上等于摩尔质量 g/mol；本数据层
 * 用它按化学式计算各物种与试剂的摩尔质量（见 formula.ts 的 molarMassOf）。
 *
 * 许可判断：CIAAW 网页未声明开放再分发许可，本项目只引用单个事实数值并注明
 * 出处与版本（citation-only），不复制整张原子量表。见 data/sources.ts 中
 * `ciaaw-atomic-weights` 的许可说明与 docs/DATA_SOURCES.md。
 */

import type { ElementRecord, ElementSymbol } from '../contracts.ts'
import { cite } from '../provenance.ts'
import { quantity } from '../units.ts'

const ABRIDGED_NOTE =
  '取 CIAAW 2024 简略标准原子量（abridged，5 位有效数字）；由它计算的摩尔质量只保留相应精度，不表示更高精度的原子量。'

function element(symbol: ElementSymbol, name: string, atomicWeight: number, note = ABRIDGED_NOTE): ElementRecord {
  return {
    symbol,
    name,
    atomicWeight: quantity(atomicWeight, 'g/mol'),
    dataStatus: 'verified',
    citations: [cite('ciaaw-atomic-weights', 'Standard Atomic Weights 2024 — abridged', '原子量数值与版本依据')],
    note
  }
}

/** 与 formula.ts 的 ELEMENT_SYMBOLS 顺序一致，便于核对。 */
export const elements: readonly ElementRecord[] = [
  element('H', '氢', 1.008),
  element('C', '碳', 12.011),
  element('N', '氮', 14.007),
  element('O', '氧', 15.999),
  element('Na', '钠', 22.99),
  element('Cl', '氯', 35.45),
  element('K', '钾', 39.098),
  element('Ca', '钙', 40.078),
  element('Cu', '铜', 63.546),
  element('Ag', '银', 107.87),
  element('S', '硫', 32.06),
  element('Ba', '钡', 137.33),
  element('Fe', '铁', 55.845)
]

/** 元素符号 → 原子量（g/mol），供 molarMassOf 使用。 */
export const elementWeights: ReadonlyMap<ElementSymbol, number> = new Map(
  elements.map(record => [record.symbol, record.atomicWeight.value])
)
