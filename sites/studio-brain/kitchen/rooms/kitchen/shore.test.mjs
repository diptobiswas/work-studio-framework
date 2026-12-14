import test from 'node:test'
import assert from 'node:assert/strict'
import { floor, inside } from '../../src/layout.js'
import { waders } from '../../src/shore/colony.js'
import { steps } from '../../src/shore/steps.js'

test('Waders have room to feed clear of doors, the path and one another', () => {
  for (const [i, [x, z, angle, scale]] of waders.entries()) {
    assert.equal(inside(x, z), undefined)
    for (const offset of [-0.7, 0, 0.7]) {
      assert.equal(
        floor(x + offset * scale * Math.cos(angle), z + offset * scale * Math.sin(angle)),
        -0.13,
      )
    }
    for (const [u, v] of waders.slice(i + 1)) assert.ok(Math.hypot(x - u, z - v) > 1.2)
  }
})

test('Only wet steps leave wakes and a jump starts a new stride', () => {
  const trail = steps()
  for (let i = 0; i < 30; i++) trail.move(i / 60, 0, 0, 0.1, 0, false)
  trail.move(0.5, 0, 0, 0.46, 0, true)
  trail.move(0.6, 8, 10, 8, 10, true)
  trail.move(0.7, 8.46, 10, 0.46, 0, true)
  assert.equal(trail.count, 0)
  trail.move(0.8, 8.86, 10, 0.4, 0, true)
  assert.equal(trail.count, 1)
  assert.ok(trail.visible[1] > 10)
  trail.move(0.9, 9.26, 10, 0.4, 0, true)
  trail.move(1, 9.66, 10, 0.4, 0, true)
  assert.equal(trail.count, 2)
  assert.ok(trail.visible[5] < 10)
  trail.expire(2.3)
  assert.equal(trail.count, 1)
  assert.equal(trail.visible[2], 1)
  trail.expire(2.5)
  assert.equal(trail.count, 0)
})

test('Running keeps the most recent ripples in a fixed buffer', () => {
  const trail = steps(),
    storage = trail.visible
  for (let i = 0; i < 120; i++) trail.move(i / 60, -i * 0.11, 8, -0.11, 0, true)
  assert.equal(trail.visible, storage)
  assert.equal(trail.count, 8)
  for (let i = 1; i < trail.count; i++) assert.ok(storage[i * 4 + 2] > storage[i * 4 - 2])
  trail.expire(4)
  assert.equal(trail.count, 0)
})
