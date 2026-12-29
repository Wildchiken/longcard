import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Doc } from '../db'
import { SAMPLE_ZH } from '../sample'

// One database for all "tabs"; every tab is the store loaded once more.
const db = vi.hoisted(() => ({ texts: new Map<string, Doc>(), refuse: '' as '' | 'full' | 'other', room: Infinity, reads: true, tabs: [] as (() => void)[], delay: 0 }))

vi.mock('../db', () => {
  class StoreError extends Error {
    constructor(readonly why: string) {
      super(why)
    }
  }
  const answer = async () => {
    if (db.delay) await new Promise((r) => setTimeout(r, db.delay))
    if (!db.reads) throw new StoreError('other')
  }
  const write = async () => {
    await answer()
    if (db.refuse) throw new StoreError(db.refuse)
  }
  const tell = () => db.tabs.forEach((f) => f())
  return {
    StoreError,
    uid: () => crypto.randomUUID(),
    onOtherTab: (f: () => void) => db.tabs.push(f),
    listDocs: async () => {
      await answer()
      return [...db.texts.values()].map((d) => structuredClone(d))
    },
    updateDoc: async (id: string, f: (now: Doc | null) => Doc) => {
      await write()
      const now = structuredClone(db.texts.get(id) ?? null)
      const next = f(now)
      const others = [...db.texts.values()].filter((d) => d.id !== next.id)
      if (others.reduce((n, d) => n + d.content.length, next.content.length) > db.room) throw new StoreError('full')
      db.texts.set(next.id, structuredClone(next))
      tell()
      return { now, next }
    },
    deleteDoc: async (id: string, may: (now: Doc) => boolean) => {
      await answer()
      const now = db.texts.get(id)
      const ok = !now || may(now)
      if (ok) db.texts.delete(id)
      tell()
      return ok
    },
    dropImages: async () => {},
    listFontBlobs: async () => [],
  }
})

const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

const later = () => db.delay && new Promise((r) => setTimeout(r, db.delay))

/** the pages that are open: each holds a lock */
const open = new Set<string>()
const locks = { request: (name: string) => (open.add(name), new Promise(() => {})), query: async () => (await later(), { held: [...open].map((name) => ({ name })) }) }
/** All tabs are gone, and none had the time to say so. */
const crash = () => {
  open.clear()
  db.tabs = []
}

async function tab() {
  vi.resetModules()
  const { useDocs } = await import('../docs')
  const started = useDocs.getState().init()
  await wait()
  await started
  return useDocs.getState
}

const unsaved = () => Object.keys(localStorage).filter((k) => k.startsWith('lc.unsaved'))
/** What a page leaves behind that could not take it away again, perhaps with something typed since. */
const leave = (json: string, more: Partial<Doc> = {}) => {
  const { list } = JSON.parse(json)
  localStorage.setItem('lc.unsaved.gone', JSON.stringify({ gone: true, list: [{ ...list[0], doc: { ...list[0].doc, ...more } }] }))
}
const words = () => [...db.texts.values()].filter((d) => !d.deletedAt).map((d) => d.content)
const long = '这是很长的一篇。'.repeat(30)

