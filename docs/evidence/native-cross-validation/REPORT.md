# 原生 PHREEQC 交叉验证报告（2026-12-18）

本报告所有实验产物在 `D:\chem-stage\native-cv-2026-12-18\`，未修改仓库任何文件。
阶段 0 基准输入/参考值来源：`web/src/feasibility/benchmarks.ts` 与 `docs/evidence/feasibility-browser-evidence.json`（SHA256 `78DFC61B19668BA15A5EF1C7D05C94CC01E1240D933A14C3268F25981FE0DF51`）；WASM 参考产物（npm `phreeqc@0.1.0-alpha.1` 预编译）SHA256 `F942966FAFBB8DCDD73D65995CA2062D1D0E4A2436E187E859FCDA8C5CC3EC0B`，自报引擎 `3.8.6-17100`。

## 1. 结论

1. **同版本（3.8.6 源码）原生对照成功**，三组基准全部落在阶段 0 容差内（pH 绝对差 ≤ 0.1；物质的量相对差 ≤ 5%）：
   - A：pH 差 `3.36e-13`；B：pH 差 `1.40e-11`，Barite 沉淀差 `3.7e-16 mol`；C：pH 差 `6.89e-9`，CO2(g) 差 `4.88e-10 mol`（相对 `8.84e-9`）。
   - C 的 `pe` 差 0.0611、`pressure` 差 `2.88e-6 atm`，不属于阶段 0 验收量；成因见 §4。
2. 额外对照：手头原生 3.8.8 与本次自建原生 3.8.6 在全部 55 个提取列上**逐位相同**（maxAbsDiff=0）。
3. 原生版本考证见 §2、§3。**3.8.8 原生 exe 不是本次主要对照对象**；主要对照使用按官方 tag 新建的 3.8.6 原生 exe。

## 2. 现有 `build-native\phreeqc.exe` 的考证

- 路径 `D:\chem-stage\build-native\phreeqc.exe`，2,825,728 B，SHA256 `A71C9AB91BD3DED0CA7377B4B4DDB58E11EDEAE394B8F2FB919C4FDD0E870521`；构建时间 2026-12-17 18:26。
- 构建方法：`D:\chem-stage\build-native\build.log` 显示用 `zig c++ -target x86_64-windows-gnu -O2 -std=c++11 -DDOS -D_CONSOLE ...` 编译；结合目录命名与源码树，来源为 `D:\chem-stage\phreeqc-3.8.8-17347\src`（USGS 官方 3.8.8-17347 源）。`native-vs-wasm-comparison.json` 中记录其自报版本为 3.8.8-17347（来自该次运行）。
- 该 exe 无法证明是 3.8.6，因此另取官方 3.8.6 源码构建同版本原生 exe 作为主对照。

## 3. 同版本原生 3.8.6 的获取与构建

- 源码：GitHub `phreeqc-dev/iphreeqc` tag `v3.8.6` = commit `47ce8e0adbad8f9dc67a9d977c339a611ba753eb`（官方 release 说明 "Version 3.8.6: January 7, 2025"）；归档 `D:\chem-stage\wasm-build-2026-12-18\downloads\iphreeqc-v3.8.6-codeload.tar.gz`，22,157,161 B，SHA256 `5813C9FB283FD09374C836D0C37F1C2914E4A600600658D3622AF00EDBF72202`；解压到 `D:\chem-stage\phreeqc-3.8.6-src\iphreeqc-3.8.6`。
- 重要说明：tag 树是发布前源码，`src/phreeqcpp/class_main.cpp` 中版本/日期为 `@VERSION@`/`@VER_DATE@` 占位（发布 tarball 构建时才替换），所以原生输出不显示 `3.8.6-17100` 横幅；版本依据是 tag/commit 与 release 说明。同树 `configure.ac`（AC_INIT 3.7.6-16410）与 `CMakeLists.txt`（VERSION 3.6.3）版本号陈旧，进一步证明它不是生成的发行树。GitHub release 资产 `phreeqc-3.8.6-17100.tar.gz` 下载超时（curl 28，0 字节），未取得。
- 构建：Zig 0.13.0 `zig c++ -target x86_64-windows-gnu -O2 -std=c++11 -DDOS -D_CONSOLE`，源文件清单 `D:\chem-stage\wasm-build-2026-12-18\src-build\sources-3.8.6.rsp`（81 个文件，iphreeqc `src` + `src/phreeqcpp`），构建日志 `build-3.8.6\build.log`，耗时 575 s，exit 0。
- 产物：`build-3.8.6\phreeqc-3.8.6.exe`，2,829,312 B，SHA256 `30E3C532A811AD82CCBABE1D49D22556D79023C1DE9888DC554E9CFD09DCB117`。
- 数据库：`database\phreeqc.dat`，53,211 B，SHA256 `59373961D648DFBF68A40744060C1D64F57ECBEC98F4F5FB89F3A1B4213CCD10`，与仓库 `web/public/third_party/phreeqc/database/phreeqc.dat` 及 tag v3.8.6 `database/phreeqc.dat` 同一文件。原生与 WASM 都用同一份 v3.8.6 数据库。

## 4. 运行与同口径提取

- 输入：`inputs\A_acid_base.pqi`、`B_barite.pqi`、`C_carbonate_gas.pqi` 逐字复现阶段 0 三组输入（SHA256 分别 `2666DE3E…974C`、`06D37893…52DE`、`3DA3BDFB…9E01`，全值见 JSON）；`inputs-hp\` 仅在 `SELECTED_OUTPUT 1` 首行加 `-high_precision true`，化学关键字与数值不变。
- 默认精度运行精确输入：`outputs-386\<A|B|C>\A.out|B.out|C.out` 为 PHREEQC 完整输出，`selected.out` 为 SELECTED_OUTPUT 的最终表，`run.log` 为运行日志；`outputs-386-hp\` 为高精度变体。WASM 参考值来自 `feasibility-browser-evidence.json` 导出的双精度数值。
- 为什么需要 hp 变体：默认输出只有约 5–6 位有效数字（如 pH 5.66604），不足以显示与 WASM 的浮点级差异。源码 `read.cpp:5146-5158`（3.8.8 树同位置）显示 `-high_precision true` 同时把 `convergence_tolerance` 收紧到 1e-12，因此 hp 是"更严收敛 + 全精度打印"的变体；精确输入默认运行单独保留，默认打印值四舍五入后与 hp 一致（A、B 全部一致；C 的 pe 不一致，见下）。
- 对比脚本：`scripts\compare-native386-wasm.mjs`（输出 `native386-vs-wasm-comparison.json`）、`compare-native-versions.mjs`（输出 `native386-vs-native388-comparison.json`）、`compare-native-wasm.mjs`（3.8.8 对照 `native-vs-wasm-comparison.json`）。

## 5. 数值对照（原生 3.8.6 hp vs 预编译 WASM 参考）

| 基准 | 量 | 原生 3.8.6（hp） | WASM 3.8.6 预编译 | 绝对差 | 相对差 | 判定 |
|---|---|---|---|---|---|---|
| A | pH | 5.666039682805 | 5.666039682804664 | 3.36e-13 | 5.9e-14 | 通过 |
| A | m(NH4+) | 0.009997636335987 | 0.009997636335986987 | 1.2e-17 | 1.2e-15 | — |
| A | m(NH3) | 2.363664013024e-6 | 2.3636640130239695e-6 | 3.0e-20 | 1.3e-14 | — |
| B | pH | 6.966661048108 | 6.966661048121973 | 1.40e-11 | 2.0e-12 | 通过 |
| B | Barite 沉淀 (mol) | 0.004980954354214 | 0.00498095435421363 | 3.7e-16 | 7.4e-14 | 通过（相对 7.4e-14 ≪ 5%） |
| B | m(Ba+2) | 1.897400280987e-5 | 1.8974002809870756e-5 | 7.6e-19 | 4.0e-14 | — |
| B | SI(Barite) | 0 | 0 | 0 | 0 | — |
| C | pH | 3.832342378487 | 3.8323423715990566 | 6.89e-9 | 1.8e-9 | 通过 |
| C | CO2(g) (mol) | 0.05518591022723 | 0.055185909739518785 | 4.88e-10 | 8.84e-9 | 通过（相对 8.8e-9 ≪ 5%） |
| C | m(CO2) | 0.04455881011207 | 0.044558811511677586 | 1.40e-9 | 3.1e-8 | — |
| C | SI(CO2(g)) | 0.123918892046 | 0.12391890218222201 | 1.01e-8 | 8.2e-8 | — |
| C | pressure (atm) | 1.340129904119 | 1.3401270248517982 | 2.88e-6 | 2.1e-6 | 非验收量 |
| C | pe | 1.560680941269 | 1.621789045903676 | 0.0611 | 3.77% | 非验收量 |

- A、B 的 pe 差分别为 0 与 `8.68e-5`；C 的 pe 差 0.0611。pe 不在阶段 0 验收量中；C 的 pe 还依赖氧化还原平衡细节/收敛路径（原生默认精度运行本身给出 1.62101，hp 给出 1.56068，两种原生运行之间就不一致；WASM 1.621789 与原生默认 1.62101 同侧）。pH、CO2 摩尔数、物种浓度、SI 一致到 1e-8 或更好。
- 更严格的默认运行（精确阶段 0 输入，`outputs-386` 默认打印值）：A pH 5.66604、B pH 6.96666、Barite 4.9810e-3、C pH 3.83234、CO2(g) 5.5186e-2，与 WASM 的舍入一致。`native386-vs-wasm-comparison.json` 的 `defaultVsTighterConvergenceRun` 中除 C 的 pe 外全部 consistent。
- 全部比对明细（55+ 列、各量绝对/相对差、容差判定）见 `native386-vs-wasm-comparison.json`（`allWithinStage0Tolerance: true`）。

## 6. 原生 3.8.6 vs 原生 3.8.8

`native386-vs-native388-comparison.json`：三组基准所有提取列（A 14 列、B 20 列、C 21 列）maxAbsDiff=0、maxRelDiff=0。说明这两个相邻版本在本基准集上数值无差异；3.8.8 原生对 WASM 的对照见 `native-vs-wasm-comparison.json`（结论与 3.8.6 相同量级）。

## 7. 证据清单（绝对路径）

- 输入：`D:\chem-stage\native-cv-2026-12-18\inputs\`（及 `inputs-hp\`）
- 原生 3.8.6 输出：`D:\chem-stage\native-cv-2026-12-18\outputs-386\{A,B,C}\{A,B,C}.out`、`selected.out`、`run.log`；hp：`outputs-386-hp\`
- 原生 3.8.8 输出：`D:\chem-stage\native-cv-2026-12-18\outputs-default\`、`outputs-hp\`
- 对比：`D:\chem-stage\native-cv-2026-12-18\native386-vs-wasm-comparison.json`、`native-vs-wasm-comparison.json`、`native386-vs-native388-comparison.json`
- 原生 exe：`D:\chem-stage\native-cv-2026-12-18\build-3.8.6\phreeqc-3.8.6.exe`（SHA256 30E3C532…C117）；`D:\chem-stage\build-native\phreeqc.exe`（SHA256 A71C9AB9…0521）
- 数据库：`D:\chem-stage\native-cv-2026-12-18\database\phreeqc.dat`
- 脚本：`D:\chem-stage\native-cv-2026-12-18\scripts\`
- 构建日志：`D:\chem-stage\native-cv-2026-12-18\build-3.8.6\build.log`；WASM 构建日志：`D:\chem-stage\wasm-build-2026-12-18\build-emscripten.log`
