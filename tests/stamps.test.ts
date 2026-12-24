import { describe, expect, it } from 'vitest'
import { summarizeStamps } from '../src/analytics/stamps.ts'

// 端末の時刻で作る（テストを動かす場所の時差に左右されない）
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString()
const TODAY = new Date(2026, 11, 24, 15) // 2026-12-24（木）

describe('毎日のスタンプ', () => {
  it('記録がなければ、スタンプも連続もない', () => {
    const s = summarizeStamps([], TODAY)
    expect(s.streak).toBe(0)
    expect(s.stampedToday).toBe(false)
    expect(s.totalDays).toBe(0)
    expect(s.week.map((w) => w.label).join('')).toBe('月火水木金土日')
  })

  it('同じ日に何問解いても、スタンプは1つ', () => {
    const s = summarizeStamps([at(2026, 12, 24, 9), at(2026, 12, 24, 10), at(2026, 12, 24, 23)], TODAY)
    expect(s.totalDays).toBe(1)
    expect(s.streak).toBe(1)
    expect(s.stampedToday).toBe(true)
  })

  it('今日がまだでも、昨日まで続いていれば連続を数える', () => {
    const s = summarizeStamps([at(2026, 12, 21), at(2026, 12, 22), at(2026, 12, 23)], TODAY)
    expect(s.stampedToday).toBe(false)
    expect(s.streak).toBe(3)
  })

  it('1日空くと、そこで連続が切れる', () => {
    const s = summarizeStamps([at(2026, 12, 20), at(2026, 12, 22), at(2026, 12, 23), at(2026, 12, 24)], TODAY)
    expect(s.streak).toBe(3)
    expect(s.totalDays).toBe(4)
  })

  it('昨日も今日もなければ、連続は0', () => {
    expect(summarizeStamps([at(2026, 12, 22)], TODAY).streak).toBe(0)
  })

  it('月をまたいでも続く', () => {
    const s = summarizeStamps([at(2026, 11, 30), at(2026, 12, 1)], new Date(2026, 11, 1, 20))
    expect(s.streak).toBe(2)
  })

  it('今週は月曜から日曜。今日の印と、まだ来ていない日の印がつく', () => {
    const s = summarizeStamps([at(2026, 12, 21), at(2026, 12, 24), at(2026, 12, 20)], TODAY)
    expect(s.week.map((w) => w.stamped)).toEqual([true, false, false, true, false, false, false]) // 20日（日）は先週
    expect(s.week.findIndex((w) => w.isToday)).toBe(3)
    expect(s.week.map((w) => w.isFuture)).toEqual([false, false, false, false, true, true, true])
  })

  it('日曜日は、その週の最後の日', () => {
    const s = summarizeStamps([], new Date(2026, 11, 27))
    expect(s.week.findIndex((w) => w.isToday)).toBe(6)
  })

  it('読めない日付は数えない', () => {
    expect(summarizeStamps(['not-a-date', ''], TODAY).totalDays).toBe(0)
  })
})
