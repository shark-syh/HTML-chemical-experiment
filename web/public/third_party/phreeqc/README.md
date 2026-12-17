# PHREEQC 第三方资产（阶段 0 试件）

本目录只存放阶段 0 可行性试件使用的 PHREEQC 资产，与实验台业务代码分开。浏览器从本站
`/third_party/phreeqc/` 读取，不经过 CDN、代理或遥测。**这里没有从源码编译或修改上游文件**；
所有文件都是原样复制，只有两件许可证文件为了辨认来源而改了文件名。

- 访问与核对日期：2026-12-17。
- 使用位置：`web/src/feasibility/worker.ts`（Worker）、`web/feasibility.html`（试件页）。
- 详细论证、兼容性和限制：[`docs/PHREEQC_FEASIBILITY.md`](../../../../docs/PHREEQC_FEASIBILITY.md)。

## 文件、校验值与来源

| 文件 | 字节 | SHA-256 | 来源 | 许可 / 条件 |
| --- | ---: | --- | --- | --- |
| `phreeqc.js` | 102,539 | `9A7A8DBBF0B5DC1E86FA352D49210FA8DFED111C167E842F62A949F433C91A63` | `phreeqc@0.1.0-alpha.1` npm 包内 `dist/esm/phreeqc.js` | 包声明 MIT；见 `LICENSE.npm-phreeqc.txt` |
| `phreeqc.wasm` | 1,757,887 | `F942966FAFBB8DCDD73D65995CA2062D1D0E4A2436E187E859FCDA8C5CC3EC0B` | 同一 npm 包内 `dist/esm/phreeqc.wasm` | 同上；第三方预编译 Emscripten 产物，非 USGS 官方 WASM |
| `phreeqc.dat` | 53,211 | `59373961D648DFBF68A40744060C1D64F57ECBEC98F4F5FB89F3A1B4213CCD10` | USGS `phreeqc-dev/iphreeqc` 标签 `v3.8.6` 的 `database/phreeqc.dat` | USGS 公有领域 + `NOTICE.txt` 条件；数据库内含各自文献引用 |
| `NOTICE.txt` | 2,706 | `F5C97C1C0FEA8C27096D3E7B298A627264A71683DC2DEBB374D07BAAEA168B34` | 与 npm 包内 `NOTICE`、官方 `v3.8.6/phreeqc3-doc/NOTICE.TXT` 逐字节一致 | USGS User Rights Notice；再分发须随附 |
| `LICENSE.npm-phreeqc.txt` | 1,068 | `6C6D34AC3BDD1EECE4883178371356E7CFC37729D303E9FFB4D9E88AC645EF95` | npm 包内 `LICENSE`（本目录改名以区分） | MIT，Copyright (c) 2025 Haohan Yang |
| `LICENSE.note` | 3,113 | `643DCCBCA0623DC6107D7A782E900D2B096564FBC44AEEF9FE33D13DE2512A34` | 官方 `v3.8.6/R/LICENSE.note` | CVODE/SUNDIALS 等文件的 BSD 风格声明 |
| `README.IPhreeqc.TXT` | 16,154 | `64F522423653E76AC89E3792A61F42B07B523395B947E1057C8E3E004C23E109` | 官方 `v3.8.6/phreeqc3-doc/README.IPhreeqc.TXT` | USGS 文档；说明 IPhreeqc 的编译与使用 |

## 上游定位

- PHREEQC 仓库：<https://github.com/phreeqc-dev/iphreeqc>（原 `usgs-coupled` 组织，现由 `phreeqc-dev` 维护）。
- 标签 `v3.8.6` 指向提交 `47ce8e0adbad8f9dc67a9d977c339a611ba753eb`；GitHub release `v3.8.6` 发布于 `2025-01-08T01:42:18Z`，资产为 `iphreeqc-3.8.6-17100.tar.gz` 等。
- USGS 官方下载页与发布说明当前可核到的版本为 **3.8.6-17100**（发布说明日期 2025-01-07）：
  <https://water.usgs.gov/water-resources/software/PHREEQC/>、
  <https://water.usgs.gov/water-resources/software/PHREEQC/Phreeqc_ReleaseNotes.txt>。
