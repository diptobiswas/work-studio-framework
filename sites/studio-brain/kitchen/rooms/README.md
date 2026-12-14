# Change a Mirage room

Start with [KITCHEN](kitchen/README.md) for the pavilion or [the shared project pod](web/README.md) for workspace projects. Project rooms are created during discovery. Keep their names and paths out of the built-in directory.

## Add a design room in a personalized checkout

1. Create a folder with a stable lowercase ID, a README that maps requests to files, and an `index.js` exporting its definition. Include `id`, `name`, `label` and `mark`. Use `./room-<id>.webp` for the mark and place that WebP in the folder’s `assets/`. Reserve 24-digit hexadecimal IDs for projects.
2. Append the definition to [worlds.js](worlds.js). Leave KITCHEN first. The layout assigns the next bay. A standard pod needs no other registration.
3. For an open floor set `exhibit: false`. Set `mainStation: null` to clear the title wall. Live work stays available through Rooms. Set `logStation` to position history. Coordinates are metres from the doorway, negative z goes into the room, and angles use radians. See [the pavilion definition](kitchen/room.js).
4. For custom geometry use [scenes.js](scenes.js). Supply trim, interior and panels. Record furniture collision in room.obstacles. Keep this graph safe for the offline baker. For custom browser drawing use [displays.js](displays.js). A display owns size, color, draw and optional feed, watch, probes and material. Shader functions need unique names across the program. Only reviewed source may supply shaders.
5. From the repository root run `sh sites/studio-brain/kitchen/build.sh` and `npm run test:rooms --prefix Studio`. Review and commit the sources, exported art, [generated directory](directory.json) and browser bundle together. The local service reads the committed directory in a Git checkout. A ZIP uses the included directory. Until identities match, Mirage holds the draft.
6. Walk through the door, pan, check C and history, leave and return. Check a neighboring pod and both desktop and portrait layouts. Keep type legible at walking height. Preserve the player’s control of the camera.

The [asset builder](assets.mjs) copies only the approved files. Keep studies and private material outside the public directory. See [the engineering philosophy](../../../../brain/philosophy.md).
