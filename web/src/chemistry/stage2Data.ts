/**
 * 阶段 2 对阶段 1 数据注册表的**附加层**（不修改阶段 1 的共享记录）。
 *
 * 阶段 1 的风险整改由另一条工作线在 `web/src/domain/data/` 中同步进行；为使阶段 2
 * 的提交只包含自己的新文件，本层在内存中组合出 `stage2Registry`：
 * - 新增 1 条来源 `usgs-phreeqc-3`（阶段 2 平衡内核与运行数据库）；
 * - 新增 2 种试剂 `nh4cl`（NH₄Cl 水解与 NH₄Cl + NaOH 规则所需）与 `bacl2`
 *   （BaCl₂ 与 H₂SO₄ 的沉淀基准规则所需）；
 * - 新增 1 条模型边界 `v1-equilibrium-0.7.0`（本版允许的定量预测范围）。
 * 组合结果用 `validateRegistry` 校验（见 tests/chemistry.test.mjs 与 scripts/verify-chemistry.mjs）。
 */

import type {
  DomainRegistry,
  ElementAmount,
  ModelBoundaryRecord,
  ReagentRecord,
  SafetyInfo
} from '../domain/contracts.ts'
import { elementWeights } from '../domain/data/elements.ts'
import { registry } from '../domain/data/registry.ts'
import { molarMassOf, parseFormula } from '../domain/formula.ts'
import { cite, type SourceRecord } from '../domain/provenance.ts'
import { quantity, type QuantityRange } from '../domain/units.ts'

/** 本层数据与结果写入的 dataVersion；随阶段 2 发布版本更新。 */
export const DATA_VERSION = '0.7.0'
export const BOUNDARY_ID = 'v1-equilibrium-0.7.0'
export const BOUNDARY_VERSION = '1.0.0'
export const ENGINE = 'phreeqc-wasm'
export const ENGINE_VERSION = '3.8.6-17100'

/** 单次结果允许的最大溶质种类数（不同试剂 id 聚合后）。 */
export const MAX_SOLUTES = 2
/** 总试剂质量摩尔浓度上限（mol/kg 水）。 */
export const MAX_TOTAL_MOLALITY = 0.5
/** 非沉淀/非产气规则的分析组分离子强度上限（mol/kg 水）。 */
export const MAX_ANALYTICAL_IONIC_STRENGTH = 0.5
/** 沉淀规则中每种反应物的质量摩尔浓度上限（mol/kg 水）。 */
export const MAX_PRECIPITATION_REACTANT_MOLALITY = 0.1
/** 模型适用的水量范围（kg）。 */
export const WATER_MASS_RANGE: QuantityRange<'kg'> = { min: quantity(0.01, 'kg'), max: quantity(5, 'kg') }

// ---------------------------------------------------------------------------
// 1. 来源：阶段 2 的平衡内核与运行数据库
// ---------------------------------------------------------------------------

