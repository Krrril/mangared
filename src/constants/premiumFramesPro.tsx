import type { ReactNode } from 'react'

/*
  Рамки аватара Premium, третья версия: объёмные, со свечением и частицами.
  Вся графика нарисована с нуля (SVG + градиенты + фильтр свечения), без чужих
  персонажей и эмблем. Система координат та же: viewBox 0 0 140 140, аватар это
  круг r=50 в (70,70), декор рисуется снаружи круга. Анимации (pg-*) объявлены
  в PREMIUM_ANIMATIONS_CSS (constants/premium.tsx).

  Правило для анимации: позицию задаёт внешняя <g transform=...>, а CSS-анимацию
  несёт ВНУТРЕННЯЯ <g>. Анимация transform перекрывает SVG-атрибут transform на
  том же элементе, и всё схлопнулось бы в точку (0,0).
*/

interface ArtProps {
  animated: boolean
}

const rad = (deg: number) => (deg * Math.PI) / 180
const at = (deg: number, r: number) => ({ x: 70 + Math.cos(rad(deg)) * r, y: 70 + Math.sin(rad(deg)) * r })

/** Фильтр мягкого свечения: размытая копия под резким оригиналом. */
function Glow({ id, std = 2.2 }: { id: string; std?: number }) {
  return (
    <filter id={id} x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation={std} result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  )
}

function Sparkle({ x, y, s = 3, fill = '#fff', animated, delay = 0 }: { x: number; y: number; s?: number; fill?: string; animated: boolean; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path className={animated ? 'pg-twinkle' : undefined} style={{ animationDelay: `${delay}s` }} d={`M0 ${-s} Q0 0 ${s} 0 Q0 0 0 ${s} Q0 0 ${-s} 0 Q0 0 0 ${-s} Z`} fill={fill} />
    </g>
  )
}

// ---------------------------------------------------------------- ОГОНЬ
export function FrameFlame({ animated }: ArtProps) {
  const outer: ReactNode[] = []
  const inner: ReactNode[] = []
  const N = 18
  for (let i = 0; i < N; i++) {
    const deg = (i / N) * 360
    const p = at(deg, 50.5)
    const tall = i % 3 === 0 ? 1.25 : i % 3 === 1 ? 0.9 : 1.05
    const t = `translate(${p.x} ${p.y}) rotate(${deg + 90}) scale(${tall})`
    const delay = `${(i % 6) * 0.16}s`
    outer.push(
      <g key={`o${i}`} transform={t}>
        <g className={animated ? 'pg-flicker' : undefined} style={{ animationDelay: delay }}>
          <path d="M-7.5 1 C-10 -9 -2 -13 -1 -26 C4 -17 9 -12 7.5 1 Z" fill="url(#fl-body)" />
        </g>
      </g>,
    )
    inner.push(
      <g key={`i${i}`} transform={t}>
        <g className={animated ? 'pg-flicker' : undefined} style={{ animationDelay: `${(i % 6) * 0.16 + 0.08}s` }}>
          <path d="M-3.8 1 C-5 -5 -1 -8 -0.5 -15 C2 -9 4.6 -6 3.8 1 Z" fill="url(#fl-core)" />
        </g>
      </g>,
    )
  }
  const embers = Array.from({ length: 10 }, (_, i) => {
    const p = at(i * 36 + 12, 58)
    return (
      <g key={i} transform={`translate(${p.x} ${p.y})`}>
        <circle r={i % 2 ? 1.1 : 1.6} fill="#fde68a" className={animated ? 'pg-rise' : undefined} style={{ animationDelay: `${i * 0.37}s` }} />
      </g>
    )
  })
  return (
    <>
      <defs>
        <linearGradient id="fl-body" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#b91c1c" />
          <stop offset="0.45" stopColor="#f97316" />
          <stop offset="1" stopColor="#fbbf24" />
        </linearGradient>
        <linearGradient id="fl-core" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#fffbeb" />
        </linearGradient>
        <Glow id="fl-glow" std={3} />
      </defs>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#f97316" strokeWidth="5" opacity="0.55" filter="url(#fl-glow)" />
      <circle cx="70" cy="70" r="51" fill="none" stroke="#fbbf24" strokeWidth="1.4" />
      <g filter="url(#fl-glow)">{outer}</g>
      {inner}
      {embers}
    </>
  )
}

