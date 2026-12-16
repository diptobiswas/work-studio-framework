import test from 'node:test'
import assert from 'node:assert/strict'
import { roomMaterials } from '../../src/engine/room-materials.js'
import { beamFor, home, place, pod, pavilion } from '../../src/layout.js'
import { sightlines } from '../../src/engine/sightlines.js'

const web = place('Web', 13.35, 15.2, Math.PI, 6)
const eye = (room, u, v) => {
  const [x, z] = room.at(u, v)
  return { x, z }
}
function read(room, u, v, aspect = 16 / 9) {
  return sightlines(room, eye(room, u, v), aspect)
}

const portrait = 390 / 844

test('Wall anchors persist across the room and leave clearance for their swivel', () => {
  for (const room of [web, home]) {
    const shell = room === home ? pavilion : pod
    for (const aspect of [portrait, .65, 16 / 9]) {
      const start = read(room, 0, -1, aspect)
      for (let u = -2; u <= 2; u += .25) {
        for (let v = -.25; v >= -7; v -= .25) {
          const now = read(room, u, v, aspect)
          for (const [key, face] of Object.entries(now)) {
            if (room === home && key === 'main') continue
            const { x, z, width, rightX, rightZ } = face
            if (Math.hypot(x-u, z-v) > .24) assert.equal(face.fade, 1)
            assert.equal(x, start[key].x)
            assert.equal(z, start[key].z)
            assert.ok(Math.abs(Math.hypot(rightX, rightZ) - 1) < 1e-6)
            for (const end of [-width / 2, width / 2]) {
              const a = x + end * rightX, b = z + end * rightZ
              assert.ok(Math.hypot(a, b - shell.center) < shell.radius - .12)
              if (key === 'builds') assert.ok(a > -3.4)
            }
          }
        }
      }
    }
  }
})

test('Hearth faces the player on all sides, including the former double-text view', () => {
  for (const [u, v] of [[6,-6.493], [0,-4.96], [-2,-7], [0,-10], [1,-5]]) {
    const f = read(home, u, v).main
    assert.deepEqual([f.x, f.z], [0, pavilion.center])
    assert.deepEqual([home.beam.x, home.beam.z], [f.x, f.z])
    assert.equal(f.fade, 1)
    assert.ok(Math.abs((u-f.x)*f.rightX + (v-f.z)*f.rightZ) < 1e-6)
    assert.ok((v-f.z)*f.rightX - (u-f.x)*f.rightZ > 0)
  }
})

test('Portrait arrival fits the wall title to the left of the table', () => {
  for (const room of [web]) {
    const f = read(room, 0, -1, portrait).main
    for (const d of [-f.width/2, f.width/2]) {
      const x = f.x + d*f.rightX
      assert.ok(x < 0 && -x < (-1-f.z-d*f.rightZ)*.68*portrait)
    }
    assert.notEqual(read(room, -2, -3).main.rightZ, read(room, 2, -3).main.rightZ)
  }
})

test('A new room can leave the floor open and move its log independently', () => {
  const gallery = {
    ...place('Gallery', 22.75, 15.2, Math.PI, 7),
    id: 'gallery', platform: 'world', exhibit: false, mainStation: null,
    logStation: { x: 2, z: -3, y: 1.6, width: 1.4, normal: 0, travel: 0 },
  }
  assert.equal(beamFor(gallery), null)
  assert.equal(beamFor(home), home.beam)
  assert.ok(beamFor(web))
  const { main, log } = read(gallery, 0, -1)
  assert.equal(main, undefined)
  assert.deepEqual([log.x, log.z, log.y, log.width], [2, -3, 1.6, 1.4])
  assert.ok(read(web, 0, -1).main)
  const materials = roomMaterials([gallery, home], () => undefined)
  assert.match(materials.lighting, /slot!=7/)
  assert.doesNotMatch(materials.lighting, /slot!=0/)
})

test('Custom panel materials follow the assigned slot, even when two rooms share tile numbers', () => {
  const shaders = roomMaterials([{ i: 8 }, { i: 15 }], room => ({
    material: {
      first: 37, last: 42,
      position: 'place' + room.i, shade: 'shade' + room.i,
      vertex: '', fragment: '',
    },
  }))
  for (const i of [8, 15]) {
    assert.ok(shaders.position.includes('room==' + i + '&&kind>=37&&kind<=42){point=place' + i))
    assert.match(shaders.shade, new RegExp('room==' + i + '[^}]*pixel=shade' + i))
  }
})
