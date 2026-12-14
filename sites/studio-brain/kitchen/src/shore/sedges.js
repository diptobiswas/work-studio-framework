import { seeded } from '../mesh.js'
import { edge, floor } from '../layout.js'
import { mesh } from './plumage.js'
import { waders } from './colony.js'

// Small, separated colonies leave the broad areas of mirrored sky open.
// Use a separate placement seed so refining a seed head never moves the beds.
export function beds() {
  const random = seeded(421)
  const places = []
  const banks = [
    [edge(3.48) - 0.46, 3.48, 0.75, 11],
    [edge(-3) - 0.51, -3, 0.44, 7],
    [-7.5, -6, 0.93, 12],
    [-4.36, -10, 0.74, 10],
    [-12, -16.5, 0.64, 9],
    [-8.1, -21, 0.64, 11],
    [-11, -30, 0.81, 9],
    [-14.3, -35, 0.5, 13],
    [-8.16, 8.2, 0.95, 13],
    [-15.47, 6, 0.7, 10],
    [11.95, 4.4, 0.85, 14],
    [7.75, 2.42, 0.67, 8],
    [15.4, -17, 0.57, 12],
    [9.7, -34, 0.84, 8],
    [4.34, 31.75, 0.8, 14],
    [-5.84, 30, 0.9, 11],
    [-14.75, 25, 0.8, 9],
  ]
  for (const [x, z, scale, count] of banks) {
    let remaining = count
    for (let i = 0; i < count * 3 && places.length < 200; i++) {
      const a = random() * Math.PI * 2,
        d = Math.sqrt(random())
      const u = x + Math.cos(a) * d * 0.61,
        v = z + Math.sin(a) * d * 1.27
      if (floor(u, v) > -0.13 || (v < 10.8 && u > edge(v) - 0.24 && u < 7.9)) continue
      if (waders.some(([px, pz]) => Math.hypot(px - u, pz - v) < 1.1)) continue
      if (places.some(([px, pz]) => Math.hypot(px - u, pz - v) < 0.27)) continue
      places.push([u, v, random() * 6.28, scale * (1.6 - d) * (0.54 + 0.69 * random())])
      if (--remaining === 0) break
    }
  }
  return places
}

// A clump is a single instanced mesh. Fold each narrow ribbon along a
// parabolic arc and keep the bottom pair of vertices exactly at the water.
export function sedge() {
  const { point, quad, finish } = mesh()
  const random = seeded(901)
  for (let i = 0; i < 19; i++) {
    const plume = i < 3
    const a = i * 2.39996
    const x = Math.cos(a),
      z = Math.sin(a)
    const d = 0.113 * Math.sqrt(random())
    const lean = plume ? 0.11 + 0.16 * random() : 0.12 + 0.2 * random()
    const height = plume ? 0.62 + 0.24 * random() : 0.2 + 0.32 * random()
    const tint = [0xe09c58, 0xe8b272, 0xbd7659, 0xc49451, 0x999059][i % 5]
    let last
    function section(t, w, color) {
      const r = d + lean * t * t
      const y = height * t * (1 - (plume ? 0 : 0.27) * t * t)
      const j = point(x * r - z * w, y, z * r + x * w, color)
      point(x * r + z * w, y, z * r - x * w, color)
      if (last !== undefined) quad(last, last + 1, j + 1, j)
      last = j
    }
    section(0, plume ? 0.006 : 0.018, 0x674638)
    section(0.5, plume ? 0.005 : 0.012, tint)
    if (!plume) section(1, 0, 0xffdc9b)
    else {
      section(0.76, 0.004, 0xffc17b)
      section(0.79, 0.02, 0xdd8359)
      section(0.88, 0.026, 0xffc690)
      section(1, 0.002, 0xffefb9)
      for (let k = 0; k < 7; k++) {
        const t = 0.78 + 0.028 * k,
          r = d + lean * t * t
        const u = x * r,
          v = z * r,
          y = height * t
        const s = k % 2 ? 1 : -1
        const b = point(u, y, v, 0xc86e50)
        point(u - 0.012 * z, y + 0.009, v + 0.012 * x, 0xffb984)
        point(u + 0.055 * x + 0.025 * s * z, y + 0.047, v + 0.055 * z - 0.025 * s * x, 0xffdfb1)
        point(u + 0.012 * z, y + 0.019, v - 0.012 * x, 0xffc88e)
        quad(b, b + 1, b + 2, b + 3)
      }
    }
  }
  return finish()
}
