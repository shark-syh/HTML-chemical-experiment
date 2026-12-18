# 安全资料与教材信息直接核查证据（2026-12-18）

> **性质**：原始安全资料（ICSC / NIOSH NPG / ECHA C&L）与教材信息的直接访问记录、逐字摘录和对照表。
> **核查执行**：safety-audit（子代理）· **核查日期**：2026-12-18（Asia/Hong_Kong，约 12:30–13:05）。
> **仓库基线**：`9d73c0af5996c1ed7f69a74a5cba32a528d42d62`（v0.5.0）。本文件是本次核查**唯一**新增/写入的仓库文件；未修改任何数据文件、文档或测试；未提交、未推送。
> **原始抓取/脚本/笔记**：`D:\chem-stage\safety-audit-2026-12-18\`（下称 `$RAW`；不在仓库内）。
> **约定**：带引号或代码块的英文为**原文引文**（逐字来自原始页面/抓取正文）；`【判断】`是核查者的比较结论；未标引号的叙述是已观察到的事实。页码一律区分「印刷页」与「PDF 页」（本 PDF：PDF 页 = 印刷页 + 5）。

---

## 0. 结论速览

| 来源 | 实际访问结果（2026-12-18） | 已核实范围 | 仍不可核实 / 说明 |
|---|---|---|---|
| ILO ICSC 官网 | **HTTP 403**（16/16 张卡；响应约 5.5 KB，非卡片正文） | 无（未取得 ILO 当前页面） | 未绕过；不能声称打开过 ILO 官网卡片 |
| INCHEM（IPCS 官方联合出版平台）ICSC 镜像 | **HTTP 200**（16/16 张卡；完整正文） | 11/11 张当前试剂卡 + 5 张规划试剂卡逐字核对 | 非 ILO 当前数据库页面；是否较 ILO 最新版本滞后未核；NaCl、H₂O 无 ICSC 卡 |
| NIOSH Pocket Guide | **HTTP 200**（6 个相关条目页 + CAS 索引） | HCl、H₂SO₄、NaOH、KOH、乙酸、银（可溶性银化合物，以 Ag 计） | CuSO₄、Na₂CO₃、CaCl₂、NaHCO₃、KCl、NaCl、H₂O 在 NPG CAS 索引无条目；AgNO₃ 无专页 |
| ECHA C&L 库存网页 | **HTTP 403**（`echa.europa.eu/...` 多个入口）；`chem.echa.europa.eu/` SPA 壳 200 但为 JS | — | 未取得可读的网页版库存，也未打开任何「原始通知」PDF |
| ECHA 自有 JSON API（`chem.echa.europa.eu/api-*`） | **HTTP 200**（13/13 种试剂；协调分类、工业通报聚合、标签/象形图/SCL） | 13 种试剂的协调分类与业界通报聚合 | 属 ECHA 自家数据接口，不是第三方镜像；但仍是结构化记录，不是逐份通知原件 |
| 教材 | 国家中小学智慧教育平台元数据 **200**；官方 PDF **200**（14,050,385 B，SHA-256 见 §5） | **必修第一册**（人教版）11 行必修一实验逐页核对：页码、编号、精确用量、主要差异 | 必修第二册、选择性必修 1 未取得官方完整电子教材，页码/用量仍未核；课标原文本轮未重开；纸本不同印次页码可能不同 |

**最需要上游注意的 5 个发现**

1. **ICSC 0163 是「HYDROGEN CHLORIDE」气体卡，不是「盐酸溶液」卡**；项目 `icsc.name` 写作 `hydrochloric acid`，摘要写「盐酸是氯化氢的水溶液」，存在物质形态/适用范围错配（卡片脚注才提 UN 1789 盐酸水溶液）。
2. **ICSC 0751 是「COPPER SULFATE (anhydrous)」（白色无水物）**；项目摘要「水溶液呈蓝色」描述的是五水合物/溶液，需在字段里注明卡片对应无水物。
3. **ICSC 1184（无水 CaCl₂）的 UN GHS 为 DANGER：严重皮肤灼伤和眼损伤**，明显重于项目摘要「可致眼刺激」；ECHA CLP 协调分类却只有 Eye Irrit. 2 (H319)。三套口径不一致，应并列说明而不是只取最轻的。
4. **「1 mol/L 仍具腐蚀性」只对 NaOH、KOH 有 CLP 支持**；1 M HCl（≈3.6%）、1 M H₂SO₄（≈9.8%）、1 M HAc（≈6%）在 ECHA 的浓度分级里都**未达** CLP 腐蚀档（HCl <10% 甚至无分类；H₂SO₄ 5–15% 为 Skin/Eye Irrit. 2；HAc 10–25% 为 Skin/Eye Irrit. 2）。CLP 分类 ≠ 实际无刺激，但文案不能把「1 M」写成「仍腐蚀」。
5. **教材页码确实随印次变化**：本份官方电子教材 TOC 是「物质的量 p53 / 实验活动1 p65」，与旧引用中的「p49 / p61」不同；同时页内正文与旧版相比也有内容变动（如胶体对照用 NaCl 而非 CuSO₄、Na₂O₂ 用 pH 试纸而非酚酞）。页码必须绑定具体版本/印次；本轮只核到这一份电子教材。

---

## 1. 访问方法、工具与原始文件

- 环境：Windows 11；Node.js `fetch`（脚本在 `$RAW`），浏览器 UA `Mozilla/5.0 ... Chrome/131.0.0.0 Safari/537.36`；超时 40 s；无登录、无 Cookie、无验证码绕过。
- ILO 403 与 ECHA 网页 403 均只记录一次，不尝试绕过；ICSC 正文改用 INCHEM 镜像；ECHA 数据改用 ECHA 自家 `chem.echa.europa.eu` JSON API。
- 原始文件（均在 `D:\chem-stage\safety-audit-2026-12-18\`）：
  - ICSC：`fetch-icsc.cjs`、`fetch-log-icsc.json`、`ilo-<card>.html`（16 个 403 响应）、`inchem-<card>.htm` / `inchem-<card>.txt`（16 张卡）、`extract-icsc.cjs`。
  - NPG：`fetch-npg.cjs`、`fetch-log-npg.json`、`npgd<code>.html`、`npg-<code>.txt`、`npgdcas.html`、`extract-npg.cjs`。
  - ECHA：`echa-search.cjs`、`echa-cnl.cjs`、`echa-details.cjs`、`probe-echa*.cjs`、`fetch-log-echa-*.json`、`echa-search-<key>.json`、`echa-cnl-{industry,harmonized}-<key>.json`、`echa-har-details-<key>.json`、`echa-ind-classifications-<key>.json`、`echa-ind-top-extra-<key>.json`。
  - 教材：`smartedu-probe.cjs`、`smartedu-detail.json`、`smartedu-ebook-mapping.txt`、`smartedu-pdf.cjs`、`smartedu-pdf-result.txt`、`pep-chem-bx1-2019.pdf`、`pdf_extract.py`、`pep-bx1-pages.json`、`pep-bx1-fulltext.txt`。
- 【判断】`$RAW` 是临时审计工作区；长期可复核性依赖本文件记录的 URL、状态、引文与文件哈希。正式发布前若要把 ICSC/NPG 引文搬进仓库，应另行确认许可/版权（ICSC 版权页写 "All rights reserved"；NPG 为美国政府作品，但页面含第三方商标；电子教材有「仅供个人学习使用」水印，**不得把 PDF 或成段教材正文放进仓库**）。

---

## 2. ICSC 原始卡片

### 2.1 实际访问结果

| 请求 | URL 模板 | 结果 |
|---|---|---|
| ILO 官网卡片（16 张） | `https://chemicalsafety.ilo.org/dyn/icsc/showcard.display?p_card_id=<card>&p_version=2&p_lang=en` | **全部 HTTP 403**；每次响应 5,567–5,575 B（HTML 拒绝页，非卡片正文）；保存为 `ilo-<card>.html`；`fetch-log-icsc.json` 有逐条 `status`/`bytes`/`finalUrl` |
| INCHEM 镜像（16 张） | `https://inchem.org/documents/icsc/icsc/eics<card>.htm` | **全部 HTTP 200**；11,241–15,820 B；`fetch-log-icsc.json`；正文抽到 `inchem-<card>.txt` |

- 尝试卡号（16）：0163、0357、0360、0362、0363、0614、0751、0827、0952、1044、1051、1116、1135、1184、1193、1450。
- 当前 13 种试剂中 11 种有卡号；**NaCl、H₂O 无卡号**（`icsc-cards-2026-12-17.tsv` 与 `reagents.ts` 均未给，非本轮遗漏）。NaCl、H₂O 的安全摘要只能依赖 PubChem GHS 汇总，**不能得到 ICSC 直接核对**。
- 页面署名（ICSC 正文末尾）：「`Prepared by an international group of experts on behalf of ILO and WHO, with the financial assistance of the European Commission.`」；页脚另有「`© ILO and WHO 2021`」。INCHEM 是 IPCS（WHO/ILO/UNEP 联合计划）的官方出版物平台，**不是第三方转载站**；但它不是 ILO 当前 ICSC 数据库页面，无法证明与 ILO 线上最新卡完全同步。
- 每条 `inchem-<card>.txt` 顶部有「ICSC : <card> (<月 年>)」，代表该卡版本日期；本轮未核对 ILO 是否已有更新版本。

### 2.2 逐试剂对照表（当前 13 种；11 张卡 + 2 无卡）

