import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../engine/types'
import type { Doc } from '../db'
import { merge } from '../merge'

const doc = (updatedAt: number, content: string, settings = {}, deletedAt?: number): Doc => ({
  id: 'a',
  title: content,
  content,
  settings: { ...DEFAULT_SETTINGS, ...settings },
  createdAt: 1,
  updatedAt,
  deletedAt,
})
const base = doc(10, '旧')
const draft = { base, tried: [20] }

describe('a text that may have changed in another tab', () => {
  it('is stored as it is when nobody else was there', () => {
    const mine = doc(30, '新')
    for (const now of [null, base, doc(20, '新的一半')]) expect(merge(mine, draft, now, 'b')).toBe(mine)
  })

  it('takes over the words when only the settings changed here', () => {
    const now = doc(25, '别处写的', { watermark: '别处' })
    const r = merge(doc(30, '旧', { signature: '我' }), draft, now, 'b')
    expect(r).toMatchObject({ id: 'a', content: '别处写的', title: '别处写的' })
    expect(r.settings).toMatchObject({ signature: '我', watermark: '别处' })
    expect(r.updatedAt).toBeGreaterThan(30)
  })

  it('keeps the words written here when only the settings changed there', () => {
    const r = merge(doc(30, '新'), draft, doc(25, '旧', { mode: 'cards' }), 'b')
    expect(r).toMatchObject({ id: 'a', content: '新' })
    expect(r.settings.mode).toBe('cards')
  })

  it('becomes a second text when both changed the words', () => {
    expect(merge(doc(30, '新'), draft, doc(25, '别处写的'), 'b')).toMatchObject({ id: 'b', content: '新' })
    expect(merge(doc(30, '一样'), draft, doc(25, '一样'), 'b')).toMatchObject({ id: 'a', content: '一样' })
  })

  it('goes into the bin with the newest words, and comes back for whoever writes in it', () => {
    expect(merge(doc(10, '旧', {}, 5), draft, doc(25, '别处写的'), 'b')).toMatchObject({ content: '别处写的', deletedAt: 5 })
    expect(merge(doc(30, '新'), draft, doc(25, '旧', {}, 5), 'b')).toMatchObject({ content: '新', deletedAt: undefined })
  })
})
