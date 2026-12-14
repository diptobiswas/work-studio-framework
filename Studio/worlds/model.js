import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const pi = Math.PI

// Batch the static shell by finish. Small details share a draw and shadow pass.
export function batch(parent) {
  parent.updateMatrixWorld(true)
  const groups = new Map()
  parent.traverseVisible((item) => {
    if (!item.isMesh) return
    if (Array.isArray(item.material) || item.isInstancedMesh || item.isSkinnedMesh)
      throw Error('Use individual static meshes with one material each.')
    const { material, geometry } = item
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!g.attributes.uv)
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    for (const attr of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(attr)) g.deleteAttribute(attr)
    if (material.userData.repeat) mapMetres(g, item, material.userData.repeat)
    g.applyMatrix4(item.matrixWorld)
    if (!groups.has(material)) groups.set(material, [])
    groups.get(material).push(g)
    geometry.dispose()
  })
  const out = new T.Group()
  for (const [material, parts] of groups) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = !material.transparent && !material.isMeshBasicMaterial
    mesh.receiveShadow = mesh.castShadow
    out.add(mesh)
    for (const part of parts) part.dispose()
  }
  return out
}
export function group(parent, x, y, z, yaw = 0) {
  const item = new T.Group()
  item.position.set(x, y, z)
  item.rotation.y = yaw
  parent.add(item)
  return item
}
export function mesh(parent, mat, x, y, z, shape) {
  const item = new T.Mesh(shape, mat)
  item.position.set(x, y, z)
  parent.add(item)
  return item
}
export function box(parent, mat, x, y, z, w, h, d, r = 0) {
  return mesh(
    parent,
    mat,
    x,
    y,
    z,
    r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
  )
}
export function drum(parent, mat, x, y, z, top, base, h, n = 48) {
  return mesh(parent, mat, x, y, z, new T.CylinderGeometry(top, base, h, n))
}
export function ring(parent, mat, x, y, z, r, tube) {
  const item = mesh(parent, mat, x, y, z, new T.TorusGeometry(r, tube, 8, 96))
  item.rotation.x = pi / 2
  return item
}
export function contour(w, h, r) {
  const path = new T.Shape()
  const a = w / 2,
    b = h / 2
  path.moveTo(-a + r, -b)
  path.lineTo(a - r, -b)
  path.quadraticCurveTo(a, -b, a, -b + r)
  path.lineTo(a, b - r)
  path.quadraticCurveTo(a, b, a - r, b)
  path.lineTo(-a + r, b)
  path.quadraticCurveTo(-a, b, -a, b - r)
  path.lineTo(-a, -b + r)
  path.quadraticCurveTo(-a, -b, -a + r, -b)
  return path
}
export function frame(parent, m, y, z, w, h, r, opening, d) {
  const outline = contour(w, h, r)
  outline.holes.push(contour(...opening))
  const shape = new T.ExtrudeGeometry(outline, {
    depth: d,
    curveSegments: 10,
    bevelSize: 0.013,
    bevelThickness: 0.013,
    bevelSegments: 2,
  })
  return mesh(parent, m, 0, y, z, shape)
}

// Box mapping in local metres keeps the grain running along the longest edge.
// Offsetting the cuts stops neighbouring pieces from having identical knots.
function mapMetres(g, item, scale) {
  g.computeBoundingBox()
  const size = g.boundingBox.getSize(new T.Vector3())
  const longest = size.x > size.y ? (size.z > size.x ? 2 : 0) : size.z > size.y ? 2 : 1
  const { position: p, normal: n, uv } = g.attributes
  const offsetX = item.matrixWorld.elements[12] * 0.73 + item.matrixWorld.elements[14] * 0.39
  const offsetY = item.matrixWorld.elements[13] * 0.64 + item.matrixWorld.elements[14] * 0.85
  for (let i = 0; i < p.count; i += 3) {
    const dir = [0, 1, 2].map((d) =>
      Math.abs(n.getComponent(i, d) + n.getComponent(i + 1, d) + n.getComponent(i + 2, d)),
    )
    const axis = dir.indexOf(Math.max(...dir))
    const up = axis === longest ? (axis + 1) % 3 : longest
    const across = 3 - axis - up
    for (let j = i; j < i + 3; j++)
      uv.setXY(j, p.getComponent(j, across) / scale + offsetX, p.getComponent(j, up) / scale + offsetY)
  }
}

// Horizontal cross-section of a turned body. Profiles run from base to rim.
export function turned(parent, m, x, y, z, profile, segments = 36) {
  return mesh(
    parent,
    m,
    x,
    y,
    z,
    new T.LatheGeometry(
      profile.map(([u, v]) => new T.Vector2(u, v)),
      segments,
    ),
  )
}
export function tube(parent, m, points, radius, segments = 18) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  return mesh(parent, m, 0, 0, 0, new T.TubeGeometry(path, segments, radius, 7))
}
