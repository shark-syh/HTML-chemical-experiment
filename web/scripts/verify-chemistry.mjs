#!/usr/bin/env node
/**
 * 阶段 2「反应规则与可复现计算」独立核验（`npm run verify:chemistry`）。
 *
 * 与 `tests/chemistry.test.mjs` 互补：
 * - 用真实 PHREEQC WebAssembly 内核，经公开 API `calculate()` 端到端运行 9 条定量规则；
 * - 不信任结果自报的守恒结论：独立按规则输入复算加料前后的元素总量、按报告的各物种量
 *   重新加和验证物料闭合，并核对电荷合计在容差内；
 * - 用阶段 0 基准记录（registry.benchmarks）与阶段 0 证据 JSON 交叉核对基准 A 与基准 C
 *   的验收量（pH 绝对差 ≤ 0.10；物质的量相对差 ≤ 5%）；
 * - 核对状态标注：verified→computed/high，estimated→estimated/medium 且缺定量不确定度；
 * - 核对 no-reaction / outside-model / invalid-input 不调用内核且不给出数值；
 * - 核对相同输入重复计算的确定性（除诊断计时行外完全一致）。
 *
 * 规则层可复现的基准：A（0.010 mol NH₄Cl → hydrolysis-nh4cl）与 C（0.100 mol NaHCO₃ +
 * 0.100 mol HCl → gas-hcl-nahco3）。基准 B 的介质含 Na₂SO₄，未登记为试剂，规则层不复现，
 * 只在阶段 0 内核层验证（见 docs/CALCULATION_MODEL.md）。
 *
 * 用法：node scripts/verify-chemistry.mjs [--json <输出文件>]
 * 退出码：全部通过为 0；任一检查失败为 1。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPhreeqcKernel } from '../tests/helpers/phreeqc-kernel.mjs'
import {
  BOUNDARY_ID,
  BOUNDARY_VERSION,
  CONSERVATION_TOLERANCE_MOL,
  DATA_VERSION,
  ENGINE,
  ENGINE_VERSION,
  PH_TOLERANCE,
  calculate,
  explicitOutsideCombinations,
  inertPairs,
  nonReactingSingles,
  reactionRules,
  stage2Registry
} from '../src/chemistry/index.ts'
import { benchmarks } from '../src/domain/data/benchmarks.ts'
import { validateCalculationResult, validateRegistry } from '../src/domain/validate.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const WEB_ROOT = resolve(HERE, '..')
const REPO_ROOT = resolve(WEB_ROOT, '..')
const STAGE0_EVIDENCE = resolve(REPO_ROOT, 'docs/evidence/feasibility-browser-evidence.json')
const CREATED_AT = '2026-12-18T00:00:00.000Z'

// ---------------------------------------------------------------------------
// 断言与记录
// ---------------------------------------------------------------------------

const checks = []
let currentSection = ''

function section(title) {
  currentSection = title
  console.log(`\n== ${title} ==`)
}

function check(id, label, condition, detail = '') {
  const pass = Boolean(condition)
  checks.push({ id: `${currentSection.split('.')[0]}.${id}`, label, pass, detail })
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${label}${detail ? ` — ${detail}` : ''}`)
  return pass
}

const fmt = (value, digits = 6) => (typeof value === 'number' ? value.toPrecision(digits) : String(value))

// ---------------------------------------------------------------------------
// 独立复算工具（不复用 validate.ts 的守恒函数）
// ---------------------------------------------------------------------------

/** 元素的物质的量（mol）：只处理本套规则用到的非 H/O 元素。 */
function elementBefore(additions, element) {
  const source = {
    hcl: { Cl: 1 },
    naoh: { Na: 1 },
    koh: { K: 1 },
    nh4cl: { N: 1, Cl: 1 },
    h2so4: { S: 1 },
    bacl2: { Ba: 1, Cl: 2 },
    cacl2: { Ca: 1, Cl: 2 },
    na2co3: { Na: 2, C: 1 },
    nahco3: { Na: 1, C: 1 }
  }
  let total = 0
  for (const [reagentId, amount] of additions) {
    total += (source[reagentId]?.[element] ?? 0) * amount
  }
  return total
}

/** 物质的量（mol）结果值。 */
function amount(result, id) {
  return result.quantities.find(quantity => quantity.id === id).value.value
}

/** 物质的量相对误差（以期望值为分母；期望为 0 时用绝对差）。 */
function relativeError(actual, expected) {
  return expected === 0 ? Math.abs(actual) : Math.abs(actual - expected) / Math.abs(expected)
}

