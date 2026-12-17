/**
 * 阶段 0 已实测的三组基准案例（离线参考，不是界面预测）。
 *
 * 每个案例同时记录：
 * 1. 体系输入（水质量、温度、压力、分析组分、气相/平衡相），与阶段 0 试件的 PHREEQC
 *    输入一一对应（mol/kgw 数值 × 1 kg 水 = mol；组分用本层物种 id 表示）；
 * 2. 独立参考模型（理想近似）的 pH 与物质的量、容差、依据、推导与来源；
 * 3. 阶段 0 PHREEQC WASM 试件的实测值（来自 docs/evidence/feasibility-browser-evidence.json，
 *    由 tests/data.test.mjs 与证据文件交叉核对）。
 *
 * 这些参考值只用于“内核输出是否落在给定容差内”的离线对比；它们不是实验真值，
 * 也不代表阶段 1 已实现通用平衡计算或已把计算接入学生界面（见 data/boundaries.ts）。
 * 容差：pH 绝对 ±0.1；物质的量相对 5%（与 开发计划.md 的验收标准一致）。
 */

import type {
  BenchmarkCase,
  ConstantRecord,
  EquilibriumPhaseInput,
  GasPhaseInput,
  SolutionComponent
} from '../contracts.ts'
import { cite } from '../provenance.ts'
import { quantity } from '../units.ts'

const T25 = quantity(298.15, 'K')
const P1BAR = quantity(1, 'bar')
const WATER_1KG = quantity(1, 'kg')

const mol = (value: number) => quantity(value, 'mol')

const OPENSTAX = 'openstax-chemistry-2e'
const IUPAC = 'iupac-didac-e16'
const WEISS = 'weiss-1974'
const DICKSON_GOYET = 'dickson-goyet-1991'
const NIST = 'nist-codata-2022'

const pH_TOLERANCE = { kind: 'absolute', value: quantity(0.1, 'pH') } as const
const AMOUNT_TOLERANCE = { kind: 'relative', fraction: 0.05 } as const

const EVIDENCE_FILE = 'docs/evidence/feasibility-browser-evidence.json'

// 来源定位（供参考值与案例共用，避免字符串漂移）。
const LOC_KA_NH4 =
  '§14.3 Relative Strengths of Acids and Bases — Ka for NH₄⁺ = 5.6 × 10⁻¹⁰（由 Kb(NH₃) = 1.8×10⁻⁵ 与 Kw = 1.0×10⁻¹⁴ 推得）'
const LOC_KW = '§14.1 Brønsted-Lowry Acids and Bases — Autoionization of Water（25 °C，Kw = 1.0×10⁻¹⁴）'
const LOC_KA1 = 'Appendix H — Ionization Constants of Weak Acids (carbonic acid, 25 °C；Ka1 = 4.3×10⁻⁷)'
const LOC_KSP_BASO4 =
  'E16 — Heterogeneous equilibria: solubility products of poorly soluble ionic compounds (BaSO₄, 25 °C；Ksp = 1.1×10⁻¹⁰)'
const LOC_K0_WEISS = '淡水 CO₂ 溶解度参数化（Weiss 1974；由 Dickson & Goyet 1991, p.100 转录）'
const LOC_K0_HANDBOOK = 'p.100 — Weiss (1974) 淡水 CO₂ 溶解度公式转录'
const LOC_R = 'Molar gas constant R — 8.314462618 J·mol⁻¹·K⁻¹（exact，CODATA 2022）'

// ---------------------------------------------------------------------------
// 基准 A：氯化铵弱酸盐水解
// 参考：Ka(NH₄⁺) = 5.6×10⁻¹⁰；x²/(0.010 − x) = Ka；x = 2.3661519298048697×10⁻⁶
// ---------------------------------------------------------------------------

const A_X = 2.3661519298048697e-6
const A_NH4 = 0.01 - A_X
const A_PH = 5.625957372912866

