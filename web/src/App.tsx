import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  CircleAlert,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Database,
  FlaskConical,
  FolderOpen,
  History as HistoryIcon,
  Info,
  Library,
  Move,
  RotateCw,
  Maximize2,
  Minimize2,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
  X
} from 'lucide-react'
import { reagent, reagents, vessels, type Vessel } from './catalog.ts'
import {
  describe,
  fresh,
  resumeParams,
  defaults,
  type Params,
  guides,
  issue,
  nextStep,
  stateOf,
  type Action,
  type Entry,
  type Experiment,
  type Guide
} from './lab.ts'
import { listSnapshots, loadDraft, saveDraft, saveSnapshot, type Snapshot } from './storage.ts'
import { newEffect } from './phenomena.ts'
import { useBenchGestures } from './useBenchGestures.ts'
import { Bottle, Glassware, Scene, type Motion } from './Glassware.tsx'
import { GuideBar, History, Inspector, Shelf } from './Panels.tsx'
import { Controls } from './Controls.tsx'
import { DataCenter } from './DataCenter.tsx'
import { useBenchCalculation } from './useBenchCalculation.ts'
import { RESULT_STATUS_LABEL } from './benchModel.ts'
import './App.css'

const titles = {
  save: '保存实验',
  notebook: '我的实验',
  help: '使用说明',
  note: '添加笔记',
  log: '操作记录',
  library: '实验库',
  reset: '重置实验台',
  restore: '打开已保存的实验',
  choose: '选择试剂',
  vessel: '选择容器',
  guide: '开始引导实验',
  data: '数据与来源'
}
type View = keyof typeof titles
type Pane = 'bench' | 'shelf' | 'inspector'
function Dialog({
  view,
  close,
  wide,
  children
}: {
  view: View
  close: () => void
  wide?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-labelledby="modal-title"
      ref={ref}
      onCancel={close}
      className={wide ? 'data-dialog' : undefined}
      onClick={e => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-frame">
        <header>
          <h2 id="modal-title">{titles[view]}</h2>
          <button className="icon" onClick={close} aria-label="关闭">
            <X />
          </button>
        </header>
        <div className="modal-content">{children}</div>
      </div>
    </dialog>
  )
}

function prepare(action: Action, exp: Experiment, params: Params): [Experiment, Params] {
  if (action.kind === 'pour' || action.kind === 'drop') {
    return [
      { ...exp, tool: action.kind, selected: action.reagentId },
      { ...params, [action.kind]: String(action.volumeMl), concentration: String(action.molPerL ?? 0.1) }
    ]
  }
  if (action.kind === 'measure')
    return [
      { ...exp, tool: 'measure' },
      { ...params, measure: action.metric }
    ]
  if (action.kind === 'stir') return [{ ...exp, tool: 'stir' }, params]
  return [exp, params]
}

function App() {
  const [initial] = useState(loadDraft)
  const [exp, updateExperiment] = useState(initial.experiment)
  const [params, setParams] = useState<Params>(() => resumeParams(initial.experiment))
  const [undone, setUndone] = useState<Entry[]>([])
  const [persisted, setPersisted] = useState(initial.readable)
  const [mode, setMode] = useState<'chemicals' | 'equipment'>('chemicals')
  const [pane, setPane] = useState<Pane>('bench')
  const [view, setView] = useState<View | null>(null)
  const [dataReagent, setDataReagent] = useState<string | undefined>(undefined)
  const [focus, setFocus] = useState(false)
  const [motion, setMotion] = useState<Motion>({ key: 0 })
  const [notice, setNotice] = useState('')
  const [warning, setWarning] = useState(false)
  const [formText, setFormText] = useState('')
  const [saveError, setSaveError] = useState(false)
  const [pending, setPending] = useState<Snapshot | Guide | null>(null)
  const [saved, setSaved] = useState<Snapshot[] | null>([])
  const timer = useRef<number | undefined>(undefined)
  const toolTimer = useRef<number | undefined>(undefined)
  const motionTimer = useRef<number | undefined>(undefined)
  const state = useMemo(() => stateOf(exp), [exp])
  const calculation = useBenchCalculation(exp)
  const { target, grab, stir, drag, swing, handlers } = useBenchGestures(state, exp.tool, params, run, message =>
    toast(message, true)
  )
  const item = reagent(exp.selected)
  const effect = state.phenomena.effect
  const canReplay = effect?.kind === 'gas' || effect?.kind === 'precipitate'
  const vessel = vessels[state.vessel]
  const guide = guides.find(g => g.id === exp.guideId)
  function setExp(next: Experiment) {
    updateExperiment(next)
    if (initial.readable) setPersisted(saveDraft(next))
  }
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      window.clearTimeout(toolTimer.current)
      window.clearTimeout(motionTimer.current)
    },
    []
  )

  function animate(kind?: Action['kind'], visual?: Motion['visual'], reagentId?: string) {
    if (kind === 'measure' || kind === 'note') return
    window.clearTimeout(motionTimer.current)
    window.clearTimeout(toolTimer.current)
    const before = reagentId ? { volumeMl: state.volumeMl, phenomena: state.phenomena } : undefined
    setMotion(previous => ({ kind, key: previous.key + 1, visual, reagentId, before }))
    if (kind)
      toolTimer.current = window.setTimeout(
        () => setMotion(({ key, visual }) => ({ key, visual })),
        kind === 'pour' ? 1080 : kind === 'drop' ? 650 : 1800
      )
    if (visual) motionTimer.current = window.setTimeout(() => setMotion(previous => ({ key: previous.key })), 3600)
  }
  function animateAction(action: Action, next: Experiment) {
    const adding = action.kind === 'pour' || action.kind === 'drop'
    const visual = adding
      ? newEffect(state.phenomena, stateOf(next).phenomena)
      : action.kind === 'stir' && effect?.kind === 'precipitate'
        ? 'precipitate'
        : undefined
    animate(action.kind, visual, adding ? action.reagentId : undefined)
  }
  useEffect(() => {
    if (!focus || view) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setFocus(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [focus, view])

  function toast(message: string, isWarning = false) {
    setWarning(isWarning)
    window.clearTimeout(timer.current)
    setNotice(message)
    timer.current = window.setTimeout(() => setNotice(''), 2200)
  }
  function open(next: View) {
    setNotice('')
    if (next === 'save') {
      setFormText(exp.title)
      setSaveError(false)
    }
    if (next === 'note') setFormText('')
    if (next === 'notebook') setSaved(listSnapshots())
    setView(next)
  }
  function openData(reagentId?: string) {
    setNotice('')
    setDataReagent(reagentId)
    setView('data')
  }
  function close() {
    setView(null)
  }
  function pick(id: string) {
    setNotice('')
    setExp({ ...exp, selected: id, tool: exp.tool === 'drop' ? 'drop' : 'pour' })
    setPane('bench')
    close()
  }
  function run(action: Action) {
    const problem = issue(action, state)
    if (problem) {
      toast(problem, true)
      return
    }
    const entry = { ...action, at: Date.now() }
    const next = {
      ...exp,
      entries: [...exp.entries, entry],
      ...(action.kind === 'pour' || action.kind === 'drop' ? { selected: action.reagentId, tool: action.kind } : {})
    }
    setExp(next)
    setUndone([])
    animateAction(action, next)
    toast(action.kind === 'note' ? '已添加笔记' : describe(entry))
    close()
  }
  function chooseVessel(id: Vessel) {
    if (state.vessel !== id) run({ kind: 'vessel', vessel: id })
    setPane('bench')
    close()
  }
  function undo() {
    const last = exp.entries.at(-1)
    if (!last) return
    setUndone([...undone, last])
    setExp({ ...exp, entries: exp.entries.slice(0, -1) })
    animate()
    toast('已撤销上一步')
  }
  function redo() {
    const last = undone.at(-1)
    if (!last) return
    setUndone(undone.slice(0, -1))
    const next = { ...exp, entries: [...exp.entries, last] }
    setExp(next)
    animateAction(last, next)
    toast('已重做上一步')
  }
  function replace(next: Experiment, p: Params = resumeParams(next)) {
    setExp(next)
    setUndone([])
    setParams(p)
    animate()
    setPane('bench')
    setMode('chemicals')
    setNotice('')
    setFocus(false)
    close()
  }
  function fillStep(g: Guide, start = false) {
    const target = start ? { ...fresh(), guideId: g.id, title: g.title } : exp
    const step = g.steps[nextStep(g, target.entries)]
    if (!step) return
    const [next, p] = prepare(step.action, target, start ? defaults : params)
    if (start) replace(next, p)
    else {
      setExp(next)
      setParams(p)
      toast('已填入本步参数，请执行操作')
    }
  }
  function submitText() {
    if (!formText.trim()) return
    if (view === 'note') {
      run({ kind: 'note', text: formText.trim() })
      return
    }
    const named = { ...exp, title: formText.trim() }
    const snapshot = calculation.phase === 'ready' ? calculation.result : null
    if (!saveSnapshot(named, snapshot)) {
      setSaveError(true)
      return
    }
    setExp(named)
    toast(snapshot ? '实验与保存时的计算状态已保存到本机' : '实验已保存到本机（当前无定量结果）')
    close()
  }
  const confirmation = (label: string) => (
    <>
      <p className="hint">当前草稿将被替换，已命名保存的实验会保留。</p>
      <div className="modal-buttons">
        <button className="secondary" onClick={close}>
          取消
        </button>
        <button
          className="primary"
          onClick={() => {
            if (view === 'reset') replace(fresh())
            if (view === 'restore' && pending && 'experiment' in pending) replace(pending.experiment)
            if (view === 'guide' && pending && 'steps' in pending) fillStep(pending, true)
          }}
        >
          {label}
        </button>
      </div>
    </>
  )

  return (
    <div className={'app' + (focus ? ' focus-mode' : '')} data-pane={pane} {...handlers}>
      <header className="top">
        <div className="brand">
          <img src="/flask.svg" alt="" />
          化学实验室
        </div>
        <nav aria-label="主导航">
          <button
            aria-current="page"
            onClick={() => {
              setPane('bench')
              setFocus(false)
            }}
          >
            <FlaskConical />
            实验台
          </button>
          <button onClick={() => open('library')}>
            <BookOpen />
            实验库
          </button>
          <button onClick={() => open('notebook')}>
            <FolderOpen />
            我的实验
          </button>
          <button onClick={() => openData(exp.selected)} data-testid="nav-data" aria-label="数据与来源">
            <Database className="nav-data-icon" />
            <span className="nav-data-label">数据与来源</span>
          </button>
        </nav>
        <button className="icon help" aria-label="使用说明" onClick={() => open('help')}>
          <CircleHelp />
        </button>
        <button className="primary save" onClick={() => open('save')} aria-label="保存实验">
          <Save />
          <span>保存实验</span>
        </button>
      </header>
      <nav className="mobile-nav" aria-label="工作区">
        <button
          aria-pressed={pane === 'shelf'}
          onClick={() => {
            setPane('shelf')
            setNotice('')
          }}
        >
          <Library />
          试剂与器材
        </button>
        <button
          aria-pressed={pane === 'bench'}
          onClick={() => {
            setPane('bench')
            setNotice('')
          }}
        >
          <FlaskConical />
          操作台
        </button>
        <button
          aria-pressed={pane === 'inspector'}
          onClick={() => {
            setPane('inspector')
            setNotice('')
          }}
        >
          <ClipboardList />
          观察与记录
        </button>
      </nav>
      {!persisted && (
        <div role="alert" className="storage-warning">
          无法自动保存草稿，请检查浏览器本地存储。
        </div>
      )}
      <div className="workspace">
        <Shelf
          experiment={exp}
          state={state}
          onPick={pick}
          onGrab={grab}
          onVessel={chooseVessel}
          mode={mode}
          setMode={setMode}
        />
        <div className="sheet">
          <main>
            <div className="bench-header">
              <h1 title={exp.title}>{exp.title}</h1>
              <button className="icon" onClick={() => open('library')} aria-label="切换实验" title="切换实验">
                <ChevronDown />
              </button>
              <div className="actions">
                <button className="icon" aria-label="撤销" title="撤销" disabled={!exp.entries.length} onClick={undo}>
                  <Undo2 />
                </button>
                <button className="icon" aria-label="重做" title="重做" disabled={!undone.length} onClick={redo}>
                  <Redo2 />
                </button>
                <button className="reset" onClick={() => open('reset')}>
                  <RotateCcw />
                  重置
                </button>
              </div>
            </div>
            {guide && (
              <GuideBar
                guide={guide}
                experiment={exp}
                onApply={() => fillStep(guide)}
                onEnd={() => setExp({ ...exp, guideId: null, title: '自由实验' })}
              />
            )}
            <section className="canvas" aria-label="实验台">
              <Scene
                vessel={state.vessel}
                volumeMl={state.volumeMl}
                tool={exp.tool}
                motion={motion}
                phenomena={state.phenomena}
                drag={drag}
                target={target}
                onStir={stir}
                swing={swing}
              />
              {(exp.tool === 'pour' || exp.tool === 'drop') && (
                <button
                  className="bench-bottle"
                  data-lifted={
                    drag?.action.reagentId === item.id || (motion.kind === 'pour' && motion.reagentId === item.id)
                  }
                  title="拖向容器，点击换试剂"
                  aria-label={'拖动' + item.name + '或点击更换试剂'}
                  onClick={() => open('choose')}
                  onPointerDown={event => grab(item.id, event)}
                >
                  <Bottle item={item} labeled />
                  <span>
                    <Move />
                    {exp.tool === 'drop' ? '拖动滴加' : '拖动加入'}
                  </span>
                </button>
              )}
              {canReplay && !drag && (
                <button
                  className="replay"
                  onClick={() => animate(undefined, effect?.kind === 'gas' ? 'gas' : 'precipitate')}
                  aria-label="重播现象"
                  title="重播现象，不改变用量"
                >
                  <RotateCw />
                  {effect.kind === 'gas' ? '气泡' : '沉淀'}
                </button>
              )}
              <div className="conditions">
                <span>{state.targetC} °C</span>
                <i />
                {exp.pressureBar} bar
              </div>
              <button
                className="icon expand"
                title={focus ? '退出专注' : '专注模式'}
                aria-label={focus ? '退出专注' : '专注模式'}
                onClick={() => {
                  setPane('bench')
                  setFocus(!focus)
                }}
              >
                {focus ? <Minimize2 /> : <Maximize2 />}
              </button>
              <button className="container-picker" onClick={() => open('vessel')} aria-label="更换容器">
                {vessel.name}
                <span>
                  <span className="mobile-amount">{state.volumeMl} / </span>
                  {vessel.capacityMl} mL
                </span>
                <ChevronDown />
              </button>
              <button className="schema" aria-label="液位与现象说明" onClick={() => open('help')}>
                <Info />
                液位示意
              </button>
            </section>
            <Controls
              experiment={exp}
              state={state}
              params={params}
              setParams={setParams}
              onTool={tool => {
                setNotice('')
                setExp({ ...exp, tool })
              }}
              onChoose={() => open('choose')}
              onRun={run}
            />
          </main>
          <Inspector
            experiment={exp}
            state={state}
            calculation={calculation}
            onNote={() => open('note')}
            onHistory={() => open('log')}
            onHelp={() => open('help')}
            onData={() => openData(exp.selected)}
          />
        </div>
      </div>
      {drag && !drag.over && (
        <div
          className="reagent-ghost"
          aria-hidden="true"
          style={{ left: Math.min(window.innerWidth - 87, Math.max(87, drag.x)), top: Math.max(115, drag.y) }}
        >
          <Bottle item={reagent(drag.action.reagentId)} labeled />
          <span>
            {reagent(drag.action.reagentId).name} · {drag.action.volumeMl} mL
          </span>
        </div>
      )}
      <div role="status" className={'toast' + (notice ? ' shown' : '') + (warning ? ' warning' : '')}>
        {warning ? <CircleAlert /> : <Check />}
        {notice}
      </div>
      {view && (
        <Dialog view={view} key={view} close={close} wide={view === 'data'}>
          {view === 'data' && (
            <DataCenter
              initialReagentId={dataReagent}
              calculation={calculation.phase === 'ready' ? calculation.result : null}
            />
          )}
          {(view === 'save' || view === 'note') && (
            <form
              onSubmit={e => {
                e.preventDefault()
                submitText()
              }}
            >
              {view === 'save' ? (
                <>
                  <label>
                    实验名称
                    <input maxLength={40} value={formText} onChange={e => setFormText(e.target.value)} />
                  </label>
                  <p className="hint">
                    每次保存都会在本浏览器的「我的实验」中新增一份独立记录，并附上保存时的计算状态与模型版本；重新打开后按当前模型重新计算。
                  </p>
                  {saveError && (
                    <p role="alert" className="error">
                      保存失败，请检查浏览器存储空间和权限。
                    </p>
                  )}
                </>
              ) : (
                <label>
                  我的笔记
                  <textarea
                    rows={5}
                    placeholder="记下你的观察、猜想或问题…"
                    maxLength={500}
                    value={formText}
                    onChange={e => setFormText(e.target.value)}
                  />
                </label>
              )}
              <div className="modal-buttons">
                <button className="secondary" type="button" onClick={close}>
                  取消
                </button>
                <button className="primary" disabled={!formText.trim()}>
                  保存{view === 'note' ? '笔记' : ''}
                </button>
              </div>
            </form>
          )}
          {view === 'notebook' && (
            <>
              {!saved ? (
                <p role="alert">无法读取本机存档。</p>
              ) : !saved.length ? (
                <div className="empty">
                  <FolderOpen />
                  <p>本机还没有保存的实验</p>
                  <button className="link" onClick={() => open('save')}>
                    保存当前实验
                  </button>
                </div>
              ) : (
                saved.map((snap, i) => (
                  <button
                    className="choice"
                    key={i}
                    onClick={() => {
                      setPending(snap)
                      open('restore')
                    }}
                  >
                    <HistoryIcon />
                    <span>
                      <strong>{snap.experiment.title}</strong>
                      <small>
                        {new Date(snap.at).toLocaleString('zh-CN')} · {snap.experiment.entries.length} 条记录
                      </small>
                      {snap.calculation && (
                        <small>
                          保存时：{RESULT_STATUS_LABEL[snap.calculation.status]} · 模型{' '}
                          {snap.calculation.model.boundaryId} v{snap.calculation.model.boundaryVersion} · 数据 v
                          {snap.calculation.model.dataVersion}
                        </small>
                      )}
                    </span>
                    <ChevronRight />
                  </button>
                ))
              )}
            </>
          )}
          {view === 'restore' && pending && 'experiment' in pending && (
            <>
              <p>打开「{pending.experiment.title}」</p>
              {confirmation('打开实验')}
            </>
          )}
          {view === 'library' && (
            <>
              <button className="choice" onClick={() => open('reset')}>
                <FlaskConical />
                <span>
                  <strong>自由实验</strong>
                  <small>从空烧杯开始，自己选择试剂和操作。</small>
                </span>
                <ChevronRight />
              </button>
              <h3>引导实验</h3>
              {guides.map(g => (
                <button
                  key={g.id}
                  className="choice"
                  onClick={() => {
                    setPending(g)
                    open('guide')
                  }}
                >
                  <BookOpen />
                  <span>
                    <strong>{g.title}</strong>
                    <small>
                      {g.steps.length} 步 · {g.purpose}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              <p className="hint">
                杯中现象为定性示意。选择测量指标后，右侧「定量计算」会给出当前状态的读数、模型状态与守恒账目。
              </p>
            </>
          )}
          {view === 'guide' && pending && 'steps' in pending && (
            <>
              <h3>{pending.title}</h3>
              <p>{pending.purpose}</p>
              <ol className="instructions">
                {pending.steps.map(step => (
                  <li key={step.label}>{step.label}</li>
                ))}
              </ol>
              <p>仅在虚拟环境中练习。引导会核对操作顺序，额外操作也会保留在记录里。</p>
              {confirmation('开始实验')}
            </>
          )}
          {view === 'reset' && (
            <>
              <p>清空容器、笔记和操作记录，重新开始自由实验。</p>
              {confirmation('确认重置')}
            </>
          )}
          {view === 'log' && (
            <>
              <p className="hint">{exp.title} · 最新操作在前</p>
              <History entries={exp.entries} expanded />
            </>
          )}
          {view === 'vessel' &&
            (Object.keys(vessels) as Vessel[]).map(id => (
              <button
                className="choice"
                key={id}
                disabled={vessels[id].capacityMl < state.volumeMl}
                onClick={() => chooseVessel(id)}
              >
                <Glassware vessel={id} volumeMl={0} mini />
                <span>
                  <strong>{vessels[id].name}</strong>
                  <small>
                    {vessels[id].capacityMl} mL {vessels[id].capacityMl < state.volumeMl && ' · 容量不足'}
                  </small>
                </span>
                {state.vessel === id && <Check />}
              </button>
            ))}
          {view === 'choose' && (
            <div className="choices">
              {reagents.map(r => (
                <button className="choice" key={r.id} onClick={() => pick(r.id)}>
                  <Bottle item={r} />
                  <span>
                    <strong>{r.name}</strong>
                    <small>{r.formula}</small>
                  </span>
                  {exp.selected === r.id && <Check />}
                </button>
              ))}
            </div>
          )}
          {view === 'help' && (
            <div className="help-copy">
              <h3>拖动加液</h3>
              <p>
                把左侧试剂瓶或操作台上的瓶子拖到容器上，看到高亮再松手。按「加入」或「滴加」栏里的用量与浓度执行一次。松在容器外或按
                Esc 即可取消。也可以点瓶子换试剂，再用下方按钮操作。
              </p>
              <h3>动手观察</h3>
              <p>
                在有液体的容器中按住划动即可搅拌。点击画面中的回转箭头可重播气泡或沉淀，重播不消耗试剂。首次进入预置 100
                mL 蒸馏水，点「重置」可从空杯开始。
              </p>
              <h3>杯中现象</h3>
              <p>
                杯中动画与定性现象是按已列明规则绘制的示意，只覆盖已登记的少量组合，包括氯化银、氢氧化铜、碳酸钙、硫酸钡沉淀，
                以及产气或中和等已审核现象；每条匹配结果显示净离子方程式和依据。动画不参与定量计算，也不表示真实反应速率。
              </p>
              <p>
                颜色深浅、气体体积和反应速率没有按实验数据定标，不能从动画推断。气泡仅在产气或重播时短暂出现；沉淀和产气的演示门槛为计量上限
                0.05 mmol，未达到时可继续累计。
              </p>
              <h3>定量计算与模型状态</h3>
              <p>
                右侧「定量计算」在每次操作后按当前条件重新计算。V1 加热结果只在温度相关数据覆盖范围（25
                °C）内给出平衡结果；其他目标温度、超界浓度、未登记组合或 PHREEQC
                内核失败会明确标为「超出模型范围」「未登记反应」或「计算失败」，不显示数值或旧读数，也不外推速率。
              </p>
              <p>
                结果区分已核验、估算与未登记反应：估算结果单独标注假设、限制与可信度。每个定量结果都带元素与净电荷守恒审计；核验不等于真实实验测量。pH、沉淀量和气体量来自模型输出；物质的量浓度不是当前输出量，选择该指标时只说明模型没有提供对应读数，不显示
                0 或猜测值。数据与来源中会说明每个模型的边界与未关闭事项。
              </p>
              <h3>记录用量</h3>
              <p>
                「滴加一滴」沿用当前试剂，用量为 0.01 至 0.1
                mL。「设定温度」只记录目标温度，不模拟传热；「测量」为实时读数选择指标，不模拟测量耗时或仪器误差。
              </p>
              <h3>数据与依据</h3>
              <p>
                顶部「数据与来源」或右侧观察栏的「查看试剂数据与来源」会打开只读数据中心：可核对 15
                种试剂的摩尔质量、适用条件、安全要点、直接核对日期与来源，并查看 11 项参考常数（含两处冲突备选）、15
                种试剂的元素/电荷记账审计、12
                条来源与许可，以及尚未关闭的边界。数据中心还会显示当前实验台结果的状态、模型边界与守恒审计；静态数据核验不等于教师复核或真实实验标定，尚未完成的事项会明确标注。
              </p>
              <h3>如何看数据</h3>
              <p>
                液位按加入体积之和绘制，浅青色标记液位，蓝色示意铜离子溶液或氢氧化铜沉淀。温度为目标设定，压力固定为 1
                bar。试剂瓶盖按类别着色。
              </p>
              <h3>实验记录</h3>
              <p>
                当前草稿在本浏览器自动保存。点击「保存实验」可另存一份记录及保存时的计算状态与模型版本；在「我的实验」中恢复后，界面会按当前模型重新计算并更新读数。清除网站数据会移除本机记录。
              </p>
              <h3>虚拟实验安全</h3>
              <p>
                所列试剂和操作仅供屏幕中的模拟与规则验收。每种试剂的安全摘要与注意事项可在右侧「定量计算」的安全提示及数据中心核对；这些摘要不替代真实实验室的风险评估，未对现实中的配伍作完整审核。请勿按模拟操作在现实中混合或加热试剂。
              </p>
            </div>
          )}
        </Dialog>
      )}
    </div>
  )
}

export default App
