import { CylinderGeometry } from 'three'
import { builder, M, pi } from './mesh.js'
import { inset, pod, pavilion } from './layout.js'

// The gap in the cylinder ends at the two jambs. Keep the glass out of
// the shadow and light bakes and draw it after the scene colour is available.
function arc(m, shape, y, height, radius, color, material) {
  const { gap, center } = shape
  const geometry = new CylinderGeometry(
    radius, radius, height, 128, 1, true, gap, 2 * (pi - gap),
  )
  m.add(geometry, 0, y, center, color, material)
}

export function glazing(r) {
  const m = builder(r)
  const shape = r.pavilion ? pavilion : pod
  const h = r.pavilion ? 5.16 : 5.56
  arc(m, shape, h / 2, h, shape.radius, 0xffffff, M.glass)
  return m.finish()
}

export function drum(m, floor, ceiling, glow) {
  const shape = { ...pod, center: pod.center + inset }
  const { radius, center, gap } = shape
  const metal = 0xe2bb91
  const cap = (y, h, rad, tint, kind) =>
    m.cyl(0, y, center, rad, rad, h, tint, kind, undefined, 128)
  cap(-0.093, 0.221, radius + 0.07, floor, M.shell)
  cap(5.65, 0.195, radius + 0.07, ceiling, M.shell)
  cap(5.754, 0.022, radius + 0.08, metal, M.metal)
  for (const y of [0.076, 5.491]) {
    arc(m, shape, y, 0.113, radius + 0.012, metal, M.metal)
    arc(m, shape, y, 0.113, radius - 0.012, metal, M.metal)
    arc(m, shape, y < 1 ? 0.145 : 5.422, 0.019, radius, glow, M.light)
  }
  for (let i = 0; i <= 16; i++) {
    const a = gap + (2 * (pi - gap) * i) / 16
    const x = radius * Math.sin(a), z = center + radius * Math.cos(a)
    const jamb = i === 0 || i === 16
    const w = jamb ? 0.064 : 0.012
    m.cyl(x, 2.78, z, w, w, 5.55, metal, M.metal, undefined, 12)
    if (jamb) m.cyl(x, 2.78, z + w, 0.014, 0.014, 5.46, glow, M.light)
  }
  m.box(0, 0.029, inset, 2.38, 0.02, 0.24, metal, M.metal)
}
