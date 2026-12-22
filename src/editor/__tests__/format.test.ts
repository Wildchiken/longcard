import { afterEach, describe, expect, it } from 'vitest'
import { indent, leaveQuote, liftOut, linesOf, setBlock, stateAt, toggleInline, toggleList, toggleQuote, typedMarks } from '../format'
import { domToMd, mdToHtml } from '../md'

/** A page with « and » (or one |) where the selection is. */
function page(md: string) {
  const root = document.createElement('div')
  root.className = 'rich'
  root.innerHTML = mdToHtml(md)
  document.body.append(root)
  const at: [Node, number][] = []
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null)
    for (let i; (i = n.data.search(/[«»|]/)) >= 0; ) {
      n.data = n.data.slice(0, i) + n.data.slice(i + 1)
      at.push([n, i])
    }
  const [a, b = a] = at
  if (a) getSelection()!.setBaseAndExtent(...a, ...b)
  return root
}
const chosen = () => getSelection()!.getRangeAt(0).toString()

afterEach(() => (document.body.innerHTML = ''))

describe('several paragraphs at once', () => {
  const three = '早饭要«吃好\n\n午饭要吃饱\n\n晚饭»要吃少'

  it.each([
    ['a heading', (r: HTMLElement) => setBlock(r, 'H2'), '## 早饭要吃好\n\n## 午饭要吃饱\n\n## 晚饭要吃少'],
    ['a list', (r: HTMLElement) => toggleList(r, 'UL'), '- 早饭要吃好\n- 午饭要吃饱\n- 晚饭要吃少'],
    ['numbers', (r: HTMLElement) => toggleList(r, 'OL'), '1. 早饭要吃好\n2. 午饭要吃饱\n3. 晚饭要吃少'],
    ['to-dos', (r: HTMLElement) => toggleList(r, 'TASK'), '- [ ] 早饭要吃好\n- [ ] 午饭要吃饱\n- [ ] 晚饭要吃少'],
    ['a quote', (r: HTMLElement) => toggleQuote(r), '> 早饭要吃好\n>\n> 午饭要吃饱\n>\n> 晚饭要吃少'],
    ['a highlight', (r: HTMLElement) => toggleInline(r, 'mark'), '早饭要==吃好==\n\n==午饭要吃饱==\n\n==晚饭==要吃少'],
    ['bold', (r: HTMLElement) => toggleInline(r, 'b'), '早饭要**吃好**\n\n**午饭要吃饱**\n\n**晚饭**要吃少'],
  ])('become %s, each for itself, and go back', (_, f, md) => {
    const root = page(three)
    f(root)
    expect(domToMd(root)).toBe(md)
    expect(chosen()).toBe('吃好午饭要吃饱晚饭')
    f === undefined || (md.startsWith('##') ? setBlock(root, 'P') : f(root))
    expect(domToMd(root)).toBe('早饭要吃好\n\n午饭要吃饱\n\n晚饭要吃少')
    expect(chosen()).toBe('吃好午饭要吃饱晚饭')
  })

  it('does not count a line that is only touched at its edge', () => {
    const root = page('一\n\n二\n\n三')
    const [a, b, c] = Array.from(root.children)
    getSelection()!.setBaseAndExtent(b.firstChild!, 0, c, 0)
    expect(linesOf(root)).toEqual([b])
    getSelection()!.setBaseAndExtent(a.firstChild!, 1, b.firstChild!, 1)
    expect(linesOf(root)).toEqual([b])
  })
})

describe('a heading', () => {
  it('takes a line out of its list and out of a quote', () => {
    const list = page('1. 一\n2. |二\n3. 三')
    setBlock(list, 'H2')
    expect(domToMd(list)).toBe('1. 一\n\n## 二\n\n1. 三')
    const quote = page('> 一\n>\n> |二\n>\n> 三')
    setBlock(quote, 'H2')
    expect(domToMd(quote)).toBe('> 一\n\n## 二\n\n> 三')
  })

  it('can be words from the middle of a paragraph', () => {
    const root = page('降临。«二如果我是一个人类。»，我会怎样。')
    expect(liftOut(root, 'H2')).toBe(true)
    expect(domToMd(root)).toBe('降临。\n\n## 二、如果我是一个人类\n\n我会怎样。')
    expect(liftOut(page('«整段»'), 'H2')).toBe(false)
  })
})

