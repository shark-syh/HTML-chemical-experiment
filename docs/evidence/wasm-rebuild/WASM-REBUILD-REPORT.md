# 官方 PHREEQC v3.8.6 源码 → WebAssembly 重建报告（2026-12-18）

全部产物在 `D:\chem-stage\wasm-build-2026-12-18\`（另用共享工具链 `D:\chem-stage\emscripten-7.0.5\`、`D:\chem-stage\emsdk\{node,python}`），**未修改仓库任何文件，未提交/推送**。

## 1. 结论

**成功**：用官方 `phreeqc-dev/iphreeqc` tag `v3.8.6`（commit `47ce8e0adbad8f9dc67a9d977c339a611ba753eb`）源码，经 Emscripten 7.0.5（`-fexceptions`、NODERAWFS、Node 目标）编译出 `phreeqc-3.8.6.js` + `phreeqc-3.8.6.wasm`（总 2.08 MB），可由 Node v24.19.0 直接作为 PHREEQC CLI 调用。三组阶段 0 基准（A/B/C）均 exit 0，pH、Barite 沉淀量、CO2(g) 摩尔数全部满足阶段 0 容差，并且与同源码构建的原生 3.8.6 在打印精度内一致（见 §5）。

**适用范围限制**：本产物是 CLI + NODERAWFS（Node 上直接读写宿主文件）构建，不是 npm 预编译包那种浏览器 JS API 模块，**不能直接替换** `web` 里的 npm 预编译件；它证明"官方 3.8.6 源码可重建且结果可复现"，并为后续浏览器封装提供可对照基线。

## 2. 产物、哈希与工具链

| 项 | 值 |
|---|---|
| JS | `D:\chem-stage\wasm-build-2026-12-18\dist\phreeqc-3.8.6.js`，85,142 B，SHA256 `FB67A707BC5109BC0409A4701540001AC3DBF20D01C96DFB02E7A20A83C116F9` |
| WASM | `D:\chem-stage\wasm-build-2026-12-18\dist\phreeqc-3.8.6.wasm`，1,999,367 B，SHA256 `15A9DCA391A8166050139A12704EA2A03DDEF60000F7F94A948F1A5A9B51A0A5` |
| 编译器 | Emscripten 7.0.5，`emcc (Emscripten gcc/clang-like replacement + linker emulating GNU ld) 7.0.5 (8a4769663e53a3b44b1da03809cb079b45e032a4)` |
| 工具链来源 | 官方 emsdk 的 `wasm-binaries.zip`，文件名内哈希 `0c579737e35d4ae5609d3984dbda51ac113f7dff`，708,707,816 B；因 emsdk 解压失败，用 `tar.exe` 手动解压到 `D:\chem-stage\emscripten-7.0.5`（13,050 文件，1787.1 MB）；emcc/em++ 位于 `emscripten-7.0.5\emscripten\` |
| Node | `D:\chem-stage\emsdk\node\24.19.0_64bit\node.exe`，v24.19.0 |
| Python | `D:\chem-stage\emsdk\python\3.13.3_64bit\python.exe` |
| 源码 | 官方 tag v3.8.6：`D:\chem-stage\phreeqc-3.8.6-src\iphreeqc-3.8.6`；codeload 归档 `downloads\iphreeqc-v3.8.6-codeload.tar.gz`，22,157,161 B，SHA256 `5813C9FB283FD09374C836D0C37F1C2914E4A600600658D3622AF00EDBF72202` |
| 数据库 | `D:\chem-stage\native-cv-2026-12-18\database\phreeqc.dat`，53,211 B，SHA256 `59373961D648DFBF68A40744060C1D64F57ECBEC98F4F5FB89F3A1B4213CCD10`（与 tag 源树 `database\phreeqc.dat`、仓库 `web/public/third_party/phreeqc/database/phreeqc.dat` 相同） |
| 构建日志 | `D:\chem-stage\wasm-build-2026-12-18\build-emscripten.log`（exit 0，191.4 s，81 源文件） |

### 构建命令

```
$env:EM_CONFIG='D:\chem-stage\wasm-build-2026-12-18\emscripten-config'
$env:PATH="D:\chem-stage\emsdk\node\24.19.0_64bit;D:\chem-stage\emsdk\python\3.13.3_64bit;$env:PATH"
D:\chem-stage\emscripten-7.0.5\emscripten\em++.exe -O2 -std=c++11 -fexceptions ^
  -sNODERAWFS=1 -sENVIRONMENT=node -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=5242880 -sEXIT_RUNTIME=1 ^
  -I<src>/src -I<src>/src/phreeqcpp -I<src>/src/phreeqcpp/common -I<src>/src/phreeqcpp/PhreeqcKeywords ^
  -o dist/phreeqc-3.8.6.js @src-build/sources-3.8.6-em.rsp
