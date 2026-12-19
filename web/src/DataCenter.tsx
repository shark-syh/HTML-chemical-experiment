import { useMemo, useState } from 'react'
import {
  BadgeCheck,
  CircleAlert,
  CircleCheck,
  Database,
  ExternalLink,
  FlaskConical,
  Info,
  Scale,
  ShieldCheck,
  TriangleAlert
} from 'lucide-react'
import { reagent as catalogReagent } from './catalog.ts'
import { runDataAudit, type ReagentAnalytesAudit } from './dataAudit.ts'
import { caveatStateLabel, dataCaveats, type CaveatState } from './dataCaveats.ts'
import { stage2Registry as registry } from './chemistry/stage2Data.ts'
import { RESULT_STATUS_LABEL } from './benchModel.ts'
import { formatValue } from './feasibility/format.ts'
import type { CalculationResult, ConstantRecord, ReagentRecord, VerificationStatus } from './domain/contracts.ts'
import type { Citation, SourceRecord } from './domain/provenance.ts'
import './data-center.css'

type DataTab = 'reagents' | 'constants' | 'audit' | 'sources' | 'limits'

const TABS: readonly { id: DataTab; label: string; hint: string }[] = [
  { id: 'reagents', label: '试剂与安全', hint: `${registry.reagents.length}` },
  { id: 'constants', label: '常数与冲突', hint: `${registry.constants.length}` },
  { id: 'audit', label: '守恒审计', hint: '记录' },
  { id: 'sources', label: '来源与许可', hint: `${registry.sources.length}` },
  { id: 'limits', label: '边界与未决', hint: '如实' }
]

const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  verified: '来源与组成已核对',
  'needs-review': '待复核，不用于定量'
}

const REDISTRIBUTION_LABEL: Record<SourceRecord['license']['redistribution'], string> = {
  'open-license': '开放许可',
  'noncommercial-sharealike': '非商业 + 相同方式共享',
  'public-domain': '公有领域',
  'citation-only': '仅引用事实数据',
  restricted: '受限，不作依据',
  unclear: '授权不清，不作依据'
}

const SOURCE_KIND_LABEL: Record<SourceRecord['kind'], string> = {
  textbook: '教材',
  'reference-data': '参考数据',
  'journal-article': '期刊论文',
  database: '数据库',
  'safety-database': '安全数据库',
  standard: '标准',
  'technical-report': '技术报告'
}

const BOUNDARY_LABEL: Record<string, string> = {
  'v1-qualitative-bench': 'V1 定性现象边界',
  'phase1-data-layer': '阶段 1 数据层边界',
  'stage0-reference-models': '阶段 0 参考模型边界',
  'v1-equilibrium-0.7.0': 'V1 平衡计算边界（阶段 2 建立）'
}

const CAVEAT_ICON: Record<CaveatState, typeof CircleCheck> = {
  handled: CircleCheck,
  disclosed: Info,
  open: CircleAlert,
  'not-done': TriangleAlert
}

const speciesById = new Map(registry.species.map(species => [species.id, species]))
const sourceById = new Map(registry.sources.map(source => [source.id, source]))
const reagentAuditById = new Map<string, ReagentAnalytesAudit>()

function tidy(value: number, significant = 6): string {
  return Number(value.toPrecision(significant)).toString()
}

function formatMass(value: number): string {
  return `${tidy(value, 6)} g·mol⁻¹`
}

function formatTemperature(value: number): string {
  return `${tidy(value - 273.15, 5)} °C（${tidy(value, 6)} K）`
}

function formatConcentration(value: number): string {
  return `${tidy(value, 5)} mol/L`
}

function formatReagentRange(reagent: ReagentRecord, key: 'temperatureRange' | 'pressureRange'): string {
  const range = reagent[key]
  if (range.min.value === range.max.value) {
    return key === 'temperatureRange' ? formatTemperature(range.min.value) : `${tidy(range.min.value, 5)} bar`
  }
  if (key === 'temperatureRange') {
    return `${tidy(range.min.value - 273.15, 5)}–${tidy(range.max.value - 273.15, 5)} °C`
  }
  return `${tidy(range.min.value, 5)}–${tidy(range.max.value, 5)} bar`
}

