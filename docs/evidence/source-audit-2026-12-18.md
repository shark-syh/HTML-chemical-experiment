# 来源与许可审计报告（v0.5.0 常数层）
日期：2026-12-18（Asia/Hong_Kong）｜审计人：source-audit（子代理）｜证据根目录：`D:\chem-stage\source-audit-2026-12-18\`

> 仓库写入声明：本审计**没有**修改 `C:\Users\hw\Desktop\化学` 下任何文件，也没有启动写入仓库的进程。全部抓取、脚本与笔记只写入 `D:\chem-stage\source-audit-2026-12-18\` 与系统 `%TEMP%`。审计期间 `git status` 出现的 `reagents.ts / sources.ts / contracts.ts / boundaries / tests / verify-data / _probe4 / _probe5` 改动与本代理无关，应来自其他并行代理。

## 0. 一页结论
1. **Appendix J 的 BaSO₄ = 2.3×10⁻⁸ 是可见表格里真实存在的值，且没有行错位**；Chemistry 2e、Atoms First 2e、Chemistry 1e 三版当前页及多个 OpenStax 衍生页都复制了该值。它比公认值（1.1×10⁻¹⁰）大约 209 倍（对应摩尔溶解度约 1.5×10⁻⁴ M 对 1.05×10⁻⁵ M），不是单位/定义差异。现有证据指向**错值**；OpenStax 是否已把它当作 errata 处理**无法确认**（errata 详情为 JS SPA，未取到）。"2.3×10⁻⁸ 可能源自草酸钡 BaC₂O₄ 的 2.3×10⁻⁸ 串行"只是待验证假设。
2. **Appendix H 的碳酸 Ka₂**：当前可见表=4.7×10⁻¹¹；同页无障碍表 `data-summary` 属性=5.6×10⁻¹¹；2018 年 PSU 改编版可见表=5.6×10⁻¹¹。即旧版可见值是 5.6×10⁻¹¹，现行版把可见值改成了 4.7×10⁻¹¹ 但**无障碍摘要没有同步更新**（最可能根因，OpenStax 官方修订记录未取到）。25°C 权威值 Ka₂=4.69×10⁻¹¹（pKa₂=10.329，USGS PHREEQC）；推荐 **4.7×10⁻¹¹** 为主值，5.6×10⁻¹¹ 弃用（仅作旧版痕迹）。
3. **11 个常数可以全部脱离 OpenStax 作为主来源**：9 个平衡常数主来源用 USGS PHREEQC 的 `wateq4f.dat`（USGS 原生数据库），Ka(HAc) 用同发行版 `minteq.v4.dat` 的 Acetate 条目（注释标明 NIST46.4），K⁰(CO₂) 保持 Weiss 1974，R 保持 CODATA 2022。`phreeqc.dat`、`minteq.v4.dat`、`llnl.dat` 可作交叉核对/备选。
4. **但换源会带来数值变化，不能“静默替换”**：Ksp(AgCl) 1.6→1.8×10⁻¹⁰；Ksp(CaCO₃) 8.7×10⁻⁹→方解石 3.3×10⁻⁹（×0.38，且须先决定晶型）；Ksp(Cu(OH)₂) 2.2×10⁻²⁰→4.4×10⁻²⁰（×2）；Ka₁ 4.3→4.45×10⁻⁷；Ka(HAc) 1.8→1.75×10⁻⁵。这些会牵动验证用例和教学题。
5. **IUPAC DIDAC E16 一手原文仍未核实**：list/old/www.iupac.org、goldbook 全部 HTTP 403（Cloudflare "Just a moment..."）；rsync.iupac.org 超时；南京大学镜像返回"网络维护"页；web.archive.org、translate.goog、r.jina.ai 在本环境不可达。只能引用搜索索引片段（1.1×10⁻¹⁰，且原文只说 "at room temperature"，未见 25°C/标准态/年份/作者）。
6. **许可不能宣称"已清权"**：OpenStax 页面明文禁止未经书面许可把书用于 LLM 训练/摄取或生成式 AI 产品，且仅限非商业；USGS 作品通常属美国公共领域，但 PHREEQC 数据库是第三方文献值汇编（注释大量引用 NIST46.x、LLNL、Blount 1977 等），存在残余第三方权利；仓库 README 只有免责声明、没有许可证文本。需要法务确认。

## 1. OpenStax 两处冲突

### 1.1 Appendix J：BaSO₄ = 2.3×10⁻⁸
证据文件（2026-12-18 抓取；页内 HTML 标注 archive 20260604.144757）：
- `raw\openstax-appJ.html`、`raw\openstax-appH.html`
- `raw\openstax-af2e-appJ.html`、`raw\openstax-af2e-appH.html`
- `raw\openstax-chem1e-appJ.html`、`raw\openstax-chem1e-appH.html`
- 表格文本：`notes\appJ-table.txt`（120 行）、`notes\appJ-table.html`、`notes\appH-table.txt`、`notes\appH-table.html`、`notes\appH-table-summary.txt`

事实：
- Appendix J 页面仅 1 个 `<table>`（`id=fs-idm454814336`）。Ba 系连续行原文：`BaCO3 1.6×10⁻⁹`；`BaC2O4·2H2O 1.1×10⁻⁷`；**`BaSO4 2.3×10⁻⁸`**；`BaCrO4 8.5×10⁻¹¹`；`BaF2 2.4×10⁻⁵`。目标值就在 BaSO4 自己的 `<tr>` 内，不是解析错位。该表每行两列（Substance | Ksp at 25 °C），不可能是列串位。
- 三版当前页 BaSO₄ 均为 2.3×10⁻⁸，整张表其它值与 Ba 系行完全一致（同一来源表）。
- 广泛的开放/衍生页面沿用 2.3×10⁻⁸：LibreTexts 多份 OpenStax 衍生 Appendix、JOVE video-textbook 等（搜索索引与快照可见）。
- 外部对照：McGraw-Hill AccessEngineering（*Water and Wastewater Calculations Manual, 3rd ed.*）表列 **Barium oxalate … 2.3×10⁻⁸**（搜索索引）。这支持"2.3×10⁻⁸ 原属草酸钡（BaC₂O₄）"的假设，但**尚不能证明**是它串入 BaSO₄ 行，仅列为线索。
- 公认/IUPAC 量级：1.1×10⁻¹⁰（IUPAC DIDAC E16 索引；USGS wateq4f.dat `Barite -log_k -9.97`→1.07×10⁻¹⁰；minteq.v4.dat `-9.98`→1.05×10⁻¹⁰；phreeqc.dat `-9.88`→1.32×10⁻¹⁰）。2.3×10⁻⁸ / 1.1×10⁻¹⁰ ≈ 209 倍；√Ksp 得 1.52×10⁻⁴ M 对 1.05×10⁻⁵ M。**不是定义、单位或活度/浓度口径能解释的差异。**
- OpenStax 官方 errata：errata 列表页是 SPA（`raw\os-errata-page.json` 为 `pages.ErrataList`，id 192；`https://openstax.org/apps/cms/api/v2/pages/?type=pages.ErrataList&fields=*` 可读，但 errata 条目 API 未找到；`raw\os-chunks\` 下载 28 个 JS 未出现 errata 数据端点，只有 i18n 字符串）。搜索索引中有一条读者报告称 Appendix J 的 2.3E-8 与其他来源 ~1.1E-10 不符且答案也用该值，但**条目编号、状态、OpenStax 回复均未核实**。`web.archive.org` 在环境不可达（curl/web_fetch 超时）。

