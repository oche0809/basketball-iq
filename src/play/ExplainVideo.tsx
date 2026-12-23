import { useState } from 'react'
import { VIDEO_IDS } from './videoIds.ts'

// 解説の「動画で見る」。押すまでは動画を読み込まない（スマホの通信量を使わない）
export function ExplainVideo({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  if (!VIDEO_IDS.includes(id)) return null
  return (
    <section className="card flex flex-col gap-2" aria-label="3D解説動画">
      {open ? (
        <>
          <video
            key={id}
            controls
            autoPlay
            playsInline
            preload="auto"
            src={`${import.meta.env.BASE_URL}videos/${id}.mp4`}
            className="mx-auto w-full max-w-[320px] rounded-lg bg-black"
          />
          <p className="text-xs text-[var(--muted)]">音楽：魔王魂「かけっこ競争」</p>
        </>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="btn-secondary w-full">
          ▶ 3Dの動画で見る
        </button>
      )}
    </section>
  )
}
