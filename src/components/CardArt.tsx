import type { ReactNode } from 'react'
import type { CardRarity } from '../services/wallet/api'

/*
  Карточки MangaGreen: собственные эмблемы стихий, нарисованные кодом. Чужих
  персонажей и картинок здесь нет. Позже любую можно заменить рисунком художника.
*/

const petals = (n: number, node: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => <g key={i} transform={`rotate(${(360 / n) * i} 50 62)`}>{node(i)}</g>)

const ART: Record<string, { from: string; to: string; emblem: ReactNode }> = {
  ember: { from: '#7f1d1d', to: '#f97316', emblem: <path d="M50 30c4 14 20 20 20 38a20 20 0 0 1-40 0c0-9 5-14 9-19 1 7 4 10 8 11-3-11-1-21 3-30z" fill="#fde68a" /> },
  frost: { from: '#0c4a6e', to: '#7dd3fc', emblem: <g stroke="#f0f9ff" strokeWidth="3" strokeLinecap="round">{petals(6, () => <path d="M50 62V34M50 43l-7-6M50 43l7-6" fill="none" />)}</g> },
  leaf: { from: '#14532d', to: '#4ade80', emblem: <g><path d="M28 82C28 50 48 36 74 38c2 28-14 46-46 44z" fill="#dcfce7" /><path d="M28 82c10-18 22-28 36-34" stroke="#166534" strokeWidth="3" fill="none" strokeLinecap="round" /></g> },
  wave: { from: '#1e3a8a', to: '#22d3ee', emblem: <g stroke="#ecfeff" strokeWidth="4" fill="none" strokeLinecap="round"><path d="M22 52q14-14 28 0t28 0" /><path d="M22 66q14-14 28 0t28 0" /><path d="M22 80q14-14 28 0t28 0" /></g> },
  stone: { from: '#292524', to: '#a8a29e', emblem: <g><path d="M30 80l8-32 20-12 16 18-4 26z" fill="#e7e5e4" /><path d="M38 48l20 12 16-6M58 60l-4 20" stroke="#57534e" strokeWidth="2.5" fill="none" /></g> },
  wind: { from: '#134e4a', to: '#99f6e4', emblem: <g stroke="#f0fdfa" strokeWidth="4" fill="none" strokeLinecap="round"><path d="M22 50h38a9 9 0 1 0-9-9" /><path d="M22 64h50a9 9 0 1 1-9 9" /><path d="M30 78h16" /></g> },
  sakura: { from: '#831843', to: '#f9a8d4', emblem: <g>{petals(5, () => <path d="M50 62C36 52 38 34 46 32l4 7 4-7c8 2 10 20-4 30z" fill="#fce7f3" />)}<circle cx="50" cy="62" r="4" fill="#be185d" /></g> },
  thunder: { from: '#422006', to: '#facc15', emblem: <path d="M57 28L32 68h15l-6 28 27-42H52z" fill="#fefce8" /> },
  moon: { from: '#1e1b4b', to: '#818cf8', emblem: <g fill="#eef2ff"><path d="M60 34a30 30 0 1 0 14 46 26 26 0 0 1-14-46z" /><circle cx="70" cy="46" r="2.5" /><circle cx="78" cy="62" r="1.8" /></g> },
  kitsune: { from: '#7c2d12', to: '#fdba74', emblem: <g><path d="M26 34l18 12h12l18-12-4 30-20 24-20-24z" fill="#fff7ed" /><path d="M36 60l10 4M64 60l-10 4" stroke="#9a3412" strokeWidth="3.5" strokeLinecap="round" /><path d="M46 78h8l-4 5z" fill="#9a3412" /></g> },
  dragon: { from: '#052e16', to: '#10b981', emblem: <g fill="none" stroke="#fef08a" strokeLinecap="round"><path d="M50 62a6 6 0 0 1 12 0 14 14 0 0 1-28 0 22 22 0 0 1 44 0c0 18-14 30-30 30" strokeWidth="6" /><path d="M72 46l8-12M62 41l1-13" strokeWidth="3.5" /><circle cx="76" cy="56" r="1.5" strokeWidth="3" /></g> },
  phoenix: { from: '#4c0519', to: '#fb7185', emblem: <g fill="#fde68a"><path d="M50 46c6 8 6 18 0 26-6-8-6-18 0-26z" /><circle cx="50" cy="40" r="5" /><path d="M46 56C34 52 24 42 20 30c4 24 12 34 26 38zM54 56c12-4 22-14 26-26-4 24-12 34-26 38z" /><path d="M50 70l-10 24 10-8 10 8z" /></g> },
}

const BORDER: Record<CardRarity, string> = { common: '#94a3b8', rare: '#a855f7', legendary: '#f59e0b' }

export default function CardArt({ id, rarity, name, dimmed }: { id: string; rarity: CardRarity; name: string; dimmed?: boolean }) {
  const art = ART[id]
  if (!art) return null
  const gradient = `card-${id}`
  return (
    <svg viewBox="0 0 100 140" role="img" aria-label={name} style={{ width: '100%', display: 'block', filter: dimmed ? 'grayscale(0.85) opacity(0.55)' : undefined }}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={art.from} />
          <stop offset="1" stopColor={art.to} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="96" height="136" rx="9" fill={`url(#${gradient})`} stroke={BORDER[rarity]} strokeWidth="4" />
      <circle cx="50" cy="62" r="38" fill="#000" opacity="0.18" />
      {art.emblem}
      <rect x="8" y="108" width="84" height="22" rx="6" fill="#000" opacity="0.45" />
      <text x="50" y="123" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
        {name}
      </text>
    </svg>
  )
}
