// The opposite bank has its own numbering, independent of the web landing.
export function iosBay(i) {
  const [x, z, right = -7] = [[-9, -20, -5], [-13, -30.5], [-6, -10, -1], [-5, 0, 1]][i] ??
    [-13, -41 - (i - 4) * 10.5]
  return {
    x, z, yaw: Math.PI / 2,
    bridge: { left: x - .4, right, extension: i > 4 },
    mainStation: { x: -1.38, z: -6.38, y: 1.32, width: 2.4, normal: -.24, travel: .09, fit: true },
  }
}
