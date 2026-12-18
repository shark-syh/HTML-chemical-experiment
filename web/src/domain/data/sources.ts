/**
 * 数据来源与许可证登记（阶段 1 数据层）。
 *
 * 每一条数据记录都通过 Citation.sourceId 引用这里的来源。再分发类型决定该来源
 * 能否作为 `verified` 数据的依据（见 provenance.ts 的 VERIFIABLE_REDISTRIBUTIONS）：
 * - openstax-chemistry-2e 是 CC BY-NC-SA 4.0（非商业、相同方式共享），不是 CC BY 4.0；
 *   页面还声明未经许可不得用于大语言模型训练/摄入，因此只人工摘录单个事实常数；
 * - CIAAW、IUPAC DIDAC、Weiss 1974、Dickson & Goyet 1991 属事实/公式引用
 *   （citation-only），不复制原文段落或整表；
 * - NIST CODATA、PubChem、NIOSH Pocket Guide 属美国政府来源（public-domain）；
 * - ILO/WHO ICSC 经 PubChem 记录的 LicenseNote 标为 CC BY 4.0，但 ILO 条款页
 *   直连 403 未能独立核实，本层保守按 citation-only 处理：只改写 GHS 危害要点
 *   并标注卡号，不逐字抄录或整卡再分发；2026-12-18 已通过 IPCS 官方联合出版
 *   平台 INCHEM 的镜像全文逐字核对，ILO 当前站点仍未打开；
 * - ECHA C&L Inventory 为 2026-12-18 额外直接核对来源（ECHA 自有 JSON API 的
 *   协调分类与业界通报聚合，非逐份原始通知）；许可未独立确认，保守按
 *   citation-only 只作差异核对，不把分类统计当作“通知份数”或安全保证；
 * - phreeqc.dat / npm phreeqc 的第三方汇编未列入本层可核验数据来源（见
 *   docs/PHREEQC_FEASIBILITY.md 中的未决许可风险）。
 *
 * 许可判断与来源冲突的完整记录见 docs/DATA_SOURCES.md 与 docs/DATA_MODEL.md。
 */

import type { SourceRecord } from '../provenance.ts'

const ACCESSED_ON = '2026-12-17'

