import type { MouseEvent, ReactNode } from 'react'
import type { ListKind, Tag } from '../editor/format'
import { useT, type Key } from '../i18n'
import { Icon } from './icons'
import { Popover } from './parts'

/** What the caret is in. */
export interface Here {
  block: Tag
  list: ListKind | null
  quote: boolean
  mark: boolean
  bold: boolean
  /** only headings, which are bold as they are */
  heads: boolean
}

export interface Doing {
  block: (tag: Tag) => void
  bold: () => void
  mark: () => void
  quote: () => void
  list: (kind: ListKind) => void
  divider: () => void
  pageBreak: () => void
  photos: () => void
}

const keep = (e: MouseEvent) => e.preventDefault() // the caret, and the keyboard, stay where they are

const apple = /Mac|iPhone|iPad/.test(navigator.platform)
/** A shortcut as it is written on this computer: "⇧⌘H" or "Ctrl+Shift+H". */
const keys = (k: string) => (apple ? k : k.replace('⌥⌘', 'Ctrl+Alt+').replace('⇧⌘', 'Ctrl+Shift+').replace('⌘', 'Ctrl+'))

const HEADS = [
  ['H1', 'h1', '⌥⌘1'],
  ['H2', 'h2', '⌥⌘2'],
  ['H3', 'h3', '⌥⌘3'],
] as const
const LISTS: [ListKind, Key, () => ReactNode, string?][] = [
  ['UL', 'list', Icon.list, '⇧⌘8'],
  ['OL', 'numbered', Icon.numbers, '⇧⌘7'],
  ['TASK', 'todo', Icon.todo],
]

function Tool({ name, on, run, icon: Face, children, short, tray, off }: { name: string; on?: boolean; run: () => void; icon?: () => ReactNode; children?: ReactNode; short?: string; tray?: boolean; off?: boolean }) {
  return (
    <button className="tool" title={tray ? undefined : short ? `${name} ${keys(short)}` : name} aria-label={name} aria-pressed={on} aria-disabled={off} onMouseDown={keep} onClick={run}>
      {Face && <Face />}
      {children}
      {tray && <span>{name}</span>}
    </button>
  )
}

export function DeskBar({ here, doing, before, after }: { here: Here; doing: Doing; before?: ReactNode; after?: ReactNode }) {
  const t = useT()
  const Now = LISTS.find(([kind]) => kind === here.list)?.[2] ?? Icon.list
  return (
    <div className="toolbar" role="toolbar" aria-label={t('format2')}>
      {before}
      {HEADS.map(([tag, name, short]) => (
        <Tool key={tag} name={t(name)} short={short} on={here.block === tag} run={() => doing.block(here.block === tag ? 'P' : tag)}>
          {tag}
        </Tool>
      ))}
      <span className="tool-sep" />
      <Tool name={t('bold')} short="⌘B" icon={Icon.bold} on={here.bold} off={here.heads} run={doing.bold} />
      <Tool name={t('mark')} short="⇧⌘H" icon={Icon.mark} on={here.mark} run={doing.mark} />
      <Tool name={t('quote')} icon={Icon.quote} on={here.quote} run={doing.quote} />
      <Popover
        className="list-pop"
        button={(p) => (
          <button className="tool" title={t('lists')} aria-label={t('lists')} aria-pressed={!!here.list} onMouseDown={keep} {...p}>
            <Now />
            <Icon.chevron />
          </button>
        )}
      >
        {(close) =>
          LISTS.map(([kind, name, Face, short]) => (
            <button key={kind} aria-pressed={here.list === kind} onMouseDown={keep} onClick={() => (close(), doing.list(kind))}>
              <Face />
              <span>{t(name)}</span>
              {short && <kbd>{keys(short)}</kbd>}
            </button>
          ))
        }
      </Popover>
      <span className="tool-sep" />
      <Tool name={t('divider')} icon={Icon.divider} run={doing.divider} />
      <Tool name={t('imageInsert')} icon={Icon.image} run={doing.photos} />
      <Tool name={t('pageBreak')} icon={Icon.pagebreak} run={doing.pageBreak} />
      {after}
    </div>
  )
}

/** A card above the keyboard; the tray with the formats takes the keyboard's place. */
export function PhoneBar({ here, doing, tray, setTray, after }: { here: Here; doing: Doing; tray: boolean; setTray: (on: boolean) => void; after?: ReactNode }) {
  const t = useT()
  return (
    <div className={'pcard' + (tray ? ' open' : '')}>
      {tray && (
        <div className="fmt-tray" role="toolbar" aria-label={t('format2')}>
          <div className="seg fmt-blocks">
            {([['P', 'body'], ...HEADS] as const).map(([tag, name]) => (
              <button key={tag} aria-pressed={here.block === tag} onMouseDown={keep} onClick={() => here.block !== tag && doing.block(tag)}>
                {t(name)}
              </button>
            ))}
          </div>
          <div className="fmt-marks">
            <Tool tray name={t('bold')} icon={Icon.bold} on={here.bold} off={here.heads} run={doing.bold} />
            <Tool tray name={t('mark')} icon={Icon.mark} on={here.mark} run={doing.mark} />
            <Tool tray name={t('quote')} icon={Icon.quote} on={here.quote} run={doing.quote} />
            <Tool tray name={t('divider')} icon={Icon.divider} run={doing.divider} />
            {LISTS.map(([kind, name, Face]) => (
              <Tool key={kind} tray name={t(name)} icon={Face} on={here.list === kind} run={() => doing.list(kind)} />
            ))}
            <Tool tray name={t('pageBreak')} icon={Icon.pagebreak} run={doing.pageBreak} />
          </div>
        </div>
      )}
      <div className="pbar" role="toolbar" aria-label={t('write')}>
        <button className="tool aa" aria-label={t(tray ? 'keyboard' : 'format2')} aria-pressed={tray} onMouseDown={keep} onClick={() => setTray(!tray)}>
          {tray ? <Icon.keyboard /> : 'Aa'}
        </button>
        <Tool name={t('list')} icon={Icon.list} on={here.list === 'UL'} run={() => doing.list('UL')} />
        <Tool name={t('imageInsert')} icon={Icon.image} run={doing.photos} />
        <Tool name={t('pageBreak')} icon={Icon.pagebreak} run={doing.pageBreak} />
        {after}
      </div>
    </div>
  )
}
