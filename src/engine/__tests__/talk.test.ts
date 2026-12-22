import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { presetById } from '../../style/presets'
import { layout } from '../layout'
import { fakeMeasurer } from '../measure'
import { remark } from '../page/form'
import { speakers, turns } from '../page/talk'
import { parseMarkdown } from '../parse'
import { autoTitle } from '../render'
import { DEFAULT_SETTINGS, type Block, type DocSettings, type Op } from '../types'

const run = (md: string, styleId: string, s: Partial<DocSettings> = {}) =>
  layout({
    blocks: parseMarkdown(md, true),
    theme: compileStyle(presetById(styleId)!.spec, styleId),
    settings: { ...DEFAULT_SETTINGS, styleId, style: presetById(styleId)!.spec, signature: '', ...s },
    measure: fakeMeasurer(),
    image: () => ({ width: 800, height: 600 }),
  })
const texts = (ops: Op[]) => ops.filter((o): o is Extract<Op, { k: 'text' }> => o.k === 'text')
const said = (blocks: Block[]) =>
  turns(blocks).map((b) => {
    const t = 'runs' in b ? b.runs.map((r) => r.text).join('') : b.type
    return b.type === 'paragraph' && b.say ? (b.say.left ? '<' : '>') + (b.say.name ? `[${b.say.name}]` : '') + t : t
  })

describe('who is speaking', () => {
  it('reads names, one turn a line or a paragraph', () => {
    expect(said(parseMarkdown('开头。\n\n阿木：开了多久？\n\n老板：十一年。\n\n没换过。\n\n阿木：汤呢？\n老板：五点熬。'))).toEqual([
      '开头。', '<[阿木]开了多久？', '>[老板]十一年。', '>没换过。', '<汤呢？', '>五点熬。',
    ])
  })
  it('shows no name for 问 and Q', () => {
    expect(said(parseMarkdown('Q: Why?\n\nA: Because.'))).toEqual(['<Why?', '>Because.'])
    expect(said(parseMarkdown('问：为什么？\n\n因为。\n\n问：然后呢？\n\n没了。'))).toEqual(['<为什么？', '>因为。', '<然后呢？', '>没了。'])
  })
  it('lets headings ask when nobody is named', () => {
    expect(said(parseMarkdown('# 问答\n\n先看。\n\n## 押金退吗？\n\n退。\n\n- 七天内\n- 写进合同'))).toEqual(['问答', '先看。', '<押金退吗？', '>退。', '>七天内\n写进合同'])
  })
  it('says a list in one breath, with its marks and levels', () => {
    const [b] = turns(parseMarkdown('1. 先看预算\n   - 一千以内\n2. 再看尺寸'))
    expect(b.type === 'paragraph' && b.say?.items?.map((i) => [i.ordered && i.index, i.depth])).toEqual([[1, 0], [false, 1], [2, 0]])
  })
  it('keeps what is quoted, and code, in the bubble of who says it', () => {
    const [ask, quote, code] = turns(parseMarkdown('问：怎么写？\n\n答：照抄。\n\n> 原话\n\n```\nrun\n```')).slice(1)
    expect(ask.type === 'paragraph' && ask.say?.left).toBe(false)
    expect(quote.type === 'paragraph' && quote.say).toMatchObject({ left: false, quoted: true })
    expect(code.type === 'code' && code.say?.left).toBe(false)
  })
  it('takes no web address, time or label for a person', () => {
    expect(speakers(parseMarkdown('时间：周六\n地点：公园'))).toEqual([])
    expect(speakers(parseMarkdown('https://a.com\n\nhttps://b.com\n\n12:30 出发\n\n12:40 到'))).toEqual([])
  })
  it('does not make the first turn a title', () => {
    expect(autoTitle('老板：早\n客人：早\n老板：吃什么')).toBe('老板：早\n客人：早\n老板：吃什么')
  })
})

describe('the two pages', () => {
  const talk = '# 聊天\n\n' + Array.from({ length: 9 }, (_, i) => `甲：问题${i}\n\n乙：回答${i}，${'说了很多，'.repeat(i === 4 ? 90 : 6)}完${i}`).join('\n\n')
  const list = '# 要带的\n\n' + Array.from({ length: 4 }, (_, g) => `## 组${g}\n\n` + Array.from({ length: 5 }, (_, i) => `- [${i % 2 ? 'x' : ' '}] 东西${g}${i}：备注${g}${i}`).join('\n')).join('\n\n')
  it('loses no words and stays on the card', () => {
    for (const [id, md, want] of [
      ['talk', talk, Array.from({ length: 9 }, (_, i) => [`问题${i}`, `完${i}`]).flat()],
      ['list', list, Array.from({ length: 20 }, (_, n) => [`东西${Math.floor(n / 5)}${n % 5}`, `备注${Math.floor(n / 5)}${n % 5}`]).flat()],
    ] as const)
      for (const ratio of ['3:4', '1:1', '9:16'] as const) {
        const pages = run(md, id, { mode: 'cards', ratio })
        expect(pages.length).toBeGreaterThan(2)
        const all = pages.map((p) => texts(p.ops).map((o) => o.text).join('')).join('')
        for (const w of want) expect(all, `${id} ${ratio}`).toContain(w)
        for (const p of pages)
          for (const o of texts(p.ops)) {
            expect(o.y).toBeLessThanOrEqual(p.height)
            if (!p.cover) expect(o.y).toBeLessThanOrEqual(p.contentBottom + 2)
          }
      }
  })
  it('counts what is there', () => {
    const [cover] = run(list.replace(/## 组3[^]*/, ''), 'list', { mode: 'cards' })
    expect(texts(cover.ops).filter((o) => o.text === '5')).toHaveLength(3)
    const [long] = run(list, 'list', { mode: 'long' })
    expect(texts(long.ops).some((o) => o.text === '20')).toBe(true)
  })
  it('splits the remark from the thing', () => {
    const t = (s: string) => remark([{ text: s }]).map((r) => r.map((x) => x.text).join(''))
    expect(t('车票：截图存一份')).toEqual(['车票', '截图存一份'])
    expect(t('《秋园》——推荐')).toEqual(['《秋园》', '推荐'])
    expect(t('8:30 集合')).toEqual(['8:30 集合', ''])
    expect(t('看 https://a.com')).toEqual(['看 https://a.com', ''])
    expect(t('只是一样东西')).toEqual(['只是一样东西', ''])
  })
})
