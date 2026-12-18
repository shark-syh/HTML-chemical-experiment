import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Clock,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FlaskConical,
  Info,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert
} from 'lucide-react'
import { ACCESSED, BENCHMARKS, REFERENCE_SOURCES, type BenchmarkDefinition, type SourceRef } from './benchmarks.ts'
import type { BenchmarkResult, ErrorSuiteResult, FeasibilitySnapshot } from './contracts.ts'
import { buildEvidence } from './evidence.ts'
import {
  formatMib,
  formatMilliseconds,
  formatPh,
  formatRaw,
  formatSigned,
  formatSignedPercent,
  formatValue
} from './format.ts'
import { useFeasibility } from './useFeasibility.ts'

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

function sourcesFor(definition: BenchmarkDefinition): SourceRef[] {
  const sources: SourceRef[] = [definition.reference.ph.source]
  if (definition.reference.amount) sources.push(definition.reference.amount.source)
  if (definition.id === 'gas') sources.push(REFERENCE_SOURCES.weissCompilation, REFERENCE_SOURCES.codataR)
  return sources.filter((source, index) => sources.findIndex(item => item.url === source.url) === index)
}

function errorRatio(definition: BenchmarkDefinition, result: BenchmarkResult | undefined): number | null {
  if (!result?.ok) return null
  if (definition.focus === 'ph') {
    const target = result.targets.ph
    return target ? Math.abs(target.absoluteError) / target.tolerance : null
  }
  const target = result.targets.amount
  return target ? Math.abs(target.relativeErrorPct) / target.tolerancePct : null
}

