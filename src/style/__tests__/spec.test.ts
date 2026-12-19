import { describe, expect, it } from 'vitest'
import { autoTitle } from '../../engine/render'
import { PRESETS } from '../presets'
import { BASE_SPEC, mergeSpec, readStyleFile, sameSpec, sanitizeSpec, SIZE_RANGE, styleFile } from '../spec'

describe('style files', () => {
  it('round-trips every built-in style through a file', () => {
    for (const p of PRESETS) {
      const back = readStyleFile(styleFile(p.spec))
      expect(back && sameSpec(back, p.spec)).toBe(true)
    }
  })

  it('rejects files that are not styles', () => {
    expect(readStyleFile('{"hello":1}')).toBeNull()
    expect(readStyleFile('not json')).toBeNull()
  })

  it('keeps imported values in safe ranges and drops unknown ones', () => {
    const s = sanitizeSpec({
      colors: { bg: 'red', text: '#123456' },
      size: { body: 999, line: -1 },
      detail: { quote: 'nonsense', hr: 'dots', indent: 'yes' },
      fonts: { body: 'custom:../../etc', heading: 'kai' },
      evil: '<script>',
    })!
    expect(s.colors.bg).toBe(BASE_SPEC.colors.bg)
    expect(s.colors.text).toBe('#123456')
    expect(s.size.body).toBe(SIZE_RANGE.body[1])
    expect(s.size.line).toBe(SIZE_RANGE.line[0])
    expect(s.detail.quote).toBe(BASE_SPEC.detail.quote)
    expect(s.detail.hr).toBe('dots')
    expect(s.detail.indent).toBe(BASE_SPEC.detail.indent)
    expect(s.fonts.body).toBe(BASE_SPEC.fonts.body)
    expect(s.fonts.heading).toBe('kai')
    expect('evil' in s).toBe(false)
  })

  it('merges a partial change without touching the rest', () => {
    const m = mergeSpec(BASE_SPEC, { size: { body: 17 } })
    expect(m.size.body).toBe(17)
    expect(m.size.title).toBe(BASE_SPEC.size.title)
  })

  it('built-in styles are all different', () => {
    const keys = new Set(PRESETS.map((p) => JSON.stringify({ ...p.spec, name: '' })))
    expect(keys.size).toBe(PRESETS.length)
  })
})

describe('plain text', () => {
  it('treats a short first line as the title', () => {
    expect(autoTitle('楼下那家面馆\n\n开了十一年。')).toBe('# 楼下那家面馆\n\n开了十一年。')
  })
  it('leaves sentences, headings and single lines alone', () => {
    expect(autoTitle('今天天气很好。\n\n第二段')).toBe('今天天气很好。\n\n第二段')
    expect(autoTitle('# 已有标题\n\n正文')).toBe('# 已有标题\n\n正文')
    expect(autoTitle('只有一行')).toBe('只有一行')
  })
})
