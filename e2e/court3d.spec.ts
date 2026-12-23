import { test as plain } from '@playwright/test'
import { answerStage, expect, openApp, test } from './helpers.ts'

const ID = 'OF-DRV-01-A'

test.describe('3Dのコート', () => {
  test('初めは2D。3Dに切り替えると3Dの画面が出て、2Dに戻せる', async ({ page }) => {
    await openApp(page, `#/play/q/${ID}`)
    const toggle = page.getByRole('group', { name: 'コート図の表示' })
    await expect(toggle.getByRole('button', { name: '2D' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('court3d')).toHaveCount(0)

    await toggle.getByRole('button', { name: '3D' }).click()
    await expect(page.getByTestId('court3d').locator('canvas')).toBeVisible()

    // 次の段階でも、開き直しても3Dのまま
    await answerStage(page, 0)
    await page.getByRole('button', { name: /次へ/ }).click()
    await expect(page.getByTestId('court3d').locator('canvas')).toHaveCount(1)
    await page.reload()
    await expect(page.getByTestId('court3d').locator('canvas')).toBeVisible()

    await toggle.getByRole('button', { name: '2D' }).click()
    await expect(page.getByTestId('court3d')).toHaveCount(0)
  })

  test('解説では最初から最後まで再生でき、「もう一度見る」で見直せる。開始時は静止', async ({ page }) => {
    await openApp(page, `#/play/q/${ID}`)
    await page.getByRole('group', { name: 'コート図の表示' }).getByRole('button', { name: '3D' }).click()
    await expect(page.getByRole('group', { name: '見る向き' })).toHaveCount(0)
    for (let i = 0; i < 8 && (await page.locator('section[aria-labelledby^=stage-]').count()); i++) {
      await answerStage(page, 0)
      await page.getByRole('button', { name: /次へ|解説を見る/ }).click()
    }
    // 解説では見る向きを選べる。段階の途中では出ない
    const angles = page.getByRole('group', { name: '見る向き' })
    await expect(angles.getByRole('button', { name: '正面' })).toHaveAttribute('aria-pressed', 'true')
    await angles.getByRole('button', { name: '真上' }).click()
    await expect(angles.getByRole('button', { name: '真上' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '正面に戻す' }).click()
    await expect(angles.getByRole('button', { name: '正面' })).toHaveAttribute('aria-pressed', 'true')
    const replay = page.getByRole('button', { name: 'もう一度見る' })
    await expect(page.getByText(/^最後まで（動き \d+\/\d+）$/)).toBeVisible()
    await expect(replay).toBeVisible()
    await replay.click()
    await expect(page.getByTestId('court3d').locator('canvas')).toBeVisible()

    await page.getByRole('group', { name: 'コート図の時点' }).getByRole('button', { name: '開始時' }).click()
    await expect(page.getByText('開始時の配置')).toBeVisible()
    await expect(replay).toHaveCount(0)
  })
})

test.describe('3D解説動画', () => {
  test('解説に「動画で見る」が出て、押すまでは動画を読み込まず、押すと再生欄と音楽の表記が出る', async ({ page }) => {
    await openApp(page, `#/play/q/${ID}`)
    for (let i = 0; i < 8 && (await page.locator('section[aria-labelledby^=stage-]').count()); i++) {
      await answerStage(page, 0)
      await page.getByRole('button', { name: /次へ|解説を見る/ }).click()
    }
    const section = page.getByRole('region', { name: '3D解説動画' })
    await expect(section).toBeVisible()
    await expect(section.locator('video')).toHaveCount(0)
    await section.getByRole('button', { name: /3Dの動画で見る/ }).click()
    const video = section.locator('video')
    await expect(video).toHaveAttribute('src', new RegExp(`videos/${ID}\\.mp4$`))
    await expect(section.getByText('音楽：魔王魂')).toBeVisible()
    const res = await page.request.get(await video.evaluate((v) => (v as HTMLVideoElement).src), { headers: { Range: 'bytes=0-99' } })
    expect(res.status()).toBeLessThan(300)
  })
})

// three がエラー表示を出すのが想定どおりなので、エラーを見張らない test を使う
plain('WebGL が使えない端末では、2Dに戻して理由を出す', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      return String(args[0]).includes('webgl') ? null : original.apply(this, args)
    } as typeof HTMLCanvasElement.prototype.getContext
  })
  await openApp(page, `#/play/q/${ID}`)
  await page.getByRole('group', { name: 'コート図の表示' }).getByRole('button', { name: '3D' }).click()
  await expect(page.getByText('この端末では3Dを表示できないため')).toBeVisible()
  await expect(page.getByRole('img', { name: /^ハーフコート図/ })).toBeVisible()
})
