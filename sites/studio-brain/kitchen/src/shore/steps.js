// A short trail for actual steps in the shallows. A room jump, a still
// capture or a paused clock must never paint a line across the lake.
export function steps() {
  const visible = new Float32Array(8 * 4)
  let count = 0,
    stride = 0,
    side = 1
  return {
    visible,
    get count() {
      return count
    },
    move(time, x, z, dx, dz, wet) {
      const length = Math.hypot(dx, dz)
      if (!wet || length > 0.6) {
        stride = 0
        return
      }
      if (!length) return
      stride += length
      if (stride < 0.78) return
      stride -= 0.78
      side = -side
      if (count === 8) {
        visible.copyWithin(0, 4)
        count--
      }
      const i = 4 * count++
      visible[i] = x + (side * 0.103 * dz) / length
      visible[i + 1] = z - (side * 0.103 * dx) / length
      visible[i + 2] = time
      visible[i + 3] = 1.45
    },
    expire(time) {
      let i = 0
      while (i < count && time - visible[i * 4 + 2] >= 1.4) i++
      if (i) {
        visible.copyWithin(0, i * 4)
        count -= i
      }
    },
  }
}