// ----------------------------------------------------------------- ЛЁД
export function FrameFrost({ animated }: ArtProps) {
  const shards: ReactNode[] = []
  const N = 14
  for (let i = 0; i < N; i++) {
    const deg = (i / N) * 360 + 6
    const p = at(deg, 51)
    const long = i % 2 === 0
    const h = long ? 19 : 11
    shards.push(
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}>
        <path d={`M-4.2 1 L-1.2 ${-h * 0.62} L0 ${-h} L1.6 ${-h * 0.6} L4.2 1 Z`} fill="url(#fr-shard)" stroke="#e0f2fe" strokeWidth="0.7" strokeLinejoin="round" />
        <path d={`M-0.4 0 L0 ${-h * 0.8} L1 0 Z`} fill="#fff" opacity="0.65" />
      </g>,
    )
  }
  return (
    <>
      <defs>
        <linearGradient id="fr-shard" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="0.6" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#f0f9ff" />
        </linearGradient>
        <linearGradient id="fr-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0f9ff" />
          <stop offset="0.5" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#e0f2fe" />
        </linearGradient>
        <Glow id="fr-glow" std={2.6} />
      </defs>
      <circle cx="70" cy="70" r="55" fill="none" stroke="#bae6fd" strokeWidth="6" opacity="0.28" filter="url(#fr-glow)" strokeDasharray="2 5" />
      <circle cx="70" cy="70" r="51.5" fill="none" stroke="url(#fr-ring)" strokeWidth="3.6" filter="url(#fr-glow)" />
      {shards}
      <Sparkle x={16} y={34} s={4} fill="#e0f2fe" animated={animated} />
      <Sparkle x={124} y={26} s={3.2} fill="#fff" animated={animated} delay={0.7} />
      <Sparkle x={126} y={108} s={4.2} fill="#e0f2fe" animated={animated} delay={1.3} />
      <Sparkle x={14} y={104} s={2.8} fill="#fff" animated={animated} delay={0.3} />
    </>
  )
}

// --------------------------------------------------------------- САКУРА
function Blossom({ x, y, s = 1, rot = 0 }: { x: number; y: number; s?: number; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((r) => (
        <path key={r} d="M0 0 C-5 -3 -5.5 -9 0 -10.5 C5.5 -9 5 -3 0 0 Z" transform={`rotate(${r})`} fill="url(#sk-petal)" stroke="#f472b6" strokeWidth="0.5" />
      ))}
      <circle r="1.8" fill="#be185d" />
      {[0, 72, 144, 216, 288].map((r) => (
        <circle key={r} cx={Math.cos(rad(r - 90)) * 3.2} cy={Math.sin(rad(r - 90)) * 3.2} r="0.5" fill="#fde68a" />
      ))}
    </g>
  )
}

