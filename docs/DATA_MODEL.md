# 阶段 1 数据模型、验证与边界说明（v0.6.0；第 1–6 节为阶段 1 原始记录，后续状态见第 7–9 节）

第 1–6 节记录**阶段 1「项目骨架与化学数据层」**的原始交付：类型检查、格式化、数据契约、来源与许可登记、已核验的少量试剂/物种/常数、三组基准的离线登记、课程引导清单与模型边界声明，配可复现的校验和测试；当时没有改动界面或接入定量计算。v0.6.0 已把数据层以只读「数据与来源」接入主实验台（见第 7 节），但仍**没有把任何定量计算接入学生实验台**，`lab.ts`/`phenomena.ts` 的定性规则、五项引导与本地存档继续保留。

- 数据来源、取值、冲突与许可：[DATA_SOURCES.md](DATA_SOURCES.md)（11 个来源；主核查 2026-12-17，2026-12-18 补强，见 §8）
- 课程与教材梳理：[CURRICULUM_EXPERIMENTS.md](CURRICULUM_EXPERIMENTS.md)（19 个引导的课程定位与首发决定）
- 既有定性反应规则：[QUALITATIVE_REACTIONS.md](QUALITATIVE_REACTIONS.md)
- 阶段 0 内核可行性报告：[PHREEQC_FEASIBILITY.md](PHREEQC_FEASIBILITY.md)（本阶段未改变其结论）

## 1. 代码位置与命令

| 路径 | 职责 |
| --- | --- |
| `web/src/domain/units.ts` | 带单位的量 `Quantity<U>`、单位换算、同量纲求和、范围判断、温度换算（K/°C）、显示格式化 |
| `web/src/domain/provenance.ts` | 来源、许可与引用类型；`cite(sourceId, locator, note)`；`VERIFIABLE_REDISTRIBUTIONS` |
| `web/src/domain/contracts.ts` | 全部记录、结果、守恒审计、操作记录、模型边界与注册表的 TypeScript 接口 |
| `web/src/domain/formula.ts` | 独立化学式解析（元素/下标/括号）、组成合并比较、摩尔质量、物料 `auditConservation` |
| `web/src/domain/validate.ts` | 注册表、计算结果、实验记录校验；`checkMassAndChargeBalance`；`mol()` 辅助 |
| `web/src/domain/data/sources.ts` | 11 个来源登记（许可、再分发等级、URL、核查日期、说明）；见 §7 修订 |
| `web/src/domain/data/elements.ts` | 12 种登记元素的 CIAAW 2024 简略原子量（Fe 占位已于 2026-12-18 移除）；见 §7 修订 |
| `web/src/domain/data/species.ts` | 24 个物种（离子、分子、气体、沉淀）的组成、电荷、相态与摩尔质量 |
| `web/src/domain/data/reagents.ts` | 13 种试剂的化学式、分析组分、浓度/温度/压力范围、安全信息、假设与引用 |
| `web/src/domain/data/constants.ts` | 11 个常数：Kw、Ka(NH₄⁺)、Ka(HAc)、Ka₁/Ka₂(H₂CO₃)、四个 Ksp、CO₂ 亨利常数、气体常数 R |
| `web/src/domain/data/benchmarks.ts` | 阶段 0 三组基准（A 弱酸盐水解、B 重晶石沉淀、C 碳酸氢钠酸化与 CO₂ 逸出）的离线登记 |
| `web/src/domain/data/guides.ts` | 19 个课程引导：5 个 `qualitative-bench`、3 个 `planned`、11 个 `outside-v1` |
| `web/src/domain/data/boundaries.ts` | 3 条模型边界：`v1-qualitative-bench`、`phase1-data-layer`、`stage0-reference-models` |
| `web/src/domain/data/registry.ts` | 单一注册表入口 `registry`（及具名再导出） |
| `web/tests/domain.test.mjs` | 13 项单元测试：单位、化学式、守恒、结果规则、实验记录、校验器负向用例 |
| `web/tests/data.test.mjs` | 15 项数据测试：注册表清单、原子量、物种、试剂、来源、常数、基准证据、引导、边界与负向篡改 |
| `web/scripts/verify-data.mjs` | 123 项独立核验：不调用校验器的守恒/摩尔质量/容差函数，重新解析化学式、求和原子量、做物料/电荷衡算并复算基准 |

