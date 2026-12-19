/**
 * 阶段 2 已登记的反应规则表（9 条定量规则 + 明确的 no-reaction 判定）。
 *
 * 规则是**显式、可检查**的：每个输入试剂组合要么匹配一条定量规则，要么命中
 * no-reaction 判定，要么返回 outside-model。运行时不会根据沉淀/气泡/颜色“猜产物”，
 * 也不会把未登记的组合说成“不反应”。
 *
 * 所有规则共用同一套模型边界（见 stage2Data.ts 的 v1-equilibrium-0.7.0）：25 °C、
 * 1 bar、稀溶液、Davies 活度系数、无动力学。规则中的 `assumptions`/`limitations`
 * 会合并进结果；`status` 只表示模型/数据覆盖等级，不等同于“实验测量真值”。
 */

import type { Confidence } from '../domain/contracts.ts'
import { cite, type Citation } from '../domain/provenance.ts'
import type { ReactionFamily, ReactionRule } from './types.ts'

const PHREEQC_KERNEL = cite(
  'usgs-phreeqc-3',
  'IPhreeqc 3.8.6-17100 + phreeqc.dat（v3.8.6）；25 °C 平衡求解与 Davies 活度系数',
  '平衡计算内核与运行数据库（第三方汇编，未逐项清权，只作运行数据）'
)

const PHREEQC_EQ_CONSTANTS = cite(
  'usgs-phreeqc-3',
  'phreeqc.dat 的 SOLUTION_SPECIES / PHASES 平衡常数（25 °C）',
  '内核使用的平衡常数；未逐条与 OpenStax 表值对齐，除基准覆盖者外不作 verified 依据'
)

const OPENSTAX_WATER = cite(
  'openstax-chemistry-2e',
  '§14.1 Autoionization of Water（25 °C 时 Kw = 1.0×10⁻¹⁴）',
  '中和/水解的化学计量与水的自偶电离依据'
)

const OPENSTAX_PRECIP = cite(
  'openstax-chemistry-2e',
  '§4.3 Classifying Chemical Reactions；§15.1 Precipitation and Dissolution；Appendix J',
  '沉淀反应分类与 Ksp 对照；Appendix J 的 BaSO₄ 值不采用（见基准 B 冲突说明）'
)

const OPENSTAX_GAS = cite(
  'openstax-chemistry-2e',
  '§15.1–15.2；§14.1、§14.3、Appendix H',
  '碳酸盐分步质子化与 CO₂ 逸出的反应分类及 Ka 对照'
)

const IUPAC_BASO4 = cite('iupac-didac-e16', 'IUPAC DIDAC E16, BaSO₄ example（Ksp = 1.1×10⁻¹⁰）', 'BaSO₄ 溶解平衡依据')

const WEISS_CO2 = cite(
  'weiss-1974',
  'Weiss (1974), Marine Chemistry 2(3):203–215, freshwater K₀ parameterization',
  'CO₂ 亨利常数依据（基准 C 复算）'
)

const NIST_GAS = cite(
  'nist-codata-2022',
  'NIST CODATA 2022, molar gas constant R = 8.314462618 J·mol⁻¹·K⁻¹',
  '理想气体物质的量换算依据'
)

const COMMON_LIMITATIONS: readonly string[] = [
  '本结果是 25 °C、1 bar 下 PHREEQC 平衡模型的计算值，不是实验测量真值；不包含动力学、速率或时间进程。',
  '适用于模型边界 v1-equilibrium-0.7.0 声明的稀溶液范围（Davies 活度系数）；超出边界时本服务不给出定量数值。',
  '阶段 3 起本服务已接入实验台定量面板，仅覆盖模型边界登记的组合与引导终点；界面动画、颜色、气泡仍是定性示意，不得据此推断结果。'
]

interface RuleInput {
  readonly id: string
  readonly family: ReactionFamily
  readonly title: string
  readonly equation: string
  readonly reactants: readonly string[]
  readonly status: 'verified' | 'estimated'
  readonly confidence: Confidence
  readonly hasGasPhase?: boolean
  readonly equilibriumPhases?: readonly string[]
  readonly summary: string
  readonly assumptions: readonly string[]
  readonly limitations: readonly string[]
  readonly citations: readonly Citation[]
}

