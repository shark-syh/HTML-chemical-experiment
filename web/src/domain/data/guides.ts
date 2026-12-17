/**
 * 首发引导实验清单（阶段 1 课程梳理结果，见 docs/CURRICULUM_EXPERIMENTS.md）。
 *
 * 状态口径：
 * - `qualitative-bench`：现有 v0.4.0 实验台已能演示的 5 个引导（只做定性观察/
 *   加液记录；测量工具只记录请求，不返回数值）。id 与 web/src/lab.ts 的 guides 一一对应。
 * - `planned`：纳入首发 8 项、但需要阶段 2 的已审核反应规则/平衡计算或新增试剂才能上线，
 *   当前实验台不能执行，不得在界面写成已交付。
 * - `outside-v1`：课程有要求但超出 V1 范围，仅登记 id、课程位置与原因，不提供步骤。
 *
 * 课程依据写到章节级；无法从公开权威来源逐项核实的教材页码/用量已在
 * docs/CURRICULUM_EXPERIMENTS.md 中标注为待复核，本文件不写页码。
 */

import type { GuidedExperimentDefinition, OperationStep } from '../contracts.ts'
import { cite } from '../provenance.ts'
import { quantity } from '../units.ts'

const CURRICULUM_SOURCE = 'moe-chemistry-curriculum-2020'
const curriculumCitation = (locator: string) => cite(CURRICULUM_SOURCE, locator, '课程依据（课程标准/必做实验定位）')

const BOUNDARY_QUALITATIVE =
  '模型边界 v1-qualitative-bench：只在 25 °C、每次加入原液浓度 0.08–0.12 mol/L 时按 phenomena.ts 的六组已审核定性规则判定现象；不给出 pH、沉淀量、气体量或浓度等数值，测量工具只记录请求；不声称速率或时间进程。'
const BOUNDARY_PLANNED =
  '尚未交付，不在当前模型边界内：现有 v1-qualitative-bench 不支持此引导；需阶段 2 补全已审核反应规则与经核验的平衡计算（或补登记新试剂）后才可上线，当前不得输出任何“已核验”结果或定量数值。'

function step(
  id: string,
  kind: OperationStep['kind'],
  instruction: string,
  extra: Partial<Pick<OperationStep, 'reagentId' | 'amount' | 'temperature'>> = {}
): OperationStep {
  return { id, kind, instruction, ...extra }
}

