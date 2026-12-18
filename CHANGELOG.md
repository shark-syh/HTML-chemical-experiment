# 变更记录

项目版本遵循 `0.MINOR.PATCH`。每完成一个开发阶段或扩展功能范围递增次版本。单阶段验收修订递增补丁版本。完成的开发阶段记录提交哈希和 Git 标签。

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
