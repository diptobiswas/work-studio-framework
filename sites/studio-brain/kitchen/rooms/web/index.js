import { IcosahedronGeometry } from 'three'
import { pi, M } from '../../src/mesh.js'

export const webTrim = 0x5f8397
const turn = [pi / 2, 0, 0]
const gem = new IcosahedronGeometry(1)

export function webInterior(m, r) {
  const x = 1.014,
    y = 1.61,
    z = -3.61
  for (let j = 0; j < 13; j++) {
    m.ring(x, y, z, 0.918, 0.006, 0xb1fbff, M.web, [0.23, (j * pi) / 13, 0.039])
  }
  for (let j = -5; j <= 5; j++) {
    const a = j * 0.24
    m.ring(
      x,
      y + 0.921 * Math.sin(a),
      z,
      0.921 * Math.cos(a),
      0.008,
      0x56e5ff,
      M.web,
      turn,
    )
  }
  for (let j = 0; j < 83; j++) {
    const a = j * 2.4,
      d = Math.acos(1 - (2 * (j + 0.5)) / 83)
    m.add(
      gem,
      x + 0.919 * Math.sin(d) * Math.cos(a),
      y + 0.919 * Math.cos(d),
      z + 0.919 * Math.sin(d) * Math.sin(a),
      0xfff1ae,
      M.web,
      [a, d, a],
      [0.026, 0.026, 0.026],
    )
  }
  for (let j = 0; j < 4; j++)
    m.ring(x, 0.039, z, 0.532 + 0.176 * j, 0.013, 0x59faff, M.light, turn)
  r.obstacles.push([x, z, 1.756, 1.756])
}

export function webPanels(panel) {
  panel(-1.98, 1.04, -3.93, 2.12, 0.772, M.wingTitle)
}
