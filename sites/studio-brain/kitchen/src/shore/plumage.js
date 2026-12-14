// Lofts in the sagittal plane. A circular section along the neck becomes
// an ellipse over the breast and tapers to a flat fan at the tail.
import { BufferGeometry, Float32BufferAttribute } from 'three'

export function mesh() {
  const positions = [],
    colors = [],
    parts = [],
    indices = []
  function point(x, y, z, tint, part = 0, weight = 0) {
    const i = positions.length / 3
    positions.push(x, y, z)
    colors.push((tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255)
    parts.push(part, weight)
    return i
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, c, d, a)
  }
  function loft(profile, sides, part = 0) {
    if (part === 1 && profile.length > 4) {
      // Interleave the cubic midpoints for a smooth neck in close views.
      const rings = []
      for (let i = 0; i < profile.length - 1; i++) {
        const a = profile[Math.max(0, i - 1)],
          b = profile[i]
        const c = profile[i + 1],
          d = profile[Math.min(i + 2, profile.length - 1)]
        rings.push(
          b,
          b.map((v, k) => (k === 4 ? v : (9 * (v + c[k]) - a[k] - d[k]) / 16)),
        )
      }
      rings.push(profile.at(-1))
      profile = rings
    }
    const start = positions.length / 3
    for (let i = 0; i < profile.length; i++) {
      const [x, y, h, w, tint, z = 0, weight = 0] = profile[i]
      const a = profile[Math.max(0, i - 1)],
        b = profile[Math.min(i + 1, profile.length - 1)]
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
      for (let j = 0; j < sides; j++) {
        const u = (j * 2 * Math.PI) / sides
        const r = Math.cos(u) * h
        point(
          x - r * Math.sin(angle),
          y + r * Math.cos(angle),
          z + w * Math.sin(u),
          tint,
          part,
          weight,
        )
        if (i === 0) continue
        const p = start + i * sides,
          k = (j + 1) % sides
        quad(p + j - sides, p + k - sides, p + k, p + j)
      }
    }
  }
  function finish() {
    const shape = new BufferGeometry()
    shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
    shape.setIndex(indices)
    shape.computeVertexNormals()
    return { positions, colors, parts, indices, normals: shape.attributes.normal.array }
  }
  return { point, quad, loft, finish }
}

const peach = 0xffbaa6,
  blush = 0xffe1ce,
  rose = 0xf96561,
  coral = 0xde3246
const leg = 0xd55853,
  ink = 0x332439

