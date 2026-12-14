// Optional browser hook. Put lights, movement and effects here. This hook
// runs on assembly and on each lighting change. Return a cleanup function if needed.
export default function extend({ T, scene, light, animate }) {
  const lamp = new T.PointLight(0xffd7a6, light.lamps * 3, 5)
  lamp.position.set(0, 3, 0)
  scene.add(lamp)
  animate.push((t) => (lamp.intensity = light.lamps * (3 + 0.08 * Math.sin(t * 1.3))))
}
