import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../../engine/parse'
import { domToMd, mdToHtml, pastedHtml, pastedText } from '../md'

const box = (html: string) => Object.assign(document.createElement('div'), { innerHTML: html })
const trip = (md: string) => domToMd(box(mdToHtml(md)))
const paste = (html: string) => domToMd(box(pastedHtml(html)!.html))
/** a table of the picture as rows of words */
const cells = (md: string) =>
  parseMarkdown(md, true).flatMap((b) => (b.type === 'table' ? [[b.head, ...b.rows].map((r) => r.map((c) => c.map((x) => x.text).join('')))] : []))

const TABLE = '| 型号 | 价格 | 续航 |\n| :--- | ---: | :---: |\n| A | 899 | 30h |\n| B | 1299 |  |'

describe('a table in the editor', () => {
  it('stays a table, with its sides, when the text around it is changed', () => {
    const el = box(mdToHtml(`先看表：\n\n${TABLE}\n\n再看细节。`))
    expect(el.querySelectorAll('tr')).toHaveLength(3)
    el.lastElementChild!.append('好')
    expect(domToMd(el)).toBe(`先看表：\n\n${TABLE}\n\n再看细节。好`)
  })

  it('writes back what was typed into a cell', () => {
    const el = box(mdToHtml(TABLE))
    const [name, price] = Array.from(el.querySelectorAll('td'))
    name.innerHTML = 'A|B<br><b>新</b> 1*2<br>'
    price.innerHTML = '<div>899</div><div>元</div>'
    const md = domToMd(el)
    expect(md).toContain('| A\\|B<br>**新** 1\\*2 | 899<br>元 | 30h |')
    expect(cells(md)[0][1]).toEqual(['A|B\n新 1*2', '899\n元', '30h'])
    expect(trip(md)).toBe(md)
  })

  it('keeps a | in code, and code in a cell', () => {
    const md = '| 命令 | 用处 |\n| --- | --- |\n| `a \\| b` | 管道 |'
    expect(cells(md)[0][1]).toEqual(['a | b', '管道'])
    expect(trip(md)).toBe(md)
  })

  it('gives every empty cell a place for the caret', () => {
    const el = box(mdToHtml('| a |  |\n|---|---|\n|  | b |'))
    expect(Array.from(el.querySelectorAll('th,td'), (c) => c.innerHTML)).toEqual(['a', '<br>', '<br>', 'b'])
    expect(domToMd(el)).toBe('| a |  |\n| --- | --- |\n|  | b |')
  })

  it('is gone when nothing is left in it', () => {
    expect(domToMd(box('<table><tbody><tr><td><br></td><td><br></td></tr></tbody></table><p>后</p>'))).toBe('后')
  })

  it.each(['> | a | b |\n> | --- | --- |\n> | 1 | 2 |', '- 一\n\n   | a | b |\n   | --- | --- |\n   | 1 | 2 |\n- 二'])('can stand in a quote or an item', (md) => {
    expect(cells(md)).toEqual([[['a', 'b'], ['1', '2']]])
    expect(trip(md)).toBe(md)
  })
})

describe('pasting a table', () => {
  it('keeps one from a web page or a sheet', () => {
    const sheet = '<table border=0><colgroup><col span=3></colgroup><tr><td colspan=3>一季度</td></tr><tr><td rowspan=2>华东</td><td>收入</td><td align=right>8126</td></tr><tr><td>支出</td><td align=right>5320</td></tr></table>'
    expect(paste(sheet)).toBe('| 一季度 |  |  |\n| --- | --- | ---: |\n| 华东 | 收入 | 8126 |\n|  | 支出 | 5320 |')
    expect(paste('<table><tr><th><p>角色</p></th><th><p>要做的</p></th></tr><tr><td><p>设计</p></td><td><ul><li>首页</li><li>详情</li></ul></td></tr></table>')).toBe(
      '| 角色 | 要做的 |\n| --- | --- |\n| 设计 | 首页<br>详情 |',
    )
  })

  it('writes its caption above it', () => {
    expect(paste('<p>见下。</p><table><caption>销量</caption><tr><th>型号</th><th>台</th></tr><tr><td>A</td><td>12</td></tr></table>')).toBe('见下。\n\n## 销量\n\n| 型号 | 台 |\n| --- | --- |\n| A | 12 |')
  })

  it('takes one apart that only holds the page', () => {
    expect(paste('<table width="600"><tr><td><h2>通知</h2><p>第一段。</p></td><td><p>旁边</p></td></tr><tr><td><table><tr><td>里面。</td></tr></table></td></tr></table>')).toBe('## 通知\n\n第一段。\n\n旁边\n\n里面。')
  })

  it('reads rows of tabs, but no list or indent with a tab', () => {
    expect(pastedText('月份\t收入\n1月\t8126\n2月\t9034\n\n以上。')).toBe('| 月份 | 收入 |\n| --- | --- |\n| 1月 | 8126 |\n| 2月 | 9034 |\n\n以上。')
    expect(pastedText('1.\t苹果\n2.\t梨')).toBe('1. 苹果\n2. 梨')
    expect(pastedText('\t天亮了，街上没有人，只有扫地的声音。\n\t他推开门，往左边看了一眼，又往右边看。')).toBe('天亮了，街上没有人，只有扫地的声音。\n\n他推开门，往左边看了一眼，又往右边看。')
  })
})
