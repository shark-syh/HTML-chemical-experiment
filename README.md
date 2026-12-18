# 高中化学虚拟实验室

中文版二维实验台，可在浏览器里自由选择试剂，或跟着实验库的步骤练习。免登录，实验记录只在本机保存。

当前 v0.7.0。主实验台保留 v0.3.0 的拖动试剂瓶、杯内搅拌和六组定性反应演示：试剂库有 13 种试剂，实验库有五项引导；pH、物种浓度、沉淀量和气体量在主实验台中仍只记录测量请求。v0.6.0 是阶段 1 的验收修订：把化学数据层以只读「数据与来源」接入主实验台，可查看 13 种试剂的摩尔质量、适用条件、安全提示、引用与核对范围，11 个常数及来源冲突备选，11 个来源与许可，13 行元素/电荷记账审计和 16 条未决边界。**它是只读数据与记账，不是定量预测**：主实验台不显示 pH、物种浓度、沉淀量或气体量，数据面板也不改变反应规则、记录或 localStorage。Fe 占位已移除，元素表为 12 种（H、C、N、O、Na、Cl、K、Ca、Cu、Ag、S、Ba）。

**v0.7.0 完成阶段 2「反应规则与可复现计算」**：新增独立领域服务 `web/src/chemistry/`，在 25 °C、1 bar、有限浓度的模型边界内，用已登记的数据与 PHREEQC WebAssembly 内核给出 9 条审核反应规则的可复现定量结果：**7 条 `verified`、2 条 `estimated`**（CaCl₂+Na₂CO₃ 沉淀、Na₂CO₃ 水解），另有 10 个单一溶质与 12 对惰性混合的 `no-reaction` 判定、未登记/超边界组合的 `outside-model` 与非法输入的 `invalid-input`。每条结果带条件、模型边界、依据、假设、限制与元素/电荷守恒审计，并为 pH 标 0.10 容差、为估算标 `not-quantified`。**本轮没有把它接入界面或引导**：主实验台、六组定性现象、存档与 localStorage 与 v0.6.0 相同，界面「数据与来源」仍展示阶段 1 的 13 种试剂/11 条来源/16 条边界；新增的 2 种试剂（NH₄Cl、BaCl₂）、1 条来源与 1 条定量边界只在阶段 2 的 `stage2Registry` 中。模型、规则与验证见 [计算模型说明](docs/CALCULATION_MODEL.md)。

阶段 0 另提供独立的 PHREEQC WebAssembly 可行性试件，只在三组固定基准上验证内核；它没有接入主实验台，也不改变上述测量请求。2026-12-18 已从官方 `v3.8.6` 源码重建 Node CLI WASM，并与官方同版原生 PHREEQC 完成三组基准交叉验证；**浏览器试件仍加载 npm 预编译件**，数据库汇编权与教师复核仍未关闭。阶段 0 结论与验收修订见 [PHREEQC 可行性报告](docs/PHREEQC_FEASIBILITY.md)；数据层与核对见 [数据模型与验证说明](docs/DATA_MODEL.md)、[数据来源与许可](docs/DATA_SOURCES.md)。

## 本地验收

