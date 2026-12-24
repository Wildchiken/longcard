import { describe, expect, it } from 'vitest'
import { baseOf, presetOf, styleFor } from '../../store/choose'
import { readSettings } from '../../store/read'
import { OFFERED, presetById } from '../presets'

// 引文 and 边栏 are no longer offered, but texts set in them stay as they were.
describe.each(['quote', 'rail'])('%s', (id) => {
  const { spec } = presetById(id)!
  it('is not in the list', () => expect(OFFERED.some((p) => p.id === id)).toBe(false))
  it('opens as it was left, also with changes of its own', () => {
    const mine = { ...spec, colors: { ...spec.colors, accent: '#123456' } }
    for (const style of [spec, mine]) expect(readSettings({ styleId: id, style })).toMatchObject({ styleId: id, style })
    expect(presetOf(mine).id).toBe(id)
    expect(baseOf({ styleId: id, style: mine })).toEqual(spec)
  })
})

it('is not suggested either', () => {
  for (const text of ['雪落在水里，没有声音。', '# 租房\n\n## 押金\n\n写进合同里。\n\n## 退租\n\n提前三十天说。\n\n## 维修\n\n老化的房东修。']) expect(OFFERED.map((p) => p.id)).toContain(styleFor(text, 'book'))
})
