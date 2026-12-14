// Specialization of rome/src/engine/device.js for fixed, interleaved world streams.
export function device(gl) {
  const programs = new Map()
  let active = null
  function program(vs, fs, label) {
    const key = vs + '\n' + fs
    if (programs.has(key)) return programs.get(key)
    const id = gl.createProgram()
    const shaders = [vs, fs].map((code, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)
      gl.shaderSource(s, code)
      gl.compileShader(s)
      gl.attachShader(id, s)
      return s
    })
    gl.linkProgram(id)
    // Submit all links before the first blocking query. The driver can
    // compile while the CPU constructs the room meshes.
    const result = { id, prepare: () => uniforms(id, shaders, label, vs, fs) }
    programs.set(key, result)
    return result
  }
  function uniforms(id, shaders, label, vs, fs) {
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      for (const [i, s] of shaders.entries()) {
        const info = gl.getShaderInfoLog(s)
        if (info) {
          const line = +(info.match(/0:(\d+)/)?.[1] || 0)
          const context = [vs, fs][i]
            .split('\n')
            .slice(Math.max(0, line - 6), line + 5)
            .join('\n')
          console.error(label, info, context)
        }
      }
      throw new Error(
        'Unable to compile ' + label + ' ' + gl.getProgramInfoLog(id),
      )
    }
    shaders.forEach((s) => gl.deleteShader(s))
    const u = {}
    const count = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(id, i)
      u[info.name] = gl.getUniformLocation(id, info.name)
    }
    return u
  }
  function use(p) {
    if (active === p.id) return false
    p.u ??= p.prepare()
    gl.useProgram(p.id)
    active = p.id
    return true
  }
  function buffer(data) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    const vertices = data.vertices ?? data
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    let offset = 0
    for (const [i, n] of [3, 3, 3, 1, 3, 2, 1].entries()) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 64, offset)
      offset += n * 4
    }
    if (data.indices) {
      const { indices } = data
      const type =
        indices instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT
      const { masks = 0, slabs = 0 } = data
      const stride = indices.BYTES_PER_ELEMENT
      const count = indices.length - masks
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
      const draw = (mirror = false) => {
        gl.bindVertexArray(vao)
        gl.drawElements(gl.TRIANGLES, mirror ? count - slabs : count, type, 0)
      }
      draw.range = (first, length) => {
        gl.bindVertexArray(vao)
        gl.drawElements(gl.TRIANGLES, length, type, first * stride)
      }
      if (masks) draw.mask = () => draw.range(count, masks)
      return draw
    }
    const total = vertices.length / 16
    return (first = 0, count = total) => {
      gl.bindVertexArray(vao)
      gl.drawArrays(gl.TRIANGLES, first, count)
    }
  }
  return { program, use, buffer }
}
