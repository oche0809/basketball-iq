import { existsSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildContent } from '../src/content/load.ts'
import { VIDEO_IDS } from '../src/play/videoIds.ts'
import { readRawContent } from '../scripts/read-data.ts'

describe('3D解説動画', () => {
  it('一覧にある動画のファイルがあり、フォルダの動画は全部一覧にある', () => {
    for (const id of VIDEO_IDS) expect(existsSync(`public/videos/${id}.mp4`), id).toBe(true)
    const files = readdirSync('public/videos').filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4))
    expect([...files].sort()).toEqual([...VIDEO_IDS].sort())
  })

  it('動きのある問題には、すべて動画がある', () => {
    for (const q of buildContent(readRawContent()).byId.question.values()) {
      if (q.court?.steps.length) expect(VIDEO_IDS, q.id).toContain(q.id)
    }
  })
})
