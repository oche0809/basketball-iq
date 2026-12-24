import { useMemo } from 'react'
import { BADGE_LABELS, badgeUp } from '../analytics/badges.ts'
import { BadgeIcon } from '../components/Badge.tsx'
import { useContent } from '../content/context.ts'
import type { Attempt } from '../storage/attempt.ts'
import { attemptStore } from '../storage/attemptStore.ts'
import type { RecordOutcome } from './record.ts'

// 解説の上に出す、保存の結果。保存できなくても問題はそのまま続けられることを伝える
export function SaveNotice({ outcome }: { outcome: RecordOutcome | undefined }) {
  if (!outcome || outcome.status === 'skipped') return null
  if (outcome.status === 'saved')
    return (
      <>
        <BadgeUpNotice attempt={outcome.attempt} />
        <p className="rounded-xl bg-[#f0fdf4] px-3 py-2 text-sm font-bold text-[#166534]" role="status">
          ✓ この回答を学習記録に保存しました（この端末の中だけ）
        </p>
      </>
    )
  return (
    <p className="rounded-xl bg-[#fef3c7] px-3 py-2 text-sm font-bold text-[#92400e]" role="status">
      {outcome.reason === 'newer-version'
        ? 'この端末に新しい形式の学習記録があるため、保存しませんでした。問題はそのまま続けられます。'
        : 'この端末では学習記録を保存できませんでした。問題はそのまま続けられます。'}
    </p>
  )
}

// 今保存した回答で、学習項目のバッジが上がった時だけ出す（docs/06_game.md 2章）
function BadgeUpNotice({ attempt }: { attempt: Attempt }) {
  const c = useContent()
  const up = useMemo(() => {
    const r = attemptStore().load()
    return r.status === 'ok' ? badgeUp(r.attempts, attempt, (id) => c.byId.question.get(id)?.curriculum_id) : null
  }, [attempt, c])
  if (!up) return null
  const title = c.byId.curriculum.get(up.curriculumId)?.title ?? up.curriculumId
  return (
    <a
      href={`#/map/${encodeURIComponent(up.curriculumId)}`}
      className="flex items-center gap-3 rounded-2xl border-2 border-[#f59e0b] bg-[#fffbeb] p-3 active:bg-[var(--hover)]"
      role="status"
      data-testid="badge-up"
    >
      <BadgeIcon level={up.level} size="lg" />
      <span className="min-w-0">
        <span className="block text-lg font-extrabold">{BADGE_LABELS[up.level]}バッジ ゲット！</span>
        <span className="block text-sm">「{title}」で、見る→判断→理由がそろいました</span>
      </span>
    </a>
  )
}