// the tabs of one test must not go on listening in the next
const heard: (() => void)[] = []
beforeEach(() => {
  for (const at of [window, document] as EventTarget[]) {
    const add = at.addEventListener.bind(at)
    vi.spyOn(at, 'addEventListener').mockImplementation((type, f) => {
      add(type, f)
      heard.push(() => at.removeEventListener(type, f))
    })
  }
  vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00') })
  vi.stubGlobal('navigator', { locks })
  crash()
  Object.assign(db, { refuse: '', room: Infinity, reads: true, tabs: [], delay: 0 })
  db.texts.clear()
  localStorage.clear()
  localStorage.setItem('lc.lang', 'zh')
})
afterEach(() => {
  heard.splice(0).forEach((f) => f())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('saving', () => {
  it('waits for a pause', async () => {
    const s = await tab()
    await s().create('一')
    s().setContent('一二')
    await wait(599)
    expect(words()).not.toContain('一二')
    await wait(1)
    expect(words()).toContain('一二')
    expect(s().dirty).toBe(false)
  })

  it('does not wait for more than two seconds, however long the typing goes on', async () => {
    const s = await tab()
    await s().create()
    for (let i = 1; i <= 20; i++) {
      s().setContent('字'.repeat(i))
      await wait(100)
    }
    expect(Math.max(...words().map((x) => (x.startsWith('字') ? x.length : 0)))).toBe(20)
  })

  it('keeps what was typed while it was being saved', async () => {
    const s = await tab()
    await s().create('一')
    db.delay = 50
    s().setContent('一二')
    await wait(620)
    s().setContent('一二三')
    await wait(40)
    expect(s().doc!.content).toBe('一二三')
    expect(s().dirty).toBe(true)
    await wait(700)
    expect(words()).toContain('一二三')
    expect(s().dirty).toBe(false)
  })

  it('leaves what is not stored to the next page, even if this one is closed without a word', async () => {
    const s = await tab()
    await s().create('一')
    db.reads = false
    s().setContent('一二三')
    db.reads = true
    crash()
    const next = await tab()
    expect(next().doc!.content).toBe('一二三')
    await wait(600)
    expect(words()).toContain('一二三')
    expect(words()).not.toContain('一')
    expect(unsaved()).toEqual([])
  })

  it('puts a text there even if there is no room for its old version beside it', async () => {
    const s = await tab()
    const book = long.repeat(100)
    await s().create(book)
    const storage = localStorage
    const small = (k: string, v: string) => {
      if (v.length > book.length * 1.5) throw new DOMException('', 'QuotaExceededError')
      storage.setItem(k, v)
    }
    vi.stubGlobal('localStorage', new Proxy(storage, { get: (_, k) => (k === 'setItem' ? small : Reflect.get(storage, k)) }))
    s().setContent(book + '还有')
    crash()
    const next = await tab()
    expect(next().doc!.content).toBe(book + '还有')
    await wait(600)
    expect(words()).toHaveLength(2) // with the sample
  })

  it('does not bring back what was stored after all', async () => {
    const s = await tab()
    await s().create('一')
    s().setContent('一二')
    const [key] = unsaved()
    const left = localStorage.getItem(key)!
    await wait(600)
    expect(unsaved()).toEqual([])
    leave(left)
    const next = await tab()
    expect([next().doc!.content, next().dirty, next().docs.length]).toEqual(['一二', false, 2])
    expect(unsaved()).toEqual([])
  })
})

it('has the last words from the editor before it opens another text, and before the page closes', async () => {
  const s = await tab()
  await s().create('一')
  const id = s().doc!.id
  let typed = '一二'
  const { onHandOver } = await import('../docs')
  onHandOver(() => {
    const words = typed
    typed = ''
    if (words) s().setContent(words)
  })
  await s().create('别的')
  expect(db.texts.get(id)!.content).toBe('一二')
  await s().open(id)
  typed = '一二三'
  db.reads = false
  window.dispatchEvent(new Event('pagehide'))
  crash()
  db.reads = true
  expect((await tab())().doc!.content).toBe('一二三')
})

it('undo immediately after typing in a booklet takes the text, not the previous mode switch', async () => {
  const s = await tab()
  const { onHandOver } = await import('../docs')
  const { step } = await import('../history')
  await s().create('一')
  s().setSettings({ mode: 'book' })
  let pending = '一二'
  onHandOver(() => {
    if (pending) s().setContent(pending)
    pending = ''
  })
  step('undo')
  expect([s().doc!.content, s().doc!.settings.mode]).toEqual(['一', 'book'])
  step('redo')
  expect([s().doc!.content, s().doc!.settings.mode]).toEqual(['一二', 'book'])
  step('undo')
  pending = '一三'
  step('redo')
  expect([s().doc!.content, s().doc!.settings.mode]).toEqual(['一三', 'book'])
})

it('treats the last keystroke and a paper change as separate steps', async () => {
  const s = await tab()
  const { onHandOver } = await import('../docs')
  const { step } = await import('../history')
  await s().create('一', { settings: { mode: 'book', bookPaper: 'A4' } })
  let pending = '一二'
  onHandOver(() => {
    if (pending) s().setContent(pending)
    pending = ''
  })
  s().setSettings({ bookPaper: 'A3' })
  expect([s().doc!.content, s().doc!.settings.bookPaper]).toEqual(['一二', 'A3'])
  step('undo')
  expect([s().doc!.content, s().doc!.settings.bookPaper]).toEqual(['一二', 'A4'])
  step('undo')
  expect(s().doc!.content).toBe('一')
})

describe('when saving fails', () => {
  it('keeps every text that is not stored, whichever is open, and tries again by itself', async () => {
    const s = await tab()
    await s().create('一')
    const a = s().doc!.id
    db.refuse = 'full'
    s().setContent('一二三')
    await wait(600)
    expect(s().saveFailed).toBe('full')
    expect(await s().flush()).toBe(false)
    await s().create('别的')
    expect(s().doc!.content).toBe('别的')
    await s().open(a)
    expect(s().doc!.content).toBe('一二三')
    db.refuse = ''
    await wait(10_000)
    expect(s().saveFailed).toBe(false)
    expect(words()).toEqual(expect.arrayContaining(['一二三', '别的']))
  })

  it('stores what still fits, and the rest as soon as something is deleted for good', async () => {
    const s = await tab()
    await s().create('旧'.repeat(500))
    const old = s().doc!.id
    db.room = 1000
    await s().create(long + long)
    await s().create('短的')
    expect(words()).toContain('短的')
    expect(words()).not.toContain(long + long)
    expect(s().saveFailed).toBe('full')
    expect(await s().remove(old)).toBe(true)
    expect(s().bin.map((d) => d.id)).toEqual([old])
    await s().erase(old)
    expect(db.texts.has(old)).toBe(false)
    expect(words()).toContain(long + long)
    expect(s().saveFailed).toBe(false)
  })

  it('starts without the database and takes it over when it is back', async () => {
    const first = await tab()
    await first().create('以前的')
    crash()
    db.reads = false
    const s = await tab()
    expect(s().ready).toBe(true)
    expect(s().saveFailed).toBe('unread')
    expect(s().doc!.content).toBe('')
    db.reads = true
    await wait(10_000)
    expect(s().saveFailed).toBe(false)
    expect(s().doc!.content).toBe('以前的')
    expect(words()).toHaveLength(2) // that one and the sample, no empty page
  })

  it('keeps what was written before it was back', async () => {
    const first = await tab()
    await first().create('以前的')
    crash()
    db.reads = false
    const s = await tab()
    s().setContent('刚写的')
    db.reads = true
    await wait(10_000)
    expect(s().doc!.content).toBe('刚写的')
    expect(words()).toEqual(expect.arrayContaining(['以前的', '刚写的']))
  })
})

describe('two tabs', () => {
  const two = async (text = '一') => {
    const a = await tab()
    await a().create(text)
    const b = await tab()
    expect(b().doc!.id).toBe(a().doc!.id)
    return [a, b] as const
  }

  it('follow each other', async () => {
    const [a, b] = await two()
    a().setContent('一二')
    await wait(600)
    await wait()
    expect(b().doc!.content).toBe('一二')
  })

  it('put their settings on the newer words', async () => {
    const [a, b] = await two()
    db.tabs = [] // b hears nothing
    a().setContent('一二三')
    await wait(600)
    b().setSettings({ watermark: '我' })
    await wait(600)
    const d = db.texts.get(a().doc!.id)!
    expect([d.content, d.settings.watermark]).toEqual(['一二三', '我'])
    expect(b().doc!.content).toBe('一二三')
  })

  it('keep both versions where both changed the words', async () => {
    const [a, b] = await two()
    db.tabs = []
    a().setContent('甲写的')
    await wait(600)
    const { doc, opened } = b()
    b().setContent('乙写的')
    await wait(600)
    expect(words()).toEqual(expect.arrayContaining(['甲写的', '乙写的']))
    expect(b().bothKept).toBe(1)
    expect(b().doc!.content).toBe('乙写的')
    // under a new id, but it is still the page somebody is writing on
    expect(b().doc!.id).not.toBe(doc!.id)
    expect(b().opened).toBe(opened)
    await b().open(doc!.id)
    expect(b().opened).toBe(opened + 1)
    await b().open(b().docs.find((d) => d.id !== doc!.id)!.id)
    // and goes on in its own
    b().setContent('乙写的，更多')
    await wait(600)
    expect(words()).toEqual(expect.arrayContaining(['甲写的', '乙写的，更多']))
    expect(words()).not.toContain('乙写的')
  })

  it('keep both only once, though the page was closed before it could say so', async () => {
    const [a, b] = await two()
    db.tabs = []
    a().setContent('甲写的')
    await wait(600)
    b().setContent('乙写的')
    const left = localStorage.getItem(unsaved()[0])!
    await wait(600)
    expect(words()).toHaveLength(3)
    leave(left)
    const next = await tab()
    await wait(600)
    expect(words()).toHaveLength(3)
    expect(next().bothKept).toBe(0)
    // it may even have been typed on
    leave(left, { content: '乙写的，还有', updatedAt: Date.now() })
    await tab()
    await wait(600)
    expect(words()).toHaveLength(3)
    expect(words()).toEqual(expect.arrayContaining(['甲写的', '乙写的，还有']))
  })

  it('keep both when one is typed just while the other arrives', async () => {
    const [a, b] = await two()
    // another page that has something unsaved makes them look twice
    open.add('lc.unsaved.third')
    localStorage.setItem('lc.unsaved.third', '{"gone":false,"list":[]}')
    a().setContent('甲写的')
    db.delay = 20
    await wait(650) // stored, and the other one has the list but does not show it yet
    expect(b().doc!.content).toBe('一')
    b().setContent('乙写的')
    db.delay = 0
    await wait(700)
    expect(words()).toEqual(expect.arrayContaining(['甲写的', '乙写的']))
  })

  it('do not delete words they have not seen', async () => {
    const [a, b] = await two('')
    db.tabs = []
    a().setContent('甲写的')
    await wait(600)
    expect(await b().remove(b().doc!.id)).toBe(false)
    expect(words()).toContain('甲写的')
    expect(b().docs.map((d) => d.content)).toContain('甲写的')
  })

  it('do not erase what was taken out of the bin again', async () => {
    const [a, b] = await two()
    const id = a().doc!.id
    await a().remove(id)
    await wait()
    db.tabs = [] // b still has it in its bin
    await a().restore(id)
    await b().erase(id)
    expect(words()).toContain('一')
    expect(b().docs.map((d) => d.id)).toContain(id)
  })

  it('go to another text when theirs was deleted, unless they were writing in it', async () => {
    const [a, b] = await two()
    const id = a().doc!.id
    await a().remove(id)
    await wait()
    expect(b().doc!.id).not.toBe(id)
    expect(b().bin.map((d) => d.id)).toEqual([id])

    await a().restore(id)
    await wait()
    await b().open(id)
    b().setContent('一，还在写')
    await a().remove(id)
    await wait(600)
    expect(b().doc!.content).toBe('一，还在写')
    expect(words()).toContain('一，还在写')
  })

  it('take over what a page has left behind, but nothing from one that is still there', async () => {
    const s = await tab()
    await s().create('一')
    const doc = { ...s().doc!, content: '一，还有这个', updatedAt: s().doc!.updatedAt + 1 }
    const put = (gone: boolean) => {
      const newValue = JSON.stringify({ gone, list: [{ doc, base: s().doc, tried: [], other: 'x' }] })
      localStorage.setItem('lc.unsaved.other', newValue)
      window.dispatchEvent(new StorageEvent('storage', { key: 'lc.unsaved.other', newValue }))
    }
    open.add('lc.unsaved.other')
    put(false)
    await wait()
    await s().reload()
    expect(s().doc!.content).toBe('一')
    expect((await tab())().doc!.content).toBe('一')
    put(true)
    await wait()
    expect(s().doc!.content).toBe('一，还有这个')
    await wait(700)
    expect(words()).toContain('一，还有这个')
    expect(words()).toHaveLength(2)
    expect(unsaved()).toEqual([])
  })

  it('look for what a killed page has left behind when somebody turns to them', async () => {
    const [a, b] = await two()
    a().setContent('一二')
    db.tabs = []
    open.delete(unsaved()[0])
    window.dispatchEvent(new Event('focus'))
    await wait()
    expect(b().doc!.content).toBe('一二')
  })

  it('wait with what a page has left behind while they are writing in the same text', async () => {
    const [a, b] = await two()
    a().setContent('甲写的')
    const left = localStorage.getItem(unsaved()[0])!
    b().setContent('乙写的')
    // the first is closed; the database has its words after all, but nobody was told
    db.tabs = []
    db.texts.set(a().doc!.id, a().doc!)
    leave(left)
    await b().reload()
    expect(b().doc!.content).toBe('乙写的')
    await wait(600)
    expect(b().doc!.content).toBe('乙写的')
    expect(b().docs.map((d) => d.content)).toEqual(expect.arrayContaining(['甲写的', '乙写的']))
    await wait(600)
    expect(words()).toHaveLength(3)
    expect(unsaved()).toEqual([])
  })

  it('do not hand each other their words to and fro while the database is away', async () => {
    const [a, b] = await two()
    db.reads = false
    for (let i = 0; i < 5; i++) {
      a().setContent(a().doc!.content + '甲')
      b().setSettings({ watermark: String(i) })
      await wait(11_000)
    }
    expect([a().docs.length, b().docs.length]).toEqual([2, 2])
    db.reads = true
    await wait(11_000)
    await wait(11_000)
    expect(words()).toHaveLength(2)
    expect(a().doc).toMatchObject({ content: '一甲甲甲甲甲', settings: { watermark: '4' } })
  })

  it('put everything back when the database was cleared', async () => {
    const s = await tab()
    await s().create('一')
    db.texts.clear()
    await s().reload()
    expect(s().doc!.content).toBe('一')
    await wait(600)
    expect(words()).toContain('一')
  })
})

describe('a text that loses most of its words', () => {
  it('is kept in the bin as it was, every time that words would be lost', async () => {
    const s = await tab()
    await s().create(long)
    s().setContent('字')
    await wait(600)
    expect(s().bin.map((d) => [d.title, d.content])).toEqual([['这是很长的一篇。'.repeat(5) + '（改动前）', long]])
    expect(db.texts.get(s().bin[0].id)!.content).toBe(long)
    s().setContent(long + '下午又写的')
    s().setContent('')
    expect(s().bin.map((d) => d.content)).toEqual(expect.arrayContaining([long, long + '下午又写的']))
    // back and forth with ⌘Z, or the key held down: these words are there already
    s().setContent(long + '\n')
    for (let n = 239; n >= 0; n--) s().setContent(long.slice(0, n))
    expect(s().bin).toHaveLength(2)
  })

  it('also when it happens bit by bit', async () => {
    const s = await tab()
    await s().create(long)
    for (const n of [200, 150, 119]) s().setContent(long.slice(0, n))
    expect(s().bin.map((d) => d.content)).toEqual([long])
  })

  it('not when it was short, lost less, or was only the sample', async () => {
    const s = await tab()
    expect(s().doc!.content).toBe(SAMPLE_ZH)
    s().setContent('我的')
    s().setContent('')
    await s().create(long)
    s().setContent(long.slice(0, 121))
    expect(s().bin).toEqual([])
  })
})

it('adds pictures to a text that is not open', async () => {
  const s = await tab()
  await s().create('甲\n')
  const a = s().doc!.id
  await s().create('乙')
  s().append(a, ['p1', 'p2'])
  await wait(600)
  expect(db.texts.get(a)!.content).toBe('甲\n\n![](lc:p1)\n\n![](lc:p2)\n')
  expect(s().doc!.content).toBe('乙')
})
