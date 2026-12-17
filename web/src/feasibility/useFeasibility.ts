import { useCallback, useEffect, useState } from 'react'
import type { EngineError, FeasibilitySnapshot, WorkerResponse } from './contracts.ts'

function initialSnapshot(): FeasibilitySnapshot {
  return {
    status: 'loading',
    info: null,
    results: [],
    errorSuite: null,
    wallMs: null,
    fatalError: null,
    userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
  }
}

interface PendingRun {
  benchmarksDone: boolean
  errorsDone: boolean
  elapsedMs: number
}

/**
 * 每次“运行全部验证”都新建一个 module Worker，从取资源、初始化 WASM 开始完整重跑。
 * 这样页面上的耗时与证据对应当前这次运行，而不是复用上一次的状态。
 */
export function useFeasibility(): { snapshot: FeasibilitySnapshot; isRunning: boolean; runAll: () => void } {
  const [epoch, setEpoch] = useState(0)
  const [snapshot, setSnapshot] = useState<FeasibilitySnapshot>(initialSnapshot)
  const runAll = useCallback(() => {
    // 重置发生在用户事件中，effect 只负责创建 Worker 与同步外部系统。
    setSnapshot(initialSnapshot())
    setEpoch((value) => value + 1)
  }, [])
  const isRunning = snapshot.status === 'loading' || snapshot.status === 'running'

  useEffect(() => {
    let cancelled = false

    let worker: Worker
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
      const fatalError: EngineError = {
        code: 'WORKER_ERROR',
        message: '浏览器无法创建 module Worker；试件未运行。',
        detail: error instanceof Error ? error.message : String(error),
      }
      setSnapshot({ ...initialSnapshot(), status: 'error', fatalError })
      return
    }

    let runId = 0
    let pending: PendingRun | null = null

    const handleMessage = (event: MessageEvent<WorkerResponse>) => {
      if (cancelled) return
      const message = event.data
      if (message.type === 'ready') {
        runId += 1
        pending = { benchmarksDone: false, errorsDone: false, elapsedMs: 0 }
        setSnapshot((previous) => ({ ...previous, status: 'running', info: message.info, fatalError: null }))
        worker.postMessage({ type: 'run-benchmarks', runId })
        worker.postMessage({ type: 'run-errors', runId })
        return
      }
      if (message.type === 'fatal') {
        setSnapshot((previous) => ({ ...previous, status: 'error', fatalError: message.error }))
        return
      }
      if (message.type === 'failed') {
        if (!pending || message.runId !== runId) return
        pending = null
        setSnapshot((previous) => ({ ...previous, status: 'error', fatalError: message.error }))
        return
      }
      if (message.type === 'benchmarks' || message.type === 'errors') {
        if (!pending || message.runId !== runId) return
        if (message.type === 'benchmarks') pending.benchmarksDone = true
        else pending.errorsDone = true
        pending.elapsedMs += message.wallMs
        const done = pending.benchmarksDone && pending.errorsDone
        const elapsed = Number(pending.elapsedMs.toFixed(3))
        setSnapshot((previous) => ({
          ...previous,
          results: message.type === 'benchmarks' ? message.results : previous.results,
          errorSuite: message.type === 'errors' ? message.suite : previous.errorSuite,
          status: done ? 'done' : previous.status,
          wallMs: done ? elapsed : previous.wallMs,
        }))
      }
    }

    const handleError = (event: ErrorEvent) => {
      if (cancelled) return
      setSnapshot((previous) => ({
        ...previous,
        status: 'error',
        fatalError: {
          code: 'WORKER_ERROR',
          message: 'PHREEQC Worker 启动失败或脚本异常；试件未完成运行。',
          detail: event.message || '浏览器未提供错误文本（可能是浏览器不支持 module Worker，或打包后的脚本路径失效）。',
        },
      }))
    }

    worker.addEventListener('message', handleMessage)
    worker.addEventListener('error', handleError)
    return () => {
      cancelled = true
      worker.removeEventListener('message', handleMessage)
      worker.removeEventListener('error', handleError)
      worker.terminate()
    }
  }, [epoch])

  return { snapshot, isRunning, runAll }
}
