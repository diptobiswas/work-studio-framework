// Coordinates are metres from the doorway. The side walls in the furnished
// pods have a lining inside the glazing. Leave space for its rails and trim.
function station(x, z, y, width, normal, travel, u, v) {
  const angle = Math.atan2(x - u, v - z)
  const delta = Math.atan2(Math.sin(angle - normal), Math.cos(angle - normal))
  const turn = normal + Math.max(-travel, Math.min(travel, delta))
  const distance = Math.hypot(x - u, v - z)
  return {
    x, z, y, width, rightX: Math.cos(turn), rightZ: Math.sin(turn),
    fade: Math.max(0, Math.min(1, (distance - .08) / .16)),
  }
}

// Panning never dismisses a surface. Only the central projection is free
// to face any direction. Wall panels swivel within their standoffs.
export function sightlines(room, eye, aspect) {
  const [x,z] = room.local(eye.x, eye.z)
  function anchor({ x: u, z: v, y, width, normal, travel, fit }) {
    if (fit) width = Math.min(width, Math.hypot(x - u, z - v) * (aspect < .86 ? .56 : 1.2))
    return station(u, v, y, width, normal, travel, x, z)
  }
  const log = room.logStation ? anchor(room.logStation) : station(4.03, -3.54, 1.35, 1.94, 1.77, .055, x, z)
  if (room.mainStation === null) return { log }
  if (room.mainStation) return { main: anchor(room.mainStation), log }
  // Keep the inner edge beside the exhibit as portrait viewports narrow.
  const wide = Math.max(0, Math.min(1, (aspect - .46) / .42))
  const u = -1 - .98 * wide
  const main = station(u, -4.35 - Math.sqrt(4.1 ** 2 - u ** 2),
    1.26, 1.74 + .98 * wide, Math.asin(u / 4.1), .045, x, z)
  return { main, log }
}
