# PHREEQC 3 化学内核可行性验证（阶段 0）

- 验证日期与资料访问日期：**2026-12-17**（Asia/Shanghai）。
- 目标版本：**IPhreeqc 3.8.6-17100**；数据库 **`phreeqc.dat`（USGS `v3.8.6` 标签）**；npm 预编译包装 **`phreeqc@0.1.0-alpha.1`**。
- 试件入口：`web/feasibility.html`（独立页面；未接入主实验台计算）。
- 结论日期状态：版本 **0.4.0**，本文件随该版本记录；后续修订须同步更新证据与版本记录。

## 0. 结论摘要

**阶段 0 可行性结论：有条件可行，可以作为后续原型的内核候选；不满足直接作为“已核验化学模型”接入学生产品的条件。**

已经由本轮实际运行证明的部分：

1. 在现有 React + TypeScript + Vite 工程中，独立的最小试件能通过 **module Web Worker** 加载并运行 PHREEQC 的 WebAssembly 内核；页面只请求同源静态资源，没有外部网络请求或遥测。
2. 三组固定基准在 **Chrome 159 无头真实浏览器** 中全部落在开发计划的误差目标内：pH 绝对误差 0.022–0.040（目标 ≤ 0.1），沉淀量/气体量相对误差 −0.17% 与 +1.31%（目标 ≤ 5%）。输入、原始 `SELECTED_OUTPUT`、物种、参考推导与误差均随证据文件保存。
3. 本地构建、类型检查、21 项 Node 测试、lint（0 error）、88 项浏览器检查通过；原有实验台仍能正常打开。
4. 官方代码与数据库的来源和主要许可文本已核到：USGS 作品为美国公有领域并附 `NOTICE.txt` 使用条件；npm 包装声明 MIT。数据库的第三方汇编内容未逐项清权，WASM 是第三方预构建、本轮未独立重编。

尚未达成的部分（详见第 8 节）：

- **WASM 可复现构建未完成**：`phreeqc.wasm` 来自 npm 包，运行后自报 `3.8.6-17100`；本轮没有从官方源码独立编译、也没有逐字节证明它等同官方源码。不得称为“USGS 官方 WASM”或“已验证可复现构建”。
- **数据库许可边界未完全清除**：`phreeqc.dat` 是带文献来源的汇编；官方 NOTICE 可解释为随发行版提供，但第三方数据权利未被逐项审核。
- **化学正确性未经独立实验/专业复核**：三组参考值来自理想化独立模型，不是实验标定值；未与官方原生可执行文件完成交叉验证；只覆盖三组固定输入，尚未接入用户操作、单位换算和通用元素/电荷守恒审计。
- **浏览器覆盖有限**：只实测 Windows 上的 Chrome 159（无头）；未测 Firefox、Safari、真实手机、弱网/离线与公开 HTTPS 部署。
- 因此本轮完成后应停在阶段 0 的可行性验收点；建议下一里程碑是阶段 1（项目骨架与化学数据层），但在阶段 2 正式接入计算前，需要先关闭“独立构建/数据库授权/专业复核”三项门槛。

## 1. 范围、判定口径与环境

### 1.1 本轮做了什么

- 在 `web/` 的现有 Vite 工程中新增独立的 React 试件路由 `feasibility.html`，不改动主实验台计算逻辑。
- 把第三方 JS、WASM、数据库与许可证隔离在 `web/public/third_party/phreeqc/`；资产清单与哈希见该目录 [README](../web/public/third_party/phreeqc/README.md)。
- 编写三组固定 PHREEQC 输入、独立参考模型与容差判定、错误探针、Worker 协议、证据导出和浏览器自动化验证。
- 保存一次浏览器实测的原始证据到 `docs/evidence/`，并保留截图。

### 1.2 环境

| 项目 | 值 |
| --- | --- |
| 操作系统 | Windows 11 家庭版 中文版，10.0.26300（x64） |
| Node.js / npm | v26.7.0 / 11.19.0 |
| 浏览器 | Chrome 159.0.8154.58（`HeadlessChrome/159.0.0.0`，由 playwright-core 1.49.1 驱动） |
| 构建工具 | Vite 8.4.4、TypeScript 7.0.2、React 19.3.1；`oxlint` 1.98.0、`playwright-core` 1.49.1 |
| 预览服务 | `http://127.0.0.1:4173/`（Vite preview，由验证脚本临时启动并关闭） |
| 试件页 | `http://127.0.0.1:4173/feasibility.html` |
| 基准统一条件 | 25 °C；`phreeqc.dat`；1 kg 水；代码中 `temp 25` / `pH 7` 等显式写入每组输入 |

这里的“实测值”指该浏览器中 PHREEQC WASM 返回的数值；“参考值”指下述独立简化模型的计算值。**二者都不是实验测量值，也不把“通过容差”表述为实验正确。**

### 1.3 阶段 0 的判定与未纳入项

- 定量判定采用 `开发计划.md` 的基准目标：pH 与参考值相差 ≤ 0.1；沉淀或气体量相对误差 ≤ 5%。
- 阶段 0 只验证“化学内核在浏览器中是否可行”。应用层**没有**实现通用的元素/电荷守恒审计、任意用户输入、真实实验流程、反应速率/热效应或课程数据审核；这些属于阶段 1–4，不计入本轮已完成项。三组基准内部的守恒由 PHREEQC 求解，本文件只做可观察的质量平衡算术核对（第 5 节），不把它等同于通用审计功能。
- 主实验台的 v0.3.0 拖瓶、搅拌、六组定性现象与存档未改；旧测试和主页面冒烟检查只作回归保护。

## 2. 如何复现

在 Windows PowerShell 中、仓库根目录执行：

```powershell
Set-Location web
npm.cmd ci
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd run verify:feasibility
```

