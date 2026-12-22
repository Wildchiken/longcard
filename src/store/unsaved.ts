import { uid, type Doc } from './db'
import { local } from './local'
import type { Draft } from './merge'
import { readDoc } from './read'

// What is not in the database yet. The database needs time, and a page that is
// closed or crashes gets none; localStorage writes at once, and the next page
// takes it from there. Every page has a place of its own.

const KEY = 'lc.unsaved.'
const OWN = KEY + uid().slice(0, 8)

export type Unsaved = Draft & { doc: Doc }

interface Left {
  /** the page has been left: nobody else will save this */
  gone: boolean
  list: Unsaved[]
}

let gone = false
window.addEventListener('pagehide', () => (gone = true))
window.addEventListener('pageshow', () => (gone = false))

/** Replace what this page has put there. False when there is no room for it. */
export function putUnsaved(list: Unsaved[]): boolean {
  if (list.length) return local.set(OWN, JSON.stringify({ gone, list } satisfies Left))
  local.remove(OWN)
  return true
}

/** What other pages have put there and not taken away again. */
export const leftBehind = (): (Left & { key: string })[] =>
  local
    .keys(KEY)
    .filter((key) => key !== OWN)
    .map((key) => ({ key, ...read(local.get(key)) }))

/** Another page has just gone, and could not save everything. */
export const onLeft = (f: () => void) => window.addEventListener('storage', (e) => e.key?.startsWith(KEY) && e.newValue?.startsWith('{"gone":true') && f())

function read(json: string | null): Left {
  try {
    const { gone, list } = JSON.parse(json ?? '') as Left
    return {
      gone,
      list: list.flatMap(({ doc, base, tried }) => {
        const d = readDoc(doc)
        return d ? { doc: d, base: readDoc(base) ?? undefined, tried: [...tried] } : []
      }),
    }
  } catch {
    return { gone: true, list: [] }
  }
}