describe('lists', () => {
  it('count on when an item in the middle becomes a paragraph', () => {
    const root = page('5. 一\n6. |二\n7. 三')
    toggleList(root, 'OL')
    expect(domToMd(root)).toBe('5. 一\n\n二\n\n6. 三')
    const first = page('5. |一\n6. 二')
    toggleList(first, 'OL')
    expect(domToMd(first)).toBe('一\n\n5. 二')
  })

  it('take in a paragraph beside them', () => {
    const below = page('1. 一\n2. 二\n\n|三')
    toggleList(below, 'OL')
    expect(domToMd(below)).toBe('1. 一\n2. 二\n3. 三')
    const above = page('|一\n\n1. 二\n2. 三')
    toggleList(above, 'OL')
    expect(domToMd(above)).toBe('1. 一\n2. 二\n3. 三')
  })

  it('change their kind item by item', () => {
    const root = page('- 一\n- |二\n- 三')
    toggleList(root, 'TASK')
    expect(domToMd(root)).toBe('- 一\n- [ ] 二\n- 三')
    toggleList(root, 'TASK')
    expect(domToMd(root)).toBe('- 一\n\n二\n\n- 三')
  })

  it('go in and out by one step, and take their own lists along', () => {
    const root = page('- 一\n- |二\n   - 三\n- 四')
    indent(root, 1)
    expect(domToMd(root)).toBe('- 一\n   - 二\n      - 三\n- 四')
    indent(root, 1)
    expect(domToMd(root)).toBe('- 一\n   - 二\n      - 三\n- 四')
    indent(root, -1)
    expect(domToMd(root)).toBe('- 一\n- 二\n   - 三\n- 四')
    indent(root, -1)
    expect(domToMd(root)).toBe('- 一\n- 二\n   - 三\n- 四')
    const first = page('- |一\n- 二')
    indent(first, 1)
    expect(domToMd(first)).toBe('- 一\n- 二')
  })

  it('take the kind of the list an item comes out to', () => {
    const root = page('1. 一\n   - |二\n2. 三')
    indent(root, -1)
    expect(domToMd(root)).toBe('1. 一\n2. 二\n3. 三')
  })

  it('leave photographs alone', () => {
    const root = page('«一\n\n![](lc:abc)\n\n二»')
    toggleList(root, 'UL')
    expect(domToMd(root)).toBe('- 一\n\n![](lc:abc)\n\n- 二')
  })
})

describe('quotes', () => {
  it('join the ones beside them, and make body text of a heading', () => {
    const root = page('> 一\n\n## |二\n\n> 三')
    toggleQuote(root)
    expect(domToMd(root)).toBe('> 一\n>\n> 二\n>\n> 三')
    expect(root.children).toHaveLength(1)
  })

  it('are left with Enter on an empty line', () => {
    const root = page('> 一\n\n后')
    const p = document.createElement('p')
    p.innerHTML = '<br>'
    root.firstElementChild!.append(p)
    getSelection()!.collapse(p, 0)
    expect(leaveQuote(root)).toBe(true)
    expect(p.parentElement).toBe(root)
    expect(Array.from(root.children, (x) => x.tagName)).toEqual(['BLOCKQUOTE', 'P', 'P'])
    expect(leaveQuote(root)).toBe(false)
  })
})

describe('a highlight', () => {
  it('comes off the words that are chosen only, and leaves bold alone', () => {
    const root = page('前==一**二«三»四**五==后')
    toggleInline(root, 'mark')
    expect(domToMd(root)).toBe('前==一**二**==**三**==**四**五==后')
    expect(chosen()).toBe('三')
    toggleInline(root, 'mark')
    expect(root.textContent).toBe('前一二三四五后')
    expect(chosen()).toBe('三')
  })

  it('goes as a whole when the caret is in it', () => {
    const root = page('前==一|二==后')
    expect(toggleInline(root, 'mark')).toBe(true)
    expect(domToMd(root)).toBe('前一二后')
    expect(toggleInline(root, 'mark')).toBe(false)
  })

  it('grows over what is highlighted already', () => {
    const root = page('«前==一二==后»')
    toggleInline(root, 'mark')
    expect(domToMd(root)).toBe('==前一二后==')
  })

  it('works in the cells of a table', () => {
    const root = page('| 甲 | 乙 |\n| --- | --- |\n| «一 | 二» |')
    toggleInline(root, 'mark')
    expect(domToMd(root)).toBe('| 甲 | 乙 |\n| --- | --- |\n| ==一== | ==二== |')
  })
})

describe('marks typed at the beginning of a line', () => {
  it.each([
    ['##|', '## 字'],
    ['>|', '> 字'],
    ['-|', '- 字'],
    ['3.|', '3. 字'],
    ['[]|', '- [ ] 字'],
    ['[x]|', '- [x] 字'],
  ])('%s', (typed, md) => {
    const root = page('前\n\n占位')
    const p = root.lastElementChild!
    p.textContent = typed.slice(0, -1) + '字'
    getSelection()!.collapse(p.firstChild, typed.length - 1)
    expect(typedMarks(root)).toBe(true)
    expect(domToMd(root)).toBe('前\n\n' + md)
  })

  it('makes a to-do of an item, and nothing of ordinary words', () => {
    const root = page('- 占位')
    const li = root.querySelector('li')!
    li.textContent = '[ ]'
    getSelection()!.collapse(li.firstChild, 3)
    expect(typedMarks(root)).toBe(true)
    expect(li.isConnected ? li.dataset.task : root.querySelector('li')!.dataset.task).toBe(' ')
    expect(typedMarks(page('你好|'))).toBe(false)
  })
})

it('tells the buttons what the caret is in', () => {
  expect(stateAt(page('## |一'))).toMatchObject({ block: 'H2', first: true, list: null, quote: false })
  expect(stateAt(page('一\n\n> - [ ] ==二|=='))).toMatchObject({ block: 'P', first: false, list: 'TASK', quote: true, mark: true })
})
