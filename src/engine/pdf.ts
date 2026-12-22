// A PDF of pictures: all a card set needs. A page that is too long for one
// picture has several, one below the other.

export interface PdfPage {
  /** size on paper, in CSS pixels (96 to the inch) */
  w: number
  h: number
  images: {
    /** how far down the page it begins, and how much of it it covers */
    y: number
    h: number
    /** the JPEG, and its size in pixels */
    jpeg: Uint8Array
    pw: number
    ph: number
  }[]
}

/** Text as PDF wants it outside of ASCII: UTF-16 with a byte order mark, in hex. */
const hex = (s: string) => '<FEFF' + Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase() + '>'
const pt = (px: number) => String(Math.round(px * 75) / 100)

export function makePdf(pages: PdfPage[], title: string): Blob {
  const parts: BlobPart[] = []
  const at: number[] = []
  let size = 0
  const put = (x: string | Uint8Array) => {
    const bytes = typeof x === 'string' ? new TextEncoder().encode(x) : x
    parts.push(bytes as Uint8Array<ArrayBuffer>)
    size += bytes.length
  }
  const object = (n: number, body: string, stream?: Uint8Array) => {
    at[n] = size
    put(`${n} 0 obj\n${body}\n`)
    if (stream) {
      put('stream\n')
      put(stream)
      put('\nendstream\n')
    }
    put('endobj\n')
  }
  put('%PDF-1.4\n')
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])) // "this file is binary"
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(3, `<< /Title ${hex(title)} /Producer (Longcard) >>`)
  let count = 4
  const kids = pages.map((p) => {
    const n = count
    count += 2 + p.images.length
    const list = p.images.map((_, i) => `/P${i} ${n + 2 + i} 0 R`).join(' ')
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(p.w)} ${pt(p.h)}] /Resources << /XObject << ${list} >> >> /Contents ${n + 1} 0 R >>`)
    // a PDF counts from the foot of the page
    const draw = new TextEncoder().encode(p.images.map((im, i) => `q ${pt(p.w)} 0 0 ${pt(im.h)} 0 ${pt(p.h - im.y - im.h)} cm /P${i} Do Q`).join('\n'))
    object(n + 1, `<< /Length ${draw.length} >>`, draw)
    p.images.forEach((im, i) =>
      object(n + 2 + i, `<< /Type /XObject /Subtype /Image /Width ${im.pw} /Height ${im.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`, im.jpeg),
    )
    return `${n} 0 R`
  })
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${kids.join(' ')}] >>`)
  const table = size
  put(`xref\n0 ${count}\n0000000000 65535 f \n`)
  for (let n = 1; n < count; n++) put(String(at[n]).padStart(10, '0') + ' 00000 n \n')
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}