Windows 已安装 Node.js 时，可在项目目录双击 `启动实验台.cmd`。首次运行会安装锁定的依赖。浏览器打开 [本地实验台](http://127.0.0.1:5173/)，保留启动窗口即可持续使用。若已启动，直接打开链接。

也可在项目根目录使用 PowerShell。开发与验收环境为 Node.js 26.7 和 npm 11.19。

```powershell
Set-Location web
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

首次进入预置 100 mL 蒸馏水，点击「重置」可以清空。想快速看到现象，打开「实验库」选择「蓝色沉淀」或「碳酸氢钠与酸」。第一步参数已填好，后续各步点「填入参数」，把操作台上的瓶子拖到高亮的烧杯里松手。

阶段 0 的独立试件入口是 `web/feasibility.html`，与主实验台分开验收：

```powershell
Set-Location web
npm.cmd ci
npm.cmd run build
npm.cmd run verify:feasibility
```

`verify:feasibility` 使用本机 Chrome 或 Edge 驱动的无头浏览器，自动完成 88 项检查并把原始证据写入 `docs/evidence/`；也可以 `npm.cmd run dev` 后手工打开 `http://127.0.0.1:5173/feasibility.html`。该试件只验证可行性，不是已核验的学生用定量计算功能。

数据与来源界面的验收：开发服务器下打开 [本地实验台](http://127.0.0.1:5173/)，点顶部「数据与来源」，或在右侧「实验观察」点「查看试剂数据与来源」。自动核验先构建再运行：

```powershell
Set-Location web
npm.cmd run build
npm.cmd run verify:data-ui
```

`verify:data-ui` 使用本机 Chrome 或 Edge 无头浏览器，完成 134 项检查（13 种试剂、11 个常数、13 行审计、11 个来源、16 条边界、关闭后实验状态保持、桌面与 390×844 移动端、无外部请求/无 console 错误），截图与 JSON 证据写入 `docs/evidence/`。它验证界面接线与数据展示，不是化学教师复核、真实实验标定或阶段 2 定量计算。

1. 电脑可直接从左栏拖瓶，手机可点操作台上的试剂瓶换试剂，再拖向容器。液体按下方设定体积和浓度加入一次。选择「滴加」时，每次拖入只加一滴。拖出容器、按 Esc 或切出窗口可取消。也可以使用操作栏按钮。
2. 选「加入」，保持 25 °C、0.1 mol/L。各组实验之间点「重置」。在烧杯中按住划动可搅拌，右上方的回转箭头可重播现象。重播不改变用量和记录。
3. 试试撤销和重做，再添加笔记并「保存实验」。刷新检查草稿，从「我的实验」恢复命名存档。请始终用同一浏览器和同一地址，切换域名或端口会使用不同的本地存储。

| 在虚拟实验台依次加入 | 可观察的现象 |
| --- | --- |
| 30 mL 硫酸铜、60 mL 氢氧化钠 | 蓝色溶液形成蓝色沉淀，搅拌后重新悬起 |
| 10 mL 盐酸、10 mL 碳酸氢钠 | 二氧化碳气泡短暂上浮 |
| 10 mL 碳酸钠、10 mL 盐酸，再加 10 mL 盐酸 | 先显示碳酸氢根，第二次加酸后冒泡 |
| 10 mL 硝酸银、10 mL 氯化钠 | 白色氯化银沉淀 |
| 20 mL 氯化钙、10 mL 碳酸钠 | 白色碳酸钙沉淀 |
| 10 mL 盐酸、10 mL 氢氧化钠 | 显示中和方程式，无指示剂时无明显变色 |

原液浓度 0.08 至 0.12 mol/L，演示温度 25 °C。沉淀和气泡按 0.05 mmol 的计量上限门槛显示。用量、颜色与动画仅供虚拟练习，未标定真实反应速率或产量。未覆盖的组合不作判断。详见 [定性现象规则与来源](docs/QUALITATIVE_REACTIONS.md)。

在 `web/` 中运行 `npm.cmd test`（58 项）、`npm.cmd run lint`、`npm.cmd run format:check` 和 `npm.cmd run build`；数据层另可运行 `npm.cmd run test:data`（28 项）与 `npm.cmd run verify:data`（123 项独立核验）；阶段 2 计算层可运行 `npm.cmd run test:chemistry`（9 项）与 `npm.cmd run verify:chemistry`（118 项独立核验，使用真实 PHREEQC WASM，约 1–15 秒）；界面再运行 `npm.cmd run verify:data-ui`（134 项）；阶段 0 再运行 `npm.cmd run verify:feasibility`（88 项）。`format:check` 覆盖 `src/**`、`tests/**`、`scripts/**` 与配置文件。证据见 [docs/evidence](docs/evidence/)，数据来源与许可见 [数据来源与许可](docs/DATA_SOURCES.md)、[课程与教材梳理](docs/CURRICULUM_EXPERIMENTS.md)，阶段 2 计算模型见 [计算模型说明](docs/CALCULATION_MODEL.md)，PHREEQC 第三方许可见 [PHREEQC 第三方资产说明](web/public/third_party/phreeqc/README.md) 与 [第三方声明](web/public/THIRD_PARTY_NOTICES.txt)。

## 后续开发

在 DeepSeek Harness 中打开项目根目录，使用 DeepSeek V4.1 Flash 1214。先读 [项目指令](AGENTS.md)、[开发计划](开发计划.md) 和 [开发状态](开发状态.md)。阶段 0 可行性验证、阶段 1 数据层与 v0.6.0 的来源界面接入、v0.7.0 阶段 2 独立计算服务均已交付，当前等待本地验收；收到明确继续指令后才开始阶段 3「二维实验台与教学流程」，把已验证的计算接入实验台、引导与记录。接入前仍须处理或显式接受 `开发状态.md` 列出的未关闭项（浏览器 WASM 仍为 npm 预编译件、`phreeqc.dat` 第三方汇编权、教师/专业人员复核、估算规则的数据库限制等）。保留已有界面、本地存档、阶段 0 证据和阶段 1 数据契约。阶段 0 的原始任务要求见 [首轮任务](DeepSeek_Harness_首轮任务.md)；该文件写于 v0.2.0 时期，其中版本号与交付顺序已被实际版本记录覆盖，当前状态以 [开发状态](开发状态.md) 和 [VERSION](VERSION) 为准。

[版本号](VERSION) · [变更记录](CHANGELOG.md) · [GitHub 仓库](https://github.com/shark-syh/HTML-chemical-experiment)
