import { depthsOf, ems, findMarks, isTitle, markOf, nest, oneOfMany, SAYS, STAMP, titleLike, type Line as Read, type Mark } from '../engine/structure'

// Text from a phone, Word or a chat has a title, sections and lists like any
// other, but nothing that says so: only short lines, numbers that count up,
// dots. This reads it line by line, as a person would, and builds the headings,
// lists and tables it means, for the editor to show. No word is added or left
// out; only the marks of a list go, because a list draws its own.

export interface Line extends Read {
  el: HTMLElement
}

const make = (tag: string, words = '') => Object.assign(document.createElement(tag), { textContent: words })
const isHead = (l: Line) => /^H[1-3]$/.test(l.el.tagName)
const isFixed = (l: Line) => !l.text

// ── lines ──────────────────────────────────────────────────────

const RULE = /^[-—–=_*─━~](?: ?[-—–=_*─━~]){2,}$/

/** A sheet copied as text: the same number of tabs, line after line. */
function sheetAt(rows: string[], from: number): number {
  const tabs = (s = '') => s.split('\t').length - 1
  const many = tabs(rows[from])
  let to = from
  while (many && tabs(rows[to]) === many) to++
  const cells = rows.slice(from, to).map((r) => r.split('\t').map((c) => c.trim()))
  // "1.⇥苹果" is a list, and an empty first column an indent
  const marks = cells.every(([a]) => !a || markOf(a + ' x')?.len === a.length + 1)
  return to - from > 1 && !marks ? to - from : 0
}

function sheet(rows: string[]): HTMLElement {
  const table = make('table')
  rows.forEach((r, i) => {
    const tr = make('tr')
    tr.append(...r.split('\t').map((c) => make(i ? 'td' : 'th', c.trim())))
    table.append(tr)
  })
  return table
}

