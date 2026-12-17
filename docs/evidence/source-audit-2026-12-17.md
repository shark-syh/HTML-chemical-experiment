# 来源核查原始记录（2026-12-17）

配套文档：`docs/DATA_SOURCES.md`。本文件保存抓取状态、原文摘录、SHA-256 与复算结果，供复核；抓取到的原始 HTML/JSON 未放入仓库（体积大且部分为第三方版权内容），只保留短摘录与哈希。

环境：Windows；Node.js v26.7.0；`node --use-system-ca` 直连；访问日期 2026-12-17（Asia/Hong_Kong）。

## 1. 抓取状态与文件哈希（原始 HTML，缓存在本机临时目录）

| 名称 | URL | HTTP | 字节 | SHA-256 |
|---|---|---|---|---|
| openstax-preface | https://openstax.org/books/chemistry-2e/pages/preface | 200 | 330694 | 8029ef2b2582fe7bc768d7bc14c34e536c90d667a0f9873d9e4b17ab4920c48a |
| openstax-h | https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids | 200 | 329630 | 3ee858efdfed07c27bafe229e2add0ae9e2524df09917c66079c0ad589e9535b |
| openstax-i | https://openstax.org/books/chemistry-2e/pages/i-ionization-constants-of-weak-bases | 200 | 290398 | 84a25b4caf48f610ca4e3d0cc66bd6451e4905a1730d13036ab12328070d9d4c |
| openstax-j | https://openstax.org/books/chemistry-2e/pages/j-solubility-products | 200 | 322129 | 7b94c3f404cef9fe3129c33b4206e6c844aa0477410f1bfec55ac742f949406b |
| openstax-14-1 | https://openstax.org/books/chemistry-2e/pages/14-1-bronsted-lowry-acids-and-bases | 200 | 340427 | 8f5adf7f55321906b1cc18e7c8e99547a303f4829975a8a1c5a84554f27ff0ab |
| openstax-14-3 | https://openstax.org/books/chemistry-2e/pages/14-3-relative-strengths-of-acids-and-bases | 200 | 490083 | 5c289eba1b8a4dde24963f34c7840edbd83126fdbc39dd67ffe929fea93719e0 |
| openstax-2-5 | https://openstax.org/books/chemistry-2e/pages/2-5-the-periodic-table | 200 | 337443 | fa1eb88cf2806576a10890db53aaa3268e7c06534598f685598028a1778d080a |
| ciaaw-atomic-weights | https://ciaaw.org/atomic-weights.htm | 200 | 21501 | b48282594b1fb01eee3cbc9d469ce5e3483b628157ea1b09ede33e3476895cf2 |
| ciaaw-abridged | https://ciaaw.org/abridged-atomic-weights.htm | 200 | 18489 | f9e9554471749c55a624aec55151922470a7f4104c62811eb194fed9731b907d |
| nist-r | https://physics.nist.gov/cgi-bin/cuu/Value?r | 200 | 8395 | 970316a71ece93c0f611f01684379448d534d728a0af79102fc5fe7e10ef171d |
| nist-copyright | https://www.nist.gov/copyrights-disclaimers (重定向自 /oism/copyrights) | 200 | 49917 | 15198a917f8bff8de3892bd951061a95121ec87e39ebb9574eff0f8bd15c70ba |
| pubchem-readme | https://ftp.ncbi.nlm.nih.gov/pubchem/README | 200 | 2241 | （文本，见下引文） |
| npg-home | https://www.cdc.gov/niosh/npg/default.html | 200 | 83828 | b2546bc4dcee207be98bf6bd1a17b1dbd60acc47fdf9a06b61e1712e73b778e1 |
| iupac-e16 | https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm | 403 | 5498 | a11c0932f7e015a638a89d2c7d3a3b33aaba95f9b8c653c653096012ae2c696e |
| e16-rsync | https://rsync.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm | 403 | 5504 | 83ca1cac27f0a46a5c2a3ff26fef02f433d8bcc3f518722cf5344daafc483765 |
| icsc-home | https://chemicalsafety.ilo.org/dyn/icsc/showcard.home（重定向） | 403 | 5419 | 3ec29c1857151e1af7ffe5e4026a34c621da59171dd33b56e4c063e932fb1f16 |
| openstax-licensing | https://openstax.org/licensing | 200 | 12071 | （JS 应用外壳，无许可正文，未作证据） |

