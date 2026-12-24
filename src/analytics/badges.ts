// 学習項目ごとのバッジ（docs/06_game.md 2章）。
// 数えるのは正誤ではなく「見る→判断→理由がそろった」回数。同じ日の同じ問題は1回まで。
import type { Diagnosis } from '../play/evaluate.ts'
import type { Attempt } from '../storage/attempt.ts'
import { dayNumber } from '../utils/daily.ts'

export type BadgeLevel = 'none' | 'bronze' | 'silver' | 'gold'
export const BADGE_THRESHOLDS: { level: Exclude<BadgeLevel, 'none'>; count: number }[] = [
  { level: 'gold', count: 5 },
  { level: 'silver', count: 3 },
  { level: 'bronze', count: 1 },
]
export const BADGE_LABELS: Record<BadgeLevel, string> = { none: 'まだ', bronze: 'ブロンズ', silver: 'シルバー', gold: 'ゴールド' }
const ORDER: BadgeLevel[] = ['none', 'bronze', 'silver', 'gold']

// 「そろった」：判断も理由も的確／条件付きの判断を、それを支える理由で選んだ
export const isComplete = (d: Diagnosis) => d === 'READ_AND_REASONED' || d === 'CONDITIONAL_CONSISTENT'

export function levelOf(count: number): BadgeLevel {
  return BADGE_THRESHOLDS.find((t) => count >= t.count)?.level ?? 'none'
}
export const levelRank = (l: BadgeLevel) => ORDER.indexOf(l)

// 次の段階まで、あと何回か（ゴールドなら null）
export function toNext(count: number): { level: BadgeLevel; remaining: number } | null {
  const next = [...BADGE_THRESHOLDS].reverse().find((t) => count < t.count)
  return next ? { level: next.level, remaining: next.count - count } : null
}

// 学習項目ID → そろった回数。curriculumOf は問題ID → 学習項目ID（今の教材にない問題は undefined で数えない）
export function badgeCounts(attempts: readonly Attempt[], curriculumOf: (questionId: string) => string | undefined): Map<string, number> {
  const seen = new Set<string>()
  const counts = new Map<string, number>()
  for (const a of attempts) {
    if (!isComplete(a.reasons.diagnosis)) continue
    const cid = curriculumOf(a.questionId)
    if (!cid) continue
    const t = Date.parse(a.completedAt)
    if (Number.isNaN(t)) continue
    const key = `${dayNumber(new Date(t))}|${a.questionId}`
    if (seen.has(key)) continue
    seen.add(key)
    counts.set(cid, (counts.get(cid) ?? 0) + 1)
  }
  return counts
}

// 新しく保存した1件で、その学習項目のバッジが上がったか（上がった時だけ返す）
export function badgeUp(
  all: readonly Attempt[],
  saved: Attempt,
  curriculumOf: (questionId: string) => string | undefined,
): { curriculumId: string; level: BadgeLevel } | null {
  const cid = curriculumOf(saved.questionId)
  if (!cid) return null
  const before = badgeCounts(
    all.filter((a) => a.attemptId !== saved.attemptId),
    curriculumOf,
  ).get(cid) ?? 0
  const after = badgeCounts(all, curriculumOf).get(cid) ?? 0
  const lb = levelOf(before)
  const la = levelOf(after)
  return levelRank(la) > levelRank(lb) ? { curriculumId: cid, level: la } : null
}