function formatConstantUnit(unit: string): string {
  if (unit === '1') return '无量纲'
  return unit
}

function formatConstantValue(constant: ConstantRecord): string {
  const significant = constant.id === 'gas-constant-r' ? 10 : 6
  return `${formatValue(constant.value.value, significant)} ${formatConstantUnit(constant.value.unit)}`
}

function reagentAuditSummary(audit: ReagentAnalytesAudit): string {
  const elements = audit.audit.elements.map(
    entry => `${entry.element} ${tidy(entry.before.value)}→${tidy(entry.after.value)}`
  )
  const charge = `电荷 ${tidy(audit.audit.charge.before.value)}→${tidy(audit.audit.charge.after.value)}`
  return [...elements, charge].join(' · ')
}

function analyteText(reagent: ReagentRecord): string {
  return reagent.analytes
    .map(analyte => {
      const species = speciesById.get(analyte.speciesId)
      const label = species?.displayFormula ?? analyte.speciesId
      return `${analyte.coefficient === 1 ? '' : `${analyte.coefficient} `}${label}`
    })
    .join(' + ')
}

function externalLink(url: string, label: string) {
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {label}
      <ExternalLink aria-hidden="true" />
    </a>
  )
}

function CitationList({ citations, testId }: { citations: readonly Citation[]; testId?: string }) {
  return (
    <ul className="dc-citations" data-testid={testId}>
      {citations.map((citation, index) => {
        const source = sourceById.get(citation.sourceId)
        return (
          <li key={`${citation.sourceId}-${index}`}>
            <div className="dc-citation-main">
              {source ? externalLink(source.url, source.title) : <strong>{citation.sourceId}</strong>}
              {citation.locator && <span className="dc-locator">{citation.locator}</span>}
            </div>
            {citation.note && <small>{citation.note}</small>}
          </li>
        )
      })}
    </ul>
  )
}

