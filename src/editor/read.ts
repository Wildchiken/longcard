import { depthsOf, ems, FACT, findMarks, isTitle, markOf, nest, oneOfMany, SAYS, STAMP, titleLike, type Line as Read, type Mark } from '../engine/structure'

// Text from a phone, Word or a chat has a title, sections and lists like any
// other, but nothing that says so: only short lines, numbers that count up,
// dots. This reads it line by line, as a person would, and builds the headings,
// lists and tables it means, for the editor to show. No word is added or left
// out; only the marks of a list go, because a list draws its own.

export interface Line extends Read {
  el: HTMLElement
  /** a line of a poem */
  verse?: boolean
}

const make = (tag: string, words = '') => Object.assign(document.createElement(tag), { textContent: words })
/** ## and ###, typed as such */
const isTyped = (l: Line) => /^H[23]$/.test(l.el.tagName)
const isFixed = (l: Line) => !l.text

// ── lines ──────────────────────────────────────────────────────

const RULE = /^[-—–=_*─━~](?: ?[-—–=_*─━~]){2,}$/

const cellsOf = (row = '') => (row.includes('\t') ? row.split('\t') : row.trim().split(/ {2,}|\u3000+/)).map((c) => c.trim())

/** A sheet copied as text: the same number of tabs, line after line. Or of wide blanks, if there are more of both. */
function sheetAt(rows: string[], from: number): number {
  const tabs = rows[from].includes('\t')
  const many = cellsOf(rows[from]).length
  let to = from
  while (many > (tabs ? 1 : 2) && rows[to]?.includes('\t') === tabs && cellsOf(rows[to]).length === many) to++
  // "1.⇥苹果" is a list, and an empty first column an indent
  const marks = rows.slice(from, to).every((r) => ((a) => !a || markOf(a + ' x')?.len === a.length + 1)(cellsOf(r)[0]))
  return to - from > (tabs ? 1 : 2) && !marks ? to - from : 0
}

function sheet(rows: string[]): HTMLElement {
  const table = make('table')
  rows.forEach((r, i) => {
    const tr = make('tr')
    tr.append(...cellsOf(r).map((c) => make(i ? 'td' : 'th', c)))
    table.append(tr)
  })
  return table
}

const words = 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null
/** Do two lines meet in the middle of a sentence: before a small letter, or inside a word? */
const isCut = (a: string, b: string) => /^[a-z]/.test(b) || (/[\u4e00-\u9fff]$/.test(a) && (words?.segment(a + b).containing(a.length)?.index ?? a.length) < a.length)

/**
 * A text out of a PDF or a mail is cut into lines of one width, wherever the
 * next word had no room. Put its paragraphs together again, but only on good
 * evidence: lines that are as wide by chance would run into each other.
 */
function unwrap(rows: string[]): string[] {
  const lines = rows.map((r) => r.trimEnd())
  const wide = lines.map(ems)
  // one or two may be wider: an address does not break
  const width = [...wide].sort((a, b) => b - a)[2] ?? 0
  const next = (i: number) => lines[i + 1]?.trimStart() ?? ''
  const said = lines.map(isSaid)
  const full = lines.map((l, i) => {
    if (width < 20 || !l || !next(i) || l.includes('\t') || markOf(next(i)) || (said[i] && SAYS.test(next(i)))) return false
    const word = /^[!-~]+/.exec(next(i))
    return word ? wide[i] + ems(word[0]) > width * 0.85 && wide[i] < width + 6 : Math.abs(wide[i] - width) < 2
  })
  const count = (test: (i: number) => boolean) => lines.filter((_, i) => test(i)).length
  const cut = count((i) => full[i] && !said[i])
  const sure =
    cut > 2 &&
    count((i) => full[i] && !said[i] && isCut(lines[i], next(i))) * 5 >= cut &&
    // hardly a line ends for another reason, or a paragraph without a full stop
    count((i) => !!lines[i] && !!next(i) && !full[i] && !said[i]) * 3 <= cut &&
    count((i) => full[i - 1] && !full[i] && !said[i]) * 3 <= count((i) => full[i - 1] && !full[i])
  if (!sure) return rows
  const out: string[] = []
  lines.forEach((l, i) => {
    if (!full[i - 1]) return void out.push(l)
    const before = out.pop()!
    const spaced = /[!-~]$/.test(before) && /^\s*[!-~]/.test(l) && !/\w-$/.test(before)
    out.push(before + (spaced ? ' ' : '') + l.trimStart())
  })
  return out
}

