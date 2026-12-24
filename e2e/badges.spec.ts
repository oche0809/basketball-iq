// 学習項目のバッジ（docs/06_game.md 2章）：見る→判断→理由がそろうとバッジが上がり、MAP・MY IQ に出る
import type { Page } from '@playwright/test'
import { currentStage, expect, goHash, openApp, question, test } from './helpers.ts'

const Q = question('OF-DRV-01-A')
const textOf = (stage: number, id: string) => {
  const o = (Q.stages[stage] as { options: { id: string; text: string }[] }).options.find((x) => x.id === id)!
  return o.text
}

// 選ぶ選択肢をIDで決めて、解説まで進める（見る s1・判断 A・理由 r1 は「判断も理由も的確」）
async function solve(page: Page, picks: string[][]) {
  await goHash(page, '#/') // 同じ問題を開き直す（解説のままにしない）
  await goHash(page, `#/play/q/${Q.id}`)
  for (let i = 0; i < picks.length; i++) {
    const stage = currentStage(page)
    for (const id of picks[i]) await stage.getByRole('button', { name: textOf(i, id) }).click()
    await page.getByRole('button', { name: '決定' }).click()
    await page.getByRole('button', { name: /^(次へ|解説を見る)/ }).click()
  }
  await expect(page.locator('#explain-title')).toBeVisible()
}

test('そろった回答でブロンズバッジ。同じ日の解き直しでは上がらない。MAP と MY IQ に出る', async ({ page }) => {
  await openApp(page, `#/map/${Q.curriculum_id}`)
  await expect(page.getByRole('region', { name: 'この項目のバッジ' })).toContainText('バッジはまだありません')

  await solve(page, [['s1'], ['A'], ['r1']])
  await expect(page.getByTestId('badge-up')).toContainText('ブロンズバッジ ゲット！')

  await solve(page, [['s1'], ['A'], ['r1']])
  await expect(page.getByText('この回答を学習記録に保存しました')).toBeVisible()
  await expect(page.getByTestId('badge-up')).toHaveCount(0)

  await goHash(page, `#/map/${Q.curriculum_id}`)
  const box = page.getByRole('region', { name: 'この項目のバッジ' })
  await expect(box).toContainText('ブロンズバッジ')
  await expect(box).toContainText('そろった：1回。あと2回でシルバー')

  await goHash(page, '#/my-iq')
  await expect(page.getByRole('heading', { name: /^バッジのコレクション（1 ／ \d+）$/ })).toBeVisible()
})

test('理由が思い込みの回答では、バッジは上がらない', async ({ page }) => {
  await openApp(page, '#/')
  await solve(page, [['s1'], ['B'], ['r4']])
  await expect(page.getByText('この回答を学習記録に保存しました')).toBeVisible()
  await expect(page.getByTestId('badge-up')).toHaveCount(0)
})