function StatusBadge({ status }: { status: VerificationStatus }) {
  return (
    <span className={`dc-badge ${status}`} data-status={status}>
      {status === 'verified' ? <BadgeCheck aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
      {VERIFICATION_LABEL[status]}
    </span>
  )
}

function ReagentPanel({ initialReagentId }: { initialReagentId?: string }) {
  const initial = registry.reagents.some(reagent => reagent.id === initialReagentId) ? initialReagentId! : 'hcl'
  const [selectedId, setSelectedId] = useState(initial)
  const [showAssumptions, setShowAssumptions] = useState(false)
  const selected = registry.reagents.find(reagent => reagent.id === selectedId) ?? registry.reagents[0]
  const audit = reagentAuditById.get(selected.id)

  function choose(id: string) {
    setSelectedId(id)
    setShowAssumptions(false)
  }

  return (
    <div className="dc-reagent-layout" role="tabpanel" id="dc-panel-reagents" aria-labelledby="dc-tab-reagents">
      <nav className="dc-reagent-list" aria-label="登记试剂">
        {registry.reagents.map(reagent => {
          const cap = catalogReagent(reagent.id).cap
          return (
            <button
              key={reagent.id}
              type="button"
              className="dc-reagent-choice"
              data-reagent-id={reagent.id}
              aria-pressed={reagent.id === selected.id}
              onClick={() => choose(reagent.id)}
            >
              <span className="dc-cap" style={{ background: cap }} aria-hidden="true" />
              <span className="dc-choice-text">
                <strong>{reagent.name}</strong>
                <small>{reagent.displayFormula}</small>
              </span>
              {reagent.dataStatus === 'needs-review' && (
                <TriangleAlert className="dc-choice-warn" aria-label="待复核" />
              )}
            </button>
          )
        })}
      </nav>

      <article className="dc-reagent-detail" data-testid="reagent-detail" data-reagent-id={selected.id}>
        <header className="dc-detail-head">
          <span className="dc-cap lg" style={{ background: catalogReagent(selected.id).cap }} aria-hidden="true" />
          <div>
            <p className="dc-kicker">登记试剂 · {selected.kind === 'solvent' ? '纯溶剂' : '水溶液'}</p>
            <h3>
              {selected.name} <small>{selected.displayFormula}</small>
            </h3>
          </div>
          <StatusBadge status={selected.dataStatus} />
        </header>

        <dl className="dc-facts">
          <div>
            <dt>摩尔质量</dt>
            <dd>{formatMass(selected.molarMass.value)}</dd>
          </div>
          <div>
            <dt>默认浓度</dt>
            <dd>
              {selected.defaultConcentration
                ? formatConcentration(selected.defaultConcentration.value)
                : '不适用（纯溶剂）'}
            </dd>
          </div>
          <div>
            <dt>登记浓度范围</dt>
            <dd>
              {selected.concentrationRange
                ? `${formatConcentration(selected.concentrationRange.min.value)}–${formatConcentration(selected.concentrationRange.max.value)}`
                : '不适用（纯溶剂）'}
            </dd>
          </div>
          <div>
            <dt>适用温度</dt>
            <dd>{formatReagentRange(selected, 'temperatureRange')}</dd>
          </div>
          <div>
            <dt>适用压力</dt>
            <dd>{formatReagentRange(selected, 'pressureRange')}</dd>
          </div>
          <div>
            <dt>分析组分（记账）</dt>
            <dd className="dc-mono">{analyteText(selected)}</dd>
          </div>
        </dl>

        <section className="dc-safety" data-testid="reagent-safety" aria-label="虚拟实验安全提示">
          <div className="dc-block-head">
            <h4>
              <ShieldCheck aria-hidden="true" />
              虚拟实验安全提示
            </h4>
            <span className="dc-soft-tag">教学改写，非原始卡片逐字转录</span>
          </div>
          <p>{selected.safety.summary}</p>
          <ul>
            {selected.safety.precautions.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <div className="dc-safety-review" data-testid="reagent-safety-review">
            <span>直接核对 · {selected.safety.reviewedOn}</span>
            <p>{selected.safety.reviewScope}</p>
          </div>
          <p className="dc-footnote">
            仅用于屏幕中的虚拟实验与数据核对，不替代真实
            SDS、现场风险评估或教师指导；不得据此在现实中混合、加热或接触试剂。
          </p>
          <CitationList citations={selected.safety.citations} testId="reagent-safety-citations" />
        </section>

        <section className="dc-audit-inline" data-testid="reagent-audit" data-pass={audit?.passes ? 'true' : 'false'}>
          <div className="dc-block-head">
            <h4>
              <Scale aria-hidden="true" />
              记账审计：1 mol {selected.displayFormula} → 分析组分
            </h4>
            {audit ? (
              <span className={`dc-audit-pill ${audit.passes ? 'pass' : 'fail'}`}>
                {audit.passes ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
                {audit.passes ? '元素与电荷守恒通过' : '未通过，不得用于定量'}
              </span>
            ) : (
              <span className="dc-audit-pill fail">缺少审计记录</span>
            )}
          </div>
          {audit && (
            <>
              <p className="dc-mono dc-audit-equation">
                {selected.displayFormula} → {analyteText(selected)}
              </p>
              <p className="dc-audit-ledger">{reagentAuditSummary(audit)}</p>
              <p className="dc-footnote">
                只核对元素与电荷账目（绝对容差 1e-9 mol 当量），不判断反应能否发生、平衡位置或教学适用性。
              </p>
            </>
          )}
        </section>

        <section className="dc-note">
          <h4>这条数据覆盖什么</h4>
          <p>{selected.note}</p>
          <button
            type="button"
            className="dc-disclosure"
            aria-expanded={showAssumptions}
            onClick={() => setShowAssumptions(!showAssumptions)}
          >
            {showAssumptions ? '收起' : '展开'}假设与边界（{selected.assumptions.length} 条）
          </button>
          {showAssumptions && (
            <ul className="dc-assumptions">
              {selected.assumptions.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>

        <section className="dc-sources">
          <h4>来源引用</h4>
          <CitationList citations={selected.citations} testId="reagent-citations" />
        </section>
      </article>
    </div>
  )
}

function ConstantCard({ constant }: { constant: ConstantRecord }) {
  const conditions: string[] = []
  if (constant.temperature) conditions.push(`T = ${formatTemperature(constant.temperature.value)}`)
  if (constant.pressure) conditions.push(`p = ${tidy(constant.pressure.value, 6)} bar`)
  return (
    <article className="dc-constant" data-testid="constant-card" data-constant-id={constant.id}>
      <header>
        <div>
          <p className="dc-kicker">常数 · {constant.id}</p>
          <h3>
            <span className="dc-symbol">{constant.symbol}</span> {constant.name}
          </h3>
        </div>
        <StatusBadge status={constant.dataStatus} />
      </header>
      <div className="dc-constant-value" data-testid="constant-value">
        {formatConstantValue(constant)}
        {constant.kind === 'acid-dissociation' && <small>酸解离常数</small>}
        {constant.kind === 'solubility-product' && <small>溶度积</small>}
        {constant.kind === 'henry' && <small>Henry 常数（淡水）</small>}
        {constant.kind === 'water-autoionization' && <small>水的离子积</small>}
        {constant.kind === 'gas-constant' && <small>理想气体常数</small>}
      </div>
      <p className="dc-constant-condition">
        {conditions.length ? conditions.join(' · ') : '普适常数，不限定某一温度或压力点'}
      </p>
      <p className="dc-constant-definition">{constant.definition}</p>
      {constant.alternates.length > 0 && (
        <div className="dc-alternates" data-testid="constant-alternates">
          <h4>
            <TriangleAlert aria-hidden="true" />
            来源存在分歧，已保留备选值，不参与当前计算
          </h4>
          {constant.alternates.map((alternate, index) => (
            <div key={index} className="dc-alternate">
              <p>
                备选值：
                <strong>{`${formatValue(alternate.value.value, 6)} ${formatConstantUnit(alternate.value.unit)}`}</strong>
              </p>
              <p>{alternate.note}</p>
              <CitationList citations={alternate.citations} />
            </div>
          ))}
        </div>
      )}
      <details className="dc-constant-details">
        <summary>
          适用假设与引用（{constant.assumptions.length} 条假设 · {constant.citations.length} 条引用）
        </summary>
        <ul className="dc-assumptions">
          {constant.assumptions.map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <CitationList citations={constant.citations} testId="constant-citations" />
      </details>
      <p className="dc-footnote">{constant.note}</p>
    </article>
  )
}

function ConstantsPanel() {
  return (
    <div className="dc-panel" role="tabpanel" id="dc-panel-constants" aria-labelledby="dc-tab-constants">
      <div className="dc-section-head">
        <div>
          <p className="dc-kicker">常数与冲突</p>
          <h3>11 个常数，只声称登记条件下的值。</h3>
        </div>
        <span className="dc-soft-tag">没有温度外推</span>
      </div>
      <p className="dc-lede">
        所有常数均保留来源定位、条件、假设与备选冲突值。OpenStax
        附录中的两处内部/外部冲突不做平均、不静默删除；绿色“已核对”仍不等于教师复核或真实实验标定。
      </p>
      <div className="dc-constant-list">
        {registry.constants.map(constant => (
          <ConstantCard key={constant.id} constant={constant} />
        ))}
      </div>
    </div>
  )
}

function AuditPanel({ calculation }: { calculation: CalculationResult | null }) {
  const audit = useMemo(() => runDataAudit(registry), [])
  const phase1 = registry.boundaries.find(boundary => boundary.id === 'phase1-data-layer')
  const liveAudit = calculation?.conservation ?? null
  const liveAuditCount = liveAudit ? 1 : 0
  return (
    <div className="dc-panel" role="tabpanel" id="dc-panel-audit" aria-labelledby="dc-tab-audit">
      <div className="dc-section-head">
        <div>
          <p className="dc-kicker">通用守恒审计</p>
          <h3>账目先对上，再谈化学结论。</h3>
        </div>
        <span className="dc-soft-tag">登记账目 + 当前实验台结果，不是实验测量</span>
      </div>
      <p className="dc-lede">
        登记账目调用数据层 <code>auditConservation</code> 审计器（绝对容差 1e-9
        mol）；当前实验台结果的账目来自定量内核返回的守恒审计（绝对容差 1e-7 mol）。两者都逐元素核对“变化前 →
        变化后”的物质的量并核对净电荷 Σ
        n·z。“通过”只说明对应账目守恒，不说明反应在给定条件下会发生、产物正确或已被实验测量验证。
      </p>

      <div className="dc-audit-metrics" data-testid="audit-summary">
        <div className="dc-audit-metric" data-testid="audit-registry">
          <span>注册表结构校验</span>
          <strong>{audit.registryIssues.length === 0 ? '0' : audit.registryIssues.length}</strong>
          <small>
            {audit.registryIssues.length === 0 ? 'validateRegistry 未报告问题' : '项问题，详见 docs/evidence/'}
          </small>
        </div>
        <div className="dc-audit-metric" data-testid="audit-species">
          <span>物种化学式 ↔ 登记组成</span>
          <strong>
            {audit.speciesPassed} / {audit.species.length}
          </strong>
          <small>逐元素核对（离子电荷是独立声明字段）</small>
        </div>
        <div className="dc-audit-metric" data-testid="audit-reagents">
          <span>试剂 → 分析组分（元素 + 电荷）</span>
          <strong>
            {audit.reagentAnalytesPassed} / {audit.reagentAnalytes.length}
          </strong>
          <small>全部 {audit.reagentAnalytes.length} 种界面试剂的水溶液/纯溶剂记账</small>
        </div>
        <div className="dc-audit-metric caution" data-testid="audit-results">
          <span>反应 / 定量结果审计</span>
          <strong>{audit.reactionResultsAudited + liveAuditCount}</strong>
          <small>
            登记反应结果 {audit.reactionResultsAudited} 条 + 当前实验台定量结果 {liveAuditCount} 条
          </small>
        </div>
      </div>

      <div
        className="dc-live-audit"
        data-testid="live-calculation-audit"
        data-has-result={liveAudit ? 'true' : 'false'}
      >
        <h4>当前实验台结果的守恒审计</h4>
        {!calculation ? (
          <p>当前草稿没有可展示的定量结果；本页不显示旧读数、估算值或空白占位。</p>
        ) : !liveAudit ? (
          <p>当前模型状态为「{RESULT_STATUS_LABEL[calculation.status]}」，没有守恒账目可审计，也不提供数值读数。</p>
        ) : (
          <>
            <p data-testid="live-audit-summary">
              模型状态「{RESULT_STATUS_LABEL[calculation.status]}」· {calculation.summary} · 边界{' '}
              <code>
                {calculation.model.boundaryId} v{calculation.model.boundaryVersion}
              </code>{' '}
              · 数据 v{calculation.model.dataVersion}
            </p>
            <p>
              <span className={`dc-audit-pill ${liveAudit.passes ? 'pass' : 'fail'}`} data-testid="live-audit-badge">
                {liveAudit.passes ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
                {liveAudit.passes ? '守恒审计通过' : '守恒审计未通过'}
              </span>
            </p>
            <div className="dc-audit-table-wrap">
              <table className="dc-audit-table" data-testid="live-audit-table">
                <caption>当前实验台结果账目（mol；电荷以 mol 电荷计）</caption>
                <thead>
                  <tr>
                    <th scope="col">项目</th>
                    <th scope="col">反应前</th>
                    <th scope="col">反应后</th>
                    <th scope="col">容差</th>
                    <th scope="col">判定</th>
                  </tr>
                </thead>
                <tbody>
                  {liveAudit.elements.map(entry => (
                    <tr key={entry.element} data-testid={`live-audit-${entry.element}`}>
                      <th scope="row">{entry.element}</th>
                      <td className="dc-mono">{tidy(entry.before.value)}</td>
                      <td className="dc-mono">{tidy(entry.after.value)}</td>
                      <td className="dc-mono">{tidy(entry.tolerance.value)}</td>
                      <td>{entry.passes ? '通过' : '未通过'}</td>
                    </tr>
                  ))}
                  <tr data-testid="live-audit-charge">
                    <th scope="row">净电荷</th>
                    <td className="dc-mono">{tidy(liveAudit.charge.before.value)}</td>
                    <td className="dc-mono">{tidy(liveAudit.charge.after.value)}</td>
                    <td className="dc-mono">{tidy(liveAudit.charge.tolerance.value)}</td>
                    <td>{liveAudit.charge.passes ? '通过' : '未通过'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>{liveAudit.note}</p>
            <p>{liveAudit.charge.note}</p>
          </>
        )}
      </div>

      {audit.registryIssues.length > 0 && (
        <div className="dc-warning" role="alert">
          <TriangleAlert aria-hidden="true" />
          <div>
            <strong>注册表校验报告了 {audit.registryIssues.length} 项问题</strong>
            <ul>
              {audit.registryIssues.slice(0, 8).map(issue => (
                <li key={`${issue.path}-${issue.message}`}>
                  <code>{issue.path}</code>：{issue.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="dc-audit-table-wrap">
        <table className="dc-audit-table" data-testid="reagent-audit-table">
          <thead>
            <tr>
              <th scope="col">试剂</th>
              <th scope="col">1 mol 化学式 → 分析组分</th>
              <th scope="col">元素与电荷账目（mol / mol 电荷）</th>
              <th scope="col">判定</th>
            </tr>
          </thead>
          <tbody>
            {audit.reagentAnalytes.map(result => (
              <tr
                key={result.reagentId}
                data-reagent-audit={result.reagentId}
                data-pass={result.passes ? 'true' : 'false'}
              >
                <th scope="row">
                  {result.name} <small>{result.formula}</small>
                </th>
                <td className="dc-mono">
                  {analyteText(registry.reagents.find(reagent => reagent.id === result.reagentId)!)}
                </td>
                <td className="dc-mono">{reagentAuditSummary(result)}</td>
                <td>
                  <span className={`dc-audit-pill ${result.passes ? 'pass' : 'fail'}`}>
                    {result.passes ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
                    {result.passes ? '通过' : '未通过'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="dc-species-details">
        <summary>查看 {audit.species.length} 个物种化学式核对结果</summary>
        <div className="dc-species-grid">
          {audit.species.map(result => (
            <span
              key={result.speciesId}
              className={result.passes ? 'pass' : 'fail'}
              data-species-audit={result.speciesId}
            >
              {result.passes ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
              {result.name} <small>{result.speciesId}</small>
            </span>
          ))}
        </div>
      </details>

      <div className="dc-two-up">
        <section className="dc-callout">
          <h4>
            <Info aria-hidden="true" />
            这些通过没有证明什么
          </h4>
          <ul>
            <li>不证明反应在给定温度、浓度、压力下会发生，也不证明平衡常数或产物选型正确。</li>
            <li>不证明结果已被教师或化学专业人员复核，也不替代真实实验标定。</li>
            <li>不证明界面动画可用于定量推断：实验台的数值只来自当前状态经过守恒审计的 calculate() 返回值。</li>
          </ul>
        </section>
        <section className="dc-callout">
          <h4>
            <FlaskConical aria-hidden="true" />
            阶段 3 接入实验台的守恒审计
          </h4>
          <p>
            每个定量计算结果在展示前都必须通过同一守恒口径的审计：输入物种与输出物种逐元素、逐电荷对账，并把结果标为
            verified / estimated / outside-model /
            invalid-input。审计未通过、内核失败或输入异常时，实验台只显示失败状态，不显示部分数值或旧读数。
          </p>
          <a className="dc-feas-link" href="/feasibility.html">
            查看阶段 0 的 PHREEQC 基准与错误探针
            <ExternalLink aria-hidden="true" />
          </a>
        </section>
      </div>

      {phase1 && (
        <p className="dc-footnote">
          模型边界：{phase1.stage}
          。阶段 3 已将阶段 2 的 PHREEQC 计算通过浏览器 Worker
          接入实验台，并在结果面板与数据中心的「守恒审计」页展示当前状态。守恒通过不等于实验测量；模型与数据边界以
          docs/CALCULATION_MODEL.md 与开发状态.md 为准。
        </p>
      )}
    </div>
  )
}

function SourcesPanel() {
  return (
    <div className="dc-panel" role="tabpanel" id="dc-panel-sources" aria-labelledby="dc-tab-sources">
      <div className="dc-section-head">
        <div>
          <p className="dc-kicker">来源与许可</p>
          <h3>每条常数背后是哪个来源、哪种许可。</h3>
        </div>
        <span className="dc-soft-tag">商用前必须重新评估来源</span>
      </div>
      <p className="dc-lede">
        来源分为开放许可、非商业许可、公有领域与“仅引用事实数据”四类。引用单个事实常数不等于可以复制原页面、整张表或安全卡片；本项目不复制原文段落。访问日期与许可判断均逐条登记，未来商用或改变分发方式前必须重新评估。
      </p>
      <div className="dc-source-list">
        {registry.sources.map(source => (
          <article key={source.id} className="dc-source" data-testid="source-card" data-source-id={source.id}>
            <header>
              <span className="dc-source-kind">{SOURCE_KIND_LABEL[source.kind]}</span>
              <span className={`dc-license-tag ${source.license.redistribution}`}>
                {REDISTRIBUTION_LABEL[source.license.redistribution]}
              </span>
            </header>
            <h3>{source.title}</h3>
            <p className="dc-source-meta">
              {source.publisher} · {source.version}
            </p>
            <p className="dc-license-name">
              <strong>许可：</strong>
              {source.license.name}
              {source.license.spdx && <code>{source.license.spdx}</code>}
            </p>
            <p>{source.notes}</p>
            <details>
              <summary>许可判断、署名与来源链接</summary>
              <div className="dc-license-detail">
                <p>{source.license.note}</p>
                <p>
                  <strong>署名 / 版权声明：</strong>
                  {source.license.attribution}
                </p>
                <div className="dc-source-links">
                  {externalLink(source.url, '打开来源')}
                  {source.license.url && externalLink(source.license.url, '查看许可文本')}
                </div>
              </div>
            </details>
            <footer>
              <span>访问日期：{source.accessedOn}</span>
              <span>登记日期：2026-12-17</span>
            </footer>
          </article>
        ))}
      </div>
      <div className="dc-warning soft">
        <TriangleAlert aria-hidden="true" />
        <div>
          <strong>尚未逐项完成的权利事项</strong>
          <p>
            ICSC 11 张卡已通过 INCHEM 镜像全文、6 条 NIOSH NPG 与 13 条 ECHA C&amp;L 分类聚合已完成直接核对；但 ILO
            当前站点仍 403、ECHA 原始通知/卷宗未打开、INCHEM 版本是否最新未证。IUPAC E16 的 BaSO₄
            一手原文仍待复核，phreeqc.dat
            的第三方汇编权利未完成独立清权；详见「边界与未决」。不得把“来源已登记”理解为“已完成法律清权或安全审核”。
          </p>
        </div>
      </div>
    </div>
  )
}

function LimitsPanel() {
  return (
    <div className="dc-panel" role="tabpanel" id="dc-panel-limits" aria-labelledby="dc-tab-limits">
      <div className="dc-section-head">
        <div>
          <p className="dc-kicker">边界与未决</p>
          <h3>还没做到的事，就写在这里。</h3>
        </div>
        <span className="dc-soft-tag">不把未完成写成已核验</span>
      </div>
      <p className="dc-lede">
        下列状态逐项对应验收反馈。只有证据齐备且验证通过的事项才标为“本版已处理”；其余保持“已披露”“未关闭”或“尚未开展”，等待用户明确接受或后续阶段关闭。
      </p>
      <div className="dc-caveats" data-testid="caveat-list">
        {dataCaveats.map(caveat => {
          const Icon = CAVEAT_ICON[caveat.state]
          return (
            <article
              key={caveat.id}
              className={`dc-caveat ${caveat.state}`}
              data-caveat-id={caveat.id}
              data-caveat-state={caveat.state}
            >
              <div className="dc-caveat-head">
                <span className="dc-caveat-area">{caveat.area}</span>
                <span className={`dc-caveat-state ${caveat.state}`}>
                  <Icon aria-hidden="true" />
                  {caveatStateLabel[caveat.state]}
                </span>
              </div>
              <h4>{caveat.title}</h4>
              <p>{caveat.detail}</p>
            </article>
          )
        })}
      </div>

      <div className="dc-boundaries">
        <h3>模型边界原文（来自注册表）</h3>
        {registry.boundaries.map(boundary => (
          <details key={boundary.id} className="dc-boundary" data-boundary-id={boundary.id}>
            <summary>
              <span>{BOUNDARY_LABEL[boundary.id] ?? boundary.id}</span>
              <small>
                {boundary.stage} · 定量预测：{boundary.quantitativePrediction ? '启用' : '未启用'}
              </small>
            </summary>
            <div className="dc-boundary-body">
              <h4>范围与假设</h4>
              <ul>
                {boundary.assumptions.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <h4>限制</h4>
              <ul>
                {boundary.limitations.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <h4>引用</h4>
              <CitationList citations={boundary.citations} />
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}

export function DataCenter({
  initialReagentId,
  calculation = null
}: {
  initialReagentId?: string
  calculation?: CalculationResult | null
}) {
  const [tab, setTab] = useState<DataTab>('reagents')
  const audit = useMemo(() => runDataAudit(registry), [])
  if (reagentAuditById.size === 0) {
    for (const result of audit.reagentAnalytes) reagentAuditById.set(result.reagentId, result)
  }

  function selectTab(next: DataTab) {
    setTab(next)
  }

  return (
    <div className="dc" data-testid="data-center" data-active-tab={tab}>
      <section className="dc-hero" aria-label="数据层概览">
        <div className="dc-hero-copy">
          <p className="dc-kicker">
            <Database aria-hidden="true" />
            阶段 3 · 数据、来源与模型结果对照
          </p>
          <h2>先看依据，再看现象。</h2>
          <p>
            在这里可以查到每种试剂的摩尔质量、适用条件、安全提示与来源，每个常数的原始出处和仍存在冲突的备选值，以及当前实验台结果的状态、模型边界与守恒账目。登记数据来自登记表，不来自演示动画或模型猜测。
          </p>
        </div>
        <div className="dc-hero-stats">
          <div data-testid="data-stat-reagents">
            <strong>{registry.reagents.length}</strong>
            <span>试剂与安全</span>
          </div>
          <div data-testid="data-stat-constants">
            <strong>{registry.constants.length}</strong>
            <span>常数与备选</span>
          </div>
          <div data-testid="data-stat-sources">
            <strong>{registry.sources.length}</strong>
            <span>来源登记</span>
          </div>
          <div data-testid="data-stat-issues">
            <strong>{audit.registryIssues.length}</strong>
            <span>结构校验问题</span>
          </div>
        </div>
      </section>

      <div className="dc-readonly-banner" role="note">
        <Info aria-hidden="true" />
        <p>
          <strong>数据登记与守恒审计不是实验测量。</strong> 实验台的定量结果由当前状态下的 PHREEQC V1
          平衡模型计算，只在已登记边界内给出读数，超出范围或未登记的组合会明确标注且不显示数值；动画仍为定性示意。数据状态中的“已核对”只表示来源可追溯、组成与记账已核对，不代表教师复核、真实实验标定或模型结果已被实验验证。
        </p>
      </div>

      <div className="dc-tabs" role="tablist" aria-label="数据与来源分区">
        {TABS.map(item => (
          <button
            key={item.id}
            id={`dc-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`dc-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            data-testid={`data-tab-${item.id}`}
            onClick={() => selectTab(item.id)}
          >
            {item.label}
            <span>{item.hint}</span>
          </button>
        ))}
      </div>

      <div className="dc-body">
        {tab === 'reagents' && <ReagentPanel initialReagentId={initialReagentId} />}
        {tab === 'constants' && <ConstantsPanel />}
        {tab === 'audit' && <AuditPanel calculation={calculation} />}
        {tab === 'sources' && <SourcesPanel />}
        {tab === 'limits' && <LimitsPanel />}
      </div>

      <footer className="dc-footer">
        <span>数据登记日期：2026-12-17 · 阶段 3 接入：2026-12-19</span>
        <span>
          本页所有链接均指向外部来源；不在后台发起请求或上传数据。
          <a href="/feasibility.html">
            阶段 0 可行性试件 <ExternalLink aria-hidden="true" />
          </a>
        </span>
      </footer>
    </div>
  )
}
