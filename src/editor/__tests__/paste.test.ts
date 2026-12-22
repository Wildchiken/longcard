import { describe, expect, it } from 'vitest'
import { domToMd, mdToHtml, pastedHtml } from '../md'

const md = (html: string, plain = '') => {
  const r = pastedHtml(html, plain)
  if (!r) return null
  const box = document.createElement('div')
  box.innerHTML = r.html
  return domToMd(box)
}

describe('pasting formatted text', () => {
  it('keeps headings, bold, links, quotes and lists', () => {
    expect(
      md('<h2>小标题一</h2>\n<p>正文里有<b>加粗</b>和<a href="https://example.com">链接</a>。</p>\n<blockquote><p>引用</p></blockquote>\n<ul>\n<li>第一条</li>\n<li><p>第二条</p></li>\n</ul><ol><li>甲</li></ol>'),
    ).toBe('## 小标题一\n\n正文里有**加粗**和[链接](https://example.com)。\n\n> 引用\n\n- 第一条\n- 第二条\n\n1. 甲')
  })

  it('does not take the page background for a highlight', () => {
    const s = 'background-color: rgb(255, 255, 255); font-weight: 400'
    expect(md(`<p style="${s}">普通<span style="${s}">文字</span><strong>重点</strong></p>`)).toBe('普通文字**重点**')
    expect(md('<p>一<span style="background-color:#fff3a0">二</span>三</p>')).toBe('一==二==三')
  })

  it('reads bold set by style, once', () => {
    expect(md('<p><span style="font-weight:700"><strong>重点</strong></span>后面</p>')).toBe('**重点**后面')
    expect(md('<p><b>甲</b><b>乙</b>丙</p>')).toBe('**甲乙**丙')
    expect(md('<h2><strong>标题</strong></h2><p>文</p>')).toBe('## 标题\n\n文')
  })

  it('unwraps the bold tag around a Google document', () => {
    expect(md('<b style="font-weight:normal" id="docs-internal-guid-1"><p><span style="font-weight:400">一</span></p><h1><span>二</span></h1></b>')).toBe('一\n\n# 二')
  })

  it('turns Word list paragraphs into a list', () => {
    const li = (m: string, t: string) => `<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>${m}<span>&nbsp;&nbsp;</span></span>${t}</p>`
    expect(md(li('·', '苹果') + li('·', '梨') + '<p>完</p>' + li('1.', '先') + li('2.', '后'))).toBe('- 苹果\n- 梨\n\n完\n\n1. 先\n2. 后')
  })

  it('keeps a table', () => {
    expect(md('<table><tr><th>名</th><th>价</th></tr><tr><td>面</td><td>12</td></tr></table>')).toBe('| 名 | 价 |\n| --- | --- |\n| 面 | 12 |')
  })

  it('takes the code of a code block, not what the page writes beside it', () => {
    expect(md('<p>先装：</p><pre><div>bash<button>复制</button></div><code>npm i\nnpm run dev\n</code></pre>')).toBe('先装：\n\n```\nnpm i\nnpm run dev\n```')
    expect(md('<ol><li>安装<pre><code>npm i\n  -D</code></pre></li><li>打开</li></ol>')).toBe('1. 安装\n   ```\n   npm i\n     -D\n   ```\n2. 打开')
  })

  it('reads the source of a page that is one text file', () => {
    expect(pastedHtml('<pre style="white-space: pre-wrap">周末清单\n一、买菜</pre>', '周末清单\n一、买菜')).toBeNull()
  })

  it('ends a line where the page does', () => {
    expect(md('<dl><dt>光圈</dt><dd>控制进光。</dd></dl><p class="MsoTitle"><b>周报</b></p><p>完成<b>三</b>件。</p>')).toBe('光圈\n\n控制进光。\n\n# 周报\n\n完成**三**件。')
  })

  it('finds a list that Google Docs puts beside its item', () => {
    expect(md('<ul><li>一</li><ul><li>甲</li></ul><li>二</li></ul>')).toBe('- 一\n   - 甲\n- 二')
  })

  it('evens out the levels of headings', () => {
    expect(md('<h3>一</h3><p>文。</p><h4>甲</h4><p>文。</p><h3>二</h3><p>文。</p>')).toBe('## 一\n\n文。\n\n### 甲\n\n文。\n\n## 二\n\n文。')
  })

  it('joins source line breaks and drops indents', () => {
    expect(md('<p>&nbsp;&nbsp;&nbsp;&nbsp;　　一段被\n   折行的<b>中文</b></p>')).toBe('一段被折行的**中文**')
  })

  it('counts pictures it cannot bring, keeps those it can', () => {
    const r = pastedHtml('<p>前</p><img src="https://a.com/1.jpg"><img src="data:image/png;base64,AAAA"><img width="1" src="https://a.com/t.gif"><p>后</p>')!
    expect(r.lost).toBe(1)
    expect(r.images).toHaveLength(1)
    expect(r.html).toContain('data-lc="paste-0"')
  })

  it('leaves plain text and Markdown source to the plain route', () => {
    expect(pastedHtml('<div><span style="color:#111">只是文字</span></div>', '只是文字')).toBeNull()
    expect(pastedHtml('<div style="white-space:pre"><div><span style="font-weight:bold"># 标题</span></div></div>', '# 标题')).toBeNull()
    expect(pastedHtml('<img src="https://a.com/1.jpg">')).toBeNull()
  })

  it('puts a few words into the line', () => {
    expect(pastedHtml('<span>这是<strong>重点</strong></span>')!.html).toBe('这是<strong>重点</strong>')
  })

  it('never lets scripts through', () => {
    const r = pastedHtml('<p onclick="x()">一<b>二</b><script>alert(1)</script><a href="javascript:alert(1)">三</a><img src=x onerror=alert(1)></p>')!
    expect(r.html).not.toMatch(/script|onclick|onerror/)
  })
})

describe('marks next to Chinese punctuation', () => {
  it.each(['**重点：**正文', '前面**“引用”**后面', '==**重点：**==正文', '~~删：~~字', '*（注）*后', '**甲==乙==丙**'])('%s survives', (s) => {
    const html = mdToHtml(s)
    expect(html.replace(/<[^>]+>/g, '')).not.toMatch(/[*=~]/)
    const box = document.createElement('div')
    box.innerHTML = html
    expect(domToMd(box)).toBe(s)
  })

  it('keeps picture size and caption', () => {
    const s = '![](lc:abc?w=50&c=%E5%9B%BE%28%E4%B8%80%29%2A)'
    const box = document.createElement('div')
    box.innerHTML = mdToHtml(s)
    expect(box.querySelector('img')!.dataset.cap).toBe('图(一)*')
    expect(domToMd(box)).toBe(s)
  })
})
