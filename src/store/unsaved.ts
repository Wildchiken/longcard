import { uid, type Doc } from './db'
import { local } from './local'
import type { Draft } from './merge'
import { readDoc } from './read'

// What is not in the database yet when a page goes away. The database gets no
// time to finish then, but localStorage writes at once; the next page takes it
// from there. Every page has a place of its own: two can go at the same time.

const KEY = 'lc.unsaved.'
const OWN = KEY + uid().slice(0, 8)

export type Unsaved = Draft & { doc: Doc }

/** Replace what this page has put there. False when there is no room for it. */
export function putUnsaved(list: Unsaved[]): boolean {
  if (list.length) return local.set(OWN, JSON.stringify(list))
  local.remove(OWN)
  return true
}

/** What other pages have put there and not taken away again. */
export function leftBehind(): { key: string; list: Unsaved[] }[] {
  return local
    .keys(KEY)
    .filter((key) => key !== OWN)
    .map((key) => ({ key, list: read(local.get(key)) }))
}

function read(json: string | null): Unsaved[] {
  try {
    const list = JSON.parse(json ?? '') as Unsaved[]
    return list.flatMap(({ doc, base, tried }) => {
      const d = readDoc(doc)
      return d ? { doc: d, base: readDoc(base) ?? undefined, tried: [...tried] } : []
    })
  } catch {
    return []
  }
}
