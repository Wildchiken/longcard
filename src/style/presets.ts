import { BASE_SPEC, mergeSpec, type SpecPatch, type StyleSpec } from './spec'

export interface Palette {
  zh: string
  en: string
  colors: StyleSpec['colors']
}

export interface Preset {
  id: string
  zh: string
  en: string
  spec: StyleSpec
  /** colour schemes made for this layout; the first is the default */
  palettes: Palette[]
  /** no longer offered: texts already set in it still open and look as they did */
  retired?: boolean
}

const p = (id: string, zh: string, en: string, patch: SpecPatch, palettes: Palette[]): Preset => ({
  id,
  zh,
  en,
  spec: mergeSpec(BASE_SPEC, { ...patch, colors: palettes[0].colors, name: zh }),
  palettes,
})

const c = (zh: string, en: string, bg: string, text: string, heading: string, accent: string, muted: string): Palette => ({
  zh,
  en,
  colors: { bg, text, heading, accent, muted },
})

// Twenty-five kinds of page, and two that are no longer offered. Each is modelled on something printed and keeps its own
// structure on every page, headings or not; colours live inside a style as palettes.
export const PRESETS: Preset[] = [
  // A bound book: the fold and the page edges, a running head with the folio in
  // the outer corner, left and right pages in turn, chapters opening low on the
  // page, paragraphs indented and set solid.
  p(
    'book',
    '书页',
    'Book',
    {
      fonts: { heading: 'song', body: 'song' },
      size: { title: 28, h2: 17, body: 16, line: 1.95, para: 0, padX: 34, padY: 58, titleGap: 40 },
      detail: {
        layout: 'article', masthead: 'running', titleAlign: 'center', titleDeco: 'sunk', h2: 'center', quote: 'plain', hr: 'stars', list: 'cn',
        mark: 'under', indent: true, meta: true, footer: 'center', number: 'plain',
      },
    },
    [
      c('本白', 'Paper', '#F8F6F0', '#262523', '#141312', '#7A2E22', '#918C82'),
      c('米黄', 'Ivory', '#F1E9D6', '#2D2820', '#1D1914', '#8C3A2B', '#968A74'),
      c('青灰', 'Celadon', '#E6EBE6', '#28302C', '#151D19', '#33604F', '#7F8B84'),
      c('夜读', 'Night', '#1B1C1E', '#C6C1B6', '#EDE8DC', '#D2A35C', '#7D7A73'),
    ],
  ),
  // An essay: a large title in colour, the text in a column to the right, who and when beside it.
  p(
    'essay',
    '长文',
    'Essay',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 70, h2: 21, body: 15, line: 1.78, para: 11, padX: 24, padY: 34, titleGap: 40 },
      detail: {
        layout: 'essay', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', justify: false, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('钴蓝', 'Cobalt', '#FFFFFF', '#16181B', '#0B0C0E', '#1238E0', '#737B84'),
      c('朱红', 'Vermilion', '#FFFFFF', '#16181B', '#0B0C0E', '#E0341A', '#737B84'),
      c('冷灰', 'Cool grey', '#EDEFF1', '#16181B', '#0B0C0E', '#0B0C0E', '#69717A'),
      c('夜', 'Night', '#0F1114', '#D5D9DD', '#FFFFFF', '#8FA6FF', '#8D959E'),
    ],
  ),
  // One sentence, as large as it goes, in the lower left corner; its second half paler.
  p(
    'line',
    '一句',
    'One line',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 53, h2: 19, body: 16, line: 1.75, para: 11, padX: 24, padY: 48, titleGap: 20 },
      detail: {
        layout: 'line', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', justify: false, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('雾灰', 'Mist', '#E8EAED', '#0B0C0E', '#0B0C0E', '#1238E0', '#7E868F'),
      c('白', 'White', '#FFFFFF', '#0B0C0E', '#0B0C0E', '#1238E0', '#858D96'),
      c('黑', 'Black', '#0B0C0E', '#E8EAED', '#FFFFFF', '#8FA6FF', '#7D858E'),
      c('蓝', 'Blue', '#1238E0', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#A9B9FF'),
    ],
  ),
  // A photograph that runs off the top and the right of the page; the words hang from its left edge.
  p(
    'caption',
    '图说',
    'Caption',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 34, h2: 19, body: 14.5, line: 1.7, para: 9, padX: 24, padY: 40, titleGap: 14 },
      detail: {
        layout: 'caption', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', justify: false, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('浅灰', 'Pale grey', '#F4F5F6', '#3E444B', '#0B0C0E', '#1238E0', '#747C85'),
      c('白', 'White', '#FFFFFF', '#3A3F45', '#0B0C0E', '#E0341A', '#747C85'),
      c('石墨', 'Graphite', '#22262B', '#CDD2D7', '#FFFFFF', '#9DB0FF', '#929AA3'),
      c('黑', 'Black', '#0B0C0E', '#C9CED3', '#FFFFFF', '#9DB0FF', '#8A929B'),
    ],
  ),
  // A photograph over the whole sheet, a large title across its foot.
  p(
    'film',
    '封面',
    'Photo cover',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 64, h2: 21, body: 15.5, line: 1.8, para: 11, padX: 24, padY: 44, titleGap: 14 },
      detail: {
        layout: 'film', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', justify: false, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('黑', 'Black', '#0B0C0E', '#D9DDE1', '#FFFFFF', '#9DB0FF', '#8D959E'),
      c('白', 'White', '#FFFFFF', '#1B1E22', '#0B0C0E', '#1238E0', '#737B84'),
      c('海军蓝', 'Navy', '#0E1C33', '#D5DEEA', '#FFFFFF', '#9FC2FF', '#8FA0B5'),
      c('冷灰', 'Cool grey', '#E8EAED', '#1B1E22', '#0B0C0E', '#1238E0', '#676F78'),
    ],
  ),
  // Songs, books, films: their names are the page.
  p(
    'roll',
    '歌单',
    'Playlist',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 38, h2: 19, body: 15, line: 1.7, para: 10, padX: 24, padY: 28, titleGap: 14 },
      detail: {
        layout: 'roll', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', justify: false, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('黑', 'Black', '#0B0C0E', '#D9DDE1', '#FFFFFF', '#9DB0FF', '#8D949C'),
      c('白', 'White', '#FFFFFF', '#1B1E22', '#0B0C0E', '#1238E0', '#737B84'),
      c('蓝', 'Blue', '#1238E0', '#E6EBFF', '#FFFFFF', '#FFFFFF', '#B9C6FF'),
      c('番茄', 'Tomato', '#C8321A', '#FFF1EE', '#FFFFFF', '#FFFFFF', '#FFE0DA'),
    ],
  ),
  // A few things: each on a tile of its own, the first in colour.
  p(
    'tiles',
    '要点',
    'Points',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 40, h2: 20, body: 15, line: 1.7, para: 10, padX: 24, padY: 30, titleGap: 14 },
      detail: {
        layout: 'tiles', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', justify: false, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('钴蓝', 'Cobalt', '#FFFFFF', '#2B3036', '#0B0C0E', '#1238E0', '#737B84'),
      c('番茄', 'Tomato', '#FFFFFF', '#2B3036', '#0B0C0E', '#D93A20', '#737B84'),
      c('黑白', 'Black and white', '#F1F2F4', '#2B3036', '#0B0C0E', '#0B0C0E', '#69717A'),
      c('夜', 'Night', '#0F1114', '#CDD2D7', '#FFFFFF', '#5B7CFF', '#8D959E'),
    ],
  ),
  // A poster: one strong ink, the title as large as the sheet allows, each line
  // filled to the margins. The text pages carry a strip of the same ink.
  p(
    'cover',
    '海报',
    'Poster',
    {
      fonts: { heading: 'sans', body: 'inter' },
      size: { title: 58, h2: 27, body: 16, line: 1.85, para: 13, padX: 26, padY: 44, titleGap: 20 },
      detail: {
        layout: 'cover', masthead: 'band', titleAlign: 'left', titleDeco: 'none', h2: 'accent', quote: 'bar', hr: 'line', list: 'square',
        mark: 'invert', lead: true, footer: 'split', number: 'slash',
      },
    },
    [
      // accent is the ink of the sheet, the paper shows through as the title
      c('朱红', 'Vermilion', '#F7F3EA', '#231F1C', '#16120F', '#E03A1E', '#8F877C'),
      c('群青', 'Ultramarine', '#F4F2EC', '#1F2230', '#12141F', '#2440C4', '#878897'),
      c('墨绿', 'Bottle', '#F3EFDF', '#20261F', '#121711', '#0F5A41', '#86897A'),
      c('墨黑', 'Ink', '#F5D547', '#1B1A16', '#0E0D0B', '#121210', '#7A6B24'),
    ],
  ),
  // A quote card: solid colour, two heavy corner brackets, and the words set as
  // large as there are few of them. “——” starts the speaker's line.
  p(
    'quote',
    '引文',
    'Quote',
    {
      fonts: { heading: 'medium', body: 'medium' },
      size: { title: 24, h2: 29, body: 24, line: 1.62, para: 12, padX: 34, padY: 60, titleGap: 20 },
      detail: {
        layout: 'quote', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', footer: 'center', number: 'plain',
      },
    },
    [
      c('姜黄', 'Mustard', '#F2BE2E', '#1C1810', '#1C1810', '#1C1810', '#6E550C'),
      c('湖蓝', 'Lake', '#BFD6E2', '#13212B', '#13212B', '#17455F', '#54707F'),
      c('胭脂', 'Rouge', '#C23A35', '#FFF3E6', '#FFF3E6', '#FFF3E6', '#F6BDAE'),
      c('夜', 'Night', '#17181A', '#EFE9DC', '#EFE9DC', '#F2BE2E', '#8B867B'),
    ],
  ),
  // A line from a book: one very large quote mark, the words, and a short rule
  // before where they are from. Centred, a second mark closes it.
  p(
    'excerpt',
    '书摘',
    'Excerpt',
    {
      fonts: { heading: 'songthin', body: 'song' },
      size: { title: 24, h2: 27, body: 23, line: 1.8, para: 8, padX: 34, padY: 52, titleGap: 20 },
      detail: {
        layout: 'excerpt', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', paper: 'grain', footer: 'center', number: 'plain',
      },
    },
    [
      // accent is the quote mark
      c('米白', 'Paper', '#F4EFE4', '#241F1A', '#241F1A', '#A8321F', '#6E6252'),
      c('墨绿', 'Bottle', '#1F3A34', '#F3ECDC', '#F3ECDC', '#D9B878', '#B9B79F'),
      c('黛蓝', 'Slate', '#DCE3E6', '#1D2F3A', '#1D2F3A', '#2F5E7A', '#566A74'),
      c('夜', 'Night', '#1A1A1C', '#EAE4D8', '#EAE4D8', '#C9553D', '#98928A'),
    ],
  ),
  // A few lines on a wall, in the light that falls through a window.
  p(
    'window',
    '窗光',
    'Window',
    {
      fonts: { heading: 'song', body: 'song' },
      size: { title: 24, h2: 26, body: 22, line: 1.86, para: 6, padX: 46, padY: 56, titleGap: 20 },
      detail: {
        layout: 'window', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', paper: 'grain', footer: 'center', number: 'plain',
      },
    },
    [
      // bg is the light, accent the wall
      c('午后', 'Afternoon', '#F6E3C2', '#33200F', '#33200F', '#A98058', '#6B4F33'),
      c('月色', 'Moonlight', '#CDD7DC', '#1B242C', '#1B242C', '#4A5966', '#46545F'),
      c('清晨', 'Morning', '#E9ECD9', '#1F2A20', '#1F2A20', '#8A9D84', '#52614F'),
      c('傍晚', 'Dusk', '#F8D0AC', '#3A1B12', '#3A1B12', '#A4553F', '#7A3F2C'),
    ],
  ),
  // A page of a book with one sentence underlined: mark it, and the rest steps
  // back.
  p(
    'marked',
    '划线',
    'Marked',
    {
      fonts: { heading: 'song', body: 'song' },
      size: { title: 24, h2: 17, body: 17, line: 1.98, para: 0, padX: 38, padY: 50, titleGap: 24 },
      detail: {
        layout: 'marked', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'stars', list: 'cn',
        mark: 'under', paper: 'grain', indent: true, footer: 'split', number: 'plain',
      },
    },
    [
      // accent is the pen
      c('旧书', 'Old book', '#F5F0E5', '#2B2620', '#1C1712', '#C2462F', '#7B705F'),
      c('铅笔', 'Pencil', '#F1F0EC', '#2A2A28', '#151514', '#4C4C4A', '#737370'),
      c('蓝笔', 'Blue pen', '#EEF1F1', '#232B31', '#10181F', '#2B5FA8', '#6A757B'),
      c('夜读', 'Night', '#1C1B1A', '#CFC8BB', '#F4EDDF', '#D98A4B', '#8E877B'),
    ],
  ),
  // Somebody's words on a band of colour, one's own on the paper below.
  p(
    'note',
    '感想',
    'Response',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 24, h2: 18, body: 16, line: 1.92, para: 10, padX: 30, padY: 46, titleGap: 18 },
      detail: {
        layout: 'note', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'under', footer: 'split', number: 'plain',
      },
    },
    [
      // accent is the band
      c('枣红', 'Oxblood', '#F7F5F0', '#2B2622', '#1C1714', '#8C2F23', '#7A7167'),
      c('松绿', 'Pine', '#F4F4EC', '#232A26', '#141A17', '#2C5547', '#6B746D'),
      c('藏青', 'Navy', '#F2F3F4', '#232830', '#121720', '#2A4065', '#6A717B'),
      c('夜', 'Night', '#17181A', '#D2CDC3', '#F1ECE1', '#D9B878', '#8D887F'),
    ],
  ),
  // A sheet of writing paper that has been folded: written by hand, signed at
  // the lower right.
  p(
    'letter',
    '信',
    'Letter',
    {
      fonts: { heading: 'kailight', body: 'kailight' },
      size: { title: 24, h2: 20, body: 18, line: 2, para: 0, padX: 36, padY: 46, titleGap: 18 },
      detail: {
        layout: 'letter', titleAlign: 'center', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'short', list: 'cn',
        mark: 'under', paper: 'grain', indent: true, justify: true, footer: 'center', number: 'plain', meta: false,
      },
    },
    [
      // text is the ink
      c('旧信纸', 'Old paper', '#E9E1D0', '#2B3350', '#2B3350', '#A8432F', '#6B6553'),
      c('素白', 'White', '#F8F6F1', '#23211E', '#23211E', '#A8432F', '#777168'),
      c('淡青', 'Pale green', '#DDE6E1', '#1E3B38', '#1E3B38', '#A8432F', '#54685F'),
      c('藕粉', 'Rose', '#F1DFD9', '#4A2430', '#4A2430', '#A03A4A', '#80606A'),
    ],
  ),
  // A diary: the number of the day as large as on a wall calendar, the weather
  // beside it.
  p(
    'diary',
    '日记',
    'Diary',
    {
      fonts: { heading: 'medium', body: 'light' },
      size: { title: 23, h2: 18, body: 16.5, line: 1.96, para: 6, padX: 32, padY: 44, titleGap: 14 },
      detail: {
        layout: 'diary', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'band', justify: true, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      // accent is the day
      c('蓝', 'Blue', '#FBFAF6', '#25282B', '#17191B', '#2C5E8A', '#70777D'),
      c('朱红', 'Red', '#FBF6EE', '#2A2522', '#1B1715', '#BF3B2B', '#7D736A'),
      c('松绿', 'Pine', '#F2F4EC', '#232A25', '#151A17', '#2E6A4E', '#69736A'),
      c('夜', 'Night', '#17191C', '#D6D1C5', '#F2EDE1', '#E3B45C', '#8F8B82'),
    ],
  ),
  // A few words on a film or a book: its picture out to the edges, the title
  // rising into it, the score beside.
  p(
    'review',
    '短评',
    'Review',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 40, h2: 18, body: 16, line: 1.9, para: 10, padX: 30, padY: 42, titleGap: 16 },
      detail: {
        layout: 'review', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'under', justify: true, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      // accent is the score
      c('夜场', 'Late show', '#17191C', '#DDD8CC', '#F4EFE4', '#E8B04A', '#A6A196'),
      c('酒红', 'Wine', '#2B1518', '#E6D5CC', '#F8EBE2', '#E99A7B', '#B39A93'),
      c('墨绿', 'Bottle', '#15241F', '#D5DBCF', '#F0F1E4', '#CDB565', '#98A698'),
      c('米白', 'Paper', '#F5F0E6', '#2A2622', '#191613', '#A8321F', '#756B5E'),
    ],
  ),
  // A year in numbers: each on a line of its own, as large as there is room, and
  // what it counts at the other end of the line.
  p(
    'year',
    '小结',
    'Recap',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 18, h2: 18, body: 15.5, line: 1.85, para: 8, padX: 30, padY: 38, titleGap: 14 },
      detail: {
        layout: 'year', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'under', justify: true, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      // accent is the first number; the third is its neighbour on the wheel
      c('夜蓝', 'Midnight', '#23395B', '#F4EFE4', '#F4EFE4', '#F3C969', '#BFD0E6'),
      c('松绿', 'Pine', '#1F4438', '#EFEFE2', '#F3F1E4', '#EBC65F', '#B4CBBE'),
      c('砖红', 'Brick', '#82372B', '#F8E9DC', '#FBEFE3', '#F6C667', '#EBC4B2'),
      c('米白', 'Paper', '#F5F0E6', '#2A2622', '#1B1815', '#C0462C', '#756B5E'),
    ],
  ),
  // An invitation: a double line around it, everything in the middle, who asks at
  // the foot.
  p(
    'invite',
    '请柬',
    'Invite',
    {
      fonts: { heading: 'songthin', body: 'song' },
      size: { title: 54, h2: 19, body: 16.5, line: 2, para: 0, padX: 40, padY: 54, titleGap: 22 },
      detail: {
        layout: 'invite', titleAlign: 'center', titleDeco: 'none', h2: 'center', quote: 'plain', hr: 'short', list: 'dash',
        mark: 'under', footer: 'center', number: 'plain', meta: false,
      },
    },
    [
      // accent is the frame and the names
      c('大红', 'Red', '#9E2B25', '#FBEFD9', '#FBEFD9', '#E7C78E', '#EBCDA6'),
      c('米白', 'Ivory', '#F8F2E7', '#3B2C26', '#8E2A22', '#A67C3D', '#7D6C5E'),
      c('墨绿', 'Bottle', '#1D3B31', '#F1EEDD', '#F6F1DF', '#D3B877', '#B5C2B0'),
      c('淡粉', 'Blush', '#F5E3DE', '#4A2A2E', '#8C2F3F', '#A9525C', '#83606A'),
    ],
  ),
  // A recipe: its name down a band of colour, what goes in it and how much, the
  // steps under large numbers.
  p(
    'recipe',
    '菜谱',
    'Recipe',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 46, h2: 17, body: 15, line: 1.72, para: 8, padX: 26, padY: 34, titleGap: 14 },
      detail: {
        layout: 'recipe', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'under', footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      // accent is the band
      c('陈皮', 'Orange', '#F7F6F4', '#3A2B1A', '#2A1D10', '#B4591A', '#7A6A53'),
      c('青椒', 'Green', '#F1F3E6', '#263020', '#1A2315', '#47703A', '#667059'),
      c('酱红', 'Soy', '#F7EEE6', '#33211C', '#241511', '#8A2F25', '#7D685F'),
      c('夜宵', 'Late night', '#1D1B18', '#E0D8C8', '#F6EEDD', '#D99A45', '#A0978A'),
    ],
  ),
  // A word: as large as the line, how it sounds, what kind it is, what it means.
  p(
    'entry',
    '词条',
    'Word',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 58, h2: 18, body: 16.5, line: 1.85, para: 9, padX: 34, padY: 44, titleGap: 16 },
      detail: {
        layout: 'entry', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'under', justify: true, footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      c('白', 'White', '#F4F5F5', '#25241F', '#1B1B19', '#A5452C', '#6F695D'),
      c('靛蓝', 'Indigo', '#EDF0F3', '#222A33', '#141C26', '#2B5486', '#626D79'),
      c('竹青', 'Bamboo', '#EEF2E9', '#242D26', '#162019', '#3C6B4B', '#647064'),
      c('夜', 'Night', '#191A1C', '#D7D2C7', '#F3EEE3', '#E09A6B', '#938E84'),
    ],
  ),
  // The plan of a day: a photograph with the title on it, and the hours down a line.
  p(
    'trip',
    '行程',
    'Day plan',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 40, h2: 20, body: 15.5, line: 1.8, para: 8, padX: 28, padY: 42, titleGap: 22 },
      detail: {
        layout: 'trip', titleAlign: 'left', titleDeco: 'none', h2: 'accent', quote: 'bar', hr: 'short', list: 'dash',
        mark: 'under', footer: 'split', number: 'plain', meta: false,
      },
    },
    [
      // accent is the line and the hours
      c('海岛', 'Island', '#E9EEE8', '#24332F', '#1C2B28', '#2F6B62', '#566963'),
      c('沙丘', 'Dune', '#F4ECDF', '#3A2D21', '#291E14', '#A9562A', '#78685A'),
      c('晴空', 'Sky', '#F2F6F9', '#24303B', '#15202B', '#2C67A0', '#607080'),
      c('夜航', 'Night', '#18212B', '#CFD8DE', '#F1F4F2', '#E6BC68', '#8E9CA8'),
    ],
  ),
  // A magazine grid: heavy rules, numbers, author and date hanging in a narrow
  // left column, and all the text in the column beside it.
  p(
    'rail',
    '边栏',
    'Rail',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 36, h2: 20, body: 15.5, line: 1.85, para: 11, padX: 22, padY: 40, titleGap: 18 },
      detail: {
        layout: 'rail', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dash',
        mark: 'under', lead: true, endMark: 'square', cover: 'top', footer: 'split', number: 'slash',
      },
    },
    [
      c('黑白', 'Mono', '#FFFFFF', '#1E1E1E', '#0A0A0A', '#0A0A0A', '#7C7C7C'),
      c('普蓝', 'Prussian', '#EEF1F3', '#1E252D', '#0E1720', '#1D4F91', '#76808A'),
      c('柿红', 'Persimmon', '#F6F1EA', '#26211D', '#14100D', '#D9481C', '#8C8278'),
      c('夜', 'Night', '#131313', '#D3D0CA', '#F6F3EC', '#F6F3EC', '#807D77'),
    ],
  ),
  // A manual: each section is a band across the page, or a card of its own, under
  // a very large number. The first card lists the steps to come.
  p(
    'steps',
    '步骤',
    'Steps',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 34, h2: 23, body: 16, line: 1.8, para: 11, padX: 26, padY: 48, titleGap: 22 },
      detail: {
        layout: 'steps', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'short', list: 'dot',
        mark: 'band', meta: true, justify: false, footer: 'split', number: 'slash', cover: 'top',
      },
    },
    [
      c('松绿', 'Pine', '#F3F5EE', '#1F2723', '#0F1713', '#1C7A57', '#7E8A83'),
      c('橙', 'Orange', '#FBF6EF', '#29231D', '#17110B', '#EE5A0A', '#918678'),
      c('靛蓝', 'Indigo', '#F1F3FA', '#20243A', '#10132A', '#3F4FD6', '#80859E'),
      c('夜', 'Night', '#141816', '#CBD2CD', '#F0F4F0', '#58C79B', '#7A837E'),
    ],
  ),
  // Vertical columns on ruled letter paper, read from right to left, signed
  // with a seal; as cards, the cover is a stitched book. For essays and poems.
  p(
    'vertical',
    '竖排',
    'Vertical',
    {
      fonts: { heading: 'fang', body: 'fang' },
      size: { title: 38, h2: 18, body: 16, line: 1.95, para: 0, padX: 26, padY: 44, titleGap: 20 },
      detail: {
        layout: 'vertical', titleAlign: 'center', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'ornament', list: 'cn',
        mark: 'under', paper: 'ruled', frame: 'double', indent: true, cover: 'center', footer: 'center', number: 'dash',
      },
    },
    [
      // accent is the colour of the rules and of the book cover
      c('靛蓝', 'Indigo', '#F7F3E9', '#26282B', '#15181D', '#2F4A6D', '#8B8779'),
      c('朱砂', 'Cinnabar', '#FAF5EA', '#2C2622', '#1C1612', '#A63A2B', '#978B7C'),
      c('松烟', 'Soot', '#F3F1EB', '#262624', '#121211', '#3B3B38', '#8B8983'),
      c('夜', 'Night', '#17191C', '#CBC5B8', '#EDE7DA', '#8E9BB0', '#7B786F'),
    ],
  ),
  // A conversation in speech bubbles, on a flat colour. “老板：” starts a turn;
  // without names, headings ask and the text under them answers.
  p(
    'talk',
    '对话',
    'Talk',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 34, h2: 16, body: 16, line: 1.7, para: 12, padX: 20, padY: 36, titleGap: 18 },
      detail: {
        layout: 'talk', titleAlign: 'left', titleDeco: 'none', h2: 'center', quote: 'bar', hr: 'dots', list: 'dot',
        mark: 'band', meta: true, justify: false, footer: 'split', number: 'slash',
      },
    },
    [
      // accent is the bubble of the one who asks
      c('蜜桃', 'Peach', '#F3BFAE', '#1D1B33', '#1D1B33', '#1D1B33', '#7C4F45'),
      c('薄荷', 'Mint', '#BFE0D0', '#12352C', '#0E2E26', '#0F4A3C', '#4A7365'),
      c('天蓝', 'Sky', '#C3D3F3', '#1B2348', '#151C3E', '#2438A0', '#55659A'),
      c('夜', 'Night', '#17181D', '#E4E0DA', '#F4F0EA', '#F0B59F', '#85838A'),
    ],
  ),
  // A checklist printed in one ink: a frame, a line and a box for every item,
  // groups as solid bars, and ticks by hand in a second colour.
  p(
    'list',
    '清单',
    'List',
    {
      fonts: { heading: 'medium', body: 'medium' },
      size: { title: 29, h2: 14, body: 16, line: 1.7, para: 8, padX: 20, padY: 26, titleGap: 16 },
      detail: {
        layout: 'list', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'plain', hr: 'line', list: 'dot',
        mark: 'under', justify: false, footer: 'split', number: 'slash',
      },
    },
    [
      // heading is the ink of the form, accent the pen
      c('蓝印', 'Blue', '#F1F3F6', '#1B3FA8', '#1B3FA8', '#D8402A', '#5D76BE'),
      c('墨黑', 'Black', '#F8F6F1', '#1B1A18', '#1B1A18', '#D8402A', '#807C74'),
      c('墨绿', 'Green', '#EDF3EA', '#145A40', '#145A40', '#E2571E', '#5E8A76'),
      c('夜', 'Night', '#15181F', '#D5DCF0', '#A9BBF0', '#FF7A5C', '#7580A3'),
    ],
  ),
  // Photographs taped to a coloured board, with slips of paper between them.
  // Prints keep the shape of the photograph, however many there are.
  p(
    'collage',
    '拼贴',
    'Collage',
    {
      fonts: { heading: 'medium', body: 'inter' },
      size: { title: 30, h2: 15, body: 14.5, line: 1.72, para: 8, padX: 18, padY: 32, titleGap: 16 },
      detail: {
        layout: 'collage', titleAlign: 'left', titleDeco: 'none', h2: 'plain', quote: 'bar', hr: 'line', list: 'dot',
        mark: 'band', meta: true, justify: false, footer: 'split', number: 'slash',
      },
    },
    [
      // text is on the slips, heading the label of the title, accent the tape
      c('雾蓝', 'Mist', '#B9C7C9', '#22292B', '#22292B', '#F0D682', '#3D4A4D'),
      c('陶土', 'Clay', '#DDB79F', '#33231B', '#3A2219', '#EFCB82', '#6B4736'),
      c('苔绿', 'Moss', '#B4BF9E', '#262C1C', '#28331C', '#EBD57E', '#4B5738'),
      c('夜', 'Night', '#1E2325', '#25292B', '#EFECE4', '#D9B85C', '#8D9695'),
    ],
  ),
]

