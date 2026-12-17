/**
 * 已登记的平衡常数与物理常数（阶段 1 数据层）。
 *
 * 每个常数登记：数值与单位、定义式、适用的温度/压力、假设、来源定位，以及存在
 * 来源冲突时的备选值。常数只是“可核验的数据”，本文件不实现任何平衡计算；
 * 基准的参考值见 data/benchmarks.ts。数值选择与冲突处理记录在 docs/DATA_MODEL.md。
 */

import type { ConstantRecord } from '../contracts.ts'
import { cite } from '../provenance.ts'
import { quantity } from '../units.ts'

const T25 = quantity(298.15, 'K')
const P1BAR = quantity(1, 'bar')
const ATM_IN_BAR = 1.01325

const OPENSTAX = 'openstax-chemistry-2e'
const IUPAC = 'iupac-didac-e16'

const waterAutoionization: ConstantRecord = {
  id: 'kw',
  symbol: 'Kw',
  name: '水的离子积常数',
  kind: 'water-autoionization',
  value: quantity(1e-14, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'H₂O(l) ⇌ H⁺(aq) + OH⁻(aq)；Kw = a(H⁺)·a(OH⁻)',
  assumptions: [
    '25 °C、1 bar 附近的标准态活度；稀溶液中活度系数按 1 处理',
    '本阶段只登记常数，不实现活度系数修正或温度依赖（不把 25 °C 的值外推到其他温度）'
  ],
  dataStatus: 'verified',
  citations: [
    cite(OPENSTAX, '§14.1 Brønsted-Lowry Acids and Bases — Autoionization of Water', '原文：at 25 °C, Kw = 1.0 × 10⁻¹⁴')
  ],
  alternates: [],
  note: '采用 OpenStax §14.1 的 25 °C 值 1.0×10⁻¹⁴；不登记 0 °C、50 °C、100 °C 等其他温度的值。基准 A/B/C 的参考模型均按该值使用。'
}

const ammoniumKa: ConstantRecord = {
  id: 'ka-nh4',
  symbol: 'Ka(NH₄⁺)',
  name: '铵根离子的酸解离常数',
  kind: 'acid-dissociation',
  value: quantity(5.6e-10, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'NH₄⁺(aq) ⇌ H⁺(aq) + NH₃(aq)；Ka = a(H⁺)·a(NH₃)/a(NH₄⁺)',
  assumptions: [
    '25 °C、1 bar 附近的标准态活度；稀溶液中活度系数按 1 处理',
    '数值由 OpenStax §14.3 原文根据 NH₃ 的 Kb = 1.8×10⁻⁵ 与 Kw = 1.0×10⁻¹⁴ 推得 Ka = Kw/Kb = 5.6×10⁻¹⁰；按原文的两位有效数字记录'
  ],
  dataStatus: 'verified',
  citations: [
    cite(
      OPENSTAX,
      '§14.3 Relative Strengths of Acids and Bases — Ka for NH₄⁺ = 5.6 × 10⁻¹⁰',
      '原文由 NH₃ 的 Kb 与 Kw 推得；Appendix H 的弱酸表没有 NH₄⁺ 条目'
    )
  ],
  alternates: [],
  note: '基准 A（NH₄Cl 弱酸盐水解）的参考 pH 5.626 以同一组常数（Kw = 1.0×10⁻¹⁴、Ka = 5.6×10⁻¹⁰、NH₄Cl 0.010 mol/kgw）在理想模型下独立计算。'
}

const aceticAcidKa: ConstantRecord = {
  id: 'ka-hac',
  symbol: 'Ka(CH₃COOH)',
  name: '乙酸（醋酸）的酸解离常数',
  kind: 'acid-dissociation',
  value: quantity(1.8e-5, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'CH₃COOH(aq) ⇌ H⁺(aq) + CH₃COO⁻(aq)；Ka = a(H⁺)·a(CH₃COO⁻)/a(CH₃COOH)',
  assumptions: [
    '25 °C、1 bar 附近的标准态活度；稀溶液中活度系数按 1 处理',
    '不把该值外推到其他温度；不把它与乙酸浓度 0.1–1 mol/L 下的活度系数修正混用'
  ],
  dataStatus: 'verified',
  citations: [
    cite(
      OPENSTAX,
      'Appendix H — Ionization Constants of Weak Acids (acetic acid, 25 °C)',
      '表中列 CH₃COOH 的 Ka = 1.8×10⁻⁵'
    )
  ],
  alternates: [],
  note: '乙酸试剂已在实验台登记；本阶段没有乙酸的定量基准，也不把此常数用于界面读数。高浓度乙酸溶液的活度系数偏离 1，若要定量使用需另行说明适用范围。'
}

const carbonicKa1: ConstantRecord = {
  id: 'ka1-h2co3',
  symbol: 'Ka1(H₂CO₃)',
  name: '碳酸的一级酸解离常数',
  kind: 'acid-dissociation',
  value: quantity(4.3e-7, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'H₂CO₃(aq) ⇌ H⁺(aq) + HCO₃⁻(aq)；Ka1 = a(H⁺)·a(HCO₃⁻)/a(H₂CO₃)',
  assumptions: [
    '25 °C、1 bar 附近的标准态活度；稀溶液中活度系数按 1 处理',
    '按 OpenStax 的口径，4.3×10⁻⁷ 对应溶解 CO₂ 体系的表观一级电离（H₂CO₃*）；本层不另设 CO₂(aq) 物种，基准 C 直接把 H₂CO₃(aq) 作为一级电离前体，并用 K₀ 连接 CO₂(g) 与 H₂CO₃(aq)'
  ],
  dataStatus: 'verified',
  citations: [
    cite(
      OPENSTAX,
      'Appendix H — Ionization Constants of Weak Acids (carbonic acid, 25 °C)',
      '表中列 H₂CO₃ 的 Ka1 = 4.3×10⁻⁷'
    )
  ],
  alternates: [],
  note: '基准 C（NaHCO₃ 酸化与 CO₂ 逸出）的参考模型用 Ka1 = 4.3×10⁻⁷、Ka2 = 4.7×10⁻¹¹、Kw = 1.0×10⁻¹⁴ 与 K₀ 联立；模型假设与推导见 benchmarks.ts。'
}

const carbonicKa2: ConstantRecord = {
  id: 'ka2-h2co3',
  symbol: 'Ka2(H₂CO₃)',
  name: '碳酸的二级酸解离常数',
  kind: 'acid-dissociation',
  value: quantity(4.7e-11, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'HCO₃⁻(aq) ⇌ H⁺(aq) + CO₃²⁻(aq)；Ka2 = a(H⁺)·a(CO₃²⁻)/a(HCO₃⁻)',
  assumptions: [
    '25 °C、1 bar 附近的标准态活度；稀溶液中活度系数按 1 处理',
    '不把该值外推到其他温度；不用于高离子强度或高浓度体系'
  ],
  dataStatus: 'verified',
  citations: [
    cite(
      OPENSTAX,
      'Appendix H — Ionization Constants of Weak Acids (carbonic acid, 25 °C)',
      '可见表列 HCO₃⁻ 的 Ka2 = 4.7×10⁻¹¹'
    )
  ],
  alternates: [
    {
      value: quantity(5.6e-11, '1'),
      note: 'OpenStax Appendix H 同一页面的无障碍文本版本写作 5.6×10⁻¹¹，与可见表 4.7×10⁻¹¹ 互相矛盾；本数据层采用可见表值，此备选值只登记页面内部的冲突，不用于任何计算。',
      citations: [cite(OPENSTAX, 'Appendix H — 无障碍文本版本（同一页）', '页面内部不一致的 HCO₃⁻ Ka2 值')]
    }
  ],
  note: '坚持采用可见表的 4.7×10⁻¹¹，并在数据来源登记与文档中披露该页面内部不一致；两值相差约 19%，在基准 C 的参考推导中影响出现在 CO₃²⁻ 的痕量分布上，不改变顶空 CO₂ 的参考值（至显示精度）。'
}

const bariteKsp: ConstantRecord = {
  id: 'ksp-baso4',
  symbol: 'Ksp(BaSO₄)',
  name: '硫酸钡的溶度积',
  kind: 'solubility-product',
  value: quantity(1.1e-10, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'BaSO₄(s) ⇌ Ba²⁺(aq) + SO₄²⁻(aq)；Ksp = a(Ba²⁺)·a(SO₄²⁻)',
  assumptions: [
    '25 °C、1 bar 附近的稀水溶液；活度系数按 1 处理',
    '固相为纯 BaSO₄(s)，其活度按 1 计；不考虑离子对与络合'
  ],
  dataStatus: 'verified',
  citations: [
    cite(
      IUPAC,
      'E16 — Heterogeneous equilibria: solubility products of poorly soluble ionic compounds (BaSO₄)',
      '采用值 Ksp(BaSO₄) = 1.1×10⁻¹⁰（25 °C）'
    )
  ],
  alternates: [
    {
      value: quantity(2.3e-8, '1'),
      note: 'OpenStax Chemistry 2e Appendix J 当前页面列 BaSO₄ 的 Ksp = 2.3×10⁻⁸，与 IUPAC E16 的 1.1×10⁻¹⁰ 相差约 200 倍；该条目判定为不可靠/与公认值冲突，本数据层不采用，仅登记备选值以保留来源差异。',
      citations: [
        cite(OPENSTAX, 'Appendix J — Solubility Products (BaSO₄, 25 °C)', '该附录当前列 2.3×10⁻⁸，与 IUPAC 值冲突')
      ]
    }
  ],
  note: '基准 B（重晶石沉淀）的参考模型用 1.1×10⁻¹⁰ 与阶段 0 参考推导一致；若改用 OpenStax 的 2.3×10⁻⁸，沉淀量与 pH 将完全不同，因此不得悄悄替换。OpenStax 同附录的 AgCl、CaCO₃、Cu(OH)₂ 值与常见手册一致，仍被采用（见下）。'
}

const agclKsp: ConstantRecord = {
  id: 'ksp-agcl',
  symbol: 'Ksp(AgCl)',
  name: '氯化银的溶度积',
  kind: 'solubility-product',
  value: quantity(1.6e-10, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'AgCl(s) ⇌ Ag⁺(aq) + Cl⁻(aq)；Ksp = a(Ag⁺)·a(Cl⁻)',
  assumptions: [
    '25 °C、1 bar 附近的稀水溶液；活度系数按 1 处理',
    '纯 AgCl(s) 活度按 1 计；不考虑 AgCl 的络合离子（如 AgCl₂⁻）'
  ],
  dataStatus: 'verified',
  citations: [cite(OPENSTAX, 'Appendix J — Solubility Products (AgCl, 25 °C)', '表中列 AgCl 的 Ksp = 1.6×10⁻¹⁰')],
  alternates: [],
  note: 'OpenStax Appendix J 列 1.6×10⁻¹⁰（25 °C），与常见手册值一致。本阶段只登记常数与物种；没有 AgCl 的定量基准，实验台的白色沉淀现象仍由定性规则描述，不由此值计算。'
}

const caco3Ksp: ConstantRecord = {
  id: 'ksp-caco3',
  symbol: 'Ksp(CaCO₃)',
  name: '碳酸钙的溶度积',
  kind: 'solubility-product',
  value: quantity(8.7e-9, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'CaCO₃(s) ⇌ Ca²⁺(aq) + CO₃²⁻(aq)；Ksp = a(Ca²⁺)·a(CO₃²⁻)',
  assumptions: [
    '25 °C、1 bar 附近的稀水溶液；活度系数按 1 处理',
    '按方解石型 CaCO₃(s) 的单一固相处理，不区分晶型（方解石/文石/无定形）'
  ],
  dataStatus: 'verified',
  citations: [cite(OPENSTAX, 'Appendix J — Solubility Products (CaCO₃, 25 °C)', '表中列 CaCO₃ 的 Ksp = 8.7×10⁻⁹')],
  alternates: [],
  note: 'OpenStax Appendix J 列 8.7×10⁻⁹（按 CaCO₃(s) 作为单一固相），本层不细分晶型；本阶段只登记数据，不接入定量计算。'
}

const cuoh2Ksp: ConstantRecord = {
  id: 'ksp-cuoh2',
  symbol: 'Ksp(Cu(OH)₂)',
  name: '氢氧化铜(II)的溶度积',
  kind: 'solubility-product',
  value: quantity(2.2e-20, '1'),
  temperature: T25,
  pressure: P1BAR,
  definition: 'Cu(OH)₂(s) ⇌ Cu²⁺(aq) + 2OH⁻(aq)；Ksp = a(Cu²⁺)·a(OH⁻)²',
  assumptions: [
    '25 °C、1 bar 附近的稀水溶液；活度系数按 1 处理',
    '纯 Cu(OH)₂(s) 活度按 1 计；不考虑 Cu²⁺ 的羟基络合与碱式盐'
  ],
  dataStatus: 'verified',
  citations: [cite(OPENSTAX, 'Appendix J — Solubility Products (Cu(OH)₂, 25 °C)', '表中列 Cu(OH)₂ 的 Ksp = 2.2×10⁻²⁰')],
  alternates: [],
  note: 'OpenStax Appendix J 列 2.2×10⁻²⁰（25 °C），与常见手册值一致。本阶段只登记常数与物种；实验台的 Cu(OH)₂ 蓝色沉淀由定性规则描述，不由此值计算。'
}

const co2Henry: ConstantRecord = {
  id: 'henry-co2',
  symbol: 'K₀(CO₂)',
  name: '二氧化碳的亨利常数（淡水）',
  kind: 'henry',
  value: quantity(0.034061037478270446, 'mol/(kgw·atm)'),
  temperature: T25,
  pressure: quantity(ATM_IN_BAR, 'bar'),
  definition: 'CO₂(g) ⇌ CO₂(aq)；K₀ = m(CO₂(aq)) / p(CO₂)，其中 p(CO₂) 以 atm 计',
  assumptions: [
    '25 °C（T = 298.15 K）、淡水（盐度 0）条件；压力基准 1 atm = 1.01325 bar',
    '由 Weiss (1974) 的淡水 CO₂ 溶解度参数化计算：K₀ = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100))，T 以 K 计',
    '公式按 Dickson & Goyet (1991) 手册 p.100 的转录使用；本仓库在 T = 298.15 K 直接复算得 0.034061037478270446 mol·kgw⁻¹·atm⁻¹',
    '适用于稀溶液与低分压；高盐度、其他温度或高压下的适用性未核验，本层不保证'
  ],
  dataStatus: 'verified',
  citations: [
    cite(
      'weiss-1974',
      '淡水 CO₂ 溶解度参数化（Weiss 1974；由 Dickson & Goyet 1991, p.100 转录）',
      '原始论文；本层只引用公式与复算结果，不复制原文'
    ),
    cite('dickson-goyet-1991', 'p.100 — Weiss (1974) 公式转录', '参数化公式的转录来源')
  ],
  alternates: [],
  note: '数值由本仓库按公式在 T = 298.15 K 直接复算（K₀ = 0.034061037478270446 mol·kgw⁻¹·atm⁻¹），不是从阶段 0 试件输出反推。基准 C 的参考模型把 K₀、R 与 Ka1 联立；阶段 0 的 PHREEQC 实测采用同一数量级的 K₀，见 docs/PHREEQC_FEASIBILITY.md 与 docs/evidence/。'
}

const gasConstant: ConstantRecord = {
  id: 'gas-constant-r',
  symbol: 'R',
  name: '摩尔气体常数',
  kind: 'gas-constant',
  value: quantity(8.314462618, 'J/(mol·K)'),
  temperature: null,
  pressure: null,
  definition: '理想气体状态方程 pV = nRT 中的摩尔气体常数；R = 8.314462618 J·mol⁻¹·K⁻¹（精确值）',
  assumptions: [
    '取 NIST CODATA 2022 的 SI 精确值；换算为 L·atm·mol⁻¹·K⁻¹ 时用 1 atm = 101.325 kPa，得 0.082057366... L·atm·mol⁻¹·K⁻¹',
    '用于理想气体假设；基准 C 中 CO₂ 分压约 1 atm 量级，非理想性未修正'
  ],
  dataStatus: 'verified',
  citations: [
    cite('nist-codata-2022', 'Molar gas constant R — 8.314462618 J·mol⁻¹·K⁻¹（exact）', 'CODATA 2022 推荐值')
  ],
  alternates: [],
  note: '普适常数，无温度/压力适用条件。基准 C 的参考推导以 R = 0.082057366 L·atm·mol⁻¹·K⁻¹ 使用（由 8.314462618 / 101.325 换算）。'
}

export const constants: readonly ConstantRecord[] = [
  waterAutoionization,
  ammoniumKa,
  aceticAcidKa,
  carbonicKa1,
  carbonicKa2,
  bariteKsp,
  agclKsp,
  caco3Ksp,
  cuoh2Ksp,
  co2Henry,
  gasConstant
]

export function constantById(id: string): ConstantRecord | undefined {
  return constants.find(record => record.id === id)
}
