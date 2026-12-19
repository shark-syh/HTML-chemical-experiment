# 阶段 1 数据来源、许可与推荐取值（v0.6.0；主核查日期 2026-12-17，2026-12-18 修订见 §8）

> 范围：阶段 1「项目骨架与化学数据层」所需原子量、25 °C 平衡常数、安全信息与来源登记。
> 本文件是**核查记录与数据层建议**，不是新的实验数据；所有数值均来自下列公开来源并注明定位。无法核实的内容明确标为“未核实/待复核”。
> 抓取与比对证据见 [`docs/evidence/source-audit-2026-12-17.md`](evidence/source-audit-2026-12-17.md)、[`docs/evidence/ghs-summary-2026-12-17.json`](evidence/ghs-summary-2026-12-17.json)、[`docs/evidence/icsc-cards-2026-12-17.tsv`](evidence/icsc-cards-2026-12-17.tsv)；2026-12-18 的独立来源审计与安全直读见 [`source-audit-2026-12-18.md`](evidence/source-audit-2026-12-18.md) 与 [`safety-direct-audit-2026-12-18.md`](evidence/safety-direct-audit-2026-12-18.md)。
> 第 1–7 节的 URL 最后访问日期均为 **2026-12-17**（Asia/Hong_Kong，由本机抓取）；§8 新增/复核来源访问日期为 **2026-12-18**，并明确覆盖前文已过时表述。本环境对部分站点直连受限（403/超时），受限项在「核查方式」中写明，未把搜索摘要当作实验数据。
> **核查日期不变：2026-12-17。** 收尾补充（同日、未新增网页访问）：§1/§5.1 增补 `moe-chemistry-curriculum-2020`（教育部课标，仅作 19 个引导实验的课程依据，不属化学数据依据），并把 ICSC 的“保守 `citation-only`”口径与理由写完整。

## 0. 本次核查的关键结论（先读）

1. **OpenStax Chemistry 2e 当前不是 CC BY 4.0，而是 CC BY-NC-SA 4.0（署名—非商业性使用—相同方式共享）**，并附加“未经 OpenStax 书面许可不得用于大语言模型训练或摄取”的声明。任何转载/改写其表格内容须署名 OpenStax、注明 CC BY-NC-SA 4.0、限于非商业用途、衍生作品按相同许可共享。
2. **Ka(NH4+)=5.6×10⁻¹⁰ 不在附录 H**；它由 §14.3 根据 Kb(NH3)=1.8×10⁻⁵ 与 Kw=1.0×10⁻¹⁴ 推得。阶段 0 报告写的 “Appendix H 与 §14.3” 定位不准确，应以 §14.3 为准。
3. **OpenStax 当前版附录 J 给 BaSO₄ 的 Ksp = 2.3×10⁻⁸**，与 IUPAC DIDAC E16 的 1.1×10⁻¹⁰ 相差约 200 倍，也与公认值不符。**数据层采用 IUPAC E16 的 1.1×10⁻¹⁰**；OpenStax 的 2.3×10⁻⁸ 只作为“已发现的冲突记录”，不得写进基准。AgCl、CaCO₃、Cu(OH)₂ 的附录 J 值与其他教材一致，可直接采用。
4. 附录 H 的无障碍摘要有 1 处把 HCO₃⁻ 的 Ka 写成 5.6×10⁻¹¹，与可见表格 4.7×10⁻¹¹ 不一致；采用可见表值 **4.7×10⁻¹¹** 并记录该内部矛盾。
5. 推荐原子量采用 **CIAAW Standard Atomic Weights 2024 / Abridged 2024**（5 位有效数字）；OpenStax §2.5 周期表仅作低精度交叉核对。
6. Weiss (1974) 淡水 K₀ 公式已复算：T=298.15 K 得 ln K₀ = −3.379601143898217，K₀ = **0.034061037478270446 mol·kgw⁻¹·atm⁻¹**，与 `web/src/feasibility/benchmarks.ts` 的 `referenceCarbonateGas` 一致。可作为“已核验参考模型常数（公式+复算）”，但论文本身无开放许可，只能引用公式与结果，不能再分发论文文本/图表。
7. `phreeqc.dat` 与 npm `phreeqc` 预编译 WASM 仍是阶段 0 遗留：**未逐项清权，本阶段不能标为“已核验”来源**。
8. **本阶段只登记 25 °C（以及 Weiss 公式的 298.15 K）值**；其余温度不标为已核验。

## 1. 来源登记表（sourceId、许可与再分发判断）

“再分发判断”取值：`noncommercial-sharealike`（可再分发但限非商业且同许可）、`open-license`（开放许可）、`public-domain`（公有领域/政府作品）、`citation-only`（仅引用事实/短文献，不整表复制原文）、`unverified-legacy`（未清权遗留）。

| sourceId | 来源、版本 | 来源 URL | 许可/使用条款核查结论 | 再分发判断 | 本阶段用途 |
|---|---|---|---|---|---|
| `openstax-chemistry-2e` | OpenStax, *Chemistry 2e*（Web 版 2026-07-08 更新；页面资源归档标记 `20260604.144757`；ISBN 978-1-947172-62-3） | https://openstax.org/books/chemistry-2e/pages/1-introduction | **CC BY-NC-SA 4.0**（Attribution-NonCommercial-ShareAlike 4.0）。preface：仅限非商业用途；必须署名 OpenStax；衍生作品须以相同许可分发；另声明“未经 OpenStax 事先书面许可，不得用于大语言模型训练或摄取”。页脚 “© Jul 8, 2026 OpenStax”。**不是 CC BY 4.0。** | `noncommercial-sharealike` | 原子量交叉核对；Kw、Ka、Ksp 取值；引用时署名+许可+URL+是否修改。 |
| `ciaaw-atomic-weights` | IUPAC CIAAW, *Standard Atomic Weights 2024* 与 *Abridged Standard Atomic Weights 2024* | https://ciaaw.org/atomic-weights.htm ；https://ciaaw.org/abridged-atomic-weights.htm | 页面未声明开放许可；页脚 “© CIAAW, 2007–2024”；IUPAC 站点条款页直连 403，未能确认开放许可。数值为经评估的科学事实。 | `citation-only` | 元素标准原子量首选；只引用单个数值并注明版本，不整表搬运其页面。 |
| `nist-codata-2022` | NIST, CODATA 2022 recommended values：molar gas constant R | https://physics.nist.gov/cgi-bin/cuu/Value?r | NIST 版权页：除标注受版权保护的材料外，NIST 网站信息视为公开信息，可分发或复制，建议致谢；美国联邦政府作品。R 为定义精确值。 | `public-domain` | R = 8.314462618 J·mol⁻¹·K⁻¹（exact）。 |
| `iupac-didac-e16` | IUPAC DIDAC E16, *Heterogeneous equilibria: solubility products of poorly soluble ionic compounds* | https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm （镜像 `http://rsync.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm`） | 页面未声明开放许可；本次直连及 rsync 镜像均返回 403（反爬），数值由公开搜索索引中官方 rsync 页面摘要核对（“solubility product at room temperature … 1.1 x 10-10”）。许可不明 → 仅引用单个事实常数。 | `citation-only` | Ksp(BaSO₄)=1.1×10⁻¹⁰（室温）；不复制正文。 |
| `weiss-1974` | Weiss, R. F. (1974). *Carbon dioxide in water and seawater: the solubility of a non-ideal gas*. Marine Chemistry 2(3), 203–215. DOI: 10.1016/0304-4203(74)90015-2 | https://doi.org/10.1016/0304-4203(74)90015-2 | Crossref 元数据仅有 Elsevier TDM 许可（`https://www.elsevier.com/tdm/userlicense/1.0/`、`.../tdmrep-license`），**无开放许可**；论文版权属 Elsevier。只引用公式、系数与数值结果（事实），不复制论文。 | `citation-only` | 淡水 CO₂ 亨利常数参数化来源。 |
| `dickson-goyet-1991`（可选登记） | Dickson, A. G. & Goyet, C. (Eds.) (1991). *Handbook of Methods for the Analysis of the Various Parameters of the Carbon Dioxide System in Seawater, Version 2*, p. 100（DOE/ORNL 报告，IAEA INIS 存档 PDF） | https://inis.iaea.org/records/wbdjd-3x417/files/51095941.pdf | 未核实开放许可；作为 Weiss 公式的转录/转引来源，仅引用 p.100 公式与系数。阶段 0 报告记录该 PDF 当时可访问（200），本次未重新整本抓取。 | `citation-only` | 复算核对 Weiss 公式的二次来源；不代替原始论文引用。 |
| `pubchem` | PubChem（NIH/NLM/NCBI）；PUG-REST、PUG-View 与化合物页 | https://pubchem.ncbi.nlm.nih.gov/ ；例：https://pubchem.ncbi.nlm.nih.gov/compound/313 | NCBI FTP README：NCBI 对数据的使用/分发不设限制，但原始提交者可能主张权利，NCBI 不能给出无限制许可；各节带 `LicenseNote`。PubChem 汇总的 GHS 分类来自多来源（含 ECHA C&L 通知，非商业使用须致谢 ECHA；ICSC 为 CC BY 4.0）。 | `public-domain`（NLM 汇编；第三方节按其 LicenseNote） | CID、分子式/分子量交叉核对、GHS 危险性汇总。 |
| `niosh-pocket-guide` | NIOSH Pocket Guide to Chemical Hazards（CDC/NIOSH） | https://www.cdc.gov/niosh/npg/default.html | 美国政府作品；CDC Stacks 记录标为 “Public Domain”；建议署名 NIOSH/CDC。 | `public-domain` | 职业接触限值/防护的候选交叉核对来源；本版安全表未逐条直接引用（见 §4 说明），引用前应逐项核对对应 NPG 条目。 |
| `icsc` | ILO–WHO International Chemical Safety Cards (ICSCs)；本次经 PubChem 记录中的来源链接核对卡片编号 | https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0163 （各物质编号见 §4） | PubChem 中 ICSC 来源的 `LicenseNote` 明确为 “Creative Commons CC BY 4.0”（`LicenseURL` 指向 ILO copyright 页）。署名 ILO/WHO。本次直连 chemicalsafety.ilo.org 返回 403，卡片编号取自 PubChem 记录的 `SourceName/SourceID/URL`。 | `citation-only`（保守判定） | 安全条目交叉来源。PubChem 的 ICSC `LicenseNote` 写明 CC BY 4.0，但 ILO 条款页本次 403 未独立核实，且未逐字核对卡片正文；故数据层按 `citation-only` 保守登记，只引用改写后的 GHS 要点并署名。 |
| `echa-clp`（可选，仅作 GHS 溯源） | ECHA C&L Inventory 通知（经 PubChem GHS Classification 汇总） | https://echa.europa.eu/information-on-chemicals/cl-inventory-database | ECHA 法律声明：可非商业性复制/分发/使用，须注明 “Source: European Chemicals Agency, http://echa.europa.eu/”。 | 非商业+署名（若枚举无对应值，可在 `pubchem` 的 note 中说明，不必单列） | GHS 危险性分类的上游依据说明。 |
| `openstax-licensing-blog`（许可证据） | OpenStax blog, *An update on OpenStax licensing* | https://openstax.org/blog/openstax-licensing | 说明 OpenStax 教材库从 CC BY / CC BY-NC-SA 混合许可整体转为 CC BY-NC-SA；新版本/更新版本适用。仅作许可核查证据。 | `citation-only` | 佐证许可变更。 |
| `moe-chemistry-curriculum-2020` | 中华人民共和国教育部《普通高中化学课程标准（2017年版2020年修订）》（教材〔2020〕3号印发；官方通知与 PDF 附件；见 `web/src/domain/data/sources.ts`） | https://jsj.moe.gov.cn/n2/1/1/1507.shtml | 教育部发布的官方课程文件；未检索到开放许可声明，按“政府公开文件/事实性引用”处理：只引用课程主题与附录3“学生必做实验”名称作为课程依据，**不整本转载、不复制课标正文**；课标原文以教育部官方发布为准，本项目不是课标编制或发布机构。 | `citation-only` | 19 个引导实验的课程依据与章节锚点（`web/src/domain/data/guides.ts`、`docs/CURRICULUM_EXPERIMENTS.md`）；**不属于化学数据依据**，不用于任何元素、物种、常数或基准值。 |
| `phreeqc-dat` | 阶段 0 遗留 `phreeqc.dat`（PHREEQC 3.8.6 随附） | 见 `docs/PHREEQC_FEASIBILITY.md` §3.2 | USGS NOTICE 保留第三方版权提醒；第三方汇编数据未逐项清权。 | `unverified-legacy` | **本阶段不标已核验，不进入阶段 1 数据层。** |
| `npm-phreeqc-wasm` | 阶段 0 遗留 npm `phreeqc@0.1.0-alpha.1` 预编译 WASM | 见 `docs/PHREEQC_FEASIBILITY.md` §3.2 | 包代码 MIT；预编译 WASM 为第三方构建、非 USGS 官方，内核与数据权利未逐项核实。 | `unverified-legacy` | **本阶段不标已核验，不进入阶段 1 数据层。** |