export const usgsPhreeqcSource: SourceRecord = {
  id: 'usgs-phreeqc-3',
  title: 'PHREEQC Version 3（IPhreeqc 3.8.6-17100）与 phreeqc.dat 数据库；npm phreeqc@0.1.0-alpha.1 WASM 预构建',
  publisher: 'U.S. Geological Survey (USGS)；JS/WASM 封装：npm phreeqc（Haohan Yang）',
  version:
    'IPhreeqc 3.8.6-17100；phreeqc.dat（v3.8.6 标签；53,211 字节，SHA-256 59373961…CCD10）；npm phreeqc@0.1.0-alpha.1',
  url: 'https://www.usgs.gov/software/phreeqc-version-3',
  accessedOn: '2026-12-18',
  kind: 'database',
  license: {
    name: 'USGS 公有领域（附 NOTICE.txt 使用条件）；npm 封装 MIT（Copyright (c) 2025 Haohan Yang）',
    url: 'https://www.npmjs.com/package/phreeqc',
    spdx: 'MIT（仅 npm 包的 JS/WASM 封装）；phreeqc.dat 为 USGS 公有领域作品',
    redistribution: 'public-domain',
    attribution:
      'USGS PHREEQC Version 3（IPhreeqc 3.8.6-17100）与 phreeqc.dat；npm phreeqc@0.1.0-alpha.1（MIT，Copyright (c) 2025 Haohan Yang）。NOTICE.txt、LICENSE.npm-phreeqc.txt 与 LICENSE.note 随 web/public/third_party/phreeqc/ 分发。',
    note: 'USGS 作品为美国公有领域并附 NOTICE.txt 使用条件（再分发须随附通知、修改须显著标注且不得暗示 USGS 背书、无担保）；npm 封装的 MIT 只覆盖封装作者代码，不替数据库或 USGS 代码重新授权。phreeqc.dat 是第三方汇编，USGS NOTICE 提醒报告内第三方版权材料须另行取得许可；本项目未逐项清权，故只把数据库当作阶段 2 平衡内核的运行数据，不当作“已核验热力学数据”。许可判断以随包原文与 docs/PHREEQC_FEASIBILITY.md 记录为准（USGS 软件页在本环境直连 405，版本与许可经 GitHub 官方仓库 / 随包文件交叉核对）。'
  },
  notes:
    '阶段 2「反应规则与可复现计算」的平衡内核来源：phreeqc.dat 定义溶液物种、活度系数（Davies）与固相/气相平衡；运行后自报 3.8.6-17100。数据库不含 Ag⁺/AgCl(s)、Cu(OH)₂(s) 与乙酸盐物种，故这些已有定性观察的反应不进入本层定量规则；其 Calcite 的平衡常数与 OpenStax 登记值不一致，相关规则只标 estimated。数据库/内核只支撑规则表列出的有限反应族与条件，不是通用预测器。'
}

// ---------------------------------------------------------------------------
// 2. 试剂：氯化铵（NH4Cl 规则所需）
// ---------------------------------------------------------------------------

function parseOrThrow(formula: string): readonly ElementAmount[] {
  const parsed = parseFormula(formula)
  if (!parsed.ok) throw new Error(`阶段 2 附加数据化学式无法解析：${parsed.error}`)
  return parsed.composition
}

const NH4CL_COMPOSITION = parseOrThrow('NH4Cl')

const NH4CL_SAFETY: SafetyInfo = {
  summary:
    '氯化铵（NH₄Cl）为白色结晶或粉末。PubChem GHS 汇总列有吞咽有害（H302，类别 4）与严重眼刺激（H319，类别 2A）警示；粉尘可刺激眼、皮肤和呼吸道。与强碱共热会放出刺激性氨气，须在通风处操作。以上描述的是纯物质/粉尘的危害要点，不等于 0.001–1 mol/L 水溶液具有同等分类，也不保证安全。',
  precautions: [
    '避免粉尘入眼、吸入或误食；称量时戴护目镜，操作后洗手。',
    '与 NaOH、KOH 等强碱混合或共热会放出刺激性氨气，应在通风处少量操作并避免吸入。',
    '含铵废液按实验室要求收集，不直排下水；不把实验室试剂当作食品或药品。'
  ],
  citations: [cite('pubchem', 'CID 25517 — ammonium chloride；GHS 分类汇总（H302/H319 警示）', '安全信息依据')],
  reviewedOn: '2026-12-18',
  reviewScope:
    '直接核对 PubChem CID 25517 的 GHS 分类汇总（H302 吞咽有害、H319 严重眼刺激）；未直接打开 ICSC、NIOSH Pocket Guide 或 ECHA 专页复核，未查阅原始注册卷宗。'
}

