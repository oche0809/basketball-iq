// 24秒チャレンジ（docs/06_game.md 3章）。時計は Playwright の clock で進める
import type { Page } from '@playwright/test'
import { expect, openApp, question, storedAttempts, test } from './helpers.ts'

type Opt = { id: string; text: string; value?: string; fit?: string; quality?: string; supports?: string[] }
const opts = (qid: string, kind: string) => (question(qid).stages.find((s) => s.kind === kind) as unknown as { options: Opt[] }).options

// 今の問題で「そろう」選び方（見る＝決め手、判断＝優先、理由＝その判断を支える決め手）
async function answerBest(page: Page, waitMs = 0) {
  const qid = (await page.locator('[data-question-id]').getAttribute('data-question-id'))!
  const look = opts(qid, 'RECOGNITION').find((o) => o.value === 'key')!
  const dec = opts(qid, 'DECISION').find((o) => o.fit === 'priority')!
  const rsn = opts(qid, 'REASON').find((o) => o.quality === 'key' && o.supports?.includes(dec.id))!
  await page.getByRole('region', { name: 'まず、何を見る？' }).getByRole('button', { name: look.text, exact: true }).click()
  if (waitMs) await page.clock.runFor(waitMs)
  await page.getByRole('region', { name: 'この状況なら、どうする？' }).getByRole('button', { name: new RegExp(`${dec.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click()
  await page.getByRole('region', { name: 'なぜ、そう判断した？' }).getByRole('button', { name: rsn.text, exact: true }).click()
  await page.getByRole('button', { name: '決定' }).click()
}
const next = (page: Page) => page.getByRole('button', { name: /^(次の問題|結果を見る) ›$/ }).click()

test('5問を通して遊べる：速攻3点・時間切れ0点・ゆっくり2点。学習記録には入らず、自己ベストが残る', async ({ page }) => {
  await page.clock.install()
  await openApp(page, '#/')
  await page.getByRole('link', { name: /24秒チャレンジ/ }).click()
  await expect(page).toHaveURL(/#\/challenge$/)
  await page.getByRole('button', { name: 'TIP OFF' }).click()

  // 1問目：すぐ判断 → 速攻3点
  await expect(page.getByTestId('shot-clock')).toHaveText('24')
  await answerBest(page)
  await expect(page.getByTestId('play-result')).toContainText('+3点')
  await expect(page.getByTestId('score')).toHaveText('3')
  await next(page)

  // 2問目：何も選ばずに24秒 → ターンオーバー0点
  await page.clock.runFor(12_000)
  await expect(page.getByTestId('shot-clock')).toHaveText('12')
  await page.clock.runFor(12_500)
  await expect(page.getByTestId('play-result')).toContainText('24秒オーバー')
  await expect(page.getByTestId('score')).toHaveText('3')
  await next(page)

  // 3問目：判断まで11秒かける（残り13秒）→ そろっても2点。理由を選ぶ間は時計が止まる
  await answerBest(page, 11_000)
  await expect(page.getByTestId('play-result')).toContainText('+2点')
  await next(page)

  await answerBest(page)
  await next(page)
  await answerBest(page)
  await next(page)

  await expect(page.getByTestId('final-score')).toHaveText('11')
  await expect(page.getByText('自己ベスト更新！')).toBeVisible()
  expect(await storedAttempts(page)).toHaveLength(0)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('basketball-iq:challenge')!))).toEqual({ schemaVersion: 1, best: 11, plays: 1 })

  // もう1回：最初の問題から、時計も24に戻る
  await page.getByRole('button', { name: 'もう1回チャレンジ' }).click()
  await expect(page.getByTestId('shot-clock')).toHaveText('24')
  await expect(page.getByTestId('score')).toHaveText('0')
})

test('理由を選んでいる間は、時計が止まったまま', async ({ page }) => {
  await page.clock.install()
  await openApp(page, '#/challenge')
  await page.getByRole('button', { name: 'TIP OFF' }).click()
  const qid = (await page.locator('[data-question-id]').getAttribute('data-question-id'))!
  await page.getByRole('region', { name: 'まず、何を見る？' }).getByRole('button').first().click()
  await page.clock.runFor(3_000)
  await page.getByRole('region', { name: 'この状況なら、どうする？' }).getByRole('button').first().click()
  await expect(page.getByTestId('shot-clock')).toHaveText('21')
  await page.clock.runFor(30_000)
  await expect(page.getByTestId('shot-clock')).toHaveText('21')
  await expect(page.getByRole('region', { name: 'なぜ、そう判断した？' })).toBeVisible()
  expect(qid).toBeTruthy()
})
