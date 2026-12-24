import type { Lang } from '../i18n'
import type { DETAIL_OPTIONS } from '../style/spec'

type L = { zh: string; en: string }

export const OPTION_LABELS: { [K in keyof typeof DETAIL_OPTIONS]: Record<(typeof DETAIL_OPTIONS)[K][number], L> } = {
  layout: {
    article: { zh: '文章', en: 'Article' },
    cover: { zh: '海报', en: 'Poster' },
    quote: { zh: '引文卡', en: 'Quote card' },
    rail: { zh: '左侧边栏', en: 'Side rail' },
    steps: { zh: '分步', en: 'Steps' },
    vertical: { zh: '竖排', en: 'Vertical' },
    talk: { zh: '对话', en: 'Conversation' },
    list: { zh: '清单', en: 'Checklist' },
    collage: { zh: '拼贴', en: 'Collage' },
    excerpt: { zh: '书摘', en: 'Excerpt' },
    window: { zh: '窗光', en: 'Window' },
    marked: { zh: '划线', en: 'Marked' },
    note: { zh: '感想', en: 'Response' },
    letter: { zh: '信', en: 'Letter' },
    diary: { zh: '日记', en: 'Diary' },
    review: { zh: '短评', en: 'Review' },
    year: { zh: '小结', en: 'Recap' },
    invite: { zh: '请柬', en: 'Invite' },
    recipe: { zh: '菜谱', en: 'Recipe' },
    entry: { zh: '词条', en: 'Word' },
    trip: { zh: '行程', en: 'Day plan' },
    line: { zh: '一句', en: 'One line' },
    essay: { zh: '长文', en: 'Essay' },
    caption: { zh: '图说', en: 'Caption' },
    roll: { zh: '歌单', en: 'Playlist' },
    film: { zh: '封面', en: 'Photo cover' },
    tiles: { zh: '要点', en: 'Points' },
  },
  titleAlign: { left: { zh: '左对齐', en: 'Left' }, center: { zh: '居中', en: 'Centre' } },
  titleDeco: {
    none: { zh: '无', en: 'None' },
    rule: { zh: '短线', en: 'Short rule' },
    underline: { zh: '通栏细线', en: 'Hairline' },
    bar: { zh: '顶部色条', en: 'Top bar' },
    box: { zh: '方框', en: 'Box' },
    tape: { zh: '胶带', en: 'Tape' },
    stamp: { zh: '色块', en: 'Stamp' },
    ornament: { zh: '花饰', en: 'Ornament' },
    hero: { zh: '通栏色块', en: 'Colour band' },
    sunk: { zh: '上方留白', en: 'Space above' },
  },
  masthead: {
    none: { zh: '无', en: 'None' },
    line: { zh: '细线刊头', en: 'Hairline' },
    band: { zh: '色带刊头', en: 'Band' },
    running: { zh: '书页', en: 'Bound book' },
  },
  endMark: {
    none: { zh: '无', en: 'None' },
    square: { zh: '方块 ■', en: 'Square ■' },
    fin: { zh: '— 完 —', en: '— End —' },
  },
  h2: {
    plain: { zh: '素', en: 'Plain' },
    center: { zh: '居中', en: 'Centred' },
    accent: { zh: '强调色', en: 'Accent' },
    bar: { zh: '左侧竖条', en: 'Side bar' },
    rule: { zh: '上方横线', en: 'Rule above' },
    label: { zh: '色块标签', en: 'Label' },
    number: { zh: '编号', en: 'Numbered' },
    underline: { zh: '荧光底线', en: 'Marker' },
    squiggle: { zh: '波浪线', en: 'Squiggle' },
  },
  quote: {
    bar: { zh: '侧边线', en: 'Side line' },
    block: { zh: '底色块', en: 'Block' },
    marks: { zh: '大引号', en: 'Big quote' },
    corner: { zh: '「」', en: 'Corners' },
    plain: { zh: '纯文字', en: 'Plain' },
    note: { zh: '便签', en: 'Sticky note' },
    frame: { zh: '细框', en: 'Frame' },
  },
  hr: {
    line: { zh: '细线', en: 'Line' },
    short: { zh: '短线', en: 'Short' },
    dots: { zh: '圆点', en: 'Dots' },
    stars: { zh: '星号', en: 'Stars' },
    ornament: { zh: '花饰', en: 'Ornament' },
    wave: { zh: '波浪', en: 'Wave' },
    double: { zh: '双线', en: 'Double' },
  },
  list: {
    // for a list without an order, and for one with
    dot: { zh: '• 1.', en: '• 1.' },
    dash: { zh: '— 1.', en: '— 1.' },
    number: { zh: '— 01', en: '— 01' },
    circle: { zh: '○ ①', en: '○ ①' },
    square: { zh: '▪ 1.', en: '▪ 1.' },
    cn: { zh: '· 一、', en: '· 一、' },
  },
  mark: {
    band: { zh: '荧光笔', en: 'Marker' },
    under: { zh: '下划线', en: 'Underline' },
    box: { zh: '底色', en: 'Tint' },
    invert: { zh: '反白', en: 'Inverse' },
  },
  paper: {
    plain: { zh: '纯色', en: 'Plain' },
    grain: { zh: '颗粒', en: 'Grain' },
    fibre: { zh: '纸纹', en: 'Fibre' },
    dots: { zh: '点阵', en: 'Dots' },
    ruled: { zh: '横线', en: 'Ruled' },
    grid: { zh: '方格', en: 'Grid' },
    kraft: { zh: '牛皮', en: 'Kraft' },
    newsprint: { zh: '报纸', en: 'Newsprint' },
  },
  frame: {
    none: { zh: '无', en: 'None' },
    border: { zh: '细框', en: 'Border' },
    double: { zh: '双框', en: 'Double' },
    inset: { zh: '上下色带', en: 'Bands' },
  },
  cover: {
    center: { zh: '居中', en: 'Centred' },
    bottom: { zh: '落底', en: 'Bottom' },
    top: { zh: '置顶', en: 'Top' },
    poster: { zh: '海报', en: 'Poster' },
  },
  footer: {
    split: { zh: '两端', en: 'Split' },
    center: { zh: '居中', en: 'Centred' },
    stack: { zh: '上下', en: 'Stacked' },
  },
  number: {
    slash: { zh: '01 / 09', en: '01 / 09' },
    dash: { zh: '— 1 —', en: '— 1 —' },
    roman: { zh: 'i / ix', en: 'i / ix' },
    plain: { zh: '1', en: '1' },
  },
}

export function relTime(t: number, lang: Lang, tr: (k: 'justNow' | 'minutesAgo' | 'hoursAgo' | 'daysAgo', v?: Record<string, number>) => string) {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return tr('justNow')
  if (m < 60) return tr('minutesAgo', { n: m })
  if (m < 60 * 24) return tr('hoursAgo', { n: Math.round(m / 60) })
  if (m < 60 * 24 * 7) return tr('daysAgo', { n: Math.round(m / 1440) })
  return new Date(t).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en')
}
