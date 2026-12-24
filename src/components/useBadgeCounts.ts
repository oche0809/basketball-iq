import { useMemo, useState } from 'react'
import { badgeCounts } from '../analytics/badges.ts'
import { useContent } from '../content/context.ts'
import { attemptStore } from '../storage/attemptStore.ts'

// 学習項目ID → そろった回数（画面を開いた時に1回だけ記録を読む。読めない時は空）
export function useBadgeCounts(): Map<string, number> {
  const c = useContent()
  const [attempts] = useState(() => {
    const r = attemptStore().load()
    return r.status === 'ok' ? r.attempts : []
  })
  return useMemo(() => badgeCounts(attempts, (id) => c.byId.question.get(id)?.curriculum_id), [attempts, c])
}
