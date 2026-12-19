// 实验台右侧「定量计算」面板：显示当前状态的模型结果、状态、条件、依据、守恒账目与安全提示。
// 这里只展示 calculate() 的返回值；不自行推断化学结论，不改写状态，失败时不显示部分数值。
import { ExternalLink } from 'lucide-react'
import type { CalculationResult, Confidence, ResultQuantity } from './domain/contracts.ts'
import { stage2Registry } from './chemistry/stage2Data.ts'
import { BENCH_ASSUMPTIONS, RESULT_STATUS_LABEL, formatResultQuantity, isQuantitativeResult } from './benchModel.ts'
import type { BenchCalculation } from './useBenchCalculation.ts'
import type { Experiment, State } from './lab.ts'

const CONFIDENCE_LABEL: Record<Confidence, string> = { high: '高', medium: '中等', low: '低' }

const STATUS_NOTE: Record<CalculationResult['status'], string> = {
  verified: '条件在模型边界内，有已审核的规则/数据覆盖，守恒审计通过；这是模型计算值，不是实验测量。',
  estimated: '条件在模型边界内，但规则、数据或基准覆盖不足；请连同假设、限制与可信度一起阅读。',
  'no-reaction': '未登记可观察反应；该状态不提供定量读数，不能据此断言真实体系绝不反应。',
  'outside-model': '当前条件或试剂组合超出本版模型边界；不给出数值，也不做外推估算。',
  'invalid-input': '输入无效，未调用定量内核。'
}

function formatNumber(value: number): string {
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs >= 1e-3) return Number(value.toPrecision(4)).toString()
  return value.toExponential(2)
}

function formatUncertainty(quantity: ResultQuantity): string {
  const uncertainty = quantity.uncertainty
  if (uncertainty.kind === 'tolerance') {
    const suffix = uncertainty.tolerance.unit === '1' ? '' : ` ${uncertainty.tolerance.unit}`
    return quantity.id === 'ph'
      ? `容差 ± ${formatNumber(uncertainty.tolerance.value)}${suffix}（与参考模型/基准的验收对照口径，不是实验测量误差）`
      : `容差 ± ${formatNumber(uncertainty.tolerance.value)}${suffix}`
  }
  if (uncertainty.kind === 'interval') {
    return `区间 ${formatNumber(uncertainty.min.value)}–${formatNumber(uncertainty.max.value)} ${uncertainty.max.unit}`
  }
  return `未给定量不确定度：${uncertainty.note}`
}

function ConditionLine({ result }: { result: CalculationResult }) {
  const { temperature, pressure, waterMass, totals } = result.conditions
  return (
    <dl className="calc-conditions" data-testid="calc-conditions">
      <div>
        <dt>温度</dt>
        <dd>
          {formatNumber(temperature.value)} K（{formatNumber(temperature.value - 273.15)} °C）
        </dd>
      </div>
      <div>
        <dt>压力</dt>
        <dd>{formatNumber(pressure.value)} bar</dd>
      </div>
      <div>
        <dt>模型水质量</dt>
        <dd>{waterMass === null ? '未指定 / 无效' : `${formatNumber(waterMass.value)} kg`}</dd>
      </div>
      <div>
        <dt>分析组分输入</dt>
        <dd data-testid="calc-totals">
          {totals.length === 0
            ? '无'
            : totals.map(total => `${total.speciesId} ${formatNumber(total.amount.value)} mol`).join('；')}
        </dd>
      </div>
    </dl>
  )
}

