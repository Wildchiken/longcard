import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import type { Composition } from '../engine/render'
import { downloadFile } from '../engine/share'
import type { Block } from '../engine/types'
import { useLang, useT, type Key } from '../i18n'
import { baseOf, presetOf, resetStyle } from '../store/choose'
import { fontUsers, useDocs } from '../store/docs'
import { useStyles, writeTemplates } from '../store/styles'
import { chosenOf, isLive, optionsOf, type Setting } from '../style/live'
import { presetById } from '../style/presets'
import { type DETAIL_OPTIONS, FONT_CHOICES, mergeSpec, readStyleFile, sameSpec, SIZE_RANGE, styleFile, type SpecPatch, type StyleSpec } from '../style/spec'
import { loadLetters } from '../engine/fonts'
import { useToast } from './hooks'
import { Icon } from './icons'
import { OPTION_LABELS } from './labels'
import { Choices, Toggle } from './parts'
import { Peek, wordsOf, type Words } from './Peek'
import { blame } from './SaveNotice'
import { showBlock } from './sight'
import { closeSheet } from './steps'
import type { ShellProps } from './Tools'

type Kind = keyof typeof DETAIL_OPTIONS

/** The first block that a setting changes, so that it can be watched. */
const WHERE: Partial<Record<string, (b: Block) => boolean>> = {
  title: (b) => b.type === 'heading' && b.level === 1,
  h2: (b) => b.type === 'heading' && b.level > 1,
  body: (b) => b.type === 'paragraph' && !b.quote,
  quote: (b) => b.quote > 0,
  list: (b) => b.type === 'listItem',
  hr: (b) => b.type === 'hr',
  mark: (b) => 'runs' in b && b.runs.some((r) => r.mark),
}
const ABOUT: Record<string, string> = { titleAlign: 'title', titleDeco: 'title', meta: 'title', masthead: 'title', lead: 'body', line: 'body', para: 'body', titleGap: 'title', indent: 'body', justify: 'body', dropCap: 'body', headingBold: 'title' }
const MISSING: Record<string, Key> = { h2: 'noneH2', quote: 'noneQuote', list: 'noneList', hr: 'noneHr', mark: 'noneMark' }

interface Ctx {
  spec: StyleSpec
  /** the same, a moment later, for the small pictures */
  calm: StyleSpec
  set: (p: SpecPatch) => void
  /** bring what a setting is about into view */
  show: (about: string) => void
  has: (about: string) => boolean
  words: Words
  styleId: string
}

function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  // what is inside is drawn only once it is looked at
  const [seen, setSeen] = useState(!!open)
  return (
    <details className="sec" open={open} onToggle={(e) => e.currentTarget.open && setSeen(true)}>
      <summary>
        {title}
        <Icon.chevron />
      </summary>
      <div className="sec-body">{seen && children}</div>
    </details>
  )
}

function Slider({ label, k, c }: { label: string; k: keyof StyleSpec['size']; c: Ctx }) {
  if (!isLive(c.spec, `size.${k}`)) return null
  const [min, max, step] = SIZE_RANGE[k]
  const v = c.spec.size[k]
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        style={{ '--at': (v - min) / (max - min) } as CSSProperties}
        onChange={(e) => {
          c.set({ size: { [k]: Number(e.target.value) } })
          c.show(ABOUT[k] ?? k)
        }}
      />
      <output>{step < 0.1 ? v.toFixed(2) : Math.round(v * 10) / 10}</output>
    </label>
  )
}

/** One setting, its options as small pictures. */
function Looks({ label, k, c }: { label: string; k: Kind; c: Ctx }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  if (!isLive(c.spec, k)) return null
  const names = OPTION_LABELS[k] as Record<string, { zh: string; en: string }>
  const options = optionsOf(c.spec, k)
  const about = ABOUT[k] ?? k
  return (
    <div className="field">
      <span className="label">
        {label}
        {MISSING[about] && !c.has(about) && <small>{t(MISSING[about])}</small>}
      </span>
      <Choices
        className="looks"
        label={label}
        value={chosenOf(c.spec, k)}
        onPick={(o) => {
          c.set({ detail: { [k]: o } as SpecPatch['detail'] })
          c.show(about)
        }}
        options={options.map((o) => ({
          id: o,
          name: names[o][lang],
          face: (
            <>
              <Peek kind={k} spec={mergeSpec(c.calm, { detail: { [k]: o } as SpecPatch['detail'] })} styleId={c.styleId} words={c.words} />
              <span>{names[o][lang]}</span>
            </>
          ),
        }))}
      />
    </div>
  )
}

