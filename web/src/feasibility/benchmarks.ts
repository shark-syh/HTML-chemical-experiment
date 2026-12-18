import type { BenchmarkId, EngineErrorCode } from './contracts.ts'

export interface SourceRef {
  label: string
  url: string
  accessed: string
}

export interface SpeciesSpec {
  label: string
  column: string
  note: string
}

export interface BenchmarkDefinition {
  id: BenchmarkId
  code: 'A' | 'B' | 'C'
  title: string
  tag: string
  summary: string
  conditions: string[]
  input: string
  inputNotes: string
  species: SpeciesSpec[]
  focus: 'ph' | 'precipitate' | 'gas'
  reference: {
    ph: {
      value: number
      basis: string
      derivation: string
      source: SourceRef
    }
    amount: {
      label: string
      unit: string
      value: number
      basis: string
      derivation: string
      source: SourceRef
    } | null
  }
  tolerance: { phAbs: number; amountRelative: number }
  interpretation: string
}

export interface ErrorProbeDefinition {
  id: string
  title: string
  description: string
  input: string
  expectedCode: EngineErrorCode
}

/** 访问日期：本轮检索与核实的日期，固定写入证据。 */
export const ACCESSED = '2026-12-17'

export const REFERENCE_SOURCES = {
  openStaxAcids: {
    label: 'OpenStax, Chemistry 2e, Appendix H（弱酸电离常数）及 §14.3',
    url: 'https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids',
    sectionUrl: 'https://openstax.org/books/chemistry-2e/pages/14-3-relative-strengths-of-acids-and-bases',
    accessed: ACCESSED
  },
  openStaxWater: {
    label: 'OpenStax, Chemistry 2e, §14.1（水的自电离，25 °C 时 Kw = 1.0×10⁻¹⁴）',
    url: 'https://openstax.org/books/chemistry-2e/pages/14-1-bronsted-lowry-acids-and-bases',
    accessed: ACCESSED
  },
  iupacKsp: {
    label:
      'IUPAC DIDAC E16, Heterogeneous equilibria: solubility products of poorly soluble ionic compounds（BaSO₄ 1.1×10⁻¹⁰，室温）',
    url: 'https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm',
    accessed: ACCESSED
  },
  weiss: {
    label:
      'Weiss, R. F. (1974), Carbon dioxide in water and seawater: the solubility of a non-ideal gas, Marine Chemistry 2(3), 203–215',
    url: 'https://doi.org/10.1016/0304-4203(74)90015-2',
    accessed: ACCESSED
  },
  weissCompilation: {
    label:
      'Dickson & Goyet (1991), Handbook of Methods for the Analysis of the Various Parameters of the Carbon Dioxide System in Sea Water（Weiss 1974 淡水 K₀ 参数化，p. 100）',
    url: 'https://inis.iaea.org/records/wbdjd-3x417/files/51095941.pdf',
    accessed: ACCESSED
  },
  codataR: {
    label: 'NIST CODATA, molar gas constant R = 8.314462618 J·mol⁻¹·K⁻¹（换算为 0.082057366 L·atm·mol⁻¹·K⁻¹）',
    url: 'https://physics.nist.gov/cgi-bin/cuu/Value?r',
    accessed: ACCESSED
  }
} as const

/**
 * 独立参考模型使用的常数。它们不来自 PHREEQC 数据库；PHREEQC 输出的物种与
 * 总量单独保存，以便审查参考模型与内核模型之间的差异。
 */