补充核查细节：

- **OpenStax 许可变更**：preface 正文写明 “Chemistry 2e is licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 (CC BY-NC-SA) license”；“This book may not be used in the training of large language models or otherwise be ingested into large language models or generative AI offerings without OpenStax's prior written permission.”；“…only for noncommercial purposes, must attribute OpenStax, and must distribute any derivative works under the same license.” 另 OpenStax 博客说明全库转为 CC BY-NC-SA；图书详情页标注 “by OpenStax is licensed under Creative Commons Attribution-NonCommercial-ShareAlike License v4.0”。阶段 0/任务说明中“CC BY 4.0”的假定已过时，必须按 CC BY-NC-SA 4.0 记录。
- **署名格式建议**（转载 OpenStax 数值/表格时）：`OpenStax, Chemistry 2e, OpenStax, 2026-07-08 网络版, https://openstax.org/books/chemistry-2e/pages/...，CC BY-NC-SA 4.0；访问日期 2026-12-17；本项目摘录/换算/中文化了部分内容。` 且整体分发须限非商业并同许可共享；未来商用前须重新评估或向 OpenStax 取得许可。
- **“仅引用事实”与再分发**：原子量、Ksp、Ka、R 等是科学事实/数据点，不属于表达性文字；本项目只取单个数值并在每条记录标注来源与定位，不复制来源的整张表格、解释文字或图形（OpenStax 的表格若整体转载则落入 CC BY-NC-SA）。CIAAW、IUPAC DIDAC、Weiss 论文均不声明开放许可，故 `citation-only`。
- **PubChem 第三方节**：本报告安全表主要依据 PubChem 的 GHS 分类汇总（来源含 ECHA C&L 通知与 ICSC），并在有对应条目处给出 ICSC 卡号。PubChem 自身不保证第三方内容无权利主张；再分发安全短句属于事实性改写并署名来源，建议不要大段复制 ICSC 原文。
- **NIOSH**：仅登记为候选核实来源，本版 20 条安全要点未逐条对照 NPG 条目；如需将其列为“已核验来源”，须逐项抓取 NPG 页面核对。NIOSH 是政府公开内容，可再分发但应署名。
- **ICSC 为何保守为 `citation-only`**：ICSC 的 “CC BY 4.0” 只出现在 PubChem 转引的 `LicenseNote`（`LicenseURL` 指向 ILO 版权页），本次直连 ILO 条款页与卡片正文均为 403、未能独立核实，也未逐字核对卡片正文；在许可原文与卡面内容都未亲验的情况下，不能标 `open-license` 或声称“CC BY 4.0 可整卡再分发”。因此只把 GHS 危害要点用自己的话改写成中文、注明 ICSC 卡号与 PubChem 来源，**不标 CC BY 4.0、不整卡转载、不复制 ICSC 原文**；若日后人工打开 ILO 版权页并确认 CC BY 4.0，可再评估升级。
- **`moe-chemistry-curriculum-2020` 的定位**：教育部官方课程文件，未检索到开放许可声明，按政府公开文件/事实性引用登记为 `citation-only`：只引用课程主题与“学生必做实验”名称作课程依据，不整本转载。它只服务于引导实验的课程锚点，**不是元素、物种、常数或基准值的来源**。

## 2. 元素标准原子量与摩尔质量（A 部分）

### 2.1 采用版本与理由

- **首选版本**：CIAAW **Standard Atomic Weights 2024**（基于 “Atomic Weights 2021” 报告，并纳入 2024 年对 Gd、Lu、Zr 的修订；页面标题 “Standard Atomic Weights 2024”）。对每个元素另列 **Abridged Standard Atomic Weights 2024**（5 位有效数字，含不确定度）。
- **理由**：CIAAW 是 IUPAC 原子量权威评估机构；2024 版为当前最新。数据层取 `abridged` 值可避免区间型原子量在化学记账中无法确定单一数值的问题，且与 OpenStax 周期表的 2–4 位值在给定精度内一致。需要保留区间时另存全值（如 H [1.00784, 1.00811]）。
- **字段建议**：`element.atomicWeight = { value: <abridged 2024>, uncertainty?, unit: "u", sourceId: "ciaaw-atomic-weights", locator }`；若需高精度可存 `fullValue`（区间或带括号不确定度）。**摩尔质量不硬编码为独立事实**，由原子量按化学式求和并在显示层四舍五入（以下表 3 位小数为计算结果，仅供参考）。
- **访问日期**：2026-12-17；许可：`citation-only`（见 §1）。

### 2.2 元素（12 种登记元素；Fe 行仅保留为已移除的历史参考）

