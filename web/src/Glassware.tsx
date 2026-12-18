import { useId, useLayoutEffect, useState, type CSSProperties, type Ref, type PointerEventHandler } from 'react'
import { reagent, vessels, type Reagent, type Tool, type Vessel } from './catalog.ts'
import type { BottlePreview } from './useBenchGestures.ts'
import { LiquidEffects } from './LiquidEffects.tsx'
import type { Action } from './lab.ts'
import type { Phenomena } from './phenomena.ts'

export function Bottle({ item, labeled = false, open = false }: { item: Reagent; labeled?: boolean; open?: boolean }) {
  const id = useId()
  return (
    <svg className="bottle" width="40" height="50" viewBox="0 0 40 50" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#9aafb6" />
          <stop offset=".1" stopColor="#d1dee1" />
          <stop offset=".23" stopColor="#fcffff" />
          <stop offset=".6" stopColor="#e5edef" />
          <stop offset=".87" stopColor="#c7d9df" />
          <stop offset="1" stopColor="#90a4ab" />
        </linearGradient>
      </defs>
      {!open && <ellipse cx="20" cy="46" rx="14" ry="2" fill="#304552" opacity=".1" />}
      <path
        d="M12.5 8h15v6q0 2 3.5 4t3.5 6v17q0 5-5 5h-19q-5 0-5-5V24q0-4 3.5-6t3.5-4Z"
        fill={'url(#' + id + ')'}
        stroke="#98aeb7"
        strokeWidth=".85"
      />
      <path d="M7 24h26v16q0 4-4 4H11q-4 0-4-4Z" fill={item.cap} opacity=".16" />
      <ellipse cx="20" cy="24" rx="13" ry="1.5" fill={item.cap} opacity=".17" />
      {open ? (
        <ellipse cx="20" cy="8" rx="8" ry="2" fill="#6c929e" stroke="#c7dbe0" strokeWidth="1.5" />
      ) : (
        <g>
          <rect x="10" y="2.5" width="20" height="9.6" rx="2" fill={item.cap} />
          <path d="M11.5 10.5h17" stroke="black" strokeOpacity=".18" strokeWidth="2" />
          <path d="M12.7 4v5m2.5-5v5m2.5-5v5m2.5-5v5m2.5-5v5m2.5-5v5m2.5-5v5" stroke="white" strokeOpacity=".45" />
        </g>
      )}
      <path d="M17 13v2q0 2-5 5l-2 3v17" fill="none" stroke="white" strokeWidth="2.2" opacity=".83" />
      <rect x="8" y="25" width="23.5" height="14" fill="#fff" stroke="#bbc6ca" strokeWidth=".6" rx="1.5" />
      <path d="M8 28v-2q0-1 1.5-1H30q1.5 0 1.5 1v2Z" fill={item.cap} />
      {labeled ? (
        <text
          x="20"
          y="35.6"
          textAnchor="middle"
          fontSize={item.formula.length > 5 ? 4 : 5.2}
          fontWeight="600"
          fill="#263e4c"
        >
          {item.formula}
        </text>
      ) : (
        <path d="M12 32h15m-15 3h10" stroke="#8a999d" strokeWidth="1" />
      )}
      <path d="M29 18q4 2 4 6v16" fill="none" stroke="#72868a" opacity=".32" />
    </svg>
  )
}