const ammoniumHydrolysis: BenchmarkCase = {
  id: 'acid-base',
  code: 'A',
  title: '基准 A：氯化铵弱酸盐水解',
  reactionFamily: 'acid-base',
  focus: 'ph',
  summary:
    '0.010 mol NH₄Cl 溶于 1 kg 水（25 °C、1 bar）。NH₄⁺ 作为一元弱酸部分电离；理想参考模型给出 pH 5.626，阶段 0 PHREEQC 实测 pH 5.6660（误差 +0.0401，在 ±0.1 内）。',
  conditionsNotes: [
    '25 °C（298.15 K）、1 bar；1 kg 水，不另计溶质体积变化',
    '分析组分：NH₄⁺ 0.010 mol、Cl⁻ 0.010 mol（相当于 0.010 mol·kgw⁻¹ NH₄Cl）',
    '初始 pH 不固定：阶段 0 输入用 pH 7 charge，由电荷平衡求平衡 pH；参考模型不以初始 pH 为约束',
    '参考模型假设理想稀溶液，忽略活度系数、NH₃ 挥发与水的自电离；无气相、无固相'
  ],
  input: {
    waterMass: WATER_1KG,
    temperature: T25,
    pressure: P1BAR,
    components: [
      { speciesId: 'NH4+(aq)', amount: mol(0.01) },
      { speciesId: 'Cl-(aq)', amount: mol(0.01) }
    ],
    gasPhase: null,
    equilibriumPhases: []
  },
  reference: {
    ph: {
      id: 'ph',
      label: '平衡 pH',
      value: quantity(A_PH, 'pH'),
      tolerance: pH_TOLERANCE,
      basis:
        '25 °C 理想稀溶液；0.010 mol·kgw⁻¹ NH₄Cl；Ka(NH₄⁺) = 5.6×10⁻¹⁰（OpenStax §14.3）；忽略活度系数、NH₃ 挥发与水的自电离。',
      derivation:
        '设 x = [H⁺] = [NH₃]（mol·kgw⁻¹）。NH₄⁺ 初始 0.010 mol·kgw⁻¹，平衡时 NH₄⁺ = 0.010 − x。Ka = x²/(0.010 − x) = 5.6×10⁻¹⁰，取正根 x = (−Ka + √(Ka² + 4·Ka·0.010))/2 = 2.3661519298048697×10⁻⁶；pH_ref = −log₁₀(x) = 5.625957372912866。',
      citations: [cite(OPENSTAX, LOC_KA_NH4, 'Ka(NH₄⁺) 的取值依据')]
    },
    amounts: [
      {
        id: 'ammonia',
        label: 'NH₃(aq) 的物质的量',
        value: mol(A_X),
        speciesId: 'NH3(aq)',
        tolerance: AMOUNT_TOLERANCE,
        basis: '参考模型：x = [NH₃] = [H⁺] = 2.3661519298048697×10⁻⁶ mol·kgw⁻¹；水质量为 1 kg，故 n(NH₃) = x × 1 kg。',
        derivation:
          'x 为 x²/(0.010 − x) = Ka(NH₄⁺) = 5.6×10⁻¹⁰ 的正根（同 pH 参考）；n(NH₃) = 2.3661519298048697×10⁻⁶ mol·kgw⁻¹ × 1 kg = 2.3661519298048697×10⁻⁶ mol。',
        citations: [cite(OPENSTAX, LOC_KA_NH4, 'Ka(NH₄⁺) 的取值依据')]
      },
      {
        id: 'free-h',
        label: 'H⁺(aq) 的物质的量',
        value: mol(A_X),
        speciesId: 'H+(aq)',
        tolerance: AMOUNT_TOLERANCE,
        basis:
          '参考模型假设 H⁺ 只来自 NH₄⁺ 的电离，[H⁺] = [NH₃] = x；忽略水的自电离（其贡献为 Kw/x ≈ 4×10⁻⁹ mol·kgw⁻¹，相对 x 可忽略）。',
        derivation:
          '同 pH 参考：x = 2.3661519298048697×10⁻⁶ mol·kgw⁻¹；水质量 1 kg，故 n(H⁺) = x × 1 kg = 2.3661519298048697×10⁻⁶ mol。',
        citations: [cite(OPENSTAX, LOC_KA_NH4, 'Ka(NH₄⁺) 的取值依据')]
      },
      {
        id: 'ammonium',
        label: 'NH₄⁺(aq) 的物质的量',
        value: mol(A_NH4),
        speciesId: 'NH4+(aq)',
        tolerance: AMOUNT_TOLERANCE,
        basis: '参考模型：n(NH₄⁺) = 初始 NH₄⁺ 0.010 mol − 已电离的 x（1 kg 水）。',
        derivation: 'n(NH₄⁺) = (0.010 − 2.3661519298048697×10⁻⁶) mol·kgw⁻¹ × 1 kg = 0.009997633848070194 mol。',
        citations: [cite(OPENSTAX, LOC_KA_NH4, 'Ka(NH₄⁺) 的取值依据')]
      }
    ]
  },
  interpretation:
    '理想参考模型 pH 5.626；PHREEQC 实测 5.6660，偏高 +0.0401（在 ±0.1 内）。偏差方向与活度系数修正（内核用活度而非浓度）及少量水的自电离/水解一致。这是模型间对比，不是实验真值，也不表示已做真实溶液测量。',
  assumptions: [
    '25 °C、1 bar；1 kg 水；体积变化不计',
    '理想稀溶液，活度系数 = 1；不计算离子强度',
    'NH₄⁺ 为一元弱酸，只考虑 Ka(NH₄⁺) = 5.6×10⁻¹⁰；忽略 NH₃ 挥发',
    '参考模型忽略水的自电离对 H⁺ 的贡献；阶段 0 内核完整求解，包含水的自电离与活度模型',
    '阶段 0 实测来自第三方预编译 PHREEQC WASM 与固定 phreeqc.dat 的离线试件（见 docs/PHREEQC_FEASIBILITY.md 的供应风险与来源说明），不是学生界面预测'
  ],
  validation: {
    status: 'stage0-kernel-passed',
    evidenceFile: EVIDENCE_FILE,
    measured: [
      { id: 'ph', value: quantity(5.666039682804664, 'pH'), note: '阶段 0 浏览器内 PHREEQC 实测 pH（−log₁₀ a(H⁺)）。' },
      {
        id: 'ammonia',
        value: mol(2.3636640130239695e-6),
        note: '由阶段 0 实测 molality NH₃ = 2.3636640130239695×10⁻⁶ mol·kgw⁻¹ × 1 kg 水换算为物质的量。'
      },
      {
        id: 'free-h',
        value: mol(2.362245153177312e-6),
        note: '由阶段 0 实测 molality H⁺ = 2.362245153177312×10⁻⁶ mol·kgw⁻¹ × 1 kg 水换算为物质的量。'
      },
      {
        id: 'ammonium',
        value: mol(0.009997636335986987),
        note: '由阶段 0 实测 molality NH₄⁺ = 0.009997636335986987 mol·kgw⁻¹ × 1 kg 水换算为物质的量。'
      }
    ],
    note: '阶段 0 证据文件（docs/evidence/feasibility-browser-evidence.json）记录了 PHREEQC 实测值；本项只表示“内核输出在给定参考容差内”（pH ±0.1；物质的量相对 5%），不是实验校准，也不表示阶段 1 已实现通用计算。'
  },
  dataStatus: 'verified',
  citations: [
    cite(OPENSTAX, LOC_KA_NH4, 'Ka(NH₄⁺) 的取值依据'),
    cite(OPENSTAX, LOC_KW, '参考模型只用到 Kw 作为中性点背景；未纳入 H⁺ 衡算')
  ]
}

