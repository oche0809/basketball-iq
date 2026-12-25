import { describe, expect, it } from 'vitest'
import { buildContent } from '../src/content/load.ts'
import { frameAt } from '../src/court/motion.ts'
import { RIM } from '../src/court/geometry.ts'
import { MIN_GAP, posesFor, toWorld } from '../src/court3d/pose.ts'
import type { Court } from '../src/types/content.ts'
import { readRawContent } from '../scripts/read-data.ts'

const court: Court = {
  court: 'half',
  you: 'O1',
  ball: 'O1',
  players: [
    { id: 'O1', label: '1', team: 'offense', start: { x: 20, y: 60 } },
    { id: 'O2', label: '2', team: 'offense', start: { x: 80, y: 60 } },
    { id: 'D1', label: '1', team: 'defense', start: { x: 20, y: 40 } },
  ],
  steps: [{ text: '', actions: [{ type: 'screen', player: 'O2', to: { x: 30, y: 55 } }] }],
}
const at = (step: number) => posesFor(court, frameAt(court, { from: step, to: step }, 0))
const pose = (step: number, id: string) => at(step).find((p) => p.id === id)!

describe('toWorld（データ座標→3Dのメートル）', () => {
  it('横15m・縦14m。エンドラインが z=0、リングは z=1.575', () => {
    expect(toWorld({ x: 0, y: 0 })).toEqual({ x: -7.5, z: 0 })
    expect(toWorld({ x: 100, y: 100 })).toEqual({ x: 7.5, z: 14 })
    expect(toWorld({ x: 50, y: 11.25 }).x).toBeCloseTo(0)
    expect(toWorld({ x: 50, y: 11.25 }).z).toBeCloseTo(1.575)
  })
})

describe('posesFor（静止した姿勢と向き）', () => {
  it('ボールを持つ人はリングを向いて構える', () => {
    const p = pose(0, 'O1')
    expect(p.stance).toBe('hold')
    // リングは右奥（+x, -z）
    expect(Math.sin(p.face)).toBeGreaterThan(0)
    expect(Math.cos(p.face)).toBeLessThan(0)
  })

  it('ほかの選手はボールを向く', () => {
    expect(pose(0, 'O2').stance).toBe('ready')
    expect(Math.sin(pose(0, 'O2').face)).toBeCloseTo(-1)
  })

  it('守備は守りの構えでボールを向く', () => {
    const p = pose(0, 'D1')
    expect(p.stance).toBe('guard')
    expect(Math.cos(p.face)).toBeCloseTo(1)
  })

  it('守備は動いている間もボールを向き続ける', () => {
    const c: Court = { ...court, steps: [{ text: '', actions: [{ type: 'move', player: 'D1', to: { x: 60, y: 30 } }] }] }
    for (const t of [0.25, 0.5, 0.75]) {
      const f = frameAt(c, { from: 0, to: 1 }, t)
      const d = posesFor(c, f).find((x) => x.id === 'D1')!
      const me = toWorld(f.positions.D1)
      const b = toWorld(f.ball.pos)
      const len = Math.hypot(b.x - me.x, b.z - me.z)
      expect(Math.sin(d.face)).toBeCloseTo((b.x - me.x) / len)
      expect(Math.cos(d.face)).toBeCloseTo((b.z - me.z) / len)
    }
  })

  it('攻撃は動いている間は進む方向を向く', () => {
    // O2 が (80,60) → (30,55) へ動く途中。向きは動く先の方向（左へ少し手前）
    const p = posesFor(court, frameAt(court, { from: 0, to: 1 }, 0.5)).find((x) => x.id === 'O2')!
    const dx = -50 * 0.15
    const dz = (-5 * 14) / 100
    expect(Math.sin(p.face)).toBeCloseTo(dx / Math.hypot(dx, dz))
    expect(Math.cos(p.face)).toBeCloseTo(dz / Math.hypot(dx, dz))
    // 止まったらボールを向く
    expect(Math.sin(pose(1, 'O2').face)).toBeLessThan(0)
  })

  it('スクリーンで止まった選手は、スクリーンの構え', () => {
    expect(pose(1, 'O2').stance).toBe('screen')
  })

  it('「あなた」は1人だけ', () => {
    expect(at(0).filter((p) => p.isYou).map((p) => p.id)).toEqual(['O1'])
  })

  it('全問題の全ステップで、選手全員の姿勢が数値で出る', () => {
    for (const q of buildContent(readRawContent()).byId.question.values()) {
      if (!q.court) continue
      for (let i = 0; i <= q.court.steps.length; i++) {
        const list = posesFor(q.court, frameAt(q.court, { from: i, to: i }, 0))
        expect(list).toHaveLength(q.court.players.length)
        for (const p of list) expect([p.x, p.z, p.face].every(Number.isFinite), `${q.id} ${i} ${p.id}`).toBe(true)
      }
    }
  })
})