/** Text without any formatting. */
export function plainLines(text: string): Line[] {
  const out: Line[] = []
  const rows = unwrap(text.split('\n'))
  let gap = true
  const add = (el: HTMLElement, words = '', indent = 0) => {
    out.push({ el, text: words, gap, indent })
    gap = false
  }
  for (let i = 0; i < rows.length; i++) {
    const words = rows[i].trim()
    const many = sheetAt(rows, i)
    if (many) {
      const block = rows.slice(i, i + many)
      // "销售表" alone in the first row is the name of the sheet
      if (many > 2 && cellsOf(block[0]).filter(Boolean).length === 1) add(make('p', words), cellsOf(block.shift()).join(''))
      add(sheet(block))
      i += many - 1
    } else if (!words) gap = true
    else if (words === '+++' || RULE.test(words)) {
      const hr = make('hr')
      if (words === '+++') hr.dataset.break = '1'
      add(hr)
    }
    else add(make('p', words), words, /^\s*/.exec(rows[i])![0].replace(/\t/g, '    ').replace(/\u3000/g, '  ').length)
  }
  return out
}

/** The lines of formatted text: paragraphs come apart at their line breaks. */
export function linesOf(root: Element): Line[] {
  const out: Line[] = []
  for (const el of Array.from(root.children) as HTMLElement[]) {
    if (el.tagName !== 'P') {
      out.push({ el, text: '', gap: true, indent: 0 })
      continue
    }
    const parts = [make('p')]
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeName === 'BR') parts.push(make('p'))
      else parts[parts.length - 1].append(n)
    }
    parts.forEach((p, i) => out.push({ el: p, text: p.textContent!.trim(), gap: !i, indent: 0 }))
  }
  return out
}

// ── headings without a mark ────────────────────────────────────