export const sources: readonly SourceRecord[] = [
  {
    id: 'ciaaw-atomic-weights',
    title: 'Standard Atomic Weights 2024 (abridged)',
    publisher: 'IUPAC Commission on Isotopic Abundances and Atomic Weights (CIAAW)',
    version: '2024 — abridged values（依据 2021 报告与 2024 修订，网页）',
    url: 'https://ciaaw.org/atomic-weights.htm',
    accessedOn: ACCESSED_ON,
    kind: 'reference-data',
    license: {
      name: '事实数据引用（CIAAW 页面未声明开放再分发许可）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        'CIAAW — Commission on Isotopic Abundances and Atomic Weights, Standard Atomic Weights 2024, https://ciaaw.org/atomic-weights.htm',
      note: 'CIAAW 页面未见允许再分发整表的开放许可。本项目只记录 12 种登记元素各一个原子量数值并注明版本与出处，属于事实数据引用，不复制原表排版；若需再分发整表须另行确认授权。'
    },
    notes:
      '采用 2024 简略（abridged）值，5 位左右有效数字；H 的简略值 1.0080 在本层记为 1.008（数值相同）。选简略值是为了与高中化学常用周期表数值一致。全值与区间值不在本层存储；OpenStax §2.5 周期表数值与本表简略值交叉一致。'
  },
  {
    id: 'openstax-chemistry-2e',
    title: 'Chemistry 2e',
    publisher: 'OpenStax, Rice University',
    version: 'Chemistry 2e 在线版（抓取时页面页脚 © Jul 8, 2026）',
    url: 'https://openstax.org/books/chemistry-2e/pages/preface',
    accessedOn: ACCESSED_ON,
    kind: 'textbook',
    license: {
      name: 'CC BY-NC-SA 4.0（署名—非商业性使用—相同方式共享 4.0 国际）',
      url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      spdx: 'CC-BY-NC-SA-4.0',
      redistribution: 'noncommercial-sharealike',
      attribution:
        'OpenStax, Chemistry 2e, OpenStax, https://openstax.org/books/chemistry-2e/pages/1-introduction, licensed under CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/). 修改说明：本项目仅摘录单个事实常数并译为中文、重新表述安全提示，未复制原文段落或整张表格；如有出入以原书为准。',
      note: '许可要求：仅限非商业用途；必须署名 OpenStax、给出书名与链接、注明是否修改；衍生作品须以相同许可分发。当前页面还声明：未经 OpenStax 事先书面许可，不得将本书用于大语言模型训练或以其他方式摄入生成式 AI 产品。本项目不训练模型、不把原书内容作为 AI 训练语料，只人工摘录单个事实常数并注明出处；若项目将来商用或改变分发方式，必须先重新取得许可或替换该来源。'
    },
    notes:
      '注意：当前页面为 CC BY-NC-SA 4.0，不是早期版本常见的 CC BY 4.0。引用定位：§14.1（Kw）、§14.3（Ka(NH₄⁺) 推导）、Appendix H（弱酸 Ka，含 H₂CO₃ 与 HCO₃⁻）、Appendix J（Ksp）。发现两处来源问题并在数据中披露：(1) Appendix J 的 BaSO₄ Ksp = 2.3×10⁻⁸ 与公认值/IUPAC E16 的 1.1×10⁻¹⁰ 相差约 200 倍，不采用；(2) Appendix H 的 HCO₃⁻ Ka2 可见表为 4.7×10⁻¹¹，同页无障碍文本为 5.6×10⁻¹¹，采用可见表值并登记冲突。'
  },
  {
    id: 'nist-codata-2022',
    title: 'CODATA Recommended Values of the Fundamental Physical Constants: 2022 — Molar gas constant',
    publisher: 'National Institute of Standards and Technology (NIST)',
    version: 'CODATA 2022 推荐值（在线值页）',
    url: 'https://physics.nist.gov/cgi-bin/cuu/Value?r',
    accessedOn: ACCESSED_ON,
    kind: 'reference-data',
    license: {
      name: 'Public domain（美国联邦政府作品）',
      url: 'https://www.nist.gov/copyright',
      spdx: null,
      redistribution: 'public-domain',
      attribution:
        'NIST — CODATA Recommended Values of the Fundamental Physical Constants (2022), molar gas constant, https://physics.nist.gov/cgi-bin/cuu/Value?r',
      note: 'NIST 为美国联邦机构，其标准参考数据页面属美国联邦政府作品、一般不受版权保护；本项目只引用 R 的推荐值这一事实数值并注明出处与版本。'
    },
    notes:
      'R = 8.314462618 J·mol⁻¹·K⁻¹，为精确值（无测量不确定度）；页面同时给出 R = 8.31446261815324×10⁴ J·kmol⁻¹·K⁻¹ 等等价形式。'
  },
  {
    id: 'iupac-didac-e16',
    title: 'DIDAC E16 — Heterogeneous equilibria: solubility products of poorly soluble ionic compounds',
    publisher: 'IUPAC (Didactic Chemistry / DIDAC)',
    version: 'DIDAC E16（在线教学资料页）',
    url: 'https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm',
    accessedOn: ACCESSED_ON,
    kind: 'reference-data',
    license: {
      name: '事实数据引用（IUPAC DIDAC 页面未声明开放再分发许可）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        'IUPAC — DIDAC E16, Heterogeneous equilibria: solubility products of poorly soluble ionic compounds, https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm',
      note: '页面未声明允许再分发整表内容；本项目只引用 Ksp(BaSO₄) = 1.1×10⁻¹⁰ 这一事实数值并注明出处，不复制原文段落或整张表。'
    },
    notes:
      '用于 BaSO₄ 的 Ksp = 1.1×10⁻¹⁰（25 °C）。该值与阶段 0 参考模型一致，与 OpenStax Appendix J 的 2.3×10⁻⁸ 冲突，采用 IUPAC 值。页面由公开搜索索引核对（直接抓取受限，见 docs/DATA_SOURCES.md 的证据说明）。'
  },
  {
    id: 'weiss-1974',
    title: 'Carbon dioxide in water and seawater: the solubility of a non-ideal gas',
    publisher: 'Elsevier — Marine Chemistry',
    version: 'Marine Chemistry 2(3): 203–215 (1974)',
    url: 'https://doi.org/10.1016/0304-4203(74)90015-2',
    accessedOn: ACCESSED_ON,
    kind: 'journal-article',
    license: {
      name: '事实/公式引用（版权论文，只引用公式与结果）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        'Weiss, R. F. (1974). Carbon dioxide in water and seawater: the solubility of a non-ideal gas. Marine Chemistry, 2(3), 203–215. https://doi.org/10.1016/0304-4203(74)90015-2',
      note: 'Elsevier 版权论文；本项目不复制原文，只引用淡水 CO₂ 溶解度参数化公式及复算结果并注明出处。公式本身为事实性数学关系，本项目记录复算过程以便核对。'
    },
    notes:
      '淡水（盐度 0）CO₂ 溶解度参数化：K₀ = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100))。本层不直接复制原论文表格；公式经 Dickson & Goyet (1991) 手册 p.100 转录后在 T = 298.15 K 复算为 0.034061037478270446 mol·kgw⁻¹·atm⁻¹。'
  },
  {
    id: 'dickson-goyet-1991',
    title:
      'Handbook of Methods for the Analysis of the Various Parameters of the Carbon Dioxide System in Sea Water; Version 2',
    publisher: 'U.S. Department of Energy — ORNL/CDIAC-74',
    version: 'Version 2 (1991), p. 100',
    url: 'https://inis.iaea.org/records/wbdjd-3x417/files/51095941.pdf',
    accessedOn: ACCESSED_ON,
    kind: 'technical-report',
    license: {
      name: '事实/公式引用（美国政府技术报告；只摘录公式转录）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        'Dickson, A. G., & Goyet, C. (Eds.) (1991). Handbook of Methods for the Analysis of the Various Parameters of the Carbon Dioxide System in Sea Water; Version 2. U.S. Department of Energy, ORNL/CDIAC-74, p. 100.',
      note: '美国政府技术报告通常属公有领域，但本层为保守起见按 citation-only 处理：只摘录 p.100 的 Weiss (1974) 公式转录并注明页码，不复制手册其他内容；如后续确认公有领域状态可改为 public-domain（数据使用不受影响）。'
    },
    notes:
      'p.100 给出 Weiss (1974) 淡水 CO₂ 溶解度公式（K₀ = exp(−60.2409 + 93.4517·(100/T) + 23.3585·ln(T/100))）的转录，本层据此在 T = 298.15 K 复算并与阶段 0 参考模型一致。'
  },
  {
    id: 'pubchem',
    title: 'PubChem Compound Database',
    publisher: 'National Library of Medicine (NLM), National Institutes of Health (NIH)',
    version: '在线数据库（各化合物页，访问日期见 accessedOn）',
    url: 'https://pubchem.ncbi.nlm.nih.gov/',
    accessedOn: ACCESSED_ON,
    kind: 'safety-database',
    license: {
      name: 'Public domain（美国联邦政府数据库，NIH/NLM）',
      url: 'https://www.ncbi.nlm.nih.gov/home/about/policies/',
      spdx: null,
      redistribution: 'public-domain',
      attribution:
        'PubChem, National Library of Medicine, National Institutes of Health, https://pubchem.ncbi.nlm.nih.gov/',
      note: 'NIH/NLM 维护的美国政府数据库；本项目只摘录/改写每个试剂的简短安全要点并给出具体化合物页定位，不复制整页内容。各化合物页的数据可能来自多个提交者，具体数值以页面标注为准。'
    },
    notes:
      '用于 13 种界面试剂与基准涉及物质（NH₄Cl、BaCl₂、Na₂SO₄、BaSO₄、AgCl、CaCO₃、Cu(OH)₂）的安全要点（眼/皮肤刺激、腐蚀性、氧化性、银盐染色等）。GHS 汇总来自 PubChem PUG-View（含 ECHA C&L 等第三方通报；非商业使用致谢 ECHA）；具体 CID 与证据见 docs/evidence/ghs-summary-2026-12-17.json 与 docs/DATA_SOURCES.md §4。'
  },
  {
    id: 'niosh-pocket-guide',
    title: 'NIOSH Pocket Guide to Chemical Hazards',
    publisher:
      'Centers for Disease Control and Prevention (CDC) / National Institute for Occupational Safety and Health (NIOSH)',
    version: '在线版（访问日期见 accessedOn）',
    url: 'https://www.cdc.gov/niosh/npg/default.html',
    accessedOn: '2026-12-18',
    kind: 'safety-database',
    license: {
      name: 'Public domain（美国联邦政府作品）',
      url: 'https://www.cdc.gov/other/agencymaterials.html',
      spdx: null,
      redistribution: 'public-domain',
      attribution:
        'NIOSH Pocket Guide to Chemical Hazards, Centers for Disease Control and Prevention / National Institute for Occupational Safety and Health',
      note: 'CDC/NIOSH 为美国联邦机构，其作品一般不受版权保护；本项目只作安全要点简述并注明出处。'
    },
    notes:
      '2026-12-18 直接打开 cdc.gov 原条目并逐条核对 6 条：NPG 0002 乙酸、0332 氯化氢、0523 氢氧化钾、0557 银（金属粉尘与可溶化合物，以 Ag 计）、0565 氢氧化钠、0577 硫酸。其余 7 种试剂（CuSO₄、Na₂CO₃、CaCl₂、NaHCO₃、KCl、NaCl、H₂O）与 AgNO₃ 在 CAS 索引中无专页；AgNO₃ 只引用银的通用条目 0557。NPG 的 REL/IDLH 与 ICSC 的 TLV 属不同限值体系，引用时须带“来源 + 限值类型”，不能混用；虚拟实验安全提示为教学性简化，不替代真实 SDS 与现场风险评估。'
  },
  {
    id: 'echa-clp-inventory',
    title: 'Classification and Labelling (C&L) Inventory',
    publisher: 'European Chemicals Agency (ECHA)',
    version: '在线库存（ECHA 自有 JSON API；协调分类与业界通报聚合，访问 2026-12-18）',
    url: 'https://echa.europa.eu/information-on-chemicals/cl-inventory-database',
    accessedOn: '2026-12-18',
    kind: 'database',
    license: {
      name: '事实/分类数据核对（ECHA 公开数据；再分发许可未独立确认，保守按 citation-only）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        'European Chemicals Agency (ECHA), Classification and Labelling (C&L) Inventory, https://echa.europa.eu/information-on-chemicals/cl-inventory-database',
      note: 'ECHA 公众网页直连返回 403；本轮通过 ECHA 自有 JSON API 取得 13 种试剂的协调分类、特定浓度限值与业界通报分类组聚合，属官方结构化数据而非第三方镜像。许可与转载条款未独立确认，保守按 citation-only：仅用于核对危害口径、披露与教学改写，不复制原始卷宗或逐份通知。业界通报“组”不是通知份数；所有企业原始通知/卷宗均未打开。'
    },
    notes:
      '2026-12-18 核对 13/13 种试剂：9 种有协调分类（HCl 气体/盐酸%、NaOH、H₂SO₄、CuSO₄、Na₂CO₃、KOH、CaCl₂、HAc、AgNO₃），4 种无协调分类（NaHCO₃、KCl、NaCl、H₂O）。关键冲突：1 mol/L 的 HCl（约 3.6%）与 H₂SO₄（约 9.8%）、HAc（约 6%）按 CLP 浓度档并非腐蚀分类，1 M 仍属腐蚀档的只有 NaOH（1B）与 KOH（1A）；CaCl₂ 的协调分类仅 Eye Irrit. 2，而 ICSC 1184 为无水物 UN GHS 严重灼伤口径。证据见 docs/evidence/safety-direct-audit-2026-12-18.md §4。'
  },
  {
    id: 'icsc',
    title: 'International Chemical Safety Cards (ICSC) — INCHEM 镜像全文',
    publisher: 'International Labour Organization (ILO) / World Health Organization (WHO)',
    version: '卡面版本日期见证据表（INCHEM 镜像全文，访问 2026-12-18）',
    url: 'https://inchem.org/documents/icsc/icsc/eics0163.htm',
    accessedOn: '2026-12-18',
    kind: 'safety-database',
    license: {
      name: '事实引用（保守；PubChem 记录中 ICSC 来源的 LicenseNote 标为 CC BY 4.0，但 ILO 条款页未独立核实）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        'International Chemical Safety Cards (ICSC), International Labour Organization / World Health Organization, https://chemicalsafety.ilo.org/dyn/icsc/showcard.home',
      note: 'ILO/WHO 的 ICSC 卡片在 PubChem 记录中的 LicenseNote 标为 CC BY 4.0，但 ILO 条款页本次核查返回 403，未能独立确认，故保守按 citation-only 处理：只用中文再表述卡片对应的 GHS 危害要点并注明卡片编号，不逐字抄录或整卡再分发。2026-12-18 已通过 IPCS 官方联合出版平台 INCHEM 的镜像全文逐字核对，但 ILO 当前站点仍 403、INCHEM 版本是否最新未证；若日后人工确认 CC BY 4.0 可升级为 open-license。'
    },
    notes:
      '2026-12-18：ILO 官网 chemicalsafety.ilo.org 对 16 张卡均返回 403，未取得当前站点正文；改由 IPCS 官方联合出版平台 INCHEM 的镜像全文逐字核对（16/16 HTTP 200），当前 11 张试剂卡为 0163、0360、0362、0751、1135、0357、1184、0363、1044、1450、1116。需注意物质形态：0163 是氯化氢气体卡（不是盐酸溶液专卡）、0751 是无水硫酸铜、1184 是无水氯化钙、0362 是 >51% 浓硫酸、0363 是冰乙酸/高浓度档；NaCl、H₂O 无 ICSC 卡。INCHEM 镜像版本是否与 ILO 最新一致未证；中文摘要仍为教学改写，不逐字抄录整卡。证据见 docs/evidence/safety-direct-audit-2026-12-18.md §2。'
  },
  {
    id: 'moe-chemistry-curriculum-2020',
    title: '普通高中化学课程标准（2017年版2020年修订）',
    publisher: '中华人民共和国教育部',
    version: '教材〔2020〕3号 印发（2020-05）；官方 PDF 附件（访问日期见 accessedOn）',
    url: 'https://jsj.moe.gov.cn/n2/1/1/1507.shtml',
    accessedOn: ACCESSED_ON,
    kind: 'standard',
    license: {
      name: '官方课程文件引用（只引用课程要求与必做实验名称，不复制全文）',
      url: null,
      spdx: null,
      redistribution: 'citation-only',
      attribution:
        '中华人民共和国教育部《普通高中化学课程标准（2017年版2020年修订）》（教材〔2020〕3号），https://jsj.moe.gov.cn/n2/1/1/1507.shtml',
      note: '教育部发布的官方课程文件；本项目只引用必修/选择性必修课程主题与附录3“学生必做实验”的名称，用于引导实验的课程依据，不复制课标正文。课标原文以教育部官方发布为准；本项目不是课标编制或发布机构。'
    },
    notes:
      '仅用于 guides.ts 的 curriculum 依据与 docs/CURRICULUM_EXPERIMENTS.md：必修 9 项必做实验、选择性必修 9 项必做实验（附录3）。教材章节锚点（人教版 2019 版各册）为公开目录核对结果，未能逐项核实页码的条目已在课程文档中标注待复核。此来源不属于化学数据依据，不用于任何元素、物种、常数或基准值。'
  }
]

export function sourceById(id: string): SourceRecord | undefined {
  return sources.find(record => record.id === id)
}
