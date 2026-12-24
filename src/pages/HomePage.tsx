import { useState } from 'react'
import { type StampSummary, summarizeStamps } from '../analytics/stamps.ts'
import { CategoryChip, Chip } from '../components/ui.tsx'
import { useContent } from '../content/context.ts'
import type { Category } from '../types/content.ts'
import { pickForDay } from '../utils/daily.ts'
import { SET_KIND_LABELS } from '../utils/labels.ts'
import { attemptStore } from '../storage/attemptStore.ts'

// 日付は画面を開いた時に1回だけ決める（表示中に変わらない）
export function HomePage({ date }: { date?: Date }) {
  const c = useContent()
  const [today] = useState(() => date ?? new Date())
  const set = pickForDay(c.questionSets, today)
  // 毎日のスタンプ（学習記録の日付だけを使う。読めない時は出さない）
  const [stamps] = useState<StampSummary | null>(() => {
    const r = attemptStore().load()
    return r.status === 'ok' ? summarizeStamps(r.attempts.map((a) => a.completedAt), today) : null
  })
  const categories = set ? ([...new Set(set.items.map((id) => c.byId.question.get(id)?.category).filter(Boolean))] as Category[]) : []
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-[var(--ink)] p-5 text-white" aria-labelledby="today-title">
        <p className="text-sm font-bold tracking-widest text-orange-300">BASKETBALL IQ</p>
        <h1 className="mt-1 text-2xl leading-snug font-extrabold">
          見る。判断する。
          <br />
          相手に合わせて、変える。
        </h1>

        {set ? (
          <div className="mt-4 rounded-2xl bg-white/10 p-4">
            <p className="text-sm font-bold text-orange-200">今日の問題</p>
            <h2 id="today-title" className="text-lg leading-snug font-extrabold">
              {set.title}
            </h2>
            <p className="mt-1 flex flex-wrap gap-1.5">
              <Chip>全{set.items.length}問</Chip>
              {categories.map((cat) => (
                <CategoryChip key={cat} category={cat} />
              ))}
            </p>
            {SET_KIND_LABELS[set.kind] && <p className="mt-2 text-base text-slate-200">{SET_KIND_LABELS[set.kind]}</p>}
            <a href={`#/play/set/${encodeURIComponent(set.id)}`} className="btn-primary mt-3 w-full text-lg">
              START
            </a>
          </div>
        ) : (
          <p id="today-title" className="mt-4 text-base text-slate-200">
            今日の問題はありません（問題セットが登録されていません）。
          </p>
        )}

        {stamps && <StampCard s={stamps} />}
      </section>

      <a href="#/challenge" className="flex min-h-20 items-center justify-between gap-3 rounded-3xl border-2 border-orange-400 bg-orange-50 p-4 active:bg-orange-100">
        <span className="flex items-center gap-3">
          <span aria-hidden="true" className="flex h-12 w-14 items-center justify-center rounded-lg bg-black font-mono text-2xl font-extrabold text-orange-400">
            24
          </span>
          <span>
            <span className="block text-lg font-extrabold">24秒チャレンジ</span>
            <span className="block text-sm text-[var(--muted)]">時計が動く中で判断。速攻で3点！</span>
          </span>
        </span>
        <span aria-hidden="true" className="text-2xl text-[var(--muted)]">
          ›
        </span>
      </a>

      <nav className="grid gap-3 sm:grid-cols-3" aria-label="学習メニュー">
        <HomeCard href="#/play" en="PLAY" ja="考える" text={`問題セット ${c.questionSets.length}・問題 ${c.questions.length}`} />
        <HomeCard href="#/map" en="MAP" ja="知る" text={`学習項目 ${c.curriculum.length}`} />
        <HomeCard href="#/my-iq" en="MY IQ" ja="振り返る" text="見る・判断・理由の記録" />
      </nav>
    </div>
  )
}

function HomeCard({ href, en, ja, text }: { href: string; en: string; ja: string; text: string }) {
  return (
    <a href={href} className="card flex min-h-20 items-center justify-between gap-3 active:bg-[var(--hover)]">
      <span>
        <span className="block text-lg font-extrabold">
          {en}
          <span className="ml-2 text-sm font-bold text-[var(--muted)]">{ja}</span>
        </span>
        <span className="block text-sm text-[var(--muted)]">{text}</span>
      </span>
      <span aria-hidden="true" className="text-2xl text-[var(--muted)]">
        ›
      </span>
    </a>
  )
}

// 今週のスタンプ（月〜日）と連続日数。正誤ではなく「解いた日」だけを数える（docs/06_game.md 1章）
function StampCard({ s }: { s: StampSummary }) {
  return (
    <section className="mt-3 rounded-2xl bg-white/10 p-4" aria-labelledby="stamp-title">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="stamp-title" className="text-sm font-bold text-orange-200">
          今週のスタンプ
        </h2>
        <p className="text-sm text-slate-200" data-testid="streak">
          {s.streak > 0 ? (
            <>
              連続 <span className="text-2xl font-extrabold text-white">{s.streak}</span> 日
            </>
          ) : (
            '今日から始めよう'
          )}
        </p>
      </div>
      <ol className="mt-2 grid grid-cols-7 gap-1.5">
        {s.week.map((d) => (
          <li key={d.day} className="flex flex-col items-center gap-1">
            <span className={`text-xs ${d.isToday ? 'font-extrabold text-orange-200' : 'text-slate-300'}`}>{d.label}</span>
            <span
              className={`flex aspect-square w-full max-w-10 items-center justify-center rounded-full text-lg ${
                d.stamped ? 'bg-orange-500 text-white' : d.isToday ? 'border-2 border-dashed border-orange-300' : 'border border-white/25'
              } ${d.isFuture ? 'opacity-40' : ''}`}
              aria-label={`${d.label}曜日${d.stamped ? '：スタンプあり' : ''}${d.isToday ? '（今日）' : ''}`}
            >
              {d.stamped ? '🏀' : ''}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-slate-200">
        {s.stampedToday ? '今日のスタンプ、ゲット！' : '1問解くと、今日のスタンプがもらえます。'}
        {s.totalDays > 0 && <span className="ml-1 text-slate-300">（これまで {s.totalDays} 日）</span>}
      </p>
    </section>
  )
}
