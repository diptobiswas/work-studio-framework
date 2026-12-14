import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute } from 'three'
import { M, pi, seeded, v } from '../../src/mesh.js'

// Across the garden and in toward the hearth, in metres. Keep the outer
// shoots away from the curved window and the nearest hanging lantern.
function position(across, height, inward) {
  const d = Math.max(5.57 - Math.sqrt(7.24 ** 2 - across ** 2), Math.min(2.03, inward))
  return v(0.68 * across + 0.733 * d, height, -0.733 * across + 0.68 * d)
}

function mesh(points, uv, indices) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Opposing lobes folded around a raised midrib. The first point of the
// outline is the attachment to the twig. Flex grows out toward the tips.
function blade() {
  const outline = [
    [0, 0],
    [0.11, -0.42],
    [0.29, -0.18],
    [0.43, -0.61],
    [0.46, -0.21],
    [0.84, -0.46],
    [0.53, -0.09],
    [1, 0],
    [0.53, 0.09],
    [0.84, 0.46],
    [0.46, 0.21],
    [0.43, 0.61],
    [0.29, 0.18],
    [0.11, 0.42],
  ]
  const xyz = [0.32, 0.09, 0],
    uv = [0.32, 0],
    triangles = []
  outline.forEach(([x, z], i) => {
    xyz.push(x, 0.045 * x - 0.31 * Math.abs(z) - 0.18 * x * x, z)
    uv.push(x, z)
    triangles.push(0, ((i + 1) % outline.length) + 1, i + 1)
  })
  return mesh(xyz, uv, triangles)
}
const leaf = blade()
const colour = [0x590b12, 0x84171a, 0x9e1b0d, 0xb83310, 0xd14d14, 0xe96219, 0xf4932b, 0xffb844]

// Carry the previous cross section along the limb to avoid twisting at
// bends. Narrow twigs need only three sides. Growth ridges taper with age.
function limb(m, x, z, path, radius, sides, subdivisions = 1) {
  const spine =
    subdivisions === 1
      ? path
      : new CatmullRomCurve3(path).getPoints((path.length - 1) * subdivisions)
  const last = spine.length - 1
  const xyz = [],
    uv = [],
    triangles = []
  const axis = v(1, 0, 0),
    ring = sides + 1
  let length = 0
  spine.forEach((p, i) => {
    const t = i / last
    const tangent = spine[Math.min(last, i + 1)]
      .clone()
      .sub(spine[Math.max(0, i - 1)])
      .normalize()
    const normal = tangent.clone().cross(axis).normalize()
    axis.crossVectors(normal, tangent)
    const tip = sides >= 8 ? 0.043 : sides === 6 && radius < 0.06 ? 0.014 : 0.001
    const width = tip + (radius - tip) * (1 - t) ** 0.98 + radius * 0.21 * Math.exp(-16 * t)
    if (i) length += p.distanceTo(spine[i - 1])
    for (let j = 0; j <= sides; j++) {
      const theta = (2 * pi * j) / sides
      const r =
        width * (1 + 0.093 * Math.sin(5 * theta + 3 * t) + 0.061 * Math.sin(3 * theta - 5 * t))
      const q = p
        .clone()
        .addScaledVector(axis, r * Math.cos(theta))
        .addScaledVector(normal, r * Math.sin(theta))
      xyz.push(q.x, q.y, q.z)
      uv.push(j / sides, length)
      if (i && j) {
        const k = i * ring + j
        triangles.push(k - ring - 1, k - ring, k, k, k - 1, k - ring - 1)
      }
    }
  })
  m.add(mesh(xyz, uv, triangles), x, 0, z, radius > 0.045 ? 0x66524a : 0x69392e, M.bark)
}

