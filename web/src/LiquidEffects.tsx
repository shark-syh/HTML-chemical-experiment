import { useId, type CSSProperties } from 'react'
import type { ReactionEffect } from './phenomena.ts'

type Bounds = { y: number; depth: number; radius: number }

// Reproducible variation keeps particle positions stable on unrelated renders.
function scatter(index: number, seed: number) {
  const n = Math.sin((index + 1) * 129.32 + seed * 13.69) * 43758.5453
  return n - Math.floor(n)
}

function Bubbles({ y, depth, radius }: Bounds) {
  const id = useId()
  return (
    <g className="gas-cloud">
      <defs>
        <radialGradient id={id} cx=".36" cy=".3" r=".68">
          <stop stopColor="#fff" stopOpacity=".98" />
          <stop offset=".5" stopColor="#eafcff" stopOpacity=".32" />
          <stop offset=".83" stopColor="#88dbe8" stopOpacity=".6" />
          <stop offset="1" stopColor="#fbffff" />
        </radialGradient>
      </defs>
      {Array.from({ length: radius < 35 ? 16 : 30 }, (_, i) => {
        const r = Math.min(depth * 0.17, radius * 0.17, 2.5 + scatter(i, 2) * 4.2)
        const x = 367 + (scatter(i, 3) - 0.5) * radius * 1.55
        const start = y + r + (depth - 2 * r) * (0.55 + scatter(i, 1) * 0.39)
        const distance = start - (y + r)
        const delay = 260 + scatter(i, 4) * 1150
        return (
          <g key={i} transform={'translate(' + x + ' ' + start + ')'}>
            <g
              className="gas-bubble"
              style={
                {
                  '--rise': -distance + 'px',
                  '--drift': (scatter(i, 5) - 0.5) * Math.min(radius * 0.3, 16) + 'px',
                  animationDelay: delay + 'ms',
                  animationDuration: 720 + scatter(i, 6) * 620 + 'ms'
                } as CSSProperties
              }
            >
              <circle r={r} fill={'url(#' + id + ')'} stroke="#439bb7" strokeWidth={Math.min(1.35, r * 0.3)} />
              <path
                d={'M' + -0.68 * r + ' 0q0 ' + -0.6 * r + ' ' + 0.6 * r + ' ' + -0.67 * r}
                stroke="#fff"
                strokeWidth={r * 0.31}
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
        )
      })}
    </g>
  )
}

function Precipitate({
  y,
  depth,
  radius,
  color,
  animated,
  blue
}: Bounds & { color: string; animated: boolean; blue: boolean }) {
  const id = useId()
  const bottom = y + depth
  const layer = Math.min(21, depth * 0.47)
  const edge = blue ? '#2384bd' : '#86abb8'
  return (
    <g className="precipitate">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".1" y2="1">
          <stop stopColor={color} stopOpacity=".56" />
          <stop offset=".65" stopColor={color} />
          <stop offset="1" stopColor={edge} stopOpacity=".67" />
        </linearGradient>
      </defs>
      <g className={animated ? 'settling' : undefined}>
        <ellipse
          cx="367"
          cy={bottom - layer * 0.45}
          rx={radius * 0.93}
          ry={layer * 0.66}
          fill={'url(#' + id + ')'}
          stroke={edge}
          strokeWidth="1"
          strokeOpacity=".54"
        />
        {Array.from({ length: 28 }, (_, i) => {
          const dx = (scatter(i, 12) - 0.5) * 1.73
          return (
            <ellipse
              key={i}
              cx={367 + dx * radius}
              cy={bottom - layer * (0.46 + scatter(i, 13) * 0.56)}
              rx={radius * (0.04 + scatter(i, 14) * 0.13)}
              ry={layer * (0.15 + scatter(i, 15) * 0.41)}
              fill={i % 4 === 0 ? (blue ? '#9bd5f6' : '#fff') : color}
              opacity={0.3 + scatter(i, 16) * 0.63}
            />
          )
        })}
      </g>
      {animated && (
        <g className="suspension">
          <rect x={367 - radius} y={y} width={2 * radius} height={depth} fill={color} opacity=".48" />
          {Array.from({ length: 74 }, (_, i) => {
            const x = 367 + (scatter(i, 1) - 0.5) * radius * 1.9
            const r = Math.min(radius * 0.15, depth * 0.18, 1.3 + scatter(i, 3) ** 2 * 9)
            const rise = (0.12 + scatter(i, 2) * 0.85) * (depth - 2 * r)
            return (
              <g key={i} transform={'translate(' + x + ' ' + (bottom - r) + ')'}>
                <g
                  className="floc"
                  style={
                    {
                      '--rise': -rise + 'px',
                      '--drift': (scatter(i, 11) - 0.5) * radius * 0.44 + 'px',
                      animationDelay: 110 + scatter(i, 5) * 360 + 'ms',
                      animationDuration: 1800 + scatter(i, 7) * 1000 + 'ms'
                    } as CSSProperties
                  }
                >
                  <g transform={'rotate(' + Math.round(scatter(i, 8) * 180) + ') scale(' + r + ')'}>
                    <path
                      d="M-1.3 0Q-1.5-.5-.75-.58Q-.45-1.4.2-.72Q1.05-1 .93-.28Q1.7.18.85.48Q.67 1.22-.1.85Q-.84 1.3-.92.47Z"
                      opacity=".74"
                      fill={color}
                    />
                    <path
                      d="M-.94.06Q-.44-.84.08-.4T.91-.05Q.75.47.03.61Z"
                      opacity=".35"
                      fill={blue ? '#9fdcf6' : '#fff'}
                    />
                  </g>
                </g>
              </g>
            )
          })}
        </g>
      )}
    </g>
  )
}

export function LiquidEffects({
  y,
  base,
  radius,
  rx,
  effect,
  animated
}: {
  y: number
  base: number
  radius: number
  rx: number
  effect: ReactionEffect
  animated: boolean
}) {
  const id = useId()
  // In addition to the glass outline, clip to the filled portion. At very low
  // volumes use the visible meniscus so a thin layer still has a cross-section.
  const top = y - Math.max(0, (Math.min(11, radius * 0.12) - (base - y)) * 0.84)
  const depth = base - top
  return (
    <g clipPath={'url(#' + id + ')'}>
      <defs>
        <clipPath id={id}>
          <rect x={367 - radius} y={y} width={radius * 2} height={base - y} />
          <ellipse cx="367" cy={y} rx={rx * 0.94} ry={y - top} />
        </clipPath>
      </defs>
      {effect.kind === 'precipitate' && (
        <Precipitate
          blue={effect.id === 'copper-hydroxide'}
          y={top}
          depth={depth}
          radius={radius}
          animated={animated}
          color={effect.color}
        />
      )}
      {effect.kind === 'gas' && animated && <Bubbles y={top} depth={depth} radius={rx} />}
    </g>
  )
}
