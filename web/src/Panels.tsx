import { useState } from 'react'
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Database,
  Droplets,
  Eye,
  FlaskConical,
  Library,
  NotebookPen,
  Plus,
  Search,
  Thermometer,
  X
} from 'lucide-react'
import { Bottle, Glassware } from './Glassware.tsx'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { groups, reagent, searchCatalog, vessels, type Group, type Vessel } from './catalog.ts'
import { describe, nextStep, type Entry, type Experiment, type Guide, type State } from './lab.ts'
import { CalculationPanel } from './CalculationPanel.tsx'
import { readMetric } from './benchModel.ts'
import type { BenchCalculation } from './useBenchCalculation.ts'

export function Shelf({
  experiment,
  state,
  onPick,
  onVessel,
  onGrab,
  mode,
  setMode
}: {
  experiment: Experiment
  state: State
  onPick: (id: string) => void
  onVessel: (id: Vessel) => void
  onGrab: (id: string, event: ReactPointerEvent<HTMLButtonElement>) => void
  mode: 'chemicals' | 'equipment'
  setMode: (value: 'chemicals' | 'equipment') => void
}) {
  const [group, setGroup] = useState<Group>('全部')
  const [query, setQuery] = useState('')
  const results = searchCatalog(group, query)
  return (
    <aside className="shelf" aria-label="试剂与器材">
      <div className="shelf-tabs">
        <button aria-pressed={mode === 'chemicals'} onClick={() => setMode('chemicals')}>
          <Library />
          试剂库
        </button>
        <button aria-pressed={mode === 'equipment'} onClick={() => setMode('equipment')}>
          <FlaskConical />
          器材
        </button>
      </div>
      {mode === 'chemicals' ? (
        <>
          <div className="search">
            <Search />
            <input
              aria-label="搜索试剂"
              placeholder="搜索名称或化学式"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            {query && (
              <button aria-label="清空搜索" onClick={() => setQuery('')}>
                <X />
              </button>
            )}
          </div>
          <div className="filters" role="group" aria-label="试剂分类">
            {groups.map(g => (
              <button key={g} aria-pressed={g === group} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>
          <div className="shelf-list" key={query + group}>
            {results.map(item => (
              <button
                key={item.id}
                className="resource"
                aria-pressed={item.id === experiment.selected}
                data-reagent-id={item.id}
                title={'点击选中，拖入' + vessels[state.vessel].name + '直接加液'}
                onPointerDown={event => onGrab(item.id, event)}
                onClick={() => onPick(item.id)}
              >
                <Bottle item={item} />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.formula}</small>
                </span>
                {item.id === experiment.selected ? (
                  <Check className="checked" />
                ) : (
                  <span className="category">{item.group}</span>
                )}
              </button>
            ))}
            {!results.length && (
              <div className="empty">
                <p>没有匹配的试剂</p>
                <button
                  className="link"
                  onClick={() => {
                    setQuery('')
                    setGroup('全部')
                  }}
                >
                  查看全部试剂
                </button>
              </div>
            )}
          </div>
          <div className="shelf-foot">
            <span>共 {results.length} 种试剂</span>
            <span className="drag-desktop">拖入{vessels[state.vessel].name}</span>
            <span className="drag-touch">选中后在操作台拖动</span>
          </div>
        </>
      ) : (
        <>
          <p className="hint">选择容器，已有的加液记录将一起转移。</p>
          <div className="shelf-list">
            {(Object.keys(vessels) as Vessel[]).map(id => {
              const v = vessels[id]
              const full = v.capacityMl < state.volumeMl
              return (
                <button
                  key={id}
                  className="resource"
                  aria-pressed={id === state.vessel}
                  onClick={() => onVessel(id)}
                  disabled={full}
                >
                  <Glassware vessel={id} volumeMl={0} mini />
                  <span>
                    <strong>{v.name}</strong>
                    <small>
                      {v.capacityMl} mL {full ? '· 容量不足' : ''}
                    </small>
                  </span>
                  {id === state.vessel && <Check className="checked" />}
                </button>
              )
            })}
            <p className="hint">重置后可使用空容器。滴管、玻璃棒、加热台和测量仪会随操作自动切换。</p>
          </div>
        </>
      )}
    </aside>
  )
}

function details(entry: Entry) {
  switch (entry.kind) {
    case 'pour':
    case 'drop':
      return entry.molPerL === null ? 'H₂O' : reagent(entry.reagentId).formula + ' · ' + entry.molPerL + ' mol/L'
    case 'note':
      return entry.text
    case 'measure':
      return '读数由当前状态定量计算'
    default:
      return null
  }
}

export function History({ entries, expanded = false }: { entries: Entry[]; expanded?: boolean }) {
  return (
    <ol className="history">
      {entries
        .slice()
        .reverse()
        .map((entry, index) => (
          <li key={entries.length - index}>
            <div>
              <strong>{describe(entry)}</strong>
              <time>
                {new Date(entry.at).toLocaleTimeString('zh-CN', {
                  hour12: false,
                  hour: '2-digit',
                  minute: '2-digit',
                  second: expanded ? '2-digit' : undefined
                })}
              </time>
            </div>
            {details(entry) && <p>{details(entry)}</p>}
          </li>
        ))}
      <li>
        <strong>开始实验</strong>
        <p>250 mL 烧杯 · 25 °C · 1 bar</p>
      </li>
    </ol>
  )
}

export function Inspector({
  experiment,
  state,
  calculation,
  onNote,
  onHistory,
  onHelp,
  onData
}: {
  experiment: Experiment
  state: State
  calculation: BenchCalculation
  onNote: () => void
  onHistory: () => void
  onHelp: () => void
  onData: () => void
}) {
  const { effect, sources, message } = state.phenomena
  const added = new Map<string, number>()
  state.additions.forEach(a => added.set(a.reagentId, Number(((added.get(a.reagentId) ?? 0) + a.volumeMl).toFixed(2))))
  const lastMeasure = experiment.entries.findLast(e => e.kind === 'measure')
  const metric = lastMeasure?.kind === 'measure' ? lastMeasure.metric : 'pH'
  const reading = readMetric(metric, calculation.phase === 'ready' ? calculation.result : null)
  return (
    <aside className="inspector" aria-label="实验观察与记录">
      <div className="observation">
        <h2>
          <Eye />
          实验观察
          <button className="icon push" onClick={onHelp} aria-label="了解观察数据">
            <CircleHelp />
          </button>
        </h2>
        <div className="reading">
          <Droplets />
          累计加入
          <span>
            {state.volumeMl} <small>mL</small>
          </span>
        </div>
        <div className="reading">
          <Thermometer />
          设定温度
          <span>
            {state.targetC} <small>°C</small>
          </span>
        </div>
        <div className="reading reading-metric" title={reading.detail}>
          <FlaskConical />
          {metric}
          {metric === 'pH' && ' 值'}
          <span
            className={
              reading.availability === 'value'
                ? 'metric-value'
                : reading.availability === 'not-in-output'
                  ? 'metric-note'
                  : 'absent'
            }
            data-testid="metric-reading"
          >
            {reading.text}
          </span>
        </div>
        <button className="model" onClick={onHelp}>
          <span />
          查看演示条件与限制
          <ChevronRight />
        </button>
        <button className="data-entry" onClick={onData} data-testid="open-data-center">
          <Database />
          <span>查看试剂数据与来源</span>
          <ChevronRight />
        </button>
      </div>
      <section className="phenomena-panel" aria-live="polite">
        <h3>
          杯中现象 <small>定性示意</small>
        </h3>
        {effect && (
          <div className="phenomenon">
            <span className="effect-dot" style={{ background: effect.color }} />
            <div>
              <strong>{effect.cue}</strong>
              <code>{effect.equation}</code>
            </div>
          </div>
        )}
        <p>{message}</p>
        {sources.map(source => (
          <a className="source-link" key={source.url} href={source.url} target="_blank" rel="noreferrer">
            {source.title} ↗
          </a>
        ))}
      </section>
      <CalculationPanel experiment={experiment} state={state} calculation={calculation} />
      <section className="contents">
        <h3>
          已加试剂 <small>{added.size}</small>
        </h3>
        <div className="added">
          {[...added].map(([id, ml]) => (
            <div key={id}>
              <span className="swatch" style={{ background: reagent(id).cap }} />
              {reagent(id).name}
              <span className="formula">{reagent(id).formula}</span>
              <span className="push amount">{ml} mL</span>
            </div>
          ))}
          {!added.size && <p className="hint">容器为空</p>}
        </div>
      </section>
      <section className="log">
        <h2>
          <ClipboardList />
          操作记录
          <button className="push link" onClick={onNote}>
            <Plus />
            记笔记
          </button>
        </h2>
        <div className="timeline" key={experiment.entries.length}>
          <History entries={experiment.entries} />
        </div>
        <button className="full-log" onClick={onHistory}>
          <NotebookPen />
          查看完整记录
          <ChevronRight />
        </button>
      </section>
    </aside>
  )
}

export function GuideBar({
  guide,
  experiment,
  onApply,
  onEnd
}: {
  guide: Guide
  experiment: Experiment
  onApply: () => void
  onEnd: () => void
}) {
  const current = nextStep(guide, experiment.entries)
  const step = guide.steps[current]
  return (
    <div className="guide-bar">
      {step ? <BookOpen /> : <CheckCircle2 />}
      <strong>
        {Math.min(current + 1, guide.steps.length)} / {guide.steps.length}
      </strong>
      <span>{step?.label ?? '操作练习完成'}</span>
      {step && (
        <button onClick={onApply} className="link">
          填入参数
        </button>
      )}
      <button onClick={onEnd} className="icon" aria-label="退出引导" title="退出引导并保留记录">
        <X />
      </button>
    </div>
  )
}