- `npm.cmd test`：运行 `tests/lab.test.mjs`（原有 15 项）和 `tests/feasibility.test.mjs`（新增 6 项），共 21 项。新测试包括资产 SHA-256/版本核对、参考模型可复现、三组内核基准与守恒检查、重复运行一致性、错误探针/恢复。
- `npm.cmd run lint`：oxlint；本轮结果 0 error、101 warning（含 `public/third_party/phreeqc/phreeqc.js` 是压缩文件的提示；警告不阻断构建）。
- `npm.cmd run build`：`tsc -b && vite build`，同时生成主入口与 `feasibility.html` 两个页面；本轮构建耗时 830 ms。
- `npm.cmd run verify:feasibility`：先要求已有 `web/dist/feasibility.html`；脚本自动启动 `vite preview` 于 127.0.0.1:4173，用系统 Chrome/Edge（或环境变量 `PHREEQC_BROWSER_PATH` / `CHROME_PATH`）打开页面，执行 88 项检查，随后关闭预览；重写 `docs/evidence/` 的证据 JSON 和截图。脚本需要先安装 `playwright-core`（已列入 `devDependencies`），**不会下载浏览器**；如自动查找失败，请显式指定本机 Chrome/Edge 可执行文件路径。
- 说明：`verify:feasibility` 会每次覆盖证据文件中的运行时刻、耗时与随机无关的实测记录；若端口 4173 被占用，可设 `PHREEQC_VERIFY_PORT`。证据中的哈希在相同资产下应保持不变。

也可以手工检查：

1. 在 `web/` 执行 `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort`。
2. 打开 `http://127.0.0.1:5173/feasibility.html`，点击「运行全部验证」。
3. 展开任一基准的「查看完整输入、原始 SELECTED_OUTPUT 与运行诊断」；点击「导出现场证据 JSON」保存浏览器生成的 `phreeqc-feasibility-evidence@1` 文件。
4. 访问 `http://127.0.0.1:5173/` 可确认原实验台仍正常。

## 3. 上游来源、目标版本与许可

### 3.1 版本与上游位置（访问日期 2026-12-17）

