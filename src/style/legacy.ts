import { BASE_SPEC, type StyleSpec } from './spec'
import { SIZE_STEPS, SPACE_STEPS, presetById, sized, spaced } from './presets'

// The built-in styles as they were before December 2026. A text that used one
// unchanged moves on to its new version, with the same colours, size and
// spacing; a style someone edited by hand is theirs and stays as it is.

type Old = { fonts: string; size: number[]; detail: Partial<Record<keyof StyleSpec['detail'], string | boolean>>; colors: string[] }

const OLD: Record<string, Old> = {
  book: {
    fonts: 'serif serif',
    size: [25, 17, 16, 2.05, 9, 28, 60, 30],
    detail: { titleAlign: 'center', titleDeco: 'ornament', endMark: 'fin', h2: 'center', quote: 'plain', hr: 'stars', list: 'cn', mark: 'under', paper: 'fibre', footer: 'center', number: 'dash', indent: true, meta: true },
    colors: [
      '#F4EEE2 #2D2822 #1D1915 #8C3A2B #9A8F80',
      '#FAF8F3 #2B2A27 #171614 #A13A2A #9B968C',
      '#E8ECE7 #29302C #161D19 #3F6B5C #86908A',
      '#17191D #C8C2B6 #ECE6D9 #D2A35C #77746D',
    ],
  },
  cover: {
    fonts: 'serif serif',
    size: [52, 19, 16, 1.95, 13, 28, 44, 20],
    detail: { layout: 'cover', endMark: 'square', h2: 'accent', mark: 'under', cover: 'bottom', dropCap: true },
    colors: [
      '#F8F6F1 #2A2B28 #1B1D1A #2E4A3B #8E8B82',
      '#F6F5F2 #25272C #141823 #1F3557 #898B91',
      '#F8F4EF #2C2622 #1C1612 #A23B2A #968B82',
      '#F7F7F5 #262626 #111111 #1A1A1A #8C8C8A',
    ],
  },
  quote: {
    fonts: 'serif serif',
    size: [24, 18, 24, 1.85, 10, 44, 80, 20],
    detail: { layout: 'quote', titleAlign: 'center', h2: 'center', quote: 'plain', mark: 'under', footer: 'center', number: 'plain' },
    colors: [
      '#FAF8F4 #1F1D1A #1F1D1A #C5A46A #9A958C',
      '#F3ECDD #2A251E #2A251E #A6452E #968B79',
      '#E9ECEB #222827 #222827 #4E7268 #87918E',
      '#16181B #E6E1D6 #E6E1D6 #C9A86A #7C7A74',
    ],
  },
  rail: {
    fonts: 'sans serif',
    size: [30, 18, 15, 1.9, 10, 22, 40, 18],
    detail: { layout: 'rail', masthead: 'line', endMark: 'square', quote: 'marks', hr: 'line', list: 'dash', mark: 'under', cover: 'top', lead: true },
    colors: [
      '#FBFAF7 #262626 #111111 #D33A26 #8A8A8A',
      '#F7F6F2 #24262B #121722 #1F4E8C #8A8C91',
      '#F4F3EE #262B28 #141815 #2F5D4C #888C88',
      '#161616 #D6D2C9 #F3EFE6 #FF6B4A #807C74',
    ],
  },
  steps: {
    fonts: 'sans sans',
    size: [26, 18, 15, 1.85, 10, 26, 48, 20],
    detail: { layout: 'steps', justify: false, meta: true },
    colors: [
      '#F6F4EE #262A27 #161A17 #2F6F5E #8A8E89',
      '#FFFFFF #2B2B2B #111111 #E8590C #8E8E8E',
      '#F4F5F8 #25283A #141726 #4453C9 #8A8DA0',
      '#141615 #CFD4CF #F0F3EF #5FB79A #7A807C',
    ],
  },
}

const SIZE_KEYS = ['title', 'h2', 'body', 'line', 'para', 'padX', 'padY', 'titleGap'] as const

export function moveOn(id: string, spec: StyleSpec): StyleSpec {
  const old = OLD[id]
  const now = presetById(id)?.spec
  if (!old || !now || `${spec.fonts.heading} ${spec.fonts.body}` !== old.fonts) return spec
  const detail = { ...BASE_SPEC.detail, ...old.detail } as StyleSpec['detail']
  if ((Object.keys(detail) as (keyof StyleSpec['detail'])[]).some((k) => detail[k] !== spec.detail[k])) return spec
  const was: StyleSpec = { ...spec, size: Object.fromEntries(SIZE_KEYS.map((k, i) => [k, old.size[i]])) as StyleSpec['size'] }
  // which quick size and spacing it was on; any other value was set by hand
  const same = (z: StyleSpec['size']) => SIZE_KEYS.every((k) => z[k] === spec.size[k])
  for (const a of SIZE_STEPS)
    for (const b of SPACE_STEPS) {
      const step = (s: StyleSpec) => {
        const large = { ...s, size: sized(s, s, a.k) }
        return b.id === 'normal' ? large.size : spaced(large, s, b)
      }
      if (!same(step(was))) continue
      const at = old.colors.indexOf(Object.values(spec.colors).join(' '))
      return { ...now, name: spec.name, size: step(now), colors: at < 0 ? spec.colors : presetById(id)!.palettes[at].colors }
    }
  return spec
}
