/**
 * 模型边界记录（阶段 1 数据层）。
 *
 * 三条记录分别说明：
 * 1. `v1-qualitative-bench`：现有实验台定性现象规则（phenomena.ts）的适用范围；
 * 2. `phase1-data-layer`：本阶段登记的试剂/物种/常数数据的适用条件与缺口；
 * 3. `stage0-reference-models`：基准案例里“独立理想近似”参考值的性质与限制。
 *
 * 当前产品不允许对任意输入做定量预测（quantitativePrediction: false）：
 * 阶段 0 的 PHREEQC 试件只用于基准对照，未接入实验台；实验台的测量工具只记录
 * 请求，不返回数值。任何边界一旦改变，必须同步更新本记录与开发状态。
 */

import type { ModelBoundaryRecord } from '../contracts.ts'
import { cite } from '../provenance.ts'

export const modelBoundaries: readonly ModelBoundaryRecord[] = [
  {
    id: 'v1-qualitative-bench',
    version: '1.0.0',
    stage: 'V1 阶段 1 数据层（v0.5.0）；定性规则沿用 v0.3.0 的六组规则',
    quantitativePrediction: false,
    engine: null,
    engineVersion: null,
    temperatureRange: null,
    pressureRange: null,
    supportedReactionFamilies: [],
    supportedGuides: ['dilution', 'acid-base', 'precipitation', 'copper', 'gas'],
    assumptions: [
      '现象只由 phenomena.ts 的六组已审核定性规则给出：AgCl 白色沉淀、Cu(OH)₂ 蓝色沉淀、CaCO₃ 白色沉淀、CO₂ 产气（Na₂CO₃ 分步 / NaHCO₃ 与 HCl）、酸碱中和、CO₃²⁻ 分步质子化。',
      '规则只在 25 °C、每次加入原液浓度 0.08–0.12 mol/L 时判定；其他温度或浓度一律返回 outside-range，不给出推断。',
      '按理想混合处理：加入后立即均匀，忽略活度系数、离子强度、体积收缩与混合热；生成的 CO₂ 视为立即逸出，溶液中不考虑溶解 CO₂ 的后续平衡。',
      '只展示终态与可观察现象（颜色、沉淀、气泡、中和），不声称速率或真实时间进程。'
    ],
    limitations: [
      '不给出 pH、沉淀量、气体体积、浓度等定量结果；实验台的“测量”工具只记录请求，不返回数值。',
      '仅覆盖上述六组反应；其他试剂组合不判定反应，不得据界面、动画或颜色推断未登记的反应。',
      '不覆盖 H₂SO₄、KOH、乙酸、KCl 参与的反应，也不覆盖氧化还原、络合、两性、HSO₄⁻ 二级电离、HCO₃⁻ 的两性电离和盐类水解。',
      '基准页显示的“独立理想近似”参考值不属于本边界的预测能力，见 stage0-reference-models。'
    ],
    effectiveFrom: '2026-12-17',
    citations: [
      cite(
        'openstax-chemistry-2e',
        'Chemistry 2e, §4.3 Classifying Chemical Reactions；§14.1–14.3 Acids and Bases',
        '定性反应分类与酸碱概念依据'
      ),
      cite(
        'iupac-didac-e16',
        'IUPAC DIDAC E16, solubility products of poorly soluble ionic compounds',
        '沉淀/溶解平衡的教学参考'
      )
    ]
  },
  {
    id: 'phase1-data-layer',
    version: '0.5.0',
    stage: '阶段 1：项目骨架与化学数据层（v0.5.0）',
    quantitativePrediction: false,
    engine: null,
    engineVersion: null,
    temperatureRange: null,
    pressureRange: null,
    supportedReactionFamilies: [],
    supportedGuides: [],
    assumptions: [
      '登记范围：12 种元素（H、C、N、O、Na、Cl、K、Ca、Cu、Ag、S、Ba）、24 个物种、13 种界面试剂、11 个常数、3 个基准案例。Fe 不属于本版登记范围。',
      '试剂记录只在 25 °C（298.15 K）、1 bar 下声明适用；温度/压力范围写成点区间，表示只登记该参考条件，不是可计算范围。',
      '水溶液试剂浓度范围 0.001–1 mol/L、默认 0.1 mol/L，按体积摩尔浓度标定；不换算质量摩尔浓度，也不计溶解造成的体积变化。',
      '分析组分是元素与电荷衡算的记账形式：强电解质按化学式完全电离，弱酸（乙酸）和纯水以分子记账；H₂SO₄ 的 2H⁺ + SO₄²⁻ 仅作记账，不声称第二步完全电离。',
      '所有常数均为 25 °C（298.15 K，K₀ 仅 298.15 K）参考值；R 为精确值 8.314462618 J·mol⁻¹·K⁻¹；K₀ 为淡水、盐度 0 的文献参数化并已本机复算。'
    ],
    limitations: [
      '不登记任何温度依赖（ΔH°、Van’t Hoff 等）；加热到 25 °C 以外的计算没有数据依据，不得输出“已核验”的温度修正结果。',
      '不登记活度系数、离子强度、Debye–Hückel 参数、水解/络合常数或气体逸度模型；参考值只适用于理想稀溶液近似。',
      '不登记 HSO₄⁻、CO₂(aq)、H₂CO₃ 真实分子物种；H₂CO₃* 只按 OpenStax 表观口径对应 Ka₁ = 4.3×10⁻⁷。',
      'Ksp(AgCl)、Ksp(CaCO₃)、Ksp(Cu(OH)₂) 只登记为数据；阶段 1 没有把它们接入实验台的现象或定量引擎。BaSO₄ 的 Ksp 采用 IUPAC 1.1×10⁻¹⁰，与 OpenStax Appendix J 的 2.3×10⁻⁸ 冲突已在数据中记录，不做平均。',
      '安全摘要仅为教学性改写，描述纯物质/浓品/粉尘的 GHS 要点与一般操作提示，不替代真实 SDS 与现场风险评估，也不构成“绝对安全”或“稀溶液无危害”的保证。',
      '数据尚未经化学教师或专业人员人工复核，也未做真实溶液实验测量；已核验指“来源可追溯、由脚本复算或核对”，不表示教学适用性已获外部评审。'
    ],
    effectiveFrom: '2026-12-17',
    citations: [
      cite('ciaaw-atomic-weights', 'Standard Atomic Weights 2024 — abridged', '元素原子量与摩尔质量来源'),
      cite(
        'openstax-chemistry-2e',
        'Chemistry 2e, §14.1, §14.3, Appendix H, Appendix J',
        '25 °C 弱酸/水的 Ka、Kw 与 Ksp 来源（BaSO₄ 除外）'
      ),
      cite('iupac-didac-e16', 'IUPAC DIDAC E16, BaSO₄ example', 'Ksp(BaSO₄) = 1.1×10⁻¹⁰ 的来源'),
      cite(
        'weiss-1974',
        'Weiss (1974), Marine Chemistry 2(3):203–215, freshwater K₀ parameterization',
        'CO₂ 亨利常数来源'
      ),
      cite('nist-codata-2022', 'NIST CODATA 2022, molar gas constant', 'R 的来源')
    ]
  },
  {
    id: 'stage0-reference-models',
    version: '1.0.0',
    stage: '阶段 0 离线参考模型（v0.4.0 交付）；阶段 1 登记为基准数据',
    quantitativePrediction: false,
    engine: null,
    engineVersion: null,
    temperatureRange: null,
    pressureRange: null,
    supportedReactionFamilies: [],
    supportedGuides: [],
    assumptions: [
      '基准 A（NH₄Cl 弱酸盐水解）：0.010 mol NH₄Cl 溶于 1 kg 水，一元弱酸理想近似，Ka(NH₄⁺)=5.6×10⁻¹⁰，25 °C、1 bar，忽略活度系数、NH₃ 挥发与水的自电离。',
      '基准 B（BaSO₄ 沉淀）：0.005 mol Ba²⁺、0.005 mol SO₄²⁻ 与 0.010 mol Na⁺、0.010 mol Cl⁻ 溶于 1 kg 水；Ksp(BaSO₄)=1.1×10⁻¹⁰（IUPAC），25 °C、1 bar，按理想稀溶液近似、忽略 Ba²⁺/SO₄²⁻ 水解与活度，并取中性点 pH 7.000。',
      '基准 C（NaHCO₃ 酸化与 CO₂ 逸出）：1 kg 水含 Na⁺、HCO₃⁻、Cl⁻ 各 0.10 mol（相当于 NaHCO₃ 与 HCl 等量混合），顶部 1.000 L 定容气相初始无 CO₂；25 °C、1 bar。参考模型为理想近似（活度系数 = 1、理想气体），只计 H₂CO₃* 的 Ka₁ = 4.3×10⁻⁷，忽略 CO₃²⁻ 与 OH⁻ 对电荷平衡的贡献；K₀ 取 Weiss (1974) 淡水公式在 298.15 K 的复算值 0.034061037478270446 mol·kgw⁻¹·atm⁻¹。',
      'PHREEQC 3（phreeqc.dat）在浏览器内的 WASM 运行只有阶段 0 的可行性试件证据（基准 A/B/C 的“阶段 0 实测”列），它与参考模型相互独立，只用于模型间对照；其数据库为第三方汇编、许可未逐项清权，未进入阶段 1 已核验数据层。',
      '基准容差：pH ±0.1（绝对），物质的量 ±5%（相对），依据开发计划与阶段 0 报告。'
    ],
    limitations: [
      '参考模型只覆盖基准 A/B/C 的特定输入，不是可用于任意用户操作的通用定量引擎。',
      '基准参考值不是实验测量真值；阶段 0 与 PHREEQC 的对比是模型间对照，不构成对真实溶液的定量承诺。',
      '不提供温度依赖、活度系数、动力学、速率或真实时间进程；不覆盖开放体系气体交换、蒸发与固相多晶型。',
      '当前实验台不调用 PHREEQC、不调用参考模型；基准页只把独立理想近似作为“参考”静态展示，不能据其推断实时实验数值。'
    ],
    effectiveFrom: '2026-12-17',
    citations: [
      cite(
        'openstax-chemistry-2e',
        'Chemistry 2e, §14.1, §14.3, Appendix H, Appendix J；§4.3',
        '基准 A/B/C 的 Ka、Kw、Ksp 与反应分类依据'
      ),
      cite('iupac-didac-e16', 'IUPAC DIDAC E16, BaSO₄ example', '基准 B 的 Ksp(BaSO₄) = 1.1×10⁻¹⁰ 依据'),
      cite(
        'weiss-1974',
        'Weiss (1974), Marine Chemistry 2(3):203–215, freshwater K₀ parameterization',
        '基准 C 的 CO₂ 亨利常数依据'
      ),
      cite('nist-codata-2022', 'NIST CODATA 2022, molar gas constant', '理想气体换算用 R 的依据')
    ]
  }
]
