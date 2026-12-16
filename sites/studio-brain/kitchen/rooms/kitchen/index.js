import {
  CatmullRomCurve3,
  TubeGeometry,
  Vector3,
  IcosahedronGeometry,
  TorusGeometry,
} from 'three'
import { maple } from './maple.js'
import { seating } from './seating.js'
import { seeded, pi, M } from '../../src/mesh.js'

import { hearthZ as Z } from './room.js'

const copper = 0xd99664,
  cream = 0xffedcf,
  amber = 0xffc57c
const flat = [pi / 2, 0, 0]
const stone = new IcosahedronGeometry(1, 1)
const pebble = new IcosahedronGeometry(1)
const tau = 2 * pi
export const lamps = [
  [-0.24, 3.68, -4.29, 0.62],
  [1.65, 3.29, -6.13, 0.49],
  [-1.69, 3.21, -6.91, 0.47],
  [0.6, 2.83, -8.1, 0.37],
  [-0.8, 3.77, -9.6, 0.4],
  [2.1, 3.86, -10.1, 0.55],
  [-2.92, 3.94, -8.58, 0.32],
]

function loop(m, x, y, z, r, width, color, kind, angle = flat) {
  m.add(new TorusGeometry(r, width, 6, 48), x, y, z, color, kind, angle)
}
function ribbon(m, points, rad, color, kind, count = 18) {
  const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
  m.add(new TubeGeometry(path, count, rad, 7), 0, 0, 0, color, kind)
}
function pavilion(m) {
  // A turned profile gives the ceiling actual recesses between the illuminated ribs.
  const { cyl, rod } = m
  cyl(0, -0.105, Z, 7.85, 7.73, 0.244, 0xd3b8a0, M.shell, undefined, 120)
  cyl(0, 5.69, Z, 7.95, 7.95, 0.28, 0xb57b56, M.oak, undefined, 120)
  for (let j = 0; j < 8; j++) {
    const radius = 7.72 - j * 0.886
    const path = [
      [radius + 0.14, 5.54],
      [radius + 0.105, 5.372],
      [radius + 0.04, 5.34],
      [radius - 0.05, 5.32],
      [radius - 0.461, 5.32],
      [radius - 0.569, 5.345],
      [radius - 0.611, 5.394],
      [radius - 0.616, 5.521],
    ]
    for (let k = 0; k < 120; k++) {
      const point = ([rad, y], u) => [
        rad * Math.sin((u * tau) / 120),
        y,
        Z + rad * Math.cos((u * tau) / 120),
      ]
      for (let h = 1; h < path.length; h++)
        m.quad(
          point(path[h - 1], k),
          point(path[h], k),
          point(path[h], k + 1),
          point(path[h - 1], k + 1),
          0xbb8855,
          M.oak,
        )
    }
    loop(m, 0, 5.473, Z, radius - 0.677, 0.052, amber, M.light)
    loop(m, 0, 5.326, Z, radius - 0.432, 0.008, copper, M.metal)
  }
  loop(m, 0, 5.192, Z, 7.716, 0.171, 0xa56943, M.oak)
  loop(m, 0, 5.097, Z, 7.564, 0.021, copper, M.metal)
  loop(m, 0, 0.057, Z, 7.634, 0.051, 0x6a4735, M.metal)
  loop(m, 0, 0.044, Z, 7.55, 0.013, amber, M.light)
  // Fixed glazing has thin mullions. The entire entry between the first pair stays clear.
  for (let j = 1; j < 28; j++) {
    const angle = (tau * j) / 28
    const x = Math.sin(angle) * 7.631,
      z = Z + 7.631 * Math.cos(angle)
    const portal = j === 1 || j === 27
    cyl(
      x,
      2.603,
      z,
      portal ? 0.188 : 0.023,
      portal ? 0.188 : 0.023,
      5.17,
      portal ? 0x9e5c38 : 0x614644,
      portal ? M.oak : M.metal,
      undefined,
      portal ? 28 : 8,
    )
    if (portal) {
      for (const y of [0.12, 4.971])
        cyl(x, y, z, 0.192, 0.192, 0.182, copper, M.metal)
      rod([x, 0.22, z + 0.191], [x, 4.876, z + 0.191], 0.019, amber, M.light)
    }
  }
  // A shelter over the entry frames the view of the furniture from the path.
  for (const side of [-1, 1]) {
    const pts = []
    for (let i = 0; i <= 18; i++) {
      const a = (i * pi) / 36
      pts.push([
        side * 1.698 * Math.cos(a),
        3.462 + 1.633 * Math.sin(a),
        -0.246,
      ])
    }
    ribbon(m, pts, 0.173, 0x99522c, M.oak, 32)
    ribbon(
      m,
      pts.map(([x, y, z]) => [x, y, z + 0.171]),
      0.019,
      amber,
      M.light,
      32,
    )
  }
  cyl(0, 0.038, Z, 5.395, 5.434, 0.044, 0xf4dbc0, M.rug, undefined, 120)
  loop(m, 0, 0.048, Z, 5.39, 0.018, 0xb77d58, M.rug)
}
function lights(m) {
  for (const [x, y, z, r] of lamps) {
    m.rod([x, 5.55, z], [x, y, z], 0.006, 0x392621, M.metal, 6)
    m.orb(x, y, z, r, r * 0.788, r, cream, M.lamp, 30)
    for (const s of [-1, 1]) {
      m.cyl(
        x,
        y + s * r * 0.757,
        z,
        r * 0.254,
        r * 0.254,
        0.035,
        copper,
        M.metal,
      )
      loop(m, x, y + s * r * 0.783, z, r * 0.222, 0.011, cream, M.light)
    }
  }
}
function garden(m, r, rng) {
  const x = -4.12,
    z = -11.44
  r.obstacles.push([x, z, 3.4, 2.83])
  // Shallow bed, quartz river stones, low moss and a multi-trunk specimen maple.
  m.orb(x, 0.085, z, 2.09, 0.182, 1.595, 0x4c372d, M.stone, 32)
  for (let j = 0; j < 304; j++) {
    const a = j * 2.39996,
      d = Math.sqrt(rng()),
      size = 0.038 + 0.094 * rng()
    const px = x + Math.sin(a) * d * 2.1,
      pz = z + Math.cos(a) * d * 1.6
    m.add(
      pebble,
      px,
      0.07 + 0.18 * (1 - d * d),
      pz,
      [0xc4a790, 0xab7359, 0x91726a, 0xe7d7be][j % 4],
      M.stone,
      [0, a, 0.15],
      [size * 1.37, size, size],
    )
  }
  for (let i = 0; i < 27; i++) {
    const a = i * 2.39996,
      d = Math.sqrt(rng()) * 0.85,
      rad = 0.098 + rng() * 0.405
    m.add(
      stone,
      x + Math.sin(a) * d * 1.94,
      0.166,
      z + Math.cos(a) * d * 1.45,
      i % 3 ? 0x8f7d68 : 0x737031,
      M.stone,
      [rng(), a, rng()],
      [rad * 1.48, rad, rad],
    )
  }
  // Tapered tufts catch the light in the gaps between the stones.
  for (let i = 0; i < 47; i++) {
    const a = i * 2.39996,
      d = 0.48 + rng() * 0.49
    const px = x + Math.sin(a) * 1.97 * d,
      pz = z + Math.cos(a) * 1.54 * d
    const h = 0.24 - 0.172 * d * d,
      size = 0.145 + 0.24 * rng()
    for (let k = 0; k < 17; k++) {
      const theta = k * 2.39996,
        spread = 0.063 + 0.198 * rng()
      const dx = Math.cos(theta),
        dz = Math.sin(theta)
      const lift = size * (0.77 + rng() * 0.56)
      const at = (reach, high, width) => [
        px + dx * reach + dz * width,
        h + high,
        pz + dz * reach - dx * width,
      ]
      const tone = [0x566827, 0xb4ac43, 0x6e7b31, 0x909637][k % 4]
      const l = at(0.52 * spread, 0.82 * lift, -0.009),
        r = at(0.52 * spread, 0.82 * lift, 0.009)
      m.quad(
        at(0.25 * spread, 0, -0.009),
        at(0.25 * spread, 0, 0.009),
        r,
        l,
        tone,
        M.leaf,
      )
      m.quad(
        l,
        r,
        at(spread, lift, 0.001),
        at(spread, lift, -0.001),
        tone,
        M.leaf,
      )
    }
  }
  maple(m, x, z)
}
function hearth(m, r) {
  const { cyl } = m
  r.obstacles.push([0, Z, 2.83, 2.83])
  cyl(0, 0.147, Z, 1.298, 1.19, 0.174, amber, M.light, undefined, 96)
  cyl(0, 0.369, Z, 1.454, 1.451, 0.378, 0xc98254, M.metal, undefined, 112)
  for (const y of [0.192, 0.544]) loop(m, 0, y, Z, 1.44, 0.027, copper, M.metal)
  cyl(0, 0.563, Z, 1.406, 1.406, 0.028, 0x9e634e, M.metal, undefined, 112)
  for (let i = 0; i < 5; i++)
    loop(
      m,
      0,
      0.579,
      Z,
      0.534 + i * 0.16,
      0.006,
      i === 1 ? amber : copper,
      i === 1 ? M.light : M.metal,
    )
}
export function lounge(m, r) {
  pavilion(m)
  lights(m)
  garden(m, r, seeded(472))
  hearth(m, r)
  seating(m, r)
}

export function loungePanels(m, panel, pavilion) {
  panel(-.5, 1.42, Z, 1, 1, M.hearthMark)
  panel(-0.5, 6.135, 0.27, 1, 1, M.icon)
  // Tangent to the outer face, clear of the glass and the timber jamb.
  const a = pavilion.gap + 0.2
  const radius = pavilion.radius + 0.12
  const corner = (u, y) => [
    radius * Math.sin(a) + u * Math.cos(a),
    y,
    pavilion.center + radius * Math.cos(a) - u * Math.sin(a),
  ]
  m.quad(
    corner(-1.14, 1.34), corner(1.14, 1.34),
    corner(1.14, 1.964), corner(-1.14, 1.964), cream, M.plaque,
  )
}
