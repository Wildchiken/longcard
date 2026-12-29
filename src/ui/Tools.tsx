import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Composition } from '../engine/render'
import type { DocSettings, Ratio } from '../engine/types'
import { useLang, useT } from '../i18n'
import { baseOf, presetOf, stepsOf } from '../store/choose'
import { useDocs } from '../store/docs'
import { SIZE_STEPS, SPACE_STEPS, sized, spaced } from '../style/presets'
import { sameSpec, type StyleSpec } from '../style/spec'
import { Icon } from './icons'
import { BookOptions } from './BookOptions'
import { Choices, Row, useLinger } from './parts'
import { Save, useSaveLabel } from './Save'
import { useScreen } from './screen'
import { openSheet, useStep } from './steps'
import { StyleBoard } from './Styles'
import { Tune } from './Tune'
import { setBreaking, setTab, useView, type Tab } from './view'

// Everything that is chosen while looking at the picture. On a computer, a
// tablet and a phone lying down it is a column beside the picture, whose foot
// saves; on a phone held upright, a card under the thumb with a tab for each.

const useSettings = () => {
  const settings = useDocs((s) => s.doc!.settings)
  const set = useDocs((s) => s.setSettings)
  return [settings, set, (style: StyleSpec) => set({ style })] as const
}

function Palettes() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const [{ style }, , setStyle] = useSettings()
  const { palettes, spec } = presetOf(style)
  // a poster is seen as its sheet of colour, so show that and not the paper
  const solid = spec.detail.layout === 'cover'
  const on = palettes.findIndex((p) => sameSpec({ ...style, colors: p.colors }, style))
  return (
    <Choices
      className="pals"
      label={t('qPalette')}
      value={String(on)}
      onPick={(i) => setStyle({ ...style, colors: palettes[Number(i)].colors })}
      options={palettes.map((p, i) => ({
        id: String(i),
        name: p[lang],
        face: (
          <>
            <i className="pal" style={{ '--face': solid ? p.colors.accent : p.colors.bg, '--dot': solid ? p.colors.bg : p.colors.accent } as CSSProperties} />
            <span>{p[lang]}</span>
          </>
        ),
      }))}
    />
  )
}

function TextSteps() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const [s, , setStyle] = useSettings()
  const base = baseOf(s)
  const { size, space } = stepsOf(s.style, base)
  return (
    <>
      <Row label={t('qSize')}>
        <Choices
          label={t('qSize')}
          value={size?.id}
          options={SIZE_STEPS.map((x) => ({ id: x.id, name: x[lang], face: <span className={'aa aa-' + x.id}>{lang === 'zh' ? '字' : 'A'}</span> }))}
          onPick={(id) => setStyle({ ...s.style, size: sized(s.style, base, SIZE_STEPS.find((x) => x.id === id)!.k) })}
        />
      </Row>
      <Row label={t('qSpace')}>
        <Choices
          label={t('qSpace')}
          value={space?.id}
          options={SPACE_STEPS.map((x) => ({ id: x.id, name: x[lang] }))}
          onPick={(id) => setStyle({ ...s.style, size: spaced(s.style, base, SPACE_STEPS.find((x) => x.id === id)!) })}
        />
      </Row>
    </>
  )
}

const RATIOS: Ratio[] = ['3:4', '4:5', '1:1', '9:16']
const shape = (id: Ratio, name: string) => ({
  id,
  name,
  face: (
    <>
      <i className="shape" data-shape={id} />
      <span>{name}</span>
    </>
  ),
})

function Shapes() {
  const t = useT()
  const [s, set] = useSettings()
  return <Choices className="seg shapes" label={t('ratio')} value={s.ratio} options={RATIOS.map((r) => shape(r, r))} onPick={(ratio) => set({ ratio })} />
}

/** Keep the user's last card ratio while switching output formats. */
export function ModeSwitch() {
  const t = useT()
  const [s, set] = useSettings()
  return (
    <Choices
      className="seg mode"
      label={t('tabShape')}
      value={s.mode}
      options={(['long', 'cards', 'book'] as const).map((id) => ({ id, name: t(id === 'long' ? 'longShort' : id) }))}
      onPick={(mode: DocSettings['mode']) => {
        if (mode === s.mode) return
        setBreaking(false)
        setTab(mode === 'book' ? null : 'style')
        set({ mode })
      }}
    />
  )
}

function SaveButton({ comp, compact }: { comp: Composition | null; compact?: boolean }) {
  const label = useSaveLabel(comp)
  const current = useDocs((s) => !!comp && s.doc?.settings === comp.settings && s.doc.content === comp.content)
  const t = useT()
  return (
    <button className="btn primary save" aria-label={compact ? label : undefined} onClick={() => openSheet('save')} disabled={!current} aria-keyshortcuts="Meta+E Control+E">
      <Icon.save />
      {compact ? t('saveShort') : label}
    </button>
  )
}

/** The tools as a column. Fine-tuning and saving are pages of it, so that they
 *  cover neither the text nor the picture. */