describe('人形どうしの重なり', () => {
  const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

  it('ぴったり重なった2人も、決めた間隔まで離れる。守備を多めに動かす', () => {
    const c: Court = {
      court: 'half',
      you: 'O1',
      ball: 'O1',
      players: [
        { id: 'O1', label: '1', team: 'offense', start: { x: 50, y: 50 } },
        { id: 'D1', label: '1', team: 'defense', start: { x: 50, y: 50 } },
      ],
      steps: [{ text: '', actions: [] }],
    }
    const [o, d] = posesFor(c, frameAt(c, { from: 0, to: 0 }, 0))
    const base = toWorld({ x: 50, y: 50 })
    expect(near(o, d)).toBeCloseTo(MIN_GAP)
    expect(near(d, base)).toBeGreaterThan(near(o, base))
  })

  it('離れている2人は動かさない', () => {
    const [o1, o2] = posesFor(court, frameAt(court, { from: 0, to: 0 }, 0))
    expect(o1.x).toBeCloseTo(toWorld({ x: 20, y: 60 }).x)
    expect(o2.x).toBeCloseTo(toWorld({ x: 80, y: 60 }).x)
  })

  it('全問題・全時刻で、人形どうしの中心は決めた間隔（から少しの誤差）以上離れている', () => {
    for (const q of buildContent(readRawContent()).byId.question.values()) {
      const c = q.court
      if (!c?.steps.length) continue
      for (let t = 0; t <= c.steps.length; t += 0.05) {
        const list = posesFor(c, frameAt(c, { from: 0, to: c.steps.length }, t))
        for (let i = 0; i < list.length; i++)
          for (let j = i + 1; j < list.length; j++)
            expect(near(list[i], list[j]), `${q.id} t=${t.toFixed(2)} ${list[i].id}/${list[j].id}`).toBeGreaterThanOrEqual(MIN_GAP - 0.05)
      }
    }
  })
})

describe('投げた人の向き', () => {
  const base = {
    court: 'half' as const,
    you: 'O1',
    ball: 'O1',
    players: [
      { id: 'O1', label: '1', team: 'offense' as const, start: { x: 30, y: 60 } },
      { id: 'O2', label: '2', team: 'offense' as const, start: { x: 80, y: 60 } },
    ],
  }
  const faceAim = (c: Court, t: number, aim: { x: number; y: number }) => {
    const f = frameAt(c, { from: 0, to: 1 }, t)
    const me = toWorld(f.positions.O1)
    const a = toWorld(aim)
    const len = Math.hypot(a.x - me.x, a.z - me.z)
    const p = posesFor(c, f).find((x) => x.id === 'O1')!
    expect(Math.sin(p.face)).toBeCloseTo((a.x - me.x) / len)
    expect(Math.cos(p.face)).toBeCloseTo((a.z - me.z) / len)
  }

  it('パスを出した人は、ボールが飛んでいる間ずっと受け手を向く（出した瞬間も）', () => {
    const c: Court = { ...base, steps: [{ text: '', actions: [{ type: 'pass', from: 'O1', to: 'O2' }] }] }
    for (const t of [0.01, 0.2, 0.5, 0.9]) faceAim(c, t, { x: 80, y: 60 })
  })

  it('パスを出す前の構えの間も、ボールを持つ人は受け手を向く（リングではなく）', () => {
    const c: Court = { ...base, steps: [{ text: '', actions: [{ type: 'pass', from: 'O1', to: 'O2' }] }] }
    const f = frameAt(c, { from: 0, to: 1 }, 0.1)
    expect(f.ball.holder).toBe('O1')
    faceAim(c, 0.1, { x: 80, y: 60 })
    // 止まった場面では、先のパスの向きは見せない（ボールを持つ人はリングを向く）
    const still = posesFor(c, frameAt(c, { from: 0, to: 1 }, 0)).find((x) => x.id === 'O1')!
    expect(still.stance).toBe('hold')
    expect(Math.sin(still.face)).toBeGreaterThan(0)
  })

  it('シュートを打った人は、ボールが飛んでいる間ずっとリングを向く（打った瞬間も）', () => {
    const c: Court = { ...base, steps: [{ text: '', actions: [{ type: 'shoot', player: 'O1' }] }] }
    for (const t of [0.01, 0.2, 0.5, 0.9]) faceAim(c, t, RIM)
  })
})