判断：**可定位为 OpenStax Appendix J 的错值（高置信）**；是否属"OpenStax 已知并已列入/修复的 errata"**无法确定**；该错值如何进入原稿（是否 BaC₂O₄ 串行）**无法确定**。

### 1.2 Appendix H：Ka₂(H₂CO₃) 4.7×10⁻¹¹ vs 5.6×10⁻¹¹
- 当前可见表（`id=fs-idp188411712`，34 行）：`carbonic | H2CO3 | 4.3×10⁻⁷`；下一行 `（空）| （空）| 4.7×10⁻¹¹`。三版当前页可见表都是 4.7×10⁻¹¹。
- 同一 `<table>` 的 `data-summary` 属性（无障碍表摘要，长 12203，非可见正文）写："The first is H2CO3 … K_a at twenty-five degrees Celsius is 4.3 times ten superscript negative seven. The second formula is HCO3− … K_a … is **5.6 times ten superscript negative 11**." 三版均 5.6×10⁻¹¹。
- 旧版证据：PSU 2018 改编版 `raw\psu-2018-appH.html`（https://psu.pb.unizin.org/chem112masp18/back-matter/appendix-h-ionization-constants-of-weak-acids/ ，HTTP 200，22268 B）**可见表**：carbonic `4.3×10⁻⁷` 与 `5.6×10⁻¹¹`，其 data-summary 也为 5.6×10⁻¹¹。→ 旧版可见值和摘要一致为 5.6×10⁻¹¹；后来可见表改成 4.7×10⁻¹¹，摘要没改。**最可能根因：一次只改了可见文本、漏改无障碍摘要的不完整修订**；OpenStax 官方 errata 记录未取到，故不称"已证实"。
- 权威值（25°C）：`CO3²⁻ + H⁺ = HCO3⁻`，log K=10.329 → **Ka₂=4.69×10⁻¹¹，pKa₂=10.33**（USGS `phreeqc.dat`/`wateq4f.dat`/`minteq.v4.dat` 一致；IUPAC/NIST/CRC 通行 pKa₂≈10.33，本次未打开 NIST/IUPAC 原文）。5.6×10⁻¹¹ 对应 pKa₂=10.25，属旧教材值/旧版残留，**弃用**。
- Ka₁ 口径：USGS `CO3²⁻ + 2 H⁺ = CO2 + H2O` log K=16.681（`minteq.v4.dat` 写作 `2 H+ + CO3-2 = H2CO3`，log K=16.681）；与 Ka₂ 联立：Ka₁=10^(10.329−16.681)=**4.45×10⁻⁷，pKa₁=6.352**。这是**表观 Ka₁**：CO₂(aq)+H₂O ⇌ H⁺+HCO₃⁻（CO₂(aq) 即 H₂CO₃*，含未水合 CO₂；真实 H₂CO₃ 的 Ka 约 2.5×10⁻⁴，不用于本表）。现有 4.3×10⁻⁷ 与之差 +3.5%（pKa 6.37 vs 6.352），属 2 位有效数字舍入；推荐记录 4.45×10⁻⁷（或显示 4.5×10⁻⁷），若要最小改动可保留 4.3×10⁻⁷ 但注明。
- 结论：主值 **Ka₁=4.45×10⁻⁷（表观，CO₂(aq) 口径）、Ka₂=4.69×10⁻¹¹**；页面/界面若展示 4.7×10⁻¹¹ 正确，5.6×10⁻¹¹ 仅作"旧版/无障碍残留"备注。