| 元素 | Z | CIAAW 2024 全值（Standard Atomic Weights） | CIAAW 2024 简略值（Abridged，推荐采用） | 简略值不确定度 | OpenStax Chemistry 2e §2.5 周期表（交叉核对） |
|---|---|---|---|---|---|
| H | 1 | [1.007 84, 1.008 11] m | **1.0080** | ±0.0002 | 1.008 |
| C | 6 | [12.0096, 12.0116] | **12.011** | ±0.002 | 12.01 |
| N | 7 | [14.006 43, 14.007 28] m | **14.007** | ±0.001 | 14.01 |
| O | 8 | [15.999 03, 15.999 77] m | **15.999** | ±0.001 | 16.00 |
| Na | 11 | 22.989 769 28(2) | **22.990** | ±0.001 | 22.99 |
| Cl | 17 | [35.446, 35.457] m | **35.45** | ±0.01 | 35.45 |
| K | 19 | 39.0983(1) | **39.098** | ±0.001 | 39.10 |
| Ca | 20 | 40.078(4) g | **40.078** | ±0.004 | 40.08 |
| Cu | 29 | 63.546(3) r | **63.546** | ±0.003 | 63.55 |
| Ag | 47 | 107.8682(2) g | **107.87** | ±0.01 | 107.9 |
| S | 16 | [32.059, 32.076] | **32.06** | ±0.02 | 32.06 |
| Ba | 56 | 137.327(7) | **137.33** | ±0.01 | 137.3 |
| Fe（已移除） | 26 | 55.845(2) | 55.845 | ±0.002 | 55.85 |

标注（CIAAW 原文）：`m` 表示原子量区间来自同位素组成正常变化；`g` 表示仅适用地球正常材料；`r` 表示范围来自正常陆地材料同位素组成变化；括号内为末位不确定度。参考：https://ciaaw.org/atomic-weights.htm 、https://ciaaw.org/abridged-atomic-weights.htm 。2026-12-18 验收修订后数据层只登记 12 种元素，Fe 不再进入元素表/允许元素集合；本表 Fe 行仅作历史来源对照，见 §8.6。

- OpenStax 值来源：Chemistry 2e §2.5 The Periodic Table（https://openstax.org/books/chemistry-2e/pages/2-5-the-periodic-table ），周期表为图片 `CNX_Chem_02_05_PerTable1`，其 `data-alt` 逐格列出原子量；上表取自该 alt 文本。OpenStax 许可 CC BY-NC-SA 4.0；仅作核对，数据层采用 CIAAW。
- 未使用：PubChem 的分子量（仅作附带对照，如 HCl 36.46、NaOH 39.997、H₂SO₄ 98.08、CuSO₄ 159.61、AgNO₃ 169.873），因其口径/舍入与 CIAAW 简略值略有差异。建议不将其写入原子量字段。

### 2.3 由 CIAAW 2024 简略值计算的摩尔质量（g·mol⁻¹，三位小数）

| 试剂 id | 名称/化学式 | 计算摩尔质量 (g·mol⁻¹) | | 试剂 id | 名称/化学式 | 计算摩尔质量 (g·mol⁻¹) |
|---|---|---|---|---|---|---|
| `hcl` | 盐酸 HCl | 36.458 | | `nh4cl` | 氯化铵 NH₄Cl | 53.489 |
| `naoh` | 氢氧化钠 NaOH | 39.997 | | `bacl2` | 氯化钡 BaCl₂ | 208.230 |
| `h2so4` | 硫酸 H₂SO₄ | 98.072 | | `na2so4` | 硫酸钠 Na₂SO₄ | 142.036 |
| `cuso4` | 硫酸铜(Ⅱ) CuSO₄ | 159.602 | | `baso4` | 硫酸钡 BaSO₄ | 233.386 |
| `nacl` | 氯化钠 NaCl | 58.440 | | `agcl` | 氯化银 AgCl | 143.320 |
| `na2co3` | 碳酸钠 Na₂CO₃ | 105.988 | | `caco3` | 碳酸钙 CaCO₃ | 100.086 |
| `h2o` | 水 H₂O | 18.015 | | `cuoh2` | 氢氧化铜(Ⅱ) Cu(OH)₂ | 97.560 |
| `koh` | 氢氧化钾 KOH | 56.105 | | `cacl2` | 氯化钙 CaCl₂ | 110.978 |
| `hac` | 乙酸 CH₃COOH（C₂H₄O₂） | 60.052 | | `kcl` | 氯化钾 KCl | 74.548 |
| `nahco3` | 碳酸氢钠 NaHCO₃ | 84.006 | | `agno3` | 硝酸银 AgNO₃ | 169.874 |

说明：试剂 id 与 `web/src/catalog.ts` / `web/src/domain/data/species.ts` 一致（乙酸为 `hac`）。阶段 1 的 13 种界面试剂为 `hcl`、`naoh`、`h2so4`、`cuso4`、`nacl`、`na2co3`、`h2o`、`koh`、`cacl2`、`hac`、`nahco3`、`kcl`、`agno3`（左列 10 种 + 右列 `cacl2`、`kcl`、`agno3`）；其余 7 种（`nh4cl`、`bacl2`、`na2so4`、`baso4`、`agcl`、`caco3`、`cuoh2`）为基准/登记固体涉及的补充物质。**v0.8.0 起界面库存改用阶段 2 的 `stage2Registry`，把已登记安全/来源信息的 `nh4cl`、`bacl2` 一并展示，共 15 种可加入试剂**；`na2so4`、`baso4`、`agcl`、`caco3`、`cuoh2` 仍不在试剂库中。

以上摩尔质量为按 §2.2 数值的**加权求和计算值**（未考虑结晶水；试剂按无水/界面标示形态）。实际试剂若为水合物（如 CuSO₄·5H₂O 等）需另计；本阶段界面试剂按化学式计。若数据层存 `molarMass`，须带 `derivedFrom: ciaaw-atomic-weights` 与计算日期/公式说明；更稳妥是运行时由原子量计算。

## 3. 25 °C 平衡常数、R 与 CO₂ 亨利常数（B 部分）

### 3.1 推荐采用值总表

| 数据键（建议） | 符号/反应 | 推荐值 | 有效数字 | 温度/条件 | sourceId | 原文定位 locator | 状态 |
|---|---|---|---|---|---|---|---|
| `kw` | Kw = [H⁺][OH⁻]（水的离子积） | **1.0×10⁻¹⁴** | 2 | 25 °C，水溶液 | `openstax-chemistry-2e` | §14.1 *Brønsted-Lowry Acids and Bases*（“Autoionization of Water” 段：“at 25 °C, Kw has a value of 1.0 × 10⁻¹⁴”）https://openstax.org/books/chemistry-2e/pages/14-1-bronsted-lowry-acids-and-bases | 已核验，采用 |
| `ka_nh4` | NH₄⁺ ⇌ H⁺ + NH₃ 的 Ka | **5.6×10⁻¹⁰** | 2 | 25 °C | `openstax-chemistry-2e` | §14.3 *Relative Strengths of Acids and Bases*：由 NH₃ 的 Kb = 1.8×10⁻⁵ 与 Kw = 1.0×10⁻¹⁴ 推得 “Ka for NH₄⁺ = 5.6 × 10⁻¹⁰”（原文位于 NH₄⁺ 例题解析；**不在附录 H**）https://openstax.org/books/chemistry-2e/pages/14-3-relative-strengths-of-acids-and-bases | 已核验，采用（推导值；Kb(NH₃) 见附录 I） |
| `ka_acetic` | CH₃COOH ⇌ H⁺ + CH₃COO⁻ | **1.8×10⁻⁵** | 2 | 25 °C | `openstax-chemistry-2e` | Appendix H, 表 H1 *Ionization Constants of Weak Acids*，acetic 行（CH₃CO₂H）https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids | 已核验，采用 |
| `ka1_carbonic` | “H₂CO₃” ⇌ H⁺ + HCO₃⁻（见 §3.2 口径说明，数据层按 H₂CO₃* = CO₂(aq)+H₂CO₃ 使用） | **4.3×10⁻⁷** | 2 | 25 °C | `openstax-chemistry-2e` | Appendix H, 表 H1，carbonic 行（H₂CO₃）第一个值 https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids | 已核验，采用（口径见 §3.2） |
| `ka2_carbonic` | HCO₃⁻ ⇌ H⁺ + CO₃²⁻ | **4.7×10⁻¹¹** | 2 | 25 °C | `openstax-chemistry-2e` | Appendix H, 表 H1，carbonic 行第二个值（注意：同页无障碍摘要误作 5.6×10⁻¹¹，见 §3.2） | 已核验，采用可见表值 |
| `ksp_baso4` | BaSO₄(s) ⇌ Ba²⁺ + SO₄²⁻ | **1.1×10⁻¹⁰** | 2 | “room temperature”（室温，按 25 °C 参考） | `iupac-didac-e16` | E16 正文 BaSO₄ 示例：“The solubility product at room temperature … [Ba²⁺]e[SO₄²⁻]e is constant at 1.1 x 10-10” https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm | 已核验（索引摘要核对；直连 403）；**不采用 OpenStax 2.3×10⁻⁸** |
| `ksp_agcl` | AgCl(s) ⇌ Ag⁺ + Cl⁻ | **1.6×10⁻¹⁰** | 2 | 25 °C | `openstax-chemistry-2e` | Appendix J, 表 J1 *Solubility Products*，silver 组 AgCl 行 https://openstax.org/books/chemistry-2e/pages/j-solubility-products | 已核验，采用 |
| `ksp_caco3` | CaCO₃(s) ⇌ Ca²⁺ + CO₃²⁻ | **8.7×10⁻⁹** | 2 | 25 °C | `openstax-chemistry-2e` | Appendix J, 表 J1，calcium 组 CaCO₃ 行（同页） | 已核验，采用 |
| `ksp_cuoh2` | Cu(OH)₂(s) ⇌ Cu²⁺ + 2 OH⁻ | **2.2×10⁻²⁰** | 2 | 25 °C | `openstax-chemistry-2e` | Appendix J, 表 J1，copper 组 Cu(OH)₂ 行（同页） | 已核验，采用 |
| `r_gas` | 摩尔气体常数 R | **8.314462618 J·mol⁻¹·K⁻¹**（精确值，无不确定度） | 精确 | 定义值（SI 2019；CODATA 2022 推荐） | `nist-codata-2022` | NIST CODATA 2022, “molar gas constant” 数值页：Numerical value 8.314 462 618... J mol⁻¹ K⁻¹；Standard uncertainty (exact)；Relative standard uncertainty (exact) https://physics.nist.gov/cgi-bin/cuu/Value?r | 已核验，采用 |
| `henry_k0_co2` | CO₂ 亨利常数（淡水，S=0） | **0.034061037478270446 mol·kgw⁻¹·atm⁻¹**（计算值） | 见公式（计算全精度；报告可给 0.034061） | 298.15 K，淡水 S=0，1 atm 基准 | `weiss-1974`（转引核对 `dickson-goyet-1991` p.100） | Weiss (1974) 淡水参数化：ln K₀ = −60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100)；T=298.15 K 复算 ln K₀ = −3.379601143898217 → K₀ = 0.034061037478270446 https://doi.org/10.1016/0304-4203(74)90015-2 | 已核验的参考模型常数（公式+复算）；论文非开放许可 |