const EMOJI = /^(?!\d)\p{Extended_Pictographic}/u
const BOOK = /^《[^》]+》[^，。！？；：:,]{0,12}$/
/** What the lines of a column have in common: 7:30 起床, ¥12 核桃面包, 地点：3楼, 番茄 2个, 《晴天》周杰伦, [新增] 横排, Summer / 久石让, apple 苹果, 📍 河边 */
const KINDS = [/^(?:[¥￥$€] ?)?[\d½¼¾⅓⅔]/, SAYS, /\d(?! ?[ap]m$)\s*\S{0,3}$/i, /\d ?[ap]m$/i, BOOK, /^(?:\[[^\]]+\]|【[^】]+】)./, /\S (?:[/|–—-]|\.{3,}) ?\S/, /^[a-z][a-z.' -]* [\u4e00-\u9fff]|^[\u4e00-\u9fff]+ [a-z]/i, EMOJI]
/** which of these a line shows, bit by bit; a sentence is none of them */
const rowOf = (s: string) => (/[。；;]$/.test(s) || (/[a-z]\.$/i.test(s) && !SAYS.test(s)) ? 0 : KINDS.reduce((bits, kind, i) => bits | (kind.test(s) ? 1 << i : 0), 0))
const isFact = (s: string) => FACT.test(SAYS.exec(s)?.[1] ?? '')
/** ends as a sentence does */
const isSaid = (s: string) => /[。！？!?…；;：:.][”"’」』）)]*$/.test(s)
/** nothing in it says that it goes on, that somebody says it, or that it is the row of a sheet or a command */
const isLabel = (l: Line, s = l.text) =>
  !l.as &&
  !isFixed(l) &&
  (ems(s) > 1 || /^(?![完终好嗯哦对是行啊哈赞])[\u4e00-\u9fff]$/.test(s)) &&
  ems(s) <= 20 &&
  !/[。，,；;：:、….!！—~～]$|[。！？；].|\||^(?:https?:|www\.|[#@—“"「])|(?:(?<![小学传])说|[说喊问笑]道|[了着和与在])$|\S(?:\t| {3,}| --?(?=[a-z]))\S/.test(s) &&
  !SAYS.test(s) &&
  !STAMP.test(s)
const isBold = (l: Line) => !!l.text && Array.from(l.el.querySelectorAll('strong')).map((b) => b.textContent).join('').trim() === l.text
const BRACKETS = /^(?:【[^】]+】[^，。！？；]{0,14}|\[[^\]]+\]|([—=~·☆★])\1*\s*\S.*\S\s*\1+)$/
/** the parts of a song */
const PART = /^[（([<]?(?:重复)?(?:前奏|主歌|副歌|间奏|桥段|尾奏|verse|pre-?chorus|chorus|bridge|intro|outro|hook)[^。，]{0,6}$/i
/** words that name a part of a day, a meal, a recipe, an article wherever they stand alone */
const USUAL = new RegExp(
  '^(?:清晨|早[上晨餐]|[上中下]午|傍晚|晚[上餐]|午餐|[冷凉热荤素]菜|冷盘|汤羹?|主食|点心|甜[品点]|饮[料品]|酒水|小吃|材料|[用配调]料|食材|准备|做法|步骤|小?贴士|注意|优点|缺点|背景|原因|影响|结论' +
    '|morning|afternoon|evening|breakfast|lunch|dinner|starters|mains|sides|desserts?|drinks|ingredients|method|instructions|directions|steps|notes|tips)[：:]?$',
  'i',
)
/** the parts of a list of changes */
const CHANGE = /^(?:added|changed|fixed|removed|deprecated|security|improved|new|新增|新功能|修复|优化|调整|改进|移除)$/i
const PRICED = /^[^\s\d]{1,10}\s*(?:[¥￥$€]\s?\d+(?:\.\d+)?|\d+(?:\.\d+)?\s?元)(?:\/\S{1,2})?$/
/** "周一" and "周二", "3月" and "4月" are the same thing counted, and so are A. and B., 小点 ¥16 and 大点 ¥28, 1.8.0 and 1.7.2（旧版） */
const shapeOf = (s: string) => s.replace(PRICED, '¥0').replace(/^\[?v?\d+(?:\.\d+){2,}.*/i, '0.0.0').replace(/^[a-z](?=[.．、)）])/i, '0').replace(/(?<=周|星期|礼拜)[一二三四五六日天末]/g, '0').replace(/[一二三四五六七八九十]+|\d+/g, '0')
/** a price, a telephone number, a time; but v2.1.0 and 12月 can be headings */
const isAmount = (s: string) => (/^\D{0,2}\d[\d.,:]*\s*\D{0,2}$/.test(s) && !/[年月日号周楼]|^v|^\d+\.\d+\.\d+$/i.test(s)) || /^[\s()+-]*(?:\d[\s()+-]*){10,}$|^[\d\s./-]+:\d\d(?::\d\d)?$/.test(s)
/** 周一, 12/24, Monday: a day begins, with or without its name */
const DAY = /^(?:(?:周|星期|礼拜)[一二三四五六日天末]|\d{1,2}(?:月\d{1,2}[日号]?|\/\d{1,2})|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?=[\s：:、至到~–—-]|$)/i
const isLatin = (s: string) => /[a-z]/i.test(s) && !/[\u4e00-\u9fff]/.test(s)
/** 1月1日 闭馆 / Jan 1, closed: the same in two languages, with the same numbers */
const isTwin = (a: string, b: string) => {
  const [here, there] = [a, b].map((s): string[] => s.match(/\d+/g) ?? [])
  return isLatin(a) !== isLatin(b) && there.length > 0 && there.every((n) => here.includes(n))
}

/** 步骤1 and 步骤2, ✅ and ✅: a list of which each line keeps its mark */
const isSeries = (a?: Line, b?: Line) => !!a?.mark && a.mark.n < 2 && a.mark.kind === b?.mark?.kind && b.mark.n === a.mark.n * 2

/** Short lines, several of a kind, that part a text: 📍Day1 📍Day2, 【时间】【地点】, 周一 周二, or bold ones. */
function labelsOfAKind(lines: Line[]): Set<Line> {
  const found = new Set<Line>()
  /** the words under a line: none if it is a picture, nothing at all at the end */
  const next = new Map(lines.map((l, i) => [l, lines[i + 1]?.text]))
  const all = (test: (l: Line) => boolean, max = 20, kind?: string) => {
    const fits = lines.map((l) => !l.as && !isFixed(l) && ems(l.text) <= max && test(l) && !isTwin(l.text, next.get(l) ?? ''))
    // 周日 10:00-22:00 says all there is to say
    const some = lines.filter((l, i) => fits[i] && i + 1 < lines.length && !fits[i + 1] && !/\d:\d\d$/.test(l.text))
    if (some.length < 2) return
    for (const l of some) {
      l.kind = kind
      found.add(l)
    }
  }
  all((l) => EMOJI.test(l.text) && isLabel(l))
  all((l) => BRACKETS.test(l.text) || PART.test(l.text))
  all((l) => USUAL.test(l.text))
  all((l) => CHANGE.test(l.text), 20, 'change')
  // FRUIT TEA, TOPPINGS +0.8
  all((l) => /[A-Z]{3}/.test(l.text) && !/[a-z]/.test(l.text) && isLatin(l.text) && isLabel(l))
  // [间奏] has no words
  const song = lines.filter((l) => PART.test(l.text))
  if (song.length > 1) song.forEach((l) => found.add(Object.assign(l, { kind: 'part' })))
  all((l) => isBold(l) && !/[。，；]$/.test(l.text), 24)
  // 用料： 做法：, but a name that comes back is somebody who speaks
  const isNamed = (l: Line) => /[：:]$/.test(l.text) && isLabel(l, l.text.slice(0, -1)) && !/^(?:比如|例如|其中|所以|但是|因此)/.test(l.text)
  const names = lines.filter(isNamed).map((l) => l.text)
  if (new Set(names).size === names.length) all(isNamed, 12)
  // 09:00 外滩, 12月24日 抵达: what is done then comes under it
  all((l) => !l.mark && /^\d[\d:./年月日号点-]*\s+[^\s\d，。；！？：:][^，。；！？：:]*$/.test(l.text) && isSaid(next.get(l) ?? ''), 20, 'time')
  // 周一：腿, Monday: legs; a day right after a day is a row
  all((l) => DAY.test(l.text) && !isSaid(l.text), 20, 'day')
  // 12.20 above what was done that day, not a price under a name
  const isDate = (l?: Line) => !!l && /^\d{1,2}\.\d{1,2}$/.test(l.text)
  if (lines.find(isDate)?.gap) all(isDate, 20, 'day')
  // 《秋园》杨本芬 above what is said of it; under the words it is their source
  if (!BOOK.test(lines.at(-1)?.text ?? '')) all((l) => BOOK.test(l.text))
  const shapes = new Map<string, Line[]>()
  for (const l of lines) if (isLabel(l) && !isAmount(l.text)) shapes.set(shapeOf(l.text), [...(shapes.get(shapeOf(l.text)) ?? []), l])
  for (const [shape, same] of shapes) {
    const some = same.filter((l) => next.get(l) !== undefined && !isTwin(l.text, next.get(l)!))
    // 12/22 周二 小林 above 12/23 周三 阿泽
    const begins = (s: string) => /^\S*/.exec(shapeOf(s))![0]
    if (!/0/.test(shape) || some.some((l) => begins(next.get(l)!) === begins(shape)) || new Set(some.map((l) => l.text)).size < 2) continue
    for (const l of some) {
      if (!found.has(l)) l.kind = shape
      found.add(l)
    }
  }

  // 迎宾, 入场, 敬酒：: every part of the page begins with a very short line
  const starts = lines.flatMap((l, i) => (l.gap ? [i] : []))
  const parts = starts.map((i, k) => lines.slice(i, starts[k + 1])).filter((part, k) => k && part.length > 1)
  const isShort = ([l, ...under]: Line[]) => isLabel(l, l.text.replace(/[：:]$/, '')) && ems(l.text) <= 8 && (!TALK.test(l.text) || NAMED.test(l.text)) && (/[：:]$/.test(l.text) || under.reduce((n, x) => n + ems(x.text), 0) >= ems(l.text) * 1.5 * under.length)
  if (parts.length > 1 && parts.every(isShort) && new Set(parts.map(([l]) => l.text)).size === parts.length) parts.forEach(([l]) => found.add(l))
  return found
}

/** Those, and any that stands above a list, a series, or a column of facts. */
function findLabels(lines: Line[]) {
  const found = labelsOfAKind(lines)
  const under = new Set<string>()
  const thin: Line[] = []
  let rows = 0
  /** 清水 1.5升, after 红豆 200克 */
  const inColumn = (i: number) => {
    const own = rowOf(lines[i].text)
    let j = i
    while (own && !lines[j].gap && lines[j - 1]?.text && !lines[j - 1].as) if (rowOf(lines[--j].text) & own) return true
    return false
  }
  lines.forEach((l, i) => {
    const below = lines[i + 1]
    // the first thing under Sunday is not one more heading, unless a list comes under it
    const isFirst = !l.gap && found.has(lines[i - 1]) && !below?.as
    if (!below || !(found.has(l) || (isLabel(l) && ems(l.text) <= 12 && !/[？?]$/.test(l.text) && !PAIR.test(l.text) && !isFirst && !inColumn(i)))) return
    if (below.as === 'item') {
      const { kind, n } = below.mark!
      const before = lines.slice(0, i).reverse().find((x) => x.as === 'item' && x.mark!.kind === kind)
      // between two items of one list it belongs to the first
      if (before && (n ? n === before.mark!.n + 1 : !under.has(kind))) return void found.delete(l)
      under.add(kind)
      found.add(l)
    } else if (/^(?:UL|OL|TABLE)$/.test(below.el.tagName) || (isSeries(below, lines[i + 2]) && l.mark?.kind !== below.mark!.kind) || (below.as === 'head' && below.mark!.n === 1)) found.add(l)
    else {
      let alike = rowOf(below.text) & ~rowOf(l.text)
      let j = i + 1
      while (lines[j] && !lines[j].as && !lines[j].gap && !found.has(lines[j]) && (alike & rowOf(lines[j].text))) alike &= rowOf(lines[j++].text)
      if (j - i > 2) {
        rows++
        found.add(l)
      } else if (j - i > 1 && !rowOf(l.text)) thin.push(l)
    }
  })
  // Desserts with one dish, after Starters and Mains; 工作经历 and 教育背景 with one line each
  const own = rows > 1 ? thin : thin.filter((l) => l.gap)
  if (rows > 1 || own.length > 1) own.forEach((l) => found.add(l))
  // Switzerland, with a house number above it and a telephone number below
  const [only] = found
  const at = lines.indexOf(only)
  const below = lines[at + 1]
  const kind = below && !below.as && rowOf(below.text)
  if (found.size === 1 && !only.gap && kind && lines.slice(0, at).some((l) => rowOf(l.text) === kind)) return
  for (const l of found) {
    l.as = 'head'
    l.mark = undefined
  }
}

/** 汤要白 / 老板说，汤白不白，看的是火。…: a few words above a paragraph, more than once. */
function findSubheads(lines: Line[]) {
  const above = (sure: boolean) =>
    lines.filter((l, i) => {
      const [before, below] = [lines[i - 1], lines[i + 1]]
      // a poet, but not Light, Water, Harvest
      if (i === 1 && before.as === 'title' && byline(l.text) && !/^[a-z]+$/i.test(l.text)) return false
      const least = Math.max(!sure ? 10 : /[？?]$/.test(l.text) ? 12 : 16, ems(l.text) * 1.5)
      return isLabel(l) && !!below?.text && !below.as && isSaid(below.text) && !SAYS.test(below.text) && ems(below.text) >= least && (l.gap || !before?.text || (before.as ? before.as !== 'head' : isSaid(before.text)))
    })
  // where there are some, others need not have as much under them
  if (above(true).length < 2 && !lines.some((l) => l.as === 'head' && !l.mark)) return
  for (const l of above(false)) {
    l.as = 'head'
    l.mark = undefined
  }
}

// ── the title ──────────────────────────────────────────────────

/** What lists and notes are called: 作息表, 复习重点, Packing list, How to … */
const NAMED = new RegExp(
  '(?:[表单]|计划|安排|笔记|指南|攻略|说明|通知|总结|目录|大纲|方案|协议|合同|日志|须知|教程|食谱|合集|规[则定矩]|守则|制度|要求|事项|问题|[重要考]点|技巧|方法|步骤|流程|进[展度]|小结|归纳|[日行]程|日游|推荐|目标|愿望|建议|心得|记录|纪要|汇总|介绍|配方|作业|分工|检查|设置|调整|装备|\\S时间' +
    '|\\b(?:list|menu|notes|schedule|timetable|guide|rules|tips|plan|goals|ideas|recap|agenda|questions|recipe|reminders))$' +
    '|^(?:things|how to|why|what) ',
  'i',
)
/** 家里的规矩, 周末想做的事 */
const NOUN = /^[^，,]*的[^的不很都太是有在了没会]{1,6}$/
/** words of what is said, not of a name for it */
const TALK = /[我你您他她它了吧吗呢啊呀就是没很不]|\b(?:i|you|we|he|she|they|my|your|our|is|are|was|were)\b/i

/** 小马 扫地; 云南，坚果味 */
const PAIR = /^[\u4e00-\u9fff]{1,6} [\u4e00-\u9fff]|^[^，。！？；：:]{1,10}，[^，。！？；：:]{1,12}$/

/** A title is unlike the lines below it, if there are some. */
function isUnlike(first: string, rest: string[]): boolean {
  // they begin alike: 周一, 周二; or three times git
  const lead = (s: string) => /^(?:[^\s：:、，,]*?0|\w+|\S)/.exec(shapeOf(s))![0]
  const same = lead(rest[0])
  const many = /0/.test(same) ? 2 : 3
  if (rest.length >= many && lead(first) !== same && rest.slice(0, many).every((s) => lead(s) === same)) return true
  const talks = TALK.test(first) || lead(first) === same
  // each has two parts, and it does not
  if (!talks && !PAIR.test(first) && rest.length > 1 && rest.every((s) => PAIR.test(s))) return true
  if (rest.length < 3) return false
  // it is a name for all of them
  const name = NAMED.exec(first)?.[0]
  if (name ? !rest.some((s) => NAMED.exec(s)?.[0] === name) : NOUN.test(first) && rest.filter((s) => NOUN.test(s)).length * 2 < rest.length) return true
  if (talks) return false
  if (/[？?]$/.test(first)) return !rest.some((s) => /[？?]$/.test(s))
  // it is much shorter, or longer than the things in a list, or they say something and it does not
  const width = ems(first)
  const widths = rest.map(ems).sort((a, b) => a - b)
  const middle = widths[widths.length >> 1]
  return width <= widths[0] * 0.6 || (middle <= 6 && width >= Math.max(6, middle * 1.4)) || (width < middle && rest.filter((s) => TALK.test(s)).length * 2 >= rest.length)
}

/** Is the first line the title? It need not have an empty line after it. */
function hasTitle(lines: Line[]): boolean {
  const [first, next, third] = lines
  const called = first?.text.replace(/[：:]$/, '')
  if (!called || !next || first.as === 'item' || !titleLike(called) || (called !== first.text && !NAMED.test(called))) return false
  const rest = lines.slice(1)
  const texts = rest.map((l) => l.text)
  const bars = (s: string) => s.split(/[|｜]/).length
  if (oneOfMany(first.text, texts) || (bars(first.text) > 1 && texts.slice(0, 2).every((s) => bars(s) === bars(first.text)))) return false
  if (first.as) {
    // 用料 with 做法 further down is a heading like that one, but not with [做法]
    const formOf = (s: string) => [EMOJI, BRACKETS, /[：:]$/].findIndex((form) => form.test(s))
    const alike = rest.filter((l) => l.as === 'head' && l.mark?.kind === first.mark?.kind && formOf(l.text) === formOf(first.text))
    // nor if something else stands under it: 词：, 曲： and then verses
    const under = (l: Line) => {
      const [below, more] = lines.slice(lines.indexOf(l) + 1)
      return !below ? '' : below.as ?? (isFixed(below) ? 'fixed' : String(rowOf(below.text) & (!more || more.as || more.gap ? -1 : rowOf(more.text))))
    }
    const same = alike.some((l) => (first.kind && l.kind === first.kind) || shapeOf(l.text) === shapeOf(first.text) || (under(l) === under(first) && !(ems(first.text) > 8 && ems(first.text) > ems(l.text) * 1.5)))
    return !same || (NAMED.test(first.text) && !alike.some((l) => NAMED.test(l.text)))
  }
  if (isBold(first) || next.as || isFixed(next) || isSeries(next, third)) return true
  const textOf = (some: Line[]) => some.map((l) => (l.gap ? '\n' : '') + l.text).join('\n')
  if (next.gap) return isTitle(first.text, textOf(rest))
  const blank = (from: number) => ((i) => (i < 0 ? rest.length : i))(rest.findIndex((l, i) => i > from && l.gap))
  const group = rest.slice(0, blank(0))
  const said = (l?: Line) => !!l?.text && isSaid(l.text)
  const long = (l?: Line) => said(l) && ems(l!.text) > 24
  const size = texts.join('').length
  const isPair = (l: Line, i: number, all: Line[]) => isLatin(l.text) !== isLatin(all[i ^ 1]?.text ?? '')
  if (group.length > 2 && [first, ...group].every(isPair)) return false
  if (/[？！?!]$/.test(first.text) && size < 80 && group.length < 3) return false
  // facts, a letter, a paragraph
  const [own, a, b, c] = [first, ...group].map((l) => (SAYS.test(l.text) ? 2 : 0) | rowOf(l.text))
  if (((a & b) | (a & c) | (b & c)) & ~own || (a && b && c && !own)) return true
  const greets = (s: string) => /[：:]$/.test(s) && SAYS.test(s)
  if (/[：:]$/.test(next.text) && (!greets(next.text) || (said(group[1]) && texts.filter(greets).length < 2))) return true
  if (said(next) && ems(next.text) >= Math.max(20, ems(first.text) * 1.5)) return true
  // verse, with or without its poet
  const broken = (some: Line[]) => some.length > 1 && some.every((l) => ems(l.text) <= 20 && /[，。！？；、,.!?;][”"’」』）)]*$/.test(l.text))
  if (broken(group.slice(0, 2)) && !isSaid(first.text)) return true
  // a second line: who wrote it and when, or more of the title; and then the text
  if (byline(next.text)) {
    const poem = !!third && (broken(group.slice(1)) || POET.test(next.text))
    if (poem) {
      third.gap = true
      for (const l of rest) l.verse = ems(l.text) <= 30
    }
    if (poem || (third?.gap && isTitle(first.text, textOf(rest.slice(1)))) || group.slice(1, 3).some(long)) return true
  }
  if (isUnlike(first.text, group.flatMap((l) => l.text || []))) return true
  // 双人套餐 128元, and what one gets for it
  const costs = (s: string) => /[¥￥$€] ?\d|\d ?元/.test(s)
  if (group.length > 2 && costs(first.text) && !texts.some(costs)) return true
  // sentences, but not those of a letter
  if (group.length > 2 && !said(first) && !/好[！!，,]?$/.test(next.text) && group.filter(said).length * 4 >= group.length * 3 && size >= group.length * 10) return true
  // a few words, a few words, a paragraph, a few words, a paragraph
  const opens = (l: Line, i: number) => isLabel(l) && said(rest[i + 1]) && ems(rest[i + 1].text) >= ems(l.text) * 1.5
  if (opens(next, 0) && rest.slice(2).some((l, i) => opens(l, i + 2))) return true
  const inTwoTongues = isLatin(first.text) !== isLatin(next.text) && (blank(1) - 1 !== 2 || NAMED.test(first.text))
  const goesOn = group.length === 1 || third?.as === 'head' || (third?.as === 'item' && !TALK.test(first.text))
  return goesOn && !!third && !said(next) && ems(next.text) <= 24 && (!!third.as || long(third) || (/\d/.test(next.text) && blank(1) - 1 !== 2 && size >= 40) || inTwoTongues || (isLabel(third) && said(rest[2])))
}

const AGE = '(?:先秦|两?汉|魏晋|南北朝|隋|唐|五代|宋|元|明|清|近代|现代|当代)代?'
const POET = new RegExp(`^[[【（(〔]?${AGE}[\\]】）)〕·・：:\\s]|[[【（(〔\\s]${AGE}[\\]】）)〕]?$`)
const CREDIT = /^(?:作者|文|撰文|来源|译|[作填]?词曲?|作?曲|演唱|原唱|by|words|music|lyrics|written|translated)(?:[\s：:/｜|]|$)|^(?:19|20)\d\d[-./年]\s?\d{1,2}[-./月]/i
const byline = (s: string) => (ems(s) <= 4 && !/[\d，。！？]/.test(s)) || CREDIT.test(s) || POET.test(s) || /^[（(][^）)]*[）)]$/.test(s)

// ── building ───────────────────────────────────────────────────

/** "小林 12:03" above what he says, and again; but not a day after a day of a timetable. */
function isChat(lines: Line[]): boolean {
  const stamps = lines.flatMap((l, i) => (STAMP.test(l.text) ? [i] : []))
  return stamps.length > 1 && stamps.filter((i) => lines[i + 1] && !stamps.includes(i + 1)).length * 3 > stamps.length * 2
}

/** Take the mark off the front of a line. */
function strip(el: Element, n: number) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let start = true
  while (walk.nextNode()) {
    const t = walk.currentNode as Text
    if (start) t.data = t.data.trimStart()
    if (!t.data) continue
    start = false
    const cut = Math.min(n, t.length)
    t.data = t.data.slice(cut)
    n -= cut
    if (!n) break
  }
}

/** Are lines without an empty one between them paragraphs? Or is each group one paragraph, broken by hand? */
function linesArePars(lines: Line[]): boolean {
  const said = lines.filter((l, i) => !l.as && isSaid(l.text) && (!l.gap || lines[i + 1]?.gap === false)).map((l) => ems(l.text))
  // who leaves empty lines between paragraphs means less by a single line end
  return lines.filter((l) => l.gap).length < 3 ? said.some((w) => w > 12) : said.filter((w) => w > 24).length * 2 > said.length
}

function build(lines: Line[], split: boolean, chat: boolean): HTMLElement {
  const out = make('div')
  const depths = depthsOf(lines, lines.filter(isTyped).map((l) => ({ level: Number(l.el.tagName[1]) })))
  const pars = split && linesArePars(lines)
  let lists: { el: HTMLElement; mark: Mark }[] = []
  let group: Line[] = []
  /** a paragraph's first line is set in; two lines far to the right are one signature */
  const isSetIn = (l: Line, before?: Line) => l.indent > 3 && !(l.indent > 8 && l.indent === before?.indent)
  const flush = (list = false) => {
    const ends = group.map((l) => isSaid(l.text) && !rowOf(l.text))
    const many = ends.filter(Boolean).length
    const apart = pars && !group.some((l) => l.verse) && many > 0 && many * 2 >= group.filter((l) => !rowOf(l.text)).length && !group.some((l, i) => /[，、,]$/.test(l.text) || (i && /^[a-z]/.test(l.text)))
    // a text and its translation, line by line
    const twins = group.length > 1 && !group.every((l) => SAYS.test(l.text)) && group.every((l, i) => !i || isLatin(l.text) !== isLatin(group[i - 1].text))
    const verse = group.every((l) => ems(l.text) <= 20)
    group.forEach((l, i) => {
      const before = group[i - 1]?.text ?? ''
      // 每日出炉： with something under it, but not 日期： to be filled in
      const opens = /[：:]$/.test(l.text) && (list ? i === group.length - 1 : rowOf(before) && !/[：:]$/.test(before) && !!group[i + 1] && !/^\D[^：:]*[：:]/.test(group[i + 1].text))
      // facts are over where a sentence begins; a name and a date at the end stay together
      const starts = twins ? pars && i % 2 === 0 : !(chat && STAMP.test(before)) && ((apart && (ends[i] || ends[i - 1])) || (split && (opens || (chat && STAMP.test(l.text)) || (isSetIn(l, group[i - 1]) && !verse) || (isFact(before) && ends[i]))))
      if (i && !starts) out.lastElementChild!.append(make('br'), ...Array.from(l.el.childNodes))
      else out.append(l.el)
    })
    group = []
  }
  lines.forEach((l, i) => {
    const { mark, el } = l
    if (l.as === 'item') {
      flush(true)
      lists.length = Math.min(lists.length, l.depth! + 1)
      const own = lists[l.depth!]
      const li = make('li')
      strip(el, mark!.len)
      li.append(...Array.from(el.childNodes))
      if (mark!.done !== undefined) li.dataset.task = mark!.done ? 'x' : ' '
      if (own?.mark.kind === mark!.kind && (!mark!.n || mark!.n === own.mark.n + 1)) own.el.append(li)
      else {
        const list = make(mark!.n ? 'ol' : 'ul')
        if (mark!.n > 1) list.setAttribute('start', String(mark!.n))
        list.append(li)
        const above = lists[l.depth! - 1]
        ;(above?.el.lastElementChild ?? out).append(list)
        lists[l.depth!] = { el: list, mark: mark! }
      }
      lists[l.depth!].mark = mark!
      return
    }
    // a line under an item that is not the last one belongs to it
    const item = !l.gap && !l.as && l.text && lists.length ? lists[lists.length - 1] : undefined
    if (item && lines.slice(i).find((x) => x.as || isFixed(x) || x.gap)?.mark?.n === item.mark.n + 1 && item.mark.n) {
      const li = item.el.lastElementChild!
      if (li.childNodes.length && li.textContent) li.append(make('br'))
      return void li.append(...Array.from(el.childNodes))
    }
    lists = []
    if (l.as) {
      flush()
      if (isBold(l)) el.querySelectorAll('strong').forEach((b) => b.replaceWith(...Array.from(b.childNodes)))
      const h = make(l.as === 'title' ? 'h1' : 'h' + Math.max(2, Math.min(3, depths.shift()!)))
      h.append(...Array.from(el.childNodes))
      out.append(h)
    } else if (isFixed(l)) {
      flush()
      out.append(el)
    } else {
      if (l.gap) flush()
      group.push(l)
    }
  })
  flush()
  return out
}

/** An empty line after every line, as <p> after <p> comes from a web page: it parts nothing. */
function isSpaced(lines: Line[]): boolean {
  const short = lines.filter((l) => l.text && !isSaid(l.text) && ems(l.text) <= 20)
  return lines.length > 3 && lines.every((l) => l.gap) && short.length * 2 > lines.length
}

/** `fresh`: on an empty page, where a text can begin with its title. `split`: a line may be a paragraph. */
export function understand(lines: Line[], fresh: boolean, split: boolean): HTMLElement {
  // who types ## for a heading leaves other lines what they are
  const chat = isChat(lines)
  const plain = !chat && !lines.some(isTyped)
  const spaced = isSpaced(lines)
  if (spaced) lines.forEach((l, i) => (l.gap = !i))
  findMarks(lines, false)
  if (plain) findLabels(lines)
  if (fresh && !lines.some((l) => l.el.tagName === 'H1') && hasTitle(lines)) {
    lines[0].as = 'title'
    // the title in another language, not the only section
    const heads = lines.filter((l) => l.as === 'head')
    if (heads.length === 1 && heads[0] === lines[1] && !lines[1].mark && isLatin(lines[0].text) !== isLatin(lines[1].text)) lines[1].as = undefined
  }
  if (plain) findSubheads(lines)
  if (spaced) for (const l of lines) l.gap = true
  nest(lines)
  return build(lines, split, chat)
}