export function flamingo(flight) {
  const { loft, point, quad, finish } = mesh()
  const sides = flight ? 6 : 10
  loft(
    [
      [-0.41, 0.764, 0.002, 0.002, ink],
      [-0.28, 0.739, 0.056, 0.072, rose],
      [-0.12, 0.735, 0.117, 0.116, peach],
      [0.052, 0.72, 0.149, 0.138, blush],
      [0.178, 0.721, 0.109, 0.104, peach],
      [0.238, 0.747, 0.054, 0.054, rose],
      [0.254, 0.762, 0.005, 0.005, rose],
    ],
    sides,
  )
  // Weighted rings define the bend from the breast to the atlas joint.
  loft(
    flight
      ? [
          [0.17, 0.735, 0.072, 0.065, peach],
          [0.32, 0.753, 0.038, 0.039, rose],
          [0.56, 0.745, 0.027, 0.027, peach],
          [0.824, 0.77, 0.027, 0.026, blush],
        ]
      : [
          [0.148, 0.725, 0.069, 0.068, peach, 0, 0],
          [0.235, 0.803, 0.056, 0.052, rose, 0, 0.12],
          [0.246, 0.925, 0.039, 0.036, rose, 0, 0.27],
          [0.181, 1.039, 0.033, 0.03, peach, 0, 0.43],
          [0.126, 1.15, 0.029, 0.029, rose, 0, 0.58],
          [0.132, 1.265, 0.028, 0.027, peach, 0, 0.73],
          [0.194, 1.352, 0.032, 0.029, blush, 0, 0.86],
          [0.29, 1.381, 0.037, 0.035, peach, 0, 1],
        ],
    sides,
    1,
  )
  const x = flight ? 0.84 : 0.298,
    y = flight ? 0.768 : 1.382
  const head = (profile, n) =>
    loft(
      profile.map(([a, b, h, w, t, z]) => [x + a, y + b, h, w, t, z, 1]),
      n,
      2,
    )
  head(
    [
      [-0.062, -0.003, 0.019, 0.02, peach],
      [-0.034, 0.002, 0.052, 0.047, peach],
      [0.016, 0.001, 0.056, 0.048, blush],
      [0.052, -0.009, 0.037, 0.035, blush],
      [0.068, -0.013, 0.02, 0.018, rose],
    ],
    sides,
  )
  head(
    [
      [0.041, -0.008, 0.029, 0.03, peach],
      [0.072, -0.012, 0.03, 0.026, peach],
      [0.109, -0.02, 0.027, 0.023, rose],
      [0.12, -0.032, 0.025, 0.022, ink],
      [0.134, -0.074, 0.015, 0.014, ink],
      [0.127, -0.095, 0.002, 0.002, ink],
    ],
    7,
  )
  for (const side of [-1, 1]) {
    const z = 0.057 * side
    if (flight) {
      loft(
        [
          [0.016, 0.657, 0.024, 0.022, rose, z],
          [-0.34, 0.649, 0.009, 0.009, leg, z],
          [-0.92, 0.665, 0.007, 0.007, leg, z],
          [-1.025, 0.657, 0.003, 0.003, ink, z],
        ],
        4,
      )
      // Stiff upper arm, hinged wrist and a swept fan of black primaries.
      let last
      for (const [span, front, back, h] of [
        [0.06, 0.19, -0.27, 0],
        [0.28, 0.22, -0.24, 0.026],
        [0.56, 0.146, -0.205, 0.043],
        [0.78, 0.04, -0.172, 0.033],
        [0.95, -0.169, -0.21, 0],
      ]) {
        const section = [front, 0.4 * front + 0.6 * back, back].map((u, i) =>
          point(
            u,
            0.75 + h + (i === 1 ? 0.038 : 0),
            side * span,
            [peach, coral, ink][i],
            3,
            span,
          ),
        )
        if (last)
          for (let i = 0; i < 2; i++) quad(last[i], section[i], section[i + 1], last[i + 1])
        last = section
      }
      for (let i = 0; i < 8; i++) {
        const v = 0.56 + 0.05 * i
        const a = point(-0.067, 0.79, side * v, coral, 3, v)
        const b = point(-0.19, 0.773, side * (v + 0.04), ink, 3, v + 0.04)
        const c = point(-0.29, 0.736, side * (v + 0.064), ink, 3, v + 0.064)
        const d = point(-0.206, 0.755, side * (v - 0.022), ink, 3, v - 0.022)
        quad(a, b, c, d)
      }
    } else {
      head(
        [
          [0.012, 0.013, 0.001, 0.001, leg, side * 0.047],
          [0.023, 0.013, 0.011, 0.006, 0xffbd54, side * 0.047],
          [0.034, 0.013, 0.001, 0.001, leg, side * 0.047],
        ],
        6,
      )
      head(
        [
          [0.017, 0.013, 0.001, 0.001, ink, side * 0.052],
          [0.024, 0.013, 0.007, 0.004, ink, side * 0.052],
          [0.031, 0.013, 0.001, 0.001, ink, side * 0.052],
        ],
        6,
      )
      const shift = side * 0.06
      loft(
        [
          [shift, 0.0, 0.011, 0.011, leg, z],
          [0.02 + shift, 0.296, 0.009, 0.009, peach, z],
          [0.024 + shift, 0.33, 0.015, 0.015, leg, z],
          [0.02 + shift, 0.35, 0.01, 0.01, leg, z],
          [shift * 0.45, 0.551, 0.012, 0.012, rose, z],
          [shift * 0.44, 0.644, 0.032, 0.029, peach, z],
        ],
        6,
        4,
      )
      loft(
        [
          [-0.412, 0.789, 0.002, 0.002, ink, z],
          [-0.296, 0.765, 0.035, 0.037, ink, z],
          [-0.185, 0.755, 0.078, 0.063, coral, z * 1.44],
          [-0.024, 0.751, 0.102, 0.074, rose, z * 1.63],
          [0.127, 0.755, 0.071, 0.042, peach, z * 1.54],
          [0.185, 0.763, 0.008, 0.006, blush, z],
        ],
        8,
      )
      // The coverts overlap in shallow arcs following the folded wing.
      for (let j = 0; j < 10; j++) {
        const t = j / 9,
          u = 0.126 - 0.314 * t,
          v = 0.754 + 0.054 * Math.sin(t * 3.14)
        const z = side * (0.134 + 0.048 * Math.sin(3.14 * t) - 0.05 * t * t)
        const tip = j % 2 ? 0xf5675f : 0xf47865
        loft(
          [
            [u + 0.022, v + 0.007, 0.001, 0.002, peach, z * 0.84],
            [u - 0.013, v + 0.003, 0.018, 0.009, 0xff9a7f, z * 0.913],
            [u - 0.044, v - 0.009, 0.016, 0.012, 0xfc7c68, z * 0.93],
            [u - 0.081, v - 0.024, 0.01, 0.009, tip, z * 0.88],
            [u - 0.108, v - 0.034, 0.001, 0.001, coral, z * 0.74],
          ],
          5,
        )
      }
    }
  }
  return finish()
}
