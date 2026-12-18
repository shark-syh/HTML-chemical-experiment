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
 * - 安全摘要以 PubChem GHS 汇总为底稿，并于 2026-12-18 直接核对 INCHEM 的
 *   ICSC 全文、NIOSH Pocket Guide 原条目与 ECHA 自有 API 的分类数据；中文为
 *   教学改写，不是官方译文。针对纯物质/浓品/粉尘或高浓度档的危害要点与相应
 *   操作提示，不等于 0.001–1 mol/L 稀溶液具有同等 CLP/GHS 分类，也不保证安全。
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

/** 安全资料直接核对日期；仅表示本轮对公开官方/官方镜像材料的复核，不是教师或机构审核。 */
const SAFETY_REVIEWED_ON = '2026-12-18'

/** 安全输入：摘要 + 注意事项 + 来源定位 + 直接核对范围。 */
interface SafetyInput {
  readonly summary: string
  readonly precautions: readonly string[]
  readonly cid: string
  readonly cidName: string
  readonly icsc?: { readonly card: string; readonly name: string }
  readonly niosh?: { readonly entry: string; readonly name: string; readonly note?: string }
  readonly reviewScope: string
}

function buildSafety(input: SafetyInput): SafetyInfo {
  const citations = [
    cite(
      'pubchem',
      `CID ${input.cid} — ${input.cidName}；GHS 分类汇总与安全要点（docs/evidence/ghs-summary-2026-12-17.json）`,
      '安全信息依据'
    ),
    cite(
      'echa-clp-inventory',
      '13 种试剂的协调分类与业界通报聚合（非逐份原始通知）；见 docs/evidence/safety-direct-audit-2026-12-18.md §4',
      '安全分类差异核对'
    )
  ]
  if (input.icsc) {
    citations.push(
      cite(
        'icsc',
        `ICSC ${input.icsc.card} — ${input.icsc.name}；INCHEM 镜像全文逐字核对（ILO 官网直连 403；见安全直核证据 §2）`,
        '安全信息直接核对'
      )
    )
  }
  if (input.niosh) {
    citations.push(
      cite(
        'niosh-pocket-guide',
        `NPG ${input.niosh.entry} — ${input.niosh.name}${input.niosh.note ? `；${input.niosh.note}` : ''}（cdc.gov 原条目直连核对，2026-12-18）`,
        '安全信息直接核对'
      )
    )
  }
  return {
    summary: input.summary,
    precautions: input.precautions,
    citations,
    reviewedOn: SAFETY_REVIEWED_ON,
    reviewScope: input.reviewScope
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
      icsc: { card: '0163', name: 'HYDROGEN CHLORIDE（气体，UN 1050）' },
      niosh: { entry: '0332', name: 'Hydrogen chloride', note: '页面明确覆盖溶液；IDLH 50 ppm、REL C 5 ppm' },
      reviewScope:
        '直接核对 ICSC 0163 全文（氢氯化物气体卡，不是盐酸溶液专卡；溶液见卡脚注 UN 1789）、NIOSH NPG 0332（含溶液条目）与 ECHA API 分类。酸雾/水溶液操作提示为教学改写。',
      summary:
        '盐酸是氯化氢的水溶液。ICSC 0163 是氯化氢气体卡（UN 1050）：气体具强腐蚀性，可致严重皮肤灼伤、眼损伤并刺激呼吸道；水溶液信息见该卡脚注（UN 1789）与 NPG 0332。本实验台仅使用 0.001–1 mol/L 稀溶液；1 mol/L（约 3.6%）低于 CLP 腐蚀/刺激分类阈值，但仍应避免入眼、入口和吸入酸雾。',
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
      niosh: { entry: '0565', name: 'Sodium hydroxide', note: 'IDLH 10 mg/m³、REL C 2 mg/m³' },
      reviewScope:
        '直接核对 ICSC 0360 全文、NIOSH NPG 0565 与 ECHA API 分类；1 mol/L 约 4%，按 EU CLP 浓度档属 Skin Corr. 1B；TLV 2 mg/m³（ceiling）为 ICSC 所载。',
      summary:
        '强碱，腐蚀性强；ICSC 0360 与 ECHA CLP 均显示可致严重皮肤灼伤和眼损伤，并可能刺激呼吸道、吞食有害。本实验台仅使用 0.001–1 mol/L 的水溶液，1 mol/L（约 4%）仍属 CLP Skin Corr. 1B。',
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
      icsc: { card: '0362', name: 'SULFURIC ACID（>51% 浓硫酸档）' },
      niosh: { entry: '0577', name: 'Sulfuric acid', note: 'IDLH 15 mg/m³、REL TWA 1 mg/m³；遇水剧烈反应' },
      reviewScope:
        '直接核对 ICSC 0362 全文（浓硫酸 >51% 档）、NIOSH NPG 0577 与 ECHA API 分类；1 mol/L 约 9.8%，按 CLP 属 5–15% 刺激档而非腐蚀档（密度取 1.0 的数量级估算）。',
      summary:
        '硫酸是强酸。ICSC 0362 为 >51% 浓硫酸卡：可致严重皮肤灼伤和眼损伤、吸入致命、可能腐蚀金属，稀释显著放热。本实验台仅用 0.001–1 mol/L 稀硫酸；1 mol/L（约 9.8%）按 CLP 属刺激档而非腐蚀档，仍须避免接触和吸入。',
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
      icsc: { card: '0751', name: 'COPPER SULFATE (anhydrous)' },
      reviewScope:
        '直接核对 ICSC 0751 全文（无水的白色吸湿晶体；蓝色为五水合物/水溶液特征）、ECHA API 分类；无 NPG 条目。TLV 0.2 mg/m³（以 Cu 烟计）/1 mg/m³（粉尘、雾）。',
      summary:
        'ICSC 0751 为无水硫酸铜（白色吸湿晶体）：吞食有害，可刺激皮肤和眼，对水生生物毒性极高；蓝色是五水合物或水溶液的特征。本实验台使用其 0.001–1 mol/L 水溶液。',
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
      reviewScope:
        '无 ICSC 卡、无 NPG 条目；核对 ECHA API（无协调分类，业界通报 89.21% 未分类）；安全要点依据 PubChem GHS 汇总。生理盐水/食盐用途不等于实验室化学品可食用。',
      summary:
        '氯化钠是食盐的主要成分；无 ICSC 卡与 NPG 条目。ECHA 无协调分类，约 89% 业界通报为未分类；PubChem 汇总以低危险或眼刺激为主。实验室溶液仍不可饮用，也不代表“绝对安全”。',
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
      reviewScope:
        '直接核对 ICSC 1135 全文与 ECHA API 分类（GHS 仅 Eye Irrit. 2，无 OEL）；无 NPG 条目。胃肠道刺激为健康效应描述，不是额外 GHS 分类。',
      summary:
        '碳酸钠（纯碱）水溶液呈碱性；ICSC 1135 的 GHS 分类为严重眼刺激（Eye Irrit. 2），无职业接触限值。粉尘或溶液可刺激眼和皮肤，误食可致胃肠道刺激；与酸混合放出二氧化碳，须防喷溅。',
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
      reviewScope:
        '无 ICSC 卡、无 NPG 条目；核对 ECHA API（无协调分类，业界通报 99.59% 未分类）；安全要点依据 PubChem 与常规实验室用水注意事项。',
      summary:
        '蒸馏水本身无毒、无腐蚀性；无 ICSC 卡与 NPG 条目，ECHA 无协调分类、PubChem 未列 GHS 危险分类。本实验台只把它作为溶剂与稀释用水；实验室用水不可饮用。',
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
      niosh: { entry: '0523', name: 'Potassium hydroxide', note: 'IDLH N.D.、REL C 2 mg/m³' },
      reviewScope:
        '直接核对 ICSC 0357 全文、NIOSH NPG 0523 与 ECHA API 分类；1 mol/L 约 5.6%，按 EU CLP 浓度档属 Skin Corr. 1A；TLV 2 mg/m³（ceiling）为 ICSC 所载。',
      summary:
        '强碱，腐蚀性强；ICSC 0357 显示可致严重皮肤灼伤和眼损伤、吞食有害并可能刺激呼吸道。本实验台仅使用 0.001–1 mol/L 的水溶液，1 mol/L（约 5.6%）仍属 CLP Skin Corr. 1A。',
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
      icsc: { card: '1184', name: 'CALCIUM CHLORIDE (anhydrous)' },
      reviewScope:
        '直接核对 ICSC 1184 全文（无水物；UN GHS 严重皮肤灼伤/眼损伤/呼吸道刺激/吞食可能有害）与 ECHA CLP 协调分类（仅 Eye Irrit. 2, H319）；两套口径并列保留，未用较轻的 CLP 分类覆盖 ICSC。采购形态（无水/水合）未确认。',
      summary:
        'ICSC 1184 为无水氯化钙（UN GHS）：造成严重皮肤灼伤和眼损伤、可能引起呼吸道刺激、吞食可能有害；ECHA CLP 协调分类仅为 Eye Irrit. 2（H319），两套口径并存。本实验台使用 0.001–1 mol/L 水溶液；称量、配制仍需护目镜并防粉尘，溶解可能放热。',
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
      niosh: { entry: '0002', name: 'Acetic acid', note: 'IDLH 50 ppm、REL TWA 10 ppm / ST 15 ppm' },
      reviewScope:
        '直接核对 ICSC 0363 全文（冰乙酸/高浓度档，UN 2789 指 ≥80%）、NIOSH NPG 0002 与 ECHA API 分类；1 mol/L 约 6%，按 CLP 未达 10–25% 刺激档，但仍有酸味刺激；冰乙酸易燃+腐蚀。',
      summary:
        '乙酸（醋酸）是弱酸。ICSC 0363 对应冰乙酸/高浓度档：易燃、可致严重皮肤灼伤和眼损伤；稀溶液仍有刺激性酸味，可刺激眼和呼吸道。本实验台仅使用 0.001–1 mol/L 水溶液（1 mol/L 约 6%），不涉及冰乙酸。',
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
      reviewScope:
        '直接核对 ICSC 1044 全文（明确未按 GHS 分类；>50 °C 分解）与 ECHA API（无协调分类）；无 NPG 条目。水溶液弱碱性、低刺激为常规性质描述。',
      summary:
        '碳酸氢钠（小苏打）：ICSC 1044 明确未按 GHS 分类，ECHA 无协调分类，PubChem 未列入 GHS 危险分类；水溶液呈弱碱性、刺激性低，>50 °C 可分解。与酸反应放出二氧化碳，须防止喷溅。',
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
      reviewScope:
        '直接核对 ICSC 1450 全文（2003 年旧卡，GHS 栏空白；正文称刺激眼和呼吸道，大量摄入可影响心血管系统并导致心律失常）与 ECHA API（无协调分类，93.27% 业界通报未分类）；无 NPG 条目。',
      summary:
        '氯化钾：ICSC 1450（2003 旧卡）GHS 栏未列分类；正文称粉尘可刺激眼和呼吸道，大量摄入可影响心血管系统并导致心律失常。ECHA 无协调分类，多数业界通报未分类。本实验台使用 0.001–1 mol/L 水溶液，仍不可食用或替代补剂。',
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
      niosh: {
        entry: '0557',
        name: 'Silver (metal dust and soluble compounds, as Ag)',
        note: '银的可溶化合物通用条目，非 AgNO3 专页；IDLH 10 mg/m³ as Ag、REL TWA 0.01 mg/m³'
      },
      reviewScope:
        '直接核对 ICSC 1116 全文（Harmful if swallowed）、NIOSH NPG 0557（银的可溶化合物通用条目，非 AgNO3 专页）与 ECHA API 分类（协调分类未列急性经口，少量业界通报含 H302）；见光变灰与银染色为操作提示。',
      summary:
        'ICSC 1116 为硝酸银：强氧化剂（可助燃）、具腐蚀性，可致严重眼损伤和皮肤灼伤，吞食有害（Harmful if swallowed）；对水生生物毒性极高。ECHA 协调分类未列急性经口，但部分业界通报含 H302。见光变灰、接触皮肤或衣物染黑属操作提示。',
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
