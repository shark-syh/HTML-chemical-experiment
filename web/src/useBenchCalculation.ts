// 实验台定量计算 React Hook：把纯映射请求发送给 PHREEQC Worker，并只接受当前输入的响应。
// 计算期间不保留旧状态的结果（防止把上一个状态的数值误当作当前读数）；失败时不显示任何数值。
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CalculationResult } from './domain/contracts.ts'
import type { CalculationRequest } from './chemistry/types.ts'
import type { ChemistryWorkerRequest, ChemistryWorkerResponse } from './chemistry/workerMessages.ts'
import { benchCalculationRequest, benchRequestKey } from './benchModel.ts'
import type { Experiment } from './lab.ts'

export type BenchCalculation =
  | { readonly phase: 'idle' }
  | { readonly phase: 'pending'; readonly request: CalculationRequest }
  | { readonly phase: 'ready'; readonly request: CalculationRequest; readonly result: CalculationResult }
  | { readonly phase: 'error'; readonly request: CalculationRequest; readonly message: string }

export function useBenchCalculation(experiment: Experiment): BenchCalculation {
  const request = useMemo(() => benchCalculationRequest(experiment), [experiment])
  const key = benchRequestKey(request)
  const [calculation, setCalculation] = useState<BenchCalculation>({ phase: 'idle' })
  const workerRef = useRef<Worker | null>(null)
  // 脚本加载失败可能发生在还没有计算请求时；记住故障，下一次请求直接如实报错而不是一直等待。
  const workerFailureRef = useRef<string | null>(null)
  const activeRef = useRef<{ seq: number; id: number; key: string } | null>(null)
  const seqRef = useRef(0)
  const idRef = useRef(0)

  useEffect(() => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./chemistry/chemistryWorker.ts', import.meta.url), { type: 'module' })
    } catch {
      workerFailureRef.current = '计算 Worker 创建失败。'
      return
    }
    workerRef.current = worker
    const onMessage = (event: MessageEvent<ChemistryWorkerResponse>) => {
      const active = activeRef.current
      const data = event.data
      if (!active || !data || data.id !== active.id || active.seq !== seqRef.current) return
      const sent = JSON.parse(active.key) as CalculationRequest
      if (data.type === 'result') {
        setCalculation({ phase: 'ready', request: sent, result: data.result })
      } else {
        setCalculation({ phase: 'error', request: sent, message: `${data.error.name}: ${data.error.message}` })
      }
    }
    const onError = (event: ErrorEvent) => {
      const message = event.message ? `计算 Worker 错误：${event.message}` : '计算 Worker 加载失败或意外中止。'
      workerFailureRef.current = message
      const active = activeRef.current
      if (active && active.seq === seqRef.current) {
        activeRef.current = null
        setCalculation({ phase: 'error', request: JSON.parse(active.key) as CalculationRequest, message })
      }
    }
    const onMessageError = () => {
      const message = '计算 Worker 的消息无法读取。'
      workerFailureRef.current = message
      const active = activeRef.current
      if (active && active.seq === seqRef.current) {
        activeRef.current = null
        setCalculation({ phase: 'error', request: JSON.parse(active.key) as CalculationRequest, message })
      }
    }
    worker.addEventListener('message', onMessage)
    worker.addEventListener('error', onError)
    worker.addEventListener('messageerror', onMessageError)
    return () => {
      seqRef.current += 1
      activeRef.current = null
      worker.removeEventListener('message', onMessage)
      worker.removeEventListener('error', onError)
      worker.removeEventListener('messageerror', onMessageError)
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (key === null) {
      seqRef.current += 1
      activeRef.current = null
      setCalculation({ phase: 'idle' })
      return
    }
    const sent = JSON.parse(key) as CalculationRequest
    const worker = workerRef.current
    const seq = ++seqRef.current
    const id = ++idRef.current
    if (!worker || workerFailureRef.current !== null) {
      activeRef.current = null
      setCalculation({ phase: 'error', request: sent, message: workerFailureRef.current ?? '计算 Worker 不可用。' })
      return
    }
    activeRef.current = { seq, id, key }
    setCalculation({ phase: 'pending', request: sent })
    try {
      const message: ChemistryWorkerRequest = { type: 'calculate', id, request: sent }
      worker.postMessage(message)
    } catch (error) {
      if (seqRef.current === seq) {
        setCalculation({
          phase: 'error',
          request: sent,
          message: `发送计算请求失败：${error instanceof Error ? error.message : String(error)}`
        })
      }
    }
  }, [key])

  // 新输入触发的渲染会先于 effect 换掉旧状态；在渲染阶段就按当前请求过滤，
  // 避免一帧旧数值或旧错误被当成新状态显示。
  return useMemo<BenchCalculation>(() => {
    if (request === null) return { phase: 'idle' }
    if (calculation.phase === 'idle') return { phase: 'pending', request }
    if (calculation.phase === 'ready' || calculation.phase === 'error') {
      if (JSON.stringify(calculation.request) !== key) return { phase: 'pending', request }
    }
    return calculation
  }, [calculation, key, request])
}