- GitHub 上另有 `v3.8.8`（2025-09-12 发布，`iphreeqc-3.8.8-17347.tar.gz`）。**本试件没有使用 3.8.8**：所用预编译 WASM 自报 `3.8.6-17100`，数据库按同一版本选取。
- 数据库与三份官方文本的原始地址（均于 2026-12-17 实际请求 HTTP 200，且与表内哈希一致）：
  - <https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/database/phreeqc.dat>
  - <https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/phreeqc3-doc/NOTICE.TXT>
  - <https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/R/LICENSE.note>
  - <https://raw.githubusercontent.com/phreeqc-dev/iphreeqc/v3.8.6/phreeqc3-doc/README.IPhreeqc.TXT>

## npm 预编译内核的来源记录

- 包：`phreeqc@0.1.0-alpha.1`，描述 “Phreeqc bindings in JavaScript”，作者 Haohan Yang，包声明 `MIT`；包内 `package.json` 没有 `repository` 字段。
- 官方 registry 元数据：<https://registry.npmjs.org/phreeqc/0.1.0-alpha.1>。
- 取得方式：本轮经由 npm 镜像取得 tarball；2026-12-17 又从 `https://registry.npmjs.org/phreeqc/-/phreeqc-0.1.0-alpha.1.tgz` 重新下载并复核：
  - 2,184,878 字节；SHA-256 `40CD36BA09ADC865800E7D80D5913C4C50E36FA8786C6FA227581293414299F2`；
  - SHA-1 `2f402a106bfd412c4510d7677cb1c0065f25f0c5`，SHA-512 integrity `sha512-0wY1EY/Gyl2Acg+/2TSujs+GqTuc8rLzGzSEvdZwMTUz7Wn/7r1gfQxxf9Pwnnp2dwoT4ple+NMsHK2AfCYRvQ==`，与 registry 元数据一致；
  - 解包后 `dist/esm/phreeqc.js`、`dist/esm/phreeqc.wasm` 的 SHA-256 与本目录文件一致。
- 该 npm 包的 `dist/phreeqc.bundle.js` 没有纳入本目录；只复制了实际用到的 ES module glue 与 WASM、两份许可证/notice 文本。
- **未证实的部分**：WASM 自报版本字符串 `3.8.6-17100` 与本轮挑选的数据库版本相符，但它是第三方预构建产物；本轮没有从官方源码独立重编，也没有证据证明该二进制的每个字节都对应官方 tag。不得把“自报版本”写成“官方 WASM 发布”或“逐字节可复现”。

## 许可要点

- USGS `NOTICE.txt`：可免费使用、复制、修改、分发，但再分发须让接收方得到通知和原始分发获取方式；修改后分发须明确标注修改、修改者与日期；不得暗示 USGS 背书；须适当致谢；无担保、无支持义务。USGS 在 `v3.8.8` 与 `master` 的 `msi/License.rtf` 写明 “This software is placed in the public domain and is not subject to copyright.”（`v3.8.6` 树不含 `msi/` 目录，该句不是从 v3.8.6 标签读到）。这是**美国公有领域 + NOTICE 条件**，不是 MIT/Apache/OSI 许可。
- npm 包只对包本身声明 MIT；它不能替 USGS 数据库或第三方汇编数据另行授权。`phreeqc.dat` 文件头列有汇编与文献来源；官方 `NOTICE` 提到报告内第三方版权材料需另行获权。本轮没有逐项清权，公开分发前需复核。
- 本文件不构成法律意见；原始文本随附在本目录，供复核。

## 消费位置与约束

- 资源由 `web/src/feasibility/worker.ts` 用相对本站根路径加载；`phreeqc.js` 是 ES module，Worker 以 `type: 'module'` 构建，动态 `import()` 后把已取得的 `wasmBinary` 传给 Emscripten 工厂。
- 不修改此目录的二进制；升级版本时必须同时更新哈希、`docs/PHREEQC_FEASIBILITY.md`、`docs/evidence/` 与测试。
- `web/tests/feasibility.test.mjs` 的 `vendor` 用例会核对上表全部文件的 SHA-256 与 WASM 内嵌版本字符串。
