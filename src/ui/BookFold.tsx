import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { drawFold } from '../book/diagram'
import { faceCanvas } from '../book/draw'
import { clamp, sheet } from '../book/geometry'
import { complete, type Composition } from '../engine/render'
import { useLang, useT } from '../i18n'
import { useBookSize } from './BookCanvas'
import { useMedia } from './hooks'
import { Icon } from './icons'
import { useStep } from './steps'

const zh = [
  ['压出八格', '把纸横放，图文朝上。让左右短边合拢，再对折一次，打开。上下长边对折再展开，压出八个一样大的格子。'],
  ['对折剪一刀', '让左右短边再次合拢，图文朝外。从对折处的中点沿横折痕剪到第一道竖折痕。只剪一格宽，两层一起剪。'],
  ['展开看切口', '摊开纸，切口横穿中间两格，两端各留一格相连。封面在右下角。'],
  ['沿长边折起', '把上半张纸向背后折，上下两条长边对齐。图文在外，切口朝上。'],
  ['向中间推', '捏住左右两端向中间推，撑开切口，让中间的空隙变成菱形。'],
  ['折成十字', '继续把两端推近，直到中间的折痕相遇。从上面看，四片书页排成十字。'],
  ['合上小书', '找到封面，把另外三片依次收在封面后。对齐书角，沿书脊压平。'],
]

const en = [
  [
    'Crease eight panels',
    'With the print facing up, bring the short edges together. Fold once more in the same direction, open out, then fold long edge to long edge and open again.',
  ],
  ['Make one cut', 'Fold short edge to short edge, print outside. Cut both layers from the middle of the folded edge to the first vertical crease.'],
  ['Open the sheet', 'The slit runs across the middle two panels. Leave both ends intact. Turn the sheet so the cover is at bottom right.'],
  ['Fold lengthwise', 'Fold the top half behind the bottom half, print outside. Stand the strip with the slit at the top.'],
  ['Push both ends in', 'Press the short ends toward each other until the opening looks like a diamond.'],
  ['Make a cross', 'Keep pushing until the middle folds touch. The four leaves form a cross seen from above.'],
  ['Close the book', 'Find the front cover. Wrap the other three leaves behind it, align the corners and press the spine.'],
]

function Scene({ comp, volume, time, label }: { comp: Composition; volume: number; time: number; label: string }) {
  const [ref, { w, h }] = useBookSize()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [faces, setFaces] = useState<HTMLCanvasElement[]>([])
  const [orbit, setOrbit] = useState(0)
  const drag = useRef<number | null>(null)
  const turnable = time > 3 && time < 6
  useEffect(() => {
    let alive = true
    let pictures: HTMLCanvasElement[] = []
    void complete(comp, 0).then(() => {
      if (!alive) return
      pictures = Array.from({ length: 8 }, (_, i) => faceCanvas(comp, 8 * volume + i, 560))
      setFaces(pictures)
    })
    return () => {
      alive = false
      for (const c of pictures) c.width = c.height = 0
    }
  }, [comp, volume])
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !w || !h || !faces[0]?.width) return
    const ratio = Math.min(devicePixelRatio || 1, 2)
    if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
      el.width = Math.round(w * ratio)
      el.height = Math.round(h * ratio)
    }
    const ctx = el.getContext('2d')!
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const width = w * (0.96 - 0.23 * clamp(1 - Math.abs(4 - time), 0, 1)),
      height = h * 0.93
    drawFold(
      ctx,
      { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height },
      time,
      1 / sheet(comp.settings.bookPaper).ratio,
      faces,
      false,
      turnable ? orbit : 0,
    )
  }, [comp, time, faces, w, h, orbit, turnable])
  return (
    <div className="book-space book-model" ref={ref}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={turnable ? 'turnable' : ''}
        onPointerDown={(e) => {
          if (!turnable) return
          drag.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (drag.current === null) return
          const dx = e.clientX - drag.current
          setOrbit((v) => clamp(v - dx * 0.007, -0.76, 0.76))
          drag.current = e.clientX
        }}
        onLostPointerCapture={() => {
          drag.current = null
          setOrbit(0)
        }}
      />
    </div>
  )
}

export function BookFold({ comp, volume }: { comp: Composition; volume: number }) {
  const t = useT()
  const steps = useLang((s) => s.lang) === 'zh' ? zh : en
  const sheetOpen = useStep((s) => s.sheet !== null)
  const reduce = useMedia('(prefers-reduced-motion: reduce)')
  const [time, setTime] = useState(0)
  const [playing, play] = useState(false)
  const [goal, setGoal] = useState(0)
  const at = useRef(0)
  const i = Math.round(time)
  const seek = (n: number) => {
    play(false)
    at.current = n
    setTime(n)
    setGoal(n)
  }
  useEffect(() => {
    const from = at.current
    if (sheetOpen && playing) {
      seek(from)
      return
    }
    if (from === goal) return
    let id = 0,
      timer = 0
    const start = performance.now()
    const next = () => {
      if (playing && goal < 6) setGoal(goal + 1)
      else play(false)
    }
    const draw = (now: number) => {
      const k = reduce ? 1 : clamp((now - start) / (playing ? 1550 : 640), 0, 1)
      at.current = k === 1 ? goal : from + (goal - from) * k
      setTime(at.current)
      if (k < 1) id = requestAnimationFrame(draw)
      else if (!reduce && playing && goal < 6) timer = window.setTimeout(next, 1850)
      else next()
    }
    // Nothing is moving while the reader considers a step. Do not keep an
    // animation loop running during these pauses or under reduced motion.
    if (reduce) timer = window.setTimeout(() => draw(performance.now()), playing ? 3400 : 0)
    else id = requestAnimationFrame(draw)
    const hidden = () => {
      if (document.hidden) seek(at.current)
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [goal, playing, reduce, sheetOpen])
  const jump = (n: number) => {
    if (reduce || n === goal || n === at.current) return seek(n)
    play(false)
    setGoal(n)
  }
  return (
    <div className="book-fold">
      <Scene comp={comp} volume={volume} time={time} label={steps[i][1]} />
      <section className="book-explain">
        <div className="book-track">
          <button
            className="btn icon primary"
            aria-label={t(playing ? 'bookPause' : time >= 6 ? 'bookRestart' : 'bookPlay')}
            onClick={() => {
              if (playing) return seek(time)
              if (time >= 6) seek(0)
              play(true)
              setGoal(time >= 6 ? 1 : Math.floor(time) + 1)
            }}
          >
            {playing ? <Icon.pause /> : time >= 6 ? <Icon.replay /> : <Icon.play />}
          </button>
          <input
            type="range"
            min="0"
            max="6"
            step="0.01"
            value={time}
            aria-label={t('bookStep')}
            aria-valuetext={steps[i][0]}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <button className="btn icon ghost" aria-label={t('bookBefore')} disabled={goal <= 0} onClick={() => jump(Math.max(0, Math.ceil(goal) - 1))}>
            <Icon.back />
          </button>
          <span>{i + 1} / 7</span>
          <button className="btn icon ghost" aria-label={t('bookAfter')} disabled={goal >= 6} onClick={() => jump(Math.min(6, Math.floor(goal) + 1))}>
            <Icon.forward />
          </button>
        </div>
        <div aria-live="polite">
          <strong>{steps[i][0]}</strong>
          <p>{steps[i][1]}</p>
        </div>
      </section>
    </div>
  )
}
