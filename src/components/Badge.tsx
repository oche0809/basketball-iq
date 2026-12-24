// 学習項目のバッジの見た目（docs/06_game.md 2章）
import { BADGE_LABELS, type BadgeLevel } from '../analytics/badges.ts'

const STYLE: Record<BadgeLevel, string> = {
  none: 'border-2 border-dashed border-[var(--line)] text-[var(--muted)]',
  bronze: 'bg-gradient-to-br from-[#e8a46b] to-[#9a5523] text-white',
  silver: 'bg-gradient-to-br from-[#f1f5f9] to-[#94a3b8] text-[#334155]',
  gold: 'bg-gradient-to-br from-[#fde68a] to-[#d97706] text-[#78350f]',
}

export function BadgeIcon({ level, size = 'md' }: { level: BadgeLevel; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'sm' ? 'h-7 w-7 text-sm' : size === 'lg' ? 'h-14 w-14 text-2xl' : 'h-10 w-10 text-lg'
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold shadow-sm ${box} ${STYLE[level]}`} role="img" aria-label={`バッジ：${BADGE_LABELS[level]}`}>
      {level === 'none' ? '' : '★'}
    </span>
  )
}
