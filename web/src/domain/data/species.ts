/**
 * 已登记物种（阶段 1 数据层）。
 *
 * 覆盖 13 种界面试剂的正式分析组分、三组离线基准所需的物种，以及 AgCl / CaCO3 /
 * Cu(OH)2 等已登记但本阶段尚无定量规则的固体。物种记录只声明身份、组成、相态与
 * 摩尔质量，不声明平衡分布，也不声明某反应一定会发生。
 *
 * 摩尔质量全部由元素原子量按化学式用 molarMassOf 计算，不手抄常数。
 */

import type { ElementAmount, Phase, SpeciesRecord } from '../contracts.ts'
import { molarMassOf, parseFormula } from '../formula.ts'
import { cite } from '../provenance.ts'
import { quantity } from '../units.ts'
import { elementWeights } from './elements.ts'

function makeSpecies(
  id: string,
  name: string,
  formula: string,
  displayFormula: string,
  phase: Phase,
  charge: number,
  note: string
): SpeciesRecord {
  const parsed = parseFormula(formula)
  if (!parsed.ok) throw new Error(`物种 ${id} 的化学式 ${formula} 无法解析：${parsed.error}`)
  const composition: readonly ElementAmount[] = parsed.composition
  return {
    id,
    name,
    formula,
    displayFormula,
    phase,
    charge,
    composition,
    molarMass: quantity(molarMassOf(composition, elementWeights), 'g/mol'),
    dataStatus: 'verified',
    citations: [cite('ciaaw-atomic-weights', 'Standard Atomic Weights 2024 — abridged', '用于由化学式计算摩尔质量')],
    note
  }
}

