// 24秒チャレンジ（docs/06_game.md 3章）。#/challenge
// 1回5問。ショットクロックが動く中で「見る→判断」を選び、時計が止まってから「なぜ」を選ぶ。
// 結果は学習記録（MY IQ・スタンプ・バッジ）には入れず、最高得点だけを別の場所に残す。
import { useEffect, useMemo, useRef, useState } from 'react'
import { PageTitle } from '../components/PageTitle.tsx'
import { useContent } from '../content/context.ts'
import { Court } from '../court/Court.tsx'
import { getCourtState } from '../court/state.ts'
import {
  CHALLENGE_LENGTH,
  FAST_BREAK_LINE,
  PLAY_LABELS,
  type PlayKind,
  SHOT_CLOCK,
  loadChallenge,
  pickQuestions,
  recordChallenge,
  scorePlay,
} from '../play/challenge.ts'
import { DIAGNOSIS_LABELS, diagnose, evaluateReasons, findOption } from '../play/evaluate.ts'
import { HudBar } from '../play/QuestionFlow.tsx'
import { optionSeed, seededShuffle } from '../play/shuffle.ts'
import { VIDEO_IDS } from '../play/videoIds.ts'
import { browserStorage } from '../storage/attemptStore.ts'
import type { DecisionOption, Question, ReasonStage, Stage } from '../types/content.ts'

type Result = { questionId: string; kind: PlayKind; points: number; note: string | null }
type Phase = 'look' | 'decide' | 'reason' | 'result'

export function ChallengePage() {
  const [run, setRun] = useState<{ ids: string[]; key: number } | null>(null)
  const start = () => setRun({ ids: pickQuestions(VIDEO_IDS, String(Date.now())), key: Date.now() })
  if (!run) return <Intro onStart={start} />
  return <Game key={run.key} runKey={run.key} ids={run.ids} onAgain={start} />
}

function Intro({ onStart }: { onStart: () => void }) {
  const [best] = useState(() => loadChallenge(browserStorage()))
  return (
    <>
      <PageTitle en="24秒チャレンジ" ja="試合モード">
        ショットクロックが動く中で、場面を見て判断します。
      </PageTitle>
      <section className="rounded-3xl bg-[var(--ink)] p-5 text-white">
        <p className="text-sm font-bold tracking-widest text-orange-300">SHOT CLOCK CHALLENGE</p>
        <ol className="mt-2 flex flex-col gap-1.5 text-base">
          <li>① 1回＝{CHALLENGE_LENGTH}問。24秒以内に「何を見る？」→「どうする？」を選ぶ</li>
          <li>② 判断すると時計が止まる。そのあと「なぜ？」を選ぶ</li>
          <li>③ 見る→判断→理由がそろうと2点。残り{FAST_BREAK_LINE}秒以上で判断できたら速攻で3点</li>
          <li>④ 判断は優先でも、理由がそろわなければ1点。時間切れは0点</li>
        </ol>
        <p className="mt-3 text-sm text-slate-300">この結果は、MY IQ の学習記録・スタンプ・バッジには入りません。</p>
        {best.plays > 0 && (
          <p className="mt-3 text-base">
            自己ベスト <b className="text-2xl text-orange-300">{best.best}</b> 点（{best.plays}回プレー）
          </p>
        )}
        <button type="button" onClick={onStart} className="btn-primary mt-4 w-full text-lg">
          TIP OFF
        </button>
      </section>
    </>
  )
}

