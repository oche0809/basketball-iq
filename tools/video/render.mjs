// 問題の3D解説動画（縦1080x1920・60fps）を書き出す。
// 使い方（アプリを `npm run dev -- --port 5199` で起動したまま）:
//   node tools/video/render.mjs <出力フォルダ> <問題ID> [<問題ID> ...] [--bgm=音楽ファイル] [--test]
// 出力：<出力フォルダ>/<問題ID>.mp4。--test は数コマだけ撮って frames に残す。
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const FPS = 60
const args = process.argv.slice(2)
const flags = args.filter((a) => a.startsWith('--'))
const [outDir, ...ids] = args.filter((a) => !a.startsWith('--'))
const bgm = flags.find((f) => f.startsWith('--bgm='))?.slice(6)
const test = flags.includes('--test')
const base = process.env.BASE ?? 'http://localhost:5199/basketball-iq'

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.log('pageerror', e.message))
await page.goto(`${base}/tools/video/harness.html${process.env.ZMIN ? `?zmin=${process.env.ZMIN}` : ''}`)
await page.waitForFunction(() => window.ready, null, { timeout: 30000 })

for (const id of ids) {
  const frames = join(outDir, 'frames', id)
  rmSync(frames, { recursive: true, force: true })
  mkdirSync(frames, { recursive: true })
  const total = await page.evaluate((i) => window.setup(i), id)
  const count = Math.ceil(total * FPS)
  const only = test ? new Set([0, Math.floor(count * 0.3), Math.floor(count * 0.6), count - 1]) : null
  console.log(id, `${total.toFixed(1)}秒`, `${count}コマ`)
  for (let i = 0; i < count; i++) {
    if (only && !only.has(i)) continue
    await page.evaluate((t) => window.draw(t), i / FPS)
    await page.screenshot({ path: join(frames, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 })
  }
  if (test) continue
  const out = join(outDir, `${id}.mp4`)
  const inputs = ['-framerate', String(FPS), '-i', join(frames, '%05d.jpg')]
  const audio = bgm ? ['-i', bgm, '-af', `volume=0.6,afade=t=out:st=${Math.max(0, total - 1.5)}:d=1.5`, '-shortest'] : []
  execFileSync('ffmpeg', ['-y', ...inputs, ...audio, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', ...(bgm ? ['-c:a', 'aac', '-b:a', '160k'] : []), out], { stdio: 'ignore' })
  rmSync(frames, { recursive: true, force: true }) // コマの画像は動画ができたら消す（1本で約0.5GB）
  console.log('完成', out)
}
await browser.close()