export const ammoniumChloride: ReagentRecord = {
  id: 'nh4cl',
  name: '氯化铵',
  formula: 'NH4Cl',
  displayFormula: 'NH₄Cl',
  kind: 'aqueous-solution',
  phase: 'aq',
  composition: NH4CL_COMPOSITION,
  molarMass: quantity(molarMassOf(NH4CL_COMPOSITION, elementWeights), 'g/mol'),
  analytes: [
    { speciesId: 'NH4+(aq)', coefficient: 1 },
    { speciesId: 'Cl-(aq)', coefficient: 1 }
  ],
  defaultConcentration: quantity(0.1, 'mol/L'),
  concentrationRange: { min: quantity(0.001, 'mol/L'), max: quantity(1, 'mol/L') },
  temperatureRange: { min: quantity(298.15, 'K'), max: quantity(298.15, 'K') },
  pressureRange: { min: quantity(1, 'bar'), max: quantity(1, 'bar') },
  dataStatus: 'verified',
  citations: [
    cite('ciaaw-atomic-weights', 'Standard Atomic Weights 2024 (abridged)', '由化学式计算 NH₄Cl 摩尔质量'),
    cite('pubchem', 'CID 25517 — ammonium chloride；GHS 分类汇总', '安全信息依据')
  ],
  safety: NH4CL_SAFETY,
  assumptions: [
    '阶段 2 为 NH₄Cl 水解（hydrolysis-nh4cl）与 NH₄Cl + NaOH（neutralization-nh4cl-naoh）规则新增的试剂；阶段 3 起可从实验台试剂库取用并进入定量计算。杯中定性现象仍不由本记录生成，不能从动画、颜色或界面现象推断定量结果。',
    '分析组分按强电解质完全电离记账：NH₄⁺ 1、Cl⁻ 1；NH₄⁺ 的水解由定量规则另算，不在记账形式中体现。',
    '本记录的浓度范围沿用既有试剂的 0.001–1 mol/L（供登记与界面默认量参考）；定量计算按加入的物质的量（mol）与水量（kg）计量，不按体积摩尔浓度换算，实际允许条件由模型边界 v1-equilibrium-0.7.0 约束。',
    '温度/压力范围写成 25 °C（298.15 K）、1 bar 的点区间：只登记该参考条件，不代表加热、蒸浓或减压后仍适用。',
    '安全摘要描述纯物质/粉尘的危害要点及相应的水溶液操作提示，不替代真实实验室风险评估。'
  ],
  note: '阶段 2 附加试剂：用于 NH₄Cl 水解与 NH₄Cl + NaOH 的定量规则；不改变阶段 1 的基础 13 种试剂与实验台数据。'
}

const BACL2_COMPOSITION = parseOrThrow('BaCl2')

const BACL2_SAFETY: SafetyInfo = {
  summary:
    '氯化钡（BaCl₂）为白色结晶或粉末，可溶性钡盐。PubChem GHS 汇总列有吞咽有毒（H301，类别 3）、吸入有害（H332，类别 4）、严重眼刺激（H319）与皮肤刺激（H315）警示；钡离子对肌肉、心脏和神经系统有毒性，误服或吸入粉尘可造成严重后果。以上描述的是纯物质/粉尘的危害要点，不等于 0.003–0.1 mol/L 水溶液具有同等分类，也不保证安全。',
  precautions: [
    '避免粉尘吸入、误食或接触皮肤和眼睛；称量与转移时戴护目镜和手套，操作后洗手。',
    '含钡溶液与沉淀（包括 BaSO₄）一律按实验室危险废物收集，严禁倒入下水道；不得把实验室试剂当作食品或药品。',
    '与硫酸或可溶性硫酸盐混合会生成 BaSO₄ 白色沉淀；本实验量下仅作现象观察，不用于真实解毒或医疗处置。'
  ],
  citations: [cite('pubchem', 'CID 25204 — barium chloride；GHS 分类汇总（H301/H332/H319 等警示）', '安全信息依据')],
  reviewedOn: '2026-12-18',
  reviewScope:
    '仅核对 PubChem CID 25204 的 GHS 分类汇总（ECHA C&L 通报等，所列为最高警示项）；未逐项核对 SDS 原文、浓度依赖分类或其他毒理数据。'
}