function makeRule(input: RuleInput): ReactionRule {
  return {
    id: input.id,
    family: input.family,
    title: input.title,
    equation: input.equation,
    reactants: input.reactants,
    status: input.status,
    confidence: input.confidence,
    hasGasPhase: input.hasGasPhase ?? false,
    equilibriumPhases: input.equilibriumPhases ?? [],
    summary: input.summary,
    assumptions: input.assumptions,
    limitations: [...input.limitations, ...COMMON_LIMITATIONS],
    citations: input.citations
  }
}

// ---------------------------------------------------------------------------
// 9 条定量规则
// ---------------------------------------------------------------------------

const neutralizationCommon = [
  '强酸与强碱按 1:1 物质的量反应生成水；生成的盐按完全电离的旁观离子处理，不计混合热、体积收缩与蒸发。',
  '溶液初始按 pH 7（电荷平衡）建立；反应后 pH 由内核求解（质量作用定律 + Davies 活度系数）。'
]

export const reactionRules: readonly ReactionRule[] = [
  makeRule({
    id: 'neutralization-hcl-naoh',
    family: 'acid-base',
    title: '盐酸与氢氧化钠中和',
    equation: 'HCl + NaOH → NaCl + H₂O（H⁺ + OH⁻ → H₂O）',
    reactants: ['hcl', 'naoh'],
    status: 'verified',
    confidence: 'high',
    summary: '强酸强碱中和：生成 NaCl 与水；给出中和生成的水、剩余 H⁺ 与剩余 OH⁻、以及平衡 pH。',
    assumptions: [
      ...neutralizationCommon,
      'H⁺ 与 OH⁻ 的净反应按 H⁺ + OH⁻ → H₂O 计；中和生成的水量由限量试剂按化学计量给出（不区分水的同位素/溶剂交换）。',
      'HCl 视为完全电离的强酸；NaOH 视为完全电离的强碱。'
    ],
    limitations: [
      '不覆盖 H₂SO₄、弱酸（乙酸）或弱碱参与的中和；不覆盖加入指示剂/变色范围或滴定操作。',
      '本规则不给出“水的浓度”或实际水质量的变化；中和生成的水量与 1 kg 溶剂相比通常可忽略，仅作计量输出。'
    ],
    citations: [PHREEQC_KERNEL, PHREEQC_EQ_CONSTANTS, OPENSTAX_WATER]
  }),
  makeRule({
    id: 'neutralization-hcl-koh',
    family: 'acid-base',
    title: '盐酸与氢氧化钾中和',
    equation: 'HCl + KOH → KCl + H₂O（H⁺ + OH⁻ → H₂O）',
    reactants: ['hcl', 'koh'],
    status: 'verified',
    confidence: 'high',
    summary: '强酸强碱中和：生成 KCl 与水；给出中和生成的水、剩余 H⁺ 与剩余 OH⁻、以及平衡 pH。',
    assumptions: [
      ...neutralizationCommon,
      'H⁺ 与 OH⁻ 的净反应按 H⁺ + OH⁻ → H₂O 计；中和生成的水量由限量试剂按化学计量给出。',
      'HCl 视为完全电离的强酸；KOH 视为完全电离的强碱。'
    ],
    limitations: [
      '不覆盖 H₂SO₄、弱酸（乙酸）或弱碱参与的中和；K⁺ 与 Na⁺ 一样只作旁观离子，不与 Na⁺ 的活度差异做区分。'
    ],
    citations: [PHREEQC_KERNEL, PHREEQC_EQ_CONSTANTS, OPENSTAX_WATER]
  }),
  makeRule({
    id: 'neutralization-nh4cl-naoh',
    family: 'acid-base',
    title: '氯化铵与氢氧化钠反应（放出游离氨）',
    equation: 'NH₄Cl + NaOH → NaCl + NH₃·H₂O（NH₄⁺ + OH⁻ ⇌ NH₃ + H₂O）',
    reactants: ['nh4cl', 'naoh'],
    status: 'verified',
    confidence: 'high',
    summary:
      'NH₄⁺ 被 OH⁻ 去质子化生成游离 NH₃(aq)（写作 NH₃·H₂O 的实质），给出平衡氨量、剩余 NH₄⁺、剩余 OH⁻ 与 pH；NH₃ 留在液相，不模拟挥发。',
    assumptions: [
      'NH₄⁺ 与 OH⁻ 按 1:1 反应；NH₃ 以溶解态 NH₃(aq) 处理（不模拟 NH₃(g) 挥发或加热驱氨），开放体系/加热不在本规则范围。',
      'NH₄Cl 按强电解质完全电离（NH₄⁺、Cl⁻）记账；NH₄⁺ 的酸性与 NH₃ 的碱性由内核平衡常数处理。',
      '与基准 A（0.010 mol NH₄Cl 水解）共用同一套 NH₄⁺/NH₃ 平衡常数；本规则为与 NaOH 的化学计量反应，未设独立基准时沿用阶段 0 内核已验证的常数与容差。'
    ],
    limitations: [
      '只描述平衡后的溶解态物种；不给出氨气气味/逸出速率、加热驱氨或通风量。',
      '本规则以 NH₃(aq) 计“生成的氨”，不等同于“逸出的 NH₃ 气体”；若需气相 NH₃ 须另立带 GAS_PHASE 的规则并核验。'
    ],
    citations: [
      PHREEQC_KERNEL,
      PHREEQC_EQ_CONSTANTS,
      OPENSTAX_WATER,
      cite(
        'openstax-chemistry-2e',
        '§14.3 pH of Weak Acid and Weak Base Solutions（NH₄⁺ 的 Ka 由 NH₃ 的 Kb 推得）',
        'NH₄⁺/NH₃ 平衡依据'
      )
    ]
  }),
  makeRule({
    id: 'gas-hcl-na2co3',
    family: 'carbonate-gas',
    title: '碳酸钠与盐酸分步反应并放出二氧化碳',
    equation: 'Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂↑（分步：CO₃²⁻ + H⁺ → HCO₃⁻，HCO₃⁻ + H⁺ → H₂CO₃* → CO₂）',
    reactants: ['hcl', 'na2co3'],
    status: 'verified',
    confidence: 'high',
    hasGasPhase: true,
    summary:
      '碳酸钠分步质子化，生成的 H₂CO₃* 按 1.000 L 定容顶空分配为 CO₂(g) 与溶解态 CO₂；给出气相 CO₂、溶解态 CO₂、CO₂ 总量、剩余 HCO₃⁻/CO₃²⁻ 与 pH。',
    assumptions: [
      'CO₂ 的相间分配用 1.000 L 定容气相（初始 0 mol CO₂）与 phreeqc.dat 的 CO₂(g) 平衡常数；属于封闭、恒容的模型化顶空，不是开放大气。',
      'Na₂CO₃ 按强电解质完全电离（2 Na⁺、CO₃²⁻）记账；CO₃²⁻/HCO₃⁻ 的分布与 CO₂ 水合由内核求解；HSO₄⁻ 等无关物种不涉及。',
      '不按加入体积换算浓度；输入是加入的物质的量与水量（mol/kg 水），与基准 C 同为“1 kg 水、按物质的量投料”的口径。与基准 C 的 NaHCO₃ + HCl 终态同族（同为 NaCl + CO₂ 体系），但本规则的 Na⁺/Cl⁻ 背景为 0.2 mol/kg（基准 C 为 0.1 mol/kg）；实测结果仍在基准 C 的 pH 0.1 与物质的量 5% 容差内（见 docs/CALCULATION_MODEL.md）。'
    ],
    limitations: [
      '只覆盖 Na₂CO₃ 与 HCl；不覆盖 Na₂CO₃ 与其它酸、加热驱气、开放体系或体积/压力变化。',
      '不给出气泡速率、泡沫体积或逸出时间；CO₂ 总量只按气相与溶解态（CO₂(aq)/H₂CO₃* 合并）计，不含 HCO₃⁻/CO₃²⁻ 的碳。',
      '不模拟“滴加顺序/局部过量”的过程差异：输入按最终总量混合后一次性平衡求解；分步现象只由平衡分布体现。'
    ],
    citations: [PHREEQC_KERNEL, PHREEQC_EQ_CONSTANTS, OPENSTAX_GAS, WEISS_CO2, NIST_GAS]
  }),
  makeRule({
    id: 'gas-hcl-nahco3',
    family: 'carbonate-gas',
    title: '碳酸氢钠与盐酸反应放出二氧化碳',
    equation: 'NaHCO₃ + HCl → NaCl + H₂O + CO₂↑（H⁺ + HCO₃⁻ → H₂CO₃* → CO₂）',
    reactants: ['hcl', 'nahco3'],
    status: 'verified',
    confidence: 'high',
    hasGasPhase: true,
    summary:
      '碳酸氢钠被盐酸质子化为 H₂CO₃* 并分配为 CO₂(g)/溶解态 CO₂；给出气相 CO₂、溶解态 CO₂、CO₂ 总量、剩余 HCO₃⁻/CO₃²⁻ 与 pH。',
    assumptions: [
      'CO₂ 的相间分配用 1.000 L 定容气相（初始 0 mol CO₂）与 phreeqc.dat 的 CO₂(g) 平衡常数；属于封闭、恒容的模型化顶空，不是开放大气。',
      'NaHCO₃ 按强电解质完全电离（Na⁺、HCO₃⁻）记账；HCO₃⁻ 的两性平衡（与 H₂CO₃*/CO₃²⁻）由内核求解。'
    ],
    limitations: [
      '只覆盖 NaHCO₃ 与 HCl；不覆盖 NaHCO₃ 与其它酸、加热驱气、开放体系或体积/压力变化。',
      '不给出气泡速率、泡沫体积或逸出时间；CO₂ 总量只按气相与溶解态计，不含 HCO₃⁻/CO₃²⁻ 的碳。',
      '与基准 C 对照时，内核输入按 NaHCO₃ + HCl 折算为 Na⁺、Cl⁻、C(4) 各 0.1 mol/kg 水，和基准 C 的等效输入一致；参考模型的理想近似差异见基准 C 说明。'
    ],
    citations: [PHREEQC_KERNEL, PHREEQC_EQ_CONSTANTS, OPENSTAX_GAS, WEISS_CO2, NIST_GAS]
  }),
  makeRule({
    id: 'precipitation-bacl2-h2so4',
    family: 'precipitation',
    title: '氯化钡与硫酸生成硫酸钡沉淀',
    equation: 'BaCl₂ + H₂SO₄ → BaSO₄↓ + 2HCl（Ba²⁺ + SO₄²⁻ → BaSO₄↓）',
    reactants: ['bacl2', 'h2so4'],
    status: 'verified',
    confidence: 'high',
    equilibriumPhases: ['Barite'],
    summary:
      'Ba²⁺ 与 SO₄²⁻ 生成 BaSO₄(s)（Barite），同时 H⁺ 与 Cl⁻ 留在溶液；给出 BaSO₄ 沉淀量、溶解钡总量、溶解硫总量与 pH。',
    assumptions: [
      'BaSO₄(s) 以 phreeqc.dat 的 Barite 相建模，初始 0 mol、只允许生成；phreeqc.dat 的 log K = −9.97（Ksp ≈ 1.1×10⁻¹⁰）与 IUPAC DIDAC E16 的 1.1×10⁻¹⁰ 同量级，同一内核已由阶段 0 基准 B 在 0.005 mol/kg 体系核验；本规则把该常数用于 0.1 mol/kg、含 HSO₄⁻ 的体系，属同源常数的范围推广，未做直接实验对照。',
      'H₂SO₄ 按分析组分完全电离为 2 H⁺ + SO₄²⁻ 记账（第二步完全电离仅为记账；实际 HSO₄⁻ 平衡由内核求解）；BaCl₂ 按 Ba²⁺ + 2 Cl⁻ 记账。',
      '忽略 Ba²⁺/SO₄²⁻ 的络合以外的副反应；内核包含的 BaSO₄(aq)、HSO₄⁻ 等物种已计入“溶解钡/溶解硫”总量。'
    ],
    limitations: [
      '只覆盖 BaCl₂ 与 H₂SO₄；BaCl₂ 与 Na₂SO₄/K₂SO₄、Ba(OH)₂ 等组合未登记规则（返回 outside-model）。',
      '“溶解钡”与“溶解硫”是水相中该元素的总量（含自由离子与络合物），不是单一物种浓度；不给出浊度、沉降速率或颗粒大小。',
      '高浓度或含大量其他盐的体系超出 0.1 mol/kg 反应物上限，返回 outside-model。'
    ],
    citations: [PHREEQC_KERNEL, PHREEQC_EQ_CONSTANTS, IUPAC_BASO4, OPENSTAX_PRECIP]
  }),
  makeRule({
    id: 'hydrolysis-nh4cl',
    family: 'salt-hydrolysis',
    title: '氯化铵水解（弱酸性）',
    equation: 'NH₄Cl + H₂O ⇌ NH₃·H₂O + HCl（NH₄⁺ + H₂O ⇌ NH₃ + H₃O⁺）',
    reactants: ['nh4cl'],
    status: 'verified',
    confidence: 'high',
    summary:
      'NH₄⁺ 作为弱酸水解：给出平衡 pH、剩余 NH₄⁺、生成 NH₃(aq) 与剩余 H⁺；与基准 A（0.010 mol NH₄Cl / 1 kg 水）同口径。',
    assumptions: [
      'NH₄⁺ 的酸解离由 phreeqc.dat 处理（Ka(NH₄⁺) ≈ 5.6×10⁻¹⁰，25 °C，与 OpenStax §14.3 推导值一致）；Cl⁻ 只作旁观离子。',
      'NH₃ 以溶解态 NH₃(aq) 计，留在液相，不模拟挥发；H⁺ 以游离 H⁺ 的物质的量给出（不把“水解生成的 HCl”当作独立分子）。',
      '水解程度很小（0.1 mol/kg 时约 0.024%），数值对活度模型不敏感；基准 A 的内核结果与理想近似在 pH 容差 ±0.1 内。'
    ],
    limitations: [
      '只覆盖 NH₄Cl 单一溶质的水解；不覆盖 NH₄Cl 与其它盐/酸碱的混合（与 NaOH 的反应另有规则）。',
      '不给出指示剂变色范围、气味或加热逸氨；水解产生的 NH₃(aq) 量很小，不代表可观察到的氨味/氨气。'
    ],
    citations: [
      PHREEQC_KERNEL,
      PHREEQC_EQ_CONSTANTS,
      cite(
        'openstax-chemistry-2e',
        '§14.3 pH of Weak Acid and Weak Base Solutions（NH₄⁺ 的 Ka = 5.6×10⁻¹⁰ 推导）；Appendix H',
        'NH₄⁺ 弱酸水解依据'
      )
    ]
  }),
  makeRule({
    id: 'precipitation-cacl2-na2co3',
    family: 'precipitation',
    title: '氯化钙与碳酸钠生成碳酸钙沉淀（估算）',
    equation: 'CaCl₂ + Na₂CO₃ → CaCO₃↓ + 2NaCl（Ca²⁺ + CO₃²⁻ → CaCO₃↓）',
    reactants: ['cacl2', 'na2co3'],
    status: 'estimated',
    confidence: 'medium',
    equilibriumPhases: ['Calcite'],
    summary:
      '估算：Ca²⁺ 与 CO₃²⁻ 生成 CaCO₃(s)（内核 Calcite 相）；给出估算的 CaCO₃ 沉淀量、溶解钙总量、溶解无机碳总量与 pH。',
    assumptions: [
      'CaCO₃(s) 以 phreeqc.dat 的 Calcite 相建模，初始 0 mol、只允许生成；Na₂CO₃ 按 2 Na⁺ + CO₃²⁻、CaCl₂ 按 Ca²⁺ + 2 Cl⁻ 记账。',
      '因 Calcite 的平衡常数与 OpenStax Appendix J 的 Ksp(CaCO₃) = 8.7×10⁻⁹ 不一致（内核数据库为第三方汇编，未以本规则做直接基准），本结果只作估算。'
    ],
    limitations: [
      '估算：沉淀量与 pH 依赖 phreeqc.dat 的 Calcite 常数（对应 Ksp 约 3.3×10⁻⁹ 量级，而 OpenStax 表值 8.7×10⁻⁹），可能显著偏离教材口径；不得标为 verified，也不得当作实验测量值。',
      '真实体系还涉及 CaCO₃ 多晶型（方解石/文石/球霰石）、过饱和与动力学；本模型只给出单一固相热力学平衡的估算值。',
      '只覆盖 CaCl₂ 与 Na₂CO₃；Na₂CO₃ 水解与 Ca²⁺ 水解的耦合已由内核包含，但未单独核验。'
    ],
    citations: [
      PHREEQC_KERNEL,
      PHREEQC_EQ_CONSTANTS,
      OPENSTAX_PRECIP,
      cite(
        'openstax-chemistry-2e',
        '§15.1；Appendix J（Ksp(CaCO₃) = 8.7×10⁻⁹）',
        '仅用于对照：内核 Calcite 常数与表值不一致，故本规则为估算'
      )
    ]
  }),
  makeRule({
    id: 'hydrolysis-na2co3',
    family: 'salt-hydrolysis',
    title: '碳酸钠水解（碱性，估算）',
    equation: 'Na₂CO₃ + H₂O ⇌ NaHCO₃ + NaOH（CO₃²⁻ + H₂O ⇌ HCO₃⁻ + OH⁻）',
    reactants: ['na2co3'],
    status: 'estimated',
    confidence: 'medium',
    summary: '估算：CO₃²⁻ 水解生成 HCO₃⁻ 与 OH⁻；给出估算的 pH、HCO₃⁻、OH⁻ 与剩余 CO₃²⁻。',
    assumptions: [
      'Na₂CO₃ 按完全电离（2 Na⁺ + CO₃²⁻）记账；CO₃²⁻/HCO₃⁻/H₂CO₃* 的平衡与水的自偶电离由 phreeqc.dat 求解（Davies 活度系数）。',
      '本规则没有独立的阶段 0 基准：在 0.1 mol/kg 水平，Davies 活度模型与理想近似偏差约 0.28 pH，故只作估算、可信度 medium；低浓度时偏差减小。'
    ],
    limitations: [
      '估算：0.1 mol/kg 的碳酸钠体系离子强度约 0.3 mol/kg，已超出理想稀溶液近似；Davies 外推使 pH 约偏低 0.28 个 pH 单位（相对理想近似），无直接基准验证。',
      '本版模型边界限制：非沉淀/产气规则要求分析组分离子强度 I ≤ 0.5 mol/kg；0.1 mol/kg Na₂CO₃ 的 I≈0.3 在边界内，但 0.2 mol/kg 时 I≈0.6 将返回 outside-model（估算只在较低浓度可用）。',
      '只覆盖 Na₂CO₃ 单一溶质的水解；Na₂CO₃ 与其它试剂混合请见对应规则（如 HCl 产气、CaCl₂ 沉淀估算）或无规则时的 outside-model。'
    ],
    citations: [
      PHREEQC_KERNEL,
      PHREEQC_EQ_CONSTANTS,
      cite('openstax-chemistry-2e', '§14.3、Appendix H（H₂CO₃/HCO₃⁻ 的 Ka）；§15.1', '碳酸根水解的平衡常数对照'),
      cite('iupac-didac-e16', 'IUPAC DIDAC E16', '溶解/水解平衡的教学参考')
    ]
  })
]