其他：`https://openstax.org/books/chemistry-2e` 一次抓取连接超时（未重试成功）；`https://ciaaw.org/about-us.htm` 404；`https://www.iupac.org/terms-of-use/` 403；`https://pubchem.ncbi.nlm.nih.gov/docs/terms` 404（页面为 SPA 外壳）；`https://web.archive.org` 连接被拒（ECONNREFUSED），未能用 Wayback 交叉存档。

## 2. OpenStax Chemistry 2e — 许可原文

来源：preface（哈希 8029ef2b…）、各章节页脚（如 openstax-j 哈希 7b94c3f4…）、图书详情页、OpenStax 博客（搜索索引摘要）。

- “Chemistry 2e is licensed under a Creative Commons Attribution-NonCommercial-ShareAlike 4.0 (CC BY-NC-SA) license”
- “Reuse and redistribution of this content in digital or print format: This book may not be used in the training of large language models or otherwise be ingested into large language models or generative AI offerings without OpenStax's prior written permission.”
- “…only for noncommercial purposes, must attribute OpenStax, and must distribute any derivative works under the same license.”
- 页脚：“© Jul 8, 2026 OpenStax” / “© 1999-2026, Rice University … CC BY NC-SA 4.0”；页面资源路径含 `archive/20260604.144757`。
- 佐证：OpenStax blog *An update on OpenStax licensing*（https://openstax.org/blog/openstax-licensing ）：“OpenStax has transitioned our textbook library from a mix of CC BY and CC BY-NC-SA licensing to CC BY-NC-SA licensing across the library.”；图书详情页 “by OpenStax is licensed under Creative Commons Attribution-NonCommercial-ShareAlike License v4.0”。
- 结论：**非 CC BY 4.0**；`noncommercial-sharealike`。任务说明/阶段 0 的“若为 CC BY 4.0”假设不成立。

## 3. OpenStax Chemistry 2e — 数值摘录

### 3.1 Appendix H（表 H1 “Ionization Constants of Weak Acids”，列头 “Ka at 25 °C”）
来源：https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids
摘录（去标签文本）：

> “Ionization Constants of Weak Acids Acid Formula Ka at 25 °C … acetic CH3CO2H 1.8 × 10-5 … carbonic H2CO3 4.3 × 10-7 4.7 × 10-11 …”
> 表后可见 “Table H1”。

- 表内**没有** NH4+ 行（表为弱酸/酸式阴离子列表；NH4+ 不在其中）。
- 同页无障碍摘要中 HCO3⁻ 写 “5.6 times ten superscript negative 11”，与可见表 4.7×10⁻¹¹ 冲突（页面内部矛盾）；本报告采用可见表 4.7×10⁻¹¹。

### 3.2 Appendix I（表 I1 “Ionization Constants of Weak Bases”，Kb at 25 °C）
来源：https://openstax.org/books/chemistry-2e/pages/i-ionization-constants-of-weak-bases
摘录：“ammonia 1.8 × 10-5”；其余无关。

### 3.3 §14.1（Kw）
来源：https://openstax.org/books/chemistry-2e/pages/14-1-bronsted-lowry-acids-and-bases
摘录：“at 25 °C, Kw has a value of 1.0 × 10⁻¹⁴”；“[H+]=[OH-]=1.0×10⁻⁷ M”。80/100 °C 数值仅为说明温度依赖的示例，不登记。

### 3.4 §14.3（Ka(NH4+)）
来源：https://openstax.org/books/chemistry-2e/pages/14-3-relative-strengths-of-acids-and-bases
摘录：“The ionization constant of NH4+ is not listed, but the ionization constant of its conjugate base, NH3, is listed as 1.8 × 10⁻⁵. Answer: NH4+ is the slightly stronger acid (Ka for NH4+ = 5.6 × 10⁻¹⁰).” 同节给出 Ka(CH3CO2H)=1.8×10⁻⁵、Kb(CH3CO2⁻)=5.6×10⁻¹⁰、Ka×Kb=Kw=1.0×10⁻¹⁴。

### 3.5 Appendix J（表 J1 “Solubility Products”，列头 “Ksp at 25 °C”）
来源：https://openstax.org/books/chemistry-2e/pages/j-solubility-products
摘录（去标签文本）：

> “Solubility Products Substance Ksp at 25 °C … barium … BaSO4 2.3 × 10-8 … calcium … CaCO3 8.7 × 10-9 … copper … Cu(OH)2 2.2 × 10-20 … silver … AgCl 1.6 × 10-10 …”
> 表后可见 “Table J1”。