export function FrameSakura({ animated }: ArtProps) {
  const falling = Array.from({ length: 7 }, (_, i) => {
    const p = at(200 + i * 52, 60 + (i % 2) * 4)
    return (
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${i * 47})`}>
        <path
          className={animated ? 'pg-fall' : undefined}
          style={{ animationDelay: `${i * 0.55}s` }}
          d="M0 0 C-3 -2 -3.4 -6 0 -7 C3.4 -6 3 -2 0 0 Z"
          fill="#fbcfe8"
          stroke="#f472b6"
          strokeWidth="0.4"
        />
      </g>
    )
  })
  return (
    <>
      <defs>
        <radialGradient id="sk-petal" cx="0.5" cy="1" r="1">
          <stop offset="0" stopColor="#f472b6" />
          <stop offset="0.55" stopColor="#fbcfe8" />
          <stop offset="1" stopColor="#fff1f7" />
        </radialGradient>
        <Glow id="sk-glow" std={2.4} />
      </defs>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#f9a8d4" strokeWidth="3" opacity="0.6" filter="url(#sk-glow)" />
      <circle cx="70" cy="70" r="51" fill="none" stroke="#fbcfe8" strokeWidth="1" />
      {/* ветка сверху справа */}
      <g stroke="#7c4a2d" strokeLinecap="round" fill="none">
        <path d="M96 16 C116 20 130 40 130 64" strokeWidth="3.6" />
        <path d="M118 28 C124 24 130 24 134 28" strokeWidth="1.8" />
        <path d="M126 46 C130 44 134 46 136 50" strokeWidth="1.6" />
        <path d="M104 18 C106 12 110 10 114 10" strokeWidth="1.6" />
      </g>
      <Blossom x={100} y={16} s={1.15} rot={10} />
      <Blossom x={117} y={27} s={1.3} rot={-20} />
      <Blossom x={129} y={46} s={1.2} rot={30} />
      <Blossom x={131} y={64} s={1} rot={-10} />
      <Blossom x={135} y={28} s={0.8} rot={50} />
      <Blossom x={114} y={10} s={0.8} rot={0} />
      {/* малая ветка снизу слева */}
      <g stroke="#7c4a2d" strokeLinecap="round" fill="none">
        <path d="M30 118 C20 108 12 98 12 88" strokeWidth="2.6" />
      </g>
      <Blossom x={29} y={118} s={1} rot={20} />
      <Blossom x={17} y={104} s={1.1} rot={-30} />
      <Blossom x={12} y={89} s={0.9} rot={15} />
      {falling}
    </>
  )
}

// --------------------------------------------------------------- ЛИСТВА
function Leaf({ x, y, rot, s = 1, tone = 0 }: { x: number; y: number; rot: number; s?: number; tone?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M0 0 C-6 -4 -6 -13 0 -18 C6 -13 6 -4 0 0 Z" fill={tone ? 'url(#lf-b)' : 'url(#lf-a)'} stroke="#14532d" strokeWidth="0.5" />
      <path d="M0 0 L0 -15" stroke="#14532d" strokeWidth="0.5" opacity="0.7" />
      <path d="M0 -6 L-2.6 -9 M0 -6 L2.6 -9 M0 -10 L-2 -12.4 M0 -10 L2 -12.4" stroke="#14532d" strokeWidth="0.4" opacity="0.55" />
    </g>
  )
}

export function FrameLeaf({ animated }: ArtProps) {
  const vine = Array.from({ length: 121 }, (_, i) => {
    const th = (i / 120) * Math.PI * 2
    const r = 52.5 + 2 * Math.sin(th * 9)
    return `${i ? 'L' : 'M'}${(70 + Math.cos(th) * r).toFixed(1)} ${(70 + Math.sin(th) * r).toFixed(1)}`
  }).join(' ')
  const leaves: ReactNode[] = []
  const N = 16
  for (let i = 0; i < N; i++) {
    const deg = (i / N) * 360
    const p = at(deg, 53)
    const out = i % 2 === 0
    leaves.push(
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90 + (out ? 26 : -26)})`}>
        <g className={animated ? 'pg-sway' : undefined} style={{ animationDelay: `${(i % 5) * 0.4}s` }}>
          <Leaf x={0} y={0} rot={0} s={out ? 1.05 : 0.8} tone={i % 3 === 0 ? 1 : 0} />
        </g>
      </g>,
    )
  }
  const flowers = [30, 118, 205, 292].map((deg, i) => {
    const p = at(deg, 56)
    return (
      <g key={deg} transform={`translate(${p.x} ${p.y})`}>
        {[0, 72, 144, 216, 288].map((r) => (
          <circle key={r} cx={Math.cos(rad(r)) * 2.6} cy={Math.sin(rad(r)) * 2.6} r="2.1" fill={i % 2 ? '#fef9c3' : '#fff'} stroke="#ca8a04" strokeWidth="0.3" />
        ))}
        <circle r="1.5" fill="#f59e0b" />
      </g>
    )
  })
  return (
    <>
      <defs>
        <linearGradient id="lf-a" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#15803d" />
          <stop offset="1" stopColor="#86efac" />
        </linearGradient>
        <linearGradient id="lf-b" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#166534" />
          <stop offset="1" stopColor="#4ade80" />
        </linearGradient>
        <Glow id="lf-glow" std={2.2} />
      </defs>
      <circle cx="70" cy="70" r="53" fill="none" stroke="#4ade80" strokeWidth="4" opacity="0.4" filter="url(#lf-glow)" />
      <path d={vine} fill="none" stroke="#166534" strokeWidth="2.8" strokeLinecap="round" />
      <path d={vine} fill="none" stroke="#4ade80" strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
      {leaves}
      {flowers}
    </>
  )
}

