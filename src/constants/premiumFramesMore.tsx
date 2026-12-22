import type { ReactNode } from 'react'

/*
  Рамки аватара Premium, вторая партия (8 штук). Вся графика своя, простые
  SVG-фигуры без чужих персонажей и эмблем. Система координат та же, что в
  constants/premium.tsx: viewBox 0 0 140 140, аватар круг r=50 в (70,70),
  декор рисуется снаружи круга. Анимации (pg-sway, pg-twinkle, pg-orbit,
  pg-flicker, pg-pulse) объявлены в PREMIUM_ANIMATIONS_CSS.
*/

interface ArtProps {
  animated: boolean
}

const rad = (deg: number) => (deg * Math.PI) / 180
const at = (deg: number, r: number) => ({ x: 70 + Math.cos(rad(deg)) * r, y: 70 + Math.sin(rad(deg)) * r })

// Лавровый венок: листья по двум дугам снизу вверх, как венок победителя.
export function FrameLaurel({ animated }: ArtProps) {
  const leaves: ReactNode[] = []
  for (let i = 0; i < 9; i++) {
    const a = 108 + i * 18
    for (const side of [1, -1]) {
      const deg = side === 1 ? a : 180 - a
      const p = at(deg, 55)
      leaves.push(
        <g key={`${i}-${side}`} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90 + side * 28})`}>
          <g className={animated ? 'pg-sway' : undefined} style={{ animationDelay: `${i * 0.2}s` }}>
            <ellipse rx="3.4" ry="8" fill={i % 2 ? '#facc15' : '#eab308'} stroke="#a16207" strokeWidth="0.7" />
          </g>
        </g>,
      )
    }
  }
  return (
    <>
      <circle cx="70" cy="70" r="53" fill="none" stroke="#ca8a04" strokeWidth="1.2" opacity="0.6" />
      {leaves}
      <circle cx="70" cy="128" r="4" fill="#facc15" stroke="#a16207" strokeWidth="0.8" />
    </>
  )
}

// Пламя: языки по всему кольцу, внутри светлее.
export function FrameFlame({ animated }: ArtProps) {
  const tongues = Array.from({ length: 14 }, (_, i) => {
    const deg = (i / 14) * 360
    const p = at(deg, 51)
    const big = i % 2 === 0
    return (
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}>
        <g className={animated ? 'pg-flicker' : undefined} style={{ animationDelay: `${(i % 5) * 0.18}s` }}>
          <path d={big ? 'M-6 0 C-8 -10 0 -12 0 -24 C4 -13 8 -8 6 0 Z' : 'M-5 0 C-6 -7 0 -9 0 -16 C3 -9 6 -6 5 0 Z'} fill="#f97316" stroke="#dc2626" strokeWidth="0.8" />
          <path d={big ? 'M-3 0 C-4 -6 0 -8 0 -14 C2 -8 4 -5 3 0 Z' : 'M-2.4 0 C-3 -4 0 -5 0 -9 C1.6 -5 3 -3 2.4 0 Z'} fill="#fde047" />
        </g>
      </g>
    )
  })
  return (
    <>
      <circle cx="70" cy="70" r="51" fill="none" stroke="#ef4444" strokeWidth="1.6" opacity="0.7" />
      {tongues}
    </>
  )
}

// Лёд: острые кристаллы по кольцу и искорки.
export function FrameFrost({ animated }: ArtProps) {
  const spikes = Array.from({ length: 12 }, (_, i) => {
    const deg = (i / 12) * 360
    const p = at(deg, 51)
    const len = i % 2 === 0 ? 20 : 12
    return (
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}>
        <path d={`M-5 0 L0 -${len} L5 0 Z`} fill={i % 2 === 0 ? '#bae6fd' : '#e0f2fe'} stroke="#38bdf8" strokeWidth="0.9" />
        <path d={`M0 0 L0 -${len - 3}`} stroke="#ffffff" strokeWidth="0.8" opacity="0.8" />
      </g>
    )
  })
  return (
    <>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#7dd3fc" strokeWidth="2" opacity="0.8" />
      {spikes}
      {[[14, 30], [128, 24], [10, 112], [130, 114]].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="1.6" fill="#ffffff" className={animated ? 'pg-twinkle' : undefined} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
    </>
  )
}

// Неон: два светящихся кольца, внешнее медленно вращается.
export function FrameNeon({ animated }: ArtProps) {
  return (
    <>
      <circle cx="70" cy="70" r="54" fill="none" stroke="#22d3ee" strokeWidth="3.4" opacity="0.35" />
      <circle cx="70" cy="70" r="54" fill="none" stroke="#67e8f9" strokeWidth="1.6" />
      <g className={animated ? 'pg-orbit' : undefined} style={{ transformOrigin: '70px 70px' }}>
        <circle cx="70" cy="70" r="60" fill="none" stroke="#e879f9" strokeWidth="2.4" strokeDasharray="14 9" strokeLinecap="round" />
      </g>
      <circle cx="70" cy="70" r="47.5" fill="none" stroke="#22d3ee" strokeWidth="1" opacity="0.6" />
    </>
  )
}

// Сердечки по кольцу.
export function FrameHearts({ animated }: ArtProps) {
  const hearts = Array.from({ length: 10 }, (_, i) => {
    const deg = (i / 10) * 360 + 10
    const p = at(deg, 56)
    const s = i % 2 ? 0.9 : 1.25
    return (
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}>
        <g className={animated ? 'pg-pulse' : undefined} style={{ animationDelay: `${i * 0.25}s` }}>
          <path d="M0 4 C-8 -2 -7 -9 0 -5 C7 -9 8 -2 0 4 Z" transform={`scale(${s})`} fill={i % 2 ? '#fda4af' : '#fb7185'} stroke="#be123c" strokeWidth="0.7" />
        </g>
      </g>
    )
  })
  return (
    <>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#fda4af" strokeWidth="1.5" opacity="0.6" />
      {hearts}
    </>
  )
}

// Молнии на четырёх сторонах и жёлтое кольцо пунктиром.
export function FrameThunder({ animated }: ArtProps) {
  return (
    <>
      <circle cx="70" cy="70" r="53" fill="none" stroke="#facc15" strokeWidth="2.2" strokeDasharray="8 5" opacity="0.85" />
      {[45, 135, 225, 315].map((deg, i) => {
        const p = at(deg, 58)
        return (
          <g key={deg} transform={`translate(${p.x} ${p.y}) rotate(${deg - 45})`}>
            <g className={animated ? 'pg-twinkle' : undefined} style={{ animationDelay: `${i * 0.35}s` }}>
              <path d="M2 -14 L-7 2 L-1 2 L-4 14 L8 -3 L2 -3 Z" fill="#fde047" stroke="#a16207" strokeWidth="1" strokeLinejoin="round" />
            </g>
          </g>
        )
      })}
    </>
  )
}

// Месяц и звёзды: серп сверху справа, рамка в индиго.
export function FrameMoon({ animated }: ArtProps) {
  return (
    <>
      <defs>
        <mask id="pgMoonMask">
          <rect width="140" height="140" fill="#fff" />
          <circle cx="118" cy="24" r="15" fill="#000" />
        </mask>
      </defs>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#818cf8" strokeWidth="2" opacity="0.7" />
      <circle cx="110" cy="28" r="19" fill="#e0e7ff" stroke="#6366f1" strokeWidth="1" mask="url(#pgMoonMask)" />
      {[[22, 22, 2.2], [36, 8, 1.4], [12, 70, 1.6], [128, 82, 1.8], [100, 128, 1.4], [30, 122, 2]].map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="#c7d2fe" className={animated ? 'pg-twinkle' : undefined} style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
    </>
  )
}

// Листья: венок из зелёных листьев с тонкой веточкой по кольцу.
export function FrameLeaf({ animated }: ArtProps) {
  const leaves = Array.from({ length: 14 }, (_, i) => {
    const deg = (i / 14) * 360
    const p = at(deg, 54)
    return (
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90 + (i % 2 ? 40 : -40)})`}>
        <g className={animated ? 'pg-sway' : undefined} style={{ animationDelay: `${i * 0.22}s` }}>
          <path d="M0 0 C-7 -5 -6 -15 0 -19 C6 -15 7 -5 0 0 Z" fill={i % 3 === 0 ? '#22c55e' : i % 3 === 1 ? '#4ade80' : '#16a34a'} stroke="#166534" strokeWidth="0.7" />
          <path d="M0 -1 L0 -15" stroke="#166534" strokeWidth="0.6" opacity="0.7" />
        </g>
      </g>
    )
  })
  return (
    <>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#16a34a" strokeWidth="1.6" opacity="0.8" />
      {leaves}
    </>
  )
}
