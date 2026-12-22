import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../parse'
import { autoHeadings, markOf } from '../structure'
import { tidyBlocks } from '../tidy'

const shape = (md: string) =>
  autoHeadings(tidyBlocks(parseMarkdown(md))).map((b) => {
    const text = 'runs' in b ? b.runs.map((r) => r.text).join('') : ''
    if (b.type === 'heading') return `h${b.level}:${text}`
    if (b.type === 'listItem') return `${'>'.repeat(b.depth)}${b.task === null ? (b.ordered ? b.index : '•') : b.task ? 'x' : 'o'} ${text}`
    return b.type === 'paragraph' ? `p:${text.slice(0, 6)}` : b.type
  })

describe('autoHeadings', () => {
  it('turns 一、二、 on their own lines into headings', () => {
    expect(shape('开头一段。\n\n一、为什么要早起\n\n正文正文。\n\n二、怎么开始\n\n正文正文。')).toEqual([
      'p:开头一段。',
      'h2:一、为什么要早起',
      'p:正文正文。',
      'h2:二、怎么开始',
      'p:正文正文。',
    ])
  })

  it('splits a short first clause off the body, with the mark that ends it', () => {
    expect(shape('一、拥有身体。这是最容易低估的事。\n\n二、保留欲望：这是我的担忧。')).toEqual([
      'h2:一、拥有身体。',
      'p:这是最容易低',
      'h2:二、保留欲望：',
      'p:这是我的担忧',
    ])
  })

  it('does not cut a time or an address in two', () => {
    expect(shape('一、本周五9:00至17:00停水，请储水。\n\n二、停水期间请关好水龙头。')).toEqual(['p:一、本周五9', 'p:二、停水期间'])
    expect(shape('一、时间：周五9:00\n\n二、报名：https://example.com 填表，截止周四。')).toEqual(['h2:一、时间：周五9:00', 'h2:二、报名：', 'p:https:'])
  })

  it('does not take the parts of a sentence for headings', () => {
    expect(shape('一、请携带身份证；\n\n二、集合时间：早上七点；\n\n三、山上冷，请带外套。')).toEqual(['p:一、请携带身', 'p:二、集合时间', 'p:三、山上冷，'])
  })

  it('leaves the clauses of a law whole', () => {
    expect(shape('第一章 总则\n\n第一条 为了保护劳动者的合法权益，制定本法。\n\n第二条 甲方应当按时付款。乙方应当开具发票。')).toEqual(['p:第一章 总则', 'p:第一条 为了', 'p:第二条 甲方'])
    // but its name is a heading
    expect(shape('第一条 合同期限。本合同自2027年起生效。\n\n第二条 工作内容。乙方担任工程师。')).toEqual(['h2:第一条 合同期限。', 'p:本合同自20', 'h2:第二条 工作内容。', 'p:乙方担任工程'])
  })

  it('takes a heading line followed by the body on the next line', () => {
    expect(shape('一、身体\n站在海边吹风。\n\n二、欲望\n保留无聊的时间。')).toEqual(['h2:一、身体', 'p:站在海边吹风', 'h2:二、欲望', 'p:保留无聊的时'])
  })

  it('nests （一） under 一、', () => {
    expect(shape('一、大标题\n\n（一）小标题\n\n正文。\n\n（二）另一个\n\n正文。\n\n二、第二部分\n\n正文。')).toEqual([
      'h2:一、大标题',
      'h3:（一）小标题',
      'p:正文。',
      'h3:（二）另一个',
      'p:正文。',
      'h2:二、第二部分',
      'p:正文。',
    ])
  })

  it('reads 第一章 and numbers', () => {
    expect(shape('第一章 出发\n\n正文。\n\n第二章 到达\n\n正文。')).toEqual(['h2:第一章 出发', 'p:正文。', 'h2:第二章 到达', 'p:正文。'])
    expect(shape('1、准备\n\n正文。\n\n2、出发\n\n正文。')).toEqual(['h2:1、准备', 'p:正文。', 'h2:2、出发', 'p:正文。'])
  })

  it('takes numbers with nothing under them for a list', () => {
    expect(shape('1、鸡蛋\n\n2、牛奶\n\n3、面包')).toEqual(['1 鸡蛋', '2 牛奶', '3 面包'])
    expect(shape('1、时间：周六上午九点\n\n2、地点：西湖\n\n3、费用：每人 50 元')).toEqual(['1 时间：周六上午九点', '2 地点：西湖', '3 费用：每人 50 元'])
    // sentences are not headings, whatever number stands before them
    const say = ['甲方应当在合同签订后 3 日内支付定金。逾期未付的，乙方有权解除合同。', '乙方应当按时交付。因乙方原因延期的，每日支付违约金。']
    expect(shape(`（1）${say[0]}\n\n（2）${say[1]}`)).toEqual([`1 ${say[0]}`, `2 ${say[1]}`])
    expect(shape('①面粉\n\n②鸡蛋')).toEqual(['1 面粉', '2 鸡蛋'])
    expect(shape('•苹果\n\n•梨\n\n□身份证\n\n☑充电器')).toEqual(['• 苹果', '• 梨', 'o 身份证', 'x 充电器'])
  })

  it('puts the lists of a list inside it', () => {
    expect(shape('1、准备\n\n（1）面粉\n\n（2）鸡蛋\n\n2、搅拌\n\n3、烤')).toEqual(['1 准备', '>1 面粉', '>2 鸡蛋', '2 搅拌', '3 烤'])
    expect(shape('• 甲\n\n• 乙\n\n一、标题\n\n1、丙\n\n2、丁\n\n二、标题\n\n正文。')).toEqual(['• 甲', '• 乙', 'h2:一、标题', '1 丙', '2 丁', 'h2:二、标题', 'p:正文。'])
  })

  it('keeps a card break where it was when paragraphs become items', () => {
    const at = autoHeadings(parseMarkdown('开头。\n\n1、鸡蛋\n\n2、牛奶', true)).map((b) => b.at)
    expect(at).toEqual(['0', '1', '2'])
  })

  it('does not take a number for a mark when it counts on', () => {
    expect(shape('一、二年级的孩子不留作业。\n\n二、三年级的孩子不超过半小时。')).toEqual(['p:一、二年级的', 'p:二、三年级的'])
    for (const s of ['1、2号楼停水', '08:30 起床', '2026. 12. 22', '-5℃', '12.22', '1 杯水', '——外婆', '--- ']) expect([s, markOf(s)]).toEqual([s, null])
  })

  it('knows the marks people use', () => {
    const kinds = ['第三章 雨夜', 'Day 1 抵达', 'Step 2：注水', '一、甲', '（二）乙', '(3) 丙', '4) 丁', '5.戊', '６'].map((s) => markOf(s)?.n ?? null)
    expect(kinds).toEqual([3, 1, 2, 1, 2, 3, 4, 5, null])
    expect(['①甲', '⑵乙', '❸丙', '4️⃣丁', '05 戊', '🔟癸', '十二、己'].map((s) => markOf(s)?.n)).toEqual([1, 2, 3, 4, 5, 10, 12])
    // 10 goes on after 09, and 2.1 is what 1.1 and 1.2 are
    const ten = Array.from({ length: 10 }, (_, i) => `${String(i + 1).padStart(2, '0')} 第${'甲乙丙丁戊己庚辛壬癸'[i]}`)
    expect(shape(ten.join('\n\n')).at(-1)).toBe('10 第癸')
    expect(shape('1.1 甲\n\n正文\n\n1.2 乙\n\n正文\n\n2.1 丙\n\n正文').filter((x) => x[0] === 'h')).toEqual(['h2:1.1 甲', 'h2:1.2 乙', 'h2:2.1 丙'])
    expect(['•甲', '· 乙', '- 丙', '-丁', '■ 戊', 'o\tE'].map((s) => markOf(s)?.n)).toEqual([0, 0, 0, 0, 0, 0])
    expect(['步骤1：甲', '方法二 乙', '§ 3 C', '议题四', '问题三个', 'over'].map((s) => markOf(s)?.n)).toEqual([1, 2, 3, 4, undefined, undefined])
  })

  it('evens out the levels that were typed', () => {
    expect(shape('开头。\n\n### 一\n\n正文\n\n### 二\n\n正文')).toEqual(['p:开头。', 'h2:一', 'p:正文', 'h2:二', 'p:正文'])
    // exports use # for everything
    expect(shape('# 复盘\n\n# 1. 背景\n\n三月。\n\n# 2. 结果\n\n六月。')).toEqual(['h1:复盘', 'h2:1. 背景', 'p:三月。', 'h2:2. 结果', 'p:六月。'])
    expect(shape('# 一、甲\n\n正文\n\n## 小\n\n正文\n\n# 二、乙\n\n正文')).toEqual(['h2:一、甲', 'p:正文', 'h3:小', 'p:正文', 'h2:二、乙', 'p:正文'])
    expect(shape('# 题\n\n## 做法\n\n1、磨豆\n\n要细。\n\n2、注水\n\n要慢。')).toEqual(['h1:题', 'h2:做法', 'h3:1、磨豆', 'p:要细。', 'h3:2、注水', 'p:要慢。'])
  })

  it('leaves single numbers and long sentences alone', () => {
    // only one
    expect(shape('一、只有这一条\n\n正文。')).toEqual(['p:一、只有这一', 'p:正文。'])
    // not counting up
    expect(shape('三、甲\n\n正文。\n\n一、乙\n\n正文。')[0]).toBe('p:三、甲')
    // the number starts a long sentence, not a heading
    const long = '一、我们在讨论这个问题的时候往往忽略了一个非常重要的前提就是所有人都默认会一直增长下去'
    expect(shape(`${long}\n\n正文。\n\n二、另一个同样很长很长很长很长很长很长很长很长很长很长很长很长很长的句子\n\n正文。`)[0]).toBe('p:一、我们在讨')
  })
})
