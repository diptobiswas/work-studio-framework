import {
  BufferGeometry,
  Float32BufferAttribute,
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
} from 'three'
import { M, pi } from '../../src/mesh.js'

const tau = 2 * pi
const { sin, cos, abs, exp } = Math
const ivory = 0xf6e5cb,
  linen = 0xffeedb,
  cord = 0xc8a17d
const bronze = 0xd49a62,
  glow = 0xffac56
const power = (x, p) => (abs(x) < 1e-8 ? 0 : Math.sign(x) * abs(x) ** p)
const curve = (points) =>
  new CatmullRomCurve3(points.map((p) => new Vector3(...p)))

// Sweep cross sections as indexed rings so shading stays continuous around
// the seams. The throw has two free edges instead of a closed cross section.
function fabric(
  m,
  around,
  rows,
  point,
  color,
  material = M.velvet,
  open = false,
) {
  const g = new BufferGeometry()
  const p = [],
    uv = [],
    indices = []
  const width = around + Number(open)
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < width; i++) {
      const u = i / around,
        v = j / rows
      p.push(...point(u, v))
      uv.push(u, v)
      if (i === around || j === rows) continue
      const a = j * width + i,
        b = j * width + ((i + 1) % width)
      indices.push(a, b, a + width, b, b + width, a + width)
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  m.add(g, 0, 0, 0, color, material)
}
function seam(m, at, steps, radius, color, kind = M.velvet, loop = false) {
  const path = curve(
    Array.from({ length: steps + Number(!loop) }, (_, i) => at(i / steps)),
  )
  path.closed = loop
  m.add(new TubeGeometry(path, steps, radius, 5, loop), 0, 0, 0, color, kind)
}

const atArc = (radius, y, a) => [radius * cos(a), y, -7.7 + radius * sin(a)]
const start = -1.68,
  end = 1.067,
  count = 8,
  arc = (end - start) / count
// The radial cuts let all modules meet along their full depth. A slight
// compression at the waist gives each seam the shadow of two touching pads.
function crescent(m, r) {
  for (let j = 0; j < count; j++) {
    const mid = start + arc * (j + 0.5)
    const seat = (u, v) => {
      const t = pi * (v - 0.5),
        q = tau * u
      const slide = power(sin(t), 0.436)
      const join = power(cos(t), 0.443)
      const depth = power(cos(q), 0.55) * join
      const high = power(sin(q), 0.59) * join
      const indent = exp(-6 * (depth + 0.08) ** 2 - 4 * slide ** 2)
      const stitch = 0.008 * exp(-120 * high ** 2)
      return atArc(
        4.17 + (0.8 - stitch) * depth,
        0.326 +
          0.249 * high -
          0.024 * indent +
          0.005 * sin(5 * slide + j) * high,
        mid + slide * (arc * 0.5 + 0.001),
      )
    }
    fabric(m, 36, 24, seat, ivory)
    // A separately reclined and channel-stitched backrest, with lower ends
    // that form a padded arm where the crescent returns into the room.
    const back = (u, v) => {
      const t = pi * (v - 0.5),
        q = tau * u
      const slide = sin(t)
      const join = power(cos(t), 0.394)
      const tuft = 0.023 * cos(slide * 3 * pi)
      const turn = j === 0 ? -slide : j === count - 1 ? slide : 0
      const endCap = Math.max(0, turn) ** 2
      const h = power(sin(q), 0.59) * join
      const y = 0.599 + h * (0.514 + tuft * 0.5) - endCap * 0.129 * (1 + h)
      const x =
        4.91 +
        power(cos(q), 0.612) * join * (0.331 + tuft) +
        0.2 * (y - 0.58) -
        0.158 * endCap
      return atArc(x, y, mid + slide * (arc * 0.5 + 0.002))
    }
    fabric(m, 30, 32, back, j % 2 ? ivory : linen)
    if (j === 0 || j === count - 1) {
      const edge = j === 0 ? 0.08 : 0.92
      seam(m, (u) => seat(u, edge), 40, 0.007, cord, M.velvet, true)
      seam(m, (u) => back(u, edge), 40, 0.007, cord, M.velvet, true)
    }
    for (const radius of [3.87, 4.75]) {
      for (const offset of [-0.26, 0.26]) {
        const [x, , z] = atArc(radius, 0, mid + arc * offset)
        r.obstacles.push([x, z, 0.867, 0.867])
      }
    }
  }
  for (const [radius, y, size, color, mat] of [
    [3.82, 0.112, 0.065, 0x673c2a, M.oak],
    [3.756, 0.099, 0.007, glow, M.light],
    [4.81, 0.106, 0.056, bronze, M.metal],
  ]) {
    seam(
      m,
      (u) => atArc(radius, y, start + 0.05 + u * (end - start - 0.1)),
      72,
      size,
      color,
      mat,
    )
  }
  // Radial depth, height and tangential width of each hand-set pillow.
  for (const [a, tilt, col, w, h] of [
    [-1.31, -0.125, 0xbc562c, 0.38, 0.244],
    [-1.16, 0.103, 0x92361b, 0.341, 0.235],
    [-1.023, -0.16, 0xcc6138, 0.36, 0.251],
    [-0.545, 0.176, 0xa44627, 0.418, 0.254],
    [-0.385, -0.235, 0xd46937, 0.37, 0.231],
    [0.2, 0.18, 0x994229, 0.41, 0.276],
    [0.684, -0.21, 0xbf4e2b, 0.36, 0.237],
  ]) {
    const pillow = (u, v) => {
      const t = tau * u,
        b = pi * (v - 0.5)
      const depth = sin(b),
        inflation = power(cos(b), 0.61)
      const side = power(cos(t), 0.462),
        top = power(sin(t), 0.46)
      const pinch = abs(side * top) ** 4
      const x = w * side * inflation * (1 + 0.1 * pinch)
      const y = h * top * inflation * (1 + 0.13 * pinch)
      const fold =
        0.026 * cos(t * 9 + a * 11) * pinch +
        0.013 * sin(y * 23 + x * 3) * abs(side) ** 4
      const lean = 4.42 + 0.42 * y - 0.153 * depth + fold * inflation ** 2
      return atArc(
        lean,
        0.78 + y * cos(tilt) - x * sin(tilt),
        a + (x * cos(tilt) + y * sin(tilt)) / 4.42,
      )
    }
    fabric(m, 36, 16, pillow, col)
    seam(m, (u) => pillow(u, 0.5), 42, 0.005, 0xd47646, M.velvet, true)
  }
}