在 `web/` 下执行（Windows 11、Node.js v26.7.0，直接运行 `.ts`）：

```powershell
npm.cmd run test:data         # node --test tests/domain.test.mjs tests/data.test.mjs
npm.cmd run verify:data       # node scripts/verify-data.mjs（123 项；每次运行重新核对）
npm.cmd run format:check      # Prettier --check，覆盖 src/tests/scripts 与配置
npm.cmd run test              # 原有实验台 15 + 可行性 6 + 本轮 28 = 49 项
npm.cmd run lint              # oxlint
npm.cmd run build             # tsc -b && vite build
```

`verify:data` 支持 `--json <输出文件>` 写出机器可读报告；v0.5.0 原始证据为 `docs/evidence/stage1-verify-data-2026-12-17.txt` 与 `.json`、`docs/evidence/stage1-tests-2026-12-17.txt`、`stage1-full-test-2026-12-17.txt`、`stage1-lint-2026-12-17.log`、`stage1-build-2026-12-17.log`、`stage1-format-check-2026-12-17.log`。**v0.6.0 起 `format`/`format:check` 覆盖全部 `src/**/*.{ts,tsx,css}`、`tests/**/*.mjs`、`scripts/**/*.mjs` 与配置文件**，历史 UI/测试/脚本已统一格式；Markdown、vendor 与 evidence 不在 Prettier 范围。最终 2026-12-18 证据以 `stage1-*-2026-12-18.*` 为准。`tsconfig` 未为存量代码开启 `noUnusedLocals` 等会引发无关改动的选项。

## 2. 分层与数据流

```
units / provenance / contracts          类型与量纲（无业务数据）
        ↓
formula / validate                      纯函数：解析、守恒、结果规则、校验器
        ↓
data/*.ts                               只读数据记录（引用 constants 中的原子量等）
        ↓
data/registry.ts                        汇总为 DomainRegistry
        ↓
测试 / verify-data / 后续阶段 2 的计算与界面
```

- 数据层目前**只被测试与核验脚本导入**，不进入打包入口；界面行为与 v0.4.0 相同（`npm run build` 仍生成主实验台与 `feasibility.html` 两个入口）。
- `registry.reagents` 的 id、名称与顺序已由测试与核验脚本断言与 `web/src/catalog.ts` 的 13 种试剂一致；新增 `Fe` 仅登记为元素（供后续阶段使用），**不在现有试剂或物种中**。
- 所有数值以 `{ value, unit }` 保存，运算在规范单位下进行，显示时才格式化（`formatQuantity`）。温度支持 K/°C 仿射换算；R 同时登记 J·mol⁻¹·K⁻¹ 与换算得到的 L·atm·mol⁻¹·K⁻¹ 用法。

## 3. 记录契约（`contracts.ts`）

数据自身的核验状态 `VerificationStatus` 只有 `verified` / `needs-review`。`verified` 表示身份、组成与数值已对照登记来源核对且引用方式明确；存在冲突或授权不清的数据不得标为 `verified`。所有 `verified` 记录必须带至少一条能解析到登记来源、且该来源许可等级允许引用的 citation。