| 试剂（`reagents.ts` 行） | 项目引用 | 实际打开的卡片（INCHEM 正文） | 卡片危害分类 / 接触限值（要点） | 与项目 `safety.summary` 的对照【判断】 |
|---|---|---|---|---|
| 盐酸 `hcl`（150–161） | ICSC 0163，name `hydrochloric acid` | **ICSC 0163 — HYDROGEN CHLORIDE**（2016-11；CAS 7647-01-0；UN 1050；EC 231-595-7） | DANGER：含加压气体，受热可能爆炸；**吸入有毒**；**造成严重皮肤灼伤和眼损伤**；**可能引起呼吸道刺激**。TLV 2 ppm（STEL，A4）；EU-OEL 8 mg/m³/5 ppm TWA，15 mg/m³/10 ppm STEL | **部分一致 + 身份错配**。方向（腐蚀、酸雾、呼吸道刺激）有据；但卡片是**无水氯化氢气体**，不是盐酸溶液。脚注才写「水溶液可含至多 38% HCl」及 UN 1789 盐酸。项目应标明「气体卡，盐酸溶液见脚注/另卡」，不能把气体卡当盐酸溶液的直接依据 |
| 氢氧化钠 `naoh`（173–184） | ICSC 0360 | **ICSC 0360 — SODIUM HYDROXIDE**（2010-05；CAS 1310-73-2；UN 1823） | DANGER：**吞食有害**；**造成严重皮肤灼伤和眼损伤**；**可能引起呼吸道刺激**。TLV 2 mg/m³（ceiling）。正文：对眼、皮肤、呼吸道腐蚀；吞食腐蚀；反复接触可致皮炎。注：溶解/稀释时**只能把碱缓慢加入水中**，切勿把水倒入碱；UN 1824 为溶液 | **基本一致，但不完整**。项目写了严重灼伤/眼损伤、放热、1 M 仍腐蚀；**漏了**「吞食有害」「呼吸道刺激」和 OEL。1 M ≈ 4% → ECHA SCL 的 2–5% 属 Skin Corr. 1B，**「1 M 仍腐蚀」有 CLP 支持** |
| 硫酸 `h2so4`（199–210） | ICSC 0362 | **ICSC 0362 — SULFURIC ACID, concentrated (> 51% and …)**（2016-11；CAS 7664-93-9；UN 1830） | DANGER：**吸入致命**；**造成严重皮肤灼伤和眼损伤**；**可能引起呼吸道刺激**；**可能腐蚀金属**。TLV 0.2 mg/m³ TWA（A2）；MAK 0.1 mg/m³；EU-OEL 0.05 mg/m³ TWA。正文：对眼、皮肤、呼吸道「very corrosive」；强氧化性、遇水剧烈反应放热；酸雾 IARC 1 类，但 GHS 未据此加致癌分类 | **方向一致，但范围是浓酸卡**。项目「强酸、强腐蚀性…浓硫酸还有强氧化性和脱水性」OK；**漏了**「吸入致命」「可能腐蚀金属」「酸雾致癌说明」；需注明 0362 为 >51% 浓硫酸，1 M 稀硫酸不适用该分类 |
| 硫酸铜 `cuso4`（222–229） | ICSC 0751，name `copper(II) sulfate` | **ICSC 0751 — COPPER SULFATE (anhydrous)**（2023-11；CAS 7758-98-7；EC 231-847-6） | WARNING：**吞食有害**；**造成皮肤和眼刺激**；**对水生生物毒性极大并具有长期持续影响**。TLV 0.2 mg/m³ TWA（烟，以 Cu 计）；1 mg/m³ TWA（粉尘和雾，以 Cu 计）；MAK 0.01 mg/m³（可吸入组分） | **GHS 要点一致，但物质身份需注明**。卡片是无水物（白色吸湿晶体）；项目「水溶液呈蓝色」是五水合物/溶液的外观。若实验台按「CuSO₄ 溶液」建模，可保留安全摘要，但 `icsc` 字段应注明「card 0751 = anhydrous; blue colour refers to hydrate/solution」 |
| 氯化钠 `nacl`（241–247） | 无 ICSC | — | — | **无卡可核**；摘要仅来自 PubChem GHS 汇总。不能写「经 ICSC 核对」 |
| 碳酸钠 `na2co3`（259–269） | ICSC 1135 | **ICSC 1135 — SODIUM CARBONATE (ANHYDROUS)**（2024-04；CAS 497-19-8；EC 207-838-8） | WARNING：**造成严重眼刺激**（仅此一条 GHS 分类）；**无 OEL**。正文：对眼「severely irritating」；对皮肤、呼吸道「mildly irritating」；长期可致鼻中隔穿孔、皮炎；遇酸剧烈反应放热并放 CO₂ | **保守描述，但超出 GHS 分类**。项目「粉尘或溶液可刺激眼和皮肤，误食可致胃肠道刺激」比卡片的 GHS 分类宽（GHS 仅眼刺激）；卡片症状表确有恶心/腹痛等，可保留为「健康效应描述」，但别写成 GHS 分类；卡片为无水物 |
| 蒸馏水 `h2o`（280–286） | 无 ICSC | — | — | **无卡可核**；摘要仅来自 PubChem。不能写「经 ICSC 核对」 |
| 氢氧化钾 `koh`（298–309） | ICSC 0357 | **ICSC 0357 — POTASSIUM HYDROXIDE**（2010-05；CAS 1310-58-3；UN 1813） | DANGER：**吞食有害**；**造成严重皮肤灼伤和眼损伤**；**可能引起呼吸道刺激**。TLV 2 mg/m³（ceiling）。正文：对眼、皮肤、呼吸道「very corrosive」；溶解/稀释只能把碱加入水；UN 1814 为溶液 | **基本一致**。项目写了严重灼伤/眼损伤、吞食有害、放热、1 M 仍腐蚀；**漏了**呼吸道刺激与 OEL。1 M ≈ 5.6% → ECHA SCL ≥5% 为 Skin Corr. 1A，「1 M 仍腐蚀」有 CLP 支持 |
| 氯化钙 `cacl2`（321–327） | ICSC 1184 | **ICSC 1184 — CALCIUM CHLORIDE (ANHYDROUS)**（2012-06；CAS 10043-52-4；EC 233-140-8） | DANGER：**造成严重皮肤灼伤和眼损伤**；**可能引起呼吸道刺激**；**吞食可能有害**。**无 OEL**。正文：对眼腐蚀；对皮肤、上呼吸道、胃肠道严重刺激；「Dissolves violently in water with liberation of much heat」；旧 EC 分类 Xi; R36 | **明显偏轻（需修订）**。项目只写「可致眼刺激，吞食有害；溶解或稀释时可能放热」。ICSC 的 UN GHS 是「严重皮肤灼伤和眼损伤 + 呼吸道刺激」；ECHA CLP 协调分类却仅 Eye Irrit. 2 (H319)。建议并列两套口径，不单取最轻。卡片为无水物；实验室若用二水合物，未在本轮核对 |
| 乙酸 `hac`（339–350） | ICSC 0363 | **ICSC 0363 — ACETIC ACID**（2010-05；CAS 64-19-7；UN 2789；别名 Glacial acetic acid） | DANGER：**易燃液体和蒸气**；**皮肤接触或吸入有害**；**吞食可能有害**；**造成严重皮肤灼伤和眼损伤**；**可能引起呼吸道刺激**；**长期或反复吸入可损害呼吸道**；**对水生生物有害**。EU-OEL 25 mg/m³/10 ppm TWA，50 mg/m³/20 ppm STEL；TLV 10 ppm TWA/15 ppm STEL。注：UN 2789 仅适用于冰乙酸或 >80% 乙酸；10–80% 为 UN 2790 | **方向一致，但卡片是冰乙酸/≥80%**。项目「冰乙酸易燃，可致严重灼伤…稀溶液仍有刺激性…本实验台仅 0.001–1 M，不涉及冰乙酸」处理得当；**需注明 GHS 分类属于冰乙酸/高浓度**，1 M HAc 不适用该腐蚀分类（见 §4.3） |
| 碳酸氢钠 `nahco3`（362–373） | ICSC 1044 | **ICSC 1044 — SODIUM BICARBONATE**（2024-04；CAS 144-55-8；EC 205-633-8） | **「No hazard classification according to GHS criteria」**；**无 OEL**。正文：眼「mildly irritating」；食入「No acute symptoms expected」；>50°C 开始分解（270°C 完全分解） | **一致**。项目「未列入 GHS 危险分类、弱碱性、刺激性低、与酸放 CO₂」与卡片相符；可补「ILO/WHO ICSC 1044 明确无 GHS 分类；>50°C 分解」提升可核性 |
| 氯化钾 `kcl`（385–392） | ICSC 1450 | **ICSC 1450 — POTASSIUM CHLORIDE**（2003-06；CAS 7447-40-7；EC 231-211-8） | GHS 分类栏**空白**（未列任何 hazard statement）；**无 OEL**。正文：对眼和呼吸道有刺激性；大量摄入可影响**心血管系统**，导致**心律失常（cardiac dysrhythmia）**。急救栏仍写「Induce vomiting」，属 2003 年旧版表述 | **部分一致，措辞需改**。项目「低危险、粉尘可轻度刺激眼、大量误服可影响电解质平衡」：卡片说「irritating to eyes and respiratory tract」（未说「轻度」），机制写的是「cardiovascular system → cardiac dysrhythmia」，不是「电解质平衡」。建议按卡片改为「刺激眼和呼吸道；大量摄入可影响心血管系统，导致心律失常」，并标明卡片较旧（2003） |
| 硝酸银 `agno3`（404–415） | ICSC 1116 | **ICSC 1116 — SILVER NITRATE**（2024-04；CAS 7761-88-8；UN 1493；EC 231-853-9） | DANGER：**可能引起火灾或爆炸；强氧化剂**；**吞食有害**；**造成严重皮肤灼伤和眼损伤**；**对水生生物毒性极大并具有长期持续影响**。附加 H 码：H272、H314、H400、H410。TLV 0.01 mg/m³（以 Ag 计，TWA）；EU-OEL 0.01 mg/m³（以 Ag 计）；MAK 0.01 mg/m³。正文：对眼、皮肤、呼吸道腐蚀；可致高铁血红蛋白血症（发绀，效应可能延迟）；长期可致银质沉着（argyria/argyrosis，眼与皮肤灰蓝色）；动物试验提示可能的生殖/发育毒性 | **大部分一致，两处需校正**。①项目「吞食有毒」偏重：卡片 GHS 原文是「**Harmful if swallowed**」（有害，不是「有毒」）；ECHA 协调分类甚至**未列**急性经口，但业界通报 5.5% 有 Acute Tox. 4 (Oral)。②「见光或接触皮肤可析出银而染黑」：卡片只写「turns grey on exposure to light」及长期银质沉着；「接触皮肤染黑」不在该卡正文，属操作经验，应保留在 operation note 而非归给 ICSC。强氧化剂、腐蚀、水生毒性均一致 |

### 2.3 逐字原文摘录（ICSC；INCHEM 镜像正文）

> 以下英文均为 `inchem-<card>.txt` 逐字摘录（换行合并为空格；保留原拼写）。完整卡片见 `$RAW\inchem-<card>.txt`。

- **ICSC 0163（HYDROGEN CHLORIDE，November 2016）**
  - GHS：「DANGER / Contains gas under pressure; may explode if heated / Toxic if inhaled / Causes severe skin burns and eye damage / May cause respiratory irritation / See Notes」
  - OEL：「TLV: 2 ppm as STEL; A4 (not classifiable as a human carcinogen). MAK: 3.0 mg/m 3 , 2 ppm; peak limitation category: I(2); pregnancy risk group: C. EU-OEL: 8 mg/m 3 , 5 ppm as TWA; 15 mg/m 3 , 10 ppm as STEL」
  - 暴露：「The substance is corrosive to the eyes, skin and respiratory tract. Inhalation of this gas may cause asthma-like reactions (RADS)... Inhalation of high concentrations may cause lung oedema...」
  - 注：「Aqueous solutions may contain up to 38% hydrogen chloride. ... Other UN number(s) ... 1789 (hydrochloric acid) hazard class 8, pack group II or III.」
- **ICSC 0360（SODIUM HYDROXIDE，May 2010）**
  - GHS：「DANGER / Harmful if swallowed / Causes severe skin burns and eye damage / May cause respiratory irritation」
  - OEL：「TLV: 2 mg/m 3 (ceiling value)」
  - 注：「NEVER pour water into this substance; when dissolving or diluting always add it slowly to the water. Other UN number: UN1824 Sodium hydroxide solution, Hazard class 8, packing group II-III.」
