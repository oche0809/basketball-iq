// 24秒チャレンジ（docs/06_game.md 3章）。普段の学習記録とは分けた、任意のモード。
// 得点はこのモードの中だけで使う。理由までそろわないと2点以上にならない（判断だけ当てても高得点にならない）。
import { isComplete } from '../analytics/badges.ts'
import type { Fit } from '../types/content.ts'
import type { Diagnosis } from './evaluate.ts'
import { seededShuffle } from './shuffle.ts'

export const CHALLENGE_LENGTH = 5 // 1回＝1クオーター＝5問
export const SHOT_CLOCK = 24 // 見る→判断を選ぶまでの秒数
export const FAST_BREAK_LINE = 14 // 判断した時に、これ以上残っていれば速攻ボーナス
export const CHALLENGE_KEY = 'basketball-iq:challenge'

export type PlayKind = 'fast' | 'complete' | 'partial' | 'none' | 'violation'
export const PLAY_LABELS: Record<PlayKind, string> = {
  fast: '速攻！ 見る→判断→理由がそろった（3点）',
  complete: '見る→判断→理由がそろった（2点）',
  partial: '判断は優先。理由をもう一歩（1点）',
  none: '今回は得点なし（0点）',
  violation: '24秒オーバー（ターンオーバー）',
}
const POINTS: Record<PlayKind, number> = { fast: 3, complete: 2, partial: 1, none: 0, violation: 0 }

export type PlayInput = { timedOut: true } | { timedOut: false; fit: Fit; diagnosis: Diagnosis; remaining: number }

export function scorePlay(p: PlayInput): { kind: PlayKind; points: number } {
  let kind: PlayKind
  if (p.timedOut) kind = 'violation'
  else if (isComplete(p.diagnosis)) kind = p.remaining >= FAST_BREAK_LINE ? 'fast' : 'complete'
  else if (p.fit === 'priority') kind = 'partial'
  else kind = 'none'
  return { kind, points: POINTS[kind] }
}

// 出す問題を選ぶ（seed が同じなら同じ並び。画面では開始時刻を seed にする）
export function pickQuestions(ids: readonly string[], seed: string, n = CHALLENGE_LENGTH): string[] {
  return seededShuffle(ids, seed).slice(0, n)
}

// 自分の最高得点だけを端末に残す（学習記録とは別の場所）
export type ChallengeRecord = { schemaVersion: 1; best: number; plays: number }

export function loadChallenge(storage: Storage | null): ChallengeRecord {
  const empty: ChallengeRecord = { schemaVersion: 1, best: 0, plays: 0 }
  try {
    const v = JSON.parse(storage?.getItem(CHALLENGE_KEY) ?? 'null')
    if (v && v.schemaVersion === 1 && Number.isFinite(v.best) && Number.isFinite(v.plays)) return { schemaVersion: 1, best: v.best, plays: v.plays }
  } catch {
    // 壊れていたら、なかったことにする（チャレンジの記録だけ。学習記録には触れない）
  }
  return empty
}

// 1回分を記録する。最高得点を更新したかを返す
export function recordChallenge(storage: Storage | null, score: number): { record: ChallengeRecord; newBest: boolean } {
  const prev = loadChallenge(storage)
  const newBest = score > prev.best
  const record: ChallengeRecord = { schemaVersion: 1, best: Math.max(prev.best, score), plays: prev.plays + 1 }
  try {
    storage?.setItem(CHALLENGE_KEY, JSON.stringify(record))
  } catch {
    // 保存できない端末でも、遊ぶことはできる
  }
  return { record, newBest }
}