- **ElementRecord**：`symbol`、`name`、`atomicWeight: Quantity<'g/mol'>`、`dataStatus`、`citations`、`note`。采用 CIAAW 2024 简略值（5 位有效数字左右），见 [DATA_SOURCES](DATA_SOURCES.md) §2。
- **SpeciesRecord**：`id`（含相态，如 `BaSO4(s)`、`H+(aq)`）、`name`、ASCII `formula`（不含电荷）、`displayFormula`、`phase`、整数 `charge`、`composition`、`molarMass`、`dataStatus`、`citations`、`note`。摩尔质量按登记的原子量由组成计算；`Fe` 未进入任何物种。
- **ReagentRecord**：`id`、`name`、`formula`、`displayFormula`、`kind`（`aqueous-solution` / `solvent`）、`phase`、`composition`、`molarMass`、`analytes`、`defaultConcentration`、`concentrationRange`、`temperatureRange`、`pressureRange`、`dataStatus`、`citations`、`safety`、`assumptions`、`note`。
  - **分析组分（analyte）不是平衡物种分布**：它是"试剂按化学式完全电离/分散"时的记账形式，仅用于元素/电荷/质量衡算。强酸按完全电离（HCl → H⁺ + Cl⁻；H₂SO₄ → 2H⁺ + SO₄²⁻）、强碱按完全电离、盐按离子列出；弱酸乙酸按分子 `CH3COOH(aq)`；水为 `H2O(l)`。
  - 所有溶液试剂：默认 0.1 mol/L、可选范围 0.001–1 mol/L；T/P 范围写成点区间 298.15–298.15 K、1–1 bar，表示**仅在 25 °C、1 bar 参考条件下声明适用**，不表示加热仍可使用；纯溶剂 `h2o` 无浓度字段（`null`）。
  - 安全信息 `SafetyInfo` 只针对虚拟实验场景（`summary`、`precautions`、`citations`），不替代真实实验室风险评估；要点按 PubChem GHS 汇总、NIOSH Pocket Guide、ILO ICSC 卡片整理，见 [DATA_SOURCES](DATA_SOURCES.md) §4。
- **ConstantRecord**：`id`、`symbol`、`name`、`kind`（`acid-dissociation` / `water-autoionization` / `solubility-product` / `henry` / `gas-constant`）、`value`、`temperature`、`pressure`、`definition`、`assumptions`、`dataStatus`、`citations`、`alternates`、`note`。来源冲突保留在 `alternates` 并带引用与说明，不静默替换主值。
- **BenchmarkCase**：阶段 0 固定基准的输入（`input`：溶液组分、气相体积、顶空/初始气体、平衡相、温度、压力、水质量、气体模型）、参考模型（`reference`）、容差（`tolerance`）、阶段 0 浏览器实测值（`validation.measured`）与证据引用（`validation.evidenceFile`、`validation.status`、`validation.summary`、`validation.notes`）。它们是**离线对比**，不是界面预测，也不属于任何模型边界的 `supportedGuides`。
- **GuidedExperimentDefinition**：`id`、`title`、`purpose`、`curriculum`、`reagents`、`steps`、`safety`、`modelBoundary`、`availability`、`note`、`citations`。`availability` 三值：`qualitative-bench`（现有实验台按已审核规则可观察）、`planned`（课程已收录、待阶段 2 数据与规则）、`outside-v1`（超出 V1 范围，仅登记）。19 项清单与课程依据见 [CURRICULUM_EXPERIMENTS](CURRICULUM_EXPERIMENTS.md)。
- **ModelBoundaryRecord**：`id`、`version`、`stage`、`quantitativePrediction`、`engine`、`engineVersion`、`temperatureRange`、`pressureRange`、`supportedReactionFamilies`、`supportedGuides`、`assumptions`、`limitations`、`effectiveFrom`、`citations`。
- **DomainRegistry**：`sources`、`elements`、`species`、`reagents`、`constants`、`benchmarks`、`guides`、`boundaries` 八个只读集合。当前数量：来源 10、元素 13、物种 24、试剂 13、常数 11、基准 3、引导 19、边界 3。

## 4. 结果与模型边界规则

`ResultStatus` 与实际状态以 [contracts.ts](../web/src/domain/contracts.ts) 与 `validateCalculationResult` 为准（阶段 2 起由计算链路产出，本轮只用测试固定的结果样例验证规则）：