// A wool throw cascades over the exposed end of the last seat and pools on
// the rug. Its folds continue into individual strands of twisted fringe.
function blanket(m) {
  const path = curve([
    [-1.06, 0.613, 0],
    [-0.758, 0.61, 0],
    [-0.425, 0.627, 0],
    [-0.227, 0.608, 0],
    [-0.073, 0.581, 0],
    [0.054, 0.445, 0],
    [0.093, 0.196, 0],
    [0.157, 0.111, 0],
    [0.314, 0.095, 0],
    [0.509, 0.083, 0],
  ])
  const cloth = (u, v) => {
    u = 1 - u
    const z = path.getPointAt(v),
      dir = path.getTangentAt(v)
    const radial =
      3.918 + (u - 0.5) * (0.822 + 0.112 * v) + 0.042 * sin(7 * v + u * 2)
    const stripe = u * 5.3 + 0.21 * sin(v * 5 + u * 4.6)
    const fold =
      0.027 * cos(tau * stripe) +
      0.011 * cos(tau * stripe * 2.1) +
      0.01 * sin(17 * u - 11 * v)
    const relief = (0.032 + fold) * (1 - 0.76 * v ** 6)
    const length = z.x - dir.y * relief + 0.018 * sin(11 * u + v * 3)
    return atArc(radial, z.y + dir.x * relief, end + length / radial)
  }
  fabric(m, 56, 39, cloth, 0xb24a22, M.knit, true)
  for (const u of [0, 1])
    seam(m, (v) => cloth(u, v), 39, 0.012, 0xc56331, M.knit)
  seam(m, (u) => cloth(u, 1), 56, 0.011, 0xc96332, M.knit)
  for (let i = 0; i < 42; i++) {
    const [x, y, z] = cloth((i + 0.5) / 42, 1)
    const len = 0.13 + 0.044 * sin(i * 1.37)
    seam(
      m,
      (t) => [
        x - t * len + 0.009 * sin(12 * t + i),
        0.068 + (y - 0.068) * (1 - t) ** 3 + 0.007 * sin(t * 7 + i) ** 2,
        z + t * (len * 0.52 + 0.027 * cos(i)) + 0.006 * cos(10 * t + i),
      ],
      7,
      0.005,
      i % 3 === 0 ? 0xe58a4e : 0xaf4520,
      M.knit,
    )
  }
}

