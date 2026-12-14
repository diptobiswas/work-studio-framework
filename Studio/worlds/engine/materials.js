import * as T from 'three'
export const channels = {
  albedo: 'map',
  normal: 'normalMap',
  roughnessMap: 'roughnessMap',
  occlusion: 'aoMap',
  lightMap: 'lightMap',
}
export function makeMaterials(spec, maps = {}) {
  return Object.fromEntries(
    Object.entries(spec).map(([name, finish]) => {
      const {
        color,
        roughness,
        metalness = 0,
        diffuse = 0.55 - 0.42 * metalness,
        emission = 0,
        metres,
      } = finish
      const m = new T.MeshStandardMaterial({ name, color, roughness, metalness })
      if (emission) {
        m.emissive.set(color)
        m.emissiveIntensity = emission
      }
      m.userData = { diffuse, radiance: emission, repeat: metres }
      m.lightMapIntensity = finish.lightMapIntensity ?? 1
      m.normalScale.setScalar(finish.relief ?? 0.6)
      for (const [slot, property] of Object.entries(channels)) {
        if (finish[slot]) m[property] = maps[finish[slot]] ?? null
      }
      return [name, m]
    }),
  )
}
export async function loadMaps(images) {
  const loader = new T.TextureLoader()
  return Object.fromEntries(
    await Promise.all(
      Object.entries(images).map(async ([name, { src, srgb }]) => {
        const texture = await loader.loadAsync(src)
        if (srgb) texture.colorSpace = T.SRGBColorSpace
        texture.wrapS = texture.wrapT = T.RepeatWrapping
        texture.anisotropy = 6
        return [name, texture]
      }),
    ),
  )
}
