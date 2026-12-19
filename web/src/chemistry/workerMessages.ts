// 实验台计算 Worker 的消息契约（只含类型，不引入运行时）。
import type { CalculationRequest } from './types.ts'
import type { CalculationResult } from '../domain/contracts.ts'

export type ChemistryWorkerRequest = {
  readonly type: 'calculate'
  readonly id: number
  readonly request: CalculationRequest
}

export type ChemistryWorkerResponse =
  | { readonly type: 'result'; readonly id: number; readonly result: CalculationResult }
  | {
      readonly type: 'failure'
      readonly id: number
      readonly error: { readonly name: string; readonly message: string }
    }
