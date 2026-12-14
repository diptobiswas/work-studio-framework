import probes from './lounge.glsl'

function glyph(c) {
  c.moveTo(-23, 1)
  c.lineTo(0, -20)
  c.lineTo(23, 1)
  c.lineTo(23, 20)
  c.lineTo(-23, 20)
  c.closePath()
}

export const display = {
  probes,
  color: '#ffcb85',
  size: 1024,
  draw(ctx, name, reading, threshold, font) {
    const color = this.color
    threshold(ctx, 0, name, 'Design base', color, glyph)
    ctx.save()
    ctx.shadowColor = '#1a0a22'
    ctx.shadowBlur = 12
    ctx.fillStyle = color
    ctx.font = '580 31px ' + font
    ctx.fillText('M I R A G E    /    D E S I G N', 72, 350)
    ctx.fillStyle = 'white'
    ctx.font = '540 123px ' + font
    ctx.fillText(name, 62, 463, 901)
    ctx.font = '520 48px ' + font
    ctx.fillText('C   ·   Shape this world', 74, 561, 880)
    ctx.restore()
  },
}