- `verified`：在模型边界内、有可靠规则/数据覆盖、守恒审计通过；数值必须 `evidence: 'computed'`、带不确定度、`confidence` 可为 high/medium/low。
- `estimated`：只能作为带估算标签的候选结果；必须 `evidence: 'estimated'`、写明假设、适用范围（limitations）与 `confidence`，审计缺失时不得冒充 verified。
- `no-reaction`：按已核验规则判断在给定条件下无可观察反应；不得夹带定量产物，需说明范围/来源。
- `outside-model`、`invalid-input`：**不得输出任何定量数值**（结果量 `value` 必须为 `null` 且 `evidence: 'unavailable'`，`conservation` 为 `null`，`confidence` 为 `null`）。
- 任何 `ResultQuantity` 都必须自洽：`evidence === 'unavailable'` ↔ `value === null`；有值时单位一致并带依据；估算值必须标 `estimated`。

当前的模型边界：

| 边界 id | 含义 | quantitativePrediction | engine | supportedGuides |
| --- | --- | --- | --- | --- |
| `v1-qualitative-bench` | v0.5.0 学生实验台能做的：仅按 `phenomena.ts` 已审核规则给出**定性观察**（颜色、沉淀、气泡、中和"无明显变化"）与操作记录 | `false` | `null` | 5 个 live 引导（dilution、acid-base、precipitation、copper、gas） |
| `phase1-data-layer` | 本轮数据层：登记、校验、离线基准；不提供任何界面计算 | `false` | `null` | 空 |
| `stage0-reference-models` | 阶段 0 三组理想化参考模型，只在证据 JSON 与离线登记中 | `false` | `null` | 空 |

校验器强制：三条边界都 `quantitativePrediction === false` 且 `engine === null`；`supportedGuides` 只能列 `qualitative-bench` 引导；每个 `qualitative-bench` 引导必须被至少一条"不支持定量预测"的边界声明支持；`planned` 与 `outside-v1` 不得被任何边界声明为已支持；基准案例 id 不得出现在任何 `supportedGuides`。因此**阶段 1 没有定量预测入口**：基准的实测数值只存在于证据 JSON 与数据层离线记录里，界面仍只显示定性现象与"测量请求已记录"。反应速率/动力学不在 V1 边界内，界面动画与气泡快慢不用于推断速率。

## 5. 校验器与独立核验

两层相互独立，任一层失败都不能发布：

1. **校验器闸门**（`validateRegistry(registry)`，在 `tests/domain.test.mjs` 与 `verify-data.mjs` 第一步调用）：检查 id 唯一性、引用可解析、许可等级与引用要求、化学式与组成一致、摩尔质量可由元素原子量复算、分析组分元素/电荷/质量守恒、浓度/温度/压力范围与默认值、纯溶剂规则、安全摘要与引用、常数单位/条件/引用、基准输入电中性/条件/参考值/容差/实测值/证据状态、引导引用的试剂与步骤完整性、边界与引导一致性等。`verified` 数据的引用必须落到"允许再分发或许可明确"的来源；`citation-only` 来源可以作为"引用数值"的出处，但不能被当作可整表再分发的开放许可。
2. **独立核验**（`scripts/verify-data.mjs`，123 项）：用脚本内独立实现的化学式解析、原子量求和、元素/电荷/质量衡算、Weiss 1974 公式复算、R 单位换算、基准参考模型复算（A 的 NH₄⁺ 水解、B 的 BaSO₄ 溶解平衡、C 的碳酸氢钠-CO₂ 体系）与容差判定，与记录值和阶段 0 证据 JSON 逐项交叉核对；同时交叉检查 `qualitative-bench` 引导与 `web/src/lab.ts` 的 5 个引导一一对应、`catalog.ts` 的 13 种试剂对齐、`planned`/`outside-v1` 的数量与清单。检查项 ID 与结果见 `docs/evidence/stage1-verify-data-2026-12-18.txt`。