const live: GuidedExperimentDefinition[] = [
  {
    id: 'dilution',
    title: '溶液的稀释',
    purpose: '记录稀释前后的加液量，练习使用浓度测量工具；理解稀释只改变浓度、不改变溶质的物质的量。',
    curriculum: [
      '人教版《化学》必修第一册 第二章第三节 物质的量（物质的量浓度与溶液稀释）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 1“配制一定物质的量浓度的溶液”的浓度计算衔接（本引导不含容量瓶操作）'
    ],
    reagents: ['nacl', 'h2o'],
    steps: [
      step('step-1', 'add-reagent', '加入 10 mL 氯化钠溶液（0.1 mol/L）。', {
        reagentId: 'nacl',
        amount: quantity(10, 'mL')
      }),
      step('step-2', 'add-water', '加入 50 mL 蒸馏水。', { reagentId: 'h2o', amount: quantity(50, 'mL') }),
      step('step-3', 'stir', '搅拌溶液，使混合均匀。'),
      step('step-4', 'measure', '请求测量物质的量浓度；当前测量工具只记录请求，不返回数值。')
    ],
    safety: [
      '氯化钠溶液：避免入眼或误食，实验后洗手。',
      '蒸馏水：不饮用实验用水，洒落后及时擦干。',
      '本引导只记录加液操作与测量请求，不显示真实数值，不能代替容量瓶定容操作。'
    ],
    modelBoundary: BOUNDARY_QUALITATIVE + ' 稀释换算（c₁V₁ = c₂V₂）属阶段 2 计算范围，当前不输出。',
    availability: 'qualitative-bench',
    note: '与 web/src/lab.ts 的 dilution 引导一一对应；v0.3.0 起可演示，仅记录操作/测量请求，无定量结果。',
    citations: [
      curriculumCitation(
        '附录3 必修 必做实验 1“配制一定物质的量浓度的溶液”（本引导只衔接浓度计算）；必修课程 主题2“常见的无机物及其应用”：物质的量浓度与溶液稀释'
      )
    ]
  },
  {
    id: 'acid-base',
    title: '酸碱中和',
    purpose: '逐滴加碱，观察中和反应的净离子式，记录两次 pH 测量请求。',
    curriculum: [
      '人教版《化学》必修第一册 第一章第二节 离子反应',
      '人教版《化学》选择性必修1 第三章第二节 水的电离和溶液的pH',
      '《普通高中化学课程标准（2017年版2020年修订）》必修课程 主题2：常见的无机物及其应用（离子反应与中和反应）'
    ],
    reagents: ['hcl', 'naoh'],
    steps: [
      step('step-1', 'add-reagent', '加入 10 mL 盐酸（0.1 mol/L）。', { reagentId: 'hcl', amount: quantity(10, 'mL') }),
      step('step-2', 'measure', '请求测量初始 pH；当前只记录请求。'),
      step('step-3', 'add-reagent', '滴加 0.05 mL 氢氧化钠溶液（0.1 mol/L）。', {
        reagentId: 'naoh',
        amount: quantity(0.05, 'mL')
      }),
      step('step-4', 'stir', '搅拌溶液。'),
      step('step-5', 'measure', '再次请求测量 pH；当前只记录请求。')
    ],
    safety: [
      '盐酸：0.001–1 mol/L 水溶液仍应避免接触眼和皮肤；真实操作佩戴护目镜，稀释时把酸加入水中。',
      '氢氧化钠溶液：避免入眼和接触皮肤，真实操作佩戴护目镜与手套。',
      '本引导只显示“中和，无明显变色”的定性提示，不显示 pH 数值，也不含指示剂变色模型。'
    ],
    modelBoundary: BOUNDARY_QUALITATIVE + ' 目标 pH 与剩余 n(H⁺)/n(OH⁻) 属阶段 2 定量范围，当前不输出。',
    availability: 'qualitative-bench',
    note: '与 web/src/lab.ts 的 acid-base 引导一一对应；现只判定“中和”定性现象并记录测量请求，不含滴定曲线或指示剂变色。',
    citations: [
      curriculumCitation(
        '必修课程 主题2“常见的无机物及其应用”：离子反应与中和反应；选择性必修课程 模块1“化学反应原理”：水的电离和溶液的 pH'
      )
    ]
  },
  {
    id: 'precipitation',
    title: '沉淀反应',
    purpose: '混合两种盐溶液，观察白色沉淀和搅拌后的变化。',
    curriculum: [
      '人教版《化学》必修第一册 第一章第二节 离子反应',
      '人教版《化学》选择性必修1 第三章第四节 沉淀溶解平衡（拓展）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修课程 主题2：常见的无机物及其应用（离子反应与沉淀）'
    ],
    reagents: ['cacl2', 'na2co3'],
    steps: [
      step('step-1', 'add-reagent', '加入 20 mL 氯化钙溶液（0.1 mol/L）。', {
        reagentId: 'cacl2',
        amount: quantity(20, 'mL')
      }),
      step('step-2', 'add-reagent', '加入 10 mL 碳酸钠溶液（0.1 mol/L）。', {
        reagentId: 'na2co3',
        amount: quantity(10, 'mL')
      }),
      step('step-3', 'stir', '搅拌溶液。'),
      step('step-4', 'measure', '请求测量沉淀量；当前只记录请求，不返回数值。')
    ],
    safety: [
      '氯化钙溶液：避免入眼或误食；溶解/稀释可能放热，实验后洗手。',
      '碳酸钠溶液：呈碱性，可刺激皮肤和眼睛；避免入眼、吸入粉尘或误食。',
      '本引导只做 CaCO₃ 白色沉淀的定性演示，不给出沉淀质量或物质的量。'
    ],
    modelBoundary: BOUNDARY_QUALITATIVE + ' CaCO₃ 沉淀量与剩余离子属阶段 2 定量范围，当前不输出。',
    availability: 'qualitative-bench',
    note: '与 web/src/lab.ts 的 precipitation 引导一一对应；只演示 Ca²⁺ + CO₃²⁻ → CaCO₃(s) 白色沉淀，不涉及 Ksp 计算。',
    citations: [
      curriculumCitation(
        '必修课程 主题2“常见的无机物及其应用”：离子反应；选择性必修课程 模块1“化学反应原理”：沉淀溶解平衡（拓展，当前不计算 Ksp）'
      )
    ]
  },
  {
    id: 'copper',
    title: '蓝色沉淀',
    purpose: '观察硫酸铜溶液的颜色，加入碱后搅动杯中的沉淀。',
    curriculum: [
      '人教版《化学》必修第一册 第一章第二节 离子反应（Cu²⁺ 与 OH⁻ 的离子反应）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修课程 主题2：常见的无机物及其应用（离子反应）'
    ],
    reagents: ['cuso4', 'naoh'],
    steps: [
      step('step-1', 'add-reagent', '加入 30 mL 硫酸铜溶液（0.1 mol/L）。', {
        reagentId: 'cuso4',
        amount: quantity(30, 'mL')
      }),
      step('step-2', 'add-reagent', '加入 60 mL 氢氧化钠溶液（0.1 mol/L）。', {
        reagentId: 'naoh',
        amount: quantity(60, 'mL')
      }),
      step('step-3', 'stir', '在烧杯中划动搅拌，观察蓝色沉淀。')
    ],
    safety: [
      '硫酸铜溶液：吞咽有害、刺激皮肤和眼睛，对水生生物毒性大；避免接触，废液不倒入自然水体。',
      '氢氧化钠溶液：避免入眼和接触皮肤，真实操作佩戴护目镜与手套。',
      '本引导只作 Cu(OH)₂ 蓝色沉淀的定性演示，不给出沉淀量；过量 OH⁻ 下的配合行为未建模。'
    ],
    modelBoundary:
      BOUNDARY_QUALITATIVE + ' 沉淀量与剩余 Cu²⁺ 属阶段 2 定量范围；过量 OH⁻ 生成配合物仅列为待复核，不建模。',
    availability: 'qualitative-bench',
    note: '与 web/src/lab.ts 的 copper 引导一一对应；只演示 Cu²⁺ + 2OH⁻ → Cu(OH)₂(s) 蓝色沉淀，不包含配合反应或 Ksp 数值。',
    citations: [curriculumCitation('必修课程 主题2“常见的无机物及其应用”：离子反应（Cu²⁺ 与 OH⁻ 生成 Cu(OH)₂ 沉淀）')]
  },
  {
    id: 'gas',
    title: '碳酸氢钠与酸',
    purpose: '观察杯中的二氧化碳气泡，查看净离子方程式。',
    curriculum: [
      '人教版《化学》必修第一册 第二章第一节 钠及其化合物（NaHCO₃ 与酸的反应）',
      '人教版《化学》选择性必修1 第三章第一节 电离平衡（HCO₃⁻/H₂CO₃ 体系）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修课程 主题2：常见的无机物及其应用'
    ],
    reagents: ['hcl', 'nahco3'],
    steps: [
      step('step-1', 'add-reagent', '加入 10 mL 盐酸溶液（0.1 mol/L）。', {
        reagentId: 'hcl',
        amount: quantity(10, 'mL')
      }),
      step('step-2', 'add-reagent', '加入 10 mL 碳酸氢钠溶液（0.1 mol/L）。', {
        reagentId: 'nahco3',
        amount: quantity(10, 'mL')
      }),
      step('step-3', 'stir', '搅拌溶液。'),
      step('step-4', 'measure', '记录二氧化碳生成量测量请求；当前只记录请求，不返回数值。')
    ],
    safety: [
      '盐酸：避免接触眼和皮肤；真实操作佩戴护目镜，稀释时把酸加入水中。',
      '碳酸氢钠溶液：刺激性较低，但应避免入眼或吸入粉尘；与酸混合会放出 CO₂，容器不可密闭。',
      '本引导只作 CO₂ 气泡的定性演示，不给出气体体积、pH 或剩余 HCO₃⁻ 数值。'
    ],
    modelBoundary: BOUNDARY_QUALITATIVE + ' CO₂ 气体量、pH 与剩余 HCO₃⁻ 属阶段 2 定量范围，当前不输出。',
    availability: 'qualitative-bench',
    note: '与 web/src/lab.ts 的 gas 引导一一对应；只演示 H⁺ + HCO₃⁻ → CO₂(g)↑ + H₂O(l) 的气泡现象，不涉及气液平衡计算。',
    citations: [
      curriculumCitation(
        '必修课程 主题2“常见的无机物及其应用”：钠及其化合物（NaHCO₃ 与酸反应）；选择性必修课程 模块1“化学反应原理”：电离平衡（HCO₃⁻/H₂CO₃ 体系）'
      )
    ]
  }
]