const forms = {
  beaker: {
    outline:
      'M253 175Q244 171 234 168Q229 166 237 165L255 163Q262 148 367 148Q479 148 481 165L480 391Q480 413 460 416Q370 431 277 416Q255 413 255 391Z',
    inner: 'M260 167H475V391Q475 407 458 410Q367 424 278 410Q260 407 260 391Z',
    rim: 'M253 175Q244 171 234 168Q229 166 237 165L255 163Q262 148 367 148Q479 148 481 165Q482 184 367 184Q291 184 253 175Z',
    base: 415,
    top: 209,
    radius: 110,
    lineX: 292,
    markCount: 10
  },
  flask: {
    outline: 'M322 123L327 132V219L234 381Q218 411 257 416Q367 433 477 416Q516 411 500 381L407 219V132L412 123Z',
    inner: 'M333 124V220L240 383Q227 405 258 410Q367 427 476 410Q507 405 494 383L401 220V124Z',
    rim: 'M322 123a45 8 0 1 0 90 0a45 8 0 1 0-90 0Z',
    base: 415,
    top: 245,
    radius: 137,
    lineX: 337,
    markCount: 10
  },
  tube: {
    outline: 'M330 89L335 98V386a32 32 0 1 0 64 0V98L404 89Z',
    inner: 'M340 90V386a27 27 0 1 0 54 0V90Z',
    rim: 'M330 89a37 7 0 1 0 74 0a37 7 0 1 0-74 0Z',
    base: 413,
    top: 141,
    radius: 27,
    lineX: 354,
    markCount: 8
  }
}

// Use the same height model for both liquid and ticks. The flask uses the
// volume fraction of a truncated cone. Artwork is schematic, not calibrated.
function level(vessel: Vessel, fraction: number) {
  const shape = forms[vessel]
  const f = vessel === 'flask' ? (1 - Math.cbrt(1 - fraction * (1 - 0.42 ** 3))) / (1 - 0.42) : fraction
  return shape.base - f * (shape.base - shape.top)
}

export type Motion = {
  key: number
  kind?: Action['kind']
  visual?: 'gas' | 'precipitate'
  reagentId?: string
  before?: { volumeMl: number; phenomena: Phenomena }
}
type Interaction = {
  target: Ref<SVGPathElement>
  onStir: PointerEventHandler<SVGPathElement>
  drag: BottlePreview | null
  swing: number | null
}

// Keep the recorded action immediate. Only its illustration waits for the
// stream to reach the surface. The key prevents a cancelled pour resurfacing.
function useDisplayedVolume(volumeMl: number, motion: Motion | undefined) {
  const [frame, setFrame] = useState<{ key: number; fraction: number }>()
  const key = motion?.key
  const previous = motion?.before
  const drop = motion?.kind === 'drop'
  useLayoutEffect(() => {
    if (key === undefined || !previous || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const operation = key
    const start = performance.now() + (drop ? 400 : 235)
    const duration = drop ? 140 : 430
    let handle: number
    function draw(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / duration))
      if (t > 0) setFrame({ key: operation, fraction: t * (2 - t) })
      if (t < 1) handle = requestAnimationFrame(draw)
    }
    handle = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(handle)
  }, [key, previous, drop])

  if (!previous || matchMedia('(prefers-reduced-motion: reduce)').matches) return { volumeMl }
  const f = frame && frame.key === key ? frame.fraction : 0
  return {
    volumeMl: previous.volumeMl + (volumeMl - previous.volumeMl) * f,
    phenomena: f === 0 ? previous.phenomena : undefined
  }
}

