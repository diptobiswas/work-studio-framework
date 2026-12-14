import { M } from '../mesh.js'

// The graphite housing, two light guides and recessed optical surface share
// the moving exhibit's draw list. The transparent field is drawn separately.
export function projector(m, x, z, radius) {
  for (const [y, top, bottom, height, color, material] of [
    [.065, .85, .94, .08, 0x172632, M.metal],
    [.11, .85, .85, .018, 0x59eede, M.light],
    [.19, .75, .84, .15, 0x223648, M.metal],
    [.27, .91, .78, .025, 0x37e5ff, M.light],
    [.31, 1, .92, .06, 0x324454, M.metal],
    [.343, 1, 1, .011, 0x92fff4, M.light],
    [.359, 1, 1, .021, 0x102b34, M.metal],
  ]) m.cyl(x, y, z, top*radius, bottom*radius, height, color, material, undefined, 72)
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16
    m.box(x + .81*radius*Math.sin(a), .19, z + .81*radius*Math.cos(a),
      .07*radius, .12, .064*radius, 0x142331, M.metal, 0, [0,a,0])
  }
}