// The recliner is one continuous bent upholstered shell. Its section follows
// a sloping seat up through the lumbar support and over into a padded hood.
function cocoon(m, r) {
  const x = -3.97,
    z = -6.94,
    yaw = 0.383
  const chair = (forward, y, side) => [
    x + forward * cos(yaw) - side * sin(yaw),
    y,
    z + forward * sin(yaw) + side * cos(yaw),
  ]
  const spine = curve([
    [0.89, 0.277, 0],
    [0.77, 0.322, 0.555],
    [0.54, 0.39, 0.764],
    [0.2, 0.342, 0.81],
    [-0.27, 0.317, 0.851],
    [-0.603, 0.424, 0.874],
    [-0.858, 0.788, 0.875],
    [-0.866, 1.224, 0.849],
    [-0.662, 1.571, 0.814],
    [-0.278, 1.777, 0.768],
    [0.067, 1.813, 0.656],
    [0.271, 1.787, 0.478],
    [0.344, 1.77, 0],
  ])
  // Sample in the profile plane so tapering the ends cannot tilt the normal.
  const sections = new Map()
  function shell(u, v) {
    if (!sections.has(v)) {
      const p = spine.getPoint(v),
        d = spine.getTangent(v)
      const len = Math.hypot(d.x, d.y)
      sections.set(v, [p, d.y / len, -d.x / len])
    }
    const [p, nx, ny] = sections.get(v)
    const s = cos(u * tau),
      w = p.z * s
    const rib = 0.019 * cos(9 * pi * s)
    const outer = power(sin(u * tau), 0.59)
    const thick = 0.194 - 0.084 * v + 0.027 * sin(4 * pi * v) + rib
    const rim = (0.098 + 0.23 * exp(-((v - 0.51) ** 2) / 0.053)) * s ** 4
    const n = (outer * thick + rim) * Math.min(1, p.z * 2.6)
    return chair(p.x + nx * n, p.y + ny * n, w)
  }
  fabric(m, 128, 60, shell, linen)
  for (const u of [0, 0.5]) {
    seam(m, (v) => shell(u, v), 64, 0.014, cord)
    seam(m, (v) => shell(u + 0.035, v), 64, 0.006, bronze, M.metal)
  }
  // The loose cylindrical neck roll is attached to the concave face.
  const roll = (u, v) => {
    const b = pi * (v - 0.5),
      s = power(sin(b), 0.523)
    const d = 0.147 * power(cos(b), 0.304) * (1 - 0.036 * cos(6 * pi * s))
    return chair(-0.537 + d * cos(tau * u), 1.136 + d * sin(tau * u), s * 0.573)
  }
  fabric(m, 28, 28, roll, ivory)
  for (const v of [0.111, 0.889])
    seam(m, (u) => roll(u, v), 32, 0.008, cord, M.velvet, true)
  m.cyl(x, 0.139, z, 0.524, 0.569, 0.167, bronze, M.metal, undefined, 56)
  m.ring(x, 0.104, z, 0.546, 0.021, glow, M.light, [pi / 2, 0, 0])
  r.obstacles.push([x, z, 1.877, 1.734])
}

function ottoman(m, r) {
  const x = -2.532,
    z = -6.047
  const roll = (u, v) => {
    const t = -u * tau,
      b = pi * (v - 0.5)
    const side = power(cos(b), 0.559)
    const lobe = cos(t * 24)
    const d = side * (0.703 + 0.018 * lobe)
    const y =
      0.262 +
      power(sin(b), 0.64) * (0.194 + 0.011 * lobe * side) -
      0.062 * exp(-24 * d * d) * v ** 3
    return [x + d * cos(t), y, z + 0.895 * d * sin(t)]
  }
  fabric(m, 144, 25, roll, ivory)
  m.orb(x, 0.392, z, 0.105, 0.028, 0.093, cord, M.velvet, 16)
  m.cyl(x, 0.093, z, 0.487, 0.453, 0.074, bronze, M.metal, undefined, 48)
  r.obstacles.push([x, z, 1.375, 1.212])
}
export function seating(m, r) {
  crescent(m, r)
  blanket(m)
  cocoon(m, r)
  ottoman(m, r)
}