function Conservation({ result }: { result: CalculationResult }) {
  const audit = result.conservation
  if (!audit) return null
  return (
    <details className="calc-conservation" open data-testid="calc-conservation">
      <summary>
        <span className={`calc-badge ${audit.passes ? 'pass' : 'fail'}`} data-testid="conservation-badge">
          守恒审计{audit.passes ? '通过' : '未通过'}
        </span>
        <span>查看元素与电荷账目</span>
      </summary>
      <p className="calc-note">{audit.note}</p>
      <div className="calc-table-wrap">
        <table className="calc-table" data-testid="conservation-table">
          <caption>守恒账目（单位 mol；电荷以 mol 电荷计）</caption>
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
            {audit.elements.map(entry => (
              <tr key={entry.element} data-testid={`conservation-${entry.element}`}>
                <th scope="row">{entry.element}</th>
                <td>{formatNumber(entry.before.value)}</td>
                <td>{formatNumber(entry.after.value)}</td>
                <td>{formatNumber(entry.tolerance.value)}</td>
                <td>{entry.passes ? '通过' : '未通过'}</td>
              </tr>
            ))}
            <tr data-testid="conservation-charge">
              <th scope="row">净电荷</th>
              <td>{formatNumber(audit.charge.before.value)}</td>
              <td>{formatNumber(audit.charge.after.value)}</td>
              <td>{formatNumber(audit.charge.tolerance.value)}</td>
              <td>{audit.charge.passes ? '通过' : '未通过'}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="calc-note">{audit.charge.note}</p>
    </details>
  )
}

