// The scene and the Mac's data-only build export use these definitions.
// App pods have independent, opaque project IDs.
import { kitchenRoom } from './kitchen/room.js'

export const worlds = [kitchenRoom]

if (worlds.length > 150 || new Set(worlds.map(room => room.id)).size !== worlds.length)
  throw Error('Too many rooms or duplicate world ID')
for (const { id, name } of worlds) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(id) || /^[a-f0-9]{24}$/.test(id))
    throw Error('Invalid world ID')
  if (typeof name !== 'string' || name.length > 180 || !name.trim() || /[\x00-\x1f\x7f]/.test(name))
    throw Error('Invalid world name for ' + id)
}
