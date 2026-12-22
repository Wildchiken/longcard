import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../engine/types'
import { presetById, sized } from '../../style/presets'
import { mergeSpec } from '../../style/spec'
import { changeStyle } from '../choose'

const spec = (id: string) => presetById(id)!.spec
const to = (s: typeof DEFAULT_SETTINGS, id: string) => ({ ...s, ...changeStyle(s, id, spec(id)) })

describe('changing the style', () => {
  it('keeps what was tuned for the way back', () => {
    const mine = mergeSpec(spec('book'), { colors: { bg: '#F1E9D6' }, size: { padX: 40 } })
    const away = to({ ...DEFAULT_SETTINGS, styleId: 'book', style: mine }, 'cover')
    expect(away.style).toEqual(spec('cover'))
    expect(to(away, 'book').style).toEqual(mine)
  })

  it('forgets a style that is as it comes again', () => {
    const s = { ...DEFAULT_SETTINGS, styleId: 'book', style: spec('book'), tuned: { book: mergeSpec(spec('book'), { colors: { bg: '#FF0000' } }) } }
    expect(to(s, 'cover').tuned).toEqual({})
  })

  it('takes the quick size along, but not over sizes set by hand', () => {
    const large = { ...spec('book'), size: sized(spec('book'), spec('book'), 1.1) }
    const s = { ...DEFAULT_SETTINGS, styleId: 'book', style: large }
    expect(to(s, 'cover').style.size.body).toBe(sized(spec('cover'), spec('cover'), 1.1).body)
    const own = mergeSpec(spec('cover'), { size: { body: 21 } })
    expect(to({ ...s, tuned: { cover: own } }, 'cover').style.size.body).toBe(21)
  })
})
