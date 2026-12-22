import { describe, expect, it } from 'vitest'
import { moveOn } from '../legacy'
import { PRESETS, presetById } from '../presets'
import { BASE_SPEC, mergeSpec, sameSpec } from '../spec'

// 边栏 as it was, on its second palette and the large size
const rail = mergeSpec(BASE_SPEC, {
  colors: { bg: '#F7F6F2', text: '#24262B', heading: '#121722', accent: '#1F4E8C', muted: '#8A8C91' },
  fonts: { heading: 'sans', body: 'serif' },
  size: { title: 33, h2: 20, body: 16.5, line: 1.9, para: 10, padX: 22, padY: 40, titleGap: 18 },
  detail: { layout: 'rail', masthead: 'line', quote: 'marks', hr: 'line', list: 'dash', mark: 'under', lead: true, endMark: 'square', cover: 'top' },
})

describe('styles from the previous version', () => {
  it('move to the new page, keeping colours and size', () => {
    const now = presetById('rail')!
    const next = moveOn('rail', rail)
    expect(next.detail).toEqual(now.spec.detail)
    expect(next.colors).toEqual(now.palettes[1].colors)
    expect(next.size.body).toBe(17)
    // and only once
    expect(moveOn('rail', next)).toBe(next)
  })
  it('stay as they are once edited by hand', () => {
    const mine = mergeSpec(rail, { size: { padX: 40 } })
    expect(moveOn('rail', mine)).toBe(mine)
    const other = mergeSpec(rail, { detail: { quote: 'note' } })
    expect(moveOn('rail', other)).toBe(other)
  })
  it('move on from every version since', () => {
    // 清单 as it was for a few days, on its third palette
    const list = mergeSpec(BASE_SPEC, {
      colors: { bg: '#EDF3EA', text: '#145A40', heading: '#145A40', accent: '#E2571E', muted: '#5E8A76' },
      fonts: { heading: 'sans', body: 'sans' },
      size: { title: 29, h2: 14, body: 16, line: 1.7, para: 8, padX: 20, padY: 26, titleGap: 16 },
      detail: { layout: 'list', quote: 'plain', hr: 'line', justify: false },
    })
    const now = presetById('list')!
    expect(list.detail).not.toEqual(now.spec.detail)
    expect(sameSpec(moveOn('list', list), { ...now.spec, colors: now.palettes[2].colors })).toBe(true)
  })
  it('leave the new built-in styles alone', () => {
    for (const { id, spec, palettes } of PRESETS) for (const { colors } of palettes) expect(moveOn(id, { ...spec, colors })).toEqual({ ...spec, colors })
  })
})