辅助/推导用值（可不入库，但建议在注释中可追溯）：

- `kb_nh3` = 1.8×10⁻⁵（25 °C，OpenStax Chemistry 2e Appendix I，表 I1 *Ionization Constants of Weak Bases*，ammonia 行；https://openstax.org/books/chemistry-2e/pages/i-ionization-constants-of-weak-bases ）。由 `kw / kb_nh3` = 1.0×10⁻¹⁴ / 1.8×10⁻⁵ = 5.555…×10⁻¹⁰，两位有效数字即 5.6×10⁻¹⁰，与 §14.3 给出值一致。若数据层直接存 `ka_nh4 = 5.6e-10`，附 `derived: "Kw/Kb(NH3)"` 更完整；若用计算值 5.555…e-10 须注明未按原文两位有效数字舍入。
- `R` 的 L·atm 换算：R = 8.314462618×1000/101325 = **0.08205736607944732 L·atm·mol⁻¹·K⁻¹**（由精确值换算；阶段 0 基准中 R = 0.082057366）。数据层建议只存 SI 的 R，换算在计算层进行。
- `kw` 之外的其他温度 Kw：OpenStax §14.1 仅示例性给出 80 °C、100 °C 数值（用于说明 Kw 随温度变化），**不纳入已核验数据层**，本阶段只登记 25 °C。
- `ka1/ka2` 的其他温度、Ksp 的其他温度、Henry 的其他温度与盐度：**未纳入**；本阶段只登记 25 °C（K₀ 仅 298.15 K、S=0）。

### 3.2 碳酸体系口径（重要，避免与真实 H₂CO₃ 混淆）

- OpenStax 附录 H 的表头把物种写作 **H₂CO₃**，两个值 4.3×10⁻⁷ 与 4.7×10⁻¹¹。这是教材常用的“表观碳酸”口径：把溶解的 CO₂(aq) 与少量真实 H₂CO₃ 合并为 H₂CO₃*（常写作 H₂CO₃* 或 CO₂(aq)+H₂CO₃），故 `Ka1(H₂CO₃*)` ≈ 4.3×10⁻⁷（25 °C）。真实 H₂CO₃ 的第一级电离常数约为 2.5×10⁻⁴（本阶段**未**从开放来源核验，不给入数据层）。
- 因此数据层键名建议 `ka1_carbonic_apparent` 或 `ka1_h2co3_star`，并附 `convention: "H2CO3* = CO2(aq) + H2CO3 (apparent)"`；**不要**把它标成真实 H₂CO₃ 的 Ka。阶段 0 的 `referenceCarbonateGas` 使用 `Ka₁(H₂CO₃)=4.3×10⁻⁷` 与本口径一致，可保留；建议在基准/注释中写明 “H₂CO₃*（CO₂(aq)+H₂CO₃ 表观）”。
- 附录 H 可见表 HCO₃⁻ 第二值为 **4.7×10⁻¹¹**；同页无障碍/隐藏数据摘要写 “5.6 times ten superscript negative 11”，属页面内部不一致。采用可见表 4.7×10⁻¹¹；建议数据层 `note` 记录该冲突。若后续引入其他来源的 5.6×10⁻¹¹（热力学/不同离子强度口径）应作为另一条带条件的值，不覆盖本条。
- OpenStax 附录 H 没有 NH₄⁺；Ka(NH₄⁺) 来源是 §14.3 的推导结论（见上）。

### 3.3 BaSO₄ Ksp 冲突与取舍（必须写入基准/数据层注释）

| 来源 | 值 | 温度 | 备注 |
|---|---|---|---|
| IUPAC DIDAC E16（阶段 0 已用） | **1.1×10⁻¹⁰** | “room temperature”（室温；阶段 0 按 25 °C 参考） | 推荐采用；对应理想溶解度 s=√Ksp=1.048808848×10⁻⁵ mol·kgw⁻¹（阶段 0 基准）。 |
| OpenStax Chemistry 2e 当前版 Appendix J（表 J1） | 2.3×10⁻⁸ | 25 °C | 与 IUPAC/公认值差约 209 倍；**判定为异常/不宜采用**，仅记录。 |
| 常见教材/文献（本轮未逐项核验，仅作背景） | 约 1.1×10⁻¹⁰ | 25 °C | 如以溶解度 ~1.05×10⁻⁵ M 反推约 1.1×10⁻¹⁰；不作为数据层来源。 |

**建议**：
- 数据层 `ksp_baso4 = 1.1e-10`，`sourceId: "iupac-didac-e16"`，`condition: "室温（≈25 °C）"`，`note: "OpenStax Chemistry 2e 2026 当前版 Appendix J 列 2.3×10⁻⁸，与本值和公认值严重不符，已排除；见 docs/DATA_SOURCES.md §3.3"`。
- 基准中的 `referenceCarbonateGas` 与 BaSO₄ 参考模型保持原值（1.1×10⁻¹⁰），不因 OpenStax 附录 J 改动；在基准报告/注释记录冲突。
- 不建议把 OpenStax 的 2.3×10⁻⁸ 作为“另一来源值”做平均或不确定度——它是错误数据，应排除。
- 若 schema 有 `alternatives`/`conflicts` 字段，可记录 `{ sourceId: "openstax-chemistry-2e", value: 2.3e-8, decision: "rejected", reason: "与 IUPAC E16 及已知溶解度矛盾" }`；若无，写进 `notes`。

### 3.4 气体常数 R（NIST CODATA 2022）

- 推荐值：**R = 8.314462618 J·mol⁻¹·K⁻¹**，数值与不确定度均为 **exact**（“Standard uncertainty: exact; Relative standard uncertainty: exact”）；来源 NIST CODATA 2022（https://physics.nist.gov/cgi-bin/cuu/Value?r ，访问 2026-12-17）。在现行 SI 中 R 由定义常数（k、N_A 等）确定，故为精确值而非测量值。单位 J·mol⁻¹·K⁻¹ 等价于 Pa·m³·mol⁻¹·K⁻¹、kg·m²·s⁻²·mol⁻¹·K⁻¹。
- 换算：0.08205736607944732 L·atm·mol⁻¹·K⁻¹（1 atm = 101325 Pa；1 L = 10⁻³ m³），0.08314462618 L·bar·mol⁻¹·K⁻¹。建议数据层存 SI 精确值，换算在计算层做；阶段 0 的 `R = 0.082057366` 为 L·atm 口径，与换算一致（截断至 9 位）。
- 许可：NIST 信息视为公开信息、可复制分发，建议致谢（非版权作品）；`public-domain`。

### 3.5 CO₂ 亨利常数（Weiss 1974 淡水参数化）— 复算与许可

- **公式（淡水，盐度 S=0）**：
  `ln K₀ = A1 + A2·(100/T) + A3·ln(T/100)`
  其中 A1 = −60.2409、A2 = 93.4517、A3 = 23.3585；T 为热力学温度（K）。来源：Weiss (1974), *Marine Chemistry* 2(3):203–215, DOI 10.1016/0304-4203(74)90015-2；公式转录经 Dickson & Goyet (1991) 手册 p.100（阶段 0 报告记录 IAEA INIS PDF 可访问）。海水盐度项（B1–B3、S）本阶段**未**登记、未核验。
