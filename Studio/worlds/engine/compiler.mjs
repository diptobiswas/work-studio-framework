// Only trusted project code runs here. Saved world.json files contain data.
// Bake and package the very same transformed triangles, including custom meshes.
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import * as T from 'three'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import * as model from '../model.js'
import { prepareBake, bakePrepared } from '../bake/pipeline.mjs'
import { checkRoutes } from './navigation.js'
import { makeMaterials } from './materials.js'
import { validate, check, vector, localFile, readMaps } from './requirements.mjs'
import { pack } from './package.mjs'

function measure(shell, spec) {
  let area = 0,
    covered = 0,
    triangles = 0
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone()
  const { maxTriangles, minMappedFraction } = spec.requirements
  for (const mesh of shell.children) {
    const { position, uv, normal } = mesh.geometry.attributes
    const material = spec.materials[mesh.material.name]
    check(material, 'Use a declared material for every static mesh')
    triangles += position.count / 3
    check(triangles <= maxTriangles, 'Triangle budget exceeded (' + maxTriangles + ')')
    check(
      [position, normal, uv].every((attr) => attr.array.every(Number.isFinite)),
      'Invalid vertex attribute',
    )
    const textured = material.albedo && material.normal && material.roughnessMap
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i)
      b.fromBufferAttribute(position, i + 1).sub(a)
      c.fromBufferAttribute(position, i + 2).sub(a)
      const surface = b.cross(c).length() * 0.5
      area += surface
      if (textured) {
        const u = uv.getX(i),
          v = uv.getY(i)
        const det =
          (uv.getX(i + 1) - u) * (uv.getY(i + 2) - v) - (uv.getY(i + 1) - v) * (uv.getX(i + 2) - u)
        if (Math.abs(det) > 1e-12) covered += surface
      }
    }
  }
  check(area > 0, 'No static surfaces')
  const mappedFraction = covered / area
  check(
    mappedFraction >= minMappedFraction,
    'PBR coverage ' +
      (100 * mappedFraction).toFixed(1) +
      '% is below ' +
      100 * minMappedFraction +
      '%. Supply albedo, normal, roughnessMap and usable UVs.',
  )
  return { triangles, mappedFraction, batches: shell.children.length }
}

function encode(mesh) {
  const { position, normal, uv } = mesh.geometry.attributes
  const arrays = [position, normal, uv].map((attr) => Buffer.from(new Float32Array(attr.array).buffer))
  return {
    finish: mesh.material.name,
    count: position.count,
    bytes: gzipSync(Buffer.concat(arrays), { level: 3 }).toString('base64'),
  }
}

function geometry(spec, folder, construct) {
  const shell = new T.Group()
  const m = makeMaterials(spec.materials)
  const map = { ...spec.walk, blocks: [], zones: [] }
  const [x, z] = map.spawn
  map.yaw = Math.atan2(x - map.lookAt[0], z - map.lookAt[1])
  const box = (args) => {
    check(
      (vector(args, 4) || vector(args, 5)) && args[2] > 0 && args[3] > 0,
      'Use x, z, width, depth and optional yaw for a walk box',
    )
    return args
  }
  const block = (...bounds) => map.blocks.push(box(bounds))
  const zone = (name, ...bounds) => {
    check(typeof name === 'string' && name.trim().length, 'Give each zone a name')
    map.zones.push({ name, box: box(bounds) })
  }
  function obj(name, finish) {
    const object = new OBJLoader().parse(readFileSync(localFile(folder, name), 'utf8'))
    object.traverse((child) => {
      if (child.isMesh) child.material = finish
      else check(child.isGroup, 'Expected OBJ triangle meshes')
    })
    return object
  }
  const value = construct({
    T,
    ...model,
    shell,
    m,
    params: structuredClone(spec.params ?? {}),
    block,
    zone,
    obj,
  })
  check(!value?.then, 'Use a synchronous model builder')
  checkRoutes(map)
  shell.traverseVisible((o) => {
    if (o.isMesh)
      check(
        Object.values(m).includes(o.material),
        'Unknown finish on static mesh. Use m.<name> from world.json.',
      )
  })
  return { shell: model.batch(shell), map }
}

// The command and other tools use this entry point. The manifest can be
// overridden with the JSON exported by the in-world editor.
export async function compileWorld(folder, { recipe, quality, checkOnly = false } = {}) {
  const spec = JSON.parse(readFileSync(recipe ?? join(folder, 'world.json'), 'utf8'))
  if (quality !== undefined) spec.quality = quality
  validate(spec)
  // A saved study may be stricter than its parent. Never let an old export
  // silently weaken the current project's contract.
  if (recipe) {
    const current = JSON.parse(readFileSync(join(folder, 'world.json'), 'utf8'))
    const requirements = current.requirements
    validate({ ...spec, requirements })
    for (const [key, value] of Object.entries(requirements)) {
      const stricter = key.startsWith('min') ? Math.max : Math.min
      spec.requirements[key] = stricter(spec.requirements[key], value)
    }
  }
  const entry = localFile(folder, 'scene.mjs')
  const { default: construct } = await import(pathToFileURL(entry))
  check(typeof construct === 'function', 'scene.mjs needs a default model builder')
  const { shell, map } = geometry(spec, folder, construct)
  const report = measure(shell, spec)
  const images = readMaps(folder, spec)
  const directions = Array.from({ length: 3 }, (_, i) => (spec.lights[i] ?? spec.lights[0]).direction)
  const runtime = existsSync(join(folder, 'runtime.js'))
    ? localFile(folder, 'runtime.js')
    : fileURLToPath(new URL('empty.js', import.meta.url))
  const plan = prepareBake(shell, spec.quality, directions)
  const { quality: label, pitch, rays, contacts, probes } = plan
  Object.assign(report, {
    quality: label,
    pitch,
    rays,
    contacts,
    probes,
    maps: Object.keys(images).length,
    zones: map.zones.length,
  })
  if (checkOnly) return { report }
  const { stats, volume } = bakePrepared(plan)
  const data = {
    design: spec,
    map,
    images,
    meshes: shell.children.map(encode),
    volumes: { scene: volume },
    report,
  }
  const html = await pack(data, 'engine/adapter.js', { 'world:runtime': runtime })
  return { html, report: { ...report, ...stats } }
}
