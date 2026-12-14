
// A single depth-tested face. The table supplies all projection light.
const vertex = `
uniform mat4 vp;
uniform vec3 origin;
uniform vec2 right;
uniform float width,aspect;
out vec2 st;
void main(){
  int n=gl_VertexID%6;
  st=vec2(n==0||n==3||n==5?0.:1.,n==0||n==1||n==3?0.:1.);
  vec3 pos=origin;
  pos.xz+=right*(st.x-.5)*width;
  pos.y+=st.y*width*aspect;
  gl_Position=vp*vec4(pos,1.);
}`
const fragment = `
precision highp float;
uniform sampler2D glyphs;
uniform float fade;
in vec2 st;
out vec4 pixel;
void main(){
  pixel=texture(glyphs,vec2(st.x,1.-st.y),-.45);
  pixel.a*=fade;
}`

// Fit the whole request before shrinking. Long single tokens also wrap.
// The underlying feed already supplies short, sanitized descriptions.
export function lines(ctx, text, width) {
  const result = []
  let current = ''
  for (const word of text.trim().split(/\s+/)) {
    const next = current ? current + ' ' + word : word
    if (ctx.measureText(next).width <= width) {
      current = next
      continue
    }
    if (current) result.push(current)
    current = ''
    for (const ch of word) {
      if (ctx.measureText(current + ch).width > width) {
        result.push(current)
        current = ''
      }
      current += ch
    }
  }
  if (current) result.push(current)
  return result
}

// Both projections use the same logical drawing units, including the 1x
// inspection canvas. Paint once per content change, never on camera movement.
export function projectionFace(canvas, top, bottom) {
  const ctx = canvas.getContext('2d')
  const scale = canvas.width / 1024
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, 1024, canvas.height / scale)
  ctx.textBaseline = 'middle'
  const ink = ctx.createLinearGradient(24, top, 1000, bottom)
  ink.addColorStop(0, '#172b3bf7')
  ink.addColorStop(0.55, '#091222f5')
  ink.addColorStop(1, '#18192cf5')
  ctx.beginPath()
  ctx.roundRect(24, top, 976, bottom - top, 48)
  ctx.fillStyle = ink
  ctx.fill()
  const rim = ctx.createLinearGradient(24, top, 1000, bottom)
  rim.addColorStop(0, '#98ffe7')
  rim.addColorStop(0.45, '#d6edff42')
  rim.addColorStop(1, '#ffda9fa6')
  ctx.strokeStyle = rim
  ctx.lineWidth = 3
  ctx.stroke()
  const font = (size, weight) => {
    ctx.font = weight + ' ' + size + 'px -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif'
  }
  function label(text, x, y, size, tint, weight, width, align = 'left') {
    font(size, weight)
    ctx.textAlign = align
    ctx.fillStyle = tint
    ctx.fillText(text, x, y, width)
  }
  function block(text, x, center, width, height, size, tint, weight) {
    let rows
    for (;; size -= 2) {
      font(size, weight)
      rows = lines(ctx, text, width)
      if (rows.length * size * 1.1 <= height) break
      if (size <= 26) {
        // Extremely long titles still have a hard boundary before metadata.
        rows.length = Math.floor(height / (size * 1.1))
        rows[rows.length - 1] += '…'
        break
      }
    }
    rows.forEach((row, i) =>
      label(row, x, center + (i - (rows.length - 1) / 2) * size * 1.1,
        size, tint, weight, width),
    )
  }
  function rule(y) {
    ctx.fillStyle = '#d3edff38'
    ctx.fillRect(80, y, 864, 2)
    ctx.fillStyle = '#ffda9f'
    ctx.fillRect(80, y, 74, 3)
  }
  return { ctx, label, block, rule }
}

function drawText(canvas, room, { jobs, index, minutes }) {
  const { ctx, label, block, rule } = projectionFace(canvas, 24, 508)
  const job = jobs[index]
  const generic =
    !job.title || job.title === room.name || job.title === room.name + ' update'
  const heading = generic ? job.step || room.name : job.title
  const elapsed =
    minutes >= 60
      ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
      : minutes
        ? minutes + 'm'
        : 'Live'
  const stats = [
    job.agents && job.agents + (job.agents === 1 ? ' agent' : ' agents'),
    job.count && job.count + (job.count === 1 ? ' step' : ' steps'),
    elapsed,
  ]
    .filter(Boolean)
    .join('  ·  ')
  const mint = '#90f2d6'
  ctx.fillStyle = mint
  for (const [i, h] of [15, 31, 43, 21].entries()) {
    ctx.beginPath()
    ctx.roundRect(80 + i * 13, 87 - h / 2, 8, h, 4)
    ctx.fill()
  }
  label(room.name.toUpperCase() + '   /   CODEX', 150, 88, 39, mint, 650, 622)
  if (jobs.length > 1)
    label((index + 1) + ' / ' + jobs.length, 944, 88, 39, '#ffda9f', 600, 150, 'right')
  block(heading, 80, 216, 864, 188, 74, '#fcfdff', 630)
  rule(322)
  if (!generic) block(job.step || 'Working', 80, 385, 864, 110, 48, mint, 550)
  const baseline = generic ? 413 : 464
  label(stats, 80, baseline, 41, '#d0ddeb', 520, 576)
  // A flowing contour under the activity readout stays clear of the text.
  ctx.lineWidth = 2.5
  for (let i = 0; i < 7; i++) {
    ctx.strokeStyle = i === 6 ? mint : '#70dffa70'
    ctx.beginPath()
    for (let j = 0; j <= 100; j++) {
      const t = j / 100
      const wave = Math.sin(13 * t + .35 * i) * Math.sin(Math.PI * t)
      ctx.lineTo(690 + 2.54 * j, baseline + 24 * wave + 2 * (i - 3))
    }
    ctx.stroke()
  }
}

// The thread and history emitters share a shader, each with its own texture.
// Upload only when that emitter's visible content changes.
export function threadProjector(
  gl,
  gpu,
  program,
  texture,
  bind,
  history = false,
) {
  const shader = program(vertex, fragment)
  const map = texture(gl.CLAMP_TO_EDGE)
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 2 * (history ? 896 : 594)
  let last
  return (room, signal, vp, slot) => {
    if (!signal || !slot?.fade) return
    const [x, z] = room.at(slot.x, slot.z)
    gpu.use(shader)
    const u = shader.u
    bind(map, 0)
    if (last !== signal.key) {
      last = signal.key
      if (history) signal.draw(canvas)
      else drawText(canvas, room, signal)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        canvas,
      )
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    gl.uniformMatrix4fv(u.vp, false, vp.elements)
    gl.uniform1f(u.aspect, canvas.height / canvas.width)
    gl.uniform1f(u.width, slot.width)
    gl.uniform1f(u.fade, slot.fade)
    gl.uniform3f(u.origin, x, slot.y, z)
    gl.uniform2f(u.right, room.c * slot.rightX + room.s * slot.rightZ,
      room.c * slot.rightZ - room.s * slot.rightX)
    gl.bindVertexArray(null)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }
}