export function maple(m, x, z) {
  // Preserve distinct tiers of open sky as seen from the doorway. Each
  // fork starts at a knot in the parent, including the low root flare.
  const trunk = [
    [0.08, 0.16, 0.02],
    [-0.19, 0.59, 0.02],
    [-0.14, 0.91, 0.08],
    [0.12, 1.39, -0.08],
    [0.11, 1.69, -0.16],
    [-0.24, 2.12, -0.24],
    [-0.33, 2.51, -0.27],
    [-0.08, 3, -0.37],
    [0.12, 3.61, -0.09],
  ]
  const branch = (knots, width, sides = 8) =>
    limb(
      m,
      x,
      z,
      knots.map((q) => position(...q)),
      width,
      sides,
      3,
    )
  branch(trunk, 0.242, 14)
  const roots = seeded(1147)
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      d = 0.84 + roots() * 0.44
    branch(
      [
        trunk[1],
        [-0.16 + 0.32 * Math.cos(a), 0.38, 0.34 * Math.sin(a)],
        [0.64 * Math.cos(a + 0.24), 0.295, 0.64 * Math.sin(a + 0.24)],
        [d * Math.cos(a), 0.12, d * Math.sin(a)],
      ],
      0.108,
      6,
    )
  }
  const left = [
    trunk[3],
    [-0.36, 1.67, 0.16],
    [-1.04, 1.87, 0.35],
    [-1.48, 2.13, 0.46],
    [-2.21, 2.29, 0.35],
  ]
  const right = [
    trunk[4],
    [0.62, 1.91, -0.09],
    [0.98, 2.32, 0.05],
    [1.61, 2.41, 0.28],
    [2.21, 2.73, 0.22],
  ]
  const near = [trunk[3], [0.22, 1.82, 0.32], [0.05, 2.37, 0.81], [0.33, 2.84, 1.2]]
  const far = [trunk[5], [-0.76, 2.61, -0.4], [-1.21, 2.73, -0.58], [-1.62, 3.12, -0.44]]
  branch(left, 0.132)
  branch(right, 0.119)
  branch(near, 0.095)
  branch(far, 0.091)

  // The crown grows in pairs of opposite leaves. Separate seeds for wood
  // and leaves keep the fork positions stable when the foliage changes.
  function spray(id, from, tip, season) {
    const grow = seeded(8213 + id * 3389),
      buds = seeded(7001 + id * 2399)
    const [u, h, d] = tip
    const heading = Math.atan2(d - from[2], u - from[0])
    const hinge = position(
      0.44 * from[0] + 0.56 * u + 0.18 * (grow() - 0.5),
      0.38 * from[1] + 0.62 * h + 0.33 * (grow() - 0.43),
      0.44 * from[2] + 0.56 * d + 0.28 * (grow() - 0.5),
    )
    const end = position(...tip)
    const fork = position(...from)
    limb(m, x, z, [fork, hinge, end], 0.046, 6, 3)
    for (let j = 0; j < 5; j++) {
      const angle = heading + (j - 2) * 0.91 + 0.5 * (grow() - 0.5)
      const size = 0.34 + grow() * 0.38
      const a = u + size * Math.cos(angle),
        b = d + 0.88 * size * Math.sin(angle)
      const level = h + 0.12 + grow() * 0.42 - 0.35 * size
      const elbow = position((a + u) / 2, level + 0.06, (b + d) / 2)
      const bud = position(a, level, b)
      limb(m, x, z, [j === 2 ? end : hinge, elbow, bud], 0.015, 4, 2)
      for (let k = 0; k < 4; k++) {
        const turn = angle + (k - 1.5) * 1.24 + grow() * 0.33
        const reach = 0.19 + 0.25 * grow(),
          lift = 0.45 * grow() - 0.232
        const px = a + Math.cos(turn) * reach,
          pz = b + Math.sin(turn) * reach
        const base = k === 0 ? elbow : bud
        const mid = position((px + a) / 2, level + 0.095 + lift * 0.61, (pz + b) / 2)
        const terminal = position(px, level + lift, pz)
        limb(m, x, z, [base, mid, terminal], 0.005, 3)
        const shade = season + Math.floor(buds() * 3)
        for (let node = 0; node < 5; node++) {
          const p =
            node < 2
              ? base.clone().lerp(mid, 0.45 + 0.275 * node)
              : mid.clone().lerp(terminal, (node - 2) / 2)
          const yaw = -turn + node * 1.53 + 0.41 * buds()
          for (let side = 0; side < 2; side++) {
            const length = 0.112 + 0.072 * buds()
            const index = Math.min(7, shade + Math.floor(1.65 * buds() + node * 0.33))
            m.add(
              leaf,
              x + p.x,
              p.y,
              z + p.z,
              colour[index],
              M.maple,
              [buds() - 0.5, yaw + side * pi, 0.94 * buds() - 0.64],
              [length, length, length],
            )
          }
        }
      }
    }
  }
  const tiers = [
    [left[2], [-1.24, 2.27, 1.13], 0],
    [left[3], [-1.75, 2.27, -0.29], 1],
    [left[4], [-2.42, 2.45, 0.57], 2],
    [right[1], [1.24, 2.21, -0.96], 0],
    [right[2], [1.36, 2.68, 0.98], 1],
    [right[4], [2.29, 2.84, 0.06], 1],
    [near[2], [-0.6, 2.92, 1.4], 1],
    [near[3], [0.63, 3.21, 1.36], 2],
    [far[2], [-1.67, 3.03, 0.43], 2],
    [far[3], [-1.46, 3.31, -0.6], 2],
    [trunk[6], [0.21, 3.07, -1.06], 1],
    [trunk[7], [1.16, 3.44, -0.25], 2],
    [trunk[7], [-0.68, 3.68, 0.12], 2],
    [trunk[8], [0.39, 3.96, 0.31], 3],
  ]
  tiers.forEach(([from, tip, season], i) => spray(i, from, tip, season))

  // Litter collects on the rug just beyond the pebbles.
  const litter = seeded(65)
  for (let i = 0; i < 22; i++) {
    const a = (litter() - 0.5) * 1.99 + 0.77,
      d = 1 + litter() * 0.43
    const length = 0.095 + 0.059 * litter()
    m.add(
      leaf,
      x + Math.sin(a) * 2.1 * d,
      0.066,
      z + Math.cos(a) * 1.63 * d,
      colour[i % 6],
      M.leaf,
      [0, a * i, 0.138],
      [length, length * 0.42, length],
    )
  }
  if (!m.indexed) return
  const autumn = seeded(1967)
  for (let i = 0; i < 18; i++) {
    const a = i * 2.39996,
      radius = Math.sqrt(autumn()) * 1.46
    m.add(
      leaf,
      x + Math.sin(a) * radius,
      2.59 + autumn() * 0.89,
      z + Math.cos(a) * radius * 0.77,
      colour[(i % 5) + 3],
      M.drift,
      [0, a, 0],
      [0.143, 0.143, 0.143],
    )
  }
}