const ruleMap = new Map(reactionRules.map(rule => [rule.id, rule]))

export function ruleById(id: string): ReactionRule | undefined {
  return ruleMap.get(id)
}

/** 把试剂 id 集合规范化为匹配键（排序后以 + 连接）。 */
export function reactantKey(reagentIds: readonly string[]): string {
  return [...new Set(reagentIds)].sort().join('+')
}

const rulesByReactants = new Map(reactionRules.map(rule => [reactantKey(rule.reactants), rule]))

/** 按输入试剂集合（无序、忽略重复）查找匹配规则；找不到返回 undefined。 */
export function findRuleFor(reagentIds: readonly string[]): ReactionRule | undefined {
  return rulesByReactants.get(reactantKey(reagentIds))
}

// ---------------------------------------------------------------------------
// no-reaction 判定（仅限已明确登记的惰性溶质/组合）
// ---------------------------------------------------------------------------

export interface NoReactionEntry {
  readonly reason: string
  readonly assumptions: readonly string[]
  readonly limitations: readonly string[]
  readonly citations: readonly Citation[]
}

/** 10 种单一溶质：溶于水只发生电离/分散，无已登记的可观察反应（不给出 pH 等数值）。 */
export const nonReactingSingles: readonly ({ readonly reagentId: string } & NoReactionEntry)[] = [
  {
    reagentId: 'hcl',
    reason: 'HCl 在水中完全电离为 H⁺ 与 Cl⁻；单一溶质不发生沉淀、产气、颜色变化或中和等可观察反应。',
    assumptions: ['只判断“无可观察反应”；不给出强酸溶液的 pH 或稀释计算。'],
    limitations: ['本判断不覆盖与其它试剂的混合（请按组合规则或 outside-model）。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§14.1–14.3', '强电解质电离与可观察反应分类')]
  },
  {
    reagentId: 'naoh',
    reason: 'NaOH 在水中完全电离为 Na⁺ 与 OH⁻；单一溶质不发生可观察反应。',
    assumptions: ['只判断“无可观察反应”；不给出强碱溶液的 pH。'],
    limitations: ['不覆盖与其它试剂的混合。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§14.1–14.3', '强电解质电离与可观察反应分类')]
  },
  {
    reagentId: 'koh',
    reason: 'KOH 在水中完全电离为 K⁺ 与 OH⁻；单一溶质不发生可观察反应。',
    assumptions: ['只判断“无可观察反应”；不给出强碱溶液的 pH。'],
    limitations: ['不覆盖与其它试剂的混合。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§14.1–14.3', '强电解质电离与可观察反应分类')]
  },
  {
    reagentId: 'h2so4',
    reason: 'H₂SO₄ 在水中电离提供 H⁺、HSO₄⁻ 与 SO₄²⁻；单一溶质不发生可观察反应（未给出 pH 或 HSO₄⁻ 二级电离的定量）。',
    assumptions: ['只判断“无可观察反应”；不把 HSO₄⁻ 的二级电离当作可观察现象，也不给出 pH。'],
    limitations: ['不覆盖与其它试剂的混合；与 NaOH/KOH 的中和本轮未登记定量规则（outside-model）。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§14.1–14.3、Appendix H', '酸的电离与可观察反应分类')]
  },
  {
    reagentId: 'cuso4',
    reason:
      'CuSO₄ 溶解给出 Cu²⁺ 与 SO₄²⁻（蓝色来自水合 Cu²⁺，不是新反应）；单一溶质不产生沉淀或气体，本判断不涉及 Cu²⁺ 的微弱水解。',
    assumptions: ['只判断“无沉淀/气泡/颜色变化等可观察反应”；不给出 pH，也不表示 Cu²⁺ 完全不水解。'],
    limitations: ['不覆盖与其它试剂的混合；Cu²⁺ 的微弱水解 pH 效应未登记规则，不能据本结果推断溶液酸碱性。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§15.1–15.2', '溶液颜色、电离与沉淀/气体反应分类')]
  },
  {
    reagentId: 'nacl',
    reason: 'NaCl 在水中完全电离为 Na⁺ 与 Cl⁻；单一溶质不发生可观察反应。',
    assumptions: ['只判断“无可观察反应”；不给出 pH（视为中性盐）。'],
    limitations: ['不覆盖与其它试剂的混合。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§14.3–14.4', '强电解质电离与中性盐')]
  },
  {
    reagentId: 'kcl',
    reason: 'KCl 在水中完全电离为 K⁺ 与 Cl⁻；单一溶质不发生可观察反应。',
    assumptions: ['只判断“无可观察反应”；不给出 pH（视为中性盐）。'],
    limitations: ['不覆盖与其它试剂的混合。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§14.3–14.4', '强电解质电离与中性盐')]
  },
  {
    reagentId: 'cacl2',
    reason: 'CaCl₂ 在水中完全电离为 Ca²⁺ 与 Cl⁻；单一溶质不发生可观察反应（不给出 pH）。',
    assumptions: ['只判断“无可观察反应”；不给出 Ca²⁺ 水解的 pH。'],
    limitations: ['不覆盖与其它试剂的混合。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§15.1–15.2', '强电解质电离与沉淀反应分类')]
  },
  {
    reagentId: 'agno3',
    reason:
      'AgNO₃ 在水中完全电离为 Ag⁺ 与 NO₃⁻；单一溶质不发生可观察反应（见光分解、与氯离子沉淀等均不在本判定范围）。',
    assumptions: ['只判断“无可观察反应”；不给出 pH，也不涉及 Ag⁺ 的水解或光化学。'],
    limitations: ['不覆盖与其它试剂的混合；AgCl 沉淀无内核数据，组合返回 outside-model。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§15.1–15.2', '可溶性盐电离与沉淀反应分类')]
  },
  {
    reagentId: 'bacl2',
    reason: 'BaCl₂ 在水中完全电离为 Ba²⁺ 与 Cl⁻；单一溶质不发生沉淀、产气或颜色变化等可观察反应。',
    assumptions: ['只判断“无可观察反应”；不给出 pH，也不涉及 Ba²⁺ 的络合或水解。'],
    limitations: ['不覆盖与其它试剂的混合；仅登记与 H₂SO₄ 的沉淀规则，其余组合返回 outside-model。'],
    citations: [cite('openstax-chemistry-2e', '§4.3、§15.1–15.2', '可溶性盐电离与沉淀反应分类')]
  }
]

