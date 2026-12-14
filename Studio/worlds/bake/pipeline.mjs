// Node side. Lighting depends on metres, triangles and optical classes.
// A change to a title, a palette, the moving landmark or the hour stays cheap.
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { gzipSync, gunzipSync } from 'node:zlib'
import { availableParallelism } from 'node:os'
import { Box3, Vector3 } from 'three'

const cache = fileURLToPath(new URL('../../../.build/worlds/bakes/', import.meta.url))
const source = fileURLToPath(new URL('transport.cpp', import.meta.url))
const digest = (b) => createHash('sha256').update(b).digest('hex')
const compilerKey = digest(readFileSync(source)) + process.arch
export const profiles = {
  draft: { pitch: 0.4, rays: 16, contacts: 3 },
  studio: { pitch: 0.25, rays: 36, contacts: 4 },
  final: { pitch: 0.19, rays: 80, contacts: 5 },
}
function compiler() {
  const program = join(cache, 'transport-' + compilerKey)
  if (!existsSync(program)) {
    const temp = program + '-' + randomUUID()
    execFileSync('clang++', ['-std=c++17', '-O3', '-pthread', source, '-o', temp])
    renameSync(temp, program)
  }
  return program
}

// Any static Three group can be used. The renderer can keep independent
// batches, materials and texture coordinates. Supply proxies for moving parts.
export function triangles(shell) {
  const bounds = new Box3()
  const meshes = []
  let count = 0
  shell.updateMatrixWorld(true)
  shell.traverseVisible((o) => {
    if (!o.isMesh || o.userData.noBake || o.material.transparent) return
    if (o.isInstancedMesh || Array.isArray(o.material))
      throw Error('Pass individual static meshes with one optical material each.')
    const g = o.geometry
    const n = g.index?.count ?? g.attributes.position.count
    if (n % 3) throw Error('Incomplete triangles in ' + o.name)
    count += n / 3
    meshes.push(o)
  })
  if (!count) throw Error('A bake needs at least one static triangle')
  const coordinates = new Float32Array(count * 11)
  let index = 0
  const p = new Vector3()
  for (const mesh of meshes) {
    const { material: m, geometry: g } = mesh
    const a = g.attributes.position
    const reflectance =
      m.userData.diffuse ?? (m.isMeshBasicMaterial ? 0.12 : 0.55 - 0.42 * (m.metalness ?? 0))
    const energy = m.userData.radiance ?? (m.isMeshBasicMaterial ? 2.4 : 0)
    for (let k = 0; k < (g.index?.count ?? a.count); k++) {
      p.fromBufferAttribute(a, g.index ? g.index.getX(k) : k).applyMatrix4(mesh.matrixWorld)
      bounds.expandByPoint(p)
      p.toArray(coordinates, index)
      index += 3
      if (k % 3 === 2) {
        coordinates[index++] = reflectance
        coordinates[index++] = energy
      }
    }
  }
  if (!coordinates.every(Number.isFinite)) throw Error('Non-finite geometry or optical property.')
  return { bounds, coordinates }
}

export function profileFor(quality) {
  if (typeof quality === 'string' && Object.hasOwn(profiles, quality)) return profiles[quality]
  const { pitch, rays, contacts } = quality ?? {}
  if (
    typeof quality !== 'object' ||
    !Number.isFinite(pitch) ||
    pitch < 0.05 ||
    pitch > 1 ||
    !Number.isInteger(rays) ||
    rays < 8 ||
    rays > 192 ||
    !Number.isInteger(contacts) ||
    contacts < 1 ||
    contacts > 8 ||
    Object.keys(quality).length !== 3
  )
    throw Error('Use draft, studio, final or a custom {pitch,rays,contacts} profile')
  return quality
}

export function prepareBake(
  shell,
  quality = 'studio',
  directions = [
    [9, 12, 4],
    [-9, 4, -4],
    [8, 4.5, -4],
  ],
) {
  const profile = profileFor(quality)
  if (
    directions.length !== 3 ||
    !directions.every((d) => Array.isArray(d) && d.length === 3 && d.every(Number.isFinite) && d[1] > 0)
  )
    throw Error('Invalid light basis')
  const { pitch, rays, contacts } = profile
  const { bounds, coordinates } = triangles(shell)
  const origin = bounds.min.toArray().map((v) => Math.floor(v / pitch - 1) * pitch)
  const size = bounds.max.toArray().map((v, j) => Math.ceil((v - origin[j]) / pitch) + 1)
  const span =
    2 *
      Math.hypot(
        ...bounds.min
          .toArray()
          .map((v, i) => Math.max(Math.abs(v), Math.abs(bounds.max.getComponent(i)))),
      ) +
    0.2
  const [x, y, z] = size
  const probes = x * y * z
  if (x > 256 || y > 128 || z > 256 || probes * rays > 65e6)
    throw Error('Bake a smaller district or select a coarser profile.')
  return {
    size,
    rays,
    contacts,
    origin,
    pitch,
    probes,
    coordinates,
    directions,
    span,
    quality: typeof quality === 'string' ? quality : 'custom',
  }
}
export function bakeScene(shell, quality, directions) {
  return bakePrepared(prepareBake(shell, quality, directions))
}
export function bakePrepared({
  size,
  rays,
  contacts,
  origin,
  pitch,
  probes,
  coordinates,
  directions,
  span,
  quality,
}) {
  const [x, , z] = size
  const header = new Float32Array([
    ...size,
    rays,
    ...origin,
    pitch,
    0,
    contacts,
    ...directions.flat(),
    span,
  ])
  const input = Buffer.concat([Buffer.from(header.buffer), Buffer.from(coordinates.buffer)])
  const key = digest(compilerKey + digest(input))
  const file = join(cache, key + '.gz')
  const bytes = 8 * probes + x * z * contacts * contacts
  mkdirSync(cache, { recursive: true })
  const start = performance.now()
  let packed
  if (existsSync(file)) {
    try {
      const saved = readFileSync(file)
      if (gunzipSync(saved, { maxOutputLength: bytes }).length === bytes) packed = saved
    } catch {}
  }
  const hit = !!packed
  if (!hit) {
    const job = join(cache, randomUUID())
    input.writeFloatLE(Math.min(5, availableParallelism()), 32)
    const raw = execFileSync(compiler(), ['/dev/stdin', '/dev/stdout'], {
      input,
      timeout: 240000,
      maxBuffer: bytes + 1024,
    })
    if (raw.length !== bytes) throw Error('Incomplete irradiance data')
    packed = gzipSync(raw, { level: 3 })
    writeFileSync(job + '.gz', packed)
    renameSync(job + '.gz', file)
  }
  const elapsed = Math.round(performance.now() - start)
  const stats = { hit, elapsed, key, probes, triangles: coordinates.length / 11, rays, quality }
  return { stats, volume: { size, origin, pitch, contacts, quality, bytes: packed.toString('base64') } }
}