## 2. IUPAC DIDAC E16 一手复核
尝试与结果（均 2026-12-18）：
| URL/途径 | 结果 | 证据 |
|---|---|---|
| `https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm` | HTTP 403，2986 B | `raw\iupac\`（curl 输出）；http 同 403 |
| `http://old.iupac.org/…/E16.htm` | 301→https；https 版 403，Cloudflare "Just a moment..." | `raw\iupac\e16-try1.html`（5340 B） |
| `https://www.iupac.org/…`、`https://iupac.org/…` | 403（Cloudflare） | `e16-try2/3.html` |
| `https://iupac.org/`、`https://goldbook.iupac.org/terms/view/S05768` | 403，约 3 KB 挑战页 | 探测输出 |
| `https://old.iupac.org/…`（web_fetch） | HTTP 403 "Just a moment..." | 工具返回 |
| `https://rsync.iupac.org/…`（http/https） | 连接超时（301 后超时） | curl 输出 |
| `https://wbhu.nju.edu.cn/didac/Didac02/Content/E16.htm`（南京大学镜像） | HTTP 483，242503 B，标题"网络维护" | `raw\iupac\e16-nju.html` |
| `https://old-iupac-org.translate.goog/…`、`https://r.jina.ai/…` | 连接失败/超时 | curl 输出 |
| `web.archive.org`（http/https，curl+web_fetch） | 超时 | 探测输出 |
- **仅有搜索索引片段**（未核实原文）：`old.iupac.org`、`list.iupac.org`、`rsync.iupac.org`、法语/荷兰语版标题 "E16 Heterogeneous equilibria : solubility products of poorly soluble ionic compounds"；正文 "The solubility product at room temperature ensures that the product of the concentrations of Ba2+ and [SO4²⁻] at equilibrium: [Ba2+]e [SO4²⁻]e is constant at 1.1 x 10-10." 荷兰语："…bij kamertemperatuur…niet groter of kleiner…1,1 x 10-10…ongeveer 10-5 mol/L"。
- 可得结论：E16 确实是 IUPAC DIDAC 教学材料，给出 BaSO₄ 的**浓度乘积 1.1×10⁻¹⁰**，条件是 **"room temperature"（室温）**，未见 "25 °C"、未见标准态/活度修正说明；**作者、发布年份未能核实**。索引片段提到 "Illustration H8 from DIDAC-1"、"To the teacher" 页称 DIDAC-2 由 AGFA-GEVAERT N.V. 赞助、延续 DIDAC-1，属索引间接信息。
- 建议：constants.ts 里把 IUPAC E16 仅作 **定性佐证/交叉核对**，不要当主来源；若保留"25 °C"标注需注明是推断而非 E16 原文。

