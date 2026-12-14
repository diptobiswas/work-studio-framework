import { readFileSync, realpathSync } from 'node:fs'
import { extname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { channels } from './materials.js'
import { profileFor } from '../bake/pipeline.mjs'

export function check(ok, why) {
  if (!ok) throw new Error(why)
}
function fields(object, allowed, path) {
  check(object && typeof object === 'object' && !Array.isArray(object), 'Expected an object at ' + path)
  for (const key of Object.keys(object))
    check(allowed.includes(key), 'Unknown setting ' + path + '.' + key)
}
const between = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const color = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
export const vector = (v, n) =>
  Array.isArray(v) && v.length === n && v.every((x) => between(x, -1000, 1000))
export const identifier = (s) =>
  typeof s === 'string' &&
  /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(s) &&
  !Object.hasOwn(Object.prototype, s)
const title = (s) => typeof s === 'string' && s.trim() && s.length <= 60 && !/[<>\x00-\x1f]/.test(s)
export function validate(spec) {
  fields(
    spec,
    [
      'format',
      'name',
      'quality',
      'requirements',
      'walk',
      'materials',
      'lights',
      'light',
      'exposure',
      'bounce',
      'params',
      'panorama',
    ],
    'world',
  )
  check(spec.format === 1 && title(spec.name), 'Expected format 1 and a short world name')
  const { quality, requirements: r, walk, materials, lights } = spec
  fields(
    r,
    ['maxProbeSpacing', 'minRays', 'minMapPixels', 'minMappedFraction', 'maxTriangles'],
    'requirements',
  )
  check(
    between(r.maxProbeSpacing, 0.05, 1) &&
      Number.isInteger(r.minRays) &&
      between(r.minRays, 8, 192) &&
      Number.isInteger(r.minMapPixels) &&
      between(r.minMapPixels, 1, 8192) &&
      between(r.minMappedFraction, 0, 1) &&
      Number.isInteger(r.maxTriangles) &&
      between(r.maxTriangles, 1, 2000000),
    'Invalid or missing quality thresholds',
  )
  const { pitch, rays } = profileFor(quality)
  check(
    pitch <= r.maxProbeSpacing && rays >= r.minRays,
    (typeof quality === 'string' ? quality : 'custom') +
      ' fails requirements. Need spacing ≤ ' +
      r.maxProbeSpacing +
      ' m and ≥ ' +
      r.minRays +
      ' rays.',
  )
  check(
    between(spec.exposure, 0.25, 3) && typeof spec.bounce === 'boolean',
    'Set exposure from 0.25 to 3 and a boolean bounce preview',
  )
  fields(walk, ['bounds', 'spawn', 'lookAt', 'eye', 'clearance'], 'walk')
  check(
    vector(walk.bounds, 4) &&
      vector(walk.spawn, 2) &&
      vector(walk.lookAt, 2) &&
      walk.spawn.some((n, i) => n !== walk.lookAt[i]) &&
      between(walk.eye, 0.5, 3) &&
      between(walk.clearance, 0.15, 1),
    'Check walk bounds, spawn, lookAt, eye height and clearance',
  )
  const [x, z, u, v] = walk.bounds
  check(u > x && v > z && u - x <= 80 && v - z <= 80, 'Use a walking district up to 80 metres across')
  check(
    Array.isArray(lights) &&
      lights.length > 0 &&
      lights.length <= 3 &&
      Number.isInteger(spec.light) &&
      lights[spec.light],
    'Choose one to three light rigs and a valid initial index',
  )
  for (const l of lights) {
    fields(l, ['name', 'direction', 'color', 'power', 'sky', 'fill', 'fog', 'lamps'], 'lights')
    check(
      title(l.name) &&
        vector(l.direction, 3) &&
        l.direction[1] > 0.001 &&
        color(l.color) &&
        color(l.sky) &&
        between(l.power, 0, 20) &&
        between(l.fill, 0, 8) &&
        between(l.fog, 0, 0.5) &&
        between(l.lamps, 0, 10),
      'Invalid light rig ' + l.name,
    )
  }
  check(
    materials &&
      typeof materials === 'object' &&
      !Array.isArray(materials) &&
      Object.keys(materials).length > 0,
    'Define at least one material',
  )
  for (const [id, m] of Object.entries(materials)) {
    check(identifier(id), 'Invalid material name ' + id)
    fields(
      m,
      [
        'color',
        'roughness',
        'metalness',
        'diffuse',
        'metres',
        'emission',
        'relief',
        'lightMapIntensity',
        ...Object.keys(channels),
      ],
      id,
    )
    check(
      color(m.color) &&
        between(m.roughness, 0, 1) &&
        between(m.metalness ?? 0, 0, 1) &&
        between(m.diffuse ?? 0.5, 0, 1) &&
        between(m.emission ?? 0, 0, 20) &&
        between(m.relief ?? 1, 0, 4) &&
        between(m.metres ?? 1, 0.01, 100) &&
        between(m.lightMapIntensity ?? 1, 0, 32),
      'Invalid physical properties for ' + id,
    )
  }
}

const library = fileURLToPath(new URL('../surfaces/', import.meta.url))
export function localFile(folder, name) {
  check(typeof name === 'string' && name.length > 0, 'Supply a relative asset path')
  const path = realpathSync(join(folder, name))
  check(path.startsWith(realpathSync(folder) + sep), 'Asset outside project: ' + name)
  return path
}
// Only ship images that the project actually requests. Data maps are linear.
export function readMaps(folder, spec) {
  const images = Object.create(null),
    files = []
  function include(name, srgb) {
    if (Object.hasOwn(images, name)) {
      check(images[name].srgb === srgb, 'Use separate color and data maps for ' + name)
      return
    }
    check(
      typeof name === 'string' && name.length > 0 && !Object.hasOwn(Object.prototype, name),
      'Expected a local image',
    )
    const path = name.startsWith('@/') ? localFile(library, name.slice(2)) : localFile(folder, name)
    const mime = { '.webp': 'webp', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png' }[
      extname(path).toLowerCase()
    ]
    check(mime, 'Use WebP, PNG or JPEG for ' + name)
    files.push({ name, path })
    images[name] = {
      srgb,
      src: 'data:image/' + mime + ';base64,' + readFileSync(path).toString('base64'),
    }
  }
  for (const m of Object.values(spec.materials))
    for (const channel of Object.keys(channels))
      if (Object.hasOwn(m, channel)) include(m[channel], channel === 'albedo')
  if (spec.panorama !== undefined) include(spec.panorama, true)
  if (files.length) {
    const result = execFileSync(
      'sips',
      ['-g', 'pixelWidth', '-g', 'pixelHeight', ...files.map((f) => f.path)],
      { encoding: 'utf8' },
    )
    const dims = Array.from(result.matchAll(/^  pixel(?:Width|Height): (\d+)$/gm), (m) => Number(m[1]))
    check(
      dims.length === files.length * 2,
      'Unreadable texture in ' + files.map((f) => f.name).join(', '),
    )
    files.forEach(({ name }, i) => {
      images[name].dims = dims.slice(2 * i, 2 * i + 2)
      check(
        Math.min(...images[name].dims) >= spec.requirements.minMapPixels,
        'Undersized texture ' +
          name +
          ' (need ' +
          spec.requirements.minMapPixels +
          ' px on both sides)',
      )
    })
  }
  return images
}