export const REFERENCE_CONSTANTS = {
  temperatureK: 298.15,
  kgWater: 1.0,
  gasVolumeL: 1.0,
  /** Ka(NH4+) = 5.6e-10，25 °C；OpenStax Chemistry 2e Appendix H / §14.3。 */
  kaNH4: 5.6e-10,
  /** Ksp(BaSO4) = 1.1e-10，室温；IUPAC DIDAC E16。 */
  kspBaSO4: 1.1e-10,
  /** Ka1(H2CO3) = 4.3e-7，25 °C；OpenStax Chemistry 2e Appendix H。 */
  ka1Carbonic: 4.3e-7,
  /** Kw = 1.0e-14，25 °C；OpenStax Chemistry 2e §14.1。 */
  kw: 1.0e-14,
  /** R = 0.082057366 L·atm·mol⁻¹·K⁻¹；NIST CODATA。 */
  gasConstant: 0.082057366,
  /** 初始 NH4Cl 分析浓度，mol/kgw。 */
  ammoniumChlorideMol: 0.01,
  /** 初始 Ba 与 S(6) 各 0.005 mol/kgw，NaCl 背景 0.010 mol/kgw。 */
  bariumMol: 0.005,
  sulfateMol: 0.005,
  /** 初始 NaHCO3 与 HCl 各 0.10 mol/kgw；Na 与 Cl 各 0.10 mol/kgw。 */
  sodiumMol: 0.1,
  chlorideMol: 0.1,
  totalInorganicCarbonMol: 0.1
} as const

/** A：NH4+ 一元弱酸，理想稀溶液，忽略活度与水的自电离。 */
export function referenceAcidBasePh(): number {
  const { kaNH4: ka, ammoniumChlorideMol: c } = REFERENCE_CONSTANTS
  // x = [H+] = [NH3]；x^2 / (c - x) = Ka。取正根。
  const x = (-ka + Math.sqrt(ka * ka + 4 * ka * c)) / 2
  return -Math.log10(x)
}

/** B：等摩尔 Ba2+ 与 SO4^2-，理想近似 s = sqrt(Ksp)，沉淀量 = 0.005 - s。 */
export function referenceBaritePrecipitation(): { residualMol: number; precipitateMol: number } {
  const s = Math.sqrt(REFERENCE_CONSTANTS.kspBaSO4)
  return { residualMol: s, precipitateMol: REFERENCE_CONSTANTS.bariumMol - s }
}

/**
 * C：封闭 1.000 L 顶空 + 1.000 kg 水，0.100 mol 总无机碳，Na+ 与 Cl- 各 0.100 mol。
 * 假设：H2CO3* 的 Ka1 控制 H+ 与 HCO3-（[H+] ≈ [HCO3-]），忽略活度、CO3^2- 与 OH-；
 * CO2(aq) = K0·P；n_gas = P·V/(R·T)；总碳 = CO2(aq) + HCO3- + n_gas。
 * 设 c = [CO2(aq)]、β = V/(K0·R·T)，则 c(1+β) + sqrt(Ka1·c) = 0.100。二分求解。
 */
export function referenceCarbonateGas(): {
  ph: number
  gasMol: number
  co2MolPerKg: number
  hco3MolPerKg: number
  pressureAtm: number
  henryK0: number
  beta: number
} {
  const { temperatureK, gasVolumeL, kgWater, ka1Carbonic, totalInorganicCarbonMol, gasConstant } = REFERENCE_CONSTANTS
  const rt = gasConstant * temperatureK
  const henryK0 = Math.exp(-60.2409 + 93.4517 * (100 / temperatureK) + 23.3585 * Math.log(temperatureK / 100))
  const beta = gasVolumeL / (henryK0 * rt * kgWater)
  let lo: number = 0
  let hi: number = totalInorganicCarbonMol
  for (let i = 0; i < 200; i += 1) {
    const c = (lo + hi) / 2
    const f = c * (1 + beta) + Math.sqrt(ka1Carbonic * c) - totalInorganicCarbonMol
    if (f > 0) hi = c
    else lo = c
  }
  const co2 = (lo + hi) / 2
  const hco3 = Math.sqrt(ka1Carbonic * co2)
  return {
    ph: -Math.log10(hco3),
    gasMol: co2 * beta,
    co2MolPerKg: co2,
    hco3MolPerKg: hco3,
    pressureAtm: co2 / henryK0,
    henryK0,
    beta
  }
}

const acidBasePh = referenceAcidBasePh()
const barite = referenceBaritePrecipitation()
const carbonateGas = referenceCarbonateGas()

