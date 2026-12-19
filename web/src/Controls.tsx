import { Beaker, ChevronDown, CircleAlert, Droplet, Flame, Minus, Pipette, Plus, ScanLine, Tornado } from 'lucide-react'
import { measures, reagent, tools, vessels, type Measure, type Tool } from './catalog.ts'
import { addition, issue, type Params, type Action, type Experiment, type State } from './lab.ts'

const icons = { pour: Beaker, drop: Pipette, stir: Tornado, heat: Flame, measure: ScanLine }
const labels = { pour: '加入试剂', drop: '滴加一滴', stir: '开始搅拌', heat: '设定温度', measure: '测量' }

function Numeric({
  label,
  value,
  unit,
  step,
  change,
  min,
  max
}: {
  label: string
  value: string
  unit: string
  step: number
  change: (value: string) => void
  min: number
  max: number
}) {
  function move(direction: number) {
    const next = Number(((Number(value) || 0) + direction * step).toFixed(3))
    change(String(Math.max(min, Math.min(max, next))))
  }
  return (
    <div className="field">
      <label htmlFor={label}>{label}</label>
      <div className="number">
        <button type="button" aria-label={'减少' + label} onClick={() => move(-1)} disabled={Number(value) <= min}>
          <Minus />
        </button>
        <input
          id={label}
          type="number"
          min={min}
          max={max}
          step="any"
          inputMode="decimal"
          value={value}
          onChange={event => change(event.target.value)}
        />
        <span>{unit}</span>
        <button type="button" aria-label={'增加' + label} onClick={() => move(1)} disabled={Number(value) >= max}>
          <Plus />
        </button>
      </div>
    </div>
  )
}

export function Controls({
  experiment,
  state,
  params,
  setParams,
  onTool,
  onChoose,
  onRun
}: {
  experiment: Experiment
  state: State
  params: Params
  setParams: (p: Params) => void
  onTool: (t: Tool) => void
  onChoose: () => void
  onRun: (action: Action) => void
}) {
  const { tool, selected } = experiment
  const item = reagent(selected)
  const water = selected === 'h2o'
  const drop = tool === 'drop'
  const adding = tool === 'pour' || drop
  const action: Action = adding
    ? addition(tool, selected, params)
    : tool === 'heat'
      ? { kind: 'heat', targetC: Number(params.heat) }
      : tool === 'measure'
        ? { kind: 'measure', metric: params.measure }
        : { kind: 'stir' }
  const error = issue(action, state)
  const RunIcon = adding ? (drop ? Droplet : Plus) : icons[tool]
  return (
    <section className="controls" aria-label="实验操作">
      <div className="tools" role="group" aria-label="操作工具">
        {(Object.keys(tools) as Tool[]).map(id => {
          const Icon = icons[id]
          return (
            <button key={id} aria-pressed={tool === id} onClick={() => onTool(id)}>
              <Icon />
              {tools[id]}
            </button>
          )
        })}
      </div>
      <form
        noValidate
        onSubmit={e => {
          e.preventDefault()
          if (!error) onRun(action)
        }}
      >
        <div className={'fields ' + tool}>
          {adding && (
            <>
              <div className="field choose">
                <span>当前试剂</span>
                <button className="picker" type="button" onClick={onChoose} aria-label="更换试剂">
                  <span className="swatch" style={{ background: item.cap }} />
                  {item.name}
                  <small>{item.formula}</small>
                  <ChevronDown />
                </button>
              </div>
              {!water && (
                <Numeric
                  label="浓度"
                  value={params.concentration}
                  unit="mol/L"
                  step={0.1}
                  min={0.001}
                  max={1}
                  change={v => setParams({ ...params, concentration: v })}
                />
              )}
              <Numeric
                label={drop ? '每滴体积' : '加入体积'}
                value={params[tool]}
                unit="mL"
                step={drop ? 0.01 : 1}
                min={0.01}
                max={drop ? 0.1 : 250}
                change={v => setParams({ ...params, [tool]: v })}
              />
            </>
          )}
          {tool === 'heat' && (
            <>
              <Numeric
                label="目标温度"
                value={params.heat}
                unit="°C"
                step={5}
                min={25}
                max={90}
                change={v => setParams({ ...params, heat: v })}
              />
              <div className="explain">
                记录目标温度。定量计算只支持 25 °C，其他目标温度会标为超出模型范围；不模拟传热或反应速率。
              </div>
            </>
          )}
          {tool === 'measure' && (
            <>
              <label className="field">
                测量项目
                <select
                  aria-label="测量项目"
                  value={params.measure}
                  onChange={e => setParams({ ...params, measure: e.target.value as Measure })}
                >
                  {measures.map(m => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <div className="explain">
                记录一次测量请求，指标读数由右侧「定量计算」按当前状态更新，不模拟测量时间或仪器误差。
              </div>
            </>
          )}
          {tool === 'stir' && (
            <div className="explain">
              <strong>
                {vessels[state.vessel].name} · {state.volumeMl} mL
              </strong>
              在容器中划动，或点击按钮搅拌。
            </div>
          )}
          <button className="primary run" disabled={!!error}>
            <RunIcon />
            {labels[tool]}
          </button>
        </div>
        {error && (
          <p role="alert" className="error">
            <CircleAlert />
            {error}
          </p>
        )}
      </form>
    </section>
  )
}
