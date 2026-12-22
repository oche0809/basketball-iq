import { useEffect, useMemo, useRef, useState } from 'react'
import type { AngleName, Scene3D, View } from './view.ts'

const ANGLE_LABELS: [AngleName, string][] = [
  ['front', '正面'],
  ['back', '反対側'],
  ['side', '横'],
  ['top', '真上'],
]

// 3Dのコート。three は大きいので、この部品を表示した時に初めて読み込む。
// 読み込めない・WebGL が使えない時は onFail を呼ぶ（呼び出し側で2D図に戻す）。
export function Court3D({ scene, caption, angles, onFail }: { scene: Scene3D; caption: string; angles?: boolean; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View | null>(null)
  // 「もう一度見る」：番号が変わると、同じ場面を最初から再生し直す
  const [replays, setReplays] = useState({ key: scene.playKey, n: 0 })
  const n = replays.key === scene.playKey ? replays.n : 0
  const playing = useMemo(() => ({ ...scene, playKey: `${scene.playKey}#${n}` }), [scene, n])
  const moves = scene.range.to > scene.range.from
  // 見る向き（解説で選べる）。問題が変わったら正面に戻る
  const [angle, setAngle] = useState<AngleName>('front')
  const [angleCourt, setAngleCourt] = useState(scene.court)
  if (angleCourt !== scene.court) {
    setAngleCourt(scene.court)
    setAngle('front')
  }
  const fail = useRef(onFail)
  useEffect(() => {
    fail.current = onFail
  })

  useEffect(() => {
    let alive = true
    let made: View | null = null
    import('./view.ts')
      .then(({ View }) => {
        if (!alive) return
        made = new View(box.current!)
        setView(made)
      })
      .catch((e) => {
        console.warn(e)
        if (alive) fail.current()
      })
    return () => {
      alive = false
      made?.dispose()
      setView(null)
    }
  }, [])

  useEffect(() => {
    view?.show(playing)
  }, [view, playing])

  const chooseAngle = (a: AngleName) => {
    setAngle(a)
    view?.setAngle(a)
  }

  const players = scene.court.players
  const you = players.find((p) => p.id === scene.court.you)
  const label = `3Dのハーフコート。オフェンス${players.filter((p) => p.team === 'offense').length}人、ディフェンス${players.filter((p) => p.team === 'defense').length}人${you ? `。あなたは${you.team === 'offense' ? 'オフェンス' : 'ディフェンス'}の${you.label}` : ''}`
  return (
    <figure className="m-0">
      <div
        ref={box}
        role="img"
        aria-label={label}
        data-testid="court3d"
        // スマホは2D図と同じ大きさ。広い画面では、人形が見やすいように大きくする
        className="mx-auto aspect-[154/144] w-[min(100%,36dvh)] overflow-hidden rounded-xl bg-[#1b1310] md:w-[min(100%,50dvh)]"
      />
      <p className="mt-1 text-center text-sm font-bold text-[var(--muted)]">{caption}</p>
      {angles && (
        <div className="mt-1 flex items-center justify-center gap-2" role="group" aria-label="見る向き">
          {ANGLE_LABELS.map(([a, text]) => (
            <button
              key={a}
              type="button"
              aria-pressed={angle === a}
              onClick={() => chooseAngle(a)}
              className={`min-h-11 flex-1 rounded-lg border text-sm font-bold ${angle === a ? 'border-[var(--ink)] bg-[var(--ink)] text-white' : 'border-[var(--line)] bg-[var(--surface)]'}`}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <figcaption className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-sm leading-snug text-[var(--muted)]">
        <span>青＝オフェンス</span>
        <span>白＝ディフェンス</span>
        <span className="font-bold text-[#15803d]">緑の輪＝あなた</span>
        <span>横になぞると回ります</span>
        <span className="flex basis-full justify-center gap-2">
          {moves && (
            <button
              type="button"
              onClick={() => setReplays({ key: scene.playKey, n: n + 1 })}
              className="min-h-11 rounded-lg border border-[var(--ink)] bg-[var(--ink)] px-3 font-bold text-white"
            >
              もう一度見る
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAngle('front')
              view?.resetView()
            }}
            className="min-h-11 rounded-lg border border-[var(--line)] px-3 font-bold text-[var(--ink)]"
          >
            正面に戻す
          </button>
        </span>
      </figcaption>
    </figure>
  )
}
