/** What scripts/cut-fonts.mjs says about the font files. */
export interface FontTable {
  /** the folder of this set of files */
  dir: string
  /** the characters of every file, the most common ones first (see `readCut`) */
  cuts: Record<string, string>
  faces: {
    family: string
    weight: number
    cut: string
    dir: string
    /** for a font without some of the characters of its cut: one bit each, in base64 */
    has?: string
    /** its Chinese characters are not exactly one em wide */
    loose?: boolean
  }[]
}

/** "4e00 1-2 5" → each number is the distance from the character before, "-2": and the 2 after it */
export function readCut(cut: string): number[][] {
  return cut.split(';').map((piece) => {
    const out: number[] = []
    let c = 0
    for (const item of piece.split(' ')) {
      const [step, run] = item.split('-')
      out.push((c += parseInt(step, 36)))
      for (let n = run ? parseInt(run, 36) : 0; n > 0; n--) out.push(++c)
    }
    return out
  })
}
