import { describe, expect, it } from 'vitest'
import { buildContent } from '../src/content/load.ts'
import { RIM } from '../src/court/geometry.ts'
import { frameAt, playbackRange } from '../src/court/motion.ts'
import { courtStateAt, getCourtState, playRange } from '../src/court/state.ts'
import type { Court, Point, Question } from '../src/types/content.ts'
import { readRawContent } from '../scripts/read-data.ts'

const c = buildContent(readRawContent())
const all = [...c.byId.question.values()].filter((q): q is Question & { court: Court } => !!q.court)
const moments = (q: Question) => ['start', ...q.stages.map((s) => s.id), 'end']
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

const base: Court = {
  court: 'half',
  you: 'O1',
  ball: 'O1',
  players: [
    { id: 'O1', label: '1', team: 'offense', start: { x: 20, y: 60 } },
    { id: 'O2', label: '2', team: 'offense', start: { x: 80, y: 60 } },
  ],
  steps: [],
}
const court = (...steps: Court['steps']): Court => ({ ...base, steps })
const whole = (ct: Court) => ({ from: 0, to: ct.steps.length })

describe('playRange（どこからどこまで再生するか）', () => {
  it('どの問題のどの段階も、終わりは2D図の場面と同じ', () => {
    for (const q of all) {
      for (const m of moments(q)) {
        const r = playRange(q, m)
        expect(r.to, `${q.id} ${m}`).toBe(getCourtState(q, m)!.step)
        expect(r.from).toBeGreaterThanOrEqual(0)
        expect(r.from).toBeLessThanOrEqual(r.to)
      }
    }
  })

  it('開始時は動かない', () => {
    expect(playRange(all[0], 'start')).toEqual({ from: 0, to: 0 })
  })
})

describe('playbackRange（3Dで再生する範囲）', () => {
  it('どの段階も、終わりは2D図の場面と同じで、解説だけ最初から最後まで', () => {
    for (const q of all) {
      for (const m of moments(q)) {
        const r = playbackRange(q, m)
        expect(r.to, `${q.id} ${m}`).toBe(playRange(q, m).to)
        expect(r.from).toBeLessThanOrEqual(r.to)
        if (m === 'end') expect(r).toEqual({ from: 0, to: q.court!.steps.length })
        else expect(r.from).toBe(playRange(q, m).from)
      }
    }
  })

  it('段階の再生は、その段階の場面より先の位置を一度も通らない', () => {
    for (const q of all) {
      for (const s of q.stages) {
        const r = playbackRange(q, s.id)
        const limit = courtStateAt(q.court!, r.to, r.to).positions
        for (let k = 0; k <= 10; k++) {
          const f = frameAt(q.court!, r, k / 10)
          expect(f.time, `${q.id} ${s.id}`).toBeLessThanOrEqual(r.to)
          if (k === 10) expect(f.positions).toEqual(limit)
        }
      }
    }
  })
})

