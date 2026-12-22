import { uid, type Doc } from './db'
import { local } from './local'
import type { Draft } from './merge'
import { readDoc } from './read'

// What is not in the database yet. The database needs time, and a page that is
// closed or crashes gets none; localStorage writes at once, and the next page
// takes it from there. Every page has a place of its own, and a lock of the
// same name that the browser keeps until the page is gone, however it ends.

const KEY = 'lc.unsaved.'
const OWN = KEY + uid().slice(0, 8)

export type Unsaved = Draft & { doc: Doc }

navigator.locks?.request(OWN, () => new Promise(() => undefined)).catch(() => undefined)

async function openPages(): Promise<string[]> {
  try {
    const { held } = await navigator.locks.query()
    return held!.map((l) => l.name!).filter((name) => name.startsWith(KEY))
  } catch {
    return []
  }
}

/** Is this the only page of the app that is open? */
export const alone = async () => (await openPages()).length === 1

// the browser may keep a page that has been left for a while, lock and all
let gone = false
window.addEventListener('pagehide', () => (gone = true))
window.addEventListener('pageshow', () => (gone = false))

/** Replace what this page has put there. False when there is no room for it. */
export function putUnsaved(list: Unsaved[]): boolean {
  const put = (list: Unsaved[]) => local.set(OWN, JSON.stringify({ gone, list }))
  // The words of before take as much room as those of now. Without them nothing
  // is lost: the worst is a second text where one would have done.
  if (list.length) return put(list) || put(list.map((u) => ({ ...u, base: u.base && { ...u.base, content: '' } })))
  local.remove(OWN)
  return true
}

/** What pages that are gone could not store any more. */
export async function leftBehind(): Promise<{ key: string; list: Unsaved[] }[]> {
  const keys = local.keys(KEY).filter((key) => key !== OWN)
  if (!keys.length) return []
  const open = await openPages()
  return keys.map((key) => ({ key, ...read(local.get(key)) })).filter((x) => x.gone || !open.includes(x.key))
}

/** Leave this much of it to a later look. */
export function keepLeft(key: string, list: Unsaved[]) {
  if (list.length) local.set(key, JSON.stringify({ gone: true, list }))
  else local.remove(key)
}

/** Another page has just gone, and could not store everything. */
export const onLeft = (f: () => void) => window.addEventListener('storage', (e) => e.key?.startsWith(KEY) && e.newValue?.startsWith('{"gone":true') && f())

/** All of it as it stands there, of every page. */
export const allUnsaved = () => local.keys(KEY).map(local.get).join()

function read(json: string | null): { gone: boolean; list: Unsaved[] } {
  try {
    const { gone, list } = JSON.parse(json ?? '') as { gone: boolean; list: Unsaved[] }
    return {
      gone,
      list: list.flatMap(({ doc, base, tried, other }) => {
        const d = readDoc(doc)
        return d ? { doc: d, base: readDoc(base) ?? undefined, tried: [...tried], other } : []
      }),
    }
  } catch {
    return { gone: true, list: [] }
  }
}
