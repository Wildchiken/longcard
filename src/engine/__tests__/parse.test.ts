import { parseImageRef } from '../imageref'
import { describe, expect, it } from 'vitest'
import { addBreak, removeBreak } from '../breaks'
import { docTitle, parseMarkdown, wordsOf } from '../parse'

describe('parseMarkdown', () => {
  it('reads headings, paragraphs and inline styles', () => {
    const b = parseMarkdown('# 标题\n\n这是**粗体**和*斜体*，还有==高亮==与`code`。')
    expect(b[0]).toMatchObject({ type: 'heading', level: 1 })
    const p = b[1]
    expect(p.type).toBe('paragraph')
    if (p.type !== 'paragraph') return
    expect(p.runs.find((r) => r.bold)?.text).toBe('粗体')
    expect(p.runs.find((r) => r.italic)?.text).toBe('斜体')
    expect(p.runs.find((r) => r.mark)?.text).toBe('高亮')
    expect(p.runs.find((r) => r.code)?.text).toBe('code')
  })

  it('keeps single newlines as line breaks', () => {
    const [p] = parseMarkdown('第一行\n第二行')
    expect(p.type === 'paragraph' && p.runs.some((r) => r.text === '\n')).toBe(true)
  })

  it('flattens lists with depth, order and tasks', () => {
    const b = parseMarkdown('1. 一\n2. 二\n   - 子项\n- [x] 完成\n- [ ] 未完成')
    const items = b.filter((x) => x.type === 'listItem')
    expect(items.map((x) => x.type === 'listItem' && [x.ordered, x.index, x.depth, x.task])).toEqual([
      [true, 1, 0, null],
      [true, 2, 0, null],
      [false, 1, 1, null],
      [false, 1, 0, true],
      [false, 2, 0, false],
    ])
  })

  it('marks quote depth, rules, code and page breaks', () => {
    const b = parseMarkdown('> 引用\n>> 更深\n\n---\n\n```\nx = 1\n```\n\n+++\n\n后面')
    expect(b[0]).toMatchObject({ type: 'paragraph', quote: 1 })
    expect(b[1]).toMatchObject({ type: 'paragraph', quote: 2 })
    expect(b.map((x) => x.type)).toEqual(['paragraph', 'paragraph', 'hr', 'code', 'pagebreak', 'paragraph'])
  })

  it('splits images out of paragraphs', () => {
    const b = parseMarkdown('前面 ![图](lc:abc) 后面')
    expect(b.map((x) => x.type)).toEqual(['paragraph', 'image', 'paragraph'])
    expect(b[1]).toMatchObject({ src: 'lc:abc' })
  })

  it('finds a title', () => {
    expect(docTitle('\n\n## **你好** 世界\n正文')).toBe('你好 世界')
  })
})

describe('pictures in a document', () => {
  it('reads size and caption, and survives damage', () => {
    expect(parseImageRef('lc:a1?w=50&c=%E5%9B%BE')).toEqual({ id: 'a1', size: 50, caption: '图' })
    expect(parseImageRef('lc:a1?w=9999&c=%E5')).toEqual({ id: 'a1' })
    expect(parseImageRef('https://a.com/1.jpg')).toBeNull()
  })

  it('does not name a document after its picture', () => {
    expect(docTitle('![](lc:a1?c=x)\n\n**重点：**第一句')).toBe('重点：第一句')
  })
})

