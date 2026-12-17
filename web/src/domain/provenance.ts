/**
 * 数据来源、许可证与引用登记。
 *
 * 每条物质、常数、基准和反应数据都要能追溯到明确的来源。来源登记记录版本、
 * 访问日期、许可名称与再分发条件；数据记录通过 `Citation.sourceId` 引用。
 * 许可或授权状态不清的来源不得作为 `verified` 数据的唯一依据。
 */

export type SourceKind =
  'textbook' | 'reference-data' | 'journal-article' | 'database' | 'safety-database' | 'standard' | 'technical-report'

/**
 * 再分发条件（对项目把来源内容复制/改编进仓库与界面的许可判断）：
 * - `open-license`：有明确的开放许可，可按许可条件（含署名）再分发与改编；
 * - `noncommercial-sharealike`：许可允许非商业性再分发/改编，但要求署名、相同方式共享
 *   且不得用于商业用途（例如 CC BY-NC-SA 4.0）。本项目目前是免费的教研项目，
 *   可以采用，但必须在来源处保留署名、许可链接与修改说明；若将来商用需另行取得许可；
 * - `public-domain`：公有领域（例如美国政府作品）；
 * - `citation-only`：没有明确的再分发许可，或许可只允许有限引用。本项目只摘录单个
 *   事实数值/常数并注明出处与定位，不复制原文段落或整张表格；事实本身不受版权保护，
 *   但页面表达受版权保护。note 必须写明这一判断；
 * - `restricted`：许可受限且不属于上述可接受情形，只登记出处，不作为数据依据；
 * - `unclear`：许可或授权状态不清，不能作为已核验数据的依据。
 */
export type Redistribution =
  'open-license' | 'noncommercial-sharealike' | 'public-domain' | 'citation-only' | 'restricted' | 'unclear'

export interface LicenseRecord {
  /** 许可名称，例如 `CC BY 4.0`、`CC BY-NC-SA 4.0`、`事实数据引用（不复制原文）`。 */
  readonly name: string
  readonly url: string | null
  /** 可用的 SPDX 标识；非标准许可或纯事实引用时为 null。 */
  readonly spdx: string | null
  readonly redistribution: Redistribution
  /** 必须保留的署名/版权声明。 */
  readonly attribution: string
  /** 许可判断说明，尤其是“为何可以引用但不能再分发”的理由。 */
  readonly note: string
}

export interface SourceRecord {
  readonly id: string
  readonly title: string
  readonly publisher: string
  readonly version: string
  readonly url: string
  /** ISO 日期，本项目统一为 2026-12-17。 */
  readonly accessedOn: string
  readonly kind: SourceKind
  readonly license: LicenseRecord
  readonly notes: string
}

export interface Citation {
  readonly sourceId: string
  /** 来源内的定位，例如 `Appendix H`、`§14.3`、`Table 1`。 */
  readonly locator?: string
  /** 对该引用适用范围的补充说明。 */
  readonly note?: string
}

/** 构造引用；未提供定位或备注时不写入空字段。 */
export function cite(sourceId: string, locator?: string, note?: string): Citation {
  const citation: { sourceId: string; locator?: string; note?: string } = { sourceId }
  if (locator !== undefined && locator.length > 0) citation.locator = locator
  if (note !== undefined && note.length > 0) citation.note = note
  return citation
}

/**
 * 可作为 `verified` 数据依据的再分发类型。
 *
 * `noncommercial-sharealike` 被接受的理由：本项目当前是非商业的免费教研项目，
 * 按 CC BY-NC-SA 4.0 署名、注明修改并以相同方式共享即可摘录事实常数；若将来
 * 改为商业用途，必须先复核并替换这类来源。`restricted` 与 `unclear` 永远不能
 * 作为已核验数据的依据。
 */
export const VERIFIABLE_REDISTRIBUTIONS: readonly Redistribution[] = [
  'open-license',
  'noncommercial-sharealike',
  'public-domain',
  'citation-only'
]