- BaSO4 **2.3×10⁻⁸**（与 IUPAC E16 1.1×10⁻¹⁰ 冲突）；AgCl 1.6×10⁻¹⁰；CaCO3 8.7×10⁻⁹；Cu(OH)2 2.2×10⁻²⁰。

### 3.6 §2.5 周期表原子量（图片 alt 文本）
来源：https://openstax.org/books/chemistry-2e/pages/2-5-the-periodic-table
周期表为图片 `CNX_Chem_02_05_PerTable1`；`data-alt` 逐格列出元素，例如：“1; hydrogen; H; nonmetal; gas; and 1.008”；“6; carbon; C; nonmetal; solid; and 12.01”；“7; nitrogen; N; nonmetal; gas; and 14.01”；“8; oxygen; O; nonmetal; gas; and 16.00”；“11; sodium; N a; metal; solid; and 22.99”；“16; sulfur; S; nonmetal; solid; and 32.06”；“17; chlorine; C l; nonmetal; gas; and 35.45”；“19; potassium; K; metal; solid; and 39.10”；“20; calcium; C a; metal; solid; and 40.08”；“26; iron; F e; metal; solid; and 55.85”；“29; copper; C u; metal; solid; and 63.55”；“47; silver; A g; metal; solid; and 107.9”；“56; barium; B a; metal; solid; and 137.3”。

## 4. IUPAC CIAAW

来源：https://ciaaw.org/atomic-weights.htm （标题 “Standard Atomic Weights 2024”；页脚 “© CIAAW, 2007-2024”；页面 “based on the ‘Atomic Weights 2021’ report. Standard Atomic Weights of gadolinium, lutetium, and zirconium have been revised by the CIAAW in 2024 and these revisions are included in this table.”）；https://ciaaw.org/abridged-atomic-weights.htm （Abridged Standard Atomic Weights 2024）。
摘录（全值）：H [1.007 84, 1.008 11]m；C [12.0096, 12.0116]；N [14.006 43, 14.007 28]m；O [15.999 03, 15.999 77]m；Na 22.989 769 28(2)；S [32.059, 32.076]；Cl [35.446, 35.457]m；K 39.0983(1)；Ca 40.078(4)g；Fe 55.845(2)；Cu 63.546(3)r；Ag 107.8682(2)g；Ba 137.327(7)。
简略值（2024）：见 `docs/DATA_SOURCES.md` §2.2。未在页面找到开放许可声明；IUPAC 站点条款页 403。→ `citation-only`。

## 5. NIST CODATA 2022 — R

来源：https://physics.nist.gov/cgi-bin/cuu/Value?r
摘录：Numerical value “8.314 462 618... J mol⁻¹ K⁻¹”；Standard uncertainty “(exact)”；Relative standard uncertainty “(exact)”；Source “2022 CODATA recommended values”。
NIST 版权页（https://www.nist.gov/copyrights-disclaimers ）：“With the exception of material marked as copyrighted, information presented on NIST sites are considered public information and may be distributed or copied. Use of appropriate byline/photo/image credits is requested.” → `public-domain`。
换算：8.314462618×1000/101325 = 0.08205736607944732 L·atm·mol⁻¹·K⁻¹；/100000 = 0.08314462618 L·bar·mol⁻¹·K⁻¹。

## 6. IUPAC DIDAC E16

目标 URL：https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm （及 rsync 镜像）。直连返回 403（Cloudflare 挑战页），未取得正文与许可声明。
公开搜索索引中官方 rsync 页面（`rsync.iupac.org/didac/Didac Eng/Didac02/Content/E16.htm`）摘要：
> “E16 Heterogeneous equilibria : solubility products of poorly soluble ionic compounds … The solubility product at room temperature ensures that the product of the concentrations of Ba2+ and SO4^2− ions at equilibrium : [Ba2+]e [SO4^2−]e is constant at 1.1 x 10-10. This small concentration of Ba2+ ions is acceptable.”
与阶段 0 记录一致。结论：BaSO4 Ksp=1.1×10⁻¹⁰（室温）；许可未声明 → `citation-only`。

## 7. Weiss (1974) 与 K₀ 复算

