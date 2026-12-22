import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../../engine/parse'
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

/** What the picture would draw. */
const drawn = (md: string) => parseMarkdown(md, true).map((b) => ('runs' in b ? { ...b } : b))

describe('a text that nobody changed', () => {
  // documents the editor writes: they come back letter for letter
  it.each([
    '## 1. 背景\n\n1\\. 不是列表\n\n2026\\. 12. 22 晴',
    '## - 减号和 #号\n\n# C \\#',
    '甲\n\\---\n乙\n\\| --- |',
    '- 1\\. 甲\n- \\# 乙\n- \\- 丙',
    '1. 安装\n   ```\n   npm i\n     -D\n   ```\n2. 打开',
    '1. 甲\n   - 子\n\n   后面还有一行\n2. 乙\n   > 引用',
    '9. 九\n   - 子\n10. 十\n    - 子',
    '1. 甲\n2. 乙\n\n1) 又一\n2) 又二\n\n1. 再一',
    '- - 一\n   - 二',
    '````\n```\nx\n```\n````\n\n用 ``a`b`` 和 `` ` ``',
    '![图](https://example.com/a_\\(1\\).png)',
    'https://example.com/a_b_c，后面',
    '用 List\\<String> 和 a\\&lt;b、\\&copy;',
    '3\\*4\\*5、my\\_name、100\\~150、a\\=\\=b、\\[1\\]',
    '```\n+++\n```\n\n+++\n\n后面',
    '- **快** **稳**\n- [一](https://a.com) [二](https://b.com)\n- `a` ==b==',
    '- 一\n- \\---\n- 三',
    '2. 甲\n\n   3. 乙\n   4. 丙',
  ])('%j is stored as it was', (md) => {
    expect(domToMd(Object.assign(document.createElement('div'), { innerHTML: mdToHtml(md) }))).toBe(md.replace('\\(1\\)', '%281%29'))
  })

  // others are written another way, once, and mean the same
  it.each([
    '1. 一\n\n   第二段\n\n2. 二',
    '- 一\n    - 二\n        - 三\n            - 四',
    '#### 甲\n\n文。\n\n##### 乙\n\n文。\n\n#### 丙',
    '一行字\n===\n下一段',
    '~~~js\nlet a = `x`\n~~~',
    '甲<br>乙，List<String>，<b>重要</b>',
    '    缩进四格的段落',
    '| a | b\n|--|--\n| 1 | 2<br>3',
  ])('%j looks the same after an edit', (md) => {
    const once = roundTrip(md)
    expect(drawn(once)).toEqual(drawn(md))
    expect(roundTrip(once)).toBe(once)
  })

  // what a page or the toolbar can put side by side, and Markdown cannot say as it is
  it.each([
    ['<b>甲</b><b>：乙</b>', '**甲：乙**'],
    ['<i>一</i><i>二</i> <s>三</s><s>四</s>', '*一二* ~~三四~~'],
    ['<code>a</code><code>b</code>', '`ab`'],
    ['<span><b>甲</b></span><b>乙</b>', '**甲乙**'],
    ['<i>注：</i><b>重点</b>', '注：**重点**'],
    ['<b>甲<i>（乙）</i>丙</b>', '**甲*（乙）*丙**'],
    ['https://a.com/x<i>now</i>', 'https://a.com/xnow'],
    ['<i>see</i> <b>this</b>', '*see* **this**'],
  ])('%s shows no marks', (html, md) => {
    const box = Object.assign(document.createElement('div'), { innerHTML: `<p>${html}</p>` })
    expect(domToMd(box)).toBe(md)
    expect(drawn(md).map((b) => ('runs' in b ? b.runs.map((r) => r.text).join('') : ''))).toEqual([box.textContent])
    // reading it does not change what is on the page
    expect(box.innerHTML).toBe(`<p>${html}</p>`)
  })

  it('mends the marks an older version wrote', () => {
    expect(roundTrip('## \\1. 背景\n\n\\2) 目标')).toBe('## 1. 背景\n\n2\\) 目标')
  })
})