| 项目 | 核到的事实 | 证据入口 |
| --- | --- | --- |
| 项目与作者 | PHREEQC Version 3，USGS 开发；作者 David L. Parkhurst、Tony Appelo；用户指南为 USGS Techniques and Methods 6-A43 | [USGS 软件页](https://www.usgs.gov/software/phreeqc-version-3)、[USGS TM 6-A43](https://pubs.usgs.gov/tm/06/a43/) |
| 官方下载站 | 索引列出 `phreeqc-3.8.6-17100` 等包；发布说明最新条目为 Version 3.8.6: January 7, 2025 | [USGS 下载页](https://water.usgs.gov/water-resources/software/PHREEQC/)、[Phreeqc_ReleaseNotes.txt](https://water.usgs.gov/water-resources/software/PHREEQC/Phreeqc_ReleaseNotes.txt) |
| GitHub 仓库 | `phreeqc-dev/iphreeqc`（原 USGS GitHub 组织 `usgs-coupled` 的发布；API 现在仍可检索到 `v3.8.6` 与 `v3.8.8` 标签） | <https://github.com/phreeqc-dev/iphreeqc> |
| 目标标签 `v3.8.6` | 标签指向 commit `47ce8e0adbad8f9dc67a9d977c339a611ba753eb`；release 发布于 `2025-01-08T01:42:18Z`；发布资产含 `iphreeqc-3.8.6-17100.tar.gz`、`iphreeqc-3.8.6-17100.zip` | [release v3.8.6](https://github.com/phreeqc-dev/iphreeqc/releases/tag/v3.8.6) |
| 后续版本 `v3.8.8` | release 发布于 `2025-09-12T18:39:31Z`；发布资产含 `iphreeqc-3.8.8-17347.tar.gz` 等；不是本试件版本 | [release v3.8.8](https://github.com/phreeqc-dev/iphreeqc/releases/tag/v3.8.8) |
| 本轮选择 | **数据库与源码口径固定为官方 `v3.8.6`（3.8.6-17100）**，因为所用预编译 WASM 运行后自报该版本；3.8.8 留作后续升级评估，未静默混用 | 第 4 节与 `docs/evidence/feasibility-browser-evidence.json` |

说明：在本环境直接请求 USGS 软件页/下载页/发布说明时出现超时或反爬拦截（403/405/连接超时）；其版本与下载项内容经 2026-12-17 的公开搜索索引取得（[下载页索引](https://water.usgs.gov/water-resources/software/PHREEQC/)、[发布说明索引](https://water.usgs.gov/water-resources/software/PHREEQC/Phreeqc_ReleaseNotes.txt)），并与实际返回 HTTP 200 的 GitHub API、release 页面和 raw 文件交叉核对。USGS 站点当前公开可核到的正式下载版本为 3.8.6；3.8.8 只在 GitHub 仓库出现，不能写成“USGS 官网最新稳定版”。

### 3.2 许可与使用条件

| 对象 | 许可/条件 | 核对材料与注意点 |
| --- | --- | --- |
| PHREEQC 3 程序（USGS 原创部分） | **美国公有领域（public domain / public property）+ `NOTICE.txt` 条件**，不是 MIT/Apache/CC0 | USGS `msi/License.rtf`（在 `v3.8.8` 与 `master` 核对）写明 “This software is placed in the public domain and is not subject to copyright.”；`v3.8.6` 的 `phreeqc3-doc/NOTICE.TXT` 实际下载到本地并随附，要求：再分发时让接收方获得通知和原始分发获取方式；修改后分发须显著标注修改、修改者、日期；不得暗示 USGS 背书；适当致谢作者与 USGS；无担保、无支持。`NOTICE.TXT` 也提醒：报告内第三方版权材料若要复制，须另行取得权利人许可。 |
| npm `phreeqc@0.1.0-alpha.1` | **MIT**（Copyright (c) 2025 Haohan Yang） | 包 `package.json` 声明 `license: MIT`；MIT 全文保存在 `web/public/third_party/phreeqc/LICENSE.npm-phreeqc.txt`。包没有 `repository` 字段；MIT 只覆盖该包作者的代码，不等于替数据库或 USGS 代码重新授权。 |
| `phreeqc.wasm` / `phreeqc.js` | 随 npm 包提供；包声明 MIT；WASM 是第三方预编译 Emscripten 产物 | 详见第 4 节。不能写成 USGS 官方发布的 WebAssembly。 |
| SUNDIALS/CVODE 等 | BSD 风格声明 | `R/LICENSE.note` 覆盖列出的 `cvdense.cpp` 等文件；原文保存在 `web/public/third_party/phreeqc/LICENSE.note`。 |
| `phreeqc.dat` | 随 PHREEQC 发行；USGS `NOTICE` 的 “software and related material (data and (or) documentation)” 可解释为涵盖；**第三方汇编数据未逐项清权** | 数据库文件头写有汇编说明与文献；官方 NOTICE 保留第三方版权提醒。本轮没有找到逐库独立许可文本，公开部署前需人工/法务复核；不得声称“所有数据均为 USGS 原创”。 |

相关官方 URL（2026-12-17）：

- `https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/phreeqc3-doc/NOTICE.TXT`（2,706 B，与 npm 包 `NOTICE` 相同）
- `https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/R/LICENSE.note`（3,113 B）
- `https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/phreeqc3-doc/README.IPhreeqc.TXT`（16,154 B）
- `https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/database/phreeqc.dat`（53,211 B）
- USGS 政策：[Copyrights and Credits](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)、[Acknowledging or Crediting USGS](https://www.usgs.gov/information-policies-and-instructions/acknowledging-or-crediting-usgs)

**对外表述建议**：“PHREEQC 3 为 USGS 作品，依 USGS 的许可声明属于美国公有领域并受 `NOTICE.txt` 再分发条件约束；本项目使用其 3.8.6-17100 数据库与经 npm 获取的第三方预编译 WebAssembly；后者不是 USGS 官方构建，其与官方源码的逐字节对应尚未独立验证。”

## 4. 隔离资产、精确版本与校验值

所有第三方文件在 `web/public/third_party/phreeqc/`，通过同源 `/third_party/phreeqc/` 加载；不在 `src/` 中混入 vendor 代码。文件未编改（仅把 npm 包 `LICENSE` 副本命名为 `LICENSE.npm-phreeqc.txt` 以区分）。完整来源记录见 [资产 README](../web/public/third_party/phreeqc/README.md)。

| 文件 | 大小 | SHA-256 | 来源与版本 |
| --- | ---: | --- | --- |
| `phreeqc.js` | 102,539 B | `9A7A8DBBF0B5DC1E86FA352D49210FA8DFED111C167E842F62A949F433C91A63` | npm `phreeqc@0.1.0-alpha.1`，`dist/esm/phreeqc.js` |
| `phreeqc.wasm` | 1,757,887 B | `F942966FAFBB8DCDD73D65995CA2062D1D0E4A2436E187E859FCDA8C5CC3EC0B` | 同包 `dist/esm/phreeqc.wasm`；WASM 内嵌版本字符串 `3.8.6-17100`；第三方预编译 |
| `phreeqc.dat` | 53,211 B | `59373961D648DFBF68A40744060C1D64F57ECBEC98F4F5FB89F3A1B4213CCD10` | `phreeqc-dev/iphreeqc` `v3.8.6` 的 `database/phreeqc.dat` |
| `NOTICE.txt` | 2,706 B | `F5C97C1C0FEA8C27096D3E7B298A627264A71683DC2DEBB374D07BAAEA168B34` | 与 npm 包 `NOTICE`、官方 `phreeqc3-doc/NOTICE.TXT` 一致 |
| `LICENSE.npm-phreeqc.txt` | 1,068 B | `6C6D34AC3BDD1EECE4883178371356E7CFC37729D303E9FFB4D9E88AC645EF95` | npm 包 `LICENSE`（MIT） |
| `LICENSE.note` | 3,113 B | `643DCCBCA0623DC6107D7A782E900D2B096564FBC44AEEF9FE33D13DE2512A34` | 官方 `v3.8.6/R/LICENSE.note` |
| `README.IPhreeqc.TXT` | 16,154 B | `64F522423653E76AC89E3792A61F42B07B523395B947E1057C8E3E004C23E109` | 官方 `v3.8.6/phreeqc3-doc/README.IPhreeqc.TXT` |

npm tarball 核对记录（2026-12-17）：

- 官方地址：`https://registry.npmjs.org/phreeqc/-/phreeqc-0.1.0-alpha.1.tgz`，重新下载为 2,184,878 B。
- SHA-256 `40CD36BA09ADC865800E7D80D5913C4C50E36FA8786C6FA227581293414299F2`；SHA-1 `2f402a106bfd412c4510d7677cb1c0065f25f0c5`；SHA-512 integrity `sha512-0wY1EY/Gyl2Acg+/2TSujs+GqTuc8rLzGzSEvdZwMTUz7Wn/7r1gfQxxf9Pwnnp2dwoT4ple+NMsHK2AfCYRvQ==`，与 npm registry 元数据一致。
- 解包后的 `dist/esm/phreeqc.js`、`dist/esm/phreeqc.wasm` 哈希与表中一致；npm 包内 `LICENSE`、`NOTICE` 也与本目录副本一致。

**未能证实/未做的事**：未从官方 PHREEQC 源码独立编译出 WASM；未核对预编译 WASM 与源码的逐字节对应；未评估 npm 作者的构建脚本与供应链完整性。本轮的“已验证”只覆盖：该 tarball 的指定文件哈希、页面实际加载运行的二进制自报版本、以及上述三组固定基准的运行结果。`web/tests/feasibility.test.mjs` 会固定并检查这些哈希与自报版本，资产变化会使测试失败。

## 5. 三类基准：输入、输出、参考值与误差

### 5.1 共同口径与证据位置

- 所有输入均为完整 PHREEQC 脚本文本；UI 的输入框只读，逐字送入 Worker。三组都使用新 PHREEQC 实例、同一 `phreeqc.dat` 与 `SELECTED_OUTPUT`，`-file selected.out` 是内存输出名，不写用户磁盘。
- **完整原始数据**位于 [`docs/evidence/feasibility-browser-evidence.json`](evidence/feasibility-browser-evidence.json) 的 `benchmarks[]`：每组包含 `totals`、`molalities`、`saturationIndices`、`equilibriumPhases`、`selectedOutput.columns/rows`、`targets`、`pass`、`timing`、`diagnostics`、`primary`。原始 `SELECTED_OUTPUT` 全部行可在试件页展开或从导出 JSON 查看；下面是关键值摘录（UI 显示时保留 6 位，判定使用原始未舍入值）。
- 浏览器运行值取自 `docs/evidence/feasibility-browser-verification.json` 对应的那次 `docs/evidence/feasibility-browser-evidence.json`（导出时间 `2026-12-17T11:21:01.771Z`；`exportedEvidence.sha256 = 78dfc61b19668ba15a5ef1c7d05c94cc01e1240d933a14c3268f25981fe0df51`）。
- 行的“误差”：pH 用 `实测 − 参考`（绝对）；物质量用 `(实测 − 参考)/参考 × 100%`。判定使用未舍入值；通过只表示落在目标容差内。

### 5.2 基准 A：0.010 mol/kgw NH₄Cl 的水解平衡（酸碱）

**输入（原样）**

```text
SOLUTION 1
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
```

- 条件：25 °C；1 kg 水（`mass_H2O = 1`）；`N(-3) = 0.010 mol/kgw`、`Cl = 0.010 mol/kgw`；`pH 7 charge` 表示用电荷平衡求平衡 pH，而不是固定 pH。初始 pH 仅作求解起点。
- 参考模型（独立于 PHREEQC 数据库）：25 °C、0.010 mol/kgw NH₄Cl、理想稀溶液，忽略活度系数、NH₃ 挥发与水的自电离。Ka(NH₄⁺) = 5.6×10⁻¹⁰（OpenStax Chemistry 2e, Appendix H 与 §14.3，2026-12-17 访问）；设 x = [H⁺] = [NH₃]，x²/(0.010 − x) = Ka，取正根 x = 2.3663×10⁻⁶ mol/kgw，pH_ref = −log₁₀(x) = **5.625957372912866**。

| 指标 | 内核实测 | 独立参考 | 误差 | 容差 | 判定 |
| --- | ---: | ---: | ---: | ---: | --- |
| pH | **5.666039682804664** | 5.625957372912866 | +0.04008231（绝对） | ±0.1 | 在容差内 |

- 关键输出（`mol/kgw`）：NH₄⁺ `0.009997636335986987`；NH₃ `2.3636640130239695e-6`；H⁺ `2.362245153177312e-6`；OH⁻ `5.21055193130726e-9`。总量：N(-3) `0.01000000000000001`、Cl `0.010000000000000009`。
- 原始输出诊断：`selectedOutput` 为 2 行（含表头）× 15 列（原始文件在 evidence 中；数据行 1 行）；组分数 2；数据库返回码 0、运行返回码 0。运行计时：加载数据库 89.2 ms、运行 4.1 ms、解析 1.4 ms、总 104.7 ms。
- 差异说明：实测 pH 比理想近似高约 0.04。方向与活度系数修正（浓度代替活度时，理想式给出略低 pH）一致；这对本基准是可解释的模型差异，不是实验验证。

### 5.3 基准 B：重晶石（BaSO₄）沉淀（沉淀）

**输入（原样）**

```text
SOLUTION 1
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
```

- 条件：25 °C；1 kg 水；Ba 0.005 mol/kgw；S(6) 0.005 mol/kgw；Na 0.010 mol/kgw 与 Cl 0.010 mol/kgw 作背景电解质；初始 pH 7；`EQUILIBRIUM_PHASES 1` 的 `Barite 0 0` 表示初始 0 mol 固相、目标饱和指数 0，只允许生成沉淀，不会凭空溶解。
- 参考模型：等摩尔 Ba²⁺ 与 SO₄²⁻，25 °C，理想近似，忽略离子对、活度、固相体积；Ksp(BaSO₄) = 1.1×10⁻¹⁰（IUPAC DIDAC E16，室温；2026-12-17 访问）；残余 s = √Ksp = 1.048808848×10⁻⁵ mol/kgw，沉淀量 n_ref = 0.005 − s = **0.004989511911518299 mol**。pH 中性参考 7.000（Kw = 1.0×10⁻¹⁴，25 °C，OpenStax §14.1；忽略 Ba/SO₄ 水解与活度）。

| 指标 | 内核实测 | 独立参考 | 误差 | 容差 | 判定 |
| --- | ---: | ---: | ---: | ---: | --- |
| pH（仅作记录） | **6.966661048121973** | 7.000 | −0.033338952（绝对） | ±0.1 | 在容差内 |
| Barite 沉淀量 / mol | **0.00498095435421363** | 0.004989511911518299 | −0.171511%（相对） | 5% | 在容差内 |

- 关键输出：`Barite` 平衡相量 `0.00498095435421363 mol`（`selectedOutput` 的 react 行）；`SI(Barite) = 0`（i_soln 行）；游离 `Ba+2 = 1.8974002809870756e-5`、`SO4-2 = 1.712068961460999e-5`、`BaSO4(aq) = 7.163861546456181e-8`、`H+ = 1.1825326713563022e-7`、`OH- = 1.0414845576875849e-7` mol/kgw。总量：Ba `1.9045645783105703e-5`、S(6) `1.904564578250202e-5`、Na `0.009999999997425877`、Cl `0.009999999997425846`。
- 原始输出诊断：`selectedOutput` 3 行 × 21 列；组分数 4；数据库/运行返回码 0；计时：加载数据库 21.1 ms、运行 13.8 ms、解析 0.2 ms、总 35.4 ms。
- 差异说明：沉淀量相对偏差约 −0.17%，远小于 5%；残余总 Ba 高于理想值，与活度系数使游离 Ba²⁺/SO₄²⁻ 活度低于浓度、且存在少量 BaSO₄(aq) 离子对的方向一致。pH 6.967 与 7.000 的 0.033 差异来自活度与少量水解，小于 0.1。它们不是实验校准结果。

### 5.4 基准 C：碳酸氢钠酸化与 CO₂ 逸出（气液平衡）

**输入（原样）**

```text
SOLUTION 1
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
```

- 条件：25 °C；1 kg 水；Na 0.10 mol/kgw、C(4) 0.10 mol/kgw、Cl 0.10 mol/kgw；`GAS_PHASE 1` 为 1.000 L 定容顶空，初始 CO₂(g) 分压 0 atm。Na 与 Cl 各 0.10 mol/kgw 相当于 NaHCO₃ 与 HCl 等量混合；未模拟混合体积变化，也未额外加水。
- 参考模型（独立）：1 kg 水 + 1.000 L 顶空，25 °C，总无机碳 0.100 mol；忽略活度、CO₃²⁻、OH⁻ 与气体非理想性，仅计 H₂CO₃* 的 Ka₁。Ka₁(H₂CO₃) = 4.3×10⁻⁷（OpenStax Appendix H，25 °C）；K₀ 采用 Weiss (1974) 淡水公式（Dickson & Goyet 1991 手册 p. 100）：K₀ = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100)) = 0.034061037478270446 mol·kgw⁻¹·atm⁻¹（T = 298.15 K）；R = 0.082057366 L·atm·mol⁻¹·K⁻¹（NIST CODATA）；
  β = V/(K₀RT) = 1.2000234752091552；由 c(1+β) + √(Ka₁·c) = 0.100 二分求得 c = [CO₂(aq)] = 0.045390558102744075 mol/kgw，[H⁺] ≈ [HCO₃⁻] = 1.3970662111789818×10⁻⁴，pH_ref = **3.8547830108734598**，n_gas = c·β = **0.05446973527613802 mol**（参考压力 1.3326240614867177 atm）。

| 指标 | 内核实测 | 独立参考 | 误差 | 容差 | 判定 |
| --- | ---: | ---: | ---: | ---: | --- |
| pH | **3.8323423715990566** | 3.8547830108734598 | −0.022440639（绝对） | ±0.1 | 在容差内 |
| 顶空 CO₂ 气体量 / mol | **0.055185909739518785** | 0.05446973527613802 | +1.314812%（相对） | 5% | 在容差内 |

- 关键输出：`CO2(g)` 气体量 `0.055185909739518785 mol`；压力 `1.3401270248517982 atm`；顶空体积 1 L；`SI(CO2(g)) = 0.12391890218222201`。溶解物种（mol/kgw）：`CO2 = 0.044558811511677586`、`HCO3- = 0.00017288464026090361`、`CO3-2 = 1.126027703986553e-10`、`H+ = 0.00017825751420562805`、`OH- = 9.000405217312421e-11`。总量：C(4) `0.044814018913876257`、Na `0.09999983873791572`、Cl `0.09999983873775257`。
- 原始输出诊断：`selectedOutput` 3 行 × 22 列；组分数 3；数据库/运行返回码 0；计时：加载数据库 21.2 ms、运行 4.3 ms、解析 0.3 ms、总 26.0 ms。
- 差异说明：气体量相对偏差 +1.31%、pH 差 −0.022，均在目标内。参考模型刻意简化（理想、无 CO₃²⁻/OH⁻）；PHREEQC 使用活度、CO₂(g) 逸度系数与完整碳酸盐物种，因此出现方向可解释的小差异。不能据此把参考值当作实验真值。

### 5.5 可观察的质量平衡算术核对（不是通用守恒审计）

以下由本次原始输出做算术，不作额外吸附/逸散校正：

- A：N(-3) 总量 `0.01000000000000001` 与输入 0.010 相差约 1×10⁻¹⁷；Cl 总量 `0.010000000000000009` 同理。
- B：Ba 总量 + Barite 固相量 = `1.9045645783105703e-5 + 0.00498095435421363 ≈ 0.005`；S(6) 加同一固相量也约为 0.005（两总量彼此差约 6×10⁻¹⁵）。这符合 1 kg 水、0.005 mol 起始的计量。
- C：气相 CO₂ `0.055185909739518785` + 水相总 C(4) `0.044814018913876257` = `0.09999992865339504`，相对 0.100 偏差约 −7.1×10⁻⁷（绝对 −7.13×10⁻⁸ mol）；Na 与 Cl 总量约 0.09999984，与 0.1 的微小差异和电荷/质量平衡求解的数值容差一致。

这些核对只说明输出自洽；正式的元素/电荷守恒检查、容差与回归测试仍需在阶段 2 对任意受支持输入实现，并随核心代码维护。

### 5.6 参考来源清单（全部访问日期 2026-12-17）

| 用途 | 来源与链接 |
| --- | --- |
| A 的 Ka(NH₄⁺) = 5.6×10⁻¹⁰；C 的 Ka₁(H₂CO₃) = 4.3×10⁻⁷ | [OpenStax Chemistry 2e, Appendix H（弱酸电离常数）](https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids)、[§14.3](https://openstax.org/books/chemistry-2e/pages/14-3-relative-strengths-of-acids-and-bases) |
| B、C 的 Kw = 1.0×10⁻¹⁴（25 °C） | [OpenStax Chemistry 2e §14.1](https://openstax.org/books/chemistry-2e/pages/14-1-bronsted-lowry-acids-and-bases) |
| B 的 Ksp(BaSO₄) = 1.1×10⁻¹⁰（室温） | [IUPAC DIDAC E16, Heterogeneous equilibria: solubility products of poorly soluble ionic compounds](https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm) |
| C 的淡水 K₀ 参数化 | [Weiss, R. F. (1974), Marine Chemistry 2(3), 203–215](https://doi.org/10.1016/0304-4203(74)90015-2)；[Dickson & Goyet (1991) 手册 PDF](https://inis.iaea.org/records/wbdjd-3x417/files/51095941.pdf)（p. 100） |
| C 的理想气体常数 R | [NIST CODATA, molar gas constant](https://physics.nist.gov/cgi-bin/cuu/Value?r) |
| 基准误差目标、模型边界 | 本项目 [`开发计划.md`](../开发计划.md) 第 83–89 行；[`AGENTS.md`](../AGENTS.md) |

这些参考模型与 PHREEQC 数据库不是同一来源；文件只使用其公开常数的数值并明确忽略项，不用 PHREEQC 输出去反推参考值。

来源可访问性说明：USGS 与 IUPAC 页面在本环境直接请求时受限（USGS 超时/反爬；IUPAC 返回反爬 403）；相关版本与 E16 数值在 2026-12-17 由公开搜索索引核对官方页面内容，OpenStax、DOI、IAEA 的 Dickson & Goyet PDF 与 NIST 页面直接请求返回 200。索引摘要只作事实核对，不把搜索摘要当作新的实验数据。

## 6. 错误报告、恢复与失败态

### 6.1 内核错误探针（本次实测耗时）

| 探针 | 输入/触发 | 观察到的内核行为 | 应用层结果 | 耗时 |
| --- | --- | --- | --- | ---: |
| 空输入 | 只含空白字符 | 不调用内核 | `EMPTY_INPUT`，明确拒绝 | 0.1 ms |
| 未知元素 | `Unobtainium 0.010` | 运行返回码 0；组分计数 0；仍残留 2 行 × 8 列 `SELECTED_OUTPUT` 表 | 应用层按“组分计数为 0”判为 `INPUT_REJECTED`，不采信残留表；这是启发式，不保证覆盖所有非法输入 | 26.1 ms |
| 不存在的平衡相 | `NotAPhase 0 0` | 抛出数值型 embind 异常码 `3593736`，无可读文本 | 映射为 `ENGINE_EXCEPTION`；Worker 捕获后继续存活 | 18.7 ms |
| 无效数据库 | 新实例加载字符串 `not a database` | `loadDatabaseString` 抛出数值型异常码 `3612184` | 映射为 `DATABASE_REJECTED` | 0.2 ms |
| 异常后恢复 | 所有探针之后，用新的 NaCl 溶液重算 | 正常返回；新实例不继承错误状态 | `pH = 7.000000`，通过；Worker 未终止 | 17.6 ms |

错误码定义在 `web/src/feasibility/contracts.ts`；探针定义在 `web/src/feasibility/benchmarks.ts` 与 `engine.ts`。**数值异常码 3593736 / 3612184 只是这一次预编译版本抛出的数字，不应当作稳定错误码 API**；文档与 UI 已明确说明这一点。

### 6.2 资源加载失败（浏览器故障注入）

浏览器脚本用 `route.abort('failed')` 阻断对 `phreeqc.wasm` 的请求，验证：

- 页面进入 `error` 状态并展示 `RESOURCE_FAILED`，文案明确“内核没有完成初始化，本页没有可采信的化学结果”。
- 导出按钮禁用；没有任何基准结果/“通过”标记/错误探针通过计数；没有预填或估算的“实测”数字。
- 页面没有未捕获异常；错误被 UI 捕获并呈现。
- 该检查只验证失败态呈现；**资源恢复后在同一页面点击重试**未单独自动化验证（UI 提供“运行全部验证”重试入口）。

### 6.3 实现要点

- 每个基准/探针都新建 PHREEQC 实例并重新加载数据库，避免前一次状态污染；出错时只记录结构化 `EngineError`，不把异常或不完整的输出作为结果。
- Worker 通过 `postMessage` 交付结果；主线程不直接调用 WASM；界面在 `loading`、`running`、`done`、`error` 间有明确状态；已通过的基准在全部计算完成前不显示为通过。
- 内核日志只保留最近 200 行；失败详情会附日志尾部（若有）；不从失败中回退到估算或预填数字。

## 7. 浏览器运行、构建与耗时测量

### 7.1 自动化验证清单（本次最终运行）

`npm.cmd run verify:feasibility` 结果：**88 项检查全部通过**；输出保存于 [`docs/evidence/browser-verify.log`](evidence/browser-verify.log) 与 [`docs/evidence/feasibility-browser-verification.json`](evidence/feasibility-browser-verification.json)。检查覆盖：

- 页面状态为 `done`；三个基准卡片都显示通过且计数 `3 / 3`；实测数字来自浏览器内 Worker 回传结果，非静态预填或估算；证据 JSON 中的哈希与固定 vendor 一致。
- 运行确实发生在 Web Worker（不是主线程同步调用）；页面标题、语言、可访问性标签、展开/收起、复制输入、原始输出表、错误探针与恢复验证正常。
- 移动视口（390×844，Chrome 模拟）无横向溢出、三张基准卡片纵向排列；桌面 1440×1000 与 1440×6107 整页截图；`lab-still-open` 检查原实验台。
- 导出证据按钮在完成前禁用、完成后启用；下载 JSON 可回读且字段、哈希、时间、三组结果与页面一致。
- 外部网络请求为 0；仅 12 个同源请求（`feasibility.html`、4 个构建资源、3 个字体文件、`flask.svg`、`phreeqc.js`、`phreeqc.wasm`、`phreeqc.dat`）；没有 `fetch` 到第三方、没有遥测；`console.error`/`pageerror` 在正常路径为空。
- 失败路径（第 6.2 节）与原实验台冒烟检查。

### 7.2 实测计时（同一台机器、本次浏览器运行）

| 项目 | 实测值 | 备注 |
| --- | ---: | --- |
| 本地资源获取（WASM + DB，并行） | 117.3 ms | Worker 内 `fetch`，同源 127.0.0.1；不含浏览器壳层加载 |
| WASM 实例化/初始化 | 33.1 ms | 传入已取回的 `wasmBinary`；不含资源获取 |
| Worker 全部计算（三组基准 + 错误套件） | 230.3 ms | 页面显示的 Worker 计时；不含初始化 |
| A 总计：数据库加载 / 运行 / 解析 / 总计 | 89.2 / 4.1 / 1.4 / 104.7 ms | 每次基准新建实例并加载数据库 |
| B 总计 | 21.1 / 13.8 / 0.2 / 35.4 ms | 同上 |
| C 总计 | 21.2 / 4.3 / 0.3 / 26.0 ms | 同上 |
| 错误后恢复计算 | 17.6 ms | 见 6.1 |
| 错误探针（空/未知元素/未知相/无效库） | 0.1 / 26.1 / 18.7 / 0.2 ms | 单次观测 |

说明：这是**一次**首次加载、本机回环、无头 Chrome 的测量，资源获取尤其受磁盘/缓存/机器负载影响；不是性能承诺，也不是移动设备或公网数据。`benchmarkTotalMs` 包含 `timing.totalMs` 之外的少量包装开销；不要将分项简单相加当作总数。

### 7.3 资源与构建大小

| 产物 | 大小 | 说明 |
| --- | ---: | --- |
| `phreeqc.wasm` | 1,757,887 B（约 1.68 MiB） | 最大单项资源；未 gzip 的 vendor 原始大小 |
| `phreeqc.js` | 102,539 B（约 100 KiB） | Emscripten ES module glue |
| `phreeqc.dat` | 53,211 B（约 52 KiB） | 固定数据库 |
| `dist/assets/worker-*.js` | 20.70 kB | Worker 打包产物 |
| `feasibility-*.js` / `.css` | 46.48 kB（gzip 16.24 kB）/ 31.33 kB（gzip 7.64 kB） | 试件页自身 |
| 主实验台入口 | `main-*.js` 67.62 kB、`jsx-runtime-*.js` 222.83 kB 等 | 原有页面仍正常构建 |
| 构建耗时 | 830 ms | Vite 构建本次输出 |

公开部署时应评估压缩传输、首次加载体验与缓存策略；本轮没有实现 Service Worker/离线缓存，也没有测公网加载时间。

### 7.4 其他验证

- `npm.cmd test`：21 项全部通过（原有 15 + 新增 6），其中内核测试直接通过 Node 的 WASI 环境验证相同的 vendor 资产与引擎逻辑；这不是浏览器替代品，浏览器证据以 `verify:feasibility` 为准。
- `npm.cmd run lint`：0 error；101 warning（见 7.2 口径说明与 `docs/evidence/lint.log`）。
- `npm.cmd run build`：通过；`tsc -b` 与 Vite 构建均完成。
- 原实验台冒烟：标题 `实验台 · 化学实验室`、品牌、自由实验标题、试剂库、三项导航均渲染；无页面/控制台错误；无外部请求；截图 `docs/evidence/lab-still-open.png`。

### 7.5 截图索引

- 桌面整页：`docs/evidence/feasibility-desktop.png`（1440×6106）
- 基准 A 展开细节：`docs/evidence/feasibility-detail.png`（1160×1595）
- 移动视口整页：`docs/evidence/feasibility-mobile.png`（390×10265；Chrome 模拟）
- WASM 被阻断的失败态：`docs/evidence/feasibility-error-state.png`（1440×3803）
- 原实验台仍可打开：`docs/evidence/lab-still-open.png`（1440×1000）

（移动端整页截图以 1× 缩放保存；2× 的整页高度会超过 Chromium 截图的拼接限制而出现截图伪影，因此脚本注释说明了该选择，页面布局本身无横向溢出。）

## 8. 兼容性、限制与未证实项

### 8.1 已验证的兼容性范围

- **浏览器**：Windows 11 上的 Chrome 159.0.8154.58，Playwright 驱动的无头真实浏览器；桌面视口 1440×1000、移动视口模拟 390×844 均通过。未测试 Firefox、Safari、Edge、旧版 Chrome、真实 iOS/Android 设备。
- **Web 平台依赖**：ES module Worker（Vite `worker.format: 'es'`）、动态 `import()`、WebAssembly、`TextDecoder`/`TextEncoder`、`fetch`、`crypto.subtle.digest('SHA-256')`、`performance.now()`。本轮没有使用 SharedArrayBuffer 或跨源隔离（COOP/COEP），不需要特殊响应头。
- **安全上下文**：`crypto.subtle` 需要安全上下文（HTTPS 或 localhost）；`http://127.0.0.1` 可用。若将来在非 HTTPS 的局域网地址部署，哈希校验会失败，必须使用 HTTPS。此为规范约束，本轮未在公网/非安全上下文实测。
- **部署形态**：本轮只用 `vite preview` 本地静态服务；未验证 GitHub Pages 子路径、反向代理、CSP、缓存头或公网托管。构建使用站点根 `/` 作为 base，若部署到子路径需要调整（试件未为此配置）。
- **资源完整性**：静态文件哈希在测试与运行证据中固定；但运行时从同一服务器读取，**没有签名或 SRI 保护**；能改写静态服务器的人也能同时改 WASM 与哈希。生产接入前应评估部署完整性与缓存失效策略。

### 8.2 科学模型边界

- 只验证了三组固定、低离子强度、25 °C 的理想化基准；不是对任意高中化学体系的泛化证明。未处理高温、高离子强度（Pitzer/SIT）、氧化还原、动力学、络合/活度模型的系统适用性。
- 每组的“参考值”是简化理想模型，不是实验测量；通过容差不等于化学正确或教学适用。未做真实实验标定；未请化学教师/专业人员复核。
- 未做与官方原生 PHREEQC 3.8.6 可执行文件的交叉验证；未验证其他数据库（如 `pitzer.dat`、`llnl.dat`）或 3.8.8。
- 未接入主实验台的体积/浓度（mL、mol/L）到 PHREEQC 的 mol/kgw 与顶空体积转换，也未处理混合体积、密度、非水溶剂等；不能把本试件的“25 °C、1 kg 水”近似直接套用于杯内操作。
- 通用元素/电荷守恒审计、任意输入校验、结果状态机（核验/估算/不支持）属于阶段 2–3；本试件只在固定基准上验证和人工做算术核对。

### 8.3 供应与许可风险

1. **WASM 可复现构建（高优先）**：当前二进制来自 npm 第三方预编译；自报 3.8.6-17100 不足以证明与官方源码一致。阶段 2 接入前应尝试从官方 `v3.8.6` 源码用可记录的 Emscripten/wasi-sdk 构建，比对自报版本、功能基准与错误行为；若无法复现，应作为显式风险由用户/负责人决定是否接受，而不是默默升级为“官方内核”。
2. **数据库授权（高优先）**：`phreeqc.dat` 的 USGS 发行通知与第三方汇编数据权利需法务/项目负责人复核；保留 `NOTICE.txt`、`LICENSE.note`、npm MIT 文本和来源记录。不要把 PHREEQC 的公有领域声明外推到未核实的第三方数据。
3. **错误诊断（中）**：预编译 embind 只抛数字，未知元素返回 0 且残留表；当前 `componentCount === 0` 只是启发式。阶段 2 要在输入进入内核前做白名单/语法校验，并定义稳定、可测试的错误映射；不要把数字异常码写进用户可见承诺。
4. **性能/兼容性（中）**：单次本机测量；需在目标教室设备、真实网络与多浏览器复测；1.68 MiB WASM 的首次加载和缓存策略未定。
5. **数据与教学设计（后续）**：阶段 1 的化学反应/物种数据集、来源审核、守恒测试、教师复核与课程范围仍需完成。

## 9. 建议接口（给阶段 2 / 后续接入）

本轮只给出可行性建议，未把试件接口当作最终产品 API。建议在阶段 2 采用如下边界，保留现有 `web/src/feasibility/` 试件作为可复现实验页，不直接把它暴露为任意脚本执行入口：

1. **请求模型（版本化、带单位）**：定义 `CalculationRequestV1`，至少包含 `schemaVersion`、`engine`（PHREEQC 版本 + WASM/数据库哈希）、`temperatureK`、`pressureBar`、`waterMassKg`、`gasVolumeL`（若适用）、`solutes[]`（元素/价态、摩尔数或 mol/kgw、来源操作 ID）、约束/平衡相列表与容差。禁止从 UI 组件直接拼 PHREEQC 文本字符串；由受测的 builder 生成，并保留原始脚本文本以便重现。数值计算使用带单位量（K、Pa/bar、mol、kg、L），只在显示时格式化。
2. **Worker 协议**：沿用 `runId` 关联请求/响应，但将一次性初始化与每次计算分离为 `init`、`calculate`、`cancel`；每个请求独立实例（或明确的状态隔离）、请求超时与取消（终止并重建 Worker）；错误返回稳定的 `code`、可读 `message`、`detail` 与阶段，不泄漏巨型栈/内核日志。当前试件的 `WorkerRequest` / `WorkerResponse`、`EngineErrorCode`（`contracts.ts`）可作为起点。
3. **结果模型**：每次计算保存：原始输入、原始 `SELECTED_OUTPUT` 表、解析后的物种/相/总量（附单位）、条件（T、P、水量、顶空、模型/数据库版本）、参考值/容差（基准时）、误差、状态标签（`verified`/`estimated`/`unsupported`，按项目“证据状态”定义）、守恒审计结果、错误与耗时。不要只传一个 `pH` 或沉淀量。
4. **单位与实验台状态桥接**：在阶段 2 明确定义 `Experiment.entries`（mL、mol/L、温度设定、压力）到 `waterMassKg`、溶质摩尔数、顶空体积的转换及假设（溶液密度、体积加和性、压力默认 1 bar）；若无法由数据支持，应把结果标为估算或拒绝，不得用 `1 mL = 1 g` 静默近似。完成桥接和验证前，主实验台不显示 PHREEQC 定量读数。
5. **守恒审计**：对每个受支持输入做元素与电荷守恒（含固相/气相），容差写入基准测试与核心代码；当前试件的三组算术核对不能替代该功能。为“未覆盖/不支持”保留明确状态，不回退到估算或历史通过结果。
6. **可复现性与供应链**：在 CI/本地脚本中固定 vendor 哈希、公开 tarball/来源、构建命令与数据库版本；保留 `docs/evidence/` 的原始证据；升级内核时同步更新版本、哈希、参考基准与变更记录。建议阶段 2 前完成一次独立的官方源码 WASM 构建，并与本次预编译产物做回归对照（或明确记录接受风险的决定）。
7. **界面呈现**：沿用试件里已验证的原则——每项结果显眼标注条件/来源/状态；参考值与实测值分列；误差与容差可见；原始输入/输出可展开；错误时不展示任何“实测”数字；来源区和“这页没有证明什么”说明保留。不要把试件的 6 位显示截断用于后台判定。

## 10. 对照阶段 0 验收标准

| 验收点 | 本轮结果 | 证据 |
| --- | --- | --- |
| 可重现的 WASM 运行例子，精确依赖与数据库来源 | **满足（附来源限制）**：`npm ci`、构建与 `verify:feasibility` 可重跑；tarball、官方 tag、哈希、版本与来源均已记录；WASM 为第三方预编译、未独立重编的限制已披露 | 第 2–4 节、vendor README、`docs/evidence/` |
| 三类基准输入、输出、参考值可审查；误差满足目标或说明差异 | **满足**：A/B/C 全部通过（详见第 5 节）；完整原始表与诊断在 evidence JSON；差异有机制解释；未声称实验正确 | 第 5 节、`feasibility-browser-evidence.json`、试件 UI |
| 新增文件在当前工作区；无密钥、真实个人数据、隐藏遥测 | **满足**：第三方资产隔离在 `web/public/third_party/phreeqc/`；无外部请求（浏览器检查）；待提交前再做一次敏感信息/差异复核 | 第 4、7 节；提交差异复核记录 |
| 不因编译通过声称化学正确；不把近似结果标为已核验 | **满足**：页面/文档区分实测、独立参考、容差通过与实验标定；明确列出未验证项 | 第 5、8 节；试件“这页没有证明什么”说明 |
| 原有实验台仍可打开 | **满足**：`labSmoke` 通过；21 项测试含原 15 项 | 第 7 节、`lab-still-open.png`、`lab.test.mjs` |

**阶段 0 结论：完成可行性验证，可有条件进入后续阶段。** 版本 0.4.0 记录的是“阶段 0 可行性验证完成”，不是“内核已可用于学生产品的定量结果”。在阶段 2 接入计算前，必须就第 8.3 节的供应/授权风险作出决定并补齐守恒审计与专业复核。

## 11. 证据索引与下一个里程碑

### 11.1 原始证据文件

| 文件 | 内容 |
| --- | --- |
| [`docs/evidence/feasibility-browser-evidence.json`](evidence/feasibility-browser-evidence.json) | 导出 schema `phreeqc-feasibility-evidence@1`：kernel/asset 哈希、三组完整定义、原始输入、原始 `SELECTED_OUTPUT`、总量/物种/SI/相、参考常数/模型/来源、误差目标、错误探针与恢复、耗时 |
| [`docs/evidence/feasibility-browser-verification.json`](evidence/feasibility-browser-verification.json) | 浏览器验证 schema `phreeqc-feasibility-browser-verification@1`：88 项检查、环境、网络、控制台、截图、错误态、回归冒烟、导出回读哈希 |
| [`docs/evidence/feasibility-browser-evidence.json` 的导出时间](evidence/feasibility-browser-evidence.json) | `2026-12-17T11:21:01.771Z`；对应验证 `verifiedAt 2026-12-17T11:21:10.170Z` |
| [`docs/evidence/browser-verify.log`](evidence/browser-verify.log) | 浏览器验证逐项日志与结果 |
| [`docs/evidence/unit-test.log`](evidence/unit-test.log) | `npm test` 原始输出（21 项通过） |
| [`docs/evidence/lint.log`](evidence/lint.log) | `npm run lint` 原始输出（0 error、101 warning） |
| [`docs/evidence/build.log`](evidence/build.log) | `npm run build` 原始输出（830 ms） |
| 截图 | `feasibility-desktop.png`、`feasibility-detail.png`、`feasibility-mobile.png`、`feasibility-error-state.png`、`lab-still-open.png`（均位于 `docs/evidence/`） |

### 11.2 修改/新增位置索引

- 试件页面与逻辑：`web/feasibility.html`、`web/src/feasibility/`（`App.tsx`、`feasibility.css`、`main.tsx`、`worker.ts`、`engine.ts`、`benchmarks.ts`、`contracts.ts`、`phreeqcTypes.ts`、`evidence.ts`、`format.ts`、`useFeasibility.ts`）
- 测试与脚本：`web/tests/feasibility.test.mjs`、`web/scripts/verify-feasibility-browser.mjs`
- 隔离资产与许可：`web/public/third_party/phreeqc/`、`web/public/THIRD_PARTY_NOTICES.txt`
- 工程配置：`web/vite.config.ts`、`web/package.json`、`web/package-lock.json`
- 本文件、`开发状态.md`、`README.md`、`CHANGELOG.md`、`VERSION`

### 11.3 下一个里程碑

按开发计划，建议下一里程碑为 **阶段 1「项目骨架与化学数据层」**：在现有 React/TS/Vite 工程和 v0.3.0 实验台上，定义带单位/来源/条件的试剂、物种、实验、操作与结果数据接口，建立来源与许可登记，并梳理课程实验清单。**在阶段 2 接入计算前**，阶段 0 留下的高优先事项是：从官方 `v3.8.6` 源码完成可记录的 WASM 构建并对照预编译产物；复核 `phreeqc.dat` 第三方数据权利；补充原生内核交叉验证与化学专业复核。未关闭前，不把 PHREEQC 定量结果接入学生可见的实验台，也不将预编译产物称为官方构建或已独立核验内核。