原始阶段 1 独立核验结果为 **124 项全部通过**；v0.6.0 在移除 Fe、来源增至 11 条并补强安全/来源核对后，最终为 **123 项全部通过**（`docs/evidence/stage1-verify-data-2026-12-18.json`）。v0.6.0 最终：数据测试 **15/15**、领域测试 **13/13**、全量 `npm test` **49/49**；`tsc -b` 与 `npm run build` 通过；具体见 `开发状态.md` 的"验证记录"。

## 6. 关键数据决定与未关闭的说明

- **BaSO₄ 的 Ksp 取 1.1×10⁻¹⁰**（IUPAC DIDAC E16 推荐/教材常用值），OpenStax Chemistry 2e 附录 J 的 2.3×10⁻⁸ 作为 `alternates` 保留并写明不采用的原因（与公认值差约 200 倍，成因未明，待查原表勘误）；IUPAC 页面本轮直连受限，取值依据见 [DATA_SOURCES](DATA_SOURCES.md) §3.3 与 §6。
- **Ka₂(H₂CO₃) 主值 4.7×10⁻¹¹**（OpenStax 附录 H 可见表），同页无障碍文本出现的 5.6×10⁻¹¹ 作为备选值保留，并在文档中披露口径冲突；Ka₁ 取的是表观（CO₂(aq) 合计）常数，与 Henry 常数配套的 C 基准口径一致，详见 §3.2。
- **Ksp 与 Ka 只作登记，不接入任何计算**；阶段 2 才会用于"可靠规则与数据覆盖"内的定量结果，并且必须先通过守恒审计与边界声明。
- **温度依赖未登记**：本阶段常数与试剂只声明 298.15 K / 1 bar；不声明加热后的平衡常数、速率或现象。
- **数据许可限制**：OpenStax Chemistry 2e 为 CC BY-NC-SA 4.0（非商业、相同方式共享、含对 LLM 训练/投喂的限制）；本项目只引用少量数值并署名，不整表转载；如未来商用需另行取得许可或替换来源。ICSC、IUPAC、Weiss 1974 等按 `citation-only` 保守登记；NIOSH/CDC、PubChem/NIH 为美国政府作品。完整许可表见 [DATA_SOURCES](DATA_SOURCES.md) §1。
- **V1 之外**：强酸强碱滴定、电化学、有机、速率、盐类水解完整实验、粗盐提纯等只作为 `outside-v1` 或 `planned` 记录，不提供操作或结果；详见 [CURRICULUM_EXPERIMENTS](CURRICULUM_EXPERIMENTS.md)。
- 阶段 1 未做的：把 PHREEQC/WASM 接入数据层或界面、通用单位桥接（mol/L → mol/kgw、顶空体积、密度）、任意用户输入白名单、新的反应规则或 UI；这些属于阶段 2 及以后，见 `开发状态.md` 的"下一项工作"。

## 7. v0.6.0 验收修订：数据层接入界面、安全/来源更新与仍不做的事

本节记录 2026-12-18 的验收修订；与前文“没有改动界面/10 个来源/13 种元素”等表述不一致处，以本节为准。**没有接入阶段 2 定量计算**：主实验台仍不输出 pH、沉淀量或气体量。

### 7.1 数据来源与安全信息接入界面

- 新增只读「数据与来源」弹窗（`web/src/DataCenter.tsx`、`data-center.css`），可在主实验台顶部导航、右侧实验观察区或移动端底部「观察与记录」进入。五个页签：试剂与安全（13 种）、常数与冲突（11 个）、守恒审计记录（`auditConservation`）、来源与许可（11 条）、边界与未决（16 条追踪项）。
- 试剂详情显示摩尔质量、默认浓度与范围、温度/压力、分析组成、教学改写安全提示、核对范围、`reviewScope`/`reviewedOn`、ICSC/NIOSH/ECHA 引用；常数卡显示主值、单位、条件、表达式、假设、来源、备选值；来源页显示许可标签与使用边界；未决页区分“本版已处理/已披露并保留证据/未关闭（阶段 2 前需关闭或显式接受）”。
- 数据形状新增 `SafetyInfo.reviewScope`、`reviewedOn`、`niosh`、`echa`；`reagent()` 对未登记或未通过安全核对的数据抛错；`SOURCE_RECORDS` 由 10 条增至 11 条（加 `echa-clp-inventory`）。
- 移除未使用的 Fe 占位：元素表 12 种、`ELEMENT_SYMBOLS` 12 个、可登记元素集合同步；**13 种界面试剂不含任何含 Fe 物质**。如以后加 FeSO₄ 等，须重新登记来源、安全与守恒。