export const species: readonly SpeciesRecord[] = [
  // 溶剂与水的自偶电离物种
  makeSpecies(
    'H2O(l)',
    '水',
    'H2O',
    'H₂O',
    'l',
    0,
    '纯溶剂；基准输入的 1 kg 水即 55.5 mol 水，但本阶段基准按质量摩尔浓度定义，不把水写进分析组分。'
  ),
  makeSpecies('H+(aq)', '氢离子', 'H', 'H⁺', 'aq', 1, '用 H⁺ 表示水合氢离子的简化写法；其活度对应 pH 定义。'),
  makeSpecies('OH-(aq)', '氢氧根离子', 'OH', 'OH⁻', 'aq', -1, '水的自偶电离共轭碱。'),

  // 界面试剂与基准涉及的无机离子
  makeSpecies(
    'Na+(aq)',
    '钠离子',
    'Na',
    'Na⁺',
    'aq',
    1,
    '强电解质阳离子，本阶段按惰性旁观离子处理（不登记离子强度活度系数）。'
  ),
  makeSpecies(
    'Cl-(aq)',
    '氯离子',
    'Cl',
    'Cl⁻',
    'aq',
    -1,
    '强电解质阴离子；在 Ag⁺ 存在时可生成 AgCl(s)，见 constants.ts 的 ksp-agcl。'
  ),
  makeSpecies('K+(aq)', '钾离子', 'K', 'K⁺', 'aq', 1, '强电解质阳离子，本阶段按惰性旁观离子处理。'),
  makeSpecies(
    'Ca2+(aq)',
    '钙离子',
    'Ca',
    'Ca²⁺',
    'aq',
    2,
    '在 CO3²⁻ 存在时可生成 CaCO3(s) 的候选阳离子；本阶段无定量规则。'
  ),
  makeSpecies(
    'Cu2+(aq)',
    '铜(II)离子',
    'Cu',
    'Cu²⁺',
    'aq',
    2,
    '在 OH⁻ 存在时可生成 Cu(OH)2(s) 的候选阳离子；本阶段无定量规则。'
  ),
  makeSpecies(
    'Ag+(aq)',
    '银离子',
    'Ag',
    'Ag⁺',
    'aq',
    1,
    '与 Cl⁻ 生成 AgCl(s) 的候选阳离子；基准未包含 AgCl 定量案例，仅登记数据。'
  ),
  makeSpecies('Ba2+(aq)', '钡离子', 'Ba', 'Ba²⁺', 'aq', 2, '基准 B（BaSO4 沉淀）的分析组分阳离子。'),
  makeSpecies('NH4+(aq)', '铵根离子', 'NH4', 'NH₄⁺', 'aq', 1, '基准 A（NH4+ 弱酸电离）的弱酸物种；共轭碱为 NH3(aq)。'),
  makeSpecies('NH3(aq)', '氨（溶解态）', 'NH3', 'NH₃', 'aq', 0, 'NH4+ 的共轭碱；基准 A 的参考量之一。'),
  makeSpecies(
    'NO3-(aq)',
    '硝酸根离子',
    'NO3',
    'NO₃⁻',
    'aq',
    -1,
    '硝酸银试剂的分析组分阴离子；本阶段不登记其氧化性反应。'
  ),
  makeSpecies(
    'SO4-2(aq)',
    '硫酸根离子',
    'SO4',
    'SO₄²⁻',
    'aq',
    -2,
    '硫酸、硫酸铜、硫酸钠试剂的分析组分阴离子；不登记 HSO4⁻ 的二级电离。'
  ),

  // 弱酸 / 碳酸体系
  makeSpecies(
    'CH3COOH(aq)',
    '乙酸（溶解态）',
    'CH3COOH',
    'CH₃COOH',
    'aq',
    0,
    '弱酸分子；Ka 见 constants.ts 的 ka-hac。'
  ),
  makeSpecies(
    'CH3COO-(aq)',
    '乙酸根离子',
    'CH3COO',
    'CH₃COO⁻',
    'aq',
    -1,
    '乙酸的共轭碱；本层乙酸试剂的分析组分按弱酸分子 CH3COOH(aq) 记账，不把 CH3COO⁻ 当作完全电离产物。'
  ),
  makeSpecies(
    'H2CO3(aq)',
    '碳酸（溶解态）',
    'H2CO3',
    'H₂CO₃',
    'aq',
    0,
    '按 OpenStax 口径，Ka1=4.3×10⁻⁷ 对应 H₂CO₃（实际包含 CO₂(aq) 的表观电离）；本数据层不另设 CO₂(aq)。'
  ),
  makeSpecies(
    'HCO3-(aq)',
    '碳酸氢根离子',
    'HCO3',
    'HCO₃⁻',
    'aq',
    -1,
    '碳酸一级电离产物；碳酸氢钠试剂的分析组分阴离子。'
  ),
  makeSpecies('CO3-2(aq)', '碳酸根离子', 'CO3', 'CO₃²⁻', 'aq', -2, '碳酸二级电离产物；碳酸钠试剂的分析组分阴离子。'),

  // 气体
  makeSpecies(
    'CO2(g)',
    '二氧化碳（气态）',
    'CO2',
    'CO₂',
    'g',
    0,
    '基准 C 的顶空气体物种；溶解平衡的亨利常数见 constants.ts 的 henry-co2。'
  ),

  // 固体（已登记身份，本阶段不计定量平衡）
  makeSpecies(
    'BaSO4(s)',
    '硫酸钡',
    'BaSO4',
    'BaSO₄',
    's',
    0,
    '基准 B 的平衡固相；Ksp 见 constants.ts 的 ksp-baso4（采用 IUPAC DIDAC E16 的 1.1×10⁻¹⁰，并登记 OpenStax 的冲突值）。'
  ),
  makeSpecies(
    'AgCl(s)',
    '氯化银',
    'AgCl',
    'AgCl',
    's',
    0,
    '已登记 Ksp（1.6×10⁻¹⁰）；本阶段无对应定量基准，不宣称已接入平衡计算。'
  ),
  makeSpecies(
    'CaCO3(s)',
    '碳酸钙',
    'CaCO3',
    'CaCO₃',
    's',
    0,
    '已登记 Ksp（8.7×10⁻⁹）；本阶段无对应定量基准，不宣称已接入平衡计算。'
  ),
  makeSpecies(
    'Cu(OH)2(s)',
    '氢氧化铜',
    'Cu(OH)2',
    'Cu(OH)₂',
    's',
    0,
    '已登记 Ksp（2.2×10⁻²⁰）；现有定性规则只描述蓝色沉淀现象，定量的 Ksp 计算留待阶段 2 核验。'
  )
]

export function speciesById(id: string): SpeciesRecord | undefined {
  return species.find(record => record.id === id)
}
