import { describe, expect, it } from 'vitest'
import { toBlocks } from '../../engine/render'
import { domToMd, isMarkdown, mdToHtml, pastedHtml, pastedText } from '../md'

// Texts as they come out of a phone, and the documents they mean.
const READ: Record<string, [string, string]> = {
  'numbered tips without a space': [
    '新手做饭必备的5个技巧\n1.热锅凉油：先把锅烧热，再放油。\n2.肉丝要上浆：一点盐，一点淀粉。',
    '# 新手做饭必备的5个技巧\n\n1. 热锅凉油：先把锅烧热，再放油。\n2. 肉丝要上浆：一点盐，一点淀粉。',
  ],
  'minutes from Word': [
    '部门周例会纪要\n时间：12月22日\n地点：3楼会议室\n一、上周工作回顾\n•完成首页改版\n•修复登录问题\n二、本周重点\n1、上线支付\n2、整理文档',
    '# 部门周例会纪要\n\n时间：12月22日\n地点：3楼会议室\n\n## 一、上周工作回顾\n\n- 完成首页改版\n- 修复登录问题\n\n## 二、本周重点\n\n1. 上线支付\n2. 整理文档',
  ],
  'chapters, and headings under them': [
    '一、准备\n（一）材料\n面粉和水，一比二。\n（二）工具\n一只大碗，一双筷子。\n二、开始\n把水慢慢倒进去。',
    '## 一、准备\n\n### （一）材料\n\n面粉和水，一比二。\n\n### （二）工具\n\n一只大碗，一双筷子。\n\n## 二、开始\n\n把水慢慢倒进去。',
  ],
  'a poem with its poet': [
    '静夜思\n李白\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。',
    '# 静夜思\n\n李白\n\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。',
  ],
  'rings, brackets and emoji for numbers': ['①甲乙\n②丙丁\n\n（1）子丑\n（2）寅卯\n\n1️⃣早睡\n2️⃣早起', '1. 甲乙\n2. 丙丁\n\n1) 子丑\n2) 寅卯\n\n1. 早睡\n2. 早起'],
  'boxes to tick': ['出差行李清单\n□身份证\n□充电器\n☑电脑', '# 出差行李清单\n\n- [ ] 身份证\n- [ ] 充电器\n- [x] 电脑'],
  'a list in a list': ['要带的\n1. 证件\n  • 身份证\n  • 驾照\n2. 衣服', '# 要带的\n\n1. 证件\n   - 身份证\n   - 驾照\n2. 衣服'],
  'labels of one kind': [
    '杭州两日游\n📍Day1 西湖\n上午去断桥，人少好拍照。\n📍Day2 灵隐\n早点去，香火很旺。',
    '# 杭州两日游\n\n## 📍Day1 西湖\n\n上午去断桥，人少好拍照。\n\n## 📍Day2 灵隐\n\n早点去，香火很旺。',
  ],
  'labels above lists': [
    '番茄炒蛋\n用料\n番茄 2个\n鸡蛋 3个\n盐 少许\n做法\n1. 番茄切块。\n2. 鸡蛋打散。',
    '# 番茄炒蛋\n\n## 用料\n\n番茄 2个\n鸡蛋 3个\n盐 少许\n\n## 做法\n\n1. 番茄切块。\n2. 鸡蛋打散。',
  ],
  'a few words above each paragraph': [
    '为什么我不建议你裸辞\n\n存款花得很快\n房租、社保、吃饭，每个月固定支出至少五千块。\n\n找工作很慢\n我投了一百多份简历，拿到面试的不到十个。',
    '# 为什么我不建议你裸辞\n\n## 存款花得很快\n\n房租、社保、吃饭，每个月固定支出至少五千块。\n\n## 找工作很慢\n\n我投了一百多份简历，拿到面试的不到十个。',
  ],
  'a timetable is not a list': ['周末作息\n7:30 起床\n8:00 早饭\n9:00 出门', '# 周末作息\n\n7:30 起床\n8:00 早饭\n9:00 出门'],
  'numbers that are part of the words': ['第一讲 入门\n1.1 环境\n1.2 语法\n第二讲 进阶\n2.1 并发', '## 第一讲 入门\n\n1.1 环境\n1.2 语法\n\n## 第二讲 进阶\n\n2.1 并发'],
  'a letter has no title': ['亲爱的妈妈：\n您好！\n这个月工作很忙，周末大概回不去了，您别等我吃饭。\n女儿', '亲爱的妈妈：\n\n您好！\n\n这个月工作很忙，周末大概回不去了，您别等我吃饭。\n\n女儿'],
  'people talking have none either': ['小林：到了吗\n老周：刚出地铁\n小林：我在门口', '小林：到了吗\n老周：刚出地铁\n小林：我在门口'],
  'a sheet': ['价目表\t\t\n型号\t价格\t续航\nA|1\t899\t30h\nB\t\t40h', '# 价目表\n\n| 型号 | 价格 | 续航 |\n| --- | --- | --- |\n| A\\|1 | 899 | 30h |\n| B |  | 40h |'],
  'dividers and page breaks': ['第一段文字。\n——————\n第二段文字。\n+++\n第三段文字。', '第一段文字。\n\n---\n\n第二段文字。\n\n+++\n\n第三段文字。'],
  'indents of the writer': ['　　天刚亮，街上没有人，只有扫地的声音。\n　　他推开门，往左边看了一眼，又往右边看了一眼。', '天刚亮，街上没有人，只有扫地的声音。\n\n他推开门，往左边看了一眼，又往右边看了一眼。'],
  'signs that Markdown would take': [
    '用 List<String> 存，乘法写 3*4*5。\n路径是 C:\\Users\\me，变量叫 __init__。\n[1]: https://example.com\n---\n人均100~150元，排队30~40分钟',
    '用 List\\<String> 存，乘法写 3\\*4\\*5。\n\n路径是 C:\\\\Users\\\\me，变量叫 \\_\\_init\\_\\_。\n\n\\[1\\]: https://example.com\n\n---\n\n人均100\\~150元，排队30\\~40分钟',
  ],
  'Markdown keeps its meaning': ['# 说明\n## 安装\n要用的\n1. 甲\n2. 乙\n\n**重点**和`code`\n\n| a | b |\n|---|---|\n| 1 | 2 |', '# 说明\n\n## 安装\n\n要用的\n\n1. 甲\n2. 乙\n\n**重点**和`code`\n\n| a | b |\n| --- | --- |\n| 1 | 2 |'],
  'an answer with Markdown and other marks': ['**结论**：可以。\n一、价格\n• 便宜\n• 稳定\n二、服务\n• 快', '**结论**：可以。\n\n## 一、价格\n\n- 便宜\n- 稳定\n\n## 二、服务\n\n- 快'],
  'a reply under a quoted line': ['> 今天开会吗\n改到周四了', '> 今天开会吗\n\n改到周四了'],
}