- **复算（本机 Node 26）**：T = 298.15 K → (100/T)=0.335402984…；ln(T/100)=ln(2.9815)=1.092400…；ln K₀ = **−3.379601143898217**；K₀ = exp(ln K₀) = **0.034061037478270446 mol·kgw⁻¹·atm⁻¹**。与 `web/src/feasibility/benchmarks.ts` 中 `referenceCarbonateGas` 的 `henryK0` 完全一致（`Math.exp(-60.2409 + 93.4517*(100/T) + 23.3585*Math.log(T/100))`，T=298.15），复算通过。
- **单位/条件**：mol·kgw⁻¹·atm⁻¹（每千克水、每 atm 分压）；纯水/淡水（S=0），298.15 K；压力基准为 1 atm 总压/分压。用于阶段 0 顶空–溶解 CO₂ 基准时，忽略活度、非理想性与碳酸二级电离；作为“参考模型常数”适用范围即该理想化模型，不外推到海水/高盐/其他温度而未核验。
- **能否标为“已核验参考模型常数”**：**可以**，但限定为“文献参数化 + 本机复算一致的参考模型常数”；证据是公式来源可追溯、系数与结果复算吻合，而不是本项目独立实验标定。建议字段：`status: "verified-reference-model"`，`model: "weiss-1974-freshwater"`, `validity: "S=0, T=298.15 K; ideal model"`，`note` 注明仅 298.15 K 已核验。
- **许可/引用**：Weiss (1974) 为 Elsevier 版权论文，Crossref 仅列 Elsevier TDM 许可，非开放获取/非开放许可；Dickson & Goyet (1991) 手册亦非开放许可。**引用方式**：引用原始论文（作者、年份、刊名、卷期页、DOI）与转引手册页码；只使用公式/系数/结果等事实，不复制论文正文、图表、PDF。数据层可记录 `sourceId: "weiss-1974"`，`locator: "Weiss (1974) freshwater K0 parameterization; coefficients as reproduced in Dickson & Goyet (1991), p.100"`，`secondarySourceId: "dickson-goyet-1991"`。不要将论文 PDF 或大段原文放入仓库/再分发。
- **其他温度**：公式本身可对若干 T 求值，但本轮只核验 298.15 K；数据层仅登记 25 °C 值，其他温度不标已核验。

### 3.6 温度依赖（统一说明）

本阶段**只登记 25 °C（298.15 K）值**：Kw、Ka、Ksp 均来自 25 °C 表头（IUPAC E16 为 “room temperature”，按 25 °C 参考并注明）；R 为定义常数（无温度条件）；K₀ 仅在 298.15 K 复算。**没有核验任何 0–100 °C 区间的温度依赖数据**，其他温度在数据层中不得标记为已核验或用于定量预测。若后续需要加热实验定量，应另行核查各常数温度依赖（如 van’t Hoff 参数或权威手册）并逐项登记。

## 4. 安全信息（C 部分）

**使用边界（必须随数据呈现）**：以下为纯物质/浓品（或粉尘）的 GHS 危险性要点及对应水溶液操作提示，**描述的是“若接触、误食、吸入或排放”的风险，不是说本项目 0.001–1 mol/L 水溶液具有同等程度危害，也不是“绝对安全”保证**。稀释可降低腐蚀/刺激程度，但 1 mol/L 的强酸、强碱仍有明显腐蚀或刺激性；所有操作按实验室规定佩戴护目镜/手套、通风、废液分类收集，并用实际配制浓度对应的 SDS 复核。GHS 分类信息为 PubChem 汇总的各国通报（含 ECHA C&L 通知），不同通报者可能不同，非监管裁定。

**来源与许可**：主来源 `pubchem`（CID 页与 PUG-View “GHS Classification” 节；聚合来源含 ECHA C&L 通知等，非商业使用应致谢 ECHA）；`icsc` 卡号来自 PubChem 记录中 “ILO-WHO International Chemical Safety Cards (ICSCs)” 来源，**其 `LicenseNote` 转引为 CC BY 4.0，但本项目最终不把 ICSC 标为 CC BY 4.0/开放许可，而按保守的 `citation-only` 登记**：ICSC 直连在本次核查环境返回 403，ILO 条款页与卡片正文均未能独立核实，也没有逐字抄录 ICSC 原文；下表中文为基于 GHS 危害要点与通用实验室常识的改写，不是官方译文，不整卡转载。无 ICSC 链接的 4 种（NaCl、H₂O、AgCl、Cu(OH)₂）仅依据 PubChem 条目，标为“仅 PubChem，待复核”。所有 URL 访问日期 2026-12-17。无 ICSC 链接的 4 种（NaCl、H₂O、AgCl、Cu(OH)₂）仅依据 PubChem 条目，标为“仅 PubChem，待复核”。所有 URL 访问日期 2026-12-17。

| 试剂 id | 名称 | CID / ICSC | 中文风险要点与防护（1–2 句） | 来源 URL |
|---|---|---|---|---|
| `hcl` | 盐酸 HCl | CID 313；ICSC 0163 | 氯化氢气体/浓盐酸具强腐蚀性，可造成严重皮肤灼伤和眼损伤；吸入酸雾可刺激呼吸道（浓品可致急性中毒）。0.001–1 mol/L 稀溶液仍应戴护目镜与手套、避免吸入酸雾；1 mol/L 仍有明显刺激/腐蚀性，溅及立即用大量清水冲洗。 | https://pubchem.ncbi.nlm.nih.gov/compound/313 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0163 |
| `naoh` | 氢氧化钠 NaOH | CID 14798；ICSC 0360 | 强碱，腐蚀性强：可致严重皮肤灼伤和眼损伤；1 mol/L 溶液仍具腐蚀性。称量防粉尘，戴护目镜、防化手套；溅及立即用大量清水冲洗并就医。 | https://pubchem.ncbi.nlm.nih.gov/compound/14798 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0360 |
| `h2so4` | 硫酸 H₂SO₄ | CID 1118；ICSC 0362 | 强酸/强腐蚀性，可致严重皮肤灼伤和眼损伤；稀释过程显著放热。1 mol/L 溶液仍需避免接触眼、皮肤；配制必须把酸缓慢加入水中并搅拌，切勿将水倒入浓酸，戴护目镜/手套。 | https://pubchem.ncbi.nlm.nih.gov/compound/1118 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0362 |
| `cuso4` | 硫酸铜(Ⅱ) CuSO₄ | CID 24462；ICSC 0751 | 吞食有害，可致皮肤/眼刺激；铜离子对水生生物毒性极高。避免粉尘和溶液入眼、入口；含铜废液单独收集，不得直排下水。 | https://pubchem.ncbi.nlm.nih.gov/compound/24462 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0751 |
| `nacl` | 氯化钠 NaCl | CID 5234；ICSC 未链接 | 低危险（部分 GHS 通报有眼刺激分类）；1 mol/L 以下食盐水通常刺激性低，但实验室溶液不可饮用、不可当作“绝对安全”，避免入眼。 | https://pubchem.ncbi.nlm.nih.gov/compound/5234 （仅 PubChem） |
| `na2co3` | 碳酸钠 Na₂CO₃ | CID 10340；ICSC 1135 | 碱性粉尘/溶液可刺激眼和皮肤，误食可致胃肠道刺激。称量时防粉尘，戴护目镜；溅入眼用大量清水冲洗。 | https://pubchem.ncbi.nlm.nih.gov/compound/10340 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1135 |
| `h2o` | 水 H₂O | CID 962；ICSC 未链接 | PubChem 未列 GHS 危险分类；按一般实验室卫生要求使用（不饮用实验用水），注意热水与玻璃器皿的常规安全。 | https://pubchem.ncbi.nlm.nih.gov/compound/962 （仅 PubChem） |
| `koh` | 氢氧化钾 KOH | CID 14797；ICSC 0357 | 强碱，腐蚀性强：可致严重皮肤灼伤和眼损伤；吞食有害。防粉尘，戴护目镜/防化手套；溅及立即用大量清水冲洗。 | https://pubchem.ncbi.nlm.nih.gov/compound/14797 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0357 |
| `cacl2` | 氯化钙 CaCl₂ | CID 5284359；ICSC 1184 | 可致眼刺激，吞食有害；溶解/稀释时可能放热。称量防粉尘入眼，配制时缓慢加入水中搅拌，戴护目镜。 | https://pubchem.ncbi.nlm.nih.gov/compound/5284359 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1184 |
| `hac` | 乙酸 CH₃COOH | CID 176；ICSC 0363 | 冰乙酸易燃，可致严重皮肤灼伤和眼损伤；稀溶液仍有刺激性酸味，可刺激眼和呼吸道。通风、戴护目镜/手套；浓品远离火源，溅及用大量清水冲洗。 | https://pubchem.ncbi.nlm.nih.gov/compound/176 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0363 |
| `nahco3` | 碳酸氢钠 NaHCO₃ | CID 516892；ICSC 1044 | PubChem 未列 GHS 分类；粉尘可刺激眼/呼吸道，与酸反应放出 CO₂，须防喷溅。一般实验室防护，避免粉尘入眼。 | https://pubchem.ncbi.nlm.nih.gov/compound/516892 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1044 |
| `kcl` | 氯化钾 KCl | CID 4873；ICSC 1450 | PubChem 未列 GHS 分类；低危险，粉尘可轻度刺激眼；大量误服可影响电解质平衡。一般实验室防护，避免粉尘入眼、勿误食。 | https://pubchem.ncbi.nlm.nih.gov/compound/4873 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1450 |
| `agno3` | 硝酸银 AgNO₃ | CID 24470；ICSC 1116 | 强氧化剂（可助燃），腐蚀性：可致严重眼损伤/皮肤灼伤；吞食有毒；接触皮肤/见光可析出银而染黑；对水生生物毒性极高。避光、远离可燃物，戴护目镜/手套；含银废液回收，不直排。 | https://pubchem.ncbi.nlm.nih.gov/compound/24470 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1116 |
| `nh4cl` | 氯化铵 NH₄Cl | CID 25517；ICSC 1051 | 吞食有害，对眼有刺激性，粉尘可刺激呼吸道。戴护目镜、避免粉尘与误食。 | https://pubchem.ncbi.nlm.nih.gov/compound/25517 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1051 |
| `bacl2` | 氯化钡 BaCl₂ | CID 25204；ICSC 0614 | 可溶性钡盐，吞食有毒，对眼/皮肤有刺激；对水生生物有害。严禁误食，防粉尘（护目镜/口罩/手套）；含钡废液单独收集。 | https://pubchem.ncbi.nlm.nih.gov/compound/25204 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0614 |
| `na2so4` | 硫酸钠 Na₂SO₄ | CID 24436；ICSC 0952 | 刺激性较低，粉尘/溶液可刺激眼；大量误服可致胃肠道不适。常规护目镜、避免粉尘入眼。 | https://pubchem.ncbi.nlm.nih.gov/compound/24436 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0952 |
| `baso4` | 硫酸钡 BaSO₄ | CID 24414；ICSC 0827 | 极难溶，但粉尘吸入可刺激呼吸道（职业粉尘限值针对可吸入颗粒）；PubChem 汇总有吞食有害分类。避免吸入粉尘、戴防尘口罩；按含钡废渣收集，不随意排放。 | https://pubchem.ncbi.nlm.nih.gov/compound/24414 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=0827 |
| `agcl` | 氯化银 AgCl | CID 24561；ICSC 未链接 | 难溶；见光或接触皮肤可析出银而染黑；对水生生物毒性极高；粉尘可刺激呼吸道。避免粉尘，戴手套；银盐废渣回收，不直排。 | https://pubchem.ncbi.nlm.nih.gov/compound/24561 （仅 PubChem） |
| `caco3` | 碳酸钙 CaCO₃ | CID 10112；ICSC 1193 | PubChem 未列 GHS 分类；低危险，但粉尘可刺激眼/呼吸道；遇酸放出 CO₂，加酸时防喷溅并通风。一般实验室防护。 | https://pubchem.ncbi.nlm.nih.gov/compound/10112 ；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=1193 |
| `cuoh2` | 氢氧化铜(Ⅱ) Cu(OH)₂ | CID 164826；ICSC 未链接 | 吞食有害，可致严重眼损伤/眼刺激；对水生生物毒性极高；受热分解。避免粉尘和误食，戴护目镜/手套；含铜废液/废渣回收。 | https://pubchem.ncbi.nlm.nih.gov/compound/164826 （仅 PubChem） |

