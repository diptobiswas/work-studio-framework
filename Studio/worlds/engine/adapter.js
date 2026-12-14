import * as T from 'three'
import extend from 'world:runtime'
import { illuminate } from '../bake/volume.js'
import { loadMaps, makeMaterials } from './materials.js'
import { canWalk, room } from './navigation.js'
import { edit } from './editor.js'
import * as model from '../model.js'

async function decode({ finish, bytes, count }) {
  const raw = Uint8Array.from(atob(bytes), (ch) => ch.charCodeAt(0))
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  const floats = new Float32Array(await new Response(stream).arrayBuffer())
  if (floats.length !== count * 8) throw Error('Invalid geometry for ' + finish)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(floats.subarray(0, 3 * count), 3))
  g.setAttribute('normal', new T.BufferAttribute(floats.subarray(3 * count, 6 * count), 3))
  g.setAttribute('uv', new T.BufferAttribute(floats.subarray(6 * count), 2))
  return { finish, g }
}

function assemble({ map }, design, assets) {
  const scene = new T.Scene()
  const m = makeMaterials(design.materials, assets.images)
  for (const { finish, g } of assets.meshes) {
    const item = new T.Mesh(g, m[finish])
    item.castShadow = item.receiveShadow = true
    scene.add(item)
  }
  const light = design.lights[design.light]
  const sun = new T.DirectionalLight(light.color, light.power)
  const volume = assets.volumes.scene
  const center = volume.origin.clone().addScaledVector(volume.span, 0.5)
  const radius = volume.span.length() / 2
  sun.target.position.copy(center)
  sun.position
    .set(...light.direction)
    .setLength(2 * radius)
    .add(center)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(matchMedia('(pointer:coarse)').matches ? 2048 : 4096)
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    bottom: -radius,
    top: radius,
    near: 0.1,
    far: radius * 3.1,
  })
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.00008
  scene.add(sun, sun.target)
  const skyColor = new T.Color(light.sky)
  const sky = assets.images[design.panorama]
  if (sky) sky.mapping = T.EquirectangularReflectionMapping
  scene.background = sky ?? skyColor
  scene.fog = new T.FogExp2(skyColor, light.fog)
  const basis = [0, 0, 0]
  basis[design.light] = 1
  const ctx = {
    scene,
    map,
    m,
    sun,
    design,
    assets,
    animate: [],
    skyColor,
    basis,
    probe: [map.spawn[0], map.eye, map.spawn[1]],
    shared: new Set([...Object.values(assets.images), ...assets.meshes.map((mesh) => mesh.g)]),
  }
  // Optional world code adds movement, local lights, uniforms and custom views.
  // The returned cleanup hook runs before changing rigs.
  const cleanup = extend({ ...model, T, ...ctx, light, params: design.params ?? {} })
  if (typeof cleanup === 'function') ctx.dispose = cleanup
  illuminate(ctx, volume, { ...light, basis })
  return ctx
}
export function connect(api) {
  const { data } = api
  edit(api)
  return {
    async load() {
      const [images, meshes] = await Promise.all([
        loadMaps(data.images),
        Promise.all(data.meshes.map(decode)),
      ])
      return { images, meshes }
    },
    canWalk,
    room,
    assemble,
    recipe: (d) => d,
    basename: (d) => d.name.replace(/[^a-z0-9_-]+/gi, '-'),
  }
}
