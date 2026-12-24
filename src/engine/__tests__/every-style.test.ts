import { describe, expect, it } from 'vitest'
import { compileStyle } from '../../style/compile'
import { PRESETS } from '../../style/presets'
import { DATE, NAME, written } from './written'

const RATIOS = ['3:4', '1:1', '9:16', '4:5'] as const
const IDS = PRESETS.map((p) => p.id)

// one of everything
const rich = `# 冬天第一锅汤

天冷，先把火点上。

## 备料

- 羊肉
- 萝卜
  - 去皮
- [x] 姜片
- [ ] 花椒

> 肉要冷水下锅。
>
> —— 外婆

## 炖煮

1. 焯水
2. 换锅
3. 小火慢慢来

| 几点 | 火候 |
| --- | --- |
| 八点 | 大火 |
| 十点 | 小火 |

![](lc:a?c=${encodeURIComponent('锅')})

\`\`\`
let soup = 1
\`\`\`

---

做完，趁热喝。`

const TEXTS: Record<string, string> = {
  rich,
  untitled: rich.replace(/^#.*\n/, ''),
  'a title': '# 慢慢来',
  'a line': '慢慢来，比较快。',
  'a title and a line': '# 晨跑\n\n六点的河边没有人。',
  verse: '# 静夜思\n\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。',
  article: '# 读书笔记\n\n按读完的先后排。\n\n## 第一本\n\n' + '写得很平实，没有一句多余的话。'.repeat(6) + '\n\n## 第二本\n\n' + '后半本比前半本好看。'.repeat(8),
  talk: '# 店里\n\n顾客：有热水吗？\n\n老板：有，自己倒。\n\n顾客：谢谢。',
  english: '# A year of baking bread\n\nI started with a bag of flour and no plan.\n\n## Time does the work\n\nKneading matters less than waiting.\n\n- Flour\n- Water\n\n> Good bread takes its time.',
}

const count = (text: string, part: string) => text.split(part).length - 1
const letters = (text: string) => text.match(/[\u4e00-\u9fffA-Za-z]/g) ?? []
const where = (id: string, name: string, more = '') => `${id}, ${name} ${more}`

describe('every style', () => {
  it('sets every word of a text, whatever is in it', () => {
    for (const id of IDS)
      for (const [name, md] of Object.entries(TEXTS))
        for (const s of [{ mode: 'long' as const }, ...RATIOS.map((ratio) => ({ mode: 'cards' as const, ratio }))]) {
          const all = written(md, id, { ...s, showSignature: false, showDate: false }).words.join('')
          const source = decodeURIComponent(md).replace(/lc:a|\?c=/g, '')
          // "x" is a tick, and two people talking need their names only once
          const least = (c: string) => (c === 'x' ? 0 : id === 'talk' && name === 'talk' && '顾客老板'.includes(c) ? 1 : count(source, c))
          const lost = [...new Set(letters(source))].filter((c) => count(all, c) < least(c))
          expect(lost.join(''), where(id, name, JSON.stringify(s))).toBe('')
        }
  })

  it('says who and when once', () => {
    for (const id of IDS) {
      for (const [name, md] of Object.entries(TEXTS)) {
        // written out in a letter, and in large figures over a diary
        const zh = name !== 'english'
        const date = id === 'vertical' && zh ? '二〇三一年四月五日' : id === 'letter' ? (zh ? '四月五日' : 'April 5, 2031') : id === 'diary' ? (zh ? '5四月星期六' : '5AprilSaturday') : DATE
        const [long] = written(md, id, { mode: 'long' }).words
        expect(count(long, NAME), where(id, name, 'long, name')).toBe(1)
        expect(count(long, date), where(id, name, 'long, date')).toBe(1)
        for (const ratio of RATIOS) {
          const { words } = written(md, id, { mode: 'cards', ratio })
          // a running foot repeats the name on every card, but never twice on one
          for (const w of words) expect(count(w, NAME), where(id, name, ratio + ', name on one card')).toBeLessThanOrEqual(1)
          expect(count(words.join('|'), NAME), where(id, name, ratio + ', name')).toBeGreaterThan(0)
          expect(count(words.join('|'), date), where(id, name, ratio + ', date')).toBe(1)
        }
      }
    }
  })

  it('leaves out who and when if asked to', () => {
    for (const id of IDS)
      for (const md of Object.values(TEXTS))
        for (const mode of ['long', 'cards'] as const) {
          const all = written(md, id, { mode, showSignature: false, showDate: false }).words.join('')
          expect(all).not.toContain(NAME)
          expect(all).not.toMatch(/2031|二〇三一/)
        }
  })

  it('does not end a card with a heading', () => {
    // the text grows a sentence at a time, so that every cut comes by
    for (const id of IDS)
      for (let n = 1; n < 16; n++) {
        const md = '# 长一点的文章\n\n' + Array.from({ length: 5 }, (_, i) => `## 小标题${'甲乙丙丁戊'[i]}\n\n` + '正文写到这里，再写一句。'.repeat(n + i * 3)).join('\n\n')
        const { words, pages } = written(md, id, { mode: 'cards', ratio: RATIOS[n % 4], signature: '', showDate: false, pageNumbers: false })
        words.forEach((w, i) => {
          if (pages[i].cover || !w.includes('小标题')) return
          // the label on a slip of paper is drawn after the words under it
          expect(w, where(id, `${n} sentences`, `card ${i}`)).toMatch(id === 'collage' ? /正文/ : /小标题[甲乙丙丁戊]正文[^题]*$/)
        })
      }
  })

  it('can be read in every palette', () => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const contrast = (a: string, b: string) => {
      const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
      return (x + 0.05) / (y + 0.05)
    }
    for (const p of PRESETS)
      for (const { zh, colors } of p.palettes) {
        const T = compileStyle({ ...p.spec, colors }, p.id)
        const paper = T.collage?.slip ?? colors.bg
        const pairs: Record<string, [string, string]> = {
          footer: [T.footer.color, colors.bg],
          'name on the cover': [T.cover.small.color, colors.bg],
          words: [T.body.color, paper],
          quote: [T.quote.color, paper],
          link: [T.link.color, paper],
          'one side': T.talk ? [T.talk.left.ink, T.talk.left.fill] : ['#000000', '#ffffff'],
          'the other side': T.talk ? [T.talk.right.ink, T.talk.right.fill] : ['#000000', '#ffffff'],
        }
        for (const [what, [ink, ground]] of Object.entries(pairs)) {
          if (![ink, ground].every((c) => /^#[\da-f]{6}$/i.test(c))) continue
          expect(contrast(ink, ground), `${p.id}, ${zh}: ${what} ${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5)
        }
      }
  })
})
