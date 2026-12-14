// Geometry is also used by the offline light baker. Keep browser assets out.
import { lounge, loungePanels } from './kitchen/index.js'
import { kitchenRoom } from './kitchen/room.js'
import { webInterior, webPanels, webTrim } from './web/index.js'


const standard = {
  trim: webTrim,
  interior(m, room) {
    if (room.exhibit !== false) webInterior(m, room)
  },
  panels(m, panel, shape, room) {
    if (room.mainStation !== null) webPanels(panel)
  },
}
const scenes = new Map([
  [kitchenRoom.id, { interior: lounge, panels: loungePanels }],
])

export function sceneFor(room) {
  return (room.platform === 'world' && scenes.get(room.id)) || standard
}
