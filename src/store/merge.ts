import type { DocSettings } from '../engine/types'
import type { Doc } from './db'

/** Where a text that is not stored yet started from. */
export interface Draft {
  base?: Doc
  /** the versions (`updatedAt`) this tab tried to store since: a try that failed may have gone through after all */
  tried: number[]
  /** its id if it has to become a text of its own; decided beforehand, so that this happens once however often it is tried */
  other: string
}

/** Does this version come from here, or was the draft made from it? Any other is the work of another tab. */
export const knows = ({ base, tried }: Draft, now: Doc) => now.updatedAt === base?.updatedAt || tried.includes(now.updatedAt)

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * What to store for `mine`, now that `now` is there. Another tab may have put
 * it there since: whatever only one of the two changed is taken over, and
 * where both changed the words, mine becomes a text of its own.
 */
export function merge(mine: Doc, draft: Draft, now: Doc | null): Doc {
  if (!now || knows(draft, now)) return mine
  const { base, other } = draft
  const wrote = mine.content !== base?.content && mine.content !== now.content
  if (wrote && now.content !== base?.content) return { ...mine, id: other }
  const { content, title } = wrote ? mine : now
  const changed = (Object.keys(mine.settings) as (keyof DocSettings)[]).filter((k) => !same(mine.settings[k], base?.settings[k]))
  const settings = { ...now.settings, ...Object.fromEntries(changed.map((k) => [k, mine.settings[k]])) }
  // whoever still works on a text that was deleted elsewhere has it back
  return { ...now, content, title, settings, deletedAt: mine.deletedAt, updatedAt: Math.max(mine.updatedAt, now.updatedAt) + 1 }
}
