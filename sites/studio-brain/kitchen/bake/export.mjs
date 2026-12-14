import { annex } from '../src/annex.js'
import { home, place } from '../src/layout.js'
import { lamps } from '../rooms/kitchen/index.js'
import { writeFileSync } from 'node:fs'

// Keep the positions and dimensions of the light sources in the scene model.
const [, , work, target] = process.argv
// Every workspace project reuses the same annex lighting.
const room = target === 'lounge' ? home : place('Web', 13.35, home.z, home.yaw, 1)
if (target === 'lounge')
  writeFileSync(work + '/lamps.bin', new Float32Array(lamps.flat()))
writeFileSync(work + '/hall0.bin', annex(room))
