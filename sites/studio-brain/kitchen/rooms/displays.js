// Browser only. Neither the baker nor the request directory loads shaders.
import { kitchenRoom } from './kitchen/room.js'
import { display as hearth } from './kitchen/display.js'

const displays = new Map([
  [kitchenRoom.id, hearth],
])

export function displayFor(room) {
  if (room.platform === 'world') return displays.get(room.id)
}