- Crossref API：`https://api.crossref.org/works/10.1016/0304-4203(74)90015-2`（200）。元数据：Weiss, R.F.；“Carbon dioxide in water and seawater: the solubility of a non-ideal gas”；Marine Chemistry 2(3):203-215；1974-11；published 1974-11。`license` 数组仅两项 `content-version: tdm`：`https://www.elsevier.com/tdm/userlicense/1.0/` 与 `https://www.elsevier.com/legal/tdmrep-license` → 无开放许可，`citation-only`。
- 公式（淡水 S=0）：`ln K0 = -60.2409 + 93.4517*(100/T) + 23.3585*ln(T/100)`；系数见 Weiss (1974)，经 Dickson & Goyet (1991) 手册 p.100 转录（阶段 0 报告记录 INIS PDF 可访问；本轮未重新整本抓取）。
- 复算（Node v26.7.0）：
  - T=298.15 K；ln K0 = **-3.379601143898217**；K0 = exp(...) = **0.034061037478270446 mol·kgw⁻¹·atm⁻¹**。
  - 与 `web/src/feasibility/benchmarks.ts` `referenceCarbonateGas` 的 `henryK0` 完全一致 → 复算通过。
  - R(L·atm)=0.08205736607944732（截断 9 位=0.082057366，与阶段 0 一致）。

## 8. 安全信息采集（PubChem PUG-View / ICSC）

- PUG-View：`https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/{CID}/JSON?heading=GHS+Classification`（200），并抓取全记录用于定位 ICSC 来源链接（`SourceName` 含 “ILO-WHO International Chemical Safety Cards (ICSCs)”）。
- CID 解析：`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{name}/property/MolecularFormula,MolecularWeight,Title/JSON`（200）。CID 列表见 `ghs-summary-2026-12-17.json` 与 `icsc-cards-2026-12-17.tsv`。
- 关键 LicenseNote（来自 HCl CID 313 全记录）：ICSC → “Creative Commons CC BY 4.0”（`LicenseURL` = https://www.ilo.org/global/copyright/lang--en/index.htm ）；ECHA → “Use of the information … may be reproduced, distributed and/or used, totally or in part, for non-commercial purposes provided that ECHA is acknowledged as the source…”。
- PubChem README（https://ftp.ncbi.nlm.nih.gov/pubchem/README ）：“NCBI itself places no restrictions on the use or distribution of the data contained therein. However, some submitters of the original data may claim patent, copyright, or other intellectual property rights …”。
- NIOSH NPG 首页（https://www.cdc.gov/niosh/npg/default.html ）：介绍性页面，无单独许可语句；CDC Stacks 的 NPG 记录标 “Public Domain”（搜索索引摘要），按美国政府作品处理。
- ICSC 直连：`https://chemicalsafety.ilo.org/dyn/icsc/showcard.home` → 403（重定向到 chemicalsafety.ilo.org：5419 字节挑战页）；卡号/URL/许可取自 PubChem 记录。无 ICSC 链接的物质：NaCl、H₂O、AgCl、Cu(OH)₂。
- 解析结果：`ghs-summary-2026-12-17.json`（20 个 CID 的 Signal 与 H 语句去重）；`icsc-cards-2026-12-17.tsv`（20 行映射）。各物质 GHS 条目详见这两个文件。中文安全短句为依据这些 GHS 要点与通用实验室常识的改写，未逐字复制 ICSC 原文。

## 9. 未取得的材料（限制）

- Wayback Machine 连接被拒，未能存档或比对旧版 OpenStax 附录。
- IUPAC DIDAC 页面、ILO ICSC 页面直接 403。
- OpenStax 的 `/licensing` 为 JS 外壳，未取得正文；许可依据取自 preface、正文页脚与博客/详情页索引。
- NIST CODATA 页面只在 NIST 主站；未下载 CODATA 2022 报告全文（无需：R 值直接见官方数值页）。
- Weiss 1974 原文、Dickson & Goyet 1991 PDF 本轮未重新打开；依赖阶段 0 记录与复算。

## 10. 与阶段 0 / 任务说明的差异

| 项 | 任务说明/阶段 0 | 本次核实 |
|---|---|---|
| OpenStax 许可 | “若许可为 CC BY 4.0” | 当前为 **CC BY-NC-SA 4.0**（另禁 LLM 训练）；非 CC BY 4.0 |
| Ka(NH4+) 定位 | “附录 H 与 §14.3” | 附录 H 无；仅 §14.3 推导得 5.6×10⁻¹⁰ |
| BaSO4 Ksp | 阶段 0 用 IUPAC E16 1.1×10⁻¹⁰；网上旧版 2.3×10⁻⁸ | 当前版 OpenStax 附录 J 仍为 2.3×10⁻⁸；维持 IUPAC 1.1×10⁻¹⁰ |
| Ka2(H2CO3) | — | 可见表 4.7×10⁻¹¹；同页摘要 5.6×10⁻¹¹ 系内部矛盾 |