const planned: GuidedExperimentDefinition[] = [
  {
    id: 'carbonate-stepwise',
    title: '碳酸钠分步加酸（待交付）',
    purpose:
      '向碳酸钠溶液中逐滴加入盐酸，认识 CO₃²⁻ 先质子化为 HCO₃⁻、再放出 CO₂ 的分步过程，并定量记录每步 pH 与 CO₂ 累计量。',
    curriculum: [
      '人教版《化学》必修第一册 第二章第一节 钠及其化合物（Na₂CO₃ 与 HCl 的分步反应）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修课程 主题2：常见的无机物及其应用'
    ],
    reagents: ['hcl', 'na2co3', 'h2o'],
    steps: [
      step('step-1', 'note', '待阶段 2：现有 phenomena.ts 已有 HCl + Na₂CO₃ 的分步定性规则，但本引导尚未接入实验台。'),
      step('step-2', 'note', '目标（待实现）：记录每步 pH、CO₂ 累计量与 HCO₃⁻/CO₃²⁻ 分布；明确不做连续滴定曲线。')
    ],
    safety: [
      '盐酸：避免接触眼和皮肤；碳酸钠溶液呈碱性，可刺激皮肤和眼睛。',
      '混合会放出 CO₂，虚拟实验同样不得密闭容器；真实操作注意通风。',
      '当前实验台不能执行本引导，不要按目标描述把任何界面数值当作已核验结果。'
    ],
    modelBoundary:
      BOUNDARY_PLANNED +
      ' 所需数据：Ka₁/Ka₂(H₂CO₃)、Kw、CO₂ 亨利常数（已在数据层登记）；仍需阶段 2 的定量计算与规则接入。',
    availability: 'planned',
    note: '首发 8 项之一，待阶段 2 交付；数据层已登记相关常数，但当前没有定量输出能力，界面不得写成已上线。',
    citations: [curriculumCitation('必修课程 主题2“常见的无机物及其应用”：钠及其化合物（Na₂CO₃ 与盐酸的分步反应）')]
  },
  {
    id: 'weak-acid-base',
    title: '乙酸与氢氧化钠（弱酸中和，待交付）',
    purpose:
      '向乙酸溶液中逐滴加入氢氧化钠溶液，认识弱酸的部分电离与缓冲行为，定量记录不同加碱量下 pH、中和程度与物种分布。',
    curriculum: [
      '人教版《化学》必修第二册 第七章第三节 乙醇与乙酸（乙酸的酸性）',
      '人教版《化学》选择性必修1 第三章第一节 电离平衡、第二节 水的电离和溶液的pH',
      '《普通高中化学课程标准（2017年版2020年修订）》选择性必修课程 模块1“化学反应原理”：电离平衡与溶液的 pH'
    ],
    reagents: ['hac', 'naoh', 'h2o'],
    steps: [
      step('step-1', 'note', '待阶段 2：当前实验台对 hac 没有已审核反应规则，本引导不可执行。'),
      step(
        'step-2',
        'note',
        '目标（待实现）：不同加碱量下的 pH、缓冲区、中和程度与剩余 hac/acetate；所需 Ka(HAc)、Kw 已在数据层登记。'
      )
    ],
    safety: [
      '乙酸（稀溶液）：有刺激性酸味，浓乙酸可灼伤皮肤、眼睛和呼吸道；真实操作避免接触并在通风处使用。',
      '氢氧化钠溶液：避免入眼和接触皮肤，真实操作佩戴护目镜与手套。',
      '当前实验台不能执行本引导，不得据乙酸试剂记录推断任何中和结果。'
    ],
    modelBoundary: BOUNDARY_PLANNED + ' 所需数据：Ka(HAc)、Kw（已登记）；需阶段 2 新增 hac 参与的已审核规则/平衡计算。',
    availability: 'planned',
    note: '首发 8 项之一，待阶段 2 交付；乙酸只登记为试剂与 Ka，未接入现象规则。',
    citations: [
      curriculumCitation(
        '必修课程 主题4“简单的有机化合物及其应用”：乙醇与乙酸（乙酸的酸性）；选择性必修课程 模块1“化学反应原理”：电离平衡与溶液的 pH'
      )
    ]
  },
  {
    id: 'salt-hydrolysis',
    title: '盐类水解（待交付）',
    purpose:
      '比较 CH₃COONa、NH₄Cl、Na₂CO₃ 与 NaCl 水溶液的酸碱性，认识弱酸阴离子/弱碱阳离子的水解，并定量记录 pH、水解度与主要物种。',
    curriculum: [
      '人教版《化学》选择性必修1 第三章第三节 盐类的水解',
      '《普通高中化学课程标准（2017年版2020年修订）》选择性必修课程 模块1“化学反应原理”：盐类的水解（正文“盐溶液的酸碱性”探究）',
      '课标附录3 选择性必修 必做实验“盐类水解的应用”以 FeCl₃ 配制/净水、Fe(OH)₃ 胶体、Na₂CO₃ 去污为内容；本引导只是其概念前置，不等同也不覆盖该实验活动'
    ],
    reagents: ['na2co3', 'nacl', 'h2o'],
    steps: [
      step('step-1', 'note', '待阶段 2：需新增 CH₃COONa、NH₄Cl 试剂（及相应溶液配制规则）后才可设计完整对照。'),
      step(
        'step-2',
        'note',
        '目标（待实现）：0.1 mol/L CH₃COONa、NH₄Cl、Na₂CO₃、NaCl 的 pH、水解度与主要物种；所需 Ka(HAc)、Ka(NH₄⁺)、Ka₁/Ka₂(H₂CO₃)、Kw 已在数据层登记。'
      )
    ],
    safety: ['本引导所需试剂尚未全部登记，当前实验台不能执行；不得把 Na₂CO₃/NaCl 的现有记录当作盐类水解结论。'],
    modelBoundary: BOUNDARY_PLANNED + ' 需新增 CH₃COONa、NH₄Cl 试剂并接入阶段 2 的平衡计算。',
    availability: 'planned',
    note: '首发 8 项之一，待阶段 2；不能仅凭已登记的 Ka 就把本引导标为可演示。',
    citations: [
      curriculumCitation(
        '选择性必修课程 模块1“化学反应原理”：盐类的水解（正文“盐溶液的酸碱性”探究）；为附录3 选择性必修 必做实验“盐类水解的应用”的概念前置，不等同/不覆盖该实验活动'
      )
    ]
  }
]