export const BENCHMARKS: BenchmarkDefinition[] = [
  {
    id: 'acid-base',
    code: 'A',
    title: '弱酸铵盐的水解平衡',
    tag: '酸碱平衡',
    summary: '0.010 mol/kgw NH4Cl 在 25 °C 下的平衡 pH；以一元弱酸 NH4+ 的电离常数独立估算。',
    conditions: [
      '25 °C',
      '1 kg 水（mass_H2O = 1）',
      'N(-3) = 0.010 mol/kgw',
      'Cl = 0.010 mol/kgw',
      '初始 pH 7，电荷平衡；固定 pH 模式不适用'
    ],
    input: `SOLUTION 1
    temp 25
    pH 7 charge
    units mol/kgw
    N(-3) 0.010
    Cl 0.010
SELECTED_OUTPUT 1
    -file selected.out
    -simulation true
    -state true
    -pH true
    -pe true
    -water true
    -totals N(-3) Cl
    -molalities NH4+ NH3 H+ OH-
END
`,
    inputNotes:
      'pH 7 charge 让 PHREEQC 通过电荷平衡求平衡 pH，而不是把 pH 固定为 7。未加 charge 的试算保持 pH=7，仅作反例，不用于基准。',
    species: [
      { label: 'NH4+', column: 'm_NH4+(mol/kgw)', note: '主要阳离子；总 N(-3) ≈ 0.010' },
      { label: 'NH3', column: 'm_NH3(mol/kgw)', note: '水解生成的游离氨' },
      { label: 'H+', column: 'm_H+(mol/kgw)', note: '决定 pH' },
      { label: 'OH−', column: 'm_OH-(mol/kgw)', note: '水的自电离' }
    ],
    focus: 'ph',
    reference: {
      ph: {
        value: acidBasePh,
        basis: '25 °C，0.010 mol/kgw NH4Cl，理想稀溶液；忽略活度系数、NH3 挥发与水的自电离',
        derivation: 'Ka(NH4+) = 5.6×10⁻¹⁰；设 x = [H+] = [NH3]，x²/(0.010 − x) = Ka；pH_ref = −log10(x)',
        source: REFERENCE_SOURCES.openStaxAcids
      },
      amount: null
    },
    tolerance: { phAbs: 0.1, amountRelative: 0.05 },
    interpretation:
      '实测 pH 高于理想近似约 0.04，方向与 NH4+/H+ 的活度系数修正一致（活度系数小于 1 时，用浓度代替活度会使理想近似给出略低的 pH）。该基准验证酸碱平衡与电荷平衡；不是实验标定。'
  },
  {
    id: 'precipitation',
    code: 'B',
    title: '重晶石（BaSO4）沉淀',
    tag: '沉淀平衡',
    summary: '等摩尔 Ba²⁺ 与 SO4²⁻ 混合后，Barite 的平衡沉淀量与残余离子；用 Ksp 独立估算沉淀量。',
    conditions: [
      '25 °C',
      '1 kg 水（mass_H2O = 1）',
      'Ba = 0.005 mol/kgw',
      'S(6) = 0.005 mol/kgw',
      'Na = 0.010 mol/kgw、Cl = 0.010 mol/kgw（背景电解质）',
      '初始 pH 7；EQUILIBRIUM_PHASES 中 Barite 初始 0 mol，可沉淀'
    ],
    input: `SOLUTION 1
    temp 25
    pH 7
    units mol/kgw
    Ba 0.005
    S(6) 0.005
    Na 0.010
    Cl 0.010
EQUILIBRIUM_PHASES 1
    Barite 0 0
SELECTED_OUTPUT 1
    -file selected.out
    -simulation true
    -state true
    -pH true
    -pe true
    -water true
    -totals Ba S(6) Na Cl
    -molalities Ba+2 SO4-2 BaSO4 H+ OH-
    -saturation_indices Barite
    -equilibrium_phases Barite
END
`,
    inputNotes:
      'Barite 0 0 表示初始 0 mol 固相、目标饱和指数 0；PHREEQC 只允许其沉淀，不会凭空溶解。未加酸/碱，因此 pH 仅作记录。',
    species: [
      { label: 'Ba²⁺', column: 'm_Ba+2(mol/kgw)', note: '残余游离钡离子' },
      { label: 'SO4²⁻', column: 'm_SO4-2(mol/kgw)', note: '残余游离硫酸根' },
      { label: 'BaSO4(aq)', column: 'm_BaSO4(mol/kgw)', note: '水溶中性离子对' },
      { label: 'H+', column: 'm_H+(mol/kgw)', note: '近中性；仅作记录' },
      { label: 'OH−', column: 'm_OH-(mol/kgw)', note: '近中性；仅作记录' }
    ],
    focus: 'precipitate',
    reference: {
      ph: {
        value: 7.0,
        basis: '25 °C 纯水自电离（Kw = 1.0×10⁻¹⁴）的中性参考；忽略 Ba/SO4 水解与活度',
        derivation: '[H+] = sqrt(Kw) = 1.0×10⁻⁷ mol/kgw；pH_ref = 7.000',
        source: REFERENCE_SOURCES.openStaxWater
      },
      amount: {
        label: 'Barite 沉淀量',
        unit: 'mol',
        value: barite.precipitateMol,
        basis: '25 °C，1 kg 水，Ba 与 S(6) 各 0.005 mol；理想近似，忽略离子对、活度与固相体积',
        derivation:
          'Ksp(BaSO4) = 1.1×10⁻¹⁰；等摩尔残余 s = sqrt(Ksp) = 1.0488×10⁻⁵ mol/kgw；n_ref = 0.005 − s = 4.9895×10⁻³ mol',
        source: REFERENCE_SOURCES.iupacKsp
      }
    },
    tolerance: { phAbs: 0.1, amountRelative: 0.05 },
    interpretation:
      '沉淀量相对误差约 −0.17%，远小于 5% 目标。残余总 Ba 高于理想值，因为活度系数使游离 Ba²⁺、SO4²⁻ 的活度低于浓度；沉淀量由化学计量主导，因此对活度修正不敏感。pH 6.967 与 7.000 的 0.033 差异来自活度与少量水解，远小于 0.1。'
  },
  {
    id: 'gas',
    code: 'C',
    title: '碳酸氢钠酸化与 CO2 逸出',
    tag: '气液平衡',
    summary: '0.10 mol/kgw NaHCO3 与 0.10 mol/kgw HCl 在 1.000 L 定容顶空中平衡；计算 CO2 气体量与 pH。',
    conditions: [
      '25 °C',
      '1 kg 水（mass_H2O = 1）',
      'Na = 0.10 mol/kgw',
      'C(4) = 0.10 mol/kgw',
      'Cl = 0.10 mol/kgw',
      'GAS_PHASE 定容 1.000 L；初始 CO2(g) 分压 0 atm'
    ],
    input: `SOLUTION 1
    temp 25
    pH 7 charge
    units mol/kgw
    Na 0.10
    C(4) 0.10
    Cl 0.10
GAS_PHASE 1
    -fixed_volume
    -volume 1.0
    -temperature 25
    CO2(g) 0.0
SELECTED_OUTPUT 1
    -file selected.out
    -simulation true
    -state true
    -pH true
    -pe true
    -water true
    -totals C(4) Na Cl
    -molalities CO2 HCO3- CO3-2 H+ OH-
    -saturation_indices CO2(g)
    -gases CO2(g)
END
`,
    inputNotes:
      '固定体积 1.000 L、初始 CO2(g) 为 0 atm；生成的 CO2 进入顶空并参与气液平衡。Na 与 Cl 各 0.10 mol/kgw 相当于 NaHCO3 与 HCl 等量混合，未额外加入水，故不模拟混合体积变化。',
    species: [
      { label: 'CO2(aq)', column: 'm_CO2(mol/kgw)', note: '溶解的 CO2/H2CO3*' },
      { label: 'HCO3−', column: 'm_HCO3-(mol/kgw)', note: '少量未逸出的碳酸氢根' },
      { label: 'CO3²⁻', column: 'm_CO3-2(mol/kgw)', note: '极少量碳酸根' },
      { label: 'H+', column: 'm_H+(mol/kgw)', note: '决定 pH' },
      { label: 'OH−', column: 'm_OH-(mol/kgw)', note: '水的自电离' }
    ],
    focus: 'gas',
    reference: {
      ph: {
        value: carbonateGas.ph,
        basis: '25 °C，1 kg 水 + 1.000 L 顶空，总无机碳 0.100 mol；忽略活度、CO3²⁻ 与 OH⁻，仅计 H2CO3* 的 Ka1',
        derivation:
          'c = [CO2(aq)]；β = V/(K0·R·T) = 1.2000；c(1+β) + sqrt(Ka1·c) = 0.100；[H+] ≈ [HCO3−] = sqrt(Ka1·c)；pH_ref = −log10([H+])',
        source: REFERENCE_SOURCES.openStaxAcids
      },
      amount: {
        label: '顶空 CO2 气体量',
        unit: 'mol',
        value: carbonateGas.gasMol,
        basis:
          '25 °C，V_gas = 1.000 L，1 kg 水，总碳 0.100 mol；K0 使用 Weiss (1974) 淡水公式；理想气体；忽略活度与非理想逸度',
        derivation:
          'K0 = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100)) = 0.034061 mol·kgw⁻¹·atm⁻¹（T = 298.15 K）；P = c/K0；n_gas = P·V/(R·T) = c·β = 0.054470 mol',
        source: REFERENCE_SOURCES.weiss
      }
    },
    tolerance: { phAbs: 0.1, amountRelative: 0.05 },
    interpretation:
      '气体量相对误差约 +1.31%，pH 差 −0.022，均在目标内。参考模型刻意简化（理想、无 CO3²⁻/OH⁻）；PHREEQC 使用活度、CO2(g) 逸度系数和完整碳酸盐物种，故预期略有差异。质量守恒检查：g_CO2(g) + 总溶解 C ≈ 0.100 mol/kgw。'
  }
]