**安全表核查备注**：

- GHS 汇总（见 `docs/evidence/ghs-summary-2026-12-17.json`）显示多数物质有多个通报来源；例如 CuSO₄ 的 GHS 汇总同时出现“刺激/有害”和“腐蚀/有毒”等不同通报分类，本表取较保守的共性要点并限定为浓品/粉尘。AgNO₃、AgCl、CuSO₄、Cu(OH)₂ 的水生毒性来自 GHS H400/H410 等汇总；NaCl、H₂O、NaHCO₃、KCl、CaCO₃ 的 PubChem GHS 页未给出分类，故相关描述为一般低危/刺激性说明，**不能据此宣称“无危害”**。
- 银盐染色：AgNO₃ 与 AgCl 接触皮肤/见光析出黑色银，属于常见化学常识性提示；AgNO₃ 的 GHS 汇总未单列“染色”H 语句，故在表中按操作提示给出，不当成 GHS 分类。同理，“稀释放热”（H₂SO₄、CaCl₂ 溶解）与“遇酸放 CO₂”为通用操作提示，非 GHS 语句。
- 无 ICSC 链接的 4 种（NaCl、H₂O、AgCl、Cu(OH)₂）标记“仅 PubChem”；NIOSH NPG 与 ICSC 原文未逐条抓取，作为后续人工复核项。若数据层需要更细的急救/暴露限值，应另行核验对应 ICSC 卡与 NIOSH NPG 条目。
- **ICSC 口径（最终）**：`sources.ts` 与本文件均按保守的 `citation-only` 登记——**不标 CC BY 4.0、不整卡转载**。为何保守：CC BY 4.0 只见于 PubChem 转引的 `LicenseNote`，ILO 官方条款页与卡片正文本次均返回 403、未独立核实，也未逐字核对卡片；只改写 GHS 危害要点并注明卡号，属于事实性引用与再表述，不依赖开放许可。<br>（若日后在可访问环境人工确认 ILO 版权页为 CC BY 4.0，可再评估是否升级为 `open-license`；在此之前不改变现有登记。）

## 5. 给数据层（`web/src/domain/data`）的直接建议（E 部分）

### 5.1 建议 sourceId 清单

**核心（建议纳入 sources.ts）**：
`openstax-chemistry-2e`、`ciaaw-atomic-weights`、`nist-codata-2022`、`iupac-didac-e16`、`weiss-1974`、`pubchem`、`icsc`、`niosh-pocket-guide`（备用核实来源，本轮未逐条引用）；
**课程依据（非化学数据）**：`moe-chemistry-curriculum-2020` —— 只用于 19 个引导实验的课程依据与章节锚点（`web/src/domain/data/guides.ts`、`docs/CURRICULUM_EXPERIMENTS.md`），不用于任何元素、物种、常数或基准值；`citation-only`，只引用课程要求与必做实验名称，不整本转载课标。
可选补充：`dickson-goyet-1991`（Weiss 公式转引核对）、`echa-clp`（GHS 上游溯源；如枚举不便可不单列）、`openstax-licensing-blog`（许可证据）。

**不应作为“已核验”数据来源**：`phreeqc-dat`、`npm-phreeqc-wasm`（`unverified-legacy`，阶段 0 遗留，未逐项清权）。

建议 provenance 分类取值：`openstax-chemistry-2e` → `noncommercial-sharealike`；`ciaaw-atomic-weights` / `iupac-didac-e16` / `weiss-1974` / `dickson-goyet-1991` / `moe-chemistry-curriculum-2020` → `citation-only`；`nist-codata-2022` / `pubchem` / `niosh-pocket-guide` → `public-domain`；`icsc` → **`citation-only`（保守）**——PubChem 的 ICSC `LicenseNote` 写明 CC BY 4.0，但 ILO 条款页本次 403 未能独立核实，故不按开放许可整卡再分发，只引用改写后的要点并署名；若日后人工打开 ILO 版权页确认 CC BY 4.0，可升级为 `open-license`。**ICSC 保守的理由再明确一次**：CC BY 4.0 仅有 PubChem 转引的二手记载，ILO 官方条款页与卡片正文本次均未取得（403），且本表未逐字核对卡片，只改写 GHS 危害要点并注明卡号；做不到“许可原文 + 卡片原文”双重确认，就不能标 CC BY 4.0 或整卡转载。

> 与实现的对照（2026-12-18 更新）：`web/src/domain/data/sources.ts` 登记的 11 个 sourceId 为 `ciaaw-atomic-weights`、`openstax-chemistry-2e`、`nist-codata-2022`、`iupac-didac-e16`、`weiss-1974`、`dickson-goyet-1991`、`pubchem`、`niosh-pocket-guide`、`icsc`、`moe-chemistry-curriculum-2020` 与新增的 `echa-clp-inventory`；其中 `icsc`、`moe-chemistry-curriculum-2020` 为保守的 `citation-only`。`elements.ts` 采用 CIAAW 2024 简略值，共 **12 种元素**（Fe 占位已于 v0.6.0 移除）。`constants.ts` 的键名与本表数值的对应：`kw`、`ka-nh4`、`ka-hac`、`ka1-h2co3`、`ka2-h2co3`、`ksp-baso4`、`ksp-agcl`、`ksp-caco3`、`ksp-cuoh2`、`henry-co2`、`gas-constant-r`；v0.6.0 未更换主值。安全字段及 `reviewScope`/`reviewedOn`/`niosh`/`echa` 以 §8.4 与 `reagents.ts` 为准。

### 5.2 数据层最终推荐值 + citation locator（可直接抄用）

**原子量（`ciaaw-atomic-weights`，版本 “CIAAW Standard Atomic Weights 2024 / Abridged 2024”；locator 建议 `https://ciaaw.org/abridged-atomic-weights.htm#<元素>`，摘要可写 “Abridged Standard Atomic Weights 2024, <元素>”）**

H 1.0080; C 12.011; N 14.007; O 15.999; Na 22.990; Cl 35.45; K 39.098; Ca 40.078; Cu 63.546; Ag 107.87; S 32.06; Ba 137.33; Fe 55.845。单位 g·mol⁻¹（原子量无量纲，数值上等于 g·mol⁻¹ 的摩尔质量常数）。