export function Glassware({
  vessel,
  volumeMl: finalVolume,
  mini = false,
  motion,
  phenomena: current,
  interaction
}: {
  vessel: Vessel
  volumeMl: number
  mini?: boolean
  motion?: Motion
  phenomena?: Phenomena
  interaction?: Interaction
}) {
  const s = forms[vessel]
  const displayed = useDisplayedVolume(finalVolume, motion)
  const volumeMl = displayed.volumeMl
  const phenomena = displayed.phenomena ?? current
  const id = useId()
  const url = (name: string) => 'url(#' + id + name + ')'
  const { capacityMl } = vessels[vessel]
  const y = level(vessel, volumeMl / capacityMl)
  const rx = vessel === 'flask' ? Math.min(132, 34 + (y - 220) * 0.57) : s.radius
  const ry = vessel === 'tube' ? 5 : 14
  const left = 367 - s.radius
  const right = 367 + s.radius
  const isTube = vessel === 'tube'
  return (
    <svg
      viewBox={mini ? '174 55 386 402' : '0 0 734 490'}
      className={mini ? 'mini' : 'glassware'}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <clipPath id={id + 'inside'}>
          <path d={s.inner} />
        </clipPath>
        <clipPath id={id + 'shell'}>
          <path d={s.outline} />
        </clipPath>
        <linearGradient id={id + 'glass'}>
          <stop stopColor="#6795a8" stopOpacity=".6" />
          <stop offset=".03" stopColor="#fbffff" stopOpacity=".83" />
          <stop offset=".12" stopColor="#a9d1e2" stopOpacity=".35" />
          <stop offset=".17" stopColor="white" stopOpacity=".63" />
          <stop offset=".35" stopColor="white" stopOpacity=".18" />
          <stop offset=".61" stopColor="#ecfbff" stopOpacity=".13" />
          <stop offset=".83" stopColor="#b6deea" stopOpacity=".2" />
          <stop offset=".94" stopColor="#6396ab" stopOpacity=".35" />
          <stop offset=".985" stopColor="#fff" stopOpacity=".8" />
          <stop offset="1" stopColor="#458398" stopOpacity=".68" />
        </linearGradient>
        <linearGradient id={id + 'liquid'} x1="0" y1="0" x2=".12" y2="1">
          {phenomena?.solutionColor === 'copper-blue' ? (
            <>
              <stop stopColor="#a5c5f6" stopOpacity=".74" />
              <stop offset=".52" stopColor="#5e99e9" stopOpacity=".82" />
              <stop offset="1" stopColor="#477fd2" stopOpacity=".9" />
            </>
          ) : (
            <>
              <stop stopColor="#dff5f2" stopOpacity=".54" />
              <stop offset=".48" stopColor="#beeae9" stopOpacity=".63" />
              <stop offset="1" stopColor="#a5dbdc" stopOpacity=".67" />
            </>
          )}
        </linearGradient>
        <linearGradient id={id + 'depth'}>
          <stop stopColor="#057da2" stopOpacity=".44" />
          <stop offset=".1" stopColor="#b2efff" stopOpacity=".24" />
          <stop offset=".4" stopColor="#e1fcff" stopOpacity=".36" />
          <stop offset=".8" stopColor="#62cee7" stopOpacity=".09" />
          <stop offset=".95" stopColor="#127c9b" stopOpacity=".3" />
          <stop offset="1" stopColor="#aeffff" stopOpacity=".8" />
        </linearGradient>
        <linearGradient id={id + 'rim'} x2="0" y2="1">
          <stop stopColor="#91b7c2" />
          <stop offset=".22" stopColor="white" />
          <stop offset=".62" stopColor="#e1f5f8" />
          <stop offset="1" stopColor="#86adbf" />
        </linearGradient>
        <radialGradient id={id + 'contact'}>
          <stop stopColor="#397080" stopOpacity=".33" />
          <stop offset="1" stopColor="#6196ae" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="382" cy="420" rx={s.radius * 1.52} ry="26" fill={url('contact')} />
      <ellipse cx="367" cy="418" rx={s.radius * 1.08} ry="13" fill={url('contact')} />
      {isTube && (
        <g fill="#afc7d1" stroke="#7e9ba7" strokeWidth="2">
          <rect x="288" y="409" width="158" height="13" rx="6" />
          <path d="M300 251h10v157h-10zm124 0h10v157h-10z" />
          <rect x="285" y="234" width="164" height="17" rx="4" />
        </g>
      )}
      <path d={s.outline} fill={url('glass')} stroke="#85a8ba" strokeWidth="2.3" />
      <path d={s.inner} fill="none" stroke="#83b4c6" strokeWidth="1.4" opacity=".7" />
      <g clipPath={url('inside')}>
        {volumeMl > 0 && (
          <g key={motion?.key} className={motion?.kind === 'stir' ? 'swirl' : undefined}>
            <rect x={left} y={y} width={s.radius * 2} height={430 - y} fill={url('liquid')} />
            <rect x={left} y={y} width={s.radius * 2} height={430 - y} fill={url('depth')} />
            <ellipse
              cx="367"
              cy={y}
              rx={rx}
              ry={ry}
              fill={phenomena?.solutionColor === 'copper-blue' ? '#88b5f2' : '#c4eae7'}
              fillOpacity=".76"
              stroke={phenomena?.solutionColor === 'copper-blue' ? '#538cd3' : '#7abcc1'}
              strokeWidth="1.6"
            />
            <ellipse cx="367" cy={y - 1} rx={rx * 0.97} ry={ry * 0.86} fill="none" stroke="#ebfeff" strokeWidth="2" />
            <path
              d={'M' + (367 - rx * 0.65) + ' ' + y + 'q' + rx * 0.5 + ' -10 ' + rx + ' -5'}
              fill="none"
              stroke="white"
              strokeWidth="3"
              opacity=".7"
              strokeLinecap="round"
            />
            {!isTube && (
              <path
                d={'M' + (left + 7) + ' 400Q367 423 ' + (right - 7) + ' 400'}
                fill="none"
                stroke="#bbf7ff"
                strokeWidth="5"
                opacity=".68"
              />
            )}
            {phenomena?.effect && (
              <LiquidEffects
                y={y}
                base={s.base}
                radius={s.radius}
                rx={rx}
                effect={phenomena.effect}
                animated={!displayed.phenomena && motion?.visual === phenomena.effect.kind}
              />
            )}
          </g>
        )}
      </g>
      <g fill="none" clipPath={url('shell')} stroke="#fff" strokeLinecap="round">
        {vessel === 'beaker' && (
          <>
            <path d="M266 183V389Q266 401 275 405" strokeWidth="4" opacity=".91" />
            <path d="M278 194V383" strokeWidth="9" opacity=".6" />
            <path d="M285 214V299M452 204V360" strokeWidth="2" opacity=".8" />
            <path d="M463 185V389Q463 400 454 403" strokeWidth="7" opacity=".8" />
            <path d="M471 188V387" strokeWidth="2" />
          </>
        )}
        {vessel === 'flask' && (
          <>
            <path d="M340 132V223L251 385Q244 400 265 402" strokeWidth="7" opacity=".84" />
            <path d="M393 135V224L480 381" strokeWidth="9" opacity=".67" />
            <path d="M402 143V220L493 385" strokeWidth="3" />
          </>
        )}
        {isTube && <path d="M345 106V382q0 15 10 20M387 103V385" strokeWidth="4" opacity=".84" />}
      </g>
      <path
        className="vessel-rim"
        d={s.rim}
        fill="#effcff"
        fillOpacity=".42"
        stroke="#729dad"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d={s.rim} fill="none" stroke={url('rim')} strokeWidth="3.4" strokeLinejoin="round" />
      <path d={s.rim} fill="none" stroke="white" strokeOpacity=".86" strokeWidth="1.2" transform="translate(0 -1)" />
      <g fill="#416579" fontSize={mini ? 22 : 13} fontWeight="500" strokeLinecap="round" opacity=".94">
        {Array.from({ length: s.markCount }, (_, i) => {
          const f = (i + 1) / s.markCount
          const major = i % 2 === 1
          return (
            <g key={i} transform={'translate(' + s.lineX + ',' + level(vessel, f) + ')'}>
              <path
                d={'M0 0l' + (major ? 23 : 12) + (isTube ? ' 0' : ' 1.9')}
                stroke="currentColor"
                color="#5c8192"
                strokeWidth={major ? 2.1 : 1.5}
              />
              {major && !mini && (
                <text x={isTube ? 11 : 30} y={isTube ? -6 : 7} textAnchor={isTube ? 'middle' : 'start'}>
                  {capacityMl * f}
                </text>
              )}
            </g>
          )
        })}
        {!isTube && !mini && (
          <g transform={vessel === 'flask' ? 'translate(5 93)' : undefined}>
            <path d="M390 258h42l-1 27h-42Z" fill="white" opacity=".72" stroke="#c0d6df" />
            <text x="410" y="247" textAnchor="middle" fontSize="13" fontWeight="600">
              {capacityMl} mL
            </text>
          </g>
        )}
      </g>
      {isTube && <rect x="285" y="238" width="164" height="13" rx="4" fill="#cfdfe4" stroke="#829fad" />}
      {interaction && (
        <path
          d={s.outline}
          ref={interaction.target}
          className="vessel-target"
          data-filled={finalVolume > 0}
          onPointerDown={interaction.onStir}
          data-drag={
            interaction.drag
              ? interaction.drag.over
                ? interaction.drag.problem
                  ? 'invalid'
                  : 'over'
                : 'ready'
              : undefined
          }
        >
          {volumeMl > 0 && <title>在容器内划动搅拌</title>}
        </path>
      )}
    </svg>
  )
}

