import type { Entry } from './lab.ts'

// Source details and limits of the demonstrations are in docs/QUALITATIVE_REACTIONS.md.
const references = {
  book: {
    title: 'OpenStax · 反应分类',
    url: 'https://chem.libretexts.org/Bookshelves/General_Chemistry/Chemistry_2e_(OpenStax)/04%3A_Stoichiometry_of_Chemical_Reactions/4.03%3A_Classifying_Chemical_Reactions'
  },
  chloride: { title: 'Chemguide · 卤离子检验', url: 'https://www.chemguide.co.uk/inorganic/group7/testing.html' },
  copper: { title: 'Chemguide · 铜离子检验', url: 'https://www.chemguide.co.uk/14to16/analysis/cations.html' },
  calcium: { title: 'Chemguide · 碳酸钙沉淀', url: 'https://www.chemguide.co.uk/14to16/analysis/gases.html' },
  acid: { title: 'Chemguide · 酸与碳酸盐', url: 'https://www.chemguide.co.uk/14to16/acids/carbonates.html' },
  titration: { title: 'Chemguide · 分步滴定', url: 'https://www.chemguide.co.uk/physical/acidbaseeqia/phcurves.html' }
}
type Source = (typeof references)[keyof typeof references]
type ReactionRule = {
  id: string
  reactants: Record<string, number>
  equation: string
  cue: string
  kind: 'precipitate' | 'gas' | 'neutralization' | 'protonation'
  color: string
  sources: Source[]
}

const carbonateFirst: ReactionRule = {
  id: 'carbonate-first',
  reactants: { hcl: 1, na2co3: 1 },
  equation: 'H⁺ + CO₃²⁻ → HCO₃⁻',
  cue: '先生成碳酸氢根',
  kind: 'protonation',
  color: 'transparent',
  sources: [references.titration]
}

export const reactionRules: ReactionRule[] = [
  {
    id: 'silver-chloride',
    reactants: { agno3: 1, nacl: 1 },
    equation: 'Ag⁺ + Cl⁻ → AgCl(s)↓',
    cue: '出现白色沉淀',
    kind: 'precipitate',
    color: '#fafaf6',
    sources: [references.book, references.chloride]
  },
  {
    id: 'copper-hydroxide',
    reactants: { cuso4: 1, naoh: 2 },
    equation: 'Cu²⁺ + 2OH⁻ → Cu(OH)₂(s)↓',
    cue: '出现蓝色沉淀',
    kind: 'precipitate',
    color: '#55b1e8',
    sources: [references.copper, references.book]
  },
  {
    id: 'calcium-carbonate',
    reactants: { cacl2: 1, na2co3: 1 },
    equation: 'Ca²⁺ + CO₃²⁻ → CaCO₃(s)↓',
    cue: '出现白色沉淀',
    kind: 'precipitate',
    color: '#f7fafb',
    sources: [references.book, references.calcium]
  },
  {
    id: 'acid-carbonate',
    reactants: { hcl: 2, na2co3: 1 },
    equation: '2H⁺ + CO₃²⁻ → CO₂(g)↑ + H₂O(l)',
    cue: '产生二氧化碳气泡',
    kind: 'gas',
    color: '#77badb',
    sources: [references.acid, references.titration]
  },
  {
    id: 'acid-bicarbonate',
    reactants: { hcl: 1, nahco3: 1 },
    equation: 'H⁺ + HCO₃⁻ → CO₂(g)↑ + H₂O(l)',
    cue: '产生二氧化碳气泡',
    kind: 'gas',
    color: '#77badb',
    sources: [references.acid, references.book]
  },
  {
    id: 'acid-base',
    reactants: { hcl: 1, naoh: 1 },
    equation: 'H⁺ + OH⁻ → H₂O(l)',
    cue: '发生中和，无明显变色',
    kind: 'neutralization',
    color: 'transparent',
    sources: [references.book]
  }
]

export type ReactionEffect = ReactionRule & { extentMol: number }
export type Phenomena = {
  effect?: ReactionEffect
  solutionColor: 'clear' | 'copper-blue'
  status: 'observed' | 'unknown' | 'outside-range' | 'none'
  message: string
  sources: Source[]
}

