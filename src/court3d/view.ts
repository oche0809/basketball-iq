// 3Dの画面。描くのは「呼ばれたとき」と「視点を動かしたとき」だけ（電池のため）。
// このファイルは three を読み込むので、Court3D.tsx から必要な時だけ import する。
import * as T from 'three'
import type { Trail } from '../court/state.ts'
import { frameAt, type Frame } from '../court/motion.ts'
import type { Court, Point } from '../types/content.ts'
import { addBackdrop, addCourt, disposeObject, makeBall, makeFigure, mesh, setStance, textSprite, type Figure } from './figures.ts'
import { posesFor, toWorld } from './pose.ts'

export type Spot = { id: string; point: Point }
// spots：今描く印。frameSpots：この問題で後から出る印も含む、カメラに入れる位置
// range：再生する範囲（from===to なら静止）。playKey が変わったら最初から再生し直す
export type Scene3D = { court: Court; range: { from: number; to: number }; playKey: string; trails: Trail[]; spots: Spot[]; frameSpots: Point[] }

const HOME = { theta: 0, phi: 0.68, zoom: 1 }
// 見る向き。theta：左右に回る角度、phi：高さ（0に近いほど真上）
export const ANGLES = {
  front: { theta: 0, phi: 0.68 },
  back: { theta: Math.PI, phi: 0.68 },
  side: { theta: Math.PI / 2, phi: 0.68 },
  top: { theta: 0, phi: 0.1 },
} as const
export type AngleName = keyof typeof ANGLES
// 小さい画面でも見分けられるように、人形とボールは実物より大きく描く
const FIGURE_SCALE = 1.15
const BALL_SCALE = 1.4
const STEP_SECONDS = 1.5 // 1つの動きにかける時間
const LEAD_SECONDS = 0.5 // 再生の前に、最初の配置を見せる時間
const RIM_HEIGHT = 3.05
const GAIT_HZ = 2.2 // 足の振りの速さ（往復／秒）
const TURN_SPEED = 5 // 体の向きを変える速さ（ラジアン／秒）

// 今の向きから目標の向きへ、近い回り方で最大 step だけ回す
function turnToward(now: number, target: number, step: number) {
  let d = (target - now) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return Math.abs(d) <= step ? target : now + Math.sign(d) * step
}

export class View {
  private renderer = new T.WebGLRenderer({ antialias: true }) // 使えない端末では、ここで例外になる
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(40, 154 / 144, 0.1, 200)
  private figures = new Map<string, Figure>()
  private marks = new T.Group() // 矢印と A・B・C の印
  private courtKey = ''
  private ball: T.Mesh | null = null
  private orbit = { ...HOME }
  private target = new T.Vector3()
  private fit: T.Vector3[] = [] // 画面に必ず入れる点
  private tracks: T.Vector3[] = [] // 選手が立つ・通る場所（足元と頭の上の札の高さ）
  private fitAngle: { theta: number; phi: number } = { theta: HOME.theta, phi: HOME.phi } // 距離を決める時の向き
  private resizer: ResizeObserver | null = null
  private raf = 0
  private playKey = ''
  private lastSec = 0
  private holdY = 1.5 // ボールを持っている時の高さ（両手の位置）
  private container: HTMLElement

  constructor(container: HTMLElement) {
    this.container = container
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.outputEncoding = T.sRGBEncoding
    const el = this.renderer.domElement
    el.style.display = 'block'
    el.style.touchAction = 'pan-y' // 縦になぞるとページがスクロール、横になぞると回る
    el.addEventListener('webglcontextrestored', () => setTimeout(() => this.render(), 0))
    this.bindPointer(el)
    container.appendChild(el)
    if (window.ResizeObserver) {
      this.resizer = new ResizeObserver(() => this.render())
      this.resizer.observe(container)
    }
  }