function Backdrop() {
  return (
    <svg className="scenery" viewBox="0 0 734 490" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="wall" x2="0" y2="1">
          <stop stopColor="#eef6fa" />
          <stop offset=".72" stopColor="#e4f1f6" />
          <stop offset="1" stopColor="#d6e6ed" />
        </linearGradient>
        <linearGradient id="table" x2=".15" y2="1">
          <stop stopColor="#d6e7ed" />
          <stop offset=".22" stopColor="#edf5f8" />
          <stop offset="1" stopColor="#f9fbfc" />
        </linearGradient>
        <linearGradient id="light" x2=".9" y2=".25">
          <stop stopColor="#fff" stopOpacity=".1" />
          <stop offset=".33" stopColor="#fff" stopOpacity=".8" />
          <stop offset="1" stopColor="#fff" stopOpacity=".04" />
        </linearGradient>
        <pattern id="tile" patternUnits="userSpaceOnUse" width="104" height="84">
          <path d="M104 0H0V84" fill="none" stroke="#c8dce5" strokeWidth="2.3" />
          <path d="M0 83H103V0" fill="none" stroke="white" strokeWidth="1.3" />
        </pattern>
        <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4.5" />
        </filter>
        <filter id="haze">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
        <linearGradient id="supply">
          <stop stopColor="#7e9aa4" />
          <stop offset=".25" stopColor="#e8f6f9" />
          <stop offset=".53" stopColor="#d0e5ef" />
          <stop offset="1" stopColor="#84a9bc" />
        </linearGradient>
      </defs>
      <rect width="734" height="490" fill="url(#wall)" />
      <rect width="734" height="357" fill="url(#tile)" opacity=".48" filter="url(#haze)" />
      <rect width="734" height="360" fill="url(#light)" />
      <path d="M0 0H220L0 306ZM272 0H349L85 362H0Z" fill="white" opacity=".32" filter="url(#soft)" />
      <path d="M0 345H734V364H0Z" fill="#ccdee7" opacity=".75" filter="url(#soft)" />
      <path d="M0 356H734V490H0Z" fill="url(#table)" />
      <g filter="url(#soft)" opacity=".55">
        <ellipse cx="70" cy="372" rx="110" ry="6" fill="#8eacb8" />
        <g transform="translate(-23 175)">
          <path d="M32 2H72V34Q99 51 99 60V176Q99 191 88 191H14Q6 191 6 176V60Q6 52 32 34Z" fill="#b28a6f" />
          <rect x="27" width="51" height="27" fill="#5b6464" rx="5" />
          <rect x="10" y="87" width="85" height="72" fill="#feffff" />
          <path d="M23 41v140" stroke="#fff" strokeWidth="10" opacity=".44" />
        </g>
        <g transform="translate(89 243)">
          <path
            d="M21 3H48V23Q65 29 65 40V119Q65 126 52 126H7Q2 126 2 119V40Q2 32 21 23Z"
            fill="url(#supply)"
            stroke="#acc4cd"
            strokeWidth="2"
          />
          <rect x="16" width="37" height="18" fill="#417588" rx="3" />
          <rect x="5" y="64" width="57" height="38" fill="#fff" />
        </g>
        <g transform="translate(586 220)">
          <ellipse cx="110" cy="154" rx="115" ry="6" fill="#7396a6" />
          {['#7cb5c4', '#dcb36a', '#81b4c6', '#83a7bc'].map((color, i) => (
            <g key={i} transform={'translate(' + (i * 39 + 21) + ' ' + (i % 2) * 12 + ')'}>
              <path d="M0 0V110a12 12 0 1 0 24 0V0" fill="url(#supply)" stroke="#91acbb" strokeWidth="2" />
              <path d="M3 56V110a9 9 0 1 0 18 0V56Z" fill={color} />
              <rect x="-3" width="30" height="5" rx="2" fill="#6894a8" />
            </g>
          ))}
          <path d="M0 38H180V52H0ZM5 136H180V151H5ZM6 52H15V136H6Z" fill="#768f9c" />
        </g>
      </g>
    </svg>
  )
}