// 每条规则的标准输入（mol）、独立复算的加料前元素总量、以及回归锚点（25 °C、1 bar、1 kg 水）。
const CASES = [
  {
    ruleId: 'neutralization-hcl-naoh',
    additions: [
      ['hcl', 0.1],
      ['naoh', 0.05]
    ],
    before: { Na: 0.05, Cl: 0.1 },
    totals: { 'Cl-(aq)': 0.1, 'H+(aq)': 0.1, 'Na+(aq)': 0.05, 'OH-(aq)': 0.05 },
    anchors: {
      ph: 1.39261438273048,
      'excess-strong-acid': 0.05,
      'h-plus-aq': 0.049037988607313066
    },
    closure: result => [['强酸过量 = 投料 HCl − 投料 NaOH', amount(result, 'excess-strong-acid'), 0.1 - 0.05]]
  },
  {
    ruleId: 'neutralization-hcl-koh',
    additions: [
      ['hcl', 0.05],
      ['koh', 0.05]
    ],
    before: { K: 0.05, Cl: 0.05 },
    totals: { 'Cl-(aq)': 0.05, 'H+(aq)': 0.05, 'K+(aq)': 0.05, 'OH-(aq)': 0.05 },
    anchors: {
      ph: 6.989175071142759,
      'h-plus-aq': 1.2008323749974583e-7,
      'oh-minus-aq': 1.2145253104185628e-7
    },
    closure: result => [
      ['等当点剩余强酸 = 0', amount(result, 'excess-strong-acid'), 0],
      ['等当点剩余强碱 = 0', amount(result, 'excess-strong-base'), 0]
    ]
  },
  {
    ruleId: 'neutralization-nh4cl-naoh',
    additions: [
      ['nh4cl', 0.1],
      ['naoh', 0.05]
    ],
    before: { N: 0.1, Na: 0.05, Cl: 0.1 },
    totals: { 'Cl-(aq)': 0.1, 'Na+(aq)': 0.05, 'NH4+(aq)': 0.1, 'OH-(aq)': 0.05 },
    anchors: {
      ph: 9.381719398684005,
      'ammonium-aq': 0.050031871706078826,
      'ammonia-aq': 0.04996812882340966,
      'hydroxide-aq': 0.00003187221929429934
    },
    closure: result => [
      ['N 闭合：n(NH₄⁺) + n(NH₃) = 0.10', amount(result, 'ammonium-aq') + amount(result, 'ammonia-aq'), 0.1],
      ['消耗的 NH₄⁺ = 初投 0.10 − 剩余 NH₄⁺', amount(result, 'ammonium-consumed'), 0.1 - amount(result, 'ammonium-aq')]
    ]
  },
  {
    ruleId: 'gas-hcl-na2co3',
    additions: [
      ['hcl', 0.2],
      ['na2co3', 0.1]
    ],
    before: { C: 0.1, Na: 0.2, Cl: 0.2 },
    totals: { 'Cl-(aq)': 0.2, 'CO3-2(aq)': 0.1, 'H+(aq)': 0.2, 'Na+(aq)': 0.2 },
    anchors: {
      ph: 3.8222767798507653,
      'co2-gas': 0.05555612919305479,
      'co2-aq': 0.04417628059892471,
      'bicarbonate-aq': 0.00017902231837087627
    },
    closure: result => [
      [
        'C 闭合：气相 CO₂ + 溶解 CO₂ + HCO₃⁻ + CO₃²⁻ = 0.10',
        amount(result, 'co2-gas') +
          amount(result, 'co2-aq') +
          amount(result, 'bicarbonate-aq') +
          amount(result, 'carbonate-aq'),
        0.1,
        0.005 * 0.1
      ]
    ]
  },
  {
    ruleId: 'gas-hcl-nahco3',
    additions: [
      ['hcl', 0.1],
      ['nahco3', 0.1]
    ],
    before: { C: 0.1, Na: 0.1, Cl: 0.1 },
    totals: { 'Cl-(aq)': 0.1, 'H+(aq)': 0.1, 'HCO3-(aq)': 0.1, 'Na+(aq)': 0.1 },
    anchors: {
      ph: 3.8323423716377634,
      'co2-gas': 0.055185909742238325,
      'co2-aq': 0.044558883357164625,
      'bicarbonate-aq': 0.00017288491903730388
    },
    closure: result => [
      [
        'C 闭合：气相 CO₂ + 溶解 CO₂ + HCO₃⁻ + CO₃²⁻ = 0.10',
        amount(result, 'co2-gas') +
          amount(result, 'co2-aq') +
          amount(result, 'bicarbonate-aq') +
          amount(result, 'carbonate-aq'),
        0.1,
        0.005 * 0.1
      ],
      [
        '气相占 CO₂ 总量（气+溶）分数 ≈ 0.553（顶空 1.000 L）',
        amount(result, 'co2-gas') / (amount(result, 'co2-gas') + amount(result, 'co2-aq')),
        0.553,
        0.003
      ]
    ]
  },
  {
    ruleId: 'precipitation-bacl2-h2so4',
    additions: [
      ['bacl2', 0.1],
      ['h2so4', 0.1]
    ],
    before: { Ba: 0.1, S: 0.1, Cl: 0.2 },
    totals: { 'Ba2+(aq)': 0.1, 'Cl-(aq)': 0.2, 'H+(aq)': 0.2, 'SO4-2(aq)': 0.1 },
    anchors: {
      ph: 0.8102968146379944,
      'barium-sulfate-solid': 0.0998919175025042,
      'barium-aq': 0.00010808249829303388,
      'sulfate-aq': 0.000015541383430402218,
      'bisulfate-aq': 0.00009247244805695974
    },
    closure: result => [
      [
        'Ba 闭合：n(BaSO₄(s)) + 水相总 Ba = 0.10',
        amount(result, 'barium-sulfate-solid') + amount(result, 'barium-aq'),
        0.1
      ],
      [
        'S 闭合：n(BaSO₄(s)) + n(SO₄²⁻) + n(HSO₄⁻) = 0.10',
        amount(result, 'barium-sulfate-solid') + amount(result, 'sulfate-aq') + amount(result, 'bisulfate-aq'),
        0.1
      ],
      ['H 账：强酸第二步电离使 n(H⁺) 接近 2×0.10', amount(result, 'hydrogen-aq'), 0.2, 0.02]
    ]
  },
  {
    ruleId: 'hydrolysis-nh4cl',
    additions: [['nh4cl', 0.01]],
    before: { N: 0.01, Cl: 0.01 },
    totals: { 'Cl-(aq)': 0.01, 'NH4+(aq)': 0.01 },
    anchors: {
      ph: 5.666039710411841,
      'ammonium-aq': 0.009997636336001646,
      'ammonia-aq': 0.000002363663998375262,
      'hydrogen-aq': 0.0000023622451400794376,
      'hydrolyzed-fraction': 0.00023636639983752619
    },
    closure: result => [
      ['N 闭合：n(NH₄⁺) + n(NH₃) = 0.01', amount(result, 'ammonium-aq') + amount(result, 'ammonia-aq'), 0.01],
      ['水解分数 = n(NH₃)/0.01', amount(result, 'hydrolyzed-fraction'), amount(result, 'ammonia-aq') / 0.01, 1e-12],
      ['生成的 H⁺ ≈ NH₃（水的自电离可忽略）', amount(result, 'hydrogen-aq'), amount(result, 'ammonia-aq'), 1e-7]
    ]
  },
  {
    ruleId: 'precipitation-cacl2-na2co3',
    additions: [
      ['cacl2', 0.1],
      ['na2co3', 0.1]
    ],
    before: { C: 0.1, Na: 0.2, Cl: 0.2, Ca: 0.1 },
    totals: { 'Ca2+(aq)': 0.1, 'Cl-(aq)': 0.2, 'CO3-2(aq)': 0.1, 'Na+(aq)': 0.2 },
    anchors: {
      ph: 9.968777950625748,
      'calcium-carbonate-solid': 0.09973408278363735,
      'calcium-aq': 0.0002659172531808402
    },
    closure: result => [
      [
        'Ca 闭合：n(CaCO₃(s)) + 水相总 Ca = 0.10',
        amount(result, 'calcium-carbonate-solid') + amount(result, 'calcium-aq'),
        0.1
      ],
      [
        'C 闭合：n(CaCO₃(s)) + 溶解无机碳 = 0.10',
        amount(result, 'calcium-carbonate-solid') +
          amount(result, 'carbonate-aq') +
          amount(result, 'bicarbonate-aq') +
          amount(result, 'co2-aq'),
        0.1,
        0.005 * 0.1
      ]
    ]
  },
  {
    ruleId: 'hydrolysis-na2co3',
    additions: [['na2co3', 0.1]],
    before: { C: 0.1, Na: 0.2 },
    totals: { 'CO3-2(aq)': 0.1, 'Na+(aq)': 0.2 },
    anchors: {
      ph: 11.374631713396976,
      'carbonate-aq': 0.09646512669785581,
      'bicarbonate-aq': 0.0032726297222346965,
      'hydroxide-aq': 0.0035348948648356946,
      'co2-aq': 2.1557218647934365e-8
    },
    closure: result => [
      [
        'C 闭合：n(CO₃²⁻) + n(HCO₃⁻) + n(CO₂(aq)) = 0.10',
        amount(result, 'carbonate-aq') + amount(result, 'bicarbonate-aq') + amount(result, 'co2-aq'),
        0.1,
        0.005 * 0.1
      ],
      [
        '已质子化分数 = (n(HCO₃⁻)+n(CO₂(aq)))/0.10',
        amount(result, 'hydrolyzed-fraction'),
        (amount(result, 'bicarbonate-aq') + amount(result, 'co2-aq')) / 0.1,
        1e-12
      ]
    ]
  }
]