// ---------------------------------------------------------------------------
// 基准 B：重晶石（BaSO₄）沉淀
// 参考：s = √Ksp = 1.0488088481701516×10⁻⁵；n(BaSO₄) = 0.005 − s
// ---------------------------------------------------------------------------

const B_S = Math.sqrt(1.1e-10)
const B_PRECIPITATE = 0.005 - B_S

const baritePrecipitation: BenchmarkCase = {
  id: 'precipitation',
  code: 'B',
  title: '基准 B：重晶石（BaSO₄）沉淀',
  reactionFamily: 'precipitation',
  focus: 'precipitate',
  summary:
    '1 kg 水中含 Ba²⁺ 0.005 mol、SO₄²⁻ 0.005 mol 与 Na⁺/Cl⁻ 各 0.010 mol 背景电解质（25 °C、1 bar），只允许生成 BaSO₄(s)（初始 0 mol）。理想参考：沉淀 0.0049895 mol、pH 7.000；PHREEQC 实测沉淀 0.0049810 mol（−0.1715%）、pH 6.9667，均在容差内。',
  conditionsNotes: [
    '25 °C（298.15 K）、1 bar；1 kg 水；固相体积变化忽略',
    '分析组分：Ba²⁺ 0.005 mol、SO₄²⁻ 0.005 mol、Na⁺ 0.010 mol、Cl⁻ 0.010 mol（相当于 Ba 0.005、S(6) 0.005、Na 0.010、Cl 0.010 mol·kgw⁻¹）',
    '平衡固相：BaSO₄(s) 初始 0 mol，只允许生成、不允许凭空溶解（阶段 0 的 EQUILIBRIUM_PHASES 1 / Barite 0 0）',
    '阶段 0 输入 pH 7；参考模型按中性水（Kw = 1.0×10⁻¹⁴）取 pH_ref = 7.000，忽略 Ba²⁺/SO₄²⁻ 水解与活度'
  ],
  input: {
    waterMass: WATER_1KG,
    temperature: T25,
    pressure: P1BAR,
    components: [
      { speciesId: 'Ba2+(aq)', amount: mol(0.005) },
      { speciesId: 'SO4-2(aq)', amount: mol(0.005) },
      { speciesId: 'Na+(aq)', amount: mol(0.01) },
      { speciesId: 'Cl-(aq)', amount: mol(0.01) }
    ],
    gasPhase: null,
    equilibriumPhases: [{ speciesId: 'BaSO4(s)', initialAmount: mol(0) } satisfies EquilibriumPhaseInput]
  },
  reference: {
    ph: {
      id: 'ph',
      label: '平衡 pH（仅作记录）',
      value: quantity(7.0, 'pH'),
      tolerance: pH_TOLERANCE,
      basis: '25 °C 理想中性水：pH_ref = 7.000（Kw = 1.0×10⁻¹⁴）；忽略 Ba²⁺/SO₄²⁻ 的水解与活度修正。',
      derivation:
        '参考模型取纯水中性点：a(H⁺) = a(OH⁻) = √Kw = 1.0×10⁻⁷，pH_ref = −log₁₀(1.0×10⁻⁷) = 7.000；BaSO₄ 的溶解/沉淀不改变电荷平衡（等量 Ba²⁺ 与 SO₄²⁻），故 pH 参考仍为中性。',
      citations: [cite(OPENSTAX, LOC_KW, 'Kw = 1.0×10⁻¹⁴（25 °C）')]
    },
    amounts: [
      {
        id: 'barite-precipitate',
        label: 'BaSO₄(s) 沉淀量',
        value: mol(B_PRECIPITATE),
        speciesId: 'BaSO4(s)',
        tolerance: AMOUNT_TOLERANCE,
        basis:
          '等摩尔 Ba²⁺ 与 SO₄²⁻ 各 0.005 mol 于 1 kg 水；25 °C、1 bar；理想近似，忽略离子对、活度与固相体积；Ksp(BaSO₄) = 1.1×10⁻¹⁰（IUPAC DIDAC E16，25 °C）。',
        derivation:
          '残余游离 s = √Ksp = √(1.1×10⁻¹⁰) = 1.0488088481701516×10⁻⁵ mol·kgw⁻¹；沉淀量 n_ref(BaSO₄) = 0.005 − s = 0.004989511911518299 mol（1 kg 水，故 mol·kgw⁻¹ 数值等于 mol）。',
        citations: [cite(IUPAC, LOC_KSP_BASO4, 'Ksp(BaSO₄) 的取值依据；不采用 OpenStax Appendix J 的 2.3×10⁻⁸')]
      }
    ]
  },
  interpretation:
    '参考模型 n(BaSO₄) = 0.0049895 mol，实测 0.0049810 mol（相对误差 −0.1715%，在 5% 内）；pH 参考 7.000，实测 6.9667（−0.0333，在 ±0.1 内）。实测残余游离 Ba²⁺ 为 1.897×10⁻⁵ mol·kgw⁻¹，高于理想 s = 1.049×10⁻⁵，方向与活度系数降低游离离子活度、以及存在少量 BaSO₄(aq) 离子对一致。为模型间对比，不是实验真值。',
  assumptions: [
    '25 °C、1 bar；1 kg 水；固相体积变化忽略',
    '理想近似：活度系数 = 1；参考模型忽略 BaSO₄(aq) 离子对与 Ba²⁺/SO₄²⁻ 水解',
    'Ksp(BaSO₄) = 1.1×10⁻¹⁰（IUPAC DIDAC E16）；OpenStax Appendix J 的 2.3×10⁻⁸ 与主值相差约 200 倍，不采用（见 constants.ts 的备选值与 docs/DATA_MODEL.md）',
    '阶段 0 内核使用 phreeqc.dat（含活度模型与 BaSO₄(aq) 离子对）并输出 Barite 平衡相量；证据为离线试件输出，不是学生界面预测'
  ],
  validation: {
    status: 'stage0-kernel-passed',
    evidenceFile: EVIDENCE_FILE,
    measured: [
      {
        id: 'ph',
        value: quantity(6.966661048121973, 'pH'),
        note: '阶段 0 浏览器内 PHREEQC 实测 pH（含活度与少量水解）。'
      },
      {
        id: 'barite-precipitate',
        value: mol(0.00498095435421363),
        note: '阶段 0 实测 Barite 平衡相量（SELECTED_OUTPUT 的 react 行）0.00498095435421363 mol。'
      }
    ],
    note: '阶段 0 证据文件记录了 PHREEQC 实测值；本项只表示内核输出在参考容差内（pH ±0.1；沉淀量相对 5%），不是实验校准。参考值未使用 PHREEQC 输出反推。'
  },
  dataStatus: 'verified',
  citations: [
    cite(IUPAC, LOC_KSP_BASO4, 'Ksp(BaSO₄) 的取值依据（主值）'),
    cite(OPENSTAX, LOC_KW, 'Kw = 1.0×10⁻¹⁴（25 °C）')
  ]
}

