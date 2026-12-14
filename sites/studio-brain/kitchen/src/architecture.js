import { Sphere, Vector3, BufferGeometry, Float32BufferAttribute } from 'three'
import { builder, seeded, pi, M } from './mesh.js'
import { edge, rightEdge } from './layout.js'

import { brine } from './shore/colony.js'

export function terrace() {
  const { quad, finish } = builder()
  for (let i = 0; i < 548; i++) {
    const a = -44 + i * 0.1,
      b = a + 0.1
    const l = edge(a),
      r = rightEdge(a),
      next = edge(b),
      end = rightEdge(b)
    quad([l, 0, a], [next, 0, b], [end, 0, b], [r, 0, a], 0xf9e7df, M.path)
    for (const [x, y] of [
      [l, next],
      [r, end],
    ]) {
      quad([x, -0.21, a], [y, -0.21, b], [y, 0, b], [x, 0, a], 0xd0afaf, M.path)
    }
  }
  return finish()
}
// A stepped crystal rising through the surface. No submerged faces. Eight
// shared corners replace sixty independent vertices on every piece of salt.
function crystal() {
  const shape = new BufferGeometry()
  const positions = [
    -1,0,-.7, .83,0,-1, 1,0,.69, -.91,0,1,
    -.48,.7,-.39, .38,1,-.68, .75,.78,.52, -.66,.58,.76,
  ]
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setIndex([0,4,5, 5,1,0, 1,5,6, 6,2,1, 2,6,7, 7,3,2,
    3,7,4, 4,0,3, 4,7,6, 6,5,4])
  shape.computeVertexNormals()
  return shape
}
export function salt() {
  const { add, finish } = builder(),
    rng = seeded(135)
  // Broken rims cluster at the edge of the shallows.
  const stone = crystal()
  const clusters = []
  let end = 0
  for (let i = 0; i < 86; i++) {
    const z = 9 - rng() * 66,
      x = edge(Math.max(-42, z)) - rng() ** 1.25 * 20
    const scale = 0.25 + rng() * 0.82
    const theta = pi * rng(),
      length = 0.35 + rng() * 4
    for (let j = 0; j < length * 27; j++) {
      const a = theta + j * 0.035,
        d = j * 0.034
      const px = x + d * Math.cos(a) + 0.12 * (rng() - 0.5),
        pz = z + d * Math.sin(a) + 0.12 * (rng() - 0.5)
      if (px > edge(Math.max(-42, pz)) - 0.12 && px < rightEdge(pz) + 0.12)
        continue
      const w = scale * (0.032 + 0.071 * rng())
      end += stone.index.count
      add(
        stone,
        px,
        brine,
        pz,
        j % 3 ? 0xffedea : 0xfffbf5,
        M.salt,
        [0, rng() * pi, 0],
        [w, w * (.22 + .53 * rng()), w * (.42 + .49 * rng())],
      )
    }
    // Include jitter and stone size in the bound, even on the last curl.
    const radius = length * 27 * 0.034 + 0.26
    clusters.push({ sphere: new Sphere(new Vector3(x, brine, z), radius), end })
  }
  return { geometry: finish(), clusters }
}
