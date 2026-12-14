import { Frustum, Matrix4, Sphere } from 'three'
import { waders, skein, brine } from './colony.js'
import { sedge, beds } from './sedges.js'
import { steps } from './steps.js'
import { flamingo } from './plumage.js'
import motion from './motion.glsl'
import flock from './colony.glsl'
import wakes from './wakes.glsl'

// The minimum WebGL 2 vertex uniform budget is 256 vec4s. Each draw uses
// one tightly packed list. Reserve headroom for the camera and clock.
const capacity = 200
function placements(instances, extent) {
  if (instances.length > capacity) throw Error('Split the shoreline into smaller beds')
  const data = new Float32Array(instances.flat())
  const bounds = instances.map(([x, z, , size]) => {
    const sphere = new Sphere()
    sphere.center.set(x, brine + 0.65 * size, z)
    sphere.radius = extent * size
    return sphere
  })
  const visible = new Float32Array(data.length)
  const batch = { visible, count: instances.length }
  batch.cull = (lens) => {
    let j = 0
    for (let i = 0; i < bounds.length; i++) {
      if (!lens.intersectsSphere(bounds[i])) continue
      const k = i * 4
      visible[j++] = data[k]
      visible[j++] = data[k + 1]
      visible[j++] = data[k + 2]
      visible[j++] = data[k + 3]
    }
    batch.count = j / 4
  }
  if (!extent) visible.set(data)
  return batch
}

// Both cameras evaluate the same pose on the GPU. Each pass has its own
// frustum, including the extreme positions of extended necks, wakes and stems.
export function shore(gl, gpu, program) {
  const vertex = motion.replace('BRINE', String(brine)).replace('CAPACITY', String(capacity))
  const birds = program(vertex, flock)
  const rings = program(vertex, wakes)
  function group(shape, batch, layer) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    function attribute(i, values, width) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, width, gl.FLOAT, false, 0, 0)
    }
    attribute(0, shape.positions, 3)
    if (shape.normals) {
      attribute(1, shape.normals, 3)
      attribute(2, shape.colors, 3)
      attribute(3, shape.parts, 2)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(shape.indices), gl.STATIC_DRAW)
    const count = shape.indices.length
    return (u) => {
      if (!batch.count) return
      gl.uniform1i(u.layer, layer)
      gl.uniform4fv(u['placements[0]'], batch.visible, 0, batch.count * 4)
      gl.bindVertexArray(vao)
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, batch.count)
    }
  }
  const shallows = placements(waders, 1.7)
  const banks = placements(beds(), 1.3)
  const standing = group(flamingo(false), shallows, 0)
  const crossing = group(flamingo(true), placements(skein, 0), 1)
  const reeds = group(sedge(), banks, 2)
  const patch = {
    positions: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1],
    indices: [0, 1, 2, 2, 3, 0],
  }
  const trail = steps()
  const wake = group(patch, shallows, 3)
  const footfall = group(patch, trail, 4)
  const mirror = new Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * brine, 0)
  const reflection = new Matrix4(),
    lens = new Frustum()
  function begin(shader, vp, time, eye) {
    gpu.use(shader)
    const u = shader.u
    gl.uniformMatrix4fv(u.vp, false, vp.elements)
    gl.uniform1f(u.clock, time)
    gl.uniform3f(u.eye, eye.x, eye.y, eye.z)
    return u
  }
  return {
    step: trail.move,
    draw(vp, time, eye, reflected) {
      const view = reflected ? reflection.multiplyMatrices(vp, mirror) : vp
      lens.setFromProjectionMatrix(view)
      shallows.cull(lens)
      banks.cull(lens)
      const u = begin(birds, view, time, eye)
      standing(u)
      crossing(u)
      reeds(u)
    },
    ripples(vp, time, eye) {
      trail.expire(time)
      if (!shallows.count && !trail.count) return
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      const u = begin(rings, vp, time, eye)
      wake(u)
      footfall(u)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    },
  }
}
