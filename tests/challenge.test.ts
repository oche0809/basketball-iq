import { describe, expect, it } from 'vitest'
import { CHALLENGE_KEY, loadChallenge, pickQuestions, recordChallenge, scorePlay } from '../src/play/challenge.ts'

class MemoryStorage implements Storage {
  map = new Map<string, string>()
  get length() {
    return this.map.size
  }
  clear() {
    this.map.clear()
  }
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
  setItem(k: string, v: string) {
    this.map.set(k, v)
  }
}

describe('24秒チャレンジの得点', () => {
  it('時間切れは0点（ターンオーバー）', () => expect(scorePlay({ timedOut: true })).toEqual({ kind: 'violation', points: 0 }))
  it('そろって、14秒以上残っていれば速攻3点', () => {
    expect(scorePlay({ timedOut: false, fit: 'priority', diagnosis: 'READ_AND_REASONED', remaining: 14 })).toEqual({ kind: 'fast', points: 3 })
    expect(scorePlay({ timedOut: false, fit: 'conditional', diagnosis: 'CONDITIONAL_CONSISTENT', remaining: 20 })).toEqual({ kind: 'fast', points: 3 })
  })
  it('そろっていても、残り14秒未満なら2点', () =>
    expect(scorePlay({ timedOut: false, fit: 'priority', diagnosis: 'READ_AND_REASONED', remaining: 13.9 })).toEqual({ kind: 'complete', points: 2 }))
  it('判断が優先でも、理由がそろわなければ1点（速くても）', () => {
    expect(scorePlay({ timedOut: false, fit: 'priority', diagnosis: 'RIGHT_BUT_MISCONCEPTION', remaining: 23 })).toEqual({ kind: 'partial', points: 1 })
    expect(scorePlay({ timedOut: false, fit: 'priority', diagnosis: 'KEY_WITH_NOISE', remaining: 23 })).toEqual({ kind: 'partial', points: 1 })
  })
  it('それ以外は0点', () => {
    expect(scorePlay({ timedOut: false, fit: 'low', diagnosis: 'LOW_PRIORITY', remaining: 20 }).points).toBe(0)
    expect(scorePlay({ timedOut: false, fit: 'conditional', diagnosis: 'CONDITIONAL_UNSUPPORTED', remaining: 20 }).points).toBe(0)
  })
})

describe('出す問題', () => {
  const ids = Array.from({ length: 20 }, (_, i) => `Q${i}`)
  it('5問・重複なし・同じ seed なら同じ', () => {
    const a = pickQuestions(ids, 's1')
    expect(a).toHaveLength(5)
    expect(new Set(a).size).toBe(5)
    expect(pickQuestions(ids, 's1')).toEqual(a)
  })
  it('問題が5問より少なければ、あるだけ', () => expect(pickQuestions(['A', 'B'], 'x')).toHaveLength(2))
})

describe('最高得点の記録', () => {
  it('初めは0。更新した時だけ newBest', () => {
    const s = new MemoryStorage()
    expect(loadChallenge(s)).toEqual({ schemaVersion: 1, best: 0, plays: 0 })
    expect(recordChallenge(s, 7).newBest).toBe(true)
    expect(recordChallenge(s, 5)).toEqual({ record: { schemaVersion: 1, best: 7, plays: 2 }, newBest: false })
    expect(recordChallenge(s, 7).newBest).toBe(false)
    expect(loadChallenge(s).plays).toBe(3)
  })
  it('壊れた記録は0から。保存場所がなくても動く', () => {
    const s = new MemoryStorage()
    s.setItem(CHALLENGE_KEY, '{broken')
    expect(loadChallenge(s).best).toBe(0)
    expect(recordChallenge(null, 4)).toEqual({ record: { schemaVersion: 1, best: 4, plays: 1 }, newBest: true })
  })
})