// For each aliquot, assume ideal mixing and immediate escape of evolved CO₂.
// When adding acid, unprotonated carbonate takes priority over bicarbonate.
// In the reverse direction, each small fraction meets the acid already present.
export function carbonateBalance(entries: Entry[]) {
  let acid = 0,
    carbonate = 0,
    bicarbonate = 0,
    gas = 0
  for (const entry of entries) {
    if ((entry.kind !== 'pour' && entry.kind !== 'drop') || !entry.molPerL) continue
    const mol = (entry.molPerL * entry.volumeMl) / 1000
    if (entry.reagentId === 'na2co3') {
      const released = Math.min(mol, acid / 2)
      gas += released
      acid -= released * 2
      carbonate += mol - released
    } else if (entry.reagentId === 'hcl') {
      acid += mol
      const first = Math.min(acid, carbonate)
      acid -= first
      carbonate -= first
      bicarbonate += first
      const second = Math.min(acid, bicarbonate)
      gas += second
      acid -= second
      bicarbonate -= second
    }
  }
  return { acid, carbonate, bicarbonate, gas }
}

function blank(status: Phenomena['status'], message: string): Phenomena {
  return { status, message, solutionColor: 'clear', sources: [] }
}

export function observe(entries: Entry[]): Phenomena {
  const mol = new Map<string, number>()
  let volumeMl = 0
  for (const entry of entries) {
    if (entry.kind === 'heat' && entry.targetC !== 25) {
      return blank('outside-range', '仅演示 25 °C 的体系。记录中有升温操作，暂不判断后续现象。')
    }
    if (entry.kind !== 'pour' && entry.kind !== 'drop') continue
    volumeMl += entry.volumeMl
    if (entry.molPerL === null) continue
    if (entry.molPerL < 0.08 || entry.molPerL > 0.12) {
      return blank('outside-range', '本演示要求每次加入的原液浓度为 0.08 至 0.12 mol/L。')
    }
    mol.set(entry.reagentId, (mol.get(entry.reagentId) ?? 0) + (entry.molPerL * entry.volumeMl) / 1000)
  }

  if (mol.size > 2) return blank('unknown', '多种溶质可能互相竞争，暂不推断混合后的现象。')
  const copper = mol.get('cuso4') ?? 0
  // Display gates only, not visibility thresholds or solubility data.
  const blue = (remaining: number) => remaining > 0 && remaining * 1000 >= volumeMl * 0.005 - 1e-12
  if (mol.size < 2) {
    if (blue(copper))
      return {
        status: 'observed',
        solutionColor: 'copper-blue',
        message: '含铜离子的溶液呈蓝色，颜色深浅仅作示意。',
        sources: [references.book]
      }
    return blank('none', '尚无匹配的现象规则。')
  }
  let rule = reactionRules.find(r => Object.keys(r.reactants).every(id => mol.has(id)))
  if (!rule) return blank('unknown', '尚未收录这个组合，无法判断是否反应。')

  let extentMol = Math.min(...Object.entries(rule.reactants).map(([id, n]) => mol.get(id)! / n))
  if (rule.id === 'acid-carbonate') {
    const { gas, bicarbonate } = carbonateBalance(entries)
    if (gas <= 1e-12) {
      rule = carbonateFirst
      extentMol = bicarbonate
    } else extentMol = gas
  }
  if ((rule.kind === 'gas' || rule.kind === 'precipitate') && extentMol < 0.00005 - 1e-12) {
    const result = blank('outside-range', '用量低于演示门槛。继续加液可累计用量，实际可见度未知。')
    if (blue(copper - (rule.id === 'copper-hydroxide' ? extentMol : 0))) {
      result.solutionColor = 'copper-blue'
      result.sources = [references.book]
    }
    return result
  }
  const message = {
    neutralization: '未加入指示剂，暂不计算 pH。',
    protonation: '继续加酸，超过第一计量点后再判断产气。',
    gas: '气泡为短暂示意，未计算实际产气量。',
    precipitate: '在杯中划动，可让沉淀重新悬起。'
  }[rule.kind]
  return {
    status: 'observed',
    message,
    effect: { ...rule, extentMol },
    sources: rule.sources,
    solutionColor: blue(copper - (rule.id === 'copper-hydroxide' ? extentMol : 0)) ? 'copper-blue' : 'clear'
  }
}

export function newEffect(before: Phenomena, after: Phenomena) {
  const a = before.effect,
    b = after.effect
  if (!b || (a?.id === b.id && b.extentMol <= a.extentMol + 1e-12)) return
  if (b.kind === 'gas' || b.kind === 'precipitate') return b.kind
}