const makeRequest = (additions, extra = {}) => ({
  experimentId: 'stage2-verify',
  createdAt: CREATED_AT,
  additions: additions.map(([reagentId, value]) => ({ reagentId, amount: { value, unit: 'mol' } })),
  ...extra
})

const THROWING_KERNEL = {
  async run() {
    throw new Error('verify:chemistry 的该分支不应调用平衡内核')
  }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

const kernel = await createPhreeqcKernel()
const startedAt = new Date()

// --- 1. 注册表与规则表闸门 ---------------------------------------------------
section('1. 注册表、规则表与模型边界（不调用内核）')
{
  const issues = validateRegistry(stage2Registry)
  check('1.01', 'validateRegistry(stage2Registry) 0 问题', issues.length === 0, `${issues.length} 项`)

  const counts = {
    reagents: stage2Registry.reagents.length,
    sources: stage2Registry.sources.length,
    species: stage2Registry.species.length,
    constants: stage2Registry.constants.length,
    guides: stage2Registry.guides.length,
    boundaries: stage2Registry.boundaries.length
  }
  check(
    '1.02',
    '注册表规模：15 试剂 / 12 来源 / 24 物种 / 11 常数 / 19 引导 / 4 边界',
    counts.reagents === 15 &&
      counts.sources === 12 &&
      counts.species === 24 &&
      counts.constants === 11 &&
      counts.guides === 19 &&
      counts.boundaries === 4,
    JSON.stringify(counts)
  )
  check(
    '1.03',
    '规则表 9 条，且 id 唯一',
    reactionRules.length === 9 && new Set(reactionRules.map(r => r.id)).size === 9
  )
  const verified = reactionRules.filter(r => r.status === 'verified').map(r => r.id)
  const estimated = reactionRules.filter(r => r.status === 'estimated').map(r => r.id)
  check(
    '1.04',
    '状态分类固定：7 条 verified + 2 条 estimated（估算不冒充已核验）',
    verified.length === 7 &&
      estimated.length === 2 &&
      estimated.join(',') === 'precipitation-cacl2-na2co3,hydrolysis-na2co3',
    `verified=${verified.length}, estimated=${estimated.join('/')}`
  )
  check(
    '1.05',
    '所有规则反应物均已在注册表登记、非 h2o、且无重复试剂组合',
    reactionRules.every(rule => {
      const registered = rule.reactants.every(
        id => stage2Registry.reagents.some(reagent => reagent.id === id) && id !== 'h2o'
      )
      const key = [...rule.reactants].sort().join('+')
      return registered && reactionRules.filter(other => [...other.reactants].sort().join('+') === key).length === 1
    })
  )
  const equilibrium = stage2Registry.boundaries.find(boundary => boundary.id === BOUNDARY_ID)
  check(
    '1.06',
    '平衡边界存在、quantitativePrediction=true、版本/引擎/数据版本与常量一致',
    Boolean(equilibrium) &&
      equilibrium.quantitativePrediction === true &&
      equilibrium.version === BOUNDARY_VERSION &&
      equilibrium.stage.includes('阶段 3 接入实验台') &&
      equilibrium.stage.includes('科学数值、假设与边界不变'),
    `${BOUNDARY_ID}@${BOUNDARY_VERSION}`
  )
  const families = new Set(equilibrium?.supportedReactionFamilies ?? [])
  check(
    '1.07',
    '9 条规则的 family 全部落在平衡边界 supportedReactionFamilies 内（4 个族）',
    families.size === 4 && reactionRules.every(rule => families.has(rule.family)),
    [...families].join('/')
  )
  check(
    '1.08',
    '平衡边界只接入三条引导终点（acid-base、gas、precipitation），其余引导仍不标为可定量预测',
    Array.isArray(equilibrium?.supportedGuides) &&
      equilibrium.supportedGuides.length === 3 &&
      equilibrium.supportedGuides.join(',') === 'acid-base,gas,precipitation'
  )
  const qualitative = stage2Registry.boundaries.find(boundary => boundary.id === 'v1-qualitative-bench')
  check(
    '1.09',
    'v1-qualitative-bench 仍只支持 5 条已交付定性引导，未把阶段 2 规则接入引导',
    qualitative?.supportedGuides?.length === 5 &&
      qualitative.supportedGuides.join(',') === 'dilution,acid-base,precipitation,copper,gas'
  )
  check(
    '1.10',
    '规则引用的来源 id 均已登记，且规则带 assumptions/limitations/citations',
    reactionRules.every(
      rule =>
        rule.citations.length > 0 &&
        rule.citations.every(c => stage2Registry.sources.some(source => source.id === c.sourceId)) &&
        rule.assumptions.length > 0 &&
        rule.limitations.length > 0
    )
  )
  check(
    '1.11',
    'no-reaction 显式登记：10 个单一溶质 + 12 个惰性组合，且不与定量规则重叠',
    nonReactingSingles.length === 10 &&
      inertPairs.length === 12 &&
      nonReactingSingles.every(entry => entry.reagentId !== 'h2o') &&
      inertPairs.every(pair => {
        const key = [...pair.reactantIds].sort().join('+')
        return !reactionRules.some(rule => [...rule.reactants].sort().join('+') === key)
      })
  )
  check(
    '1.12',
    'outside-model 显式登记 9 个组合，且不与定量规则重叠',
    explicitOutsideCombinations.length === 9 &&
      explicitOutsideCombinations.every(entry => {
        const key = [...(entry.reactants ?? entry.reactantIds ?? [])].sort().join('+')
        return key !== '' && !reactionRules.some(rule => [...rule.reactants].sort().join('+') === key)
      })
  )
  check(
    '1.13',
    '基准记录仍为 stage0-kernel-passed，边界未把基准当成引导实验',
    benchmarks.length === 3 &&
      benchmarks.every(bench => bench.validation.status === 'stage0-kernel-passed') &&
      reactionRules.every(rule => rule.id !== 'benchmark')
  )
}

// --- 2. 规则规则端到端 -------------------------------------------------------
section('2. 9 条定量规则：真实内核端到端、状态、守恒复算与回归锚点')
const results = new Map()
for (const testCase of CASES) {
  const result = await calculate(makeRequest(testCase.additions), kernel)
  results.set(testCase.ruleId, result)
  const rule = reactionRules.find(item => item.id === testCase.ruleId)
  const issues = validateCalculationResult(result)
  const expectedEvidence = rule.status === 'verified' ? 'computed' : 'estimated'
  const expectedConfidence = rule.status === 'verified' ? 'high' : 'medium'
  console.log(`\n-- ${testCase.ruleId} [${result.status}] --`)

  check(
    `${testCase.ruleId}:status`,
    'status / confidence 与规则一致',
    result.status === rule.status && result.confidence === expectedConfidence,
    `${result.status}/${result.confidence}`
  )
  check(
    `${testCase.ruleId}:model`,
    'model 上下文 = 平衡边界 + 真实内核版本 + 数据版本 0.7.0',
    result.model.boundaryId === BOUNDARY_ID &&
      result.model.boundaryVersion === BOUNDARY_VERSION &&
      result.model.engine === ENGINE &&
      result.model.engineVersion === ENGINE_VERSION &&
      result.model.dataVersion === DATA_VERSION,
    JSON.stringify(result.model)
  )
  check(
    `${testCase.ruleId}:conditions`,
    '条件记录完整：298.15 K、1 bar、1 kg 水；conditions.totals = 各试剂化学式计量 × 投料量',
    result.conditions.temperature.value === 298.15 &&
      result.conditions.temperature.unit === 'K' &&
      result.conditions.pressure.value === 1 &&
      result.conditions.pressure.unit === 'bar' &&
      result.conditions.waterMass.value === 1 &&
      result.conditions.waterMass.unit === 'kg' &&
      (() => {
        const actual = Object.fromEntries(result.conditions.totals.map(item => [item.speciesId, item.amount.value]))
        const keys = Object.keys(testCase.totals)
        return (
          result.conditions.totals.every(item => item.amount.unit === 'mol') &&
          keys.length === Object.keys(actual).length &&
          keys.every(key => Math.abs((actual[key] ?? NaN) - testCase.totals[key]) <= 1e-12)
        )
      })(),
    `T=${result.conditions.temperature.value} K, P=${result.conditions.pressure.value} bar`
  )
  check(
    `${testCase.ruleId}:quantities`,
    `结果量证据类型=${expectedEvidence}、单位一致、依据/来源齐备、pH 不确定度标注正确`,
    result.quantities.length >= 5 &&
      result.quantities.every(
        quantity =>
          quantity.value !== null &&
          Number.isFinite(quantity.value.value) &&
          quantity.unit === quantity.value.unit &&
          quantity.evidence === expectedEvidence &&
          quantity.basis.length > 0 &&
          quantity.citations.length > 0 &&
          quantity.citations.every(c => stage2Registry.sources.some(source => source.id === c.sourceId))
      ) &&
      result.quantities
        .filter(quantity => quantity.id === 'ph')
        .every(quantity =>
          rule.status === 'verified'
            ? quantity.uncertainty.kind === 'tolerance' &&
              quantity.uncertainty.tolerance.value === PH_TOLERANCE &&
              quantity.uncertainty.tolerance.unit === '1'
            : quantity.uncertainty.kind === 'not-quantified' && quantity.uncertainty.note.includes('估算')
        )
  )
  check(
    `${testCase.ruleId}:contract`,
    'validateCalculationResult(result) 0 问题',
    issues.length === 0,
    issues.map(issue => `${issue.path} ${issue.message}`).join(' | ') || '0 项'
  )

  // 独立守恒复算：加料前元素总量按化学式手算；加料后必须与报告值一致，且加料前后差在容差内。
  const audited = Object.fromEntries(result.conservation.elements.map(entry => [entry.element, entry]))
  const expectedElements = Object.keys(testCase.before).sort()
  const reportedElements = Object.keys(audited).sort()
  const beforeOk =
    expectedElements.join(',') === reportedElements.join(',') &&
    expectedElements.every(
      element => Math.abs(audited[element].before.value - elementBefore(testCase.additions, element)) <= 1e-12
    )
  const afterOk = expectedElements.every(element => {
    const entry = audited[element]
    return (
      Math.abs(entry.after.value - entry.before.value) <= CONSERVATION_TOLERANCE_MOL + 1e-15 &&
      entry.passes === true &&
      entry.tolerance.value === CONSERVATION_TOLERANCE_MOL
    )
  })
  check(
    `${testCase.ruleId}:element-audit`,
    '元素账独立复算：加料前总量 = 化学式计量 × 投料量；加料后与加料前之差 ≤ 1e-7 mol',
    beforeOk && afterOk && result.conservation.passes === true,
    expectedElements
      .map(element => `${element}:${fmt(audited[element]?.before?.value)}→${fmt(audited[element]?.after?.value)}`)
      .join(' ')
  )
  check(
    `${testCase.ruleId}:charge-audit`,
    '电荷账：所有登记试剂净电荷为 0，平衡后 |Σ n·z| ≤ 1e-7 mol',
    Math.abs(result.conservation.charge.before.value) <= 1e-12 &&
      Math.abs(result.conservation.charge.after.value) <= CONSERVATION_TOLERANCE_MOL + 1e-15 &&
      result.conservation.charge.passes === true
  )

  // 独立物料闭合：按结果里报告的物种量重新加和（容差默认 3×1e-7 mol）。含碳酸根体系里
  // 未单列的 NaHCO₃/NaCO₃⁻/CaHCO₃⁺ 等络合物会占少量碳，因此碳加和允许 ≤ 0.5% 的差值；
  // 该残差本身也是“只报告自由离子与指定固相/气相”的诚实边界，不能把模型说成逐物种全闭。
  const closureChecks = testCase.closure(result)
  const closureOk = closureChecks.every(([, actual, expected, tolerance]) => {
    const limit = tolerance ?? 3 * CONSERVATION_TOLERANCE_MOL
    return Math.abs(actual - expected) <= limit
  })
  check(
    `${testCase.ruleId}:closure`,
    '物种量独立加和闭合（按规则报告的各物种重新加和；络合物残差 ≤ 0.5%）',
    closureOk,
    closureChecks.map(([label, actual, expected]) => `${label}: ${fmt(actual, 8)} vs ${fmt(expected, 8)}`).join('；')
  )

  // 回归锚点：固定 25 °C / 1 bar，值与阶段 2 定稿锚点一致（容差 1e-6 相对 / pH 1e-6 绝对）。
  const anchorIssues = []
  for (const [id, expected] of Object.entries(testCase.anchors)) {
    const actual = id === 'ph' ? amount(result, 'ph') : amount(result, id)
    const tolerance = id === 'ph' || expected === 0 ? 1e-6 : Math.abs(expected) * 1e-6
    if (Math.abs(actual - expected) > tolerance) anchorIssues.push(`${id}: ${actual} vs ${expected}`)
  }
  check(
    `${testCase.ruleId}:anchors`,
    `回归锚点（${Object.keys(testCase.anchors).length} 项）在 1e-6 内复现`,
    anchorIssues.length === 0,
    anchorIssues.join(' | ') || '全部一致'
  )
}

check(
  '2.99',
  '9 条规则均可由 calculate() 端到端返回，且覆盖全部定量规则（无漏测）',
  results.size === 9 && reactionRules.every(rule => results.has(rule.id))
)

// --- 3. 阶段 0 基准对照 ------------------------------------------------------
section('3. 基准 A / C 对照（阶段 0 参考模型与浏览器内证实测；pH ≤ 0.10，物质的量相对 ≤ 5%）')
{
  const byId = Object.fromEntries(benchmarks.map(bench => [bench.id, bench]))
  const measuredOf = bench => Object.fromEntries(bench.validation.measured.map(item => [item.id, item.value.value]))

  // 基准 A：0.010 mol NH₄Cl / 1 kg 水 → hydrolysis-nh4cl。
  const benchA = byId['acid-base']
  const refA = benchA.reference
  const measuredA = measuredOf(benchA)
  const resultA = results.get('hydrolysis-nh4cl')
  check(
    '3.01',
    '基准 A：规则输入与基准一致（0.010 mol NH₄Cl / 1 kg 水 / 25 °C / 1 bar）',
    resultA.conditions.waterMass.value === 1 &&
      resultA.conditions.temperature.value === 298.15 &&
      resultA.conditions.pressure.value === 1 &&
      amount(resultA, 'ammonium-aq') + amount(resultA, 'ammonia-aq') > 0.0099
  )
  const aPhRef = Math.abs(amount(resultA, 'ph') - refA.ph.value.value)
  check(
    '3.02',
    '基准 A：pH 与阶段 0 参考模型之差 ≤ 0.10（参考为独立理想近似，不是内核反推）',
    aPhRef <= PH_TOLERANCE,
    `|ΔpH|=${fmt(aPhRef)} (ref ${fmt(refA.ph.value.value, 9)}, 规则 ${fmt(amount(resultA, 'ph'), 9)})`
  )
  const aPhMeasured = Math.abs(amount(resultA, 'ph') - measuredA.ph)
  check(
    '3.03',
    '基准 A：pH 与阶段 0 浏览器内证实测之差 ≤ 1e-5 pH',
    aPhMeasured <= 1e-5,
    `|ΔpH|=${fmt(aPhMeasured)} (实测 ${fmt(measuredA.ph, 9)})`
  )
  const aRefAmounts = Object.fromEntries(refA.amounts.map(item => [item.id, item.value.value]))
  const aAmountChecks = [
    ['ammonium-aq', 'ammonium', 'ammonium-aq', measuredA.ammonium],
    ['ammonia-aq', 'ammonia', 'ammonia-aq', measuredA.ammonia],
    ['hydrogen-aq', 'free-h', 'hydrogen-aq', measuredA['free-h']]
  ]
  const aRelative = aAmountChecks.map(([ruleKey, refKey, measuredKey, measuredVal]) => ({
    ruleKey,
    refError: relativeError(amount(resultA, ruleKey), aRefAmounts[refKey]),
    measuredError: relativeError(amount(resultA, ruleKey), measuredVal)
  }))
  check(
    '3.04',
    '基准 A：NH₄⁺、NH₃、H⁺ 与参考模型及阶段 0 实测的相对差均 ≤ 5%',
    aRelative.every(item => item.refError <= 0.05 && item.measuredError <= 0.05),
    aRelative
      .map(
        item => `${item.ruleKey}: ref ${fmt(item.refError * 100, 3)}% / measured ${fmt(item.measuredError * 100, 3)}%`
      )
      .join('；')
  )

  // 基准 C：0.100 mol NaHCO₃ + 0.100 mol HCl → gas-hcl-nahco3（Na⁺ 0.1、Cl⁻ 0.1、总无机碳 0.1）。
  const benchC = byId['gas-evolution']
  const refC = benchC.reference
  const measuredC = measuredOf(benchC)
  const resultC = results.get('gas-hcl-nahco3')
  const aqC = refC.amounts.find(item => item.id === 'co2-aq').value.value
  const gasC = refC.amounts.find(item => item.id === 'co2-gas').value.value
  const cPhRef = Math.abs(amount(resultC, 'ph') - refC.ph.value.value)
  check(
    '3.05',
    '基准 C：pH 与阶段 0 参考模型之差 ≤ 0.10',
    cPhRef <= PH_TOLERANCE,
    `|ΔpH|=${fmt(cPhRef)} (ref ${fmt(refC.ph.value.value, 9)}, 规则 ${fmt(amount(resultC, 'ph'), 9)})`
  )
  const cPhMeasured = Math.abs(amount(resultC, 'ph') - measuredC.ph)
  check(
    '3.06',
    '基准 C：pH 与阶段 0 浏览器内证实测之差 ≤ 1e-5 pH',
    cPhMeasured <= 1e-5,
    `|ΔpH|=${fmt(cPhMeasured)} (实测 ${fmt(measuredC.ph, 9)})`
  )
  const cChecks = [
    ['co2-gas', gasC, measuredC['co2-gas']],
    ['co2-aq', aqC, measuredC['co2-aq']]
  ].map(([key, ref, measured]) => ({
    key,
    refError: relativeError(amount(resultC, key), ref),
    measuredError: relativeError(amount(resultC, key), measured)
  }))
  check(
    '3.07',
    '基准 C：CO₂(g) 与 CO₂(aq) 对参考模型及阶段 0 实测的相对差均 ≤ 5%',
    cChecks.every(item => item.refError <= 0.05 && item.measuredError <= 0.05),
    cChecks
      .map(item => `${item.key}: ref ${fmt(item.refError * 100, 3)}% / measured ${fmt(item.measuredError * 100, 3)}%`)
      .join('；')
  )
  // 第二阶段路线：Na₂CO₃ 0.100 mol + HCl 0.200 mol 与基准 C 终态同族（总无机碳 0.1 mol、Na⁺ 0.2、Cl⁻ 0.2）。
  const resultC2 = results.get('gas-hcl-na2co3')
  check(
    '3.08',
    'Na₂CO₃ 路线终态与 NaHCO₃ 路线同族：pH 差 ≤ 0.10、CO₂(g) 相对差 ≤ 5%',
    Math.abs(amount(resultC2, 'ph') - amount(resultC, 'ph')) <= PH_TOLERANCE &&
      relativeError(amount(resultC2, 'co2-gas'), amount(resultC, 'co2-gas')) <= 0.05,
    `ΔpH=${fmt(Math.abs(amount(resultC2, 'ph') - amount(resultC, 'ph')))}`
  )

  // 阶段 0 证据 JSON 交叉核对：基准记录里的 measured 必须与证据文件一致。
  check('3.09', '阶段 0 证据 JSON 存在', existsSync(STAGE0_EVIDENCE), STAGE0_EVIDENCE)
  let evidence = null
  try {
    evidence = JSON.parse(readFileSync(STAGE0_EVIDENCE, 'utf8'))
  } catch {
    evidence = null
  }
  const evidenceBench = Array.isArray(evidence?.benchmarks) ? evidence.benchmarks : []
  check(
    '3.10',
    '证据 JSON 含 3 条 stage0 基准记录；pH 与可核对的目标量/摩尔浓度与 registry.benchmarks 实测值一致（≤ 1e-12）',
    evidenceBench.length === 3 &&
      benchmarks.every(bench => {
        // 阶段 0 证据文件里的 id 是短名（gas），领域层基准记录用 gas-evolution。
        const evidenceId = bench.id === 'gas-evolution' ? 'gas' : bench.id
        const row = evidenceBench.find(item => item.id === evidenceId)
        if (!row) return false
        const measured = Object.fromEntries(bench.validation.measured.map(item => [item.id, item.value.value]))
        const phOk = Math.abs((row.targets?.ph?.measured ?? NaN) - measured.ph) <= 1e-12
        if (bench.id === 'precipitation') {
          return phOk && Math.abs((row.targets?.amount?.measured ?? NaN) - measured['barite-precipitate']) <= 1e-12
        }
        if (bench.id === 'gas-evolution') {
          const totalCarbon = row.targets?.amount?.measured
          const aqueous = row.molalities?.CO2 ?? row.molalities?.['H2CO3'] ?? row.molalities?.['H2CO3*'] ?? NaN
          return (
            phOk &&
            Math.abs(totalCarbon - measured['co2-gas']) <= 1e-12 &&
            Math.abs(aqueous - measured['co2-aq']) <= 1e-12
          )
        }
        return phOk
      })
  )

  // 基准 B 的边界：介质含 Na₂SO₄，规则层未登记该试剂，不能宣称规则层复现了基准 B。
  const na2so4Registered = stage2Registry.reagents.some(reagent => reagent.id === 'na2so4')
  check(
    '3.11',
    '基准 B（BaSO₄ 溶解度，含 NaCl 介质）明确不在规则层复现范围：na2so4 未登记，无规则以其为反应物',
    na2so4Registered === false &&
      reactionRules.every(rule => !rule.reactants.includes('na2so4') && !rule.reactants.includes('na2so4'))
  )
}

// --- 4. 估算 / 无反应 / 超出边界 / 无效输入 ----------------------------------
section('4. 估算、no-reaction、outside-model 与 invalid-input 的状态标注和“不调用内核”')
{
  const estimatedIds = ['precipitation-cacl2-na2co3', 'hydrolysis-na2co3']
  for (const ruleId of estimatedIds) {
    const result = results.get(ruleId)
    const rule = reactionRules.find(item => item.id === ruleId)
    check(
      `4.${ruleId}.estimated`,
      '估算结果标为 estimated/medium，带假设、限制、估算声明，且不给定量不确定度',
      result.status === 'estimated' &&
        result.confidence === 'medium' &&
        rule.status === 'estimated' &&
        result.assumptions.length > 0 &&
        result.limitations.length > 0 &&
        result.summary.includes('估算') &&
        result.quantities.every(
          quantity => quantity.evidence === 'estimated' && quantity.uncertainty.kind === 'not-quantified'
        ) &&
        validateCalculationResult(result).length === 0
    )
  }
  const verifiedIds = reactionRules.filter(rule => rule.status === 'verified').map(rule => rule.id)
  check(
    '4.01',
    '7 条已核验规则全部标为 verified/high、量值证据 computed、pH 有容差；无一条混入估算证据',
    verifiedIds.every(id => {
      const result = results.get(id)
      return (
        result.status === 'verified' &&
        result.confidence === 'high' &&
        result.quantities.every(quantity => quantity.evidence === 'computed') &&
        result.summary.includes('已核验')
      )
    })
  )

  const noReactionCases = [
    ['nacl', 0.1],
    ['kcl', 0.1],
    ['hcl', 0.1]
  ]
  let noReactionOk = true
  const noReactionDetails = []
  for (const [reagentId, value] of noReactionCases) {
    const result = await calculate(makeRequest([[reagentId, value]]), THROWING_KERNEL)
    const ok =
      result.status === 'no-reaction' &&
      result.confidence === null &&
      result.quantities.length === 0 &&
      result.conservation === null &&
      result.model.boundaryId === 'v1-qualitative-bench' &&
      result.model.engine === 'rule-registry' &&
      result.model.engineVersion === null &&
      result.diagnostics.some(line => line.includes('kernel: not invoked')) &&
      validateCalculationResult(result).length === 0
    noReactionOk = noReactionOk && ok
    noReactionDetails.push(`${reagentId}:${result.status}`)
  }
  for (const [a, b] of [
    ['nacl', 'kcl'],
    ['nacl', 'hcl'],
    ['naoh', 'bacl2'],
    ['hcl', 'bacl2']
  ]) {
    const result = await calculate(
      makeRequest([
        [a, 0.1],
        [b, 0.1]
      ]),
      THROWING_KERNEL
    )
    const ok =
      result.status === 'no-reaction' &&
      result.quantities.length === 0 &&
      result.conservation === null &&
      result.confidence === null &&
      result.diagnostics.some(line => line.includes('kernel: not invoked')) &&
      validateCalculationResult(result).length === 0
    noReactionOk = noReactionOk && ok
    noReactionDetails.push(`${a}+${b}:${result.status}`)
  }
  check(
    '4.02',
    'no-reaction：3 个单一溶质 + 4 个惰性组合，均不调用内核、不给数值，契约通过',
    noReactionOk,
    noReactionDetails.join(' ')
  )

  const outsideCases = [
    ['agno3', 0.1],
    ['cuso4', 0.1],
    ['hac', 0.1],
    ['h2so4', 0.1]
  ].map(([reagentId, value]) => ({
    label: `${reagentId}+naoh`,
    additions: [
      [reagentId, value],
      ['naoh', 0.1]
    ]
  }))
  let outsideOk = true
  const outsideDetails = []
  for (const entry of outsideCases) {
    const result = await calculate(makeRequest(entry.additions), THROWING_KERNEL)
    const ok =
      result.status === 'outside-model' &&
      result.confidence === null &&
      result.quantities.every(quantity => quantity.value === null) &&
      result.diagnostics.some(line => line.includes('kernel: not invoked')) &&
      result.limitations.length > 0 &&
      result.summary.startsWith('超出模型范围（outside-model）：') &&
      validateCalculationResult(result).length === 0
    outsideOk = outsideOk && ok
    outsideDetails.push(`${entry.label}:${result.status}`)
  }
  check(
    '4.03',
    'outside-model：AgCl、Cu(OH)₂、乙酸盐、H₂SO₄+NaOH 等 4 类均不给数值、不调用内核、不断言“不反应”',
    outsideOk,
    outsideDetails.join(' ')
  )

  const invalidCases = [
    { name: '未登记试剂 hno3', additions: [['hno3', 0.1]], expected: '未登记' },
    { name: '单位 mL', additions: [['hcl', 0.1]], unit: 'mL', expected: '单位为 mol' },
    { name: '零加入量', additions: [['hcl', 0]], expected: '正有限数' },
    { name: '负加入量', additions: [['hcl', -0.1]], expected: '正有限数' },
    { name: 'h2o 作溶质', additions: [['h2o', 0.5]], expected: 'h2o 是溶剂' }
  ]
  let invalidOk = true
  const invalidDetails = []
  for (const entry of invalidCases) {
    const request = {
      experimentId: 'stage2-verify-invalid',
      createdAt: CREATED_AT,
      additions: entry.additions.map(([reagentId, value]) => ({
        reagentId,
        amount: { value, unit: entry.unit ?? 'mol' }
      }))
    }
    const result = await calculate(request, THROWING_KERNEL)
    const text = [result.summary, ...result.limitations, ...result.assumptions].join(' ')
    const ok =
      result.status === 'invalid-input' &&
      result.confidence === null &&
      result.quantities.every(quantity => quantity.value === null) &&
      result.diagnostics.some(line => line.includes('kernel: not invoked')) &&
      text.includes(entry.expected) &&
      validateCalculationResult(result).length === 0
    invalidOk = invalidOk && ok
    invalidDetails.push(`${entry.name}:${result.status}`)
  }
  check(
    '4.04',
    'invalid-input：未登记试剂 / 错单位 / 零或负投料 / h2o 作溶质均结构化拒绝、不调用内核、不给数值',
    invalidOk,
    invalidDetails.join(' ')
  )

  // 超出已登记模型边界：投料量超出边界（例如碱过量于不在规则内的组合）不得偷换成定量结果。
  const beyond = await calculate(
    makeRequest([
      ['hcl', 0.4],
      ['naoh', 0.4]
    ]),
    THROWING_KERNEL
  )
  check(
    '4.05',
    '超出定量边界（hcl 0.4 + naoh 0.4 → 总质量摩尔浓度 0.8 > 上限 0.5 mol/kg 水）返回 outside-model、不调用内核、不给数值',
    beyond.status === 'outside-model' &&
      beyond.summary.includes('超过上限') &&
      beyond.quantities.every(quantity => quantity.value === null) &&
      beyond.diagnostics.some(line => line.includes('kernel: not invoked')) &&
      validateCalculationResult(beyond).length === 0,
    `status=${beyond.status}`
  )
}

// --- 5. 内核异常与守恒审计失败（不得输出数值） ------------------------------
section('5. 失败路径：内核报错/异常时抛出错误，绝不返回伪造数值')
{
  const failingKernel = {
    async run() {
      return { ok: false, finalRow: null, errorMessage: 'simulated kernel failure', diagnostics: ['simulated'] }
    }
  }
  let threw = false
  try {
    await calculate(
      makeRequest([
        ['hcl', 0.1],
        ['naoh', 0.05]
      ]),
      failingKernel
    )
  } catch (error) {
    threw = error.name === 'KernelCalculationError' || /内核|kernel/i.test(String(error.message))
  }
  check('5.01', '内核报错（ok=false）→ calculate() 抛出 KernelCalculationError，不产出部分结果', threw)

  const throwingKernel = {
    async run() {
      throw new Error('simulated transport failure')
    }
  }
  let threw2 = false
  try {
    await calculate(
      makeRequest([
        ['hcl', 0.1],
        ['naoh', 0.05]
      ]),
      throwingKernel
    )
  } catch (error) {
    threw2 = error.name === 'KernelCalculationError'
  }
  check('5.02', '内核抛出异常 → 包装为 KernelCalculationError 抛出，不产出结果', threw2)
}

// --- 6. 可复现性 -------------------------------------------------------------
section('6. 可复现性：相同输入重复计算一致（除诊断计时行外），加料顺序不改变条件总计')
{
  const a = await calculate(
    makeRequest([
      ['hcl', 0.1],
      ['naoh', 0.05]
    ]),
    kernel
  )
  const b = await calculate(
    makeRequest([
      ['hcl', 0.1],
      ['naoh', 0.05]
    ]),
    kernel
  )
  const strip = result => ({
    ...result,
    diagnostics: result.diagnostics.filter(line => !/runMs|elapsed|毫秒|ms\b/.test(line))
  })
  check(
    '6.01',
    '相同输入重复计算：除诊断计时文本外结果逐字段一致',
    JSON.stringify(strip(a)) === JSON.stringify(strip(b))
  )
  const reordered = await calculate(
    makeRequest([
      ['naoh', 0.05],
      ['hcl', 0.1]
    ]),
    kernel
  )
  check(
    '6.02',
    '加料顺序调换：条件总计（conditions.totals）规范排序，pH 与过量酸结果一致',
    JSON.stringify(a.conditions.totals) === JSON.stringify(reordered.conditions.totals) &&
      Math.abs(amount(a, 'ph') - amount(reordered, 'ph')) <= 1e-9 &&
      Math.abs(amount(a, 'excess-strong-acid') - amount(reordered, 'excess-strong-acid')) <= 1e-12
  )
  const reused = []
  const freshKernel = await createPhreeqcKernel()
  let lifecycleError = ''
  try {
    for (let index = 0; index < 12; index += 1) {
      reused.push(await calculate(makeRequest([['nh4cl', 0.01]]), freshKernel))
    }
  } catch (error) {
    lifecycleError = String(error.message).slice(0, 160)
  }
  check(
    '6.03',
    '同一内核实例连续 12 次运行仍成功（生命周期：适配器每 10 次重建，避免 Emscripten OOM）',
    reused.length === 12 && reused.every(result => result.status === 'verified'),
    lifecycleError || reused.map(result => result.status).join(',')
  )
}

// --- 汇总 --------------------------------------------------------------------

const failed = checks.filter(entry => !entry.pass)
const finishedAt = new Date()
console.log(`\n== 汇总 ==`)
console.log(`检查项：${checks.length}；通过：${checks.length - failed.length}；失败：${failed.length}`)
console.log(`耗时：${((finishedAt.getTime() - startedAt.getTime()) / 1000).toFixed(2)} s`)
if (failed.length > 0) {
  console.log('失败项：')
  for (const entry of failed) console.log(`  - ${entry.id}: ${entry.label}${entry.detail ? `（${entry.detail}）` : ''}`)
}

const jsonArgIndex = process.argv.indexOf('--json')
if (jsonArgIndex !== -1) {
  const outPath = process.argv[jsonArgIndex + 1]
  if (!outPath) {
    console.error('--json 需要一个输出文件路径')
    process.exit(2)
  }
  mkdirSync(dirname(resolve(outPath)), { recursive: true })
  const payload = {
    schema: 'stage2-chemistry-verification@1',
    generatedAt: finishedAt.toISOString(),
    node: process.version,
    command: 'node scripts/verify-chemistry.mjs',
    dataVersion: DATA_VERSION,
    boundaryId: BOUNDARY_ID,
    kernel: { engine: ENGINE, engineVersion: ENGINE_VERSION },
    stage0Evidence: { file: 'docs/evidence/feasibility-browser-evidence.json' },
    summary: {
      total: checks.length,
      passed: checks.length - failed.length,
      failed: failed.length,
      pass: failed.length === 0
    },
    results: [...results.entries()].map(([ruleId, result]) => ({
      ruleId,
      status: result.status,
      confidence: result.confidence,
      model: result.model,
      conservation: result.conservation,
      quantities: result.quantities.map(quantity => ({
        id: quantity.id,
        value: quantity.value.value,
        unit: quantity.unit,
        evidence: quantity.evidence,
        uncertainty: quantity.uncertainty
      }))
    })),
    checks
  }
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  console.log(`JSON 报告已写入 ${outPath}`)
}
process.exit(failed.length === 0 ? 0 : 1)