/** 12 对惰性混合：共存时没有可观察反应（不给出 pH 等数值）。 */
const inertPair = (a: string, b: string): { readonly reactantIds: readonly [string, string] } & NoReactionEntry => ({
  reactantIds: [a, b],
  reason:
    '两者都是强电解质，混合后只共存各自的旁观离子（Na⁺/K⁺/H⁺/Ba²⁺/Cl⁻/OH⁻），无沉淀、气体或弱电解质生成，没有可观察反应。',
  assumptions: [
    '只判断“无可观察反应”；不给出混合后的 pH（强酸/强碱组合的 pH 仅作定性“不反应”判断，不作数值输出）。',
    '“不反应”仅指没有已登记的可观察现象；不推断速率或微观过程。'
  ],
  limitations: ['不覆盖与其它试剂的三元混合或后续加热；未登记组合返回 outside-model。'],
  citations: [cite('openstax-chemistry-2e', '§4.3、§4.2（强电解质与离子反应）', '离子共存与可观察反应分类')]
})

export const inertPairs: readonly ({ readonly reactantIds: readonly [string, string] } & NoReactionEntry)[] = [
  inertPair('nacl', 'kcl'),
  inertPair('nacl', 'hcl'),
  inertPair('nacl', 'naoh'),
  inertPair('nacl', 'koh'),
  inertPair('kcl', 'hcl'),
  inertPair('kcl', 'naoh'),
  inertPair('kcl', 'koh'),
  inertPair('nacl', 'bacl2'),
  inertPair('kcl', 'bacl2'),
  inertPair('hcl', 'bacl2'),
  inertPair('naoh', 'bacl2'),
  inertPair('koh', 'bacl2')
]