### 7.2 通用守恒审计与范围

- `dataAudit.ts` 直接调用域层导出的 `validateRegistry`、`checkMassAndChargeBalance` 与 `auditConservation`（不复制公式）：每个试剂的 1 mol 化学式 → 分析组分、24 个化学式的元素/电荷账、13/13 试剂组成、结构校验 0 问题；反应/定量结果审计为 **0 条**（主实验台尚未接入阶段 2 计算，不虚构数值）。
- 界面明确：账目通过只说明“登记组成/计量守恒”，不证明反应在给定条件下发生、产物正确或沉淀量正确；阶段 2 的每笔定量结果仍须逐项过同一审计器。
- `validateRegistry` / `verify:data` 的库存断言更新为：12 元素、13 试剂、11 来源、24 物种/化学式、16 条未决追踪项；`browser-e2e` 与 `format-scope` 在本版已实际完成并标为 `handled`。

### 7.3 验证范围（v0.6.0 实际执行）

- `npm test`：全仓 Node 测试（原 13 领域 + 15 数据 + 阶段 0 21 项 + 实验台，具体以最终日志为准）。
- `npm run verify:data`：更新后的库存与独立核验项全部通过；`npm run verify:feasibility` 重跑 88 项（npm 预编译浏览器件，资产未改；官方源码重建另见阶段 0 报告 §12）。
- 新增 `web/scripts/verify-data-ui.mjs`（Playwright + 真实 Chromium）覆盖：根路径进入数据与来源、13 试剂逐项安全/来源/审计、常数主值与备选冲突、审计页、来源 11 条、16 条未决、Escape/遮罩/按钮关闭、关闭后主实验台无定量读数、移动端 390 px 可用性与无横向溢出、无外部请求/控制台错误；原始证据与截图在 `docs/evidence/stage1-data-ui-verification.json`、`stage1-data-ui-verify-2026-12-18.log`、`stage1-data-*.png`、`stage1-lab-entry.png`。
- `format` / `format:check` 覆盖全部 `src/**/*.{ts,tsx,css}`、`tests/**/*.mjs`、`scripts/**/*.mjs` 与配置文件；改动包含历史文件格式统一，已在 `CHANGELOG`/本文件披露，不声称“只格式化本轮新增文件”；Markdown、vendor 与 evidence 不在范围。

### 7.4 仍不在本版范围

- 主实验台不显示 pH、物种浓度、沉淀量或气体量，也不把 PHREEQC 试件接入试剂操作；不计算温度依赖、任意浓度/压力、反应速率或真实实验标定。
- 未把浏览器 WASM 替换成官方源码重建模块；未完成 `phreeqc.dat` 第三方汇编权逐项清权；未获教师/专业人员复核；IUPAC E16 一手原文与 OpenStax errata 仍待复核。全部开放项列在 `开发状态.md` 与界面“边界与未决”。

## 8. v0.7.0 阶段 2：计算层与数据层的接口

本节记录 2026-12-18 的 **阶段 2「反应规则与可复现计算」**。详细模型、规则、状态语义、守恒审计与验证结果见 [计算模型说明](CALCULATION_MODEL.md)；第 1–7 节记录的数据层契约、基数（12 元素、13 试剂、11 来源、24 物种、11 常数、19 引导、3 边界）与主实验台行为保持有效，未被本轮改动。

