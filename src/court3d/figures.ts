// 3Dのコート・ゴール・木製デッサン人形風の選手・ボール（作戦盤 board3d.js の形を移したもの）。
import * as T from 'three'
import type { PlayerPose, Stance } from './pose.ts'

export function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!)
  const tex = new T.CanvasTexture(c)
  tex.encoding = T.sRGBEncoding
  tex.anisotropy = 4
  return tex
}

export function mesh(geo: T.BufferGeometry, material: T.Material, parent: T.Object3D, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

const lambert = (color: number) => new T.MeshLambertMaterial({ color })
// 画面で指定どおりの色に見えるよう変換する
const solid = (color: number) => new T.MeshLambertMaterial({ color: new T.Color(color).convertSRGBToLinear() })

/* ---------- 背景・コート・ゴール ---------- */
export function addBackdrop(scene: T.Scene) {
  scene.background = canvasTexture(4, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#07080c')
    grad.addColorStop(0.55, '#1b1310')
    grad.addColorStop(1, '#2c1c12')
    g.fillStyle = grad
    g.fillRect(0, 0, 4, 256)
  })
  scene.add(new T.HemisphereLight(0xffffff, 0x6a5a4e, 0.8))
  const sun = new T.DirectionalLight(0xffffff, 0.5)
  sun.position.set(-4, 10, 12)
  scene.add(sun)
}

// 線の寸法は2D図（Court.tsx）と同じ。単位は10cm（150×140）
function courtTexture(middleLine: boolean) {
  const S = 10
  return canvasTexture(194 * S, 162 * S, (g) => {
    g.scale(S, S)
    g.translate(22, 20)
    g.fillStyle = '#1a1210'
    g.fillRect(-22, -20, 194, 162)
    g.fillStyle = '#2e1e14'
    g.fillRect(0, 0, 150, 140)
    g.fillStyle = '#3b2618'
    g.fillRect(50.5, 0, 49, 58)
    g.strokeStyle = '#c4c6cc'
    g.lineWidth = 0.8
    g.strokeRect(0, 0, 150, 140)
    for (const p of [
      'M50.5 0 L50.5 58 L99.5 58 L99.5 0',
      'M57 58 A18 18 0 0 0 93 58',
      'M9 0 L9 29.9 A67.5 67.5 0 0 0 141 29.9 L141 0',
      'M62.5 15.75 A12.5 12.5 0 0 0 87.5 15.75',
      'M57 140 A18 18 0 0 1 93 140',
      ...(middleLine ? ['M75 0 L75 140'] : []),
    ])
      g.stroke(new Path2D(p))
    g.setLineDash([3, 3])
    g.stroke(new Path2D('M57 58 A18 18 0 0 1 93 58'))
  })
}

export function addCourt(scene: T.Scene, middleLine: boolean) {
  // 床の画像は x：-22〜172、y：-20〜142（10cm単位）
  const floor = mesh(new T.PlaneGeometry(19.4, 16.2), new T.MeshLambertMaterial({ map: courtTexture(middleLine) }), scene, 0, 0, 6.1)
  floor.rotation.x = -Math.PI / 2
  // ゴール（リム 3.05m、エンドラインから 1.575m）
  mesh(new T.BoxGeometry(1.8, 1.05, 0.04), new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }), scene, 0, 3.425, 1.2)
  const frame = lambert(0x555a66)
  mesh(new T.BoxGeometry(0.59, 0.03, 0.02), frame, scene, 0, 3.5, 1.23)
  mesh(new T.BoxGeometry(0.03, 0.45, 0.02), frame, scene, -0.295, 3.28, 1.23)
  mesh(new T.BoxGeometry(0.03, 0.45, 0.02), frame, scene, 0.295, 3.28, 1.23)
  mesh(new T.TorusGeometry(0.225, 0.015, 8, 32), lambert(0xea580c), scene, 0, 3.05, 1.575).rotation.x = Math.PI / 2
  const net = new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.6 })
  mesh(new T.CylinderGeometry(0.22, 0.15, 0.42, 16, 3, true), net, scene, 0, 2.84, 1.575).renderOrder = 1
  mesh(new T.CylinderGeometry(0.08, 0.08, 3.4, 12), frame, scene, 0, 1.7, -2.0)
  mesh(new T.BoxGeometry(0.1, 0.1, 3.2), frame, scene, 0, 3.3, -0.42)
}

export function makeBall(parent: T.Object3D) {
  const ball = mesh(new T.SphereGeometry(0.123, 20, 16), lambert(0xf97316), parent)
  const seam = new T.MeshBasicMaterial({ color: 0x5b2a0c })
  mesh(new T.TorusGeometry(0.123, 0.004, 4, 32), seam, ball)
  mesh(new T.TorusGeometry(0.123, 0.004, 4, 32), seam, ball).rotation.y = Math.PI / 2
  return ball
}

