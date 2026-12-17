/**
 * 已登记试剂（阶段 1 数据层）。
 *
 * 覆盖实验台界面现有的 13 种试剂（id 与 catalog.ts / lab.ts 保持一致）。每条记录
 * 只声明：身份、元素组成、摩尔质量、分析组分（用于元素与电荷衡算的记账形式）、
 * 适用条件范围、安全要点与署名引用；不声明反应或现象。
 *
 * 关键口径：
 * - 所有水溶液试剂只在 25 °C（298.15 K）、1 bar 下声明适用；温度/压力范围写成
 *   点区间，表示本层只登记该参考条件，不代表加热或减压后仍适用。
 * - 分析组分按“强电解质完全电离、弱酸/水以分子记账”列出，只用于元素与电荷
 *   衡算，不是平衡物种分布；H2SO4 的第二步完全电离仅为记账，已在假设中披露。
 * - 浓度以体积摩尔浓度（mol/L）标定：0.001–1 mol/L，默认 0.1 mol/L。现有
 *   phenomena.ts 的定性规则更窄，只在原液 0.08–0.12 mol/L 时给出结果。
 * - 安全摘要来自 PubChem GHS 汇总（并尽量以 ICSC 交叉核对），中文为改写，
 *   针对纯物质/浓品/粉尘的危害要点与相应操作提示，不是“绝对安全”的保证。
 */

import type { Analyte, ElementAmount, ReagentRecord, SafetyInfo } from '../contracts.ts'
import { molarMassOf, parseFormula } from '../formula.ts'
import { cite } from '../provenance.ts'
import { quantity, type QuantityRange } from '../units.ts'
import { elementWeights } from './elements.ts'

/** 温度范围的点区间：只声明 25 °C（298.15 K）参考条件。 */
const TEMPERATURE_RANGE: QuantityRange<'K'> = {
  min: quantity(298.15, 'K'),
  max: quantity(298.15, 'K')
}

/** 压力范围的点区间：只声明 1 bar 参考条件。 */
const PRESSURE_RANGE: QuantityRange<'bar'> = {
  min: quantity(1, 'bar'),
  max: quantity(1, 'bar')
}

/** 水溶液试剂可选浓度范围（与 Controls.tsx 的选项一致）。 */
const CONCENTRATION_RANGE: QuantityRange<'mol/L'> = {
  min: quantity(0.001, 'mol/L'),
  max: quantity(1, 'mol/L')
}

const DEFAULT_CONCENTRATION = 0.1

const SOLUTION_ASSUMPTIONS: readonly string[] = [
  '本记录只在 25 °C（298.15 K）、1 bar 下声明适用：temperatureRange 与 pressureRange 写成点区间，表示数据只在该参考条件下核验，不代表加热、蒸浓或减压后仍适用。',
  '分析组分是试剂按化学式完全电离（强酸、强碱、可溶性盐）或分子分散（弱酸、水）时的记账形式，仅用于元素与电荷衡算，不代表溶液平衡时的物种分布；本层不登记活度系数、离子强度、水解或络合。',
  '浓度以体积摩尔浓度（mol/L）标定，允许 0.001–1 mol/L、默认 0.1 mol/L；不换算为质量摩尔浓度，也不计溶解造成的体积变化。',
  '安全摘要描述纯物质、浓品或粉尘的 GHS 危害要点及相应的水溶液操作提示，不等于 0.001–1 mol/L 稀溶液具有同等危害，也不是“绝对安全”的保证。',
  '本记录不声明与任何试剂混合后的反应或现象；现象由 phenomena.ts 的窄范围定性规则另行判定（仅 25 °C、每次加入原液 0.08–0.12 mol/L）。'
]

const SOLVENT_ASSUMPTIONS: readonly string[] = [
  '纯溶剂：defaultConcentration 与 concentrationRange 均为 null；只作为溶剂与稀释用水登记。',
  '本记录只在 25 °C（298.15 K）、1 bar 下声明适用：temperatureRange 与 pressureRange 写成点区间，表示数据只在该参考条件下核验，不代表加热、蒸发或减压后仍适用。',
  '不登记水的自偶电离（Kw 见 constants.ts，仅用于定量规则）、加热后的相态、蒸发/冷凝或溶液体积收缩；这些不在阶段 1 数据范围。',
  '安全摘要描述水作为纯物质的常规实验注意点（未列入 GHS 危险分类，无毒、无腐蚀性），不是“绝对安全”的保证。',
  '本记录不声明与任何试剂混合后的反应或现象；phenomena.ts 用“加水”操作表示稀释，不把 h2o 当作反应试剂。'
]