function Pipette({ drop }: { drop: boolean }) {
  return (
    <g transform="translate(375 114) rotate(49) scale(.86)">
      <defs>
        <linearGradient id="rubber">
          <stop stopColor="#263e50" />
          <stop offset=".27" stopColor="#638093" />
          <stop offset=".47" stopColor="#405a70" />
          <stop offset=".8" stopColor="#203749" />
          <stop offset="1" stopColor="#162c40" />
        </linearGradient>
        <linearGradient id="stem">
          <stop stopColor="#78a6b6" />
          <stop offset=".18" stopColor="white" />
          <stop offset=".5" stopColor="#d7f2fa" />
          <stop offset=".83" stopColor="#a5c7d4" />
          <stop offset="1" stopColor="#739aaa" />
        </linearGradient>
      </defs>
      <g className={drop ? 'dosing' : undefined}>
        <path d="M-9 -119V-35L-3 -3Q0 2 3 -3L9 -35V-119Z" stroke="#779ab0" strokeWidth="1.5" fill="url(#stem)" />
        <path d="M-6 -80H6V-36L1 -3H-1L-6 -36Z" fill="#69cfe3" opacity=".78" />
        <path d="M-5 -107V-36L-1 -11" fill="none" stroke="white" strokeWidth="2.3" />
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={'M8 ' + (-100 + 8 * i) + 'h' + (i % 2 ? -5 : -9)} stroke="#5c7f93" strokeWidth="1.4" />
        ))}
        <path
          d="M-13 -119L-17 -167Q-18 -186 0 -186Q18 -186 17 -167L13 -119Z"
          stroke="#244459"
          fill="url(#rubber)"
          strokeWidth="1.5"
        />
        <path
          d="M-9 -168Q-10 -176 -4 -178M-9 -162L-8 -135"
          fill="none"
          stroke="#94b6ce"
          strokeWidth="3"
          strokeOpacity=".5"
          strokeLinecap="round"
        />
        <rect x="-18" y="-128" width="36" height="13" fill="url(#rubber)" rx="4" stroke="#172e42" />
        <rect x="-14" y="-115" width="28" height="7" fill="url(#stem)" rx="2" stroke="#4f6e7e" />
      </g>
    </g>
  )
}