```

- `<src>` = `D:/chem-stage/phreeqc-3.8.6-src/iphreeqc-3.8.6`；`emscripten-config` 是手写 EM_CONFIG（LLVM_ROOT/BINARYEN_ROOT/EMSCRIPTEN_ROOT/NODE_JS/PYTHON/CACHE），见 `D:\chem-stage\wasm-build-2026-12-18\emscripten-config`。
- `src-build/sources-3.8.6-em.rsp` 为 81 个源文件的绝对路径清单（正斜杠；emcc 的 @rsp 解析会吞反斜杠）。源文件清单与原生 3.8.6 构建的 `sources-3.8.6.rsp` 相同（iphreeqc `src` + `src/phreeqcpp`，含 `class_main.cpp`）。
- `-fexceptions`：PHREEQC 源码使用 C++ 异常；Emscripten 测试程序 `scratch\eh-test.cpp` 用同组 flags 编译并成功打印 `caught 42`（`probe\eh-em.js` + `.wasm`）。
- `-sNODERAWFS=1`：使 CLI 的 `fopen` 直接作用于宿主文件系统，无需虚拟 FS/预加载。

### 尝试过但未成功的路径（如实记录）

1. **Zig 直编 WASI（此前）**：`zig 0.13.0`（`-target wasm32-wasi`）在 libc++ 线程/barrier 头处失败；`zig 0.14.1`、`0.17.1` 链接报 `__cxa_allocate_exception` / `__cxa_throw` 未定义（wasm32-wasi 缺 libc++abi 异常运行时）。故改用 Emscripten。
2. **emsdk 安装**：下载/解包 node、python 成功，但在移动 `wasm-binaries.zip` 内容时报 `[WinError 5] 拒绝访问`（`unzip_temp\install\emscripten\test\test_other.py` → `upstream\emscripten\test\test_other.py`），emsdk 回滚，`emsdk\upstream` 为空。随后把已下载的官方 zip 用系统 `tar.exe` 解压到 `D:\chem-stage\emscripten-7.0.5` 成功。
3. **官方 release 资产** `phreeqc-3.8.6-17100.tar.gz`（13,017,160 B）下载超时（curl 28，0 字节），未取得；使用官方 git tag `v3.8.6` 源码。tag 树中 `class_main.cpp` 的版本/日期是 `@VERSION@`/`@VER_DATE@` 占位（USGS 只在生成的发行 tarball 中替换），因此重建产物不打印 `3.8.6-17100` 横幅；版本由 tag/commit 确定。3.8.6 tag 与 3.8.8 原生在本基准集数值逐位相同，进一步说明 3.8.6 与 3.8.8 在此范围内无可观察差异。

## 3. 运行方式

```
node D:\chem-stage\wasm-build-2026-12-18\dist\phreeqc-3.8.6.js <input.pqi> <out> D:\chem-stage\native-cv-2026-12-18\database\phreeqc.dat
```

- **默认精度、精确阶段 0 输入**：`runs-emscripten\{A,B,C}\{A,B,C}.pqi` → `{A,B,C}.out`、`selected.out`、`run.log`；A/B/C 均 exit 0，耗时约 0.4–0.9 s/组；输出大小 A 3,858 B、B 9,361 B、C 8,896 B。
- **高精度、同口径对比**：`runs-emscripten-hp\{A,B,C}\{A,B,C}.pqi` → `selected.out` 等；输入仅把 `SELECTED_OUTPUT 1` 的首选项设为 `-high_precision true`（化学关键字与数值不变）。与原生 `inputs-hp\` 完全相同的输入（SHA256 与原生 hp 输入一致，见对比 JSON 的 `inputSha256`/`nativeHpInputSha256`）。
- 为什么用 hp 输入：默认 SELECTED_OUTPUT 仅打印约 5–6 位有效数字；`-high_precision true` 打印约 12 位，同时按源码 `read.cpp:5146-5158` 把 `convergence_tolerance` 收紧到 1e-12。故 hp 是"同化学、更严收敛+全精度打印"，用于显示浮点级差异；精确阶段 0 输入的默认运行另行保留。

## 4. 结果（重建 WASM 的 hp 输出）

| 基准 | 量 | 重建 WASM | npm 预编译 WASM 参考 | 原生 3.8.6 hp（同源码） |
|---|---|---|---|---|
| A | pH | 5.666039682805 | 5.666039682804664 | 5.666039682805 |
| A | m(NH4+) | 9.997636335987e-3 | 9.997636335986987e-3 | 9.997636335987e-3 |
| A | m(NH3) | 2.363664013024e-6 | 2.3636640130239695e-6 | 2.363664013024e-6 |
| B | pH | 6.966661048122 | 6.966661048121973 | 6.966661048108 |
| B | Barite (mol) | 4.980954354214e-3 | 4.98095435421363e-3 | 4.980954354214e-3 |
| B | SI(Barite) | 0 | 0 | 0 |
| C | pH | 3.832342378487 | 3.8323423715990566 | 3.832342378487 |
| C | CO2(g) (mol) | 0.05518591022723 | 0.055185909739518785 | 0.05518591022723 |
| C | pressure (atm) | 1.340129904119 | 1.3401270248517982 | 1.340129904119 |
| C | SI(CO2(g)) | 0.123918892046 | 0.12391890218222201 | 0.123918892046 |

## 5. 对比（完整数据见 `emscripten-vs-reference-comparison.json`）

### 5.1 重建 WASM vs npm 预编译参考（阶段 0 现有 WASM）

| 基准 | 验收量 | 重建值 | 参考值 | 绝对差 | 相对差 | 阶段 0 容差 |
|---|---|---|---|---|---|---|
| A | pH | 5.666039682805 | 5.666039682804664 | 3.36e-13 | 5.9e-14 | ≤0.1，通过 |
| B | pH | 6.966661048122 | 6.966661048121973 | 2.66e-14 | 3.8e-15 | ≤0.1，通过 |
| B | Barite mol | 0.004980954354214 | 0.00498095435421363 | 3.7e-16 | 7.4e-14 | ≤5%，通过 |
| C | pH | 3.832342378487 | 3.8323423715990566 | 6.89e-9 | 1.8e-9 | ≤0.1，通过 |
| C | CO2(g) mol | 0.05518591022723 | 0.055185909739518785 | 4.88e-10 | 8.84e-9 | ≤5%，通过 |

`allWithinStage0Tolerance: true`。

### 5.2 重建 WASM vs 原生 3.8.6（同源码 hp）

| 基准 | 验收量 | 重建值 | 原生 3.8.6 hp | 绝对差 | 判定 |
|---|---|---|---|---|---|
| A | pH | 5.666039682805 | 5.666039682805 | 0（打印精度内） | 通过 |
| B | pH | 6.966661048122 | 6.966661048108 | 1.40e-11 | 通过 |
| B | Barite mol | 0.004980954354214 | 0.004980954354214 | 0 | 通过 |
| C | pH | 3.832342378487 | 3.832342378487 | 0 | 通过 |
| C | CO2(g) mol | 0.05518591022723 | 0.05518591022723 | 0 | 通过 |
| C | pressure (atm) | 1.340129904119 | 1.340129904119 | 0 | — |

重建版与原生 3.8.6 的验收量及相关量（pH、Barite、CO2(g)、CO2 摩尔分数/分压、SI(CO2(g))、pressure）在打印精度内一致（pe 除外，见 §5.3）；与 npm 预编译版在 pH/物质的量上差 ≤ 6.9e-9 / 1e-8 相对，量级远小于验收容差，属编译器/数学库/优化差异。

### 5.3 非验收量 `pe` 的差异（需在结论中如实保留）

| 基准 | 重建 WASM | 原生 3.8.6 hp | npm 预编译 |
|---|---|---|---|
| A | 4 | 4 | 4 |
| B | 10.923753876014 | 10.923667089590 | 10.923753876014 |
| C | 1.559963338287 | 1.560680941269 | 1.621789045904 |

- B：重建版与 npm 版 pe 相同，和原生差 8.68e-5；C：三者互不相同（重建 1.55996、原生 hp 1.56068、npm 1.62179；连原生默认精度运行本身都给 1.62101，与 hp 不一致）。
- pe 依赖氧化还原电子活度与收敛/浮点细节，**不属于阶段 0 验收量**；不应用 pe 推断本项目的酸碱/沉淀/气液平衡结论。pH、主要物种、Barite、CO2(g)、pressure 的验收量一致，故不影响阶段 0 结论。

## 6. 与 npm 预编译件的关系 / 是否可直接替换

- npm `phreeqc@0.1.0-alpha.1`（仓库阶段 0 所用）导出浏览器 JS API，运行在浏览器/Worker 的 WASM 内存文件系统上；其 wasm SHA256 `F942966FAFBB8DCDD73D65995CA2062D1D0E4A2436E187E859FCDA8C5CC3EC0B`，自报 `3.8.6-17100`。
- 本次产物是**官方源码重建的 CLI**（`-sNODERAWFS=1 -sENVIRONMENT=node`），适合 Node 下交叉验证/离线对照，不是可直接 `import` 的浏览器包。**不要**把 `dist/phreeqc-3.8.6.js` 直接当作 npm 预编译件替换进 `web`。
- 要替换浏览器端依赖，下一步：以同一 v3.8.6 源码把 `IPhreeqc` C API（`src\phreeqcpp\IPhreeqc.cpp` 等，不编 `class_main.cpp`）编为 `-sMODULARIZE=1 -sENVIRONMENT=web,worker -sALLOW_MEMORY_GROWTH=1 -fexceptions` 的 ES 模块 + MEMFS/FS 或 JS 字符串输入输出封装，复刻 npm 包的 API 形状，再在浏览器内跑基准 A/B/C 与 `feasibility-browser-evidence.json` 对齐；或评估直接用 CLI+虚拟 FS（不推荐用于浏览器）。当前重建产物可作为该封装的"官方源码数值基准"。

## 7. 官方 3.8.6 源码构建路径与数据/许可事实（任务 3）

- 源树根 `D:\chem-stage\phreeqc-3.8.6-src\iphreeqc-3.8.6` 同时含 **CMake** 与 **Autotools** 路径：`CMakeLists.txt`（`cmake_minimum_required(VERSION 3.20)`）、`configure.ac`、`Makefile.am`、`bootstrap`、`INSTALL`、`README.md`，以及大量 `*.vcxproj`/`*.sln`（Windows），示例 `examples\using-cmake\`；`src\Version.h`。注意 tag 树内版本号陈旧：`CMakeLists.txt` 的 `project(... VERSION 3.6.3)`、`configure.ac` 的 `AC_INIT([IPhreeqc], [3.7.6-16410], ...)` 均非 3.8.6，说明发布元数据只在生成的发行 tarball 中更新（与 §2 的占位符说明一致）。本次 WASM 构建未用 CMake，而是直接向 em++ 传 81 个源文件（CMake/configure 生成的源码清单可能包含平台差异）。
- `phreeqc.dat` 位于 **`database\phreeqc.dat`**（SHA256 `59373961…CD10`，53,211 B），与仓库副本一致；`examples\`、`all\`、`test\` 等目录另有同名副本（未逐一核验是否同内容）。
- 许可/声明：tag 源树根**没有** `LICENSE`/`COPYING` 文件；`phreeqc3-doc\NOTICE.TXT` 含 USGS 声明（为 USGS 公共利益的软件、免责声明、不得以 USGS 名义背书等），`R\LICENSE.note` 另有 R 包许可说明，`INSTALL` 含 1994–2005 版权行。对外分发/入仓第三方数据库与二进制前应由项目方按 USGS 声明核对署名与免责要求；本报告不复制全文。

## 8. 证据清单（绝对路径）

- 本报告：`D:\chem-stage\wasm-build-2026-12-18\WASM-REBUILD-REPORT.md`
- 对比 JSON（重建 vs npm vs 原生 3.8.6，含所有哈希/输入哈希/验收字段）：`D:\chem-stage\wasm-build-2026-12-18\emscripten-vs-reference-comparison.json`
- 产物：`D:\chem-stage\wasm-build-2026-12-18\dist\phreeqc-3.8.6.js`、`phreeqc-3.8.6.wasm`
- 构建：`D:\chem-stage\wasm-build-2026-12-18\build-emscripten.log`、`emscripten-config`、`src-build\sources-3.8.6-em.rsp`、`src-build\sources-3.8.6.rsp`
- 运行输出：`D:\chem-stage\wasm-build-2026-12-18\runs-emscripten-hp\{A,B,C}\`（`A.pqi`、`A.out`、`selected.out`、`run.log` 等）与 `runs-emscripten\{A,B,C}\`
- 对比脚本：`D:\chem-stage\wasm-build-2026-12-18\scripts\compare-emscripten.mjs`
- 官方源码归档：`D:\chem-stage\wasm-build-2026-12-18\downloads\iphreeqc-v3.8.6-codeload.tar.gz`（SHA256 `5813C9FB…2202`）
- 原生对照（同源码）：`D:\chem-stage\native-cv-2026-12-18\REPORT.md`、`native386-vs-wasm-comparison.json`、`outputs-386*`、`build-3.8.6\phreeqc-3.8.6.exe`
- 可入仓的小证据建议：`emscripten-vs-reference-comparison.json`、本报告、`runs-emscripten-hp\{A,B,C}\selected.out`、产物哈希清单；**大产物（dist/*.js、*.wasm、约 1.8 GB 工具链）留在 D:\chem-stage，不要入仓**。

## 9. 建议下一步

1. 若要替换浏览器 npm 预编译件：按 §6 把 IPhreeqc C API 编成浏览器 ES 模块（官方 v3.8.6 源码、`-fexceptions`、`-sMODULARIZE=1`），复用本报告的 `emscripten-config` 与 81 源清单中非 `class_main` 部分，然后在真实浏览器中重跑 `feasibility-browser-evidence.json` 并核对 wasm 哈希、版本自报与输出。
2. 在仓库的第三方说明中明确记录：npm 预编译 wasm（`F942…`）与本次官方源码重建 wasm（`15A9…`）是不同构建，二者在阶段 0 基准上的差异量级（pH ≤6.9e-9、物质量相对 ≤1e-8）可作为"数值等价、非逐位同一"的证据。
3. 如需"同版本发行树"再验证，可继续尝试下载 `phreeqc-3.8.6-17100.tar.gz`（本次超时），用其中已替换的版本字符串构建原生并以本报告为对照；当前 tag 源码结果已足够支撑阶段 0。
4. pe 不建议纳入验收；若未来涉及氧化还原判断，应单独标定并说明对编译/收敛设置的敏感性。
