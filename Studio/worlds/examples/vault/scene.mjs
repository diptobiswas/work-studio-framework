// Project geometry is compiled once. The local coordinate system is metres, Y up.
export default function construct({ T, params, shell, m, box, group, mesh, drum, ring, block, zone }) {
  const { bays } = params
  if (!Number.isInteger(bays) || bays < 4 || bays > 9) throw Error('Choose 4 to 9 bays')
  const length = 14 / bays
  for (let z = 0; z < 14; z++)
    for (let x = 0; x < 8; x++) box(shell, m.stone, x - 3.5, -0.085, z - 6.5, 0.995, 0.17, 0.995, 0.004)
  for (const x of [-2.08, 2.08]) box(shell, m.brass, x, 0.002, 0, 0.03, 0.005, 14)
  for (let i = 0; i <= bays; i++) {
    const z = i * length - 7
    const arch = group(shell, 0, 2.52, z)
    // A masonry vault with separate joints and a narrow brass inlay.
    const shape = new T.Shape()
    shape.absarc(0, 0, 2.48, 0, Math.PI, false)
    shape.lineTo(-2.84, 0)
    shape.absarc(0, 0, 2.84, Math.PI, 0, true)
    shape.closePath()
    mesh(
      arch,
      m.stone,
      0,
      0,
      -0.205,
      new T.ExtrudeGeometry(shape, {
        depth: 0.41,
        curveSegments: 32,
        bevelSize: 0.015,
        bevelThickness: 0.015,
        bevelSegments: 2,
      }),
    )
    for (const s of [-1, 1]) {
      const x = s * 2.66
      box(arch, m.stone, x, -1.26, 0, 0.36, 2.52, 0.41, 0.015)
      box(arch, m.patina, x, -0.064, 0, 0.41, 0.13, 0.46, 0.012)
      box(arch, m.brass, x, -0.114, 0, 0.42, 0.012, 0.47)
      box(arch, m.patina, x, -2.41, 0, 0.42, 0.22, 0.46, 0.012)
      block(x, z, 0.42, 0.46)
      if (i === bays) continue
      const window = group(shell, 4 * s, 0, z + length / 2)
      box(window, m.stone, 0, 0.48, 0, 0.35, 0.96, length)
      box(window, m.timber, 0, 1, 0, 0.49, 0.091, length, 0.012)
      box(window, m.stone, 0, 4.27, 0, 0.35, 2.3, length)
      for (const offset of [0, 0.33, 0.66])
        box(window, m.patina, 0, 2, (-0.5 + offset) * length, 0.15, 2.32, 0.048)
      box(window, m.light, -0.22 * s, 3.1, 0, 0.045, 0.036, length)
    }
  }
  for (let i = -21; i <= 21; i++) {
    const a = (i * Math.PI) / 44
    const rib = group(shell, 0, 2.52, 0)
    rib.rotation.z = a
    box(rib, m.timber, 0, 2.91, 0, 0.191, 0.15, 14.58, 0.01)
    if (i % 5 === 0) box(rib, m.brass, 0, 2.83, 0, 0.018, 0.012, 14.56)
  }
  for (const s of [-1, 1]) {
    box(shell, m.timber, 3.38 * s, 4.1, 0, 1.48, 0.24, 14.3)
    box(shell, m.stone, 0, 2.78, 7.22 * s, 8.34, 5.6, 0.44)
    for (let i = -10; i <= 10; i++)
      box(shell, m.timber, i * 0.383, 2.69, 6.94 * s, 0.368, 5.38, 0.14, 0.012)
  }
  for (const [r, t, finish] of [
    [1.88, 0.08, m.patina],
    [1.76, 0.032, m.light],
    [1.6, 0.013, m.brass],
    [1.36, 0.018, m.brass],
  ]) {
    ring(shell, finish, 0, 2.62, -6.76, r, t).rotation.x = 0
  }
  drum(shell, m.patina, 0, 0.12, -3.8, 1.02, 1.08, 0.24, 96)
  drum(shell, m.stone, 0, 0.53, -3.8, 0.88, 0.88, 0.65, 96)
  ring(shell, m.light, 0, 0.84, -3.8, 0.883, 0.013)
  block(0, -3.8, 1.98, 1.98)
  zone('Orrery', 0, -2, 4, 1.3)
  zone('Gallery', 0, 1, 4, 3)
}