export const bariumChloride: ReagentRecord = {
  id: 'bacl2',
  name: '氯化钡',
  formula: 'BaCl2',
  displayFormula: 'BaCl₂',
  kind: 'aqueous-solution',
  phase: 'aq',
  composition: BACL2_COMPOSITION,
  molarMass: quantity(molarMassOf(BACL2_COMPOSITION, elementWeights), 'g/mol'),
  analytes: [
    { speciesId: 'Ba2+(aq)', coefficient: 1 },
    { speciesId: 'Cl-(aq)', coefficient: 2 }
  ],
  defaultConcentration: quantity(0.05, 'mol/L'),
  concentrationRange: { min: quantity(0.003, 'mol/L'), max: quantity(0.1, 'mol/L') },
  temperatureRange: { min: quantity(298.15, 'K'), max: quantity(298.15, 'K') },
  pressureRange: { min: quantity(1, 'bar'), max: quantity(1, 'bar') },
  dataStatus: 'verified',
  citations: [
    cite('ciaaw-atomic-weights', 'Standard Atomic Weights 2024 (abridged)', '由化学式计算 BaCl₂ 摩尔质量'),
    cite('pubchem', 'CID 25204 — barium chloride；GHS 分类汇总', '安全信息依据')
  ],
  safety: BACL2_SAFETY,
  assumptions: [
    '阶段 2 为 BaCl₂ + H₂SO₄ 沉淀规则新增的试剂；阶段 3 起可从实验台试剂库取用并进入定量计算。杯中定性现象仍不由本记录生成，不能从动画、颜色或界面现象推断定量结果。',
    '分析组分按强电解质完全电离记账：Ba²⁺ 1、Cl⁻ 2；BaSO₄ 沉淀由定量规则另算，不在记账形式中体现。',
    '本记录的浓度范围 0.003–0.1 mol/L 是阶段 2 沉淀规则适用浓度（与模型边界中“每种沉淀反应物 ≤ 0.1 mol/kg 水”一致）的登记；阶段 2 计算服务按加入的物质的量（mol）与水量（kg）计量，不按体积摩尔浓度换算，实际允许条件由模型边界 v1-equilibrium-0.7.0 约束。',
    '温度/压力范围写成 25 °C（298.15 K）、1 bar 的点区间：只登记该参考条件，不代表加热、蒸浓或减压后仍适用。',
    '安全摘要描述纯物质/粉尘的危害要点及相应的水溶液操作提示，不替代真实实验室风险评估。'
  ],
  note: '阶段 2 附加试剂：用于 BaCl₂ + H₂SO₄ 的定量沉淀规则；不改变阶段 1 的基础 13 种试剂与实验台数据。'
}

// ---------------------------------------------------------------------------
// 3. 模型边界：本版允许的定量预测范围
// ---------------------------------------------------------------------------