## 3. 11 个常数：替代来源与数值对照
单位/口径：均为 25 °C、1 bar 标准态、无限稀释（活度）下的热力学平衡常数；教学实现里以浓度近似活度。PHREEQC 的 `log_k` 即 `log10 K`（25 °C，I=0 的数据库常数）；wateq4f.dat 为 USGS WATEQ4F 数据库，minteq.v4.dat 为 PHREEQC 发行版对 MINTEQA2 v4 的转换，llnl.dat 来自 LLNL `thermo.com.V8.R6.230`（"relatively untested"）。抓取自 `https://raw.githubusercontent.com/usgs-coupled/phreeqc3/master/database/<file>`（curl `--ssl-no-revoke`，2026-12-18；仓库 API 列表 `raw\usgs\db-list.json`）。

| # | 常数 | 现值 | 建议主来源及定位（原文行） | 推得值（25°C） | 与现值差异 |
|---|---|---|---|---|---|
| 1 | Kw | 1×10⁻¹⁴ | `wateq4f.dat`/`phreeqc.dat`：`H2O = OH- + H+` `-log_k -14`（minteq.v4: `-13.997`→1.007×10⁻¹⁴） | 1.00×10⁻¹⁴ | 无 |
| 2 | Ka(NH₄⁺) | 5.6×10⁻¹⁰ | `wateq4f.dat`/`phreeqc.dat`：`NH4+ = NH3 + H+` `-log_k -9.252`（minteq.v4 `-9.244`→5.70×10⁻¹⁰） | 5.60×10⁻¹⁰ | 无 |
| 3 | Ka(HAc) | 1.8×10⁻⁵ | **`minteq.v4.dat`**：`H+ + Acetate- = H(Acetate)` `log_k 4.757`，注释 `log K source: NIST46.4`, `T and ionic strength: 0.00 25.0`, `delta_h 0.41 kJ`；备选 `llnl.dat` `HAcetate = Acetate- + H+` `log_k -4.7572`（pKa 4.7572） | 1.75×10⁻⁵（pKa 4.757） | −2.8%；2 位有效数字仍为 1.8×10⁻⁵。`phreeqc.dat`/`wateq4f.dat` 无 acetate，不能从它们取 |
| 4 | Ka₁(H₂CO₃，表观) | 4.3×10⁻⁷ | `wateq4f.dat`/`phreeqc.dat`：`CO3-2 + 2 H+ = CO2 + H2O` `-log_k 16.681`；配 `CO3-2 + H+ = HCO3-` `log_k 10.329` → 10^(10.329−16.681)（minteq.v4 同：`2 H+ + CO3-2 = H2CO3` 16.681, `CO3-2 + H+ = HCO3-` 10.329） | 4.45×10⁻⁷（pKa₁ 6.352；CO₂(aq)+H₂O 表观口径） | +3.5%；建议记录 4.45×10⁻⁷ 或保留 4.3×10⁻⁷ 并注明舍入 |
| 5 | Ka₂(H₂CO₃) | 4.7×10⁻¹¹ | 同上三库：`CO3-2 + H+ = HCO3-` `log_k 10.329` | 4.69×10⁻¹¹（pKa₂ 10.329） | −0.2%，保持 4.7×10⁻¹¹；**弃用 5.6×10⁻¹¹** |
| 6 | Ksp(BaSO₄) | 1.1×10⁻¹⁰ | `wateq4f.dat`：`Barite` `BaSO4 = Ba+2 + SO4-2` `log_k -9.97`（minteq.v4 `-9.98`→1.05×10⁻¹⁰）；交叉：IUPAC E16 索引 1.1×10⁻¹⁰；`phreeqc.dat` `-9.88`→1.32×10⁻¹⁰（Blount 1977 表达式，偏高，不建议作主值） | 1.07×10⁻¹⁰（wateq4f） | −2.7%，2 位有效数字仍 1.1×10⁻¹⁰。**2.3×10⁻⁸ 弃用** |
| 7 | Ksp(AgCl) | 1.6×10⁻¹⁰ | `wateq4f.dat`：`Cerargyrite` `AgCl = Ag+ + Cl-` `log_k -9.75`（minteq.v4 `Cerargyrite` 同 `-9.75`） | 1.78×10⁻¹⁰ | **+11%**；建议改 1.8×10⁻¹⁰（或保留 1.6×10⁻¹⁰ 需另找依据） |
| 8 | Ksp(CaCO₃) | 8.7×10⁻⁹ | `wateq4f.dat`：`Calcite` `CaCO3 = Ca+2 + CO3-2` `log_k -8.48`→3.31×10⁻⁹；`Aragonite` `-8.336`→4.61×10⁻⁹（minteq.v4 Calcite -8.48→3.31×10⁻⁹，Aragonite -8.3→5.01×10⁻⁹；phreeqc.dat Calcite -8.45→3.55×10⁻⁹） | 方解石 3.31×10⁻⁹ / 文石 4.6–5.0×10⁻⁹ | **−62%（方解石）**，差 2.6 倍；须先定晶型。**重大差异，需教学/建模决策** |
| 9 | Ksp(Cu(OH)₂) | 2.2×10⁻²⁰ | `wateq4f.dat` PHASES #234 `Cu(OH)2`：`Cu(OH)2 + 2 H+ = Cu+2 + 2 H2O` `log_k 8.64` → Ksp=10^8.64·Kw²；`minteq.v4.dat` 同反应 `log_k 8.674` → 4.72×10⁻²⁰（注意 `Cu(OH)2` 在 wateq4f 的 SOLUTION_SPECIES 区还有水溶物种 `Cu+2 + 2 H2O = Cu(OH)2 + 2 H+` log_k −13.68，不能拿它当 Ksp） | 4.37×10⁻²⁰（wateq4f）/4.72×10⁻²⁰（minteq.v4） | **+99%～+115%（约 2 倍）**；建议改 4.4×10⁻²⁰（或 4.7×10⁻²⁰），**重大差异，需决策** |
| 10 | K⁰(CO₂) | Weiss 1974 复算 0.034061 mol/(kgw·atm) | 保持 Weiss 1974（非 OpenStax）；交叉：minteq.v4 `CO2(g)` `CO2 + H2O = 2 H+ + CO3-2` log_k −18.147 与 16.681 组合 → K⁰≈10^(−18.147+16.681)=0.0342；wateq4f `CO2(g) = CO2` −1.468→0.0340 | 0.03406（不变） | 无 |
| 11 | R | 8.314462618 | 保持 CODATA 2022（非 OpenStax） | 不变 | 无 |