/** Text without any formatting. */
export function plainLines(text: string): Line[] {
  const out: Line[] = []
  const rows = text.split('\n')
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
      if (many > 2 && words && !words.includes('\t')) add(make('p', block.shift()!.trim()), words)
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

/** "7:30 起床", "地点：3楼", "番茄 2个": the kinds of line a column of facts is made of */
const rowOf = (s: string) => (/[。；;]$/.test(s) ? 0 : /^[\d½¼¾⅓⅔]/.test(s) ? 1 : SAYS.test(s) ? 2 : /\d\s*\S{0,3}$/.test(s) ? 3 : 0)
/** ends as a sentence does */
const isSaid = (s: string) => /[。！？!?…；;：:.][”"’」』）)]*$/.test(s)
/** nothing in it says that it goes on, or that somebody says it */
const isLabel = (l: Line) =>
  !l.as &&
  !isFixed(l) &&
  ems(l.text) > 1 &&
  ems(l.text) <= 20 &&
  !/[。，,；;：:、….!！—~～]$|[。！？；].|\||^(?:https?:|www\.|[#@—“"「])|(?:(?<![小学传])说|[说喊问笑]道|[了着和与在])$/.test(l.text) &&
  !SAYS.test(l.text) &&
  !STAMP.test(l.text)
const isBold = (l: Line) => !!l.text && Array.from(l.el.querySelectorAll('strong')).map((b) => b.textContent).join('').trim() === l.text
const EMOJI = /^(?!\d)\p{Extended_Pictographic}/u
const BRACKETS = /^(?:【[^】]+】|\[[^\]]+\]|([—=~·☆★])\1*\s*\S.*\S\s*\1+)$/
/** "周一" and "周二", "3月" and "4月" are the same thing counted */
const shapeOf = (s: string) => s.replace(/(?<=周|星期|礼拜)[一二三四五六日天末]/g, '0').replace(/[一二三四五六七八九十]+|\d+/g, '0')
const isAmount = (s: string) => /^\D{0,2}\d[\d.,:]*\s*\D{0,2}$/.test(s) && !/[年月日号周楼]/.test(s)

/** Short lines that stand above a list, a column of facts, or their own paragraphs. */
function findLabels(lines: Line[]) {
  const found = new Set<Line>()
  const next = (l: Line, k = 1): Line | undefined => lines[lines.indexOf(l) + k]
  const all = (test: (l: Line) => boolean, max = 20) => {
    const some = lines.filter((l) => !l.as && !isFixed(l) && ems(l.text) <= max && test(l) && next(l) && !test(next(l)!))
    if (some.length > 1) some.forEach((l) => found.add(l))
  }
  // several of a kind: 📍Day1 📍Day2, 【时间】【地点】, 周一 周二, or bold ones
  all((l) => EMOJI.test(l.text) && isLabel(l))
  all((l) => BRACKETS.test(l.text))
  all((l) => isBold(l) && !/[。，；]$/.test(l.text), 24)
  const shapes = new Map<string, Line[]>()
  for (const l of lines) if (isLabel(l) && !isAmount(l.text)) shapes.set(shapeOf(l.text), [...(shapes.get(shapeOf(l.text)) ?? []), l])
  for (const [shape, some] of shapes) {
    const above = some.every((l) => next(l) && shapeOf(next(l)!.text) !== shape)
    if (/0/.test(shape) && above && new Set(some.map((l) => l.text)).size > 1) some.forEach((l) => found.add(l))
  }

  // one above a list or facts
  const under = new Set<string>()
  lines.forEach((l, i) => {
    const below = lines[i + 1]
    if (!below || !(found.has(l) || (isLabel(l) && ems(l.text) <= 12 && !/[？?]$/.test(l.text)))) return
    if (below.as === 'item') {
      const { kind, n } = below.mark!
      const before = lines.slice(0, i).reverse().find((x) => x.as === 'item' && x.mark!.kind === kind)
      // between two items of one list it belongs to the first
      if (before && (n ? n === before.mark!.n + 1 : !under.has(kind))) return void found.delete(l)
      under.add(kind)
      found.add(l)
    } else if (/^(?:UL|OL|TABLE)$/.test(below.el.tagName)) found.add(l)
    else if (rowOf(l.text) !== rowOf(below.text)) {
      let j = i + 1
      while (lines[j] && !lines[j].as && !lines[j].gap && !found.has(lines[j]) && rowOf(lines[j].text)) j++
      if (j - i > 2) found.add(l)
    }
  })
  for (const l of found) {
    l.as = 'head'
    l.mark = undefined
  }
}

/** 汤要白 / 老板说，汤白不白，看的是火。…: a few words above a paragraph, more than once. */
function findSubheads(lines: Line[]) {
  const some = lines.filter((l, i) => {
    const [before, below] = [lines[i - 1], lines[i + 1]]
    return isLabel(l) && !!below?.text && !below.as && isSaid(below.text) && !SAYS.test(below.text) && ems(below.text) >= Math.max(16, ems(l.text) * 1.5) && (!before?.text || before.as || isSaid(before.text))
  })
  if (some.length < (lines.some((l) => l.as === 'head' && !l.mark) ? 1 : 2)) return
  for (const l of some) {
    l.as = 'head'
    l.mark = undefined
  }
}

// ── the title ──────────────────────────────────────────────────

/** Is the first line the title? It need not have an empty line after it. */
function hasTitle(lines: Line[]): boolean {
  const [first, next, third] = lines
  if (!first?.text || !next || !titleLike(first.text)) return false
  const rest = lines.slice(1)
  const texts = rest.map((l) => l.text)
  const bars = (s: string) => s.split(/[|｜]/).length
  if (oneOfMany(first.text, texts) || (bars(first.text) > 1 && bars(first.text) === bars(next.text))) return false
  if (first.as) {
    // 用料 with 做法 further down is a heading like that one
    const alike = rest.filter((l) => l.as === 'head' && !l.mark === !first.mark && !(l.mark && l.mark.kind !== first.mark!.kind))
    const below = (l: Line) => lines[lines.indexOf(l) + 1]
    const same = alike.some((l) => shapeOf(l.text) === shapeOf(first.text) || (below(l)?.as === next.as && isFixed(below(l)) === isFixed(next) && !(ems(first.text) > 8 && ems(first.text) > ems(l.text) * 1.5)))
    return !same
  }
  if (isBold(first) || next.as || isFixed(next)) return true
  if (next.gap) return isTitle(first.text, texts.join('\n\n'))
  const said = (l?: Line) => !!l?.text && isSaid(l.text)
  const size = texts.join('').length
  if (/[？！?!]$/.test(first.text) && size < 80) return false
  // facts, a letter, a paragraph
  if (third && rowOf(next.text) && rowOf(third.text) && rowOf(first.text) !== rowOf(next.text)) return true
  if (/[：:]$/.test(next.text) && !SAYS.test(next.text)) return true
  if (said(next) && ems(next.text) >= Math.max(20, ems(first.text) * 1.5)) return true
  // verse, with or without its poet
  const group = texts.slice(0, rest.findIndex((l, i) => i > 0 && l.gap) + 1 || undefined)
  const broken = (some: string[]) => some.length > 1 && some.every((l) => ems(l) <= 20 && /[，。！？；、,.!?;][”"’」』）)]*$/.test(l))
  if (broken(texts.slice(0, 2)) && !isSaid(first.text)) return true
  if (!byline(next.text)) return false
  if (broken(group.slice(1))) third.gap = true
  // a name or a date under it, and then the text
  return third?.gap && (size >= 40 || broken(group.slice(1)))
}

const byline = (s: string) => (ems(s) <= 4 && !/[\d，。！？]/.test(s)) || /^(?:作者|文|撰文|来源|by)(?:[\s：:/｜|]|$)|^[[【（(〔]?(?:先秦|两?汉|魏晋|南北朝|隋|唐|五代|宋|元|明|清|近代|现代|当代)代?[\]】）)〕·・\s]|^(?:19|20)\d\d[-./年]\s?\d{1,2}[-./月]/i.test(s)

// ── building ───────────────────────────────────────────────────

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

function build(lines: Line[], split: boolean): HTMLElement {
  const out = make('div')
  const heads = lines.filter((l) => l.as === 'head')
  const typed = lines.filter((l) => isHead(l) && l.el.tagName !== 'H1').map((l) => ({ level: Number(l.el.tagName[1]) }))
  const depths = depthsOf(heads.map((l) => l.mark?.kind ?? 'label'), typed)
  const pars = split && linesArePars(lines)
  let lists: { el: HTMLElement; mark: Mark }[] = []
  let group: Line[] = []
  const flush = () => {
    const said = group.filter((l) => isSaid(l.text)).length
    const apart = pars && said * 2 >= group.length && !group.some((l) => /[，、,]$/.test(l.text))
    const verse = group.every((l) => ems(l.text) <= 20)
    group.forEach((l, i) => {
      const starts = apart || (split && (STAMP.test(l.text) || (l.indent > 3 && !verse)))
      if (i && !starts) out.lastElementChild!.append(make('br'), ...Array.from(l.el.childNodes))
      else out.append(l.el)
    })
    group = []
  }
  lines.forEach((l, i) => {
    const { mark, el } = l
    if (l.as === 'item') {
      flush()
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

/** `fresh`: on an empty page, where a text can begin with its title. `split`: a line may be a paragraph. */
export function understand(lines: Line[], fresh: boolean, split: boolean): HTMLElement {
  // who types ## for a heading leaves other lines what they are
  const typed = lines.some((l) => /^H[23]$/.test(l.el.tagName))
  findMarks(lines, false)
  if (!typed) findLabels(lines)
  if (fresh && !lines.some((l) => l.el.tagName === 'H1') && hasTitle(lines)) lines[0].as = 'title'
  if (!typed) findSubheads(lines)
  nest(lines)
  return build(lines, split)
}
