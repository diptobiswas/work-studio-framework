// Only moving geometry and local light sources belong in this layer.
export default function extend({ T, params, scene, m, light, animate, group, mesh, ring }) {
  const pivot = group(scene, 0, 2.18, -3.8)
  for (let i = 0; i < 3; i++) {
    const orbit = group(pivot, 0, 0, 0, i * 1.08)
    orbit.rotation.x = 0.54 + i * 0.43
    ring(orbit, m.brass, 0, 0, 0, 1.17 - 0.16 * i, 0.026)
    mesh(orbit, m.light, 1.17 - 0.16 * i, 0, 0, new T.SphereGeometry(0.052, 16, 12))
    animate.push((t) => (orbit.rotation.y = i * 1.08 + t * params.orbitSpeed * (i + 1)))
  }
  mesh(pivot, m.brass, 0, 0, 0, new T.SphereGeometry(0.45, 64, 48))
  const key = new T.PointLight(0xffbc65, 13 * light.lamps, 6)
  key.position.set(0, 2.3, -5.65)
  scene.add(key)
}
