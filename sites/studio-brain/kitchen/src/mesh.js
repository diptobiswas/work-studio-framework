import {
  BoxGeometry,
  SphereGeometry,
  CylinderGeometry,
  TorusGeometry,
  Matrix4,
  Euler,
  Vector3,
  Matrix3,
  Quaternion,
} from 'three'
export const pi = Math.PI
export const M = {
  paint: 0,
  oak: 2,
  metal: 3,
  light: 4,
  stone: 5,
  porcelain: 6,
  glass: 7,
  salt: 8,
  path: 9,
  plaque: 11,
  shell: 13,
  icon: 24,
  velvet: 25,
  web: 28,
  wingTitle: 30,
  leaf: 31,
  knit: 33,
  rug: 34,
  lamp: 35,
  hearthMark: 44,
  drift: 46,
  drape: 47,
  bark: 48,
  maple: 49,
}

// The project entrance uses two quads. The artwork's transparent
// inset leaves a small gap above the plaque when the two quads meet.
export function appEntrance(panel) {
  const x = 1.34,
    y = 1.34,
    z = 0.359
  const width = 2.28,
    height = 0.624,
    size = 1.67
  panel(x + (width - size) / 2, y + height, z, size, size, M.icon)
  panel(x, y, z, width, height, M.plaque)
}