- **新增独立领域服务** `web/src/chemistry/`：`types.ts`、`stage2Data.ts`、`rules.ts`、`kernelInput.ts`、`calculate.ts`、`index.ts`；Node 侧内核适配器 `web/tests/helpers/phreeqc-kernel.mjs`、测试 `web/tests/chemistry.test.mjs`、核验脚本 `web/scripts/verify-chemistry.mjs`。**没有修改** `src/domain/` 契约/数据、`src/App.tsx` 等界面代码、阶段 0 试件或 `localStorage`。
- **阶段 2 组合注册表** `stage2Registry` = 阶段 1 `registry` + 追加项：来源 `usgs-phreeqc-3`（1 条，共 12 条）；试剂 `nh4cl` 与 `bacl2`（2 种，共 15 种；均带安全摘要、分析组成、范围与引用，并已通过 `validateRegistry`）；模型边界 `v1-equilibrium-0.7.0`（1 条，共 4 条；`quantitativePrediction: true`，`supportedGuides: []`）。物种 24、常数 11、引导 19 不变。新增试剂**只在** `stage2Registry` 中，**未**加入阶段 1 `registry`，界面「数据与来源」仍展示阶段 1 的 13 种试剂/11 条来源/16 条边界；`verify:data` 的库存断言（123 项）仍针对阶段 1 注册表并通过。
- **结果契约**使用阶段 1 `contracts.ts` 已有的 `CalculationResult`、`ResultQuantity`、`ModelContext`、`ConservationAudit` 等类型；`validateCalculationResult` 的规则（verified 需守恒通过 + computed 量 + pH 容差；estimated 需假设/限制/可信度 + estimated 量 + 非定量不确定度；no-reaction 无数值；outside-model/invalid-input 全部 null 且 evidence unavailable）是阶段 2 状态标注的闸门；`calculate()` 输出逐条通过该契约，且守恒审计未通过时抛 `ConservationAuditError`、不返回结果。
- **模型边界**：25 °C / 1 bar、水 0.01–5 kg、溶质 ≤ 2 种、总质量摩尔浓度 ≤ 0.5 mol/kg 水、非沉淀规则分析离子强度 ≤ 0.5 mol/kg 水、沉淀反应物 ≤ 0.1 mol/kg 水、顶空 1.000 L（CO₂）。超出这些条件、未登记组合以及数据库不含的体系（AgCl、Cu(OH)₂、乙酸盐、Fe、Na₂SO₄ 等）返回 `outside-model`，不调用内核，也不能被读成“不反应”。完整清单与 9 条规则见 [CALCULATION_MODEL](CALCULATION_MODEL.md)。
- **验证**（均在本轮最终代码上）：`test:chemistry` 9/9、`npm test` 58/58、`verify:chemistry` 118/118、`verify:data` 123/123、`tsc -b` 通过、`build` 通过、`lint` 0 error / 102 warning、`format:check` 通过；证据在 `docs/evidence/stage2-*`。本轮未跑 `verify:data-ui` 与 `verify:feasibility`（界面、试件与第三方资产未改），不声称已重新验证界面。
- **仍未接入界面**：主实验台不显示 pH、物种浓度、沉淀量或气体量，`v1-equilibrium-0.7.0` 的 `supportedGuides` 为空；把计算接入实验台、引导、操作记录与存档属于阶段 3，本轮未开始。

## 9. v0.8.0 阶段 3：数据层接入实验台与库存同步

本节记录 2026-12-19 的 **阶段 3「二维实验台与教学流程」**。§7/§8 中“主实验台不显示数值”“界面未接入阶段 2”“`supportedGuides` 为空”等表述是 v0.6.0/v0.7.0 的历史状态；v0.8.0 起以本节为准。模型、规则、常数与守恒公式的细节见 [计算模型说明](CALCULATION_MODEL.md) §13。

