/**
 * 验收问题追踪（界面展示用）。
 *
 * 这些条目只复述仓库已记录的事实与边界，不把未完成事项包装成已通过。每轮验收后
 * 须与 docs/PHREEQC_FEASIBILITY.md、docs/DATA_SOURCES.md、docs/DATA_MODEL.md、
 * 开发状态.md 同步。
 */

export type CaveatState = 'handled' | 'disclosed' | 'open' | 'not-done'

export interface DataCaveat {
  readonly id: string
  readonly area: string
  readonly title: string
  readonly state: CaveatState
  readonly detail: string
}

export const caveatStateLabel: Record<CaveatState, string> = {
  handled: '本版已处理',
  disclosed: '已披露并保留证据',
  open: '未关闭（阶段 2 前需关闭或显式接受）',
  'not-done': '尚未开展'
}

export const dataCaveats: readonly DataCaveat[] = [
  {
    id: 'wasm-provenance',
    area: '高优先 · 内核来源',
    title: '官方源码重建与原生对照已通过；浏览器仍加载 npm 预编译件',
    state: 'open',
    detail:
      '本版已用官方 v3.8.6 源码（commit 47ce8e0）经 Emscripten 7.0.5 重建 Node CLI WASM，三组基准与原生 3.8.6 全部通过容差，证据见 docs/evidence/native-cross-validation/ 与 docs/evidence/wasm-rebuild/。但重建件是 NODERAWFS CLI 模块，浏览器试件仍加载 npm phreeqc@0.1.0-alpha.1 预编译的 3.8.6-17100 包；尚未用官方源码产物替换浏览器包。替换需另做 IPhreeqc C API 浏览器模块适配，阶段 2 前仍需关闭或显式接受。'
  },
  {
    id: 'phreeqc-database-rights',
    area: '高优先 · 数据权利',
    title: 'phreeqc.dat 的第三方汇编权利未逐项清权',
    state: 'open',
    detail:
      '已保留 USGS 官方 v3.8.6 数据库原文、NOTICE 与哈希；数据库含 NIST、SCD、LLNL、Blount 等第三方文献汇编值，USGS 版权页本次抓取也受 bot 限制。未逐项取得上游授权、未做法律清权，不声称已完成；阶段 2 接入前仍需关闭或显式接受。'
  },
  {
    id: 'teacher-review',
    area: '高优先 · 外部复核',
    title: '未经教师或专业人员复核',
    state: 'open',
    detail:
      '2026-12-18 的核对只覆盖来源可追溯、安全原始卡片直接核对、组成与记账的脚本校验；没有教师或专业人员复核教学适用性，也不是真实实验标定。阶段 2 前仍需外部复核或由项目负责人明确接受。'
  },
  {
    id: 'openstax-license',
    area: '来源 · 许可',
    title: 'OpenStax Chemistry 2e 为非商业许可，商用前须换源或取得许可',
    state: 'disclosed',
    detail:
      '当前常数主来源仍包含 CC BY-NC-SA 4.0 的 OpenStax Chemistry 2e；其版权页明确限制未经书面许可用于 LLM 训练/生成式 AI，未来商用须另行取得许可或替换来源。公开审计已给出 USGS wateq4f/minteq 替代方案与数值差异，本版未擅自更换主值。'
  },
  {
    id: 'iupac-baso4',
    area: '来源 · 一手核验',
    title: 'IUPAC DIDAC E16 的 BaSO₄ 一手原文仍待复核',
    state: 'open',
    detail:
      'iupac.org、旧站、List、Gold Book、rsync 与南京大学镜像均返回 403/483/超时；只取得搜索索引片段（1.1×10⁻¹⁰，原文只说 room temperature），未能核对作者、年份与 25 °C 条件。当前 Ksp(BaSO₄) = 1.1×10⁻¹⁰ 与 USGS wateq4f 换算值 1.07×10⁻¹⁰ 一致，但不把 E16 称为已一手复核；仍保留 2.3×10⁻⁸ 备选。'
  },
  {
    id: 'icsc-niosh',
    area: '来源 · 安全信息',
    title: 'ICSC / NIOSH 安全要点已直接核对，但不等于教师审核',
    state: 'handled',
    detail:
      '本版对 11 张适用 ICSC 卡经 INCHEM 镜像读取全文与 6 条 NIOSH Pocket Guide 记录做了直接核对，并核对 13 条 ECHA C&L 分类聚合；安全摘要仍为中文教学改写，不是原始卡片逐字转录。ILO 当前站点仍 403、INCHEM 版本是否最新未证；核对记录见 docs/evidence/safety-direct-audit-2026-12-18.md。'
  },
  {
    id: 'echa-notifications',
    area: '来源 · 安全信息',
    title: 'ECHA 原始通知与卷宗尚未开启',
    state: 'open',
    detail:
      '13 条登记试剂已直接核对 ECHA C&L Inventory 的分类聚合页，但未打开原始 CLP 通知、卷宗或评估报告。ECHA 来源保守按 citation-only 仅引用事实；界面与文档不声称已完成原始通知审核。'
  },
  {
    id: 'textbook-pages',
    area: '来源 · 教材实验',
    title: '教材实验页码与精确用量未公开逐项核实',
    state: 'open',
    detail:
      '课标只引用官方课程文件中的实验名称与要求；教材版本、页码、精确用量与部分操作细节未从公开权威来源逐项核实，未把这些细节写成已验证数据。'
  },
  {
    id: 'baso4-conflict',
    area: '数据 · 冲突',
    title: 'OpenStax 附录 J 的 BaSO₄ 2.3×10⁻⁸ 成因未明',
    state: 'disclosed',
    detail:
      '2026-12-18 复核：Chemistry 2e 及其 Atoms First 2e、Chemistry 1e 当前页的 BaSO₄ 行均为 2.3×10⁻⁸，无行列错位，与 1.1×10⁻¹⁰ 相差约 209 倍。外部手册把 2.3×10⁻⁸ 列在草酸钡，支持“串值”假设，但未获 OpenStax errata 状态证实。当前仍用 IUPAC 1.1×10⁻¹⁰（USGS wateq4f 亦给 1.07×10⁻¹⁰），2.3×10⁻⁸ 仅作备选保留。'
  },
  {
    id: 'ka2-conflict',
    area: '数据 · 冲突',
    title: 'Ka₂(H₂CO₃) 同页 4.7×10⁻¹¹ 与 5.6×10⁻¹¹ 不一致',
    state: 'disclosed',
    detail:
      '现行 OpenStax 三版可见表为 4.7×10⁻¹¹，同页无障碍摘要仍为 5.6×10⁻¹¹；PSU 2018 改编页可见表为 5.6×10⁻¹¹，支持“可见表已改、摘要未同步”。USGS wateq4f/phreeqc 的 pKa₂ = 10.329 推得 4.69×10⁻¹¹，支持保留 4.7×10⁻¹¹ 主值，5.6×10⁻¹¹ 仅备选；Ka₁ 4.3×10⁻⁷ 与 USGS 表观推得 4.45×10⁻⁷ 相差 3.5%，差异记录在来源审计中，本版未改值。'
  },
  {
    id: 'data-ui',
    area: '产品 · 数据接入',
    title: '主实验台已接入只读的试剂安全、来源与守恒审计面板',
    state: 'handled',
    detail:
      '本版新增「数据与来源」面板，可从顶部导航或观察区「查看数据与依据」打开：13 种试剂的摩尔质量、条件、安全提示、引用与核对范围，11 个常数及备选冲突，11 个来源与许可，以及基于通用 auditConservation 的 13 行元素/电荷记账审计。面板不改变反应规则，也不输出定量结果。'
  },
  {
    id: 'quantitative',
    area: '产品 · 定量结果',
    title: '主实验台尚未接入阶段 2 定量计算',
    state: 'open',
    detail:
      '阶段 2 的 PHREEQC 引擎接入、单位换算、反应规则、结果状态与误差显示尚未实现。本版只接入只读数据、安全/来源与记账审计；主实验台观察区的 pH、物种浓度、沉淀量与气体量仍显示“—”，不产生任何定量预测。'
  },
  {
    id: 'temperature-range',
    area: '数据 · 条件范围',
    title: '未登记温度依赖与其他浓度/压力区间',
    state: 'disclosed',
    detail:
      '试剂与常数只登记 25 °C（298.15 K）、1 bar 参考点；浓度只登记 0.001–1 mol/L。没有 ΔH°、Van’t Hoff、活度系数、高压或非水体系数据；加热工具不产生定量结果，不把 25 °C 的常数外推到其他条件。'
  },
  {
    id: 'real-lab',
    area: '验证 · 实验标定',
    title: '未做真实实验标定',
    state: 'not-done',
    detail:
      '所有数值来自资料、热力学数据库与模型对照，不是真实溶液测量真值；未进行温度、活度、动力学或真实收率的实验标定。真实实验需在教师指导下另行设计。'
  },
  {
    id: 'browser-e2e',
    area: '验证 · 浏览器',
    title: '主实验台数据面板与阶段 0 已重跑浏览器自动化（限 Chromium）',
    state: 'handled',
    detail:
      '本版新增 verify:data-ui 界面 E2E：覆盖顶部导航/观察区两个入口、13 种试剂详情、11 个常数与冲突、13 行审计、11 个来源、16 条未决、关闭后的状态保持、无外部请求与移动端 390 px 布局；并重跑 verify:feasibility 的 88 项。仅实测本机 Chromium 159 无头浏览器，未覆盖 Firefox/Safari、真实触摸设备、读屏器与真实实验。'
  },
  {
    id: 'format-scope',
    area: '工程 · 格式',
    title: 'format:check 已扩至全部源代码、测试、脚本与配置',
    state: 'handled',
    detail:
      '本版对 web 的 src、tests、scripts 与配置文件全量执行 Prettier 3.10.3，并把 format/format:check 的作用域扩至同一范围；仅 public/third_party、package-lock.json 与 Markdown 按 .prettierignore 排除。第三方资产未被改写。'
  }
]
