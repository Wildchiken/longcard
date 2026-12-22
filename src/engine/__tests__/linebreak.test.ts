import { describe, expect, it, vi } from 'vitest'
import { breakBalanced, breakLines, codeLines, tokens, type Line } from '../linebreak'
import { fakeMeasurer } from '../measure'
import type { Run } from '../types'
import { badEnds, plain, TITLES } from './titles'

const opt = (maxWidth: number, extra = {}) => ({
  maxWidth,
  size: 10,
  fontOf: () => '400 10px x',
  measure: fakeMeasurer(),
  ...extra,
})
const said = (lines: Line[]) => lines.map((l) => l.atoms.map((a) => a.text).join(''))
const text = (runs: Run[], w: number, extra = {}) => said(breakLines(runs, opt(w, extra)))
/** like most of our fonts, which give these a whole square */
const square = { measure: { width: (t: string, f: string) => fakeMeasurer().width(t.replace(/[“”‘’—…]/g, '一'), f) } }

describe('breakLines', () => {
  it('breaks between any two Chinese characters', () => {
    expect(text([{ text: '一二三四五六七' }], 30)).toEqual(['一二三', '四五六', '七'])
  })

  it('never starts a line with closing punctuation', () => {
    // 。 would start line 2: it is pulled up together with the character before it
    expect(text([{ text: '一二三。四五' }], 30)).toEqual(['一二', '三。四', '五'])
  })

  it('lets the blank half of a closing mark hang past the line end', () => {
    expect(text([{ text: '一二三。四五' }], 35)).toEqual(['一二三。', '四五'])
  })

  it('pulls down a lone last character by narrowing only the last lines', () => {
    // size 9.5: narrowing by about one character takes one off a line of four
    expect(text([{ text: '一二三四五六七八九十甲乙丙' }], 40, { size: 9.5 })).toEqual(['一二三四', '五六七八', '九十甲', '乙丙'])
  })

  it('never ends a line with an opening bracket', () => {
    expect(text([{ text: '一二「三四' }], 30)).toEqual(['一二', '「三四'])
  })

  it('keeps Latin words whole and drops spaces at line ends', () => {
    expect(text([{ text: 'hello world again' }], 50)).toEqual(['hello', 'world', 'again'])
  })

  it('adds a gap between Chinese and Latin', () => {
    const [line] = breakLines([{ text: '中English' }], opt(500))
    expect(line.atoms[1].x).toBeCloseTo(10 + 2.2)
  })

  it('splits words longer than the line', () => {
    const lines = text([{ text: 'aaaaaaaaaaaaaaaaaaaa' }], 30)
    expect(lines.every((l) => l.length <= 6)).toBe(true)
    expect(lines.join('')).toBe('aaaaaaaaaaaaaaaaaaaa')
  })

  it('honours explicit newlines and indents', () => {
    const lines = breakLines([{ text: '一二\n三' }], opt(100, { indent: (n: number) => (n === 0 ? 20 : 0) }))
    expect(lines.length).toBe(2)
    expect(lines[0].atoms[0].x).toBe(20)
    expect(lines[0].last).toBe(true)
  })

  it('justifies all lines but the last', () => {
    const lines = breakLines([{ text: '一二三四五六七八' }], opt(32, { justify: true }))
    const first = lines[0]
    const lastAtom = first.atoms[first.atoms.length - 1]
    expect(lastAtom.x + lastAtom.w).toBeCloseTo(32)
    const end = lines[lines.length - 1]
    expect(end.width).toBeLessThan(32)
  })

  it('fills a line that starts with a quote mark like any other', () => {
    // the mark's blank half hangs out on the left, so the letters must still reach the right edge
    const [, l] = breakLines([{ text: '一二三四五六七八九十甲「乙丙丁戊己庚辛壬癸子丑寅卯辰」' }], opt(113, { justify: true }))
    expect(l.atoms[0].text).toBe('「')
    expect(l.atoms.at(-1)!.x + l.atoms.at(-1)!.w).toBeCloseTo(113)
  })

  it('leaves a line ragged rather than spreading its letters far apart', () => {
    const lines = breakLines([{ text: '一二三四五六七八' }], opt(38, { justify: true }))
    expect(lines[0].width).toBe(30)
  })

  it('keeps styled runs inside one Latin word together', () => {
    expect(text([{ text: 'Long', bold: true }, { text: 'card is' }], 45)).toEqual(['Longcard', 'is'])
  })
})