describe('what people write that Markdown takes for marks', () => {
  const words = (md: string) => parseMarkdown(md).map(wordsOf)
  const marked = (md: string, mark: 'strike' | 'link' | 'italic') =>
    parseMarkdown(md).flatMap((b) => ('runs' in b ? b.runs.filter((r) => r[mark]).map((r) => r.text) : []))

  it('strikes out between ~~, not between ~', () => {
    const s = '人均100~150元，排队30~40分钟，到断桥~人少好拍照'
    expect(words(s)).toEqual([s])
    expect(marked(s, 'strike')).toEqual([])
    expect(marked('~~删掉~~的，~~删：~~字', 'strike')).toEqual(['删掉', '删：'])
  })

  it('ends an address where Chinese begins', () => {
    expect(marked('请打开官网https://example.com/apply，填写后提交。先到先得。', 'link')).toEqual(['https://example.com/apply'])
    expect(marked('见（https://a.com/x_(y)）和 www.b.com.', 'link')).toEqual(['https://a.com/x_(y)', 'www.b.com'])
    expect(marked('写信到 me@example.com', 'link')).toEqual(['me@example.com'])
    // as the editor stores it
    expect(marked('https://a.com/x\\_y\\_z', 'link')).toEqual(['https://a.com/x_y_z'])
  })

  it('and where bold words, code or a link begin', () => {
    for (const next of ['**now**', '`now`', '~~now~~', '==now==', '==https://b.com?y=2==', '[now](https://b.com)', '[\\[1\\]](https://b.com)'])
      expect(marked('https://a.com/x?y=1' + next, 'link')[0]).toBe('https://a.com/x?y=1')
    // two signs of its own are not a mark
    expect(marked('https://a.com/x?sig=abc== 有效', 'link')).toEqual(['https://a.com/x?sig=abc=='])
    expect(marked('https://a.com/x?a=MzA4==&b=ZGVm==&c=1', 'link')).toEqual(['https://a.com/x?a=MzA4==&b=ZGVm==&c=1'])
    expect(words('https://a.com/\\`x\\*\\*y')).toEqual(['https://a.com/`x**y'])
  })

  it('takes four spaces for an indent, and ``` for code', () => {
    expect(parseMarkdown('    根据安排，通知如下：\n\n\t祝好！').map((b) => b.type)).toEqual(['paragraph', 'paragraph'])
    expect(words('    根据安排，通知如下：')).toEqual(['根据安排，通知如下：'])
    expect(parseMarkdown('```\n    x\n```')[0]).toMatchObject({ type: 'code', text: '    x' })
  })

  it('makes a heading of a short line above ---, not of a paragraph', () => {
    const types = (md: string) => parseMarkdown(md).map((b) => b.type)
    expect(types('一行字\n---\n下一段')).toEqual(['heading', 'paragraph'])
    expect(types('这一段已经写完了。\n---\n下一段')).toEqual(['paragraph', 'hr', 'paragraph'])
    expect(types('这一段很长很长很长很长很长很长很长很长很长很长很长很长很长很长没有写完\n---')).toEqual(['paragraph', 'hr'])
  })

  it('keeps tags it does not know, and the words between those it cannot draw', () => {
    expect(words('写成 List<String> 或 Map<K, V>，爱你<3')).toEqual(['写成 List<String> 或 Map<K, V>，爱你<3'])
    expect(words('<T extends Block> 是泛型')).toEqual(['<T extends Block> 是泛型'])
    expect(words('<div align="center">\n<b>居中</b>的话\n</div>\n\n后面').join()).toContain('居中的话')
    expect(words('一<br>二&nbsp;三&#39;')).toEqual(["一\n二 三'"])
  })

  it('draws <b> and <mark> as the editor shows them', () => {
    const [b] = parseMarkdown('价格<b>重要</b>，<mark>看</mark>这里')
    expect('runs' in b && b.runs).toEqual([{ text: '价格' }, { text: '重要', bold: true }, { text: '，' }, { text: '看', mark: true }, { text: '这里' }].map((r) => expect.objectContaining(r)))
    expect('runs' in b && !b.runs[2].bold && !b.runs[4].mark).toBe(true)
  })
  it('keeps the references nobody links to', () => {
    const s = '记忆[1]，注意力[2]。\n\n[1]: https://example.com/a\n\n[^2]: 出处在这里'
    expect(words(s)).toEqual(['记忆[1]，注意力[2]。', '[1]: https://example.com/a', '[^2]: 出处在这里'])
    expect(marked('看[这里][a]。\n\n[a]: https://example.com', 'link')).toEqual(['这里'])
  })

  it('evens out ### and ####, and leaves ## and ### as they are', () => {
    const levels = (md: string) => parseMarkdown(md).map((b) => b.type === 'heading' && b.level)
    expect(levels('### 一\n\n#### 甲\n\n### 二')).toEqual([2, 3, 2])
    expect(levels('# 题\n\n## 一\n\n### 甲')).toEqual([1, 2, 3])
  })

  it('keeps the parts of a list item in their order', () => {
    const shape = (md: string) => parseMarkdown(md).map((b) => b.type + ':' + wordsOf(b))
    expect(shape('1. 甲\n   - 子\n\n   后面的话\n2. 乙')).toEqual(['listItem:甲', 'listItem:子', 'paragraph:后面的话', 'listItem:乙'])
    expect(shape('1. 安装\n   ```\n   npm i\n   ```\n2. 打开')).toEqual(['listItem:安装', 'code:npm i', 'listItem:打开'])
  })

  it('reads a word with escapes in it as one run', () => {
    const [b] = parseMarkdown('用 snake\\_case 写')
    expect('runs' in b && b.runs.map((r) => r.text)).toEqual(['用 snake_case 写'])
  })

  it('repairs numbers an earlier version escaped the wrong way', () => {
    expect(words('## \\1. 背景\n\n\\2. 目标\n\n> \\3) 完')).toEqual(['1. 背景', '2. 目标', '3) 完'])
    expect(parseMarkdown('\\2. 目标')[0].type).toBe('paragraph')
    // and a card break still finds its place in such a text
    const s = '## \\1. 背景\n\n正文'
    expect(removeBreak(addBreak(s, '1'), '1')).toBe('## 1. 背景\n\n正文')
  })
})
