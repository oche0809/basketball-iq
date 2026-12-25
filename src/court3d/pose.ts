// 3Dの人形の「どこに、どの向きで、どの構えで立つか」を決める（three は使わない）。
import type { Frame } from '../court/motion.ts'
import { RIM } from '../court/geometry.ts'
import type { Court, Player, Point } from '../types/content.ts'

// データ座標（0〜100）→ 3D（m）。横15m・縦14m。エンドラインが z=0、ゴールは画面の奥
export const toWorld = (p: Point) => ({ x: p.x * 0.15 - 7.5, z: (p.y * 14) / 100 })

export type Stance = 'hold' | 'ready' | 'guard' | 'screen'
export type PlayerPose = {
  id: string
  label: string
  team: Player['team']
  isYou: boolean
  x: number
  z: number
  face: number // 体の向き（ラジアン。0＝センターライン側を向く）
  stance: Stance
}

// 人形どうしの中心がこれより近づいたら、見た目だけ少し離す（データの位置は変えない）
export const MIN_GAP = 0.65
// 守備と攻撃が近いときは、守備を多めに動かす（攻撃の位置・ボールの持ち方を保つため）
const DEFENSE_SHARE = 0.7

function separate(poses: PlayerPose[]) {
  for (let pass = 0; pass < 6; pass++) {
    let moved = false
    for (let i = 0; i < poses.length; i++) {
      for (let j = i + 1; j < poses.length; j++) {
        const a = poses[i]
        const b = poses[j]
        let dx = b.x - a.x
        let dz = b.z - a.z
        const d = Math.hypot(dx, dz)
        if (d >= MIN_GAP) continue
        // ぴったり重なっているときは、決まった向き（横）に離す
        if (d < 1e-3) {
          dx = 1
          dz = 0
        } else {
          dx /= d
          dz /= d
        }
        const need = MIN_GAP - d
        // a を動かす割合（b は残り）
        const shareA = a.team === b.team ? 0.5 : a.team === 'defense' ? DEFENSE_SHARE : 1 - DEFENSE_SHARE
        a.x -= dx * need * shareA
        a.z -= dz * need * shareA
        b.x += dx * need * (1 - shareA)
        b.z += dz * need * (1 - shareA)
        moved = true
      }
    }
    if (!moved) break
  }
  return poses
}

export function posesFor(court: Court, frame: Frame): PlayerPose[] {
  const rim = toWorld(RIM)
  const ball = toWorld(frame.ball.pos)
  const poses = court.players.map((p) => {
    const at = toWorld(frame.positions[p.id])
    const holds = frame.ball.holder === p.id
    // 攻撃は、動いている間は進む方向を向く。止まったら、ボールを持つ人はリング、ほかはボールを向く。
    // 守備は動いていても止まっていても、胸をボールに向け続ける（横すべり・後ろ下がり）
    const m = p.team === 'defense' ? undefined : frame.moving[p.id]
    // 投げた直後はボールが自分の位置にあって向きが決まらないので、飛んでいる間は向く先（受け手・リング）を向き続ける
    const aim = p.team === 'offense' && frame.thrower?.id === p.id ? toWorld(frame.thrower.aim) : null
    const look = aim ? aim : m ? { x: at.x + toWorld(m.to).x - toWorld(m.from).x, z: at.z + toWorld(m.to).z - toWorld(m.from).z } : holds ? rim : ball
    const stance: Stance = holds ? 'hold' : frame.screening.includes(p.id) ? 'screen' : p.team === 'defense' ? 'guard' : 'ready'
    return {
      id: p.id,
      label: p.label,
      team: p.team,
      isYou: p.id === court.you,
      x: at.x,
      z: at.z,
      face: Math.atan2(look.x - at.x, look.z - at.z),
      stance,
    }
  })
  return separate(poses)
}