**常数（sourceId → locator → 值）**

| 键 | 值（数值型） | sourceId | 建议 citation locator 文本 |
|---|---|---|---|
| `kw` | `1.0e-14` | `openstax-chemistry-2e` | `Chemistry 2e, §14.1 Brønsted-Lowry Acids and Bases, "Autoionization of Water"; 25 °C` + URL |
| `ka_nh4` | `5.6e-10` | `openstax-chemistry-2e` | `Chemistry 2e, §14.3 Relative Strengths of Acids and Bases, NH4+ example (Ka = Kw/Kb(NH3), Kb(NH3)=1.8e-5); 25 °C` + URL（**不是 Appendix H**） |
| `ka_acetic` | `1.8e-5` | `openstax-chemistry-2e` | `Chemistry 2e, Appendix H Table H1, acetic acid (CH3CO2H) row; 25 °C` + URL |
| `ka1_carbonic` | `4.3e-7` | `openstax-chemistry-2e` | `Chemistry 2e, Appendix H Table H1, carbonic acid (H2CO3) row, first value; 25 °C; apparent H2CO3* convention` + URL |
| `ka2_carbonic` | `4.7e-11` | `openstax-chemistry-2e` | `Chemistry 2e, Appendix H Table H1, carbonic acid (H2CO3) row, second value; 25 °C` + URL |
| `ksp_baso4` | `1.1e-10` | `iupac-didac-e16` | `IUPAC DIDAC E16, BaSO4 example, "solubility product at room temperature … 1.1 x 10-10"` + URL；note 记录 OpenStax Appendix J 的 2.3e-8 已排除 |
| `ksp_agcl` | `1.6e-10` | `openstax-chemistry-2e` | `Chemistry 2e, Appendix J Table J1, silver group, AgCl; 25 °C` + URL |
| `ksp_caco3` | `8.7e-9` | `openstax-chemistry-2e` | `Chemistry 2e, Appendix J Table J1, calcium group, CaCO3; 25 °C` + URL |
| `ksp_cuoh2` | `2.2e-20` | `openstax-chemistry-2e` | `Chemistry 2e, Appendix J Table J1, copper group, Cu(OH)2; 25 °C` + URL |
| `r_gas` | `8.314462618` | `nist-codata-2022` | `NIST CODATA 2022, molar gas constant, numerical value 8.314 462 618... J mol-1 K-1; exact` + https://physics.nist.gov/cgi-bin/cuu/Value?r |
| `henry_k0_co2` | `0.034061037478270446` | `weiss-1974` | `Weiss (1974), Marine Chemistry 2(3):203–215, freshwater K0 parameterization; T=298.15 K; verified by recomputation; coefficients as transcribed in Dickson & Goyet (1991) p.100` + DOI |

**安全数据**：每条 `safety` 建议 `{ textZh, sourceIds: ["pubchem", "icsc"], cid, icscId?, note: "GHS 汇总/ICSC；浓品与稀溶液区分；非绝对安全" }`。20 条要点见 §4；对应 URL 与 ICSC 编号见 §4 表及 `docs/evidence/icsc-cards-2026-12-17.tsv`。

**基准参考值**：阶段 0 的 `referenceCarbonateGas`（K₀=0.034061037478270446、Ka₁=4.3e-7、R=0.082057366 L·atm 换算等）与 BaSO₄ 参考模型（Ksp=1.1e-10）均与本次推荐一致，可保持；需在基准/注释中补充：① OpenStax 许可为 CC BY-NC-SA 4.0；② Ka(NH₄⁺) 的 locator 为 §14.3；③ BaSO₄ 与 OpenStax 附录 J 的冲突记录；④ H₂CO₃* 表观口径；⑤ K₀ 仅 298.15 K、S=0 的参考模型常数，论文非开放许可。

### 5.3 许可归属文本（建议放 THIRD_PARTY_NOTICES 或数据来源页）

- `OpenStax, Chemistry 2e` — © OpenStax, Rice University；CC BY-NC-SA 4.0；https://openstax.org/books/chemistry-2e/pages/1-introduction ；本项目的数值摘录/换算/中文改写在非商业前提下按相同许可共享；不得用于 LLM 训练/摄取（未经 OpenStax 书面许可）。
- `CIAAW` — © CIAAW 2007–2024；Standard Atomic Weights 2024；https://ciaaw.org/atomic-weights.htm （仅引用数值）。
- `NIST CODATA 2022` — https://physics.nist.gov/cgi-bin/cuu/Value?r （公开信息，致谢 NIST）。
- `IUPAC DIDAC E16` — https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm （许可未声明；仅引用单个事实 1.1×10⁻¹⁰）。
- `Weiss (1974)` — Marine Chemistry 2(3):203–215；DOI 10.1016/0304-4203(74)90015-2；© Elsevier；仅引用公式与结果。
- `PubChem` — NIH/NLM/NCBI；https://pubchem.ncbi.nlm.nih.gov/ ；NLM 汇编，第三方节按其声明（GHS 汇总含 ECHA C&L 通知，非商业使用致谢 ECHA）。
- `ILO–WHO ICSC` — PubChem 记录的 `LicenseNote` 虽转引为 Creative Commons CC BY 4.0，但未独立核实 ILO 条款页、未逐字核对卡片正文，本项目**不标 CC BY 4.0、不整卡转载**，按保守 `citation-only` 处理：只引用改写后的 GHS 危害要点并署名 ILO/WHO（ICSC 卡号取自 PubChem 来源映射）；https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=… 。
- `NIOSH Pocket Guide` — NIOSH/CDC，Public Domain；https://www.cdc.gov/niosh/npg/default.html 。
- `中华人民共和国教育部《普通高中化学课程标准（2017年版2020年修订）》` — 教材〔2020〕3号，官方通知 https://jsj.moe.gov.cn/n2/1/1/1507.shtml ；仅作 19 个引导实验的课程依据，`citation-only`，只引用课程要求与必做实验名称，不整本转载。

## 6. 未完成、不确定与待复核项

1. **IUPAC DIDAC E16 页面未直接取得**：直连 `list.iupac.org` 与 `rsync.iupac.org` 均 403（反爬）；数值 1.1×10⁻¹⁰ 来自公开搜索索引对官方 rsync 页面的摘要，与阶段 0 记录一致。许可页面未取得，故按 `citation-only` 处理。若要更硬的证据，需在可访问网络环境人工打开页面并存档（本环境已记录 403 响应哈希）。
2. **OpenStax 许可**：本次确认当前（2026-07-08 Web 版）为 CC BY-NC-SA 4.0；未去 Wayback 核实历史上是否曾为 CC BY 4.0（不必要，以当前版为准）。未来计划若涉商业用途需重新评估/取得 OpenStax 许可。
3. **BaSO₄ 的 OpenStax 值 2.3×10⁻⁸ 原因未查明**；仅确认当前页面确实如此。建议项目把此冲突写入基准说明，避免其他成员误用 OpenStax 值。
4. **ICSC 直连 403**：卡号来自 PubChem 记录中的 ICSC 来源映射，未逐字核对卡片正文；安全中文为 GHS 要点改写。ICSC 的 CC BY 4.0 只见于 PubChem 的 `LicenseNote` 转引，ILO 版权页未打开确认，故最终按保守 `citation-only` 登记：不标 CC BY 4.0、不整卡转载；待人工核实条款页后再评估是否升级。
5. **NIOSH Pocket Guide 未逐条对照**；本轮仅登记来源与公有领域状态。若要求“NIOSH 已核验”，需逐项抓取 NPG 条目。
6. **ECHA C&L 原始通知未直接打开**；GHS 分类为 PubChem 汇总（含多通报者）。对于 NaCl、H₂O、NaHCO₃、KCl、CaCO₃，PubChem 无 GHS 分类，安全描述为低危/一般防护性提示而非分类结论。
7. **温度依赖未核验**：仅 25 °C 值；无其他温度数据登记。
8. **真实 H₂CO₃ 的 Ka 约 2.5×10⁻⁴ 未核验**；仅说明口径，不进入数据层。
9. **Dickson & Goyet (1991) PDF 本轮未重新打开**；其 p.100 转引来自阶段 0 报告记录；Weiss 公式/系数与结果已本机复算。Weiss 原文具体公式编号/页码本轮未取得（未订阅），故 locator 不写公式号，仅写 “freshwater K0 parameterization, coefficients as reproduced in Dickson & Goyet (1991), p.100”。
10. **元素范围**：已核 13 种元素（含 Fe 备用）；如后续基线涉及其他元素（如 Mn、I、Pb 等）需按同一 CIAAW 2024 来源追加并核对。摩尔质量为按简略原子量的计算值，未计结晶水。
11. `phreeqc.dat` / npm WASM 未在本阶段重新核查；维持阶段 0 结论，不进入阶段 1 已核验数据层。

## 7. 证据文件与复现