/* ---------- 人形：丸い端の棒をつないだ一色のデッサン人形（身長 約170cm） ---------- */
const HIP = 0.84
const WAIST = 0.9
const THIGH = 0.38
const SHIN = 0.36
const ANKLE = 0.1

const capsule = (r: number, len: number) => new T.CapsuleGeometry(r, len, 6, 14)
const sphere = (r: number) => new T.SphereGeometry(r, 20, 14)

type Limb = { root: T.Group; joint: T.Group; end: number }
export type Figure = {
  root: T.Group
  body: T.Group
  upper: T.Group
  head: T.Group
  arms: Limb[]
  legs: Limb[]
  feet: T.Group[]
  hands: T.Group[]
  gait: { amount: number; phase: number } // 走り・すり足の強さ（0〜1）と、足の振りの進み
}

function limb(parent: T.Object3D, x: number, y: number, upperLen: number, lowerLen: number, r1: number, r2: number, material: T.Material): Limb {
  const root = new T.Group()
  root.position.set(x, y, 0)
  parent.add(root)
  mesh(capsule(r1, upperLen - 0.02), material, root, 0, -upperLen / 2, 0)
  const joint = new T.Group()
  joint.position.y = -upperLen
  root.add(joint)
  mesh(capsule(r2, lowerLen - 0.01), material, joint, 0, -lowerLen / 2, 0)
  return { root, joint, end: -lowerLen }
}

function hand(arm: Limb, side: number, material: T.Material) {
  const h = new T.Group()
  h.position.y = arm.end - 0.045
  arm.joint.add(h)
  mesh(sphere(0.05), material, h).scale.set(0.55, 1.1, 0.95)
  for (let i = 0; i < 4; i++) mesh(capsule(0.014, 0.055), material, h, 0, -0.07, (i - 1.5) * 0.026)
  mesh(capsule(0.016, 0.035), material, h, -side * 0.012, -0.025, 0.055).rotation.x = -0.7
  return h
}

function contactShadow(root: T.Object3D) {
  const map = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 64)
    g.addColorStop(0, 'rgba(0,0,0,0.85)')
    g.addColorStop(0.65, 'rgba(0,0,0,0.5)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  mesh(new T.PlaneGeometry(1.0, 0.9), material, root, 0, 0.006, 0).rotation.x = -Math.PI / 2
}

// 文字の札。いつも手前に見える
export function textSprite(text: string, color: string, width: number) {
  const map = canvasTexture(160, 80, (c) => {
    c.font = 'bold 46px sans-serif'
    const w = Math.min(156, c.measureText(text).width + 34)
    const x = (160 - w) / 2
    const r = 12
    c.beginPath()
    c.moveTo(x + r, 6)
    c.arcTo(x + w, 6, x + w, 74, r)
    c.arcTo(x + w, 74, x, 74, r)
    c.arcTo(x, 74, x, 6, r)
    c.arcTo(x, 6, x + w, 6, r)
    c.fillStyle = color
    c.fill()
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 80, 42)
  })
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false }))
  sprite.scale.set(width, width / 2, 1)
  sprite.renderOrder = 2
  return sprite
}

// 色の意味は2D図と同じ（青＝オフェンス、白＝ディフェンス）
const TEAM = {
  offense: { body: 0x3b6fe0, tag: '#1d4ed8' },
  defense: { body: 0xe6e8ee, tag: '#b91c1c' },
  neutral: { body: 0x8b93a3, tag: '#374151' },
}

export function makeFigure(p: Pick<PlayerPose, 'label' | 'team' | 'isYou'>): Figure {
  const skin = solid(TEAM[p.team].body)
  const root = new T.Group()
  const g = new T.Group() // 体（札と足元の輪は root に置く）
  root.add(g)

  mesh(capsule(0.115, 0.1), skin, g, 0, HIP, 0).rotation.z = Math.PI / 2
  // 腰から上は別のまとまりにして、脚を動かさずに上体だけ倒せるようにする
  const upper = new T.Group()
  upper.position.y = WAIST
  g.add(upper)
  mesh(capsule(0.112, 0.09), skin, upper, 0, 0.08, 0)
  mesh(capsule(0.15, 0.13), skin, upper, 0, 0.27, 0).scale.set(1.08, 1, 0.74)
  mesh(capsule(0.042, 0.06), skin, upper, 0, 0.5, 0.005)
  const head = new T.Group()
  head.position.y = 0.65
  upper.add(head)
  mesh(sphere(0.12), skin, head).scale.set(0.95, 1.05, 1)

  const figure: Figure = { root, body: g, upper, head, arms: [], legs: [], feet: [], hands: [], gait: { amount: 0, phase: 0 } }
  for (const s of [-1, 1]) {
    mesh(sphere(0.072), skin, upper, s * 0.2, 0.42, 0)
    const arm = limb(upper, s * 0.215, 0.42, 0.29, 0.27, 0.058, 0.05, skin)
    figure.hands.push(hand(arm, s, skin))
    figure.arms.push(arm)
    const leg = limb(g, s * 0.11, HIP - 0.02, THIGH, SHIN, 0.08, 0.064, skin)
    const ankle = new T.Group()
    ankle.position.y = leg.end
    leg.joint.add(ankle)
    mesh(capsule(0.06, 0.13), skin, ankle, 0, -0.038, 0.05).rotation.x = Math.PI / 2
    figure.legs.push(leg)
    figure.feet.push(ankle)
  }
  contactShadow(root)

  const tag = textSprite(p.isYou ? 'あなた' : p.label, p.isYou ? '#15803d' : TEAM[p.team].tag, 0.85)
  tag.position.y = 1.93
  root.add(tag)

  if (p.isYou) {
    const ring = mesh(new T.RingGeometry(0.36, 0.5, 32), new T.MeshBasicMaterial({ color: 0x22c55e }), root, 0, 0.012, 0)
    ring.rotation.x = -Math.PI / 2
  }
  return figure
}

