import { fresh, validateExperiment, type Experiment } from './lab.ts'

export type Snapshot = { at: number; experiment: Experiment }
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
      items.every(item => item && Number.isSafeInteger(item.at) && validateExperiment(item.experiment))
    )
      return items
  } catch {
    /* Unavailable or corrupt storage. */
  }
  return null
}

export function saveSnapshot(experiment: Experiment) {
  const items = listSnapshots()
  if (!items) return false
  try {
    localStorage.setItem(savedKey, JSON.stringify([{ experiment, at: Date.now() }, ...items]))
    return true
  } catch {
    return false
  }
}
