import { describe, expect, it } from 'vitest'
import { makePdf, type PdfPage } from '../pdf'

const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])
const card: PdfPage = { w: 1080, h: 1440, images: [{ y: 0, h: 1440, jpeg, pw: 2160, ph: 2880 }] }
const long: PdfPage = {
  w: 1080,
  h: 5000,
  images: [
    { y: 0, h: 2004, jpeg, pw: 2160, ph: 4008 },
    { y: 2000, h: 2004, jpeg, pw: 2160, ph: 4008 },
    { y: 4000, h: 1000, jpeg, pw: 2160, ph: 2000 },
  ],
}
const read = async (pages: PdfPage[], title = '外婆的坛子') => new TextDecoder('latin1').decode(await makePdf(pages, title).arrayBuffer())

describe('makePdf', () => {
  it('writes a table of where each object starts, and it is right', async () => {
    const text = await read([card, long, card])
    const start = Number(/startxref\n(\d+)/.exec(text)![1])
    expect(text.slice(start, start + 4)).toBe('xref')
    const rows = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
    // three about the file, two for every page, one for every picture
    expect(rows).toHaveLength(3 + 3 * 2 + 5)
    rows.forEach((at, i) => expect(text.slice(at, at + 9)).toContain(`${i + 1} 0 obj`))
    expect(text).toContain('/MediaBox [0 0 810 1080]')
    expect(text).toContain('/Title <FEFF')
    expect(text).toContain('/Count 3 /Kids [4 0 R 7 0 R 12 0 R]')
  })

  it('lays the pictures of a long page one below the other, from its top to its foot', async () => {
    const text = await read([long])
    const drawn = [...text.matchAll(/^q 810 0 0 (\S+) 0 (\S+) cm \/P(\d) Do Q$/gm)].map((m) => m.slice(1).map(Number))
    // in points, counted from the foot; each reaches a little under the next
    expect(drawn).toEqual([[1503, 2247, 0], [1503, 747, 1], [750, 0, 2]])
    expect(drawn[0][0] + drawn[0][1]).toBe(5000 * 0.75)
  })
})