export function ToolColumn({ comp, back, hidden }: { comp: Composition | null; back?: ReactNode; hidden?: boolean }) {
  const t = useT()
  const screen = useScreen()
  const sheet = useStep((s) => s.sheet)
  const { value: page, leaving } = useLinger(sheet === 'tune' || (sheet === 'save' && comp) ? sheet : null, 160)
  const mode = useDocs((s) => s.doc!.settings.mode)
  const breaking = useView((s) => s.breaking)
  return (
    <aside className="tools" aria-label={t('tools')} inert={hidden}>
      <div className="tools-main" inert={!!page && !leaving}>
        <div className="tools-modes">{back}<ModeSwitch /></div>
        <div className="tools-body">
          <StyleBoard go={!hidden && !!comp} rows={screen !== 'flat'} />
          <Palettes />
          <TextSteps />
          {mode === 'cards' && <Shapes />}
          {mode === 'book' && <BookOptions manuscript={comp} />}
          <div className="tools-pair">
            <button className="btn sm" onClick={() => openSheet('tune')}>
              <Icon.sliders /> {t('tune')}
            </button>
            {mode !== 'long' && (
              <button className="btn sm" aria-pressed={breaking} disabled={!comp} onClick={() => setBreaking(!breaking)}>
                <Icon.pagebreak /> {t('setBreaks')}
              </button>
            )}
          </div>
        </div>
        <footer className="tools-foot">
          <SaveButton comp={comp} />
        </footer>
      </div>
      {page === 'tune' && <Tune comp={comp} shell={ToolPage} leaving={leaving} />}
      {page === 'save' && comp && <Save comp={comp} shell={ToolPage} leaving={leaving} />}
    </aside>
  )
}

export interface ShellProps {
  name: string
  title: string
  onClose: () => void
  children: ReactNode
  foot?: ReactNode
  /** beside the title */
  side?: ReactNode
  leaving?: boolean
  /** a sheet that leaves the picture above it in use */
  quiet?: boolean
}

/** A page of the tools column, in the place of the first one. */
function ToolPage({ name, title, onClose, children, foot, side, leaving }: ShellProps) {
  const t = useT()
  const panel = useRef<HTMLElement>(null)
  // Progress changes while a file is being prepared. Focus the back button
  // once when opening, so those updates never take focus from another field.
  useLayoutEffect(() => {
    const el = panel.current
    if (leaving || !el) return
    const from = document.activeElement as HTMLElement | null
    el.querySelector<HTMLElement>('.tools-back')?.focus({ preventScroll: true })
    return () => {
      if (el.contains(document.activeElement) && from && from !== document.body) from.focus({ preventScroll: true })
    }
  }, [name, leaving])
  return (
    <section
      className={`tools-page is-${name}` + (leaving ? ' leaving' : '')}
      aria-label={title}
      ref={panel}
      onKeyDown={(e) => {
        if (leaving || e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing) return
        e.stopPropagation()
        onClose()
      }}
    >
      <header className="tools-head">
        <button className="btn ghost sm tools-back" onClick={onClose}>
          <Icon.back />
          {t('tabStyle')}
        </button>
        <h2>{title}</h2>
        {side}
      </header>
      <div className="tools-body">{children}</div>
      {foot && <footer className="tools-foot">{foot}</footer>}
    </section>
  )
}

const TABS: { id: Tab; icon: () => ReactNode }[] = [
  { id: 'style', icon: Icon.tStyle },
  { id: 'color', icon: Icon.tColor },
  { id: 'text', icon: Icon.tText },
  { id: 'shape', icon: Icon.tFrame },
]

/** Keep the save action in reach while a tool is expanded. */
export function ToolCard({ comp }: { comp: Composition | null }) {
  const t = useT()
  const open = useView((s) => s.tab)
  const looking = useStep((s) => s.look)
  const mode = useDocs((s) => s.doc!.settings.mode)
  const cards = mode !== 'long'
  const tab = open === 'shape' && !cards ? null : open
  const name = { style: t('tabStyle'), color: t('tabColor'), text: t('tabText'), shape: t(mode === 'book' ? 'bookPaper' : 'tabShape') }
  return (
    <>
      <div className="kit" data-open={tab ?? undefined}>
        <div className="kit-pane" hidden={tab !== 'style'}>
          <button className="all-styles" aria-haspopup="dialog" aria-label={t('allStyles')} onClick={() => openSheet('styles')}>
            <Icon.grid /><span>{t('allStylesShort')}</span>
          </button>
          <StyleBoard go={looking && !!comp && tab === 'style'} rows={false} />
        </div>
        {tab === 'color' && (
          <div className="kit-pane">
            <Palettes />
          </div>
        )}
        {tab === 'text' && (
          <div className="kit-pane">
            <TextSteps />
          </div>
        )}
        {tab === 'shape' && (
          <div className="kit-pane">
            {mode === 'book' ? <BookOptions compact manuscript={comp} /> : <Shapes />}
          </div>
        )}
        <div className="kit-actions">
        <nav className="tabs" aria-label={t('tools')}>
          {TABS.filter((x) => x.id !== 'shape' || cards).map((x) => (
            <button key={x.id} aria-expanded={tab === x.id} onClick={() => setTab(tab === x.id ? null : x.id)}>
              <x.icon />
              <span>{name[x.id]}</span>
            </button>
          ))}
          <button aria-haspopup="dialog" onClick={() => openSheet('tune')}>
            <Icon.sliders />
            <span>{t('tune')}</span>
          </button>
        </nav>
        <SaveButton comp={comp} compact />
        </div>
      </div>
    </>
  )
}
