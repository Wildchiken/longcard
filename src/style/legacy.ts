import { BASE_SPEC, type StyleSpec } from './spec'
import { SIZE_STEPS, SPACE_STEPS, presetById, sized, spaced, type Preset } from './presets'

// The built-in styles as they used to be, every version that was ever online. A
// text that used one unchanged moves on to its new version, with the same
// colours, size and spacing; a style someone edited by hand is theirs and stays
// as it is. The palettes of a style keep their places, whatever they become.

type Old = { fonts: string; size: number[]; detail: Partial<Record<keyof StyleSpec['detail'], string | boolean>>; colors: string[] }

const FIRST: Record<string, Old> = {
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

/** The second set, online for a few days in December 2026: what has changed since. */
const SECOND: Record<string, Old> = {
  book: {
    fonts: 'serif serif',
    size: [28, 17, 16, 1.95, 0, 34, 58, 40],
    detail: { titleDeco: 'sunk', masthead: 'running', h2: 'center', quote: 'plain', hr: 'stars', list: 'cn', mark: 'under', footer: 'center', number: 'plain', indent: true, meta: true },
    colors: [
      '#F8F6F0 #262523 #141312 #7A2E22 #918C82',
      '#F1E9D6 #2D2820 #1D1914 #8C3A2B #968A74',
      '#E6EBE6 #28302C #151D19 #33604F #7F8B84',
      '#1B1C1E #C6C1B6 #EDE8DC #D2A35C #7D7A73',
    ],
  },
  cover: {
    fonts: 'sans sans',
    size: [58, 22, 16, 1.85, 13, 26, 44, 20],
    detail: { layout: 'cover', masthead: 'band', h2: 'accent', hr: 'line', list: 'square', mark: 'invert', lead: true },
    colors: [
      '#F7F3EA #231F1C #16120F #E03A1E #8F877C',
      '#F4F2EC #1F2230 #12141F #2440C4 #878897',
      '#F3EFDF #20261F #121711 #0F5A41 #86897A',
      '#F5D547 #1B1A16 #0E0D0B #121210 #7A6B24',
    ],
  },
  rail: {
    fonts: 'sans serif',
    size: [36, 20, 15.5, 1.85, 11, 22, 40, 18],
    detail: { layout: 'rail', endMark: 'square', hr: 'line', list: 'dash', cover: 'top', lead: true },
    colors: [
      '#FFFFFF #1E1E1E #0A0A0A #0A0A0A #7C7C7C',
      '#EEF1F3 #1E252D #0E1720 #1D4F91 #76808A',
      '#F6F1EA #26211D #14100D #D9481C #8C8278',
      '#131313 #D3D0CA #F6F3EC #F6F3EC #807D77',
    ],
  },
  vertical: {
    fonts: 'serif serif',
    size: [27, 18, 16, 1.95, 0, 26, 44, 20],
    detail: { layout: 'vertical', titleAlign: 'center', quote: 'note', hr: 'ornament', list: 'cn', mark: 'under', paper: 'ruled', frame: 'double', footer: 'center', number: 'dash', indent: true },
    colors: [
      '#F7F3E9 #26282B #15181D #2F4A6D #8B8779',
      '#FAF5EA #2C2622 #1C1612 #A63A2B #978B7C',
      '#F3F1EB #262624 #121211 #3B3B38 #8B8983',
      '#17191C #CBC5B8 #EDE7DA #8E9BB0 #7B786F',
    ],
  },
  list: {
    fonts: 'sans sans',
    size: [29, 14, 16, 1.7, 8, 20, 26, 16],
    detail: { layout: 'list', quote: 'plain', hr: 'line', justify: false },
    colors: [
      '#F1F3F6 #1B3FA8 #1B3FA8 #D8402A #5D76BE',
      '#F8F6F1 #1B1A18 #1B1A18 #D8402A #807C74',
      '#EDF3EA #145A40 #145A40 #E2571E #5E8A76',
      '#15181F #D5DCF0 #A9BBF0 #FF7A5C #7580A3',
    ],
  },
}

const SIZE_KEYS = ['title', 'h2', 'body', 'line', 'para', 'padX', 'padY', 'titleGap'] as const

export function moveOn(id: string, spec: StyleSpec): StyleSpec {
  const now = presetById(id)
  for (const old of [FIRST[id], SECOND[id]]) {
    const next = old && now && from(old, spec, now)
    if (next) return next
  }
  return spec
}

/** The new version of a style that is the old one, unchanged. */
function from(old: Old, spec: StyleSpec, now: Preset): StyleSpec | null {
  if (`${spec.fonts.heading} ${spec.fonts.body}` !== old.fonts) return null
  const detail = { ...BASE_SPEC.detail, ...old.detail } as StyleSpec['detail']
  if ((Object.keys(detail) as (keyof StyleSpec['detail'])[]).some((k) => detail[k] !== spec.detail[k])) return null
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
      return { ...now.spec, name: spec.name, size: step(now.spec), colors: at < 0 ? spec.colors : now.palettes[at].colors }
    }
  return null
}
