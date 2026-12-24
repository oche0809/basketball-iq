// 毎日のスタンプと連続日数（docs/06_game.md 1章）。
// 1問でも解説まで終えた日（学習記録の completedAt、端末の日付）にスタンプ1つ。正誤は見ない。
import { dayNumber } from '../utils/daily.ts'

export type WeekDay = { label: string; day: number; stamped: boolean; isToday: boolean; isFuture: boolean }
export type StampSummary = {
  week: WeekDay[] // 今週の月〜日
  streak: number // 今日（まだなら昨日）からさかのぼって、続いている日数
  stampedToday: boolean
  totalDays: number // スタンプのある日の合計
}

const LABELS = ['月', '火', '水', '木', '金', '土', '日']

// completedAt（ISO 8601）を、端末の日付の「日数」にする。読めない値は数えない
export function stampDays(completedAts: readonly string[]): Set<number> {
  const days = new Set<number>()
  for (const s of completedAts) {
    const t = Date.parse(s)
    if (!Number.isNaN(t)) days.add(dayNumber(new Date(t)))
  }
  return days
}

export function summarizeStamps(completedAts: readonly string[], today: Date): StampSummary {
  const days = stampDays(completedAts)
  const t = dayNumber(today)
  const stampedToday = days.has(t)

  let streak = 0
  for (let d = stampedToday ? t : t - 1; days.has(d); d--) streak++

  const mondayOffset = (today.getDay() + 6) % 7 // 月曜=0
  const monday = t - mondayOffset
  const week = LABELS.map((label, i) => {
    const day = monday + i
    return { label, day, stamped: days.has(day), isToday: day === t, isFuture: day > t }
  })

  return { week, streak, stampedToday, totalDays: days.size }
}