function Citations({ result }: { result: CalculationResult }) {
  return (
    <details className="calc-details" data-testid="calc-citations">
      <summary>依据与来源（{result.citations.length}）</summary>
      <ul className="calc-list">
        {result.citations.map((citation, index) => {
          const source = stage2Registry.sources.find(item => item.id === citation.sourceId)
          return (
            <li key={`${citation.sourceId}-${index}`}>
              {source ? (
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.title}
                  <ExternalLink aria-hidden="true" />
                </a>
              ) : (
                <strong>{citation.sourceId}</strong>
              )}
              {citation.locator && <span> — {citation.locator}</span>}
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function Safety({ state }: { state: State }) {
  const ids = [...new Set(state.additions.map(entry => entry.reagentId).filter(id => id !== 'h2o'))]
  const used = ids
    .map(id => stage2Registry.reagents.find(reagent => reagent.id === id))
    .filter((reagent): reagent is (typeof stage2Registry.reagents)[number] => Boolean(reagent))
  return (
    <details className="calc-safety" data-testid="calc-safety">
      <summary>安全提示（虚拟实验）</summary>
      {used.length === 0 ? (
        <p className="calc-note">尚未加入溶质。加入试剂前请先阅读其安全信息。</p>
      ) : (
        <ul className="calc-list">
          {used.map(reagent => (
            <li key={reagent.id}>
              <strong>
                {reagent.name}（{reagent.displayFormula}）
              </strong>
              <p>{reagent.safety.summary}</p>
              <ul>
                {reagent.safety.precautions.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
              <p className="calc-note">
                安全信息核对日期：{reagent.safety.reviewedOn}。仅适用于虚拟实验的安全提示，不替代真实实验室的风险评估。
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="calc-note">完整安全摘要、引用与核对范围见「数据与来源」；本页不保存任何真实实验数据。</p>
    </details>
  )
}

function Ready({ calculation, state }: { calculation: BenchCalculation; state: State }) {
  if (calculation.phase !== 'ready') return null
  const { result } = calculation
  const quantitative = isQuantitativeResult(result)
  const values = quantitative ? result.quantities.filter(quantity => quantity.value !== null) : []
  const confidence = result.confidence === null ? '无（非定量状态）' : CONFIDENCE_LABEL[result.confidence]
  return (
    <>
      <p className="calc-summary" data-testid="calc-summary">
        {result.summary}
      </p>
      <p className="calc-state-note" data-testid="calc-state-note">
        {STATUS_NOTE[result.status]}
      </p>
      <p className="calc-model" data-testid="calc-model">
        模型边界 <code>{result.model.boundaryId}</code> v{result.model.boundaryVersion} · 引擎{' '}
        <code>{result.model.engine}</code>
        {result.model.engineVersion ? ` ${result.model.engineVersion}` : ''} · 数据 v{result.model.dataVersion} ·
        可信度：
        {confidence}
      </p>
      <ConditionLine result={result} />
      {quantitative && (
        <>
          <div className="calc-table-wrap">
            <table className="calc-table calc-quantities" data-testid="calc-quantities">
              <caption>定量结果（当前状态；{result.status === 'verified' ? '已核验' : '估算'}）</caption>
              <thead>
                <tr>
                  <th scope="col">量</th>
                  <th scope="col">数值</th>
                  <th scope="col">状态</th>
                </tr>
              </thead>
              <tbody>
                {values.map(quantity => (
                  <tr key={quantity.id} data-testid={`calc-quantity-${quantity.id}`}>
                    <th scope="row">{quantity.label}</th>
                    <td>{formatResultQuantity(quantity)}</td>
                    <td>{quantity.evidence === 'computed' ? '已计算' : '估算'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="calc-details" data-testid="calc-uncertainties">
            <summary>不确定度说明（{values.length} 项）</summary>
            <ul className="calc-list">
              {values.map(quantity => (
                <li key={quantity.id}>
                  <strong>{quantity.label}：</strong>
                  {formatUncertainty(quantity)}
                </li>
              ))}
            </ul>
          </details>
          <details className="calc-details" data-testid="calc-bases">
            <summary>各项数值的依据</summary>
            <ul className="calc-list">
              {values.map(quantity => (
                <li key={quantity.id}>
                  <strong>{quantity.label}：</strong>
                  {quantity.basis}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {result.status === 'outside-model' && (
        <ul className="calc-list calc-reasons" data-testid="calc-outside-reasons">
          {result.limitations.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
      <Conservation result={result} />
      <details className="calc-details" data-testid="calc-assumptions">
        <summary>假设（{result.assumptions.length + BENCH_ASSUMPTIONS.length}）</summary>
        <ul className="calc-list">
          {[...BENCH_ASSUMPTIONS, ...result.assumptions].map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </details>
      <details className="calc-details" data-testid="calc-limitations">
        <summary>限制与不适用范围（{result.limitations.length}）</summary>
        <ul className="calc-list">
          {result.limitations.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </details>
      <Citations result={result} />
      <details className="calc-details" data-testid="calc-diagnostics">
        <summary>计算输入/输出诊断（{result.diagnostics.length} 行，可复核）</summary>
        <pre className="calc-diagnostics">{result.diagnostics.join('\n')}</pre>
      </details>
      <Safety state={state} />
    </>
  )
}

export function CalculationPanel({
  experiment,
  state,
  calculation
}: {
  experiment: Experiment
  state: State
  calculation: BenchCalculation
}) {
  const phase = calculation.phase
  const statusText =
    phase === 'idle'
      ? '等待加入溶质'
      : phase === 'pending'
        ? '计算中'
        : phase === 'error'
          ? '计算失败'
          : RESULT_STATUS_LABEL[calculation.result.status]
  const statusClass = phase === 'ready' ? calculation.result.status : phase
  return (
    <section
      className={`calc-panel phase-${phase}`}
      data-testid="calculation-panel"
      data-phase={phase}
      aria-label="定量计算与模型状态"
      aria-live="polite"
      aria-busy={phase === 'pending'}
    >
      <header className="calc-head">
        <h3>定量计算</h3>
        <span className={`calc-badge status-${statusClass}`} data-testid="calc-status">
          {statusText}
        </span>
      </header>
      {phase === 'idle' && (
        <p className="calc-note" data-testid="calc-message">
          尚未加入可计算的溶质。加入已登记的溶质后，这里会给出 PHREEQC 平衡计算结果、模型状态与守恒审计。当前实验
          {experiment.guideId ? '正在按引导进行' : '为自由实验'}。
        </p>
      )}
      {phase === 'pending' && (
        <p className="calc-note" data-testid="calc-message">
          正在用 PHREEQC 计算当前状态…计算完成前不显示任何读数或旧结果。
        </p>
      )}
      {phase === 'error' && (
        <div className="calc-error" role="alert" data-testid="calc-error">
          <strong>计算未完成，未输出定量结果</strong>
          <p>{calculation.message}</p>
          <p>守恒审计未通过、内核失败或输入异常都会阻止数值输出；界面不会用估算值、旧读数或动画替代失败的模型结果。</p>
        </div>
      )}
      <Ready calculation={calculation} state={state} />
    </section>
  )
}
