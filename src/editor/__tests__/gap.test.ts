import { afterEach, describe, expect, it } from 'vitest'
import { blockOfPhoto, cutAtCaret, END, gapAtCaret, insertAt, type Gap } from '../gap'
import { domToMd, mdToHtml } from '../md'
import { settle } from '../settle'

/** A page with the caret at |. */
function page(md: string) {
  const root = document.createElement('div')
  root.className = 'rich'
  root.innerHTML = mdToHtml(md)
  document.body.append(root)
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    const i = n.data.indexOf('|')
    if (i < 0) continue
    n.data = n.data.slice(0, i) + n.data.slice(i + 1)
    getSelection()!.collapse(n, i)
  }
  return root
}
const photo = (id = 'new') => {
  const p = document.createElement('p')
  p.innerHTML = `<img data-lc="${id}" alt="">`
  return p
}
const put = (md: string, where: (root: HTMLElement) => Gap = gapAtCaret, what = [photo()]) => {
  const root = page(md)
  insertAt(root, where(root), what)
  settle(root)
  return domToMd(root).trim()
}

afterEach(() => (document.body.innerHTML = ''))

describe('a photograph', () => {
  it('goes behind the paragraph the caret is in, never into it', () => {
    expect(put('我们走|了很久，终于到了。\n\n后来')).toBe('我们走了很久，终于到了。\n\n![](lc:new)\n\n后来')
    expect(put('我们到了|。')).toBe('我们到了。\n\n![](lc:new)')
  })

  it('goes before it when the caret is at its beginning', () => {
    expect(put('前\n\n|后')).toBe('前\n\n![](lc:new)\n\n后')
  })

  it('opens a list, which counts on behind it', () => {
    expect(put('1. 一\n2. 二|\n3. 三')).toBe('1. 一\n2. 二\n\n![](lc:new)\n\n3. 三')
    expect(put('1. 一\n   - 甲|\n   - 乙\n2. 二')).toBe('1. 一\n   - 甲\n\n![](lc:new)\n\n- 乙\n\n2. 二')
  })

  it('takes the items inside an item along', () => {
    expect(put('- 一|\n   - 甲\n- 二')).toBe('- 一\n   - 甲\n\n![](lc:new)\n\n- 二')
  })

  it('opens a quote', () => {
    expect(put('> 一|\n>\n> 二')).toBe('> 一\n\n![](lc:new)\n\n> 二')
    expect(put('> 一\n>\n> 二|')).toBe('> 一\n>\n> 二\n\n![](lc:new)')
  })

  it('goes behind a table, and to the end when there is no caret', () => {
    expect(put('| 甲 | 乙 |\n| --- | --- |\n| 一| | 二 |\n\n后', (root) => {
      getSelection()!.collapse(root.querySelector('td')!.firstChild, 1)
      return gapAtCaret(root)
    })).toContain('|\n\n![](lc:new)\n\n后')
    expect(put('一\n\n二', () => END)).toBe('一\n\n二\n\n![](lc:new)')
  })

  it('takes the place of an empty line, and leaves a line to write on below', () => {
    const root = page('一')
    const p = document.createElement('p')
    p.innerHTML = '<br>'
    root.append(p)
    getSelection()!.collapse(p, 0)
    insertAt(root, gapAtCaret(root), [photo('a'), photo('b')])
    settle(root)
    expect(Array.from(root.children, (x) => x.querySelector('img')?.dataset.lc ?? x.textContent)).toEqual(['一', 'a', 'b', ''])
  })

  it('is moved without the paragraph it stood in', () => {
    const root = page('![](lc:x)\n\n一\n\n二')
    const p = blockOfPhoto(root.querySelector('img')!)
    p.remove()
    insertAt(root, { line: root.children[1] as HTMLElement, after: true }, [p])
    settle(root)
    expect(domToMd(root).trim()).toBe('一\n\n二\n\n![](lc:x)')
    // out of a paragraph that has words as well
    const mixed = page('甲![](lc:y)乙')
    const own = blockOfPhoto(mixed.querySelector('img')!)
    expect(mixed.textContent).toBe('甲乙')
    expect(own.querySelector('img')!.dataset.lc).toBe('y')
  })
})

describe('a divider', () => {
  const hr = () => [document.createElement('hr')]
  it('cuts a paragraph where the caret is', () => {
    expect(put('一二|三四', cutAtCaret, hr())).toBe('一二\n\n---\n\n三四')
    expect(put('> 一二|三四', cutAtCaret, hr())).toBe('> 一二\n\n---\n\n> 三四')
  })
  it('but not in front of a full stop, nor a heading', () => {
    expect(put('一二|。', cutAtCaret, hr())).toBe('一二。\n\n---')
    expect(put('## 一|二\n\n三', cutAtCaret, hr())).toBe('## 一二\n\n---\n\n三')
  })
})

describe('after a change', () => {
  it('loose words get a paragraph, and joined lines lose their looks', () => {
    const root = document.createElement('div')
    root.innerHTML = 'a<b>b</b><p>c<span style="font-size: 27px; font-weight: 700">d</span></p>e'
    settle(root)
    expect(root.innerHTML).toBe('<p>a<b>b</b></p><p>cd</p><p>e</p>')
  })
  it('an empty page has a line', () => {
    const root = document.createElement('div')
    settle(root)
    expect(root.innerHTML).toBe('<p><br></p>')
  })
})