function CopyButton({ text, label = '复制' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
      window.setTimeout(() => setState('idle'), 2000)
    } catch {
      setState('failed')
      window.setTimeout(() => setState('idle'), 3000)
    }
  }

  return (
    <button type="button" className="fs-copy" onClick={() => void copy()}>
      {state === 'copied' ? (
        <ClipboardCheck size={14} aria-hidden="true" />
      ) : state === 'failed' ? (
        <CircleAlert size={14} aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
      <span aria-live="polite">{state === 'copied' ? '已复制' : state === 'failed' ? '复制失败' : label}</span>
    </button>
  )
}

function PassBadge({ pass, label }: { pass: boolean; label?: string }) {
  return (
    <span className={cx('fs-badge', pass ? 'is-pass' : 'is-fail')}>
      {pass ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
      {label ?? (pass ? '在容差内' : '超出容差')}
    </span>
  )
}

function InstrumentPanel({ snapshot, allPass }: { snapshot: FeasibilitySnapshot; allPass: boolean }) {
  const { info, results, errorSuite, wallMs, status } = snapshot
  const passedBenchmarks = results.filter(result => result.pass).length
  const passedProbes = errorSuite ? errorSuite.probes.filter(probe => probe.passed).length : 0
  const probeTotal = errorSuite ? errorSuite.probes.length : 4
  const recoveryPassed = errorSuite?.recovery.passed === true
  const initialisationMs = info ? info.resourceFetchMs + info.wasmInitMs : null
  const statusText =
    status === 'loading'
      ? '正在获取本地资源并初始化 WASM…'
      : status === 'running'
        ? '内核已就绪，正在计算基准与错误探针…'
        : status === 'done'
          ? allPass
            ? '三组基准与错误探针全部通过'
            : '运行完成，但存在未通过项'
          : status === 'error'
            ? '运行失败，未取得可信读数'
            : '内核已就绪'

  return (
    <aside className="fs-instrument" aria-label="本次运行的内核实测读数">
      <div className="fs-instrument-top">
        <span className="fs-instrument-label">
          <span className="fs-pulse" aria-hidden="true" />
          内核读数 · 本次浏览器会话
        </span>
        <span className="fs-instrument-mode">Web Worker</span>
      </div>

      <div className="fs-instrument-status" role="status" data-testid="instrument-status">
        {status === 'loading' || status === 'running' ? (
          <RotateCw size={16} className="fs-spin" aria-hidden="true" />
        ) : allPass ? (
          <ShieldCheck size={17} aria-hidden="true" />
        ) : (
          <ShieldAlert size={17} aria-hidden="true" />
        )}
        <span>{statusText}</span>
      </div>

      <div className="fs-instrument-counts">
        <div className="fs-count">
          <strong data-testid="benchmark-count">
            {status === 'done' || results.length > 0 ? passedBenchmarks : '—'}
            <span> / {BENCHMARKS.length}</span>
          </strong>
          <div>
            <span>定量基准通过</span>
            <small>判据：pH ±0.1 · 物质的量 ±5%</small>
          </div>
        </div>
        <div className="fs-count fs-count-small">
          <strong data-testid="error-count">{errorSuite ? `${passedProbes} / ${probeTotal}` : '—'}</strong>
          <div>
            <span>错误探针拦截</span>
            <small>异常后恢复：{errorSuite ? (recoveryPassed ? '通过' : '未通过') : '待运行'}</small>
          </div>
        </div>
      </div>

      <div className="fs-meters" aria-label="误差占容差比例">
        {BENCHMARKS.map(definition => {
          const result = results.find(item => item.id === definition.id)
          const ratio = errorRatio(definition, result)
          const width = ratio === null ? 0 : Math.min(100, ratio * 100)
          return (
            <div
              className={cx('fs-meter', result && !result.pass && 'is-fail', ratio === null && 'is-waiting')}
              key={definition.id}
            >
              <div className="fs-meter-head">
                <span>
                  <b>{definition.code}</b> {definition.tag}
                </span>
                <span>{ratio === null ? '等待读数' : `占容差 ${(ratio * 100).toFixed(1)}%`}</span>
              </div>
              <div className="fs-meter-track" aria-hidden="true">
                <span style={{ width: `${width}%` }} />
              </div>
            </div>
          )
        })}
      </div>

      <dl className="fs-instrument-meta">
        <div>
          <dt>内核版本</dt>
          <dd>{info?.engineVersion ?? '—'}</dd>
          <small>{info ? `${info.npmPackage}@${info.npmVersion}` : '加载中'}</small>
        </div>
        <div>
          <dt>数据库</dt>
          <dd>{info?.database ?? 'phreeqc.dat'}</dd>
          <small>USGS 官方源码包 · 校验值见来源区</small>
        </div>
        <div>
          <dt>资源获取 + WASM 初始化</dt>
          <dd>{formatMilliseconds(initialisationMs, 1)}</dd>
          <small>不含计算；首次取本地资源</small>
        </div>
        <div>
          <dt>Worker 计算计时</dt>
          <dd>{formatMilliseconds(wallMs, 1)}</dd>
          <small>三组基准 + 错误探针；不含初始化</small>
        </div>
        <div>
          <dt>WASM 产物</dt>
          <dd>{formatMib(info?.wasmBytes)}</dd>
          <small>预编译二进制；未独立重编</small>
        </div>
        <div>
          <dt>计时起点</dt>
          <dd>本机页面加载后</dd>
          <small>只代表本次实测，不是性能承诺</small>
        </div>
      </dl>

      <p className="fs-instrument-foot">
        <ShieldCheck size={14} aria-hidden="true" />
        这些读数是本次运行的实测值；通过容差不等同于实验标定。
      </p>
    </aside>
  )
}

function RawOutputTable({ result }: { result: BenchmarkResult }) {
  const table = result.selectedOutput
  if (!table || table.columns.length === 0) {
    return <p className="fs-empty-note">没有可展示的 SELECTED_OUTPUT 表格。</p>
  }
  return (
    <div className="fs-raw-scroll" tabIndex={0} role="region" aria-label={`${result.id} 的原始 SELECTED_OUTPUT 表`}>
      <table className="fs-raw-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            {table.columns.map(column => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={index} className={index === table.rows.length - 1 ? 'is-final' : undefined}>
              <th scope="row">{index + 1}</th>
              {table.columns.map(column => (
                <td key={column}>{formatRaw(row[column] ?? null)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TargetTable({ result }: { result: BenchmarkResult }) {
  return (
    <div className="fs-table-wrap">
      <table className="fs-table">
        <thead>
          <tr>
            <th scope="col">指标</th>
            <th scope="col">内核实测</th>
            <th scope="col">独立参考</th>
            <th scope="col">误差</th>
            <th scope="col">容差</th>
            <th scope="col">判定</th>
          </tr>
        </thead>
        <tbody>
          {result.targets.ph && (
            <tr>
              <th scope="row">pH</th>
              <td className="fs-num">{formatPh(result.targets.ph.measured)}</td>
              <td className="fs-num">{formatPh(result.targets.ph.reference)}</td>
              <td className="fs-num">{formatSigned(result.targets.ph.absoluteError, 6)}</td>
              <td>±{result.targets.ph.tolerance}</td>
              <td>
                <PassBadge pass={result.targets.ph.pass} />
              </td>
            </tr>
          )}
          {result.targets.amount && (
            <tr>
              <th scope="row">
                {result.targets.amount.label}（{result.targets.amount.unit}）
              </th>
              <td className="fs-num">{formatValue(result.targets.amount.measured, 7)}</td>
              <td className="fs-num">{formatValue(result.targets.amount.reference, 7)}</td>
              <td className="fs-num">{formatSignedPercent(result.targets.amount.relativeErrorPct, 4)}</td>
              <td>±{result.targets.amount.tolerancePct}%</td>
              <td>
                <PassBadge pass={result.targets.amount.pass} />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function SpeciesBlock({ definition, result }: { definition: BenchmarkDefinition; result: BenchmarkResult }) {
  const extra =
    definition.focus === 'precipitate'
      ? result.equilibriumPhases.Barite !== undefined && (
          <div className="fs-extra-row">
            <span>
              <b>Barite 固相</b> {formatValue(result.equilibriumPhases.Barite, 7)} mol
            </span>
            <span>
              <b>SI(Barite)</b> {formatValue(result.saturationIndices.Barite, 5)}
            </span>
            <span>
              <b>残余总 Ba</b> {formatValue(result.totals.Ba, 6)} mol/kgw
            </span>
          </div>
        )
      : definition.focus === 'gas'
        ? result.gas && (
            <div className="fs-extra-row">
              <span>
                <b>CO₂(g)</b> {formatValue(result.gas.co2Mol, 7)} mol
              </span>
              <span>
                <b>分压</b> {formatValue(result.gas.pressureAtm, 6)} atm
              </span>
              <span>
                <b>顶空</b> {formatValue(result.gas.volumeL, 3)} L
              </span>
              <span>
                <b>总溶解 C(4)</b> {formatValue(result.totals['C(4)'], 6)} mol/kgw
              </span>
            </div>
          )
        : null

  return (
    <div className="fs-species">
      <div className="fs-subhead">
        <h4>关键物种 · mol/kgw</h4>
        <span>本次 SELECTED_OUTPUT 原始读数</span>
      </div>
      <div className="fs-table-wrap">
        <table className="fs-table fs-species-table">
          <thead>
            <tr>
              <th scope="col">物种</th>
              <th scope="col">浓度</th>
              <th scope="col">说明</th>
            </tr>
          </thead>
          <tbody>
            {definition.species.map(species => {
              const key =
                species.column.startsWith('m_') && species.column.endsWith('(mol/kgw)')
                  ? species.column.slice(2, -9)
                  : species.column
              const value = result.molalities[key]
              return (
                <tr key={species.column}>
                  <th scope="row">{species.label}</th>
                  <td className="fs-num">
                    {value === undefined ? <span className="fs-missing">未返回</span> : formatValue(value, 7)}
                  </td>
                  <td>{species.note}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {extra}
    </div>
  )
}

function BenchmarkCard({
  definition,
  result,
  status
}: {
  definition: BenchmarkDefinition
  result?: BenchmarkResult
  status: FeasibilitySnapshot['status']
}) {
  const reference = definition.reference
  const pass = result?.pass === true
  const waiting = !result
  const primary = result?.primary
  const primaryText = primary
    ? primary.unit
      ? `${formatValue(primary.value, 7)} ${primary.unit}`
      : formatPh(primary.value)
    : null

  return (
    <article
      className={cx('fs-benchmark', waiting && 'is-waiting', result && (pass ? 'is-pass' : 'is-fail'))}
      id={`benchmark-${definition.id}`}
      data-testid={`benchmark-${definition.id}`}
      data-benchmark-pass={result ? String(result.pass) : undefined}
    >
      <header className="fs-benchmark-head">
        <div className="fs-benchmark-id">
          <span className="fs-code">{definition.code}</span>
          <div>
            <span className="fs-benchmark-tag">{definition.tag}</span>
            <h3>{definition.title}</h3>
          </div>
        </div>
        {waiting ? (
          <span className="fs-badge is-waiting">
            <Clock size={14} aria-hidden="true" />
            {status === 'error' ? '未运行' : '等待结果'}
          </span>
        ) : result?.ok ? (
          <PassBadge pass={result.pass} />
        ) : (
          <span className="fs-badge is-fail">
            <CircleAlert size={14} aria-hidden="true" />
            运行失败
          </span>
        )}
      </header>

      <p className="fs-benchmark-summary">{definition.summary}</p>

      <div className="fs-condition-row" aria-label="实验条件">
        {definition.conditions.map(condition => (
          <span className="fs-condition" key={condition}>
            {condition}
          </span>
        ))}
      </div>

      {waiting ? (
        <div className="fs-card-pending">
          {status === 'error'
            ? '内核未就绪，本基准没有运行；此处不展示任何预填结果。'
            : '等待 Worker 返回本次实测结果。数值区只显示本次运行的真实输出。'}
        </div>
      ) : !result?.ok ? (
        <div className="fs-benchmark-error" role="alert">
          <strong>{result?.error?.code ?? 'BENCHMARK_FAILED'}</strong>
          <span>{result?.error?.message ?? '内核没有返回可解析的基准结果。'}</span>
          {result?.error?.detail && <code>{result.error.detail}</code>}
        </div>
      ) : (
        <>
          <div className="fs-result-strip">
            <div>
              <span className="fs-result-label">实测主结果{primary ? ` · ${primary.label}` : ''}</span>
              <div className="fs-big-number" data-testid={`primary-${definition.id}`}>
                {primaryText}
              </div>
            </div>
            <div className="fs-result-side">
              <span>参考值</span>
              <strong>
                {definition.focus === 'ph'
                  ? `pH ${formatPh(reference.ph.value)}`
                  : reference.amount
                    ? `${formatValue(reference.amount.value, 7)} ${reference.amount.unit}`
                    : '—'}
              </strong>
              <small>
                {definition.focus === 'ph'
                  ? '独立理想近似；不是实验测量'
                  : `${reference.amount?.label ?? ''} · 独立理想近似`}
              </small>
            </div>
          </div>

          <TargetTable result={result} />

          <div className="fs-reference-detail">
            <div className="fs-reference-line">
              <span className="fs-reference-tag">pH 参考</span>
              <p>
                {reference.ph.basis}。<span className="fs-formula">{reference.ph.derivation}</span>
              </p>
            </div>
            {reference.amount && (
              <div className="fs-reference-line">
                <span className="fs-reference-tag">{reference.amount.label}参考</span>
                <p>
                  {reference.amount.basis}。<span className="fs-formula">{reference.amount.derivation}</span>
                </p>
              </div>
            )}
            <p className="fs-formula-note">
              误差定义：pH 为“实测 − 参考”；物质的量为“(实测 − 参考) ÷ 参考 × 100%”。判定使用未四舍五入的原始数值。
            </p>
          </div>

          <SpeciesBlock definition={definition} result={result} />

          <div className="fs-insight">
            <Info size={17} aria-hidden="true" />
            <div>
              <strong>差异说明</strong>
              <p>{definition.interpretation}</p>
            </div>
          </div>
        </>
      )}

      <div className="fs-sources">
        <span className="fs-sources-label">参考来源 · 访问日期 {ACCESSED}</span>
        <ul>
          {sourcesFor(definition).map(source => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer noopener">
                {source.label}
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>

      <details className="fs-details">
        <summary>
          <span>
            <ChevronDown size={16} aria-hidden="true" />
            审查完整输入、原始 SELECTED_OUTPUT 与运行诊断
          </span>
          <span className="fs-details-hint">输入 · 原始输出 · 日志</span>
        </summary>
        <div className="fs-details-body">
          <div className="fs-block-head">
            <h4>内核输入（原样送入）</h4>
            <CopyButton text={definition.input} label="复制输入" />
          </div>
          <pre className="fs-code-block" tabIndex={0} aria-label={`${definition.title} 的 PHREEQC 输入`}>
            <code>{definition.input}</code>
          </pre>
          <p className="fs-input-note">{definition.inputNotes}</p>

          <div className="fs-subhead">
            <h4>原始 SELECTED_OUTPUT</h4>
            <span>保留内核列名与原始数值；最后一行（高亮）是本页判定行</span>
          </div>
          {result?.selectedOutput ? (
            <RawOutputTable result={result} />
          ) : (
            <p className="fs-empty-note">{waiting ? '等待本次运行结果。' : '没有本次原始输出可展示。'}</p>
          )}

          {result && (
            <div className="fs-diagnostics">
              <span>
                组分计数 <b>{result.diagnostics.componentCount}</b>
              </span>
              <span>
                SELECTED_OUTPUT 行数 <b>{result.diagnostics.selectedRowCount}</b>
              </span>
              <span>
                列数 <b>{result.diagnostics.selectedColumnCount}</b>
              </span>
              <span>
                内核返回码 <b>{result.diagnostics.runReturnCode ?? '—'}</b>
              </span>
              <span>
                运行耗时 <b>{formatMilliseconds(result.timing.runMs, 2)}</b>
              </span>
              <span>
                解析耗时 <b>{formatMilliseconds(result.timing.parseMs, 2)}</b>
              </span>
            </div>
          )}

          {result && result.diagnostics.logs.length > 0 && (
            <details className="fs-logs">
              <summary>
                <span>内核日志（{result.diagnostics.logs.length} 行）</span>
              </summary>
              <pre className="fs-code-block" tabIndex={0}>
                <code>{result.diagnostics.logs.join('\n')}</code>
              </pre>
            </details>
          )}
        </div>
      </details>
    </article>
  )
}

function ErrorSection({ suite, status }: { suite: ErrorSuiteResult | null; status: FeasibilitySnapshot['status'] }) {
  const passed = suite ? suite.probes.filter(probe => probe.passed).length : 0
  return (
    <section className="fs-panel" id="errors" aria-labelledby="errors-heading">
      <div className="fs-panel-head">
        <div>
          <p className="fs-eyebrow">04 · 错误路径与恢复</p>
          <h2 id="errors-heading">出错时，界面说清楚；修好后，Worker 还能继续。</h2>
          <p className="fs-panel-lede">
            健康路径只证明“会算”。这一节专门送入四类坏输入，检查错误被映射成可读信息、不会被当成成功结果，并且异常之后同一个
            Worker 仍能完成一组正常计算。
          </p>
        </div>
        {suite && (
          <div className={cx('fs-panel-score', suite.passed ? 'is-pass' : 'is-fail')} data-testid="error-suite-score">
            <strong>
              {passed} / {suite.probes.length}
            </strong>
            <span>探针被正确拦截</span>
            <small>异常后恢复：{suite.recovery.passed ? '通过' : '未通过'}</small>
          </div>
        )}
      </div>

      {!suite ? (
        <div className="fs-card-pending">
          {status === 'error' ? '内核未就绪，错误探针未运行；不能据此认为错误路径已通过。' : '正在运行错误探针…'}
        </div>
      ) : (
        <>
          <div className="fs-probes" data-testid="error-suite">
            {suite.probes.map((probe, index) => (
              <article className={cx('fs-probe', probe.passed ? 'is-pass' : 'is-fail')} key={probe.id}>
                <header className="fs-probe-head">
                  <span className="fs-probe-number">{String(index + 1).padStart(2, '0')}</span>
                  <PassBadge pass={probe.passed} label={probe.passed ? '已拦截' : '未通过'} />
                </header>
                <h3>{probe.title}</h3>
                <p>{probe.description}</p>
                <div className="fs-probe-code">
                  <span>实际结果</span>
                  <code>{probe.error?.code ?? 'unexpected-success'}</code>
                  <span>期望</span>
                  <code>{probe.expectedCode}</code>
                </div>
                {probe.error?.detail && <p className="fs-probe-detail">{probe.error.detail}</p>}
                <footer className="fs-probe-foot">
                  <Clock size={13} aria-hidden="true" />
                  {formatMilliseconds(probe.elapsedMs, 2)}
                </footer>
              </article>
            ))}
          </div>

          <div
            className={cx('fs-recovery', suite.recovery.passed ? 'is-pass' : 'is-fail')}
            data-testid="recovery-result"
          >
            {suite.recovery.passed ? (
              <ShieldCheck size={20} aria-hidden="true" />
            ) : (
              <ShieldAlert size={20} aria-hidden="true" />
            )}
            <div>
              <strong>异常后恢复验证：{suite.recovery.passed ? '通过' : '未通过'}</strong>
              <p>
                {suite.recovery.message}
                {suite.recovery.ph !== undefined ? ` 恢复计算 pH = ${formatPh(suite.recovery.ph)}。` : ''}
              </p>
            </div>
            <span className="fs-recovery-time">{formatMilliseconds(suite.recovery.elapsedMs, 2)}</span>
          </div>

          <p className="fs-error-note">
            <Info size={15} aria-hidden="true" />
            说明：预编译内核抛出的是数值型 embind
            异常，没有稳定的可读错误文本或固定数字。因此探针只核对“错误类别被正确映射、Worker
            未崩溃并能继续计算”，不把某次异常数字当作错误码承诺。未知元素探针的返回码为 0，但组分计数为 0（残留的
            SELECTED_OUTPUT 表不可信），由应用层判为 INPUT_REJECTED；该启发式不保证覆盖所有非法输入。
          </p>
        </>
      )}
    </section>
  )
}

function ProvenanceSection() {
  return (
    <section className="fs-panel" id="sources" aria-labelledby="sources-heading">
      <div className="fs-panel-head">
        <div>
          <p className="fs-eyebrow">05 · 来源、许可与边界</p>
          <h2 id="sources-heading">每个版本、每个常数、每条边界，都能回溯。</h2>
          <p className="fs-panel-lede">
            这里区分三样东西：USGS 的数据库与规范、npm
            上的第三方预编译内核、独立参考模型使用的教科书与文献常数。它们不是同一个来源，也不互相替代。
          </p>
        </div>
      </div>

      <div className="fs-provenance-grid">
        <article className="fs-provenance-card">
          <span className="fs-provenance-icon">
            <Database size={20} aria-hidden="true" />
          </span>
          <p className="fs-eyebrow">热力学数据库 · USGS 官方</p>
          <h3>phreeqc.dat</h3>
          <p>
            取自 USGS 官方 <code>phreeqc-3.8.6-17100</code> 源码包，随包保留 USGS User Rights
            Notice。该声明允许使用、复制、修改和分发；分发时须附声明、标明修改、致谢 USGS，且不得暗示 USGS 背书。
          </p>
          <div className="fs-provenance-links">
            <a href="/third_party/phreeqc/NOTICE.txt" target="_blank" rel="noreferrer noopener">
              USGS 权利声明 <ExternalLink size={13} aria-hidden="true" />
            </a>
            <a href="/third_party/phreeqc/phreeqc.dat" target="_blank" rel="noreferrer noopener">
              查看数据库文件 <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </article>

        <article className="fs-provenance-card">
          <span className="fs-provenance-icon">
            <Cpu size={20} aria-hidden="true" />
          </span>
          <p className="fs-eyebrow">WASM 内核 · 第三方预编译</p>
          <h3>phreeqc@0.1.0-alpha.1</h3>
          <p>
            来自 npm 包 <code>phreeqc</code>（MIT；随包 NOTICE 含 SUNDIALS/CVODE 的 BSD 声明），运行后自报 IPhreeqc{' '}
            <code>3.8.6-17100</code>。它是第三方预编译产物，不是 USGS 官方发布的
            WASM；本轮未从官方源码独立重编，不能把二进制完整性等同于官方源码的可复现构建。
          </p>
          <div className="fs-provenance-links">
            <a href="/third_party/phreeqc/LICENSE.npm-phreeqc.txt" target="_blank" rel="noreferrer noopener">
              MIT 许可证 <ExternalLink size={13} aria-hidden="true" />
            </a>
            <a href="/third_party/phreeqc/NOTICE.txt" target="_blank" rel="noreferrer noopener">
              第三方声明 <ExternalLink size={13} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/shark-syh/HTML-chemical-experiment/blob/main/docs/PHREEQC_FEASIBILITY.md"
              target="_blank"
              rel="noreferrer noopener"
            >
              完整证据文档 <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </article>

        <article className="fs-provenance-card">
          <span className="fs-provenance-icon">
            <FlaskConical size={20} aria-hidden="true" />
          </span>
          <p className="fs-eyebrow">独立参考 · 常数与公式</p>
          <h3>不拿内核输出去证明它自己</h3>
          <p>
            三组参考值分别来自 OpenStax Chemistry 2e 的 Ka/Kw 数据、IUPAC DIDAC E16 的 BaSO₄ 溶度积、Weiss (1974) 淡水
            K₀ 参数化、NIST CODATA 气体常数，以及 Dickson &amp; Goyet (1991)
            的汇编。仅引用单个常数、公式与事实数据并逐项标注；参考推导故意简化，差异在每张卡中解释。
          </p>
          <div className="fs-provenance-links">
            <a
              href="https://openstax.org/books/chemistry-2e/pages/h-ionization-constants-of-weak-acids"
              target="_blank"
              rel="noreferrer noopener"
            >
              OpenStax 数据表 <ExternalLink size={13} aria-hidden="true" />
            </a>
            <a
              href="https://list.iupac.org/didac/Didac%20Eng/Didac02/Content/E16.htm"
              target="_blank"
              rel="noreferrer noopener"
            >
              IUPAC DIDAC E16 <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>

      <div className="fs-limits">
        <div className="fs-limits-head">
          <span className="fs-limits-icon">
            <TriangleAlert size={19} aria-hidden="true" />
          </span>
          <div>
            <h3>这页没有证明什么</h3>
            <p>把边界写在结果旁边，和把结果写出来同样重要。</p>
          </div>
        </div>
        <ul>
          <li>
            <strong>不是官方构建：</strong>使用的是 npm 上的第三方预编译
            WASM；官方源码与数据库可以获取并有明确许可，但“从官方源码独立重编并逐项比对”尚未完成。
          </li>
          <li>
            <strong>不是完整适用域：</strong>只实测了当前包、当前 <code>phreeqc.dat</code> 和三组 25 °C
            案例；不能外推到高温、高盐、氧化还原、其他数据库或动力学。
          </li>
          <li>
            <strong>不是实验标定：</strong>
            三组参考值是独立理想近似；在容差内说明模型与这些近似自洽，不说明它已与真实实验数据核验。
          </li>
          <li>
            <strong>不是完整产品：</strong>试件未接入主实验台，v0.3.0 的实验台仍是定性演示，不会调用这里的 PHREEQC
            内核。
          </li>
          <li>
            <strong>不是穷尽错误覆盖：</strong>
            应用层只对已测试的四类坏输入与恢复路径负责；实验台接入前仍需处理超时、取消、并发与更多非法输入，并补做其他浏览器验证。
          </li>
        </ul>
      </div>
    </section>
  )
}

export default function App() {
  const { snapshot, isRunning, runAll } = useFeasibility()
  const [exportNote, setExportNote] = useState('')
  const results = snapshot.results
  const errorSuite = snapshot.errorSuite
  const allPass =
    results.length === BENCHMARKS.length && results.every(result => result.pass) && errorSuite?.passed === true
  const canExport = snapshot.status === 'done' && snapshot.info !== null

  function handleExport() {
    if (!canExport || !snapshot.info) return
    const exportedAt = new Date().toISOString()
    const evidence = buildEvidence(
      snapshot,
      {
        language: navigator.language,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pageUrl: window.location.href,
        origin: window.location.origin
      },
      exportedAt
    )
    const blob = new Blob([JSON.stringify(evidence, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `phreeqc-feasibility-evidence-${exportedAt.replace(/[:.]/g, '-')}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setExportNote(
      `已生成证据 JSON（${new Date(exportedAt).toLocaleTimeString('zh-CN', { hour12: false })}）：只含本次运行与原始输出，未上传网络。`
    )
  }

  return (
    <div className="fs-page" data-feasibility-status={snapshot.status} data-testid="feasibility-app">
      <a className="fs-skip" href="#benchmarks">
        跳到基准结果
      </a>

      <header className="fs-topbar">
        <a className="fs-back" href="/">
          <ArrowLeft size={16} aria-hidden="true" />
          返回实验台
        </a>
        <div className="fs-top-meta">
          <span className="fs-top-dot" aria-hidden="true" />
          阶段 0 · 化学内核可行性试件
          <span className="fs-top-sep" aria-hidden="true" />
          {ACCESSED}
        </div>
      </header>

      <main>
        <section className="fs-hero" aria-labelledby="hero-heading">
          <div className="fs-hero-copy">
            <p className="fs-kicker">
              <span>PHREEQC 3.8.6</span> WebAssembly × Web Worker
            </p>
            <h1 id="hero-heading">
              先证明内核真的会算，
              <br />
              <em>再谈实验台。</em>
            </h1>
            <p className="fs-lede">
              这是阶段 0 的最小可审查试件：把 USGS 的 <code>phreeqc.dat</code> 与预编译 PHREEQC WASM 放进浏览器
              Worker，在本地跑三组有独立参考值的化学平衡。这里不展示动画，只展示输入、输出、误差、错误路径和耗时。
            </p>
            <div className="fs-actions">
              <button
                type="button"
                className="fs-button fs-button-primary"
                onClick={runAll}
                disabled={isRunning}
                data-testid="run-all"
              >
                <RotateCw size={17} className={isRunning ? 'fs-spin' : undefined} aria-hidden="true" />
                {isRunning ? '正在验证…' : '运行全部验证'}
              </button>
              <button
                type="button"
                className="fs-button fs-button-ghost"
                onClick={handleExport}
                disabled={!canExport}
                data-testid="export-evidence"
              >
                <Download size={17} aria-hidden="true" />
                导出证据 JSON
              </button>
            </div>
            <p className="fs-export-note" aria-live="polite">
              {exportNote || '每次运行都新建 Worker 并重新取本地资源；导出包含本次实测、输入、参考模型与原始输出。'}
            </p>
            <ul className="fs-hero-chips" aria-label="试件特点">
              <li>
                <Check size={14} aria-hidden="true" /> 三组独立参考推导
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> 四类错误路径 + 恢复
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> 全部资源本地加载，无遥测
              </li>
            </ul>
          </div>
          <InstrumentPanel snapshot={snapshot} allPass={allPass} />
        </section>

        {snapshot.fatalError && (
          <section className="fs-fatal" role="alert" data-testid="fatal-error">
            <span className="fs-fatal-icon">
              <CircleAlert size={24} aria-hidden="true" />
            </span>
            <div>
              <p className="fs-eyebrow">运行失败 · {snapshot.fatalError.code}</p>
              <h2>内核没有完成初始化，本页没有可采信的化学结果。</h2>
              <p>{snapshot.fatalError.message}</p>
              {snapshot.fatalError.detail && (
                <pre tabIndex={0}>
                  <code>{snapshot.fatalError.detail}</code>
                </pre>
              )}
              <p className="fs-fatal-hint">
                失败不会被当作通过。请检查本地资源后点击“运行全部验证”重试；本页不会回退到估算或预填数字。
              </p>
            </div>
          </section>
        )}

        <section className="fs-benchmarks" id="benchmarks" aria-labelledby="benchmarks-heading">
          <div className="fs-section-head">
            <div>
              <p className="fs-eyebrow">03 · 定量基准</p>
              <h2 id="benchmarks-heading">三组可复算的平衡，三套不来自内核的参考。</h2>
            </div>
            <p className="fs-section-note">
              条件统一为 25 °C、1 kg 水、<code>phreeqc.dat</code>；每组都保存完整输入、原始
              SELECTED_OUTPUT、物种浓度与误差。实测值只来自本次运行。
            </p>
          </div>

          <div className="fs-legend">
            <span>
              <i className="fs-legend-dot is-teal" aria-hidden="true" /> pH 判定：±0.1
            </span>
            <span>
              <i className="fs-legend-dot is-amber" aria-hidden="true" /> 物质的量判定：±5%（相对）
            </span>
            <span>
              <i className="fs-legend-dot is-ink" aria-hidden="true" /> 参考值来自理想近似，非实验标定
            </span>
          </div>

          <div className="fs-benchmark-list">
            {BENCHMARKS.map(definition => (
              <BenchmarkCard
                definition={definition}
                key={definition.id}
                result={results.find(result => result.id === definition.id)}
                status={snapshot.status}
              />
            ))}
          </div>
        </section>

        <ErrorSection suite={errorSuite} status={snapshot.status} />

        <ProvenanceSection />
      </main>

      <footer className="fs-footer">
        <div>
          <span className="fs-footer-mark">阶段 0</span>
          <span>化学内核可行性试件 · 2026-12-17</span>
        </div>
        <p>
          审阅路径：本页 → <code>docs/PHREEQC_FEASIBILITY.md</code> → <code>web/tests/</code> 与{' '}
          <code>web/scripts/</code> 的可复现验证 → <code>docs/evidence/</code> 原始记录。
        </p>
      </footer>
    </div>
  )
}