// ---------------------------------------------------------------------------
// 基准 C：碳酸氢钠酸化与 CO₂ 逸出（气液平衡）
// 参考：β = V/(K₀RT) = 1.2000234752091552；c(1+β)+√(Ka₁c)=0.100 → c = 0.045390558102744075
//       n_gas = c·β = 0.05446973527613802；[H⁺] = √(Ka₁c) = 1.3970662111789818e-4；pH = 3.8547830108734598
// ---------------------------------------------------------------------------

const C_BETA = 1.2000234752091552
const C_CO2_AQ = 0.045390558102744075
const C_CO2_GAS = C_CO2_AQ * C_BETA
const C_PH = 3.8547830108734598

const CARBONATE_CITATIONS = [
  cite(OPENSTAX, LOC_KA1, 'Ka1(H₂CO₃) = 4.3×10⁻⁷ 的取值依据'),
  cite(WEISS, LOC_K0_WEISS, '淡水亨利常数参数化公式'),
  cite(DICKSON_GOYET, LOC_K0_HANDBOOK, 'Weiss (1974) 公式的转录出处'),
  cite(NIST, LOC_R, 'R = 8.314462618 J·mol⁻¹·K⁻¹（换算为 0.082057366 L·atm·mol⁻¹·K⁻¹）')
] as const

