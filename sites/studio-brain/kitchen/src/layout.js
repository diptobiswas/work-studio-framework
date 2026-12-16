import { iosBay } from '../rooms/ios.js'
import { worlds } from '../rooms/worlds.js'
// The glazed openings, project assignment and solid walls share these local axes.
// u runs across the facade. Negative v is inside the room.
// Room origins stay on the threshold. Furnishings use the original bake coordinates.
export const pod = { radius: 4.53, center: -4.35, gap: Math.asin(1.25 / 4.53) }
export const pavilion = { radius: 7.631, center: -7.7, gap: Math.PI / 14 }
export const inset = -pod.center - 2.7
export function place(name, x, z, yaw, i) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return {
    name,
    x,
    z,
    yaw,
    i,
    c,
    s,
    at: (u, v) => [x + c * u + s * v, z - s * u + c * v],
    local: (a, b) => [c * (a - x) - s * (b - z), s * (a - x) + c * (b - z)],
    obstacles: [],
  }
}
export function iconFor(room, app) {
  if (!room) return './mark-causeway.webp'
  return room.platform === 'world' ? room.mark : app?.icon || './mark-web.webp'
}
const eastBay = i => 3.95 + i * 9.4
export const wings = worlds.map((room, i) => ({
  ...room,
  ...place(room.name, room.x ?? eastBay(i), 15.2, Math.PI, i),
  platform: 'world',
  icon: room.mark,
  version: 'Mirage',
  build: 'design',
}))
export const home = wings[0]
if (!home?.pavilion || wings.slice(1).some(r => r.pavilion)) throw Error('Expected one entry pavilion')
export function landingBounds(room) {
  return { left: room.landingLeft ?? room.x - 4.7, right: room.landingRight ?? room.x + 4.7 }
}
const podBeam = { x: 1.014, z: -5.26, y: .38, radius: .94, height: 1.43 }
export function beamFor(room) {
  return room.exhibit === false ? null : room.beam ?? podBeam
}
export const places = wings
let eastCount = wings.length, nativeCount = 0, west = -17, north = -41
export function registerProjects(apps) {
  let added = false
  for (const app of apps) {
    if (!app.id || !['native', 'web'].includes(app.platform)) continue
    const existing = wings.find((r) => r.id === app.id)
    if (existing) {
      if (existing.platform === 'world') continue
      existing.name = app.name
      continue
    }
    const site = app.platform === 'native' ? iosBay(nativeCount++) :
      { x: eastBay(eastCount++), z: home.z, yaw: home.yaw }
    if (site.bridge) {
      west = Math.min(west, site.x - 10)
      north = Math.min(north, site.z - 5)
    }
    const wing = {
      ...site,
      ...place(app.name, site.x, site.z, site.yaw, places.length),
      id: app.id,
      platform: app.platform,
    }
    wings.push(wing)
    added = true
  }
  return added
}
// Look directly through the pavilion door on the first walk.
export const start = [0, 4.7, Math.PI + 0.047, 0.16]
export function inside(x, z) {
  return places.find((r) => {
    const [u, v] = r.local(x, z)
    const { radius, center } = r.pavilion ? pavilion : pod
    return v < -0.12 && Math.hypot(u, v - center) < radius
  })
}
export function legal(x, z) {
  if (z < north || z > 32 || x < west || x > Math.max(14, eastCount * 9.4))
    return false
  for (const r of places) {
    const [u, v] = r.local(x, z)
    const { radius, center, gap } = r.pavilion ? pavilion : pod
    const clearance = r.pavilion ? 0.35 : 0.235
    const doorway = v > center && Math.abs(u) < radius * Math.sin(gap) - clearance
    if (!doorway && Math.abs(Math.hypot(u, v - center) - radius) < 0.18)
      return false
    const localZ = r.pavilion ? v : v + inset
    for (const [a, b, w, d] of r.obstacles)
      if (Math.abs(u - a) < w * 0.5 + 0.17 && Math.abs(localZ - b) < d * 0.5 + 0.17)
        return false
  }
  return true
}
const knots = [
  [-44, -10.5],
  [-34, -10.9],
  [-25, -6.2],
  [-20, -6.7],
  [-13, -2.44],
  [-7.8, -2.27],
  [-3, -0.21],
  [-0.6, -0.334],
  [2.95, 0.57],
  [7, -1.1],
  [13, -1.87],
]
export function edge(z) {
  let i = 1
  while (i < knots.length - 1 && z > knots[i][0]) i++
  const [a, x] = knots[i - 1],
    [b, y] = knots[i]
  const prev = knots[Math.max(0, i - 2)],
    next = knots[Math.min(i + 1, knots.length - 1)]
  const t = (z - a) / (b - a)
  const l = (y - prev[1]) / (b - prev[0]),
    r = (next[1] - x) / (next[0] - a)
  return (
    x +
    (y - x) * t * t * (3 - 2 * t) +
    (b - a) * t * (1 - t) * (l * (1 - t) - r * t)
  )
}
export const rightEdge = (z) =>
  7.5 + Math.min(0, z) * 0.351 + Math.sin(z * 0.4) * 0.56
export function floor(x, z) {
  for (const r of wings) {
    if (!r.bridge) continue
    const { left, right, extension } = r.bridge
    if (Math.abs(z - r.z) <= 1.8 && x >= left && x <= right) return 0
    if (extension && x >= right && x <= right + 3.4 && z >= r.z && z <= r.z + 10.5) return 0
  }
  if (z >= 10.8 && z < 15.6 && x >= -5.2 && x < 8.65 + 9.4 * (eastCount - 1))
    return 0
  if (z >= 10.8 || z < -44) return inside(x, z) ? 0 : -0.13
  const d = Math.min(x - edge(z), rightEdge(z) - x)
  return d >= 0 || inside(x, z) ? 0 : Math.max(-0.13, d * 0.4)
}
