import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, ClipboardList, FlaskConical, FolderOpen,
  History as HistoryIcon, Info, Library, Maximize2, Minimize2, Redo2, RotateCcw, Save, Undo2, X,
} from 'lucide-react'
import { reagents, vessels, type Vessel } from './catalog.ts'
import { describe, fresh, resumeParams, defaults, type Params, guides, issue, nextStep, stateOf, type Action, type Entry, type Experiment, type Guide } from './lab.ts'
import { listSnapshots, loadDraft, saveDraft, saveSnapshot, type Snapshot } from './storage.ts'
import { Bottle, Glassware, Scene } from './Glassware.tsx'
import { GuideBar, History, Inspector, Shelf } from './Panels.tsx'
import { Controls } from './Controls.tsx'
import './App.css'

const titles = {
  save: '保存实验', notebook: '我的实验', help: '使用说明', note: '添加笔记',
  log: '操作记录', library: '实验库', reset: '重置实验台', restore: '打开已保存的实验',
  choose: '选择试剂', vessel: '选择容器', guide: '开始引导实验',
}
type View = keyof typeof titles
type Pane = 'bench' | 'shelf' | 'inspector'

function Dialog({ view, close, children }: { view: View, close: () => void, children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog aria-labelledby="modal-title" ref={ref} onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="modal-frame">
      <header><h2 id="modal-title">{titles[view]}</h2>
        <button className="icon" onClick={close} aria-label="关闭"><X/></button>
      </header>
      <div className="modal-content">{children}</div>
    </div>
  </dialog>
}

function prepare(action: Action, exp: Experiment, params: Params): [Experiment, Params] {
  if (action.kind === 'pour' || action.kind === 'drop') {
    return [{ ...exp, tool: action.kind, selected: action.reagentId },
      { ...params, [action.kind]: String(action.volumeMl), concentration: String(action.molPerL ?? 0.1) }]
  }
  if (action.kind === 'measure') return [{...exp, tool: 'measure'}, {...params, measure: action.metric}]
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
  const [focus, setFocus] = useState(false)
  const [movement, setMovement] = useState({ kind: '', key: 0 })
  const [notice, setNotice] = useState('')
  const [formText, setFormText] = useState('')
  const [saveError, setSaveError] = useState(false)
  const [pending, setPending] = useState<Snapshot | Guide | null>(null)
  const [saved, setSaved] = useState<Snapshot[] | null>([])
  const timer = useRef<number | undefined>(undefined)
  const state = stateOf(exp)
  const vessel = vessels[state.vessel]
  const guide = guides.find(g => g.id === exp.guideId)
  function setExp(next: Experiment) {
    updateExperiment(next)
    if (initial.readable) setPersisted(saveDraft(next))
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!focus || view) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setFocus(false) }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [focus, view])

  function toast(message: string) {
    window.clearTimeout(timer.current)
    setNotice(message)
    timer.current = window.setTimeout(() => setNotice(''), 2200)
  }
  function open(next: View) {
    setNotice('')
    if (next === 'save') {setFormText(exp.title); setSaveError(false)}
    if (next === 'note') setFormText('')
    if (next === 'notebook') setSaved(listSnapshots())
    setView(next)
  }
  function close() { setView(null) }
  function pick(id: string) {
    setNotice('')
    setExp({...exp, selected: id, tool: exp.tool === 'drop' ? 'drop' : 'pour'})
    setPane('bench')
    setMovement({kind:'', key:0})
    close()
  }
  function run(action: Action) {
    const problem = issue(action, state)
    if (problem) { toast(problem); return }
    const entry = {...action, at: Date.now()}
    setExp({...exp, entries: [...exp.entries, entry]})
    setUndone([])
    setMovement(prev => ({kind: action.kind, key: prev.key+1}))
    toast(action.kind === 'note' ? '已添加笔记' : describe(entry))
    close()
  }
  function chooseVessel(id: Vessel) {
    if (state.vessel !== id) run({kind: 'vessel', vessel: id})
    setPane('bench')
    close()
  }
  function undo() {
    const last = exp.entries.at(-1)
    if (!last) return
    setUndone([...undone, last])
    setExp({...exp, entries: exp.entries.slice(0,-1)})
    setMovement({kind: '', key: 0})
    toast('已撤销上一步')
  }
  function redo() {
    const last = undone.at(-1)
    if (!last) return
    setUndone(undone.slice(0,-1))
    setExp({...exp, entries: [...exp.entries, last]})
    toast('已重做上一步')
  }
  function replace(next: Experiment, p: Params = resumeParams(next)) {
    setExp(next)
    setUndone([])
    setParams(p)
    setMovement({kind:'', key:0})
    setPane('bench')
    setMode('chemicals')
    setNotice('')
    setFocus(false)
    close()
  }
  function fillStep(g: Guide, start = false) {
    const target = start ? {...fresh(), guideId: g.id, title: g.title} : exp
    const step = g.steps[nextStep(g, target.entries)]
    if (!step) return
    const [next, p] = prepare(step.action, target, start ? defaults : params)
    setMovement({kind:'',key:0})
    if (start) replace(next, p)
    else {setExp(next); setParams(p); toast('已填入本步参数，请执行操作')}
  }
  function submitText() {
    if (!formText.trim()) return
    if (view === 'note') {run({kind:'note', text: formText.trim()}); return}
    const named = {...exp, title: formText.trim()}
    if (!saveSnapshot(named)) {setSaveError(true); return}
    setExp(named)
    toast('实验已保存到本机')
    close()
  }
  const confirmation = (label: string) => <>
    <p className="hint">当前草稿将被替换，已命名保存的实验会保留。</p>
    <div className="modal-buttons"><button className="secondary" onClick={close}>取消</button>
      <button className="primary" onClick={() => {
        if (view === 'reset') replace(fresh())
        if (view === 'restore' && pending && 'experiment' in pending) replace(pending.experiment)
        if (view === 'guide' && pending && 'steps' in pending) fillStep(pending, true)
      }}>{label}</button></div>
  </>

  return <div className={'app' + (focus ? ' focus-mode' : '')} data-pane={pane}>
    <header className="top">
      <div className="brand"><img src="/flask.svg" alt=""/>化学实验室</div>
      <nav aria-label="主导航">
        <button aria-current="page" onClick={() => {setPane('bench');setFocus(false)}}><FlaskConical/>实验台</button>
        <button onClick={() => open('library')}><BookOpen/>实验库</button>
        <button onClick={() => open('notebook')}><FolderOpen/>我的实验</button>
      </nav>
      <button className="icon help" aria-label="使用说明" onClick={() => open('help')}><CircleHelp/></button>
      <button className="primary save" onClick={() => open('save')} aria-label="保存实验"><Save/><span>保存实验</span></button>
    </header>
    <nav className="mobile-nav" aria-label="工作区">
      <button aria-pressed={pane==='shelf'} onClick={() => {setPane('shelf');setNotice('')}}><Library/>试剂与器材</button>
      <button aria-pressed={pane==='bench'} onClick={() => {setPane('bench');setNotice('')}}><FlaskConical/>操作台</button>
      <button aria-pressed={pane==='inspector'} onClick={() => {setPane('inspector');setNotice('')}}><ClipboardList/>观察与记录</button>
    </nav>
    {!persisted && <div role="alert" className="storage-warning">无法自动保存草稿，请检查浏览器本地存储。</div>}
    <div className="workspace">
      <Shelf experiment={exp} state={state} onPick={pick} onVessel={chooseVessel} mode={mode} setMode={setMode}/>
      <div className="sheet">
        <main>
          <div className="bench-header">
            <h1 title={exp.title}>{exp.title}</h1>
            <button className="icon" onClick={() => open('library')} aria-label="切换实验" title="切换实验"><ChevronDown/></button>
            <div className="actions">
              <button className="icon" aria-label="撤销" title="撤销" disabled={!exp.entries.length} onClick={undo}><Undo2/></button>
              <button className="icon" aria-label="重做" title="重做" disabled={!undone.length} onClick={redo}><Redo2/></button>
              <button className="reset" onClick={() => open('reset')}><RotateCcw/>重置</button>
            </div>
          </div>
          {guide && <GuideBar guide={guide} experiment={exp} onApply={() => fillStep(guide)} onEnd={() => setExp({...exp, guideId:null, title:'自由实验'})}/>}
          <section className="canvas" aria-label="实验台">
            <Scene vessel={state.vessel} volumeMl={state.volumeMl} tool={exp.tool} movement={movement}/>
            <div className="conditions"><span>{state.targetC} °C</span><i/>{exp.pressureBar} bar</div>
            <button className="icon expand" title={focus ? '退出专注' : '专注模式'} aria-label={focus ? '退出专注' : '专注模式'} onClick={() => {setPane('bench');setFocus(!focus)}}>
              {focus ? <Minimize2/> : <Maximize2/>}
            </button>
            <button className="container-picker" onClick={() => open('vessel')} aria-label="更换容器">
              {vessel.name}<span><span className="mobile-amount">{state.volumeMl} / </span>{vessel.capacityMl} mL</span><ChevronDown/>
            </button>
            <button className="schema" onClick={() => open('help')}><Info/>液位示意</button>
          </section>
          <Controls experiment={exp} state={state} params={params} setParams={setParams}
            onTool={tool => {setNotice('');setExp({...exp, tool});setMovement({kind:'',key:0})}} onChoose={() => open('choose')} onRun={run}/>
        </main>
        <Inspector experiment={exp} state={state} onNote={() => open('note')} onHistory={() => open('log')} onHelp={() => open('help')}/>
      </div>
    </div>
    <div role="status" className={'toast' + (notice ? ' shown' : '')}><Check/>{notice}</div>
    {view && <Dialog view={view} key={view} close={close}>
      {(view === 'save' || view === 'note') && <form onSubmit={e => {e.preventDefault();submitText()}}>
        {view === 'save' ? <>
          <label>实验名称<input maxLength={40} value={formText} onChange={e => setFormText(e.target.value)}/></label>
          <p className="hint">每次保存都会在本浏览器的「我的实验」中新增一份独立记录。</p>
          {saveError && <p role="alert" className="error">保存失败，请检查浏览器存储空间和权限。</p>}
        </> : <label>我的笔记<textarea rows={5} placeholder="记下你的观察、猜想或问题…" maxLength={500} value={formText} onChange={e => setFormText(e.target.value)}/></label>}
        <div className="modal-buttons"><button className="secondary" type="button" onClick={close}>取消</button>
          <button className="primary" disabled={!formText.trim()}>保存{view==='note' ? '笔记' : ''}</button></div>
      </form>}
      {view === 'notebook' && <>
        {!saved ? <p role="alert">无法读取本机存档。</p> : !saved.length ? <div className="empty"><FolderOpen/><p>本机还没有保存的实验</p>
          <button className="link" onClick={() => open('save')}>保存当前实验</button></div>
          : saved.map((snap,i) => <button className="choice" key={i} onClick={() => {setPending(snap);open('restore')}}>
            <HistoryIcon/><span><strong>{snap.experiment.title}</strong>
              <small>{new Date(snap.at).toLocaleString('zh-CN')} · {snap.experiment.entries.length} 条记录</small></span><ChevronRight/>
          </button>)}
      </>}
      {view === 'restore' && pending && 'experiment' in pending && <>
        <p>打开「{pending.experiment.title}」</p>
        {confirmation('打开实验')}
      </>}
      {view === 'library' && <>
        <button className="choice" onClick={() => open('reset')}><FlaskConical/><span><strong>自由实验</strong><small>从空烧杯开始，自己选择试剂和操作。</small></span><ChevronRight/></button>
        <h3>引导实验</h3>
        {guides.map(g => <button key={g.id} className="choice" onClick={() => {setPending(g);open('guide')}}>
          <BookOpen/><span><strong>{g.title}</strong><small>{g.steps.length} 步 · {g.purpose}</small></span><ChevronRight/></button>)}
        <p className="hint">仅供虚拟操作练习。反应现象与测量值暂不可用。</p>
      </>}
      {view === 'guide' && pending && 'steps' in pending && <>
        <h3>{pending.title}</h3><p>{pending.purpose}</p>
        <ol className="instructions">{pending.steps.map(step => <li key={step.label}>{step.label}</li>)}</ol>
        <p>仅在虚拟环境中练习。引导会核对操作顺序，额外操作也会保留在记录里。</p>
        {confirmation('开始实验')}
      </>}
      {view === 'reset' && <>
        <p>清空容器、笔记和操作记录，重新开始自由实验。</p>
        {confirmation('确认重置')}
      </>}
      {view === 'log' && <><p className="hint">{exp.title} · 最新操作在前</p><History entries={exp.entries} expanded/></>}
      {view === 'vessel' && (Object.keys(vessels) as Vessel[]).map(id =>
        <button className="choice" key={id} disabled={vessels[id].capacityMl < state.volumeMl} onClick={() => chooseVessel(id)}>
          <Glassware vessel={id} volumeMl={0} mini/>
          <span><strong>{vessels[id].name}</strong><small>{vessels[id].capacityMl} mL {vessels[id].capacityMl < state.volumeMl && ' · 容量不足'}</small></span>
          {state.vessel === id && <Check/>}
        </button>)}
      {view === 'choose' && <div className="choices">{reagents.map(r => <button className="choice" key={r.id} onClick={() => pick(r.id)}>
        <Bottle item={r}/><span><strong>{r.name}</strong><small>{r.formula}</small></span>{exp.selected===r.id && <Check/>}
      </button>)}</div>}
      {view === 'help' && <div className="help-copy">
        <h3>从哪里开始</h3><p>首次打开预置 100 mL 蒸馏水。选择试剂，调整浓度和体积，点击「加入试剂」。每次「滴加一滴」会按设定体积加入一滴。想从空杯开始，可点「重置」。</p>
        <h3>如何看数据</h3><p>液位按加入体积之和绘制，蓝色只用于标出液面。温度为目标设定，压力固定为 1 bar。试剂瓶盖按类别着色。</p>
        <p>化学计算尚未接入。pH、物种浓度、沉淀和气体量均无读数，操作记录不会判断反应结果。动画只表示操作。</p>
        <h3>实验记录</h3><p>当前草稿在本浏览器自动保存。点击「保存实验」可另存一份记录，在「我的实验」中恢复。清除网站数据会移除本机记录。</p>
        <h3>虚拟实验安全</h3><p>所列试剂和操作仅用于界面练习，未做实际配伍与风险审核。请勿据此在现实中混合或加热试剂。</p>
      </div>}
    </Dialog>}
  </div>
}

export default App