const CARBONATE_BASIS =
  '25 °C（298.15 K）、1 kg 水、1.000 L 定容顶空；总无机碳 0.100 mol；理想近似：活度系数 = 1，忽略 CO₃²⁻、OH⁻ 对电荷平衡的贡献与气体非理想性，仅计 H₂CO₃* 的 Ka₁ = 4.3×10⁻⁷；K₀ = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100)) = 0.034061037478270446 mol·kgw⁻¹·atm⁻¹（T = 298.15 K，Weiss 1974 淡水公式）；R = 8.314462618/101.325 = 0.082057366 L·atm·mol⁻¹·K⁻¹（CODATA 2022 换算）；H₂CO₃(aq) 物种代表溶解 CO₂ 总池（H₂CO₃*）。'

const bicarbonates: BenchmarkCase = {
  id: 'gas-evolution',
  code: 'C',
  title: '基准 C：碳酸氢钠酸化与 CO₂ 逸出（气液平衡）',
  reactionFamily: 'gas-evolution',
  focus: 'gas',
  summary:
    '1 kg 水中含 Na⁺ 0.10、Cl⁻ 0.10 mol，总无机碳 C(4) 0.10 mol（相当于 NaHCO₃ 与 HCl 各 0.10 mol 等量混合后的分析组成；本层以中性 H₂CO₃(aq) 池作电中性记账），顶部 1.000 L 定容气相初始无 CO₂（25 °C、1 bar）。理想参考：pH 3.855、顶空 CO₂ 0.05447 mol；PHREEQC 实测 pH 3.8323、顶空 CO₂ 0.05519 mol（+1.31%），均在容差内。',
  conditionsNotes: [
    '25 °C（298.15 K）、1 bar；1 kg 水；未模拟混合体积变化，也未额外加水',
    '分析组分（电中性记账）：Na⁺ 0.10 mol、Cl⁻ 0.10 mol、H₂CO₃(aq) 0.10 mol（代表总无机碳 C(4) 0.10 mol；NaHCO₃ 与 HCl 各 0.10 mol 等量混合后的分析组成）。与阶段 0 的 PHREEQC 输入 Na 0.10、C(4) 0.10、Cl 0.10 mol/kgw 等价；不预先加入 H⁺ 或 HCO₃⁻，它们的浓度由电荷/质量平衡决定',
    '气相：1.000 L 定容顶空，初始 CO₂(g) 0 mol（初始 CO₂ 分压 0 atm）；对应阶段 0 的 GAS_PHASE 1：-fixed_volume -volume 1.0 -temperature 25',
    '参考模型忽略活度、CO₃²⁻、OH⁻ 与气体非理想性，仅计 H₂CO₃* 的 Ka₁；H₂CO₃(aq) 物种代表溶解 CO₂ 总池（与 OpenStax 的 Ka₁ 口径一致）'
  ],
  input: {
    waterMass: WATER_1KG,
    temperature: T25,
    pressure: P1BAR,
    components: [
      { speciesId: 'Na+(aq)', amount: mol(0.1) },
      { speciesId: 'H2CO3(aq)', amount: mol(0.1) },
      { speciesId: 'Cl-(aq)', amount: mol(0.1) }
    ],
    gasPhase: {
      volume: quantity(1.0, 'L'),
      temperature: quantity(298.15, 'K'),
      initialGas: [{ speciesId: 'CO2(g)', amount: mol(0.0) }]
    } satisfies GasPhaseInput,
    equilibriumPhases: []
  },
  reference: {
    ph: {
      id: 'ph',
      label: '平衡 pH',
      value: quantity(C_PH, 'pH'),
      tolerance: pH_TOLERANCE,
      basis: CARBONATE_BASIS,
      derivation:
        'β = V/(K₀·R·T) = 1.000/(0.034061037478270446 × 0.082057366 × 298.15) = 1.2000234752091552。设 c = [H₂CO₃*]（mol·kgw⁻¹），由碳守恒（0.100 = c + √(Ka₁·c) + c·β，因 [HCO₃⁻] ≈ [H⁺] = √(Ka₁·c)）得 c(1+β) + √(Ka₁·c) = 0.100。在 [0, 0.1] 上二分 200 次得 c = 0.045390558102744075；[H⁺] ≈ [HCO₃⁻] = √(Ka₁·c) = √(4.3×10⁻⁷ × 0.045390558102744075) = 1.3970662111789818×10⁻⁴ mol·kgw⁻¹；pH_ref = −log₁₀([H⁺]) = 3.8547830108734598。',
      citations: [...CARBONATE_CITATIONS]
    },
    amounts: [
      {
        id: 'co2-gas',
        label: '顶空 CO₂(g) 的物质的量',
        value: mol(C_CO2_GAS),
        speciesId: 'CO2(g)',
        tolerance: AMOUNT_TOLERANCE,
        basis: CARBONATE_BASIS,
        derivation:
          'n_gas = c·β × 1 kg = 0.045390558102744075 × 1.2000234752091552 = 0.05446973527613802 mol；对应顶空 CO₂ 分压 p = nRT/V ≈ 1.3326 atm（理想气体）。',
        citations: [...CARBONATE_CITATIONS]
      },
      {
        id: 'co2-aq',
        label: '溶解 CO₂ 总池（H₂CO₃(aq)）的物质的量',
        value: mol(C_CO2_AQ),
        speciesId: 'H2CO3(aq)',
        tolerance: AMOUNT_TOLERANCE,
        basis:
          '参考模型把 OpenStax Ka₁ 对应的溶解 CO₂ 池记为 H₂CO₃(aq)（即 H₂CO₃*，包含物理溶解的 CO₂）；阶段 0 实测的 CO2(aq) 即此池；1 kg 水故 mol·kgw⁻¹ 数值等于 mol。' +
          '（PHREEQC 输出中该池以 CO2 为名、数值为 0.0445588 mol·kgw⁻¹，与本层 H₂CO₃(aq) 的 0.0453906 相差 −1.83%，在 5% 内。）',
        derivation:
          'c = 0.045390558102744075 mol·kgw⁻¹（同 pH 参考的二分根）；n(H₂CO₃(aq)) = c × 1 kg = 0.045390558102744075 mol。',
        citations: [...CARBONATE_CITATIONS]
      }
    ]
  },
  interpretation:
    '参考模型 pH 3.855、顶空 CO₂ 0.05447 mol；PHREEQC 实测 pH 3.8323（−0.0224）、顶空 CO₂ 0.05519 mol（+1.31%），均在容差内；溶解 CO₂ 池实测 0.04456 mol 对参考 0.04539 mol（−1.83%）。参考模型刻意简化（理想、无 CO₃²⁻/OH⁻）；PHREEQC 使用活度、CO₂(g) 逸度系数与完整碳酸盐物种，因此出现方向可解释的小差异。不能据此把参考值当作实验真值。',
  assumptions: [
    '25 °C、1 bar；1 kg 水；1.000 L 定容顶空；未模拟混合体积变化，也未额外加水',
    '分析组分按电中性记账：Na⁺ 0.10 + Cl⁻ 0.10 + H₂CO₃(aq) 0.10（代表总无机碳 C(4) 0.10 mol，即 H₂CO₃* 溶解 CO₂ 总池），与阶段 0 PHREEQC 的 Na 0.10、C(4) 0.10、Cl 0.10 mol/kgw 输入等价；H⁺、HCO₃⁻ 等平衡物种不写进分析组分',
    '参考模型：理想近似（活度系数 = 1）、理想气体；忽略 CO₃²⁻、OH⁻ 对电荷平衡的贡献，仅计 H₂CO₃* 一级电离',
    'K₀ 用 Weiss (1974) 淡水公式在 298.15 K 的复算值 0.034061037478270446 mol·kgw⁻¹·atm⁻¹；R = 8.314462618/101.325 = 0.082057366 L·atm·mol⁻¹·K⁻¹',
    'H₂CO₃(aq) 物种在本层代表溶解 CO₂ 总池（H₂CO₃*），不把不稳定的真实 H₂CO₃ 分子与 CO₂(aq) 分开建模',
    '阶段 0 实测使用 phreeqc.dat 的完整碳酸盐/气相模型与活度、逸度修正；证据为离线试件输出，不是学生界面预测'
  ],
  validation: {
    status: 'stage0-kernel-passed',
    evidenceFile: EVIDENCE_FILE,
    measured: [
      {
        id: 'ph',
        value: quantity(3.8323423715990566, 'pH'),
        note: '阶段 0 浏览器内 PHREEQC 实测 pH（含活度、CO₃²⁻、OH⁻）。'
      },
      {
        id: 'co2-gas',
        value: mol(0.055185909739518785),
        note: '阶段 0 实测顶空 CO₂(g) 气体量 0.055185909739518785 mol（1.000 L 定容顶空）。'
      },
      {
        id: 'co2-aq',
        value: mol(0.044558811511677586),
        note: '由阶段 0 实测 molality CO2(aq) = 0.044558811511677586 mol·kgw⁻¹ × 1 kg 水换算为物质的量；本层映射到 H₂CO₃(aq)（溶解 CO₂ 总池）。'
      }
    ],
    note: '阶段 0 证据文件记录了 PHREEQC 实测值；本项只表示内核输出在参考容差内（pH ±0.1；物质的量相对 5%），不是实验校准。参考模型独立于 PHREEQC 数据库，不用内核输出去反推参考值。'
  },
  dataStatus: 'verified',
  citations: [
    cite(OPENSTAX, LOC_KA1, 'Ka1(H₂CO₃) = 4.3×10⁻⁷ 的取值依据'),
    cite(WEISS, LOC_K0_WEISS, '淡水亨利常数参数化公式'),
    cite(DICKSON_GOYET, LOC_K0_HANDBOOK, 'Weiss (1974) 公式的转录出处'),
    cite(NIST, LOC_R, 'R 的取值依据')
  ]
}

