// XZ walk plane in metres. Box coordinates stay in the author's local frame.
function inside([x, z, width, depth, yaw = 0], a, b, margin) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return (
    Math.abs((a - x) * c - (b - z) * s) < width / 2 + margin &&
    Math.abs((a - x) * s + (b - z) * c) < depth / 2 + margin
  )
}
export function canWalk(map, x, z) {
  const [left, near, right, far] = map.bounds
  const r = map.clearance
  return (
    x >= left + r &&
    x <= right - r &&
    z >= near + r &&
    z <= far - r &&
    !map.blocks.some((box) => inside(box, x, z, r))
  )
}
export function room(map, x, z) {
  return map.zones.find(({ box }) => inside(box, x, z, 0))?.name ?? ''
}
export function checkRoutes(map) {
  if (!canWalk(map, ...map.spawn)) throw Error('Blocked spawn')
  const todo = new Set(map.zones.map((zone) => zone.name))
  if (todo.size !== map.zones.length) throw Error('Duplicate zone name')
  const steps = [[0, 0]],
    seen = new Set()
  for (let i = 0; i < steps.length && todo.size; i++) {
    const [u, v] = steps[i],
      id = u * 2048 + v
    if (seen.has(id)) continue
    seen.add(id)
    const x = map.spawn[0] + u * 0.15,
      z = map.spawn[1] + v * 0.15
    if (!canWalk(map, x, z)) continue
    todo.delete(room(map, x, z))
    steps.push([u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1])
  }
  if (todo.size) throw Error('No walking route to ' + [...todo].join(', '))
}
