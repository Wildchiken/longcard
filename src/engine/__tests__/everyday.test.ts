import { describe, expect, it } from 'vitest'
import { styleFor } from '../../store/choose'
import { dayIn, scoreAfter, scoreIn } from '../page/everyday'
import { toBlocks } from '../render'
import { NAME, written } from './written'

const LETTER = '外婆：\n\n虾干收到了，分了一半给隔壁。海边的风比家里大，您寄来的围巾刚好用上。\n\n周日中午到家，想吃您腌的萝卜。'
const DIARY = '12月24日 星期四 小雪\n\n早上推开窗，楼下的车都白了。煮了一锅粥，喝了两碗。'
const REVIEW = '# 夜航船\n\n![](lc:a)\n\n8.5\n\n前半小时差点睡着，后来船灯一亮，就再没看过手机。\n\n适合一个人看'
const ops = (md: string, id: string, s = {}) => written(md, id, s).pages.map((p) => p.ops.flatMap((o) => (o.k === 'text' ? [o] : [])))

describe('a day at the head of a page', () => {
  it.each([
    ['12月24日 星期四 小雪', 12, 24, '小雪'],
    ['十二月二十四日，晴', 12, 24, '晴'],
    ['2026年3月8日', 3, 8, ''],
    ['2026.12.24 周四', 12, 24, ''],
    ['十月十日', 10, 10, ''],
    ['Dec 24, 2026', 12, 24, ''],
    ['May 5th, rain', 5, 5, 'rain'],
  ])('%s', (line, m, d, rest) => expect(dayIn(line)).toMatchObject({ m, d, rest }))
  it.each(['12月的雨', '13月40日', '3.5 元一斤', '12月24日的早上我醒得很早', 'Maybe 12 days later', '2026.12'])('not %s', (line) => expect(dayIn(line)).toBeNull())
})

describe('a score', () => {
  it.each([['8.5', '8.5'], ['评分：8', '8'], ['9 分', '9'], ['4/5', '4'], ['8.5/10', '8.5'], ['Rating: 7', '7']])('%s', (s, value) => expect(scoreIn(s)?.value).toBe(value))
  it('stars', () => expect(scoreIn('★★★★☆')?.stars).toEqual([4, 5]))
  it.each(['8', '1917', '2049', '12/5', '3.14 是圆周率', '18.5'])('not %s', (s) => expect(scoreIn(s)).toBeNull())
  it('after a title, but a year is part of it', () => {
    expect(scoreAfter('夜航船 8.5')?.title).toBe('夜航船')
    expect(scoreAfter('银翼杀手 2049')).toBeNull()
    expect(scoreAfter('1917')).toBeNull()
  })
})

describe('letter', () => {
  it('keeps its greeting in the text, at the edge', () => {
    expect(toBlocks(LETTER, 'letter')[0].type).toBe('paragraph')
    const [page] = ops(LETTER, 'letter')
    const x = (c: string) => page.find((o) => o.text.includes(c))!.x
    expect(x('虾')).toBeGreaterThan(x('外'))
  })
  it('is signed to the right, with the day written out', () => {
    const { words } = written(LETTER, 'letter')
    expect(words[0].endsWith(NAME + '四月五日')).toBe(true)
  })
  it('is not signed again where somebody has signed it', () => {
    const [w] = written(LETTER + '\n\n您的阿木\n12月24日', 'letter').words
    expect(w).not.toContain(NAME)
    expect(w).not.toContain('四月五日')
    expect(w.endsWith('您的阿木12月24日')).toBe(true)
  })
  it('does not take good wishes for a name', () => {
    expect(written(LETTER + '\n\n祝身体健康', 'letter').words[0]).toContain(NAME)
  })
})

describe('diary', () => {
  it('goes by the day in the text, not by that of the file', () => {
    for (const mode of ['long', 'cards'] as const) {
      const all = written(DIARY, 'diary', { mode }).words.join('')
      expect(all).toContain('24十二月星期四小雪')
      expect(all).not.toMatch(/2031|四月/)
    }
  })
  it('puts a short title beside the number, a long one over the text', () => {
    expect(written('# 小雪\n\n早上推开窗。', 'diary').words[0]).toContain('5四月星期六小雪')
    const [page] = ops('# 今天终于把阳台收拾出来了\n\n扫出一堆叶子。', 'diary')
    expect(page.find((o) => o.text.includes('阳'))!.y).toBeGreaterThan(page.find((o) => o.text.includes('六'))!.y + 60)
  })
  it('has no number without a day', () => {
    expect(written('# 小雪\n\n早上推开窗。', 'diary', { showDate: false }).words[0]).not.toMatch(/星期|月/)
  })
})

describe('review', () => {
  it('opens with the picture, the title and the score', () => {
    const { pages, words } = written(REVIEW, 'review')
    expect(pages[0].ops.find((o) => o.k === 'image')).toMatchObject({ x: 0, y: 0, w: 1080 })
    expect(words[0].match(/8\.5/g)).toHaveLength(1)
  })
  it('gives the picture a square card of its own if the text is long', () => {
    const { words } = written(REVIEW, 'review', { mode: 'cards', ratio: '1:1' })
    expect(words[0]).toContain('夜航船')
    expect(words[0]).not.toContain('差点')
    expect(words[1]).toContain('差点')
  })
})

it('each is suggested for its own kind of text', () => {
  expect(styleFor(LETTER, 'book')).toBe('letter')
  expect(styleFor(DIARY, 'book')).toBe('diary')
  expect(styleFor(REVIEW, 'book')).toBe('review')
  expect(styleFor('注意：\n\n明天早上八点停水，下午六点恢复，请大家提前接好水。', 'book')).not.toBe('letter')
  expect(styleFor('老板：\n\n早，今天的面还有吗？\n\n客人：\n\n有，坐。', 'book')).not.toBe('letter')
})