export const v = (x, y, z) => new Vector3(x, y, z)
export function seeded(initial) {
  let n = initial
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}
const geo = new Map()
function geometry(key, build) {
  if (!geo.has(key)) geo.set(key, build())
  return geo.get(key)
}
function roundBox(w, h, d, r) {
  if (!r) return geometry('unit', () => new BoxGeometry())
  const sizes = [w, h, d]
  r = Math.min(r, w * 0.49, h * 0.49, d * 0.49)
  return geometry('edge' + [w, h, d, r], () => {
    const g = new BoxGeometry(w, h, d, 5, 5, 5)
    const { position: p, normal: n } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const q = v().fromBufferAttribute(p, i)
      const center = v(),
        delta = v()
      sizes.forEach((s, k) => {
        const a = q.getComponent(k)
        center.setComponent(k, Math.sign(a) * (s / 2 - r))
        const f = Math.round((Math.abs(a) * 10) / s)
        delta.setComponent(k, Math.sign(a) * (f === 5 ? 1 : f === 3 ? 0.48 : 0))
      })
      delta.normalize()
      q.copy(center).addScaledVector(delta, r)
      p.setXYZ(i, q.x, q.y, q.z)
      n.setXYZ(i, delta.x, delta.y, delta.z)
    }
    return g
  })
}
// One interleaved stream for each part of the landscape. Keep room coordinates
// alongside world coordinates for continuous grain, contact shading and screens.
export function builder(r, depth = 0, indexed = true) {
  // The baker keeps the flat source order. At runtime one VAO can skip
  // the floor slab in the mirror and draw alpha cutouts independently.
  const indices = [],
    slabs = [],
    masks = []
  let data = new Float32Array(4096)
  let size = 0
  const base = r
    ? new Matrix4()
        .makeRotationY(r.yaw)
        .setPosition(r.x - depth * r.s, 0, r.z - depth * r.c)
    : new Matrix4()
  const p = v(),
    n = v(),
    world = v(),
    local = v()
  function emit(point, normal, color, mat, u = 0, vv = 0, localY = point.y) {
    world.copy(point).applyMatrix4(base)
    n.copy(normal).transformDirection(base)
    if (size === data.length) {
      const next = new Float32Array(size * 2)
      next.set(data)
      data = next
    }
    data[size++] = world.x
    data[size++] = world.y
    data[size++] = world.z
    data[size++] = n.x
    data[size++] = n.y
    data[size++] = n.z
    data[size++] = ((color >> 16) & 255) / 255
    data[size++] = ((color >> 8) & 255) / 255
    data[size++] = (color & 255) / 255
    data[size++] = !indexed && mat === M.drape ? M.velvet : mat
    data[size++] = point.x
    data[size++] = localY
    data[size++] = point.z
    data[size++] = u
    data[size++] = vv
    data[size++] = r?.i ?? -1
  }
  function add(
    g,
    x,
    y,
    z,
    color,
    mat = 0,
    angles = [0, 0, 0],
    scale = [1, 1, 1],
  ) {
    const q = angles.isQuaternion
      ? angles
      : new Quaternion().setFromEuler(new Euler(...angles, 'YXZ'))
    const frame = new Matrix4().compose(v(x, y, z), q, v(...scale))
    const basis = new Matrix3().getNormalMatrix(frame)
    const { position, normal, uv } = g.attributes,
      idx = g.index?.array
    // Preserve winding and attribute seams within each draw range.
    // The lighting baker consumes flat triangles in the original order.
    if (indexed) {
      const stream =
        mat === M.shell && y < 0 && g.type === 'CylinderGeometry'
          ? slabs
          : indices
      const start = size / 16
      for (let i = 0; i < (idx?.length ?? position.count); i++)
        stream.push(start + (idx ? idx[i] : i))
    }
    const order = indexed ? null : idx
    for (let i = 0; i < (order?.length ?? position.count); i++) {
      const j = order ? order[i] : i
      p.fromBufferAttribute(position, j).applyMatrix4(frame)
      local.fromBufferAttribute(normal, j).applyNormalMatrix(basis)
      // Loose leaves store their pivot in UV plus the local height slot.
      if (mat === M.drift) emit(p, local, color, mat, x, z, y)
      else emit(p, local, color, mat, uv?.getX(j), uv?.getY(j))
    }
  }
  function box(x, y, z, w, h, d, color, mat, rad = 0, angles) {
    add(
      roundBox(w, h, d, rad),
      x,
      y,
      z,
      color,
      mat,
      angles,
      rad ? [1, 1, 1] : [w, h, d],
    )
  }
  function orb(x, y, z, w, h, d, color, mat, seg = 16) {
    add(
      geometry(
        'orb' + seg,
        () => new SphereGeometry(1, seg, Math.max(4, Math.floor(seg * 0.62))),
      ),
      x,
      y,
      z,
      color,
      mat,
      undefined,
      [w, h, d],
    )
  }
  function cyl(x, y, z, a, b, h, color, mat, angles, seg = 24) {
    add(
      geometry(
        'cyl' + [a, b, h, seg],
        () => new CylinderGeometry(a, b, h, seg),
      ),
      x,
      y,
      z,
      color,
      mat,
      angles,
    )
  }
  function rod(from, to, rad, color, mat, seg = 8) {
    const a = v(...from),
      b = v(...to),
      length = b.distanceTo(a)
    const q = new Quaternion().setFromUnitVectors(
      v(0, 1, 0),
      b.clone().sub(a).normalize(),
    )
    a.lerp(b, 0.5)
    add(
      geometry('rod' + seg, () => new CylinderGeometry(1, 1, 1, seg)),
      a.x,
      a.y,
      a.z,
      color,
      mat,
      q,
      [rad, length, rad],
    )
  }
  function ring(x, y, z, rad, thick, color, mat, angles) {
    add(
      geometry(
        'ring' + [rad, thick],
        () => new TorusGeometry(rad, thick, 10, 64),
      ),
      x,
      y,
      z,
      color,
      mat,
      angles,
    )
  }
  function quad(a, b, c, d, color, mat) {
    const pts = [a, b, c, d].map((x) => v(...x))
    const normal = pts[1]
      .clone()
      .sub(pts[0])
      .cross(pts[2].clone().sub(pts[0]))
      .normalize()
    if (indexed) {
      const i = size / 16
      const stream = indices
      stream.push(i, i + 1, i + 2, i + 2, i + 3, i)
    }
    for (const j of indexed ? [0, 1, 2, 3] : [0, 1, 2, 2, 3, 0])
      emit(
        pts[j],
        normal,
        color,
        mat,
        j === 1 || j === 2 ? 1 : 0,
        j >= 2 ? 1 : 0,
      )
  }
  return {
    indexed,
    add,
    box,
    orb,
    rod,
    ring,
    quad,
    cyl,
    finish() {
      const vertices = data.subarray(0, size)
      if (!indexed) return vertices
      // WebGL 2 reserves the all-ones index for primitive restart.
      const Index = size / 16 <= 65535 ? Uint16Array : Uint32Array
      const packed = new Index(indices.length + slabs.length + masks.length)
      packed.set(indices)
      packed.set(slabs, indices.length)
      packed.set(masks, indices.length + slabs.length)
      return {
        vertices,
        indices: packed,
        slabs: slabs.length,
        masks: masks.length,
      }
    },
  }
}