- `docs/evidence/source-audit-2026-12-17.md`：各 URL 的抓取状态、关键原文摘录、抓取文件 SHA-256、复算命令与结果。
- `docs/evidence/ghs-summary-2026-12-17.json`：20 种物质的 PubChem CID、Signal、GHS H 语句去重汇总（由 PUG-View `GHS Classification` 节解析）。
- `docs/evidence/icsc-cards-2026-12-17.tsv`：物质 → PubChem CID → ICSC 卡号/URL/LicenseNote 的映射（取自上一步 PUG-View 记录）。
- 抓取环境：本机 Node.js v26.7.0，`node --use-system-ca` 直连 HTTPS；OpenStax 个别请求超时后重试成功；UA 为普通浏览器 UA。全部访问日期 2026-12-17（Asia/Hong_Kong）。
- 复算：`lnK0 = -60.2409 + 93.4517*(100/298.15) + 23.3585*Math.log(298.15/100)` → −3.379601143898217，exp → 0.034061037478270446；`R*1000/101325` → 0.08205736607944732；摩尔质量按 §2.2 求和（三位小数见 §2.3）。
- **核查日期不变**：全文件核查/访问日期仍为 **2026-12-17**；收尾只补登 `moe-chemistry-curriculum-2020`（教育部课标，课程依据）并明确 ICSC 保守 `citation-only` 口径，未新增网页抓取或改动既有数值结论。

## 8. 2026-12-18 验收修订（本节的更新优先于前文已过时表述）

访问日期：**2026-12-18**。独立审计报告与原始摘录见 [`docs/evidence/source-audit-2026-12-18.md`](evidence/source-audit-2026-12-18.md)；安全直接核对见 [`docs/evidence/safety-direct-audit-2026-12-18.md`](evidence/safety-direct-audit-2026-12-18.md)。本修订**没有暗改常数主值**，只补证据、状态与披露。

### 8.1 来源登记变化

- 新增 `echa-clp-inventory`（ECHA C&L Inventory 自有 API，2026-12-18 核对分类聚合）。来源登记由 10 条增至 **11 条**。
- `icsc` 由“未逐字核对”升级为 INCHEM 镜像全文直读核对（11 个试剂名、10 张卡；ILO 主站仍 403，版本是否为最新未证）；`niosh-pocket-guide` 由未逐条升级为 6 条原始记录直读核对（cdc.gov 返回 200，页面未明示版本日期）；ECHA 摘要由 PubChem 汇总改为 11/11 试剂的 ECHA 分类聚合核对，**原始通知/卷宗仍未打开**。
- OpenStax 当前许可为 **CC BY-NC-SA 4.0**，并有禁止未经书面许可用于 LLM 训练/生成式 AI 的说明；仅作当前非商业教学研究引用，未来商用须换源或取得许可。旧“CC BY 4.0”表述不再使用。
- 原始来源复核仍仅覆盖 25 °C、1 bar；安全来源核对不等于教师或专业人员审核。

### 8.2 两处冲突的独立复核结论

1. **BaSO₄ 的 OpenStax 2.3×10⁻⁸**：当前 Chemistry 2e、Atoms First 2e、Chemistry 1e 三版页面一致；McGraw-Hill 手册将“Barium oxalate”列为 2.3×10⁻⁸，与 BaC₂O₄·2H₂O 的 Ksp 量级相符，高度疑似串值/错值，但**未取得 OpenStax 官方 errata 确认**，不写成已证根因。主值继续采用 IUPAC DIDAC E16 的 1.1×10⁻¹⁰（仍只有搜索索引一手缺口），并保留 2.3×10⁻⁸ 备选；USGS `wateq4f.dat` 的值 `1.07×10⁻¹⁰` 作为一手数据库对照。
2. **HCO₃⁻ 的 Ka₂**：现行 OpenStax Chemistry 2e 可见表为 4.7×10⁻¹¹，但同页 `<table data-summary>` 无障碍文本仍为 5.6×10⁻¹¹；PSU 2018 改编版可见表为 5.6×10⁻¹¹，提示原表可能改过而摘要未同步。USGS `phreeqc.dat` 的 `log_k`（`CO3-2 + H+ = HCO3-` 10.329；`CO3-2 + 2H+ = CO2 + H2O` 16.681）换算 Ka₁≈4.45×10⁻⁷、Ka₂≈4.69×10⁻¹¹，支持 4.7×10⁻¹¹ 量级；Ka₁ 与现用 OpenStax 4.3×10⁻⁷ 相差约 +3.5%。**两值继续保留并披露**，未取得 OpenStax errata 确认。

### 8.3 USGS 一手数据库对照（未替换主值）

- `phreeqc.dat`（仓库 vendor 副本）提供 Kw `log_k -14`、NH₄⁺ `log_k -9.252`、碳酸 Ka₁/Ka₂、CO₂ 等；`wateq4f.dat` 提供 BaSO₄ `1.07×10⁻¹⁰` 等。它们来自 USGS 发行包，可与 OpenStax 教学值互证，但数据库汇编权仍未逐项清权。
- 若未来为商用或“全部一手可核”而全面换到 USGS，需要同步修改至少 5 个常数主值、基准参考模型、误差证据与测试并重新验收；本版不静默执行。建议作为阶段 2 前置决策项，由负责人选择：保持教学值并披露 / 切换到可核 USGS 值 / 其他授权来源。

### 8.4 安全文本修订（11 个试剂的复核）

- 对 10 张 ICSC 全文、6 条 NIOSH NPG、13 条 ECHA C&L 聚合逐项核对后，修正了 CuSO₄、KOH、AgNO₃、KCl、Na₂CO₃、NaHCO₃ 等无直接逐字依据或超出卡片范围的表述；其余条目的依据/局限补记在 `reviewScope` 与 `reviewedOn`。详见 `safety-direct-audit-2026-12-18.md` 与 `reagents.ts` 的 `safety`/`reviewScope` 字段。
- 仍未取得 ECHA 原始通知、ILO 主站实时页、NIOSH 实时页；ICSC 卡号和 NIOSH 条目号以直接核对记录为准。中文安全摘要始终是教学改写，不声称逐字转录。

### 8.5 元素与范围（更正前文第 6 节第 10 条）

- v0.6.0 起移除未使用的 Fe 元素占位；元素表为 **12 种元素**（H、C、N、O、Na、Cl、K、Ca、Cu、Ag、S、Ba），阶段 1 的 13 种界面试剂与 24 种物种/化学式均有对应组成；v0.8.0 新增到界面的 `nh4cl`、`bacl2` 只含这些已登记元素，**没有新增元素或物种，也未追加安全/来源数据**。Fe 不再出现在元素/允许元素集合中，也不再声称“备用”。
- `FeSO₄` 不在本轮登记范围；如后续需要含 Fe 试剂，按 CIAAW 2024 与安全来源流程重新登记。温度依赖、其他压力/浓度区间仍未登记。

### 8.6 仍未完成 / 未变

- IUPAC E16 一手原文仍 403（只有索引摘要与 USGS 对照）；OpenStax errata 官方状态未取得。
- 教材实验页码与精确用量未逐项公开核实（`CURRICULUM_EXPERIMENTS.md` 仅为课程依据与教学映射，不声称对应教材具体页码/用量）。
- 商业使用前需重新评估 OpenStax 非商业许可与 USGS 数据库第三方汇编权；本版不构成法律清权。
- `phreeqc.dat` 与 npm WASM 的权利/构建状态详见阶段 0 报告 §12；**v0.6.0 已从官方同版源码重建 Node CLI WASM 并完成原生交叉验证，但浏览器仍加载 npm 预编译件**。v0.6.0 时主实验台只有只读数据与登记记账；**v0.8.0 起已通过浏览器 Worker 接入阶段 2 受控模型**，仍沿用 npm 预编译资产，模型假设、守恒账、`verified`/`estimated`/`no-reaction`/`outside-model` 状态与未关闭风险见 `docs/CALCULATION_MODEL.md` §13 与阶段 0 报告 §12.9。

### 8.7 v0.8.0 阶段 3 数据范围更新（2026-12-19）

- 本节更新 §8.5/§8.6 中“仅 13 种界面库存、未接入定量”的旧状态：界面、试剂库和「数据与来源」改用 `stage2Registry`，展示阶段 2 已登记安全/来源的 `nh4cl`、`bacl2`，共 **15 种试剂、12 条来源、4 条模型边界**；11 个常数、24 个物种/化学式、19 条引导的条目数不变。**没有新增或改写常数主值、安全文本、来源许可标签或反应规则**，仅把 `v1-equilibrium-0.7.0` 的 `supportedGuides` 从空设为 `acid-base`、`gas`、`precipitation`。
- 守恒审计页仍直接调用域层函数：静态登记计数保持原样，另单列当前实验台实时结果的状态与元素/电荷守恒账；没有状态或等待/失败时不伪造通过。主实验台现在可显示经阶段 2 计算、守恒审计通过的数值，但 `verified` 仅指“给定的归一化模型输入在边界内被规则/数据/内核覆盖”；实验台把加入液体的体积按 **1.00 mL≈1.00 g 水**折算水量是界面公开声明的假设（显示在结果假设中），不是测量、标定或静默默认；两项 `estimated/medium` 及所有未关闭来源/许可风险继续如实显示。