export function Scene({
  vessel,
  volumeMl,
  tool,
  motion,
  phenomena,
  ...interaction
}: {
  vessel: Vessel
  volumeMl: number
  tool: Tool
  motion: Motion
  phenomena: Phenomena
} & Interaction) {
  const { drag, swing } = interaction
  const active = motion.kind
  const staging = drag?.over && !drag.problem
  const id = staging ? drag.action.reagentId : motion.reagentId
  const pouring = staging ? drag.action.kind === 'pour' : !drag && active === 'pour'
  const stirring = swing !== null || (!drag && active === 'stir')
  const dy = vessel === 'tube' ? -45 : vessel === 'flask' ? -21 : 0
  const scale = vessel === 'tube' ? 0.6 : vessel === 'flask' ? 0.8 : 1
  const height = level(vessel, volumeMl / vessels[vessel].capacityMl)
  const initialY = level(vessel, (motion.before?.volumeMl ?? volumeMl) / vessels[vessel].capacityMl)
  const action = drag?.action
  const label =
    action &&
    reagent(action.reagentId).formula +
      ' · ' +
      action.volumeMl +
      ' mL' +
      (action.molPerL === null ? '' : ' · ' + action.molPerL + ' mol/L')
  const rodX = vessel === 'beaker' ? 354 : 365
  const rod =
    'M' +
    (vessel === 'beaker' ? '476 66' : '375 70') +
    'L' +
    (rodX + (swing ?? 0) * (vessel === 'beaker' ? 57 : 13)) +
    ' ' +
    (409 - dy)
  return (
    <div
      className="scene-art"
      role="img"
      aria-label={vessels[vessel].name + '，累计加入 ' + volumeMl + ' mL，液位示意'}
    >
      <Backdrop />
      {drag && (
        <div className="drop-message" data-invalid={!!drag.problem} aria-hidden="true">
          {drag.problem ??
            (drag.over ? '松手' + (action?.kind === 'drop' ? '滴入' : '加入') : '拖向') + vessels[vessel].name}
          <small>{label}</small>
        </div>
      )}
      <div className="drawing">
        <Glassware
          vessel={vessel}
          volumeMl={volumeMl}
          motion={motion}
          phenomena={phenomena}
          interaction={interaction}
        />
        <svg viewBox="0 0 734 490" className="instruments" key={motion.key} aria-hidden="true">
          <g transform={'translate(0 ' + dy + ')'}>
            {!drag && !stirring && !pouring && (tool === 'drop' || active === 'drop') && (
              <>
                <g transform={'translate(375 114) scale(' + scale + ') translate(-375 -114)'}>
                  <Pipette drop={active === 'drop'} />
                </g>
                <g
                  className={active === 'drop' ? 'dropping' : undefined}
                  style={{ '--fall': height - 130 - dy + 'px' } as CSSProperties}
                >
                  <path
                    d="M374 117q-10 14-5 18a7 7 0 0 0 10-1q4-4-5-17"
                    fill="#62cde5"
                    stroke="#299fc2"
                    strokeWidth="1.4"
                  />
                  <path d="M372 126l-2 5" stroke="#f3fdff" strokeWidth="2" strokeLinecap="round" />
                </g>
              </>
            )}
            {id && !stirring && (staging || pouring) && (
              <g className={staging ? 'poised' : 'pouring-bottle'}>
                <g transform={'translate(374 114) rotate(-114) scale(' + 2.8 * scale + ') translate(-20 -8)'}>
                  <Bottle item={reagent(id)} labeled open />
                </g>
                {!staging && (
                  <path
                    className="stream"
                    d={'M374 114V' + (initialY - dy)}
                    fill="none"
                    stroke={id === 'cuso4' ? '#548edd' : '#60c3de'}
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                )}
              </g>
            )}
            {!drag && (stirring || (tool === 'stir' && !pouring)) && (
              <g className={active === 'stir' ? 'stirring' : undefined}>
                <path d={rod} stroke="#7ca4b7" strokeWidth="11" strokeLinecap="round" opacity=".8" />
                <path d={rod} stroke="#f9feff" strokeWidth="6" strokeLinecap="round" opacity=".73" />
              </g>
            )}
            {!drag && !stirring && !pouring && tool === 'measure' && (
              <g transform="translate(368 70)">
                <rect
                  x="-7"
                  y="35"
                  width="14"
                  height={Math.min(303, height - 80) - dy}
                  rx="6"
                  fill="#98b5bd"
                  stroke="#416479"
                />
                <rect x="-18" y="-12" width="36" height="72" rx="7" fill="#265762" />
                <rect x="-13" y="1" width="26" height="22" rx="3" fill="#e7f8ea" />
                <text x="0" y="17" textAnchor="middle">
                  —
                </text>
                <circle cy="41" r="6" fill="#4bb6aa" />
              </g>
            )}
          </g>
          {!drag && !stirring && !pouring && tool === 'heat' && (
            <g>
              <rect x="202" y="424" width="330" height="28" rx="10" fill="#7b929e" />
              <rect x="212" y="419" width="310" height="8" rx="4" fill="#405567" />
              <rect
                className={active === 'heat' ? 'heating' : undefined}
                x="220"
                y="419"
                width="294"
                height="5"
                rx="3"
                fill="#ed9350"
              />
              <circle cx="502" cy="439" r="8" fill="#ebf0f0" />
              <circle cx="230" cy="438" r="4" fill="#fff6da" />
            </g>
          )}
        </svg>
      </div>
    </div>
  )
}
