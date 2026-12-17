/**
 * 阶段 1 化学数据注册表（单一入口）。
 *
 * 界面现有逻辑不直接依赖本注册表：web/src/catalog.ts 与 lab.ts 仍是当前可用
 * 实验台的数据来源；本注册表先作为可校验、可追溯的领域数据层，供后续接入。
 * 两者之间的对照与过渡计划见 docs/DATA_MODEL.md。
 */

import type { DomainRegistry } from '../contracts.ts'
import { benchmarks } from './benchmarks.ts'
import { modelBoundaries } from './boundaries.ts'
import { constants } from './constants.ts'
import { elements } from './elements.ts'
import { guidedExperiments } from './guides.ts'
import { reagents } from './reagents.ts'
import { sources } from './sources.ts'
import { species } from './species.ts'

export const registry: DomainRegistry = {
  sources,
  elements,
  species,
  reagents,
  constants,
  benchmarks,
  guides: guidedExperiments,
  boundaries: modelBoundaries
}

export { benchmarks, modelBoundaries, constants, elements, guidedExperiments, reagents, sources, species }