function Flag({ label, k, c }: { label: string; k: 'indent' | 'justify' | 'dropCap' | 'headingBold' | 'meta' | 'lead'; c: Ctx }) {
  if (!isLive(c.spec, k)) return null
  return (
    <Toggle
      label={label}
      on={c.spec.detail[k]}
      set={(v) => {
        c.set({ detail: { [k]: v } })
        c.show(ABOUT[k])
      }}
    />
  )
}

const COLORS: [keyof StyleSpec['colors'], Key][] = [
  ['bg', 'cBg'],
  ['text', 'cText'],
  ['heading', 'cHeading'],
  ['accent', 'cAccent'],
  ['muted', 'cMuted'],
]

function useCalm<T>(value: T, ms: number) {
  const [v, set] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => set(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function Tune({ comp, shell: Shell, leaving }: { comp: Composition | null; shell: ComponentType<ShellProps>; leaving: boolean }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const settings = useDocs((s) => s.doc!.settings)
  const setSettings = useDocs((s) => s.setSettings)
  const spec = settings.style
  const base = baseOf(settings)
  const calm = useCalm(spec, 250)
  const blocks = comp?.blocks
  const words = useMemo(() => wordsOf(blocks ?? [], lang), [blocks, lang])
  const find = (about: string) => blocks?.find(WHERE[about] ?? (() => false))
  const c: Ctx = {
    spec,
    calm,
    words,
    styleId: settings.styleId,
    set: (p) => setSettings({ style: mergeSpec(useDocs.getState().doc!.settings.style, p) }),
    has: (about) => !!find(about),
    show: (about) => {
      const at = find(about)?.at
      if (at) showBlock(at)
    },
  }
  const live = (...ks: Setting[]) => ks.some((k) => isLive(spec, k))

  return (
    <Shell
      name="tune"
      title={t('tune')}
      onClose={closeSheet}
      quiet
      leaving={leaving}
      side={
        !sameSpec(base, spec) && (
          <button className="btn sm" onClick={resetStyle}>
            <Icon.reset /> {t('resetStyle')}
          </button>
        )
      }
    >
      <Section title={t('secSize')} open>
        <Slider label={t('szTitle')} k="title" c={c} />
        <Slider label={t('szH2')} k="h2" c={c} />
        <Slider label={t('szBody')} k="body" c={c} />
        <Slider label={t('szLine')} k="line" c={c} />
        <Slider label={t('szPara')} k="para" c={c} />
        <Fonts c={c} />
      </Section>

      <Section title={t('secColor')}>
        <div className="colors">
          {COLORS.filter(([k]) => live(`colors.${k}`)).map(([k, name]) => (
            <label key={k} className="color">
              <input type="color" value={spec.colors[k]} onChange={(e) => c.set({ colors: { [k]: e.target.value } })} />
              <span>{t(name)}</span>
            </label>
          ))}
        </div>
      </Section>

      <Section title={t('secTitle')}>
        <Looks label={t('dTitleDeco')} k="titleDeco" c={c} />
        <Looks label={t('dTitleAlign')} k="titleAlign" c={c} />
        <Flag label={t('dHeadingBold')} k="headingBold" c={c} />
        <Flag label={t('dMeta')} k="meta" c={c} />
        <Slider label={t('szTitleGap')} k="titleGap" c={c} />
      </Section>

      <Section title={t('secParts')}>
        <Looks label={t('dH2')} k="h2" c={c} />
        <Looks label={t('dQuote')} k="quote" c={c} />
        <Looks label={t('dList')} k="list" c={c} />
        <Looks label={t('dMark')} k="mark" c={c} />
        <Looks label={t('dHr')} k="hr" c={c} />
        <Flag label={t('dIndent')} k="indent" c={c} />
        <Flag label={t('dJustify')} k="justify" c={c} />
        <Flag label={t('dLead')} k="lead" c={c} />
        <Flag label={t('dDropCap')} k="dropCap" c={c} />
      </Section>

      <Section title={t('secPaper')}>
        <Looks label={t('dPaper')} k="paper" c={c} />
        <Looks label={t('dFrame')} k="frame" c={c} />
        <Slider label={t('szPadX')} k="padX" c={c} />
        <Slider label={t('szPadY')} k="padY" c={c} />
      </Section>

      <Section title={t(settings.mode === 'cards' ? 'secEdges' : 'secEdgesLong')}>
        <Looks label={t('dMasthead')} k="masthead" c={c} />
        <Looks label={t('dEndMark')} k="endMark" c={c} />
        {settings.mode === 'cards' && (
          <>
            {/* these begin on the first card */}
            {!['letter', 'diary', 'review', 'year', 'invite', 'recipe', 'entry', 'trip', 'line', 'essay', 'caption', 'roll', 'film', 'tiles'].includes(settings.style.detail.layout) && <Toggle label={t('cover')} on={settings.cover} set={(cover) => setSettings({ cover })} />}
            {settings.cover && <Looks label={t('dCover')} k="cover" c={c} />}
            <Toggle label={t('pageNumbers')} on={settings.pageNumbers} set={(pageNumbers) => setSettings({ pageNumbers })} />
            {settings.pageNumbers && <Looks label={t('dNumber')} k="number" c={c} />}
            <Looks label={t('dFooter')} k="footer" c={c} />
          </>
        )}
        <Toggle label={t('date')} on={settings.showDate} set={(showDate) => setSettings({ showDate })} />
      </Section>

      <Mine c={c} />
    </Shell>
  )
}

/** The typefaces, each name set in its own. */
function Fonts({ c }: { c: Ctx }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const toast = useToast((s) => s.show)
  const { fonts, addFont, removeFont } = useStyles()
  const input = useRef<HTMLInputElement>(null)
  /** a font that texts are set in: asked once more before it goes */
  const [sure, setSure] = useState('')
  useEffect(() => void loadLetters(new Map(FONT_CHOICES.map((f) => [`400 15px ${f.family.map((x) => `"${x}"`).join(', ')}`, new Set(f[lang])])), 2), [lang])
  const options = [
    ...FONT_CHOICES.map((f) => ({ id: f.key, name: f[lang], face: <span style={{ fontFamily: f.family.map((x) => `"${x}"`).join(', ') }}>{f[lang]}</span> })),
    ...fonts.map((f) => ({ id: `custom:${f.id}` as const, name: f.name, face: <span style={{ fontFamily: `"LC User ${f.id}"` }}>{f.name}</span> })),
  ]
  const add = async (file: File | undefined) => {
    if (!file) return
    try {
      const f = await addFont(file)
      c.set({ fonts: { body: `custom:${f.id}` } })
      toast(t('fUploaded', { name: f.name }))
    } catch (e) {
      toast(t(blame(e, 'fBad')))
    }
  }
  const drop = (id: string) => void removeFont(id).catch((e) => toast(t(blame(e, 'notStored'))))
  return (
    <>
      {(['heading', 'body'] as const).map((k) => (
        <div className="field" key={k}>
          <span className="label">{t(k === 'heading' ? 'fHeading' : 'fBody')}</span>
          <Choices
            className="chips"
            label={t(k === 'heading' ? 'fHeading' : 'fBody')}
            value={c.spec.fonts[k]}
            options={options}
            onPick={(id) => {
              c.set({ fonts: { [k]: id } })
              c.show(k === 'heading' ? 'title' : 'body')
            }}
          />
        </div>
      ))}
      <input ref={input} type="file" hidden accept=".ttf,.otf,.woff,.woff2,font/*" onChange={(e) => (void add(e.target.files?.[0]), (e.target.value = ''))} />
      <button className="btn wide" onClick={() => input.current?.click()}>
        <Icon.upload /> {t('fUpload')}
      </button>
      <p className="hint">{t('fUploadHint')}</p>
      {fonts.length > 0 && (
        <ul className="mini-list">
          {fonts.map((f) => (
            <li key={f.id}>
              <span>{f.name}</span>
              <button className="btn ghost icon sm" aria-label={`${t('delete')} ${f.name}`} onClick={() => (fontUsers(f.id) ? setSure(sure === f.id ? '' : f.id) : drop(f.id))}>
                <Icon.trash />
              </button>
              {sure === f.id && (
                <div className="sure" role="alert">
                  <p className="hint">{t('fontUsed', { n: fontUsers(f.id) })}</p>
                  <button className="btn sm" onClick={() => (setSure(''), drop(f.id))}>
                    {t('delete')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Styles of one's own: kept under a name, passed on as a file. */
function Mine({ c }: { c: Ctx }) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const setSettings = useDocs((s) => s.setSettings)
  const toast = useToast((s) => s.show)
  const { templates, saveTemplate, updateTemplate, removeTemplate, setDefault } = useStyles()
  const [name, setName] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { spec, styleId } = c
  const mine = templates.find((x) => 'tpl:' + x.id === styleId)
  const called = mine?.spec.name ?? presetById(styleId)?.[lang] ?? presetOf(spec)[lang]

  const save = () => {
    const nm = name.trim() || `${called} ${templates.length + 1}`
    const tpl = saveTemplate({ ...spec, name: nm })
    setSettings({ styleId: 'tpl:' + tpl.id, style: tpl.spec })
    setName('')
    toast(t('tplSaved', { name: nm }))
  }
  const remove = (id: string) => {
    const before = templates
    const was = useDocs.getState().doc!.settings
    const gone = templates.find((x) => x.id === id)!
    removeTemplate(id)
    // the text keeps its look, as a changed version of the built-in style
    if (was.styleId === 'tpl:' + id) setSettings({ styleId: presetOf(was.style).id })
    toast(t('deleted', { title: gone.spec.name }), {
      label: t('undo'),
      run: () => {
        writeTemplates(before)
        if (was.styleId === 'tpl:' + id) setSettings({ styleId: was.styleId })
      },
    })
  }
  const read = async (file: File | undefined) => {
    if (!file) return
    const got = readStyleFile(await file.text())
    if (!got) return toast(t('tplBad'))
    const nm = got.name || file.name.replace(/\.[^.]+$/, '')
    const tpl = saveTemplate({ ...got, name: nm })
    setSettings({ styleId: 'tpl:' + tpl.id, style: tpl.spec })
    toast(t('tplImported', { name: nm }))
  }

  return (
    <Section title={t('mine')}>
      <div className="row-field">
        <input className="input" aria-label={t('tplName')} placeholder={t('tplName')} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save()} />
        <button className="btn primary" onClick={save}>
          {t('tplSave')}
        </button>
      </div>
      {mine && !sameSpec(mine.spec, spec) && (
        <button
          className="btn wide"
          onClick={() => {
            updateTemplate(mine.id, { ...spec, name: mine.spec.name })
            toast(t('tplUpdated'))
          }}
        >
          {t('tplUpdate', { name: mine.spec.name })}
        </button>
      )}
      <button
        className="btn wide"
        onClick={() => {
          setDefault(styleId, spec)
          toast(t('tplDefaultSet'))
        }}
      >
        {t('tplDefault')}
      </button>
      {templates.length > 0 && (
        <ul className="mini-list">
          {templates.map((x) => (
            <li key={x.id}>
              <span>{x.spec.name}</span>
              <button className="btn ghost icon sm" aria-label={`${t('delete')} ${x.spec.name}`} onClick={() => remove(x.id)}>
                <Icon.trash />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="two">
        <button className="btn" onClick={() => downloadFile(new File([styleFile({ ...spec, name: called })], `${called}.longcard.json`, { type: 'application/json' }))}>
          <Icon.download /> {t('tplExport')}
        </button>
        <input ref={input} type="file" hidden accept=".json,application/json" onChange={(e) => (void read(e.target.files?.[0]), (e.target.value = ''))} />
        <button className="btn" onClick={() => input.current?.click()}>
          <Icon.upload /> {t('tplImport')}
        </button>
      </div>
      <p className="hint">{t('tplHint')}</p>
    </Section>
  )
}
