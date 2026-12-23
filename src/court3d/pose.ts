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

export function posesFor(court: Court, frame: Frame): PlayerPose[] {
  const rim = toWorld(RIM)
  const ball = toWorld(frame.ball.pos)
  return court.players.map((p) => {
    const at = toWorld(frame.positions[p.id])
    const holds = frame.ball.holder === p.id
    // 攻撃は、動いている間は進む方向を向く。止まったら、ボールを持つ人はリング、ほかはボールを向く。
    // 守備は動いていても止まっていても、胸をボールに向け続ける（横すべり・後ろ下がり）
    const m = p.team === 'defense' ? undefined : frame.moving[p.id]
    const look = m ? { x: at.x + toWorld(m.to).x - toWorld(m.from).x, z: at.z + toWorld(m.to).z - toWorld(m.from).z } : holds ? rim : ball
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
}