// -------------------------------------------------------------- МОЛНИЯ
export function FrameThunder({ animated }: ArtProps) {
  const bolts = Array.from({ length: 9 }, (_, i) => {
    const deg = (i / 9) * 360 + 8
    const a = at(deg, 52)
    const mid1 = at(deg + (i % 2 ? 7 : -7), 59)
    const mid2 = at(deg + (i % 2 ? -5 : 5), 63)
    const tip = at(deg + (i % 2 ? 3 : -3), 69)
    const d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${mid1.x.toFixed(1)} ${mid1.y.toFixed(1)} L${mid2.x.toFixed(1)} ${mid2.y.toFixed(1)} L${tip.x.toFixed(1)} ${tip.y.toFixed(1)}`
    return (
      <g key={i} className={animated ? 'pg-flash' : undefined} style={{ animationDelay: `${(i % 5) * 0.23}s` }}>
        <path d={d} fill="none" stroke="#facc15" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round" opacity="0.45" filter="url(#th-glow)" />
        <path d={d} fill="none" stroke="#fffbeb" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
      </g>
    )
  })
  // зубчатое кольцо вокруг аватара
  const zig = Array.from({ length: 49 }, (_, i) => {
    const deg = (i / 48) * 360
    const p = at(deg, i % 2 ? 50.2 : 54)
    return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  }).join(' ')
  return (
    <>
      <defs>
        <Glow id="th-glow" std={2.4} />
      </defs>
      <path d={zig} fill="none" stroke="#facc15" strokeWidth="2.2" strokeLinejoin="round" filter="url(#th-glow)" className={animated ? 'pg-flash' : undefined} />
      <path d={zig} fill="none" stroke="#fffbeb" strokeWidth="0.9" strokeLinejoin="round" />
      {bolts}
      <Sparkle x={20} y={24} s={3} fill="#fef08a" animated={animated} />
      <Sparkle x={122} y={118} s={3.4} fill="#fef08a" animated={animated} delay={0.6} />
    </>
  )
}

// --------------------------------------------------------------- ЦЕПИ
export function FrameChains({ animated }: ArtProps) {
  const links: ReactNode[] = []
  const N = 22
  for (let i = 0; i < N; i++) {
    const deg = (i / N) * 360
    const p = at(deg, 53.5)
    const flat = i % 2 === 0
    links.push(
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}>
        {flat ? (
          <rect x="-6.4" y="-3.6" width="12.8" height="7.2" rx="3.6" fill="none" stroke="url(#ch-steel)" strokeWidth="2.6" />
        ) : (
          <rect x="-2" y="-4.4" width="4" height="8.8" rx="2" fill="url(#ch-steel)" stroke="#475569" strokeWidth="0.5" />
        )}
      </g>,
    )
  }
  return (
    <>
      <defs>
        <linearGradient id="ch-steel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f1f5f9" />
          <stop offset="0.45" stopColor="#94a3b8" />
          <stop offset="1" stopColor="#475569" />
        </linearGradient>
        <Glow id="ch-glow" std={2.6} />
      </defs>
      {/* красный отсвет «печати» под цепью */}
      <circle cx="70" cy="70" r="49" fill="none" stroke="#ef4444" strokeWidth="2" opacity="0.7" filter="url(#ch-glow)" className={animated ? 'pg-glow' : undefined} />
      {links}
      {/* оборванный конец цепи с замком снизу */}
      <g transform="translate(70 121)">
        <g className={animated ? 'pg-sway' : undefined} style={{ transformOrigin: '0px 0px' }}>
          <rect x="-2" y="0" width="4" height="8" rx="2" fill="url(#ch-steel)" stroke="#475569" strokeWidth="0.5" />
          <rect x="-5.5" y="7" width="11" height="6.4" rx="3.2" fill="none" stroke="url(#ch-steel)" strokeWidth="2.4" />
          <rect x="-6" y="14" width="12" height="9" rx="1.6" fill="#facc15" stroke="#a16207" strokeWidth="0.8" />
          <circle cx="0" cy="18.2" r="1.3" fill="#7c2d12" />
        </g>
      </g>
    </>
  )
}

// ---------------------------------------------------------- КОШАЧЬИ УШКИ
export function FrameCatEars({ animated }: ArtProps) {
  return (
    <>
      <defs>
        <linearGradient id="ce-fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
        <Glow id="ce-glow" std={2} />
      </defs>
      <circle cx="70" cy="70" r="51.5" fill="none" stroke="#fdba74" strokeWidth="2.4" opacity="0.8" />
      <circle cx="70" cy="70" r="53" fill="none" stroke="#fb923c" strokeWidth="5" opacity="0.18" filter="url(#ce-glow)" />
      {/* левое ухо */}
      <g className={animated ? 'pg-twitch' : undefined} style={{ transformOrigin: '44px 38px' }}>
        <path d="M30 46 C26 28 30 12 36 4 C46 8 58 18 62 30 Z" fill="url(#ce-fur)" stroke="#b45309" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M36 40 C34 28 36 18 38 12 C45 15 52 22 55 30 Z" fill="#fda4af" stroke="#fb7185" strokeWidth="0.8" />
        <path d="M39 8 L37 16 M43 10 L41 17" stroke="#b45309" strokeWidth="1" strokeLinecap="round" opacity="0.8" />
      </g>
      {/* правое ухо */}
      <g className={animated ? 'pg-twitch' : undefined} style={{ transformOrigin: '96px 38px', animationDelay: '1.4s' }}>
        <path d="M110 46 C114 28 110 12 104 4 C94 8 82 18 78 30 Z" fill="url(#ce-fur)" stroke="#b45309" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M104 40 C106 28 104 18 102 12 C95 15 88 22 85 30 Z" fill="#fda4af" stroke="#fb7185" strokeWidth="0.8" />
        <path d="M101 8 L103 16 M97 10 L99 17" stroke="#b45309" strokeWidth="1" strokeLinecap="round" opacity="0.8" />
      </g>
      {/* усы */}
      <g stroke="#fde68a" strokeWidth="1.1" strokeLinecap="round" opacity="0.95">
        <path d="M14 66 L2 62 M14 72 L1 73 M15 78 L3 84" />
        <path d="M126 66 L138 62 M126 72 L139 73 M125 78 L137 84" />
      </g>
      {/* хвост */}
      <path d="M104 112 C128 114 134 96 122 90 C114 87 111 96 118 98" fill="none" stroke="#b45309" strokeWidth="9" strokeLinecap="round" />
      <path d="M104 112 C128 114 134 96 122 90 C114 87 111 96 118 98" fill="none" stroke="url(#ce-fur)" strokeWidth="6.6" strokeLinecap="round" className={animated ? 'pg-sway' : undefined} style={{ transformOrigin: '104px 112px' }} />
      <path d="M126 103 L131 100 M123 108 L129 107" stroke="#b45309" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M22 30 c-2-3 -6-1 -4 3 c1 2 4 4 4 4 s3-2 4-4 c2-4 -2-6 -4-3z" fill="#fb7185" opacity="0.9" transform="translate(-4 4) scale(0.9)" className={animated ? 'pg-pulse' : undefined} style={{ transformOrigin: '22px 34px' }} />
    </>
  )
}

// ----------------------------------------------------------------- ЛИСА
export function FrameKitsune({ animated }: ArtProps) {
  const tails = [
    { d: 'M96 104 C120 108 138 96 134 76', rot: 0 },
    { d: 'M92 110 C112 126 134 120 138 102', rot: 0 },
    { d: 'M86 114 C98 134 120 138 130 128', rot: 0 },
  ]
  const wisps = Array.from({ length: 4 }, (_, i) => {
    const a = i * 90
    return (
      <g key={i} transform={`rotate(${a} 70 70)`}>
        <path d="M70 12 C66 17 66 21 70 25 C74 21 74 17 70 12 Z" fill="#a5f3fc" stroke="#22d3ee" strokeWidth="0.8" filter="url(#ki-glow)" />
        <path d="M70 15 C68.4 18 68.4 20 70 22 C71.6 20 71.6 18 70 15 Z" fill="#fff" />
      </g>
    )
  })
  return (
    <>
      <defs>
        <linearGradient id="ki-fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
        <Glow id="ki-glow" std={1.8} />
      </defs>
      {tails.map((t, i) => (
        <g key={i} className={animated ? 'pg-sway' : undefined} style={{ transformOrigin: '92px 110px', animationDelay: `${i * 0.5}s` }}>
          <path d={t.d} fill="none" stroke="#9a3412" strokeWidth="13" strokeLinecap="round" />
          <path d={t.d} fill="none" stroke="url(#ki-fur)" strokeWidth="10.4" strokeLinecap="round" />
          <circle cx={i === 0 ? 134 : i === 1 ? 138 : 130} cy={i === 0 ? 76 : i === 1 ? 102 : 128} r="5.4" fill="#fff7ed" />
        </g>
      ))}
      <g className={animated ? 'pg-orbit' : undefined} style={{ transformOrigin: '70px 70px', animationDuration: '22s' }}>{wisps}</g>
      <path d="M34 42 L44 4 L66 30 Z" fill="url(#ki-fur)" stroke="#9a3412" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M40 38 L45 14 L58 30 Z" fill="#fff7ed" />
      <path d="M44 4 L47 13 L40 11 Z" fill="#292524" />
      <path d="M106 42 L96 4 L74 30 Z" fill="url(#ki-fur)" stroke="#9a3412" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M100 38 L95 14 L82 30 Z" fill="#fff7ed" />
      <path d="M96 4 L93 13 L100 11 Z" fill="#292524" />
      <circle cx="70" cy="70" r="51.5" fill="none" stroke="#fb923c" strokeWidth="2.2" />
    </>
  )
}

// --------------------------------------------------------------- КОСМОС
export function FrameCosmos({ animated }: ArtProps) {
  const stars = [
    [16, 22, 2.6], [124, 16, 2], [10, 96, 2.2], [132, 104, 2.8], [30, 130, 1.8], [112, 132, 2.2], [136, 60, 1.6], [6, 56, 1.8],
  ]
  return (
    <>
      <defs>
        <radialGradient id="cs-neb" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#7c3aed" stopOpacity="0" />
          <stop offset="0.74" stopColor="#7c3aed" stopOpacity="0" />
          <stop offset="0.8" stopColor="#7c3aed" stopOpacity="0.5" />
          <stop offset="1" stopColor="#7c3aed" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="cs-planet" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#f5d0fe" />
          <stop offset="0.6" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#4c1d95" />
        </radialGradient>
        <Glow id="cs-glow" std={2} />
      </defs>
      <circle cx="70" cy="70" r="66" fill="url(#cs-neb)" />
      <circle cx="70" cy="70" r="51.5" fill="none" stroke="#c4b5fd" strokeWidth="2" filter="url(#cs-glow)" />
      <ellipse cx="70" cy="70" rx="64" ry="22" fill="none" stroke="#a78bfa" strokeWidth="1.8" opacity="0.5" transform="rotate(-22 70 70)" />
      <g className={animated ? 'pg-orbit' : undefined} style={{ transformOrigin: '70px 70px', animationDuration: '16s' }}>
        <g transform="translate(70 70) rotate(-22) translate(64 0)">
          <ellipse rx="11" ry="3.4" fill="none" stroke="#e9d5ff" strokeWidth="1.2" transform="rotate(-20)" opacity="0.9" />
          <circle r="5.6" fill="url(#cs-planet)" />
          <path d="M-9 -1.4 Q0 3.4 9 -2" fill="none" stroke="#e9d5ff" strokeWidth="1.1" opacity="0.95" transform="rotate(-20)" />
        </g>
      </g>
      <ellipse cx="70" cy="70" rx="64" ry="22" fill="none" stroke="#c4b5fd" strokeWidth="2" transform="rotate(-22 70 70)" strokeDasharray="100 102" strokeDashoffset="-48" />
      {stars.map(([x, y, s], i) => (
        <Sparkle key={i} x={x} y={y} s={s} fill={i % 2 ? '#e9d5ff' : '#fff'} animated={animated} delay={i * 0.35} />
      ))}
    </>
  )
}

// ----------------------------------------------------------------- НЕОН
export function FrameNeon({ animated }: ArtProps) {
  return (
    <>
      <defs>
        <Glow id="ne-glow" std={3} />
      </defs>
      <circle cx="70" cy="70" r="53" fill="none" stroke="#22d3ee" strokeWidth="3.2" filter="url(#ne-glow)" className={animated ? 'pg-glow' : undefined} />
      <circle cx="70" cy="70" r="53" fill="none" stroke="#ecfeff" strokeWidth="1" />
      <circle cx="70" cy="70" r="59" fill="none" stroke="#a855f7" strokeWidth="2.2" strokeDasharray="22 9 4 9" filter="url(#ne-glow)" opacity="0.95" />
      <g className={animated ? 'pg-orbit' : undefined} style={{ transformOrigin: '70px 70px', animationDuration: '5s' }}>
        <circle cx="70" cy="70" r="64" fill="none" stroke="#f0abfc" strokeWidth="3" strokeLinecap="round" strokeDasharray="26 376" filter="url(#ne-glow)" />
      </g>
      <g stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" filter="url(#ne-glow)">
        <path d="M12 30 L12 18 L24 18" fill="none" />
        <path d="M128 110 L128 122 L116 122" fill="none" />
      </g>
    </>
  )
}

// ----------------------------------------------------------------- ЛУНА
export function FrameMoon({ animated }: ArtProps) {
  return (
    <>
      <defs>
        <linearGradient id="mn-silver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#a5b4fc" />
        </linearGradient>
        <Glow id="mn-glow" std={3} />
      </defs>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#818cf8" strokeWidth="5" opacity="0.4" filter="url(#mn-glow)" />
      <circle cx="70" cy="70" r="51.5" fill="none" stroke="url(#mn-silver)" strokeWidth="2" />
      <g filter="url(#mn-glow)">
        <path d="M112 18 A24 24 0 1 0 128 62 A19 19 0 1 1 112 18 Z" fill="url(#mn-silver)" stroke="#c7d2fe" strokeWidth="0.8" />
      </g>
      {[[24, 24, 3.4], [44, 12, 2], [10, 70, 2.4], [18, 114, 3], [60, 132, 2], [104, 128, 2.6], [132, 92, 2]].map(([x, y, s], i) => (
        <Sparkle key={i} x={x} y={y} s={s} fill="#e0e7ff" animated={animated} delay={i * 0.4} />
      ))}
    </>
  )
}

// -------------------------------------------------------------- СЕРДЦА
function HeartShape({ s, fill }: { s: number; fill: string }) {
  return <path d="M0 4 C-9 -2 -6 -9 0 -4.6 C6 -9 9 -2 0 4 Z" transform={`scale(${s})`} fill={fill} stroke="#be123c" strokeWidth={0.5 / s} strokeLinejoin="round" />
}

export function FrameHearts({ animated }: ArtProps) {
  const hearts = Array.from({ length: 13 }, (_, i) => {
    const deg = (i / 13) * 360 - 90
    const p = at(deg, 55)
    const big = i % 2 === 0
    return (
      <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}>
        <g className={animated ? 'pg-pulse' : undefined} style={{ animationDelay: `${(i % 5) * 0.25}s` }}>
          <HeartShape s={big ? 1.05 : 0.7} fill="url(#ht-g)" />
          <ellipse cx={-2.6 * (big ? 1.05 : 0.7)} cy={-2.2 * (big ? 1.05 : 0.7)} rx="1.3" ry="0.8" fill="#fff" opacity="0.7" />
        </g>
      </g>
    )
  })
  return (
    <>
      <defs>
        <radialGradient id="ht-g" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#fda4af" />
          <stop offset="0.6" stopColor="#fb7185" />
          <stop offset="1" stopColor="#e11d48" />
        </radialGradient>
        <Glow id="ht-glow" std={2.4} />
      </defs>
      <circle cx="70" cy="70" r="52" fill="none" stroke="#fb7185" strokeWidth="4" opacity="0.5" filter="url(#ht-glow)" />
      <circle cx="70" cy="70" r="51" fill="none" stroke="#fecdd3" strokeWidth="1.2" />
      {hearts}
      <Sparkle x={14} y={26} s={3} fill="#ffe4e6" animated={animated} />
      <Sparkle x={128} y={112} s={3} fill="#ffe4e6" animated={animated} delay={0.8} />
    </>
  )
}

// ---------------------------------------------------------------- ЛАВР
export function FrameLaurel({ animated }: ArtProps) {
  const leaves: ReactNode[] = []
  for (let i = 0; i < 10; i++) {
    const a = 104 + i * 16.5
    for (const side of [1, -1]) {
      const deg = side === 1 ? a : 180 - a
      const p = at(deg, 54.5)
      leaves.push(
        <g key={`${i}-${side}`} transform={`translate(${p.x} ${p.y}) rotate(${deg + 90 + side * 32})`}>
          <g className={animated ? 'pg-sway' : undefined} style={{ animationDelay: `${i * 0.2}s` }}>
            <path d="M0 2 C-4.8 -2 -4.8 -10 0 -15 C4.8 -10 4.8 -2 0 2 Z" fill="url(#lr-gold)" stroke="#92400e" strokeWidth="0.6" />
            <path d="M0 1 L0 -12" stroke="#92400e" strokeWidth="0.5" opacity="0.6" />
          </g>
        </g>,
      )
    }
  }
  const berries = [0, 1, 2, 3].flatMap((i) => [1, -1].map((side) => {
    const a = 118 + i * 33
    const p = at(side === 1 ? a : 180 - a, 60.5)
    return <circle key={`${i}${side}`} cx={p.x} cy={p.y} r="1.7" fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.4" />
  }))
  return (
    <>
      <defs>
        <linearGradient id="lr-gold" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#b45309" />
          <stop offset="0.5" stopColor="#facc15" />
          <stop offset="1" stopColor="#fef9c3" />
        </linearGradient>
        <Glow id="lr-glow" std={2} />
      </defs>
      <circle cx="70" cy="70" r="53" fill="none" stroke="#eab308" strokeWidth="4" opacity="0.35" filter="url(#lr-glow)" />
      <circle cx="70" cy="70" r="52.5" fill="none" stroke="url(#lr-gold)" strokeWidth="1.8" />
      {leaves}
      {berries}
      <g transform="translate(70 125)">
        <path d="M0 -7 L7 0 L0 7 L-7 0 Z" fill="#dc2626" stroke="#fde68a" strokeWidth="1.6" />
        <path d="M0 -4 L3 0 L0 1" fill="#fecaca" opacity="0.8" />
        <Sparkle x={0} y={0} s={3.2} fill="#fff" animated={animated} />
      </g>
    </>
  )
}

// --------------------------------------------------------------- КАТАНЫ
/*
  Катана лежит вдоль оси X, центр (70,70): рукоять слева, клинок справа,
  общая длина 180. После поворота на 45 градусов концы доходят почти до углов
  рамки, а середина прячется за аватаром (см. clipPath bl-out), поэтому
  снаружи видны цуба с рукоятью и остриё клинка.
*/
function Katana({ rot, mirror }: { rot: number; mirror?: boolean }) {
  return (
    <g transform={mirror ? `translate(140 0) scale(-1 1) rotate(${rot} 70 70)` : `rotate(${rot} 70 70)`}>
      {/* клинок */}
      <path d="M22 67.6 L150 67.2 Q160 69.4 156 71.2 L22 72.4 Z" fill="url(#bl-steel)" stroke="#475569" strokeWidth="0.6" strokeLinejoin="round" />
      <path d="M26 70.1 Q90 68.9 150 70" fill="none" stroke="#fff" strokeWidth="0.8" opacity="0.85" />
      {/* цуба */}
      <ellipse cx="19.5" cy="70" rx="2.6" ry="8.6" fill="url(#bl-gold)" stroke="#78350f" strokeWidth="0.9" />
      {/* рукоять с оплёткой */}
      <rect x="-14" y="66.2" width="32" height="7.6" rx="2" fill="#1f2937" stroke="#0f172a" strokeWidth="0.7" />
      {[-11, -4, 3, 10].map((x) => (
        <path key={x} d={`M${x} 66.4 L${x + 6} 73.6 M${x + 6} 66.4 L${x} 73.6`} stroke="#dc2626" strokeWidth="1.3" opacity="0.95" />
      ))}
      <circle cx="-15" cy="70" r="4" fill="url(#bl-gold)" stroke="#78350f" strokeWidth="0.8" />
    </g>
  )
}

export function FrameBlade({ animated }: ArtProps) {
  return (
    <>
      <defs>
        <linearGradient id="bl-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="0.5" stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id="bl-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <clipPath id="bl-out">
          <path clipRule="evenodd" d="M-40 -40H180V180H-40Z M20 70 a50 50 0 1 0 100 0 a50 50 0 1 0 -100 0Z" />
        </clipPath>
        <Glow id="bl-glow" std={2.4} />
      </defs>
      <circle cx="70" cy="70" r="53" fill="none" stroke="#ef4444" strokeWidth="4" opacity="0.45" filter="url(#bl-glow)" className={animated ? 'pg-glow' : undefined} />
      <g clipPath="url(#bl-out)">
        <Katana rot={-45} />
        <Katana rot={-45} mirror />
      </g>
      <circle cx="70" cy="70" r="51.5" fill="none" stroke="#fecaca" strokeWidth="1.4" />
      <Sparkle x={122} y={20} s={4.2} fill="#fff" animated={animated} />
      <Sparkle x={18} y={20} s={3.4} fill="#fff" animated={animated} delay={0.9} />
    </>
  )
}