export const ERROR_PROBES: ErrorProbeDefinition[] = [
  {
    id: 'empty-input',
    title: '空输入',
    description: '应用层在送入内核前拒绝空白输入，返回 EMPTY_INPUT。',
    input: '   \n\n',
    expectedCode: 'EMPTY_INPUT'
  },
  {
    id: 'unknown-element',
    title: '未知元素 Unobtainium',
    description:
      '内核返回码为 0，但组分计数为 0；SELECTED_OUTPUT 仍报告 2 行 × 8 列残留表，应用层据组分计数判为 INPUT_REJECTED，不采信残留表。',
    input: `SOLUTION 1
    temp 25
    pH 7
    units mol/kgw
    Unobtainium 0.010
SELECTED_OUTPUT 1
    -file selected.out
    -state true
    -pH true
END
`,
    expectedCode: 'INPUT_REJECTED'
  },
  {
    id: 'unknown-phase',
    title: '不存在的平衡相 NotAPhase',
    description: '内核抛出数值型 embind 异常（无错误文本）；Worker 捕获并映射为 ENGINE_EXCEPTION，不终止 Worker。',
    input: `SOLUTION 1
    temp 25
    pH 7
    units mol/kgw
    Ca 0.010
    Cl 0.020
EQUILIBRIUM_PHASES 1
    NotAPhase 0 0
END
`,
    expectedCode: 'ENGINE_EXCEPTION'
  }
]

/**
 * 错误探针之后的恢复输入。它不与任何基准共享数据，只检查 Worker 仍能继续工作。
 */
export const RECOVERY_INPUT = `SOLUTION 1
    temp 25
    pH 7
    units mol/kgw
    Na 0.010
    Cl 0.010
SELECTED_OUTPUT 1
    -file selected.out
    -state true
    -pH true
    -pe true
    -water true
    -totals Na Cl
    -molalities Na+ Cl-
END
`

export const INVALID_DATABASE_PROBE = {
  id: 'invalid-database',
  title: '无效数据库',
  description: '新建内核实例后加载 "not a database"，loadDatabaseString 抛出数值异常；映射为 DATABASE_REJECTED。',
  databaseText: 'not a database',
  expectedCode: 'DATABASE_REJECTED' as EngineErrorCode
}

export function benchmarkById(id: BenchmarkId): BenchmarkDefinition {
  const found = BENCHMARKS.find(item => item.id === id)
  if (!found) throw new Error(`未知基准：${id}`)
  return found
}