/** outside-v1 记录在课程标准/必做实验清单中的定位（引用 locator）。 */
const OUTSIDE_LOCATORS: Record<string, string> = {
  'neutralization-titration':
    '附录3 选择性必修 必做实验“强酸与强碱的中和滴定”；选择性必修课程 模块1“化学反应原理”：水的电离和溶液的 pH',
  electrochemistry: '附录3 必修 必做实验 7“化学能转化成电能”；必修课程 主题3“物质结构基础与化学反应规律”',
  'reaction-rate':
    '附录3 必修 必做实验 6“化学反应速率的影响因素”（必修第二册 第六章第二节 化学反应的速率与限度；实验活动 7 化学反应速率的影响因素）；选择性必修课程 模块1“化学反应原理”：化学反应速率',
  'organic-ethanol-acetic': '附录3 必修 必做实验 9“乙醇、乙酸的主要性质”；必修课程 主题4“简单的有机化合物及其应用”',
  'periodic-trends': '附录3 必修 必做实验 5“同周期、同主族元素性质的递变”',
  'sulfur-conversion': '附录3 必修 必做实验 3“不同价态含硫物质的转化”',
  'molecular-models': '附录3 必修 必做实验 8“搭建球棍模型认识有机化合物分子结构的特点”',
  'crude-salt-purification':
    '附录3 必修 必做实验 4“用化学沉淀法去除粗盐中的杂质离子”（必修第二册 第五章 实验活动 4；衔接必修第一册 第一章第二节 离子反应）',
  'equilibrium-shift':
    '附录3 选择性必修 必做实验“探究影响化学平衡移动的因素”；选择性必修课程 模块1“化学反应原理”：化学平衡',
  'iron-redox': '附录3 必修 必做实验 2“铁及其化合物的性质”',
  'complex-preparation': '附录3 选择性必修 必做实验“简单配合物的制备”；选择性必修课程 模块2“物质结构与性质”'
}