export const benchmarks: readonly BenchmarkCase[] = [ammoniumHydrolysis, baritePrecipitation, bicarbonates]

/** 基准引用的常数（供测试核对基准推导与 constants.ts 一致；不是计算引擎）。 */
export const benchmarkConstants: readonly ConstantRecord[] = []

export function benchmarkById(id: string): BenchmarkCase | undefined {
  return benchmarks.find(item => item.id === id)
}

/** 参考容差目标：与 开发计划.md 验收标准一致，便于测试与文档引用。 */
export const BENCHMARK_TOLERANCES = {
  phAbsolute: 0.1,
  amountRelative: 0.05
} as const

/** 参考值汇总（仅用于文档/测试比对，不是运行时计算入口）。 */
export const benchmarkReferenceSummary = {
  ammoniumHydrolysis: { ph: A_PH, ammonia: A_X, freeH: A_X, ammonium: A_NH4 },
  baritePrecipitation: { ph: 7.0, freeSulfate: B_S, precipitate: B_PRECIPITATE },
  bicarbonates: { ph: C_PH, beta: C_BETA, co2Aq: C_CO2_AQ, co2Gas: C_CO2_GAS }
} as const

export type BenchmarkId = (typeof benchmarks)[number]['id']
export type { SolutionComponent }