// 引文: a single line is set by 一句 and 书摘; 边栏: a large title with the text at the right is 长文
for (const x of PRESETS) if (x.id === 'quote' || x.id === 'rail') x.retired = true

/** Those to choose from. */
export const OFFERED = PRESETS.filter((x) => !x.retired)

export const presetById = (id: string) => PRESETS.find((x) => x.id === id)

/** Quick size and spacing steps, applied on top of a style's own values. */
export const SIZE_STEPS = [
  { id: 's', zh: '小', en: 'S', k: 0.92 },
  { id: 'm', zh: '中', en: 'M', k: 1 },
  { id: 'l', zh: '大', en: 'L', k: 1.1 },
] as const

export const SPACE_STEPS = [
  { id: 'tight', zh: '紧凑', en: 'Tight', line: -0.14, para: 0.6 },
  { id: 'normal', zh: '适中', en: 'Normal', line: 0, para: 1 },
  { id: 'loose', zh: '宽松', en: 'Loose', line: 0.16, para: 1.4 },
] as const

const half = (n: number) => Math.round(n * 2) / 2

export function sized(spec: StyleSpec, base: StyleSpec, k: number): StyleSpec['size'] {
  return { ...spec.size, title: Math.round(base.size.title * k), h2: half(base.size.h2 * k), body: half(base.size.body * k) }
}

export function spaced(spec: StyleSpec, base: StyleSpec, step: (typeof SPACE_STEPS)[number]): StyleSpec['size'] {
  return { ...spec.size, line: Math.round((base.size.line + step.line) * 100) / 100, para: Math.round(base.size.para * step.para) }
}