/** 安全输入：摘要 + 注意事项 + PubChem CID；有 ICSC 卡号时补上交叉核对引用。 */
interface SafetyInput {
  readonly summary: string
  readonly precautions: readonly string[]
  readonly cid: string
  readonly cidName: string
  readonly icsc?: { readonly card: string; readonly name: string }
}

function buildSafety(input: SafetyInput): SafetyInfo {
  const citations = [
    cite(
      'pubchem',
      `CID ${input.cid} — ${input.cidName}；GHS 分类汇总与安全要点（docs/evidence/ghs-summary-2026-12-17.json）`,
      '安全信息依据'
    )
  ]
  if (input.icsc) {
    citations.push(
      cite(
        'icsc',
        `ICSC ${input.icsc.card} — ${input.icsc.name}；GHS 危害要点交叉核对（卡号经 PubChem LicenseNote 核对，未逐字抄录）`,
        '安全信息交叉核对'
      )
    )
  }
  return {
    summary: input.summary,
    precautions: input.precautions,
    citations
  }
}

interface ReagentInput {
  readonly id: string
  readonly name: string
  readonly formula: string
  readonly displayFormula: string
  readonly analytes: readonly Analyte[]
  readonly kind?: 'aqueous-solution' | 'solvent'
  readonly note: string
  readonly assumptions?: readonly string[]
  readonly safety: SafetyInput
}

function buildReagent(input: ReagentInput): ReagentRecord {
  const parsed = parseFormula(input.formula)
  if (!parsed.ok) throw new Error(`试剂 ${input.id} 的化学式 ${input.formula} 无法解析：${parsed.error}`)
  const composition: readonly ElementAmount[] = parsed.composition
  const isSolvent = input.kind === 'solvent'
  return {
    id: input.id,
    name: input.name,
    formula: input.formula,
    displayFormula: input.displayFormula,
    kind: isSolvent ? 'solvent' : 'aqueous-solution',
    phase: isSolvent ? 'l' : 'aq',
    composition,
    molarMass: quantity(molarMassOf(composition, elementWeights), 'g/mol'),
    analytes: input.analytes,
    defaultConcentration: isSolvent ? null : quantity(DEFAULT_CONCENTRATION, 'mol/L'),
    concentrationRange: isSolvent ? null : CONCENTRATION_RANGE,
    temperatureRange: TEMPERATURE_RANGE,
    pressureRange: PRESSURE_RANGE,
    dataStatus: 'verified',
    citations: [
      cite(
        'ciaaw-atomic-weights',
        `Abridged Standard Atomic Weights 2024 — ${input.formula} 所含元素的原子量`,
        '用于由化学式计算摩尔质量'
      )
    ],
    safety: buildSafety(input.safety),
    assumptions: [...(isSolvent ? SOLVENT_ASSUMPTIONS : SOLUTION_ASSUMPTIONS), ...(input.assumptions ?? [])],
    note: input.note
  }
}