const html = (md: string) => {
  const box = document.createElement('div')
  box.innerHTML = mdToHtml(md)
  return box
}
/** Marks that a list, a divider or a sheet draws in its own way; in Markdown, its signs too. */
const MARKS = /^[ \u3000]*(?:[•□☑]|\d+[.、]|（\d+）|[①②]|\d\ufe0f\u20e3|[-—]{3,}$|\+{3}$)/gm
const SIGNS = /^(?:> |#+ |[-|]+$)|[*`|]/gm
/** What of a text cannot be found in its picture, in the order it was written. */
function lost(text: string) {
  const drawn = toBlocks(pastedText(text, true))
    .map((b) => ('runs' in b ? b.runs : b.type === 'table' ? [b.head, ...b.rows].flat(2) : []).map((r) => r.text).join(''))
    .join('')
  let at = 0
  return Array.from(text.replace(MARKS, '').replace(isMarkdown(text) ? SIGNS : '', '').replace(/\s/g, '')).filter((c) => {
    const found = drawn.indexOf(c, at)
    if (found >= 0) at = found + c.length
    return found < 0
  })
}

describe('pasting plain text', () => {
  it.each(Object.keys(READ))('reads %s', (name) => {
    const [text, md] = READ[name]
    expect(pastedText(text, true)).toBe(md)
  })

  it.each(Object.keys(READ))('loses nothing of %s', (name) => {
    expect(lost(READ[name][0])).toEqual([])
  })

  it.each(Object.keys(READ))('shows and stores the same: %s', (name) => {
    const md = pastedText(READ[name][0], true)
    expect(domToMd(html(md))).toBe(md)
  })

  it('guesses a title on an empty page only', () => {
    const text = '周末清单\n\n1、买菜\n2、洗车'
    expect(pastedText(text, true)).toBe('# 周末清单\n\n1. 买菜\n2. 洗车')
    expect(pastedText(text)).toBe('## 周末清单\n\n1. 买菜\n2. 洗车')
  })
})

describe('pasting formatted text that is only bold', () => {
  const md = (h: string) => domToMd(html(domToMd(Object.assign(document.createElement('div'), { innerHTML: pastedHtml(h, '', true)!.html }))))

  it('takes bold lines above paragraphs for headings', () => {
    expect(md('<p>天冷了，羊肉汤开始排队。</p><p><strong>01 汤要白</strong></p><p>大火冲开。</p><p><strong>02 肉要薄</strong></p><p>入口才嫩。</p>')).toBe(
      '天冷了，羊肉汤开始排队。\n\n## 01 汤要白\n\n大火冲开。\n\n## 02 肉要薄\n\n入口才嫩。',
    )
  })

  it('but not bold sentences', () => {
    const p = '<p>先说。</p><p><b>这件事很重要，请认真听。</b></p><p>后面。</p><p><b>这件事也重要，不要忘记。</b></p><p>完了。</p>'
    expect(md(p)).toBe('先说。\n\n**这件事很重要，请认真听。**\n\n后面。\n\n**这件事也重要，不要忘记。**\n\n完了。')
  })

  it('reads numbers and dots typed into paragraphs', () => {
    expect(md('<p><b>周末要买的</b></p><p>1. 鸡蛋</p><p>2. 牛奶</p>')).toBe('# 周末要买的\n\n1. 鸡蛋\n2. 牛奶')
  })
})