function outside(
  id: string,
  title: string,
  curriculum: readonly string[],
  reason: string,
  reagents: readonly string[] = []
): GuidedExperimentDefinition {
  return {
    id,
    title,
    purpose: `课程有要求但超出 V1 范围：${reason}`,
    curriculum,
    reagents,
    steps: [step('scope', 'note', `不在 V1 实验台范围：${reason} 当前不提供该引导的操作步骤或结果。`)],
    safety: ['本引导仅用于登记课程范围；当前实验台不支持，请勿据此在虚拟实验台或真实实验室自行操作。'],
    modelBoundary:
      '模型边界：超出 V1 范围，当前 v1-qualitative-bench 与阶段 1 数据层均不覆盖此实验，不输出任何现象或数值。',
    availability: 'outside-v1',
    note: 'outside-v1 记录，仅用于保持课程梳理的完整性；不是已交付功能。',
    citations: [curriculumCitation(OUTSIDE_LOCATORS[id])]
  }
}

const outsideV1: GuidedExperimentDefinition[] = [
  outside(
    'neutralization-titration',
    '强酸与强碱的中和滴定',
    [
      '人教版《化学》选择性必修1 第三章第二节 水的电离和溶液的pH',
      '《普通高中化学课程标准（2017年版2020年修订）》选择性必修 必做实验“强酸与强碱的中和滴定”'
    ],
    '需要定量滴定曲线、指示剂变色与精确体积操作，V1 明确不包含定量滴定模型。'
  ),
  outside(
    'electrochemistry',
    '化学能转化成电能（原电池/电解/电镀/燃料电池）',
    [
      '人教版《化学》必修第二册 第六章第一节 化学反应与能量变化',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 7“化学能转化成电能”'
    ],
    '涉及氧化还原电对、电极电势与电子转移，超出 V1 的溶液平衡与定性反应范围。'
  ),
  outside(
    'reaction-rate',
    '化学反应速率的影响因素',
    [
      '人教版《化学》必修第二册 第六章第二节 化学反应的速率与限度；第六章 实验活动 7 化学反应速率的影响因素',
      '人教版《化学》选择性必修1 第二章第一节 化学反应速率（拓展）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 6“化学反应速率的影响因素”'
    ],
    '需要经标定的动力学常数与真实时间进程，V1 不声称速率。'
  ),
  outside(
    'organic-ethanol-acetic',
    '乙醇、乙酸的主要性质',
    [
      '人教版《化学》必修第二册 第七章第三节 乙醇与乙酸',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 9“乙醇、乙酸的主要性质”'
    ],
    '以有机反应（酯化、氧化等）为主；本 V1 只用乙酸登记弱酸试剂，不含有机反应模型。',
    ['hac']
  ),
  outside(
    'periodic-trends',
    '同周期、同主族元素性质的递变',
    [
      '人教版《化学》必修第一册 第四章 物质结构 元素周期律',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 5“同周期、同主族元素性质的递变”'
    ],
    '需要卤素等新试剂与氧化还原规则，数据与模型均未覆盖。'
  ),
  outside(
    'sulfur-conversion',
    '不同价态含硫物质的转化',
    [
      '人教版《化学》必修第二册 第五章第一节 硫及其化合物',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 3“不同价态含硫物质的转化”'
    ],
    '涉及浓硫酸、SO₂、H₂S 等危险试剂与氧化还原，安全与规则未覆盖。'
  ),
  outside(
    'molecular-models',
    '搭建球棍模型认识有机化合物分子结构',
    [
      '人教版《化学》必修第二册 第七章第一节 认识有机化合物',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 8“搭建球棍模型认识有机化合物分子结构的特点”'
    ],
    '为分子结构建模活动，不是溶液实验，V1 不含分子模型工具。'
  ),
  outside(
    'crude-salt-purification',
    '用化学沉淀法去除粗盐中的杂质离子',
    [
      '人教版《化学》必修第二册 第五章 实验活动 4 用化学沉淀法去除粗盐中的杂质离子（衔接必修第一册 第一章第二节 离子反应）',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 4“用化学沉淀法去除粗盐中的杂质离子”'
    ],
    '需要 BaCl₂、Na₂CO₃、NaOH 等新试剂，以及过滤、蒸发、pH 检验等操作，超出 V1 操作集。'
  ),
  outside(
    'equilibrium-shift',
    '探究影响化学平衡移动的因素',
    [
      '人教版《化学》选择性必修1 第二章第二节 化学平衡',
      '《普通高中化学课程标准（2017年版2020年修订）》选择性必修 必做实验“探究影响化学平衡移动的因素”'
    ],
    '需要完整的平衡移动模型与温度/浓度扰动数据，首发不做。'
  ),
  outside(
    'iron-redox',
    '铁及其化合物的性质',
    [
      '人教版《化学》必修第一册 第三章第一节 铁及其化合物',
      '《普通高中化学课程标准（2017年版2020年修订）》必修 必做实验 2“铁及其化合物的性质”'
    ],
    '需要 Fe、FeCl₂、FeCl₃、KSCN、H₂O₂ 等新试剂与经审核的氧化还原规则，列为 V1 后续批次，不在首发 8 项。'
  ),
  outside(
    'complex-preparation',
    '简单配合物的制备',
    [
      '人教版《化学》选择性必修2 第三章第四节 配合物与超分子',
      '《普通高中化学课程标准（2017年版2020年修订）》选择性必修 必做实验“简单配合物的制备”'
    ],
    '需要 NH₃·H₂O 等新试剂与配合反应常数，后续批次。'
  )
]

export const guidedExperiments: readonly GuidedExperimentDefinition[] = [...live, ...planned, ...outsideV1]

export const guideById = (id: string): GuidedExperimentDefinition | undefined =>
  guidedExperiments.find(guide => guide.id === id)

export const liveGuideIds: readonly string[] = live.map(guide => guide.id)