export const reagents: readonly ReagentRecord[] = [
  buildReagent({
    id: 'hcl',
    name: '盐酸',
    formula: 'HCl',
    displayFormula: 'HCl',
    analytes: [
      { speciesId: 'H+(aq)', coefficient: 1 },
      { speciesId: 'Cl-(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：HCl + NaOH 中和、HCl + Na₂CO₃ 分步产气、HCl + NaHCO₃ 产气。规则仅在 25 °C、原液 0.08–0.12 mol/L 下成立；本记录只登记试剂身份、组成与安全信息，不自行声明反应。',
    safety: {
      cid: '313',
      cidName: 'hydrochloric acid',
      icsc: { card: '0163', name: 'hydrochloric acid' },
      summary:
        '盐酸是氯化氢的水溶液，强酸性、具腐蚀性；浓盐酸或酸雾可造成严重皮肤灼伤、眼损伤并刺激呼吸道。本实验台仅使用 0.001–1 mol/L 的稀溶液，1 mol/L 仍具明显刺激性和腐蚀性。',
      precautions: [
        '避免“入口”“入眼”或直接接触皮肤；真实操作须戴护目镜与手套。',
        '配制或稀释时把酸缓慢加入水中并搅拌，切勿把水倒入浓酸。',
        '避免吸入酸雾；溅及皮肤或眼立即用大量清水冲洗。'
      ]
    }
  }),
  buildReagent({
    id: 'naoh',
    name: '氢氧化钠',
    formula: 'NaOH',
    displayFormula: 'NaOH',
    analytes: [
      { speciesId: 'Na+(aq)', coefficient: 1 },
      { speciesId: 'OH-(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：CuSO₄ + NaOH 生成 Cu(OH)₂ 蓝色沉淀、HCl + NaOH 中和。规则仅在 25 °C、原液 0.08–0.12 mol/L 下成立；本记录不自行声明反应。',
    safety: {
      cid: '14798',
      cidName: 'sodium hydroxide',
      icsc: { card: '0360', name: 'sodium hydroxide' },
      summary:
        '强碱，腐蚀性强；固体、粉尘或较浓溶液可致严重皮肤灼伤和眼损伤。本实验台仅使用 0.001–1 mol/L 的水溶液，1 mol/L 溶液仍具腐蚀性。',
      precautions: [
        '称量时防粉尘，戴护目镜与防化手套。',
        '溶解或稀释时缓慢加入水中并搅拌（放热）。',
        '溅及皮肤或眼立即用大量清水冲洗并就医。'
      ]
    }
  }),
  buildReagent({
    id: 'h2so4',
    name: '硫酸',
    formula: 'H2SO4',
    displayFormula: 'H₂SO₄',
    analytes: [
      { speciesId: 'H+(aq)', coefficient: 2 },
      { speciesId: 'SO4-2(aq)', coefficient: 1 }
    ],
    assumptions: [
      '分析组分把硫酸按完全电离写成 2H⁺ + SO₄²⁻，只用于元素与电荷衡算；本层不登记 HSO₄⁻，也不代表第二步电离在真实溶液中完全进行。'
    ],
    note: '现有定性规则尚未覆盖硫酸参与的反应；本记录只登记身份、分析组分与安全信息，不声明其与任何试剂混合时的现象或产物。',
    safety: {
      cid: '1118',
      cidName: 'sulfuric acid',
      icsc: { card: '0362', name: 'sulfuric acid' },
      summary:
        '强酸、强腐蚀性，可致严重皮肤灼伤和眼损伤；浓硫酸还有强氧化性和脱水性，稀释时显著放热。本实验台仅使用 0.001–1 mol/L 的稀硫酸。',
      precautions: [
        '配制时必须把酸缓慢加入水中并搅拌，切勿将水倒入浓硫酸。',
        '戴护目镜与防化手套，避免接触眼和皮肤。',
        '溅及立即用大量清水冲洗；不与其他试剂随意混合。'
      ]
    }
  }),
  buildReagent({
    id: 'cuso4',
    name: '硫酸铜',
    formula: 'CuSO4',
    displayFormula: 'CuSO₄',
    analytes: [
      { speciesId: 'Cu2+(aq)', coefficient: 1 },
      { speciesId: 'SO4-2(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：CuSO₄ + NaOH 生成 Cu(OH)₂ 蓝色沉淀（Cu²⁺ + 2OH⁻）。规则仅在 25 °C、原液 0.08–0.12 mol/L 下成立；Ksp(Cu(OH)₂) 已登记但未接入定量规则；本记录不自行声明反应。',
    safety: {
      cid: '24462',
      cidName: 'copper(II) sulfate',
      icsc: { card: '0751', name: 'copper(II) sulfate' },
      summary:
        '硫酸铜的水溶液呈蓝色；吞食有害，可刺激皮肤和眼，铜离子对水生生物毒性极高。本实验台使用 0.001–1 mol/L 的水溶液。',
      precautions: ['避免粉尘或溶液入眼、入口或长时间接触皮肤。', '含铜废液单独收集，不得直排下水。', '实验后洗手。']
    }
  }),
  buildReagent({
    id: 'nacl',
    name: '氯化钠',
    formula: 'NaCl',
    displayFormula: 'NaCl',
    analytes: [
      { speciesId: 'Na+(aq)', coefficient: 1 },
      { speciesId: 'Cl-(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：AgNO₃ + NaCl 生成 AgCl 白色沉淀（Ag⁺ + Cl⁻）。Ksp(AgCl) 已登记但未接入本阶段现象规则；本记录不自行声明反应。',
    safety: {
      cid: '5234',
      cidName: 'sodium chloride',
      summary:
        '氯化钠是食盐的主要成分；PubChem 汇总的 GHS 通报为低危险或仅有眼刺激分类，稀水溶液刺激性低。实验室溶液仍不可饮用，也不代表“绝对安全”。',
      precautions: ['避免入眼；实验后洗手。', '不饮用实验用水溶液，不把实验室试剂当作食品或药品。']
    }
  }),
  buildReagent({
    id: 'na2co3',
    name: '碳酸钠',
    formula: 'Na2CO3',
    displayFormula: 'Na₂CO₃',
    analytes: [
      { speciesId: 'Na+(aq)', coefficient: 2 },
      { speciesId: 'CO3-2(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：CaCl₂ + Na₂CO₃ 生成 CaCO₃ 白色沉淀、HCl + Na₂CO₃ 分步产气。规则仅在 25 °C、原液 0.08–0.12 mol/L 下成立；本记录不自行声明反应。',
    safety: {
      cid: '10340',
      cidName: 'sodium carbonate',
      icsc: { card: '1135', name: 'sodium carbonate' },
      summary:
        '碳酸钠（纯碱）的水溶液呈碱性，粉尘或溶液可刺激眼和皮肤，误食可致胃肠道刺激。本实验台使用 0.001–1 mol/L 的水溶液。',
      precautions: [
        '称量时防粉尘，戴护目镜；溅入眼用大量清水冲洗。',
        '与酸混合会放出二氧化碳，注意通风并防止喷溅。',
        '实验后洗手。'
      ]
    }
  }),
  buildReagent({
    id: 'h2o',
    name: '蒸馏水',
    formula: 'H2O',
    displayFormula: 'H₂O',
    kind: 'solvent',
    analytes: [{ speciesId: 'H2O(l)', coefficient: 1 }],
    note: '本实验台的溶剂与稀释用水；基准计算中 1 kg 水记作 55.5 mol，但本层按质量摩尔浓度定义基准输入，不把水写进分析组分。phenomena.ts 用“加水”操作表示稀释，不把 h2o 当作反应试剂。',
    safety: {
      cid: '962',
      cidName: 'water',
      summary:
        '蒸馏水本身无毒、无腐蚀性，PubChem 未列 GHS 危险分类。本实验台只把它作为溶剂与稀释用水；实验室用水不可饮用。',
      precautions: ['不饮用实验用水；避免与未知试剂混装。', '注意热水与玻璃器皿的常规安全；洒落及时擦干以防滑倒。']
    }
  }),
  buildReagent({
    id: 'koh',
    name: '氢氧化钾',
    formula: 'KOH',
    displayFormula: 'KOH',
    analytes: [
      { speciesId: 'K+(aq)', coefficient: 1 },
      { speciesId: 'OH-(aq)', coefficient: 1 }
    ],
    note: '现有定性规则尚未覆盖 KOH 参与的反应（与 NaOH 同属强碱，但在规则接入前不声明任何现象或产物）。本记录只登记身份、分析组分与安全信息。',
    safety: {
      cid: '14797',
      cidName: 'potassium hydroxide',
      icsc: { card: '0357', name: 'potassium hydroxide' },
      summary:
        '强碱，腐蚀性强；可致严重皮肤灼伤和眼损伤，吞食有害。本实验台仅使用 0.001–1 mol/L 的水溶液，1 mol/L 溶液仍具腐蚀性。',
      precautions: [
        '称量时防粉尘，戴护目镜与防化手套。',
        '溶解或稀释时缓慢加入水中并搅拌（放热）。',
        '溅及皮肤或眼立即用大量清水冲洗并就医。'
      ]
    }
  }),
  buildReagent({
    id: 'cacl2',
    name: '氯化钙',
    formula: 'CaCl2',
    displayFormula: 'CaCl₂',
    analytes: [
      { speciesId: 'Ca2+(aq)', coefficient: 1 },
      { speciesId: 'Cl-(aq)', coefficient: 2 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：CaCl₂ + Na₂CO₃ 生成 CaCO₃ 白色沉淀（Ca²⁺ + CO₃²⁻）。规则仅在 25 °C、原液 0.08–0.12 mol/L 下成立；本记录不自行声明反应。',
    safety: {
      cid: '5284359',
      cidName: 'calcium chloride',
      icsc: { card: '1184', name: 'calcium chloride' },
      summary: '氯化钙可致眼刺激，吞食有害；溶解或稀释时可能放热。本实验台使用 0.001–1 mol/L 的水溶液。',
      precautions: ['称量防粉尘入眼，戴护目镜；配制时缓慢加入水中并搅拌。', '避免误食；实验后洗手。']
    }
  }),
  buildReagent({
    id: 'hac',
    name: '乙酸',
    formula: 'CH3COOH',
    displayFormula: 'CH₃COOH',
    analytes: [{ speciesId: 'CH3COOH(aq)', coefficient: 1 }],
    assumptions: [
      '乙酸是弱酸：分析组分按分子 CH₃COOH(aq) 记账（不是完全电离），仅用于元素与电荷衡算；其 Ka 已在 constants.ts 登记为 ka-hac，但本阶段没有乙酸的定量计算规则，也不据此给出电离度。'
    ],
    note: '乙酸是弱酸，phenomena.ts 现行定性规则未覆盖其参与的反应；本记录只登记身份、分析组分与安全信息，不声明与任何试剂混合时的现象或产物。',
    safety: {
      cid: '176',
      cidName: 'acetic acid',
      icsc: { card: '0363', name: 'acetic acid' },
      summary:
        '乙酸（醋酸）是弱酸；冰乙酸易燃，可致严重皮肤灼伤和眼损伤，稀溶液仍有刺激性酸味，可刺激眼和呼吸道。本实验台使用 0.001–1 mol/L 的水溶液，不涉及冰乙酸。',
      precautions: [
        '在通风处使用，避免吸入蒸气或酸味；戴护目镜与手套。',
        '浓乙酸远离火源与热源；本实验台不涉及浓乙酸。',
        '溅及皮肤或眼立即用大量清水冲洗。'
      ]
    }
  }),
  buildReagent({
    id: 'nahco3',
    name: '碳酸氢钠',
    formula: 'NaHCO3',
    displayFormula: 'NaHCO₃',
    analytes: [
      { speciesId: 'Na+(aq)', coefficient: 1 },
      { speciesId: 'HCO3-(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：HCl + NaHCO₃ 生成 CO₂ 气体（H⁺ + HCO₃⁻）。规则仅在 25 °C、原液 0.08–0.12 mol/L 下成立；本记录不自行声明反应。',
    safety: {
      cid: '516892',
      cidName: 'sodium bicarbonate',
      icsc: { card: '1044', name: 'sodium bicarbonate' },
      summary:
        '碳酸氢钠（小苏打）未列入 PubChem 汇总的 GHS 危险分类，水溶液呈弱碱性、刺激性低。与酸反应会放出二氧化碳，须防止喷溅。',
      precautions: [
        '避免粉尘入眼或吸入；实验后洗手。',
        '与酸混合时缓慢加入并保持容器敞开，防止气体喷溅。',
        '不把实验室试剂当作食品或药品。'
      ]
    }
  }),
  buildReagent({
    id: 'kcl',
    name: '氯化钾',
    formula: 'KCl',
    displayFormula: 'KCl',
    analytes: [
      { speciesId: 'K+(aq)', coefficient: 1 },
      { speciesId: 'Cl-(aq)', coefficient: 1 }
    ],
    note: '现有定性规则尚未覆盖 KCl 参与的反应；本记录只登记身份、分析组分与安全信息，不声明其与任何试剂混合时的现象或产物。',
    safety: {
      cid: '4873',
      cidName: 'potassium chloride',
      icsc: { card: '1450', name: 'potassium chloride' },
      summary:
        '氯化钾未列入 PubChem 汇总的 GHS 危险分类，属低危险；粉尘可轻度刺激眼，大量误服可影响电解质平衡。本实验台使用 0.001–1 mol/L 的水溶液。',
      precautions: ['避免粉尘或溶液入眼；实验后洗手。', '不把实验室盐当作食品、肥料或补剂。']
    }
  }),
  buildReagent({
    id: 'agno3',
    name: '硝酸银',
    formula: 'AgNO3',
    displayFormula: 'AgNO₃',
    analytes: [
      { speciesId: 'Ag+(aq)', coefficient: 1 },
      { speciesId: 'NO3-(aq)', coefficient: 1 }
    ],
    note: 'phenomena.ts 现行定性规则中用于：AgNO₃ + NaCl 生成 AgCl 白色沉淀（Ag⁺ + Cl⁻）。AgNO₃ 的氧化性、见光分解与银染色不在本阶段反应规则内，仅在安全提示中说明。',
    safety: {
      cid: '24470',
      cidName: 'silver nitrate',
      icsc: { card: '1116', name: 'silver nitrate' },
      summary:
        '硝酸银是强氧化剂（可助燃）、具腐蚀性，可致严重眼损伤和皮肤灼伤，吞食有毒；对水生生物毒性极高。见光或接触皮肤可析出银而染黑。本实验台使用 0.001–1 mol/L 的水溶液。',
      precautions: [
        '避光保存，远离可燃物和还原性物质；戴护目镜与手套。',
        '避免接触皮肤、眼和误食；含银废液回收，不得直排下水。',
        '银盐可使皮肤和衣物染黑（属操作提示，不是急性危害分类）。'
      ]
    }
  })
]

export function reagentById(id: string): ReagentRecord | undefined {
  return reagents.find(record => record.id === id)
}
