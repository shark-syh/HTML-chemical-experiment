import { fresh, validateExperiment, type Experiment } from './lab.ts'
import type { CalculationResult } from './domain/contracts.ts'

/** `calculation` 记录保存时的模型结果与版本；旧存档可没有此字段，恢复时总是按当前模型重新计算。 */
export type Snapshot = { at: number; experiment: Experiment; calculation?: CalculationResult | null }
const draftKey = 'chemistry.workbench.v1'
const savedKey = 'chemistry.notebook.v1'

export function loadDraft() {
  try {
    const stored = localStorage.getItem(draftKey)
    if (stored === null) return { experiment: fresh(true), readable: true }
    const restored: unknown = JSON.parse(stored)
    if (validateExperiment(restored)) return { experiment: restored, readable: true }
  } catch {
    /* Don't overwrite unreadable data. */
  }
  return { experiment: fresh(), readable: false }
}

export function saveDraft(experiment: Experiment) {
  try {
    localStorage.setItem(draftKey, JSON.stringify(experiment))
    return true
  } catch {
    return false
  }
}

export function listSnapshots(): Snapshot[] | null {
  try {
    const items = JSON.parse(localStorage.getItem(savedKey) ?? '[]')
    if (
      Array.isArray(items) &&
      items.every(
        item =>
          item &&
          Number.isSafeInteger(item.at) &&
          validateExperiment(item.experiment) &&
          (item.calculation === undefined || item.calculation === null || isStoredCalculation(item.calculation))
      )
    )
      return items
  } catch {
    /* Unavailable or corrupt storage. */
  }
  return null
}

function isStoredCalculation(value: unknown): value is CalculationResult {
  if (!value || typeof value !== 'object') return false
  const result = value as Partial<CalculationResult>
  return (
    typeof result.id === 'string' &&
    typeof result.status === 'string' &&
    typeof result.summary === 'string' &&
    result.model !== null &&
    typeof result.model === 'object' &&
    typeof result.model.boundaryId === 'string' &&
    typeof result.model.boundaryVersion === 'string'
  )
}

export function saveSnapshot(experiment: Experiment, calculation: CalculationResult | null = null) {
  const items = listSnapshots()
  if (!items) return false
  try {
    const snapshot: Snapshot = { experiment, at: Date.now() }
    if (calculation) snapshot.calculation = calculation
    localStorage.setItem(savedKey, JSON.stringify([snapshot, ...items]))
    return true
  } catch {
    return false
  }
}
