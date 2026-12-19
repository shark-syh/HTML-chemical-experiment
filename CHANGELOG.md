# 变更记录

项目版本遵循 `0.MINOR.PATCH`。每完成一个开发阶段或扩展功能范围递增次版本。单阶段验收修订递增补丁版本。完成的开发阶段记录提交哈希和 Git 标签。

## [0.8.0] - 2026-12-19

### 阶段 3 二维实验台与教学流程

- 新增实验台计算桥接：`web/src/benchModel.ts` 从加入/滴加记录以 `n = c × V` 得到投料并合并同种试剂，把所有加入液体的体积按 1.00 mL ≈ 1.00 g 水折算为水量（H₂O 只计入水量、不当作溶质），读取当前结果生成观察区读数；`web/src/useBenchCalculation.ts` 在用量、温度或压力变化后请求浏览器 Worker，并按请求键/递增 id 丢弃过期响应，等待或错误时不沿用旧读数；`web/src/chemistry/chemistryWorker.ts` 与 `workerMessages.ts` 用同源 `public/third_party/phreeqc/` 资产调用阶段 2 的 `calculate()`，延续 `MAX_RUNS_PER_INSTANCE = 10` 实例重建，加载/运行/过期分别显式处理。计算不复制化学公式，不发起外部请求。
- 新增 `CalculationPanel.tsx`、`calculation.css` 并接入 `Panels.tsx`/`App.tsx`：区分 `idle`、`pending`、`ready`、`error` 与结果状态 `verified`/`estimated`/`no-reaction`/`outside-model`/`invalid-input`。只有 `verified` 与 `estimated` 显示带单位的定量表、状态依据、模型边界/条件/数据版本、假设、限制、未决不确定性、各项依据、引用、诊断、安全提示与元素/净电荷守恒账目；等待、失败、无反应或超边界不显示数值、旧结果或守恒账。`verified` 是模型内部核验，不是实验测量或教师审核；`estimated` 保持独立徽标与中等可信度，pH 的 ±0.1 是验收容差、不是仪器误差；估算不虚构未给出的定量容差。模型不输出 mol/L，观察区不把 mol/kg 水当作物质的量浓度；缺测项不显示为 0。守恒审计直接取阶段 2 结果，不复制公式。
- 现有界面接线与边界同步：试剂库/数据中心接入 `stage2Registry`，展示 15 种试剂（含 NH₄Cl、BaCl₂）、11 个常数、24 个物种、12 条来源、19 项引导与 4 条模型边界；守恒审计页单列“当前实验台”的实时状态与账目。`v1-equilibrium-0.7.0` v1.0.0 的 `supportedGuides` 为 `acid-base`、`gas`、`precipitation`；`copper` 因缺 Cu(OH)₂(s) 为 `outside-model`，`dilution` 为 `no-reaction`，引导步骤完成只核对操作，不代表模型已核验。仍保留六组定性现象与自由实验流程；加热只记录目标温度、不模拟传热或速率，25 °C 之外重新计算显示 `outside-model` 且不显示旧值。实验台按 `1.00 mL 液体 ≈ 1.00 g 水` 折算水量，忽略溶质质量、密度和混合体积变化，作为假设披露。本轮未新增反应规则、常数、模型边界或温度外推。
- `web/src/storage.ts` 的命名 `Snapshot` 增加可选 `calculation`（结果与模型/边界/数据版本，不含数值读数）；保存成功仅在 `phase === 'ready'` 写入保存时的模型结果/状态，不把计算结果当作恢复依据。自动草稿仍只保存 `Experiment`；恢复命名存档、旧存档或刷新草稿时一律用当前模型重算，篡改的快照字段不进入界面，损坏的计算快照被拒绝，损坏的存档不被静默覆盖。界面帮助与保存提示同步更新。
- 新增 `web/tests/storage.test.mjs`（4 项）并纳入 `npm test`；新增 `web/scripts/verify-stage3.mjs`（**381 项** Playwright/Chrome E2E，`verify:stage3`）：真实 Worker 的初始/无反应/已核验（pH 7.00、5 个量、守恒、依据与安全）/估算（独立徽标、CaCO₃ 估算量与假设/限制，不附加缺省容差）/三溶质与 50 °C 超边界并丢弃旧读数/撤销重做搅拌/存档与旧档及篡改快照恢复/数据中心实时账目/延迟 2500 ms 的 pending 门控与旧响应/Worker 脚本失败错误态/390×844 移动端/无外部请求与 console 错误。证据见 `docs/evidence/stage3-verification.json`、`stage3-verify-2026-12-19.log` 与 `stage3-*.png`（含估算、已核验、pending、失败与移动端屏摄）。
- 更新 `verify-chemistry.mjs`、`verify-data.mjs`、`verify-data-ui.mjs` 对库存、引导与边界的断言。最终验证：`npm test` **62/62**、`test:chemistry` 9/9、`test:data` 28/28、`verify:chemistry` **118/118**、`verify:data` **123/123**、`verify:data-ui` **142 项通过**、`verify:feasibility` **88 项通过**、`verify:stage3` **381 项通过**、`build` 通过、`lint` 0 error / 103 warning（新增 1 条 `src/useBenchCalculation.ts:83` 的 `react(set-state-in-effect)`）、`format:check` 通过。阶段 0 的未关闭风险（浏览器仍用 npm 预编译 WASM、`phreeqc.dat` 第三方汇编权、教师/专业复核与真实实验标定）未被本轮关闭；两项估算与来源缺口仍未关闭。
- 更新 [README](README.md)、[计算模型说明](docs/CALCULATION_MODEL.md)、[数据模型说明](docs/DATA_MODEL.md)、[PHREEQC 可行性报告](docs/PHREEQC_FEASIBILITY.md) 与 [开发状态](开发状态.md)；本轮只完成阶段 3，未开始阶段 4。版本标签 [v0.8.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.8.0) 指向本次提交，上版为 [02e21b9](https://github.com/shark-syh/HTML-chemical-experiment/commit/02e21b9769a7a5d5707b53a7bd4997485976a607)。

## [0.7.0] - 2026-12-18

### 阶段 2 反应规则与可复现计算

- 新增独立计算领域服务 `web/src/chemistry/`（`types.ts`、`stage2Data.ts`、`rules.ts`、`kernelInput.ts`、`calculate.ts`、`index.ts`）：在 25 °C、1 bar、水量 0.01–5 kg、溶质 ≤ 2 种、总质量摩尔浓度 ≤ 0.5 mol/kg 水等模型边界内，用已登记数据与 PHREEQC WebAssembly 内核（IPhreeqc 3.8.6-17100、`phreeqc.dat`）计算 **9 条审核反应规则**：**7 条 `verified`**（HCl+NaOH、HCl+KOH、NH₄Cl+NaOH、HCl+Na₂CO₃、HCl+NaHCO₃、BaCl₂+H₂SO₄、NH₄Cl 水解）与 **2 条 `estimated/medium`**（CaCl₂+Na₂CO₃ 沉淀、Na₂CO₃ 水解，均给出假设、限制与 `not-quantified` 不确定度）；另有 10 个单一溶质与 12 对惰性混合的 `no-reaction` 判定、9 个显式排除组合与未登记/超边界输入的 `outside-model`、非法输入的 `invalid-input`。每条成功结果带条件、模型边界、依据、假设、限制、`diagnostics` 与元素/电荷守恒审计；pH 带 0.10 容差。**未接入界面或引导**：主实验台、六组定性现象、存档与 localStorage 与 v0.6.0 相同（`v1-equilibrium-0.7.0` 的 `supportedGuides` 为空），构建产物大小与 v0.6.0 相同。
- 阶段 2 数据追加在 `stage2Registry` = 阶段 1 `registry` + 来源 `usgs-phreeqc-3`（共 12 条）+ 试剂 `nh4cl`、`bacl2`（共 15 种，带安全摘要、范围与引用）+ 模型边界 `v1-equilibrium-0.7.0`（共 4 条；25 °C/1 bar、固定 1.000 L 顶空、Barite/Calcite 平衡相）。阶段 1 注册表与既有常数/物种/引导/边界未改，界面「数据与来源」仍展示 13 种试剂/11 条来源/16 条边界；`verify:data` 123/123 回归通过。
- 守恒审计：除 H、O 外的骨架元素账（before 为试剂化学式计量；after 为内核水相总量 × 水质量 + 固相 + 气相 CO₂）与电荷账（内核 `charge(eq)` 残差，以 mol 电荷计），绝对容差 1e-7 mol；未通过时 `calculate()` 抛 `ConservationAuditError` 不返回数值，内核失败抛 `KernelCalculationError`。`verify:chemistry` 另做独立复算（不复用域层守恒函数）：游离物种加和对碳的闭合残差因未单列络合物为 1.6×10⁻⁵–2.6×10⁻⁴ mol（允许 ≤0.5% 并注明），其余元素闭合与电荷残差在容差内。
- 基准对照：规则 `hydrolysis-nh4cl` 复现阶段 0 基准 A（pH 5.666040，对参考模型 5.625957 的 |Δ|=0.0401 ≤ 0.10，对实测差 2.8×10⁻⁸；NH₄⁺/NH₃/H⁺ 相对差 ≤0.17%）；`gas-hcl-nahco3` 复现基准 C（pH 3.832342，|Δ|=0.0224；CO₂(g) 0.055186、CO₂(aq) 0.044559，对参考模型相对差 1.31%/1.83% ≤5%，对实测差 <1.6×10⁻⁴%）；Na₂CO₃+HCl 与基准 C 终态同族（pH 差 0.0101、CO₂(g) 差 0.67%）。基准 B（含 Na₂SO₄ 介质）不在规则层复现，其 Barite 常数与 B 同源；基准记录保持 `stage0-kernel-passed`。
- 内核生命周期：同一 PHREEQC WASM 实例连续约 20 次运行后 OOM；Node 适配器 `web/tests/helpers/phreeqc-kernel.mjs` 每 10 次运行重建实例（`MAX_RUNS_PER_INSTANCE = 10`），并对内核失败、输入越界、守恒失败做显式处理。阶段 3 接入浏览器 Worker 时须沿用该生命周期管理。
- 新增测试与核验：`web/tests/chemistry.test.mjs`（9 项）、`web/tests/helpers/phreeqc-kernel.mjs`、`web/scripts/verify-chemistry.mjs`（118 项独立核验：注册表/规则/边界、9 条规则端到端与守恒复算、基准 A/C 与证据交叉、估算/无反应/超边界/非法输入、内核失败路径、可复现性与生命周期）；`package.json` 新增 `test:chemistry`、`verify:chemistry` 并纳入 `test`。最终验证：`test:chemistry` 9/9、`npm test` 58/58、`verify:chemistry` 118/118、`verify:data` 123/123、`tsc -b` 通过、`build` 通过（Vite 1.31 s）、`lint` 0 error / 102 warning、`format:check` 通过；证据见 `docs/evidence/stage2-*`。`verify:data-ui` 与 `verify:feasibility` 本轮未重跑（界面、试件与第三方资产未改）。
- 新增 [计算模型说明](docs/CALCULATION_MODEL.md)（模型边界、9 条规则、状态语义、守恒审计、基准对照、估算边界、失败路径与未决项）；更新 [数据模型说明](docs/DATA_MODEL.md) §8、[README](README.md)。用户于 2026-12-18 对话中确认：浏览器包重建、数据库汇编权、专业复核三项风险在其它对话处理，同意在风险存续下按计划继续阶段 2；这些风险未被本轮关闭。
- 版本标签 [v0.7.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.7.0) 指向本次提交，上版为 [4793743](https://github.com/shark-syh/HTML-chemical-experiment/commit/479374337d7d26833a2dd88f705475331d0f6b60)。

## [0.6.0] - 2026-12-18

### 阶段 1 验收修订：数据与来源界面、来源/安全复核与官方内核重建证据

- 新增只读「数据与来源」弹窗（`web/src/DataCenter.tsx`、`data-center.css`、`dataAudit.ts`、`dataCaveats.ts`），可从顶部导航、实验观察区或移动端观察区打开。五个页签分别展示 13 种试剂的用量/条件/安全/来源/核对范围、11 个常数及冲突备选、24 个化学式与 13 行试剂记账守恒审计、11 条来源与许可、16 条边界与未决；审计直接调用域层 `validateRegistry`/`checkMassAndChargeBalance`/`auditConservation`，不复制公式。**只读，不是定量预测**：关闭后主实验台仍不显示 pH、物种浓度、沉淀量或气体量，存档与操作记录不变。
- 数据层更新：元素表移除未使用的 Fe 占位（**12 种元素**，13 种试剂、24 个物种不变）；来源增至 **11 条**（新增 `echa-clp-inventory`）；为全部 13 种试剂补充 ICSC/NIOSH/ECHA 直接核对结果、`reviewScope`/`reviewedOn`、`niosh`/`echa` 字段与引用，修正六处无直接依据的安全表述。独立来源/安全审计证据见 `docs/evidence/source-audit-2026-12-18.md` 与 `safety-direct-audit-2026-12-18.md`。**常数主值未更换**：BaSO₄ Ksp 仍为 1.1×10⁻¹⁰（OpenStax 2.3×10⁻⁸ 保留为备选；高度疑似串值但无官方 errata 确认），Ka₂(H₂CO₃) 仍为 4.7×10⁻¹¹（5.6×10⁻¹¹ 保留为备选）；USGS 一手数据库差异单独披露，不静默切换。
- 阶段 0 高优先证据补强：从官方 `phreeqc-dev/iphreeqc` `v3.8.6`（commit `47ce8e0a…753eb`）源码用 Emscripten 7.0.5 重建 Node CLI WASM，并与官方同版原生 3.8.6 高精度结果对照：三组基准的验收量差在 0–1.4e-11、全部通过；与 npm 预编译件差异在 8.84e-9 相对误差以内。报告、哈希与原始输出入 `docs/evidence/wasm-rebuild/`、`native-cross-validation/`；大体积工具链留在本机不入仓。**浏览器试件仍使用 npm 预编译 `phreeqc.wasm`**，本次没有替换浏览器包；`phreeqc.dat` 第三方汇编权、教师/专业人员复核与真实实验标定仍未完成。
- 新增 `web/scripts/verify-data-ui.mjs`（桌面 1440×1000 + 移动 390×844，共 **134 项** E2E）。最终验证：`npm test` 49/49、`test:data` 28/28、`verify:data` 123/123、`verify:data-ui` 134/134、`verify:feasibility` 88/88、`format:check` 通过、`lint` 0 error / 101 warning、`build` 通过（Vite 2.89 s）。`format`/`format:check` 现覆盖全部 `src/`、`tests/`、`scripts/` 与配置，历史文件一并统一格式；Markdown、vendor、evidence 不在范围。证据见 `docs/evidence/stage1-*`、`feasibility-browser-*`。
- 更新 [README](README.md)、[数据模型与验证说明](docs/DATA_MODEL.md)、[数据来源与许可](docs/DATA_SOURCES.md)、[PHREEQC 可行性报告](docs/PHREEQC_FEASIBILITY.md) 与 [开发状态](开发状态.md)；完整未关闭项列在开发状态与界面「边界与未决」。
- 版本标签 [v0.6.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.6.0) 指向本次提交，上版为 [9d73c0a](https://github.com/shark-syh/HTML-chemical-experiment/commit/9d73c0af5996c1ed7f69a74a5cba32a528d42d62)。

## [0.5.0] - 2026-12-17

### 阶段 1 项目骨架与化学数据层

- 新增独立化学数据层 `web/src/domain/`：`contracts.ts`（元素、物种、试剂、安全信息、平衡常数、基准、课程引导、模型边界、实验记录、计算结果与守恒审计接口）、`units.ts`（带单位的量与换算）、`formula.ts`（化学式解析、摩尔质量与物料守恒）、`provenance.ts`（来源/许可/引用）、`validate.ts`（注册表、计算结果、实验记录校验）；`data/registry.ts` 统一导出 **10 个来源、13 种元素、24 个物种、13 种试剂、11 个常数、3 组基准、19 个引导、3 条模型边界**。
- 来源与许可逐项登记（[DATA_SOURCES](docs/DATA_SOURCES.md)）：OpenStax Chemistry 2e 登记为 **CC BY-NC-SA 4.0**（非商业、相同方式共享，不误标开放许可）；ICSC、IUPAC、Weiss 1974 等保守按 `citation-only`；PubChem、NIOSH 为美国政府作品。BaSO₄ Ksp 主值取 IUPAC 1.1×10⁻¹⁰ 并把 OpenStax 的 2.3×10⁻⁸ 保留为备选披露冲突；Ka₂(H₂CO₃) 主值 4.7×10⁻¹¹ 并把同页冲突值 5.6×10⁻¹¹ 保留为备选。常数只登记、不接入计算。
- 试剂安全摘要与注意事项覆盖全部 13 种试剂，适用条件仅 25 °C / 1 bar；分析组分满足元素、电荷、质量守恒并注明“不是平衡物种分布”；13 种试剂 id、名称、顺序与现有试剂库一致。课程梳理见 [CURRICULUM_EXPERIMENTS](docs/CURRICULUM_EXPERIMENTS.md)：5 项 `qualitative-bench`、3 项 `planned`、11 项 `outside-v1`；三条模型边界均不声称定量预测，基准只作离线对比；**未把任何定量计算或数据层接入界面，主实验台行为不变**。
- 新增 `web/tests/domain.test.mjs`（13 项）、`web/tests/data.test.mjs`（15 项）、`web/scripts/verify-data.mjs`（124 项独立核验，含独立化学式解析、原子量/守恒复算、Weiss 与基准参考模型复算、阶段 0 证据交叉核对）；新增 `test:data`、`verify:data`、`format`、`format:check` 脚本与 Prettier 3.10.3 配置（仅覆盖新增数据层文件）。验证结果：`test:data` 28/28、`verify:data` 124/124、`npm test` 49/49、`lint` 0 error / 101 warning、`format:check` 通过、`build` 通过；证据见 `docs/evidence/stage1-*`。模型与限制说明见 [DATA_MODEL](docs/DATA_MODEL.md)。
- 版本标签 [v0.5.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.5.0) 指向本次提交，上版为 [73b7de2](https://github.com/shark-syh/HTML-chemical-experiment/commit/73b7de26e995f5cb089a48d08c493b46585b80f7)。

## [0.4.0] - 2026-12-17

### 阶段 0 化学内核可行性验证

- 新增独立试件 `web/feasibility.html`：在 React + TypeScript + Vite 页面中通过 module Web Worker 加载同源 PHREEQC WebAssembly，运行三组固定基准（弱酸盐水解、重晶石沉淀、碳酸氢钠酸化与 CO₂ 逸出）、四类错误探针与异常后恢复，并支持查看原始输入/输出、展开物种/误差/来源和导出证据 JSON。未接入主实验台，原有界面与存档不变。
- 第三方资产隔离于 `web/public/third_party/phreeqc/`：npm `phreeqc@0.1.0-alpha.1` 的预编译 `phreeqc.js`/`phreeqc.wasm`（包声明 MIT，运行时自报 IPhreeqc 3.8.6-17100）与 USGS 官方 `v3.8.6` 的 `phreeqc.dat`（53,211 B）；附 NOTICE、MIT、SUNDIALS 许可与 SHA-256 来源记录。**WASM 是第三方预编译产物，不是 USGS 官方 WebAssembly，本轮未独立重编**。
- 保存浏览器实测证据（`docs/evidence/`）：三组基准全部落在开发计划容差内（pH 误差 0.022–0.040；沉淀量/气体量相对误差 −0.17%/+1.31%）；88 项浏览器检查、21 项 Node 测试通过，lint 0 error、构建成功；阻断 WASM 时正确显示 `RESOURCE_FAILED` 失败态且不展示估算结果。
- 新增 [PHREEQC 可行性报告](docs/PHREEQC_FEASIBILITY.md)、[第三方资产说明](web/public/third_party/phreeqc/README.md)，并在 `web/public/THIRD_PARTY_NOTICES.txt` 追加 PHREEQC 段。报告明确列出尚未关闭的阻塞：WASM 可复现构建、数据库第三方汇编权利、原生内核交叉验证与化学专业复核；阶段 0 结论为**有条件可行**，不是已核验的学生用定量计算功能。
- 版本标签 [v0.4.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.4.0) 指向本次提交，上版为 [22dc123](https://github.com/shark-syh/HTML-chemical-experiment/commit/22dc12339f31744d8ddce8b733d42cae852875ab)。

## [0.3.0] - 2026-12-17

### 阶段 3 界面功能扩展

- 支持从试剂库或操作台拖瓶加入和逐滴添加，适配鼠标与触控。加入前预览剂量，按实际容器高亮。可在杯内划动搅拌或重播现象。
- 三种容器中显示液面变化、铜离子溶液颜色、蓝色或白色沉淀及短暂气泡。新增硝酸银、「蓝色沉淀」和「碳酸氢钠与酸」引导。
- 新增[定性规则、使用条件与出处](docs/QUALITATIVE_REACTIONS.md)，按操作顺序处理碳酸钠加酸，增加原子、电荷和限量试剂测试。沿用 v0.2.0 存档格式。定量计算待后续阶段。
- [v0.3.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.3.0) 对应本次提交，上版为 [c885520](https://github.com/shark-syh/HTML-chemical-experiment/commit/c88552011a000fcbdb5a66131e9414cf081368c6)。

## [0.2.0] - 2026-12-17

### 新增

- 提前交付阶段 3 的二维实验台界面。支持 12 个试剂示例、三种容器、加液与滴加、搅拌、温度设定和测量请求。
- 支持自由实验、三项引导练习、本地草稿、命名存档、操作记录、笔记、撤销与重做。
- 新增 Windows 启动脚本、界面状态测试和 Harness 交接说明。化学计算与真实反应现象仍待阶段 0 至 2 和后续集成。
- 版本标签 [v0.2.0](https://github.com/shark-syh/HTML-chemical-experiment/tree/v0.2.0) 指向本次提交，上个版本提交为 [dcda3f3](https://github.com/shark-syh/HTML-chemical-experiment/commit/dcda3f39e4bcc1f0042653d19089cd6ddcfb8aa9)。

## [0.1.0] - 2026-12-17

### 新增

- 确定高中化学虚拟实验室的首发范围、科学模型边界、技术架构、验收标准和开发阶段。
- 添加适用于 DeepSeek Harness 与 DeepSeek V4.1 Flash 1214 的项目规则、项目说明和阶段 0 任务提示。
- 确定远端 GitHub 仓库和按阶段提交、标记版本、推送并等待本地验收的流程。

- 阶段状态：计划基线，尚未开始应用实现。

## [0.1.1] - 2026-12-17

### 修正

- 记录初始计划版本 v0.1.0 已推送至 `origin/main`，并将工作区发布状态标记为已发布。
