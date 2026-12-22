import { describe, expect, it } from 'vitest'
import { layout } from '../../engine/layout'
import { fakeMeasurer } from '../../engine/measure'
import { paintPage } from '../../engine/paint'
import { parseMarkdown } from '../../engine/parse'
import { DEFAULT_SETTINGS } from '../../engine/types'
import { compileStyle } from '../compile'
import { chosenOf, isLive, optionsOf, type Setting } from '../live'
import { PRESETS } from '../presets'
import { DETAIL_OPTIONS, mergeSpec, SIZE_RANGE, type SpecPatch, type StyleSpec } from '../spec'

// Everything a page can hold, painted on a canvas that writes down what it is
// told: two settings that give the same list look the same.

const TEXTS = [
  `# 海边的一天，慢慢走

清晨五点半，天还没亮，码头上的灯先亮了，渔船一条接一条回来，甲板上堆着银亮的鱼。

风从海上来，吹过晒着的渔网，也吹过门口打盹的老人，他翻了个身，又睡着了。**他说**这风==一年四季==都是这样，早上从东边来，晚上从西边走。

太阳升到桅杆那么高的时候，鱼已经卖掉一半，剩下的装进冰里，跟着头班车往城里去。没有人着急，着急的人不会住在海边。

## 早上

- 船回来了
- 鱼在筐里

> 潮水有自己的钟。

---

1. 先看天
2. 再看浪

### 渔市

阿婆：今天的鱼新鲜。

客人：多少钱一斤？

## 晚上

![](a.jpg)

灯又亮了。`,
  `# 问路

老板：早。

客人：早，去海边怎么走？

老板：一直走，看到灯塔右转。

- 带水
- 带伞

==记得==带伞。`,
  `# 静夜思

床前明月光，

疑是地上霜。

举头望明月，

低头思故乡。`,
]

const measure = fakeMeasurer()

function trace(spec: StyleSpec, id: string) {
  const log: unknown[] = []
  const state: Record<string, unknown> = {}
  const ctx = new Proxy(
    {},
    {
      get(_t, k: string) {
        if (k in state) return state[k]
        if (k === 'canvas') return { width: 1080, height: 4000 }
        return (...a: unknown[]) => {
          log.push([k, ...a.map((x) => (typeof x === 'object' ? '' : x))])
          if (k === 'measureText') return { width: measure.width(String(a[0]), String(state.font ?? '')), actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 10 }
          if (/^create.*Gradient$/.test(k)) return { addColorStop: (...c: unknown[]) => log.push(c) }
          if (k === 'createPattern') return { setTransform: () => {} }
          if (k === 'createImageData' || k === 'getImageData') return { data: new Uint8ClampedArray(4 * Number(a[k === 'createImageData' ? 0 : 2]) * Number(a[k === 'createImageData' ? 1 : 3])) }
          if (k === 'getTransform') return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
        }
      },
      set(_t, k: string, v) {
        state[k] = v
        log.push([k, typeof v === 'object' ? '' : v])
        return true
      },
    },
  ) as unknown as CanvasRenderingContext2D
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never
  const theme = compileStyle(spec, id)
  for (const mode of ['long', 'cards'] as const)
    for (const text of TEXTS) {
      const settings = { ...DEFAULT_SETTINGS, styleId: id, style: spec, mode, signature: '沈砚' }
      for (const page of layout({ blocks: parseMarkdown(text, true), theme, settings, measure, image: () => ({ width: 800, height: 600 }), date: '2031.04.05' })) {
        log.push(page.height)
        paintPage(ctx, page, theme, { scale: 1, info: { mode, seed: 1, title: '海边', signature: '沈砚', showSignature: true, pageNumbers: true, date: '2031.04.05', watermark: '' } })
      }
    }
  return JSON.stringify(log)
}

describe('settings that are offered', () => {
  it.each(PRESETS.map((p) => [p.id, p] as const))('change the picture: %s', (id, { spec }) => {
    const draw = (p: SpecPatch) => trace(mergeSpec(spec, p), id)
    const now = trace(spec, id)
    const wrong: string[] = []
    const check = (k: Setting, changes: boolean) => isLive(spec, k) && !changes && wrong.push(`${k} does nothing`)
    for (const k of Object.keys(DETAIL_OPTIONS) as (keyof typeof DETAIL_OPTIONS)[]) {
      if (k === 'layout') continue
      const all = optionsOf(spec, k).map((o) => draw({ detail: { [k]: o } }))
      check(k, new Set(all).size > 1)
      // kraft and fibre differ only in their grain, which is not written down
      if (isLive(spec, k) && k !== 'paper' && new Set(all).size < all.length) wrong.push(`${k} has two options that look the same`)
      if (isLive(spec, k) && all[optionsOf(spec, k).indexOf(chosenOf(spec, k))] !== now) wrong.push(`${k}: ${chosenOf(spec, k)} does not stand for ${spec.detail[k]}`)
    }
    for (const k of ['indent', 'justify', 'dropCap', 'headingBold', 'meta', 'lead'] as const) check(k, draw({ detail: { [k]: true } }) !== draw({ detail: { [k]: false } }))
    for (const k of Object.keys(SIZE_RANGE) as (keyof StyleSpec['size'])[]) check(`size.${k}`, [6, -6].some((n) => draw({ size: { [k]: spec.size[k] + SIZE_RANGE[k][2] * n } }) !== now))
    for (const k of Object.keys(spec.colors) as (keyof StyleSpec['colors'])[]) check(`colors.${k}`, draw({ colors: { [k]: '#123456' } }) !== now)
    expect(wrong).toEqual([])
  }, 30_000)
})