describe('frameAt（途中の位置）', () => {
  it('移動は2点の間の直線上を進む', () => {
    const ct = court({ text: '', actions: [{ type: 'cut', player: 'O2', to: { x: 60, y: 20 } }] })
    const f = frameAt(ct, whole(ct), 0.5)
    expect(f.positions.O2).toEqual({ x: 70, y: 40 })
    expect(f.moving.O2).toEqual({ kind: 'cut', from: { x: 80, y: 60 }, to: { x: 60, y: 20 } })
    expect(f.positions.O1).toEqual({ x: 20, y: 60 })
  })

  it('t は 0〜1 の外に出ても範囲内に収める', () => {
    const ct = court({ text: '', actions: [{ type: 'move', player: 'O2', to: { x: 60, y: 20 } }] })
    expect(frameAt(ct, whole(ct), -1).time).toBe(0)
    expect(frameAt(ct, whole(ct), 2).time).toBe(1)
  })

  it('パスは、出した所から受け手の今の位置へ飛ぶ', () => {
    const ct = court({ text: '', actions: [{ type: 'pass', from: 'O1', to: 'O2' }] })
    // 最初の 0.15 は構え（ボールを持ったまま）。残りの半分の 0.575 で、ちょうど真ん中
    const f = frameAt(ct, whole(ct), 0.575)
    expect(f.ball.pos.x).toBeCloseTo(50)
    expect(f.ball.pos.y).toBeCloseTo(60)
    expect(f.ball.holder).toBeNull()
    expect(f.ball.flight?.kind).toBe('pass')
    expect(f.ball.flight?.p).toBeCloseTo(0.5)
    expect(frameAt(ct, whole(ct), 1).ball).toEqual({ pos: { x: 80, y: 60 }, holder: 'O2', flight: null })
  })

  it('パスの最初は、ボールを持ったまま受け手を向いて構える。止まった場面には出ない', () => {
    const ct = court({ text: '', actions: [{ type: 'pass', from: 'O1', to: 'O2' }] })
    const f = frameAt(ct, whole(ct), 0.1)
    expect(f.ball.holder).toBe('O1')
    expect(f.ball.flight).toBeNull()
    expect(f.thrower).toEqual({ id: 'O1', aim: { x: 80, y: 60 } })
    // パスが始まる前の止まった場面では、先のパスの向きは見せない
    expect(frameAt(ct, whole(ct), 0).thrower).toBeNull()
  })

  it('ドリブルしてからパスする', () => {
    const ct = court({
      text: '',
      actions: [
        { type: 'dribble', player: 'O1', to: { x: 40, y: 30 } },
        { type: 'pass', from: 'O1', to: 'O2' },
      ],
    })
    const early = frameAt(ct, whole(ct), 0.3)
    expect(early.ball.holder).toBe('O1')
    expect(early.ball.flight).toBeNull()
    const late = frameAt(ct, whole(ct), 0.8)
    expect(late.positions.O1).toEqual({ x: 40, y: 30 })
    expect(late.ball.flight?.kind).toBe('pass')
  })

  it('受けてからシュートする。打ったらボールはリングに残る', () => {
    const ct = court({
      text: '',
      actions: [
        { type: 'pass', from: 'O1', to: 'O2' },
        { type: 'shoot', player: 'O2' },
      ],
    })
    expect(frameAt(ct, whole(ct), 0.25).ball.flight?.kind).toBe('pass')
    const f = frameAt(ct, whole(ct), 0.7875) // 構え 0.15 のあと、パスとシュートで残りを半分ずつ
    expect(f.ball.flight?.kind).toBe('shot')
    expect(f.ball.flight?.p).toBeCloseTo(0.5)
    expect(f.shooter).toBe('O2')
    expect(frameAt(ct, whole(ct), 1).ball).toEqual({ pos: RIM, holder: null, flight: null })
  })

  it('スクリーンは、次に動くまで構えが続く', () => {
    const ct = court(
      { text: '', actions: [{ type: 'screen', player: 'O2', to: { x: 30, y: 55 } }] },
      { text: '', actions: [{ type: 'wait' }] },
      { text: '', actions: [{ type: 'cut', player: 'O2', to: { x: 50, y: 20 } }] },
    )
    expect(frameAt(ct, whole(ct), 2 / 3).screening).toEqual(['O2'])
    expect(frameAt(ct, whole(ct), 1).screening).toEqual([])
  })
})

describe('教材の全問題', () => {
  it('再生の終わりは、2D図の位置とボールに一致する', () => {
    for (const q of all) {
      for (const m of moments(q)) {
        const s = getCourtState(q, m)!
        const f = frameAt(q.court, playRange(q, m), 1)
        expect(f.positions, `${q.id} ${m}`).toEqual(s.positions)
        expect(f.ball.holder, `${q.id} ${m}`).toBe(s.ballHolder)
      }
    }
  })

  it('途中で、その段階の場面より先へは進まない', () => {
    for (const q of all) {
      for (const m of moments(q)) {
        const r = playRange(q, m)
        for (const t of [0, 0.33, 0.66, 1, 5]) expect(frameAt(q.court, r, t).time).toBeLessThanOrEqual(r.to)
      }
    }
  })

  it('選手もボールも瞬間移動しない', () => {
    for (const q of all) {
      const range = whole(q.court)
      const n = range.to * 100
      if (n === 0) continue
      let prev = frameAt(q.court, range, 0)
      for (let i = 1; i <= n; i++) {
        const f = frameAt(q.court, range, i / n)
        for (const p of q.court.players) expect(dist(prev.positions[p.id], f.positions[p.id]), `${q.id} ${p.id} ${i}`).toBeLessThan(5)
        expect(dist(prev.ball.pos, f.ball.pos), `${q.id} ball ${i}`).toBeLessThan(8)
        prev = f
      }
    }
  })

  it('1ステップずつの位置は courtStateAt と同じ', () => {
    for (const q of all) {
      const range = whole(q.court)
      for (let i = 0; i <= range.to; i++) {
        const f = frameAt(q.court, { from: i, to: i }, 0)
        expect(f.positions).toEqual(courtStateAt(q.court, i).positions)
      }
    }
  })
})