补充：`raw\usgs\db-extract.txt` 保存了 minteq.v4 / llnl / wateq4f 的 acetate、AgCl、Cu(OH)2 原文块；`notes\db-extract.txt` 为同一份摘录。`phreeqc.dat` 与 `wateq4f.dat` 的 carbonate、BaSO4 原文块见 `raw\usgs\` 并可 grep。

## 4. 许可与权利评估（不夸大）
- **OpenStax Chemistry 2e**：CC BY-NC-SA 4.0（notes\openstax-attribution.txt 原文 "This book uses the Creative Commons Attribution-NonCommercial-ShareAlike License, which means that you can reuse and modify the material only for noncommercial purposes, must attribute OpenStax, and must distribute any derivative works under the same license."）；另有明文："This book may not be used in the training of large language models or otherwise be ingested into large language models or generative AI offerings without OpenStax's prior written permission."；"© Jul 8, 2026 OpenStax"；商业印刷需 OpenStax 批准，联系 reuse request form。→ **不适合作为商用产品主来源；应移除主来源依赖**。常数本身是事实，但页面表格编排、文字与 AI 条款仍有风险；是否构成"事实/数据库"可自由使用须法务判断，不能声称已清权。
- **USGS PHREEQC 数据库**：USGS 作品通常属美国公共领域（USGS 版权政策页本次因网络超时/405 未能抓取，需人工打开 https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits 确认）；`raw\usgs\phreeqc3-README.md` 只有 preliminary/provisional、no warranty 免责声明，GitHub 仓库未找到 LICENSE 文件。数据库条目大量是第三方文献汇编（NIST46.3/46.4、SCD2.62、Blount 1977、Templeton 1960、LLNL 等），**美国公共领域不自动清除第三方数据/汇编权利**（欧盟 sui generis 数据库权等）。→ 可作"统一到 USGS、降低 OpenStax 非商业依赖"的主来源，但**不是已清权**；建议只抽取所需常数、保留逐条来源注释、不整体再分发 `.dat` 文件；由法务确认。
- **minteq.v4.dat**：PHREEQC 发行版对 EPA MINTEQA2 v4 的转换，条目注释 `NIST46.4` 等；无正式许可证文本，与 USGS 同属"公共领域候选+第三方案例数据"残余风险。**llnl.dat**：LLNL 热力学库，README 称较未测试，许可不明 → 仅备选/交叉核对。**Weiss 1974**：期刊论文受版权保护，K⁰ 为事实数据；保留引用、公式自行实现即可；**CODATA** 数值可自由引用并署名。
- **IUPAC**：网站内容有版权；E16 仅索引可读，不构成可再分发源；只作学术佐证。

## 5. 建议的最终来源方案
1. **主来源（USGS PHREEQC，版本=usgs-coupled/phreeqc3 master 于 2026-12-18 抓取的文件）**：
   - `wateq4f.dat`：Kw、Ka(NH₄⁺)、Ka₁/Ka₂（表观）、Ksp(BaSO₄)、Ksp(AgCl)、Ksp(CaCO₃)（明确 Calcite）、Ksp(Cu(OH)₂)。
   - `minteq.v4.dat`：Ka(HAc)（Acetate，pKa 4.757，NIST46.4 注释，25°C/I=0）。
   - 备选/交叉核对：`phreeqc.dat`（酸解离/Kw/NH₄/BaSO₄/Calcite）、`minteq.v4.dat`（可整体作为单一数据库备选，覆盖全部 9 个平衡常数+HAc；Kw 13.997、NH4 9.244 略有差异）、`llnl.dat`（仅 HAc 4.7572 交叉）。
2. **保留独立来源**：K⁰(CO₂)=Weiss 1974（保持现有实现），R=CODATA 2022。
3. **OpenStax：可完全移出主来源**；仅作有警示的对照（Appendix J 的 BaSO₄ 2.3×10⁻⁸ 错值；Appendix H 可见表 4.7×10⁻¹¹ 仅与权威值巧合一致，无障碍摘要 5.6×10⁻¹¹ 为旧值残留）。IUPAC E16 只作 1.1×10⁻¹⁰ 的定性佐证。
4. **需要 lead/用户决定后才能落地的数值变化**（会改测试/教学结果）：
   - Ksp(CaCO₃)：8.7×10⁻⁹ → 方解石 3.31×10⁻⁹（−62%；或文石 4.6×10⁻⁹）。需决定采用哪种晶型，或暂保留 8.7×10⁻⁹ 并标注"非 USGS 值/教学常用值"。
   - Ksp(Cu(OH)₂)：2.2×10⁻²⁰ → 4.37×10⁻²⁰（wateq4f）或 4.72×10⁻²⁰（minteq）。
   - Ksp(AgCl)：1.6×10⁻¹⁰ → 1.78×10⁻¹⁰。
   - Ka₁：4.3×10⁻⁷ → 4.45×10⁻⁷；Ka(HAc)：1.8×10⁻⁵ → 1.75×10⁻⁵；Ka(NH₄⁺) 若用 wateq4f 保持 5.6×10⁻¹⁰（minteq 5.70×10⁻¹⁰）。
   - BaSO₄、Ka₂、Kw、K⁰、R 数值不变。
5. **未解决/需人工确认**：
   - IUPAC E16 原文、作者、年份、温度条件（仅索引；Cloudflare 403）；是否确有 IUPAC 现行推荐文可替代。
   - OpenStax errata 中有无/如何处理 BaSO₄ 2.3E-8 与 H 表无障碍摘要 5.6E-11（SPA 未取到条目；需人工在浏览器查 openstax.org/errata 或联系 OpenStax）。
   - BaSO₄ 错值是否源自 BaC₂O₄（假设，未证实）。
   - USGS/EPA 公共领域状态与第三方数据库权利；minteq.v4/llnl 许可；Weiss 论文引用方式；OpenStax 既往版本归因与再利用历史。
   - 上述数值变化的最终取舍（尤其 CaCO₃ 晶型与 Cu(OH)₂ 2 倍差）。

## 6. 主要证据文件（绝对路径）
- 报告：`D:\chem-stage\source-audit-2026-12-18\notes\FINAL-REPORT.md`
- 表格文本：`...\notes\appJ-table.txt`、`appJ-table.html`、`appH-table.txt`、`appH-table.html`、`appH-table-summary.txt`、`openstax-attribution.txt`、`db-extract.txt`
- OpenStax HTML：`...\raw\openstax-appJ.html`、`openstax-appH.html`、`openstax-af2e-appJ.html`、`openstax-af2e-appH.html`、`openstax-chem1e-appJ.html`、`openstax-chem1e-appH.html`
- 旧版可见表证据：`...\raw\psu-2018-appH.html`
- USGS：`...\raw\usgs\phreeqc.dat`、`wateq4f.dat`、`minteq.v4.dat`、`llnl.dat`、`phreeqc3-README.md`、`db-list.json`
- IUPAC 尝试：`...\raw\iupac\e16-try1.html`…`e16-try4.html`、`e16-nju.html`（网络维护页）、`e16-translate-goog.html`、`e16-jina.txt`（失败/空）
- OpenStax errata 尝试：`...\raw\os-errata-page.json`、`...\raw\os-errata\test*.out`、`...\raw\os-chunks\*.js`
