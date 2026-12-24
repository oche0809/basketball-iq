import { describe, expect, it } from 'vitest'
import { badgeCounts, badgeUp, levelOf, toNext } from '../src/analytics/badges.ts'
import type { Diagnosis } from '../src/play/evaluate.ts'
import type { Attempt } from '../src/storage/attempt.ts'

// 集計に使う項目だけを持つ、テスト用の記録
let n = 0
const att = (questionId: string, diagnosis: Diagnosis, day: number, hour = 12): Attempt =>
  ({ attemptId: `a${++n}`, questionId, completedAt: new Date(2026, 11, day, hour).toISOString(), reasons: { diagnosis } }) as unknown as Attempt
const CUR: Record<string, string> = { Q1: 'C1', Q2: 'C1', Q3: 'C2' }
const curOf = (id: string) => CUR[id]

describe('バッジの段階', () => {
  it('1回でブロンズ、3回でシルバー、5回でゴールド', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(levelOf)).toEqual(['none', 'bronze', 'bronze', 'silver', 'silver', 'gold', 'gold'])
  })
  it('次の段階まであと何回か', () => {
    expect(toNext(0)).toEqual({ level: 'bronze', remaining: 1 })
    expect(toNext(1)).toEqual({ level: 'silver', remaining: 2 })
    expect(toNext(4)).toEqual({ level: 'gold', remaining: 1 })
    expect(toNext(5)).toBeNull()
  })
})

describe('そろった回数の数え方', () => {
  it('数えるのは「判断も理由も的確」と「条件付きの判断を、支える理由で」だけ', () => {
    const c = badgeCounts(
      [att('Q1', 'READ_AND_REASONED', 1), att('Q1', 'CONDITIONAL_CONSISTENT', 2), att('Q1', 'RIGHT_BUT_MISCONCEPTION', 3), att('Q1', 'KEY_WITH_NOISE', 4), att('Q1', 'LOW_PRIORITY', 5)],
      curOf,
    )
    expect(c.get('C1')).toBe(2)
  })
  it('同じ日の同じ問題は1回まで。別の問題・別の日なら数える', () => {
    const c = badgeCounts(
      [att('Q1', 'READ_AND_REASONED', 1, 9), att('Q1', 'READ_AND_REASONED', 1, 18), att('Q2', 'READ_AND_REASONED', 1), att('Q1', 'READ_AND_REASONED', 2)],
      curOf,
    )
    expect(c.get('C1')).toBe(3)
  })
  it('学習項目ごとに分けて数え、今の教材にない問題は数えない', () => {
    const c = badgeCounts([att('Q3', 'READ_AND_REASONED', 1), att('OLD', 'READ_AND_REASONED', 1)], curOf)
    expect(c.get('C2')).toBe(1)
    expect(c.get('C1')).toBeUndefined()
    expect(c.size).toBe(1)
  })
})

describe('バッジが上がった時のお知らせ', () => {
  it('段階が上がった1件でだけ知らせる', () => {
    const a1 = att('Q1', 'READ_AND_REASONED', 1)
    expect(badgeUp([a1], a1, curOf)).toEqual({ curriculumId: 'C1', level: 'bronze' })
    const a2 = att('Q1', 'READ_AND_REASONED', 2)
    expect(badgeUp([a1, a2], a2, curOf)).toBeNull() // 2回目はブロンズのまま
    const a3 = att('Q2', 'READ_AND_REASONED', 2)
    expect(badgeUp([a1, a2, a3], a3, curOf)).toEqual({ curriculumId: 'C1', level: 'silver' })
  })
  it('そろっていない回答や、同じ日の解き直しでは知らせない', () => {
    const a1 = att('Q1', 'READ_AND_REASONED', 1, 9)
    const again = att('Q1', 'READ_AND_REASONED', 1, 10)
    const miss = att('Q2', 'REASON_MISMATCH', 1)
    expect(badgeUp([a1, again], again, curOf)).toBeNull()
    expect(badgeUp([a1, miss], miss, curOf)).toBeNull()
  })
})
