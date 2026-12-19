// UI fixtures for choosing and recording inputs. No thermodynamic properties or
// predictions are encoded here. Cap colours identify categories, never products.
export const groups = ['全部', '酸', '碱', '盐', '其他'] as const
export type Group = (typeof groups)[number]
export type Reagent = {
  id: string
  name: string
  formula: string
  group: Exclude<Group, '全部'>
  cap: string
}

export const reagents: Reagent[] = [
  { id: 'hcl', name: '盐酸', formula: 'HCl', group: '酸', cap: '#d74d45' },
  { id: 'naoh', name: '氢氧化钠', formula: 'NaOH', group: '碱', cap: '#286aba' },
  { id: 'h2so4', name: '硫酸', formula: 'H₂SO₄', group: '酸', cap: '#ca5252' },
  { id: 'cuso4', name: '硫酸铜', formula: 'CuSO₄', group: '盐', cap: '#149486' },
  { id: 'nacl', name: '氯化钠', formula: 'NaCl', group: '盐', cap: '#179589' },
  { id: 'na2co3', name: '碳酸钠', formula: 'Na₂CO₃', group: '盐', cap: '#178e84' },
  { id: 'h2o', name: '蒸馏水', formula: 'H₂O', group: '其他', cap: '#73899e' },
  { id: 'koh', name: '氢氧化钾', formula: 'KOH', group: '碱', cap: '#2a6fc3' },
  { id: 'cacl2', name: '氯化钙', formula: 'CaCl₂', group: '盐', cap: '#188b77' },
  { id: 'hac', name: '乙酸', formula: 'CH₃COOH', group: '酸', cap: '#cf514d' },
  { id: 'nahco3', name: '碳酸氢钠', formula: 'NaHCO₃', group: '盐', cap: '#188c80' },
  { id: 'kcl', name: '氯化钾', formula: 'KCl', group: '盐', cap: '#168e81' },
  { id: 'agno3', name: '硝酸银', formula: 'AgNO₃', group: '盐', cap: '#a5aeb4' },
  { id: 'nh4cl', name: '氯化铵', formula: 'NH₄Cl', group: '盐', cap: '#2a978e' },
  { id: 'bacl2', name: '氯化钡', formula: 'BaCl₂', group: '盐', cap: '#1d9285' }
]

export function reagent(id: string) {
  const found = reagents.find(item => item.id === id)
  if (!found) throw new Error('未知试剂')
  return found
}

export function searchCatalog(group: Group, query: string) {
  const key = query.normalize('NFKC').replace(/\s/g, '').toLowerCase()
  return reagents.filter(
    r =>
      (group === '全部' || r.group === group) &&
      (r.name + r.formula.normalize('NFKC') + r.id).toLowerCase().includes(key)
  )
}

export const vessels = {
  beaker: { name: '烧杯', capacityMl: 250 },
  flask: { name: '锥形瓶', capacityMl: 100 },
  tube: { name: '试管', capacityMl: 20 }
}
export type Vessel = keyof typeof vessels

export const tools = {
  pour: '加入',
  drop: '滴加',
  stir: '搅拌',
  heat: '加热',
  measure: '测量'
}
export type Tool = keyof typeof tools
export const measures = ['pH', '物质的量浓度', '沉淀量', '气体量'] as const
export type Measure = (typeof measures)[number]
