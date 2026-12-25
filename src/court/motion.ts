// 3Dアニメーション用の「途中の状態」を計算する（描画はしない）。
// 位置は court.steps のデータの点と点の間を直線で補うだけで、データにない位置は作らない。
// 座標は 0〜100（state.ts と同じ）。高さや人形の姿勢は描画側で決める。
import type { Court, CourtAction, Point } from '../types/content.ts'
import { RIM } from './geometry.ts'
import type { Question } from '../types/content.ts'
import { courtStateAt, playRange, type CourtMoment } from './state.ts'

export type MoveKind = 'move' | 'cut' | 'dribble' | 'screen'
type MoveAction = Extract<CourtAction, { to: Point }>
type ThrowAction = Extract<CourtAction, { type: 'pass' }> | { type: 'shoot'; player: string }

export type Frame = {
  time: number // 何ステップ目か（小数は途中）
  positions: Record<string, Point>
  moving: Record<string, { kind: MoveKind; from: Point; to: Point }>
  screening: string[] // スクリーンの構えで止まっている選手
  shooter: string | null // シュートのボールが飛んでいる間の打った選手
  thrower: { id: string; aim: Point } | null // ボールが飛んでいる間の、投げた選手と向く先（パスは受け手、シュートはリング）
  ball: {
    pos: Point
    holder: string | null // 飛んでいる間と、シュート後は null
    flight: { kind: 'pass' | 'shot'; p: number } | null // p：0〜1 の進み
  }
}

// ドリブルしてから投げるステップで、ドリブルに使う割合
const DRIBBLE_SHARE = 0.55
// ドリブルなしのパスで、放つ前に受け手を向いて構える割合
const WINDUP = 0.15
const EPS = 1e-9

const isMove = (a: CourtAction): a is MoveAction => a.type === 'move' || a.type === 'cut' || a.type === 'dribble' || a.type === 'screen'
const isThrow = (a: CourtAction): a is ThrowAction => a.type === 'pass' || a.type === 'shoot'
const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max))
// 動き出しと止まりをゆるやかにする（真ん中は同じ位置）
const ease = (p: number) => p * p * (3 - 2 * p)
const lerp = (a: Point, b: Point, p: number): Point => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p })

// 3Dで再生する範囲。各段階は2D図の矢印と同じ範囲（終わりはその段階の場面）。
// 解説（'end'）だけは、最初から最後までを通して見せる
export function playbackRange(q: Question, moment: CourtMoment): { from: number; to: number } {
  const r = playRange(q, moment)
  return moment === 'end' ? { from: 0, to: r.to } : r
}

// range（playRange の結果）の中の t（0〜1）の状態。範囲の外には出ないので、先の動きは見えない
export function frameAt(court: Court, range: { from: number; to: number }, t: number): Frame {
  let time = clamp(range.from + clamp(t, 1) * (range.to - range.from), court.steps.length)
  if (Math.abs(time - Math.round(time)) < EPS) time = Math.round(time)
  const i = Math.floor(time)
  const u = time - i
  const start = courtStateAt(court, i)

  const screening = new Set<string>()
  for (const s of court.steps.slice(0, i)) {
    for (const a of s.actions) {
      if (!isMove(a)) continue
      if (a.type === 'screen') screening.add(a.player)
      else screening.delete(a.player)
    }
  }

  const held = (holder: string | null, positions: Record<string, Point>): Frame['ball'] => ({
    pos: holder ? positions[holder] : { ...RIM },
    holder,
    flight: null,
  })

  if (u === 0) {
    return { time, positions: start.positions, moving: {}, screening: [...screening], shooter: null, thrower: null, ball: held(start.ballHolder, start.positions) }
  }

  const actions = court.steps[i].actions
  const moves = new Map(actions.filter(isMove).map((a) => [a.player, a]))
  const throws = actions.filter(isThrow)
  const moveEnd = throws.length && actions.some((a) => a.type === 'dribble') ? DRIBBLE_SHARE : 1
  const progress = (a: MoveAction, at: number) => ease(a.type === 'dribble' ? Math.min(1, at / moveEnd) : at)
  const positionsAt = (at: number) => {
    const out: Record<string, Point> = { ...start.positions }
    for (const [id, a] of moves) out[id] = lerp(start.positions[id], a.to, progress(a, at))
    return out
  }

  const positions = positionsAt(u)
  const moving: Frame['moving'] = {}
  for (const [id, a] of moves) {
    screening.delete(id)
    if ((a.type === 'dribble' ? Math.min(1, u / moveEnd) : u) < 1) moving[id] = { kind: a.type, from: start.positions[id], to: { ...a.to } }
    else if (a.type === 'screen') screening.add(id)
  }

  const frame = { time, positions, moving, screening: [...screening], shooter: null, thrower: null }
  // ドリブルなしのパスは、最初の WINDUP の間は受け手を向いて構えてから放つ（再生中だけ。止まった場面では先の動きは見せない）
  const windup = moveEnd === 1 && throws[0]?.type === 'pass' ? WINDUP : 0
  const throwStart = moveEnd < 1 ? moveEnd : windup
  if (!throws.length || u < throwStart) {
    const a0 = throws[0]
    const thrower = windup && a0.type === 'pass' ? { id: a0.from, aim: positions[a0.to] } : null
    return { ...frame, thrower, ball: held(start.ballHolder, positions) }
  }

  // 投げる動作が2つ（パス→シュート）なら、残りの時間を順番に分ける
  const len = (1 - throwStart) / throws.length
  const k = Math.min(throws.length - 1, Math.floor((u - throwStart) / len))
  const begin = throwStart + k * len
  const p = (u - begin) / len
  const a = throws[k]
  const origin = positionsAt(begin)
  if (a.type === 'pass') {
    return { ...frame, thrower: { id: a.from, aim: positions[a.to] }, ball: { pos: lerp(origin[a.from], positions[a.to], p), holder: null, flight: { kind: 'pass', p } } }
  }
  return { ...frame, shooter: a.player, thrower: { id: a.player, aim: { ...RIM } }, ball: { pos: lerp(origin[a.player], RIM, p), holder: null, flight: { kind: 'shot', p } } }
}
