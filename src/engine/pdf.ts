// A PDF of pictures, one to a page: all a card set needs.

export interface PdfPage {
  /** size on paper, in CSS pixels (96 to the inch) */
  w: number
  h: number
  /** the JPEG, and its size in pixels */
  jpeg: Uint8Array
  pw: number
  ph: number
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
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`)
  object(3, `<< /Title ${hex(title)} /Producer (Longcard) >>`)
  pages.forEach((p, i) => {
    const n = 4 + i * 3
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(p.w)} ${pt(p.h)}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`)
    const draw = new TextEncoder().encode(`${pt(p.w)} 0 0 ${pt(p.h)} 0 0 cm /P Do`)
    object(n + 1, `<< /Length ${draw.length} >>`, draw)
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.pw} /Height ${p.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg)
  })
  const table = size
  const count = 4 + pages.length * 3
  put(`xref\n0 ${count}\n0000000000 65535 f \n`)
  for (let n = 1; n < count; n++) put(String(at[n]).padStart(10, '0') + ' 00000 n \n')
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}
