// The marks of a list, drawn around (0, 0): as characters they come from
// another font on every device.

type Draw = (ctx: CanvasRenderingContext2D, em: number, color: string) => void

const disc = (r: number): Draw => (ctx, em, color) => {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, em * r, 0, Math.PI * 2)
  ctx.fill()
}

export const SIGNS: Record<string, Draw> = {
  '•': disc(0.115),
  '·': disc(0.075),
  '○': (ctx, em, color) => {
    ctx.strokeStyle = color
    ctx.lineWidth = em * 0.055
    ctx.beginPath()
    ctx.arc(0, 0, em * 0.155, 0, Math.PI * 2)
    ctx.stroke()
  },
  '▪': (ctx, em, color) => {
    ctx.fillStyle = color
    ctx.fillRect(em * -0.13, em * -0.13, em * 0.26, em * 0.26)
  },
  '—': (ctx, em, color) => {
    ctx.fillStyle = color
    ctx.fillRect(em * -0.28, em * -0.035, em * 0.56, em * 0.07)
  },
  // something to do, and something done
  '□': (ctx, em, color) => {
    ctx.strokeStyle = color
    ctx.lineWidth = em * 0.06
    ctx.beginPath()
    ctx.roundRect(em * -0.3, em * -0.3, em * 0.6, em * 0.6, em * 0.1)
    ctx.stroke()
  },
  '✓': (ctx, em, color) => {
    ctx.strokeStyle = color
    ctx.lineWidth = em * 0.12
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(em * -0.28, em * 0.02)
    ctx.lineTo(em * -0.07, em * 0.23)
    ctx.lineTo(em * 0.32, em * -0.25)
    ctx.stroke()
  },
}