- **界面库存改用 `stage2Registry`**：`web/src/catalog.ts` 改为从阶段 2 组合注册表读取试剂、常数、物种、来源与边界，`DataCenter.tsx` 同样使用它。当前展示 **15 种试剂**（NH₄Cl、BaCl₂ 及阶段 1 的 13 种）、**11 个常数**、**24 个物种/化学式与 13 行基础试剂记账**、**12 条来源**（新增 `usgs-phreeqc-3`）、**19 项引导**、**4 条模型边界**。`src/domain/data/registry.ts` 的阶段 1 基表保持原样，便于回归对照；界面、试剂库、`verify-data-ui` 与 `stage2Registry` 对齐。NH₄Cl/BaCl₂ 的安全摘要、范围、来源与引用沿用阶段 2 已登记记录，本轮未新增未审核的物质数据。
- **定量边界与引导**：`v1-equilibrium-0.7.0` @ 1.0.0 的 `supportedGuides` 由空设为 `acid-base`、`gas`、`precipitation`（仅此三类可出模型结果）。`copper` 因 `phreeqc.dat` 缺 Cu(OH)₂(s) 返回 `outside-model`；`dilution` 返回 `no-reaction`；引导步骤完成由操作记录判定，**不等于模型已核验**。六组定性现象继续只作示意，不能从颜色、气泡、搅拌或动画反推数值或速率。模型仍只支持 25 °C / 1 bar、平衡终态、9 条定量规则（7 `verified`、2 `estimated`）、10 个单溶质与 12 对惰性混合的 `no-reaction`；未新增规则、常数、模型边界或温度外推。
- **守恒审计页**：`dataAudit.ts` 继续直接调用域层 `validateRegistry` / `checkMassAndChargeBalance` / `auditConservation`，不复制公式。静态基础登记计数不变；守恒页另单列「当前实验台定量结果」的实时状态、结果守恒账与差异，不混入静态登记的通过/问题计数。当前状态为 `no-reaction`/`outside-model`/`invalid-input` 或计算中/失败时，实时审计不给数值或守恒账，避免把“没有账”冒充“通过”。
- **存档与数据契约**：`storage.ts` 的命名存档 `Snapshot` 新增可选 `calculation`（保存时的阶段 2 结果以及模型、边界版本、数据版本）；自动草稿仍仅 `Experiment`。保存时的结果只用于列示保存状态/版本，恢复和刷新后一律由当前模型据恢复的试验记录重算，不当作结果依据，也不写回读数。旧存档可读；损坏或不匹配计算快照被拒绝/忽略；读取损坏存档不静默覆盖。详见 `CALCULATION_MODEL.md` §13。
- **v0.8.0 验证**：`npm test` 62/62（含新增 `storage.test.mjs` 4 项）、`verify:data` 123/123、`verify:chemistry` 118/118、`verify:data-ui` **142 项通过**（桌面 1440×1000 + 移动 390×844；15 试剂/11 常数/12 来源/4 边界/守恒页实时账目/关闭后状态保持/无外部请求与 console 错误）、`verify:feasibility` 88/88、`verify:stage3` **381 项通过**（真实浏览器 Worker）、`build` 通过、`lint` 0 error / 103 warning、`format:check` 通过。证据：`docs/evidence/stage3-verification.json`、`stage3-verify-2026-12-19.log`、`stage3-*.png`；数据界面证据更新于 `docs/evidence/stage1-data-ui-verification.json`、`stage1-data-*.png` 等。阶段 0 试件与第三方资产未替换。
- **仍未关闭**：§7/§8 的来源与许可缺口、两项估算规则、BaSO₄/Ka₂ 主值冲突、阶段 0 的浏览器预编译 WASM/`phreeqc.dat` 汇编权/教师复核与真实实验标定均仍在；本轮没有新增教师复核或实验标定。模型只覆盖 25 °C / 1 bar、平衡终态；实验台以 1.00 mL≈1.00 g 水折算水量，属于界面接入假设而非数据层测量，忽略溶质质量、密度与混合体积变化。未测 Firefox/Safari/真实移动设备，未做完整可访问性/性能审计。**阶段 4 未开始，等待本地验收。**
