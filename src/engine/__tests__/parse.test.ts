import { parseImageRef } from '../imageref'
import { describe, expect, it } from 'vitest'
import { docTitle, parseMarkdown } from '../parse'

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