  private bindPointer(el: HTMLCanvasElement) {
    const pts = new Map<number, [number, number]>()
    const spread = () => {
      const [a, b] = [...pts.values()]
      return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0
    }
    el.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, [e.clientX, e.clientY])
      el.setPointerCapture(e.pointerId)
    })
    el.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId)
      if (!prev) return
      const before = spread()
      pts.set(e.pointerId, [e.clientX, e.clientY])
      if (pts.size > 1) {
        const after = spread()
        if (before && after) this.zoom(before / after)
      } else {
        this.orbit.theta -= (e.clientX - prev[0]) * 0.008
        if (e.pointerType !== 'touch') this.orbit.phi = Math.max(0.05, Math.min(1.45, this.orbit.phi - (e.clientY - prev[1]) * 0.006))
      }
      this.render()
    })
    const up = (e: PointerEvent) => pts.delete(e.pointerId)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  private zoom(f: number) {
    this.orbit.zoom = Math.max(0.35, Math.min(1.8, this.orbit.zoom * f))
  }

  resetView() {
    this.setAngle('front')
  }

  // 決まった向きから見る（問題の範囲がすべて入る距離に直す）
  setAngle(name: AngleName, zoom = 1) {
    const a = ANGLES[name]
    this.fitAngle = { ...a }
    this.orbit = { ...a, zoom }
    this.render()
  }

  show({ court, range, playKey, trails, spots, frameSpots }: Scene3D) {
    // 問題が変わったら、コートと人形を作り直して視点を戻す
    const key = JSON.stringify([court.players, court.you, !!court.show_middle_line, court.steps, frameSpots])
    if (key !== this.courtKey) {
      this.courtKey = key
      this.playKey = '' // 作り直したら、必ず最初から描き直す
      this.clear()
      this.orbit = { ...HOME }
      this.fitAngle = { theta: HOME.theta, phi: HOME.phi }
      addBackdrop(this.scene)
      addCourt(this.scene, !!court.show_middle_line)
      this.ball = makeBall(this.scene)
      this.ball.scale.setScalar(BALL_SCALE)
      this.scene.add(this.marks)
      this.frameCourt(court, frameSpots)
    }
    this.drawMarks(trails, spots)
    if (playKey !== this.playKey) {
      this.playKey = playKey
      this.play(court, range)
    }
  }

  // range を最初から再生する。動きがない・「視差・動きを減らす」設定の時は、終わりの場面を静止で出す
  private play(court: Court, range: { from: number; to: number }) {
    cancelAnimationFrame(this.raf)
    const total = (range.to - range.from) * STEP_SECONDS
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (total <= 0 || calm) {
      this.apply(court, frameAt(court, range, 1), 0, true)
      return
    }
    this.apply(court, frameAt(court, range, 0), 0, true)
    const t0 = performance.now()
    const tick = (now: number) => {
      const sec = Math.max(0, (now - t0) / 1000 - LEAD_SECONDS)
      const t = Math.min(1, sec / total)
      this.apply(court, frameAt(court, range, t), sec)
      if (t < 1) this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  // 位置が変わっている選手か（動きの最後の少しは moving でなくなるので、位置の差でも見る）
  private isShifting(_court: Court, frame: Frame, id: string) {
    const f = this.figures.get(id)
    const now = toWorld(frame.positions[id])
    return !!f && Math.hypot(f.root.position.x - now.x, f.root.position.z - now.z) > 0.002
  }

  // 動画の書き出し用（tools/video）：アニメーションを回さず、指定した時刻の場面を1コマ描く
  seek(court: Court, range: { from: number; to: number }, t: number, sec: number) {
    this.apply(court, frameAt(court, range, t), sec)
  }

  private apply(court: Court, frame: Frame, sec: number, snap = false) {
    const dt = Math.max(0, Math.min(0.1, sec - this.lastSec)) // 1コマで曲がれる量を抑える
    this.lastSec = sec
    const poses = posesFor(court, frame)
    poses.forEach((p) => {
      let f = this.figures.get(p.id)
      if (!f) {
        f = makeFigure(p)
        f.root.scale.setScalar(FIGURE_SCALE)
        this.figures.set(p.id, f)
        this.scene.add(f.root)
      }
      // 走り・すり足の強さは、動き出しと止まりでゆるやかに変える
      const moving = !!frame.moving[p.id] || (p.team === 'defense' && this.isShifting(court, frame, p.id))
      f.gait.amount = snap ? 0 : f.gait.amount + ((moving ? 1 : 0) - f.gait.amount) * Math.min(1, dt * 8)
      f.gait.phase += dt * GAIT_HZ * 2 * Math.PI
      const bob = Math.abs(Math.sin(f.gait.phase)) * 0.03 * f.gait.amount
      f.root.position.set(p.x, bob, p.z)
      f.body.rotation.y = snap ? p.face : turnToward(f.body.rotation.y, p.face, dt * TURN_SPEED)
      setStance(f, p.stance, p.team === 'defense')
    })
    this.placeBall(frame, sec)
    this.render()
  }

  // その問題で選手が通る場所・印・リングが入る範囲を、できるだけ大きく写す。
  // 段階ごとではなく問題ごとに決めるので、途中でカメラは動かない
  private frameCourt(court: Court, spots: Point[]) {
    const points = [...spots, ...court.players.map((p) => p.start)]
    for (const step of court.steps) for (const a of step.actions) if ('to' in a && typeof a.to === 'object') points.push(a.to)
    const floor = points.map(toWorld)
    this.tracks = floor.flatMap((p) => [0, 2.3].map((y) => new T.Vector3(p.x, y, p.z)))
    const halfWidth = Math.max(4.5, ...floor.map((p) => Math.abs(p.x) + 0.6))
    const far = Math.min(0.6, ...floor.map((p) => p.z - 0.6))
    const near = Math.max(8, ...floor.map((p) => p.z + 0.8))
    this.target.set(0, 0.8, (far + near) / 2)
    this.fit = []
    for (const x of [-halfWidth, halfWidth]) for (const z of [far, near]) for (const y of [0, 2.2 * FIGURE_SCALE]) this.fit.push(new T.Vector3(x, y, z))
    this.fit.push(new T.Vector3(0, 3.9, 1.2)) // バックボードの上
  }

  // fitAngle の向きから見て、fit の点がすべて入る距離
  private distance() {
    const half = Math.tan((this.camera.fov * Math.PI) / 360)
    const { theta, phi } = this.fitAngle
    const [sp, cp, st, ct] = [Math.sin(phi), Math.cos(phi), Math.sin(theta), Math.cos(theta)]
    let d = 5
    for (const p of this.fit) {
      const [x, y, z] = [p.x - this.target.x, p.y - this.target.y, p.z - this.target.z]
      const right = x * ct - z * st
      const up = -x * cp * st + y * sp - z * cp * ct
      const toward = x * sp * st + y * cp + z * sp * ct // カメラに近い向きの分
      d = Math.max(d, Math.abs(right) / (half * this.camera.aspect) + toward, Math.abs(up) / half + toward)
    }
    return d * 1.02
  }

  private placeBall(frame: Frame, sec: number) {
    const ball = this.ball!
    const holder = frame.ball.holder ? this.figures.get(frame.ball.holder) : null
    const flight = frame.ball.flight
    if (holder) {
      // 両手の間。ドリブル中は床で弾ませる
      holder.root.updateMatrixWorld(true)
      const [a, b] = holder.hands.map((h) => h.getWorldPosition(new T.Vector3()))
      ball.position.copy(a.add(b).multiplyScalar(0.5))
      this.holdY = ball.position.y
      if (frame.moving[frame.ball.holder!]?.kind === 'dribble') {
        const bounce = Math.abs(Math.sin(sec * 7))
        ball.position.y = 0.3 + (this.holdY - 0.3) * bounce
      }
      return
    }
    const at = toWorld(frame.ball.pos)
    let y = RIM_HEIGHT - 0.15 // シュート後はリングの中
    if (flight?.kind === 'pass') y = this.holdY + Math.sin(flight.p * Math.PI) * 0.35
    else if (flight) y = this.holdY + 0.4 + (RIM_HEIGHT - this.holdY - 0.4) * flight.p + Math.sin(flight.p * Math.PI) * 1.2
    ball.position.set(at.x, y, at.z)
  }

  private drawMarks(trails: Trail[], spots: Spot[]) {
    disposeObject(this.marks)
    this.marks.clear()
    const paint = (color: number) => new T.MeshBasicMaterial({ color })
    const strip = (x: number, z: number, len: number, angle: number, color: number) => {
      mesh(new T.PlaneGeometry(0.09, len), paint(color), this.marks, x, 0.02, z).rotation.set(-Math.PI / 2, 0, angle)
    }
    for (const t of trails) {
      const a = toWorld(t.kind === 'pass' ? t.fromPos : t.from)
      const b = toWorld(t.kind === 'pass' ? t.toPos : t.to)
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len < 0.8) continue
      const angle = Math.atan2(b.x - a.x, b.z - a.z)
      const ux = (b.x - a.x) / len
      const uz = (b.z - a.z) / len
      const color = t.kind === 'pass' ? 0xf97316 : 0xcbd5e1
      const end = len - 0.6 // 選手の足元は空ける
      const [dash, gap] = t.kind === 'pass' ? [0.3, 0.22] : t.kind === 'dribble' ? [0.12, 0.14] : [end, 0]
      for (let d = 0; d < end - 0.01; d += dash + gap) {
        const l = Math.min(dash, end - d)
        strip(a.x + ux * (d + l / 2), a.z + uz * (d + l / 2), l, angle, color)
      }
      const head = mesh(new T.CircleGeometry(0.2, 3), paint(color), this.marks, a.x + ux * end, 0.022, a.z + uz * end)
      head.rotation.set(-Math.PI / 2, 0, angle - Math.PI / 2)
    }
    for (const s of spots) {
      const at = toWorld(s.point)
      const disc = new T.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 })
      mesh(new T.CircleGeometry(0.45, 32), disc, this.marks, at.x, 0.015, at.z).rotation.x = -Math.PI / 2
      const label = textSprite(s.id, '#b45309', 1.1)
      label.position.set(at.x, 0.6, at.z)
      this.marks.add(label)
    }
  }

  // 動画の書き出し用：選手の立つ・通る場所が端で切れない範囲で、いちばん大きく写せる倍率（min〜1）
  // views：カメラを動かす場合は、通る向きをすべて渡す（どの向きでも切れない倍率にする）
  fitZoom(min: number, views: { theta: number; phi: number }[] = [this.orbit]) {
    this.render() // 画面の大きさを反映する
    const base = this.distance()
    const v = new T.Vector3()
    for (let z = min; z <= 1.3; z = Math.round((z + 0.01) * 100) / 100) {
      const ok = views.every(({ theta, phi }) => {
        const dist = base * z
        this.camera.position.set(
          this.target.x + dist * Math.sin(phi) * Math.sin(theta),
          this.target.y + dist * Math.cos(phi),
          this.target.z + dist * Math.sin(phi) * Math.cos(theta),
        )
        this.camera.lookAt(this.target)
        this.camera.updateMatrixWorld(true)
        return this.tracks.every((p) => v.copy(p).project(this.camera) && Math.abs(v.x) <= 0.9 && Math.abs(v.y) <= 0.9)
      })
      if (ok) return z
    }
    return 1.3
  }

  // 動画の書き出し用：カメラの向きだけを変える（倍率と距離の基準はそのまま）
  setOrbit(theta: number, phi: number) {
    this.orbit.theta = theta
    this.orbit.phi = phi
  }

  private render() {
    const { clientWidth: w, clientHeight: h } = this.container
    if (!w || !h) return
    const size = this.renderer.getSize(new T.Vector2())
    if (size.x !== w || size.y !== h) {
      this.renderer.setSize(w, h)
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    }
    const dist = this.distance() * this.orbit.zoom
    const { theta, phi } = this.orbit
    this.camera.position.set(
      this.target.x + dist * Math.sin(phi) * Math.sin(theta),
      this.target.y + dist * Math.cos(phi),
      this.target.z + dist * Math.sin(phi) * Math.cos(theta),
    )
    this.camera.lookAt(this.target)
    this.renderer.render(this.scene, this.camera)
  }

  private clear() {
    disposeObject(this.scene)
    ;(this.scene.background as T.Texture | null)?.dispose()
    this.scene.background = null
    this.scene.clear()
    this.marks.clear()
    this.figures.clear()
    this.ball = null
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resizer?.disconnect()
    this.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
