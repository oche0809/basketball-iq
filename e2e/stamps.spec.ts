// 毎日のスタンプ（docs/06_game.md 1章）：1問解くと今日にスタンプがつき、連続1日になる
import { QUESTIONS, expect, goHash, openApp, solveToExplanation, test } from './helpers.ts'

test('1問解くと、HOMEの今日にスタンプがつく', async ({ page }) => {
  await openApp(page, '#/')
  const card = page.getByRole('region', { name: '今週のスタンプ' })
  await expect(card).toBeVisible()
  await expect(page.getByTestId('streak')).toHaveText('今日から始めよう')
  await expect(card.getByLabel(/（今日）$/)).not.toHaveText('🏀')

  const q = QUESTIONS[0]
  await goHash(page, `#/play/q/${q.id}`)
  await solveToExplanation(page, q.stages.length, 0)

  await goHash(page, '#/')
  await expect(page.getByTestId('streak')).toHaveText(/連続\s*1\s*日/)
  await expect(card.getByLabel(/スタンプあり（今日）$/)).toHaveText('🏀')
  await expect(card).toContainText('今日のスタンプ、ゲット！')
})