export const equilibriumBoundary: ModelBoundaryRecord = {
  id: BOUNDARY_ID,
  version: BOUNDARY_VERSION,
  stage: '阶段 2 建立（v0.7.0）；阶段 3 接入实验台与引导实验流程（v0.8.0），科学数值、假设与边界不变',
  quantitativePrediction: true,
  engine: ENGINE,
  engineVersion: ENGINE_VERSION,
  temperatureRange: { min: quantity(298.15, 'K'), max: quantity(298.15, 'K') },
  pressureRange: { min: quantity(1, 'bar'), max: quantity(1, 'bar') },
  supportedReactionFamilies: ['acid-base', 'carbonate-gas', 'precipitation', 'salt-hydrolysis'],
  supportedGuides: ['acid-base', 'gas', 'precipitation'],
  assumptions: [
    '只在 25 °C（298.15 K）、1 bar 下计算：温度和压力必须等于该参考条件，否则返回 outside-model，不做温度/压力外推。',
    '输入是“向一定质量的水中加入若干种已登记试剂，各加入指定物质的量（mol）”。试剂按分析组分（强电解质完全电离、弱酸/水按分子）折算为元素总量，用质量摩尔浓度（mol/kg 水）求解；不按体积摩尔浓度换算，不计混合体积变化、溶解热与蒸发。',
    '水质量 0.01–5 kg（省略时为 1 kg）。溶质种类不超过 2 种（同一试剂多次加入先合并）。总试剂质量摩尔浓度 ≤ 0.5 mol/kg 水。',
    '非沉淀规则：按分析组分估算的离子强度 I = 0.5·Σ(c_i·z_i²)（c_i 为各分析组分的质量摩尔浓度）须 ≤ 0.5 mol/kg 水。沉淀规则：每种反应物的质量摩尔浓度 ≤ 0.1 mol/kg 水（沉淀消耗离子，反应后离子强度显著低于投料估算值）。',
    '平衡模型：PHREEQC 3（IPhreeqc 3.8.6-17100，phreeqc.dat，npm phreeqc@0.1.0-alpha.1 的 WASM 预构建）在 25 °C 求解，溶液用 Davies 活度系数，水活度由模型计算；没有动力学、速率或时间进程。',
    '指定了平衡固相（Barite、Calcite）的规则允许在初始 0 mol 时生成该固相；产气规则（CO₂）使用 1.000 L 定容顶空（初始 CO₂(g)=0 mol）描述气相，属于模型化的封闭容器。其他固相/气体或开放体系不在本版范围。',
    '每个结果都附带原子（只审计除 H、O 以外的骨架元素）与电荷守恒审计：before 为加入的试剂（按化学式不含 H、O 的组成与净电荷），after 为水相元素总量（内核 totals 列 × 实际水质量）、生成的固相（化学计量组成）与气相 CO₂（以 C 计）；after 的电荷取内核电荷平衡残差 charge(eq) × 实际水质量（试剂均为电中性，before 净电荷为 0）。H、O 的守恒由试剂化学式、水的自偶电离与平衡方程保证，不单列账目。绝对容差 1e-7 mol（兼顾内核约 10⁻⁹ mol 量级的打印/求解舍入）；未通过审计时不得给出 verified / estimated。',
    '只有规则表（web/src/chemistry/rules.ts）中列出的试剂组合才进入定量计算；每个匹配到的组合都有显式规则与基准依据。'
  ],
  limitations: [
    '只覆盖规则表登记的 9 条反应：HCl+NaOH、HCl+KOH、NH₄Cl+NaOH、HCl+Na₂CO₃、HCl+NaHCO₃、BaCl₂+H₂SO₄、NH₄Cl 水解、Na₂CO₃ 水解、CaCl₂+Na₂CO₃——以及 10 种单一溶质（hcl、naoh、koh、h2so4、cuso4、nacl、kcl、cacl2、agno3、bacl2）与 12 对惰性混合的 no-reaction 判定。未登记的试剂组合一律返回 outside-model，不能据此断言“不反应”。',
    'phreeqc.dat 不含 Ag⁺/AgCl(s)、Cu(OH)₂(s) 与乙酸盐物种：AgNO₃ 与 NaCl/KCl/HCl、CuSO₄ 与 NaOH/KOH、乙酸与 NaOH/KOH 等虽然已有定性观察或课程内容，本版仍返回 outside-model；H₂SO₄ 与 NaOH/KOH 的中和在本轮未登记规则。',
    '与 OpenStax 登记值不一致的常数只用于估算：Calcite 的平衡常数对应的 Ksp 与 OpenStax 表值 8.7×10⁻⁹ 不同（约 3.3×10⁻⁹ 量级），故 CaCl₂+Na₂CO₃ 只标 estimated；Na₂CO₃ 水解在高离子强度（I≈0.3）处没有直接基准，也只标 estimated。它们的数值、假设、限制与可信度必须随结果一起展示。',
    '核验口径：verified 表示在模型边界内、规则/数据有审核覆盖且守恒审计通过（契约定义），不等于实验测量。与阶段 0 基准同口径的规则（NH₄Cl 水解 ↔ 基准 A；NaHCO₃ + HCl ↔ 基准 C）实测值在容差内（pH 绝对差 ≤0.10，物质的量相对差 ≤5%）；Na₂CO₃ + HCl 与基准 C 终态同族（背景 NaCl 浓度不同），结果也落在基准 C 容差内；BaSO₄ 的 Barite 常数与基准 B 同源。其余 verified 规则（强酸强碱中和、NH₄Cl + NaOH、BaCl₂ + H₂SO₄）依据审核过的化学计量、酸碱平衡常数与守恒审计，不声称有同浓度直接基准，在中高离子强度下与理想近似可有超过 0.1 pH 的偏差。PHREEQC 数据库是第三方汇编、WASM 为预构建，不是对真实溶液的实验测量承诺。',
    '只做平衡终态，不给速率、时间、温度依赖，也不覆盖开放体系气体交换、蒸发、非理想高浓度、活度系数 Davies 有效范围之外的外推、络合/氧化还原副反应（除内核已含的物种外）等。',
    'NaHCO₃ 单溶质、乙酸单溶质等虽可被内核计算，但本轮没有登记对应规则，返回 outside-model；不是“无反应”。',
    '阶段 3 起已接入实验台与引导实验：仅 acid-base、gas、precipitation 三条引导的最终状态由模型边界覆盖并可显示定量结果；copper 引导因 phreeqc.dat 缺少 Cu(OH)₂(s) 物种而标为 outside-model，dilution 引导为 no-reaction 且不给数值。引导步骤完成只核对操作记录，不代表模型核验；不能从动画、颜色或界面现象推断定量结果。'
  ],
  effectiveFrom: '2026-12-18',
  citations: [
    cite(
      'usgs-phreeqc-3',
      'IPhreeqc 3.8.6-17100 与 phreeqc.dat（v3.8.6）；WASM 预构建 npm phreeqc@0.1.0-alpha.1',
      '阶段 2 平衡计算引擎与运行数据库'
    ),
    cite(
      'openstax-chemistry-2e',
      'Chemistry 2e, §4.3、§14.1、§14.3、§15.1–15.2、Appendix H、Appendix J',
      '反应分类、Ka/Kw/Ksp 与基准对照依据'
    ),
    cite('iupac-didac-e16', 'IUPAC DIDAC E16, BaSO₄ example', 'BaSO₄ Ksp = 1.1×10⁻¹⁰ 的核对依据'),
    cite('nist-codata-2022', 'NIST CODATA 2022, molar gas constant', '气体物质的量换算（R）依据')
  ]
}

// ---------------------------------------------------------------------------
// 4. 组合注册表
// ---------------------------------------------------------------------------

/** 阶段 2 组合注册表：阶段 1 注册表 + 本层新增的来源、试剂与模型边界。 */
export const stage2Registry: DomainRegistry = {
  ...registry,
  sources: [...registry.sources, usgsPhreeqcSource],
  reagents: [...registry.reagents, ammoniumChloride, bariumChloride],
  boundaries: [...registry.boundaries, equilibriumBoundary]
}

const speciesMap = new Map(stage2Registry.species.map(species => [species.id, species]))
const reagentMap = new Map(stage2Registry.reagents.map(reagent => [reagent.id, reagent]))

/** 按 id 取阶段 2 组合注册表中的物种。 */
export function stage2Species(speciesId: string) {
  return speciesMap.get(speciesId)
}

/** 按 id 取阶段 2 组合注册表中的试剂。 */
export function stage2Reagent(reagentId: string) {
  return reagentMap.get(reagentId)
}
