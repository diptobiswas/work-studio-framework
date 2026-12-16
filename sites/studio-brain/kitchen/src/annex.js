import { projector } from './engine/projector.js'
import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import { appEntrance, builder, pi, M } from './mesh.js'
import { sceneFor } from '../rooms/scenes.js'
import { drum } from './glazing.js'
import { inset, pavilion, landingBounds, beamFor } from './layout.js'

const brass = 0xe2aa64,
  cream = 0xffedcf
function curve(m, points, radius, tint, material, steps = 28) {
  const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
  m.add(new TubeGeometry(path, steps, radius, 8), 0, 0, 0, tint, material)
}
function arch(m, w, z, y, thickness, color, kind) {
  const points = [[-w, 0.09, z]]
  for (let k = 0; k <= 16; k++) {
    const t = (k * pi) / 16
    points.push([-w * Math.cos(t), y + w * Math.sin(t), z])
  }
  points.push([w, 0.09, z])
  curve(m, points, thickness, color, kind, 54)
}
function arches(m) {
  for (let k = 0; k < 5; k++) {
    const z = -0.35 - 1.16 * k
    arch(m, 3.316, z, 1.94, 0.099, 0xad805e, M.oak)
    arch(m, 3.226, z, 1.94, 0.012, cream, M.light)
  }
}
// A pair of listening bays face the network globe. Their pendant
// meridians echo the lines on the moving sphere.
function listeningBays(m, r) {
  for (const side of [-1, 1]) {
    const x = side * 2.72,
      z = side < 0 ? -2.86 : -1.98
    m.orb(side * 2.32, 0.024, z, 1.21, 0.025, 1.86, 0xd6baa0, M.rug, 32)
    m.box(x, 0.18, z, 1.08, 0.28, 3.04, 0xb78057, M.oak, 0.13)
    m.box(x, 0.3, z, 1.12, 0.034, 3.05, brass, M.metal, 0.015)
    for (const end of [-1, 1]) {
      m.box(x, 0.436, z + end * 0.77, 1.2, 0.31, 1.54, cream, M.velvet, 0.15)
      m.box(
        x + side * 0.4,
        0.862,
        z + end * 0.77,
        0.34,
        0.84,
        1.54,
        0x96b9b5,
        M.velvet,
        0.16,
        [0, 0, -side * 0.16],
      )
      m.box(
        x + side * 0.087,
        0.801,
        z + end * 1.12,
        0.26,
        0.6,
        0.59,
        end < 0 ? 0xca6938 : 0x225962,
        M.velvet,
        0.129,
        [0.21, end * 0.29, -side * 0.32],
      )
    }
    const lz = z - 1.13
    m.rod([x, 2.56, lz], [x, 5.55, lz], 0.009, brass, M.metal)
    m.orb(x, 2.56, lz, 0.26, 0.325, 0.26, cream, M.lamp, 28)
    for (let j = 0; j < 3; j++)
      m.ring(x, 2.56, lz, 0.355, 0.009, brass, M.metal, [0, (j * pi) / 3, 0])
    r.obstacles.push([x, z, 1.2, 3.08])
  }
}
export function annex(r, indexed = false) {
  const m = builder(r, r.pavilion ? 0 : inset, indexed)
  r.obstacles.length = 0
  const scene = sceneFor(r)
  if (!r.pavilion) {
    drum(m, scene.trim, 0x385a6a, 0x6ef9fc)
    // Both project types share the furnished shell and its baked lighting.
    arches(m)
    listeningBays(m, r)
  }
  scene.interior(m, r)
  const beam = beamFor(r)
  if (indexed && !r.pavilion && beam) projector(m, beam.x, beam.z + inset, beam.radius)
  return m.finish()
}
export function annexSigns(r) {
  const m = builder(r)
  function panel(x, y, z, w, h, kind) {
    m.quad(
      [x, y, z],
      [x + w, y, z],
      [x + w, y + h, z],
      [x, y + h, z],
      cream,
      kind,
    )
  }
  if (!r.pavilion) appEntrance(panel)
  sceneFor(r).panels(m, panel, pavilion, r)
  return m.finish()
}
export function landing(r) {
  const m = builder()
  if (r.bridge) {
    const { left, right } = r.bridge
    m.box((left + right) / 2, -.103, r.z, right - left, .212, 3.6, cream, M.path)
    if (r.bridge.extension)
      m.box(right + 1.7, -.106, r.z + 5.25, 3.4, .212, 10.5, cream, M.path)
    for (const side of [-1, 1])
      m.box((left + right) / 2, .008, r.z + side * 1.72, right - left, .012, .036, brass, M.metal)
    return m.finish()
  }
  const { left, right } = landingBounds(r)
  m.box(
    (left + right) / 2,
    -0.106,
    13.2,
    right - left,
    0.212,
    4.8,
    cream,
    M.path,
  )
  return m.finish()
}