- **ICSC 0362（SULFURIC ACID, concentrated (> 51% and …，November 2016）**
  - GHS：「DANGER / Fatal if inhaled / Causes severe skin burns and eye damage / May cause respiratory irritation / May be corrosive to metals / See Notes」
  - OEL：「TLV: 0.2 mg/m 3 , as TWA; A2 (suspected human carcinogen). MAK: (inhalable fraction): 0.1 mg/m 3 ; peak limitation category: I(1); carcinogen category: 4; pregnancy risk group: C. EU-OEL: 0.05 mg/m 3 as TWA」
  - 短期：「The substance is very corrosive to the eyes, skin and respiratory tract. Corrosive on ingestion. ... Inhalation of high concentrations may cause lung oedema...」
  - 注：「NEVER pour water into this substance; when dissolving or diluting always add it slowly to the water.」「IARC considers mists of strong inorganic acid to be carcinogenic (group 1). However ... no classification for carcinogenicity under GHS has been applied.」
- **ICSC 0751（COPPER SULFATE (anhydrous)，November 2023）**
  - GHS：「WARNING / Harmful if swallowed / Causes skin and eye irritation / Very toxic to aquatic life with long lasting effects」
  - OEL：「TLV: 0.2 mg/m 3 , as TWA; (fume): (as Cu):. TLV: 1 mg/m 3 , as TWA; (dust and mists): (as Cu):. MAK: (respirable fraction): 0.01 mg/m 3 ; peak limitation category: II(2); pregnancy risk group: C」
  - 物理：「WHITE HYGROSCOPIC CRYSTALS.」；环境：「The substance is very toxic to aquatic organisms. The substance may cause long-term effects in the aquatic environment. Bioaccumulation of this chemical may occur along the food chain, for example in fish.」
- **ICSC 1135（SODIUM CARBONATE (ANHYDROUS)，April 2024）**
  - GHS：「WARNING / Causes serious eye irritation」
  - OEL：**无**（"OCCUPATIONAL EXPOSURE LIMITS" 栏为空）
  - 效应：「The substance is severely irritating to the eyes. The substance is mildly irritating to the skin and respiratory tract.」「The substance may have effects on the respiratory tract. This may result in perforation of the nasal septum. Repeated or prolonged contact with skin may cause dermatitis.」
  - 化学危险：「The solution in water is a medium strong base. Reacts violently with acids. This produces heat and carbon dioxide...」
- **ICSC 0357（POTASSIUM HYDROXIDE，May 2010）**
  - GHS：「DANGER / Harmful if swallowed / Causes severe skin burns and eye damage / May cause respiratory irritation」
  - OEL：「TLV: 2 mg/m 3 (ceiling value)」
  - 效应：「The substance is very corrosive to the eyes, skin and respiratory tract. Corrosive on ingestion.」
- **ICSC 1184（CALCIUM CHLORIDE (ANHYDROUS)，June 2012）**
  - GHS：「DANGER / Causes severe skin burns and eye damage / May cause respiratory irritation / May be harmful if swallowed」
  - OEL：**无**
  - 效应：「The substance is corrosive to the eyes. The substance is severely irritating to the skin, upper respiratory tract and gastrointestinal tract.」「Dissolves violently in water with liberation of much heat.」
- **ICSC 0363（ACETIC ACID，May 2010）**
  - GHS：「DANGER / Flammable liquid and vapour / Harmful in contact with skin or if inhaled / May be harmful if swallowed / Causes severe skin burns and eye damage / May cause respiratory irritation / Causes damage to the respiratory tract through prolonged or repeated exposure if inhaled / Harmful to aquatic life」
  - OEL：「EU-OEL: 25 mg/m 3 , 10 ppm as TWA; 50 mg/m 3 , 20 ppm as STEL. MAK: 25 mg/m 3 , 10 ppm; peak limitation category: I(2); pregnancy risk group: C. TLV: 10 ppm as TWA; 15 ppm as STEL」
  - 注：「UN number 2789 is for acetic acid, glacial or acetic acid solution, more than 80% acid by mass. Other UN numbers: UN 2790 acetic acid solution (10-80% acetic acid)...」
- **ICSC 1044（SODIUM BICARBONATE，April 2024）**
  - GHS：「No hazard classification according to GHS criteria」
  - 效应：「The substance is mildly irritating to the eyes.」「Ingestion: No acute symptoms expected.」
  - 注：「Starts to decompose at 50°C with total decomposition at 270 °C.」
- **ICSC 1450（POTASSIUM CHLORIDE，June 2003）**
  - GHS 栏：**空白**（"According to UN GHS Criteria" 之后无任何语句）
  - 效应：「The substance is irritating to the eyes and respiratory tract. Ingestion of large amounts could cause effects on the cardiovascular system. This may result in cardiac dysrhythmia.」
- **ICSC 1116（SILVER NITRATE，April 2024）**
  - GHS：「DANGER / May cause fire or explosion; strong oxidizer / Harmful if swallowed / Causes severe skin burns and eye damage / Very toxic to aquatic life with long lasting effects」
  - 附加：「H272, H314, H400, H410」
  - OEL：「TLV: (as Ag): 0.01 mg/m 3 , as TWA. EU-OEL: (as Ag): 0,01 mg/m 3 as TWA. MAK: (inhalable fraction): 0.01 mg/m 3 ; peak limitation category: I(2); pregnancy risk group: D」
  - 效应：「The substance is corrosive to the eyes, skin and respiratory tract. Corrosive on ingestion. The substance may cause effects on the blood. This may result in the formation of methaemoglobin. The effects may be delayed.」「The substance may cause a grey-blue discolouration of the eyes and skin (argyria/argyrosis). Animal tests show that this substance possibly causes toxicity to human reproduction or development.」

### 2.4 规划中试剂（`icsc-cards-2026-12-17.tsv` 中尚未进入 13 种当前试剂）的 ICSC 核对

| 试剂 | ICSC 卡（INCHEM 200；卡面日期） | 关键内容 | 备注 |
|---|---|---|---|
| NH₄Cl | 1051（2000-12；CAS 12125-02-9） | GHS 栏空白；GHS 前旧 EC 分类 Xn; R22-36；TLV 10 mg/m³ TWA/20 mg/m³ STEL；对眼、皮肤、呼吸道刺激；对水生生物有毒；加热分解出 NOₓ/NH₃/HCl；与 NH₄NO₃、KClO₃ 剧烈反应 | 规划用试剂；旧卡，急救/分类沿用旧制 |
| BaCl₂ | 0614（1999-10；CAS 10361-37-2；UN 1564，6.1 类 III 包装） | GHS 栏空白；TLV 0.5 mg/m³ TWA（A4）、MAK 0.5 mg/m³（以 Ba 计）；可经吸入/食入吸收；**对神经系统有影响，可致低钾血症、心脏与肌肉障碍，甚至死亡**；对水生生物有害；需特殊治疗 | **高关注**：若纳入，安全摘要必须写全身毒性，不能只写「刺激」 |
| Na₂SO₄ | 0952（2005-10；CAS 7757-82-6） | GHS 栏空白；无 OEL；食入可影响胃肠道（恶心、呕吐、腹痛、腹泻）；加热分解出硫氧化物/钠氧化物 | 规划用试剂 |
| BaSO₄ | 0827（1999-10；CAS 7727-43-7） | GHS 栏空白；TLV 4 ppm（可吸入组分，TWA，按卡片原样）；MAK 0.3 mg/m³（以 Ba 计，可吸入）；长期吸入粉尘可致 baritosis（良性尘肺）；与铝粉剧烈反应 | 规划用试剂；「不溶」不等于无粉尘危害 |
| CaCO₃ | 1193（2012-06；CAS 471-34-1） | 「No hazard classification according to GHS criteria」；无 OEL；可致呼吸道与眼机械性刺激；与酸反应；>825°C 分解 | 规划用试剂 |

- 规划试剂本轮未写入 `reagents.ts`（它们不在当前 13 种中），上述仅供后续纳入时参考；`icsc-cards-2026-12-17.tsv` 中 `agcl`（24561）、`cuoh2`（164826）及 NaCl、H₂O 标 `-`，均无卡号。

---

## 3. NIOSH Pocket Guide（NPG）

### 3.1 实际访问结果

- 基础页：`https://www.cdc.gov/niosh/npg/default.html` → **200**（83,728 B）；`https://www.cdc.gov/niosh/npg/` → **200**；`https://www.cdc.gov/niosh/npg/npgd.html` → **404**（错误入口，已弃用）；CAS 索引 `https://www.cdc.gov/niosh/npg/npgdcas.html` → **200**（316,020 B，保存 `npgdcas.html`）。
- 条目页 `https://www.cdc.gov/niosh/npg/npgd<code>.html`：
  - 0002 乙酸 → 200；0332 氯化氢 → 200；0523 氢氧化钾 → 200；0557 银（金属粉尘及可溶性化合物，以 Ag 计）→ 200；0565 氢氧化钠 → 200；0577 硫酸 → 200。
  - 另试 0546（Ronnel）、0555（Silicon carbide）、0556（Silicon tetrahydride）→ 均 200，但为**无关物质**，已排除，不计入覆盖。
  - 所有条目页约 272–275 KB（HTML 含站点导航）；抽取正文为 `npg-<code>.txt`（1.9–3.6 KB）。
- 其余 7 种试剂：在官方 CAS 索引 `npgdcas.html` 中检索 CAS **7758-98-7、7758-99-8（CuSO₄）、497-19-8（Na₂CO₃）、10043-52-4 / 10035-04-8（CaCl₂）、144-55-8（NaHCO₃）、7447-40-7（KCl）、7647-14-5（NaCl）、7732-18-5（H₂O）均为 0 命中**（ASCII 大小写不敏感检索）→ 这些物质**没有 NPG 条目页**；AgNO₃（7761-88-8）亦 0 命中，只能引用 0557「Silver (metal dust and soluble compounds, as Ag)」通用条目。
- 注意：NPG 0557 的「See also」写的是 `ICSC CARD: 0810`（银），**不是 ICSC 1116**（硝酸银）。因此 0557 不能作为 AgNO₃ 的专属 NPG 页；引用时应写「银（可溶性银化合物，以 Ag 计）」。

### 3.2 六个相关 NPG 条目的要点

| NPG 条目（URL） | 物质 / CAS | IDLH | NIOSH REL | 症状 / 防护 / 急救（摘录） |
|---|---|---|---|---|
| [`npgd0002`](https://www.cdc.gov/niosh/npg/npgd0002.html) | Acetic acid；64-19-7 | **50 ppm** | TWA 10 ppm（25 mg/m³）；ST 15 ppm（37 mg/m³） | 症状：「irritation eyes, skin, nose, throat; eye, skin burns; skin sensitization; dental erosion; black skin, hyperkeratosis; conjunctivitis, lacrimation (discharge of tears); pharyngeal edema, chronic bronchitis」。防护：Skin: Prevent skin contact (>10%)；Eyes: Prevent eye contact；Eyewash (>5%)、Quick drench (>50%)。急救：眼立即冲洗、皮肤立即水冲、吸入呼吸支持、吞咽立即就医。ICSC 0363 |
| [`npgd0332`](https://www.cdc.gov/niosh/npg/npgd0332.html) | Hydrogen chloride；7647-01-0；同义词含 **Hydrochloric acid**；注「Often used in an aqueous solution.」 | **50 ppm** | C 5 ppm（7 mg/m³）（ceiling） | 症状：「irritation nose, throat, larynx; cough, choking; dermatitis; solution: eye, skin burns; liquid: frostbite; In Animals: laryngeal spasm; pulmonary edema」。暴露途径：吸入、食入（溶液）、皮肤/眼接触。防护：Skin/Eyes: Prevent skin/eye contact (solution)/Frostbite；Eyewash (solution), Quick drench (solution), Frostbite wash。**该页同时覆盖无水气体与盐酸溶液**（DOT 1050 anhydrous / 1789 solution）— 可部分弥补 ICSC 0163 只列气体的不足 |
| [`npgd0523`](https://www.cdc.gov/niosh/npg/npgd0523.html) | Potassium hydroxide；1310-58-3 | **N.D.**（无数据） | C 2 mg/m³（ceiling） | 症状：「irritation eyes, skin, respiratory system; cough, sneezing; eye, skin burns; vomiting, diarrhea」。防护：Skin/Eyes: Prevent contact；Wash when contaminated；Eyewash、Quick drench。急救：眼/皮肤立即冲洗，吞咽立即就医。ICSC 0357 |
| [`npgd0557`](https://www.cdc.gov/niosh/npg/npgd0557.html) | **Silver (metal dust and soluble compounds, as Ag)**；7440-22-4（metal）；同义词含 Silver nitrate | **10 mg/m³（as Ag）** | TWA 0.01 mg/m³（as Ag） | 症状：「Blue-gray eyes, nasal septum, throat, skin; irritation, ulceration skin; gastrointestinal disturbance」；靶器官：鼻中隔、皮肤、眼。防护：Skin/Eyes prevent contact；Remove when wet or contaminated (AgNO₃)；Eyewash。**非 AgNO₃ 专页**，See also 为 ICSC 0810 |
| [`npgd0565`](https://www.cdc.gov/niosh/npg/npgd0565.html) | Sodium hydroxide；1310-73-2 | **10 mg/m³** | C 2 mg/m³（ceiling） | 症状：「irritation eyes, skin, mucous membrane; pneumonitis; eye, skin burns; temporary loss of hair」；防护 Eyewash、Quick drench；皮肤/眼立即冲洗，吞咽立即就医。ICSC 0360 |
| [`npgd0577`](https://www.cdc.gov/niosh/npg/npgd0577.html) | Sulfuric acid；7664-93-9 | **15 mg/m³** | TWA 1 mg/m³ | 症状：「irritation eyes, skin, nose, throat; pulmonary edema, bronchitis; emphysema; conjunctivitis; stomatis; dental erosion; eye, skin burns; dermatitis」；靶器官：眼、皮肤、呼吸系统、牙齿。不相容物含 water、organic materials 等；注「Reacts violently with water with evolution of heat. Corrosive to metals.」防护 Eyewash (>1%)、Quick drench (>1%)。ICSC 0362 |

### 3.3 NPG 对照结论【判断】

1. **方向一致，且补充了项目摘要未写的关键量化指标**：IDLH 与 NIOSH REL 是 NPG 独有的；项目 safety 摘要目前一个数值都没有，建议至少在详情页/数据层「安全信息」里引用（若 UI 合适）或至少在 `sources.ts` 中登记，避免把「安全摘要」写成无出处的泛泛描述。
2. **不要把不同体系的 OEL 混写**：ICSC 引用 TLV/MAK/EU-OEL，NPG 引用 NIOSH REL/OSHA PEL，两者数值不同（如 H₂SO₄：ICSC TLV 0.2 mg/m³ vs NPG REL TWA 1 mg/m³；HCl：ICSC TLV 2 ppm STEL vs NPG REL C 5 ppm；NaOH：ICSC TLV 2 mg/m³ ceiling vs NPG IDLH 10 mg/m³）。写作时应带「来源 + 限值类型」。
3. NPG 的 HCl 条目明确覆盖「solution」，比 ICSC 0163 更适合支撑项目「盐酸溶液」的摘要；建议 `hcl` 的 `icsc` 与 NPG 引用分开标注，不要把两者混为一张「盐酸 ICSC 卡」。
4. NPG 对 KCl、Na₂CO₃、CaCl₂ 等无条目，因此这些试剂的「职业接触限值」在本轮无法用 NPG 补齐；ICSC 对 Na₂CO₃、CaCl₂、KCl、NaHCO₃ 也无 OEL，只有 ECHA/各国法规或 SDS 才能补。

---

## 4. ECHA 分类与标签（C&L）库存

### 4.1 实际访问结果

| 请求 | URL | 结果 |
|---|---|---|
| C&L 库存页面 | `https://echa.europa.eu/information-on-chemicals/cl-inventory-database` | **403**（9,439 B） |
| 物质信息页 | `https://echa.europa.eu/substance-information/-/substanceinfo/100.028.800` | **403**（9,384 B） |
| 旧版库存入口 | `https://echa.europa.eu/web/guest/information-on-chemicals/cl-inventory-database/-/dissemination/` | **403**（9,416 B） |
| ECHA CHEM 前端 | `https://chem.echa.europa.eu/` | **200**（66,311 B，JS SPA 外壳；未执行浏览器 JS，页面本身读不到库存数据） |
| 猜测的 API 根 | `https://chem.echa.europa.eu/api/`、`/api/chemical/search`、`/api/search`、`/api/v1/chemical/search` | 均 **502**（585 B） |
| **物质检索 API** | `https://chem.echa.europa.eu/api-substance/v1/substance?searchText=<CAS>&pageIndex=1&pageSize=10` | **200 × 13**（`echa-search-<key>.json`） |
| **协调分类列表** | `https://chem.echa.europa.eu/api-cnl-inventory/harmonized/<ECHA-ID>/classifications` | **200 × 13**（4 个 `items:[]` 为空） |
| **业界通报分类列表** | `https://chem.echa.europa.eu/api-cnl-inventory/industry/<ECHA-ID>/classifications` | **200 × 13**（`echa-cnl-industry-<key>.json`） |
| **分类详情 / 标签 / 象形图 / SCL / 注** | `https://chem.echa.europa.eu/api-cnl-inventory/harmonized/{classification\|labelling\|pictograms\|specific-concentration-limits\|notes}/<classificationId>`；业界：`.../industry/{labelling\|pictograms\|specific-concentration-limits}/<classificationId>` | **200**（`echa-har-details-<key>.json`、`echa-ind-classifications-<key>.json`、`echa-ind-top-extra-<key>.json`） |

- 说明：`chem.echa.europa.eu` 是 ECHA 自家化学品信息门户 ECHA CHEM 的域名；上述 `api-*` 路径由 `$RAW` 脚本探测命中，返回 ECHA 结构化 JSON。**它们不是第三方镜像**，但也不是「原始通知」文档：库存里的每条是 ECHA 汇总后的分类记录。
- `industry` 的 `items` 是**分类组（group）**，不是通知份数；`substanceNotificationPercentage` 是该组占该物质通报的百分比（由 ECHA 给出）。因此下文写「N 组 / 最高组占比 x%」，**不写「N 份通知」**。
- 本轮**没有打开任何一份企业提交的原始通知（PDF/卷宗）**，也没有下载 ECHA 的完整卷宗；「原始通知未开」这一缺口仍然存在，只能降级为「ECHA 自家 API 的协调分类 + 通报聚合已核」。
- ECHA 物质标识（`echa-cnl` 用的 ID）：HCl `100.028.723`；NaOH `100.013.805`；H₂SO₄ `100.028.763`；CuSO₄ `100.028.952`；Na₂CO₃ `100.007.127`；NaCl `100.028.726`；H₂O `100.028.902`；KOH `100.013.802`；CaCl₂ `100.030.115`；HAc `100.000.528`；NaHCO₃ `100.005.122`；KCl `100.028.374`；AgNO₃ `100.028.958`。这些是 ECHA 清单 ID，不是 EC 号（EC 号见各 ICSC 卡）。

### 4.2 协调分类（CLP Annex VI）逐试剂结果

| 试剂 | 协调分类条目（索引号；ECHA 名称；ATP/生效） | 协调危害分类（H 码） | 标签信号词 / 象形图 | 与项目摘要对照【判断】 |
|---|---|---|---|---|
| 盐酸 `hcl` | 两条：`017-002-00-2` hydrogen chloride（CLP00，2010-12-01）；`017-002-01-X` **hydrochloric acid ... %**（CLP00，2010-12-01，Note B） | 气体：Press. Gas；Acute Tox. 3 (Inhalation)* H331；Skin Corr. 1A H314。盐酸%：STOT SE 3 H335；Skin Corr. 1B H314（浓度分级见 §4.3） | 气体：Danger；H331、H314；GHS04/GHS06/GHS05。盐酸%：Danger；H335、H314；GHS07/GHS05 | 方向一致；但「1 mol/L 仍具明显刺激性和腐蚀性」与 CLP 浓度分级不符：1 M≈3.6%，<10%，ECHA 未给分类。气体与溶液是两条不同条目，项目只引 ICSC 0163（气体），ECHA 则两条都在 |
| 氢氧化钠 `naoh` | `011-002-00-6` sodium hydroxide; caustic soda（CLP00，2010-12-01） | Skin Corr. 1A H314 | Danger；H314；GHS05 | 一致；SCL 支持 1 M（≈4%，2–5%）属 Skin Corr. 1B。ECHA 协调分类**不含**「吞食有害」「呼吸道刺激」（那是 ICSC 的 UN GHS 口径）；项目未写这两条，反而与 ECHA 协调分类更接近 |
| 硫酸 `h2so4` | `016-020-00-8` sulphuric acid ... %（CLP00，2010-12-01，Note B） | Skin Corr. 1A H314（浓度分级见 §4.3） | Danger；H314；GHS05 | 一致（浓酸）；1 M≈9.8% 在 5–15% 档 → Skin Irrit. 2 + Eye Irrit. 2，不是腐蚀。项目没有明说 1 M 腐蚀，但「强腐蚀性」的表述应标明是浓酸 |
| 硫酸铜 `cuso4` | `029-004-00-0` copper sulphate（CLP00，2010-12-01） | Acute Tox. 4 (Oral)* H302；Skin Irrit. 2 H315；Eye Irrit. 2 H319；Aquatic Acute 1 H400；Aquatic Chronic 1 H410 | Warning；H302、H315、H319、H410；GHS07/GHS09 | 与项目摘要基本一致（吞食有害、皮肤/眼刺激、水生毒性极高）；项目写「铜离子对水生生物毒性极高」准确。未提 H410 长期持续影响，可补 |
| 碳酸钠 `na2co3` | `011-005-00-2` sodium carbonate（CLP00，2010-12-01） | Eye Irrit. 2 H319 | Warning；H319；GHS07 | 一致偏保守；ECHA 协调分类仅眼刺激，与 ICSC 一致；项目写「皮肤刺激/误食胃肠道刺激」超出协调分类，建议标明是健康效应描述而非 CLP 分类 |
| 氢氧化钾 `koh` | `019-002-00-8` potassium hydroxide; caustic potash（CLP00，2010-12-01） | Acute Tox. 4 (Oral)* H302；Skin Corr. 1A H314 | Danger；H302、H314；GHS07/GHS05 | 一致；1 M≈5.6% ≥5% → 1A，支持「1 M 仍腐蚀」；项目写「吞食有害」与 H302 一致 |
| 氯化钙 `cacl2` | `017-013-00-2` calcium chloride（CLP00，2010-12-01） | Eye Irrit. 2 H319 | Warning；H319；GHS07 | **仅 Eye Irrit. 2**：与项目「可致眼刺激，吞食有害」的「眼刺激」一致，但**与 ICSC 1184 的 UN GHS「严重皮肤灼伤和眼损伤、呼吸道刺激」明显冲突**。项目「吞食有害」在 CLP 协调分类中也没有（只有 Eye Irrit. 2）；业界 1.6% 通报有 Acute Tox. 4 (Oral)。建议并列两套来源，不要只写「眼刺激」 |
| 乙酸 `hac` | `607-002-00-6` acetic acid ... %（CLP00，2010-12-01，Note B） | Flam. Liq. 3 H226；Skin Corr. 1A H314（浓度分级见 §4.3） | Danger；H226、H314；GHS02/GHS05 | 冰乙酸/高浓度口径；项目「冰乙酸易燃，严重灼伤；仅用 0.001–1 M 稀溶液」处理正确。1 M≈6% 远低于 25%，CLP **未给腐蚀/刺激分类**，项目「稀溶液仍有刺激性酸味，可刺激眼和呼吸道」是感官/刺激性描述，不能写成 CLP 分类 |
| 硝酸银 `agno3` | `047-001-00-2` silver nitrate（ATP01，2010-12-01） | Ox. Sol. 2 H272；Skin Corr. 1B H314；Aquatic Acute 1 H400；Aquatic Chronic 1 H410 | Danger；H272、H314、H410；GHS03/GHS05/GHS09 | 项目「强氧化剂（可助燃）、腐蚀、严重眼损伤/皮肤灼伤、对水生生物毒性极高」均与协调分类一致；但项目「吞食有毒」**没有协调分类支持**：ICSC 1116 为「Harmful if swallowed」，ECHA 协调分类**无急性经口**，业界 24 组中仅 5.5% 通报含 Acute Tox. 4 (Oral)。建议改为「吞食有害（ICSC）；ECHA 协调分类未列急性经口」 |
| 碳酸氢钠 `nahco3` | 无协调分类（`items:[]`） | — | — | 项目「未列入 PubChem GHS 危险分类」与 ECHA 无协调分类一致；ICSC 1044 明确「No hazard classification」。业界 7 组中 98.99% 为 Not classified |
| 氯化钾 `kcl` | 无协调分类（`items:[]`） | — | — | 一致（无协调分类）；业界 8 组中 93.27% Not classified，另有 3.2% Aquatic Chronic 3、2.1% Eye Irrit. 2 等少数通报。ICSC 1450 的 GHS 栏空白。项目「未列入 PubChem 汇总、低危险」可写，但应注明「少数通报有眼刺激/水生慢性分类」更稳 |
| 氯化钠 `nacl` | 无协调分类（`items:[]`） | — | — | 一致（无协调分类）；业界 5 组中 89.21% Not classified，10.7% Eye Irrit. 2 等。项目「低危险或仅有眼刺激」与通报聚合吻合 |
| 蒸馏水 `h2o` | 无协调分类（`items:[]`） | — | — | 一致（无协调分类）；业界 4 组中 99.59% Not classified；其余 0.2% Eye Irrit. 2、0.1% Flam. Liq. 3 等极少数通报，不能理解为水的危害 |

### 4.3 ECHA 浓度分级（SCL）与「1 mol/L」口径核对

以下来自协调分类详情的 `specific-concentration-limits`（原文浓度档与 H 码）：

| 物质 | SCL 浓度档 → 分类（ECHA 原文） | 1 M 近似质量分数【判断】 | 与项目「腐蚀」措辞的关系 |
|---|---|---|---|
| HCl（`017-002-01-X`） | `C ≥ 25 %` → Skin Corr. 1B H314；`10 % ≤ C < 25 %` → Skin Irrit. 2 H315 + Eye Irrit. 2 H319；`C ≥ 10 %` → STOT SE 3 H335 | ≈3.6%（1 L 溶液约含 36.5 g HCl，按密度≈1.0 估算；精确值以该浓度 SDS 为准） | **<10% 没有列分类**；1 M 不在腐蚀档。项目「1 mol/L 仍具明显刺激性和腐蚀性」需改为「低于 CLP 分类阈值，但仍应按刺激性酸液操作」之类，不可写「腐蚀」 |
| H₂SO₄ | `C ≥ 15 %` → Skin Corr. 1A H314；`5 % ≤ C < 15 %` → Skin Irrit. 2 H315 + Eye Irrit. 2 H319 | ≈9.8%（98.1 g/L，按密度≈1.0） | 1 M 属 5–15% 刺激档，**非腐蚀档**；项目「强腐蚀性」应限定为浓硫酸（或 >15% 当量） |
| HAc | `C ≥ 90 %` → Skin Corr. 1A H314；`25 % ≤ C < 90 %` → Skin Corr. 1B H314；`10 % ≤ C < 25 %` → Skin Irrit. 2 H315 + Eye Irrit. 2 H319 | ≈6%（60.05 g/L） | 1 M <10%，**未列分类**；项目「稀溶液仍有刺激性酸味，可刺激眼和呼吸道」是感官描述，不是 CLP 分类；保留但注明 |
| NaOH | `C ≥ 5 %` → Skin Corr. 1A H314；`2 % ≤ C < 5 %` → Skin Corr. 1B H314；`0.5 % ≤ C < 2 %` → Skin Irrit. 2 + Eye Irrit. 2 | ≈4.0%（40.0 g/L） | 1 M 落在 2–5%，**属 Skin Corr. 1B** → 「1 M 仍具腐蚀性」**成立**（有 CLP 支持） |
| KOH | `C ≥ 5 %` → Skin Corr. 1A H314；`2 % ≤ C < 5 %` → Skin Corr. 1B H314；`0.5 % ≤ C < 2 %` → Skin Irrit. 2 + Eye Irrit. 2 | ≈5.6%（56.1 g/L） | 1 M ≥5%，**属 Skin Corr. 1A** → 「1 M 仍具腐蚀性」**成立** |

- 说明：上表「≈质量分数」是按 `c × M / (1000 × ρ)` 估算、取 ρ≈1.0 g/mL 的近似值；未从 SDS 获取 1 M 溶液精确密度与 w/w。CLP 浓度档针对「物质/混合物中该物质的浓度」，严格换算需按配方与密度；此处仅用于判断数量级（3.6% 远低于 10%、9.8% 落在 5–15%、6% 远低于 10%）。
- 【判断】「CLP 未分类」不等于「无刺激性/无危险」：1 M HCl 仍有明显酸味与刺激；但安全摘要属**危害分类陈述**，应把「分类」与「实际刺激/操作建议」分开写，避免把未达分类阈值写成「仍腐蚀」。这是本轮对 `reagents.ts` 安全文案最实质的科学准确性问题（与盐酸、硫酸、乙酸三条相关）。
- ECHA 协调分类中带 `*` 的条目（Acute Tox. 4 (Oral)* 等）为「最低分类」（minimum classification），企业可能给出更严分类；写文案时不宜只取最低分类说「只有轻微危害」。CaCl₂ 的 ICSC 更严即为例。

### 4.4 业界通报聚合（`industry`）

| 试剂 | 分类组数 | 未分类占比 | 最高占比组（占比；来源；最后更新） | 该组危害（H 码） |
|---|---|---|---|---|
| HCl | 43 | 0.82% | 25.97%；CLP Submission；2026-07-21 | STOT SE 3 H335 + Skin Corr. 1B H314（注：聚合含气体与不同浓度溶液，不能直接与单一形态对应） |
| NaOH | 30 | 0.80% | 46.38%；REACH Joint (Full)；2026-05-08 | Met. Corr. 1 H290 + Skin Corr. 1A H314 + Eye Dam. 1 H318 |
| H₂SO₄ | 21 | 0.64% | 92.08%；REACH Joint (Full)；2026-08-03 | Skin Corr. 1A H314 |
| CuSO₄ | 16 | 0.74% | 60.62%；REACH Joint (Full)；2025-09-29 | H302 + H315 + H319 + H400 + H410 |
| Na₂CO₃ | 13 | 0.77% | 98.80%；REACH Joint (Full)；2021-09-08 | Eye Irrit. 2 H319 |
| NaCl | 5 | **89.21%** | 89.21% Not classified；REACH Joint (Full)；2023-09-28 | — |
| H₂O | 4 | **99.59%** | 99.59% Not classified；CLP Submission；2026-10-14 | — |
| KOH | 38 | 1.13% | 64.95%；REACH Joint (Full)；2024-11-20 | Acute Tox. 4 (Oral) H302 + Skin Corr. 1A H314 |
| CaCl₂ | 7 | 1.53% | 95.57%；REACH Joint (Full)；2023-09-29 | Eye Irrit. 2 H319 |
| HAc | 25 | 1.49% | 80.58%；REACH Joint (Full)；2019-04-25 | Flam. Liq. 3 H226 + Skin Corr. 1A H314 |
| NaHCO₃ | 7 | **98.99%** | 98.99% Not classified；REACH Joint (Full)；2021-02-09 | — |
| KCl | 8 | **93.27%** | 93.27% Not classified；REACH Joint (Full)；2011-09-12 | — |
| AgNO₃ | 24 | 0.17% | 48.29%；REACH Joint (Intermediate)；2018-05-06 | Ox. Sol. 2 H272 + Skin Corr. 1B H314 + Aquatic Acute 1 H400 + Aquatic Chronic 1 H410 |

- AgNO₃ 的聚合占比（按组加权）：Aquatic Acute 1 H400 99.5%、Aquatic Chronic 1 H410 94.7%、Ox. Sol. 2 H272 93.3%、Skin Corr. 1B H314 87.8%、Eye Dam. 1 H318 39.2%、Met. Corr. 1 H290 25.5%、Repr. 1B H360D 17.6%、Skin Corr. 1A H314 11.6%、Ox. Sol. 1 H271 6.0%、Acute Tox. 4 (Oral) H302 5.5%。→ 「吞食有害」在业界通报中存在（5.5%），但不是协调分类，也不是主流；项目不应写「有毒」。
- CuSO₄ 聚合中另有 26.1% Eye Dam. 1、16.5% Skin Sens. 1、16.4% STOT RE 2、16.2% Carc. 1A、8.1% Repr. 1B 等（多为个别企业的更严分类）；CuSO₄ 的协调分类只列了 5 项，项目摘要按协调分类写是合理的，但若要全面，可注明「部分企业通报更严（含致癌/生殖毒性等），本表只按协调分类概括」。
- 【判断】`industry` 百分比不是「权威程度」也不是「危害概率」；它只说明企业通报的分类分布。钠盐/水的高「未分类」占比与项目「低危险」方向一致，但不能据此写「无危害」。

---

## 5. 教材：人教版《普通高中教科书·化学 必修第一册》

### 5.1 来源与文件校验

- 平台：国家中小学智慧教育平台（教育部主办）`https://basic.smartedu.cn/`；本轮直接调用其资源详情接口：
  `GET https://s-file-1.ykt.cbern.com.cn/zxx/ndrv2/resources/tch_material/details/5cd19072-e40d-4a73-8580-7b7ada5d4005.json` → **HTTP 200**，15,355 B（保存 `smartedu-detail.json`）。
  - 标题：**普通高中教科书·化学 必修 第一册**；provider：人民教育出版社；tags：电子教材 / 教材 / 人教版 / 必修 第一册 / 高中年级 / 高中 / 化学。
  - `create_time` 2022-09-29；`online_time` 2025-08-05；`update_time` **2026-08-18**。
- 电子教材 PDF：从详情返回的 `ti_items` 中 `ebook_mapping`/PDF 源取得（完整 URL 记录在 `smartedu-pdf-result.txt`）；`GET https://r1-ndr-private.ykt.cbern.com.cn/edu_product/esp/assets/5cd19072-e40d-4a73-8580-7b7ada5d4005.pkg/9787107335747_普通高中教科书·化学_高一年级_必修第一册_人民教育出版社_1787020906934.pdf` → **HTTP 200**，`application/pdf`，**14,050,385 B**。
  - 保存：`D:\chem-stage\safety-audit-2026-12-18\pep-chem-bx1-2019.pdf`；**SHA-256 = `26697BCBFB058051AEFE2533789B81312759A28F3C0E6E507295AC5E2FDDAF8B`**。
  - PDF 元数据：PDF 1.7；页数 **139**；`creationDate D:20260716084448+08'00'`；`modDate D:20260716203359+08'00'`；无内嵌书签。
  - 文件名含 ISBN `9787107335747`；正文版权页（PDF p3）署名「人民教育出版社 课程教材研究所 化学课程教材研究开发中心 编著；总主编 王晶 郑长龙；本册主编 王晶 毕华林」；未提取到印次/版次文字。每页页脚有「**仅供个人学习使用，未经授权不得另做他用**」水印。
- 【判断】这是**教育部平台当前挂载的人教版必修一电子教材**，可用于核对「当前官方电子版」的页码/用量；不要把它称作「2019 年第 1 版第 1 次印刷」——PDF 生成于 2026-07-16，平台 2026-08-18 更新，且 TOC 页码与旧印次不同。
- 本轮**未**从出版社官网/其他渠道取得必修第二册、选择性必修 1 的官方完整电子教材；本轮也**未重开**《普通高中化学课程标准（2017 年版 2020 年修订）》PDF（`CURRICULUM_EXPERIMENTS.md` 中课标 9 项必做实验的结论沿用既有核查，不在本次「直接核实」范围）。
- 提取方式：PyMuPDF（`pdf_extract.py`），逐页文本存 `pep-bx1-pages.json`（139 项），全文 `pep-bx1-fulltext.txt`。本 PDF 印刷页 = PDF 页 − 5（如 PDF p14 = 印刷 p9）。

### 5.2 页码/印次差异（必须写进文档的发现）

| 项目 | 本份官方电子教材（2026-07-16 生成；2026-08-18 更新） | 旧引用（此前从第三方文章/旧印次摘录） |
|---|---|---|
| 第二章 海水中的重要元素——钠和氯 | 印刷 **p33** | p33（同） |
| 第二章第一节 钠及其化合物 | 印刷 **p34** | p34（同） |
| 第二章第二节 氯及其化合物 | 印刷 **p44** | p44（同） |
| 第二章第三节 物质的量 | 印刷 **p53** | **p49** |
| 实验活动 1 配制一定物质的量浓度的溶液 | 印刷 **p65–66** | **p61**（或 61 起） |
| 第三章 铁 金属材料 | 印刷 p67 | p67（同，据 TOC） |

- 本份官方 TOC（PDF p5，印刷 p4）逐项：绪言 2；第一章 5；第一节 6；第二节 14；第三节 22；整理与提升 29；第二章 33；第一节 34；第二节 44；第三节 53；整理与提升 62；实验活动1 65；第三章 67；第一节 68；第二节 78；整理与提升 87；实验活动2 90；第四章 91；第一节 92；第二节 107；第三节 113；整理与提升 118；实验活动3 122；附录 I–VI 123–129。
- 旧微信文章（搜索摘要，非本轮直接核实对象）同时出现「物质的量 49」与「实验活动1 61」；与本份电子教材的 53/65 不同。**结论：不能把页码写死为与印次无关的常数**；引用格式建议「据国家中小学智慧教育平台 2026-12-18 所取人教版必修第一册电子教材（PDF 生成 2026-07-16），印刷页 pX；其他印次请以手头教材为准」。
- 另：本轮逐页核对发现若干**正文内容/操作**与旧表不一致（见 §5.3），说明旧表可能混用了旧版/其他来源或概括失误，不只是页码偏移。

### 5.3 必修一 11 行逐条核对（`docs/CURRICULUM_EXPERIMENTS.md:210–221`）

> 行号对应 `CURRICULUM_EXPERIMENTS.md` 的 3.1 节表格；「落点」为印刷页/PDF 页。引文来自 `pep-bx1-pages.json` 对应 PDF 页。

**行 210｜正文实验：Fe(OH)₃ 胶体的制备与丁达尔效应**
- 落点：**【实验1-1】**，印刷 **p9** / PDF p14。
- 页码/编号：旧表「编号未核实」→ 已核实为「实验1-1」。
- 原文用量：「取两个100 mL 小烧杯，分别加入40 mL 蒸馏水和40 mL NaCl溶液。将烧杯中的蒸馏水加热至沸腾，向沸水中逐滴加入5~6滴FeCl3饱和溶液。继续煮沸至液体呈红褐色，停止加热。」随后「用红色激光笔照射…与光束垂直方向观察」。
- **差异**：旧表写「与 CuSO₄ 溶液对照」——**教材对照的是 NaCl 溶液**，不是 CuSO₄；「CuSO₄ 溶液无此现象」也不属于本实验。旧表也漏了「40 mL」用量。建议按原文改。

**行 211｜实验 1-2：电解质溶液的导电性**
- 落点：**【实验1-2】**，印刷 **p14** / PDF p19。
- 原文：干燥 NaCl 固体、干燥 KNO₃ 固体、蒸馏水、NaCl 溶液、KNO₃ 溶液；石墨电极；先测干燥固体与纯水，再溶入水后测溶液；并联系已学 HCl/NaOH 的电离。
- 核对：旧表主要试剂/操作与教材一致；无需改。可补「p14」。

**行 212｜实验 1-3：Na₂SO₄ 与 BaCl₂ 的离子反应**
- 落点：**【实验1-3】**，印刷 **p17** / PDF p22。
- 原文：「向盛有2 mL Na2SO4稀溶液的试管中加入2 mL BaCl2稀溶液（二者恰好完全反应）」。
- 核对：用量 **2 mL + 2 mL**、恰好完全反应，与旧表一致；可补「p17」。

**行 213｜实验 2-1、2-2：钠的取用、切割与在空气中加热**
- 落点：**实验2-1 p34**（PDF p39）、**实验2-2 p35**（PDF p40）。
- 原文要点：2-1 用镊子取钠、滤纸吸干煤油、用小刀切取；2-2「将一个干燥的坩埚加热，同时切取一块绿豆大的钠，迅速投到热坩埚中。继续加热坩埚片刻，待钠熔化后立即撤掉酒精灯」。
- **差异**：①旧表「玻璃片切割」→ 教材是**小刀/刀**切割，不是玻璃片；②旧表「钠块放在坩埚/石棉网上加热」→ 教材是**在干燥坩埚中加热**（非石棉网）；③产物「淡黄色 Na₂O₂」是教材结论（现象：先熔成小球、剧烈燃烧、黄色火焰）。建议按原文改。

**行 214｜实验 2-3：钠与水反应**
- 落点：**探究「钠与水的反应」**，印刷 **p36–37** / PDF p41–42。
- 原文：「在烧杯中加入一些水，滴入几滴酚酞溶液，然后把一块绿豆大的钠放入水中」；教材提示不要近距离俯视等。
- **差异**：①这是**正文「探究」**，不是编号「实验2-3」；②用量为「一块绿豆大的钠」+ 滴有酚酞的水，**教材正文没有「检验生成气体（可选）」**；③旧表把操作归到 2-3 是编号错误（实验2-3 实为 Na₂O₂ 与水，见下）。现象「浮、熔、游、响、红」是教材归纳的要点，可保留为现象结论。

**行 215｜实验 2-4：过氧化钠与水反应**
- 落点：**【实验2-3】**，印刷 **p37** / PDF p42。
- 原文：「将1~2 mL 水滴入盛有1~2 g 过氧化钠固体的试管中，立即把带火星的木条伸入试管中…用手轻轻触摸试管外壁…用pH试纸检验溶液的酸碱性」。
- **差异**：①教材编号是 **实验2-3**（旧表写 2-4）；②**用 pH 试纸**测酸碱性，**不是滴加酚酞**；③用量 1~2 mL 水 + 1~2 g Na₂O₂。建议按原文改。

**行 216｜实验 2-5：碳酸钠与碳酸氢钠的性质**
- 落点：**实验2-4** 印刷 **p38–39**（PDF p43–44）、**实验2-5** 印刷 **p39** / PDF p44；**实验2-6** 印刷 **p40** / PDF p45；**练习与应用第6题** 印刷 **p43** / PDF p48。
- 原文要点：
  - 实验2-4：Na₂CO₃、NaHCO₃ **各约 1 g**；（1）观察外观（Na₂CO₃ 白色粉末、NaHCO₃ 细小白色晶体）；（2）加几滴水，触摸试管感受温度变化（Na₂CO₃ 结块成晶体并放热；NaHCO₃ 溶解吸热）；（3）加 5 mL 水，振荡；（4）滴 1~2 滴酚酞，比较颜色（均显碱性）。
  - 实验2-5：加热热稳定性，NaHCO₃ 受热分解产生使澄清石灰水变浑浊的气体，Na₂CO₃ 受热稳定。
  - 实验2-6（旧表漏列）：焰色试验（Na₂CO₃、K₂CO₃；蓝色钴玻璃观察 K）。
  - **HCl 反应**：教材正文实验 **没有**「分别与盐酸反应（量不同）」；相关内容出现在 **练习与应用 第6题（p43）**：「向盛有Na2CO3溶液的试管中滴加稀盐酸，开始无气泡产生，一段时间后产生气泡」的探究题（还要求设计鉴别 NaHCO₃/Na₂CO₃ 的方案）。旧表把练习题/拓展内容写成了正文实验。
- **差异**：编号错位（旧表 2-5 → 教材 2-4/2-5/2-6 分组）、漏列焰色试验、把练习题当归一实验；「Na₂CO₃ 与酸分步反应，NaHCO₃ 较快产气」作为原理结论可保留，但不能标为教材正文「实验2-5」内容。用量可补「各约 1 g；5 mL 水；1~2 滴酚酞」。

**行 217｜实验 2-7～2-9：氯气的性质、制备与 Cl⁻ 的检验**
- 落点：**实验2-7** 印刷 **p45** / PDF p50；**实验2-8** 印刷 **p46** / PDF p51；**实验2-9** 印刷 **p49** / PDF p54；**氯气的实验室制法** 正文 印刷 **p48** / PDF p53（图 2-17）；「氯水的性质/光照分解」正文与数字化实验 p47–48 附近。
- 原文要点：
  - 实验2-7：点燃 H₂，伸入盛 Cl₂ 的集气瓶 → 苍白色火焰、瓶口白雾（HCl）。
  - 实验2-8：干燥与湿润的有色纸条（或布条）分别放入干燥 Cl₂ 集气瓶；另放有色鲜花 → 干燥氯气不漂白、湿润氯气漂白。
  - 实验2-9：3 支试管分别加 **2~3 mL** 稀盐酸、NaCl 溶液、Na₂CO₃ 溶液，各滴 AgNO₃ 溶液；再滴少量稀 HNO₃ → AgCl 白色沉淀不溶，Ag₂CO₃ 溶解并产生气体。
  - 制备：正文「通常用浓盐酸与二氧化锰反应来制取氯气」，`MnO2 + 4HCl(浓) △= MnCl2 + Cl2↑ + 2H2O`；装置图 2-17 **含尾气吸收（NaOH）**；**不是**编号「实验」。
- **差异**：旧表把「制备」并入「实验2-7～2-9」，易被读成编号实验；建议分开写「正文：氯气的实验室制法（p48）」。其余现象/试剂与教材大体一致（旧表未列用量，可补 2~3 mL）。旧表「Ag₂CO₃ 溶解并产生气体」教材是「沉淀溶解并产生气体」，方向一致。

**行 218｜实验活动 1：配制一定物质的量浓度的溶液**
- 落点：**实验活动1** 印刷 **p65–66** / PDF p70–71；另正文 **实验2-10** 印刷 **p59** / PDF p64。
- 原文要点：
  - 实验活动1 步骤1「配制100 mL 1.00 mol/L NaCl溶液」：（1）计算所需 NaCl 固体的质量（**教材留空**，学生填；5.85 g 是按 n=cV、M=58.44 g/mol 计算所得，**不是教材印出的称量值**）；（2）天平称量；（3）放入烧杯，加 **40 mL 蒸馏水**，玻璃棒搅拌溶解；沿玻璃棒注入 **100 mL 容量瓶**，用少量蒸馏水洗涤烧杯内壁和玻璃棒 **2~3 次**，洗涤液并入；加水至刻度线以下 **1~2 cm**，改用胶头滴管滴至凹液面与刻度线相切，盖塞倒转摇匀；（4）装入试剂瓶贴标签。
  - 步骤2「用1.00 mol/L NaCl溶液配制100 mL 0.50 mol/L NaCl溶液」：（1）计算所需 1.00 mol/L 溶液体积（**留空**；50.0 mL 为计算值）；（2）用量筒量取（教材脚注：用移液管更精确）并注入烧杯；（3）加入 **20 mL 蒸馏水**，搅拌；转入 **100 mL 容量瓶**；洗涤 2~3 次；定容至 100 mL；摇匀；（4）装瓶。
  - 实验2-10 在正文 p59：配制 100 mL 1.00 mol/L NaCl 溶液，步骤同上（计算空、称量、烧杯中溶解、转移、洗涤、定容）；脚注提到「为了与容量瓶的精度相匹配，本实验宜使用分析天平称量，学校可根据实际情况选用托盘天平或普通电子天平代替」等。
- **差异**：①旧表「另用 1.00 mol/L 溶液配 0.50 mol/L（取 50 mL 稀释）」漏了「最终配成 **100 mL**、先加 20 mL 水、转入 100 mL 容量瓶」；②旧表把「实验活动1」与正文「实验2-10」混为一条；③「5.85 g」「50.0 mL」是计算值不是教材印出的数值，写作时须标「由…计算得」；④旧表「天平称量」可保留，但教材实验活动1 未指定天平类型（脚注在 2-10 附近）。建议按原文补全，并把落点写为「实验活动1 p65–66（对应正文实验2-10 p59）」。

**行 219｜实验 3-1、3-2：铁的氢氧化物的制备与 Fe³⁺ 的检验**
- 落点：**实验3-1 p71** / PDF p76；**实验3-2 p72** / PDF p77；另有 **实验3-3 p73**（FeCl₃ + 过量 Fe 粉 + KSCN，再滴氯水；旧表未列，可不补）。
- 原文要点：实验3-1：取少量 FeCl₃、FeSO₄ 溶液，分别滴加 NaOH 溶液，观察沉淀颜色与变化（Fe(OH)₂ 白色→灰绿→红褐）；实验3-2：取少量 FeCl₃、FeCl₂ 溶液，分别滴加几滴 KSCN 溶液（Fe³⁺ 显血红色）。
- 核对：旧表与教材一致；可补 p71–72。旧表「FeSO₄ 与 NaOH 操作防氧化」是合理的教学提示，不是教材原文。

**行 220｜实验活动 2：铁及其化合物的性质（综合）**
- 落点：**实验活动2** 印刷 **p90** / PDF p95。
- 原文要点（用量）：用品：CuSO₄ 溶液、稀 FeCl₃ 溶液、FeCl₂ 溶液、FeSO₄ 溶液、酸性 KMnO₄ 溶液、KSCN 溶液、KI 溶液、淀粉溶液、蒸馏水、锌片、铜片、铁粉、铁丝等。步骤：（1）取 **2 mL CuSO₄ 溶液** 于试管，放入一段铁丝/铁粉（表中写 Fe 丝），观察；（2）①取 **3 mL 稀 FeCl₃ 溶液**，加入少量铜片；②取 **3 mL 水**，滴加几滴稀 FeCl₃ 溶液，再滴 **3 滴 KI 溶液** 和 **2 滴淀粉溶液**；（3）①取 **3 mL FeCl₂ 溶液**，加入少量锌片；②取少量酸性 KMnO₄ 溶液，加入少量 FeSO₄ 溶液，紫色褪去后滴 **2 滴 KSCN 溶液**；（4）取 **2 mL 水** 滴几滴稀 FeCl₃ 溶液，再滴几滴 KSCN 溶液；另取少量稀 FeCl₃ 溶液加适量铁粉，振荡后滴几滴 KSCN 溶液。
- **差异**：旧表与教材主体一致；可补「3 mL 水稀释 FeCl₃ 再做 KI-淀粉」「2 mL 水稀释 FeCl₃ 再做 KSCN」等用量细节；旧表写「Fe 丝/Fe 粉」符合教材用品（铁丝、铁粉）。旧表把「FeCl₃+KSCN」列入（4）的前半，正确。

**行 221｜实验活动 3：同周期、同主族元素性质的递变**
- 落点：**实验活动3** 印刷 **p122** / PDF p127。
- 原文要点：
  - 用品：镁条、新制氯水、溴水、NaBr 溶液、NaI 溶液、MgCl₂ 溶液、AlCl₃ 溶液、氨水、**2 mol/L NaOH、2 mol/L 盐酸**、酚酞、蒸馏水；**用品清单没有金属钠**。
  - 卤素置换：取 3 滴 NaBr 溶液、3 滴 NaI 溶液、3 滴新制氯水于点滴板，再向 NaBr、NaI 中分别滴加 3 滴氯水；另取 3 滴 NaI 溶液滴加 3 滴溴水，观察颜色。
  - 同周期：由「钠、镁与水的反应」引入——①**回忆钠与水反应的实验**；②设计实验比较镁与冷水、热水的反应；用 MgCl₂、AlCl₃ 与氨水/NaOH 制备 Mg(OH)₂、Al(OH)₃，再分别与 NaOH、盐酸反应，比较溶解性。
  - **差异**：①旧表把「Na」列为试剂、把「Na/Mg 与冷水/热水」写成既定操作 → 教材中钠只是**回忆**，用品无钠；Mg 与冷水/热水是**设计实验**（未给用量）；②Mg(OH)₂、Al(OH)₃ 与 NaOH/盐酸是**设计/探究任务**，不是给定步骤；③卤素置换用量 **3 滴**可补。旧表「Mg 与热水缓慢产生气泡、溶液变红」是预期结论，可保留但不应写成教材给定现象。

### 5.4 其他核对提示

- 「实验活动1」与「实验2-10」的「5.85 g」「50.0 mL」为计算值：`n(NaCl)=1.00 mol/L×0.100 L=0.100 mol`，`m=0.100×58.44≈5.844≈5.85 g`；`V=0.50×100/1.00=50.0 mL`。教材原文均为填空，未印出数值；旧表把这些写成操作说明不算错，但若声称「教材原文为 5.85 g」则不实。
- 本轮未核对「实验活动1」教材对容量瓶使用注意事项的完整文字（p65 前文 p59–60 有容量瓶使用说明）；旧表「容量瓶不能加热、不能溶解固体、不能长期存放溶液」是通用规范，属合理补充而非本页原文。
- 旧表列了「必修二 11 行、选必1 10 行」，本轮**未**取得这两册官方完整电子教材，故未核；请勿把 §5.3 的结论外推到其他册或旧印次。
- 教材只用于核对「教材落点/用量」；安全注意点（如「Cl₂ 剧毒」「BaCl₂ 有毒」「KSCN 有毒」）不是教材原文，应继续由安全资料独立支撑。

---

## 6. 「已直接核实 / 仍未核实 / 需要人工或机构获取」清单

### 6.1 已直接核实（本轮有原始响应/正文或官方 PDF 为依据）

1. **ICSC 11/11 张当前试剂卡**（0163、0360、0362、0751、1135、0357、1184、0363、1044、1450、1116）：INCHEM 镜像全文 200；卡号、卡名、CAS、版本日期、GHS 分类、OEL、关键健康效应逐字摘录见 §2.3。另 5 张规划试剂卡（1051、0614、0952、0827、1193）也已读全文。
2. **ICSC 访问事实**：ILO 官网 16/16 张 403（响应大小/URL/日志已保存）；没有绕过、没有冒充打开。
3. **NPG 6 个相关条目**（0002、0332、0523、0557、0565、0577）：CDC 页面直连 200；IDLH/REL/症状/防护要点见 §3.2；7 种试剂 CAS 索引 0 命中（无 NPG 条目）；AgNO₃ 无专页、仅 0557 银通用条目。
4. **ECHA 协调分类 13/13 种**（9 个有、4 个无）及浓度分级 SCL（HCl、H₂SO₄、HAc、NaOH、KOH）；**业界通报分类组聚合 13/13 种**（组数、未分类占比、最高组）；数据经 ECHA 自家 `chem.echa.europa.eu` API 200 取得；ECHA 公众网页 403、SPA/猜测端点不可用的访问事实已记录。
5. **教材必修第一册 11 行**：官方电子教材 PDF（SHA-256 已记录）逐页核对：页码、实验编号、精确用量、旧表差异（§5.3）；页码随印次变化的证据（§5.2）。
6. **项目现状**：`reagents.ts` 11 个 ICSC 引用与安全摘要原文（p130–421）；`icsc-cards-2026-12-17.tsv` 21 行映射（NaCl、H₂O、AgCl、Cu(OH)₂ 无卡号）；`CURRICULUM_EXPERIMENTS.md:202,208–221` 的「未逐页核对」声明与 11 行内容。

### 6.2 仍未核实（本轮未取得直接证据）

1. **ILO 当前 ICSC 数据库页面**（`chemicalsafety.ilo.org`）本身：403；INCHEM 镜像的卡版本是否与 ILO 线上最新一致、ILO 是否已有更新版，未核。
2. **「原始通知」**：ECHA C&L 的逐份企业通知/卷宗原件未打开；仅核到 ECHA 自家 API 的协调分类与通报聚合。通报聚合是「组」不是「份」。
3. **NaCl、H₂O 的 ICSC 证据**：无卡号，ICSC 无法背书；只能 PubChem GHS/ECHA 聚合。
4. **NPG 对 CuSO₄、Na₂CO₃、CaCl₂、NaHCO₃、KCl、NaCl、H₂O 的覆盖**：无条目（CAS 索引 0 命中）；AgNO₃ 无专页。
5. **教材必修第二册、选择性必修 1** 的页码/用量/编号：未取得官方完整电子教材，未核；**课标原文本轮未重开**（沿用 `CURRICULUM_EXPERIMENTS.md` 既有结论）。
6. **纸本各印次**：本份电子教材页码 = 2026-07 生成版本；2019 年第 1 版/后续重印的页码与文字是否完全一致未核（已知旧文章 49/61 与本份 53/65 不同）。
7. **1 M 溶液的精确 w/w 与密度**：§4.3 只做数量级估算（ρ≈1.0）；未从各试剂 1 M SDS 取精确密度。结论「1 M HCl/H₂SO₄/HAc 未达 CLP 腐蚀档」数量级稳健，但精确浓度档归属应以实测 w/w 为准。
8. **CaCl₂ 的实验室实际形态**（无水 vs 二水合物）：ICSC 1184 为无水；二水合物（CAS 10035-04-8）另有卡片/分类，本轮未核。同理 CuSO₄ 无水 vs 五水、Na₂CO₃ 无水 vs 十水；实验室采购形态未确认。
9. **教材正文引用的「现象」**：本轮核对以教材原文为准；旧表一些现象细节（如「钠与水浮熔游响红」「Mg 与热水缓慢气泡」）属教材结论/教学归纳，未逐字比对全部现象表述；仅对关键的编号/用量/操作差异做了逐字核对。

### 6.3 需要人工/机构获取

1. **ILO 当前卡片**：由人工在可访问 ILO 的网络/机构账号下载 16 张卡 PDF 或向 ILO 申请确认；或由图书馆代查最新版，核对与 INCHEM 镜像是否一致。
2. **ECHA 原始通知**：需通过 ECHA CHEM 的交互式页面/订阅服务或向 ECHA 请求某物质的通报清单；单份通知通常需向通报企业/ECHA 申请。若机构有 ECHA 账号或可执行 JS 的浏览器，可复核网页端与 API 是否一致。
3. **教材**：需人工按手头纸本（版次/印次页）核对页码与用量；必修二/选必 1 需购买/借阅或通过学校/出版社获取官方电子教材；课标 PDF 需从教育部官网重下并核对附录 3。
4. **SDS 精确浓度/密度**：向试剂供应商索取与实验室采购批次/形态一致的 SDS（如 1 M HCl、1 M H₂SO₄、1 M HAc、CaCl₂ 二水合物等），用于精确 w/w 换算与 GHS 标签核对。
5. **许可/法律**：ICSC（© ILO/WHO，全权利保留）与教材（个人学习水印）若要公开转载成段正文，需先确认许可；本证据文件的英文引文为核查用途的有限摘录，正式公开前建议由项目负责人评估引用边界。

---

## 7. 建议如何在文档与数据层标注（避免把未核实写成已核实）

> 本条是【判断/建议】，不是事实。**本轮没有修改任何数据/文档文件**；供 lead 决定是否在后续单独变更中采纳。

### 7.1 数据层（`web/src/domain/data/reagents.ts`、`sources.ts`）

1. **给 `safety.icsc` 增加来源/范围字段**，例如：
   ```ts
   icsc?: {
     readonly card: string
     readonly name: string
     readonly title?: string          // 卡片英文全名（如 HYDROGEN CHLORIDE）
     readonly substanceForm?: 'gas' | 'anhydrous' | 'solution' | 'glacial' | 'solid'
     readonly version?: string        // 卡片日期，如 '2016-11'
     readonly via: 'inchem-mirror' | 'ilo-direct'
     readonly url: string
     readonly checkedAt: string       // '2026-12-18'
     readonly note?: string
   }
   ```
   - `hcl`：`title: 'HYDROGEN CHLORIDE'`、`substanceForm: 'gas'`、`note: 'ICSC 0163 为无水氯化氢气体；盐酸水溶液见脚注 UN 1789 / NPG 0332（solution）'`；不要把 `name` 写成 `hydrochloric acid` 而不解释。
   - `cuso4`：`title: 'COPPER SULFATE (anhydrous)'`、`substanceForm: 'anhydrous'`。
   - `cacl2`：`title: 'CALCIUM CHLORIDE (ANHYDROUS)'`。
   - `h2so4`：`title: 'SULFURIC ACID, concentrated (> 51% …)'`。
   - `hac`：`title: 'ACETIC ACID'`、`substanceForm: 'glacial'`。
   - `na2co3`：`substanceForm: 'anhydrous'`。
   - `naoh`/`koh`：卡片为固体（UN 1823/1813），溶液见脚注 UN 1824/1814。
   - 无卡：`nacl`、`h2o` 保持无 `icsc`，不要补假卡号；可在 `sources.ts` 注明「无 ICSC 卡；仅 PubChem GHS / ECHA 通报聚合」。
2. **`buildSafety` 的引用文案**（当前 `reagents.ts:78–85`）写的是「卡号经 PubChem LicenseNote 核对，未逐字抄录」。本次已逐字核对 INCHEM 镜像，可改为按来源分档：
   - `'ICSC ${card}（${title}，${version}）；经 INCHEM 镜像逐字核对（ILO 官网 403，2026-12-18）'`；
   - 或保留 `via` 字段并在 UI 显示「直接核对：INCHEM 镜像 / ILO 官网未直连」。
   - **不要**写「已核对 ILO 官网」；只能写「已核对 INCHEM 镜像（ILO/WHO 授权联合出版）」。
3. **新增 `reviewLevel` / `verifiedAt` 枚举**（建议）：`direct-primary`（官方页面/官方 PDF 直连 200）、`official-mirror`（INCHEM 这类官方联合平台）、`official-api`（ECHA 自家 API）、`secondary`（PubChem 汇总）、`unverified`。每项 `safety` 至少记录：`icsc`（若有）、`npg`（若有，记录 code 与 IDLH/REL 出处）、`echa`（协调分类 + 通报日期/来源）。概览文案按最弱来源标注，例如「ICSC 为 INCHEM 镜像；NPG 直连；ECHA 为 API 聚合；未见原始通知」。
4. **逐试剂文案修改建议（只列必须改的）**：
   - `hcl`：将「1 mol/L 仍具明显刺激性和腐蚀性」改为「1 mol/L 低于 CLP 腐蚀分类阈值（约 3.6%，<10%），但仍为有明显刺激性的酸液，须按酸液防护」；或删去「腐蚀性」对 1 M 的断言。补「ICSC 0163 为气体卡；NPG 0332 覆盖溶液；IDLH 50 ppm、REL C 5 ppm」。
   - `h2so4`：把「强腐蚀性」限定为「浓硫酸/高浓度（CLP 1A ≥15%）」；1 M（≈9.8%）为 5–15% 刺激档；补「ICSC：吸入致命、可能腐蚀金属」。
   - `hac`：把「稀溶液仍有刺激性」标注为感官/操作描述而非 CLP 分类；1 M≈6% 未达 CLP 腐蚀/刺激阈值；保留「仅用 0.001–1 M，不涉及冰乙酸」。
   - `cacl2`：改为「ICSC 1184（无水）UN GHS：造成严重皮肤灼伤和眼损伤、可能引起呼吸道刺激、吞食可能有害；ECHA CLP 协调分类仅 Eye Irrit. 2 (H319)，业界通报 95.57% 同。两套口径不一致，本摘要并列」；「吞食可能有害」是 ICSC 的「May be harmful if swallowed」，不要写成确定的「吞食有害」。
   - `agno3`：把「吞食有毒」改为「吞食有害（ICSC 1116 Harmful if swallowed；ECHA 协调分类未列急性经口，业界 5.5% 通报 Acute Tox. 4 Oral；ECHA 协调分类为 Ox. Sol. 2 / Skin Corr. 1B / Aquatic Acute 1 / Aquatic Chronic 1）」；「见光/皮肤染黑」移到操作提示，注明非 ICSC 分类原文。
   - `kcl`：改为「ICSC 1450：刺激眼和呼吸道；大量摄入可影响心血管系统，导致心律失常；GHS 栏空白、无协调分类；业界 93.27% 未分类」；删「轻度」「电解质平衡」这类与卡片不一致的措辞。
   - `na2co3`：把「误食可致胃肠道刺激」标为健康效应描述（ICSC 症状：sore throat、nausea、abdominal pain）；GHS 分类仅 Eye Irrit. 2 H319。
   - `nahco3`：可补「ICSC 1044：No hazard classification；>50°C 分解」，并保留「不把实验室试剂当食品」。
   - `naoh`/`koh`：补「ICSC：吞食有害（KOH H302；NaOH 卡亦写 Harmful if swallowed）、可能引起呼吸道刺激；TLV 2 mg/m³ ceiling；1 M 属 CLP 腐蚀档（NaOH 1B、KOH 1A）」。
   - `nacl`/`h2o`：注明「无 ICSC 卡；PubChem GHS/ECHA 通报聚合为低危险/未分类，但不可写『绝对安全』」；不要出现「经 ICSC 核对」。
5. **`sources.ts` 来源条目**：为 ICSC 增加 `via: INCHEM`、`cardVersion`、`accessedAt: 2026-12-18`、`iloDirectStatus: 403`；为 NPG 增加 `npgCode`、`accessedAt`；为 ECHA 增加 `endpoint`、`retrievedAt`、`dataNature: 'harmonized + industry-aggregate (not notifications)'`；教材来源增加 `edition: 人教版必修第一册`、`platformUpdated: 2026-08-18`、`pdfCreated: 2026-07-16`、`sha256`（或仅记录哈希，不入库 PDF）。

### 7.2 文档层（`docs/CURRICULUM_EXPERIMENTS.md`、`docs/DATA_SOURCES.md`、`docs/evidence/source-audit-2026-12-17.md`）

1. `CURRICULUM_EXPERIMENTS.md:202` 的「**用量为参考量，未与教材原文逐页核对**」与表头「（参考，未逐页核对）」不能整表删掉：应改为**分册/分版本限定**，例如：
   > 必修第一册 11 行已对照国家中小学智慧教育平台 2026-12-18 所取人教版电子教材（PDF 生成 2026-07-16；印刷页 = PDF 页 − 5）逐页核对编号、用量与主要操作；其他册（必修第二册、选择性必修 1）**尚未**逐页核对，仍为参考量。教材页码随印次变化，引用时须注明版本/印次。
2. 对 §5.3 列出的 7 处实质差异（行 210 对照 NaCl、213 切割/加热、214 编号、215 pH 试纸、216 编号+练习题、217 制备定位、218 补 100 mL、221 钠/设计实验）逐条修订表格或加注；不要只补页码不改内容。
3. `DATA_SOURCES.md` 与 `source-audit-2026-12-17.md`：把「ICSC 卡号经 PubChem LicenseNote 核对」升级为「2026-12-18 经 INCHEM 镜像逐字核对 11 张当前卡；ILO 官网 403；NaCl/H₂O 无卡」；NPG「已直连 6 条，其余无条目」；ECHA「网页 403；经 ECHA 自有 API 核对协调分类与业界通报聚合；原始通知未开」；教材「仅必修一核到官方电子教材，其他册未核」。
4. 不要写「ECHA 原始通知已核对」；准确表述是「ECHA C&L 协调分类与业界通报聚合（ECHA 自有 API，2026-12-18）已核对；原始通知/卷宗未打开」。也不要把 `substanceNotificationPercentage` 写成「通知份数」。
5. 建议在本文件之外新增一个「未关闭项跟踪」表（或在本文件 §6 基础上更新），至少保留 §6.2 的 9 项；下轮核查时按 `via`/`reviewLevel` 更新，不要把「REFERENCE」升格为「VERIFIED」除非取得对应原始响应。

---

## 8. 复核入口与文件清单

- 原始目录：`D:\chem-stage\safety-audit-2026-12-18\`
- 本次主要读取/核对的原始文件：
  - ICSC：`fetch-log-icsc.json`、`ilo-*.html`（16 个 403）、`inchem-*.htm` / `inchem-*.txt`（16 张，其中当前 11 张见 §2.3）。
  - NPG：`fetch-log-npg.json`、`npgd0002.html`、`npgd0332.html`、`npgd0523.html`、`npgd0557.html`、`npgd0565.html`、`npgd0577.html`、`npgdcas.html`、`npg-*.txt`。
  - ECHA：`fetch-log-echa-probe.json`、`fetch-log-echa-search.json`、`fetch-log-echa-cnl.json`、`echa-cnl-harmonized-*.json`、`echa-cnl-industry-*.json`、`echa-har-details-*.json`、`echa-ind-classifications-*.json`、`echa-ind-top-extra-*.json`。
  - 教材：`smartedu-detail.json`、`smartedu-pdf-result.txt`、`smartedu-pdf.cjs`、`pep-chem-bx1-2019.pdf`、`pdf_extract.py`、`pep-bx1-pages.json`、`pep-bx1-fulltext.txt`、`smartedu-ebook-mapping.txt`。
- 仓库内既有文件（只读）：`web/src/domain/data/reagents.ts:130–421`、`web/src/domain/data/sources.ts`、`docs/evidence/icsc-cards-2026-12-17.tsv`、`docs/evidence/ghs-summary-2026-12-17.json`、`docs/CURRICULUM_EXPERIMENTS.md:1–30,185–229`。
- 本文件 SHA-256 与最终修改时间可在提交/交付时另行记录；本轮未提交、未推送，Git 工作区中其他文件的改动均为其他代理所为，与本文件无关。
- 复核状态：ICSC 11/11（INCHEM 镜像）、NPG 6/6 相关条目、ECHA 13/13（协调+聚合）、教材必修一 11/11 行均已记录在案；**ILO 官网、ECHA 原始通知、教材其他册与纸本印次**仍为开放项（见 §6.2/§6.3）。