/** 明确超出本版模型范围、但已有定性观察/课程内容的组合（给出专门理由）。 */
export const explicitOutsideCombinations: readonly {
  readonly reactantIds: readonly string[]
  readonly reason: string
}[] = [
  {
    reactantIds: ['agno3', 'nacl'],
    reason: '定性规则登记 AgCl 白色沉淀，但 phreeqc.dat 不含 Ag⁺/AgCl(s) 平衡数据，本版不给定量结果。'
  },
  {
    reactantIds: ['agno3', 'kcl'],
    reason: '定性规则登记 AgCl 白色沉淀，但 phreeqc.dat 不含 Ag⁺/AgCl(s) 平衡数据，本版不给定量结果。'
  },
  {
    reactantIds: ['agno3', 'hcl'],
    reason: '定性规则登记 AgCl 白色沉淀，但 phreeqc.dat 不含 Ag⁺/AgCl(s) 平衡数据，本版不给定量结果。'
  },
  {
    reactantIds: ['cuso4', 'naoh'],
    reason: '定性规则登记 Cu(OH)₂ 蓝色沉淀，但 phreeqc.dat 不含 Cu(OH)₂(s) 固相，本版不给定量结果。'
  },
  {
    reactantIds: ['cuso4', 'koh'],
    reason: '定性规则登记 Cu(OH)₂ 蓝色沉淀，但 phreeqc.dat 不含 Cu(OH)₂(s) 固相，本版不给定量结果。'
  },
  {
    reactantIds: ['hac', 'naoh'],
    reason: '乙酸中和需要乙酸盐物种与 Ka，phreeqc.dat 未含乙酸盐，本版不给定量结果。'
  },
  {
    reactantIds: ['hac', 'koh'],
    reason: '乙酸中和需要乙酸盐物种与 Ka，phreeqc.dat 未含乙酸盐，本版不给定量结果。'
  },
  {
    reactantIds: ['h2so4', 'naoh'],
    reason: '本轮未登记 H₂SO₄ 与 NaOH 的定量规则（HSO₄⁻ 二级电离与 Na₂SO₄ 平衡需单独核验），返回 outside-model。'
  },
  {
    reactantIds: ['h2so4', 'koh'],
    reason: '本轮未登记 H₂SO₄ 与 KOH 的定量规则（HSO₄⁻ 二级电离与 K₂SO₄ 平衡需单独核验），返回 outside-model。'
  }
]

const explicitOutsideMap = new Map(
  explicitOutsideCombinations.map(entry => [reactantKey(entry.reactantIds), entry.reason])
)

/** 按输入试剂集合查无反应判定（单一惰性溶质或 12 对惰性混合）；不匹配返回 undefined。 */
export function findNoReaction(reagentIds: readonly string[]): NoReactionEntry | undefined {
  const distinct = [...new Set(reagentIds)]
  if (distinct.length === 1) {
    return nonReactingSingles.find(entry => entry.reagentId === distinct[0])
  }
  const key = reactantKey(distinct)
  const pair = inertPairs.find(entry => reactantKey(entry.reactantIds) === key)
  return pair
}

/** 查“明确超出范围”的专门理由（未匹配返回 undefined，由调用方给通用 outside-model 说明）。 */
export function findExplicitOutside(reagentIds: readonly string[]): string | undefined {
  return explicitOutsideMap.get(reactantKey(reagentIds))
}