function Game({ runKey, ids, onAgain }: { runKey: number; ids: string[]; onAgain: () => void }) {
  const c = useContent()
  const questions = useMemo(() => ids.map((id) => c.byId.question.get(id)).filter((q): q is Question => !!q), [ids, c])
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<Result[]>([])
  const score = results.reduce((a, r) => a + r.points, 0)

  const playing = index < questions.length
  useEffect(() => {
    if (!playing) return
    document.body.dataset.gamePlaying = ''
    return () => {
      delete document.body.dataset.gamePlaying
    }
  }, [playing])

  if (!playing) return <Summary runKey={runKey} questions={questions} results={results} onAgain={onAgain} />
  const q = questions[index]
  return (
    <>
      <Play
        key={q.id}
        q={q}
        board={{ index, total: questions.length, score }}
        last={index + 1 === questions.length}
        onDone={(r) => setResults((prev) => [...prev, r])}
        onNext={() => setIndex((i) => i + 1)}
      />
    </>
  )
}

const stageOf = <K extends Stage['kind']>(q: Question, kind: K) => q.stages.find((s): s is Extract<Stage, { kind: K }> => s.kind === kind)!

// 1問分。時計は「見る」と「判断」の間だけ動く
type Board = { index: number; total: number; score: number }

function Play({ q, board, last, onDone, onNext }: { q: Question; board: Board; last: boolean; onDone: (r: Result) => void; onNext: () => void }) {
  const look = stageOf(q, 'RECOGNITION')
  const decide = stageOf(q, 'DECISION')
  const reason = stageOf(q, 'REASON') as ReasonStage
  const [phase, setPhase] = useState<Phase>('look')
  const [decision, setDecision] = useState<DecisionOption | null>(null)
  const [remainingAtDecision, setRemainingAtDecision] = useState(0)
  const [reasons, setReasons] = useState<string[]>([])
  const [result, setResult] = useState<Result | null>(null)
  const running = phase === 'look' || phase === 'decide'
  const remaining = useShotClock(running)

  const finish = (r: Result) => {
    setResult(r)
    setPhase('result')
    onDone(r)
  }
  // 時間切れ（1問に1回だけ処理する）
  const doneRef = useRef(false)
  const timedOut = running && remaining <= 0
  useEffect(() => {
    if (timedOut && !doneRef.current) {
      doneRef.current = true
      finish({ questionId: q.id, ...scorePlay({ timedOut: true }), note: null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timedOut])

  const chooseDecision = (id: string) => {
    const o = findOption(decide.options, id)
    if (!o || doneRef.current) return
    setDecision(o)
    setRemainingAtDecision(remaining)
    setPhase('reason')
  }
  const submitReasons = () => {
    if (!decision || reasons.length === 0 || doneRef.current) return
    doneRef.current = true
    const d = diagnose(decision.fit, evaluateReasons(reason, decision.id, reasons))
    finish({ questionId: q.id, ...scorePlay({ timedOut: false, fit: decision.fit, diagnosis: d, remaining: remainingAtDecision }), note: DIAGNOSIS_LABELS[d].title })
  }

  const moment = phase === 'look' ? look.id : decide.id
  const courtState = useMemo(() => getCourtState(q, moment), [q, moment])
  const spots = decide.spot && phase !== 'look' ? decide.options.map((o) => ({ id: o.id, point: o.spot! })) : undefined

  // 場面が変わったら、見るべき所を画面に出す（スマホでは前の問題のスクロール位置が残るため）。
  // キーボードで遊ぶ人のために、新しい問いの見出しへ移る
  const topRef = useRef<HTMLDivElement>(null)
  const courtRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (phase === 'look') revealBelowClock(topRef.current)
    else if (phase === 'decide') revealBelowClock(courtRef.current, { onlyIfHidden: true })
    else if (phase === 'result') revealBottom(panelRef.current)
    panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
  }, [phase])

  return (
    <div className="flex flex-col gap-3" data-question-id={q.id}>
      <ShotClock remaining={phase === 'reason' ? remainingAtDecision : remaining} running={running} board={board} />
      <div ref={topRef}>
        <h1 className="text-lg leading-snug font-extrabold">{q.title}</h1>
        <p className="text-sm text-[var(--muted)]">状況：{q.situation}</p>
      </div>
      <div className="flex flex-col gap-3 [--court-h:28dvh] md:grid md:grid-cols-2 md:items-start md:[--court-h:34dvh]">
        <div className="flex flex-col gap-2" ref={courtRef}>
          {q.court?.hud && <HudBar hud={q.court.hud} />}
          {q.court && <Court court={q.court} state={courtState} compact spots={spots} caption={phase === 'look' ? '見る場面' : '判断の場面'} />}
        </div>
        <div className="flex flex-col gap-3" ref={panelRef}>
          {phase === 'look' && <Choices title="まず、何を見る？" prompt={look.prompt} q={q} stage={look} onPick={() => setPhase('decide')} />}
          {phase === 'decide' && <Choices title="この状況なら、どうする？" prompt={decide.prompt} q={q} stage={decide} letters={!!decide.spot} onPick={chooseDecision} />}
          {phase === 'reason' && <ReasonChoices stage={reason} q={q} selected={reasons} onChange={setReasons} onSubmit={submitReasons} remaining={remainingAtDecision} />}
          {phase === 'result' && result && <PlayResult result={result} questionId={q.id} last={last} onNext={onNext} />}
        </div>
      </div>
    </div>
  )
}

// 時計の帯（画面上に固定）が止まった時の下端。帯がまだ固定されていない（ページの一番上）時も同じ値にする
function clockBottom(): number {
  const bar = document.querySelector<HTMLElement>('[role="timer"]')
  if (!bar) return 0
  return (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight
}

// 要素の上端を、時計の帯のすぐ下へ動かす。onlyIfHidden なら、上端が帯に隠れている時だけ動かす
function revealBelowClock(el: HTMLElement | null, { onlyIfHidden = false } = {}) {
  if (!el) return
  const target = clockBottom() + 8
  const top = el.getBoundingClientRect().top
  if (onlyIfHidden && top >= target - 8) return
  window.scrollBy({ top: top - target, behavior: 'instant' })
}

// 要素の下端が画面の下（スマホの下部メニューを除く）に隠れていたら、見える所まで送る。上端は帯の下より上へは送らない
function revealBottom(el: HTMLElement | null) {
  if (!el) return
  const r = el.getBoundingClientRect()
  const tabs = [...document.querySelectorAll<HTMLElement>('nav')].find((n) => getComputedStyle(n).position === 'fixed' && n.offsetHeight > 0)
  const limit = window.innerHeight - (tabs?.offsetHeight ?? 0) - 8
  if (r.bottom <= limit) return
  window.scrollBy({ top: Math.min(r.bottom - limit, r.top - (clockBottom() + 8)), behavior: 'instant' })
}

// 0.1秒ごとに残り時間を数える（running の間だけ。止めた後は値を保つ）
function useShotClock(running: boolean): number {
  const [remaining, setRemaining] = useState(SHOT_CLOCK)
  const startRef = useRef<number | null>(null)
  useEffect(() => {
    if (!running) return
    if (startRef.current === null) startRef.current = Date.now()
    const t = setInterval(() => {
      const r = Math.max(0, SHOT_CLOCK - (Date.now() - startRef.current!) / 1000)
      setRemaining(r)
      if (r <= 0) clearInterval(t)
    }, 100)
    return () => clearInterval(t)
  }, [running])
  return remaining
}

// 時計とスコアは、画面の上（ヘッダーの下）に固定する。下へ送って選択肢を見ている間も見えるように
function ShotClock({ remaining, running, board }: { remaining: number; running: boolean; board: Board }) {
  const sec = Math.ceil(remaining)
  const danger = running && remaining <= 5
  return (
    <div
      className="sticky top-[calc(3.5rem+1px+env(safe-area-inset-top))] z-20 -mx-4 flex items-center gap-3 border-b border-[var(--line)] bg-[var(--bg)]/95 px-4 py-2 backdrop-blur"
      role="timer"
      aria-label={`ショットクロック 残り${sec}秒`}
    >
      <span
        className={`flex h-14 w-16 shrink-0 items-center justify-center rounded-xl bg-black font-mono text-3xl font-extrabold tabular-nums ${danger ? 'text-red-500' : running ? 'text-orange-400' : 'text-slate-400'}`}
        data-testid="shot-clock"
      >
        {sec}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between text-sm font-bold">
          <span>
            問題 {board.index + 1} ／ {board.total}
            {!running && <span className="ml-2 text-[var(--muted)]">STOP</span>}
          </span>
          <span aria-label="スコアボード">
            得点 <b className="text-xl text-[var(--accent-ink)]" data-testid="score">{board.score}</b>
          </span>
        </span>
        <span className="h-2.5 overflow-hidden rounded-full bg-[var(--line)]" aria-hidden="true">
          <span className={`block h-full rounded-full ${danger ? 'bg-red-500' : 'bg-orange-400'}`} style={{ width: `${(remaining / SHOT_CLOCK) * 100}%` }} />
        </span>
      </span>
    </div>
  )
}

// 見る・判断：押したらすぐ次へ（速さを競うので「決定」は押さない）
function Choices({ title, prompt, q, stage, letters, onPick }: { title: string; prompt: string; q: Question; stage: Stage; letters?: boolean; onPick: (id: string) => void }) {
  const options = useMemo(() => seededShuffle<{ id: string; text: string }>(stage.options, optionSeed(q.id, stage.id)), [q.id, stage])
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-xl font-extrabold" tabIndex={-1} data-autofocus>
        {title}
      </h2>
      <p className="text-base font-bold">{prompt}</p>
      <ul className="flex flex-col gap-2">
        {options.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              onClick={() => onPick(o.id)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-left text-base font-bold hover:bg-[var(--hover)] active:border-[var(--accent)] active:bg-[var(--accent-soft)]"
            >
              {letters && <span className="text-[var(--muted)]">{o.id}</span>}
              <span className="flex-1">{o.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ReasonChoices({
  stage,
  q,
  selected,
  onChange,
  onSubmit,
  remaining,
}: {
  stage: ReasonStage
  q: Question
  selected: string[]
  onChange: (ids: string[]) => void
  onSubmit: () => void
  remaining: number
}) {
  const options = useMemo(() => seededShuffle(stage.options, optionSeed(q.id, stage.id)), [q.id, stage])
  const full = selected.length >= stage.max_select
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : full ? selected : [...selected, id])
  return (
    <section aria-label="なぜ、そう判断した？" className="flex flex-col gap-2">
      <p className="rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-sm font-bold" role="status">
        残り{Math.ceil(remaining)}秒で判断！{remaining >= FAST_BREAK_LINE ? '（速攻のチャンス）' : ''} 時計は止まりました。落ち着いて理由を選ぼう。
      </p>
      <h2 className="text-xl font-extrabold" tabIndex={-1} data-autofocus>
        なぜ、そう判断した？
      </h2>
      <p className="text-sm font-bold text-[var(--muted)]">
        {stage.max_select}つまで選べます（{selected.length}/{stage.max_select}）
      </p>
      <ul className="flex flex-col gap-2">
        {options.map((o) => {
          const on = selected.includes(o.id)
          return (
            <li key={o.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(o.id)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-base font-bold ${on ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--line)] bg-[var(--surface)]'} ${full && !on ? 'opacity-55' : ''}`}
              >
                <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm ${on ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--muted)]'}`}>
                  {on ? '✓' : ''}
                </span>
                <span className="flex-1">{o.text}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={onSubmit} disabled={selected.length === 0} className="btn-primary w-full disabled:opacity-40">
        {selected.length === 0 ? '理由を選ぶ' : '決定'}
      </button>
    </section>
  )
}

const KIND_TONE: Record<PlayKind, string> = {
  fast: 'border-[#f59e0b] bg-[#fffbeb]',
  complete: 'border-[#15803d] bg-[#f0fdf4]',
  partial: 'border-[#1d4ed8] bg-[#eff6ff]',
  none: 'border-[#6b7280] bg-[#f3f4f6]',
  violation: 'border-[#b91c1c] bg-[#fef2f2]',
}

function PlayResult({ result, questionId, last, onNext }: { result: Result; questionId: string; last: boolean; onNext: () => void }) {
  return (
    <section className={`rounded-2xl border-2 p-4 ${KIND_TONE[result.kind]}`} role="status" aria-label="この問題の結果" data-testid="play-result" tabIndex={-1} data-autofocus>
      <p className="text-2xl font-extrabold">+{result.points}点</p>
      <p className="text-base font-bold">{PLAY_LABELS[result.kind]}</p>
      {result.note && <p className="mt-1 text-sm">診断：{result.note}</p>}
      <a href={`#/play/q/${encodeURIComponent(questionId)}`} className="mt-1 inline-block min-h-11 py-2 text-sm font-bold text-[var(--accent-ink)]">
        あとで、この問題をじっくり解く ›
      </a>
      <button type="button" onClick={onNext} className="btn-primary mt-2 w-full">
        {last ? '結果を見る' : '次の問題'} ›
      </button>
    </section>
  )
}

// 記録済みの回（開発時の StrictMode で初期化が2回呼ばれても、1回分だけ記録する）
const recorded = new Map<number, ReturnType<typeof recordChallenge>>()

function Summary({ runKey, questions, results, onAgain }: { runKey: number; questions: Question[]; results: Result[]; onAgain: () => void }) {
  const score = results.reduce((a, r) => a + r.points, 0)
  const [saved] = useState(() => {
    if (!recorded.has(runKey)) recorded.set(runKey, recordChallenge(browserStorage(), score))
    return recorded.get(runKey)!
  })
  // 最後の問題のスクロール位置が残ると得点が隠れるので、一番上から見せる
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  const count = (k: PlayKind[]) => results.filter((r) => k.includes(r.kind)).length
  const title = (id: string) => questions.find((q) => q.id === id)?.title ?? id
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-3xl bg-[var(--ink)] p-5 text-center text-white" aria-label="試合結果">
        <p className="text-sm font-bold tracking-widest text-orange-300">FINAL</p>
        <p className="mt-1 text-6xl font-extrabold tabular-nums" data-testid="final-score">
          {score}
        </p>
        <p className="text-sm text-slate-300">点（最大 {questions.length * 3} 点）</p>
        {saved.newBest ? (
          <p className="mt-2 text-lg font-extrabold text-orange-300">自己ベスト更新！</p>
        ) : (
          <p className="mt-2 text-sm text-slate-200">自己ベスト {saved.record.best} 点</p>
        )}
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <Stat label="そろった" value={count(['fast', 'complete'])} />
          <Stat label="速攻" value={count(['fast'])} />
          <Stat label="時間切れ" value={count(['violation'])} />
        </dl>
      </section>
      <section className="card text-base">
        <h2 className="mb-2 text-sm font-bold text-[var(--muted)]">1問ずつの結果（解説は、問題をじっくり解くと見られます）</h2>
        <ul className="flex flex-col gap-2">
          {results.map((r, i) => (
            <li key={r.questionId}>
              <a href={`#/play/q/${encodeURIComponent(r.questionId)}`} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3 active:bg-[var(--hover)]">
                <span className="min-w-0">
                  <span className="block font-bold">
                    {i + 1}. {title(r.questionId)}
                  </span>
                  <span className="block text-sm text-[var(--muted)]">{PLAY_LABELS[r.kind]}</span>
                </span>
                <span className="shrink-0 text-xl font-extrabold">+{r.points}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <button type="button" onClick={onAgain} className="btn-primary w-full text-lg">
        もう1回チャレンジ
      </button>
      <a href="#/" className="btn-secondary w-full">
        HOME へ
      </a>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white/10 p-2">
      <dt className="text-slate-300">{label}</dt>
      <dd className="text-2xl font-extrabold">{value}</dd>
    </div>
  )
}
