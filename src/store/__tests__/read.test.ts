import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../engine/types'
import { presetById } from '../../style/presets'
import { mergeSpec } from '../../style/spec'
import { local } from '../local'
import { readDoc, readSettings } from '../read'

describe('settings that were stored', () => {
  it('are taken over one by one, each only if it can be right', () => {
    const s = readSettings({ watermark: 5, signature: null, mode: 'poster', ratio: '4:5', cover: 'yes', showDate: false, style: { colors: { bg: '#123456', text: 3 } } })
    expect(s).toMatchObject({ watermark: '', signature: '', mode: 'long', ratio: '4:5', cover: true, showDate: false })
    expect(s.style.colors.bg).toBe('#123456')
    expect(s.style.colors.text).toMatch(/^#/)
  })

  it('keep what was changed by hand in other styles, if it is a style', () => {
    const own = mergeSpec(presetById('cover')!.spec, { colors: { bg: '#123456' } })
    expect(readSettings({ tuned: { cover: own, book: 7, quote: null } }).tuned).toEqual({ cover: own })
    expect(readSettings({ tuned: 'x' })).toEqual(readSettings({}))
  })

  it('may be missing altogether, or be nonsense', () => {
    for (const x of [undefined, null, 7, 'x', [], { style: 3 }, { styleId: 'constructor', ratio: 'constructor', themeId: 'constructor' }]) expect(readSettings(x)).toEqual(DEFAULT_SETTINGS)
    expect(readSettings({ styleId: 'constructor', style: presetById('rail')!.spec }).style).toEqual(presetById('rail')!.spec)
  })

  it('still move on from the styles of earlier versions', () => {
    expect(readSettings({ themeId: 'poster' }).styleId).toBe('cover')
    const night = readSettings({ styleId: 'night', style: presetById('book')!.spec })
    expect([night.styleId, night.style.colors]).toEqual(['book', presetById('book')!.palettes[3].colors])
  })
})

describe('a text that was stored', () => {
  it('needs an id and words, and nothing else', () => {
    expect(readDoc({ id: 'a', content: '# 标题\n\n正文' })).toMatchObject({ id: 'a', title: '标题', settings: DEFAULT_SETTINGS })
    for (const x of [null, undefined, 3, {}, { id: 'a' }, { id: 'a', content: 3 }, { content: '字' }]) expect(readDoc(x)).toBeNull()
  })

  it('keeps its dates', () => {
    expect(readDoc({ id: 'a', content: '字', createdAt: 1, updatedAt: 2, deletedAt: 3 })).toMatchObject({ createdAt: 1, updatedAt: 2, deletedAt: 3 })
    expect(readDoc({ id: 'a', content: '字', createdAt: 'x', updatedAt: 2, deletedAt: {} })).toMatchObject({ createdAt: 2, updatedAt: 2, deletedAt: undefined })
  })
})

describe('small things in localStorage', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('are kept for the page when the browser refuses them', () => {
    const no = () => {
      throw new DOMException('no', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: no, setItem: no, removeItem: no })
    expect(local.get('lc.x')).toBeNull()
    expect(local.set('lc.x', '1')).toBe(false)
    expect(local.get('lc.x')).toBe('1')
    local.remove('lc.x')
    expect(local.get('lc.x')).toBeNull()
  })
  it('are found by the beginning of their name', () => {
    expect(local.set('lc.a.1', 'x')).toBe(true)
    localStorage.setItem('other', 'y')
    expect(local.keys('lc.a.')).toEqual(['lc.a.1'])
  })
})
