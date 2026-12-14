import { Box3, Vector3 } from 'three'
import { M } from '../mesh.js'

// The opaque stream is already in construction order, so nearby faces
// tend to belong to one chair, plant or lamp. Retain that order and group
// consecutive visible ranges back into one draw without repacking buffers.
export function drawSections(sections, draw, lens, limit) {
  let start = 0,
    end = 0
  for (const section of sections) {
    const visible = section.box
      ? lens.intersectsBox(section.box)
      : lens.intersectsSphere(section.sphere)
    if (!visible) {
      if (start < end) draw.range(start, end - start)
      start = section.end
    }
    end = section.end
  }
  end = limit ?? end
  if (start < end) draw.range(start, end - start)
}

// Use for fixed furniture and the garden only. Rotating project models
// and movable screens have their own bounds. Floor caps and cutouts sit
// at the end of the buffer, outside the indexed sections.
function bounds({ vertices, indices, masks, slabs }) {
  const sections = []
  const stop = indices.length - masks - slabs
  const p = new Vector3()
  for (let first = 0; first < stop; ) {
    const end = Math.min(stop, first + 3 * 2048)
    const box = new Box3()
    let falling = false
    while (first < end) {
      const k = indices[first++] * 16
      box.expandByPoint(p.fromArray(vertices, k))
      if (vertices[k + 9] === M.drift) falling = true
    }
    // The loose leaves spiral toward the floor. Branch, tip and fabric
    // displacement all fit inside ten centimetres on each axis.
    if (falling) box.min.y = Math.min(box.min.y, 0)
    box.expandByScalar(falling ? 1.1 : 0.1)
    sections.push({ box, end })
  }
  return sections
}

export function sectioned(data, buffer, lens) {
  const draw = buffer(data)
  const sections = bounds(data)
  const count = data.indices.length - data.masks,
    slabs = data.slabs
  const visible = (mirror) =>
    drawSections(sections, draw, lens, mirror ? count - slabs : count)
  visible.mask = draw.mask
  return visible
}