/* ---------- 姿勢 ---------- */
// x：腕を前に上げる、z：横に開く、e：ひじ
type Arm = { x: number; z: number; e: number }
const ARMS_HOLD: Arm = { x: -0.5, z: -0.08, e: -1.2 } // 胸の前でボールを持つ
const ARMS_READY: Arm = { x: 0, z: 0.12, e: -0.25 }
const ARMS_SCREEN: Arm = { x: -0.4, z: -0.24, e: -0.6 } // 体の前で組む
const ARMS_GUARD: Arm = { x: -0.35, z: 0.95, e: -0.5 }

const STANCES: Record<Stance, { crouch: number; wide: number; arm: Arm }> = {
  hold: { crouch: 0.45, wide: 0, arm: ARMS_HOLD },
  ready: { crouch: 0.25, wide: 0, arm: ARMS_READY },
  guard: { crouch: 0.4, wide: 0.18, arm: ARMS_GUARD },
  screen: { crouch: 0.22, wide: 0.22, arm: ARMS_SCREEN },
}

// slide：守備の横すべり（足を開いて閉じる）。それ以外は前に踏み出して走る
export function setStance(f: Figure, stance: Stance, slide = false) {
  const { crouch: c, wide, arm: a } = STANCES[stance]
  const { amount: g, phase } = f.gait
  f.legs.forEach((leg, i) => {
    const sign = i ? 1 : -1
    if (slide) {
      leg.root.rotation.set(-c, 0, sign * (wide + g * 0.14 * (1 + Math.sin(phase))))
      leg.joint.rotation.x = c * 2
    } else {
      const swing = Math.sin(phase + (i ? Math.PI : 0))
      leg.root.rotation.set(-c - g * 0.55 * swing, 0, sign * wide)
      leg.joint.rotation.x = c * 2 + g * 0.7 * Math.max(0, -swing) // 後ろへ蹴った足は膝を曲げる
    }
  })
  const lean = c * 0.8
  // 低くなった分だけ体を下げて、足を床に着ける
  const low = Math.min(
    ...f.legs.map((leg) => {
      const th = leg.root.rotation.x
      return HIP - 0.02 - (THIGH * Math.cos(th) + SHIN * Math.cos(th + leg.joint.rotation.x)) * Math.cos(leg.root.rotation.z)
    }),
  )
  f.body.position.y = ANKLE - low
  f.upper.rotation.x = lean
  f.head.rotation.x = -lean * 0.7 // 顔は前を向く
  f.legs.forEach((leg, i) => f.feet[i].rotation.set(-(leg.root.rotation.x + leg.joint.rotation.x), 0, -leg.root.rotation.z))
  f.arms.forEach((arm, i) => {
    // 走る時、ボールを持たず構えていない人は、足と逆に腕を振る
    const swing = stance === 'ready' && !slide ? g * 0.6 * Math.sin(phase + (i ? 0 : Math.PI)) : 0
    arm.root.rotation.set(a.x - lean + swing, 0, (i ? 1 : -1) * a.z) // 上体を倒しても腕の向きは変えない
    arm.joint.rotation.x = a.e
  })
}

// 作り直すときに、描画に使ったメモリを返す
export function disposeObject(o: T.Object3D) {
  o.traverse((c) => {
    const m = c as T.Mesh
    // Sprite の形は three の中で共有されているので返さない
    if (m.geometry && !(c instanceof T.Sprite)) m.geometry.dispose()
    for (const material of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      ;(material as T.MeshBasicMaterial).map?.dispose()
      material.dispose()
    }
  })
}
