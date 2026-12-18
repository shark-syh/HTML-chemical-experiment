import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent } from 'react'
import { addition, issue, type Action, type Addition, type Params, type State } from './lab.ts'
import type { Tool } from './catalog.ts'

type Gesture = {
  pointerId: number
  x: number
  y: number
  moved: boolean
  source: Element
  action: Addition | { kind: 'stir' }
}
export type BottlePreview = {
  action: Addition
  x: number
  y: number
  over: boolean
  problem: string | null
}

// SVG coordinates account for letterboxing, zoom, focus mode and phone cropping.
function overVessel(path: SVGPathElement | null, x: number, y: number) {
  const matrix = path?.getScreenCTM()
  if (!path || !matrix || !path.getClientRects().length) return false
  const point = new DOMPoint(x, y).matrixTransform(matrix.inverse())
  if (path.isPointInFill(point)) return true
  // Allow an approach from just above the lip, even on a narrow test tube.
  const rim = path.ownerSVGElement?.querySelector('.vessel-rim')?.getBoundingClientRect()
  return !!rim && y >= rim.top - 26 && y <= rim.bottom && x >= rim.left - 6 && x <= rim.right + 6
}

export function useBenchGestures(
  state: State,
  tool: Tool,
  params: Params,
  run: (action: Action) => void,
  report: (problem: string) => void
) {
  const target = useRef<SVGPathElement>(null)
  const pointer = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const [drag, setDrag] = useState<BottlePreview | null>(null)
  const [swing, setSwing] = useState<number | null>(null)

  function cancel() {
    pointer.current = null
    setDrag(null)
    setSwing(null)
  }
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && pointer.current) {
        event.preventDefault()
        suppressClick.current = true
        cancel()
      }
    }
    function interrupt() {
      if (pointer.current) {
        suppressClick.current = true
        cancel()
      }
    }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', interrupt)
    document.addEventListener('visibilitychange', interrupt)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', interrupt)
      document.removeEventListener('visibilitychange', interrupt)
    }
  }, [])

  function begin(action: Gesture['action'], event: ReactPointerEvent) {
    if (pointer.current || !event.isPrimary || event.button !== 0 || !target.current?.getClientRects().length) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointer.current = {
      pointerId: event.pointerId,
      source: event.currentTarget,
      action,
      x: event.clientX,
      y: event.clientY,
      moved: false
    }
  }
  function grab(id: string, event: ReactPointerEvent<HTMLButtonElement>) {
    begin(addition(tool === 'drop' ? 'drop' : 'pour', id, params), event)
  }
  function stir(event: ReactPointerEvent<SVGPathElement>) {
    if (state.volumeMl) begin({ kind: 'stir' }, event)
  }

  function move(event: ReactPointerEvent) {
    const origin = pointer.current
    if (!origin || origin.pointerId !== event.pointerId) return
    const { clientX: x, clientY: y } = event
    if (!origin.moved && Math.hypot(x - origin.x, y - origin.y) < 8) return
    origin.moved = true
    suppressClick.current = true
    const over = overVessel(target.current, x, y)
    if (origin.action.kind === 'stir') {
      const rect = target.current!.getBoundingClientRect()
      const offset = (2 * (x - rect.left)) / rect.width - 1
      setSwing(over ? Math.max(-1, Math.min(1, offset)) : null)
    } else {
      setDrag({ action: origin.action, x, y, over, problem: issue(origin.action, state) })
    }
  }
  function end(event: ReactPointerEvent) {
    const origin = pointer.current
    if (!origin || origin.pointerId !== event.pointerId) return
    cancel()
    if (!origin.moved) {
      // Mobile browsers can discard the compatibility click when the liquid
      // animation changes the page between a tap's down and up events.
      if (event.pointerType === 'touch' && origin.source instanceof HTMLButtonElement) {
        suppressClick.current = true
        origin.source.click()
      }
      return
    }
    if (!overVessel(target.current, event.clientX, event.clientY)) {
      report(origin.action.kind === 'stir' ? '已取消搅拌' : '已取消加液')
      return
    }
    run(origin.action)
  }
  function abort(event: ReactPointerEvent) {
    if (event.pointerId === pointer.current?.pointerId) {
      suppressClick.current = true
      cancel()
    }
  }

  return {
    target,
    grab,
    stir,
    drag,
    swing,
    handlers: {
      onPointerDownCapture: (event: ReactPointerEvent) => {
        if (event.isPrimary && !pointer.current) suppressClick.current = false
      },
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: abort,
      onLostPointerCapture: abort,
      onClickCapture: (event: MouseEvent) => {
        // Pointer capture dispatches a click on the source even after a drag.
        if (event.detail && suppressClick.current) {
          event.preventDefault()
          event.stopPropagation()
          suppressClick.current = false
        }
      }
    }
  }
}
