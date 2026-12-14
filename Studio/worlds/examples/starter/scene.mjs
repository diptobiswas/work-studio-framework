// Replace this shell with your own geometry. Size and blocking share one set
// of measurements. Coordinates are metres. The floor is at Y = 0.
export default function build({ shell, m, params, box, block, zone }) {
  const { width, depth } = params
  if (![width, depth].every((n) => Number.isFinite(n) && n >= 4 && n <= 32))
    throw Error('Choose a 4 to 32 metre shell')
  box(shell, m.stone, 0, -0.12, 0, width, 0.24, depth, 0.012)
  function wall(x, z, w, d) {
    box(shell, m.stone, x, 1.8, z, w, 3.6, d, 0.025)
    block(x, z, w, d)
  }
  wall(0, -depth / 2, width, 0.22)
  for (const s of [-1, 1]) wall((s * width) / 2, 0, 0.22, depth)
  // The light bake includes each roof opening.
  for (let i = 0; i < Math.floor(depth / 0.32); i++)
    box(shell, m.oak, 0, 3.7, i * 0.32 - depth / 2 + 0.16, width + 0.2, 0.2, 0.14, 0.012)
  zone('Studio', 0, -depth / 4, width - 0.8, depth / 3)
}
