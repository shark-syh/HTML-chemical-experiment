# 变更记录

项目版本遵循 `0.MINOR.PATCH`。每完成一个开发阶段或扩展功能范围递增次版本。单阶段验收修订递增补丁版本。完成的开发阶段记录提交哈希和 Git 标签。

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
