import { describe, expect, it } from 'vitest'
import { domToMd, mdToHtml, pastedText } from '../md'

const roundTrip = (md: string) => {
  const box = document.createElement('div')
  box.innerHTML = mdToHtml(md)
  return domToMd(box)
}

describe('editor markdown', () => {
  it('shows structure without marks and reads it back', () => {
    const md = '# 标题\n\n第一段**加粗**和==高亮==。\n\n## 小标题\n\n> 引用一句\n\n- 一\n- 二\n\n1. 甲\n2. 乙\n\n---\n\n+++\n\n![](lc:abc123)'
    expect(roundTrip(md)).toBe(md)
  })

  it('renders headings and highlights as elements', () => {
    const html = mdToHtml('## 小标题\n\n有==重点==')
    expect(html).toContain('<h2>小标题</h2>')
    expect(html).toContain('<mark>重点</mark>')
    expect(html).not.toContain('==')
  })

  it('keeps line breaks inside a paragraph', () => {
    expect(roundTrip('床前明月光\n疑是地上霜')).toBe('床前明月光\n疑是地上霜')
  })

  it('escapes typed characters that would become marks', () => {
    const box = document.createElement('div')
    box.innerHTML = '<p># 不是标题，2*3=6，a==b</p>'
    const md = domToMd(box)
    expect(roundTrip(md)).toBe(md)
    expect(mdToHtml(md)).not.toContain('<h1>')
    expect(mdToHtml(md)).not.toContain('<em>')
    expect(mdToHtml(md)).not.toContain('<mark>')
  })

  it('reads browser formatting (b tags, background spans)', () => {
    const box = document.createElement('div')
    box.innerHTML = '<div>一<b>二</b><span style="background-color: rgb(255, 230, 0);">三</span></div><h3>四</h3>'
    expect(domToMd(box)).toBe('一**二**==三==\n\n### 四')
  })

  it('splits pasted articles into paragraphs, keeps verse', () => {
    const long = '这是一段很长很长的文字，用来测试从网页或者聊天里粘贴过来以后，会不会被拆成独立的段落，而不是连在一起。'
    expect(pastedText(`${long}\n${long}`)).toBe(`${long}\n\n${long}`)
    expect(pastedText('床前明月光\n疑是地上霜')).toBe('床前明月光\n疑是地上霜')
  })
})
