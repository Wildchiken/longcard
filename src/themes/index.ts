import { poster, riso } from './experimental'
import { journal, kraft } from './handmade'
import { folio, weekly } from './magazine'
import { night, plain } from './minimal'
import type { Family, Theme } from './types'

export const THEMES: Theme[] = [folio, weekly, journal, kraft, plain, night, poster, riso]

export const FAMILIES: { id: Family; zh: string; en: string }[] = [
  { id: 'magazine', zh: '杂志书籍', en: 'Editorial' },
  { id: 'handmade', zh: '手作纸张', en: 'Handmade' },
  { id: 'minimal', zh: '极简', en: 'Minimal' },
  { id: 'experimental', zh: '实验', en: 'Experimental' },
]

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

export type { Theme, Family }