describe('marks that Chinese and English share', () => {
  it('leaves no hole in “don’t”', () => {
    const [l] = breakLines([{ text: 'I don’t “see” it' }], opt(500, square))
    expect(l.width).toBeCloseTo(13 * 5 + 2.8 + 5 + 5)
    expect(said([l])).toEqual(['I don’t “see” it'])
    // its ink is in the right half of the square
    expect(l.atoms.find((a) => a.text.startsWith('“'))!.shift).toBe(-0.5)
  })

  it('asks every quote for its own width', () => {
    // a font may have wide “ ” and leave ’ to another
    const only = { measure: { width: (t: string, f: string) => fakeMeasurer().width(t.replace(/[“”]/g, '一'), f) } }
    const [l] = breakLines([{ text: '“don’t”' }], opt(500, only))
    expect(l.width).toBeCloseTo(5 + 5 * 5 + 5)
  })

  it('does not lose a word that begins with a quote', () => {
    expect(text([{ text: '“Must” goes on the left' }], 60, square)).toEqual(['“Must” goes', 'on the left'])
    expect(text([{ text: 'rock ’n’ roll' }], 30, square)).toEqual(['rock', '’n’', 'roll'])
  })

  it('sets them close together in Chinese', () => {
    // 。 ” and ？ each give up their blank half
    const [l] = breakLines([{ text: '他说“好。”“真的？”' }], opt(500, square))
    expect(l.width).toBeCloseTo(110 - 15)
  })

  it('keeps —— and …… in one piece, also in a line that is spread', () => {
    const [l] = breakLines([{ text: '一二——三四五六七八九十甲乙' }], opt(105, { ...square, justify: true }))
    expect(l.atoms.map((a) => a.text)).toContain('——')
    expect(tokens('等等……他——我')).toEqual(['等', '等', '……', '他', '——', '我'])
  })

  it('never drops a dash that stands between spaces', () => {
    for (let w = 25; w < 90; w++) expect(text([{ text: 'one two — three four' }], w).join('').replace(/ /g, '')).toBe('onetwo—threefour')
  })
})

describe('long words', () => {
  it('breaks after a hyphen or a dash between letters', () => {
    expect(text([{ text: 'a well-known trick' }], 40)).toEqual(['a well-', 'known', 'trick'])
    expect(text([{ text: 'work not done—that is all' }], 70)).toEqual(['work not done—', 'that is all'])
  })

  it('but never inside GPT-4, 2020—2026 or e-mail', () => {
    for (const t of ['GPT-4', '2020—2026', 'e-mail']) expect(text([{ text: '一二三四' + t }], 55).join('/')).toContain(t)
  })

  it('breaks an address after its marks, and leaves no gap before it', () => {
    const lines = text([{ text: '更多例子见 https://www.example.com/articles/2026/business-english?lang=zh&page=2' }], 100)
    expect(lines[0]).toBe('更多例子见 https://')
    for (const l of lines.slice(0, -1)) expect(l).toMatch(/[/?&=_.@-]$/)
  })

  it('leaves the words of code whole', () => {
    const rows = codeLines('brew install --cask visual-studio-code', opt(150))
    expect(said(rows.map((r) => r.line))).toEqual(['brew install --cask', 'visual-studio-code'])
  })
})

describe('emoji', () => {
  it('are cells of their own', () => {
    expect(tokens('海🌊🌿👨‍👩‍👧🇨🇳🇯🇵1️⃣©Tom™')).toEqual(['海', '🌊', '🌿', '👨‍👩‍👧', '🇨🇳', '🇯🇵', '1️⃣', '©Tom™'])
    expect(text([{ text: '🌊🌿🚄🐚' }], 10)).toEqual(['🌊🌿', '🚄🐚'])
  })
})

describe('paragraphs', () => {
  const edge = (l: Line) => l.atoms.at(-1)!.x + l.atoms.at(-1)!.w

  it('lets the marks give a little before the letters are spread', () => {
    // six characters are 2 units too wide: the comma has a quarter em to spare
    const [l] = breakLines([{ text: '一二，三四五六七八九十甲乙' }], opt(58, { justify: true }))
    expect(said([l])).toEqual(['一二，三四五'])
    expect(edge(l)).toBeCloseTo(58)
  })

  it('gives a last character company', () => {
    const lines = text([{ text: '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子' }], 100, { justify: true })
    expect(lines.length).toBe(3)
    expect(lines[2].length).toBeGreaterThan(1)
  })

  it('looks ahead: a character more on the second line leaves no hole in it', () => {
    const t = 'D1 成都—康定，全程约 280km，走雅康高速 G4218，大约 4 小时。'
    expect(text([{ text: t }], 100, { justify: true })).toEqual(['D1 成都—康定，全程', '约 280km，走雅康高速', 'G4218，大约 4 小时。'])
  })

  it('loses nothing and stays inside, whatever the text and the measure', () => {
    const all = [
      '他说：“好。”——然后走了……没有再回来过。', '「『《一》』」（二）【三】', '北京 — 上海 — 广州', '“‘嵌套’的引号”和 “Let’s go”，都一样。', 'state-of-the-art，2020—2026',
      '🌊🌿 三天🇨🇳', '一\n\n二', '—', '”', ' ', '', 'a', 'Supercalifragilistic 很长', '价格 ￥100，合 $15。', ...TITLES.map(plain),
    ]
    for (const t of all)
      for (const em of [3, 5, 8, 11.3, 14, 19])
        for (const justify of [true, false]) {
          const lines = breakLines([{ text: t }], opt(em * 10, { ...square, justify }))
          expect(said(lines).join('').replace(/\s/g, '')).toBe(t.replace(/\s/g, ''))
          for (const l of lines) expect(l.width).toBeLessThanOrEqual(em * 10 + 0.02)
        }
  })
})

