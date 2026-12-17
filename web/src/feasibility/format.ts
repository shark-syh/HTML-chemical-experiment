const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
  '+': '⁺',
}

function superscript(text: string): string {
  return Array.from(text, (character) => SUPERSCRIPT[character] ?? character).join('')
}

/** 把数值格式化为可读的有限位数；极小值转为 ×10ⁿ，不丢有效数字。 */
export function formatValue(value: number | undefined, significant = 6): string {
  if (value === undefined || !Number.isFinite(value)) return '—'
  if (value === 0) return '0'
  const magnitude = Math.abs(value)
  if (magnitude >= 1e-4 && magnitude < 1e6) {
    return Number(value.toPrecision(significant)).toString()
  }
  const [mantissa, exponent] = value.toExponential(Math.max(1, significant - 1)).split('e')
  return `${mantissa} × 10${superscript(exponent.replace('+', ''))}`
}

export function formatPh(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(6)
}

export function formatSigned(value: number | undefined, digits = 4): string {
  if (value === undefined || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toFixed(digits)}`
}

export function formatSignedPercent(value: number | undefined, digits = 4): string {
  if (value === undefined || !Number.isFinite(value)) return '—'
  return `${formatSigned(value, digits)} %`
}

export function formatMilliseconds(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)} ms`
}

export function formatMib(bytes: number | undefined): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return '—'
  return `${(bytes / 1048576).toFixed(2)} MiB`
}

export function formatRaw(value: string | number | null): string {
  if (value === null) return '—'
  return String(value)
}