describe('breakBalanced', () => {
  it('evens out title lines', () => {
    expect(said(breakBalanced([{ text: '一二三四五六七' }], opt(60)))).toEqual(['一二三四', '五六七'])
  })
})

describe('finishing touches', () => {
  it('does not leave one character alone on the last line', () => {
    const lines = text([{ text: '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子' }], 100)
    expect(lines.length).toBe(3)
    expect(Array.from(lines[2]).length).toBeGreaterThan(1)
  })

  it('breaks a title after its punctuation instead of inside a word', () => {
    const lines = breakBalanced([{ text: '当城市开始收缩：我们该怎么办' }], opt(120)).map((l) => l.atoms.map((a) => a.text).join(''))
    expect(lines[0]).toBe('当城市开始收缩：')
  })
})

describe('titles', () => {
  const title = (t: string, em: number, runs: Run[] = [{ text: t }]) =>
    breakBalanced(runs, opt(em * 10)).map((l) => l.atoms.map((a) => a.text).join(''))

  it.each([
    ['新 Mac 到手，我会先做的 8 件事', 7, ['新 Mac 到手，', '我会先做的', '8 件事']],
    ['用 Claude Code 重构一个五年没有维护的老项目', 7, ['用 Claude Code', '重构一个五年', '没有维护的', '老项目']],
    ['为什么越来越多的年轻人开始逃离北上广深', 9, ['为什么越来越多的', '年轻人开始', '逃离北上广深']],
  ])('keeps words whole and breaks at pauses: %s', (t, em, want) => {
    expect(title(t, em)).toEqual(want)
  })

  it('never loses or adds a character, and never overflows', () => {
    const all = ['读完《人类简史》之后，我对“进步”这个词有了新的理解', '杭州周末两日游｜不赶路版本 🍵', 'How to write a great README in 10 minutes', '2025—2026 赛季总结', '一二三四五六七八九十甲乙']
    for (const t of all)
      for (let em = 3; em <= 14; em++) {
        const lines = breakBalanced([{ text: t }], opt(em * 10))
        // but for a bar between two parts, where the line ends in its place
        const plain = (x: string) => x.replace(/[ ｜]/g, '')
        expect(plain(lines.map((l) => l.atoms.map((a) => a.text).join('')).join(''))).toBe(plain(t))
        for (const l of lines) expect(l.width).toBeLessThanOrEqual(em * 10 + 0.01)
        expect(lines.map((l) => l.last)).toEqual(lines.map((_, i) => i === lines.length - 1))
      }
  })

  it.each([
    ['给新手的咖啡机选购建议', 7, ['给新手的', '咖啡机选购建议']],
    ['和楼下面馆老板聊了二十分钟', 8, ['和楼下面馆老板', '聊了二十分钟']],
    ['第一次一个人去看病', 7, ['第一次', '一个人去看病']],
    ['第一次一个人去看病', 4, ['第一次', '一个人', '去看病']],
    ['凌晨四点的菜市场', 7, ['凌晨四点的', '菜市场']],
    ['如何成为一个有趣的人', 7, ['如何成为', '一个有趣的人']],
    ['写给高一新生的信', 6, ['写给高一', '新生的信']],
    ['五月天演唱会抢票攻略', 8, ['五月天演唱会', '抢票攻略']],
    ['为什么你在家长会上不敢说话', 7, ['为什么', '你在家长会上', '不敢说话']],
    ['当代年轻人的内卷与躺平', 9, ['当代年轻人的', '内卷与躺平']],
    ['一个产品经理的自白', 6, ['一个', '产品经理的', '自白']],
    ['第一次见家长该带什么礼物', 7, ['第一次见家长', '该带什么礼物']],
    ['我最想再去一次的地方', 7, ['我最想', '再去一次的地方']],
    ['我们终将学会告别', 6, ['我们', '终将学会告别']],
    ['当城市开始收缩，我们该如何面对人口减少', 9, ['当城市开始收缩，', '我们该如何', '面对人口减少']],
  ])('does not cut a word the dictionary lacks, or a number from its counter: %s', (t, em, want) => {
    expect(title(t, em).join('/').replace(/\/$/, '')).toBe(want.join('/'))
  })

  it('keeps a word or two in quotes together', () => {
    for (let em = 6; em < 12; em++) expect(title('不要相信任何“稳赚不赔”的理财产品', em).join('/')).toContain('“稳赚不赔”')
  })

  it('does not go on for a word after a pause', () => {
    expect(title('那年夏天，我们都以为来日方长', 7)).toEqual(['那年夏天，', '我们都以为', '来日方长'])
  })

  it('ends its lines between phrases', () => {
    const wrong: string[] = []
    let many = 0
    for (const t of TITLES)
      for (let em = 7; em <= 12; em++) {
        const lines = title(plain(t), em)
        if (lines.length > 1) many++
        if (badEnds(t, lines).length) wrong.push(`${em}: ${lines.join(' / ')}`)
      }
    expect(wrong.length / many, wrong.join('\n')).toBeLessThan(0.06)
  })

  const sayNo = [...TITLES.map(plain), '年轻人开始不愿意结婚', '我从不后悔', '他还没到家', '千万别说这三句话', '从来没有人告诉我', '有些事未必要懂', '请勿打扰']
  const neverOpposite = (set: typeof breakBalanced) => {
    for (const t of sayNo) for (let em = 4; em <= 14; em++) for (const l of said(set([{ text: t }], opt(em * 10))).slice(0, -1)) expect(l).not.toMatch(/[不没别未勿莫沒別]$/)
  }

  it('never says the opposite', () => {
    neverOpposite(breakBalanced)
    // nor with 不要 or 没有, where the line has room for more
    expect(title('在日本坐电车，千万不要大声打电话', 8)).toEqual(['在日本坐电车，', '千万不要大声', '打电话'])
    expect(title('写作没有灵感怎么办', 5)).toEqual(['写作', '没有灵感', '怎么办'])
  })

  it('knows its rules in a browser that has no dictionary, too', async () => {
    vi.stubGlobal('Intl', {})
    vi.resetModules()
    const bare = await import('../linebreak')
    vi.unstubAllGlobals()
    neverOpposite(bare.breakBalanced)
    expect(said(bare.breakBalanced([{ text: '为什么越来越多的年轻人开始不愿意结婚' }], opt(80)))).toEqual(['为什么越来越多的', '年轻人开始', '不愿意结婚'])
  })

  it('keeps the small words of an English title with what they belong to', () => {
    expect(title('Field notes from a small-town bakery', 8)).toEqual(['Field notes from', 'a small-town', 'bakery'])
    expect(title('Field notes from a small-town bakery', 10)).toEqual(['Field notes from', 'a small-town bakery'])
    expect(title('A letter to my younger self', 9)).toEqual(['A letter to', 'my younger self'])
    expect(title('How to write a great README in 10 minutes', 6)).toEqual(['How to write', 'a great', 'README in', '10 minutes'])
  })

  it('leaves out a mark at a line end only if nothing else is lost', () => {
    expect(title('北京·上海·广州', 5).join('')).toBe('北京·上海·广州')
    expect(title('周末 · 上海两天一夜', 6)).toEqual(['周末', '上海两天一夜'])
  })

  it('lets the line end do the work of a bar between two parts', () => {
    expect(title('杭州周末两日游｜不赶路版本', 9)).toEqual(['杭州周末两日游', '不赶路版本'])
    expect(title('一个人的城市——上海十年', 8)).toEqual(['一个人的城市', '上海十年'])
    expect(title('杭州周末两日游｜不赶路版本', 20)).toEqual(['杭州周末两日游｜不赶路版本'])
  })

  it('does not split a book title or start a line with ｜', () => {
    expect(title('读完《人类简史》之后，我对“进步”这个词有了新的理解', 9).some((l) => l.includes('《') && !l.includes('》'))).toBe(false)
    expect(title('杭州周末两日游｜不赶路版本', 7).some((l) => l.startsWith('｜'))).toBe(false)
  })

  it('breaks the same whether or not part of the title is bold', () => {
    const t = '新 Mac 到手，我会先做的 8 件事'
    expect(title(t, 7, [{ text: '新 Mac 到手，我会' }, { text: '先做的 8 件', bold: true }, { text: '事' }] as Run[])).toEqual(title(t, 7))
  })
})
